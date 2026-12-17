import { Body, Controller, Get, Param, Post, Query, Req, UseGuards } from "@nestjs/common";
import {
  approveAccessApplicationSchema,
  rejectAccessApplicationSchema,
} from "@liting/contracts";
import type { FastifyRequest } from "fastify";
import { parseInput } from "../common/http.js";
import { CurrentUser, Roles } from "./auth.decorators.js";
import { AuthGuard } from "./auth.guard.js";
import type { AuthUser } from "./auth.types.js";
import { AccessApprovalService } from "./access-approval.service.js";

@Controller("api/v1/admin/access-applications")
@UseGuards(AuthGuard)
@Roles("SUPER_ADMIN")
export class AccessApprovalController {
  constructor(private readonly approvals: AccessApprovalService) {}

  @Get()
  list(@Query("status") status?: string) {
    return this.approvals.list(status);
  }

  @Post(":id/approve")
  approve(
    @Param("id") id: string,
    @Body() body: unknown,
    @CurrentUser() actor: AuthUser,
    @Req() request: FastifyRequest,
  ) {
    const input = parseInput(approveAccessApplicationSchema, body);
    return this.approvals.approve(id, input.role, actor, request.ip);
  }

  @Post(":id/reject")
  reject(
    @Param("id") id: string,
    @Body() body: unknown,
    @CurrentUser() actor: AuthUser,
    @Req() request: FastifyRequest,
  ) {
    const input = parseInput(rejectAccessApplicationSchema, body);
    return this.approvals.reject(id, input.reason, actor, request.ip);
  }
}
