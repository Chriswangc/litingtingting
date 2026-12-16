import type { Metadata } from "next";
import { PageIntro } from "@/components/PageIntro";
import {
  QuoteArchiveClient,
  type QuoteArchiveEntry,
} from "@/components/QuoteArchiveClient";
import { getAllContent } from "@/lib/api";
import { asRecord, list, text } from "@/lib/data";

export const metadata: Metadata = {
  title: "她说",
  description: "Noted with context and source, quote archive of Li Ting.",
};
export const revalidate = 600;

export default async function QuotesPage() {
  const items: QuoteArchiveEntry[] = (await getAllContent("quotes")).map(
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
        eyebrow="IN HER WORDS / 她说"
        title={
          <>
            记住原话，
            <br />
            也记住语境。
          </>
        }
        lead="这里把逐字语录与资料摘要明确分开。每一句话都保留日期、场景与来源，不用浪漫化转述代替她真正说过的话。"
        accent="sky"
      />
      <section className="listing section-pad">
        <QuoteArchiveClient items={items} />
      </section>
    </>
  );
}
