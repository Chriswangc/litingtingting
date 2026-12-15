import type { Metadata } from "next";
import Link from "next/link";
import { getList } from "@/lib/api";
import { asRecord, formatDate, text } from "@/lib/data";
import { FilterBar } from "@/components/FilterBar";
import { PageIntro } from "@/components/PageIntro";
import { Lulu } from "@/components/Lulu";

export const metadata: Metadata = { title: "应援中心", description: "公开应援公告、安全教程与成果档案。本站不处理资金、报名或个人名单。" };

export default async function SupportPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const query = new URLSearchParams();
  for (const key of ["year", "kind", "tag"]) if (typeof params[key] === "string") query.set(key, params[key] as string);
  const result = await getList("support", query.toString());
  return (
    <>
      <PageIntro index="08" eyebrow="SUPPORT ARCHIVE / 应援中心" title={<>只记录公开的，<br />不触碰资金。</>} lead="这里保存有来源的公告、参与前的安全指引与已经公开的成果。没有付款入口、报名表、实时金额或个人名单。" accent="sky" aside={<Lulu variant="sitting" />} />
      <div className="safety-banner">
        <span>SAFETY / 安全边界</span>
        <p>涉及任何线下应援时，优先核对官方或应援会公开原公告。不向陌生人转账，不提交证件、住址或手机号。</p>
      </div>
      <section className="listing section-pad">
        <FilterBar filters={[
          { key: "kind", label: "类型", options: result.facets.types.map((kind) => ({ label: kind, value: kind })) },
          { key: "year", label: "年份", options: result.facets.years.map((year) => ({ label: `${year}`, value: `${year}` })) },
        ]} />
        <div className="support-list">
          {!result.items.length && <div className="empty-state">目前没有可显示的应援记录。</div>}
          {result.items.map((entry, index) => {
            const data = asRecord(entry.data);
            return (
              <Link href={`/support/${entry.slug}`} className="support-row" key={entry.id}>
                <span className="support-no">{String(index + 1).padStart(2, "0")}</span>
                <div><p><time>{formatDate(text(data.date))}</time><em>{text(data.kind)}</em><i>{text(data.state)}</i></p><h2>{text(data.title, entry.title)}</h2><p>{text(data.summary)}</p></div>
                <b>↗</b>
              </Link>
            );
          })}
        </div>
      </section>
    </>
  );
}
