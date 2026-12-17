import { PrismaClient, type Prisma } from "@prisma/client";
import {
  bilibiliSourcesSchema,
  normalizeBilibiliPlayerUrl,
  parseContentData,
  type VideoSourceConfig,
} from "@liting/contracts";
import { isDeepStrictEqual } from "node:util";

const prisma = new PrismaClient();
const headers = {
  "user-agent": "Mozilla/5.0",
  referer: "https://space.bilibili.com/259689/lists",
};

type LiveArchive = {
  bvid: string;
  title: string;
  duration: number;
  pubdate: number;
  month: string;
  sourceTitle: string;
};

type VideoDetail = {
  bvid: string;
  title: string;
  duration: number;
  pubdate: number;
  owner: { name: string };
  pages: Array<{ cid: number; page: number }>;
};

const sleep = (milliseconds: number) =>
  new Promise((resolve) => setTimeout(resolve, milliseconds));

async function fetchJson<T>(url: string): Promise<T> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    try {
      const response = await fetch(url, {
        headers,
        signal: AbortSignal.timeout(15_000),
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const body = (await response.json()) as {
        code: number;
        message: string;
        data: T;
      };
      if (body.code !== 0) throw new Error(`${body.code}: ${body.message}`);
      return body.data;
    } catch (error) {
      lastError = error;
      if (attempt < 3) await sleep(attempt * 500);
    }
  }
  throw lastError;
}

function monthFromTitle(title: string) {
  const match = title
    .normalize("NFKC")
    .match(/(20\d{2})(0[1-9]|1[0-2])(?:\d{2})?/);
  return match ? `${match[1]}-${match[2]}` : null;
}

async function fetchCollection(collection: VideoSourceConfig) {
  const pageSize = 30;
  const urlFor = (page: number) => {
    const url = new URL(
      "https://api.bilibili.com/x/polymer/web-space/seasons_archives_list",
    );
    url.search = new URLSearchParams({
      mid: String(collection.mid),
      season_id: String(collection.id),
      sort_reverse: "false",
      page_num: String(page),
      page_size: String(pageSize),
    }).toString();
    return url.toString();
  };
  const first = await fetchJson<{
    archives: Array<{
      bvid: string;
      title: string;
      duration: number;
      pubdate: number;
    }>;
    meta: { total: number };
  }>(urlFor(1));
  const pageCount = Math.ceil(first.meta.total / pageSize);
  const remaining = await Promise.all(
    Array.from({ length: Math.max(0, pageCount - 1) }, (_, index) =>
      fetchJson<typeof first>(urlFor(index + 2)),
    ),
  );
  const archives = [first, ...remaining].flatMap((page) => page.archives);
  if (archives.length !== first.meta.total) {
    throw new Error(
      `${collection.name} 分页不完整：声明 ${first.meta.total} 条，取得 ${archives.length} 条`,
    );
  }
  return archives.map((archive) => {
    const month = collection.month || monthFromTitle(archive.title);
    if (!month) throw new Error(`${archive.bvid} 无法判断直播月份`);
    return { ...archive, month, sourceTitle: collection.name };
  });
}

async function fetchSeries(source: VideoSourceConfig) {
  const urlFor = (page: number) => {
    const url = new URL("https://api.bilibili.com/x/series/archives");
    url.search = new URLSearchParams({
      mid: String(source.mid),
      series_id: String(source.id),
      only_normal: "true",
      sort: "desc",
      pn: String(page),
      ps: "30",
    }).toString();
    return url.toString();
  };
  const first = await fetchJson<{
    archives: Array<{
      bvid: string;
      title: string;
      duration: number;
      pubdate: number;
    }>;
    page: { total: number };
  }>(urlFor(1));
  const pageCount = Math.ceil(first.page.total / 30);
  const remaining = await Promise.all(
    Array.from({ length: Math.max(0, pageCount - 1) }, (_, index) =>
      fetchJson<typeof first>(urlFor(index + 2)),
    ),
  );
  return [first, ...remaining]
    .flatMap((page) => page.archives)
    .map((archive) => {
      const month = monthFromTitle(archive.title);
      if (!month) throw new Error(`${archive.bvid} 无法判断直播月份`);
      return {
        ...archive,
        month,
        sourceTitle: source.name,
      };
    });
}

async function collectArchives(sources: VideoSourceConfig[]) {
  const groups: LiveArchive[][] = [];
  for (const collection of sources.filter(
    (source) => source.kind === "collection",
  )) {
    groups.push(await fetchCollection(collection));
    await sleep(350);
  }
  for (const series of sources.filter((source) => source.kind === "series")) {
    groups.push(await fetchSeries(series));
    await sleep(350);
  }
  const byBvid = new Map<string, LiveArchive>();
  for (const archive of groups.flat()) {
    if (!byBvid.has(archive.bvid)) byBvid.set(archive.bvid, archive);
  }
  return [...byBvid.values()].sort(
    (left, right) =>
      right.month.localeCompare(left.month) ||
      right.pubdate - left.pubdate ||
      left.bvid.localeCompare(right.bvid),
  );
}

async function fetchDetails(archives: LiveArchive[]) {
  const details = new Array<VideoDetail>(archives.length);
  let cursor = 0;
  async function worker() {
    while (cursor < archives.length) {
      const index = cursor;
      cursor += 1;
      const archive = archives[index]!;
      const url = `https://api.bilibili.com/x/web-interface/view?${new URLSearchParams({ bvid: archive.bvid })}`;
      details[index] = await fetchJson<VideoDetail>(url);
      await sleep(100);
    }
  }
  await Promise.all(Array.from({ length: 4 }, worker));
  return details;
}

function shanghaiDate(timestamp: number) {
  return new Date(timestamp * 1000).toLocaleDateString("sv-SE", {
    timeZone: "Asia/Shanghai",
  });
}

function dateDigits(title: string) {
  const normalized = title
    .normalize("NFKC")
    .replace(/(?<!\d)206(\d{4})(?!\d)/g, "26$1");
  const full = normalized.match(/20\d{6}/)?.[0];
  if (full) return full;
  const short = normalized.match(
    /(?<!\d)(2[5-6])(0[1-9]|1[0-2])([0-2]\d|3[01])(?!\d)/,
  );
  return short ? `20${short[1]}${short[2]}${short[3]}` : null;
}

function dateFor(title: string, month: string, publishedAt: number) {
  const digits = dateDigits(title);
  if (digits)
    return `${digits.slice(0, 4)}-${digits.slice(4, 6)}-${digits.slice(6, 8)}`;
  const monthOnly = monthFromTitle(title);
  if (monthOnly) return `${monthOnly}-01`;
  return `${month}-01` || shanghaiDate(publishedAt);
}

function displayTitle(rawTitle: string, month: string) {
  const normalized = rawTitle.normalize("NFKC");
  const fullDate = dateDigits(normalized);
  const suffix = normalized.match(/-(\d+)\s*$/)?.[1];
  if (fullDate) {
    const value = `${fullDate.slice(0, 4)}.${fullDate.slice(4, 6)}.${fullDate.slice(6, 8)}`;
    return `李婷直播回放 · ${value}${suffix ? `（${suffix}）` : ""}`;
  }
  if (monthFromTitle(normalized)) {
    return `李婷直播回放 · ${month.slice(0, 4)}年${Number(month.slice(5, 7))}月`;
  }
  return [
    "李婷直播回放",
    normalized
      .replace(/[【]]\s*李婷[^】]*[】]/g, " ")
      .replace(/\s+/g, " ")
      .trim(),
  ]
    .filter(Boolean)
    .join(" · ")
    .slice(0, 120);
}

async function main() {
  const dryRun = process.argv.includes("--dry-run");
  const setting = await prisma.siteSetting.findUnique({
    where: { key: "bilibiliSources" },
  });
  if (!setting) {
    throw new Error(
      "数据库缺少 bilibiliSources 配置，请先在后台站点配置中填写",
    );
  }
  const sources = bilibiliSourcesSchema
    .parse(setting.value)
    .videos.filter((source) => source.enabled);
  if (!sources.length) throw new Error("bilibiliSources.videos 没有启用的来源");
  const admin = dryRun
    ? null
    : await prisma.user.findFirst({
        where: { role: { in: ["SUPER_ADMIN", "ADMIN"] }, active: true },
        orderBy: { createdAt: "asc" },
      });
  if (!dryRun && !admin) throw new Error("没有可用管理员");

  const archives = await collectArchives(sources);
  const details = await fetchDetails(archives);
  const checkedAt = shanghaiDate(Math.floor(Date.now() / 1000));
  const counts = { validated: 0, created: 0, updated: 0, unchanged: 0 };
  const monthCounts: Record<string, number> = {};

  for (const [index, archive] of archives.entries()) {
    const detail = details[index]!;
    const page = detail.pages[0];
    if (!page) throw new Error(`${archive.bvid} 没有可播放分 P`);
    const playerUrl = normalizeBilibiliPlayerUrl(
      `https://player.bilibili.com/player.html?${new URLSearchParams({
        bvid: archive.bvid,
        cid: String(page.cid),
        p: String(page.page),
        high_quality: "1",
        danmaku: "0",
        poster: "0",
      })}`,
    );
    if (!playerUrl) throw new Error(`${archive.bvid} 无法生成播放器地址`);
    const rawTitle = detail.title || archive.title;
    const title = displayTitle(rawTitle, archive.month);
    const date = dateFor(
      rawTitle,
      archive.month,
      detail.pubdate || archive.pubdate,
    );
    const owner = detail.owner.name;
    const uploadDate = shanghaiDate(detail.pubdate || archive.pubdate);
    const slug = `bilibili-live-${archive.bvid.toLowerCase()}`;
    const data = parseContentData("VIDEO", {
      date,
      year: Number(date.slice(0, 4)),
      month: archive.month,
      title,
      kind: "直播回放",
      platform: "bilibili",
      bvid: archive.bvid,
      playerUrl,
      sourceUrl: `https://www.bilibili.com/video/${archive.bvid}`,
      production: "李婷口袋直播回放",
      creator: owner,
      summary: `哔哩哔哩 UP 主「${owner}」发布的李婷直播回放，原题「${rawTitle}」。收录于「${archive.sourceTitle}」，发布日期 ${uploadDate}。`,
      tags: ["直播回放", "口袋直播", archive.month],
      sourceCheckedAt: checkedAt,
      sourceNote: `通过哔哩哔哩公开合集「${archive.sourceTitle}」与视频详情接口核对后导入。`,
    });
    monthCounts[archive.month] = (monthCounts[archive.month] || 0) + 1;

    if (dryRun) {
      counts.validated += 1;
      console.log(
        `${String(index + 1).padStart(3, "0")} | ${archive.month} | ${date} | ${title} | ${archive.bvid}`,
      );
      continue;
    }
    const tags = [...new Set(data.tags)];
    const outcome = await prisma.$transaction(async (transaction) => {
      const existing = await transaction.contentEntry.findUnique({
        where: { type_slug: { type: "VIDEO", slug } },
        include: { revisions: { orderBy: { version: "desc" }, take: 1 } },
      });
      if (
        existing?.revisions[0] &&
        isDeepStrictEqual(existing.revisions[0].data, data)
      ) {
        return "unchanged" as const;
      }
      if (!existing) {
        const entry = await transaction.contentEntry.create({
          data: { type: "VIDEO", slug, title },
        });
        const revision = await transaction.contentRevision.create({
          data: {
            entryId: entry.id,
            version: 1,
            data: data as Prisma.InputJsonValue,
            note: `同步哔哩哔哩直播回放 ${archive.month}`,
            year: data.year,
            kind: data.kind,
            tags,
            submittedAt: new Date(),
            publishedAt: new Date(),
            createdById: admin!.id,
          },
        });
        await transaction.contentEntry.update({
          where: { id: entry.id },
          data: {
            publishedRevisionId: revision.id,
            publishedYear: data.year,
            publishedKind: data.kind,
            publishedTags: tags,
          },
        });
        return "created" as const;
      }
      const revision = await transaction.contentRevision.create({
        data: {
          entryId: existing.id,
          version: (existing.revisions[0]?.version || 0) + 1,
          data: data as Prisma.InputJsonValue,
          note: `同步哔哩哔哩直播回放 ${archive.month}`,
          year: data.year,
          kind: data.kind,
          tags,
          submittedAt: new Date(),
          publishedAt: new Date(),
          createdById: admin!.id,
        },
      });
      await transaction.contentEntry.update({
        where: { id: existing.id },
        data: {
          title,
          publishedRevisionId: revision.id,
          publishedYear: data.year,
          publishedKind: data.kind,
          publishedTags: tags,
          archivedAt: null,
        },
      });
      return "updated" as const;
    });
    counts[outcome] += 1;
  }

  const revalidateUrl = process.env.REVALIDATE_URL;
  if (!dryRun && revalidateUrl) {
    await fetch(revalidateUrl, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${process.env.REVALIDATE_SECRET || ""}`,
      },
      body: JSON.stringify({ paths: ["/", "/videos"] }),
    }).catch(() => undefined);
  }
  console.log(
    dryRun
      ? `试运行通过：${archives.length} 条直播回放，月份分布 ${JSON.stringify(monthCounts)}`
      : `同步完成：${archives.length} 条，创建 ${counts.created}，更新 ${counts.updated}，未变化 ${counts.unchanged}。`,
  );
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
