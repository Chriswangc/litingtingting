import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import {
  BadGatewayException,
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { PrismaService } from "../prisma.service.js";
import { AccessSessionService } from "./access-session.service.js";
import { AuthService } from "./auth.service.js";
import { QQ_FLOW_TTL_MS } from "./auth.policy.js";
import { parseQqAccessToken, parseQqIdentity } from "./qq-identity.js";

const digest = (value: string) => createHash("sha256").update(value).digest("hex");

export type QqSdkConfig = {
  appId: string;
  state: string;
  redirectUri: string;
};

@Injectable()
export class QqAuthService {
  private readonly starts = new Map<string, { count: number; resetAt: number }>();
  private readonly callbacks = new Map<string, { count: number; resetAt: number }>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    private readonly auth: AuthService,
    private readonly access: AccessSessionService,
  ) {}

  private qqConfig() {
    const appId = this.config.get<string>("QQ_APP_ID")?.trim();
    const appKey = this.config.get<string>("QQ_APP_KEY")?.trim();
    const redirectUri = this.config.get<string>("QQ_REDIRECT_URI")?.trim();
    if (!appId || !appKey || !redirectUri) return null;
    try {
      const url = new URL(redirectUri);
      if (url.protocol !== "https:" && !(this.config.get("COOKIE_SECURE") !== "true" && url.hostname === "localhost")) {
        return null;
      }
    } catch {
      return null;
    }
    return { appId, appKey, redirectUri };
  }

  available() {
    return Boolean(this.qqConfig());
  }

  private limitStart(ip: string) {
    const now = Date.now();
    const entry = this.starts.get(ip);
    if (!entry || entry.resetAt <= now) {
      this.starts.set(ip, { count: 1, resetAt: now + 15 * 60_000 });
      return;
    }
    if (entry.count >= 20) throw new HttpException("登录请求过于频繁，请稍后再试", HttpStatus.TOO_MANY_REQUESTS);
    entry.count += 1;
  }

  private limitCallback(ip: string) {
    const now = Date.now();
    const entry = this.callbacks.get(ip);
    if (!entry || entry.resetAt <= now) {
      this.callbacks.set(ip, { count: 1, resetAt: now + 15 * 60_000 });
      return;
    }
    if (entry.count >= 60) {
      throw new HttpException("QQ 登录回调过于频繁，请稍后再试", HttpStatus.TOO_MANY_REQUESTS);
    }
    entry.count += 1;
  }

  async start(ip: string, purpose: "LOGIN" | "BIND", userId?: string) {
    if (!this.qqConfig()) throw new BadRequestException("QQ 登录尚未配置");
    this.limitStart(ip);
    const state = randomBytes(32).toString("base64url");
    const browserToken = randomBytes(32).toString("base64url");
    await this.prisma.qqAuthFlow.deleteMany({
      where: { expiresAt: { lt: new Date(Date.now() - 24 * 60 * 60_000) } },
    });
    await this.prisma.qqAuthFlow.create({
      data: {
        stateHash: digest(state),
        browserHash: digest(browserToken),
        purpose,
        userId,
        expiresAt: new Date(Date.now() + QQ_FLOW_TTL_MS),
      },
    });
    const config = this.qqConfig()!;
    return {
      browserToken,
      sdk: { appId: config.appId, state, redirectUri: config.redirectUri } satisfies QqSdkConfig,
    };
  }

  private async consumeFlow(state: string, browserToken: string) {
    if (!state || !browserToken || state.length > 200 || browserToken.length > 200) {
      throw new BadRequestException("QQ 登录请求无效，请重新发起");
    }
    const flow = await this.prisma.qqAuthFlow.findUnique({ where: { stateHash: digest(state) } });
    if (!flow || flow.expiresAt <= new Date() || flow.consumedAt) {
      throw new BadRequestException("QQ 登录请求已失效，请重新发起");
    }
    const actual = Buffer.from(digest(browserToken));
    const expected = Buffer.from(flow.browserHash);
    if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) {
      throw new BadRequestException("浏览器与 QQ 登录请求不匹配，请重新发起");
    }
    const consumed = await this.prisma.qqAuthFlow.updateMany({
      where: { id: flow.id, consumedAt: null, expiresAt: { gt: new Date() } },
      data: { consumedAt: new Date() },
    });
    if (consumed.count !== 1) throw new BadRequestException("QQ 登录请求已失效，请重新发起");
    return flow;
  }

  private async verifyCode(code: string) {
    const config = this.qqConfig();
    if (!config) throw new BadRequestException("QQ 登录尚未配置");
    if (!code || code.length > 1000) throw new BadRequestException("QQ 未返回有效授权");

    try {
      const tokenUrl = new URL("https://graph.qq.com/oauth2.0/token");
      tokenUrl.search = new URLSearchParams({
        grant_type: "authorization_code",
        client_id: config.appId,
        client_secret: config.appKey,
        code,
        redirect_uri: config.redirectUri,
        fmt: "json",
      }).toString();
      const tokenResponse = await fetch(tokenUrl, {
        headers: { accept: "application/json" },
        redirect: "error",
        signal: AbortSignal.timeout(10_000),
      });
      if (!tokenResponse.ok) throw new Error("token endpoint failed");
      const accessToken = parseQqAccessToken(await tokenResponse.text());

      const identityUrl = new URL("https://graph.qq.com/oauth2.0/me");
      identityUrl.search = new URLSearchParams({ access_token: accessToken, fmt: "json" }).toString();
      const identityResponse = await fetch(identityUrl, {
        headers: { accept: "application/json" },
        redirect: "error",
        signal: AbortSignal.timeout(10_000),
      });
      if (!identityResponse.ok) throw new Error("identity endpoint failed");
      return parseQqIdentity(await identityResponse.text(), config.appId);
    } catch {
      throw new BadGatewayException("暂时无法向 QQ 确认登录身份，请稍后重试");
    }
  }

  private async identity(appId: string, openId: string) {
    return this.prisma.qqIdentity.upsert({
      where: { appId_openId: { appId, openId } },
      update: {},
      create: { appId, openId },
      include: { user: true, application: true },
    });
  }

  async callback(
    code: string,
    state: string,
    browserToken: string | undefined,
    fullSessionToken: string | undefined,
    ip: string,
  ) {
    this.limitCallback(ip);
    const flow = await this.consumeFlow(state, browserToken || "");
    const qqIdentity = await this.verifyCode(code);
    const identity = await this.identity(qqIdentity.appId, qqIdentity.openId);

    if (flow.purpose === "BIND") {
      const actor = await this.auth.authenticate(fullSessionToken);
      if (!flow.userId || actor.id !== flow.userId || actor.role !== "SUPER_ADMIN") {
        throw new ForbiddenException("当前登录账号不能执行 QQ 绑定");
      }
      if (identity.user && identity.user.id !== actor.id) throw new ConflictException("该 QQ 已关联其他账号");
      if (identity.application && !identity.user) throw new ConflictException("该 QQ 正在申请普通成员账号，不能直接绑定");
      if (identity.userId && identity.userId !== actor.id) throw new ConflictException("当前账号已绑定其他 QQ");
      const currentActor = await this.prisma.user.findUnique({
        where: { id: actor.id },
        select: { qqIdentity: { select: { id: true } } },
      });
      if (currentActor?.qqIdentity && currentActor.qqIdentity.id !== identity.id) {
        throw new ConflictException("当前账号已绑定其他 QQ");
      }
      if (identity.userId !== actor.id) {
        await this.prisma.qqIdentity.update({ where: { id: identity.id }, data: { userId: actor.id } });
      }
      return {
        redirectPath: "/admin/users",
        fullSession: null,
        accessSession: null,
        audit: { actor, action: "auth.qq.bind", entityId: identity.id },
      };
    }

    if (identity.user) {
      if (!identity.user.active) {
        const session = await this.access.create(identity.id);
        return {
          redirectPath: "/admin/access?status=disabled",
          fullSession: null,
          accessSession: session.token,
          audit: { actor: null, action: "auth.qq.disabled", entityId: identity.id },
        };
      }
      const session = await this.auth.createSession(identity.user);
      return {
        redirectPath: "/admin",
        fullSession: session.token,
        accessSession: null,
        audit: { actor: session.user, action: "auth.qq.login", entityId: identity.id },
      };
    }

    const session = await this.access.create(identity.id);
    return {
      redirectPath: "/admin/access",
      fullSession: null,
      accessSession: session.token,
      audit: { actor: null, action: "access.token.issued", entityId: identity.id },
    };
  }
}
