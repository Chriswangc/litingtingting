"use client";

import { useState } from "react";
import { Modal } from "antd";
import { CoverPhoto } from "./CoverPhoto";
import { mediaDepthUrl, mediaUrl } from "@/lib/media";
import type { ContentItem, MediaView } from "@/lib/types";
import { galleryMediaProxyPath } from "@/lib/gallery-media-proxy";
import { LayeredPhoto } from "./LayeredPhoto";

type Entry = {
  media?: MediaView;
  caption: string;
  credit: string;
  title: string;
};

export function GalleryArchive({ items }: { items: ContentItem[] }) {
  const entries = items.flatMap((item) => {
    const data = item.data as unknown as {
      items?: Array<{ mediaId: string; caption: string; credit: string }>;
      event?: string;
    };
    return (data.items || []).map((entry) => ({
      media: item.media.find(
        (media) =>
          media.id === entry.mediaId && media.rightsStatus === "AUTHORIZED",
      ),
      caption: entry.caption,
      credit: entry.credit,
      title: data.event || item.title,
    }));
  });
  const [active, setActive] = useState<number | null>(null);
  if (!entries.length) return null;
  const entry = active === null ? null : entries[active];
  const fullImage = mediaUrl(entry?.media, ["webp", "avif", "jpeg"]);
  const renderImage = galleryMediaProxyPath(fullImage);
  const depth = galleryMediaProxyPath(mediaDepthUrl(entry?.media));
  const unavailable = (
    <span className="media-unavailable">这张照片暂时无法显示。</span>
  );
  return (
    <>
      <div className="gallery-grid">
        {entries.map((item, index) => {
          const image =
            item.media?.derivatives
              .filter((v) => v.format === "webp")
              .sort((a, b) => a.width - b.width)[0] ||
            item.media?.derivatives[0];
          return (
            <button
              key={`${item.caption}-${index}`}
              type="button"
              className={`gallery-tile gallery-tile--${(index % 5) + 1}`}
              onClick={() => setActive(index)}
            >
              {image ? (
                <CoverPhoto
                  key={image.url}
                  src={image.url}
                  alt={item.media?.altText || item.caption}
                  loading="lazy"
                  fallback={unavailable}
                />
              ) : (
                unavailable
              )}
              <span>
                <strong>{item.caption}</strong>
                <small>{item.credit}</small>
              </span>
            </button>
          );
        })}
      </div>
      <Modal
        open={active !== null}
        onCancel={() => setActive(null)}
        footer={null}
        width="min(1080px, 94vw)"
        className="lightbox"
      >
        {entry && (
          <figure>
            {fullImage && renderImage ? (
              depth ? (
                <LayeredPhoto
                  key={fullImage}
                  src={renderImage}
                  alt={entry.media?.altText || entry.caption}
                  width={entry.media?.width || 1600}
                  height={entry.media?.height || 1000}
                  depthUrl={depth}
                  depthStrength={entry.media?.depthStrength}
                  depthCutoff={entry.media?.depthCutoff}
                  depthStatus={entry.media?.depthStatus}
                  depthMode="gallery"
                  fit="contain"
                  fallback={unavailable}
                />
              ) : (
                <CoverPhoto
                  key={fullImage}
                  src={fullImage}
                  alt={entry.media?.altText || entry.caption}
                  fallback={unavailable}
                />
              )
            ) : (
              unavailable
            )}
            <figcaption>
              <strong>{entry.caption}</strong>
              <span>
                {entry.title} · 摄影/署名：{entry.credit}
              </span>
            </figcaption>
          </figure>
        )}
      </Modal>
    </>
  );
}
