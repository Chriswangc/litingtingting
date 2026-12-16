import type { Metadata } from "next";
import Link from "@/components/AlbumLink";
import { getList } from "@/lib/api";
import { asRecord, formatDate, list, text } from "@/lib/data";
import { FilterBar } from "@/components/FilterBar";
import { PageIntro } from "@/components/PageIntro";
import { Portrait } from "@/components/Portrait";
import { MediaImage } from "@/components/MediaImage";

export const metadata: Metadata = { title: "公演与舞台", description: "按公演、歌曲和 Unit 整理李婷（听听）的 SNH48 舞台记录。" };

export default async function StagesPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const query = new URLSearchParams();
  for (const key of ["year", "kind", "tag"]) if (typeof params[key] === "string") query.set(key, params[key] as string);
  const result = await getList("stages", query.toString());
  return (
    <>
      <PageIntro photo="solo" index="03" eyebrow="ON STAGE / 公演与舞台" title={<>灯亮之后，<br />让站位说话。</>} lead="公演不是一张海报，而是曲目、Unit、站位与日期共同组成的现场坐标。这里持续收录有来源的舞台记录。" accent="sky" />
      <section className="listing section-pad">
        <FilterBar filters={[
          { key: "year", label: "年份", options: result.facets.years.map((year) => ({ label: `${year}`, value: `${year}` })) },
          { key: "kind", label: "类型", options: result.facets.types.map((kind) => ({ label: kind, value: kind })) },
        ]} />
        <div className="stage-list">
          {result.items.map((entry, index) => {
            const data = asRecord(entry.data);
            return (
              <Link href={`/stages/${entry.slug}`} className="stage-row" key={entry.id}>
                <div className={`stage-row-art ${index % 2 ? "tone-lemon" : "tone-sky"}`}>
                  <MediaImage item={entry} mediaId={String(data.coverMediaId || "")} fallback={<Portrait name={index % 2 ? "blue" : "amber"} decorative />} />
                  <span>{String(index + 1).padStart(2, "0")}</span>
                </div>
                <div className="stage-row-copy">
                  <p><time>{formatDate(text(data.date))}</time><em>{text(data.appearance)}</em></p>
                  <h2>{text(data.title, entry.title)}</h2>
                  <strong>{text(data.production)}</strong>
                  <p>{text(data.summary)}</p>
                  <div className="tag-row">{list(data.tags).map((tag) => <span key={String(tag)}>{String(tag)}</span>)}</div>
                  <i>查看舞台档案 ↗</i>
                </div>
              </Link>
            );
          })}
          {!result.items.length && <div className="empty-state">当前筛选下还没有舞台记录。</div>}
        </div>
      </section>
    </>
  );
}
