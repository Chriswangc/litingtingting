import type { ContentData, ContentType } from "@liting/contracts";

export type MediaView = {
  id: string;
  filename: string;
  width: number;
  height: number;
  rightsStatus: string;
  credit: string;
  caption: string | null;
  altText: string;
  derivatives: Array<{ format: string; width: number; mime: string; url: string }>;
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
