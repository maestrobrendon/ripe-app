import { describe, expect, it } from "vitest";
import { cartTotals } from "./pricing";

const cucumber = { quantity: 2, memberPrice: 900, standardPrice: 1000, soldOut: false };
const mango = { quantity: 3, memberPrice: 450, standardPrice: 600, soldOut: true };

describe("cartTotals", () => {
  it("leaves sold-out lines out of every figure", () => {
    expect(cartTotals([cucumber, mango], false)).toEqual({ subtotal: 2000, standardSubtotal: 2000, memberSubtotal: 1800, savingsIfMember: 200, itemCount: 2 });
  });

  it("uses member prices for a member", () => {
    expect(cartTotals([cucumber], true).subtotal).toBe(1800);
  });

  it("is zero when everything is sold out", () => {
    expect(cartTotals([mango], true)).toEqual({ subtotal: 0, standardSubtotal: 0, memberSubtotal: 0, savingsIfMember: 0, itemCount: 0 });
  });
});
