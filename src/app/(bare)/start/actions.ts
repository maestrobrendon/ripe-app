"use server";

import { redirect } from "next/navigation";
import { sendEmailVerification } from "@/lib/email-verification";
import { collectPendingClaims } from "@/lib/pending-claims";
import { prisma } from "@/lib/prisma";
import { createSession } from "@/lib/session";
import { isCompletePhone } from "@/lib/phone";
import { hashPassword, normalizeContact, contactWhere } from "@/lib/auth";
import { rateLimit, clientIp } from "@/lib/rate-limit";
import { createUserBasket } from "@/lib/basket";
import { mergeGuestCartIntoBasket } from "@/lib/order-container";
import { cleanReferralCode, newReferralCode } from "@/lib/referrals";
import { safeNextPath } from "@/lib/safe-redirect";
import { appOrigin } from "@/lib/site";
import { sendSignupAttemptEmail } from "@/lib/email";
import { BUYABLE } from "@/lib/product";
import { getActiveZone } from "@/lib/zone";
import { MENU_GOALS } from "@/lib/menu-types";
import { getMenu } from "@/lib/menu";

const HOUR = 60 * 60 * 1000;

export type StartState = { error: "missing" | "contact" | "failed" | "throttled" | null };

/**
 * Sign-up: a name, an email or phone, and a password. Returns an error for the
 * form to show (so what they typed survives) and redirects on success.
 *
 * Nothing else is required, so nothing else is asked here. The account starts
 * with onboardingCompleted off, which is what makes the app ask its three
 * skippable questions a little later (components/welcome/quick-questions).
 */
export async function createAccount(_prev: StartState, formData: FormData): Promise<StartState> {
  const name = String(formData.get("name") ?? "").trim().slice(0, 120);
  const contact = String(formData.get("contact") ?? "").trim().slice(0, 254);
  const password = String(formData.get("password") ?? "");

  const ip = await clientIp();
  if (!rateLimit(`signup:ip:${ip}`, 300, HOUR).ok) return { error: "throttled" };
  if (!name || !contact || password.length < 8 || password.length > 200) return { error: "missing" };

  // From a goal they tapped on the way here. It comes in as the homepage's id ("lighter"); the account keeps the slug.
  const goalSlug = MENU_GOALS.find((g) => g.id === formData.get("goal"))?.starterSlug ?? null;

  const { email, phone } = normalizeContact(contact);
  // Something they can sign in with again: a real email or a Nigerian phone number.
  if (!(email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) && !(phone && isCompletePhone(contact))) return { error: "contact" };

  // Always hash so the "already exists" path costs the same as a real signup.
  const passwordHash = await hashPassword(password);

  const where = contactWhere(contact);
  const existing = where ? await prisma.user.findFirst({ where }) : null;
  if (existing) {
    // Same answer as any other failure, so the form can't be used to find out
    // who has an account. The owner of the address is told by email instead.
    if (existing.email) await sendSignupAttemptEmail(existing.email, appOrigin()).catch(() => {});
    return { error: "failed" };
  }

  // Joined with a friend's invite link: remembered, and rewarded after the first delivery.
  const refCode = cleanReferralCode(String(formData.get("ref") ?? ""));
  const referrer = refCode ? await prisma.user.findUnique({ where: { referralCode: refCode }, select: { id: true } }) : null;

  // The area they'd already picked on the site, if we deliver there.
  const zone = await getActiveZone().catch(() => null);
  const served = zone?.isServed ? zone : null;

  let userId: string;
  try {
    const user = await prisma.user.create({
      data: {
        name,
        email: email ?? null,
        phone: phone ?? null,
        passwordHash,
        deliveryZoneId: served?.id ?? null,
        deliveryDay: served?.deliveryDays[0] ?? "FRIDAY",
        referralCode: newReferralCode(name),
        referredById: referrer?.id ?? null,
        preferences: { create: { primaryGoal: goalSlug, producePreferences: [] } },
      },
    });
    userId = user.id;
  } catch {
    return { error: "failed" };
  }

  // Their one basket, the trial, at standard rates. It starts empty, or with
  // the produce for the recipe they signed up from; a cart joins it below.
  try {
    const basket = await createUserBasket(userId, { isSubscriber: false, deliveryDay: served?.deliveryDays[0] ?? "FRIDAY" });
    const recipe = String(formData.get("recipe") ?? "");
    const picked = recipe ? (await getMenu()).find((r) => r.slug === recipe) : undefined;
    if (picked) {
      const products = await prisma.product.findMany({ where: { slug: { in: picked.basket }, ...BUYABLE }, select: { id: true, minOrderQty: true } });
      await prisma.basketItem.createMany({
        data: products.map((p) => ({ basketId: basket.id, productId: p.id, quantity: p.minOrderQty })),
        skipDuplicates: true,
      });
    }
  } catch {
    // A missing first basket is made when they open Home; do not block the account.
  }

  await createSession(userId);
  // A gift opened, or feedback given, before they had an account.
  await collectPendingClaims(userId);
  // Confirm the email is theirs, so receipts and reminders reach them. Never blocks signing up.
  if (email) await sendEmailVerification(userId, email, name).catch(() => false);
  // Anything they put in a cart before signing up goes into their basket too.
  await mergeGuestCartIntoBasket(userId).catch(() => {});

  // Someone who was on their way to pay goes back to paying. Everyone else sees how Basket works, once.
  const next = safeNextPath(String(formData.get("next") ?? ""), "");
  if (formData.get("fromCart") === "1") redirect(next || "/checkout");
  redirect(next || "/welcome");
}
