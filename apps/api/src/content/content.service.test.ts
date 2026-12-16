import test from "node:test";
import assert from "node:assert/strict";
import { collectMediaIds, ContentService, sortTimelineEntries } from "./content.service.js";

test("collects media referenced by nested content fields", () => {
  const id = "833bb2c8-60e4-45ec-87f9-259bc09f87e5";
  const ids = collectMediaIds({ coverMediaId: id, items: [{ mediaId: id }], other: { mediaIds: [id] } });
  assert.deepEqual([...ids], [id]);
});

test("timeline chronology sorts by date and only uses day order within a date", () => {
  const events = [
    { id: "later", date: "2026-02-09", dayOrder: -5, createdAt: "2026-01-01", title: "较晚日期" },
    { id: "second", date: "2026-02-08", dayOrder: 2, createdAt: "2026-01-02", title: "同日第二" },
    { id: "first-b", date: "2026-02-08", dayOrder: 1, createdAt: "2026-01-02", title: "同日相同顺序" },
    { id: "first-a", date: "2026-02-08", dayOrder: 1, createdAt: "2026-01-01", title: "同日较早创建" },
  ];

  assert.deepEqual(
    sortTimelineEntries(events).map((event) => event.id),
    ["first-a", "first-b", "second", "later"],
  );
});

test("timeline chronology derives its year from the date and exposes public sources without internal notes", async () => {
  const prisma = {
    contentEntry: {
      findMany: async () => [{ id: "event-id", publishedRevisionId: "revision-id", createdAt: new Date("2026-01-01") }],
    },
    contentRevision: {
      findMany: async () => [{
        id: "revision-id",
        data: {
          date: "2026-06-21",
          year: 2025,
          category: "升格",
          title: "升格 Team SII",
          summary: "从练习到正式站在 Team SII 的队伍里。",
          tags: [],
          sourceUrl: "https://www.snh48.com/",
          sourceCheckedAt: "2026-12-16",
          sourceNote: "只在后台保留的核对备注",
        },
      }],
    },
  };
  const service = new ContentService(
    prisma as never,
    { publicByIds: async () => [] } as never,
    {} as never,
    {} as never,
  );

  const result = await service.publicTimelineChronology();

  assert.equal(result.items[0]?.year, 2026);
  assert.equal(result.items[0]?.dayOrder, 0);
  assert.equal(result.years[0]?.year, 2026);
  assert.equal("sourceNote" in (result.items[0] || {}), false);
  assert.equal(result.items[0]?.sourceUrl, "https://www.snh48.com/");
  assert.equal(result.items[0]?.sourceCheckedAt, "2026-12-16");
});
