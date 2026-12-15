import { findMedia } from "@/lib/media";
import type { ContentItem } from "@/lib/types";

export function MediaImage({
  item,
  mediaId,
  className = "",
  eager = false,
}: {
  item: ContentItem;
  mediaId?: string | null;
  className?: string;
  eager?: boolean;
}) {
  const media = findMedia(item, mediaId);
  const candidate =
    media?.derivatives.filter((variant) => variant.format === "webp").sort((a, b) => b.width - a.width)[0] ||
    media?.derivatives[0];
  if (!candidate) {
    return <div className={`image-placeholder ${className}`} role="img" aria-label="星光黑胶唱片插画" />;
  }
  return (
    <img
      className={className}
      src={candidate.url}
      alt={media?.altText || ""}
      width={media?.width}
      height={media?.height}
      loading={eager ? "eager" : "lazy"}
      fetchPriority={eager ? "high" : "auto"}
      decoding="async"
    />
  );
}
