"use client";

const BASE = process.env.NEXT_PUBLIC_API_URL || "";

export async function accessFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body && !headers.has("content-type")) headers.set("content-type", "application/json");
  const response = await fetch(`${BASE}/api/v1${path}`, {
    ...init,
    headers,
    credentials: "include",
  });
  const body = (await response.json().catch(() => ({}))) as { error?: string; message?: string };
  if (!response.ok) {
    throw new Error(body.message || body.error || `请求失败（${response.status}）`);
  }
  return body as T;
}
