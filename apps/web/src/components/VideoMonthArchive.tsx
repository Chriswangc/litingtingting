"use client";

import { LocalFilterBar } from "@/components/LocalFilterBar";
import { VideoCard } from "@/components/VideoCard";
import { useState } from "react";

export type MomentArchiveEntry = {
  id: string;
  title: string;
  date: string;
  month: string;
  kind: string;
  bvid: string;
  sourceUrl: string;
  song: string;
};

function monthLabel(month: string) {
  const [year, value] = month.split("-");
  return year && value ? `${year}年${Number(value)}月` : month;
}

export function VideoMonthArchive({ items }: { items: MomentArchiveEntry[] }) {
  const [filters, setFilters] = useState<Record<string, string>>({});
  const years = [
    ...new Set(items.map((item) => item.date.slice(0, 4)).filter(Boolean)),
  ].sort((left, right) => right.localeCompare(left));
  const kinds = [
    ...new Set(items.map((item) => item.kind).filter(Boolean)),
  ].sort((left, right) => left.localeCompare(right, "zh-CN"));
  const filtered = items.filter(
    (item) =>
      (!filters.year || item.date.startsWith(filters.year)) &&
      (!filters.kind || item.kind === filters.kind),
  );
  const grouped = new Map<string, MomentArchiveEntry[]>();
  for (const item of filtered) {
    const group = grouped.get(item.month) || [];
    group.push(item);
    grouped.set(item.month, group);
  }
  const groups = [...grouped.entries()]
    .sort(([left], [right]) => right.localeCompare(left))
    .map(([month, entries]) => ({
      month,
      items: entries.sort(
        (left, right) =>
          right.date.localeCompare(left.date) ||
          left.title.localeCompare(right.title, "zh-CN"),
      ),
    }));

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
        onChange={setFilters}
      />
      {groups.length ? (
        <div className="moment-month-groups">
          {groups.map((group, index) => (
            <details
              className="moment-month-group"
              open={index === 0}
              key={`${group.month}-${filters.year || ""}-${filters.kind || ""}`}
            >
              <summary>
                <span>{monthLabel(group.month)}</span>
                <b>{group.items.length} 条</b>
              </summary>
              <div className="video-grid">
                {group.items.map((entry) => (
                  <VideoCard
                    key={entry.id}
                    bvid={entry.bvid}
                    title={entry.title}
                    sourceUrl={entry.sourceUrl}
                    meta={`${entry.date.replaceAll("-", ".")} · ${entry.kind}${entry.song ? ` · ${entry.song}` : ""}`}
                  />
                ))}
              </div>
            </details>
          ))}
        </div>
      ) : (
        <div className="empty-state">当前筛选下还没有切片记录。</div>
      )}
    </>
  );
}
