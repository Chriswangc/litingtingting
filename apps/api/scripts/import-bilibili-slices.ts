import { PrismaClient, type Prisma } from "@prisma/client";
import { readFile } from "node:fs/promises";
import { isDeepStrictEqual } from "node:util";
import { z } from "zod";
import { assertAutoCreateLimit } from "../src/content/bilibili-managed.js";
import {
  buildSliceCandidate,
  isValidIsoDate,
  planSliceImport,
  shanghaiDate,
  SLICE_KINDS,
  type BilibiliVideoDetail,
  type SliceCandidate,
  type SliceEntrySnapshot,
  type SliceKind,
  type SliceOverrides,
} from "../src/content/bilibili-slices.js";
import { fetchBilibiliJson } from "./bilibili-http.js";

const prisma = new PrismaClient();
const bvidPattern = /^BV[1-9A-HJ-NP-Za-km-z]{10}$/;
const sleep = (milliseconds: number) =>
  new Promise((resolve) => setTimeout(resolve, milliseconds));

const tagSchema = z.array(z.string().trim().min(1).max(30)).max(20);
const commonOverrideFields = {
  title: z.string().trim().min(2).max(120).optional(),
  date: z
    .string()
    .refine(isValidIsoDate, "日期须为有效的 YYYY-MM-DD")
    .optional(),
  kind: z.enum(SLICE_KINDS).optional(),
  song: z.string().trim().min(1).max(80).optional(),
  tags: tagSchema.optional(),
  summary: z.string().trim().min(1).max(800).optional(),
  production: z.string().trim().min(1).max(100).optional(),
  note: z.string().trim().min(1).max(300).optional(),
};

const manifestSchema = z
  .object({
    defaults: z.object(commonOverrideFields).strict().optional(),
    videos: z
      .array(
        z
          .object({
            url: z.string().trim().min(1).optional(),
            bvid: z.string().regex(bvidPattern, "BV 号格式不正确").optional(),
            ...commonOverrideFields,
            confirmed: z.boolean().optional(),
          })
          .strict()
          .refine(
            (item) => Boolean(item.url || item.bvid),
            "视频条目需要 url 或 bvid",
          ),
      )
      .max(100)
      .default([]),
    collections: z
      .array(
        z
          .object({
            url: z.string().trim().min(1),
            kind: z.enum(SLICE_KINDS).optional(),
            tags: tagSchema.optional(),
          })
          .strict(),
      )
      .max(20)
      .default([]),
  })
  .strict()
  .refine(
    (manifest) => manifest.videos.length + manifest.collections.length > 0,
    "清单至少需要 videos 或 collections 中的一项",
  );

type Manifest = z.infer<typeof manifestSchema>;

type VideoReference = {
  type: "video";
  bvid: string;
  overrides: SliceOverrides;
};

type CollectionReference = {
  type: "collection";
  apiKind: "collection" | "series";
  mid: number;
  id: number;
  pageUrl: string;
  overrides: Pick<SliceOverrides, "kind" | "tags">;
};

type SliceTask = {
  bvid: string;
  overrides: SliceOverrides;
  source: string;
};

type ParsedArgs = {
  help: boolean;
  apply: boolean;
  update: boolean;
  allowOverLimit: boolean;
  manifestPath?: string;
  positional: string[];
};

function parseArgs(argv: string[]): ParsedArgs {
  const parsed: ParsedArgs = {
    help: false,
    apply: false,
    update: false,
    allowOverLimit: false,
    positional: [],
  };
  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index]!;
    if (argument === "--") continue;
    if (argument === "--help" || argument === "-h") parsed.help = true;
    else if (argument === "--apply") parsed.apply = true;
    else if (argument === "--update") parsed.update = true;
    else if (argument === "--allow-over-limit") parsed.allowOverLimit = true;
    else if (argument === "--manifest") {
      const value = argv[index + 1];
      if (!value || value.startsWith("--"))
        throw new Error("--manifest 需要文件路径");
      parsed.manifestPath = value;
      index += 1;
    } else if (argument.startsWith("--manifest=")) {
      parsed.manifestPath = argument.slice("--manifest=".length);
      if (!parsed.manifestPath) throw new Error("--manifest 需要文件路径");
    } else if (argument.startsWith("-")) {
      throw new Error(`未知参数：${argument}`);
    } else {
      parsed.positional.push(argument);
    }
  }
  if (parsed.manifestPath && parsed.positional.length) {
    throw new Error("不能同时使用 --manifest 和位置参数");
  }
  if (!parsed.manifestPath && parsed.positional.length === 0 && !parsed.help) {
    throw new Error("请提供 BV 号、B 站链接或 --manifest 清单");
  }
  return parsed;
}

function helpText() {
  return `李婷站 B 站手工切片导入

用法：
  pnpm --filter @liting/api bilibili:slices -- <BV号或视频/合集/系列URL...>
  pnpm --filter @liting/api bilibili:slices -- --manifest /tmp/slices.json

默认只试运行，不写数据库。只有校验与冲突检查全部通过后才可加 --apply。
  --apply                 正式创建新切片
  --update                与 --apply 同用时，修正已有 bilibili-clip-* 切片
  --allow-over-limit      用户确认后，允许本轮新增超过 20 条

清单格式：
{
  "defaults": { "kind": "直播切片", "tags": [] },
  "videos": [
    { "url": "https://www.bilibili.com/video/BV...", "date": "2026-12-28", "song": "曲名" }
  ],
  "collections": [
    { "url": "https://space.bilibili.com/259689/lists/9782181?type=season", "kind": "直播切片" }
  ]
}

类型可用：${SLICE_KINDS.join("、")}。日期优先级：显式 date > 标题完整日期 > B 站发布日期。`;
}

function parseVideoReference(
  value: string,
  overrides: SliceOverrides = {},
): VideoReference | null {
  const trimmed = value.trim();
  if (bvidPattern.test(trimmed)) {
    return { type: "video", bvid: trimmed, overrides };
  }
  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    return null;
  }
  if (!["http:", "https:"].includes(url.protocol)) return null;
  if (
    !["www.bilibili.com", "bilibili.com", "m.bilibili.com"].includes(
      url.hostname,
    )
  ) {
    return null;
  }
  const match = url.pathname.match(
    /^\/video\/(BV[1-9A-HJ-NP-Za-km-z]{10})(?:\/|$)/,
  );
  if (!match) return null;
  return { type: "video", bvid: match[1]!, overrides };
}

function parseCollectionReference(
  value: string,
  overrides: Pick<SliceOverrides, "kind" | "tags"> = {},
): CollectionReference | null {
  let url: URL;
  try {
    url = new URL(value.trim());
  } catch {
    return null;
  }
  if (!["http:", "https:"].includes(url.protocol)) return null;
  if (url.hostname !== "space.bilibili.com") return null;
  const match = url.pathname.match(/^\/(\d+)\/lists\/(\d+)\/?$/);
  if (!match) return null;
  const type = url.searchParams.get("type");
  if (type && !["season", "series"].includes(type)) return null;
  const mid = Number(match[1]);
  const id = Number(match[2]);
  if (
    !Number.isSafeInteger(mid) ||
    mid <= 0 ||
    !Number.isSafeInteger(id) ||
    id <= 0
  ) {
    return null;
  }
  return {
    type: "collection",
    apiKind: type === "series" ? "series" : "collection",
    mid,
    id,
    pageUrl: url.toString(),
    overrides,
  };
}

function parsePositional(value: string) {
  const video = parseVideoReference(value);
  if (video) return video;
  const collection = parseCollectionReference(value);
  if (collection) return collection;
  throw new Error(
    `无法识别的 B 站地址或 BV 号：${value}。仅支持 BV 号、标准视频链接和 space.bilibili.com/<mid>/lists/<id>?type=season|series`,
  );
}

function parseManifestInput(item: Manifest["videos"][number]): VideoReference {
  const { url, bvid, ...overrides } = item;
  let resolvedBvid = bvid;
  if (url) {
    const parsed = parseVideoReference(url);
    if (!parsed) throw new Error(`清单中的视频地址无法识别：${url}`);
    resolvedBvid = parsed.bvid;
  }
  if (!resolvedBvid) throw new Error("清单视频条目缺少 url 或 bvid");
  return { type: "video", bvid: resolvedBvid, overrides };
}

function mergeOverrides(
  ...layers: Array<SliceOverrides | undefined>
): SliceOverrides {
  const merged: SliceOverrides = {};
  const tags: string[] = [];
  for (const layer of layers) {
    if (!layer) continue;
    if (layer.title !== undefined) merged.title = layer.title;
    if (layer.date !== undefined) merged.date = layer.date;
    if (layer.kind !== undefined) merged.kind = layer.kind;
    if (layer.song !== undefined) merged.song = layer.song;
    if (layer.summary !== undefined) merged.summary = layer.summary;
    if (layer.production !== undefined) merged.production = layer.production;
    if (layer.note !== undefined) merged.note = layer.note;
    if (layer.confirmed !== undefined) merged.confirmed = layer.confirmed;
    if (layer.tags) tags.push(...layer.tags);
  }
  if (tags.length) merged.tags = [...new Set(tags)];
  return merged;
}

async function fetchCollectionBvids(reference: CollectionReference) {
  if (reference.apiKind === "series") {
    const urlFor = (page: number) => {
      const url = new URL("https://api.bilibili.com/x/series/archives");
      url.search = new URLSearchParams({
        mid: String(reference.mid),
        series_id: String(reference.id),
        only_normal: "true",
        sort: "desc",
        pn: String(page),
        ps: "30",
      }).toString();
      return url.toString();
    };
    const first = await fetchBilibiliJson<{
      archives: Array<{ bvid: string }>;
      page: { total: number };
    }>(urlFor(1), reference.pageUrl);
    const pageCount = Math.ceil(first.page.total / 30);
    const remaining = [];
    for (let page = 2; page <= pageCount; page += 1) {
      remaining.push(
        await fetchBilibiliJson<typeof first>(urlFor(page), reference.pageUrl),
      );
      await sleep(250);
    }
    const bvids = [first, ...remaining].flatMap((page) =>
      page.archives.map((item) => item.bvid),
    );
    if (
      bvids.length !== first.page.total ||
      new Set(bvids).size !== bvids.length
    ) {
      throw new Error(
        `系列 ${reference.id} 分页不完整：声明 ${first.page.total} 条，取得 ${bvids.length} 条`,
      );
    }
    if (!bvids.length) throw new Error(`系列 ${reference.id} 中没有可用视频`);
    return bvids;
  }

  const pageSize = 30;
  const urlFor = (page: number) => {
    const url = new URL(
      "https://api.bilibili.com/x/polymer/web-space/seasons_archives_list",
    );
    url.search = new URLSearchParams({
      mid: String(reference.mid),
      season_id: String(reference.id),
      sort_reverse: "false",
      page_num: String(page),
      page_size: String(pageSize),
    }).toString();
    return url.toString();
  };
  const first = await fetchBilibiliJson<{
    archives: Array<{ bvid: string }>;
    meta: { total: number };
  }>(urlFor(1), reference.pageUrl);
  const pageCount = Math.ceil(first.meta.total / pageSize);
  const remaining = [];
  for (let page = 2; page <= pageCount; page += 1) {
    remaining.push(
      await fetchBilibiliJson<typeof first>(urlFor(page), reference.pageUrl),
    );
    await sleep(250);
  }
  const archives = [first, ...remaining].flatMap((page) => page.archives);
  const bvids = archives.map((item) => item.bvid);
  if (
    archives.length !== first.meta.total ||
    new Set(bvids).size !== bvids.length
  ) {
    throw new Error(
      `合集 ${reference.id} 分页不完整：声明 ${first.meta.total} 条，取得 ${archives.length} 条`,
    );
  }
  if (!bvids.length) throw new Error(`合集 ${reference.id} 中没有可用视频`);
  return bvids;
}

async function loadManifest(path: string): Promise<Manifest> {
  let raw: unknown;
  try {
    raw = JSON.parse(await readFile(path, "utf8"));
  } catch (error) {
    throw new Error(
      `无法读取清单 ${path}：${error instanceof Error ? error.message : String(error)}`,
    );
  }
  const parsed = manifestSchema.safeParse(raw);
  if (!parsed.success) {
    throw new Error(
      `清单校验失败：${parsed.error.issues.map((issue) => `${issue.path.join(".") || "root"} ${issue.message}`).join("；")}`,
    );
  }
  return parsed.data;
}

async function buildTasks(args: ParsedArgs): Promise<SliceTask[]> {
  const videoInputs: VideoReference[] = [];
  const collectionInputs: CollectionReference[] = [];
  let globalDefaults: SliceOverrides = {};
  if (args.manifestPath) {
    const manifest = await loadManifest(args.manifestPath);
    globalDefaults = manifest.defaults ?? {};
    videoInputs.push(...manifest.videos.map(parseManifestInput));
    for (const item of manifest.collections) {
      const reference = parseCollectionReference(item.url, {
        kind: item.kind,
        tags: item.tags,
      });
      if (!reference)
        throw new Error(`清单中的合集/系列地址无法识别：${item.url}`);
      collectionInputs.push(reference);
    }
  } else {
    for (const value of args.positional) {
      const parsed = parsePositional(value);
      if (parsed.type === "video") videoInputs.push(parsed);
      else collectionInputs.push(parsed);
    }
  }

  const explicitVideos = new Map<string, VideoReference>();
  const order: string[] = [];
  for (const input of videoInputs) {
    const existing = explicitVideos.get(input.bvid);
    if (existing && !isDeepStrictEqual(existing.overrides, input.overrides)) {
      throw new Error(`同一 BV 在输入中出现多次且修正字段不同：${input.bvid}`);
    }
    if (!existing) {
      explicitVideos.set(input.bvid, input);
      order.push(input.bvid);
    }
  }

  const collectionLayers = new Map<
    string,
    { layer: SliceOverrides; label: string }
  >();
  for (const collection of collectionInputs) {
    const bvids = await fetchCollectionBvids(collection);
    for (const bvid of bvids) {
      const layer: SliceOverrides = {
        kind: collection.overrides.kind,
        tags: collection.overrides.tags,
      };
      const existing = collectionLayers.get(bvid);
      if (existing && !isDeepStrictEqual(existing.layer, layer)) {
        throw new Error(
          `同一 BV 出现在默认类型或标签不同的多个合集中：${bvid}`,
        );
      }
      if (!existing) {
        collectionLayers.set(bvid, { layer, label: `合集 ${collection.id}` });
        if (!order.includes(bvid)) order.push(bvid);
      }
    }
    await sleep(300);
  }

  return order.map((bvid) => {
    const explicit = explicitVideos.get(bvid);
    const collection = collectionLayers.get(bvid);
    return {
      bvid,
      overrides: mergeOverrides(
        globalDefaults,
        collection?.layer,
        explicit?.overrides,
      ),
      source: explicit ? "明确视频" : (collection?.label ?? "输入视频"),
    };
  });
}

async function fetchSliceDetails(tasks: SliceTask[]) {
  const details = new Map<string, BilibiliVideoDetail>();
  const errors = new Map<string, string>();
  let cursor = 0;
  async function worker() {
    while (cursor < tasks.length) {
      const index = cursor;
      cursor += 1;
      const task = tasks[index]!;
      const url = `https://api.bilibili.com/x/web-interface/view?${new URLSearchParams({ bvid: task.bvid })}`;
      try {
        const detail = await fetchBilibiliJson<BilibiliVideoDetail>(
          url,
          `https://www.bilibili.com/video/${task.bvid}`,
        );
        details.set(task.bvid, detail);
      } catch (error) {
        errors.set(
          task.bvid,
          error instanceof Error ? error.message : String(error),
        );
      }
      await sleep(220);
    }
  }
  await Promise.all(
    Array.from({ length: Math.min(3, Math.max(1, tasks.length)) }, worker),
  );
  return { details, errors };
}

function asSnapshot(entry: {
  id: string;
  slug: string;
  title: string;
  archivedAt: Date | null;
  publishedRevisionId: string | null;
  revisions: SliceEntrySnapshot["revisions"];
}): SliceEntrySnapshot {
  return entry;
}

async function revalidate(paths: string[]) {
  const url = process.env.REVALIDATE_URL;
  if (!url) return { ok: true, message: "未配置缓存刷新地址，跳过主动刷新" };
  try {
    const response = await fetch(url, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${process.env.REVALIDATE_SECRET || ""}`,
      },
      body: JSON.stringify({ paths }),
      signal: AbortSignal.timeout(5000),
    });
    return response.ok
      ? { ok: true, message: `缓存刷新成功（${paths.length} 个路径）` }
      : { ok: false, message: `缓存刷新返回 HTTP ${response.status}` };
  } catch (error) {
    return {
      ok: false,
      message: `缓存刷新失败：${error instanceof Error ? error.message : String(error)}`,
    };
  }
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    console.log(helpText());
    return;
  }
  const tasks = await buildTasks(args);
  const { details, errors: fetchErrors } = await fetchSliceDetails(tasks);
  const checkedAt = shanghaiDate(Math.floor(Date.now() / 1000));
  const candidates: SliceCandidate[] = [];
  const errors = new Map(fetchErrors);
  for (const task of tasks) {
    if (errors.has(task.bvid)) continue;
    const detail = details.get(task.bvid);
    if (!detail) {
      errors.set(task.bvid, "没有取得视频详情");
      continue;
    }
    try {
      candidates.push(
        buildSliceCandidate({
          detail: { ...detail, bvid: task.bvid },
          overrides: task.overrides,
          checkedAt,
        }),
      );
    } catch (error) {
      errors.set(
        task.bvid,
        error instanceof Error ? error.message : String(error),
      );
    }
  }

  const existingVideos = await prisma.contentEntry.findMany({
    where: { type: "VIDEO" },
    include: { revisions: { orderBy: { version: "desc" } } },
  });
  const snapshots = existingVideos.map(asSnapshot);
  const planned = candidates.map((candidate) => ({
    candidate,
    plan: planSliceImport(candidate, snapshots, args.update),
  }));
  const labels = {
    create: "CREATE",
    update: "UPDATE",
    unchanged: "UNCHANGED",
    protected: "PROTECTED",
    "needs-update": "NEEDS_UPDATE",
    conflict: "CONFLICT",
  } as const;
  let index = 0;
  for (const { candidate, plan } of planned) {
    index += 1;
    const reason = "reason" in plan ? ` | ${plan.reason}` : "";
    console.log(
      `${String(index).padStart(3, "0")} | ${labels[plan.action]} | ${candidate.date} (${candidate.dateBasis}) | ${candidate.kind} | ${candidate.title} | ${candidate.bvid}${reason}`,
    );
  }
  for (const [bvid, message] of errors) {
    index += 1;
    console.log(
      `${String(index).padStart(3, "0")} | ERROR | ${bvid} | ${message}`,
    );
  }

  const count = (action: keyof typeof labels) =>
    planned.filter((item) => item.plan.action === action).length;
  const createCount = count("create");
  const updateCount = count("update");
  const unchangedCount = count("unchanged");
  const protectedCount = count("protected");
  const blockedCount = errors.size + count("conflict") + count("needs-update");
  console.log(
    `${args.apply ? "写入计划" : "试运行"}：共 ${tasks.length} 条；将创建 ${createCount}，修正 ${updateCount}，未变化 ${unchangedCount}，受保护跳过 ${protectedCount}，冲突/待确认 ${blockedCount}，错误 ${errors.size}。`,
  );
  if (createCount > 20) {
    console.log(
      `新增 ${createCount} 条，超过每轮自动发布上限 20 条；需要用户确认后显式传入 --allow-over-limit。`,
    );
  }
  if (blockedCount > 0) {
    process.exitCode = 1;
    if (args.apply)
      console.error("存在错误、冲突或待确认变化，本次不写入任何数据。");
    return;
  }
  if (!args.apply) return;
  assertAutoCreateLimit(createCount, args.allowOverLimit);
  const mutations = planned.filter(
    (item) => item.plan.action === "create" || item.plan.action === "update",
  );
  if (!mutations.length) {
    console.log("没有需要写入的切片。");
    return;
  }
  const admin = await prisma.user.findFirst({
    where: { role: { in: ["OWNER", "ADMIN"] }, active: true },
    orderBy: { createdAt: "asc" },
  });
  if (!admin) throw new Error("数据库中还没有可用管理员，无法记录切片修订");

  const outcomes = await prisma.$transaction(
    async (transaction) => {
      const result: Array<"created" | "updated" | "unchanged"> = [];
      for (const item of mutations) {
        const { candidate } = item;
        const data = candidate.data;
        const tags = [...new Set(data.tags)];
        const existing = await transaction.contentEntry.findUnique({
          where: { type_slug: { type: "VIDEO", slug: candidate.slug } },
          include: { revisions: { orderBy: { version: "desc" } } },
        });
        if (!existing) {
          const entry = await transaction.contentEntry.create({
            data: {
              type: "VIDEO",
              slug: candidate.slug,
              title: candidate.title,
            },
          });
          const revision = await transaction.contentRevision.create({
            data: {
              entryId: entry.id,
              version: 1,
              data: data as Prisma.InputJsonValue,
              note: "录入哔哩哔哩手工切片",
              year: data.year,
              kind: candidate.kind,
              tags,
              submittedAt: new Date(),
              publishedAt: new Date(),
              createdById: admin.id,
            },
          });
          await transaction.contentEntry.update({
            where: { id: entry.id },
            data: {
              publishedRevisionId: revision.id,
              publishedYear: data.year,
              publishedKind: candidate.kind,
              publishedTags: tags,
            },
          });
          await transaction.auditLog.create({
            data: {
              actorId: admin.id,
              action: "content.bilibili_slice.create",
              entityType: "ContentEntry",
              entityId: entry.id,
              metadata: {
                bvid: candidate.bvid,
                slug: candidate.slug,
                kind: candidate.kind,
                version: 1,
              },
            },
          });
          result.push("created");
          continue;
        }
        const currentPlan = planSliceImport(
          candidate,
          [asSnapshot(existing)],
          args.update,
        );
        if (currentPlan.action === "unchanged") {
          result.push("unchanged");
          continue;
        }
        if (currentPlan.action !== "update") {
          throw new Error(
            `写入前复核失败：${candidate.bvid} ${"reason" in currentPlan ? currentPlan.reason : currentPlan.action}`,
          );
        }
        const nextVersion = (existing.revisions[0]?.version || 0) + 1;
        const revision = await transaction.contentRevision.create({
          data: {
            entryId: existing.id,
            version: nextVersion,
            data: data as Prisma.InputJsonValue,
            note: "修正哔哩哔哩手工切片",
            year: data.year,
            kind: candidate.kind,
            tags,
            submittedAt: new Date(),
            publishedAt: new Date(),
            createdById: admin.id,
          },
        });
        await transaction.contentEntry.update({
          where: { id: existing.id },
          data: {
            title: candidate.title,
            publishedRevisionId: revision.id,
            publishedYear: data.year,
            publishedKind: candidate.kind,
            publishedTags: tags,
            archivedAt: null,
          },
        });
        await transaction.auditLog.create({
          data: {
            actorId: admin.id,
            action: "content.bilibili_slice.update",
            entityType: "ContentEntry",
            entityId: existing.id,
            metadata: {
              bvid: candidate.bvid,
              slug: candidate.slug,
              kind: candidate.kind,
              version: nextVersion,
            },
          },
        });
        result.push("updated");
      }
      return result;
    },
    { timeout: 30_000 },
  );
  const created = outcomes.filter((item) => item === "created").length;
  const updated = outcomes.filter((item) => item === "updated").length;
  const unchanged = outcomes.filter((item) => item === "unchanged").length;
  const changed = mutations.filter(
    (_, index) => outcomes[index] !== "unchanged",
  );
  if (changed.length) {
    await revalidate([
      "/",
      "/videos",
      "/sitemap.xml",
      ...changed.map((item) => `/videos/${item.candidate.slug}`),
    ]).then((status) => console.log(status.message));
  }
  console.log(
    `写入完成：创建 ${created}，修正 ${updated}，写入前复核未变化 ${unchanged}，受保护跳过 ${protectedCount}。`,
  );
}

main()
  .catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
