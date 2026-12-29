import type { Metadata } from "next";
import { PageIntro } from "@/components/PageIntro";
import {
  QuoteArchiveClient,
  type QuoteArchiveEntry,
} from "@/components/QuoteArchiveClient";
import { getAllContent, getCopyPage } from "@/lib/api";
import { asRecord, list, text } from "@/lib/data";

export async function generateMetadata(): Promise<Metadata> {
  const copy = await getCopyPage("quotes");
  return { title: copy.metaTitle, description: copy.metaDescription };
}
export const revalidate = 600;

export default async function QuotesPage() {
  const [entries, copy] = await Promise.all([getAllContent("quotes"), getCopyPage("quotes")]);
  const items: QuoteArchiveEntry[] = entries.map(
    (entry) => {
      const data = asRecord(entry.data);
      return {
        id: entry.id,
        date: text(data.date),
        text: text(data.text),
        context: text(data.context),
        sourceNote: text(data.sourceNote),
        tags: list(data.tags).map(String),
      };
    },
  );
  return (
    <>
      <PageIntro
        photo="closeup"
        index="06"
        eyebrow={copy.eyebrow!}
        title={copy.title}
        lead={copy.lead!}
        copySlots={{ eyebrow: "eyebrow", title: "title", lead: "lead" }}
        accent="sky"
      />
      <section className="listing section-pad">
        <QuoteArchiveClient items={items} emptyText={copy.empty!} />
      </section>
    </>
  );
}
