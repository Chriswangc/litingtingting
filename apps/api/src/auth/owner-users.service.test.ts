import test from "node:test";
import assert from "node:assert/strict";
import argon2 from "argon2";
import { ForbiddenException } from "@nestjs/common";
import { OwnerUsersService } from "./owner-users.service.js";

const owner = {
  id: "owner-id",
  email: "owner@example.com",
  name: "站长",
  role: "OWNER" as const,
  mustChangePassword: false,
};

async function passwordHash(password: string) {
  return argon2.hash(password, {
    type: argon2.argon2id,
    memoryCost: 1024,
    timeCost: 1,
    parallelism: 1,
  });
}

test("the owner account cannot be edited, reset, or revoked through owner APIs", async () => {
  let transactionCalled = false;
  let sessionDeleted = false;
  const prisma = {
    user: {
      findUnique: async () => ({ id: owner.id, role: "OWNER" }),
    },
    session: {
      deleteMany: async () => {
        sessionDeleted = true;
        return { count: 1 };
      },
    },
    $transaction: async (action: (tx: unknown) => Promise<unknown>) => {
      transactionCalled = true;
      return action({
        user: {
          findUnique: async () => ({ id: owner.id, role: "OWNER" }),
        },
        session: {
          deleteMany: async () => {
            sessionDeleted = true;
            return { count: 1 };
          },
        },
      });
    },
  };
  const service = new OwnerUsersService(prisma as never);

  await assert.rejects(
    () => service.update(owner.id, { name: "新名字" }, owner),
    (error: unknown) => error instanceof ForbiddenException,
  );
  await assert.rejects(
    () => service.resetPassword(owner.id, "temporary-password-123"),
    (error: unknown) => error instanceof ForbiddenException,
  );
  await assert.rejects(
    () => service.revokeSessions(owner.id),
    (error: unknown) => error instanceof ForbiddenException,
  );
  assert.equal(transactionCalled, true);
  assert.equal(sessionDeleted, false);
});

test("changing a member login email requires the current owner password", async () => {
  const hash = await passwordHash("owner-password-123");
  let transactionCalled = false;
  const prisma = {
    user: {
      findUnique: async ({ where }: { where: { id: string } }) =>
        where.id === owner.id
          ? { passwordHash: hash }
          : { id: "member-id", role: "EDITOR" },
    },
    $transaction: async () => {
      transactionCalled = true;
    },
  };
  const service = new OwnerUsersService(prisma as never);

  await assert.rejects(
    () =>
      service.update(
        "member-id",
        { email: "member@example.com", currentPassword: "wrong-password-123" },
        owner,
      ),
    /当前最高管理员密码不正确/,
  );
  assert.equal(transactionCalled, false);
});

test("changing an email verifies the owner and revokes the member sessions", async () => {
  const ownerPassword = "owner-password-123";
  const hash = await passwordHash(ownerPassword);
  const updated: Record<string, unknown> = {};
  let revokedUserId = "";
  const target = {
    id: "member-id",
    email: "old@example.com",
    name: "成员",
    role: "EDITOR",
    active: true,
    passwordHash: await passwordHash("member-password-123"),
  };
  const tx = {
    user: {
      findUnique: async () => target,
      update: async ({ data }: { data: Record<string, unknown> }) => {
        Object.assign(updated, data);
        return {
          id: target.id,
          email: data.email,
          name: target.name,
          role: target.role,
          active: target.active,
          mustChangePassword: false,
          createdAt: new Date(),
        };
      },
    },
    session: {
      deleteMany: async ({ where }: { where: { userId: string } }) => {
        revokedUserId = where.userId;
        return { count: 2 };
      },
    },
  };
  const prisma = {
    user: {
      findUnique: async ({ where }: { where: { id: string } }) =>
        where.id === owner.id
          ? { passwordHash: hash }
          : { id: target.id, role: target.role },
    },
    $transaction: async (action: (transaction: unknown) => Promise<unknown>) =>
      action(tx),
  };
  const service = new OwnerUsersService(prisma as never);

  await service.update(
    target.id,
    { email: "new@example.com", currentPassword: ownerPassword },
    owner,
  );

  assert.equal(updated.email, "new@example.com");
  assert.equal(revokedUserId, target.id);
});

test("resetting a member password revokes sessions and forces a password change", async () => {
  const temporaryPassword = "temporary-password-123";
  const updated: Record<string, unknown> = {};
  let revokedUserId = "";
  const prisma = {
    user: {
      findUnique: async () => ({ id: "member-id", role: "EDITOR" }),
    },
    $transaction: async (action: (tx: unknown) => Promise<unknown>) =>
      action({
        user: {
          findUnique: async () => ({ id: "member-id", role: "EDITOR" }),
          update: async ({ data }: { data: Record<string, unknown> }) => {
            Object.assign(updated, data);
            return {
              id: "member-id",
              email: "member@example.com",
              name: "成员",
              role: "EDITOR",
              active: true,
              mustChangePassword: true,
              createdAt: new Date(),
            };
          },
        },
        session: {
          deleteMany: async ({ where }: { where: { userId: string } }) => {
            revokedUserId = where.userId;
            return { count: 1 };
          },
        },
      }),
  };
  const service = new OwnerUsersService(prisma as never);

  const result = await service.resetPassword("member-id", temporaryPassword);

  assert.equal(result.mustChangePassword, true);
  assert.equal(updated.mustChangePassword, true);
  assert.equal(
    await argon2.verify(updated.passwordHash as string, temporaryPassword),
    true,
  );
  assert.equal(revokedUserId, "member-id");
});

test("a disabled member without credentials must set email and temporary password before activation", async () => {
  let updated = false;
  const prisma = {
    user: {
      findUnique: async () => ({ id: "member-id", role: "EDITOR" }),
    },
    $transaction: async (action: (tx: unknown) => Promise<unknown>) =>
      action({
        user: {
          findUnique: async () => ({
            id: "member-id",
            role: "EDITOR",
            email: null,
            passwordHash: null,
            active: false,
          }),
          update: async () => {
            updated = true;
            return {};
          },
        },
      }),
  };
  const service = new OwnerUsersService(prisma as never);

  await assert.rejects(
    () => service.update("member-id", { active: true }, owner),
    /请先设置登录邮箱并重置临时密码/,
  );
  assert.equal(updated, false);
});
