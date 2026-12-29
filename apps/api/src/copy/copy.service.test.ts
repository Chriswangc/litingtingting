import test from "node:test";
import assert from "node:assert/strict";
import { ConflictException, ForbiddenException } from "@nestjs/common";
import { defaultCopyValues } from "@liting/contracts";
import type { AuthUser } from "../auth/auth.types.js";
import { CopyService } from "./copy.service.js";

const editor: AuthUser = {
  id: "editor-id",
  email: null,
  name: "编辑",
  role: "EDITOR",
  mustChangePassword: false,
};
const admin: AuthUser = {
  id: "admin-id",
  email: null,
  name: "管理员",
  role: "ADMIN",
  mustChangePassword: false,
};

function service(prisma: object, refreshed = true) {
  const audits: string[] = [];
  const instance = new CopyService(
    prisma as never,
    {
      write: async (_user: AuthUser | null, action: string) => {
        audits.push(action);
      },
    } as never,
    { revalidate: async () => refreshed } as never,
  );
  return { instance, audits };
}

test("public copy reads only the published pointer and fills newly added slots from defaults", async () => {
  const prisma = {
    copyPage: {
      findUnique: async () => ({
        page: "stages",
        publishedRevision: { values: { title: "已发布的舞台标题" } },
        revisions: [{ values: { title: "绝不能从草稿泄露" }, status: "DRAFT" }],
      }),
    },
  };
  const { instance } = service(prisma);
  const result = await instance.publicValues("stages");
  assert.equal(result.title, "已发布的舞台标题");
  assert.match(result.lead!, /舞台/);
  assert.equal(Object.values(result).includes("绝不能从草稿泄露"), false);
});

test("editors cannot publish even if they call the service directly", async () => {
  let touchedDatabase = false;
  const { instance } = service({
    get copyPage() {
      touchedDatabase = true;
      return {};
    },
  });
  await assert.rejects(
    () =>
      instance.publish(
        "stages",
        editor,
        "00000000-0000-4000-8000-000000000001",
      ),
    (error) => error instanceof ForbiddenException,
  );
  assert.equal(touchedDatabase, false);
});

test("a stale autosave cannot overwrite a newer draft", async () => {
  const prisma = {
    copyPage: {
      findUnique: async () => ({
        id: "page-id",
        activeDraft: { id: "draft-id", lockVersion: 4 },
      }),
    },
    copyRevision: { updateMany: async () => ({ count: 0 }) },
  };
  const { instance } = service(prisma);
  await assert.rejects(
    () =>
      instance.saveDraft("stages", editor, {
        values: { ...defaultCopyValues("stages"), lead: "旧窗口的修改。" },
        expectedLockVersion: 3,
      }),
    (error) => error instanceof ConflictException,
  );
});

test("publishing a submitted revision changes the public pointer and reports refresh failure", async () => {
  const target = {
    id: "00000000-0000-4000-8000-000000000002",
    pageId: "page-id",
    version: 2,
    lockVersion: 1,
    values: { title: "公演与舞台" },
    status: "SUBMITTED",
    submittedAt: new Date("2026-12-29T00:00:00Z"),
    publishedAt: null as Date | null,
    createdAt: new Date("2026-12-29T00:00:00Z"),
    updatedAt: new Date("2026-12-29T00:00:00Z"),
    createdBy: null,
  };
  let publicWasRevalidated = false;
  const tx = {
    $queryRaw: async () => [],
    copyRevision: {
      findFirst: async () => target,
      updateMany: async (input: { data?: { status?: string } }) => {
        if (input.data?.status === "PUBLISHED") {
          target.status = "PUBLISHED";
          target.publishedAt = new Date();
        }
        return { count: 1 };
      },
    },
    copyPage: {
      update: async () => ({ publishedRevisionId: target.id }),
    },
  };
  const prisma = {
    copyPage: {
      findUnique: async () => ({
        id: "page-id",
        publishedRevisionId: target.id,
        activeDraft: null,
        publishedRevision: target,
        revisions: [target],
      }),
    },
    copyRevision: { findUniqueOrThrow: async () => target },
    $transaction: async (work: (client: typeof tx) => Promise<unknown>) =>
      work(tx),
  };
  const audits: string[] = [];
  const instance = new CopyService(
    prisma as never,
    {
      write: async (_user: AuthUser | null, action: string) => {
        audits.push(action);
      },
    } as never,
    {
      revalidate: async (paths: string[]) => {
        publicWasRevalidated = paths.includes("/stages");
        return false;
      },
    } as never,
  );
  const result = await instance.publish("stages", admin, target.id);
  assert.equal(publicWasRevalidated, true);
  assert.equal(result.refreshPending, true);
  assert.equal(result.published?.id, target.id);
  assert.deepEqual(audits, ["copy.publish"]);
});
