import assert from "node:assert/strict";
import test from "node:test";

const origin = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";

test("未登录访问后台和子页面时直接跳转到登录页", async () => {
  for (const path of ["/admin", "/admin/content/new"]) {
    const response = await fetch(new URL(path, origin), { redirect: "manual" });
    assert.equal(response.status, 307, path);
    assert.equal(new URL(response.headers.get("location"), origin).pathname, "/admin/login");
  }
});

test("登录页无需会话即可显示登录表单", async () => {
  const response = await fetch(new URL("/admin/login", origin), { redirect: "manual" });
  assert.equal(response.status, 200);
  const html = await response.text();
  assert.match(html, /<input [^>]*autocomplete="username"/i);
  assert.match(html, /<input [^>]*autocomplete="current-password"/i);
});
