import test from "node:test";
import assert from "node:assert/strict";
import { collectMediaIds } from "./content.service.js";

test("collects media referenced by nested content fields", () => {
  const id = "833bb2c8-60e4-45ec-87f9-259bc09f87e5";
  const ids = collectMediaIds({ coverMediaId: id, items: [{ mediaId: id }], other: { mediaIds: [id] } });
  assert.deepEqual([...ids], [id]);
});
