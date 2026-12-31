import { describe, expect, it } from "vitest";
import { missedPayment } from "./order-copy";

const DAY = 86_400_000;
const order = { paidAt: null, paymentMethod: "Pay online", status: "RECEIVED" as const };

describe("paying for an order late", () => {
  it("stops once its delivery day has gone", () => {
    expect(missedPayment({ ...order, deliveryDate: new Date(Date.now() - 2 * DAY) })).toBe(true);
  });
  it("stays open until then, and never applies to a paid order", () => {
    expect(missedPayment({ ...order, deliveryDate: new Date(Date.now() + 2 * DAY) })).toBe(false);
    expect(missedPayment({ ...order, paidAt: new Date(), deliveryDate: new Date(Date.now() - 2 * DAY) })).toBe(false);
  });
});
