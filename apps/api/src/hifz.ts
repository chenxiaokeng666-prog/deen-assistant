/** SM-2 style spaced repetition. quality: 0 (forgot) … 5 (perfect). */
export interface Card { ease: number; intervalDays: number; repetitions: number }
export function review(card: Card, quality: number, now = new Date()) {
  const q = Math.max(0, Math.min(5, Math.round(quality)));
  let { ease, intervalDays, repetitions } = card;
  if (q < 3) { repetitions = 0; intervalDays = 1; }
  else {
    repetitions += 1;
    intervalDays = repetitions === 1 ? 1 : repetitions === 2 ? 6 : Math.round(intervalDays * ease);
  }
  ease = Math.max(1.3, ease + 0.1 - (5 - q) * (0.08 + (5 - q) * 0.02));
  const dueAt = new Date(now.getTime() + intervalDays * 86_400_000);
  return { ease, intervalDays, repetitions, dueAt };
}
