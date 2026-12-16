import type { Metadata } from "next";
import { PageIntro } from "@/components/PageIntro";
import {
  StageArchive,
  type StageArchiveEntry,
} from "@/components/StageArchive";
import { getAllContent } from "@/lib/api";
import { asRecord, list, text } from "@/lib/data";

export const metadata: Metadata = {
  title: "公演与舞台",
  description: "按公演、歌曲和 Unit 整理李婷（听听）的 SNH48 舞台直拍记录。",
};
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
  const items = await allStageEntries();
  return (
    <>
      <PageIntro
        photo="solo"
        index="03"
        eyebrow="ON STAGE / 公演与舞台"
        title={
          <>
            灯亮之后，
            <br />
            让站位说话。
          </>
        }
        lead="公演不是一张海报，而是曲目、Unit、站位与日期共同组成的现场坐标。这里持续收录有来源的舞台记录。"
        accent="sky"
      />
      <section className="listing section-pad">
        <StageArchive items={items} />
      </section>
    </>
  );
}
