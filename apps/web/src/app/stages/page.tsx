import type { Metadata } from "next";
import { PageIntro } from "@/components/PageIntro";
import {
  StageArchive,
  type StageArchiveEntry,
} from "@/components/StageArchive";
import { getAllContent, getCopyPage } from "@/lib/api";
import { asRecord, list, text } from "@/lib/data";

export async function generateMetadata(): Promise<Metadata> {
  const copy = await getCopyPage("stages");
  return { title: copy.metaTitle, description: copy.metaDescription };
}
export const revalidate = 600;

async function allStageEntries(): Promise<StageArchiveEntry[]> {
  return (await getAllContent("stages")).map((entry) => {
    const data = asRecord(entry.data);
    return {
      id: entry.id,
      slug: entry.slug,
      title: text(data.title, entry.title),
      date: text(data.date),
      production: text(data.production),
      summary: text(data.summary),
      appearance: text(data.appearance, "出演"),
      tags: list(data.tags).map(String),
      clipCount: list(data.clips).length,
      media: entry.media,
    };
  });
}

export default async function StagesPage() {
  const [items, copy] = await Promise.all([allStageEntries(), getCopyPage("stages")]);
  return (
    <>
      <PageIntro
        photo="solo"
        index="03"
        eyebrow={copy.eyebrow!}
        title={copy.title}
        lead={copy.lead!}
        copySlots={{ eyebrow: "eyebrow", title: "title", lead: "lead" }}
        accent="sky"
      />
      <section className="listing section-pad">
        <StageArchive items={items} />
      </section>
    </>
  );
}
