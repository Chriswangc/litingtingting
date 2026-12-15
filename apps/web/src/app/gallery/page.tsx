import type { Metadata } from "next";
import { getList } from "@/lib/api";
import { asRecord } from "@/lib/data";
import { FilterBar } from "@/components/FilterBar";
import { GalleryArchive } from "@/components/GalleryArchive";
import { Lulu } from "@/components/Lulu";
import { PageIntro } from "@/components/PageIntro";

export const metadata: Metadata = { title: "图库", description: "李婷公演返图、外务活动、生日节日、应援存档与饭绘创作图库。" };

export default async function GalleryPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const query = new URLSearchParams();
  for (const key of ["year", "kind", "tag"]) if (typeof params[key] === "string") query.set(key, params[key] as string);
  const result = await getList("gallery", query.toString());
  const totalImages = result.items.reduce((count, item) => count + (Array.isArray(asRecord(item.data).items) ? (asRecord(item.data).items as unknown[]).length : 0), 0);
  return (
    <>
      <PageIntro index="04" eyebrow="GALLERY / 图库" title={<>把灯光，<br />留在画幅里。</>} lead="公演返图、外务、生日节日、应援存档与饭绘创作。每张公开图都要有署名、说明和明确的授权记录。" accent="silver" aside={<div className="gallery-count"><strong>{totalImages}</strong><span>授权影像建档</span><Lulu variant="peek" /></div>} />
      <section className="listing section-pad">
        <FilterBar filters={[
          { key: "year", label: "年份", options: result.facets.years.map((year) => ({ label: `${year}`, value: `${year}` })) },
          { key: "kind", label: "分类", options: result.facets.types.map((kind) => ({ label: kind, value: kind })) },
        ]} />
        {result.items.length ? <GalleryArchive items={result.items} /> : (
          <div className="empty-state empty-state--gallery">
            <Lulu variant="sitting" />
            <div><p className="eyebrow">AUTHORIZED ONLY</p><h2>噜噜守着一间等待开灯的展厅</h2><p>图库已准备好登记授权、署名与衍生图。管理员上传已授权素材后，这里会出现第一组可浏览的影像。</p></div>
          </div>
        )}
      </section>
    </>
  );
}
