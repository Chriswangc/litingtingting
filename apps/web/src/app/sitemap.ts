import { memorialPath } from "@/lib/memorial";
import type { MetadataRoute } from "next";
import { getSitemapEntries } from "@/lib/api";

export const revalidate = 600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";
  const staticPaths = [
    "",
    memorialPath,
    "/about",
    "/timeline",
    "/stages",
    "/gallery",
    "/videos",
    "/quotes",
    "/guide",
    "/support",
  ];
  const dynamic = await getSitemapEntries();
  return [
    ...staticPaths.map((path) => ({
      url: `${base}${path || "/"}`,
      lastModified: new Date(),
      changeFrequency: "weekly" as const,
      priority: path ? 0.7 : 1,
    })),
    ...dynamic.map((entry) => ({
      url: `${base}${entry.path}`,
      lastModified: new Date(entry.updatedAt),
      changeFrequency: "monthly" as const,
      priority: 0.6,
    })),
  ];
}
