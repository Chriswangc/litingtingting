import { createHash, randomUUID } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { Injectable, NotFoundException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import type { MediaRights, Role } from "@liting/contracts";
import sharp from "sharp";
import { PrismaService } from "../prisma.service.js";
import { AuditService } from "../audit.service.js";
import type { AuthUser } from "../auth/auth.types.js";
import { PhotoDepthService } from "./photo-depth.service.js";

const ALLOWED_INPUT = new Set(["jpeg", "png", "webp", "avif"]);
const FORMATS = [
  { format: "avif", extension: "avif", mime: "image/avif" },
  { format: "webp", extension: "webp", mime: "image/webp" },
  { format: "jpeg", extension: "jpg", mime: "image/jpeg" },
] as const;

export type MediaUploadMetadata = {
  rightsStatus: MediaRights;
  rightsHolder: string;
  rightsScope: string;
  rightsEvidence: string;
  credit: string;
  caption?: string;
  altText: string;
  tags: string[];
};

@Injectable()
export class MediaService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    private readonly audit: AuditService,
    private readonly photoDepth: PhotoDepthService,
  ) {}

  private root() {
    return (
      this.config.get<string>("MEDIA_ROOT") || join(process.cwd(), "media")
    );
  }

  async upload(
    buffer: Buffer,
    filename: string,
    metadata: MediaUploadMetadata,
    actor: AuthUser,
    ip?: string,
  ) {
    if (!buffer.length || buffer.length > 20 * 1024 * 1024)
      throw new Error("图片大小必须在 20 MB 以内");
    let source;
    try {
      source = sharp(buffer, {
        failOn: "error",
        limitInputPixels: 80_000_000,
      }).rotate();
      const info = await sharp(buffer, { failOn: "error" }).metadata();
      if (
        !info.format ||
        !ALLOWED_INPUT.has(info.format) ||
        (info.pages || 1) > 1
      ) {
        throw new Error("仅支持静态 JPEG、PNG、WebP 或 AVIF 图片");
      }
    } catch (error) {
      throw new Error(
        error instanceof Error
          ? `无法解码图片：${error.message}`
          : "无法解码图片",
      );
    }

    const id = randomUUID();
    const safeName =
      filename.replace(/[\u0000-\u001f\u007f/\\]/g, "_").slice(0, 180) ||
      "image";
    const originalKey = `private/${id}.original`;
    await mkdir(join(this.root(), "private"), { recursive: true });
    await writeFile(join(this.root(), originalKey), buffer, { flag: "wx" });

    const normalized = source.clone();
    const rendered = await normalized
      .png()
      .toBuffer({ resolveWithObject: true });
    const width = rendered.info.width;
    const height = rendered.info.height;
    const variants: Array<{
      format: string;
      width: number;
      key: string;
      mime: string;
      size: number;
    }> = [];

    const largestWidth = width <= 1600 ? width : 1600;
    const outputWidths: number[] = [...new Set([480, 960, largestWidth])]
      .filter((target) => target <= width)
      .sort((a, b) => a - b);

    for (const format of FORMATS) {
      for (const targetWidth of outputWidths) {
        const key = `public/${id}/${format.format}-${targetWidth}.${format.extension}`;
        const output = join(this.root(), key);
        await mkdir(dirname(output), { recursive: true });
        let pipeline = sharp(buffer, { failOn: "error" }).rotate().resize({
          width: targetWidth,
          withoutEnlargement: true,
        });
        if (format.format === "avif")
          pipeline = pipeline.avif({ quality: 52, effort: 4 });
        if (format.format === "webp")
          pipeline = pipeline.webp({ quality: 82, effort: 4 });
        if (format.format === "jpeg")
          pipeline = pipeline.jpeg({ quality: 86, mozjpeg: true });
        const outputBuffer = await pipeline.toBuffer();
        await writeFile(output, outputBuffer);
        variants.push({
          format: format.format,
          width: targetWidth,
          key,
          mime: format.mime,
          size: outputBuffer.length,
        });
      }
    }

    const asset = await this.prisma.mediaAsset.create({
      data: {
        id,
        originalKey,
        filename: safeName,
        mime: `image/${await (await sharp(buffer).metadata()).format}`,
        size: buffer.length,
        width,
        height,
        sha256: createHash("sha256").update(buffer).digest("hex"),
        rightsStatus: metadata.rightsStatus,
        rightsHolder: metadata.rightsHolder,
        rightsScope: metadata.rightsScope,
        rightsEvidence: metadata.rightsEvidence,
        credit: metadata.credit,
        caption: metadata.caption,
        altText: metadata.altText,
        tags: metadata.tags,
        createdById: actor.id,
        derivatives: { create: variants },
      },
      include: { derivatives: true },
    });
    await this.audit.write(
      actor,
      "media.upload",
      "MediaAsset",
      id,
      { filename: safeName, rights: metadata.rightsStatus },
      ip,
    );
    if (metadata.rightsStatus === "AUTHORIZED") this.photoDepth.enqueue(id);
    return this.present(asset);
  }

  async list() {
    const assets = await this.prisma.mediaAsset.findMany({
      where: { status: "ACTIVE" },
      include: { derivatives: true, createdBy: { select: { name: true } } },
      orderBy: { createdAt: "desc" },
    });
    return assets.map((asset) => ({
      ...this.present(asset),
      createdBy: asset.createdBy.name,
    }));
  }

  async original(id: string) {
    const asset = await this.prisma.mediaAsset.findUnique({ where: { id } });
    if (!asset || asset.status === "ARCHIVED")
      throw new NotFoundException("素材不存在");
    return {
      buffer: await readFile(join(this.root(), asset.originalKey)),
      mime: asset.mime,
      filename: asset.filename,
    };
  }

  async archive(id: string, actor: AuthUser, ip?: string) {
    const asset = await this.prisma.mediaAsset.findUnique({ where: { id } });
    if (!asset) throw new NotFoundException("素材不存在");
    const entries = await this.prisma.contentEntry.findMany({
      where: { publishedRevisionId: { not: null } },
    });
    const revisionIds = entries
      .map((entry) => entry.publishedRevisionId!)
      .filter(Boolean);
    const revisions = await this.prisma.contentRevision.findMany({
      where: { id: { in: revisionIds } },
    });
    if (
      revisions.some((revision) => JSON.stringify(revision.data).includes(id))
    ) {
      throw new Error("素材正在被已发布内容引用，请先下线相关内容");
    }
    await this.prisma.mediaAsset.update({
      where: { id },
      data: { status: "ARCHIVED", archivedAt: new Date() },
    });
    await this.audit.write(
      actor,
      "media.archive",
      "MediaAsset",
      id,
      undefined,
      ip,
    );
    return { ok: true };
  }

  async assertPublishable(ids: string[]) {
    if (!ids.length) return;
    const assets = await this.prisma.mediaAsset.findMany({
      where: { id: { in: ids } },
    });
    if (assets.length !== new Set(ids).size)
      throw new Error("内容引用了不存在的媒体素材");
    const invalid = assets.find(
      (asset) =>
        asset.status !== "ACTIVE" || asset.rightsStatus !== "AUTHORIZED",
    );
    if (invalid)
      throw new Error(
        `素材「${invalid.filename}」未确认授权或已归档，不能发布`,
      );
  }

  async publicByIds(ids: string[]) {
    if (!ids.length) return [];
    const assets = await this.prisma.mediaAsset.findMany({
      where: { id: { in: ids }, status: "ACTIVE", rightsStatus: "AUTHORIZED" },
      include: {
        derivatives: { orderBy: [{ format: "asc" }, { width: "asc" }] },
      },
    });
    return assets.map((asset) => this.present(asset));
  }

  present(asset: {
    id: string;
    filename: string;
    width: number;
    height: number;
    rightsStatus: MediaRights;
    rightsHolder: string;
    credit: string;
    caption: string | null;
    altText: string;
    tags: string[];
    depthStatus: "PROCESSING" | "READY" | "LIMITED" | "FAILED";
    depthStrength: number | null;
    depthCutoff: number | null;
    createdAt: Date;
    derivatives: Array<{
      format: string;
      width: number;
      key: string;
      mime: string;
    }>;
  }) {
    const publicUrl = this.config.get<string>("PUBLIC_MEDIA_URL") || "/media";
    return {
      id: asset.id,
      filename: asset.filename,
      width: asset.width,
      height: asset.height,
      rightsStatus: asset.rightsStatus,
      rightsHolder: asset.rightsHolder,
      credit: asset.credit,
      caption: asset.caption,
      altText: asset.altText,
      tags: asset.tags,
      depthStatus: asset.depthStatus,
      depthStrength: asset.depthStrength,
      depthCutoff: asset.depthCutoff,
      createdAt: asset.createdAt.toISOString(),
      derivatives: asset.derivatives.map((variant) => ({
        format: variant.format,
        width: variant.width,
        mime: variant.mime,
        url: `${publicUrl}/${variant.key.replace(/^public\//, "")}`,
      })),
    };
  }
}
