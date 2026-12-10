// The daily cap (spec A3) follows the calendar day in New York, where the class meets.
export const CAP_TIMEZONE = "America/New_York";
export const DAILY_CAP = 3;

function tzOffsetMs(at: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone, hourCycle: "h23",
    year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit",
  }).formatToParts(at);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  const asUtc = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"), get("second"));
  return asUtc - Math.floor(at.getTime() / 1000) * 1000;
}

/** Start of today and start of tomorrow in the cap time zone, as real instants. */
export function capDayBounds(now = new Date()): { start: Date; end: Date } {
  const offset = tzOffsetMs(now, CAP_TIMEZONE);
  const local = new Date(now.getTime() + offset);
  const startLocalUtc = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate());
  const start = new Date(startLocalUtc - offset);
  const nextLocal = startLocalUtc + 36 * 3600 * 1000; // land safely inside tomorrow
  const n = new Date(nextLocal);
  const tomorrowLocalUtc = Date.UTC(n.getUTCFullYear(), n.getUTCMonth(), n.getUTCDate());
  const end = new Date(tomorrowLocalUtc - tzOffsetMs(new Date(tomorrowLocalUtc), CAP_TIMEZONE));
  return { start, end };
}
