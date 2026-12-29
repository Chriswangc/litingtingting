import assert from "node:assert/strict";
import test from "node:test";

const origin = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";

test("未登录访问后台、个人账号和已移除页面时跳转到密码登录页", async () => {
  for (const path of [
    "/admin",
    "/admin/content/new",
    "/admin/account",
    "/admin/users",
    "/admin/access",
  ]) {
    const response = await fetch(new URL(path, origin), { redirect: "manual" });
    assert.equal(response.status, 307, path);
    assert.equal(
      new URL(response.headers.get("location"), origin).pathname,
      "/admin/login",
    );
  }
});

test("登录页只提供邮箱和密码，不再包含 QQ 登录", async () => {
  const response = await fetch(new URL("/admin/login", origin), {
    redirect: "manual",
  });
  assert.equal(response.status, 200);
  const html = await response.text();
  assert.match(html, /登录后台/);
  assert.match(html, /autocomplete="username"/i);
  assert.match(html, /autocomplete="current-password"/i);
  assert.doesNotMatch(html, /QQ登录|res\.connect\.qq\.com|graph\.qq\.com/i);
  const csp = response.headers.get("content-security-policy") || "";
  assert.match(csp, /script-src[^;]+https:\/\/v6-widget\.51\.la/);
  assert.match(csp, /frame-src 'self'/);
  assert.equal(response.headers.get("x-frame-options"), "DENY");
});
