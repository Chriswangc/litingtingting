// Run locally with node scripts/prepare-memorial.mjs. The source stays outside Git and Docker.
import { readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";

const source = new URL("../500人名单.json", import.meta.url);
const output = new URL(
  "../apps/web/src/app/memorial/0605/stars.json",
  import.meta.url,
);
const rows = JSON.parse(await readFile(source, "utf8"));
const thresholds = [2, 10, 50, 200, 500];
const seen = new Set();
const stars = rows.map(({ 用户名: name, 票数: votes }) => {
  if (
    typeof name !== "string" ||
    !name.trim() ||
    seen.has(name) ||
    !Number.isFinite(votes) ||
    votes <= 0
  )
    throw new Error("名单中有缺失、重复的昵称或无效票数，请核对原始名单。");
  seen.add(name);
  return { name, tier: thresholds.filter((min) => votes >= min).length };
});
if (stars.length !== 500) throw new Error("0605 纪念名单应包含 500 个昵称。");

// A stable shuffle keeps regenerated diffs small and independent of vote order.
const key = (star) => createHash("sha256").update(star.name).digest("hex");
stars.sort((a, b) => key(a).localeCompare(key(b)));
await writeFile(output, JSON.stringify(stars, null, 2) + "\n");
