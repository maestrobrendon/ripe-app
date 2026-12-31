"use server";

import { redirect } from "next/navigation";
import { refundOrderOnline } from "@/lib/payments";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/session";
import { BasketCapReachedError } from "@/lib/basket";
import {
  addLinesToDelivery,
  createDelivery,
  getOrCreateActiveDelivery,
  getOrCreateOneOff,
  isMember,
  ownedDelivery,
  readActiveDelivery,
  rememberActiveDelivery,
} from "@/lib/order-container";
import { basketLabels, dayName } from "@/lib/delivery-labels";
import { getDeliveryCycle, setDateSkipped, zoneForUser } from "@/lib/delivery";
import { cutoffFor, isClosedDate } from "@/lib/delivery-dates";
import { buildStarterPicks } from "@/lib/starter-basket-core";
import { getStarterCandidates } from "@/lib/starter-basket";
import { MENU_GOALS } from "@/lib/menu-types";
import { getMenu } from "@/lib/menu";
import { BUYABLE } from "@/lib/product";
import { audit } from "@/lib/admin/audit";
import { alertOrderCancelled } from "@/lib/staff-alerts";
import { acceptDraft, dismissDraft, undoDraft } from "@/lib/kachi-draft";
import type { DeliveryDay } from "@/generated/prisma/enums";

/*
 * Home's actions. None of them throws at the customer: each returns ok, or a
 * sentence they can act on.
 */

export type Result = { ok: true } | { ok: false; error: string };
const fail = (error: string): Result => ({ ok: false, error });

async function mine(basketId: string) {
  const user = await getCurrentUser();
  if (!user) return { user: null, basket: null };
  return { user, basket: await ownedDelivery(user.id, basketId) };
}

const done = (): Result => {
  revalidatePath("/basket");
  return { ok: true };
};

/** Look at another delivery (Home follows it, and so does everything added from other pages). */
export async function selectDelivery(basketId: string) {
  const { basket } = await mine(basketId);
  if (basket) await rememberActiveDelivery(basket.id);
  redirect("/basket");
}

/* ------------------------- where the shop adds things ------------------------- */

export type AddTarget = { id: string; label: string; sub: string; itemCount: number; oneOff: boolean };

/** The places the shop can add to: each basket, and the one-time order (members). */
export async function listAddTargets(): Promise<{ activeId: string | null; targets: AddTarget[]; member: boolean } | null> {
  const user = await getCurrentUser();
  if (!user) return null;
  const [baskets, active] = await Promise.all([
    prisma.basket.findMany({ where: { userId: user.id }, orderBy: { createdAt: "asc" }, select: { id: true, name: true, deliveryDay: true, oneOff: true, isStanding: true, _count: { select: { items: true } } } }),
    readActiveDelivery(user.id),
  ]);
  const labels = basketLabels(baskets);
  // Regular baskets first; the one-time order last.
  const targets = [...baskets.filter((b) => !b.oneOff), ...baskets.filter((b) => b.oneOff)].map((b) => ({
    id: b.id,
    label: labels.get(b.id) ?? "My basket",
    sub: b.oneOff ? `Delivered once, ${dayName(b.deliveryDay)}` : b.isStanding ? `Every ${dayName(b.deliveryDay)}` : dayName(b.deliveryDay),
    itemCount: b._count.items,
    oneOff: b.oneOff,
  }));
  return { activeId: active?.id ?? null, targets, member: isMember(user) };
}

/** Add things to this basket from now on (the shop, recipes and Kachi follow it). */
export async function chooseAddTarget(basketId: string): Promise<Result> {
  const { basket } = await mine(basketId);
  if (!basket) return fail("We couldn't find that basket.");
  await rememberActiveDelivery(basket.id);
  revalidatePath("/basket");
  return { ok: true };
}

/** Start (or go back to) the member's one-time order and add to it. */
export async function startOneOff(): Promise<Result & { id?: string }> {
  const user = await getCurrentUser();
  if (!user) return fail("Sign in again.");
  if (!isMember(user)) return fail("One-time orders come with a membership.");
  const basket = await getOrCreateOneOff(user);
  await rememberActiveDelivery(basket.id);
  revalidatePath("/basket");
  return { ok: true, id: basket.id };
}

/** Another basket: "For Mum", on Saturdays. Members only (the cap is in createDelivery). */
export async function newDelivery(input: { name: string; day: DeliveryDay; goal?: string | null }) {
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=/basket");
  try {
    const basket = await createDelivery(user, input);
    await rememberActiveDelivery(basket.id);
  } catch (e) {
    if (e instanceof BasketCapReachedError) redirect(e.reason === "trial" ? "/subscribe?reason=free-basket-used" : "/subscribe?reason=basket-limit");
    throw e;
  }
  redirect("/basket");
}

export async function renameDelivery(basketId: string, name: string): Promise<Result> {
  const { basket } = await mine(basketId);
  if (!basket) return fail("We couldn't find that basket.");
  await prisma.basket.update({ where: { id: basket.id }, data: { name: name.trim().slice(0, 40) || null } });
  return done();
}

/** Remove an extra basket. The last one stays. */
export async function removeDelivery(basketId: string): Promise<Result> {
  const { user, basket } = await mine(basketId);
  if (!user || !basket) return fail("We couldn't find that basket.");
  // A one-time order can always go; a basket only if another regular basket is left.
  if (!basket.oneOff && (await prisma.basket.count({ where: { userId: user.id, oneOff: false } })) <= 1) return fail("This is your only basket, so it stays.");
  // A confirmed order keeps its own copy of what's in it, so a one-time order can be discarded any time.
  const open = basket.oneOff ? 0 : await prisma.order.count({ where: { basketId: basket.id, status: { in: ["RECEIVED", "CONFIRMED", "PICKING", "PACKED", "OUT_FOR_DELIVERY"] } } });
  if (open) return fail("This basket has a delivery on its way. Remove it after that arrives.");
  await prisma.basket.delete({ where: { id: basket.id } });
  const next = await prisma.basket.findFirst({ where: { userId: user.id }, orderBy: [{ oneOff: "asc" }, { updatedAt: "desc" }] });
  if (next) await rememberActiveDelivery(next.id);
  return done();
}

/** Move a basket to another of its area's days. Never starts a checkout. */
export async function setDeliveryDay(basketId: string, day: DeliveryDay): Promise<Result> {
  const { user, basket } = await mine(basketId);
  if (!user || !basket) return fail("We couldn't find that basket.");
  const zone = await zoneForUser(user.id);
  if (!zone) return fail("Add your delivery address first, so we know which days we come to you.");
  if (!zone.deliveryDays.includes(day)) return fail(`We don't come to ${zone.name} on that day.`);
  await prisma.basket.update({ where: { id: basket.id }, data: { deliveryDay: day } });
  return done();
}

/**
 * Pause or resume a basket. A running basket comes every week, with a
 * reminder before each delivery; a paused one keeps its produce but stops
 * until it's resumed. Running every week is what membership is for.
 */
export async function setRepeating(basketId: string, on: boolean): Promise<Result> {
  const { user, basket } = await mine(basketId);
  if (!user || !basket) return fail("We couldn't find that basket.");
  if (on && !isMember(user)) return fail("Baskets come every week with a membership.");
  await prisma.basket.update({ where: { id: basket.id }, data: { isStanding: on } });
  return done();
}

/** Skip (or un-skip) one delivery date, any time before it closes. */
export async function skipDate(basketId: string, dateIso: string, skip: boolean): Promise<Result> {
  const { user, basket } = await mine(basketId);
  if (!user || !basket) return fail("We couldn't find that basket.");
  const zone = await zoneForUser(user.id);
  if (!zone) return fail("Add your delivery address first.");
  const date = new Date(dateIso);
  if (Number.isNaN(date.getTime())) return fail("That date didn't look right.");
  if (isClosedDate(date)) return fail("We're not delivering that day, so there's nothing to skip.");
  const cutoff = cutoffFor(date, zone.cutoffHour);
  if (Date.now() >= cutoff.getTime()) return fail("That delivery has already closed.");
  await setDateSkipped(basket, date, cutoff, skip);
  return done();
}

/** Put a past order back in this delivery, replacing what's there ("Order these again"). */
export async function orderAgain(basketId: string, orderId: string): Promise<Result> {
  const { user, basket } = await mine(basketId);
  if (!user || !basket) return fail("We couldn't find that basket.");
  const order = await prisma.order.findFirst({ where: { id: orderId, userId: user.id }, include: { items: true } });
  if (!order) return fail("We couldn't find that order.");
  await prisma.basketItem.deleteMany({ where: { basketId: basket.id } });
  const added = await addLinesToDelivery(basket.id, order.items.map((i) => ({ productId: i.productId, quantity: i.quantity })));
  if (added < order.items.length) {
    revalidatePath("/basket");
    return fail(`${order.items.length - added} of those aren't available this week, so we left them out.`);
  }
  return done();
}

/** An empty order: start from the set we'd suggest for the customer's goal and household. */
export async function startFromGoal(basketId: string): Promise<Result> {
  const { user, basket } = await mine(basketId);
  if (!user || !basket) return fail("We couldn't find that basket.");
  const goalSlug = user.preferences?.primaryGoal ?? MENU_GOALS[0].starterSlug;
  const picks = buildStarterPicks({ goalSlug, producePreferences: user.preferences?.producePreferences ?? [], adults: user.householdAdults, kids: user.householdKids }, await getStarterCandidates());
  if (!picks.length) return fail("We don't have enough in stock to put a set together right now. Browse the shop instead.");
  await addLinesToDelivery(basket.id, picks.map((p) => ({ productId: p.productId, quantity: p.quantity })));
  return done();
}

/** "Cook this week": add whatever a recipe needs that the order doesn't have. */
export async function addRecipeMissing(basketId: string, recipeSlug: string): Promise<Result & { added?: number }> {
  const { user, basket } = await mine(basketId);
  if (!user || !basket) return fail("We couldn't find that basket.");
  const recipe = (await getMenu()).find((r) => r.slug === recipeSlug);
  if (!recipe) return fail("We couldn't find that recipe.");
  const have = new Set((await prisma.basketItem.findMany({ where: { basketId: basket.id }, select: { product: { select: { slug: true } } } })).map((i) => i.product.slug));
  const products = await prisma.product.findMany({ where: { slug: { in: recipe.basket.filter((s) => !have.has(s)) }, ...BUYABLE }, select: { id: true, minOrderQty: true } });
  const added = await addLinesToDelivery(basket.id, products.map((p) => ({ productId: p.id, quantity: p.minOrderQty })));
  revalidatePath("/basket");
  return { ok: true, added };
}

/** Cancel an order before its delivery closes, so the customer can change it and confirm again. */
export async function cancelOrder(orderId: string): Promise<Result> {
  const user = await getCurrentUser();
  if (!user) return fail("Sign in again to change this order.");
  const order = await prisma.order.findFirst({ where: { id: orderId, userId: user.id }, include: { deliveryZone: { select: { cutoffHour: true } }, items: true } });
  if (!order) return fail("We couldn't find that order.");
  if (order.status !== "RECEIVED") return fail("We've already started on this order. Message us and we'll help.");
  const cutoff = cutoffFor(order.deliveryDate, order.deliveryZone?.cutoffHour ?? 18);
  if (Date.now() >= cutoff.getTime()) return fail("This order has closed. Message us and we'll help.");
  // Paid online: the money goes back first. If Paystack won't take the refund, the order stays as it is.
  const refund = await refundOrderOnline(order.id, user.id, "Cancelled by the customer before cutoff");
  if (!refund.ok) return fail(refund.error);
  await prisma.order.update({
    where: { id: order.id },
    data: {
      status: "CANCELLED",
      cancelledAt: new Date(),
      cancelReason: "Cancelled by the customer",
      version: { increment: 1 },
      events: {
        create: {
          kind: "STATUS",
          fromStatus: "RECEIVED",
          toStatus: "CANCELLED",
          actorName: "Customer",
          note: `Cancelled by the customer before cutoff${refund.amount ? ` · ₦${refund.amount.toLocaleString("en-NG")} refunded by ${refund.how}` : ""}`,
        },
      },
    },
  });
  await audit({ actorType: "CUSTOMER", actorId: user.id, action: "order.cancelled_by_customer", targetType: "Order", targetId: order.id, summary: "Cancelled before cutoff" });
  await alertOrderCancelled(order, refund.amount);
  // A one-off delivery emptied at checkout: put the items back so they can be changed and confirmed again.
  const basket = order.basketId ? await ownedDelivery(user.id, order.basketId) : null;
  if (basket && (await prisma.basketItem.count({ where: { basketId: basket.id } })) === 0) {
    await addLinesToDelivery(basket.id, order.items.map((i) => ({ productId: i.productId, quantity: i.quantity })));
  }
  revalidatePath("/basket");
  revalidatePath("/orders");
  return { ok: true };
}

/** The next date this delivery can be ordered for, for the checkout link. */
export async function nextDateFor(basketId: string) {
  const { user, basket } = await mine(basketId);
  if (!user || !basket) return null;
  const cycle = await getDeliveryCycle(basket, await zoneForUser(user.id));
  return cycle.date?.toISOString() ?? null;
}

/** Make sure a signed-in customer has a delivery (used by pages that need one to exist). */
export async function ensureDelivery() {
  const user = await getCurrentUser();
  if (!user) return null;
  const d = await getOrCreateActiveDelivery(user);
  return d.id;
}

/* ------------------------- Kachi's weekly suggestion ------------------------- */

/** Use these changes: her suggested quantities go into the basket. Paying is still theirs. */
export async function applyKachiDraft(draftId: string): Promise<Result & { skipped?: string[] }> {
  const user = await getCurrentUser();
  if (!user) return fail("Sign in again to change your basket.");
  const r = await acceptDraft(user.id, draftId);
  if (!r.ok) return r;
  revalidatePath("/basket");
  return { ok: true, skipped: r.skipped };
}

export async function undoKachiDraft(draftId: string): Promise<Result> {
  const user = await getCurrentUser();
  if (!user) return fail("Sign in again to change your basket.");
  const r = await undoDraft(user.id, draftId);
  return r.ok ? done() : r;
}

/** Keep my basket: the suggestion goes away and nothing changes. */
export async function dismissKachiDraft(draftId: string): Promise<Result> {
  const user = await getCurrentUser();
  if (!user) return fail("Sign in again.");
  const r = await dismissDraft(user.id, draftId);
  return r.ok ? done() : r;
}
