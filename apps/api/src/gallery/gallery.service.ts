import { createHash, randomUUID } from "node:crypto";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import type {
  galleryCategoryCreateSchema,
  galleryCategoryUpdateSchema,
  galleryPhotoReorderSchema,
  galleryPhotoUpdateSchema,
  galleryPhotoUploadSchema,
  galleryPhotoVisibilitySchema,
  galleryReorderSchema,
} from "@liting/contracts";
import type { z } from "zod";
import { AuditService } from "../audit.service.js";
import type { AuthUser } from "../auth/auth.types.js";
import { PrismaService } from "../prisma.service.js";
import { GalleryImageHost } from "./gallery-image-host.js";
import {
  MAX_GALLERY_IMAGE_BYTES,
  missingGalleryWidths,
  prepareGalleryMaster,
  renderGalleryVariant,
  requiredGalleryWidths,
} from "./gallery-image.js";
import { createPhotoDepth } from "../media/photo-depth.js";

type CategoryInput = z.infer<typeof galleryCategoryCreateSchema>;
type CategoryUpdate = z.infer<typeof galleryCategoryUpdateSchema>;
type ReorderInput = z.infer<typeof galleryReorderSchema>;
type PhotoReorderInput = z.infer<typeof galleryPhotoReorderSchema>;
type PhotoUpload = z.infer<typeof galleryPhotoUploadSchema>;
type PhotoUpdate = z.infer<typeof galleryPhotoUpdateSchema>;
type PhotoVisibility = z.infer<typeof galleryPhotoVisibilitySchema>;

const PHOTO_INCLUDE = {
  category: { select: { id: true, name: true, active: true } },
  variants: {
    orderBy: [{ width: "asc" as const }, { format: "asc" as const }],
  },
  uploadJobs: { orderBy: { startedAt: "desc" as const }, take: 1 },
};

@Injectable()
export class GalleryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    private readonly host: GalleryImageHost,
    private readonly audit: AuditService,
  ) {}

  private mediaRoot() {
    return (
      this.config.get<string>("MEDIA_ROOT") || join(process.cwd(), "media")
    );
  }

  private masterPath(key: string) {
    if (!/^gallery-private\/[0-9a-f-]+\.master\.webp$/i.test(key)) {
      throw new Error("影像母版路径无效");
    }
    return join(this.mediaRoot(), key);
  }

  async publicGallery() {
    const categories = await this.prisma.galleryCategory.findMany({
      where: { active: true },
      orderBy: [{ position: "asc" }, { createdAt: "asc" }],
    });
    const photos = await this.prisma.galleryPhoto.findMany({
      where: {
        status: "READY",
        category: { is: { active: true } },
      },
      include: {
        category: { select: { id: true, name: true } },
        variants: { orderBy: { width: "asc" } },
      },
      orderBy: [
        { category: { position: "asc" } },
        { position: "asc" },
        { createdAt: "asc" },
      ],
    });
    const visibleCategories = categories.filter((category) =>
      photos.some((photo) => photo.categoryId === category.id),
    );
    return {
      total: photos.length,
      categories: visibleCategories.map((category) => ({
        id: category.id,
        name: category.name,
        count: photos.filter((photo) => photo.categoryId === category.id)
          .length,
      })),
      items: photos.map((photo) => ({
        id: photo.id,
        categoryId: photo.categoryId!,
        categoryName: photo.category!.name,
        width: photo.width,
        height: photo.height,
        altText: photo.altText,
        credit: photo.credit,
        source: photo.source,
        variants: photo.variants.map((variant) => ({
          width: variant.width,
          height: variant.height,
          mime: variant.mime,
          url: variant.url,
        })),
        depthUrl: photo.depthUrl,
        depthStatus: photo.depthStatus,
        depthStrength: photo.depthStrength,
        depthCutoff: photo.depthCutoff,
      })),
    };
  }

  async adminGallery() {
    const [categories, photos] = await Promise.all([
      this.prisma.galleryCategory.findMany({
        orderBy: [{ position: "asc" }, { createdAt: "asc" }],
        include: { _count: { select: { photos: true } } },
      }),
      this.prisma.galleryPhoto.findMany({
        where: { status: { not: "REMOVED" } },
        include: PHOTO_INCLUDE,
        orderBy: [{ position: "asc" }, { createdAt: "asc" }],
      }),
    ]);
    return {
      categories,
      photos: photos.map((photo) => this.presentAdminPhoto(photo)),
    };
  }

  async createCategory(input: CategoryInput, actor: AuthUser, ip?: string) {
    await this.assertCategoryNameAvailable(input.name);
    const last = await this.prisma.galleryCategory.findFirst({
      orderBy: { position: "desc" },
      select: { position: true },
    });
    const category = await this.prisma.galleryCategory.create({
      data: { name: input.name, position: (last?.position ?? -1) + 1 },
    });
    await this.audit.write(
      actor,
      "gallery.category.create",
      "GalleryCategory",
      category.id,
      {
        name: category.name,
      },
      ip,
    );
    return category;
  }

  async updateCategory(
    id: string,
    input: CategoryUpdate,
    actor: AuthUser,
    ip?: string,
  ) {
    const current = await this.categoryOrThrow(id);
    if (current.name !== input.name)
      await this.assertCategoryNameAvailable(input.name, id);
    const category = await this.prisma.galleryCategory.update({
      where: { id },
      data: { name: input.name, active: input.active },
    });
    await this.audit.write(
      actor,
      "gallery.category.update",
      "GalleryCategory",
      id,
      {
        name: category.name,
        active: category.active,
      },
      ip,
    );
    return category;
  }

  async deleteCategory(id: string, actor: AuthUser, ip?: string) {
    await this.categoryOrThrow(id);
    const count = await this.prisma.galleryPhoto.count({
      where: { categoryId: id, status: { not: "REMOVED" } },
    });
    if (count)
      throw new ConflictException("分类中还有照片，请先移动或移除照片");
    await this.prisma.galleryCategory.delete({ where: { id } });
    await this.audit.write(
      actor,
      "gallery.category.delete",
      "GalleryCategory",
      id,
      undefined,
      ip,
    );
    return { ok: true as const };
  }

  async reorderCategories(input: ReorderInput, actor: AuthUser, ip?: string) {
    const current = await this.prisma.galleryCategory.findMany({
      select: { id: true },
    });
    this.assertExactOrder(
      current.map((item) => item.id),
      input.ids,
      "分类",
    );
    await this.prisma.$transaction(
      input.ids.map((id, position) =>
        this.prisma.galleryCategory.update({
          where: { id },
          data: { position },
        }),
      ),
    );
    await this.audit.write(
      actor,
      "gallery.category.reorder",
      "GalleryCategory",
      null,
      {
        count: input.ids.length,
      },
      ip,
    );
    return { ok: true as const };
  }

  async uploadPhoto(
    buffer: Buffer,
    filename: string,
    input: PhotoUpload,
    actor: AuthUser,
    ip?: string,
  ) {
    if (buffer.length > MAX_GALLERY_IMAGE_BYTES)
      throw new BadRequestException("图片大小必须在 20 MB 以内");
    const category = await this.categoryOrThrow(input.categoryId);
    if (!category.active) throw new BadRequestException("请先启用所选分类");

    let master;
    try {
      master = await prepareGalleryMaster(buffer);
    } catch (error) {
      throw new BadRequestException(
        error instanceof Error ? error.message : "无法解码图片",
      );
    }

    const id = randomUUID();
    const masterKey = `gallery-private/${id}.master.webp`;
    const masterPath = this.masterPath(masterKey);
    await mkdir(join(this.mediaRoot(), "gallery-private"), { recursive: true });
    await writeFile(masterPath, master.buffer, { flag: "wx" });
    const safeName =
      filename.replace(/[\u0000-\u001f\u007f/\\]/g, "_").slice(0, 180) ||
      "image.webp";
    const widths = requiredGalleryWidths(master.width);

    let photoId: string;
    try {
      const created = await this.prisma.$transaction(async (tx) => {
        const last = await tx.galleryPhoto.findFirst({
          where: { categoryId: input.categoryId, status: { not: "REMOVED" } },
          orderBy: { position: "desc" },
          select: { position: true },
        });
        const photo = await tx.galleryPhoto.create({
          data: {
            id,
            categoryId: input.categoryId,
            position: (last?.position ?? -1) + 1,
            status: "PROCESSING",
            filename: safeName,
            masterKey,
            masterMime: "image/webp",
            width: master.width,
            height: master.height,
            sha256: createHash("sha256").update(master.buffer).digest("hex"),
            altText: input.altText,
            credit: this.optional(input.credit),
            source: this.optional(input.source),
            tags: input.tags,
            createdById: actor.id,
          },
        });
        await tx.galleryUploadJob.create({
          data: {
            photoId: photo.id,
            createdById: actor.id,
            total: widths.length,
          },
        });
        return photo;
      });
      photoId = created.id;
    } catch (error) {
      await rm(masterPath, { force: true }).catch(() => undefined);
      throw error;
    }

    await this.audit.write(
      actor,
      "gallery.photo.upload",
      "GalleryPhoto",
      photoId,
      {
        filename: safeName,
        categoryId: input.categoryId,
      },
      ip,
    );
    await this.deliver(photoId, actor);
    return this.adminPhoto(photoId);
  }

  async retryUpload(id: string, actor: AuthUser, ip?: string) {
    const photo = await this.photoOrThrow(id);
    if (photo.status === "REMOVED")
      throw new ConflictException("照片已永久移除，不能再上传");
    if (!photo.masterKey)
      throw new ConflictException("本地母版已移除，无法重新上传");
    const activeJob = photo.uploadJobs[0];
    if (
      activeJob?.status === "PROCESSING" &&
      Date.now() - activeJob.startedAt.getTime() < 15 * 60 * 1000
    ) {
      throw new ConflictException("这张照片正在上传，请稍后刷新状态");
    }
    const missing = missingGalleryWidths(
      photo.width,
      photo.variants.map((variant) => variant.width),
    );
    if (!missing.length) throw new ConflictException("所有公开尺寸都已上传");
    const job = await this.prisma.galleryUploadJob.create({
      data: {
        photoId: id,
        createdById: actor.id,
        total: missing.length,
        completed: 0,
      },
    });
    await this.deliver(id, actor, job.id);
    await this.audit.write(
      actor,
      "gallery.photo.retry",
      "GalleryPhoto",
      id,
      {
        missing: missing.length,
      },
      ip,
    );
    return this.adminPhoto(id);
  }

  async backfillDepth(id: string) {
    const photo = await this.photoOrThrow(id);
    if (photo.depthUrl) return;
    if (!photo.masterKey) {
      throw new ConflictException("本地母版已移除，无法生成照片深度");
    }
    await this.createDepth(
      photo.id,
      await readFile(this.masterPath(photo.masterKey)),
    );
  }

  async updatePhoto(
    id: string,
    input: PhotoUpdate,
    actor: AuthUser,
    ip?: string,
  ) {
    const current = await this.photoOrThrow(id);
    if (current.status === "REMOVED")
      throw new ConflictException("已永久移除的照片不能编辑");
    const category = await this.categoryOrThrow(input.categoryId);
    if (current.status === "READY" && !category.active) {
      throw new BadRequestException("公开照片只能移到已启用的分类");
    }
    const changedCategory = current.categoryId !== input.categoryId;
    const photo = await this.prisma.$transaction(async (tx) => {
      let position = current.position;
      if (changedCategory) {
        const last = await tx.galleryPhoto.findFirst({
          where: { categoryId: input.categoryId, status: { not: "REMOVED" } },
          orderBy: { position: "desc" },
          select: { position: true },
        });
        position = (last?.position ?? -1) + 1;
      }
      return tx.galleryPhoto.update({
        where: { id },
        data: {
          categoryId: input.categoryId,
          position,
          altText: input.altText,
          credit: this.optional(input.credit),
          source: this.optional(input.source),
          tags: input.tags,
        },
      });
    });
    await this.audit.write(
      actor,
      "gallery.photo.update",
      "GalleryPhoto",
      id,
      {
        categoryId: photo.categoryId,
        visibility: photo.status,
      },
      ip,
    );
    return this.presentAdminPhoto(await this.adminPhotoRecord(id));
  }

  async setPhotoVisibility(
    id: string,
    input: PhotoVisibility,
    actor: AuthUser,
    ip?: string,
  ) {
    const photo = await this.photoOrThrow(id);
    if (photo.status === "REMOVED")
      throw new ConflictException("照片已永久移除");
    if (input.visible) {
      if (photo.status === "PROCESSING")
        throw new ConflictException("照片还没有完成图床上传");
      if (!photo.categoryId || !photo.category?.active)
        throw new ConflictException("请先启用照片所在分类");
      if (
        missingGalleryWidths(
          photo.width,
          photo.variants.map((variant) => variant.width),
        ).length
      ) {
        throw new ConflictException("照片还有公开尺寸未上传");
      }
    }
    await this.prisma.galleryPhoto.update({
      where: { id },
      data: input.visible
        ? { status: "READY", hiddenAt: null }
        : { status: "HIDDEN", hiddenAt: new Date() },
    });
    await this.audit.write(
      actor,
      "gallery.photo.visibility",
      "GalleryPhoto",
      id,
      input,
      ip,
    );
    return this.presentAdminPhoto(await this.adminPhotoRecord(id));
  }

  async reorderPhotos(input: PhotoReorderInput, actor: AuthUser, ip?: string) {
    await this.categoryOrThrow(input.categoryId);
    const current = await this.prisma.galleryPhoto.findMany({
      where: { categoryId: input.categoryId, status: { not: "REMOVED" } },
      select: { id: true },
    });
    this.assertExactOrder(
      current.map((item) => item.id),
      input.ids,
      "照片",
    );
    await this.prisma.$transaction(
      input.ids.map((id, position) =>
        this.prisma.galleryPhoto.update({
          where: { id },
          data: { position, categoryId: input.categoryId },
        }),
      ),
    );
    await this.audit.write(
      actor,
      "gallery.photo.reorder",
      "GalleryPhoto",
      null,
      {
        categoryId: input.categoryId,
        count: input.ids.length,
      },
      ip,
    );
    return { ok: true as const };
  }

  async removePhoto(id: string, actor: AuthUser, ip?: string) {
    const current = await this.photoOrThrow(id);
    if (current.status === "REMOVED") return { ok: true as const };
    await this.prisma.galleryPhoto.update({
      where: { id },
      data: {
        status: "REMOVED",
        categoryId: null,
        masterKey: null,
        filename: "removed",
        altText: "已移除影像",
        credit: null,
        source: null,
        tags: [],
        removedAt: new Date(),
      },
    });
    if (current.masterKey)
      await rm(this.masterPath(current.masterKey), { force: true }).catch(
        () => undefined,
      );
    await this.audit.write(
      actor,
      "gallery.photo.remove",
      "GalleryPhoto",
      id,
      {
        providerCopiesRetained: true,
      },
      ip,
    );
    return {
      ok: true as const,
      message: "站内记录已移除；图床上的副本仍可能继续存在。",
    };
  }

  private async deliver(
    photoId: string,
    actor: AuthUser,
    existingJobId?: string,
  ) {
    const photo = await this.photoOrThrow(photoId);
    const jobId =
      existingJobId ||
      photo.uploadJobs[0]?.id ||
      (
        await this.prisma.galleryUploadJob.create({
          data: {
            photoId,
            createdById: actor.id,
            total: requiredGalleryWidths(photo.width).length,
          },
        })
      ).id;

    try {
      const master = await readFile(this.masterPath(photo.masterKey!));
      const widths = requiredGalleryWidths(photo.width);
      const existing = new Set(photo.variants.map((variant) => variant.width));
      let completed = 0;
      for (const width of widths) {
        if (existing.has(width)) continue;
        const variant = await renderGalleryVariant(master, width);
        const uploaded = await this.host.upload({
          buffer: variant.buffer,
          filename: `${photo.id}-${width}.webp`,
          mime: variant.mime,
        });
        await this.prisma.galleryImageVariant.create({
          data: {
            photoId,
            width: variant.width,
            height: variant.height,
            format: variant.format,
            mime: variant.mime,
            bytes: variant.buffer.length,
            provider: "FREEIMAGE",
            providerId: uploaded.providerId,
            url: uploaded.url,
          },
        });
        completed += 1;
        await this.prisma.galleryUploadJob.update({
          where: { id: jobId },
          data: { completed },
        });
      }
      if (!photo.depthUrl) await this.createDepth(photoId, master);
      const latest = await this.photoOrThrow(photoId);
      await this.prisma.$transaction([
        this.prisma.galleryUploadJob.update({
          where: { id: jobId },
          data: {
            status: "READY",
            completed,
            completedAt: new Date(),
            error: null,
          },
        }),
        this.prisma.galleryPhoto.update({
          where: { id: photoId },
          data: latest.status === "PROCESSING" ? { status: "READY" } : {},
        }),
      ]);
    } catch (error) {
      const message = error instanceof Error ? error.message : "图床上传失败";
      await this.prisma.galleryUploadJob.update({
        where: { id: jobId },
        data: {
          status: "FAILED",
          error: message.slice(0, 500),
          completedAt: new Date(),
        },
      });
    }
  }

  private async createDepth(photoId: string, master: Buffer) {
    try {
      const depth = await createPhotoDepth(master);
      const uploaded = await this.host.upload({
        buffer: depth.buffer,
        filename: `${photoId}.depth.png`,
        mime: "image/png",
      });
      await this.prisma.galleryPhoto.update({
        where: { id: photoId },
        data: {
          depthStatus: depth.status,
          depthUrl: uploaded.url,
          depthStrength: depth.strength,
          depthCutoff: depth.cutoff,
          depthError: null,
        },
      });
    } catch (error) {
      await this.prisma.galleryPhoto.update({
        where: { id: photoId },
        data: {
          depthStatus: "FAILED",
          depthError:
            error instanceof Error
              ? error.message.slice(0, 500)
              : "深度生成失败",
        },
      });
    }
  }

  private async adminPhoto(id: string) {
    return this.presentAdminPhoto(await this.adminPhotoRecord(id));
  }

  private adminPhotoRecord(id: string) {
    return this.prisma.galleryPhoto.findUniqueOrThrow({
      where: { id },
      include: PHOTO_INCLUDE,
    });
  }

  private presentAdminPhoto(photo: any) {
    return {
      id: photo.id,
      categoryId: photo.categoryId,
      categoryName: photo.category?.name || null,
      position: photo.position,
      status: photo.status,
      filename: photo.filename,
      width: photo.width,
      height: photo.height,
      altText: photo.altText,
      credit: photo.credit,
      source: photo.source,
      tags: photo.tags,
      depthStatus: photo.depthStatus,
      depthUrl: photo.depthUrl,
      depthStrength: photo.depthStrength,
      depthCutoff: photo.depthCutoff,
      depthError: photo.depthError,
      hasMaster: Boolean(photo.masterKey),
      variants: photo.variants,
      latestJob: photo.uploadJobs[0] || null,
      createdAt: photo.createdAt.toISOString(),
      updatedAt: photo.updatedAt.toISOString(),
    };
  }

  private async categoryOrThrow(id: string) {
    const category = await this.prisma.galleryCategory.findUnique({
      where: { id },
    });
    if (!category) throw new NotFoundException("分类不存在");
    return category;
  }

  private async photoOrThrow(id: string) {
    const photo = await this.prisma.galleryPhoto.findUnique({
      where: { id },
      include: PHOTO_INCLUDE,
    });
    if (!photo) throw new NotFoundException("照片不存在");
    return photo;
  }

  private async assertCategoryNameAvailable(name: string, exceptId?: string) {
    const existing = await this.prisma.galleryCategory.findFirst({
      where: {
        name: { equals: name, mode: "insensitive" },
        ...(exceptId ? { id: { not: exceptId } } : {}),
      },
      select: { id: true },
    });
    if (existing) throw new ConflictException("已有同名分类");
  }

  private assertExactOrder(current: string[], desired: string[], noun: string) {
    if (
      current.length !== desired.length ||
      new Set(desired).size !== desired.length ||
      current.some((id) => !desired.includes(id))
    ) {
      throw new ConflictException(`${noun}列表已经变化，请刷新后再排序`);
    }
  }

  private optional(value?: string) {
    return value?.trim() || null;
  }
}
