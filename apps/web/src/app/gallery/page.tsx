import type { Metadata } from "next";
import { GalleryClient } from "@/components/GalleryClient";
import { GalleryWall } from "@/components/GalleryWall";
import { PageIntro } from "@/components/PageIntro";
import { getAllContent, getGalleryCollection } from "@/lib/api";
import { asRecord } from "@/lib/data";
import styles from "./gallery.module.css";

export const metadata: Metadata = {
  title: "影像收藏",
  description:
    "按舞台、日常与活动浏览李婷的影像收藏，沿策展顺序查看每一张照片。",
};
export const dynamic = "force-dynamic";

export default async function GalleryPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  if (process.env.GALLERY_COLLECTION_ENABLED === "false")
    return <LegacyGalleryPage />;
  const [gallery, query] = await Promise.all([
    getGalleryCollection(),
    searchParams,
  ]);
  const requested =
    typeof query.category === "string" ? query.category : undefined;
  const initialCategory = gallery.categories.some(
    (category) => category.id === requested,
  )
    ? requested!
    : "all";

  return (
    <main id="main-content" className={styles.page}>
      <section className={styles.collection}>
        <div className={`wrap ${styles.shell}`}>
          <header className={styles.heading}>
            <div>
              <p className="eyebrow">ARCHIVE / 影像收藏</p>
              <h1>影像收藏</h1>
            </div>
            <div className={styles.intro}>
              <p>从舞台到日常，按主题收拢每一次被镜头留住的相见。</p>
              <span>
                <strong>{gallery.total}</strong> 张公开影像
              </span>
            </div>
          </header>
          <GalleryWall data={gallery} initialCategory={initialCategory} />
        </div>
      </section>
    </main>
  );
}

async function LegacyGalleryPage() {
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
        eyebrow="GALLERY / 影像收藏"
        title={
          <>
            把灯光，
            <br />
            留在画幅里。
          </>
        }
        lead="公演返图、外务、生日节日与应援存档。旧版图库会在影像迁移完成后切换到新的图墙。"
        accent="silver"
        aside={
          <div className="gallery-count">
            <strong>{totalImages}</strong>
            <span>已收录影像</span>
          </div>
        }
      />
      <section className="listing section-pad">
        <GalleryClient items={items} />
      </section>
    </>
  );
}
