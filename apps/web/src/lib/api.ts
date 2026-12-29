import type {
  PublicList,
  ContentItem,
  HomeData,
  SiteData,
  SupportCenterData,
  TimelineChronology,
  GalleryPublicData,
} from "./types";
import { demoHome, demoSupportCenter } from "./demo";
import { readFileSync } from "node:fs";
import {
  defaultCopyValues,
  type CopyPageId,
  type CopyValues,
} from "@liting/contracts";

const API = process.env.API_INTERNAL_URL || "http://localhost:3001";
const snapshotPath = process.env.PUBLIC_CONTENT_SNAPSHOT;
let snapshot: Record<string, unknown> | null = null;

function snapshotValue(path: string) {
  if (!snapshotPath) return undefined;
  if (!snapshot) {
    snapshot = JSON.parse(readFileSync(snapshotPath, "utf8")) as Record<
      string,
      unknown
    >;
  }
  return snapshot[path];
}

async function get<T>(path: string, fallback?: T): Promise<T> {
  const frozen = snapshotValue(path);
  if (frozen !== undefined) return frozen as T;
  if (snapshotPath) {
    throw new Error(`公开发布快照缺少响应：${path}`);
  }
  try {
    const response = await fetch(`${API}/api/v1${path}`, {
      next: { revalidate: 600, tags: ["public-content"] },
      signal: AbortSignal.timeout(2500),
    });
    if (!response.ok) throw new Error(`API ${response.status}`);
    return (await response.json()) as T;
  } catch (error) {
    if (fallback !== undefined) return fallback;
    throw error;
  }
}

export const getSite = () => get<SiteData>("/public/site", demoHome.site);
export async function getCopyPage(page: CopyPageId): Promise<CopyValues> {
  const path = `/public/copy/${page}`;
  const frozen = snapshotValue(path);
  if (frozen !== undefined) return frozen as CopyValues;
  if (snapshotPath) throw new Error(`公开发布快照缺少响应：${path}`);

  let response: Response;
  try {
    response = await fetch(`${API}/api/v1${path}`, {
      next: { revalidate: 600, tags: ["public-content"] },
      signal: AbortSignal.timeout(2500),
    });
  } catch (error) {
    if (process.env.NEXT_PHASE === "phase-production-build") {
      return defaultCopyValues(page);
    }
    throw error;
  }
  // First deployment: the new Web can build before the API exposes copy routes.
  // Once the route exists, failures must keep the last successfully rendered
  // published page instead of regenerating it with the legacy defaults.
  if (response.status === 404) return defaultCopyValues(page);
  if (!response.ok) throw new Error(`API ${response.status}`);
  return (await response.json()) as CopyValues;
}
export const getHome = () => get<HomeData>("/public/home", demoHome);
export const getSupportCenter = () =>
  get<SupportCenterData>("/public/support-center", demoSupportCenter);
export async function getGalleryCollection(): Promise<GalleryPublicData> {
  try {
    const response = await fetch(`${API}/api/v1/public/photo-gallery`, {
      cache: "no-store",
      signal: AbortSignal.timeout(3500),
    });
    if (!response.ok) throw new Error(`Gallery API ${response.status}`);
    return (await response.json()) as GalleryPublicData;
  } catch {
    return { total: 0, categories: [], items: [] };
  }
}
export const getList = (type: string, query = "") =>
  get<PublicList>(`/public/${type}${query ? `?${query}` : ""}`, {
    items: [],
    total: 0,
    page: 1,
    pageSize: 12,
    facets: { years: [], types: [], tags: [] },
  });
export const getTimelineChronology = () =>
  get<TimelineChronology>("/public/timeline/chronology", {
    items: [],
    years: [],
    range: null,
  });
export const getItem = (type: string, slug: string) =>
  get<ContentItem>(`/public/${type}/${slug}`);
export const getSitemapEntries = () =>
  get<Array<{ path: string; updatedAt: string }>>("/public/sitemap", []);

export async function getAllContent(type: string) {
  const pageSize = 48;
  const query = (page: number) =>
    getList(
      type,
      new URLSearchParams({
        page: String(page),
        pageSize: String(pageSize),
      }).toString(),
    );
  const first = await query(1);
  const pageCount = Math.ceil(first.total / pageSize);
  const rest = await Promise.all(
    Array.from({ length: Math.max(0, pageCount - 1) }, (_, index) =>
      query(index + 2),
    ),
  );
  return [first, ...rest].flatMap((result) => result.items);
}

export async function getPublishedSlugs(type: string) {
  return (await getAllContent(type)).map((item) => item.slug);
}
