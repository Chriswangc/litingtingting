import { isDeepStrictEqual } from "node:util";

export const MAX_AUTO_CREATE_PER_RUN = 20;

export const MANAGED_STAGE_PREFIX = "bilibili-focus-";
export const MANAGED_REPLAY_PREFIX = "bilibili-live-";
export const MANAGED_SLICE_PREFIX = "bilibili-clip-";

export type ManagedSyncAction = "create" | "update" | "unchanged" | "protected";

export type ManagedSyncSnapshot = {
  archivedAt: Date | null;
  publishedRevisionId: string | null;
  latestData: unknown | null;
} | null;

export type ManagedOperation = "unpublish" | "archive" | "restore";

export type ManagedRevisionSnapshot = {
  id: string;
  version: number;
  data: unknown;
  year: number | null;
  kind: string | null;
  tags: string[];
  publishedAt: Date | null;
};

export type ManagedEntrySnapshot = {
  id: string;
  type: "STAGE" | "VIDEO";
  slug: string;
  archivedAt: Date | null;
  publishedRevisionId: string | null;
  revisions: ManagedRevisionSnapshot[];
};

export type ManagedActionPlan =
  | { status: "noop"; reason: string }
  | { status: "error"; reason: string }
  | {
      status: "update";
      data: {
        publishedRevisionId: string | null;
        publishedYear: number | null;
        publishedKind: string | null;
        publishedTags: string[];
        archivedAt: Date | null;
      };
      revisionId?: string;
    };

export function managedTypeForSlug(slug: string): "STAGE" | "VIDEO" | null {
  if (slug.startsWith(MANAGED_STAGE_PREFIX)) return "STAGE";
  if (
    slug.startsWith(MANAGED_REPLAY_PREFIX) ||
    slug.startsWith(MANAGED_SLICE_PREFIX)
  ) {
    return "VIDEO";
  }
  return null;
}

export function managedSlugsForBvid(bvid: string) {
  const normalized = bvid.toLowerCase();
  return [
    { type: "STAGE" as const, slug: `${MANAGED_STAGE_PREFIX}${normalized}` },
    { type: "VIDEO" as const, slug: `${MANAGED_REPLAY_PREFIX}${normalized}` },
    { type: "VIDEO" as const, slug: `${MANAGED_SLICE_PREFIX}${normalized}` },
  ];
}

export function isProtectedManagedEntry(
  entry: Pick<ManagedEntrySnapshot, "archivedAt" | "publishedRevisionId">,
) {
  return entry.archivedAt !== null || entry.publishedRevisionId === null;
}

export function classifyManagedSync(
  existing: ManagedSyncSnapshot,
  desiredData: unknown,
): ManagedSyncAction {
  if (!existing) return "create";
  if (isProtectedManagedEntry(existing)) return "protected";
  if (
    existing.latestData !== null &&
    isDeepStrictEqual(existing.latestData, desiredData)
  ) {
    return "unchanged";
  }
  return "update";
}

export function assertAutoCreateLimit(
  count: number,
  allowOverLimit: boolean,
  limit = MAX_AUTO_CREATE_PER_RUN,
) {
  if (count > limit && !allowOverLimit) {
    throw new Error(
      `本次将新增 ${count} 条，超过每轮自动发布上限 ${limit} 条。请先确认清单，再显式传入 --allow-over-limit。`,
    );
  }
}

export function planManagedAction(
  entry: ManagedEntrySnapshot,
  operation: ManagedOperation,
  now = new Date(),
): ManagedActionPlan {
  if (managedTypeForSlug(entry.slug) !== entry.type) {
    return { status: "error", reason: "该条目不属于可管理的 B 站导入内容" };
  }

  if (operation === "unpublish") {
    if (entry.publishedRevisionId === null) {
      return { status: "noop", reason: "条目当前未发布" };
    }
    return {
      status: "update",
      data: {
        publishedRevisionId: null,
        publishedYear: null,
        publishedKind: null,
        publishedTags: [],
        archivedAt: entry.archivedAt,
      },
    };
  }

  if (operation === "archive") {
    if (entry.archivedAt !== null) {
      return { status: "noop", reason: "条目已经归档" };
    }
    return {
      status: "update",
      data: {
        publishedRevisionId: null,
        publishedYear: null,
        publishedKind: null,
        publishedTags: [],
        archivedAt: now,
      },
    };
  }

  if (entry.archivedAt === null && entry.publishedRevisionId !== null) {
    return { status: "noop", reason: "条目当前已发布" };
  }
  const revision = entry.revisions
    .filter((candidate) => candidate.publishedAt !== null)
    .sort((left, right) => right.version - left.version)[0];
  if (!revision) {
    return { status: "error", reason: "条目没有可恢复的历史发布修订" };
  }
  return {
    status: "update",
    revisionId: revision.id,
    data: {
      publishedRevisionId: revision.id,
      publishedYear: revision.year,
      publishedKind: revision.kind,
      publishedTags: revision.tags,
      archivedAt: null,
    },
  };
}
