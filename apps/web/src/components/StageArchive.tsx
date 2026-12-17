"use client";

import Link from "@/components/AlbumLink";
import { CoverPhoto } from "@/components/CoverPhoto";
import { LocalFilterBar } from "@/components/LocalFilterBar";
import { Portrait } from "@/components/Portrait";
import { mediaUrl } from "@/lib/media";
import type { MediaView } from "@/lib/types";
import { useState } from "react";

export type StageArchiveEntry = {
  id: string;
  slug: string;
  title: string;
  date: string;
  production: string;
  summary: string;
  appearance: string;
  tags: string[];
  clipCount: number;
  media: MediaView[];
};

const pageSize = 48;

export function StageArchive({ items }: { items: StageArchiveEntry[] }) {
  const [filters, setFilters] = useState<Record<string, string>>({});
  const [page, setPage] = useState(1);
  const years = [
    ...new Set(items.map((item) => item.date.slice(0, 4)).filter(Boolean)),
  ].sort((left, right) => right.localeCompare(left));
  const kinds = [
    ...new Set(items.map((item) => item.appearance).filter(Boolean)),
  ].sort((left, right) => left.localeCompare(right, "zh-CN"));
  const filtered = items.filter(
    (item) =>
      (!filters.year || item.date.startsWith(filters.year)) &&
      (!filters.kind || item.appearance === filters.kind),
  );
  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const visible = filtered.slice(
    (safePage - 1) * pageSize,
    safePage * pageSize,
  );

  return (
    <>
      <LocalFilterBar
        filters={[
          {
            key: "year",
            label: "年份",
            options: years.map((value) => ({ label: value, value })),
          },
          {
            key: "kind",
            label: "类型",
            options: kinds.map((value) => ({ label: value, value })),
          },
        ]}
        values={filters}
        onChange={(next) => {
          setFilters(next);
          setPage(1);
        }}
      />
      <div className="stage-list">
        {visible.map((entry, index) => (
          <Link
            href={`/stages/${entry.slug}`}
            className="stage-row"
            key={entry.id}
          >
            <div
              className={`stage-row-art ${index % 2 ? "tone-lemon" : "tone-sky"}`}
            >
              <StageMedia entry={entry} />
              <span>{String(index + 1).padStart(2, "0")}</span>
            </div>
            <div className="stage-row-copy">
              <p>
                <time>{entry.date.replaceAll("-", ".")}</time>
                <em>{entry.appearance}</em>
              </p>
              <h2 title={entry.title}>{entry.title}</h2>
              <strong>{entry.production}</strong>
              <p>{entry.summary}</p>
              <div className="tag-row">
                {entry.clipCount > 0 && <span>直拍 {entry.clipCount}</span>}
                {entry.tags.slice(0, 3).map((tag) => (
                  <span key={tag}>{tag}</span>
                ))}
                {entry.tags.length > 3 && (
                  <span aria-label={`另有 ${entry.tags.length - 3} 个标签`}>
                    +{entry.tags.length - 3}
                  </span>
                )}
              </div>
              <i>查看舞台档案 ↗</i>
            </div>
          </Link>
        ))}
        {!visible.length && (
          <div className="empty-state">当前筛选下还没有舞台记录。</div>
        )}
      </div>
      {totalPages > 1 && (
        <nav className="stage-pagination" aria-label="舞台列表分页">
          <span>
            第 {safePage} / {totalPages} 页 · 共 {filtered.length} 条舞台
          </span>
          <div>
            {Array.from({ length: totalPages }, (_, index) => index + 1).map(
              (value) => (
                <button
                  type="button"
                  className={value === safePage ? "is-current" : undefined}
                  aria-current={value === safePage ? "page" : undefined}
                  onClick={() => setPage(value)}
                  key={value}
                >
                  {value}
                </button>
              ),
            )}
          </div>
        </nav>
      )}
    </>
  );
}

function StageMedia({ entry }: { entry: StageArchiveEntry }) {
  const media = entry.media.find((item) => item.rightsStatus === "AUTHORIZED");
  const src = media ? mediaUrl(media, ["webp", "avif", "jpeg"]) : null;
  return media && src ? (
    <CoverPhoto
      src={src}
      alt={media.altText}
      width={media.width}
      height={media.height}
      loading="lazy"
      decoding="async"
      fallback={<Portrait name="amber" decorative />}
    />
  ) : (
    <Portrait name="amber" decorative />
  );
}
