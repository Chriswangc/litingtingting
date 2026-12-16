import { memorialPath, memorialTitle } from "./memorial";

export const tracks = [
  { id: "top", title: "首页", path: "/" },
  { id: "profile", title: "人物档案", path: "/about" },
  { id: "timeline", title: "成长轨迹", path: "/timeline" },
  { id: "stage", title: "舞台直拍", path: "/stages" },
  { id: "gallery", title: "影像收藏", path: "/gallery" },
  { id: "videos", title: "切片瞬间", path: "/videos" },
  { id: "quotes", title: "她说", path: "/quotes" },
  { id: "guide", title: "入坑指南", path: "/guide" },
  { id: "support", title: "应援中心", path: "/support" },
  { id: "topic", title: memorialTitle, path: memorialPath },
] as const;

export const trackNumber = (index: number) => String(index).padStart(2, "0");

export function trackIndex(pathname: string, hash = "") {
  if (pathname.startsWith("/topics/")) return tracks.length - 1;
  const index = tracks.findIndex(({ id, path }) =>
    pathname === "/" ? id === hash.slice(1) : path === pathname || pathname.startsWith(path + "/"),
  );
  return Math.max(0, index);
}
