import { randomBytes, createHash } from "node:crypto";
import { HttpException, HttpStatus, Injectable, UnauthorizedException } from "@nestjs/common";
import { PrismaService } from "../prisma.service.js";
import argon2 from "argon2";
import type { AuthUser } from "./auth.types.js";
import { canUsePasswordLogin, isSessionAlive, sessionExpiresAt } from "./auth.policy.js";

const tokenHash = (token: string) => createHash("sha256").update(token).digest("hex");

@Injectable()
export class AuthService {
  private readonly attempts = new Map<string, { count: number; resetAt: number }>();

  constructor(
    private readonly prisma: PrismaService,
  ) {}

  checkRateLimit(ip: string) {
    const now = Date.now();
    const entry = this.attempts.get(ip);
    if (!entry || entry.resetAt < now) return;
    if (entry.count >= 8) throw new HttpException("登录尝试过于频繁，请稍后再试", HttpStatus.TOO_MANY_REQUESTS);
  }

  private markFailure(ip: string) {
    const now = Date.now();
    const entry = this.attempts.get(ip);
    if (!entry || entry.resetAt < now) this.attempts.set(ip, { count: 1, resetAt: now + 15 * 60_000 });
    else entry.count += 1;
  }

  async login(email: string, password: string, ip: string) {
    this.checkRateLimit(ip);
    const user = await this.prisma.user.findUnique({ where: { email: email.toLowerCase() } });
    if (!user || !canUsePasswordLogin(user) || !(await argon2.verify(user.passwordHash!, password))) {
      this.markFailure(ip);
      throw new UnauthorizedException("超级管理员邮箱或密码不正确");
    }
    this.attempts.delete(ip);
    return this.createSession(user);
  }

  async createSession(user: { id: string; email: string | null; name: string; role: AuthUser["role"] }) {
    const token = randomBytes(32).toString("base64url");
    const issuedAt = new Date();
    const expiresAt = sessionExpiresAt(issuedAt);
    await this.prisma.session.create({
      data: { tokenHash: tokenHash(token), userId: user.id, expiresAt, createdAt: issuedAt },
    });
    return { token, expiresAt, user: this.publicUser(user) };
  }

  async authenticate(token: string | undefined): Promise<AuthUser> {
    if (!token) throw new UnauthorizedException("请先登录");
    const session = await this.prisma.session.findUnique({
      where: { tokenHash: tokenHash(token) },
      include: { user: true },
    });
    if (!session || !isSessionAlive(session) || !session.user.active) throw new UnauthorizedException("登录已失效，请重新验证身份");
    return this.publicUser(session.user);
  }

  async logout(token: string | undefined) {
    if (token) await this.prisma.session.deleteMany({ where: { tokenHash: tokenHash(token) } });
  }

  private publicUser(user: { id: string; email: string | null; name: string; role: AuthUser["role"] }): AuthUser {
    return { id: user.id, email: user.email, name: user.name, role: user.role };
  }
}

export async function hashPassword(password: string) {
  return argon2.hash(password, { type: argon2.argon2id, memoryCost: 65_536, timeCost: 3, parallelism: 1 });
}
