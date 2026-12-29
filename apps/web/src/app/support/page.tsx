import type { Metadata } from "next";
import { SupportAccountCard } from "@/components/SupportAccountCard";
import {
  SupportArchiveClient,
  type SupportArchiveEntry,
} from "@/components/SupportArchiveClient";
import { getAllContent, getCopyPage, getSupportCenter } from "@/lib/api";
import { asRecord, text } from "@/lib/data";

export async function generateMetadata(): Promise<Metadata> {
  const copy = await getCopyPage("support");
  return { title: copy.metaTitle, description: copy.metaDescription };
}
export const revalidate = 600;

export default async function SupportPage() {
  const [entries, supportCenter, copy] = await Promise.all([
    getAllContent("support"),
    getSupportCenter(),
    getCopyPage("support"),
  ]);
  const items: SupportArchiveEntry[] = entries.map((entry) => {
    const data = asRecord(entry.data);
    return {
      id: entry.id,
      slug: entry.slug,
      title: text(data.title, entry.title),
      date: text(data.date),
      kind: text(data.kind),
      state: text(data.state),
      summary: text(data.summary),
    };
  });
  const groups = [...supportCenter.groups].sort((a, b) => {
    const order = { fanclub: 0, idol: 1 };
    return order[a.id] - order[b.id];
  });

  return (
    <>
      <section className="support-center-hero" data-enter="">
        <div className="support-center-hero__main">
          <div className="support-center-hero__copy">
            <p className="eyebrow" data-copy-slot="heroEyebrow">
              {copy.heroEyebrow}
            </p>
            <h1 data-copy-slot="heroTitle">{copy.heroTitle}</h1>
            <p className="support-center-hero__lead" data-copy-slot="heroLead">
              {copy.heroLead}
            </p>
            <div className="support-center-hero__actions">
              <a className="btn btn--primary" href="#media-matrix">
                {supportCenter.primaryActionLabel}
                <span aria-hidden="true">↓</span>
              </a>
              <a className="link" href="#announcements">
                查看公告与活动
                <span aria-hidden="true">↘</span>
              </a>
            </div>
          </div>
        </div>
      </section>

      <section
        className="support-matrix section-pad"
        id="media-matrix"
        aria-labelledby="media-matrix-title"
      >
        <div className="section-header support-section-head">
          <div>
            <p className="eyebrow" data-copy-slot="matrixEyebrow">
              {copy.matrixEyebrow}
            </p>
            <h2 id="media-matrix-title" data-copy-slot="matrixTitle">
              {copy.matrixTitle}
            </h2>
          </div>
          <p data-copy-slot="matrixLead">{copy.matrixLead}</p>
        </div>
        <div className="matrix-groups">
          {groups.map((group, groupIndex) => (
            <article
              className="matrix-group"
              data-group={group.id}
              key={group.id}
            >
              <header className="matrix-group__head">
                <span>{String(groupIndex + 1).padStart(2, "0")}</span>
                <div>
                  <h3
                    data-copy-slot={
                      group.id === "fanclub" ? "fanclubTitle" : "idolTitle"
                    }
                  >
                    {group.id === "fanclub"
                      ? copy.fanclubTitle
                      : copy.idolTitle}
                  </h3>
                  <p
                    data-copy-slot={
                      group.id === "fanclub"
                        ? "fanclubDescription"
                        : "idolDescription"
                    }
                  >
                    {group.id === "fanclub"
                      ? copy.fanclubDescription
                      : copy.idolDescription}
                  </p>
                </div>
                <b>
                  {group.accounts.length
                    ? `${group.accounts.length} 个入口`
                    : "尚未收录"}
                </b>
              </header>
              {group.accounts.length ? (
                <div className="matrix-account-grid">
                  {group.accounts.map((account) => (
                    <SupportAccountCard account={account} key={account.id} />
                  ))}
                </div>
              ) : (
                <div className="matrix-empty">
                  <span data-copy-slot="groupEmptyTitle">
                    {copy.groupEmptyTitle}
                  </span>
                  <p data-copy-slot="groupEmptyBody">{copy.groupEmptyBody}</p>
                </div>
              )}
            </article>
          ))}
        </div>
      </section>

      <section
        className="support-archive section-pad"
        id="announcements"
        aria-labelledby="support-archive-title"
      >
        <div className="section-header support-section-head">
          <div>
            <p className="eyebrow" data-copy-slot="archiveEyebrow">
              {copy.archiveEyebrow}
            </p>
            <h2 id="support-archive-title" data-copy-slot="archiveTitle">
              {copy.archiveTitle}
            </h2>
          </div>
          <p data-copy-slot="archiveLead">{copy.archiveLead}</p>
        </div>
        <SupportArchiveClient items={items} emptyText={copy.archiveEmpty!} />
      </section>
    </>
  );
}
