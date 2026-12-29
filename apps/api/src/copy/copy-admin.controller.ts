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
import type { FastifyRequest } from "fastify";
import { z } from "zod";
import { AuthGuard } from "../auth/auth.guard.js";
import { CurrentUser, Roles } from "../auth/auth.decorators.js";
import type { AuthUser } from "../auth/auth.types.js";
import { parseInput } from "../common/http.js";
import { CopyService } from "./copy.service.js";

const expectedVersionSchema = z
  .object({ expectedLockVersion: z.number().int().positive() })
  .strict();
const createDraftSchema = z
  .object({ fromRevisionId: z.string().uuid().optional() })
  .strict();
const saveDraftSchema = expectedVersionSchema
  .extend({ values: z.record(z.string(), z.unknown()) })
  .strict();
const revisionSchema = z.object({ revisionId: z.string().uuid() }).strict();
const submitSchema = revisionSchema
  .extend({ expectedLockVersion: z.number().int().positive() })
  .strict();

@Controller("api/v1/admin/copy")
@UseGuards(AuthGuard)
export class CopyAdminController {
  constructor(private readonly copy: CopyService) {}

  @Get()
  list() {
    return this.copy.list();
  }

  @Get(":page")
  detail(@Param("page") page: string) {
    return this.copy.detail(page);
  }

  @Post(":page/draft")
  createDraft(
    @Param("page") page: string,
    @Body() body: unknown,
    @CurrentUser() user: AuthUser,
    @Req() request: FastifyRequest,
  ) {
    const input = parseInput(createDraftSchema, body || {});
    return this.copy.createDraft(page, user, input.fromRevisionId, request.ip);
  }

  @Put(":page/draft")
  saveDraft(
    @Param("page") page: string,
    @Body() body: unknown,
    @CurrentUser() user: AuthUser,
  ) {
    return this.copy.saveDraft(page, user, parseInput(saveDraftSchema, body));
  }

  @Post(":page/submit")
  submit(
    @Param("page") page: string,
    @Body() body: unknown,
    @CurrentUser() user: AuthUser,
    @Req() request: FastifyRequest,
  ) {
    const input = parseInput(submitSchema, body);
    return this.copy.submitDraft(
      page,
      user,
      input.revisionId,
      input.expectedLockVersion,
      request.ip,
    );
  }

  @Post(":page/:revisionId/publish")
  @Roles("ADMIN", "OWNER")
  publish(
    @Param("page") page: string,
    @Param("revisionId") revisionId: string,
    @CurrentUser() user: AuthUser,
    @Req() request: FastifyRequest,
  ) {
    return this.copy.publish(
      page,
      user,
      parseInput(revisionSchema.shape.revisionId, revisionId),
      request.ip,
    );
  }

  @Delete(":page/draft")
  discard(
    @Param("page") page: string,
    @Body() body: unknown,
    @CurrentUser() user: AuthUser,
    @Req() request: FastifyRequest,
  ) {
    return this.copy.discardDraft(
      page,
      user,
      parseInput(expectedVersionSchema, body).expectedLockVersion,
      request.ip,
    );
  }
}
