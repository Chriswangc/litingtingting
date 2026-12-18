import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

export function currentBuildId() {
  const candidates = [
    process.env.NEXT_DEPLOYMENT_ID,
    path.join(process.cwd(), ".next", "BUILD_ID"),
    path.join(process.cwd(), "apps", "web", ".next", "BUILD_ID"),
    path.join(
      process.cwd(),
      "apps",
      "web",
      ".next",
      "standalone",
      "apps",
      "web",
      ".next",
      "BUILD_ID",
    ),
  ].filter((value): value is string => Boolean(value));

  for (const candidate of candidates) {
    if (!existsSync(candidate)) continue;
    const value = readFileSync(candidate, "utf8").trim();
    if (value) return value;
  }
  throw new Error("找不到当前 Web 构建版本");
}
