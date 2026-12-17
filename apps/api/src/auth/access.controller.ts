import { Body, Controller, Get, Post, Req, Res } from "@nestjs/common";
import { accessApplicationInputSchema } from "@liting/contracts";
import type { FastifyReply, FastifyRequest } from "fastify";
import { ConfigService } from "@nestjs/config";
import { parseInput } from "../common/http.js";
import { AccessSessionService } from "./access-session.service.js";
import { ACCESS_SESSION_COOKIE } from "./cookies.js";

@Controller("api/v1/access")
export class AccessController {
  constructor(
    private readonly access: AccessSessionService,
    private readonly config: ConfigService,
  ) {}

  @Get("me")
  me(@Req() request: FastifyRequest) {
    return this.access.state(request.cookies?.[ACCESS_SESSION_COOKIE]);
  }

  @Post("application")
  submit(@Body() body: unknown, @Req() request: FastifyRequest) {
    return this.access.submit(
      request.cookies?.[ACCESS_SESSION_COOKIE],
      parseInput(accessApplicationInputSchema, body),
      request.ip,
    );
  }

  @Post("logout")
  async logout(
    @Req() request: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    await this.access.logout(request.cookies?.[ACCESS_SESSION_COOKIE]);
    reply.clearCookie(ACCESS_SESSION_COOKIE, {
      path: "/",
      secure: this.config.get("COOKIE_SECURE") === "true",
      sameSite: "lax",
    });
    return { ok: true };
  }
}
