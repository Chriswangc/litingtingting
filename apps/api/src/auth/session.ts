import { createHash, randomBytes } from "node:crypto";
import type { ConfigService } from "@nestjs/config";
import { ABSOLUTE_SESSION_TTL_SECONDS, sessionExpiresAt } from "./auth.policy.js";

export type SessionCreateData = {
  tokenHash: string;
  userId: string;
  expiresAt: Date;
  createdAt: Date;
};

export function sessionTokenHash(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export async function issueSession(
  create: (data: SessionCreateData) => Promise<unknown>,
  userId: string,
) {
  const token = randomBytes(32).toString("base64url");
  const issuedAt = new Date();
  const expiresAt = sessionExpiresAt(issuedAt);
  await create({
    tokenHash: sessionTokenHash(token),
    userId,
    expiresAt,
    createdAt: issuedAt,
  });
  return { token, expiresAt };
}

export function sessionCookieOptions(
  config: Pick<ConfigService, "get">,
  expiresAt?: Date,
) {
  return {
    httpOnly: true,
    secure: config.get("COOKIE_SECURE") === "true",
    sameSite: "lax" as const,
    path: "/",
    ...(expiresAt
      ? { expires: expiresAt, maxAge: ABSOLUTE_SESSION_TTL_SECONDS }
      : {}),
  };
}
