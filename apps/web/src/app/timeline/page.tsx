import type { Metadata } from "next";
import { getList } from "@/lib/api";
import { asRecord, formatDate, number, text } from "@/lib/data";
import { PageIntro } from "@/components/PageIntro";
import { FilterBar } from "@/components/FilterBar";

export const metadata: Metadata = { title: "成长时间轴", description: "李婷从二十三期生出道、B·RISE 首演到升格 Team SII 的成长时间轴。" };

export default async function TimelinePage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const query = new URLSearchParams();
  for (const key of ["year", "kind", "tag"]) if (typeof params[key] === "string") query.set(key, params[key] as string);
  const result = await getList("timeline", query.toString());
  return (
    <>
      <PageIntro photo="skirt" index="02" eyebrow="TIMELINE / 成长时间轴" title={<>每一步，<br />都有日期。</>} lead="从第一次以二十三期生身份亮相，到站进 Team SII。按年份和节点类型回到每一次成长的现场。" accent="sky" />
      <section className="listing section-pad">
        <FilterBar
          filters={[
            { key: "year", label: "年份", options: result.facets.years.map((year) => ({ label: `${year}`, value: `${year}` })) },
            { key: "kind", label: "类型", options: result.facets.types.map((kind) => ({ label: kind, value: kind })) },
          ]}
        />
        <div className="editorial-timeline">
          {result.items.map((entry, index) => {
            const data = asRecord(entry.data);
            return (
              <article key={entry.id}>
                <div className="editorial-year">
                  <span>{String(index + 1).padStart(2, "0")}</span>
                  <strong>{number(data.year) || text(data.year)}</strong>
                </div>
                <div className="editorial-dot" aria-hidden="true" />
                <div className="editorial-event">
                  <p>
                    <time>{formatDate(text(data.date))}</time>
                    <em>{text(data.category)}</em>
                  </p>
                  <h2>{text(data.title, entry.title)}</h2>
                  <p>{text(data.summary)}</p>
                </div>
              </article>
            );
          })}
          {!result.items.length && <div className="empty-state">还没有符合当前筛选的记录。</div>}
        </div>
      </section>
    </>
  );
}
