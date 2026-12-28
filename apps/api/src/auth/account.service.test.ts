import test from "node:test";
import assert from "node:assert/strict";
import argon2 from "argon2";
import { AccountService } from "./account.service.js";

test("changing a password revokes every old session and issues one fresh session", async () => {
  const passwordHash = await argon2.hash("current-password-123", {
    type: argon2.argon2id,
    memoryCost: 1024,
    timeCost: 1,
    parallelism: 1,
  });
  let updatedPassword = "";
  let deletedUserId = "";
  let createdSession: Record<string, unknown> | null = null;
  const prisma = {
    user: {
      findUnique: async () => ({
        id: "user-id",
        email: "user@example.com",
        name: "王五",
        role: "ADMIN",
        active: true,
        mustChangePassword: true,
        passwordHash,
      }),
    },
    $transaction: async (action: (tx: unknown) => Promise<unknown>) => {
      const tx = {
        user: {
          update: async ({ data }: { data: { passwordHash: string } }) => {
            updatedPassword = data.passwordHash;
            return {
              id: "user-id",
              email: "user@example.com",
              name: "王五",
              role: "ADMIN",
              mustChangePassword: false,
            };
          },
        },
        session: {
          deleteMany: async ({ where }: { where: { userId: string } }) => {
            deletedUserId = where.userId;
            return { count: 2 };
          },
          create: async ({ data }: { data: Record<string, unknown> }) => {
            createdSession = data;
            return data;
          },
        },
      };
      return action(tx);
    },
  };
  const service = new AccountService(prisma as never);

  const result = await service.changePassword(
    "user-id",
    "current-password-123",
    "new-password-456",
  );

  assert.equal(await argon2.verify(updatedPassword, "new-password-456"), true);
  assert.equal(deletedUserId, "user-id");
  assert.ok(createdSession);
  assert.equal((createdSession as { userId: string }).userId, "user-id");
  assert.equal(result.user.mustChangePassword, false);
  assert.notEqual(result.token, "");
});

test("a wrong current password cannot change credentials or sessions", async () => {
  const passwordHash = await argon2.hash("current-password-123", {
    type: argon2.argon2id,
    memoryCost: 1024,
    timeCost: 1,
    parallelism: 1,
  });
  let transactionCalled = false;
  const prisma = {
    user: {
      findUnique: async () => ({
        id: "user-id",
        email: "user@example.com",
        name: "王五",
        role: "ADMIN",
        active: true,
        mustChangePassword: true,
        passwordHash,
      }),
    },
    $transaction: async () => {
      transactionCalled = true;
    },
  };
  const service = new AccountService(prisma as never);

  await assert.rejects(
    () => service.changePassword("user-id", "wrong-password", "new-password-456"),
    /当前密码不正确/,
  );
  assert.equal(transactionCalled, false);
});
