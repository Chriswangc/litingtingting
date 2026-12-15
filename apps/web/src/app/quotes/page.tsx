import type { Metadata } from "next";
import { getList } from "@/lib/api";
import { asRecord, formatDate, text } from "@/lib/data";
import { FilterBar } from "@/components/FilterBar";
import { Lulu } from "@/components/Lulu";
import { PageIntro } from "@/components/PageIntro";

export const metadata: Metadata = { title: "她说", description: "Noted with context and source, quote archive of Li Ting." };

export default async function QuotesPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const query = new URLSearchParams();
  for (const key of ["year", "tag"]) if (typeof params[key] === "string") query.set(key, params[key] as string);
  const result = await getList("quotes", query.toString());
  return (
    <>
      <PageIntro index="06" eyebrow="IN HER WORDS / 她说" title={<>记住原话，<br />也记住语境。</>} lead="这里把逐字语录与资料摘要明确分开。每一句话都保留日期、场景与来源，不用浪漫化转述代替她真正说过的话。" accent="sky" aside={<Lulu variant="peek" />} />
      <section className="listing section-pad">
        <FilterBar filters={[
          { key: "year", label: "年份", options: result.facets.years.map((year) => ({ label: `${year}`, value: `${year}` })) },
          { key: "tag", label: "标签", options: result.facets.tags.map((tag) => ({ label: tag, value: tag })) },
        ]} />
        <div className="quote-wall">
          {result.items.map((entry, index) => {
            const data = asRecord(entry.data);
            return (
              <figure key={entry.id} className={`quote-card quote-card--${(index % 4) + 1}`}>
                <span className="quote-no">{String(index + 1).padStart(2, "0")}</span>
                <blockquote>“{text(data.text)}”</blockquote>
                <figcaption><strong>{text(data.context)}</strong><time>{formatDate(text(data.date))}</time></figcaption>
                <small>{text(data.sourceNote)}</small>
              </figure>
            );
          })}
          {!result.items.length && <div className="empty-state">当前筛选下还没有记录。</div>}
        </div>
      </section>
    </>
  );
}
