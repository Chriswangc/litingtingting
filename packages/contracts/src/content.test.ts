import test from "node:test";
import assert from "node:assert/strict";
import { parseContentData, supportSchema, videoSchema } from "./index.js";

const source = {
  sourceUrl: "https://www.snh48.com/",
  sourceCheckedAt: "2026-12-16",
  sourceNote: "公开资料核对",
};

test("support content rejects fundraising fields", () => {
  assert.throws(() =>
    parseContentData("SUPPORT", {
      date: "2026-02-08",
      year: 2026,
      kind: "公开成果",
      state: "已归档",
      title: "生日公演应援",
      summary: "记录现场公开完成情况",
      targetAmount: 10000,
      ...source,
    }),
  );
  assert.equal(supportSchema.safeParse({}).success, false);
});

test("video references must be Bilibili BV ids", () => {
  const base = {
    date: "2026-04-01",
    year: 2026,
    title: "《看春春欲晚》舞台",
    kind: "官方直拍",
    platform: "bilibili",
    bvid: "BV1p5sm6vEJR",
    sourceUrl: "https://www.bilibili.com/video/BV1p5sm6vEJR",
    sourceCheckedAt: "2026-12-16",
  };
  assert.equal(videoSchema.safeParse(base).success, true);
  assert.equal(videoSchema.safeParse({ ...base, bvid: "not-a-bv" }).success, false);
});
