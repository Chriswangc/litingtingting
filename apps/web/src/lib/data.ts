import type { ContentData } from "@liting/contracts";
import type { ContentItem } from "./types";

export const asRecord = (data: ContentData) => data as unknown as Record<string, unknown>;
export const text = (value: unknown, fallback = "") => (typeof value === "string" ? value : fallback);
export const number = (value: unknown, fallback = 0) => (typeof value === "number" ? value : fallback);
export const list = (value: unknown) => (Array.isArray(value) ? value : []);
export const itemHref = (item: ContentItem) => {
  const base: Record<string, string> = { STAGE: "/stages", GALLERY: "/gallery", SUPPORT: "/support", TOPIC: "/topics" };
  return base[item.type] ? `${base[item.type]}/${item.slug}` : "/about";
};
export const formatDate = (value: string) => {
  const date = new Date(`${value}T00:00:00+08:00`);
  return new Intl.DateTimeFormat("zh-CN", { timeZone: "Asia/Shanghai", year: "numeric", month: "2-digit", day: "2-digit" }).format(date).replaceAll("/", ".");
};
