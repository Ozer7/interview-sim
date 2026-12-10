// Small fetch helper for the browser. Never throws; returns status + parsed JSON.
export type ApiResult<T = any> = { ok: boolean; status: number; data: T };

export async function api<T = any>(path: string, init?: RequestInit & { json?: unknown }): Promise<ApiResult<T>> {
  const { json, ...rest } = init ?? {};
  try {
    const res = await fetch(path, {
      ...rest,
      headers: { ...(json !== undefined ? { "Content-Type": "application/json" } : {}), ...(rest.headers ?? {}) },
      body: json !== undefined ? JSON.stringify(json) : rest.body,
      cache: "no-store",
    });
    let data: any = null;
    try {
      data = await res.json();
    } catch {
      data = null;
    }
    return { ok: res.ok, status: res.status, data };
  } catch {
    return { ok: false, status: 0, data: { error: "network", message: "You seem to be offline. Check your connection." } as any };
  }
}

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
