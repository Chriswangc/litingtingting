import { createHash, randomBytes } from "node:crypto";
import { ConflictException, ForbiddenException, HttpException, HttpStatus, Injectable, UnauthorizedException } from "@nestjs/common";
import type { accessApplicationInputSchema } from "@liting/contracts";
import { z } from "zod";
import { Prisma } from "@prisma/client";
import { PrismaService } from "../prisma.service.js";
import { AuditService } from "../audit.service.js";
import { APPLICATION_SESSION_TTL_MS } from "./auth.policy.js";

const tokenHash = (token: string) => createHash("sha256").update(token).digest("hex");

type ApplicationInput = z.infer<typeof accessApplicationInputSchema>;

@Injectable()
export class AccessSessionService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async create(identityId: string) {
    const token = randomBytes(32).toString("base64url");
    const expiresAt = new Date(Date.now() + APPLICATION_SESSION_TTL_MS);
    await this.prisma.applicationSession.create({
      data: { tokenHash: tokenHash(token), identityId, expiresAt },
    });
    return { token, expiresAt };
  }

  async state(token: string | undefined) {
    const session = await this.authenticate(token);
    const { identity } = session;
    if (identity.user) {
      return {
        state: identity.user.active ? "approved" as const : "disabled" as const,
        application: null,
      };
    }
    if (!identity.application) return { state: "apply" as const, application: null };
    if (identity.application.status === "PENDING") {
      return {
        state: "pending" as const,
        application: {
          name: identity.application.name,
          pocket48Id: identity.application.pocket48Id,
          submittedAt: identity.application.updatedAt,
        },
      };
    }
    if (identity.application.status === "REJECTED") {
      return {
        state: "rejected" as const,
        application: {
          name: identity.application.name,
          pocket48Id: identity.application.pocket48Id,
          reason: identity.application.decisionReason || "申请未通过",
          reviewedAt: identity.application.reviewedAt,
        },
      };
    }
    return { state: "pending" as const, application: null };
  }

  async submit(token: string | undefined, input: ApplicationInput, ip?: string) {
    const session = await this.authenticate(token);
    const identity = session.identity;
    if (identity.user || identity.application?.status === "APPROVED") {
      throw new ForbiddenException("该 QQ 已关联后台账号，请退出后重新登录");
    }

    const recent = await this.prisma.accessApplicationEvent.count({
      where: {
        application: { identityId: identity.id },
        createdAt: { gte: new Date(Date.now() - 15 * 60_000) },
      },
    });
    if (recent >= 5) throw new HttpException("申请提交过于频繁，请稍后再试", HttpStatus.TOO_MANY_REQUESTS);

    const normalized = input.pocket48Id.normalize("NFKC").trim().replace(/\s+/g, " ").toLocaleLowerCase("en-US");
    let result;
    try {
      result = await this.prisma.$transaction(async (tx) => {
        const current = await tx.accessApplication.findUnique({ where: { identityId: identity.id } });
        if (current?.status === "PENDING") throw new ConflictException("申请正在审核，请耐心等待");
        if (current?.status === "APPROVED") throw new ConflictException("该 QQ 已关联后台账号");

        const application = current
          ? await tx.accessApplication.update({
              where: { id: current.id },
              data: {
                status: "PENDING",
                name: input.name,
                pocket48Id: input.pocket48Id,
                pocket48IdNormalized: normalized,
                revision: { increment: 1 },
                decisionReason: null,
                reviewedAt: null,
                reviewedById: null,
              },
            })
          : await tx.accessApplication.create({
              data: {
                identityId: identity.id,
                name: input.name,
                pocket48Id: input.pocket48Id,
                pocket48IdNormalized: normalized,
              },
            });

        await tx.accessApplicationEvent.create({
          data: {
            applicationId: application.id,
            type: current ? "RESUBMITTED" : "SUBMITTED",
            name: input.name,
            pocket48Id: input.pocket48Id,
            revision: application.revision,
          },
        });
        const response = {
          state: "pending" as const,
          application: {
            name: application.name,
            pocket48Id: application.pocket48Id,
            submittedAt: application.updatedAt,
          },
        };
        return {
          applicationId: application.id,
          response,
          action: current ? "access.resubmit" : "access.submit",
        };
      }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        ["P2002", "P2034"].includes(error.code)
      ) {
        throw new ConflictException("申请已经发生变化，请刷新页面后重试");
      }
      throw error;
    }
    await this.audit.write(
      null,
      result.action,
      "AccessApplication",
      result.applicationId,
      {},
      ip,
    );
    return result.response;
  }

  async authenticate(token: string | undefined) {
    if (!token) throw new UnauthorizedException("请先使用 QQ 登录");
    const session = await this.prisma.applicationSession.findUnique({
      where: { tokenHash: tokenHash(token) },
      include: {
        identity: {
          include: {
            application: true,
            user: { select: { id: true, active: true } },
          },
        },
      },
    });
    if (!session || session.expiresAt <= new Date()) {
      throw new UnauthorizedException("申请验证已过期，请重新使用 QQ 登录");
    }
    return session;
  }

  async logout(token: string | undefined) {
    if (token) await this.prisma.applicationSession.deleteMany({ where: { tokenHash: tokenHash(token) } });
  }
}
