/** Only allow redirects back into this site (no open redirects). */
export function safeNext(next: string | null | undefined, fallback = "/setup"): string {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return fallback;
  return next;
}
