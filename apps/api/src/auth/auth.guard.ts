import { CanActivate, ExecutionContext, ForbiddenException, Injectable, UnauthorizedException } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import type { FastifyRequest } from "fastify";
import type { Role } from "@liting/contracts";
import { AuthService } from "./auth.service.js";
import {
  ALLOW_TEMPORARY_PASSWORD_SESSION_KEY,
  ROLES_KEY,
} from "./auth.decorators.js";
import type { AuthUser } from "./auth.types.js";

export const SESSION_COOKIE = "liting_session";

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly auth: AuthService,
  ) {}

  async canActivate(context: ExecutionContext) {
    const request = context.switchToHttp().getRequest<FastifyRequest & { user?: AuthUser }>();
    const token = request.cookies?.[SESSION_COOKIE];
    const user = await this.auth.authenticate(token);
    const allowTemporaryPasswordSession =
      this.reflector.getAllAndOverride<boolean>(
        ALLOW_TEMPORARY_PASSWORD_SESSION_KEY,
        [context.getHandler(), context.getClass()],
      );
    if (user.mustChangePassword && !allowTemporaryPasswordSession) {
      throw new ForbiddenException("请先修改临时密码");
    }
    const roles = this.reflector.getAllAndOverride<Role[]>(ROLES_KEY, [context.getHandler(), context.getClass()]);
    if (roles?.length && !roles.includes(user.role)) throw new ForbiddenException("当前账号没有此操作权限");
    request.user = user;
    return true;
  }
}

@Injectable()
export class OptionalAuthGuard implements CanActivate {
  constructor(private readonly auth: AuthService) {}

  async canActivate(context: ExecutionContext) {
    const request = context.switchToHttp().getRequest<FastifyRequest & { user?: AuthUser }>();
    const token = request.cookies?.[SESSION_COOKIE];
    if (!token) return true;
    try {
      request.user = await this.auth.authenticate(token);
    } catch (error) {
      if (!(error instanceof UnauthorizedException)) throw error;
    }
    return true;
  }
}
