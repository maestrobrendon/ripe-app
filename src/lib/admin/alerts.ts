import "server-only";
import { prisma } from "@/lib/prisma";
import { sendEmail } from "@/lib/email";
import { renderEmail, type EmailContent } from "@/lib/email-layout";
import { getSiteSettings } from "@/lib/site-settings";
import { SUPPORT_EMAIL } from "@/lib/site";
import { adminOrigin } from "./config";

/**
 * Tells every active Owner about something security-relevant: a sign-in
 * from a new device, a locked account, a role or second-factor change.
 * Best effort: an email outage never blocks the action itself.
 */
export async function alertOwners(subject: string, lines: string[]): Promise<void> {
  const owners = await prisma.staffUser.findMany({ where: { role: "OWNER", status: "ACTIVE" }, select: { email: true } }).catch(() => []);
  const body = renderEmail({
    staff: true,
    tag: { label: "Admin alert", tone: "ember" },
    heading: subject,
    paragraphs: lines,
    button: { href: `${adminOrigin()}/audit`, label: "Review the audit log" },
  });
  await Promise.all(owners.map((o) => sendEmail({ to: o.email, subject: `[Basket Admin] ${subject}`, ...body }).catch(() => false)));
}

/**
 * Tells the team about something in the shop: a new order, a payment, a
 * problem (src/lib/staff-alerts.ts writes them). Goes to every active Owner
 * and the shop's own inbox (Settings → support email), as one email, so an
 * alert isn't missed because one inbox is quiet.
 */
export async function alertTeam(subject: string, content: EmailContent): Promise<void> {
  const [owners, inbox] = await Promise.all([
    prisma.staffUser.findMany({ where: { role: "OWNER", status: "ACTIVE" }, select: { email: true } }).catch(() => []),
    getSiteSettings().then((s) => s.support.email).catch(() => SUPPORT_EMAIL),
  ]);
  const to = [...new Set([...owners.map((o) => o.email), inbox].map((e) => e.trim().toLowerCase()).filter(Boolean))];
  // An order placed while testing must never look like one to go and buy for.
  // The live admin is the only one on a real address; a local one is http://admin.localhost.
  const live = adminOrigin().startsWith("https://");
  const body = renderEmail({ staff: true, help: "You're getting this because you look after orders at Basket.", ...content });
  await sendEmail({ to, subject: `${live ? "" : "[Test] "}${subject}`, ...body });
}

export function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}
