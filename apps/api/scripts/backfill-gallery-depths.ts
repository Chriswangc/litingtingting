import { join } from "node:path";
import type { ConfigService } from "@nestjs/config";
import { PrismaClient } from "@prisma/client";
import { AuditService } from "../src/audit.service.js";
import { FreeimageHost } from "../src/gallery/gallery-image-host.js";
import { GalleryService } from "../src/gallery/gallery.service.js";

const prisma = new PrismaClient();
const dryRun = process.argv.includes("--dry-run");

async function main() {
  if (!dryRun && !process.env.FREEIMAGE_API_KEY) {
    throw new Error("请先在 API 环境变量中设置 FREEIMAGE_API_KEY");
  }
  const photos = await prisma.galleryPhoto.findMany({
    where: {
      status: { in: ["READY", "HIDDEN"] },
      masterKey: { not: null },
      depthUrl: null,
      depthStatus: { in: ["PROCESSING", "FAILED"] },
    },
    select: { id: true, filename: true },
    orderBy: { createdAt: "asc" },
  });
  if (dryRun) {
    console.log(`待补生成深度图的照片：${photos.length} 张。`);
    return;
  }

  const config = {
    get: (key: string) =>
      key === "MEDIA_ROOT"
        ? process.env.MEDIA_ROOT || join(process.cwd(), "media")
        : process.env[key],
  } as ConfigService;
  const gallery = new GalleryService(
    prisma as never,
    config,
    new FreeimageHost(config),
    new AuditService(prisma as never),
  );
  let completed = 0;
  let failed = 0;
  for (const photo of photos) {
    try {
      await gallery.backfillDepth(photo.id);
      completed += 1;
      console.log(`已完成 ${photo.filename}`);
    } catch (error) {
      failed += 1;
      console.error(
        `未完成 ${photo.filename}: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }
  console.log(`深度图补生成：${completed} 张完成，${failed} 张保留原图展示。`);
  if (failed) process.exitCode = 1;
}

await main().finally(() => prisma.$disconnect());
