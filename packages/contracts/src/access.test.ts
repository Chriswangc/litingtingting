import test from "node:test";
import assert from "node:assert/strict";
import {
  normalizePocket48Id,
  accessApplicationInputSchema,
  updateAdminUserSchema,
} from "./index.js";

test("access applications trim and normalize display matching without treating the id as a login name", () => {
  const input = accessApplicationInputSchema.parse({
    name: "  王五  ",
    pocket48Id: "  Pocket  48-001 ",
  });

  assert.deepEqual(input, { name: "王五", pocket48Id: "Pocket 48-001" });
  assert.equal(normalizePocket48Id(input.pocket48Id), "pocket 48-001");
});

test("access applications bound untrusted text and reject empty fields", () => {
  assert.equal(accessApplicationInputSchema.safeParse({ name: "", pocket48Id: "001" }).success, false);
  assert.equal(accessApplicationInputSchema.safeParse({ name: "王五", pocket48Id: "x".repeat(81) }).success, false);
  assert.equal(accessApplicationInputSchema.safeParse({ name: "王五", pocket48Id: "001", role: "SUPER_ADMIN" }).success, false);
});

test("only approved profile fields can be changed without accepting a password or identity", () => {
  const input = updateAdminUserSchema.parse({
    name: " 王五 ",
    pocket48Id: "  Pocket  48-001 ",
  });
  assert.deepEqual(input, { name: "王五", pocket48Id: "Pocket 48-001" });
  assert.equal(
    updateAdminUserSchema.safeParse({ password: "a-new-password-123" }).success,
    false,
  );
});
