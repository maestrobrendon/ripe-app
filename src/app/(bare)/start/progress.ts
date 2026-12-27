import type { DeliveryDay } from "@/generated/prisma/enums";
import type { MenuGoal } from "../home-menu/recipes";

/*
 * Where someone got to in sign-up, kept in this browser tab so a reload or the
 * phone's Back button doesn't start them over. Choices only: the account step's
 * name, contact and password are never written anywhere. Best effort: with
 * storage blocked (private browsing), sign-up works as it always has.
 */

const KEY = "basket_signup";
const KEEP_FOR = 60 * 60 * 1000;

export type SignupProgress = {
  /** Building a week from recipes, or signing up around a cart. */
  kind: "plan" | "cart";
  step: string;
  goal: MenuGoal | null;
  adults: number;
  kids: number;
  dietary: "none" | "vegetarian" | "vegan" | "allergies";
  dietaryDetail: string;
  picked: string[] | null;
  overrides: Record<string, number>;
  zone: string | null;
  notListed: boolean;
  day: DeliveryDay | null;
};

export function readProgress(kind: SignupProgress["kind"]): SignupProgress | null {
  try {
    const saved = JSON.parse(sessionStorage.getItem(KEY) ?? "null") as (SignupProgress & { at: number }) | null;
    if (!saved || saved.kind !== kind || Date.now() - saved.at > KEEP_FOR) return null;
    return saved;
  } catch {
    return null;
  }
}

export function saveProgress(p: SignupProgress) {
  try {
    sessionStorage.setItem(KEY, JSON.stringify({ ...p, at: Date.now() }));
  } catch {
    // Storage blocked or full: carry on without it.
  }
}

/** Once there's an account, so the next person on this phone starts fresh. */
export function clearProgress() {
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    // Nothing to clear.
  }
}
