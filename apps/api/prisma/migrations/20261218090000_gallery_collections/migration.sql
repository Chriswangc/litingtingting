-- CreateEnum
CREATE TYPE "GalleryPhotoStatus" AS ENUM ('PROCESSING', 'READY', 'HIDDEN', 'REMOVED');

-- CreateEnum
CREATE TYPE "GalleryUploadStatus" AS ENUM ('PROCESSING', 'READY', 'FAILED');

-- CreateTable
CREATE TABLE "GalleryCategory" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "position" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "GalleryCategory_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GalleryPhoto" (
    "id" UUID NOT NULL,
    "categoryId" UUID,
    "position" INTEGER NOT NULL,
    "status" "GalleryPhotoStatus" NOT NULL DEFAULT 'PROCESSING',
    "filename" TEXT NOT NULL,
    "masterKey" TEXT,
    "masterMime" TEXT NOT NULL,
    "width" INTEGER NOT NULL,
    "height" INTEGER NOT NULL,
    "sha256" TEXT NOT NULL,
    "altText" TEXT NOT NULL,
    "credit" TEXT,
    "source" TEXT,
    "tags" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "createdById" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "hiddenAt" TIMESTAMP(3),
    "removedAt" TIMESTAMP(3),

    CONSTRAINT "GalleryPhoto_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GalleryImageVariant" (
    "id" UUID NOT NULL,
    "photoId" UUID NOT NULL,
    "width" INTEGER NOT NULL,
    "height" INTEGER NOT NULL,
    "format" TEXT NOT NULL,
    "mime" TEXT NOT NULL,
    "bytes" INTEGER NOT NULL,
    "provider" TEXT NOT NULL,
    "providerId" TEXT,
    "url" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "GalleryImageVariant_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GalleryUploadJob" (
    "id" UUID NOT NULL,
    "photoId" UUID NOT NULL,
    "createdById" UUID NOT NULL,
    "status" "GalleryUploadStatus" NOT NULL DEFAULT 'PROCESSING',
    "total" INTEGER NOT NULL,
    "completed" INTEGER NOT NULL DEFAULT 0,
    "error" TEXT,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completedAt" TIMESTAMP(3),

    CONSTRAINT "GalleryUploadJob_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "GalleryCategory_active_position_idx" ON "GalleryCategory"("active", "position");

-- CreateIndex
CREATE UNIQUE INDEX "GalleryPhoto_masterKey_key" ON "GalleryPhoto"("masterKey");

-- CreateIndex
CREATE INDEX "GalleryPhoto_status_categoryId_position_idx" ON "GalleryPhoto"("status", "categoryId", "position");

-- CreateIndex
CREATE INDEX "GalleryPhoto_categoryId_position_idx" ON "GalleryPhoto"("categoryId", "position");

-- CreateIndex
CREATE INDEX "GalleryPhoto_sha256_idx" ON "GalleryPhoto"("sha256");

-- CreateIndex
CREATE UNIQUE INDEX "GalleryImageVariant_photoId_width_format_key" ON "GalleryImageVariant"("photoId", "width", "format");

-- CreateIndex
CREATE INDEX "GalleryUploadJob_photoId_startedAt_idx" ON "GalleryUploadJob"("photoId", "startedAt");

-- CreateIndex
CREATE INDEX "GalleryUploadJob_status_idx" ON "GalleryUploadJob"("status");

-- AddForeignKey
ALTER TABLE "GalleryPhoto" ADD CONSTRAINT "GalleryPhoto_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "GalleryCategory"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GalleryPhoto" ADD CONSTRAINT "GalleryPhoto_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GalleryImageVariant" ADD CONSTRAINT "GalleryImageVariant_photoId_fkey" FOREIGN KEY ("photoId") REFERENCES "GalleryPhoto"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GalleryUploadJob" ADD CONSTRAINT "GalleryUploadJob_photoId_fkey" FOREIGN KEY ("photoId") REFERENCES "GalleryPhoto"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GalleryUploadJob" ADD CONSTRAINT "GalleryUploadJob_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
