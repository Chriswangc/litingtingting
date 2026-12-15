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

@Module({
  imports: [ConfigModule.forRoot({ isGlobal: true, envFilePath: [".env", "../../.env"] })],
  controllers: [HealthController, PublicController, MediaPublicController, AuthController, AdminController],
  providers: [
    PrismaService,
    AuthService,
    AuthGuard,
    OptionalAuthGuard,
    AuditService,
    RevalidationService,
    MediaService,
    ContentService,
  ],
})
export class AppModule {}
