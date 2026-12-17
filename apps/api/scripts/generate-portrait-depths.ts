import { readdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createPhotoDepth } from "../src/media/photo-depth.js";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const portraits = join(root, "web/public/portraits");
const force = process.argv.includes("--force");
const files = (await readdir(portraits))
  .filter((name) => name.endsWith("-800.webp"))
  .sort();

for (const file of files) {
  const output = join(portraits, file.replace(/\.webp$/, ".depth.png"));
  if (!force) {
    try {
      await readFile(output);
      continue;
    } catch {
      // The depth derivative has not been generated yet.
    }
  }
  const started = performance.now();
  const depth = await createPhotoDepth(await readFile(join(portraits, file)));
  await writeFile(output, depth.buffer);
  console.log(
    `${file} → ${file.replace(/\.webp$/, ".depth.png")} (${depth.status}, ${Math.round(performance.now() - started)}ms)`,
  );
}
