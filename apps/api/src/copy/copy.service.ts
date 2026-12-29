import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import {
  archivalCopyValues,
  changedCopySlots,
  copyPageDefinitions,
  copyValuesSchema,
  defaultCopyValues,
  getCopyPageDefinition,
  isCopyPageId,
  resolveCopyValues,
  type CopyPageId,
  type CopyValues,
} from "@liting/contracts";
import { Prisma } from "@prisma/client";
import { AuditService } from "../audit.service.js";
import type { AuthUser } from "../auth/auth.types.js";
import { PrismaService } from "../prisma.service.js";
import { RevalidationService } from "../revalidation.service.js";

type RevisionView = {
  id: string;
  version: number;
  lockVersion: number;
  values: CopyValues;
  status: string;
  createdByName?: string | null;
  submittedAt?: Date | null;
  publishedAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
};

const statusLabels: Record<string, string> = {
  DRAFT: "工作草稿",
  SUBMITTED: "待管理员发布",
  PUBLISHED: "当前公开",
  SUPERSEDED: "历史版本",
};

const detailPreviews = {
  "stage-detail": { type: "STAGE" as const, prefix: "/stages" },
  "support-detail": { type: "SUPPORT" as const, prefix: "/support" },
  "topic-detail": { type: "TOPIC" as const, prefix: "/topics" },
};

@Injectable()
export class CopyService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly revalidation: RevalidationService,
  ) {}

  private requirePage(page: string): CopyPageId {
    if (!isCopyPageId(page)) throw new NotFoundException("找不到这个文案页面");
    return page;
  }

  private parseValues(page: CopyPageId, input: unknown): CopyValues {
    const result = copyValuesSchema(page).safeParse(input);
    if (!result.success) {
      throw new BadRequestException({
        code: "VALIDATION_ERROR",
        message: result.error.issues[0]?.message || "文案不符合要求",
        issues: result.error.issues.map((issue) => ({
          path: issue.path.join("."),
          message: issue.message,
        })),
      });
    }
    return result.data;
  }

  private view(
    revision: {
      id: string;
      version: number;
      lockVersion: number;
      values: unknown;
      status: string;
      submittedAt: Date | null;
      publishedAt: Date | null;
      createdAt: Date;
      updatedAt: Date;
      createdBy?: { name: string } | null;
    },
    page: string,
  ): RevisionView {
    return {
      id: revision.id,
      version: revision.version,
      lockVersion: revision.lockVersion,
      values: resolveCopyValues(page, revision.values),
      status: revision.status,
      createdByName: revision.createdBy?.name || null,
      submittedAt: revision.submittedAt,
      publishedAt: revision.publishedAt,
      createdAt: revision.createdAt,
      updatedAt: revision.updatedAt,
    };
  }

  private async previewPath(page: string, fallback: string) {
    const detail = detailPreviews[page as keyof typeof detailPreviews];
    if (!detail) return fallback;
    const sample = await this.prisma.contentEntry.findFirst({
      where: {
        type: detail.type,
        publishedRevisionId: { not: null },
        archivedAt: null,
      },
      orderBy: { updatedAt: "desc" },
      select: { slug: true },
    });
    return sample ? `${detail.prefix}/${sample.slug}` : fallback;
  }

  async list() {
    const rows = await this.prisma.copyPage.findMany({
      include: {
        activeDraft: true,
        publishedRevision: true,
        revisions: { select: { status: true } },
      },
    });
    const byPage = new Map(rows.map((row) => [row.page, row]));
    return copyPageDefinitions.map((definition) => {
      const row = byPage.get(definition.id);
      return {
        id: definition.id,
        label: definition.label,
        description: definition.description,
        previewPath: definition.previewPath,
        publishedVersion: row?.publishedRevision?.version || 0,
        draft: row?.activeDraft
          ? { id: row.activeDraft.id, updatedAt: row.activeDraft.updatedAt }
          : null,
        revisionCount: row?.revisions.length || 0,
        submittedCount:
          row?.revisions.filter((revision) => revision.status === "SUBMITTED")
            .length || 0,
        status: row?.activeDraft
          ? "DRAFT"
          : row?.revisions.some((revision) => revision.status === "SUBMITTED")
            ? "PENDING"
            : row?.publishedRevision
              ? "PUBLISHED"
              : "DEFAULT",
      };
    });
  }

  async detail(pageInput: string) {
    const page = this.requirePage(pageInput);
    const definition = getCopyPageDefinition(page);
    const row = await this.prisma.copyPage.findUnique({
      where: { page },
      include: {
        activeDraft: { include: { createdBy: { select: { name: true } } } },
        publishedRevision: {
          include: { createdBy: { select: { name: true } } },
        },
        revisions: {
          where: { status: { not: "DRAFT" } },
          orderBy: { version: "desc" },
          include: { createdBy: { select: { name: true } } },
        },
      },
    });
    const baseline = defaultCopyValues(page);
    const published = row?.publishedRevision
      ? this.view(row.publishedRevision, page)
      : null;
    const publishedValues = published?.values || baseline;
    const submitted = (row?.revisions || [])
      .filter((revision) => revision.status === "SUBMITTED")
      .map((revision) => ({
        ...this.view(revision, page),
        changes: changedCopySlots(
          page,
          publishedValues,
          resolveCopyValues(page, revision.values),
        ),
      }));
    return {
      page,
      definition,
      previewPath: await this.previewPath(page, definition.previewPath),
      baselineValues: baseline,
      published,
      draft: row?.activeDraft ? this.view(row.activeDraft, page) : null,
      submitted,
      history: (row?.revisions || []).map((revision) => ({
        ...this.view(revision, page),
        statusLabel: statusLabels[revision.status] || revision.status,
      })),
    };
  }

  async publicValues(pageInput: string): Promise<CopyValues> {
    const page = this.requirePage(pageInput);
    const row = await this.prisma.copyPage.findUnique({
      where: { page },
      include: { publishedRevision: true },
    });
    if (!row?.publishedRevision) return defaultCopyValues(page);
    return resolveCopyValues(page, row.publishedRevision.values);
  }

  async createDraft(
    pageInput: string,
    user: AuthUser,
    fromRevisionId?: string,
    ip?: string,
  ) {
    const page = this.requirePage(pageInput);
    let result;
    try {
      result = await this.prisma.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT "id" FROM "CopyPage" WHERE "page" = ${page} FOR UPDATE`;
        let row = await tx.copyPage.findUnique({
          where: { page },
          include: { activeDraft: true },
        });
        if (row?.activeDraft)
          throw new ConflictException("这一页已经有工作草稿，请先提交或放弃它");

        if (!row) {
          row = await tx.copyPage.create({
            data: { page },
            include: { activeDraft: true },
          });
          const baseline = await tx.copyRevision.create({
            data: {
              pageId: row.id,
              version: 1,
              values: defaultCopyValues(page) as Prisma.InputJsonValue,
              status: "PUBLISHED",
              createdById: user.id,
              publishedAt: new Date(),
            },
          });
          row = await tx.copyPage.update({
            where: { id: row.id },
            data: { publishedRevisionId: baseline.id },
            include: { activeDraft: true },
          });
        }

        let values: CopyValues;
        if (fromRevisionId) {
          const source = await tx.copyRevision.findFirst({
            where: {
              id: fromRevisionId,
              pageId: row.id,
              status: { not: "DRAFT" },
            },
          });
          if (!source) throw new NotFoundException("找不到要恢复的历史版本");
          values = resolveCopyValues(page, source.values);
        } else if (row.publishedRevisionId) {
          const published = await tx.copyRevision.findUnique({
            where: { id: row.publishedRevisionId },
          });
          values = resolveCopyValues(page, published?.values);
        } else {
          values = defaultCopyValues(page);
        }

        const latest = await tx.copyRevision.findFirst({
          where: { pageId: row.id },
          orderBy: { version: "desc" },
          select: { version: true },
        });
        const draft = await tx.copyRevision.create({
          data: {
            pageId: row.id,
            version: (latest?.version || 0) + 1,
            values: values as Prisma.InputJsonValue,
            status: "DRAFT",
            createdById: user.id,
          },
        });
        await tx.copyPage.update({
          where: { id: row.id },
          data: { activeDraftId: draft.id },
        });
        return draft;
      });
    } catch (error) {
      if (error instanceof ConflictException) throw error;
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        ["P2002", "P2034"].includes(error.code)
      ) {
        throw new ConflictException("这一页正在被其他成员修改，请刷新后再试");
      }
      throw error;
    }
    if (fromRevisionId) {
      await this.audit.write(
        user,
        "copy.restore",
        "CopyRevision",
        result.id,
        { page, fromRevisionId },
        ip,
      );
    }
    return this.detail(page);
  }

  async saveDraft(
    pageInput: string,
    user: AuthUser,
    input: { values: unknown; expectedLockVersion: number },
  ) {
    const page = this.requirePage(pageInput);
    const values = this.parseValues(page, input.values);
    const row = await this.prisma.copyPage.findUnique({
      where: { page },
      include: { activeDraft: true },
    });
    if (!row?.activeDraft)
      throw new ConflictException("这一页没有可保存的工作草稿");
    const updated = await this.prisma.copyRevision.updateMany({
      where: {
        id: row.activeDraft.id,
        pageId: row.id,
        status: "DRAFT",
        lockVersion: input.expectedLockVersion,
      },
      data: {
        values: values as Prisma.InputJsonValue,
        lockVersion: { increment: 1 },
      },
    });
    if (!updated.count) {
      throw new ConflictException(
        "草稿已在另一个窗口更新。你的输入仍保留在当前页面，请载入最新版本后再继续。",
      );
    }
    const draft = await this.prisma.copyRevision.findUniqueOrThrow({
      where: { id: row.activeDraft.id },
    });
    return this.view(draft, page);
  }

  async submitDraft(
    pageInput: string,
    user: AuthUser,
    revisionId: string,
    expectedLockVersion: number,
    ip?: string,
  ) {
    const page = this.requirePage(pageInput);
    const row = await this.prisma.copyPage.findUnique({ where: { page } });
    if (!row) throw new NotFoundException("找不到文案草稿");
    const now = new Date();
    const result = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "CopyPage" WHERE "id" = ${row.id}::uuid FOR UPDATE`;
      const updated = await tx.copyRevision.updateMany({
        where: {
          id: revisionId,
          pageId: row.id,
          status: "DRAFT",
          lockVersion: expectedLockVersion,
        },
        data: {
          status: "SUBMITTED",
          submittedAt: now,
          lockVersion: { increment: 1 },
        },
      });
      if (!updated.count)
        throw new ConflictException("草稿已变化或已经提交，请刷新后再试");
      await tx.copyPage.updateMany({
        where: { id: row.id, activeDraftId: revisionId },
        data: { activeDraftId: null },
      });
      return tx.copyRevision.findUniqueOrThrow({ where: { id: revisionId } });
    });
    await this.audit.write(
      user,
      "copy.submit",
      "CopyRevision",
      result.id,
      { page, version: result.version },
      ip,
    );
    return this.detail(page);
  }

  async publish(
    pageInput: string,
    user: AuthUser,
    revisionId: string,
    ip?: string,
  ) {
    if (!["OWNER", "ADMIN"].includes(user.role))
      throw new ForbiddenException("只有管理员可以发布文案");
    const page = this.requirePage(pageInput);
    const row = await this.prisma.copyPage.findUnique({ where: { page } });
    if (!row) throw new NotFoundException("找不到待发布的文案");
    const result = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "CopyPage" WHERE "id" = ${row.id}::uuid FOR UPDATE`;
      const target = await tx.copyRevision.findFirst({
        where: { id: revisionId, pageId: row.id, status: "SUBMITTED" },
      });
      if (!target) throw new ConflictException("只能发布已经提交的文案版本");
      await tx.copyRevision.updateMany({
        where: { pageId: row.id, status: "PUBLISHED" },
        data: { status: "SUPERSEDED" },
      });
      const published = await tx.copyRevision.updateMany({
        where: { id: target.id, status: "SUBMITTED" },
        data: { status: "PUBLISHED", publishedAt: new Date() },
      });
      if (!published.count)
        throw new ConflictException("这个版本已被其他操作处理，请刷新后再试");
      await tx.copyPage.update({
        where: { id: row.id },
        data: { publishedRevisionId: target.id },
      });
      return target;
    });
    await this.audit.write(
      user,
      "copy.publish",
      "CopyRevision",
      result.id,
      { page, version: result.version },
      ip,
    );
    const definition = getCopyPageDefinition(page);
    const refreshed = await this.revalidation.revalidate(definition.paths);
    return { ...(await this.detail(page)), refreshPending: !refreshed };
  }

  async discardDraft(
    pageInput: string,
    user: AuthUser,
    expectedLockVersion: number,
    ip?: string,
  ) {
    const page = this.requirePage(pageInput);
    const row = await this.prisma.copyPage.findUnique({
      where: { page },
      include: { activeDraft: true },
    });
    if (!row?.activeDraft) throw new ConflictException("这一页没有工作草稿");
    const revisionId = row.activeDraft.id;
    const removed = await this.prisma.copyRevision.deleteMany({
      where: {
        id: revisionId,
        status: "DRAFT",
        lockVersion: expectedLockVersion,
      },
    });
    if (!removed.count)
      throw new ConflictException("草稿已在另一个窗口更新，请刷新后再试");
    await this.audit.write(
      user,
      "copy.discard",
      "CopyRevision",
      revisionId,
      { page },
      ip,
    );
    return this.detail(page);
  }

  async seedArchivalDrafts(user: AuthUser) {
    const created: string[] = [];
    for (const definition of copyPageDefinitions) {
      const page = definition.id as CopyPageId;
      const detail = await this.detail(page);
      const proposed = archivalCopyValues(page);
      if (
        detail.draft ||
        detail.submitted.some(
          (revision) =>
            changedCopySlots(page, proposed, revision.values).length === 0,
        )
      )
        continue;
      await this.createDraft(page, user);
      const current = (await this.detail(page)).draft;
      if (!current) continue;
      const values = this.parseValues(page, proposed);
      const saved = await this.saveDraft(page, user, {
        values,
        expectedLockVersion: current.lockVersion,
      });
      await this.submitDraft(page, user, saved.id, saved.lockVersion);
      created.push(page);
    }
    return created;
  }
}
