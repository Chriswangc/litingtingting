import test from "node:test";
import assert from "node:assert/strict";
import {
  ABSOLUTE_SESSION_TTL_MS,
  canUsePasswordLogin,
  isSessionAlive,
  sessionExpiresAt,
} from "./auth.policy.js";
import { parseQqAccessToken, parseQqIdentity } from "./qq-identity.js";
import { QqAuthService } from "./qq-auth.service.js";
import { AuthService } from "./auth.service.js";
import { HttpStatus } from "@nestjs/common";

test("a backend session has an absolute three-day lifetime", () => {
  const issuedAt = new Date("2026-12-18T08:00:00.000Z");
  const expiresAt = sessionExpiresAt(issuedAt);

  assert.equal(ABSOLUTE_SESSION_TTL_MS, 72 * 60 * 60 * 1000);
  assert.equal(expiresAt.toISOString(), "2026-12-21T08:00:00.000Z");
  assert.equal(isSessionAlive({ createdAt: issuedAt, expiresAt: new Date("2026-12-30T00:00:00Z") }, new Date("2026-12-21T07:59:59.999Z")), true);
  assert.equal(isSessionAlive({ createdAt: issuedAt, expiresAt: new Date("2026-12-30T00:00:00Z") }, new Date("2026-12-21T08:00:00.000Z")), false);
});

test("only an active super administrator with a password can use password login", () => {
  assert.equal(canUsePasswordLogin({ role: "SUPER_ADMIN", active: true, passwordHash: "hash" }), true);
  assert.equal(canUsePasswordLogin({ role: "ADMIN", active: true, passwordHash: "hash" }), false);
  assert.equal(canUsePasswordLogin({ role: "SUPER_ADMIN", active: false, passwordHash: "hash" }), false);
  assert.equal(canUsePasswordLogin({ role: "SUPER_ADMIN", active: true, passwordHash: null }), false);
});

test("QQ identity parsing accepts only the configured application and a stable OpenID", () => {
  assert.deepEqual(
    parseQqIdentity('{"client_id":"app-1","openid":"opaque-user-id"}', "app-1"),
    { appId: "app-1", openId: "opaque-user-id" },
  );
  assert.throws(() => parseQqIdentity('{"client_id":"another-app","openid":"opaque-user-id"}', "app-1"));
  assert.throws(() => parseQqIdentity('{"client_id":"app-1","nickname":"not an identity"}', "app-1"));
  assert.throws(() => parseQqIdentity("not json", "app-1"));
});

test("QQ access token parsing accepts both documented response formats and rejects provider errors", () => {
  assert.equal(parseQqAccessToken('{"access_token":"token-1","expires_in":3600}'), "token-1");
  assert.equal(parseQqAccessToken("access_token=token-2&expires_in=3600"), "token-2");
  assert.throws(() => parseQqAccessToken('{"error":"100001","error_description":"denied"}'));
});

test("an incomplete QQ configuration disables login and never starts an authorization request", async () => {
  const config = {
    get: (key: string) => ({ QQ_APP_ID: "", QQ_APP_KEY: "", QQ_REDIRECT_URI: "" })[key],
  };
  const prisma = {
    qqAuthFlow: {
      create: async () => {
        throw new Error("disabled QQ login must not create an authorization flow");
      },
    },
  };
  const service = new QqAuthService(prisma as never, config as never, {} as never, {} as never);

  assert.equal(service.available(), false);
  await assert.rejects(() => service.start("127.0.0.1", "LOGIN"), /尚未配置/);
});

test("using a live session never extends its absolute deadline", async () => {
  const issuedAt = new Date(Date.now() - 60 * 60_000);
  const prisma = {
    session: {
      findUnique: async () => ({
        createdAt: issuedAt,
        expiresAt: new Date("2099-01-01T00:00:00Z"),
        user: { id: "user-id", email: null, name: "王五", role: "ADMIN", active: true },
      }),
      update: async () => {
        throw new Error("authentication must not slide a session deadline");
      },
    },
  };
  const service = new AuthService(prisma as never);

  const user = await service.authenticate("session-token");
  assert.equal(user.id, "user-id");
});

test("rate-limited password attempts fail with 429 after the per-address budget", async () => {
  const prisma = {
    user: { findUnique: async () => null },
  };
  const service = new AuthService(prisma as never);

  for (let attempt = 0; attempt < 8; attempt += 1) {
    await assert.rejects(() => service.login("nobody@example.com", "not-the-password", "192.0.2.10"));
  }
  await assert.rejects(
    () => service.login("nobody@example.com", "not-the-password", "192.0.2.10"),
    (error: unknown) =>
      error instanceof Error && "getStatus" in error && (error as { getStatus: () => number }).getStatus() === HttpStatus.TOO_MANY_REQUESTS,
  );
});

test("invalid QQ callbacks are rate limited before touching an authorization flow", async () => {
  const prisma = {
    qqAuthFlow: {
      findUnique: async () => null,
    },
  };
  const config = { get: () => undefined };
  const service = new QqAuthService(prisma as never, config as never, {} as never, {} as never);

  for (let attempt = 0; attempt < 60; attempt += 1) {
    await assert.rejects(() => service.callback("bad-code", "bad-state", "bad-browser", undefined, "192.0.2.20"));
  }
  await assert.rejects(
    () => service.callback("bad-code", "bad-state", "bad-browser", undefined, "192.0.2.20"),
    (error: unknown) =>
      error instanceof Error && "getStatus" in error && (error as { getStatus: () => number }).getStatus() === HttpStatus.TOO_MANY_REQUESTS,
  );
});
