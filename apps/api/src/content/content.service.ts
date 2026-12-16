import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import type { Prisma } from "@prisma/client";
import {
  contentTypes,
  contentTypeSchema,
  createRevisionSchema,
  parseContentData,
  publishSchema,
  updateEntrySchema,
  type ContentData,
  type ContentType,
} from "@liting/contracts";
import { PrismaService } from "../prisma.service.js";
import { AuditService } from "../audit.service.js";
import { RevalidationService } from "../revalidation.service.js";
import { MediaService } from "../media/media.service.js";
import type { AuthUser } from "../auth/auth.types.js";
import { pagination, parseInput } from "../common/http.js";

const TYPE_BY_PATH: Record<string, ContentType> = {
  profile: "PROFILE",
  timeline: "TIMELINE",
  stages: "STAGE",
  stage: "STAGE",
  gallery: "GALLERY",
  videos: "VIDEO",
  video: "VIDEO",
  quotes: "QUOTE",
  quote: "QUOTE",
  guide: "GUIDE",
  support: "SUPPORT",
  topics: "TOPIC",
  topic: "TOPIC",
};

function collectMediaIds(value: unknown, result = new Set<string>()): Set<string> {
  if (Array.isArray(value)) {
    for (const item of value) collectMediaIds(item, result);
    return result;
  }
  if (!value || typeof value !== "object") return result;
  for (const [key, child] of Object.entries(value)) {
    if ((key === "mediaId" || key === "coverMediaId" || key === "heroMediaId" || key === "portraitMediaId") && typeof child === "string") {
      result.add(child);
    } else if (key === "mediaIds" && Array.isArray(child)) {
      for (const id of child) if (typeof id === "string") result.add(id);
    } else if (key === "items" && Array.isArray(child)) {
      for (const item of child) {
        if (item && typeof item === "object" && "mediaId" in item && typeof item.mediaId === "string") result.add(item.mediaId);
      }
    } else collectMediaIds(child, result);
  }
  return result;
}

function deriveFilters(type: ContentType, data: ContentData) {
  const record = data as Record<string, unknown>;
  const year = typeof record.year === "number" ? record.year : null;
  const kind =
    (typeof record.category === "string" && record.category) ||
    (typeof record.kind === "string" && record.kind) ||
    (typeof record.appearance === "string" && record.appearance) ||
    null;
  const tags = Array.isArray(record.tags) ? record.tags.filter((tag): tag is string => typeof tag === "string") : [];
  if (type === "VIDEO" && typeof record.month === "string" && !tags.includes(record.month)) {
    tags.push(record.month);
  }
  return { year, kind, tags };
}

type TimelineSortValue = {
  date: string;
  dayOrder: number;
  createdAt: string;
  id: string;
};

export function sortTimelineEntries<T extends TimelineSortValue>(entries: T[]): T[] {
  return [...entries].sort(
    (a, b) =>
      a.date.localeCompare(b.date) ||
      a.dayOrder - b.dayOrder ||
      a.createdAt.localeCompare(b.createdAt) ||
      a.id.localeCompare(b.id),
  );
}

@Injectable()
export class ContentService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly media: MediaService,
    private readonly audit: AuditService,
    private readonly revalidation: RevalidationService,
  ) {}

  private validateData(type: ContentType, value: unknown) {
    try {
      return parseContentData(type, value);
    } catch (error) {
      const issues = error && typeof error === "object" && "issues" in error ? (error as { issues: unknown }).issues : [];
      throw new BadRequestException({ code: "CONTENT_SCHEMA_ERROR", message: "内容字段不符合栏目规则", issues });
    }
  }

  parseType(raw: string) {
    const byPath = TYPE_BY_PATH[raw.toLowerCase()];
    if (byPath) return byPath;
    return parseInput(contentTypeSchema, raw.toUpperCase());
  }

  async publicList(type: ContentType, url: URL) {
    const { page, pageSize } = pagination(url);
    const year = Number.parseInt(url.searchParams.get("year") || "", 10);
    const kind = url.searchParams.get("kind") || url.searchParams.get("category");
    const tag = url.searchParams.get("tag");
    const entries = await this.prisma.contentEntry.findMany({
      where: {
        type,
        archivedAt: null,
        publishedRevisionId: { not: null },
        ...(Number.isInteger(year) ? { publishedYear: year } : {}),
        ...(kind ? { publishedKind: kind } : {}),
        ...(tag ? { publishedTags: { has: tag } } : {}),
      },
      orderBy: [{ publishedYear: "desc" }, { updatedAt: "desc" }],
    });
    const revisionIds = entries.map((entry) => entry.publishedRevisionId!).filter(Boolean);
    const revisions = await this.prisma.contentRevision.findMany({ where: { id: { in: revisionIds } } });
    const byId = new Map(revisions.map((revision) => [revision.id, revision]));
    const offset = (page - 1) * pageSize;
    const selected = entries.slice(offset, offset + pageSize);
    const allPublic = await this.prisma.contentEntry.findMany({
      where: { type, archivedAt: null, publishedRevisionId: { not: null } },
      select: { publishedYear: true, publishedKind: true, publishedTags: true },
    });
    const items = await Promise.all(
      selected.map(async (entry) => {
        const revision = byId.get(entry.publishedRevisionId!);
        if (!revision) return null;
        const ids = [...collectMediaIds(revision.data)];
        return {
          id: entry.id,
          type: entry.type,
          slug: entry.slug,
          title: entry.title,
          updatedAt: entry.updatedAt.toISOString(),
          data: revision.data as ContentData,
          media: await this.media.publicByIds(ids),
        };
      }),
    );
    return {
      items: items.filter(Boolean),
      total: entries.length,
      page,
      pageSize,
      facets: {
        years: [...new Set(allPublic.map((entry) => entry.publishedYear).filter((value): value is number => value !== null))].sort((a, b) => b - a),
        types: [...new Set(allPublic.map((entry) => entry.publishedKind).filter((value): value is string => Boolean(value)))],
        tags: [...new Set(allPublic.flatMap((entry) => entry.publishedTags))].sort((a, b) => a.localeCompare(b, "zh-CN")),
      },
    };
  }

  async publicTimelineChronology() {
    const entries = await this.prisma.contentEntry.findMany({
      where: {
        type: "TIMELINE",
        archivedAt: null,
        publishedRevisionId: { not: null },
      },
      select: { id: true, publishedRevisionId: true, createdAt: true },
    });
    if (!entries.length) return { items: [], years: [], range: null };

    const revisions = await this.prisma.contentRevision.findMany({
      where: { id: { in: entries.map((entry) => entry.publishedRevisionId!).filter(Boolean) } },
      select: { id: true, data: true },
    });
    const revisionsById = new Map(revisions.map((revision) => [revision.id, revision]));
    const events = entries.flatMap((entry) => {
      const revision = entry.publishedRevisionId ? revisionsById.get(entry.publishedRevisionId) : undefined;
      if (!revision) return [];
      const data = parseContentData("TIMELINE", revision.data);
      return [{
        id: entry.id,
        anchor: `event-${entry.id}`,
        date: data.date,
        year: Number(data.date.slice(0, 4)),
        dayOrder: data.dayOrder,
        category: data.category,
        title: data.title,
        summary: data.summary,
        sourceUrl: data.sourceUrl,
        sourceCheckedAt: data.sourceCheckedAt,
        mediaId: data.mediaId || null,
        createdAt: entry.createdAt.toISOString(),
      }];
    });
    const sorted = sortTimelineEntries(events);
    if (!sorted.length) return { items: [], years: [], range: null };
    const publicMedia = await this.media.publicByIds(
      sorted.flatMap((event) => (event.mediaId ? [event.mediaId] : [])),
    );
    const mediaById = new Map(publicMedia.map((media) => [media.id, media]));
    const items = sorted.map(({ mediaId, createdAt: _createdAt, ...event }) => {
      const media = mediaId ? mediaById.get(mediaId) : undefined;
      return {
        ...event,
        media: media
          ? {
              id: media.id,
              width: media.width,
              height: media.height,
              altText: media.altText,
              credit: media.credit,
              derivatives: media.derivatives,
            }
          : null,
      };
    });
    const years = [...new Set(items.map((item) => item.year))].map((year) => {
      const first = items.find((item) => item.year === year)!;
      return {
        year,
        anchor: `year-${year}`,
        firstEventAnchor: first.anchor,
        count: items.filter((item) => item.year === year).length,
      };
    });
    return {
      items,
      years,
      range: { from: items[0]!.date, to: items.at(-1)!.date },
    };
  }

  async publicDetail(type: ContentType, slug: string) {
    const entry = await this.prisma.contentEntry.findFirst({
      where: { type, slug, archivedAt: null, publishedRevisionId: { not: null } },
    });
    if (!entry?.publishedRevisionId) throw new NotFoundException("内容不存在或尚未发布");
    const revision = await this.prisma.contentRevision.findUnique({ where: { id: entry.publishedRevisionId } });
    if (!revision) throw new NotFoundException("内容版本不存在");
    return {
      id: entry.id,
      type: entry.type,
      slug: entry.slug,
      title: entry.title,
      updatedAt: entry.updatedAt.toISOString(),
      data: revision.data as ContentData,
      media: await this.media.publicByIds([...collectMediaIds(revision.data)]),
    };
  }

  async publicSitemap() {
    const entries = await this.prisma.contentEntry.findMany({
      where: { archivedAt: null, publishedRevisionId: { not: null }, type: { in: ["STAGE", "GALLERY", "SUPPORT", "TOPIC"] } },
      select: { type: true, slug: true, updatedAt: true },
    });
    return entries.map((entry) => {
      const base = entry.type === "STAGE" ? "stages" : entry.type === "GALLERY" ? "gallery" : entry.type === "SUPPORT" ? "support" : "topics";
      return { path: `/${base}/${entry.slug}`, updatedAt: entry.updatedAt.toISOString() };
    });
  }

  async adminList(typeRaw: string | undefined) {
    const type = typeRaw ? this.parseType(typeRaw) : undefined;
    const entries = await this.prisma.contentEntry.findMany({
      where: type ? { type } : {},
      include: {
        revisions: {
          orderBy: { version: "desc" },
          include: { createdBy: { select: { name: true } } },
        },
      },
      orderBy: { updatedAt: "desc" },
    });
    return entries.map((entry) => ({
      ...entry,
      revisions: entry.revisions.map((revision) => ({ ...revision, createdBy: revision.createdBy.name })),
    }));
  }

  async adminDetail(id: string) {
    const entry = await this.prisma.contentEntry.findUnique({
      where: { id },
      include: { revisions: { orderBy: { version: "desc" }, include: { createdBy: { select: { name: true } } } } },
    });
    if (!entry) throw new NotFoundException("内容不存在");
    return { ...entry, revisions: entry.revisions.map((revision) => ({ ...revision, createdBy: revision.createdBy.name })) };
  }

  async create(type: ContentType, input: unknown, actor: AuthUser, ip?: string) {
    const body = input as { title?: unknown; slug?: unknown; data?: unknown; note?: unknown };
    const entryInput = parseInput(updateEntrySchema, { title: body.title, slug: body.slug });
    const revisionInput = parseInput(createRevisionSchema, { data: body.data, note: body.note });
    const data = this.validateData(type, revisionInput.data);
    const filters = deriveFilters(type, data);
    try {
      const entry = await this.prisma.contentEntry.create({
        data: {
          type,
          title: entryInput.title,
          slug: entryInput.slug,
          revisions: {
            create: {
              version: 1,
              data: data as Prisma.InputJsonValue,
              note: revisionInput.note,
              createdById: actor.id,
              ...filters,
            },
          },
        },
        include: { revisions: true },
      });
      await this.audit.write(actor, "content.create", "ContentEntry", entry.id, { type, slug: entry.slug }, ip);
      return entry;
    } catch (error) {
      if (String(error).includes("Unique constraint")) throw new Error("同一栏目下已存在这个链接别名");
      throw error;
    }
  }

  async addRevision(id: string, input: unknown, actor: AuthUser, ip?: string) {
    const entry = await this.prisma.contentEntry.findUnique({ where: { id }, include: { revisions: { orderBy: { version: "desc" }, take: 1 } } });
    if (!entry) throw new NotFoundException("内容不存在");
    const body = parseInput(createRevisionSchema, input);
    const data = this.validateData(entry.type, body.data);
    const filters = deriveFilters(entry.type, data);
    const revision = await this.prisma.contentRevision.create({
      data: {
        entryId: id,
        version: (entry.revisions[0]?.version || 0) + 1,
        data: data as Prisma.InputJsonValue,
        note: body.note,
        createdById: actor.id,
        ...filters,
      },
    });
    await this.audit.write(actor, "content.revision.create", "ContentRevision", revision.id, { entryId: id, version: revision.version }, ip);
    return revision;
  }

  async updateMeta(id: string, input: unknown, actor: AuthUser, ip?: string) {
    const body = parseInput(updateEntrySchema, input);
    try {
      const entry = await this.prisma.contentEntry.update({ where: { id }, data: body });
      await this.audit.write(actor, "content.update", "ContentEntry", id, body, ip);
      return entry;
    } catch (error) {
      if (String(error).includes("Unique constraint")) throw new Error("同一栏目下已存在这个链接别名");
      throw error;
    }
  }

  async submit(entryId: string, revisionId: string, actor: AuthUser, ip?: string) {
    const revision = await this.prisma.contentRevision.findFirst({ where: { id: revisionId, entryId } });
    if (!revision) throw new NotFoundException("内容版本不存在");
    const updated = await this.prisma.contentRevision.update({ where: { id: revisionId }, data: { submittedAt: new Date() } });
    await this.audit.write(actor, "content.revision.submit", "ContentRevision", revisionId, { entryId }, ip);
    return updated;
  }

  async publish(entryId: string, input: unknown, actor: AuthUser, ip?: string) {
    const body = parseInput(publishSchema, input);
    const entry = await this.prisma.contentEntry.findUnique({ where: { id: entryId } });
    if (!entry) throw new NotFoundException("内容不存在");
    const revision = await this.prisma.contentRevision.findFirst({ where: { id: body.revisionId, entryId } });
    if (!revision) throw new NotFoundException("内容版本不存在");
    const data = this.validateData(entry.type, revision.data);
    const mediaIds = [...collectMediaIds(data)];
    await this.media.assertPublishable(mediaIds);
    const now = new Date();
    await this.prisma.$transaction([
      this.prisma.contentRevision.update({ where: { id: revision.id }, data: { publishedAt: now, submittedAt: revision.submittedAt || now } }),
      this.prisma.contentEntry.update({
        where: { id: entry.id },
        data: {
          ...(entry.type === "TIMELINE" || entry.type === "STAGE" ? { title: (data as { title: string }).title } : {}),
          publishedRevisionId: revision.id,
          publishedYear: revision.year,
          publishedKind: revision.kind,
          publishedTags: revision.tags,
          archivedAt: null,
        },
      }),
    ]);
    await this.audit.write(actor, "content.publish", "ContentEntry", entry.id, { revisionId: revision.id, note: body.note }, ip);
    await this.revalidation.revalidate(this.pathsForEntry(entry.type, entry.slug));
    return { ok: true, publishedRevisionId: revision.id };
  }

  async unpublish(entryId: string, actor: AuthUser, ip?: string) {
    const entry = await this.prisma.contentEntry.findUnique({ where: { id: entryId } });
    if (!entry) throw new NotFoundException("内容不存在");
    await this.prisma.contentEntry.update({
      where: { id: entryId },
      data: { publishedRevisionId: null, publishedYear: null, publishedKind: null, publishedTags: [] },
    });
    await this.audit.write(actor, "content.unpublish", "ContentEntry", entryId, undefined, ip);
    await this.revalidation.revalidate(this.pathsForEntry(entry.type, entry.slug));
    return { ok: true };
  }

  async archive(entryId: string, actor: AuthUser, ip?: string) {
    const entry = await this.prisma.contentEntry.findUnique({ where: { id: entryId } });
    if (!entry) throw new NotFoundException("内容不存在");
    await this.prisma.contentEntry.update({
      where: { id: entryId },
      data: { archivedAt: new Date(), publishedRevisionId: null, publishedYear: null, publishedKind: null, publishedTags: [] },
    });
    await this.audit.write(actor, "content.archive", "ContentEntry", entryId, undefined, ip);
    await this.revalidation.revalidate(this.pathsForEntry(entry.type, entry.slug));
    return { ok: true };
  }

  private pathForType(type: ContentType) {
    const map: Record<ContentType, string> = {
      PROFILE: "about",
      TIMELINE: "timeline",
      STAGE: "stages",
      GALLERY: "gallery",
      VIDEO: "videos",
      QUOTE: "quotes",
      GUIDE: "guide",
      SUPPORT: "support",
      TOPIC: "topics",
    };
    return map[type];
  }

  private pathsForEntry(type: ContentType, slug: string) {
    const listPath = `/${this.pathForType(type)}`;
    const detailTypes: ContentType[] = ["STAGE", "GALLERY", "SUPPORT", "TOPIC"];
    return ["/", listPath, ...(detailTypes.includes(type) ? [`${listPath}/${slug}`] : []), "/sitemap.xml"];
  }
}

export { collectMediaIds, contentTypes };
