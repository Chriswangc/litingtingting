import { HttpException, HttpStatus, Injectable, UnauthorizedException } from "@nestjs/common";
import { PrismaService } from "../prisma.service.js";
import argon2 from "argon2";
import { toAuthUser, type AuthUser } from "./auth.types.js";
import { canUsePasswordLogin, isSessionAlive } from "./auth.policy.js";
import { consumeLoginAttempt } from "./login-rate-limit.js";
import { issueSession, sessionTokenHash } from "./session.js";

const DUMMY_PASSWORD_HASH =
  "$argon2id$v=19$m=65536,t=3,p=1$sFjM6mBmTFS+QFtBMeO2jA$W1B4q4Ptfh1vW+1UYCx3RhGK/CBx6wg8tk+GzLXPYko";

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
  ) {}

  async login(email: string, password: string, ip: string) {
    const attempt = await consumeLoginAttempt(this.prisma, ip);
    if (!attempt.allowed) {
      throw new HttpException(
        "登录尝试过于频繁，请稍后再试",
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    const user = await this.prisma.user.findFirst({
      where: { email: { equals: email.toLowerCase(), mode: "insensitive" } },
    });
    const eligibleUser = user && canUsePasswordLogin(user) ? user : null;
    let passwordMatches = false;
    try {
      passwordMatches = await argon2.verify(
        eligibleUser?.passwordHash ?? DUMMY_PASSWORD_HASH,
        password,
      );
    } catch {
      passwordMatches = false;
    }
    if (!eligibleUser || !passwordMatches) {
      await this.prisma.auditLog.create({
        data: {
          action: "auth.password.failed",
          entityType: "User",
          metadata: { method: "password" },
          ip,
        },
      });
      throw new UnauthorizedException("邮箱或密码不正确");
    }
    return this.createSession(eligibleUser);
  }

  async createSession(user: AuthUser) {
    const session = await issueSession(
      (data) => this.prisma.session.create({ data }),
      user.id,
    );
    return { ...session, user: toAuthUser(user) };
  }

  async authenticate(token: string | undefined): Promise<AuthUser> {
    if (!token) throw new UnauthorizedException("请先登录");
    const session = await this.prisma.session.findUnique({
      where: { tokenHash: sessionTokenHash(token) },
      include: { user: true },
    });
    if (!session || !isSessionAlive(session) || !session.user.active) throw new UnauthorizedException("登录已失效，请重新验证身份");
    return toAuthUser(session.user);
  }

  async logout(token: string | undefined) {
    if (token) await this.prisma.session.deleteMany({ where: { tokenHash: sessionTokenHash(token) } });
  }
}

export async function hashPassword(password: string) {
  return argon2.hash(password, { type: argon2.argon2id, memoryCost: 65_536, timeCost: 3, parallelism: 1 });
}
