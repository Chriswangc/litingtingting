import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Put,
  Req,
  UseGuards,
} from "@nestjs/common";
import {
  createUserSchema,
  resetUserPasswordSchema,
  updateAdminUserSchema,
} from "@liting/contracts";
import type { FastifyRequest } from "fastify";
import { AuditService } from "../audit.service.js";
import { parseInput } from "../common/http.js";
import { CurrentUser, Roles } from "./auth.decorators.js";
import { AuthGuard } from "./auth.guard.js";
import type { AuthUser } from "./auth.types.js";
import { OwnerUsersService } from "./owner-users.service.js";

@Controller("api/v1/admin/users")
@UseGuards(AuthGuard)
@Roles("OWNER")
export class OwnerUsersController {
  constructor(
    private readonly users: OwnerUsersService,
    private readonly audit: AuditService,
  ) {}

  @Get()
  list() {
    return this.users.list();
  }

  @Post()
  async create(
    @Body() body: unknown,
    @CurrentUser() actor: AuthUser,
    @Req() request: FastifyRequest,
  ) {
    const input = parseInput(createUserSchema, body);
    const user = await this.users.create(input);
    await this.audit.write(
      actor,
      "user.create",
      "User",
      user.id,
      { role: user.role, mustChangePassword: true },
      request.ip,
    );
    return user;
  }

  @Put(":id")
  async update(
    @Param("id") id: string,
    @Body() body: unknown,
    @CurrentUser() actor: AuthUser,
    @Req() request: FastifyRequest,
  ) {
    const input = parseInput(updateAdminUserSchema, body);
    const user = await this.users.update(id, input, actor);
    await this.audit.write(
      actor,
      "user.update",
      "User",
      id,
      {
        ...(input.email ? { emailChanged: true, sessionsRevoked: true } : {}),
        ...(input.name ? { nameChanged: true } : {}),
        ...(input.role ? { role: input.role } : {}),
        ...(input.active !== undefined ? { active: input.active } : {}),
      },
      request.ip,
    );
    return user;
  }

  @Post(":id/reset-password")
  async resetPassword(
    @Param("id") id: string,
    @Body() body: unknown,
    @CurrentUser() actor: AuthUser,
    @Req() request: FastifyRequest,
  ) {
    const input = parseInput(resetUserPasswordSchema, body);
    const user = await this.users.resetPassword(id, input.temporaryPassword);
    await this.audit.write(actor, "user.password.reset", "User", id, {}, request.ip);
    return user;
  }

  @Delete(":id/sessions")
  async revokeSessions(
    @Param("id") id: string,
    @CurrentUser() actor: AuthUser,
    @Req() request: FastifyRequest,
  ) {
    const result = await this.users.revokeSessions(id);
    await this.audit.write(actor, "user.sessions.revoke", "User", id, result, request.ip);
    return result;
  }
}
