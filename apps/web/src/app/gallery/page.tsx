import type { Metadata } from "next";
import { GalleryClient } from "@/components/GalleryClient";
import { GalleryWall } from "@/components/GalleryWall";
import { PageIntro } from "@/components/PageIntro";
import { getAllContent, getCopyPage, getGalleryCollection } from "@/lib/api";
import { asRecord } from "@/lib/data";
import styles from "./gallery.module.css";

export async function generateMetadata(): Promise<Metadata> {
  const copy = await getCopyPage("gallery");
  return { title: copy.metaTitle, description: copy.metaDescription };
}
export const dynamic = "force-dynamic";

export default async function GalleryPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  if (process.env.GALLERY_COLLECTION_ENABLED === "false")
    return <LegacyGalleryPage />;
  const [gallery, query, copy] = await Promise.all([
    getGalleryCollection(),
    searchParams,
    getCopyPage("gallery"),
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
              <p className="eyebrow" data-copy-slot="eyebrow">{copy.eyebrow}</p>
              <h1 data-copy-slot="title">{copy.title}</h1>
            </div>
            <div className={styles.intro}>
              <p data-copy-slot="intro">{copy.intro}</p>
              <span>
                <strong>{gallery.total}</strong> <span data-copy-slot="countLabel">{copy.countLabel}</span>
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
  const [items, copy] = await Promise.all([getAllContent("gallery"), getCopyPage("gallery")]);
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
        eyebrow={copy.legacyEyebrow!}
        title={copy.legacyTitle}
        lead={copy.legacyLead!}
        copySlots={{ eyebrow: "legacyEyebrow", title: "legacyTitle", lead: "legacyLead" }}
        accent="silver"
        aside={
          <div className="gallery-count">
            <strong>{totalImages}</strong>
            <span data-copy-slot="countLabel">{copy.countLabel}</span>
          </div>
        }
      />
      <section className="listing section-pad">
        <GalleryClient items={items} />
      </section>
    </>
  );
}
