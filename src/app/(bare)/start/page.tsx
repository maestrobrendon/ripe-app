import { redirect } from "next/navigation";
import { cleanReferralCode } from "@/lib/referrals";
import { safeNextPath } from "@/lib/safe-redirect";
import { getCurrentUser } from "@/lib/session";
import { readCart } from "@/lib/cart";
import { getGuestMenu } from "@/lib/menu";
import { MENU_GOALS } from "@/lib/menu-types";
import { SignUpForm } from "./sign-up-form";

// Sign-up is a bare page (see src/proxy.ts) in the homepage's own look.
import "../home-menu/home-menu.css";

export const metadata = { title: "Sign up. BasketNG" };

/**
 * Sign-up: one screen, three fields, one button. Everything else we'd like to
 * know (goal, household, area) is asked later, inside the app, and can be
 * skipped (components/welcome/quick-questions). What someone already chose
 * comes along quietly: their cart, the recipe or goal they tapped, an invite.
 */
export default async function StartPage({ searchParams }: { searchParams: Promise<{ next?: string; goal?: string; recipe?: string; ref?: string; from?: string }> }) {
  const { next, goal, recipe, ref, from } = await searchParams;
  const safeNext = safeNextPath(next, "") || null;
  if (await getCurrentUser()) redirect(safeNext ?? "/basket");

  const [cart, menu] = await Promise.all([readCart(), recipe ? getGuestMenu() : Promise.resolve([])]);
  const cartCount = cart.items.filter((l) => !l.soldOut).length;
  const picked = menu.find((r) => r.slug === recipe) ?? null;

  return (
    <SignUpForm
      next={safeNext}
      fromCart={from === "checkout" && cartCount > 0}
      cartCount={cartCount}
      goal={MENU_GOALS.some((g) => g.id === goal) ? goal! : null}
      recipe={picked ? { slug: picked.slug, title: picked.title } : null}
      referralCode={cleanReferralCode(ref) || null}
    />
  );
}
