import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import type { ConfigService } from "@nestjs/config";
import { PrismaClient } from "@prisma/client";
import { AuditService } from "../src/audit.service.js";
import { FreeimageHost } from "../src/gallery/gallery-image-host.js";
import { prepareGalleryMaster } from "../src/gallery/gallery-image.js";
import { GalleryService } from "../src/gallery/gallery.service.js";

type LegacyGallery = {
  category?: string;
  sourceUrl?: string;
  items?: Array<{ mediaId?: string; credit?: string; caption?: string }>;
};

const prisma = new PrismaClient();
const dryRun = process.argv.includes("--dry-run");
const mediaRoot = process.env.MEDIA_ROOT || join(process.cwd(), "media");

async function main() {
  if (!dryRun && !process.env.FREEIMAGE_API_KEY) {
    throw new Error("请先在仅 API 可见的环境变量中设置新的 FREEIMAGE_API_KEY");
  }

  const entries = await prisma.contentEntry.findMany({
    where: {
      type: "GALLERY",
      publishedRevisionId: { not: null },
      archivedAt: null,
    },
    include: { revisions: true },
    orderBy: [{ publishedYear: "desc" }, { updatedAt: "desc" }],
  });
  const legacyEntries = entries
    .map((entry) => ({
      entry,
      revision: entry.revisions.find(
        (revision) => revision.id === entry.publishedRevisionId,
      ),
    }))
    .filter((item) => item.revision)
    .map((item) => ({
      ...item,
      data: item.revision!.data as LegacyGallery,
    }))
    .filter((item) => item.data.items?.length);
  const mediaIds = [
    ...new Set(
      legacyEntries.flatMap((item) =>
        (item.data.items || [])
          .map((photo) => photo.mediaId)
          .filter((id): id is string => Boolean(id)),
      ),
    ),
  ];
  const media = await prisma.mediaAsset.findMany({
    where: {
      id: { in: mediaIds },
      status: "ACTIVE",
      rightsStatus: "AUTHORIZED",
    },
    include: { derivatives: true },
  });
  const mediaById = new Map(media.map((item) => [item.id, item]));

  if (dryRun) {
    const categories = new Set(
      legacyEntries.map((item) => item.data.category?.trim() || "未分类"),
    );
    const photos = new Set(
      legacyEntries.flatMap((item) =>
        (item.data.items || [])
          .map((photo) => photo.mediaId)
          .filter((id): id is string => Boolean(id && mediaById.has(id))),
      ),
    );
    console.log(
      `迁移预检：${categories.size} 个分类，${photos.size} 张可供上传的已授权照片。不会改动数据库或图床。`,
    );
    return;
  }

  const admin = await prisma.user.findFirst({
    where: { role: { in: ["SUPER_ADMIN", "ADMIN"] }, active: true },
    orderBy: { createdAt: "asc" },
  });
  if (!admin) throw new Error("还没有可用管理员，无法记录图库迁移");

  const config = {
    get: (key: string) => process.env[key],
  } as ConfigService;
  const audit = new AuditService(prisma as never);
  const gallery = new GalleryService(
    prisma as never,
    config,
    new FreeimageHost(config),
    audit,
  );
  const categoryIds = new Map<string, string>();
  for (const item of legacyEntries) {
    const name = item.data.category?.trim() || "未分类";
    if (categoryIds.has(name)) continue;
    const existing = await prisma.galleryCategory.findFirst({
      where: { name: { equals: name, mode: "insensitive" } },
    });
    if (existing) {
      categoryIds.set(name, existing.id);
      if (!existing.active) {
        await gallery.updateCategory(
          existing.id,
          { name: existing.name, active: true },
          admin,
        );
      }
    } else {
      const created = await gallery.createCategory({ name }, admin);
      categoryIds.set(name, created.id);
    }
  }

  const counts = { uploaded: 0, skipped: 0, retried: 0, failed: 0, missing: 0 };
  for (const item of legacyEntries) {
    const categoryName = item.data.category?.trim() || "未分类";
    const categoryId = categoryIds.get(categoryName)!;
    for (const legacyPhoto of item.data.items || []) {
      if (!legacyPhoto.mediaId) {
        counts.missing += 1;
        continue;
      }
      const asset = mediaById.get(legacyPhoto.mediaId);
      if (!asset) {
        counts.missing += 1;
        continue;
      }
      const derivative = [...asset.derivatives].sort((left, right) => {
        const leftWebp = left.format === "webp" ? 1 : 0;
        const rightWebp = right.format === "webp" ? 1 : 0;
        return rightWebp - leftWebp || right.width - left.width;
      })[0];
      if (!derivative) {
        counts.missing += 1;
        continue;
      }

      const buffer = await readFile(join(mediaRoot, derivative.key));
      const prepared = await prepareGalleryMaster(buffer);
      const sha256 = createHash("sha256").update(prepared.buffer).digest("hex");
      const existing = await prisma.galleryPhoto.findFirst({
        where: { sha256, status: { not: "REMOVED" } },
        include: { uploadJobs: { orderBy: { startedAt: "desc" }, take: 1 } },
      });
      if (existing) {
        if (
          existing.status === "PROCESSING" &&
          (existing.uploadJobs[0]?.status === "FAILED" ||
            (existing.uploadJobs[0]?.status === "PROCESSING" &&
              Date.now() - existing.uploadJobs[0].startedAt.getTime() >
                15 * 60 * 1000))
        ) {
          await gallery.retryUpload(existing.id, admin);
          const retried = await prisma.galleryPhoto.findUnique({
            where: { id: existing.id },
            include: {
              uploadJobs: { orderBy: { startedAt: "desc" }, take: 1 },
            },
          });
          if (retried?.uploadJobs[0]?.status === "READY") counts.retried += 1;
          else counts.failed += 1;
        } else {
          counts.skipped += 1;
        }
        continue;
      }

      const source = item.data.sourceUrl;
      const photo = await gallery.uploadPhoto(
        buffer,
        asset.filename,
        {
          categoryId,
          altText: asset.altText,
          credit: legacyPhoto.credit || asset.credit || undefined,
          source: isWebUrl(source) ? source : undefined,
          tags: asset.tags,
        },
        admin,
      );
      if (photo.status === "READY") counts.uploaded += 1;
      else {
        counts.failed += 1;
        console.warn(
          `照片「${asset.filename}」未完成上传：${photo.latestJob?.error || "未知错误"}`,
        );
      }
    }
  }
  console.log(
    `图库迁移完成：上传 ${counts.uploaded}，重试成功 ${counts.retried}，已存在跳过 ${counts.skipped}，失败 ${counts.failed}，缺少原文件或授权 ${counts.missing}。`,
  );
  if (counts.failed || counts.missing) process.exitCode = 1;
}

function isWebUrl(value: string | undefined): value is string {
  if (!value) return false;
  try {
    return ["http:", "https:"].includes(new URL(value).protocol);
  } catch {
    return false;
  }
}

main()
  .catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
