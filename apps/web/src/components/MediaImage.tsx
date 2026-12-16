import type { ReactNode } from "react";
import { findMedia, mediaUrl } from "@/lib/media";
import type { ContentItem } from "@/lib/types";
import { CoverPhoto } from "./CoverPhoto";

export function MediaImage({
  item,
  mediaId,
  className,
  eager = false,
  fallback = <span className="media-unavailable">这张照片暂时无法显示。</span>,
}: {
  item?: ContentItem | null;
  mediaId?: string | null;
  className?: string;
  eager?: boolean;
  fallback?: ReactNode;
}) {
  const media = item && findMedia(item, mediaId);
  if (media?.rightsStatus !== "AUTHORIZED") return fallback;
  const src = mediaUrl(media, ["webp", "avif", "jpeg"]);
  if (!src) return fallback;
  return (
    <CoverPhoto
      key={src}
      className={className}
      src={src}
      alt={media.altText}
      width={media.width}
      height={media.height}
      loading={eager ? "eager" : "lazy"}
      fetchPriority={eager ? "high" : "auto"}
      decoding="async"
      fallback={fallback}
    />
  );
}
