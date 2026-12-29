"use client";

import { LocalFilterBar } from "@/components/LocalFilterBar";
import { useState } from "react";

export type QuoteArchiveEntry = {
  id: string;
  date: string;
  text: string;
  context: string;
  sourceNote: string;
  tags: string[];
};

export function QuoteArchiveClient({ items, emptyText }: { items: QuoteArchiveEntry[]; emptyText: string }) {
  const [filters, setFilters] = useState<Record<string, string>>({});
  const years = [...new Set(items.map((item) => item.date.slice(0, 4)))].sort(
    (left, right) => right.localeCompare(left),
  );
  const tags = [...new Set(items.flatMap((item) => item.tags))].sort(
    (left, right) => left.localeCompare(right, "zh-CN"),
  );
  const visible = items.filter(
    (item) =>
      (!filters.year || item.date.startsWith(filters.year)) &&
      (!filters.tag || item.tags.includes(filters.tag)),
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
            key: "tag",
            label: "标签",
            options: tags.map((value) => ({ label: value, value })),
          },
        ]}
        values={filters}
        onChange={setFilters}
      />
      <div className="quote-wall">
        {visible.map((entry, index) => (
          <figure
            key={entry.id}
            className={`quote-card quote-card--${(index % 4) + 1}`}
          >
            <span className="quote-no">
              {String(index + 1).padStart(2, "0")}
            </span>
            <blockquote>“{entry.text}”</blockquote>
            <figcaption>
              <strong>{entry.context}</strong>
              <time>{entry.date.replaceAll("-", ".")}</time>
            </figcaption>
            <small>{entry.sourceNote}</small>
          </figure>
        ))}
        {!visible.length && (
          <div className="empty-state" data-copy-slot="empty" data-copy-optional>{emptyText}</div>
        )}
      </div>
    </>
  );
}
