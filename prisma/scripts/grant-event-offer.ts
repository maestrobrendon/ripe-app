/**
 * Marks the people who signed up at our event (the night of 27 Dec 2026) for
 * one trial basket at member prices (User.memberPriceTrialAt). The window is
 * fixed: the 12 hours up to when the founder asked for it, 08:13 in Lagos on
 * 28 Dec. Nobody who signs up later is ever included, however often it's run.
 *
 *   npx tsx prisma/scripts/grant-event-offer.ts                  who it would mark, on the dev database
 *   npx tsx prisma/scripts/grant-event-offer.ts --prod           the same, on production
 *   npx tsx prisma/scripts/grant-event-offer.ts --prod --apply   mark them
 *
 * Members, staff-suspended and erased accounts, and anyone who has already
 * ordered are left out. No names or contact details are printed.
 */
import { config } from "dotenv";
import { Client } from "pg";

config({ path: ".env.local", quiet: true });

const FROM = "2026-12-27 19:13:00"; // UTC, as the database stores it
const TO = "2026-12-28 07:13:00";
const EXPECTED = 11;

async function main() {
  const prod = process.argv.includes("--prod");
  const apply = process.argv.includes("--apply");
  const url = prod ? (process.env.PROD_DATABASE_URL_UNPOOLED ?? process.env.PROD_DATABASE_URL) : (process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL);
  if (!url) throw new Error("No database URL.");
  const db = new Client({ connectionString: url });
  await db.connect();
  try {
    const eligible = `"createdAt" >= $1::timestamp AND "createdAt" <= $2::timestamp AND "subscriptionTierId" IS NULL AND "suspendedAt" IS NULL AND "erasedAt" IS NULL
      AND NOT EXISTS (SELECT 1 FROM "Order" o WHERE o."userId" = "User"."id")`;
    const { rows } = await db.query(`SELECT left("id", 10) AS id, to_char("createdAt", 'YYYY-MM-DD HH24:MI') AS "signed up (UTC)", "memberPriceTrialAt" IS NOT NULL AS marked FROM "User" WHERE ${eligible} ORDER BY "createdAt"`, [FROM, TO]);
    console.log(prod ? "PRODUCTION" : "development", `· ${rows.length} accounts`);
    console.table(rows);
    if (!apply) return console.log("Nothing changed. Add --apply to mark them.");
    if (prod && rows.length !== EXPECTED) throw new Error(`Expected ${EXPECTED} accounts, found ${rows.length}. Nothing changed: check who they are first.`);
    await db.query("BEGIN");
    const done = await db.query(`UPDATE "User" SET "memberPriceTrialAt" = (now() AT TIME ZONE 'utc') WHERE ${eligible} AND "memberPriceTrialAt" IS NULL`, [FROM, TO]);
    if (done.rowCount !== rows.filter((r) => !r.marked).length) {
      await db.query("ROLLBACK");
      throw new Error("The accounts changed while this ran. Nothing changed: run it again.");
    }
    await db.query("COMMIT");
    console.log(`Marked ${done.rowCount}.`);
  } finally {
    await db.end();
  }
}

main().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
