/** The new moon in the middle of the survey, 25 June 2025, 10:32 UTC. */
const NEW_MOON = Date.UTC(2025, 5, 25, 10, 32);
const MONTH = 29.530588;

/**
 * Where the moon was in its month at the midnight a date begins with, in
 * radians: 0 new, half a turn full. Counted from the middle of the survey in
 * mean months, which over eighty nights is right to a few hours.
 */
export function moonPhase(date: string): number {
  // Midnight in Moldova, which keeps UTC+3 in the summer.
  const midnight = Date.parse(`${date}T00:00:00Z`) - 3 * 3600_000;
  const days = (midnight - NEW_MOON) / 86_400_000;
  return ((((days / MONTH) % 1) + 1) % 1) * Math.PI * 2;
}
