/*
 * Sends the event-offer email (lib/emails/event-offer.ts) to the people who
 * were given the offer and have an email address. Dry run unless --send.
 * Prints counts only, never names or addresses.
 *
 *   npx tsx prisma/scripts/event-offer-send.ts [--test you@example.com] [--send --expect 10]
 *
 * It stops if the count isn't what you expect or a shop price has moved.
 * Each person has their own idempotency key, so running it again within a
 * day can't send anyone a second copy.
 */
import { config } from "dotenv";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { Client } from "pg";
import { EVENT_OFFER_PRICES, eventOfferEmail, greetingName } from "@/lib/emails/event-offer";

config({ path: ".env.local", quiet: true });

const arg = (flag: string) => {
  const i = process.argv.indexOf(flag);
  return i > 0 ? process.argv[i + 1] : undefined;
};

async function deliver(to: string, name: string, idempotencyKey: string) {
  const files = new Set<string>();
  const { subject, html, text } = eventOfferEmail({ name, look: "auto", images: (f) => (files.add(f), `cid:${f}`) });
  const attachments = await Promise.all(
    [...files].map(async (f) => ({ filename: f, content_id: f, content_type: "image/png", content: (await readFile(join("public/email/event", f))).toString("base64") })),
  );
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json", "Idempotency-Key": idempotencyKey },
    body: JSON.stringify({
      from: process.env.RESEND_FROM_EMAIL || "BasketNG <no-reply@getbasket.ng>",
      to,
      reply_to: "hello@getbasket.ng",
      subject,
      html,
      text,
      attachments,
    }),
  });
  const body = (await res.json().catch(() => ({}))) as { id?: string; name?: string };
  return { ok: res.ok, status: res.status, ref: body.id ?? body.name ?? "" };
}

async function main() {
  if (!process.env.RESEND_API_KEY || !process.env.PROD_DATABASE_URL) throw new Error("Missing RESEND_API_KEY or PROD_DATABASE_URL");
  const db = new Client({ connectionString: process.env.PROD_DATABASE_URL });
  await db.connect();
  await db.query("SET default_transaction_read_only = on");
  const people = (
    await db.query<{ id: string; name: string; email: string; orders: number }>(
      `select u.id, u.name, u.email, (select count(*)::int from "Order" o where o."userId" = u.id) orders
         from "User" u
        where u."memberPriceTrialAt" is not null and u.email is not null and u."notifyEmail"
          and u."subscriptionTierId" is null and u."suspendedAt" is null and u."erasedAt" is null and u."deletionRequestedAt" is null
        order by u.id`,
    )
  ).rows;
  const live = (await db.query<{ slug: string; m: number; s: number }>(`select slug, "memberPrice" m, "standardPrice" s from "Product" where slug = any($1)`, [EVENT_OFFER_PRICES.map((p) => p.slug)])).rows;
  await db.end();

  const moved = EVENT_OFFER_PRICES.filter((p) => !live.some((l) => l.slug === p.slug && l.m === p.member && l.s === p.standard)).map((p) => p.slug);
  console.log({ people: people.length, alreadyOrdered: people.filter((p) => p.orders > 0).length, greetedByName: people.filter((p) => greetingName(p.name) !== "there").length, distinctAddresses: new Set(people.map((p) => p.email.toLowerCase())).size, pricesMoved: moved });

  const test = arg("--test");
  if (test) console.log("test", await deliver(test, "Brendon", `event-offer-test-${Date.now()}`));
  if (!process.argv.includes("--send")) return console.log("Dry run. Nobody on the list was emailed.");
  if (moved.length) throw new Error("A price in the email has changed. Nothing sent.");
  if (people.length !== Number(arg("--expect"))) throw new Error("Not the number of people expected. Nothing sent.");
  if (people.some((p) => p.orders > 0)) throw new Error("Someone has already ordered. Nothing sent.");

  let sent = 0;
  for (const [i, p] of people.entries()) {
    const r = await deliver(p.email, p.name, `event-offer-2026-12-${p.id}`);
    console.log(i + 1, r.status, r.ref);
    if (r.ok) sent++;
    await new Promise((done) => setTimeout(done, 700));
  }
  console.log(`Sent ${sent} of ${people.length}`);
  if (sent !== people.length) process.exitCode = 1;
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
