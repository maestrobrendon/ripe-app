/**
 * Prices from the market survey (25 Nov 2026), set by the pricing rule in the
 * "Basket Waka – Fixed Price List" doc (13 Dec 2026).
 *
 *   npm run prices:apply                    # development
 *   npm run prices:apply -- --prod          # production (PROD_DATABASE_URL)
 *   npm run prices:apply -- --prod --dry    # show what would change, write nothing
 *
 * The rule: the member price is the market cost plus a small naira buffer
 * (about ₦15 under ₦1,000, ₦50 up to ₦9,999, ₦200 above), rounded, and kept
 * below what roadside sellers charge. Membership is where the margin is.
 * The standard (non-member) price keeps each product's existing gap over the
 * member price, rounded to the nearest ₦50. costPrice is the market cost the
 * price was built from.
 *
 * The app sells one size per product, so each product takes the size its
 * page describes. Each change is logged in PriceChange, like an edit made in
 * the admin catalogue. Safe to run again: a product already at these prices
 * is skipped.
 */
const prod = process.argv.includes("--prod");
const dry = process.argv.includes("--dry");
if (prod) {
  if (!process.env.PROD_DATABASE_URL) throw new Error("PROD_DATABASE_URL isn't set in .env.local.");
  process.env.DATABASE_URL = process.env.PROD_DATABASE_URL;
} else if (process.env.DATABASE_URL && new URL(process.env.DATABASE_URL).pathname === "/neondb") {
  throw new Error("DATABASE_URL points at production. Use --prod deliberately.");
}

const REASON = "Market survey 25 Nov 2026: fixed price list, market cost plus a small buffer";

type Price = { slug: string; size: string; memberPrice: number; standardPrice: number; costPrice: number };

const PRICES: Price[] = [
  // Per pair of 2. Medium (165–185 count): market cost up to ₦333 each, ₦350 each to us. Roadside: ₦400 each, 3 for ₦1,000.
  { slug: "apple", size: "medium", memberPrice: 700, standardPrice: 900, costPrice: 666 },
  { slug: "green-apple", size: "medium", memberPrice: 700, standardPrice: 900, costPrice: 666 },
  // Chiltern pears, 70-count carton at ₦40,000: ₦571 each.
  { slug: "pear", size: "70 count", memberPrice: 590, standardPrice: 750, costPrice: 571 },
  // Medium pineapple, ₦1,500 at market. Roadside: ₦2,500 for a large one.
  { slug: "pineapple", size: "medium", memberPrice: 1550, standardPrice: 2050, costPrice: 1500 },
  // Large ("full-size") watermelon, ₦30,000 a dozen: ₦2,500 each.
  { slug: "watermelon", size: "large", memberPrice: 2550, standardPrice: 3550, costPrice: 2500 },
];

async function main() {
  const { prisma } = await import("@/lib/prisma");
  console.log(`${dry ? "Dry run on" : "Applying prices to"} ${prod ? "PRODUCTION" : "development"}.`);

  for (const p of PRICES) {
    if (p.memberPrice > p.standardPrice) throw new Error(`${p.slug}: member price above standard.`);
    const before = await prisma.product.findUnique({ where: { slug: p.slug } });
    if (!before) {
      console.log(`  ${p.slug}: not in this database, skipped`);
      continue;
    }
    const fields = ["memberPrice", "standardPrice", "costPrice"] as const;
    const changes = fields.filter((f) => before[f] !== p[f]);
    const line = fields.map((f) => `${f} ${before[f] ?? "—"} → ${p[f]}`).join(", ");
    if (!changes.length) {
      console.log(`  ${p.slug} (${p.size}): already set`);
      continue;
    }
    console.log(`  ${p.slug} (${p.size}): ${line}`);
    if (dry) continue;

    await prisma.$transaction(async (tx) => {
      const { count } = await tx.product.updateMany({
        where: { id: before.id, version: before.version },
        data: { memberPrice: p.memberPrice, standardPrice: p.standardPrice, costPrice: p.costPrice, version: { increment: 1 } },
      });
      if (!count) throw new Error(`${p.slug} changed while this ran. Run it again.`);
      await tx.priceChange.createMany({
        data: changes.map((f) => ({ productId: before.id, field: f, fromValue: before[f], toValue: p[f], reason: REASON, staffName: "Price list script" })),
      });
    });
  }
  await prisma.$disconnect();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
