import { currentBuildId } from "@/lib/build-version";

export const dynamic = "force-dynamic";

export function GET() {
  try {
    return Response.json(
      { version: currentBuildId() },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return Response.json(
      { error: "缓存版本暂时不可用" },
      {
        status: 503,
        headers: { "Cache-Control": "no-store" },
      },
    );
  }
}
