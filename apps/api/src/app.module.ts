import { Module } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import { PrismaService } from "./prisma.service.js";
import { AuthService } from "./auth/auth.service.js";
import { AuthGuard, OptionalAuthGuard } from "./auth/auth.guard.js";
import { AuthController } from "./auth/auth.controller.js";
import { AdminController } from "./admin.controller.js";
import { PublicController } from "./public.controller.js";
import { HealthController } from "./health.controller.js";
import { AuditService } from "./audit.service.js";
import { RevalidationService } from "./revalidation.service.js";
import { MediaService } from "./media/media.service.js";
import { ContentService } from "./content/content.service.js";
import { MediaPublicController } from "./media.public.controller.js";
import { PhotoDepthService } from "./media/photo-depth.service.js";
import { GalleryService } from "./gallery/gallery.service.js";
import {
  GalleryImageHost,
  FreeimageHost,
} from "./gallery/gallery-image-host.js";
import { GalleryAdminController } from "./gallery/gallery-admin.controller.js";
import { AccountController } from "./auth/account.controller.js";
import { AccountService } from "./auth/account.service.js";
import { OwnerUsersController } from "./auth/owner-users.controller.js";
import { OwnerUsersService } from "./auth/owner-users.service.js";
import { CopyService } from "./copy/copy.service.js";
import { CopyAdminController } from "./copy/copy-admin.controller.js";

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: [".env", "../../.env"],
    }),
  ],
  controllers: [
    HealthController,
    PublicController,
    MediaPublicController,
    AuthController,
    AccountController,
    OwnerUsersController,
    AdminController,
    GalleryAdminController,
    CopyAdminController,
  ],
  providers: [
    PrismaService,
    AuthService,
    AccountService,
    OwnerUsersService,
    AuthGuard,
    OptionalAuthGuard,
    AuditService,
    RevalidationService,
    MediaService,
    PhotoDepthService,
    ContentService,
    GalleryService,
    CopyService,
    { provide: GalleryImageHost, useClass: FreeimageHost },
  ],
})
export class AppModule {}
