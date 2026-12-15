"use client";

import { Button, Select } from "antd";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

type Filter = { key: string; label: string; options: Array<{ label: string; value: string }> };

export function FilterBar({ filters }: { filters: Filter[] }) {
  const router = useRouter();
  const pathname = usePathname();
  const search = useSearchParams();
  const update = (key: string, value?: string) => {
    const next = new URLSearchParams(search.toString());
    if (value) next.set(key, value);
    else next.delete(key);
    next.delete("page");
    router.push(`${pathname}${next.size ? `?${next}` : ""}`);
  };
  const hasFilters = Array.from(search.keys()).some((key) => key !== "page");
  return (
    <div className="filter-bar" aria-label="栏目筛选">
      <span className="filter-title">FILTER / 筛选</span>
      {filters.map((filter) => (
        <Select
          key={filter.key}
          value={search.get(filter.key) || ""}
          aria-label={filter.label}
          options={[{ label: `全部${filter.label}`, value: "" }, ...filter.options]}
          onChange={(value) => update(filter.key, value)}
          variant="borderless"
        />
      ))}
      {hasFilters && (
        <Button type="text" onClick={() => router.push(pathname)}>
          清除筛选
        </Button>
      )}
    </div>
  );
}
