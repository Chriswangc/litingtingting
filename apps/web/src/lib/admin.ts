"use client";

const BASE = process.env.NEXT_PUBLIC_API_URL || "";

export type AdminUser = {
  id: string;
  email: string | null;
  name: string;
  role: "SUPER_ADMIN" | "ADMIN" | "EDITOR";
};

export async function adminFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body && !(init.body instanceof FormData) && !headers.has("content-type")) headers.set("content-type", "application/json");
  const response = await fetch(`${BASE}/api/v1${path}`, { ...init, headers, credentials: "include" });
  const body = (await response.json().catch(() => ({}))) as { error?: string; message?: string };
  if (!response.ok) {
    if (response.status === 404 && path === "/auth/login") {
      throw new Error("找不到登录接口，请检查后台服务地址。");
    }
    const publicAdminPage = ["/admin/login", "/admin/super-login", "/admin/access"].includes(
      typeof window !== "undefined" ? location.pathname : "",
    );
    if (response.status === 401 && typeof window !== "undefined" && !publicAdminPage) {
      location.replace("/admin/login");
    }
    throw new Error(body.message || body.error || `请求失败（${response.status}）`);
  }
  return body as T;
}
