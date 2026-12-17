import {
  Body,
  ConflictException,
  Controller,
  Delete,
  Get,
  NotFoundException,
  Param,
  Post,
  Put,
  Query,
  Req,
  Res,
  UseGuards,
} from "@nestjs/common";
import { Prisma } from "@prisma/client";
import type { FastifyReply, FastifyRequest } from "fastify";
import {
  bilibiliSourcesSchema,
  mediaMetadataSchema,
  normalizePocket48Id,
  settingSchema,
  supportCenterSchema,
  updateAdminUserSchema,
  updateEntrySchema,
} from "@liting/contracts";
import { AuthGuard } from "./auth/auth.guard.js";
import { CurrentUser, Roles } from "./auth/auth.decorators.js";
import type { AuthUser } from "./auth/auth.types.js";
import { PrismaService } from "./prisma.service.js";
import { ContentService } from "./content/content.service.js";
import { MediaService } from "./media/media.service.js";
import { AuditService } from "./audit.service.js";
import { RevalidationService } from "./revalidation.service.js";
import { parseInput } from "./common/http.js";

@Controller("api/v1/admin")
@UseGuards(AuthGuard)
export class AdminController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly content: ContentService,
    private readonly media: MediaService,
    private readonly audit: AuditService,
    private readonly revalidation: RevalidationService,
  ) {}

  @Get("content")
  listContent(@Query("type") type?: string) {
    return this.content.adminList(type);
  }

  @Get("content/:id")
  getContent(@Param("id") id: string) {
    return this.content.adminDetail(id);
  }

  @Post("content/:type")
  createContent(@Param("type") type: string, @Body() body: unknown, @CurrentUser() user: AuthUser, @Req() request: FastifyRequest) {
    return this.content.create(this.content.parseType(type), body, user, request.ip);
  }

  @Put("content/:id/meta")
  updateContent(@Param("id") id: string, @Body() body: unknown, @CurrentUser() user: AuthUser, @Req() request: FastifyRequest) {
    return this.content.updateMeta(id, parseInput(updateEntrySchema, body), user, request.ip);
  }

  @Post("content/:id/revisions")
  addRevision(@Param("id") id: string, @Body() body: unknown, @CurrentUser() user: AuthUser, @Req() request: FastifyRequest) {
    return this.content.addRevision(id, body, user, request.ip);
  }

  @Post("content/:id/revisions/:revisionId/submit")
  submit(@Param("id") id: string, @Param("revisionId") revisionId: string, @CurrentUser() user: AuthUser, @Req() request: FastifyRequest) {
    return this.content.submit(id, revisionId, user, request.ip);
  }

  @Post("content/:id/publish")
  @Roles("ADMIN", "SUPER_ADMIN")
  publish(@Param("id") id: string, @Body() body: unknown, @CurrentUser() user: AuthUser, @Req() request: FastifyRequest) {
    return this.content.publish(id, body, user, request.ip);
  }

  @Post("content/:id/unpublish")
  @Roles("ADMIN", "SUPER_ADMIN")
  unpublish(@Param("id") id: string, @CurrentUser() user: AuthUser, @Req() request: FastifyRequest) {
    return this.content.unpublish(id, user, request.ip);
  }

  @Delete("content/:id")
  @Roles("ADMIN", "SUPER_ADMIN")
  archive(@Param("id") id: string, @CurrentUser() user: AuthUser, @Req() request: FastifyRequest) {
    return this.content.archive(id, user, request.ip);
  }

  @Get("media")
  listMedia() {
    return this.media.list();
  }

  @Post("media")
  async upload(@Req() request: FastifyRequest, @CurrentUser() user: AuthUser) {
    const file = await (request as FastifyRequest & { file: () => Promise<any> }).file();
    if (!file) throw new Error("请选择图片");
    const fields = file.fields as Record<string, { value?: unknown }>;
    const raw = fields?.metadata?.value;
    if (typeof raw !== "string") throw new Error("缺少素材授权信息");
    let metadataInput: unknown;
    try {
      metadataInput = JSON.parse(raw);
    } catch {
      throw new Error("素材授权信息格式不正确");
    }
    const metadata = parseInput(mediaMetadataSchema, metadataInput);
    const buffer = await file.toBuffer();
    return this.media.upload(buffer, file.filename, metadata, user, request.ip);
  }

  @Get("media/:id/original")
  async original(@Param("id") id: string, @Res() reply: FastifyReply) {
    const file = await this.media.original(id);
    reply.header("content-type", file.mime).header("content-disposition", `inline; filename*=UTF-8''${encodeURIComponent(file.filename)}`);
    return reply.send(file.buffer);
  }

  @Delete("media/:id")
  @Roles("ADMIN", "SUPER_ADMIN")
  archiveMedia(@Param("id") id: string, @CurrentUser() user: AuthUser, @Req() request: FastifyRequest) {
    return this.media.archive(id, user, request.ip);
  }

  @Get("settings")
  async settings() {
    const settings = await this.prisma.siteSetting.findMany({ orderBy: { key: "asc" } });
    return Object.fromEntries(settings.map((setting) => [setting.key, { value: setting.value, isPublic: setting.isPublic, updatedAt: setting.updatedAt }]));
  }

  @Put("settings/:key")
  @Roles("ADMIN", "SUPER_ADMIN")
  async updateSetting(@Param("key") key: string, @Body() body: unknown, @CurrentUser() user: AuthUser, @Req() request: FastifyRequest) {
    if (!/^[a-zA-Z][a-zA-Z0-9_-]{1,49}$/.test(key)) throw new Error("设置键名无效");
    const input = parseInput(settingSchema, body);
    const value =
      key === "bilibiliSources"
        ? parseInput(bilibiliSourcesSchema, input.value)
        : key === "supportCenter"
          ? parseInput(supportCenterSchema, input.value)
          : input.value;
    const setting = await this.prisma.siteSetting.upsert({
      where: { key },
      update: { value: value as never, isPublic: input.isPublic, updatedById: user.id },
      create: { key, value: value as never, isPublic: input.isPublic, updatedById: user.id },
    });
    await this.audit.write(user, "setting.update", "SiteSetting", setting.id, { key, isPublic: input.isPublic }, request.ip);
    if (key === "supportCenter") {
      await this.revalidation.revalidate(["/", "/support"]);
    }
    return setting;
  }

  @Get("users")
  @Roles("SUPER_ADMIN")
  async users() {
    return this.prisma.user.findMany({
      orderBy: { createdAt: "asc" },
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        active: true,
        pocket48Id: true,
        createdAt: true,
        qqIdentity: { select: { id: true } },
      },
    });
  }

  @Put("users/:id")
  @Roles("SUPER_ADMIN")
  async updateUser(
    @Param("id") id: string,
    @Body() body: unknown,
    @CurrentUser() actor: AuthUser,
    @Req() request: FastifyRequest,
  ) {
    const input = parseInput(updateAdminUserSchema, body);
    const data: Prisma.UserUpdateInput = {
      ...(input.active !== undefined ? { active: input.active } : {}),
      ...(input.role ? { role: input.role } : {}),
      ...(input.name ? { name: input.name } : {}),
      ...(input.pocket48Id
        ? {
            pocket48Id: input.pocket48Id,
            pocket48IdNormalized: normalizePocket48Id(input.pocket48Id),
          }
        : {}),
    };
    let user;
    try {
      user = await this.prisma.$transaction(async (tx) => {
        const current = await tx.user.findUnique({ where: { id } });
        if (!current) throw new NotFoundException("账号不存在");
        const nextRole = input.role ?? current.role;
        const nextActive = input.active ?? current.active;
        if (
          current.role === "SUPER_ADMIN" &&
          current.active &&
          (nextRole !== "SUPER_ADMIN" || !nextActive)
        ) {
          const otherSuperAdmins = await tx.user.count({
            where: { id: { not: id }, role: "SUPER_ADMIN", active: true },
          });
          if (otherSuperAdmins === 0) {
            throw new ConflictException("不能停用、降级或删除最后一个超级管理员");
          }
        }
        const updated = await tx.user.update({
          where: { id },
          data,
          select: {
            id: true,
            email: true,
            name: true,
            role: true,
            active: true,
            pocket48Id: true,
            qqIdentity: { select: { id: true } },
          },
        });
        if (!nextActive) await tx.session.deleteMany({ where: { userId: id } });
        return updated;
      }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError) {
        if (error.code === "P2002") {
          throw new ConflictException("该口袋 48 ID 已关联其他账号，请先核对");
        }
        if (error.code === "P2034") {
          throw new ConflictException("管理员状态同时发生变化，请刷新后重试");
        }
      }
      throw error;
    }
    await this.audit.write(
      actor,
      "user.update",
      "User",
      id,
      {
        ...(input.active !== undefined ? { active: input.active } : {}),
        ...(input.role ? { role: input.role } : {}),
        ...(input.name || input.pocket48Id ? { profileChanged: true } : {}),
      },
      request.ip,
    );
    return user;
  }

  @Get("audit")
  @Roles("ADMIN", "SUPER_ADMIN")
  async logs(@Query("take") take?: string) {
    const count = Math.min(200, Math.max(1, Number(take) || 80));
    return this.prisma.auditLog.findMany({
      take: count,
      orderBy: { createdAt: "desc" },
      include: { actor: { select: { name: true, email: true } } },
    });
  }
}
