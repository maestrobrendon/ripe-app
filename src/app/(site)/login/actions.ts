"use server";

import { redirect } from "next/navigation";
import { collectPendingClaims } from "@/lib/pending-claims";
import { prisma } from "@/lib/prisma";
import { createSession, destroySession } from "@/lib/session";
import { contactWhere, normalizeContact, verifyPassword } from "@/lib/auth";
import { safeNextPath } from "@/lib/safe-redirect";
import { clearRateLimit, clientIp, rateLimit } from "@/lib/rate-limit";
import { mergeGuestCartIntoBasket } from "@/lib/order-container";

const TEN_MINUTES = 10 * 60 * 1000;

export type SignInState = { error: "throttled" | "failed" | "suspended" | null; contact: string };

/** Goes to Home (or where they were headed) on success; otherwise says what went wrong, keeping what they typed. */
export async function signIn(_prev: SignInState, formData: FormData): Promise<SignInState> {
  // Capped: no real email or phone is longer, and a megabyte "password" would only slow the hash down.
  const contact = String(formData.get("contact") ?? "").trim().slice(0, 254);
  const password = String(formData.get("password") ?? "").slice(0, 256);
  const safeNext = safeNextPath(String(formData.get("next") ?? ""), "");

  const ip = await clientIp();
  const byIp = rateLimit(`login:ip:${ip}`, 150, TEN_MINUTES);
  // One count per account, however the number is written (0803…, +234803…).
  const who = normalizeContact(contact);
  const contactKey = `login:contact:${who.email ?? who.phone ?? contact.toLowerCase()}`;
  const byContact = rateLimit(contactKey, 10, TEN_MINUTES);
  if (!byIp.ok || !byContact.ok) return { error: "throttled", contact };

  const where = contactWhere(contact);
  const user = where ? await prisma.user.findFirst({ where }) : null;

  // Always run a hash comparison so a missing account is not faster to detect.
  const stored = user?.passwordHash ?? `x:${"0".repeat(128)}`;
  const valid = await verifyPassword(password, stored);

  if (!user || !user.passwordHash || !valid) {
    return { error: "failed", contact };
  }

  // Only said after a correct password, so it reveals nothing to a guesser.
  if (user.suspendedAt || user.erasedAt) return { error: "suspended", contact };

  // The right password: earlier slips no longer count against them.
  clearRateLimit(contactKey);
  await createSession(user.id);
  // A gift opened, or feedback given, before signing in.
  await collectPendingClaims(user.id);
  await mergeGuestCartIntoBasket(user.id);
  // Every signed-in arrival lands on Home, this week's order.
  redirect(safeNext || "/basket");
}

export async function signOut() {
  await destroySession();
  redirect("/");
}
