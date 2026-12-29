import { z } from "zod";

export * from "./copy.js";

export const roles = ["OWNER", "ADMIN", "EDITOR"] as const;
export const roleSchema = z.enum(roles);
export type Role = z.infer<typeof roleSchema>;

export const contentTypes = [
  "PROFILE",
  "TIMELINE",
  "STAGE",
  "GALLERY",
  "VIDEO",
  "QUOTE",
  "GUIDE",
  "SUPPORT",
  "TOPIC",
] as const;
export const contentTypeSchema = z.enum(contentTypes);
export type ContentType = z.infer<typeof contentTypeSchema>;

export const contentLabels: Record<ContentType, string> = {
  PROFILE: "人物档案",
  TIMELINE: "成长时间轴",
  STAGE: "舞台记录",
  GALLERY: "图库",
  VIDEO: "视频索引",
  QUOTE: "语录",
  GUIDE: "入坑指南",
  SUPPORT: "应援公告",
  TOPIC: "纪念专题",
};

export const mediaRightsSchema = z.enum(["AUTHORIZED", "PENDING", "REVOKED"]);
export type MediaRights = z.infer<typeof mediaRightsSchema>;

const mediaId = z.string().uuid().nullable().optional();
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "日期须为 YYYY-MM-DD");
const safeUrl = z.string().url().max(1000);
const tagList = z.array(z.string().trim().min(1).max(30)).max(20).default([]);
const bilibiliBvidPattern = /^BV[1-9A-HJ-NP-Za-km-z]{10}$/;
const publicWebUrl = safeUrl.refine((value) => {
  const protocol = new URL(value).protocol;
  return protocol === "https:" || protocol === "http:";
}, "只支持 HTTP 或 HTTPS 网页链接");

export const supportCenterPlatforms = [
  { value: "WEIBO", label: "微博" },
  { value: "BILIBILI", label: "哔哩哔哩" },
  { value: "DOUYIN", label: "抖音" },
  { value: "XIAOHONGSHU", label: "小红书" },
  { value: "WECHAT", label: "微信公众号" },
  { value: "QQ_GROUP", label: "QQ 群" },
  { value: "WEBSITE", label: "官方网站" },
  { value: "OTHER", label: "其他平台" },
] as const;
export const supportCenterPlatformSchema = z.enum(
  supportCenterPlatforms.map((platform) => platform.value) as [
    "WEIBO",
    "BILIBILI",
    "DOUYIN",
    "XIAOHONGSHU",
    "WECHAT",
    "QQ_GROUP",
    "WEBSITE",
    "OTHER",
  ],
);
export type SupportCenterPlatform = z.infer<typeof supportCenterPlatformSchema>;

export const supportCenterPlatformLabels = Object.fromEntries(
  supportCenterPlatforms.map((platform) => [platform.value, platform.label]),
) as Record<SupportCenterPlatform, string>;

export const supportCenterGroupIds = ["fanclub", "idol"] as const;
export const supportCenterGroupSchema = z.enum(supportCenterGroupIds);
export type SupportCenterGroupId = z.infer<typeof supportCenterGroupSchema>;

const supportCenterAccountSchema = z
  .object({
    id: z.string().uuid(),
    platform: supportCenterPlatformSchema,
    name: z.string().trim().min(1, "填写账号显示名").max(40),
    handle: z.string().trim().max(80).default(""),
    url: z
      .union([publicWebUrl, z.literal("")])
      .optional()
      .transform((value) => value || undefined),
    note: z.string().trim().max(140).default(""),
    isPrimary: z.boolean().default(false),
    checkedAt: isoDate,
    enabled: z.boolean().default(true),
  })
  .strict()
  .superRefine((account, context) => {
    if (account.platform === "QQ_GROUP") {
      if (!/^\d{5,15}$/.test(account.handle)) {
        context.addIssue({
          code: "custom",
          path: ["handle"],
          message: "QQ 群号须为 5 至 15 位数字",
        });
      }
      return;
    }
    if (!account.url) {
      context.addIssue({
        code: "custom",
        path: ["url"],
        message: "这个平台需要填写目标链接",
      });
    }
  })
  .transform((account) =>
    account.platform === "QQ_GROUP" ? { ...account, url: undefined } : account,
  );
export type SupportCenterAccount = z.infer<typeof supportCenterAccountSchema>;

const supportCenterGroupConfigSchema = z
  .object({
    id: supportCenterGroupSchema,
    title: z.string().trim().min(2).max(30),
    description: z.string().trim().min(8).max(120),
    accounts: z.array(supportCenterAccountSchema).max(24).default([]),
  })
  .strict()
  .superRefine((group, context) => {
    if (group.accounts.filter((account) => account.isPrimary).length > 1) {
      context.addIssue({
        code: "custom",
        path: ["accounts"],
        message: "每个分组最多只能设置一个一号链接",
      });
    }
  });

export const supportCenterSchema = z
  .object({
    version: z.literal(1),
    eyebrow: z.string().trim().min(2).max(30),
    title: z.string().trim().min(2).max(80),
    lead: z.string().trim().min(12).max(240),
    notice: z.string().trim().min(12).max(260),
    primaryActionLabel: z.string().trim().min(2).max(24),
    groups: z
      .array(supportCenterGroupConfigSchema)
      .length(2, "需要保留应援会和偶像两组入口")
      .superRefine((groups, context) => {
        const ids = new Set(groups.map((group) => group.id));
        if (!ids.has("fanclub") || !ids.has("idol")) {
          context.addIssue({
            code: "custom",
            message: "入口分组必须包含应援会和偶像",
          });
        }
      })
      .transform((groups) =>
        [...groups].sort(
          (a, b) =>
            supportCenterGroupIds.indexOf(a.id) -
            supportCenterGroupIds.indexOf(b.id),
        ),
      ),
  })
  .strict();
export type SupportCenterConfig = z.infer<typeof supportCenterSchema>;

export const defaultSupportCenterConfig: SupportCenterConfig = {
  version: 1,
  eyebrow: "应援中心",
  title: "应援中心与公开账号",
  lead: "先找到应援会与李婷的公开账号，再核对公告和活动。QQ 群号可直接复制，其他账号会打开对应平台主页。",
  notice:
    "请以已核对账号发布的原公告为准。本站不提供付款、报名、收款码或个人名单。",
  primaryActionLabel: "查看公开账号",
  groups: [
    {
      id: "fanclub",
      title: "应援会媒体矩阵",
      description: "应援会公开入口与一号关注点，参与前先核对群名和群号。",
      accounts: [
        {
          id: "00000000-0000-4000-8000-000000000101",
          platform: "QQ_GROUP",
          name: "李婷粉丝应援 QQ 群",
          handle: "961957039",
          url: undefined,
          note: "粉丝应援群 · 复制群号后可在 QQ 内搜索核对",
          isPrimary: true,
          checkedAt: "2026-12-19",
          enabled: true,
        },
      ],
    },
    {
      id: "idol",
      title: "李婷的媒体矩阵",
      description: "李婷官方与个人账号按平台整理，打开后请再次核对账号名。",
      accounts: [
        {
          id: "00000000-0000-4000-8000-000000000201",
          platform: "WEIBO",
          name: "李婷官方微博",
          handle: "微博 UID · 8247662344",
          url: "https://weibo.com/u/8247662344",
          note: "李婷官方账号",
          isPrimary: false,
          checkedAt: "2026-12-19",
          enabled: true,
        },
        {
          id: "00000000-0000-4000-8000-000000000202",
          platform: "WEIBO",
          name: "李婷个人微博",
          handle: "微博 UID · 9059307967",
          url: "https://weibo.com/u/9059307967",
          note: "李婷个人账号",
          isPrimary: false,
          checkedAt: "2026-12-19",
          enabled: true,
        },
        {
          id: "00000000-0000-4000-8000-000000000203",
          platform: "DOUYIN",
          name: "李婷抖音个人号",
          handle: "",
          url: "https://www.iesdouyin.com/share/user/MS4wLjABAAAA_BzsNYrUWcrl7WRzi4__0bXNWFyUAAmj0w5pi-NAnoo20xRdE1nwOfcBDdZGeb3X",
          note: "李婷个人抖音账号",
          isPrimary: false,
          checkedAt: "2026-12-19",
          enabled: true,
        },
        {
          id: "00000000-0000-4000-8000-000000000204",
          platform: "BILIBILI",
          name: "一只神秘的听听",
          handle: "B站空间 · 3690992429435530",
          url: "https://space.bilibili.com/3690992429435530",
          note: "李婷个人 B 站空间",
          isPrimary: false,
          checkedAt: "2026-12-19",
          enabled: true,
        },
      ],
    },
  ],
};

const legacyEmptySupportCenterConfig = {
  eyebrow: "应援中心",
  title: "应援中心与公开账号",
  lead: "先找到应援会与李婷的公开账号，再核对公告和活动。每个入口都列出平台、账号名与核对日期。",
  notice:
    "请以已核对账号发布的原公告为准。本站不提供付款、报名、收款码或个人名单。",
  primaryActionLabel: "查看公开账号",
  groups: [
    {
      id: "fanclub",
      title: "应援会媒体矩阵",
      description: "集中列出应援会公开账号与一号链接，参与前先核对账号名。",
    },
    {
      id: "idol",
      title: "李婷的媒体矩阵",
      description: "按平台整理李婷相关的公开账号与官方页面。",
    },
  ],
} as const;

export function normalizeStoredSupportCenterConfig(
  value: unknown,
): SupportCenterConfig | null {
  const result = supportCenterSchema.safeParse(value);
  if (!result.success) return null;
  const config = result.data;
  const isEmptyLegacyDefault =
    config.groups.every((group) => group.accounts.length === 0) &&
    config.eyebrow === legacyEmptySupportCenterConfig.eyebrow &&
    config.title === legacyEmptySupportCenterConfig.title &&
    config.lead === legacyEmptySupportCenterConfig.lead &&
    config.notice === legacyEmptySupportCenterConfig.notice &&
    config.primaryActionLabel ===
      legacyEmptySupportCenterConfig.primaryActionLabel &&
    config.groups.every(
      (group, index) =>
        group.title === legacyEmptySupportCenterConfig.groups[index]!.title &&
        group.description ===
          legacyEmptySupportCenterConfig.groups[index]!.description,
    );
  return isEmptyLegacyDefault ? defaultSupportCenterConfig : config;
}

export function normalizeBilibiliPlayerUrl(input: string) {
  const value = input.trim();
  if (!value) return null;

  let candidate = value;
  if (/^<iframe\b/i.test(value)) {
    const match = value.match(
      /^<iframe\b[^>]*?\s+src\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))[^>]*>/i,
    );
    candidate = match?.[1] ?? match?.[2] ?? match?.[3] ?? "";
  }
  candidate = candidate.replaceAll("&amp;", "&");
  if (!candidate) return null;

  let url: URL;
  try {
    url = new URL(
      candidate.startsWith("//") ? `https:${candidate}` : candidate,
    );
  } catch {
    return null;
  }
  if (
    !["http:", "https:"].includes(url.protocol) ||
    url.hostname !== "player.bilibili.com" ||
    url.port ||
    url.username ||
    url.password ||
    url.pathname !== "/player.html"
  ) {
    return null;
  }

  const source = url.searchParams;
  const bvid = source.get("bvid")?.trim() || "";
  const aid = source.get("aid")?.trim() || "";
  if (bvid && !bilibiliBvidPattern.test(bvid)) return null;
  if (aid && !/^\d+$/.test(aid)) return null;
  if (!bvid && !aid) return null;

  const params = new URLSearchParams();
  params.set("isOutside", "true");
  params.set("autoplay", "0");
  if (bvid) params.set("bvid", bvid);
  if (aid) params.set("aid", aid);
  for (const key of ["cid", "p", "page"] as const) {
    const parameter = source.get(key)?.trim();
    if (parameter && /^\d+$/.test(parameter)) params.set(key, parameter);
  }
  for (const key of [
    "danmaku",
    "high_quality",
    "as_wide",
    "muted",
    "poster",
  ] as const) {
    const parameter = source.get(key)?.trim();
    if (parameter === "0" || parameter === "1") params.set(key, parameter);
  }
  return `https://player.bilibili.com/player.html?${params.toString()}`;
}

export function bilibiliPlaybackUrl(
  input: string,
  options: { muted?: boolean } = {},
) {
  const normalized = normalizeBilibiliPlayerUrl(input);
  if (!normalized) return null;
  const url = new URL(normalized);
  url.searchParams.set("autoplay", "1");
  url.searchParams.set("muted", options.muted === false ? "0" : "1");
  url.searchParams.set("high_quality", "1");
  url.searchParams.set("danmaku", "0");
  url.searchParams.set("poster", "0");
  return url.toString();
}

const bilibiliPlayerUrl = z
  .string()
  .trim()
  .max(2500)
  .transform((value, context) => {
    const normalized = normalizeBilibiliPlayerUrl(value);
    if (!normalized) {
      context.addIssue({
        code: "custom",
        message:
          "请粘贴哔哩哔哩 player.bilibili.com 的 iframe 代码或播放器地址",
      });
      return z.NEVER;
    }
    return normalized;
  });

const sourceFields = {
  sourceUrl: safeUrl,
  sourceCheckedAt: isoDate,
  sourceNote: z.string().trim().max(500).optional(),
};

const profileSchema = z
  .object({
    nameZh: z.string().trim().min(1).max(40),
    nameEn: z.string().trim().min(1).max(80),
    nickname: z.string().trim().min(1).max(40),
    birthDate: isoDate,
    birthplace: z.string().trim().max(80),
    zodiac: z.string().trim().max(20),
    heightCm: z.number().int().min(100).max(220),
    specialties: z.array(z.string().trim().min(1).max(30)).min(1).max(10),
    interests: z.array(z.string().trim().min(1).max(30)).max(15),
    debutDate: isoDate,
    promotedDate: isoDate,
    intro: z.string().trim().min(20).max(1200),
    heroMediaId: mediaId,
    portraitMediaId: mediaId,
    tags: tagList,
    ...sourceFields,
  })
  .strict();

const timelineSchema = z
  .object({
    date: isoDate,
    year: z.number().int().min(2000).max(2100),
    dayOrder: z.number().int().min(-999).max(999).default(0),
    category: z.enum(["出道", "舞台", "升格", "荣誉", "作品", "活动"]),
    title: z.string().trim().min(2).max(100),
    summary: z.string().trim().min(10).max(800),
    mediaId,
    tags: tagList,
    ...sourceFields,
  })
  .strict();

const stageSchema = z
  .object({
    date: isoDate,
    year: z.number().int().min(2000).max(2100),
    production: z.string().trim().min(1).max(80),
    title: z.string().trim().min(1).max(100),
    venue: z.string().trim().max(100).optional(),
    songs: z.array(z.string().trim().min(1).max(80)).max(30).default([]),
    unit: z.string().trim().max(80).optional(),
    summary: z.string().trim().min(10).max(1500),
    appearance: z.enum(["出演", "首演", "特邀", "其他"]).default("出演"),
    coverMediaId: mediaId,
    mediaIds: z.array(z.string().uuid()).max(30).default([]),
    videoIds: z.array(z.string().uuid()).max(20).default([]),
    clips: z
      .array(
        z
          .object({
            title: z.string().trim().min(1).max(120),
            playerUrl: bilibiliPlayerUrl,
            credit: z.string().trim().max(120).optional(),
            note: z.string().trim().max(500).optional(),
            sourceUrl: safeUrl.optional(),
          })
          .strict(),
      )
      .max(20)
      .default([]),
    tags: tagList,
    ...sourceFields,
  })
  .strict();

const gallerySchema = z
  .object({
    date: isoDate,
    year: z.number().int().min(2000).max(2100),
    event: z.string().trim().min(1).max(100),
    category: z.enum(["公演返图", "外务活动", "生日节日", "应援存档", "饭绘创作"]),
    summary: z.string().trim().min(10).max(800),
    coverMediaId: mediaId,
    items: z
      .array(
        z
          .object({
            mediaId: z.string().uuid(),
            caption: z.string().trim().min(1).max(160),
            credit: z.string().trim().min(1).max(120),
          })
          .strict(),
      )
      .min(1)
      .max(80),
    tags: tagList,
    ...sourceFields,
  })
  .strict();

export const videoSchema = z
  .object({
    date: isoDate,
    year: z.number().int().min(2000).max(2100),
    month: z
      .string()
      .regex(/^\d{4}-(0[1-9]|1[0-2])$/, "月份须为 YYYY-MM")
      .optional(),
    title: z.string().trim().min(2).max(120),
    kind: z.enum(["直播回放", "直播切片", "官方直拍", "官方切片", "粉丝二创"]),
    platform: z.literal("bilibili"),
    bvid: z.string().regex(/^BV[1-9A-HJ-NP-Za-km-z]{10}$/),
    playerUrl: bilibiliPlayerUrl.optional(),
    sourceUrl: safeUrl,
    song: z.string().trim().max(80).optional(),
    production: z.string().trim().max(100).optional(),
    creator: z.string().trim().max(100).optional(),
    summary: z.string().trim().max(800).optional(),
    tags: tagList,
    sourceCheckedAt: isoDate,
    sourceNote: z.string().trim().max(500).optional(),
  })
  .strict();

const quoteSchema = z
  .object({
    date: isoDate,
    year: z.number().int().min(2000).max(2100),
    text: z.string().trim().min(4).max(500),
    context: z.string().trim().min(2).max(100),
    tags: tagList,
    ...sourceFields,
  })
  .strict();

const guideSchema = z
  .object({
    order: z.number().int().min(0).max(999),
    eyebrow: z.string().trim().max(40).default("入坑指南"),
    title: z.string().trim().min(2).max(120),
    summary: z.string().trim().min(10).max(1000),
    steps: z.array(z.object({ title: z.string().max(80), body: z.string().min(5).max(800) }).strict()).min(1).max(20),
    links: z.array(z.object({ label: z.string().max(80), url: safeUrl }).strict()).max(20).default([]),
    tags: tagList,
    ...sourceFields,
  })
  .strict();

// Deliberately excludes fundraising, donations, registration lists and payment fields.
export const supportSchema = z
  .object({
    date: isoDate,
    year: z.number().int().min(2000).max(2100),
    kind: z.enum(["应援公告", "活动公告", "教程指引", "公开成果"]),
    state: z.enum(["进行中", "已归档"]),
    title: z.string().trim().min(2).max(120),
    summary: z.string().trim().min(10).max(1200),
    guide: z.string().trim().max(3000).optional(),
    publicOutcome: z.string().trim().max(2000).optional(),
    deadline: isoDate.nullable().optional(),
    coverMediaId: mediaId,
    tags: tagList,
    ...sourceFields,
  })
  .strict();

const topicSchema = z
  .object({
    kind: z.enum(["生日", "出道纪念", "升格纪念", "其他纪念"]),
    date: isoDate,
    year: z.number().int().min(2000).max(2100),
    headline: z.string().trim().min(2).max(120),
    intro: z.string().trim().min(20).max(1800),
    milestone: z.array(z.object({ date: isoDate, title: z.string().max(100), text: z.string().max(500) }).strict()).max(30),
    mediaIds: z.array(z.string().uuid()).max(30).default([]),
    tags: tagList,
    ...sourceFields,
  })
  .strict();

export const contentDataSchemas = {
  PROFILE: profileSchema,
  TIMELINE: timelineSchema,
  STAGE: stageSchema,
  GALLERY: gallerySchema,
  VIDEO: videoSchema,
  QUOTE: quoteSchema,
  GUIDE: guideSchema,
  SUPPORT: supportSchema,
  TOPIC: topicSchema,
} as const;

export type ContentDataMap = {
  [K in ContentType]: z.infer<(typeof contentDataSchemas)[K]>;
};
export type ContentData = ContentDataMap[ContentType];

export function parseContentData<T extends ContentType>(type: T, value: unknown): ContentDataMap[T] {
  return contentDataSchemas[type].parse(value) as ContentDataMap[T];
}

export const loginSchema = z.object({
  email: z.string().trim().email().max(200),
  password: z.string().min(1).max(200),
});

export const createRevisionSchema = z.object({
  data: z.record(z.string(), z.unknown()),
  note: z.string().trim().max(300).optional(),
});

export const updateEntrySchema = z.object({
  title: z.string().trim().min(1).max(160),
  slug: z.string().trim().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(100),
});

export const publishSchema = z.object({
  revisionId: z.string().uuid(),
  note: z.string().trim().max(300).optional(),
});

export const mediaMetadataSchema = z.object({
  rightsStatus: mediaRightsSchema,
  rightsHolder: z.string().trim().min(1).max(160),
  rightsScope: z.string().trim().min(5).max(500),
  rightsEvidence: z.string().trim().min(1).max(500),
  credit: z.string().trim().min(1).max(160),
  caption: z.string().trim().max(300).optional(),
  altText: z.string().trim().min(2).max(240),
  tags: tagList,
});

const galleryTags = z.array(z.string().trim().min(1).max(30)).max(12).default([]);
const gallerySource = z
  .string()
  .trim()
  .url()
  .max(500)
  .refine((value) => ["http:", "https:"].includes(new URL(value).protocol));

export const galleryCategoryCreateSchema = z.object({
  name: z.string().trim().min(1, "请填写分类名称").max(24),
});

export const galleryCategoryUpdateSchema = z.object({
  name: z.string().trim().min(1, "请填写分类名称").max(24),
  active: z.boolean(),
});

export const galleryReorderSchema = z.object({
  ids: z.array(z.string().uuid()).min(1).max(1000),
});

export const galleryPhotoReorderSchema = z.object({
  categoryId: z.string().uuid(),
  ids: z.array(z.string().uuid()).min(1).max(5000),
});

export const galleryPhotoUploadSchema = z.object({
  categoryId: z.string().uuid(),
  altText: z.string().trim().min(2, "请填写替代文本").max(240),
  credit: z.string().trim().max(160).optional(),
  source: gallerySource.optional(),
  tags: galleryTags,
});

export const galleryPhotoUpdateSchema = z.object({
  categoryId: z.string().uuid(),
  altText: z.string().trim().min(2, "请填写替代文本").max(240),
  credit: z.string().trim().max(160).optional(),
  source: gallerySource.optional(),
  tags: galleryTags,
});

export const galleryPhotoVisibilitySchema = z.object({
  visible: z.boolean(),
});

export const updateAdminUserSchema = z
  .object({
    active: z.boolean().optional(),
    role: z.enum(["ADMIN", "EDITOR"]).optional(),
    email: z.string().trim().email().max(200).transform((value) => value.toLowerCase()).optional(),
    name: z.string().trim().min(1, "请填写姓名").max(80, "姓名不能超过 80 个字符").optional(),
    currentPassword: z.string().min(1, "修改登录邮箱需要验证当前密码").max(200).optional(),
  })
  .strict()
  .refine(
    (value) => Object.values(value).some((entry) => entry !== undefined),
    "没有可更新的内容",
  )
  .refine((value) => !value.email || Boolean(value.currentPassword), {
    path: ["currentPassword"],
    message: "修改登录邮箱需要验证当前密码",
  });

export const createUserSchema = z
  .object({
    email: z.string().trim().email().max(200).transform((value) => value.toLowerCase()),
    name: z.string().trim().min(1, "请填写姓名").max(80, "姓名不能超过 80 个字符"),
    role: z.enum(["ADMIN", "EDITOR"]),
    temporaryPassword: z.string().min(12, "临时密码至少 12 位").max(200),
  })
  .strict();

export const resetUserPasswordSchema = z
  .object({
    temporaryPassword: z.string().min(12, "临时密码至少 12 位").max(200),
  })
  .strict();

export const updateOwnProfileSchema = z
  .object({
    name: z.string().trim().min(1, "请填写姓名").max(80, "姓名不能超过 80 个字符"),
  })
  .strict();

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, "请输入当前密码").max(200),
    newPassword: z.string().min(12, "新密码至少 12 位").max(200),
  })
  .strict()
  .refine((value) => value.currentPassword !== value.newPassword, {
    path: ["newPassword"],
    message: "新密码不能与当前密码相同",
  });

export const settingSchema = z.object({
  value: z.record(z.string(), z.unknown()),
  isPublic: z.boolean().default(false),
});

export const stageSourceConfigSchema = z
  .object({
    kind: z.enum(["season", "series", "collection", "supplemental"]),
    mid: z.number().int().positive(),
    id: z.number().int().positive().optional(),
    name: z.string().trim().min(1).max(100),
    production: z.string().trim().min(1).max(100),
    pageUrl: safeUrl,
    bvids: z.array(z.string().regex(bilibiliBvidPattern)).max(100).optional(),
    tag: z.string().trim().max(30).optional(),
    enabled: z.boolean().default(true),
  })
  .strict()
  .superRefine((source, context) => {
    if (source.kind === "supplemental" && !source.bvids?.length) {
      context.addIssue({
        code: "custom",
        path: ["bvids"],
        message: "补充来源至少需要一个 BV 号",
      });
    }
    if (source.kind !== "supplemental" && !source.id) {
      context.addIssue({
        code: "custom",
        path: ["id"],
        message: "合集、系列或专题来源必须填写 id",
      });
    }
  });

export const videoSourceConfigSchema = z
  .object({
    kind: z.enum(["collection", "series"]),
    mid: z.number().int().positive(),
    id: z.number().int().positive(),
    name: z.string().trim().min(1).max(100),
    month: z
      .string()
      .regex(/^\d{4}-(0[1-9]|1[0-2])$/, "月份须为 YYYY-MM")
      .optional(),
    enabled: z.boolean().default(true),
  })
  .strict();

export const bilibiliSourcesSchema = z
  .object({
    stages: z.array(stageSourceConfigSchema).max(100),
    videos: z.array(videoSourceConfigSchema).max(100),
  })
  .strict();

export type StageSourceConfig = z.infer<typeof stageSourceConfigSchema>;
export type VideoSourceConfig = z.infer<typeof videoSourceConfigSchema>;
export type BilibiliSourcesSetting = z.infer<typeof bilibiliSourcesSchema>;

export type PublicContentItem = {
  id: string;
  type: ContentType;
  slug: string;
  title: string;
  updatedAt: string;
  data: ContentData;
};

export type PublicListResponse = {
  items: PublicContentItem[];
  total: number;
  page: number;
  pageSize: number;
  facets: {
    years: number[];
    types: string[];
    tags: string[];
  };
};

export type SitePublic = {
  name: string;
  englishName: string;
  disclaimer: string;
  updatedAt: string;
  activeTopic: string | null;
  navigation: Array<{ label: string; href: string }>;
};
