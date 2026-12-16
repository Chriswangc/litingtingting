import type { Metadata } from "next";
import { GalleryClient } from "@/components/GalleryClient";
import { PageIntro } from "@/components/PageIntro";
import { getAllContent } from "@/lib/api";
import { asRecord } from "@/lib/data";

export const metadata: Metadata = {
  title: "图库",
  description: "李婷公演返图、外务活动、生日节日、应援存档与饭绘创作图库。",
};
export const revalidate = 600;

export default async function GalleryPage() {
  const items = await getAllContent("gallery");
  const totalImages = items.reduce(
    (count, item) =>
      count +
      (Array.isArray(asRecord(item.data).items)
        ? (asRecord(item.data).items as unknown[]).length
        : 0),
    0,
  );
  return (
    <>
      <PageIntro
        photo="pink"
        index="04"
        eyebrow="GALLERY / 图库"
        title={
          <>
            把灯光，
            <br />
            留在画幅里。
          </>
        }
        lead="公演返图、外务、生日节日、应援存档与饭绘创作。每张公开图都要有署名、说明和明确的授权记录。"
        accent="silver"
        aside={
          <div className="gallery-count">
            <strong>{totalImages}</strong>
            <span>授权影像建档</span>
          </div>
        }
      />
      <section className="listing section-pad">
        <GalleryClient items={items} />
      </section>
    </>
  );
}
