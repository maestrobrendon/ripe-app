"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { randomBytes } from "crypto";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/session";
import { deliveryBase, hasFreeDelivery, quoteDelivery } from "@/lib/pricing";
import { getSiteSettings } from "@/lib/site-settings";
import { transferReady } from "@/lib/site-settings-schema";
import { paystackReady } from "@/lib/paystack";
import { isBuyable } from "@/lib/product";
import { rateLimit } from "@/lib/rate-limit";
import { isCompletePhone, normalizePhone, phoneVariants } from "@/lib/phone";
import { isMember, ownedDelivery, priceFor, rememberActiveDelivery } from "@/lib/order-container";
import { getDeliveryCycle } from "@/lib/delivery";
import { ADDRESS_SELECT, addressLine, saveAddress, type AddressInput } from "@/lib/addresses";
import { creditBalance } from "@/lib/credit";
import { confirmRight, memberPricing, trialUsed } from "@/lib/basket-rules";
import { addressFee, getLogistics } from "@/lib/delivery-logistics";
import { sendOrderConfirmation } from "@/lib/customer-emails";
import { notify } from "@/lib/notify";
import { alertOrderPlaced } from "@/lib/staff-alerts";
import { appOrigin } from "@/lib/site";
import { formatNaira } from "@/lib/format";
import { basketName, cutoffLabel, longDate, orderRef } from "@/lib/delivery-labels";

// Pay on delivery was retired (30 Oct 2026): an order is paid before it goes out.
export type PaymentChoice = "TRANSFER" | "ONLINE";

export type CheckoutInput = {
  basketId: string;
  /** A saved address, or a new one to save first. */
  addressId: string | null;
  newAddress: AddressInput | null;
  name: string;
  phone: string;
  email: string;
  payment: PaymentChoice;
  useCredit: boolean;
  /** The reference they used for a transfer they've already sent (sign-up's pay step), so staff can match it. */
  reference?: string;
};

export type CheckoutResult = { ok: false; error: string; addressId?: string };

// "Pay online" becomes "Paid online (card ending 4081)" once Paystack confirms it (src/lib/payments.ts).
const PAYMENT_LABEL: Record<PaymentChoice, string> = { TRANSFER: "Bank transfer", ONLINE: "Pay online" };
const TRIAL_USED = "Your trial basket has been used. Become a member to keep your baskets coming every week.";
const LIVE = { notIn: ["CANCELLED", "REFUNDED"] as ("CANCELLED" | "REFUNDED")[] };

/**
 * Place this week's order for one delivery. Prices, the delivery fee, the
 * date and credit are all worked out here, never taken from the page.
 * Nothing is charged here: "Pay now" opens Paystack on the order's page once
 * it exists, or a transfer that staff mark as paid. It's confirmed once paid.
 */
export async function placeOrder(input: CheckoutInput): Promise<CheckoutResult> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Sign in again to place this order." };
  if (!rateLimit(`checkout:user:${user.id}`, 10, 10 * 60 * 1000).ok) return { ok: false, error: "Too many tries. Give it a few minutes and try again." };
  const basket = await ownedDelivery(user.id, input.basketId);
  if (!basket) return { ok: false, error: "We couldn't find that basket. Go back to Home and try again." };
  // A free account confirms one trial basket; after that, baskets are for members.
  if (!(await confirmRight(user)).ok) return { ok: false, error: TRIAL_USED };

  /* Contact */
  const name = input.name.trim().slice(0, 120);
  if (!name) return { ok: false, error: "Add your name, so the rider knows who to ask for." };
  const phone = normalizePhone(input.phone);
  if (!phone || !isCompletePhone(input.phone)) return { ok: false, error: "Add a phone number the rider can call, like 0803 123 4567." };
  const email = input.email.trim().toLowerCase().slice(0, 254);
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { ok: false, error: "That email doesn't look right. Leave it empty if you'd rather not." };

  /* Where */
  let addressId = input.addressId;
  if (input.newAddress) {
    const saved = await saveAddress(user.id, input.newAddress);
    if (!saved.ok) return { ok: false, error: saved.error };
    addressId = saved.id;
  }
  const address = addressId ? await prisma.address.findFirst({ where: { id: addressId, userId: user.id }, select: ADDRESS_SELECT }) : null;
  if (!address) return { ok: false, error: "Pick where we should deliver.", addressId: addressId ?? undefined };
  if (!address.zone.isServed) return { ok: false, error: `We don't deliver to ${address.zone.name} yet. Pick another address.`, addressId: address.id };

  /* When */
  const cycle = await getDeliveryCycle(basket, address.zone);
  if (!cycle.date || !cycle.cutoff) return { ok: false, error: "We couldn't find a delivery date for that area. Message us and we'll sort it.", addressId: address.id };

  /* What */
  const items = await prisma.basketItem.findMany({ where: { basketId: basket.id }, include: { product: true } });
  const lines = items.filter((i) => isBuyable(i.product));
  if (!lines.length) return { ok: false, error: "Nothing in this order is in stock this week. Add something else from the shop.", addressId: address.id };

  // Member prices for members, and once for someone with the event offer.
  const pricing = await memberPricing(user);
  const snapshot = lines.map((i) => ({ productId: i.productId, name: i.product.name, unit: i.product.unit, quantity: i.quantity, unitPrice: priceFor(i.product, pricing !== null) }));
  const subtotal = snapshot.reduce((s, l) => s + l.unitPrice * l.quantity, 0);
  const settings = await getSiteSettings();
  // By distance when Logistics prices that way (the address's own pin, else its area), else the area's flat fee.
  const areaFee = addressFee(address, address.zone, await getLogistics());
  const standard = lines.reduce((s, i) => s + i.product.standardPrice * i.quantity, 0);
  const fee = quoteDelivery(deliveryBase(subtotal, standard, pricing === "offer"), hasFreeDelivery(user.subscriptionTier?.slug), areaFee, settings.delivery.freeThreshold).fee;
  const creditApplied = input.useCredit ? Math.min(await creditBalance(user.id), subtotal + fee) : 0;
  const total = subtotal + fee - creditApplied;

  if (input.payment === "TRANSFER" && !transferReady(settings.transfer)) return { ok: false, error: "Bank transfer isn't available right now. Choose Pay now.", addressId: address.id };
  if (input.payment === "ONLINE" && !paystackReady()) return { ok: false, error: "Paying online isn't available right now. Choose bank transfer, or try again shortly.", addressId: address.id };
  const payment: PaymentChoice = input.payment === "TRANSFER" ? "TRANSFER" : "ONLINE";
  if (payment === "ONLINE" && !paystackReady() && !transferReady(settings.transfer)) return { ok: false, error: "Paying isn't available right now. Try again shortly.", addressId: address.id };

  /* One order per delivery per date */
  const order = await prisma.$transaction(async (tx) => {
    // One trial basket, whatever is tapped twice or open in two tabs: a free
    // account's orders are placed one at a time, and the trial is checked again.
    if (!isMember(user)) {
      await tx.$queryRaw`SELECT 1 FROM "User" WHERE "id" = ${user.id} FOR UPDATE`;
      if (await trialUsed(user.id, tx)) return "trial-used" as const;
    }
    const clash = await tx.order.findFirst({ where: { basketId: basket.id, deliveryDate: cycle.date!, status: LIVE }, select: { id: true } });
    if (clash) return null;
    return tx.order.create({
      data: {
        accessToken: randomBytes(24).toString("base64url"),
        userId: user.id,
        deliveryZoneId: address.zone.id,
        orderType: "BASKET",
        status: "RECEIVED",
        customerName: name,
        customerPhone: phone,
        customerEmail: email || user.email || null,
        address: addressLine(address),
        // Where the stop is, for route planning in Logistics.
        lat: address.lat,
        lng: address.lng,
        geoSource: address.geoSource,
        distanceKm: address.distanceKm,
        landmark: address.landmark,
        deliveryNote: address.instructions,
        altPhone: address.altPhone,
        zoneName: address.zone.name,
        deliveryDate: cycle.date!,
        subtotal,
        deliveryFee: fee,
        creditApplied,
        total,
        // Fully covered by credit (a gift, a reward): nothing left to pay.
        paymentMethod: total === 0 ? "Paid with account credit" : PAYMENT_LABEL[payment],
        paidAt: total === 0 ? new Date() : null,
        itemSnapshot: snapshot,
        basketId: basket.id,
        events: {
          create: {
            kind: "STATUS",
            toStatus: "RECEIVED",
            actorName: "Customer",
            note: `Order placed · ${PAYMENT_LABEL[payment]}${pricing === "offer" ? " · trial basket at member prices (event offer)" : ""}${payment === "TRANSFER" && input.reference ? ` · customer says they've sent it with reference ${input.reference.replace(/[^A-Z0-9-]/gi, "").slice(0, 20)}` : ""}`,
          },
        },
        items: { create: snapshot.map((s) => ({ productId: s.productId, quantity: s.quantity, unitPrice: s.unitPrice })) },
      },
    });
  });
  if (order === "trial-used") return { ok: false, error: TRIAL_USED, addressId: address.id };
  if (!order) return { ok: false, error: "You've already confirmed this basket for that day. It's on Home.", addressId: address.id };

  /* Tidy up around it */
  await Promise.all([
    // A basket keeps its items: next week's delivery starts from the same produce.
    // A one-time order is done once it's confirmed: it empties, ready for next time.
    basket.oneOff
      ? prisma.basketItem.deleteMany({ where: { basketId: basket.id } })
      : basket.deliveryDay !== cycle.day
        ? prisma.basket.update({ where: { id: basket.id }, data: { deliveryDay: cycle.day } })
        : null,
    rememberContact(user, name, phone),
  ]);
  // After a one-time order, Home and the shop go back to the customer's regular basket.
  if (basket.oneOff) {
    const regular = await prisma.basket.findFirst({ where: { userId: user.id, oneOff: false }, orderBy: { updatedAt: "desc" }, select: { id: true } });
    if (regular) await rememberActiveDelivery(regular.id);
  }

  const ref = orderRef(order.id);
  const link = `${appOrigin()}/orders/${order.id}?t=${encodeURIComponent(order.accessToken)}`;
  const payLine =
    payment === "TRANSFER"
      ? `Please transfer ${formatNaira(total)} to ${settings.transfer.accountName}, ${settings.transfer.bankName} ${settings.transfer.accountNumber}, with ${ref} as the reference.`
      : payment === "ONLINE"
        ? `Pay ${formatNaira(total)} online from your order page if you haven't yet: ${link}`
        : `Pay ${formatNaira(total)} to confirm it: ${link}`;
  await Promise.all([
    sendOrderConfirmation({ ...order, items: snapshot.map((s) => ({ name: s.name, quantity: s.quantity })) }).catch(() => {}),
    alertOrderPlaced({ ...order, items: snapshot, payment }),
    notify({
      userId: user.id,
      kind: "order.placed",
      dedupeKey: `order.placed:${order.id}`,
      whatsapp: {
        to: phone,
        text: `Basket: ${basketName(basket)} is ${total === 0 ? "confirmed" : "booked in"} for ${longDate(cycle.date)}, 9am to 5pm (order ${ref}). ${snapshot.length} items, ${formatNaira(total)}. ${payLine} You can change it until ${cutoffLabel(cycle.cutoff)}. ${link}`,
      },
    }).catch(() => {}),
  ]);

  revalidatePath("/basket");
  revalidatePath("/orders");
  // "Pay now": the order page opens Paystack straight away.
  redirect(`/orders/${order.id}?placed=1${payment === "ONLINE" ? "&pay=1" : ""}`);
}

/** Fill in the account's name and phone from the order if they were missing. */
async function rememberContact(user: { id: string; name: string | null; phone: string | null }, name: string, phone: string) {
  const data: { name?: string; phone?: string } = {};
  if (!user.name?.trim()) data.name = name;
  if (!user.phone) {
    const taken = await prisma.user.findFirst({ where: { phone: { in: phoneVariants(phone) }, NOT: { id: user.id } }, select: { id: true } });
    if (!taken) data.phone = phone;
  }
  if (Object.keys(data).length) await prisma.user.update({ where: { id: user.id }, data });
}
