import "server-only";
import { alertTeam } from "@/lib/admin/alerts";
import { adminOrigin } from "@/lib/admin/config";
import { longDate, orderRef, shortDate } from "@/lib/delivery-labels";
import { formatNaira } from "@/lib/format";

/*
 * What the team hears about the moment it happens: an order, a payment, a
 * cancellation, a membership request, a problem. Each one says what to do
 * next and opens the right page in the admin.
 *
 * They carry the name, phone and area, enough to act on. The street address,
 * gate notes and email stay in the admin, where seeing them is logged.
 * Every function swallows its failures: an alert that doesn't go out must
 * never undo, or slow down with an error, what the customer just did.
 */

type OrderForAlert = {
  id: string;
  customerName: string;
  customerPhone: string;
  zoneName: string;
  deliveryDate: Date;
  total: number;
};

/** A customer types their own name, so it's kept to one short line in a subject. */
const oneLine = (s: string) => s.replace(/\s+/g, " ").trim().slice(0, 60);
const orderButton = (id: string) => ({ href: `${adminOrigin()}/orders/${id}`, label: "Open the order" });
const who = (o: OrderForAlert): [string, string][] => [
  ["Customer", oneLine(o.customerName)],
  ["Phone", o.customerPhone],
  ["Area", o.zoneName],
  ["Deliver", longDate(o.deliveryDate)],
];

async function quietly(send: () => Promise<void>): Promise<void> {
  try {
    await send();
  } catch (err) {
    console.error(JSON.stringify({ scope: "staff-alert", error: err instanceof Error ? err.message : String(err) }));
  }
}

export function alertOrderPlaced(o: OrderForAlert & { paidAt: Date | null; items: { name: string; quantity: number }[]; payment: "TRANSFER" | "ONLINE" }) {
  return quietly(() => {
    const next = o.paidAt
      ? "It's fully paid with account credit, so it's ready to pack."
      : o.payment === "TRANSFER"
        ? "They chose bank transfer. Check the money has arrived, then mark the order as paid."
        : "They chose to pay online. You'll get a second email when the payment comes in, so wait for that before packing.";
    return alertTeam(`New order: ${formatNaira(o.total)} for ${shortDate(o.deliveryDate)} (${oneLine(o.customerName)})`, {
      tag: o.paidAt ? { label: "New order · paid", tone: "mint" } : { label: "New order · not paid yet", tone: "sun" },
      heading: `New order ${orderRef(o.id)}`,
      paragraphs: [next],
      rows: [...who(o), ["Items", o.items.map((i) => `${i.name} × ${i.quantity}`).join(", ")], ["Total", formatNaira(o.total)]],
      button: orderButton(o.id),
    });
  });
}

export function alertOrderPaid(o: OrderForAlert, how: string, amount: number) {
  return quietly(() =>
    alertTeam(`Paid: ${formatNaira(amount)} for ${shortDate(o.deliveryDate)} (${oneLine(o.customerName)})`, {
      tag: { label: "Payment received", tone: "mint" },
      heading: `Order ${orderRef(o.id)} is paid`,
      paragraphs: ["The money has come in through Paystack, so this order is ready to pack."],
      rows: [...who(o), ["Paid", `${formatNaira(amount)} by ${how}`]],
      button: orderButton(o.id),
    }),
  );
}

export function alertOrderCancelled(o: OrderForAlert, refunded: number) {
  return quietly(() =>
    alertTeam(`Cancelled: order for ${shortDate(o.deliveryDate)} (${oneLine(o.customerName)})`, {
      tag: { label: "Order cancelled", tone: "ember" },
      heading: `Order ${orderRef(o.id)} was cancelled`,
      paragraphs: [
        "The customer cancelled it before the cutoff. Don't pack it.",
        refunded > 0 ? `${formatNaira(refunded)} is going back to them through Paystack. There's nothing for you to do.` : "Nothing was paid online, so there's no Paystack refund. If they paid by transfer, send it back.",
      ],
      rows: who(o),
      button: orderButton(o.id),
    }),
  );
}

/** A membership or a gift: money in, nothing to pack yet. */
export function alertSale(what: string, amount: number, how: string, customer: { id: string; name: string; phone: string | null }) {
  return quietly(() =>
    alertTeam(`Paid: ${formatNaira(amount)} for ${oneLine(what)} (${oneLine(customer.name)})`, {
      tag: { label: "Payment received", tone: "mint" },
      heading: `${oneLine(customer.name)} paid for ${oneLine(what)}`,
      paragraphs: ["It's already active. There's nothing for you to do."],
      rows: [["Customer", oneLine(customer.name)], ["Phone", customer.phone ?? "Not given"], ["Paid", `${formatNaira(amount)} by ${how}`]],
      button: { href: `${adminOrigin()}/customers/${customer.id}`, label: "Open the customer" },
    }),
  );
}

export function alertPlanRequested(tier: { name: string; monthlyFee: number }, customer: { name: string; phone: string | null }) {
  return quietly(() =>
    alertTeam(`Membership request: ${tier.name} (${oneLine(customer.name)})`, {
      tag: { label: "Membership request", tone: "violet" },
      heading: `${oneLine(customer.name)} wants to join ${tier.name}`,
      paragraphs: ["Send them the payment details, then approve the request once the money arrives. We promised to reply within one working day."],
      rows: [["Customer", oneLine(customer.name)], ["Phone", customer.phone ?? "Not given"], ["Price", `${formatNaira(tier.monthlyFee)} a month`]],
      button: { href: `${adminOrigin()}/subscriptions`, label: "Open the request" },
    }),
  );
}

export function alertIssue(o: OrderForAlert, issue: { label: string; items: string[]; note: string; photos: number }) {
  return quietly(() =>
    alertTeam(`Problem with ${orderRef(o.id)}: ${issue.label} (${oneLine(o.customerName)})`, {
      tag: { label: "Customer problem", tone: "ember" },
      heading: `${oneLine(o.customerName)} reported a problem`,
      paragraphs: ["Get back to them, then resolve it on the order with credit or a redelivery."],
      quote: issue.note || undefined,
      rows: [
        ["What", issue.label],
        ...(issue.items.length ? [["Items", issue.items.join(", ")] as [string, string]] : []),
        ...(issue.photos ? [["Photos", `${issue.photos}, on the order in the admin`] as [string, string]] : []),
        ...who(o),
      ],
      button: orderButton(o.id),
    }),
  );
}

/** Money arrived for the wrong amount: the order is still unpaid and someone has to look. */
export function alertPaymentMismatch(reference: string, paid: string, expected: number, orderId: string | null) {
  return quietly(() =>
    alertTeam("A payment didn't match the amount due", {
      tag: { label: "Check this payment", tone: "ember" },
      heading: "A payment came in for the wrong amount",
      paragraphs: ["We told the customer we'd look into it. Find it in Paystack by its reference, then refund it or contact them."],
      rows: [["Paid", paid], ["Expected", formatNaira(expected)], ["Paystack reference", reference]],
      button: orderId ? orderButton(orderId) : { href: adminOrigin(), label: "Open the admin" },
    }),
  );
}
