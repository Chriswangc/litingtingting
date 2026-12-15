import { Body, Controller, Get, Post, Req, Res, UseGuards } from "@nestjs/common";
import type { FastifyReply, FastifyRequest } from "fastify";
import { CurrentUser } from "./auth.decorators.js";
import { SESSION_COOKIE, AuthGuard } from "./auth.guard.js";
import { AuthService } from "./auth.service.js";
import type { AuthUser } from "./auth.types.js";
import { parseInput } from "../common/http.js";
import { loginSchema } from "@liting/contracts";
import { ConfigService } from "@nestjs/config";

@Controller("api/v1/auth")
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly config: ConfigService,
  ) {}

  @Post("login")
  async login(@Body() body: unknown, @Req() request: FastifyRequest, @Res({ passthrough: true }) reply: FastifyReply) {
    const input = parseInput(loginSchema, body);
    const result = await this.auth.login(input.email, input.password, request.ip);
    reply.setCookie(SESSION_COOKIE, result.token, {
      httpOnly: true,
      secure: this.config.get("COOKIE_SECURE") === "true",
      sameSite: "lax",
      path: "/",
      expires: result.expiresAt,
    });
    return { user: result.user, expiresAt: result.expiresAt.toISOString() };
  }

  @Post("logout")
  async logout(@Req() request: FastifyRequest, @Res({ passthrough: true }) reply: FastifyReply) {
    await this.auth.logout(request.cookies?.[SESSION_COOKIE]);
    reply.clearCookie(SESSION_COOKIE, { path: "/" });
    return { ok: true };
  }

  @Get("me")
  @UseGuards(AuthGuard)
  me(@CurrentUser() user: AuthUser) {
    return { user };
  }
}
