ALTER TABLE "User" ADD COLUMN "mustChangePassword" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "User" ADD COLUMN "migrationOwnerCandidate" BOOLEAN NOT NULL DEFAULT false;

UPDATE "User"
SET "email" = NULL
WHERE "email" IS NOT NULL AND btrim("email") = '';

UPDATE "User"
SET "passwordHash" = NULL
WHERE "passwordHash" IS NOT NULL AND btrim("passwordHash") = '';

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM "User"
    WHERE "email" IS NOT NULL
    GROUP BY lower(btrim("email"))
    HAVING count(*) > 1
  ) THEN
    RAISE EXCEPTION 'Cannot normalize user emails: multiple accounts share the same email ignoring case';
  END IF;
END $$;

UPDATE "User"
SET "email" = lower(btrim("email"))
WHERE "email" IS NOT NULL;

ALTER TABLE "User"
ADD CONSTRAINT "User_email_normalized_check"
CHECK ("email" IS NULL OR "email" = lower(btrim("email")));

UPDATE "User"
SET "migrationOwnerCandidate" = true
WHERE "id" = (
  SELECT "id"
  FROM "User"
  WHERE "role" = 'SUPER_ADMIN'
    AND "active" = true
    AND "email" IS NOT NULL
    AND "passwordHash" IS NOT NULL
  ORDER BY "createdAt" ASC, "id" ASC
  LIMIT 1
);

ALTER TYPE "Role" RENAME TO "Role_legacy";
CREATE TYPE "Role" AS ENUM ('OWNER', 'ADMIN', 'EDITOR');

ALTER TABLE "User"
ALTER COLUMN "role" TYPE "Role"
USING (
  CASE
    WHEN "migrationOwnerCandidate" = true THEN 'OWNER'
    WHEN "role"::text = 'SUPER_ADMIN' THEN 'ADMIN'
    ELSE "role"::text
  END
)::"Role";

DROP TYPE "Role_legacy";
ALTER TABLE "User" DROP COLUMN "migrationOwnerCandidate";

UPDATE "User"
SET "active" = false
WHERE "active" = true
  AND ("email" IS NULL OR "passwordHash" IS NULL);

ALTER TABLE "User"
ADD CONSTRAINT "User_active_credentials_check"
CHECK (NOT "active" OR ("email" IS NOT NULL AND "passwordHash" IS NOT NULL));

CREATE UNIQUE INDEX "User_single_owner_key"
ON "User" ("role")
WHERE "role" = 'OWNER';

DROP TABLE "ApplicationSession";
DROP TABLE "QqAuthFlow";
DROP TYPE "QqAuthFlowPurpose";

ALTER TABLE "Session" DROP COLUMN "lastSeen";
DELETE FROM "Session";

CREATE TABLE "LoginRateLimit" (
  "key" TEXT NOT NULL,
  "windowStartedAt" TIMESTAMP(3) NOT NULL,
  "attempts" INTEGER NOT NULL,
  CONSTRAINT "LoginRateLimit_pkey" PRIMARY KEY ("key")
);

CREATE INDEX "LoginRateLimit_windowStartedAt_idx"
ON "LoginRateLimit"("windowStartedAt");
