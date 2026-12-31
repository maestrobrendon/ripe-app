/**
 * Prices from the market surveys (25 Nov 2026 and late Dec 2026), set by the
 * pricing rule in the "Basket Waka – Fixed Price List" doc (13 Dec 2026).
 *
 *   npm run prices:apply                    # development
 *   npm run prices:apply -- --prod          # production (PROD_DATABASE_URL)
 *   npm run prices:apply -- --prod --dry    # show what would change, write nothing
 *
 * The rule: the member price is the market cost plus a small naira buffer
 * (₦15 to ₦50 on small items, ₦100 on the bigger ones), rounded, and kept
 * below what roadside sellers charge. Membership is where the margin is.
 * The standard (non-member) price keeps each product's existing gap over the
 * member price, in naira, rounded to the nearest ₦50. costPrice is the market
 * cost the price was built from. The markup is naira and never a percentage:
 * a percentage would put Basket level with the roadside sellers.
 *
 * The app sells one size per product, so each product takes the size its
 * page describes, and a second size is a product of its own (`copyOf`). Each change is logged in PriceChange, like an edit made in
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

const REASON = "Market survey Dec 2026: market cost plus a small naira buffer";

type Price = {
  slug: string;
  size: string;
  memberPrice: number;
  standardPrice: number;
  /** Left out when the market cost isn't known: the recorded cost stays as it is. */
  costPrice?: number;
  description?: string;
  blurb?: string;
  /** A second size: made from this product the first time, with its own name and prices. */
  copyOf?: string;
  name?: string;
  /** Sold by the pack of this many, where it was sold by weight before. */
  packOf?: number;
  /** Sold by the bunch, where it was sold by the piece before. Lines people saved become one bunch. */
  byBunch?: true;
};

const PRICES: Price[] = [
  // Per pair of 2. Bought by the slate for now, not the carton: ₦11,000 for 27 medium, ₦407 each (a carton worked out at ₦333).
  // Members pay what they cost (founder, 28 Dec 2026).
  { slug: "apple", size: "medium", memberPrice: 815, standardPrice: 1050, costPrice: 815 },
  { slug: "green-apple", size: "medium", memberPrice: 815, standardPrice: 1050, costPrice: 815 },
  // The second size: ₦13,000 a slate of about 27, ₦481 each.
  { slug: "apple-large", size: "large", memberPrice: 980, standardPrice: 1200, costPrice: 963, copyOf: "apple", name: "Large Apple", description: "Our bigger apple, crisp and held cold from farm to door." },
  // Chiltern pears, 70-count carton at ₦40,000: ₦571 each.
  { slug: "pear", size: "70 count", memberPrice: 590, standardPrice: 750, costPrice: 571 },
  // Usually ₦1,000 at market and never above ₦1,200. Priced by the founder on the usual cost.
  { slug: "pineapple", size: "medium", memberPrice: 1195, standardPrice: 1700, costPrice: 1000 },
  // Four sizes at market: ₦1,500, ₦2,000, ₦3,000, ₦4,000. Basket sells two.
  { slug: "watermelon", size: "medium", memberPrice: 2100, standardPrice: 3100, costPrice: 2000, description: "Medium watermelon, sweet and well ripened.", blurb: "Cut from the vine once it is properly ripe. Deep red inside, crisp and sweet, and it still fits in the fridge." },
  {
    slug: "watermelon-extra-large",
    size: "extra large",
    memberPrice: 4100,
    standardPrice: 5100,
    costPrice: 4000,
    copyOf: "watermelon",
    name: "Extra Large Watermelon",
    description: "The biggest watermelon at the market, sweet and well ripened.",
    blurb: "The biggest size we can find, cut from the vine once it is properly ripe. Deep red inside, crisp and sweet, and enough for a full house.",
  },
  // ₦10,000 a dozen, ₦5,000 for half: ₦833 each.
  { slug: "avocado", size: "medium", memberPrice: 850, standardPrice: 1000, costPrice: 833 },
  // ₦8,000 for six, ₦16,000 a dozen: ₦1,333 each.
  { slug: "pawpaw", size: "medium", memberPrice: 1380, standardPrice: 1700, costPrice: 1333 },
  // A full stalk is ₦3,000 to ₦5,000 and holds 4 or 5 bunches: about ₦890 a bunch. The price already covers it.
  { slug: "banana", size: "one bunch off the stalk", memberPrice: 1000, standardPrice: 1400, costPrice: 890 },
  // ₦2,000 a head, plus ₦100.
  { slug: "cabbage", size: "one head", memberPrice: 2100, standardPrice: 2400, costPrice: 2000 },
  // ₦800 for one, plus ₦100.
  { slug: "cucumber", size: "one", memberPrice: 900, standardPrice: 1000, costPrice: 800 },
  // ₦200 an orange with the markup in it, sold in pairs.
  { slug: "orange", size: "pair", memberPrice: 400, standardPrice: 500 },
  // Sold at market by the plate of 5 at ₦1,000, plus ₦100. It was per kg, which nobody could weigh against a plate.
  { slug: "onion", size: "pack of 5", memberPrice: 1100, standardPrice: 1500, costPrice: 1000, packOf: 5, description: "Firm, dry onions. 5 in a pack." },
  // Both prices set by the founder, 31 Dec 2026. It was ₦280 a piece, from 3 pieces.
  {
    slug: "plantain",
    size: "one bunch",
    memberPrice: 5500,
    standardPrice: 6000,
    byBunch: true,
    description: "A full bunch of plantain, delivered at the stage you choose.",
    blurb: "A full bunch of plantain, delivered at the stage you choose. Green plantain is for boiling and frying firm, yellow-black is for sweet dodo. Tell us in the notes which you prefer.",
  },
];

/** Priced by the pair, so one tap adds one pair. They used to start at two. */
const FROM_ONE_PAIR = ["apple", "green-apple", "orange", "tangerine", "lime", "corn"];

/** Priced each, bought in twos (2, 4, 6) or threes (3, 6, 9). */
const IN_STEPS: Record<string, number> = { cucumber: 2, pear: 2, mango: 3 };

async function main() {
  const { prisma } = await import("@/lib/prisma");
  console.log(`${dry ? "Dry run on" : "Applying prices to"} ${prod ? "PRODUCTION" : "development"}.`);

  for (const slug of FROM_ONE_PAIR) {
    const p = await prisma.product.findUnique({ where: { slug }, select: { id: true, minOrderQty: true, stepQty: true } });
    if (!p || (p.minOrderQty === 1 && p.stepQty === 1)) continue;
    console.log(`  ${slug}: sold from ${p.minOrderQty} pairs → from 1 pair`);
    if (!dry) await prisma.product.update({ where: { id: p.id }, data: { minOrderQty: 1, stepQty: 1, version: { increment: 1 } } });
  }

  for (const [slug, n] of Object.entries(IN_STEPS)) {
    const p = await prisma.product.findUnique({ where: { slug }, select: { id: true, minOrderQty: true, stepQty: true } });
    if (!p || (p.minOrderQty === n && p.stepQty === n)) continue;
    console.log(`  ${slug}: from ${p.minOrderQty} in steps of ${p.stepQty} → from ${n} in steps of ${n}`);
    if (!dry) await prisma.product.update({ where: { id: p.id }, data: { minOrderQty: n, stepQty: n, version: { increment: 1 } } });
  }

  for (const p of PRICES) {
    if (p.memberPrice > p.standardPrice) throw new Error(`${p.slug}: member price above standard.`);
    const before = await prisma.product.findUnique({ where: { slug: p.slug } });
    if (!before && p.copyOf) {
      const from = await prisma.product.findUnique({ where: { slug: p.copyOf } });
      if (!from) throw new Error(`${p.slug}: ${p.copyOf} isn't in this database.`);
      console.log(`  ${p.slug} (${p.size}): NEW, memberPrice ${p.memberPrice}, standardPrice ${p.standardPrice}, costPrice ${p.costPrice}`);
      if (dry) continue;
      await prisma.product.create({
        data: {
          slug: p.slug,
          name: p.name ?? from.name,
          description: p.description ?? from.description,
          memberPrice: p.memberPrice,
          standardPrice: p.standardPrice,
          costPrice: p.costPrice,
          category: from.category,
          unit: from.unit,
          orderUnit: from.orderUnit,
          soldAs: from.soldAs,
          minOrderQty: from.minOrderQty,
          stepQty: from.stepQty,
          color: from.color,
          inSeason: from.inSeason,
          availability: from.availability,
          source: from.source,
          blurb: p.blurb ?? from.blurb,
          sourcingLine: from.sourcingLine,
          educationCopy: from.educationCopy,
          benefitsCopy: from.benefitsCopy,
          howToEnjoyCopy: from.howToEnjoyCopy,
          storageTips: from.storageTips,
          relatedProductIds: from.relatedProductIds,
          tags: from.tags,
          imageEmoji: from.imageEmoji,
          cloudinaryPublicId: from.cloudinaryPublicId,
        },
      });
      continue;
    }
    if (!before) {
      console.log(`  ${p.slug}: not in this database, skipped`);
      continue;
    }
    const fields = ["memberPrice", "standardPrice", "costPrice"] as const;
    const changes = fields.filter((f) => p[f] !== undefined && before[f] !== p[f]);
    const line = [...fields.map((f) => `${f} ${before[f] ?? "—"} → ${p[f] ?? "unchanged"}`), ...(p.packOf ? [`${before.unit} → per pack of ${p.packOf}`] : []), ...(p.byBunch ? [`${before.unit} → per bunch`] : [])].join(", ");
    const newPack = p.packOf !== undefined && before.setSize !== p.packOf;
    const newBunch = p.byBunch === true && before.unit !== "per bunch";
    const newWords = (p.description !== undefined && p.description !== before.description) || (p.blurb !== undefined && p.blurb !== before.blurb);
    if (!changes.length && !newWords && !newPack && !newBunch) {
      console.log(`  ${p.slug} (${p.size}): already set`);
      continue;
    }
    console.log(`  ${p.slug} (${p.size}): ${line}`);
    if (newBunch) {
      const saved = await prisma.basketItem.count({ where: { productId: before.id } });
      const inCarts = await prisma.cartItem.count({ where: { productId: before.id } });
      console.log(`    ${saved} saved basket lines and ${inCarts} cart lines → 1 bunch each`);
    }
    if (dry) continue;

    await prisma.$transaction(async (tx) => {
      const { count } = await tx.product.updateMany({
        where: { id: before.id, version: before.version },
        data: { memberPrice: p.memberPrice, standardPrice: p.standardPrice, costPrice: p.costPrice, ...(newWords ? { description: p.description, blurb: p.blurb } : {}), ...(newPack ? { unit: `per pack of ${p.packOf}`, orderUnit: "PIECE" as const, soldAs: "SET" as const, setSize: p.packOf, referenceWeightG: null } : {}), ...(newBunch ? { unit: "per bunch", orderUnit: "PIECE" as const, soldAs: "SINGLE" as const, minOrderQty: 1, stepQty: 1 } : {}), version: { increment: 1 } },
      });
      if (!count) throw new Error(`${p.slug} changed while this ran. Run it again.`);
      // Three pieces must not turn into three bunches.
      if (newBunch) {
        await tx.basketItem.updateMany({ where: { productId: before.id }, data: { quantity: 1 } });
        await tx.cartItem.updateMany({ where: { productId: before.id }, data: { quantity: 1 } });
      }
      await tx.priceChange.createMany({
        data: changes.map((f) => ({ productId: before.id, field: f, fromValue: before[f], toValue: p[f]!, reason: REASON, staffName: "Price list script" })),
      });
    });
  }
  await prisma.$disconnect();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
