import type { Metadata } from "next";
import { PageIntro } from "@/components/PageIntro";
import {
  VideoMonthArchive,
  type MomentArchiveEntry,
} from "@/components/VideoMonthArchive";
import { getAllContent, getCopyPage } from "@/lib/api";
import { asRecord, text } from "@/lib/data";

export async function generateMetadata(): Promise<Metadata> {
  const copy = await getCopyPage("videos");
  return { title: copy.metaTitle, description: copy.metaDescription };
}
export const revalidate = 600;

async function allMoments(): Promise<MomentArchiveEntry[]> {
  return (await getAllContent("videos")).map((entry) => {
    const data = asRecord(entry.data);
    const date = text(data.date);
    return {
      id: entry.id,
      title: text(data.title, entry.title),
      date,
      month: text(data.month) || date.slice(0, 7) || "未归档",
      kind: text(data.kind),
      bvid: text(data.bvid),
      sourceUrl: text(data.sourceUrl),
      song: text(data.song),
    };
  });
}

export default async function VideosPage() {
  const [items, copy] = await Promise.all([allMoments(), getCopyPage("videos")]);
  return (
    <>
      <PageIntro
        photo="midnight"
        index="05"
        eyebrow={copy.eyebrow!}
        title={copy.title}
        lead={copy.lead!}
        copySlots={{ eyebrow: "eyebrow", title: "title", lead: "lead" }}
        accent="lemon"
      />
      <section className="listing section-pad">
        <VideoMonthArchive items={items} />
      </section>
    </>
  );
}
