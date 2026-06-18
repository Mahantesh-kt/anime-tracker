export const DAILY_TRACKER_REFRESH_MS = 24 * 60 * 60 * 1000;

export function isDailyRefreshDue(lastRefreshAt: string | null, now = Date.now()) {
  if (!lastRefreshAt) {
    return true;
  }

  const lastRefreshMs = new Date(lastRefreshAt).getTime();

  return (
    Number.isNaN(lastRefreshMs) ||
    now - lastRefreshMs >= DAILY_TRACKER_REFRESH_MS
  );
}
