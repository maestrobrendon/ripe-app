import "server-only";
import { randomBytes } from "crypto";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { initializeTransaction, paystackReady, refundTransaction, verifyTransaction, type StartedPayment } from "@/lib/paystack";
import { activatePlan } from "@/lib/plans";
import { audit } from "@/lib/admin/audit";
import { sendPaymentReceipt } from "@/lib/customer-emails";
import { notify } from "@/lib/notify";
import { appOrigin } from "@/lib/site";
import { formatNaira } from "@/lib/format";
import { orderRef } from "@/lib/delivery-labels";
import { missedPayment } from "@/lib/order-copy";
import { alertOwners } from "@/lib/admin/alerts";
import { alertOrderPaid, alertPaymentMismatch, alertSale } from "@/lib/staff-alerts";
import { deliverGift } from "@/lib/gifts";

/*
 * Online payments, through Paystack. Two things are paid for: an order (any
 * order that isn't paid yet, whatever was chosen at checkout), and a month of
 * membership. Starting one writes a PENDING Payment and opens Paystack's
 * checkout; nothing is ever charged without the customer completing it there.
 *
 * A payment counts only once Paystack confirms it (settlePayment): the amount
 * and currency must match what we asked for. It is settled by whichever comes
 * first, the page that took the payment or Paystack's webhook, and settling
 * twice changes nothing. Membership is still never renewed automatically: each
 * month is a payment the member chooses to make.
 */

/** Refreshes a page's cache; outside a request (a script) there's nothing to refresh. */
function refresh(...paths: string[]) {
  for (const p of paths) {
    try {
      revalidatePath(p);
    } catch {
      /* no request context */
    }
  }
}

const PAYABLE_STATUSES = ["RECEIVED", "CONFIRMED", "PICKING", "PACKED", "OUT_FOR_DELIVERY", "DELIVERED", "FAILED_DELIVERY"] as const;

function newReference() {
  return `BSK-PAY-${randomBytes(6).toString("hex").toUpperCase()}`;
}

/** How Paystack's channel reads to a customer. */
export function channelLabel(channel: string | null, last4?: string | null): string {
  switch (channel) {
    case "card":
      return last4 ? `card ending ${last4}` : "card";
    case "bank":
      return "bank account";
    case "bank_transfer":
      return "bank transfer";
    case "ussd":
      return "USSD";
    default:
      return "Paystack";
  }
}

/**
 * Paystack needs an email for every payment, but a customer can sign up with
 * just a phone number. They pay under an address of their own on our domain
 * (one each, so Paystack never mixes two customers up); our receipt is
 * skipped, and the order page and WhatsApp say it's paid.
 */
const payerEmail = (email: string | null | undefined, userId: string) => email || `customer-${userId}@getbasket.ng`;

export type StartResult = ({ ok: true } & StartedPayment & { publicKey: string }) | { ok: false; error: string };

function started(p: StartedPayment): StartResult {
  return { ok: true, ...p, publicKey: process.env.NEXT_PUBLIC_PAYSTACK_PUBLIC_KEY ?? "" };
}

/** Opens a payment for what's still owed on one of the customer's orders. */
export async function startOrderPayment(userId: string, orderId: string): Promise<StartResult> {
  if (!paystackReady()) return { ok: false, error: "Paying online isn't available right now. Try again shortly, or pay by transfer." };
  const order = await prisma.order.findFirst({
    where: { id: orderId, userId },
    select: { id: true, total: true, paidAt: true, status: true, paymentMethod: true, deliveryDate: true, customerEmail: true, accessToken: true, user: { select: { email: true } } },
  });
  if (!order) return { ok: false, error: "We couldn't find that order." };
  if (order.paidAt) return { ok: false, error: "This order is already paid." };
  if (!(PAYABLE_STATUSES as readonly string[]).includes(order.status)) return { ok: false, error: "This order can't be paid for any more." };
  if (order.total <= 0) return { ok: false, error: "There's nothing left to pay on this order." };
  // Its day has gone and it never went out: don't take money for it.
  if (missedPayment(order)) return { ok: false, error: "This order's delivery day has passed. Confirm your basket again for the next one." };
  const email = payerEmail(order.customerEmail ?? order.user?.email, userId);

  // They may have paid already (a transfer that landed after the window was
  // closed): check the last attempt with Paystack before opening another.
  const last = await prisma.payment.findFirst({ where: { orderId: order.id, status: "PENDING" }, orderBy: { createdAt: "desc" }, select: { reference: true } });
  if (last && (await settlePayment(last.reference, "page")).ok) return { ok: false, error: "Your earlier payment has come through, so this order is paid. Refresh to see it." };

  const reference = newReference();
  await prisma.payment.create({ data: { reference, kind: "ORDER", amount: order.total, userId, orderId: order.id } });
  try {
    return started(
      await initializeTransaction({
        email,
        amount: order.total,
        reference,
        callbackUrl: `${appOrigin()}/api/payments/paystack/callback`,
        metadata: { kind: "ORDER", orderId: order.id, order: orderRef(order.id) },
      }),
    );
  } catch (e) {
    await prisma.payment.update({ where: { reference }, data: { status: "FAILED", failureReason: String((e as Error).message).slice(0, 300) } });
    return { ok: false, error: "We couldn't open the payment just now. Try again in a moment." };
  }
}

/** Opens a payment for one month of a plan. The plan starts the moment it's confirmed. */
export async function startMembershipPayment(userId: string, tierId: string): Promise<StartResult> {
  if (!paystackReady()) return { ok: false, error: "Paying online isn't available right now." };
  const [user, tier] = await Promise.all([
    prisma.user.findUnique({ where: { id: userId }, select: { email: true } }),
    prisma.subscriptionTier.findUnique({ where: { id: tierId }, select: { id: true, name: true, monthlyFee: true } }),
  ]);
  if (!user || !tier) return { ok: false, error: "We couldn't find that plan." };
  if (tier.monthlyFee <= 0) return { ok: false, error: "This plan is free: there's nothing to pay." };

  const reference = newReference();
  await prisma.payment.create({ data: { reference, kind: "MEMBERSHIP", amount: tier.monthlyFee, userId, tierId: tier.id } });
  try {
    return started(
      await initializeTransaction({
        email: payerEmail(user.email, userId),
        amount: tier.monthlyFee,
        reference,
        callbackUrl: `${appOrigin()}/api/payments/paystack/callback`,
        metadata: { kind: "MEMBERSHIP", tierId: tier.id, plan: tier.name },
      }),
    );
  } catch (e) {
    await prisma.payment.update({ where: { reference }, data: { status: "FAILED", failureReason: String((e as Error).message).slice(0, 300) } });
    return { ok: false, error: "We couldn't open the payment just now. Try again in a moment." };
  }
}

/** Opens a payment for a gift basket the customer is sending. */
export async function startGiftPayment(userId: string, giftId: string): Promise<StartResult> {
  if (!paystackReady()) return { ok: false, error: "Paying online isn't available right now." };
  const gift = await prisma.gift.findFirst({ where: { id: giftId, senderId: userId, status: "PENDING" }, include: { sender: { select: { email: true } } } });
  if (!gift) return { ok: false, error: "We couldn't find that gift. Start again." };
  const reference = newReference();
  await prisma.payment.create({ data: { reference, kind: "GIFT", amount: gift.amount, userId, giftId: gift.id } });
  try {
    return started(
      await initializeTransaction({
        email: payerEmail(gift.sender.email, userId),
        amount: gift.amount,
        reference,
        callbackUrl: `${appOrigin()}/api/payments/paystack/callback`,
        metadata: { kind: "GIFT", giftId: gift.id, for: gift.recipientName },
      }),
    );
  } catch (e) {
    await prisma.payment.update({ where: { reference }, data: { status: "FAILED", failureReason: String((e as Error).message).slice(0, 300) } });
    return { ok: false, error: "We couldn't open the payment just now. Try again in a moment." };
  }
}

export type Settled =
  | { ok: true; kind: "ORDER" | "MEMBERSHIP" | "GIFT"; orderId: string | null; accessToken: string | null; alreadySettled: boolean; giftCode?: string }
  | { ok: false; status: "PENDING" | "FAILED" | "ABANDONED" | "UNKNOWN"; message: string; orderId: string | null };

/**
 * Asks Paystack what happened to a payment and records it. Safe to call any
 * number of times, from the page, the redirect or the webhook.
 */
export async function settlePayment(reference: string, source: "page" | "callback" | "webhook"): Promise<Settled> {
  const payment = await prisma.payment.findUnique({
    where: { reference },
    include: { order: { select: { id: true, accessToken: true, customerName: true, customerEmail: true, customerPhone: true, zoneName: true, deliveryDate: true, total: true, paidAt: true } }, tier: true, gift: true, user: { select: { email: true, name: true, phone: true } } },
  });
  if (!payment) return { ok: false, status: "UNKNOWN", message: "We don't recognise that payment.", orderId: null };
  const orderId = payment.orderId;
  if (payment.status === "SUCCESS") return { ok: true, kind: payment.kind, orderId, accessToken: payment.order?.accessToken ?? null, alreadySettled: true, giftCode: payment.gift?.code };

  let tx;
  try {
    tx = await verifyTransaction(reference);
  } catch {
    return { ok: false, status: "PENDING", message: "We couldn't check with Paystack just now. If you've paid, it will show here shortly.", orderId };
  }

  if (tx.status !== "success") {
    // Paystack calls a payment that was opened but not finished "abandoned" until it's paid, and the
    // customer may still be paying (a transfer can take minutes), so only a failure is final.
    const failed = tx.status === "failed" || tx.status === "reversed";
    if (failed) await prisma.payment.updateMany({ where: { reference, status: "PENDING" }, data: { status: "FAILED", failureReason: tx.gatewayResponse?.slice(0, 300) } });
    return {
      ok: false,
      status: failed ? "FAILED" : "PENDING",
      message: failed
        ? tx.gatewayResponse
          ? `The payment didn't go through: ${tx.gatewayResponse}. Nothing was charged; you can try again.`
          : "The payment didn't go through. Nothing was charged; you can try again."
        : tx.status === "abandoned"
          ? "The payment isn't finished yet. Nothing has been charged."
          : "Your payment is still processing. It will show here once your bank confirms it.",
      orderId,
    };
  }

  // Paid, but for the right amount? Anything short is left for staff to look at.
  if (tx.currency !== "NGN" || Math.round(tx.amount) < payment.amount) {
    const { count } = await prisma.payment.updateMany({ where: { reference, status: "PENDING" }, data: { status: "FAILED", failureReason: `Paid ${tx.currency} ${tx.amount}, expected NGN ${payment.amount}` } });
    await audit({ actorType: "SYSTEM", action: "payment.mismatch", targetType: "Payment", targetId: payment.id, summary: `Paystack ${reference}: paid ${tx.currency} ${tx.amount}, expected NGN ${payment.amount}` }).catch(() => {});
    if (count) await alertPaymentMismatch(reference, `${tx.currency} ${tx.amount}`, payment.amount, orderId);
    return { ok: false, status: "FAILED", message: "That payment didn't match the amount due. We'll look into it and be in touch.", orderId };
  }

  const how = channelLabel(tx.channel, tx.cardLast4);
  const paidAt = tx.paidAt ?? new Date();
  // Only the first caller to flip it from PENDING applies its effect. An order
  // is marked paid in the same transaction, so the two can never disagree.
  // Money for an order that's already paid, or was cancelled, needs giving back.
  let refundDue: "already paid" | "cancelled" | null = null;
  const applied = await prisma.$transaction(async (db) => {
    const { count } = await db.payment.updateMany({
      where: { reference, status: { not: "SUCCESS" } },
      data: { status: "SUCCESS", paidAt, channel: tx.channel, cardLast4: tx.cardLast4, gatewayId: String(tx.id), failureReason: null },
    });
    if (count === 0) return false;
    if (payment.kind === "ORDER" && orderId) {
      const marked = await db.order.updateMany({ where: { id: orderId, paidAt: null }, data: { paidAt, paymentMethod: `Paid online (${how})`, version: { increment: 1 } } });
      const now = await db.order.findUnique({ where: { id: orderId }, select: { status: true } });
      if (marked.count === 0) refundDue = "already paid";
      else if (now?.status === "CANCELLED" || now?.status === "REFUNDED") refundDue = "cancelled";
      await db.orderEvent.create({
        data: {
          orderId,
          kind: "NOTE",
          actorName: "Paystack",
          note: `Paid ${formatNaira(payment.amount)} online by ${how} · Paystack ${reference}${refundDue ? ` · REFUND NEEDED: this order was ${refundDue}` : ""}`,
        },
      });
    }
    return true;
  });
  if (!applied) return { ok: true, kind: payment.kind, orderId, accessToken: payment.order?.accessToken ?? null, alreadySettled: true, giftCode: payment.gift?.code };

  if (payment.kind === "ORDER" && payment.order) {
    const order = payment.order;
    if (refundDue) {
      await alertOwners("A payment needs refunding", [
        `${formatNaira(payment.amount)} came in for order ${orderRef(order.id)}, which was ${refundDue}.`,
        `Refund it in Paystack: reference ${reference}.`,
      ]).catch(() => {});
    }
    const link = `${appOrigin()}/orders/${order.id}?t=${encodeURIComponent(order.accessToken)}`;
    await Promise.all([
      sendPaymentReceipt(order.customerEmail ?? payment.user.email, { amount: payment.amount, what: `order ${orderRef(order.id)}`, how, reference, link, linkLabel: "See your order" }).catch(() => {}),
      notify({
        userId: payment.userId,
        kind: "order.paid",
        dedupeKey: `order.paid:${reference}`,
        whatsapp: order.customerPhone ? { to: order.customerPhone, text: `Basket: we've received ${formatNaira(payment.amount)} for order ${orderRef(order.id)}. Thank you. ${link}` } : undefined,
      }).catch(() => {}),
      // One that needs refunding had its own alert above: "ready to pack" would be wrong.
      refundDue ? null : alertOrderPaid(order, how, payment.amount),
    ]);
    refresh(`/orders/${order.id}`, "/orders", "/basket");
  }

  if (payment.kind === "MEMBERSHIP" && payment.tier) {
    const pending = await prisma.planRequest.findFirst({ where: { userId: payment.userId, tierId: payment.tier.id, status: "PENDING" }, orderBy: { createdAt: "desc" } });
    await activatePlan(payment.userId, payment.tier.id, pending?.deliveryDay ?? null);
    if (pending) await prisma.planRequest.update({ where: { id: pending.id }, data: { status: "APPROVED", decidedAt: new Date(), decidedNote: `Paid online · Paystack ${reference}` } });
    await Promise.all([
      sendPaymentReceipt(payment.user.email, {
        amount: payment.amount,
        what: `a month of ${payment.tier.name}`,
        how,
        reference,
        link: `${appOrigin()}/basket`,
        linkLabel: "Open your basket",
      }).catch(() => {}),
      alertSale(`a month of ${payment.tier.name}`, payment.amount, how, { id: payment.userId, ...payment.user }),
    ]);
    refresh("/account", "/subscribe", "/basket");
  }

  if (payment.kind === "GIFT" && payment.gift) {
    await prisma.gift.updateMany({ where: { id: payment.gift.id, status: "PENDING" }, data: { status: "ACTIVE", paidAt } });
    await deliverGift(payment.gift.id).catch(() => {});
    await Promise.all([
      sendPaymentReceipt(payment.user.email, {
        amount: payment.amount,
        what: `a gift basket for ${payment.gift.recipientName}`,
        how,
        reference,
        link: `${appOrigin()}/gift/${payment.gift.code}`,
        linkLabel: "See the gift",
      }).catch(() => {}),
      alertSale("a gift basket", payment.amount, how, { id: payment.userId, ...payment.user }),
    ]);
    refresh("/gift", "/account");
  }

  await audit({ actorType: "SYSTEM", action: "payment.received", targetType: "Payment", targetId: payment.id, summary: `${formatNaira(payment.amount)} ${payment.kind.toLowerCase()} payment by ${how} (${source})` }).catch(() => {});
  return { ok: true, kind: payment.kind, orderId, accessToken: payment.order?.accessToken ?? null, alreadySettled: false, giftCode: payment.gift?.code };
}

export type RefundResult = { ok: true; amount: number; how: string } | { ok: false; error: string } | { ok: true; amount: 0; how: null };

/**
 * Sends back whatever was paid online for an order that won't be delivered
 * (the customer cancelled before cutoff), through Paystack, to the card or
 * account they paid with, and records it. Nothing paid online: nothing to do.
 */
export async function refundOrderOnline(orderId: string, userId: string | null, reason: string): Promise<RefundResult> {
  const payment = await prisma.payment.findFirst({ where: { orderId, status: "SUCCESS" }, orderBy: { paidAt: "desc" } });
  const amount = payment ? payment.amount - payment.refundedAmount : 0;
  if (!payment || amount <= 0) return { ok: true, amount: 0, how: null };
  try {
    await refundTransaction(payment.reference, amount, `${orderRef(orderId)}: ${reason}`);
  } catch (e) {
    await audit({ actorType: "SYSTEM", action: "payment.refund_failed", targetType: "Payment", targetId: payment.id, summary: String((e as Error).message).slice(0, 200) }).catch(() => {});
    return { ok: false, error: "We couldn't start your refund just now, so the order is unchanged. Message us and we'll sort it straight away." };
  }
  const how = `Paystack, back to the ${payment.channel === "card" ? "card" : "account"} you paid with`;
  await prisma.$transaction([
    prisma.payment.update({ where: { id: payment.id }, data: { refundedAmount: { increment: amount } } }),
    prisma.creditRecord.create({ data: { kind: "REFUND", userId, orderId, amount, method: how, reason: reason.slice(0, 300), staffName: "Automatic" } }),
  ]);
  return { ok: true, amount, how };
}

/** The last month of membership the customer paid for online, if any. */
export function lastMembershipPayment(userId: string) {
  return prisma.payment.findFirst({ where: { userId, kind: "MEMBERSHIP", status: "SUCCESS" }, orderBy: { paidAt: "desc" }, include: { tier: { select: { name: true } } } });
}
