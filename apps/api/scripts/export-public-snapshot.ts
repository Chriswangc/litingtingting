import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { copyPageIds, defaultCopyValues } from "@liting/contracts";

const apiBase = (
  process.env.PUBLIC_API_URL ||
  process.env.API_PUBLIC_URL ||
  "http://localhost:3101/api/v1"
).replace(/\/$/, "");
const output = path.resolve(
  process.cwd(),
  process.env.PUBLIC_SNAPSHOT_OUTPUT || "../web/public-content-snapshot.json",
);

type ListResponse = {
  total: number;
  items: Array<{ slug: string }>;
};

async function getJson<T>(pathname: string): Promise<T> {
  const response = await fetch(`${apiBase}${pathname}`, {
    signal: AbortSignal.timeout(30_000),
  });
  if (!response.ok) {
    throw new Error(`${pathname} 返回 HTTP ${response.status}`);
  }
  return (await response.json()) as T;
}

async function main() {
  const snapshot: Record<string, unknown> = {};
  const direct = [
    "/public/site",
    "/public/home",
    "/public/support-center",
    "/public/timeline/chronology",
    "/public/sitemap",
  ];
  await Promise.all(
    direct.map(async (pathname) => {
      snapshot[pathname] = await getJson(pathname);
    }),
  );
  await Promise.all(
    copyPageIds.map(async (page) => {
      const pathname = `/public/copy/${page}`;
      try {
        snapshot[pathname] = await getJson(pathname);
      } catch (error) {
        // A Web upgrade can export its build snapshot while the previous API
        // is still serving. Copy defaults are the correct unpublished state.
        if (
          error instanceof Error &&
          /返回 HTTP (?:400|404)/.test(error.message)
        ) {
          snapshot[pathname] = defaultCopyValues(page);
          return;
        }
        throw error;
      }
    }),
  );

  const types = [
    "stages",
    "videos",
    "gallery",
    "support",
    "topics",
    "quotes",
    "guide",
    "profile",
    "timeline",
  ];
  const details = new Map<string, string[]>();
  for (const type of types) {
    const pageSize = 48;
    const query = (page: number) =>
      `/public/${type}?${new URLSearchParams({
        page: String(page),
        pageSize: String(pageSize),
      })}`;
    const firstPath = query(1);
    const first = await getJson<ListResponse>(firstPath);
    snapshot[firstPath] = first;
    const pageCount = Math.ceil(first.total / pageSize);
    const rest = await Promise.all(
      Array.from({ length: Math.max(0, pageCount - 1) }, async (_, index) => {
        const pathname = query(index + 2);
        const value = await getJson<ListResponse>(pathname);
        snapshot[pathname] = value;
        return value;
      }),
    );
    fullItems(type, [first, ...rest], details);
  }
  snapshot["/public/profile"] = snapshot["/public/profile?page=1&pageSize=48"];
  snapshot["/public/guide?pageSize=48"] =
    snapshot["/public/guide?page=1&pageSize=48"];

  await Promise.all(
    [...details.entries()].flatMap(([type, slugs]) =>
      slugs.map(async (slug) => {
        const pathname = `/public/${type}/${slug}`;
        snapshot[pathname] = await getJson(pathname);
      }),
    ),
  );

  await mkdir(path.dirname(output), { recursive: true });
  await writeFile(output, JSON.stringify(snapshot), "utf8");
  console.log(
    `公开内容快照已生成：${Object.keys(snapshot).length} 个响应，${output}`,
  );
}

function fullItems(
  type: string,
  pages: ListResponse[],
  details: Map<string, string[]>,
) {
  if (!["stages", "support", "topics"].includes(type)) return;
  details.set(
    type,
    pages.flatMap((page) => page.items.map((item) => item.slug)),
  );
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
