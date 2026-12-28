import {
  Body,
  Controller,
  Get,
  Logger,
  Post,
  Req,
  Res,
  UseGuards,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { loginSchema } from "@liting/contracts";
import type { FastifyReply, FastifyRequest } from "fastify";
import { AuditService } from "../audit.service.js";
import { parseInput } from "../common/http.js";
import { AllowTemporaryPasswordSession, CurrentUser } from "./auth.decorators.js";
import { AuthGuard, SESSION_COOKIE } from "./auth.guard.js";
import { AuthService } from "./auth.service.js";
import type { AuthUser } from "./auth.types.js";
import { sessionCookieOptions } from "./session.js";

@Controller("api/v1/auth")
export class AuthController {
  private readonly logger = new Logger(AuthController.name);

  constructor(
    private readonly auth: AuthService,
    private readonly config: ConfigService,
    private readonly audit: AuditService,
  ) {}

  private async safeAudit(
    actor: AuthUser | null,
    action: string,
    entityId: string | null,
    ip?: string,
  ) {
    try {
      await this.audit.write(
        actor,
        action,
        "User",
        entityId,
        { method: "password" },
        ip,
      );
    } catch {
      this.logger.warn(`未能记录认证事件 ${action}`);
    }
  }

  @Post("login")
  async login(
    @Body() body: unknown,
    @Req() request: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const input = parseInput(loginSchema, body);
    const result = await this.auth.login(
      input.email,
      input.password,
      request.ip,
    );
    await this.safeAudit(result.user, "auth.password.login", result.user.id, request.ip);
    reply.setCookie(
      SESSION_COOKIE,
      result.token,
      sessionCookieOptions(this.config, result.expiresAt),
    );
    return {
      user: result.user,
      expiresAt: result.expiresAt.toISOString(),
    };
  }

  @Post("logout")
  async logout(
    @Req() request: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    await this.auth.logout(request.cookies?.[SESSION_COOKIE]);
    reply.clearCookie(SESSION_COOKIE, sessionCookieOptions(this.config));
    return { ok: true };
  }

  @Get("me")
  @UseGuards(AuthGuard)
  @AllowTemporaryPasswordSession()
  me(@CurrentUser() user: AuthUser) {
    return { user };
  }
}
