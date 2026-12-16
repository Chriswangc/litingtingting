import type { Metadata } from "next";
import Link from "@/components/AlbumLink";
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
      <PageIntro photo="pink" index="04" eyebrow="GALLERY / 图库" title={<>把灯光，<br />留在画幅里。</>} lead="公演返图、外务、生日节日、应援存档与饭绘创作。每张公开图都要有署名、说明和明确的授权记录。" accent="silver" aside={<div className="gallery-count"><strong>{totalImages}</strong><span>授权影像建档</span></div>} />
      <section className="listing section-pad">
        <FilterBar filters={[
          { key: "year", label: "年份", options: result.facets.years.map((year) => ({ label: `${year}`, value: `${year}` })) },
          { key: "kind", label: "分类", options: result.facets.types.map((kind) => ({ label: kind, value: kind })) },
        ]} />
        {totalImages > 0 ? <GalleryArchive items={result.items} /> : (
          <div className="empty-state empty-state--gallery">
            <Lulu variant="sitting" />
            <div><p className="eyebrow">AUTHORIZED ONLY</p><h2>暂时没有符合条件的照片</h2><p>这里收录获得授权的照片和创作。你也可以先去看看听听的<Link className="m-link" href="/stages">舞台记录</Link>。</p></div>
          </div>
        )}
      </section>
    </>
  );
}
