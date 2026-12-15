"use client";

const BASE = process.env.NEXT_PUBLIC_API_URL || "";

export type AdminUser = { id: string; email: string; name: string; role: "ADMIN" | "EDITOR" };

export async function adminFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body && !(init.body instanceof FormData) && !headers.has("content-type")) headers.set("content-type", "application/json");
  const response = await fetch(`${BASE}/api/v1${path}`, { ...init, headers, credentials: "include" });
  const body = (await response.json().catch(() => ({}))) as { error?: string };
  if (!response.ok) {
    if (response.status === 401 && typeof window !== "undefined" && !location.pathname.startsWith("/admin/login")) location.href = "/admin/login";
    throw new Error(body.error || `请求失败（${response.status}）`);
  }
  return body as T;
}
