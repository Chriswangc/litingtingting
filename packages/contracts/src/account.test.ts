import test from "node:test";
import assert from "node:assert/strict";
import {
  changePasswordSchema,
  createUserSchema,
  updateAdminUserSchema,
  updateOwnProfileSchema,
} from "./index.js";

test("only the owner can provision ordinary admin or editor accounts", () => {
  const input = createUserSchema.parse({
    email: "  User@Example.COM ",
    name: " 王五 ",
    role: "EDITOR",
    temporaryPassword: "a-long-temporary-password",
  });
  assert.equal(input.email, "user@example.com");
  assert.equal(input.name, "王五");
  assert.equal(createUserSchema.safeParse({ ...input, role: "OWNER" }).success, false);
});

test("profile changes cannot smuggle a login email, role, or password", () => {
  assert.deepEqual(updateOwnProfileSchema.parse({ name: " 新名字 " }), { name: "新名字" });
  assert.equal(updateOwnProfileSchema.safeParse({ name: "新名字", email: "x@example.com" }).success, false);
  assert.equal(updateAdminUserSchema.safeParse({ email: "user@example.com", role: "OWNER" }).success, false);
});

test("password changes require a distinct twelve-character password", () => {
  const valid = changePasswordSchema.parse({
    currentPassword: "old-password-123",
    newPassword: "new-password-456",
  });
  assert.equal(valid.newPassword, "new-password-456");
  assert.equal(
    changePasswordSchema.safeParse({
      currentPassword: "same-password-123",
      newPassword: "same-password-123",
    }).success,
    false,
  );
  assert.equal(
    changePasswordSchema.safeParse({ currentPassword: "old", newPassword: "short" }).success,
    false,
  );
});
