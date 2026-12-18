import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { currentBuildId } from "@/lib/build-version";

export const dynamic = "force-dynamic";

function workerScript() {
  const candidates = [
    path.join(process.cwd(), "public", "gallery-cache-sw.js"),
    path.join(process.cwd(), "apps", "web", "public", "gallery-cache-sw.js"),
  ];
  for (const candidate of candidates) {
    if (existsSync(/* turbopackIgnore: true */ candidate)) {
      return readFileSync(/* turbopackIgnore: true */ candidate, "utf8");
    }
  }
  throw new Error("找不到缓存 Worker 脚本");
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ version: string }> },
) {
  const { version } = await context.params;
  if (version !== currentBuildId()) {
    return new Response("Not found", { status: 404 });
  }
  try {
    return new Response(workerScript(), {
      headers: {
        "Content-Type": "application/javascript; charset=utf-8",
        "Cache-Control": "no-store",
        "Service-Worker-Allowed": "/",
      },
    });
  } catch {
    return new Response("Service Worker unavailable", { status: 503 });
  }
}
