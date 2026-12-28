import type { Role } from "@liting/contracts";
import { createParamDecorator, ExecutionContext, SetMetadata } from "@nestjs/common";
import type { FastifyRequest } from "fastify";
import type { AuthUser } from "./auth.types.js";

export const ROLES_KEY = "roles";
export const Roles = (...roles: Role[]) => SetMetadata(ROLES_KEY, roles);
export const ALLOW_TEMPORARY_PASSWORD_SESSION_KEY =
  "allowTemporaryPasswordSession";
export const AllowTemporaryPasswordSession = () =>
  SetMetadata(ALLOW_TEMPORARY_PASSWORD_SESSION_KEY, true);

export const CurrentUser = createParamDecorator((_data: unknown, context: ExecutionContext): AuthUser => {
  const request = context.switchToHttp().getRequest<FastifyRequest & { user: AuthUser }>();
  return request.user;
});
