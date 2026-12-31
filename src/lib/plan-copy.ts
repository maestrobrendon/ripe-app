/*
 * A plan's perks are edited in the admin (Subscriptions). Paying on arrival was
 * retired on 30 Oct 2026, but a perk saved before then still promises it; this
 * keeps that promise off the site until the text itself is edited.
 */
export function currentPerks(perks: string[]): string[] {
  return perks.map((p) => p.replace(/^Confirm in a tap and pay when it arrives\b/i, "Confirm and pay in a tap"));
}
