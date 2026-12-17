import type { ReactNode } from "react";
import { findMedia, mediaDepthUrl, mediaUrl } from "@/lib/media";
import type { ContentItem } from "@/lib/types";
import { CoverPhoto } from "./CoverPhoto";
import { LayeredPhoto } from "./LayeredPhoto";

export function MediaImage({
  item,
  mediaId,
  className,
  eager = false,
  layered = false,
  fallback = <span className="media-unavailable">这张照片暂时无法显示。</span>,
}: {
  item?: ContentItem | null;
  mediaId?: string | null;
  className?: string;
  eager?: boolean;
  layered?: boolean;
  fallback?: ReactNode;
}) {
  const media = item && findMedia(item, mediaId);
  if (media?.rightsStatus !== "AUTHORIZED") return fallback;
  const src = mediaUrl(media, ["webp", "avif", "jpeg"]);
  if (!src) return fallback;
  const depth = mediaDepthUrl(media);
  if (layered && depth) {
    return (
      <LayeredPhoto
        key={src}
        className={className}
        src={src}
        alt={media.altText}
        width={media.width}
        height={media.height}
        depthUrl={depth}
        depthStrength={media.depthStrength}
        depthCutoff={media.depthCutoff}
        depthStatus={media.depthStatus}
        loading={eager ? "eager" : "lazy"}
        fetchPriority={eager ? "high" : "auto"}
        decoding="async"
        fallback={fallback}
      />
    );
  }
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
