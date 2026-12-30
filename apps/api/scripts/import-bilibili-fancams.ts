import { PrismaClient, type Prisma } from "@prisma/client";
import {
  bilibiliSourcesSchema,
  normalizeBilibiliPlayerUrl,
  parseContentData,
  type ContentDataMap,
  type StageSourceConfig,
} from "@liting/contracts";
import {
  assertAutoCreateLimit,
  classifyManagedSync,
  type ManagedSyncSnapshot,
} from "../src/content/bilibili-managed.js";
import { fetchBilibiliJson } from "./bilibili-http.js";

const prisma = new PrismaClient();

type Source = StageSourceConfig;

type Archive = {
  bvid: string;
  title: string;
  duration: number;
  pubdate: number;
  source: Source;
};

type VideoDetail = {
  bvid: string;
  title: string;
  duration: number;
  pubdate: number;
  owner: { mid: number; name: string };
  pages: Array<{ cid: number; page: number }>;
};

type StageCandidate = {
  archive: Archive;
  slug: string;
  title: string;
  data: ContentDataMap["STAGE"];
  year: number;
  kind: string;
  tags: string[];
  note: string;
};

const sleep = (milliseconds: number) =>
  new Promise((resolve) => setTimeout(resolve, milliseconds));

async function fetchCollection(source: Source) {
  const pageSize = 30;
  const firstUrl = new URL(
    "https://api.bilibili.com/x/polymer/web-space/seasons_archives_list",
  );
  firstUrl.search = new URLSearchParams({
    mid: String(source.mid),
    season_id: String(source.id),
    sort_reverse: "false",
    page_num: "1",
    page_size: String(pageSize),
  }).toString();
  const first = await fetchBilibiliJson<{
    archives: Array<{
      bvid: string;
      title: string;
      duration: number;
      pubdate: number;
    }>;
    meta: { total: number };
  }>(firstUrl.toString(), source.pageUrl);
  const pageCount = Math.ceil(first.meta.total / pageSize);
  const remaining = await Promise.all(
    Array.from({ length: Math.max(0, pageCount - 1) }, async (_, index) => {
      const url = new URL(firstUrl);
      url.searchParams.set("page_num", String(index + 2));
      return fetchBilibiliJson<typeof first>(url.toString(), source.pageUrl);
    }),
  );
  const archives = [first, ...remaining].flatMap((page) => page.archives);
  const unique = new Set(archives.map((archive) => archive.bvid));
  if (archives.length !== first.meta.total || unique.size !== archives.length) {
    throw new Error(
      `${source.name} 分页不完整：声明 ${first.meta.total} 条，取得 ${archives.length} 条`,
    );
  }
  return archives.map((archive) => ({ ...archive, source }));
}

async function fetchSeries(source: Source) {
  const archiveUrl = (page: number) => {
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
  }>(archiveUrl(1), source.pageUrl);
  const pageCount = Math.ceil(first.page.total / 30);
  const remaining = await Promise.all(
    Array.from({ length: Math.max(0, pageCount - 1) }, (_, index) =>
      fetchBilibiliJson<typeof first>(archiveUrl(index + 2), source.pageUrl),
    ),
  );
  const archives = [first, ...remaining].flatMap((page) => page.archives);
  const unique = new Set(archives.map((archive) => archive.bvid));
  if (archives.length !== first.page.total || unique.size !== archives.length) {
    throw new Error(
      `${source.name} 分页不完整：声明 ${first.page.total} 条，取得 ${archives.length} 条`,
    );
  }
  return archives.map((archive) => ({ ...archive, source }));
}

async function collectArchives(sources: StageSourceConfig[]) {
  const groups = await Promise.all(
    sources.map((source) => {
      if (source.kind === "series") return fetchSeries(source);
      if (source.kind !== "supplemental") return fetchCollection(source);
      return Promise.resolve(
        (source.bvids || []).map((bvid) => ({
          bvid,
          title: "",
          duration: 0,
          pubdate: 0,
          source,
        })),
      );
    }),
  );
  const byBvid = new Map<string, Archive>();
  for (const archive of groups.flat()) {
    if (!byBvid.has(archive.bvid)) byBvid.set(archive.bvid, archive);
  }
  return [...byBvid.values()];
}

async function fetchDetails(archives: Archive[]) {
  const details = new Array<VideoDetail>(archives.length);
  let cursor = 0;
  async function worker() {
    while (cursor < archives.length) {
      const index = cursor;
      cursor += 1;
      const archive = archives[index]!;
      const url = `https://api.bilibili.com/x/web-interface/view?${new URLSearchParams({ bvid: archive.bvid })}`;
      details[index] = await fetchBilibiliJson<VideoDetail>(
        url,
        `https://www.bilibili.com/video/${archive.bvid}`,
      );
      await sleep(180);
    }
  }
  await Promise.all(Array.from({ length: 3 }, worker));
  return details;
}

function shanghaiDate(timestamp: number) {
  return new Date(timestamp * 1000).toLocaleDateString("sv-SE", {
    timeZone: "Asia/Shanghai",
  });
}

function isValidDate(value: string) {
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year!, month! - 1, day!));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month! - 1 &&
    date.getUTCDate() === day
  );
}

function performanceDate(title: string, publishedAt: number) {
  const normalized = title.normalize("NFKC");
  const fullDate = normalized.match(/(20\d{2})(\d{2})(\d{2})/);
  if (fullDate) {
    const value = `${fullDate[1]}-${fullDate[2]}-${fullDate[3]}`;
    if (isValidDate(value)) return value;
  }
  const shortDate = normalized.match(/(?<!\d)(2[5-6])(\d{2})(\d{2})(?!\d)/);
  if (shortDate) {
    const value = `20${shortDate[1]}-${shortDate[2]}-${shortDate[3]}`;
    if (isValidDate(value)) return value;
  }
  const monthDay = normalized.match(/(\d{1,2})月(\d{1,2})日/);
  if (monthDay) {
    const year = shanghaiDate(publishedAt).slice(0, 4);
    const value = `${year}-${monthDay[1]!.padStart(2, "0")}-${monthDay[2]!.padStart(2, "0")}`;
    if (isValidDate(value)) return value;
  }
  return shanghaiDate(publishedAt);
}

function cleanTitle(title: string) {
  const cleaned = title
    .normalize("NFKC")
    .replace(/[【[]\s*李婷\s*[】\]]/g, " ")
    .replace(/[【[]\s*(?:4k)?\s*直拍\s*[】\]]/gi, " ")
    .replace(/snh48\s*[-_|｜]?\s*李婷/gi, " ")
    .replace(/李婷/g, " ")
    .replace(/[【[]\s*[】\]]/g, " ")
    .replace(/snh48/gi, "SNH48")
    .replace(/20\d{6}/g, " ")
    .replace(/(?<!\d)(?:25|26)\d{4}(?!\d)/g, " ")
    .replace(/\d{1,2}月\d{1,2}日/g, " ")
    .replace(/4k\s*\/\s*\d+/gi, " ")
    .replace(/4k\s*focus/gi, " ")
    .replace(/\b(?:focus|4k|uhd)\b/gi, " ")
    .replace(/双机位|多机位/g, " ")
    .replace(/[【[]\s*[】\]]/g, " ")
    .replace(/['"’]\s*(?=[丨|｜])/g, " ")
    .replace(/[丨|｜]+/g, " ")
    .replace(/^[\s\-_—:：,，+'"’丨]+|[\s\-_—:：,，+'"’丨]+$/g, "")
    .replace(/\s+/g, " ")
    .trim();
  return (cleaned.length >= 1 ? cleaned : title.normalize("NFKC").trim()).slice(
    0,
    100,
  );
}

function appearanceOf(title: string) {
  if (/首演/.test(title)) return "首演" as const;
  if (/助演|助唱|赵天杨毕业公演/.test(title)) return "特邀" as const;
  return "出演" as const;
}

function tagsOf(title: string, source: Source) {
  const normalized = title.normalize("NFKC");
  const tags = ["B站直拍", "李婷 Focus"];
  if (source.tag) tags.push(source.tag);
  if (/全场/.test(normalized)) tags.push("全场");
  if (/双机位/.test(normalized)) tags.push("双机位");
  if (/多机位/.test(normalized)) tags.push("多机位");
  if (/4k/i.test(normalized)) tags.push("4K");
  if (/首演/.test(normalized)) tags.push("首演");
  if (/助演|助唱|赵天杨毕业公演/.test(normalized)) tags.push("助演");
  if (/巡演/.test(normalized)) tags.push("巡演");
  return [...new Set(tags)];
}

function durationText(seconds: number) {
  const minutes = Math.floor(seconds / 60);
  const remaining = seconds % 60;
  return `${minutes}分${String(remaining).padStart(2, "0")}秒`;
}

function summaryFor(
  owner: string,
  source: Source,
  rawTitle: string,
  duration: number,
  uploadDate: string,
) {
  const placement =
    source.kind === "series"
      ? `发布在系列「${source.name}」中的李婷直拍`
      : source.kind === "season"
        ? `发布在合集「${source.name}」中的李婷直拍`
        : source.kind === "collection"
          ? `收录在合集「${source.name}」中的李婷直拍`
          : "发布的李婷直拍";
  return `哔哩哔哩 UP 主「${owner}」${placement}，原题为「${rawTitle}」。视频时长 ${durationText(duration)}，发布日期 ${uploadDate}。`;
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
    .stages.filter((source) => source.enabled);
  if (!sources.length) throw new Error("bilibiliSources.stages 没有启用的来源");
  const admin = dryRun
    ? null
    : await prisma.user.findFirst({
        where: { role: { in: ["OWNER", "ADMIN"] }, active: true },
        orderBy: { createdAt: "asc" },
      });
  if (!dryRun && !admin) {
    throw new Error("数据库中还没有可用管理员，无法记录导入修订");
  }

  const archives = await collectArchives(sources);
  const details = await fetchDetails(archives);
  const checkedAt = shanghaiDate(Math.floor(Date.now() / 1000));
  const counts = { created: 0, updated: 0, unchanged: 0, protected: 0 };
  const candidates: StageCandidate[] = [];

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
    const title = cleanTitle(rawTitle);
    const publishedAt = detail.pubdate || archive.pubdate;
    const date = performanceDate(rawTitle, publishedAt);
    const duration = detail.duration || archive.duration;
    const owner = detail.owner.name;
    const uploadDate = shanghaiDate(publishedAt);
    const slug = `bilibili-focus-${archive.bvid.toLowerCase()}`;
    const data = parseContentData("STAGE", {
      date,
      year: Number.parseInt(date.slice(0, 4), 10),
      production: archive.source.production,
      title,
      songs: [],
      summary: summaryFor(
        owner,
        archive.source,
        rawTitle,
        duration,
        uploadDate,
      ),
      appearance: appearanceOf(rawTitle),
      mediaIds: [],
      videoIds: [],
      clips: [
        {
          title: rawTitle,
          playerUrl,
          credit: owner,
          sourceUrl: `https://www.bilibili.com/video/${archive.bvid}`,
        },
      ],
      tags: tagsOf(rawTitle, archive.source),
      sourceUrl: archive.source.pageUrl,
      sourceCheckedAt: checkedAt,
      sourceNote: `通过哔哩哔哩公开列表与视频详情接口核对 UP 主「${owner}」的${archive.source.production}后导入。`,
    });
    const year = data.year;
    const kind = data.appearance;
    const tags = data.tags;
    const note = `同步哔哩哔哩「${archive.source.name}」全部直拍`;
    candidates.push({
      archive,
      slug,
      title,
      data,
      year,
      kind,
      tags,
      note,
    });
  }

  const existingEntries = await prisma.contentEntry.findMany({
    where: { type: "STAGE", slug: { in: candidates.map((item) => item.slug) } },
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
        `${String(index + 1).padStart(2, "0")} | ${labels[action]} | ${candidate.data.date} | ${candidate.kind} | ${candidate.title} | ${candidate.archive.bvid} | ${candidate.data.clips[0]?.credit ?? ""}`,
      );
    }
    console.log(
      `试运行通过：数据库配置来源共 ${planned.length} 条直拍；将新增 ${counts.created}，更新 ${counts.updated}，未变化 ${counts.unchanged}，受保护跳过 ${counts.protected}。`,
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
  const detailPaths = ["/", "/stages", "/sitemap.xml"];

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
        const { archive, slug, title, data, year, kind, tags, note } =
          candidate;
        const existing = await transaction.contentEntry.findUnique({
          where: { type_slug: { type: "STAGE", slug } },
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
            data: { type: "STAGE", slug, title },
          });
          const revision = await transaction.contentRevision.create({
            data: {
              entryId: entry.id,
              version: 1,
              data: data as Prisma.InputJsonValue,
              note,
              year,
              kind,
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
              publishedYear: year,
              publishedKind: kind,
              publishedTags: tags,
            },
          });
          await transaction.auditLog.create({
            data: {
              actorId: admin!.id,
              action: "content.bilibili_import.create",
              entityType: "ContentEntry",
              entityId: entry.id,
              metadata: {
                bvid: archive.bvid,
                mid: archive.source.mid,
                source: archive.source.name,
              },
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
            year,
            kind,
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
            publishedYear: year,
            publishedKind: kind,
            publishedTags: tags,
            archivedAt: null,
          },
        });
        await transaction.auditLog.create({
          data: {
            actorId: admin!.id,
            action: "content.bilibili_import.update",
            entityType: "ContentEntry",
            entityId: existing.id,
            metadata: {
              bvid: archive.bvid,
              mid: archive.source.mid,
              source: archive.source.name,
              version: revision.version,
            },
          },
        });
        return "updated";
      },
    );
    counts[outcome] += 1;
    if (outcome === "created" || outcome === "updated") {
      detailPaths.push(`/stages/${candidate.slug}`);
    }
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
        body: JSON.stringify({ paths: detailPaths }),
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
