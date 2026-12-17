import type { ContentItem, MediaView } from "./types";

export function findMedia(
  item: Pick<ContentItem, "media">,
  id?: string | null,
): MediaView | undefined {
  if (!id) return undefined;
  return item.media.find((media) => media.id === id);
}

export function mediaUrl(
  media: MediaView | undefined,
  formats: string[] = ["avif", "webp", "jpeg"],
): string | undefined {
  if (!media) return undefined;
  for (const format of formats) {
    const variants = media.derivatives
      .filter((variant) => variant.format === format)
      .sort((a, b) => b.width - a.width);
    if (variants[0]) return variants[0].url;
  }
  return media.derivatives[0]?.url;
}

export function mediaDepthUrl(
  media: MediaView | undefined,
): string | undefined {
  return media?.derivatives.find((variant) => variant.format === "depth")?.url;
}
