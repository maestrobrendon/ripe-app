import { beforeEach, describe, expect, it, vi } from "vitest";

/* The event offer: one trial basket at member prices, then never again. */

type Row = { status: string; paidAt: Date | null; deliveryDate: Date; deliveredAt: Date | null };
const db = vi.hoisted(() => ({ orders: [] as unknown[] }));

/** Just enough of Prisma's where to run the real conditions against real rows. */
function matches(row: Record<string, unknown>, where: Record<string, unknown>): boolean {
  return Object.entries(where).every(([k, v]) => {
    if (k === "userId") return true;
    if (k === "OR") return (v as Record<string, unknown>[]).some((w) => matches(row, w));
    if (k === "NOT") return !matches(row, v as Record<string, unknown>);
    if (v && typeof v === "object" && !(v instanceof Date)) {
      const c = v as { in?: unknown[]; lt?: Date; not?: null };
      if (c.in) return c.in.includes(row[k]);
      if (c.lt) return (row[k] as Date) < c.lt;
      if ("not" in c) return row[k] !== c.not;
      throw new Error(`unknown condition on ${k}`);
    }
    return row[k] === v;
  });
}

vi.mock("@/lib/prisma", () => ({
  prisma: { order: { count: async ({ where }: { where: Record<string, unknown> }) => (db.orders as Record<string, unknown>[]).filter((o) => matches(o, where)).length } },
}));
vi.mock("@/lib/order-container", () => ({ isMember: (u: { subscriptionTierId: string | null }) => Boolean(u.subscriptionTierId) }));

import { confirmRight, memberPricing } from "./basket-rules";
import { deliveryBase, quoteDelivery } from "./pricing";

const DAY = 86_400_000;
const guest = { id: "u", subscriptionTierId: null, memberPriceTrialAt: new Date() };
const order = (o: Partial<Row> = {}): Row => ({ status: "RECEIVED", paidAt: null, deliveryDate: new Date(Date.now() + 3 * DAY), deliveredAt: null, ...o });

beforeEach(() => {
  db.orders = [];
});

describe("member prices on the event trial basket", () => {
  it("is only for people we marked", async () => {
    expect(await memberPricing(null)).toBeNull();
    expect(await memberPricing({ ...guest, memberPriceTrialAt: null })).toBeNull();
    expect(await memberPricing(guest)).toBe("offer");
  });

  it("leaves members as they are, before and after ordering", async () => {
    const member = { ...guest, subscriptionTierId: "tier" };
    expect(await memberPricing(member)).toBe("member");
    db.orders = [order({ status: "DELIVERED", deliveredAt: new Date() })];
    expect(await memberPricing(member)).toBe("member");
    expect(await memberPricing({ ...member, memberPriceTrialAt: null })).toBe("member");
  });

  it.each(["RECEIVED", "CONFIRMED", "PICKING", "PACKED", "OUT_FOR_DELIVERY", "DELIVERED", "FAILED_DELIVERY"])("is spent by an order that's %s, and the next basket needs a membership", async (status) => {
    db.orders = [order({ status, paidAt: new Date() })];
    expect(await memberPricing(guest)).toBeNull();
    expect(await confirmRight(guest)).toEqual({ ok: false, reason: "trial-used" });
  });

  it("is spent as soon as the order is placed, before it's paid", async () => {
    db.orders = [order()];
    expect(await memberPricing(guest)).toBeNull();
  });

  it("comes back only if that basket never went out", async () => {
    db.orders = [order({ status: "CANCELLED" })];
    expect(await memberPricing(guest)).toBe("offer");
    db.orders = [order({ deliveryDate: new Date(Date.now() - 3 * DAY) })];
    expect(await memberPricing(guest)).toBe("offer");
  });

  it("stays spent when a delivered basket is refunded", async () => {
    db.orders = [order({ status: "REFUNDED", paidAt: new Date(), deliveredAt: new Date() })];
    expect(await memberPricing(guest)).toBeNull();
  });
});

describe("free delivery with the offer", () => {
  it("never costs someone the free delivery they'd have had", () => {
    expect(quoteDelivery(deliveryBase(20_440, 28_130, true), false, 8840, 25_000).fee).toBe(0);
    expect(quoteDelivery(deliveryBase(7_900, 11_250, true), false, 2000, 25_000).fee).toBe(2000);
  });
  it("changes nothing for members and everyone else", () => {
    expect(quoteDelivery(deliveryBase(20_440, 28_130, false), false, 2000, 25_000).fee).toBe(2000);
  });
});
