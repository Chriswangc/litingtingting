import { PrismaClient, type Prisma } from "@prisma/client";
import {
  bilibiliSourcesSchema,
  normalizeBilibiliPlayerUrl,
  parseContentData,
  type ContentDataMap,
  type VideoSourceConfig,
} from "@liting/contracts";
import {
  assertAutoCreateLimit,
  classifyManagedSync,
  type ManagedSyncSnapshot,
} from "../src/content/bilibili-managed.js";
import { fetchBilibiliJson } from "./bilibili-http.js";

const prisma = new PrismaClient();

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

type ReplayCandidate = {
  archive: LiveArchive;
  slug: string;
  title: string;
  data: ContentDataMap["VIDEO"];
  tags: string[];
  note: string;
};

const sleep = (milliseconds: number) =>
  new Promise((resolve) => setTimeout(resolve, milliseconds));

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
  const first = await fetchBilibiliJson<{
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
      fetchBilibiliJson<typeof first>(urlFor(index + 2)),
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
  const first = await fetchBilibiliJson<{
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
      fetchBilibiliJson<typeof first>(urlFor(index + 2)),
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
      details[index] = await fetchBilibiliJson<VideoDetail>(url);
      await sleep(300);
    }
  }
  await Promise.all(Array.from({ length: 2 }, worker));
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
  const allowOverLimit = process.argv.includes("--allow-over-limit");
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
        where: { role: { in: ["OWNER", "ADMIN"] }, active: true },
        orderBy: { createdAt: "asc" },
      });
  if (!dryRun && !admin) throw new Error("没有可用管理员");

  const archives = await collectArchives(sources);
  const details = await fetchDetails(archives);
  const checkedAt = shanghaiDate(Math.floor(Date.now() / 1000));
  const counts = { created: 0, updated: 0, unchanged: 0, protected: 0 };
  const monthCounts: Record<string, number> = {};
  const candidates: ReplayCandidate[] = [];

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
    const tags = [...new Set(data.tags)];
    candidates.push({
      archive,
      slug,
      title,
      data,
      tags,
      note: `同步哔哩哔哩直播回放 ${archive.month}`,
    });
  }

  const existingEntries = await prisma.contentEntry.findMany({
    where: { type: "VIDEO", slug: { in: candidates.map((item) => item.slug) } },
    include: { revisions: { orderBy: { version: "desc" }, take: 1 } },
  });
  const existingBySlug = new Map(
    existingEntries.map((entry) => [entry.slug, entry]),
  );
  const planned = candidates.map((candidate) => {
    const existing = existingBySlug.get(candidate.slug);
    const snapshot: ManagedSyncSnapshot = existing
      ? {
          archivedAt: existing.archivedAt,
          publishedRevisionId: existing.publishedRevisionId,
          latestData: existing.revisions[0]?.data ?? null,
        }
      : null;
    return {
      candidate,
      action: classifyManagedSync(snapshot, candidate.data),
      protectedReason:
        existing?.archivedAt !== null && existing?.archivedAt !== undefined
          ? "已归档"
          : existing && existing.publishedRevisionId === null
            ? "已下线"
            : null,
    };
  });

  if (dryRun) {
    const labels = {
      create: "NEW",
      update: "UPDATE",
      unchanged: "UNCHANGED",
      protected: "PROTECTED",
    } as const;
    for (const [index, item] of planned.entries()) {
      const { candidate, action } = item;
      if (action === "create") counts.created += 1;
      if (action === "update") counts.updated += 1;
      if (action === "unchanged") counts.unchanged += 1;
      if (action === "protected") counts.protected += 1;
      console.log(
        `${String(index + 1).padStart(3, "0")} | ${labels[action]} | ${candidate.data.month ?? ""} | ${candidate.data.date} | ${candidate.title} | ${candidate.archive.bvid}`,
      );
    }
    console.log(
      `试运行通过：${planned.length} 条直播回放；将新增 ${counts.created}，更新 ${counts.updated}，未变化 ${counts.unchanged}，受保护跳过 ${counts.protected}；月份分布 ${JSON.stringify(monthCounts)}。`,
    );
    if (counts.created > 0) {
      console.log(`新增数量：${counts.created}（每轮自动发布上限 20 条）`);
    }
    return;
  }

  assertAutoCreateLimit(
    planned.filter((item) => item.action === "create").length,
    allowOverLimit,
  );

  for (const item of planned) {
    const candidate = item.candidate;
    if (item.action === "protected") {
      counts.protected += 1;
      console.log(
        `受保护跳过：${candidate.archive.bvid} | ${item.protectedReason ?? "受保护"} | ${candidate.title}`,
      );
      continue;
    }
    if (item.action === "unchanged") {
      counts.unchanged += 1;
      continue;
    }

    const outcome = await prisma.$transaction(
      async (
        transaction,
      ): Promise<"created" | "updated" | "unchanged" | "protected"> => {
        const { archive, slug, title, data, tags, note } = candidate;
        const existing = await transaction.contentEntry.findUnique({
          where: { type_slug: { type: "VIDEO", slug } },
          include: { revisions: { orderBy: { version: "desc" }, take: 1 } },
        });
        const currentAction = classifyManagedSync(
          existing
            ? {
                archivedAt: existing.archivedAt,
                publishedRevisionId: existing.publishedRevisionId,
                latestData: existing.revisions[0]?.data ?? null,
              }
            : null,
          data,
        );
        if (currentAction === "protected") return "protected";
        if (currentAction === "unchanged") return "unchanged";
        if (currentAction === "create") {
          const entry = await transaction.contentEntry.create({
            data: { type: "VIDEO", slug, title },
          });
          const revision = await transaction.contentRevision.create({
            data: {
              entryId: entry.id,
              version: 1,
              data: data as Prisma.InputJsonValue,
              note,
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
          return "created";
        }
        if (!existing)
          throw new Error(`${slug} 状态发生变化，请重新运行试运行`);
        const revision = await transaction.contentRevision.create({
          data: {
            entryId: existing.id,
            version: (existing.revisions[0]?.version || 0) + 1,
            data: data as Prisma.InputJsonValue,
            note,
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
        return "updated";
      },
    );
    counts[outcome] += 1;
  }

  const revalidateUrl = process.env.REVALIDATE_URL;
  if (revalidateUrl && counts.created + counts.updated > 0) {
    try {
      const response = await fetch(revalidateUrl, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${process.env.REVALIDATE_SECRET || ""}`,
        },
        body: JSON.stringify({ paths: ["/", "/videos"] }),
        signal: AbortSignal.timeout(5000),
      });
      if (!response.ok)
        console.warn(`公开页面缓存刷新返回 HTTP ${response.status}`);
    } catch (error) {
      console.warn(
        `公开页面缓存刷新失败：${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }
  console.log(
    `同步完成：来源 ${archives.length} 条，创建 ${counts.created}，更新 ${counts.updated}，未变化 ${counts.unchanged}，受保护跳过 ${counts.protected}。`,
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
