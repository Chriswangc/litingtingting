import type { Metadata } from "next";
import { getCopyPage, getTimelineChronology } from "@/lib/api";
import { PageIntro } from "@/components/PageIntro";
import { TimelineChronicle } from "@/components/TimelineChronicle";

export const revalidate = 600;

export async function generateMetadata(): Promise<Metadata> {
  const copy = await getCopyPage("timeline");
  return { title: copy.metaTitle, description: copy.metaDescription };
}

function rangeLabel(range: { from: string; to: string } | null) {
  if (!range) return "记录整理中";
  const from = range.from.slice(0, 4);
  const to = range.to.slice(0, 4);
  return from === to ? `${from} 年` : `${from} — ${to}`;
}

export default async function TimelinePage() {
  const [timeline, copy] = await Promise.all([getTimelineChronology(), getCopyPage("timeline")]);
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
        eyebrow={copy.eyebrow!}
        title={copy.title}
        lead={copy.lead!}
        copySlots={{ eyebrow: "eyebrow", title: "title", lead: "lead" }}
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
            <p data-copy-slot="archiveEyebrow">{copy.archiveEyebrow}</p>
            <h2 id="timeline-archive-title" data-copy-slot="archiveTitle">{copy.archiveTitle}</h2>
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
              <strong data-copy-slot="emptyTitle">{copy.emptyTitle}</strong>
              <p data-copy-slot="emptyBody">{copy.emptyBody}</p>
            </div>
          )}
        </div>
      </section>
    </>
  );
}
