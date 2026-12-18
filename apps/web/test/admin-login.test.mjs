import assert from "node:assert/strict";
import test from "node:test";

const origin = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";

test("未登录访问普通后台和子页面时直接跳转到 QQ 登录页", async () => {
  for (const path of ["/admin", "/admin/content/new", "/admin/approvals"]) {
    const response = await fetch(new URL(path, origin), { redirect: "manual" });
    assert.equal(response.status, 307, path);
    assert.equal(new URL(response.headers.get("location"), origin).pathname, "/admin/login");
  }
});

test("QQ 登录页无需会话即可显示，不再接受公开密码表单", async () => {
  const response = await fetch(new URL("/admin/login", origin), { redirect: "manual" });
  assert.equal(response.status, 200);
  const html = await response.text();
  assert.match(html, /使用 QQ 登录/);
  assert.match(html, /\/admin\/super-login/);
  assert.doesNotMatch(html, /autocomplete="current-password"/i);
  assert.match(response.headers.get("content-security-policy") || "", /script-src[^;]+https:\/\/res\.connect\.qq\.com/);
  assert.match(response.headers.get("content-security-policy") || "", /script-src[^;]+https:\/\/v6-widget\.51\.la/);
  assert.match(response.headers.get("content-security-policy") || "", /frame-src https:\/\/graph\.qq\.com/);
  assert.equal(response.headers.get("x-frame-options"), "DENY");
  assert.doesNotMatch(html, /LA-DATA-WIDGET/);
});

test("超级管理员密码入口和受限申请页无需正式后台会话", async () => {
  const response = await fetch(new URL("/admin/super-login", origin), { redirect: "manual" });
  assert.equal(response.status, 200);
  const html = await response.text();
  assert.match(html, /autocomplete="username"/i);
  assert.match(html, /autocomplete="current-password"/i);

  const access = await fetch(new URL("/admin/access", origin), { redirect: "manual" });
  assert.equal(access.status, 200);
});
