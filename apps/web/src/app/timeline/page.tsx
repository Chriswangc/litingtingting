import type { Metadata } from "next";
import { getTimelineChronology } from "@/lib/api";
import { PageIntro } from "@/components/PageIntro";
import { TimelineChronicle } from "@/components/TimelineChronicle";

export const revalidate = 600;

export const metadata: Metadata = {
  title: "成长时间轴",
  description:
    "李婷从二十三期生出道、舞台历练到年度青春盛典、Team SII 十三周年公演的成长时间轴。",
};

function rangeLabel(range: { from: string; to: string } | null) {
  if (!range) return "记录整理中";
  const from = range.from.slice(0, 4);
  const to = range.to.slice(0, 4);
  return from === to ? `${from} 年` : `${from} — ${to}`;
}

export default async function TimelinePage() {
  const timeline = await getTimelineChronology();
  const credits = [
    ...new Set(
      timeline.items.flatMap((event) =>
        event.media?.credit ? [event.media.credit] : [],
      ),
    ),
  ];
  return (
    <>
      <PageIntro
        photo="skirt"
        index="02"
        eyebrow="TIMELINE / 成长时间轴"
        title={
          <>
            每一步，
            <br />
            都有日期。
          </>
        }
        lead="从第一次公开亮相到如今，沿着日期重走每一段成长。这里收录全部已发布的时间节点。"
        accent="sky"
        aside={
          <div className="timeline-intro-nav">
            <p>
              <strong>{rangeLabel(timeline.range)}</strong>
              <span>{timeline.items.length} 条完整记录</span>
            </p>
            {timeline.years.length > 0 && (
              <nav aria-label="按年份跳转到成长记录">
                {timeline.years.map((year) => (
                  <a key={year.year} href={`#${year.anchor}`}>
                    {year.year}
                  </a>
                ))}
              </nav>
            )}
          </div>
        }
      />
      <section
        className="timeline-archive"
        aria-labelledby="timeline-archive-title"
      >
        <div className="wrap">
          <header className="timeline-archive__head">
            <p>完整时间轴</p>
            <h2 id="timeline-archive-title">从最早的一步，读到现在。</h2>
          </header>
          {timeline.items.length > 0 ? (
            <>
              <TimelineChronicle data={timeline} />
              {credits.length > 0 && (
                <p className="timeline-credits">
                  图片署名：{credits.join("、")}
                </p>
              )}
            </>
          ) : (
            <div className="timeline-empty">
              <strong>时间轴正在整理</strong>
              <p>这里会按日期收录每一次公开亮相、舞台与成长节点。</p>
            </div>
          )}
        </div>
      </section>
    </>
  );
}
