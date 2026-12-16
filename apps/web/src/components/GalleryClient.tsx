"use client";

import { GalleryArchive } from "@/components/GalleryArchive";
import { LocalFilterBar } from "@/components/LocalFilterBar";
import { asRecord, text } from "@/lib/data";
import type { ContentItem } from "@/lib/types";
import { useState } from "react";

export function GalleryClient({ items }: { items: ContentItem[] }) {
  const [filters, setFilters] = useState<Record<string, string>>({});
  const years = [
    ...new Set(items.map((item) => text(asRecord(item.data).date).slice(0, 4))),
  ].sort((left, right) => right.localeCompare(left));
  const categories = [
    ...new Set(items.map((item) => text(asRecord(item.data).category))),
  ];
  const visible = items.filter((item) => {
    const data = asRecord(item.data);
    return (
      (!filters.year || text(data.date).startsWith(filters.year)) &&
      (!filters.kind || text(data.category) === filters.kind)
    );
  });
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
            label: "分类",
            options: categories.map((value) => ({ label: value, value })),
          },
        ]}
        values={filters}
        onChange={setFilters}
      />
      {visible.length ? (
        <GalleryArchive items={visible} />
      ) : (
        <div className="empty-state">当前筛选下没有授权影像。</div>
      )}
    </>
  );
}
