import test from "node:test";
import assert from "node:assert/strict";
import { AccessSessionService } from "./access-session.service.js";

function serviceFor(identity: unknown) {
  const prisma = {
    applicationSession: {
      findUnique: async () => ({ expiresAt: new Date(Date.now() + 60_000), identity }),
    },
    session: {
      create: async () => {
        throw new Error("an application credential must never create a backend session");
      },
    },
  };
  return new AccessSessionService(prisma as never, {} as never);
}

test("a submitted application credential can only observe its pending state", async () => {
  const state = await serviceFor({
    user: null,
    application: {
      status: "PENDING",
      name: "王五",
      pocket48Id: "Pocket 48-001",
      updatedAt: new Date("2026-12-18T08:00:00Z"),
      reviewedAt: null,
      decisionReason: null,
    },
  }).state("restricted-token");

  assert.equal(state.state, "pending");
  assert.equal("reason" in state, false);
});

test("a rejected application can be shown its reason while an approved credential stays restricted", async () => {
  const rejected = await serviceFor({
    user: null,
    application: {
      status: "REJECTED",
      name: "王五",
      pocket48Id: "Pocket 48-001",
      updatedAt: new Date("2026-12-18T08:00:00Z"),
      reviewedAt: new Date("2026-12-18T09:00:00Z"),
      decisionReason: "请填写完整 ID",
    },
  }).state("restricted-token");
  assert.equal(rejected.state, "rejected");
  assert.equal(rejected.application?.reason, "请填写完整 ID");

  const approved = await serviceFor({
    user: { id: "user-id", active: true },
    application: null,
  }).state("restricted-token");
  assert.equal(approved.state, "approved");
});

test("a restricted credential for a disabled member exposes no application form", async () => {
  const state = await serviceFor({
    user: { id: "user-id", active: false },
    application: null,
  }).state("restricted-token");

  assert.equal(state.state, "disabled");
});
