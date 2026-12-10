import type { NextRequest } from "next/server";

/**
 * The public address the browser used. Behind a host's proxy (Render, etc.) the server
 * itself listens on localhost, so we read the forwarded headers instead.
 */
export function publicOrigin(request: NextRequest): string {
  const host = (request.headers.get("x-forwarded-host") ?? request.headers.get("host") ?? "").split(",")[0].trim();
  if (!host) return request.nextUrl.origin;
  const isLocal = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host);
  const proto = (request.headers.get("x-forwarded-proto") ?? (isLocal ? "http" : "https")).split(",")[0].trim();
  return `${proto}://${host}`;
}
