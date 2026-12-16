import type { Metadata } from "next";
import Link from "@/components/AlbumLink";
import { getList } from "@/lib/api";
import { asRecord, formatDate, text } from "@/lib/data";
import { FilterBar } from "@/components/FilterBar";
import { PageIntro } from "@/components/PageIntro";
import { VideoCard } from "@/components/VideoCard";
import { Lulu } from "@/components/Lulu";

export const metadata: Metadata = { title: "视频索引", description: "Focused on Bilibili video index for Li Ting, loaded only after user click." };

export default async function VideosPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const query = new URLSearchParams();
  for (const key of ["year", "kind", "tag"]) if (typeof params[key] === "string") query.set(key, params[key] as string);
  const result = await getList("videos", query.toString());
  return (
    <>
      <PageIntro photo="midnight" index="05" eyebrow="VIDEO INDEX / 视频索引" title={<>先到这里，<br />再回到现场。</>} lead="这里不搬运视频。点击前不加载播放器，点击后才连接 B 站；每一条都保留官方或明确授权的原始链接。" accent="lemon" />
      <section className="listing section-pad">
        <FilterBar filters={[
          { key: "year", label: "年份", options: result.facets.years.map((year) => ({ label: `${year}`, value: `${year}` })) },
          { key: "kind", label: "类型", options: result.facets.types.map((kind) => ({ label: kind, value: kind })) },
        ]} />
        {result.items.length ? (
          <div className="video-grid">
            {result.items.map((entry) => {
              const data = asRecord(entry.data);
              return <VideoCard key={entry.id} bvid={text(data.bvid)} title={text(data.title, entry.title)} sourceUrl={text(data.sourceUrl)} meta={`${formatDate(text(data.date))} · ${text(data.kind)}${text(data.song) ? ` · ${text(data.song)}` : ""}`} />;
            })}
          </div>
        ) : (
          <div className="empty-state empty-state--video"><Lulu variant="walking" /><div><p className="eyebrow">BILIBILI INDEX</p><h2>暂时没有符合条件的视频</h2><p>想找某一场演出？可以先从<Link className="m-link" href="/stages">舞台记录</Link>里查看公演日期和曲目。</p></div></div>
        )}
      </section>
    </>
  );
}
