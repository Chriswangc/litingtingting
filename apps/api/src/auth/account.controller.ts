import { Body, Controller, Patch, Post, Req, Res, UseGuards } from "@nestjs/common";
import { changePasswordSchema, updateOwnProfileSchema } from "@liting/contracts";
import { ConfigService } from "@nestjs/config";
import type { FastifyReply, FastifyRequest } from "fastify";
import { parseInput } from "../common/http.js";
import { AuditService } from "../audit.service.js";
import { AllowTemporaryPasswordSession, CurrentUser } from "./auth.decorators.js";
import { AuthGuard, SESSION_COOKIE } from "./auth.guard.js";
import type { AuthUser } from "./auth.types.js";
import { AccountService } from "./account.service.js";
import { sessionCookieOptions } from "./session.js";

@Controller("api/v1/account")
@UseGuards(AuthGuard)
export class AccountController {
  constructor(
    private readonly account: AccountService,
    private readonly audit: AuditService,
    private readonly config: ConfigService,
  ) {}

  @Patch("profile")
  async updateProfile(
    @Body() body: unknown,
    @CurrentUser() user: AuthUser,
    @Req() request: FastifyRequest,
  ) {
    const input = parseInput(updateOwnProfileSchema, body);
    const updated = await this.account.updateName(user.id, input.name);
    await this.audit.write(user, "account.name.update", "User", user.id, {}, request.ip);
    return { user: updated };
  }

  @Post("password")
  @AllowTemporaryPasswordSession()
  async changePassword(
    @Body() body: unknown,
    @CurrentUser() user: AuthUser,
    @Req() request: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const input = parseInput(changePasswordSchema, body);
    const result = await this.account.changePassword(
      user.id,
      input.currentPassword,
      input.newPassword,
    );
    reply.setCookie(
      SESSION_COOKIE,
      result.token,
      sessionCookieOptions(this.config, result.expiresAt),
    );
    await this.audit.write(
      { ...user, mustChangePassword: false },
      "account.password.change",
      "User",
      user.id,
      {},
      request.ip,
    );
    return {
      user: result.user,
      expiresAt: result.expiresAt.toISOString(),
    };
  }
}
