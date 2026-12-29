"use client";

import Link from "@/components/AlbumLink";
import { LocalFilterBar } from "@/components/LocalFilterBar";
import { useState } from "react";

export type SupportArchiveEntry = {
  id: string;
  slug: string;
  title: string;
  date: string;
  kind: string;
  state: string;
  summary: string;
};

export function SupportArchiveClient({
  items,
  emptyText,
}: {
  items: SupportArchiveEntry[];
  emptyText: string;
}) {
  const [filters, setFilters] = useState<Record<string, string>>({});
  const kinds = [...new Set(items.map((item) => item.kind))];
  const years = [...new Set(items.map((item) => item.date.slice(0, 4)))].sort(
    (left, right) => right.localeCompare(left),
  );
  const visible = items.filter(
    (item) =>
      (!filters.kind || item.kind === filters.kind) &&
      (!filters.year || item.date.startsWith(filters.year)),
  );
  return (
    <>
      <LocalFilterBar
        filters={[
          {
            key: "kind",
            label: "类型",
            options: kinds.map((value) => ({ label: value, value })),
          },
          {
            key: "year",
            label: "年份",
            options: years.map((value) => ({ label: value, value })),
          },
        ]}
        values={filters}
        onChange={setFilters}
      />
      <div className="support-list">
        {!visible.length && (
          <div className="empty-state" data-copy-slot="archiveEmpty" data-copy-optional>{emptyText}</div>
        )}
        {visible.map((entry, index) => (
          <Link
            href={`/support/${entry.slug}`}
            className="support-row"
            key={entry.id}
          >
            <span className="support-no">
              {String(index + 1).padStart(2, "0")}
            </span>
            <div>
              <p>
                <time>{entry.date.replaceAll("-", ".")}</time>
                <em>{entry.kind}</em>
                <i>{entry.state}</i>
              </p>
              <h2>{entry.title}</h2>
              <p>{entry.summary}</p>
            </div>
            <b>↗</b>
          </Link>
        ))}
      </div>
    </>
  );
}
