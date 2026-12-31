"use server";

import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/session";
import { MENU_GOALS } from "@/lib/menu-types";

/** One answer from the quick questions. Each is saved as it's tapped, so leaving halfway keeps the rest. */
export type QuickAnswer = { goal: string } | { adults: number; kids: number } | { zone: string };

const people = (n: unknown, min: number) => Math.min(12, Math.max(min, Math.trunc(Number(n) || 0)));

export async function saveQuickAnswer(answer: QuickAnswer) {
  const user = await requireUser();
  if ("goal" in answer) {
    const goal = MENU_GOALS.find((g) => g.id === answer.goal);
    if (!goal) return;
    await prisma.userPreferences.upsert({
      where: { userId: user.id },
      create: { userId: user.id, primaryGoal: goal.starterSlug },
      update: { primaryGoal: goal.starterSlug },
    });
  } else if ("adults" in answer) {
    await prisma.user.update({ where: { id: user.id }, data: { householdAdults: people(answer.adults, 1), householdKids: people(answer.kids, 0) } });
  } else {
    const zone = await prisma.deliveryZone.findFirst({ where: { slug: String(answer.zone), isServed: true }, select: { id: true } });
    if (zone) await prisma.user.update({ where: { id: user.id }, data: { deliveryZoneId: zone.id } });
  }
}

/** Answered, skipped or closed: they're not asked again. All of it can be changed under Me. */
export async function finishQuickQuestions() {
  const user = await requireUser();
  await prisma.user.update({ where: { id: user.id }, data: { onboardingCompleted: true } });
}
