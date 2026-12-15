import type { PublicList, ContentItem, HomeData, SiteData } from "./types";
import { demoHome } from "./demo";

const API = process.env.API_INTERNAL_URL || "http://localhost:3001";

async function get<T>(path: string, fallback?: T): Promise<T> {
  try {
    const response = await fetch(`${API}/api/v1${path}`, {
      next: { revalidate: 60, tags: ["public-content"] },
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
export const getHome = () => get<HomeData>("/public/home", demoHome);
export const getList = (type: string, query = "") =>
  get<PublicList>(`/public/${type}${query ? `?${query}` : ""}`, { items: [], total: 0, page: 1, pageSize: 12, facets: { years: [], types: [], tags: [] } });
export const getItem = (type: string, slug: string) => get<ContentItem>(`/public/${type}/${slug}`);
export const getSitemapEntries = () => get<Array<{ path: string; updatedAt: string }>>("/public/sitemap", []);
