import { createHash } from "node:crypto";
import { Prisma } from "@prisma/client";
import type { PrismaService } from "../prisma.service.js";

export const LOGIN_RATE_LIMIT_WINDOW_MS = 15 * 60_000;
export const LOGIN_RATE_LIMIT_MAX_ATTEMPTS = 8;

function loginRateLimitKey(ip: string) {
  return createHash("sha256")
    .update(`password-login:${ip}`)
    .digest("hex");
}

export async function consumeLoginAttempt(
  prisma: PrismaService,
  ip: string,
  now = new Date(),
) {
  const key = loginRateLimitKey(ip);
  const previousWindowCutoff = new Date(
    now.getTime() - LOGIN_RATE_LIMIT_WINDOW_MS,
  );
  const rows = await prisma.$queryRaw<Array<{ attempts: number }>>(Prisma.sql`
    INSERT INTO "LoginRateLimit" ("key", "windowStartedAt", "attempts")
    VALUES (${key}, ${now}, 1)
    ON CONFLICT ("key") DO UPDATE SET
      "attempts" = CASE
        WHEN "LoginRateLimit"."windowStartedAt" <= ${previousWindowCutoff} THEN 1
        ELSE "LoginRateLimit"."attempts" + 1
      END,
      "windowStartedAt" = CASE
        WHEN "LoginRateLimit"."windowStartedAt" <= ${previousWindowCutoff} THEN ${now}
        ELSE "LoginRateLimit"."windowStartedAt"
      END
    RETURNING "attempts"
  `);
  const attempts = Number(rows[0]?.attempts ?? 0);
  return {
    attempts,
    allowed: attempts <= LOGIN_RATE_LIMIT_MAX_ATTEMPTS,
  };
}
