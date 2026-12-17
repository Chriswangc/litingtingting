import type {
  ContentData,
  ContentType,
  SupportCenterConfig,
} from "@liting/contracts";

export type MediaView = {
  id: string;
  filename: string;
  width: number;
  height: number;
  rightsStatus: string;
  credit: string;
  caption: string | null;
  altText: string;
  depthStatus?: "PROCESSING" | "READY" | "LIMITED" | "FAILED";
  depthStrength?: number | null;
  depthCutoff?: number | null;
  derivatives: Array<{
    format: string;
    width: number;
    mime: string;
    url: string;
  }>;
};

export type ContentItem = {
  id: string;
  type: ContentType;
  slug: string;
  title: string;
  updatedAt: string;
  data: ContentData;
  media: MediaView[];
};

export type PublicList<T extends ContentItem = ContentItem> = {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  facets: { years: number[]; types: string[]; tags: string[] };
};

export type SupportCenterData = SupportCenterConfig;

export type TimelineImage = {
  id: string;
  width: number;
  height: number;
  altText: string;
  credit: string;
  derivatives: Array<{
    format: string;
    width: number;
    mime: string;
    url: string;
  }>;
};

export type TimelineEvent = {
  id: string;
  anchor: string;
  date: string;
  year: number;
  dayOrder: number;
  category: "出道" | "舞台" | "升格" | "荣誉" | "作品" | "活动";
  title: string;
  summary: string;
  sourceUrl: string;
  sourceCheckedAt: string;
  media: TimelineImage | null;
};

export type TimelineChronology = {
  items: TimelineEvent[];
  years: Array<{
    year: number;
    anchor: string;
    firstEventAnchor: string;
    count: number;
  }>;
  range: { from: string; to: string } | null;
};

export type GalleryImageVariant = {
  width: number;
  height: number;
  mime: string;
  url: string;
};

export type GalleryPublicData = {
  total: number;
  categories: Array<{ id: string; name: string; count: number }>;
  items: Array<{
    id: string;
    categoryId: string;
    categoryName: string;
    width: number;
    height: number;
    altText: string;
    credit: string | null;
    source: string | null;
    depthUrl: string | null;
    depthStatus: "PROCESSING" | "READY" | "LIMITED" | "FAILED";
    depthStrength: number | null;
    depthCutoff: number | null;
    variants: GalleryImageVariant[];
  }>;
};

export type SiteData = {
  name: string;
  englishName: string;
  disclaimer: string;
  updatedAt: string;
  activeTopic: string | null;
  navigation: Array<{ label: string; href: string }>;
};

export type HomeData = {
  site: SiteData;
  profile: ContentItem | null;
  timeline: ContentItem[];
  stages: ContentItem[];
  gallery: ContentItem[];
  videos: ContentItem[];
  quotes: ContentItem[];
  support: ContentItem[];
  guides: ContentItem[];
  activeTopic: ContentItem | null;
};
