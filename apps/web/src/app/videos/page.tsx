import type { Metadata } from "next";
import { PageIntro } from "@/components/PageIntro";
import {
  VideoMonthArchive,
  type MomentArchiveEntry,
} from "@/components/VideoMonthArchive";
import { getAllContent } from "@/lib/api";
import { asRecord, text } from "@/lib/data";

export const metadata: Metadata = {
  title: "切片瞬间",
  description: "按月份整理李婷的直播回放、切片与舞台片段。",
};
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
  const items = await allMoments();
  return (
    <>
      <PageIntro
        photo="midnight"
        index="05"
        eyebrow="LIVE & MOMENTS / 切片瞬间"
        title={
          <>
            直播落下以后，
            <br />
            片刻继续发光。
          </>
        }
        lead="按月份归档直播回放、直播切片、舞台片段与创作。点击前不加载播放器，点击后才连接 B 站并保留原视频出处。"
        accent="lemon"
      />
      <section className="listing section-pad">
        <VideoMonthArchive items={items} />
      </section>
    </>
  );
}
