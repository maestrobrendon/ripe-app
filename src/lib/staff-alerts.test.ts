import { beforeEach, describe, expect, it, vi } from "vitest";

/* Who hears about an order, a payment or a problem, and what it tells them to do. */

type Sent = { to: string | string[]; subject: string; html: string; text: string };
const h = vi.hoisted(() => ({
  sent: [] as Sent[],
  emailFails: false,
  ownersFail: false,
  payment: {} as Record<string, unknown>,
  tx: {} as Record<string, unknown>,
  orderPaidAlready: false,
  orderStatus: "RECEIVED",
}));

vi.mock("@/lib/email", () => ({
  sendEmail: async (m: Sent) => {
    if (h.emailFails) throw new Error("email is down");
    h.sent.push(m);
    return true;
  },
}));
vi.mock("@/lib/site-settings", () => ({
  getSiteSettings: async () => ({ support: { email: "Hello@getbasket.ng", whatsapp: "2348000000000" } }),
}));
vi.mock("@/lib/prisma", () => {
  const payment = {
    findUnique: async () => h.payment,
    updateMany: async ({ data }: { data: { status: string } }) => {
      if (h.payment.status === "SUCCESS" || h.payment.status === "FAILED") return { count: 0 };
      h.payment = { ...h.payment, status: data.status };
      return { count: 1 };
    },
  };
  const order = { updateMany: async () => ({ count: h.orderPaidAlready ? 0 : 1 }), findUnique: async () => ({ status: h.orderStatus }) };
  const db = { payment, order, orderEvent: { create: async () => ({}) }, planRequest: { findFirst: async () => null } };
  return {
    prisma: {
      ...db,
      $transaction: async (f: (t: typeof db) => unknown) => f(db),
      staffUser: {
        findMany: async () => {
          if (h.ownersFail) throw new Error("db");
          return [{ email: "owner@example.com" }, { email: "hello@getbasket.ng" }];
        },
      },
    },
  };
});
vi.mock("@/lib/paystack", () => ({ verifyTransaction: async () => h.tx, initializeTransaction: vi.fn(), refundTransaction: vi.fn(), paystackReady: () => true }));
vi.mock("@/lib/plans", () => ({ activatePlan: async () => {} }));
vi.mock("@/lib/gifts", () => ({ deliverGift: async () => {} }));
vi.mock("@/lib/admin/audit", () => ({ audit: async () => {} }));
vi.mock("@/lib/notify", () => ({ notify: async () => {} }));

import { settlePayment } from "./payments";
import { alertIssue, alertOrderCancelled, alertOrderPlaced } from "./staff-alerts";

const order = {
  id: "cm0000000000abcd1234",
  accessToken: "secret-token",
  customerName: "Ada\nObi",
  customerPhone: "+2348031234567",
  customerEmail: "ada@example.com",
  zoneName: "Lekki Phase 1",
  deliveryDate: new Date("2027-01-07T00:00:00Z"),
  total: 8400,
  paidAt: null as Date | null,
};
const placed = { ...order, items: [{ name: "Cucumber", quantity: 2 }, { name: "Pear", quantity: 4 }], payment: "ONLINE" as const };
/** The team's emails; customers get theirs from the same sender. */
const team = () => h.sent.filter((m) => Array.isArray(m.to));

beforeEach(() => {
  process.env.ADMIN_HOST = "admin.example.com";
  process.env.APP_ORIGIN = "https://shop.example.com";
  process.env.VERCEL_ENV = "production";
  Object.assign(h, { sent: [], emailFails: false, ownersFail: false, orderPaidAlready: false, orderStatus: "RECEIVED" });
  h.payment = { id: "p", kind: "ORDER", status: "PENDING", amount: 8400, orderId: order.id, userId: "u", order, tier: null, gift: null, user: { name: "Ada Obi", email: "ada@example.com", phone: null } };
  h.tx = { status: "success", currency: "NGN", amount: 8400, channel: "card", cardLast4: "4081", id: 1, paidAt: new Date() };
});

describe("a new order", () => {
  it("reaches every owner and the shop's inbox once, in one email", async () => {
    await alertOrderPlaced(placed);
    expect(h.sent).toHaveLength(1);
    expect(h.sent[0].to).toEqual(["owner@example.com", "hello@getbasket.ng"]);
  });

  it("says who, where, when, what and how much, and opens the order in the admin", async () => {
    await alertOrderPlaced(placed);
    const { subject, text } = h.sent[0];
    expect(subject).toBe("New order: ₦8,400 for Thu 7 Jan (Ada Obi)");
    for (const s of ["Ada Obi", "+2348031234567", "Lekki Phase 1", "Thursday 7 Jan", "Cucumber × 2, Pear × 4", "₦8,400", `https://admin.example.com/orders/${order.id}`]) expect(text).toContain(s);
  });

  it("never carries the customer's private order link or email address", async () => {
    await alertOrderPlaced(placed);
    expect(h.sent[0].html).not.toContain("secret-token");
    expect(h.sent[0].html).not.toContain("ada@example.com");
  });

  it("says what has to happen before packing", async () => {
    await alertOrderPlaced(placed);
    await alertOrderPlaced({ ...placed, payment: "TRANSFER" });
    await alertOrderPlaced({ ...placed, paidAt: new Date() });
    expect(h.sent[0].text).toContain("wait for that before packing");
    expect(h.sent[1].text).toContain("Check the money has arrived");
    expect(h.sent[2].text).toContain("ready to pack");
  });

  it("is marked as a test anywhere but the live site", async () => {
    delete process.env.VERCEL_ENV;
    await alertOrderPlaced(placed);
    expect(h.sent[0].subject).toMatch(/^\[Test\] /);
  });

  it("still reaches the shop's inbox if the owners can't be read", async () => {
    h.ownersFail = true;
    await alertOrderPlaced(placed);
    expect(h.sent[0].to).toEqual(["hello@getbasket.ng"]);
  });

  it("never breaks the order when it can't be sent", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    h.emailFails = true;
    await expect(alertOrderPlaced(placed)).resolves.toBeUndefined();
    h.emailFails = false;
    delete process.env.ADMIN_HOST;
    await expect(alertOrderPlaced(placed)).resolves.toBeUndefined();
  });
});

describe("a payment", () => {
  it("tells the team once, however many times Paystack is checked", async () => {
    expect((await settlePayment("BSK-PAY-1", "page")).ok).toBe(true);
    expect((await settlePayment("BSK-PAY-1", "webhook")).ok).toBe(true);
    expect(team()).toHaveLength(1);
    expect(team()[0].subject).toBe("Paid: ₦8,400 for Thu 7 Jan (Ada Obi)");
    expect(team()[0].text).toContain("ready to pack");
  });

  it("says nothing while it isn't finished", async () => {
    h.tx = { ...h.tx, status: "abandoned" };
    await settlePayment("BSK-PAY-1", "page");
    expect(h.sent).toHaveLength(0);
  });

  it("never says ready to pack for an order that was cancelled or already paid", async () => {
    h.orderStatus = "CANCELLED";
    await settlePayment("BSK-PAY-1", "webhook");
    expect(h.sent.some((m) => m.subject.includes("needs refunding"))).toBe(true);
    expect(h.sent.some((m) => m.text.includes("ready to pack"))).toBe(false);
  });

  it("flags the wrong amount once", async () => {
    h.tx = { ...h.tx, amount: 100 };
    await settlePayment("BSK-PAY-1", "page");
    await settlePayment("BSK-PAY-1", "webhook");
    expect(team()).toHaveLength(1);
    expect(team()[0].subject).toBe("A payment didn't match the amount due");
  });

  it("covers memberships", async () => {
    h.payment = { ...h.payment, kind: "MEMBERSHIP", orderId: null, order: null, tier: { id: "t", name: "Basket Plus" } };
    await settlePayment("BSK-PAY-1", "page");
    expect(team()[0].subject).toBe("Paid: ₦8,400 for a month of Basket Plus (Ada Obi)");
  });
});

describe("a cancellation and a problem", () => {
  it("says not to pack it, and whether money is going back", async () => {
    await alertOrderCancelled(order, 8400);
    await alertOrderCancelled(order, 0);
    expect(h.sent[0].text).toContain("₦8,400 is going back");
    expect(h.sent[1].text).toContain("If they paid by transfer, send it back");
  });

  it("passes on what the customer said, safely", async () => {
    await alertIssue(order, { label: "Something was damaged", items: ["Pear"], note: "<b>two</b> were bruised", photos: 1 });
    expect(h.sent[0].text).toContain("<b>two</b> were bruised");
    expect(h.sent[0].html).toContain("&lt;b&gt;two&lt;/b&gt;");
    expect(h.sent[0].subject).toContain("Something was damaged");
  });
});
