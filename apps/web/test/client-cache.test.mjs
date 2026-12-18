import assert from "node:assert/strict";
import test from "node:test";

const origin = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";

test("Web 构建版本接口禁止缓存，并返回当前构建 ID", async () => {
  const response = await fetch(new URL("/cache-version", origin), {
    redirect: "manual",
  });
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("cache-control"), "no-store");
  const body = await response.json();
  assert.match(body.version, /^[A-Za-z0-9_-]{8,}$/);
});

test("Service Worker 脚本可立即更新并限制图片缓存规模", async () => {
  const versionResponse = await fetch(new URL("/cache-version", origin));
  const { version } = await versionResponse.json();
  const response = await fetch(new URL(`/cache-worker/${version}/sw.js`, origin));
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.equal(response.headers.get("service-worker-allowed"), "/");
  const script = await response.text();
  assert.match(script, /const maxImageEntries = 600/);
  assert.match(script, /"iili\.io"[\s\S]+"freeimage\.host"/);
  assert.match(script, /\/api\/v1\/admin/);
});
