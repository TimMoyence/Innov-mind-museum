export const utcDayKey = (at: Date | number = new Date()): string =>
  new Date(at).toISOString().slice(0, 10);

export const msUntilMidnightUtc = (): number => {
  const now = new Date();
  const midnight = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1);
  return Math.max(1_000, midnight - now.getTime());
};
