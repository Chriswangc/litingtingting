CREATE TYPE "CopyRevisionStatus" AS ENUM ('DRAFT', 'SUBMITTED', 'PUBLISHED', 'SUPERSEDED');

CREATE TABLE "CopyPage" (
    "id" UUID NOT NULL,
    "page" TEXT NOT NULL,
    "activeDraftId" UUID,
    "publishedRevisionId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "CopyPage_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "CopyRevision" (
    "id" UUID NOT NULL,
    "pageId" UUID NOT NULL,
    "version" INTEGER NOT NULL,
    "lockVersion" INTEGER NOT NULL DEFAULT 1,
    "values" JSONB NOT NULL,
    "status" "CopyRevisionStatus" NOT NULL DEFAULT 'DRAFT',
    "createdById" UUID,
    "submittedAt" TIMESTAMP(3),
    "publishedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "CopyRevision_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "CopyPage_page_key" ON "CopyPage"("page");
CREATE UNIQUE INDEX "CopyPage_activeDraftId_key" ON "CopyPage"("activeDraftId");
CREATE UNIQUE INDEX "CopyPage_publishedRevisionId_key" ON "CopyPage"("publishedRevisionId");
CREATE UNIQUE INDEX "CopyRevision_pageId_version_key" ON "CopyRevision"("pageId", "version");
CREATE INDEX "CopyRevision_pageId_status_idx" ON "CopyRevision"("pageId", "status");
CREATE INDEX "CopyRevision_createdById_idx" ON "CopyRevision"("createdById");

ALTER TABLE "CopyPage" ADD CONSTRAINT "CopyPage_activeDraftId_fkey" FOREIGN KEY ("activeDraftId") REFERENCES "CopyRevision"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "CopyPage" ADD CONSTRAINT "CopyPage_publishedRevisionId_fkey" FOREIGN KEY ("publishedRevisionId") REFERENCES "CopyRevision"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "CopyRevision" ADD CONSTRAINT "CopyRevision_pageId_fkey" FOREIGN KEY ("pageId") REFERENCES "CopyPage"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "CopyRevision" ADD CONSTRAINT "CopyRevision_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
