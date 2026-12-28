// Delivery-fee levers. There is no cart-wide order minimum: each product carries
// its own minimum order quantity and step size on the Product model.
// Each delivery area has its own fee (DeliveryZone.deliveryFee, set in the
// admin); BASE_DELIVERY_FEE is only the fallback when no area is known yet.

/** Default cart value for free delivery; the live figure is a site setting (Settings in the admin). */
export const FREE_DELIVERY_THRESHOLD = 25000;

/** Delivery fee when the customer's area isn't known yet. */
export const BASE_DELIVERY_FEE = 2000;

/** Plans whose members never pay for delivery (Member Plus). */
export const FREE_DELIVERY_PLAN_SLUGS = ["premium"];

export function hasFreeDelivery(planSlug: string | null | undefined): boolean {
  return Boolean(planSlug && FREE_DELIVERY_PLAN_SLUGS.includes(planSlug));
}

/**
 * The order value that counts toward free delivery. With the event offer it's
 * the order at standard prices: a discount must never take away free delivery
 * they'd have had without it, or it could cost them more than it saves.
 */
export function deliveryBase(subtotal: number, standardSubtotal: number, offer: boolean): number {
  return offer ? Math.max(subtotal, standardSubtotal) : subtotal;
}

export type DeliveryQuote = {
  fee: number;
  isFree: boolean;
  /** Naira still needed to reach free delivery, or 0 if already there. */
  toFreeDelivery: number;
};

/**
 * Delivery fee for a given subtotal. Free on a plan that includes delivery,
 * or above FREE_DELIVERY_THRESHOLD; otherwise the area's fee.
 */
export function quoteDelivery(
  subtotal: number,
  freeDelivery: boolean,
  areaFee: number = BASE_DELIVERY_FEE,
  threshold: number = FREE_DELIVERY_THRESHOLD,
): DeliveryQuote {
  if (freeDelivery || subtotal >= threshold) {
    return { fee: 0, isFree: true, toFreeDelivery: 0 };
  }
  return {
    fee: areaFee,
    isFree: false,
    toFreeDelivery: Math.max(0, threshold - subtotal),
  };
}

/**
 * What a cart comes to. A sold-out line stays on show so it can be removed or
 * wait for its return, but it isn't in the order, so it isn't in the money.
 */
export function cartTotals(lines: { quantity: number; memberPrice: number; standardPrice: number; soldOut?: boolean }[], isSubscriber: boolean) {
  const buying = lines.filter((l) => !l.soldOut);
  const standardSubtotal = buying.reduce((s, l) => s + l.standardPrice * l.quantity, 0);
  const memberSubtotal = buying.reduce((s, l) => s + l.memberPrice * l.quantity, 0);
  return {
    subtotal: isSubscriber ? memberSubtotal : standardSubtotal,
    standardSubtotal,
    memberSubtotal,
    savingsIfMember: standardSubtotal - memberSubtotal,
    itemCount: buying.reduce((s, l) => s + l.quantity, 0),
  };
}
