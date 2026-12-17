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
import { QqAuthService } from "./auth/qq-auth.service.js";
import { AccessSessionService } from "./auth/access-session.service.js";
import { AccessController } from "./auth/access.controller.js";
import { AccessApprovalService } from "./auth/access-approval.service.js";
import { AccessApprovalController } from "./auth/access-approval.controller.js";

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
    AccessController,
    AccessApprovalController,
    AdminController,
    GalleryAdminController,
  ],
  providers: [
    PrismaService,
    AuthService,
    QqAuthService,
    AccessSessionService,
    AccessApprovalService,
    AuthGuard,
    OptionalAuthGuard,
    AuditService,
    RevalidationService,
    MediaService,
    PhotoDepthService,
    ContentService,
    GalleryService,
    { provide: GalleryImageHost, useClass: FreeimageHost },
  ],
})
export class AppModule {}
