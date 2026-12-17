ALTER TYPE "Role" ADD VALUE 'SUPER_ADMIN';

ALTER TABLE "User"
  ALTER COLUMN "email" DROP NOT NULL,
  ALTER COLUMN "passwordHash" DROP NOT NULL,
  ADD COLUMN "pocket48Id" TEXT,
  ADD COLUMN "pocket48IdNormalized" TEXT;

CREATE UNIQUE INDEX "User_pocket48IdNormalized_key" ON "User"("pocket48IdNormalized");

CREATE TYPE "AccessApplicationStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');
CREATE TYPE "AccessApplicationEventType" AS ENUM ('SUBMITTED', 'RESUBMITTED', 'APPROVED', 'REJECTED');
CREATE TYPE "QqAuthFlowPurpose" AS ENUM ('LOGIN', 'BIND');

CREATE TABLE "QqIdentity" (
  "id" UUID NOT NULL,
  "appId" TEXT NOT NULL,
  "openId" TEXT NOT NULL,
  "userId" UUID,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "QqIdentity_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "QqIdentity_appId_openId_key" ON "QqIdentity"("appId", "openId");
CREATE UNIQUE INDEX "QqIdentity_userId_key" ON "QqIdentity"("userId");
ALTER TABLE "QqIdentity" ADD CONSTRAINT "QqIdentity_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "ApplicationSession" (
  "id" UUID NOT NULL,
  "tokenHash" TEXT NOT NULL,
  "identityId" UUID NOT NULL,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ApplicationSession_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "ApplicationSession_tokenHash_key" ON "ApplicationSession"("tokenHash");
CREATE INDEX "ApplicationSession_identityId_idx" ON "ApplicationSession"("identityId");
CREATE INDEX "ApplicationSession_expiresAt_idx" ON "ApplicationSession"("expiresAt");
ALTER TABLE "ApplicationSession" ADD CONSTRAINT "ApplicationSession_identityId_fkey"
  FOREIGN KEY ("identityId") REFERENCES "QqIdentity"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "QqAuthFlow" (
  "id" UUID NOT NULL,
  "stateHash" TEXT NOT NULL,
  "browserHash" TEXT NOT NULL,
  "purpose" "QqAuthFlowPurpose" NOT NULL,
  "userId" UUID,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "consumedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "QqAuthFlow_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "QqAuthFlow_stateHash_key" ON "QqAuthFlow"("stateHash");
CREATE INDEX "QqAuthFlow_expiresAt_idx" ON "QqAuthFlow"("expiresAt");
ALTER TABLE "QqAuthFlow" ADD CONSTRAINT "QqAuthFlow_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "AccessApplication" (
  "id" UUID NOT NULL,
  "identityId" UUID NOT NULL,
  "status" "AccessApplicationStatus" NOT NULL DEFAULT 'PENDING',
  "name" TEXT NOT NULL,
  "pocket48Id" TEXT NOT NULL,
  "pocket48IdNormalized" TEXT NOT NULL,
  "revision" INTEGER NOT NULL DEFAULT 1,
  "decisionReason" TEXT,
  "reviewedById" UUID,
  "reviewedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "AccessApplication_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "AccessApplication_identityId_key" ON "AccessApplication"("identityId");
CREATE INDEX "AccessApplication_status_createdAt_idx" ON "AccessApplication"("status", "createdAt");
CREATE INDEX "AccessApplication_pocket48IdNormalized_idx" ON "AccessApplication"("pocket48IdNormalized");
ALTER TABLE "AccessApplication" ADD CONSTRAINT "AccessApplication_identityId_fkey"
  FOREIGN KEY ("identityId") REFERENCES "QqIdentity"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "AccessApplication" ADD CONSTRAINT "AccessApplication_reviewedById_fkey"
  FOREIGN KEY ("reviewedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "AccessApplicationEvent" (
  "id" UUID NOT NULL,
  "applicationId" UUID NOT NULL,
  "type" "AccessApplicationEventType" NOT NULL,
  "name" TEXT NOT NULL,
  "pocket48Id" TEXT NOT NULL,
  "revision" INTEGER NOT NULL,
  "actorId" UUID,
  "note" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "AccessApplicationEvent_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "AccessApplicationEvent_applicationId_createdAt_idx"
  ON "AccessApplicationEvent"("applicationId", "createdAt");
ALTER TABLE "AccessApplicationEvent" ADD CONSTRAINT "AccessApplicationEvent_applicationId_fkey"
  FOREIGN KEY ("applicationId") REFERENCES "AccessApplication"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "AccessApplicationEvent" ADD CONSTRAINT "AccessApplicationEvent_actorId_fkey"
  FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
