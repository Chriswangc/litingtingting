import test from "node:test";
import assert from "node:assert/strict";
import { HttpStatus, UnauthorizedException } from "@nestjs/common";
import {
  ABSOLUTE_SESSION_TTL_MS,
  canUsePasswordLogin,
  isSessionAlive,
  sessionExpiresAt,
} from "./auth.policy.js";
import { AuthService } from "./auth.service.js";

test("backend sessions expire after an absolute fifteen-day lifetime", () => {
  const issuedAt = new Date("2026-12-01T08:00:00.000Z");
  const expiresAt = sessionExpiresAt(issuedAt);

  assert.equal(ABSOLUTE_SESSION_TTL_MS, 15 * 24 * 60 * 60 * 1000);
  assert.equal(expiresAt.toISOString(), "2026-12-16T08:00:00.000Z");
  assert.equal(
    isSessionAlive(
      { createdAt: issuedAt, expiresAt: new Date("2027-01-30T00:00:00Z") },
      new Date("2026-12-16T07:59:59.999Z"),
    ),
    true,
  );
  assert.equal(
    isSessionAlive(
      { createdAt: issuedAt, expiresAt: new Date("2027-01-30T00:00:00Z") },
      new Date("2026-12-16T08:00:00.000Z"),
    ),
    false,
  );
});

test("every active role with a complete password credential can log in", () => {
  for (const role of ["OWNER", "ADMIN", "EDITOR"]) {
    assert.equal(
      canUsePasswordLogin({
        role,
        active: true,
        email: "user@example.com",
        passwordHash: "hash",
      }),
      true,
    );
  }
  assert.equal(canUsePasswordLogin({ role: "ADMIN", active: false, email: "user@example.com", passwordHash: "hash" }), false);
  assert.equal(canUsePasswordLogin({ role: "ADMIN", active: true, email: null, passwordHash: "hash" }), false);
  assert.equal(canUsePasswordLogin({ role: "ADMIN", active: true, email: "user@example.com", passwordHash: null }), false);
});

test("using a live session never extends its absolute deadline", async () => {
  const issuedAt = new Date(Date.now() - 60 * 60_000);
  const prisma = {
    session: {
      findUnique: async () => ({
        createdAt: issuedAt,
        expiresAt: new Date("2099-01-01T00:00:00Z"),
        user: {
          id: "user-id",
          email: "user@example.com",
          name: "王五",
          role: "ADMIN",
          active: true,
          mustChangePassword: false,
        },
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
  const failures: Array<{ action: string; ip: string | null }> = [];
  let attempts = 0;
  let userLookups = 0;
  const prisma = {
    $queryRaw: async () => {
      attempts += 1;
      return [{ attempts }];
    },
    user: {
      findFirst: async () => {
        userLookups += 1;
        return null;
      },
    },
    auditLog: {
      create: async ({ data }: { data: { action: string; ip: string } }) => {
        failures.push({ action: data.action, ip: data.ip });
      },
    },
  };
  const service = new AuthService(prisma as never);

  for (let attempt = 0; attempt < 8; attempt += 1) {
    await assert.rejects(
      () => service.login("nobody@example.com", "wrong-password-123", "192.0.2.10"),
      (error: unknown) => error instanceof UnauthorizedException,
    );
  }
  await assert.rejects(
    () => service.login("nobody@example.com", "wrong-password-123", "192.0.2.10"),
    (error: unknown) =>
      error instanceof Error &&
      "getStatus" in error &&
      (error as { getStatus: () => number }).getStatus() === HttpStatus.TOO_MANY_REQUESTS,
  );
  assert.equal(failures.length, 8);
  assert.equal(attempts, 9);
  assert.equal(userLookups, 8);
});
