import { z } from "zod";

export const roles = ["ADMIN", "EDITOR"] as const;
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
    title: z.string().trim().min(2).max(120),
    kind: z.enum(["官方直拍", "官方切片", "粉丝二创"]),
    platform: z.literal("bilibili"),
    bvid: z.string().regex(/^BV[1-9A-HJ-NP-Za-km-z]{10}$/),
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
    kind: z.enum(["应援公告", "教程指引", "公开成果"]),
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
  password: z.string().min(12).max(200),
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

export const createUserSchema = z.object({
  email: z.string().trim().email().max(200),
  name: z.string().trim().min(1).max(80),
  role: roleSchema.exclude(["ADMIN"]).or(roleSchema),
  password: z.string().min(12).max(200),
});

export const settingSchema = z.object({
  value: z.record(z.string(), z.unknown()),
  isPublic: z.boolean().default(false),
});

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
