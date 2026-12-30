import assert from "node:assert/strict";
import test from "node:test";
import {
  buildSliceCandidate,
  extractDateFromTitle,
  hasLiTingAttribution,
  isValidIsoDate,
  planSliceImport,
  SliceValidationError,
  sliceSlug,
  type BilibiliVideoDetail,
  type SliceEntrySnapshot,
} from "./bilibili-slices.js";

const publishedAt = Date.UTC(2026, 9, 1, 4, 0, 0) / 1000;
const detail: BilibiliVideoDetail = {
  bvid: "BV1W52HzKE1s",
  title: "【李婷】2026.12.28 晚安电台直播切片",
  desc: "听听的直播片段",
  duration: 125,
  pubdate: publishedAt,
  owner: { name: "切片产出测试" },
  pages: [{ cid: 44842812222, page: 1 }],
};

function entryFor(
  candidate: ReturnType<typeof buildSliceCandidate>,
  overrides: Partial<SliceEntrySnapshot> = {},
): SliceEntrySnapshot {
  return {
    id: "entry-1",
    slug: candidate.slug,
    title: candidate.title,
    archivedAt: null,
    publishedRevisionId: "revision-1",
    revisions: [
      {
        id: "revision-1",
        version: 1,
        data: candidate.data,
        year: candidate.data.year,
        kind: candidate.kind,
        tags: [...candidate.data.tags],
        publishedAt: new Date(),
      },
    ],
    ...overrides,
  };
}

test("validates ISO dates and extracts explicit full dates from titles", () => {
  assert.equal(isValidIsoDate("2026-12-28"), true);
  assert.equal(isValidIsoDate("2026-02-30"), false);
  assert.equal(
    extractDateFromTitle("【李婷】2026.12.28 直播切片"),
    "2026-12-28",
  );
  assert.equal(extractDateFromTitle("李婷 2026年1月2日 切片"), "2026-01-02");
  assert.equal(extractDateFromTitle("20261228 李婷直播"), "2026-12-28");
  assert.equal(extractDateFromTitle("【李婷】12月28日直播切片"), null);
  assert.equal(extractDateFromTitle("【李婷】2026-02-30 不存在日期"), null);
});

test("builds a video candidate from explicit title date with safe defaults", () => {
  const candidate = buildSliceCandidate({ detail, checkedAt: "2026-12-31" });
  assert.equal(candidate.slug, "bilibili-clip-bv1w52hzke1s");
  assert.equal(candidate.date, "2026-12-28");
  assert.equal(candidate.dateBasis, "title");
  assert.equal(candidate.kind, "直播切片");
  assert.equal(candidate.data.month, "2026-12");
  assert.equal(candidate.data.year, 2026);
  assert.equal(candidate.data.creator, "切片产出测试");
  assert.deepEqual(candidate.data.tags, ["直播切片", "2026-12"]);
  assert.match(candidate.data.playerUrl ?? "", /bvid=BV1W52HzKE1s/);
  assert.match(candidate.data.playerUrl ?? "", /cid=44842812222/);
  assert.equal(candidate.data.song, undefined);
  assert.match(candidate.data.summary ?? "", /视频时长 2分05秒/);
  assert.match(candidate.data.sourceNote ?? "", /日期解析自视频标题/);
});

test("date override wins and missing title dates fall back to publication date", () => {
  const fallback = buildSliceCandidate({
    detail: { ...detail, title: "【李婷】晚安电台直播切片" },
    checkedAt: "2026-12-31",
  });
  assert.equal(fallback.date, "2026-10-01");
  assert.equal(fallback.dateBasis, "published");
  assert.match(
    fallback.data.sourceNote ?? "",
    /date 采用视频发布日期 2026-10-01/,
  );
  assert.doesNotMatch(fallback.data.summary ?? "", /演出日期/);

  const override = buildSliceCandidate({
    detail,
    overrides: {
      date: "2026-12-27",
      title: "  晚安电台直播切片  ",
      kind: "官方切片",
      song: "夜曲",
      tags: ["电台", "电台"],
      confirmed: true,
    },
    checkedAt: "2026-12-31",
  });
  assert.equal(override.date, "2026-12-27");
  assert.equal(override.dateBasis, "override");
  assert.equal(override.title, "晚安电台直播切片");
  assert.equal(override.kind, "官方切片");
  assert.equal(override.data.song, "夜曲");
  assert.deepEqual(override.data.tags, ["官方切片", "2026-12", "电台"]);
  assert.match(override.data.sourceNote ?? "", /日期由编辑指定/);
  assert.throws(
    () =>
      buildSliceCandidate({
        detail,
        overrides: { date: "2026-02-30" },
        checkedAt: "2026-12-31",
      }),
    SliceValidationError,
  );
});

test("attribution requires public evidence or explicit user confirmation", () => {
  const vague: BilibiliVideoDetail = {
    ...detail,
    title: "晚安电台直播切片",
    desc: "一段晚安电台",
    owner: { name: "切片产出测试" },
  };
  assert.equal(hasLiTingAttribution(detail), true);
  assert.equal(hasLiTingAttribution(vague), false);
  assert.throws(
    () => buildSliceCandidate({ detail: vague, checkedAt: "2026-12-31" }),
    /无法确认与李婷\/听听的归属关系/,
  );
  assert.doesNotThrow(() =>
    buildSliceCandidate({
      detail: vague,
      overrides: { confirmed: true },
      checkedAt: "2026-12-31",
    }),
  );
});

test("rejects unsupported kind and invalid video shapes", () => {
  assert.throws(
    () =>
      buildSliceCandidate({
        detail,
        overrides: { kind: "直播回放" as never },
        checkedAt: "2026-12-31",
      }),
    /直播回放由自动同步维护/,
  );
  assert.throws(
    () =>
      buildSliceCandidate({
        detail: { ...detail, pages: [] },
        checkedAt: "2026-12-31",
      }),
    /没有可播放分 P/,
  );
});

test("planner creates new slices and conflicts with existing replay entries", () => {
  const candidate = buildSliceCandidate({ detail, checkedAt: "2026-12-31" });
  assert.equal(planSliceImport(candidate, [], false).action, "create");
  const replay = entryFor(candidate, {
    slug: `bilibili-live-${candidate.bvid.toLowerCase()}`,
  });
  const conflict = planSliceImport(candidate, [replay], false);
  assert.equal(conflict.action, "conflict");
  assert.match(
    conflict.action === "conflict" ? conflict.reason : "",
    /已存在于/,
  );
});

test("same managed slice is unchanged across check dates and needs explicit update for edits", () => {
  const initial = buildSliceCandidate({ detail, checkedAt: "2026-12-31" });
  const existing = entryFor(initial);
  const nextDay = buildSliceCandidate({ detail, checkedAt: "2027-01-01" });
  assert.equal(planSliceImport(nextDay, [existing], false).action, "unchanged");

  const edited = buildSliceCandidate({
    detail,
    overrides: { title: "修正后的直播切片标题" },
    checkedAt: "2027-01-01",
  });
  const needsUpdate = planSliceImport(edited, [existing], false);
  assert.equal(needsUpdate.action, "needs-update");
  const update = planSliceImport(edited, [existing], true);
  assert.equal(update.action, "update");
  assert.equal(update.action === "update" ? update.version : 0, 2);
});

test("kind, manual ownership and protected states are never auto-rewritten", () => {
  const candidate = buildSliceCandidate({ detail, checkedAt: "2026-12-31" });
  const existing = entryFor(candidate);
  const differentKind = entryFor(candidate, {
    revisions: [
      {
        ...existing.revisions[0]!,
        data: { ...candidate.data, kind: "官方切片" },
      },
    ],
  });
  assert.equal(
    planSliceImport(candidate, [differentKind], true).action,
    "conflict",
  );
  const archived = entryFor(candidate, {
    archivedAt: new Date(),
    publishedRevisionId: null,
  });
  assert.equal(
    planSliceImport(candidate, [archived], true).action,
    "protected",
  );
  const manual = entryFor(candidate, { slug: "manual-slice-by-editor" });
  assert.equal(planSliceImport(candidate, [manual], true).action, "conflict");
  assert.equal(sliceSlug("BV1W52HzKE1s"), "bilibili-clip-bv1w52hzke1s");
});
