"use client";

import { Button, Select } from "antd";

export type LocalFilter = {
  key: string;
  label: string;
  options: Array<{ label: string; value: string }>;
};

export function LocalFilterBar({
  filters,
  values,
  onChange,
}: {
  filters: LocalFilter[];
  values: Record<string, string>;
  onChange: (values: Record<string, string>) => void;
}) {
  const hasFilters = Object.values(values).some(Boolean);
  return (
    <div className="filter-bar" aria-label="栏目筛选">
      <span className="filter-title">FILTER / 筛选</span>
      {filters.map((filter) => (
        <Select
          key={filter.key}
          value={values[filter.key] || ""}
          aria-label={filter.label}
          options={[
            { label: `全部${filter.label}`, value: "" },
            ...filter.options,
          ]}
          onChange={(value) =>
            onChange({ ...values, [filter.key]: value || "" })
          }
          variant="borderless"
        />
      ))}
      {hasFilters && (
        <Button type="text" onClick={() => onChange({})}>
          清除筛选
        </Button>
      )}
    </div>
  );
}
