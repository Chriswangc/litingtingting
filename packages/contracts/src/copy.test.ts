import test from "node:test";
import assert from "node:assert/strict";
import {
  archivalCopyValues,
  changedCopySlots,
  copyPageIds,
  copyValuesSchema,
  defaultCopyValues,
  resolveCopyValues,
  validateCopySlot,
} from "./copy.js";

test("every registered copy page has a valid current baseline and archival submission", () => {
  for (const page of copyPageIds) {
    const baseline = copyValuesSchema(page).safeParse(defaultCopyValues(page));
    const archival = copyValuesSchema(page).safeParse(archivalCopyValues(page));
    assert.equal(baseline.success, true, `${page} baseline should validate`);
    assert.equal(
      archival.success,
      true,
      `${page} archival copy should validate`,
    );
  }
});

test("published values gain newly registered defaults without accepting unknown fields", () => {
  assert.deepEqual(
    resolveCopyValues("about", { title: "只发布过的标题" }).title,
    "只发布过的标题",
  );
  assert.equal(
    resolveCopyValues("about", { title: "标题" }).lead,
    defaultCopyValues("about").lead,
  );
  const result = copyValuesSchema("about").safeParse({
    ...defaultCopyValues("about"),
    injected: "不应接受",
  });
  assert.equal(result.success, false);
});

test("copy is plain text with controlled line breaks", () => {
  assert.equal(validateCopySlot("about", "title", "第一行\r\n第二行").ok, true);
  assert.deepEqual(
    validateCopySlot("about", "title", "第一行\n第二行\n第三行"),
    {
      ok: false,
      message: "“主标题”最多填写 2 行",
    },
  );
  assert.equal(
    validateCopySlot("quotes", "lead", "<strong>原话</strong>").ok,
    false,
  );
  assert.equal(validateCopySlot("quotes", "lead", "   ").ok, false);
});

test("administrator diffs identify only changed positions", () => {
  const before = defaultCopyValues("stages");
  const after = {
    ...before,
    title: "公演与舞台",
    lead: "按日期整理的舞台记录。",
  };
  assert.deepEqual(
    changedCopySlots("stages", before, after).map((change) => change.id),
    ["title", "lead"],
  );
});
