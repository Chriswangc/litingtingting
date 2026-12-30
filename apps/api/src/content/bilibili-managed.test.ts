import assert from "node:assert/strict";
import test from "node:test";
import {
  assertAutoCreateLimit,
  classifyManagedSync,
  MANAGED_REPLAY_PREFIX,
  MANAGED_SLICE_PREFIX,
  MANAGED_STAGE_PREFIX,
  managedSlugsForBvid,
  managedTypeForSlug,
  planManagedAction,
  type ManagedEntrySnapshot,
} from "./bilibili-managed.js";

const revision = {
  id: "revision-1",
  version: 1,
  data: { bvid: "BV1W52HzKE1s", title: "示例" },
  year: 2026,
  kind: "直播切片",
  tags: ["直播切片", "2026-12"],
  publishedAt: new Date("2026-12-28T00:00:00.000Z"),
};

const publishedEntry: ManagedEntrySnapshot = {
  id: "entry-1",
  type: "VIDEO",
  slug: `${MANAGED_SLICE_PREFIX}bv1w52hzke1s`,
  archivedAt: null,
  publishedRevisionId: "revision-1",
  revisions: [revision],
};

test("managed slug prefixes identify only importer-managed content", () => {
  assert.equal(managedTypeForSlug(`${MANAGED_STAGE_PREFIX}bv1`), "STAGE");
  assert.equal(managedTypeForSlug(`${MANAGED_REPLAY_PREFIX}bv1`), "VIDEO");
  assert.equal(managedTypeForSlug(`${MANAGED_SLICE_PREFIX}bv1`), "VIDEO");
  assert.equal(managedTypeForSlug("bee-with-u-preliminary"), null);
  assert.deepEqual(
    managedSlugsForBvid("BV1W52HzKE1s").map((item) => item.slug),
    [
      "bilibili-focus-bv1w52hzke1s",
      "bilibili-live-bv1w52hzke1s",
      "bilibili-clip-bv1w52hzke1s",
    ],
  );
});

test("managed sync classifies creation, update, unchanged and protected states", () => {
  const desired = { bvid: "BV1W52HzKE1s", title: "示例" };
  assert.equal(classifyManagedSync(null, desired), "create");
  assert.equal(
    classifyManagedSync(
      {
        archivedAt: null,
        publishedRevisionId: "r1",
        latestData: { title: "旧" },
      },
      desired,
    ),
    "update",
  );
  assert.equal(
    classifyManagedSync(
      { archivedAt: null, publishedRevisionId: "r1", latestData: desired },
      desired,
    ),
    "unchanged",
  );
  assert.equal(
    classifyManagedSync(
      {
        archivedAt: new Date(),
        publishedRevisionId: null,
        latestData: { title: "旧" },
      },
      desired,
    ),
    "protected",
  );
  assert.equal(
    classifyManagedSync(
      { archivedAt: null, publishedRevisionId: null, latestData: desired },
      desired,
    ),
    "protected",
  );
});

test("created content above the automatic limit requires explicit approval", () => {
  assert.doesNotThrow(() => assertAutoCreateLimit(20, false));
  assert.throws(() => assertAutoCreateLimit(21, false), /超过.*上限 20/);
  assert.doesNotThrow(() => assertAutoCreateLimit(21, true));
});

test("unpublish clears pointers but keeps revisions and existing archive state", () => {
  const plan = planManagedAction(publishedEntry, "unpublish");
  assert.equal(plan.status, "update");
  assert.deepEqual(plan.status === "update" ? plan.data : null, {
    publishedRevisionId: null,
    publishedYear: null,
    publishedKind: null,
    publishedTags: [],
    archivedAt: null,
  });
  assert.equal(
    planManagedAction(
      { ...publishedEntry, publishedRevisionId: null },
      "unpublish",
    ).status,
    "noop",
  );
  assert.equal(publishedEntry.revisions.length, 1);
});

test("archive records archive time and clears published state", () => {
  const now = new Date("2026-12-31T00:00:00.000Z");
  const plan = planManagedAction(publishedEntry, "archive", now);
  assert.equal(plan.status, "update");
  if (plan.status === "update") {
    assert.equal(plan.data.archivedAt, now);
    assert.equal(plan.data.publishedRevisionId, null);
  }
  assert.equal(
    planManagedAction(
      { ...publishedEntry, archivedAt: now, publishedRevisionId: null },
      "archive",
      now,
    ).status,
    "noop",
  );
});

test("restore republishes the latest previously published revision only", () => {
  const draft = {
    ...revision,
    id: "revision-2",
    version: 2,
    publishedAt: null,
  };
  const archived = {
    ...publishedEntry,
    archivedAt: new Date(),
    publishedRevisionId: null,
    revisions: [draft, revision],
  };
  const plan = planManagedAction(archived, "restore");
  assert.equal(plan.status, "update");
  if (plan.status === "update") {
    assert.equal(plan.revisionId, "revision-1");
    assert.equal(plan.data.publishedRevisionId, "revision-1");
    assert.equal(plan.data.archivedAt, null);
    assert.deepEqual(plan.data.publishedTags, revision.tags);
  }
  assert.equal(planManagedAction(publishedEntry, "restore").status, "noop");
  assert.equal(
    planManagedAction({ ...archived, revisions: [draft] }, "restore").status,
    "error",
  );
});

test("management refuses entries outside managed slug namespaces", () => {
  const manual = { ...publishedEntry, slug: "manual-live-clip" };
  assert.equal(planManagedAction(manual, "archive").status, "error");
});
