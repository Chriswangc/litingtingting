import { ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { PrismaService } from "../prisma.service.js";
import { AuditService } from "../audit.service.js";
import type { AuthUser } from "./auth.types.js";

@Injectable()
export class AccessApprovalService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async list(status?: string) {
    const valid = ["PENDING", "APPROVED", "REJECTED"] as const;
    const where =
      status && valid.includes(status as (typeof valid)[number])
        ? { status: status as (typeof valid)[number] }
        : { status: "PENDING" as const };
    const applications = await this.prisma.accessApplication.findMany({
      where,
      orderBy: [{ status: "asc" }, { createdAt: "desc" }],
      take: 200,
      include: {
        events: { orderBy: { createdAt: "desc" } },
        reviewedBy: { select: { name: true } },
        identity: { select: { user: { select: { id: true, name: true, pocket48IdNormalized: true } } } },
      },
    });
    const [approvedUsers, pendingGroups, pendingNames] = await Promise.all([
      this.prisma.user.findMany({
        select: { name: true, pocket48IdNormalized: true },
      }),
      this.prisma.accessApplication.groupBy({
        by: ["pocket48IdNormalized"],
        where: { status: "PENDING" },
        _count: { _all: true },
      }),
      this.prisma.accessApplication.findMany({
        where: { status: "PENDING" },
        select: { name: true },
      }),
    ]);
    const approvedIds = new Set(
      approvedUsers
        .map((user) => user.pocket48IdNormalized)
        .filter((value): value is string => Boolean(value)),
    );
    const pendingCounts = new Map(
      pendingGroups.map((group) => [group.pocket48IdNormalized, group._count._all]),
    );
    const nameKey = (value: string) =>
      value.normalize("NFKC").trim().replace(/\s+/g, " ").toLocaleLowerCase("zh-CN");
    const approvedNames = new Set(approvedUsers.map((user) => nameKey(user.name)));
    const pendingNameCounts = new Map<string, number>();
    for (const application of pendingNames) {
      const key = nameKey(application.name);
      pendingNameCounts.set(key, (pendingNameCounts.get(key) || 0) + 1);
    }
    return applications.map(({ identity, ...application }) => {
      return {
        ...application,
        linkedAccount: identity.user ? { id: identity.user.id, name: identity.user.name } : null,
        possibleDuplicate: Boolean(
          !identity.user &&
            (approvedIds.has(application.pocket48IdNormalized) ||
              (pendingCounts.get(application.pocket48IdNormalized) || 0) > 1 ||
              approvedNames.has(nameKey(application.name)) ||
              (pendingNameCounts.get(nameKey(application.name)) || 0) > 1),
        ),
      };
    });
  }

  async approve(
    applicationId: string,
    role: "ADMIN" | "EDITOR",
    actor: AuthUser,
    ip?: string,
  ) {
    let userId: string;
    try {
      userId = await this.prisma.$transaction(
        async (tx) => {
          const application = await tx.accessApplication.findUnique({
            where: { id: applicationId },
            include: { identity: { include: { user: true } } },
          });
          if (!application) throw new NotFoundException("申请不存在");
          if (application.status !== "PENDING") throw new ConflictException("该申请已被处理");
          if (application.identity.user) throw new ConflictException("该 QQ 已关联其他账号");
          if (await tx.user.findUnique({ where: { pocket48IdNormalized: application.pocket48IdNormalized } })) {
            throw new ConflictException("该口袋 48 ID 已关联其他账号，请先核对");
          }

          const changed = await tx.accessApplication.updateMany({
            where: { id: application.id, status: "PENDING" },
            data: {
              status: "APPROVED",
              reviewedById: actor.id,
              reviewedAt: new Date(),
              decisionReason: null,
            },
          });
          if (changed.count !== 1) throw new ConflictException("该申请已被其他超级管理员处理");

          const user = await tx.user.create({
            data: {
              name: application.name,
              role,
              active: true,
              pocket48Id: application.pocket48Id,
              pocket48IdNormalized: application.pocket48IdNormalized,
            },
            select: { id: true },
          });
          const linked = await tx.qqIdentity.updateMany({
            where: { id: application.identityId, userId: null },
            data: { userId: user.id },
          });
          if (linked.count !== 1) throw new ConflictException("该 QQ 已关联其他账号");
          await tx.accessApplicationEvent.create({
            data: {
              applicationId: application.id,
              type: "APPROVED",
              name: application.name,
              pocket48Id: application.pocket48Id,
              revision: application.revision,
              actorId: actor.id,
              note: `授予${role === "ADMIN" ? "管理员" : "编辑"}角色`,
            },
          });
          return user.id;
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
      );
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError) {
        if (error.code === "P2002") {
          throw new ConflictException("该口袋 48 ID 已关联其他账号，请先核对");
        }
        if (error.code === "P2034") {
          throw new ConflictException("申请已被其他超级管理员处理，请刷新后重试");
        }
      }
      throw error;
    }
    await this.audit.write(actor, "access.approve", "User", userId, { applicationId, role }, ip);
    return { ok: true, userId };
  }

  async reject(
    applicationId: string,
    reason: string,
    actor: AuthUser,
    ip?: string,
  ) {
    try {
      await this.prisma.$transaction(
        async (tx) => {
          const application = await tx.accessApplication.findUnique({ where: { id: applicationId } });
          if (!application) throw new NotFoundException("申请不存在");
          const changed = await tx.accessApplication.updateMany({
            where: { id: applicationId, status: "PENDING" },
            data: {
              status: "REJECTED",
              decisionReason: reason,
              reviewedById: actor.id,
              reviewedAt: new Date(),
            },
          });
          if (changed.count !== 1) throw new ConflictException("该申请已被其他超级管理员处理");
          await tx.accessApplicationEvent.create({
            data: {
              applicationId,
              type: "REJECTED",
              name: application.name,
              pocket48Id: application.pocket48Id,
              revision: application.revision,
              actorId: actor.id,
              note: reason,
            },
          });
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
      );
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034") {
        throw new ConflictException("申请已被其他超级管理员处理，请刷新后重试");
      }
      throw error;
    }
    await this.audit.write(actor, "access.reject", "AccessApplication", applicationId, { reason }, ip);
    return { ok: true };
  }
}
