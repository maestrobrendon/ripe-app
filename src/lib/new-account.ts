const FIRST_DAY = 24 * 3_600_000;

/** Still settling in: the quick questions aren't done, or they joined today. One ask at a time. */
export function isNewAccount(user: { onboardingCompleted: boolean; createdAt: Date }, now = Date.now()): boolean {
  return !user.onboardingCompleted || now - user.createdAt.getTime() < FIRST_DAY;
}
