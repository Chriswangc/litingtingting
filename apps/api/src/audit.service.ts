import { Injectable } from "@nestjs/common";
import { PrismaService } from "./prisma.service.js";
import type { AuthUser } from "./auth/auth.types.js";

@Injectable()
export class AuditService {
  constructor(private readonly prisma: PrismaService) {}

  async write(
    actor: AuthUser | null,
    action: string,
    entityType: string,
    entityId: string | null,
    metadata?: Record<string, unknown>,
    ip?: string,
  ) {
    await this.prisma.auditLog.create({
      data: {
        actorId: actor?.id,
        action,
        entityType,
        entityId,
        metadata: metadata as never,
        ip,
      },
    });
  }
}
