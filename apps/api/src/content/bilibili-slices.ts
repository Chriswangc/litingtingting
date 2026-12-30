import {
  normalizeBilibiliPlayerUrl,
  parseContentData,
  type ContentDataMap,
} from "@liting/contracts";
import { isDeepStrictEqual } from "node:util";
import { MANAGED_SLICE_PREFIX } from "./bilibili-managed.js";

export const SLICE_KINDS = [
  "直播切片",
  "官方直拍",
  "官方切片",
  "粉丝二创",
] as const;

export type SliceKind = (typeof SLICE_KINDS)[number];

export type BilibiliVideoDetail = {
  bvid: string;
  title: string;
  desc?: string;
  dynamic?: string;
  tname?: string;
  duration: number;
  pubdate: number;
  owner: { name: string };
  pages: Array<{ cid: number; page: number }>;
};

export type SliceOverrides = {
  title?: string;
  date?: string;
  kind?: SliceKind;
  song?: string;
  tags?: string[];
  summary?: string;
  production?: string;
  note?: string;
  confirmed?: boolean;
};

export type SliceDateBasis = "override" | "title" | "published";

export type SliceCandidate = {
  bvid: string;
  slug: string;
  title: string;
  kind: SliceKind;
  date: string;
  dateBasis: SliceDateBasis;
  data: ContentDataMap["VIDEO"];
};

export type SliceRevisionSnapshot = {
  id: string;
  version: number;
  data: unknown;
  year: number | null;
  kind: string | null;
  tags: string[];
  publishedAt: Date | null;
};

export type SliceEntrySnapshot = {
  id: string;
  slug: string;
  title: string;
  archivedAt: Date | null;
  publishedRevisionId: string | null;
  revisions: SliceRevisionSnapshot[];
};

export type SliceImportAction =
  | { action: "create" }
  | { action: "update"; entry: SliceEntrySnapshot; version: number }
  | { action: "unchanged"; entry: SliceEntrySnapshot }
  | { action: "protected"; entry: SliceEntrySnapshot; reason: string }
  | { action: "needs-update"; entry: SliceEntrySnapshot; reason: string }
  | { action: "conflict"; entry?: SliceEntrySnapshot; reason: string };

export class SliceValidationError extends Error {}

export function sliceSlug(bvid: string) {
  return `${MANAGED_SLICE_PREFIX}${bvid.toLowerCase()}`;
}

export function isValidIsoDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year!, month! - 1, day!));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month! - 1 &&
    date.getUTCDate() === day
  );
}

export function shanghaiDate(timestamp: number) {
  return new Date(timestamp * 1000).toLocaleDateString("sv-SE", {
    timeZone: "Asia/Shanghai",
  });
}

export function normalizeSliceTitle(value: string) {
  return value.normalize("NFKC").replace(/\s+/g, " ").trim();
}

export function extractDateFromTitle(title: string) {
  const normalized = title.normalize("NFKC");
  const matches: Array<{ index: number; date: string }> = [];
  for (const match of normalized.matchAll(
    /(?<!\d)(20\d{2})(0[1-9]|1[0-2])(0[1-9]|[12]\d|3[01])(?!\d)/g,
  )) {
    matches.push({
      index: match.index ?? 0,
      date: `${match[1]}-${match[2]}-${match[3]}`,
    });
  }
  for (const match of normalized.matchAll(
    /(?<!\d)(20\d{2})\s*[-./年]\s*(\d{1,2})\s*[-./月]\s*(\d{1,2})\s*日?(?!\d)/g,
  )) {
    matches.push({
      index: match.index ?? 0,
      date: `${match[1]}-${match[2]!.padStart(2, "0")}-${match[3]!.padStart(2, "0")}`,
    });
  }
  return (
    matches
      .sort((left, right) => left.index - right.index)
      .find((match) => isValidIsoDate(match.date))?.date ?? null
  );
}

export function hasLiTingAttribution(detail: BilibiliVideoDetail) {
  const evidence = [
    detail.title,
    detail.desc,
    detail.dynamic,
    detail.tname,
    detail.owner.name,
  ]
    .filter((value): value is string => typeof value === "string")
    .join("\n")
    .normalize("NFKC");
  return /李婷|听听/.test(evidence);
}

function durationText(seconds: number) {
  const minutes = Math.floor(seconds / 60);
  const remaining = seconds % 60;
  return `${minutes}分${String(remaining).padStart(2, "0")}秒`;
}

function normalizedKind(kind: SliceKind | undefined): SliceKind {
  const value = kind ?? "直播切片";
  if (!SLICE_KINDS.includes(value)) {
    throw new SliceValidationError(
      `类型只能是 ${SLICE_KINDS.join("、")}；直播回放由自动同步维护`,
    );
  }
  return value;
}

export function buildSliceCandidate(input: {
  detail: BilibiliVideoDetail;
  overrides?: SliceOverrides;
  checkedAt: string;
}): SliceCandidate {
  const { detail, checkedAt } = input;
  const overrides = input.overrides ?? {};
  const rawTitle = detail.title?.trim();
  if (!rawTitle) throw new SliceValidationError(`${detail.bvid} 缺少视频标题`);
  if (!detail.owner?.name?.trim()) {
    throw new SliceValidationError(`${detail.bvid} 缺少 UP 主信息`);
  }
  const page = detail.pages?.[0];
  if (!page) throw new SliceValidationError(`${detail.bvid} 没有可播放分 P`);
  if (!detail.pubdate) {
    throw new SliceValidationError(`${detail.bvid} 缺少发布时间`);
  }
  if (!hasLiTingAttribution(detail) && !overrides.confirmed) {
    throw new SliceValidationError(
      `${detail.bvid} 的公开标题、简介、标签或 UP 主信息无法确认与李婷/听听的归属关系；请用户明确确认后再继续`,
    );
  }

  const title = overrides.title
    ? normalizeSliceTitle(overrides.title)
    : normalizeSliceTitle(rawTitle);
  if (title.length < 2 || title.length > 120) {
    throw new SliceValidationError(
      `${detail.bvid} 标题长度须为 2 到 120 个字符`,
    );
  }
  const kind = normalizedKind(overrides.kind);
  const publishedDate = shanghaiDate(detail.pubdate);
  const uploadDate = shanghaiDate(detail.pubdate);
  let date: string;
  let dateBasis: SliceDateBasis;
  if (overrides.date) {
    if (!isValidIsoDate(overrides.date)) {
      throw new SliceValidationError(
        `${detail.bvid} 日期 ${overrides.date} 不是有效的 YYYY-MM-DD`,
      );
    }
    date = overrides.date;
    dateBasis = "override";
  } else {
    const titleDate = extractDateFromTitle(rawTitle);
    if (titleDate) {
      date = titleDate;
      dateBasis = "title";
    } else {
      date = publishedDate;
      dateBasis = "published";
    }
  }
  const month = date.slice(0, 7);
  const playerUrl = normalizeBilibiliPlayerUrl(
    `https://player.bilibili.com/player.html?${new URLSearchParams({
      bvid: detail.bvid,
      cid: String(page.cid),
      p: String(page.page),
      high_quality: "1",
      danmaku: "0",
      poster: "0",
    })}`,
  );
  if (!playerUrl) {
    throw new SliceValidationError(`${detail.bvid} 无法生成播放器地址`);
  }

  const owner = detail.owner.name.trim();
  const tags = [kind, month, ...(overrides.tags ?? [])].map((tag) =>
    tag.trim(),
  );
  const dateExplanation =
    dateBasis === "published"
      ? `标题未载明完整日期，date 采用视频发布日期 ${uploadDate}。`
      : dateBasis === "override"
        ? "日期由编辑指定。"
        : "日期解析自视频标题。";
  const extraNote = overrides.note?.trim();
  const sourceNote = `通过哔哩哔哩视频详情接口核对 UP 主「${owner}」后录入。${dateExplanation}${extraNote ? ` ${extraNote}` : ""}`;
  const summary =
    overrides.summary?.trim() ||
    `哔哩哔哩 UP 主「${owner}」发布的视频，原题「${rawTitle}」。视频时长 ${durationText(detail.duration)}，发布日期 ${uploadDate}。`;

  let data: ContentDataMap["VIDEO"];
  try {
    data = parseContentData("VIDEO", {
      date,
      year: Number.parseInt(date.slice(0, 4), 10),
      month,
      title,
      kind,
      platform: "bilibili",
      bvid: detail.bvid,
      playerUrl,
      sourceUrl: `https://www.bilibili.com/video/${detail.bvid}`,
      song: overrides.song?.trim() || undefined,
      production: overrides.production?.trim() || undefined,
      creator: owner,
      summary,
      tags: [...new Set(tags)],
      sourceCheckedAt: checkedAt,
      sourceNote,
    });
  } catch (error) {
    throw new SliceValidationError(
      `${detail.bvid} 未通过 VIDEO 内容契约：${error instanceof Error ? error.message : String(error)}`,
    );
  }

  return {
    bvid: data.bvid,
    slug: sliceSlug(data.bvid),
    title: data.title,
    kind: data.kind as SliceKind,
    date: data.date,
    dateBasis,
    data,
  };
}

function comparableSliceData(data: unknown) {
  if (!data || typeof data !== "object" || Array.isArray(data)) return data;
  const copy = JSON.parse(JSON.stringify(data)) as Record<string, unknown>;
  delete copy.sourceCheckedAt;
  return copy;
}

function revisionBvid(revision: SliceRevisionSnapshot) {
  const data = revision.data;
  if (!data || typeof data !== "object" || Array.isArray(data)) return null;
  const bvid = (data as Record<string, unknown>).bvid;
  return typeof bvid === "string" ? bvid : null;
}

function latestRevision(entry: SliceEntrySnapshot) {
  return [...entry.revisions].sort(
    (left, right) => right.version - left.version,
  )[0];
}

export function planSliceImport(
  candidate: SliceCandidate,
  existingVideos: SliceEntrySnapshot[],
  update: boolean,
): SliceImportAction {
  const matches = existingVideos.filter((entry) =>
    entry.revisions.some(
      (revision) =>
        revisionBvid(revision)?.toUpperCase() === candidate.bvid.toUpperCase(),
    ),
  );
  if (matches.length === 0) return { action: "create" };
  if (matches.length > 1) {
    return {
      action: "conflict",
      reason: `同一 BV 已对应 ${matches.length} 个 VIDEO 条目，请先在后台核对`,
    };
  }
  const entry = matches[0]!;
  if (entry.slug !== candidate.slug) {
    return {
      action: "conflict",
      entry,
      reason: `该 BV 已存在于 ${entry.slug}，类型或入口与手工切片不同，不能自动改写`,
    };
  }
  if (entry.archivedAt !== null || entry.publishedRevisionId === null) {
    return {
      action: "protected",
      entry,
      reason:
        entry.archivedAt !== null
          ? "切片已归档，需用户明确要求恢复"
          : "切片已下架，需用户明确要求恢复",
    };
  }
  const latest = latestRevision(entry);
  if (!latest) {
    return { action: "conflict", entry, reason: "已有条目没有修订记录" };
  }
  const existingKind =
    latest.data &&
    typeof latest.data === "object" &&
    !Array.isArray(latest.data)
      ? (latest.data as Record<string, unknown>).kind
      : null;
  if (existingKind !== candidate.kind) {
    return {
      action: "conflict",
      entry,
      reason: `切片类型创建后不可更改：现有「${String(existingKind)}」，输入为「${candidate.kind}」`,
    };
  }
  if (
    isDeepStrictEqual(
      comparableSliceData(latest.data),
      comparableSliceData(candidate.data),
    )
  ) {
    return { action: "unchanged", entry };
  }
  if (!update) {
    return {
      action: "needs-update",
      entry,
      reason: "已有受管切片内容有变化；只有用户明确要求修正时才可传 --update",
    };
  }
  return { action: "update", entry, version: latest.version + 1 };
}
