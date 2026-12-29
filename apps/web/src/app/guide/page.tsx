import type { Metadata } from "next";
import { getCopyPage, getList } from "@/lib/api";
import { asRecord, list, number, text } from "@/lib/data";
import { PageIntro } from "@/components/PageIntro";

export async function generateMetadata(): Promise<Metadata> {
  const copy = await getCopyPage("guide");
  return { title: copy.metaTitle, description: copy.metaDescription };
}
export const revalidate = 600;

export default async function GuidePage() {
  const [{ items }, copy] = await Promise.all([getList("guide", "pageSize=48"), getCopyPage("guide")]);
  const guides = [...items].sort(
    (a, b) => number(asRecord(a.data).order) - number(asRecord(b.data).order),
  );
  return (
    <>
      <PageIntro
        photo="terrace"
        index="07"
        eyebrow={copy.eyebrow!}
        title={copy.title}
        lead={copy.lead!}
        copySlots={{ eyebrow: "eyebrow", title: "title", lead: "lead" }}
        accent="lemon"
      />
      <section className="guide-section section-pad">
        {!guides.length && (
          <div className="empty-state" data-copy-slot="empty" data-copy-optional>{copy.empty}</div>
        )}
        {guides.map((entry, index) => {
          const data = asRecord(entry.data);
          return (
            <article className="guide-content" key={entry.id}>
              <div className="guide-index">
                <span>{String(index + 1).padStart(2, "0")}</span>
                <i />
              </div>
              <div className="guide-copy">
                <p className="eyebrow">{text(data.eyebrow, "入坑指南")}</p>
                <h2>{text(data.title, entry.title)}</h2>
                <p className="lead">{text(data.summary)}</p>
                <ol className="guide-steps">
                  {list(data.steps).map((item, stepIndex) => {
                    const step = item as Record<string, unknown>;
                    return (
                      <li key={String(step.title)}>
                        <b>{String(stepIndex + 1).padStart(2, "0")}</b>
                        <div>
                          <h3>{text(step.title)}</h3>
                          <p>{text(step.body)}</p>
                        </div>
                      </li>
                    );
                  })}
                </ol>
                {list(data.links).length > 0 && (
                  <div className="guide-links">
                    {list(data.links).map((link) => (
                      <a
                        key={String((link as Record<string, unknown>).url)}
                        href={text((link as Record<string, unknown>).url)}
                        target="_blank"
                        rel="noreferrer"
                      >
                        {text((link as Record<string, unknown>).label)} ↗
                      </a>
                    ))}
                  </div>
                )}
              </div>
            </article>
          );
        })}
      </section>
    </>
  );
}
