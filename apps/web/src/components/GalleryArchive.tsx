"use client";

import { useState } from "react";
import { Modal } from "antd";
import type { ContentItem, MediaView } from "@/lib/types";

type Entry = { media?: MediaView; caption: string; credit: string; title: string };

export function GalleryArchive({ items }: { items: ContentItem[] }) {
  const entries = items.flatMap((item) => {
    const data = item.data as unknown as { items?: Array<{ mediaId: string; caption: string; credit: string }>; event?: string };
    return (data.items || []).map((entry) => ({
      media: item.media.find((media) => media.id === entry.mediaId),
      caption: entry.caption,
      credit: entry.credit,
      title: data.event || item.title,
    }));
  });
  const [active, setActive] = useState<number | null>(null);
  if (!entries.length) return null;
  const entry = active === null ? null : entries[active];
  return (
    <>
      <div className="gallery-grid">
        {entries.map((item, index) => {
          const image = item.media?.derivatives.filter((v) => v.format === "webp").sort((a, b) => a.width - b.width)[0] || item.media?.derivatives[0];
          return (
            <button key={`${item.caption}-${index}`} type="button" className={`gallery-tile gallery-tile--${(index % 5) + 1}`} onClick={() => setActive(index)}>
              {image ? <img src={image.url} alt={item.media?.altText || item.caption} loading="lazy" /> : <span className="image-placeholder">LU LU / {index + 1}</span>}
              <span>
                <strong>{item.caption}</strong>
                <small>{item.credit}</small>
              </span>
            </button>
          );
        })}
      </div>
      <Modal open={active !== null} onCancel={() => setActive(null)} footer={null} width="min(1080px, 94vw)" className="lightbox">
        {entry && (
          <figure>
            {entry.media ? <img src={entry.media.derivatives.filter((v) => v.format === "webp").sort((a, b) => b.width - a.width)[0]?.url} alt={entry.media.altText} /> : <LuluEmpty />}
            <figcaption>
              <strong>{entry.caption}</strong>
              <span>{entry.title} · 摄影/署名：{entry.credit}</span>
            </figcaption>
          </figure>
        )}
      </Modal>
    </>
  );
}

function LuluEmpty() {
  return <div className="lightbox-empty">素材待上传</div>;
}
