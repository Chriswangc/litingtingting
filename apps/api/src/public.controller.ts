import { Controller, Get, NotFoundException, Param, Req } from "@nestjs/common";
import type { FastifyRequest } from "fastify";
import { PrismaService } from "./prisma.service.js";
import { ContentService } from "./content/content.service.js";
import { defaultSupportCenterConfig, normalizeStoredSupportCenterConfig, type ContentType } from "@liting/contracts";
import { GalleryService } from "./gallery/gallery.service.js";
import { CopyService } from "./copy/copy.service.js";

const DEFAULT_SITE = {
  name: "李婷个人站 ｜ LI TING",
  englishName: "LI TING / STAGE FILE",
  disclaimer: "本站为粉丝整理的非官方个人站，信息以 SNH48 官方发布为准。",
  updatedAt: "2026-12-16",
  activeTopic: null as string | null,
  navigation: [
    { label: "人物", href: "/about" },
    { label: "时间轴", href: "/timeline" },
    { label: "舞台", href: "/stages" },
    { label: "图库", href: "/gallery" },
    { label: "视频", href: "/videos" },
    { label: "她说", href: "/quotes" },
    { label: "入坑", href: "/guide" },
    { label: "应援", href: "/support" },
  ],
};

@Controller("api/v1/public")
export class PublicController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly content: ContentService,
    private readonly gallery: GalleryService,
    private readonly copy: CopyService,
  ) {}

  @Get("copy/:page")
  copyPage(@Param("page") page: string) {
    return this.copy.publicValues(page);
  }

  @Get("site")
  async site() {
    const settings = await this.prisma.siteSetting.findMany({ where: { isPublic: true } });
    const values = Object.fromEntries(settings.map((setting) => [setting.key, setting.value]));
    const activeSetting = values.activeTopic;
    const activeTopic =
      typeof activeSetting === "string"
        ? activeSetting
        : activeSetting && typeof activeSetting === "object" && "activeTopic" in activeSetting
          ? String((activeSetting as { activeTopic?: unknown }).activeTopic || "")
          : null;
    return { ...DEFAULT_SITE, ...(values.site as object | undefined), activeTopic };
  }

  @Get("home")
  async home() {
    const url = new URL("http://local/?pageSize=3");
    const [profile, timeline, stages, gallery, videos, quotes, support, guide, topics, site] = await Promise.all([
      this.content.publicList("PROFILE", url),
      this.content.publicList("TIMELINE", url),
      this.content.publicList("STAGE", url),
      this.content.publicList("GALLERY", new URL("http://local/?pageSize=6")),
      this.content.publicList("VIDEO", url),
      this.content.publicList("QUOTE", url),
      this.content.publicList("SUPPORT", url),
      this.content.publicList("GUIDE", url),
      this.content.publicList("TOPIC", url),
      this.site(),
    ]);
    const kindOf = (item: (typeof topics.items)[number] | null) => item ? (item.data as unknown as { kind?: string }).kind : undefined;
    const activeTopic =
      topics.items.find((item) => item?.slug === site.activeTopic) ||
      topics.items.find((item) => kindOf(item) === "升格纪念") ||
      topics.items[0] ||
      null;
    return { site, profile: profile.items[0] || null, timeline: timeline.items, stages: stages.items, gallery: gallery.items, videos: videos.items, quotes: quotes.items, support: support.items, guides: guide.items, activeTopic };
  }

  @Get("sitemap")
  sitemap() {
    return this.content.publicSitemap();
  }

  @Get("timeline/chronology")
  timelineChronology() {
    return this.content.publicTimelineChronology();
  }

  @Get("support-center")
  async supportCenter() {
    const setting = await this.prisma.siteSetting.findUnique({ where: { key: "supportCenter" } });
    if (!setting?.isPublic) return defaultSupportCenterConfig;
    const config = normalizeStoredSupportCenterConfig(setting.value);
    if (!config) return defaultSupportCenterConfig;
    return {
      ...config,
      groups: config.groups.map((group) => ({
        ...group,
        accounts: group.accounts.filter((account) => account.enabled),
      })),
    };
  }

  @Get("photo-gallery")
  galleryCollection() {
    return this.gallery.publicGallery();
  }

  @Get(":type/:slug")
  async detail(@Param("type") type: string, @Param("slug") slug: string) {
    const mapped = this.content.parseType(type);
    return this.content.publicDetail(mapped, slug);
  }

  @Get(":type")
  async list(@Param("type") type: string, @Req() request: FastifyRequest) {
    const mapped: ContentType = this.content.parseType(type);
    if (!["PROFILE", "TIMELINE", "STAGE", "GALLERY", "VIDEO", "QUOTE", "GUIDE", "SUPPORT", "TOPIC"].includes(mapped)) {
      throw new NotFoundException("栏目不存在");
    }
    return this.content.publicList(mapped, new URL(request.url, "http://local"));
  }
}
