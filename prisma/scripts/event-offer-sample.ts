/*
 * Sends the event-offer email (lib/emails/event-offer.ts) to ONE address as
 * a preview, in the light and dark looks. Pictures travel inside the email,
 * so nothing has to be live first. It never reads the customer list.
 *
 *   npx tsx prisma/scripts/event-offer-sample.ts --to you@example.com --name Ada
 */
import { config } from "dotenv";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { eventOfferEmail } from "@/lib/emails/event-offer";

config({ path: ".env.local", quiet: true });

const arg = (flag: string) => {
  const i = process.argv.indexOf(flag);
  return i > 0 ? process.argv[i + 1] : undefined;
};

async function main() {
  const to = arg("--to");
  const key = process.env.RESEND_API_KEY;
  if (!to || !key) throw new Error("Needs --to <address> and RESEND_API_KEY in .env.local");
  for (const look of ["light", "dark"] as const) {
    const files = new Set<string>();
    const { subject, html, text } = eventOfferEmail({ name: arg("--name") ?? "Ada", look, images: (f) => (files.add(f), `cid:${f}`) });
    const attachments = await Promise.all(
      [...files].map(async (f) => ({ filename: f, content_id: f, content_type: "image/png", content: (await readFile(join("public/email/event", f))).toString("base64") })),
    );
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: process.env.RESEND_FROM_EMAIL || "BasketNG <no-reply@getbasket.ng>", to, reply_to: "hello@getbasket.ng", subject: `[Sample, ${look}] ${subject}`, html, text, attachments }),
    });
    const body = (await res.json().catch(() => ({}))) as { id?: string; name?: string };
    console.log(look, res.status, body.id ?? body.name ?? "", `${attachments.length} pictures`);
    if (!res.ok) process.exitCode = 1;
  }
}

main();
