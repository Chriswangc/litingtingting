import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import {
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnModuleDestroy,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { PrismaService } from "../prisma.service.js";
import { createPhotoDepth } from "./photo-depth.js";

/**
 * A small durable queue: the media row is the job record, so work resumes
 * after an API restart without adding another infrastructure dependency.
 */
@Injectable()
export class PhotoDepthService
  implements OnApplicationBootstrap, OnModuleDestroy
{
  private readonly logger = new Logger(PhotoDepthService.name);
  private readonly pending = new Set<string>();
  private running = false;
  private stopped = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}

  async onApplicationBootstrap() {
    const pending = await this.prisma.mediaAsset.findMany({
      where: {
        status: "ACTIVE",
        rightsStatus: "AUTHORIZED",
        depthStatus: "PROCESSING",
      },
      select: { id: true },
      orderBy: { createdAt: "asc" },
    });
    pending.forEach(({ id }) => this.pending.add(id));
    void this.drain();
  }

  onModuleDestroy() {
    this.stopped = true;
    this.pending.clear();
  }

  enqueue(mediaId: string) {
    if (this.stopped) return;
    this.pending.add(mediaId);
    void this.drain();
  }

  private root() {
    return (
      this.config.get<string>("MEDIA_ROOT") || join(process.cwd(), "media")
    );
  }

  private async drain() {
    if (this.running || this.stopped) return;
    this.running = true;
    try {
      while (this.pending.size && !this.stopped) {
        const [mediaId] = this.pending;
        if (!mediaId) break;
        this.pending.delete(mediaId);
        try {
          await this.process(mediaId);
        } catch (error) {
          this.logger.error(
            `照片深度生成失败 ${mediaId}: ${error instanceof Error ? error.message : String(error)}`,
          );
        }
      }
    } finally {
      this.running = false;
    }
  }

  private async process(mediaId: string) {
    const asset = await this.prisma.mediaAsset.findUnique({
      where: { id: mediaId },
      include: {
        derivatives: { orderBy: { width: "desc" } },
      },
    });
    if (
      !asset ||
      asset.status !== "ACTIVE" ||
      asset.rightsStatus !== "AUTHORIZED"
    ) {
      return;
    }

    await this.prisma.mediaAsset.update({
      where: { id: asset.id },
      data: { depthStatus: "PROCESSING", depthError: null },
    });
    try {
      const source =
        asset.derivatives.find((item) => item.format === "webp") ??
        asset.derivatives.find((item) => item.format === "avif") ??
        asset.derivatives.find((item) => item.format === "jpeg");
      if (!source) throw new Error("没有可读取的公开图片变体");
      const depth = await createPhotoDepth(
        await readFile(join(this.root(), source.key)),
      );
      const key = `public/photo-depth/${asset.id}-${asset.sha256.slice(0, 12)}-v1.png`;
      const output = join(this.root(), key);
      await mkdir(dirname(output), { recursive: true });
      const temporary = `${output}.tmp`;
      await writeFile(temporary, depth.buffer);
      await rename(temporary, output);
      await this.prisma.$transaction([
        this.prisma.mediaDerivative.upsert({
          where: {
            assetId_format_width: {
              assetId: asset.id,
              format: "depth",
              width: depth.width,
            },
          },
          update: {
            key,
            mime: "image/png",
            size: depth.buffer.length,
          },
          create: {
            assetId: asset.id,
            format: "depth",
            width: depth.width,
            key,
            mime: "image/png",
            size: depth.buffer.length,
          },
        }),
        this.prisma.mediaAsset.update({
          where: { id: asset.id },
          data: {
            depthStatus: depth.status,
            depthStrength: depth.strength,
            depthCutoff: depth.cutoff,
            depthError: null,
          },
        }),
      ]);
    } catch (error) {
      await this.prisma.mediaAsset.update({
        where: { id: asset.id },
        data: {
          depthStatus: "FAILED",
          depthError:
            error instanceof Error
              ? error.message.slice(0, 500)
              : "深度生成失败",
        },
      });
      throw error;
    }
  }
}
