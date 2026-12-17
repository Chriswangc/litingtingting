import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Put,
  Req,
  UseGuards,
} from "@nestjs/common";
import type { FastifyRequest } from "fastify";
import {
  galleryCategoryCreateSchema,
  galleryCategoryUpdateSchema,
  galleryPhotoReorderSchema,
  galleryPhotoUpdateSchema,
  galleryPhotoUploadSchema,
  galleryPhotoVisibilitySchema,
  galleryReorderSchema,
} from "@liting/contracts";
import { AuthGuard } from "../auth/auth.guard.js";
import { CurrentUser } from "../auth/auth.decorators.js";
import type { AuthUser } from "../auth/auth.types.js";
import { parseInput } from "../common/http.js";
import { GalleryService } from "./gallery.service.js";

@Controller("api/v1/admin/gallery")
@UseGuards(AuthGuard)
export class GalleryAdminController {
  constructor(private readonly gallery: GalleryService) {}

  @Get()
  list() {
    return this.gallery.adminGallery();
  }

  @Post("categories")
  createCategory(
    @Body() body: unknown,
    @CurrentUser() user: AuthUser,
    @Req() request: FastifyRequest,
  ) {
    return this.gallery.createCategory(
      parseInput(galleryCategoryCreateSchema, body),
      user,
      request.ip,
    );
  }

  @Put("categories/reorder")
  reorderCategories(
    @Body() body: unknown,
    @CurrentUser() user: AuthUser,
    @Req() request: FastifyRequest,
  ) {
    return this.gallery.reorderCategories(
      parseInput(galleryReorderSchema, body),
      user,
      request.ip,
    );
  }

  @Put("categories/:id")
  updateCategory(
    @Param("id") id: string,
    @Body() body: unknown,
    @CurrentUser() user: AuthUser,
    @Req() request: FastifyRequest,
  ) {
    return this.gallery.updateCategory(
      id,
      parseInput(galleryCategoryUpdateSchema, body),
      user,
      request.ip,
    );
  }

  @Delete("categories/:id")
  deleteCategory(
    @Param("id") id: string,
    @CurrentUser() user: AuthUser,
    @Req() request: FastifyRequest,
  ) {
    return this.gallery.deleteCategory(id, user, request.ip);
  }

  @Post("photos")
  async uploadPhoto(
    @Req() request: FastifyRequest,
    @CurrentUser() user: AuthUser,
  ) {
    const file = await (
      request as FastifyRequest & { file: () => Promise<any> }
    ).file();
    if (!file) throw new Error("请选择一张图片");
    const fields = file.fields as Record<string, { value?: unknown }>;
    const raw = fields?.metadata?.value;
    if (typeof raw !== "string") throw new Error("缺少照片信息");
    let metadataInput: unknown;
    try {
      metadataInput = JSON.parse(raw);
    } catch {
      throw new Error("照片信息格式不正确");
    }
    const input = parseInput(galleryPhotoUploadSchema, metadataInput);
    return this.gallery.uploadPhoto(
      await file.toBuffer(),
      file.filename,
      input,
      user,
      request.ip,
    );
  }

  @Put("photos/reorder")
  reorderPhotos(
    @Body() body: unknown,
    @CurrentUser() user: AuthUser,
    @Req() request: FastifyRequest,
  ) {
    return this.gallery.reorderPhotos(
      parseInput(galleryPhotoReorderSchema, body),
      user,
      request.ip,
    );
  }

  @Post("photos/:id/retry")
  retry(
    @Param("id") id: string,
    @CurrentUser() user: AuthUser,
    @Req() request: FastifyRequest,
  ) {
    return this.gallery.retryUpload(id, user, request.ip);
  }

  @Put("photos/:id/visibility")
  visibility(
    @Param("id") id: string,
    @Body() body: unknown,
    @CurrentUser() user: AuthUser,
    @Req() request: FastifyRequest,
  ) {
    return this.gallery.setPhotoVisibility(
      id,
      parseInput(galleryPhotoVisibilitySchema, body),
      user,
      request.ip,
    );
  }

  @Put("photos/:id")
  updatePhoto(
    @Param("id") id: string,
    @Body() body: unknown,
    @CurrentUser() user: AuthUser,
    @Req() request: FastifyRequest,
  ) {
    return this.gallery.updatePhoto(
      id,
      parseInput(galleryPhotoUpdateSchema, body),
      user,
      request.ip,
    );
  }

  @Delete("photos/:id")
  removePhoto(
    @Param("id") id: string,
    @CurrentUser() user: AuthUser,
    @Req() request: FastifyRequest,
  ) {
    return this.gallery.removePhoto(id, user, request.ip);
  }
}
