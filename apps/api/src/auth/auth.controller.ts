import {
  BadGatewayException,
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  ForbiddenException,
  Get,
  HttpException,
  HttpStatus,
  Logger,
  Post,
  Req,
  Res,
  UseGuards,
} from "@nestjs/common";
import type { FastifyReply, FastifyRequest } from "fastify";
import { CurrentUser, Roles } from "./auth.decorators.js";
import { AuthGuard, SESSION_COOKIE } from "./auth.guard.js";
import { AuthService } from "./auth.service.js";
import type { AuthUser } from "./auth.types.js";
import { parseInput } from "../common/http.js";
import { loginSchema } from "@liting/contracts";
import { ConfigService } from "@nestjs/config";
import { ACCESS_SESSION_COOKIE, QQ_BROWSER_COOKIE } from "./cookies.js";
import { QqAuthService } from "./qq-auth.service.js";
import { AuditService } from "../audit.service.js";

@Controller("api/v1/auth")
export class AuthController {
  private readonly logger = new Logger(AuthController.name);

  constructor(
    private readonly auth: AuthService,
    private readonly config: ConfigService,
    private readonly qq: QqAuthService,
    private readonly audit: AuditService,
  ) {}

  private async safeAudit(
    actor: AuthUser | null,
    action: string,
    entityType: string,
    entityId: string | null,
    metadata: Record<string, unknown>,
    ip?: string,
  ) {
    try {
      await this.audit.write(actor, action, entityType, entityId, metadata, ip);
    } catch {
      this.logger.warn(`未能记录认证事件 ${action}`);
    }
  }

  private secureCookies() {
    return this.config.get("COOKIE_SECURE") === "true";
  }

  private webUrl(path: string) {
    const configured = this.config.get<string>("WEB_ORIGIN") || "http://localhost:3000";
    const origin = configured.split(",")[0]?.trim() || "http://localhost:3000";
    return new URL(path, origin).toString();
  }

  @Post("login")
  async login(@Body() body: unknown, @Req() request: FastifyRequest, @Res({ passthrough: true }) reply: FastifyReply) {
    const input = parseInput(loginSchema, body);
    try {
      const result = await this.auth.login(input.email, input.password, request.ip);
      await this.safeAudit(result.user, "auth.password.login", "User", result.user.id, { method: "password" }, request.ip);
      reply.setCookie(SESSION_COOKIE, result.token, {
        httpOnly: true,
        secure: this.secureCookies(),
        sameSite: "lax",
        path: "/",
        expires: result.expiresAt,
        maxAge: 72 * 60 * 60,
      });
      return { user: result.user, expiresAt: result.expiresAt.toISOString() };
    } catch (error) {
      if (!(error instanceof HttpException && error.getStatus() === HttpStatus.TOO_MANY_REQUESTS)) {
        await this.safeAudit(null, "auth.password.failed", "User", null, { method: "password" }, request.ip);
      }
      throw error;
    }
  }

  @Get("providers")
  providers() {
    return { qqEnabled: this.qq.available(), passwordForSuperAdmin: true };
  }

  @Post("qq/start")
  async startQqLogin(
    @Req() request: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const result = await this.qq.start(request.ip, "LOGIN");
    reply.setCookie(QQ_BROWSER_COOKIE, result.browserToken, {
      httpOnly: true,
      secure: this.secureCookies(),
      sameSite: "lax",
      path: "/api/v1/auth/qq",
      maxAge: 10 * 60,
    });
    return result.sdk;
  }

  @Post("qq/bind/start")
  @UseGuards(AuthGuard)
  @Roles("SUPER_ADMIN")
  async startQqBinding(
    @CurrentUser() user: AuthUser,
    @Req() request: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const result = await this.qq.start(request.ip, "BIND", user.id);
    reply.setCookie(QQ_BROWSER_COOKIE, result.browserToken, {
      httpOnly: true,
      secure: this.secureCookies(),
      sameSite: "lax",
      path: "/api/v1/auth/qq",
      maxAge: 10 * 60,
    });
    return result.sdk;
  }

  @Get("qq/callback")
  async qqCallback(
    @Req() request: FastifyRequest,
    @Res() reply: FastifyReply,
  ) {
    const query = request.query as { code?: unknown; state?: unknown };
    reply.header("cache-control", "no-store").header("referrer-policy", "no-referrer");
    try {
      const result = await this.qq.callback(
        typeof query.code === "string" ? query.code : "",
        typeof query.state === "string" ? query.state : "",
        request.cookies?.[QQ_BROWSER_COOKIE],
        request.cookies?.[SESSION_COOKIE],
        request.ip,
      );
      await this.safeAudit(
        result.audit.actor,
        result.audit.action,
        "QqIdentity",
        result.audit.entityId,
        { method: "qq" },
        request.ip,
      );
      if (result.fullSession) {
        reply.setCookie(SESSION_COOKIE, result.fullSession, {
          httpOnly: true,
          secure: this.secureCookies(),
          sameSite: "lax",
          path: "/",
          maxAge: 72 * 60 * 60,
        });
        reply.clearCookie(ACCESS_SESSION_COOKIE, { path: "/", secure: this.secureCookies(), sameSite: "lax" });
      }
      if (result.accessSession) {
        reply.setCookie(ACCESS_SESSION_COOKIE, result.accessSession, {
          httpOnly: true,
          secure: this.secureCookies(),
          sameSite: "lax",
          path: "/",
          maxAge: 30 * 60,
        });
      }
      reply.clearCookie(QQ_BROWSER_COOKIE, {
        path: "/api/v1/auth/qq",
        secure: this.secureCookies(),
        sameSite: "lax",
      });
      return reply.redirect(this.webUrl(result.redirectPath), 302);
    } catch (error) {
      const code =
        error instanceof BadRequestException
          ? "request"
          : error instanceof ConflictException
            ? "conflict"
            : error instanceof ForbiddenException
              ? "forbidden"
              : error instanceof BadGatewayException
                ? "provider"
                : "failed";
      reply.clearCookie(QQ_BROWSER_COOKIE, {
        path: "/api/v1/auth/qq",
        secure: this.secureCookies(),
        sameSite: "lax",
      });
      if (["conflict", "forbidden", "provider"].includes(code)) {
        await this.safeAudit(
          null,
          "auth.qq.failed",
          "QqIdentity",
          null,
          { method: "qq", reason: code },
          request.ip,
        );
      }
      return reply.redirect(this.webUrl(`/admin/login?qq_error=${code}`), 302);
    }
  }

  @Post("logout")
  async logout(@Req() request: FastifyRequest, @Res({ passthrough: true }) reply: FastifyReply) {
    await this.auth.logout(request.cookies?.[SESSION_COOKIE]);
    reply.clearCookie(SESSION_COOKIE, {
      path: "/",
      secure: this.secureCookies(),
      sameSite: "lax",
    });
    return { ok: true };
  }

  @Get("me")
  @UseGuards(AuthGuard)
  me(@CurrentUser() user: AuthUser) {
    return { user };
  }
}
