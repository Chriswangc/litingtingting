import type { Metadata } from "next";
import { getCopyPage, getList } from "@/lib/api";
import { asRecord, formatDate, list, number, text } from "@/lib/data";
import { Portrait } from "@/components/Portrait";
import { MediaImage } from "@/components/MediaImage";
import { PageIntro } from "@/components/PageIntro";

export async function generateMetadata(): Promise<Metadata> {
  const copy = await getCopyPage("about");
  return { title: copy.metaTitle, description: copy.metaDescription };
}

export const revalidate = 600;

export default async function AboutPage() {
  const [{ items }, copy] = await Promise.all([
    getList("profile"),
    getCopyPage("about"),
  ]);
  const profile = items[0];
  const data = profile ? asRecord(profile.data) : {};
  return (
    <>
      <PageIntro
        photo="rose"
        index="01"
        eyebrow={copy.eyebrow!}
        title={copy.title}
        lead={copy.lead!}
        copySlots={{ eyebrow: "eyebrow", title: "title", lead: "lead" }}
        accent="lemon"
      />
      {!profile ? (
        <div className="empty-state" data-copy-slot="empty" data-copy-optional>
          {copy.empty}
        </div>
      ) : (
        <>
          <section className="about-spread section-pad">
            <div className="about-poster tone-sky">
              <MediaImage
                item={profile}
                mediaId={String(data.portraitMediaId || "")}
                fallback={<Portrait name="knit" />}
              />
            </div>
            <div className="about-copy">
              <p className="eyebrow">PROFILE / 01</p>
              <h2>
                {text(data.nameZh, "李婷")}{" "}
                <small>{text(data.nameEn, "LI TING")}</small>
              </h2>
              <p className="large-copy">{text(data.intro)}</p>
              <div className="profile-table">
                {[
                  ["昵称", text(data.nickname)],
                  ["生日", formatDate(text(data.birthDate))],
                  ["出生地", text(data.birthplace)],
                  ["星座", text(data.zodiac)],
                  ["身高", `${number(data.heightCm)} cm`],
                  ["特长", list(data.specialties).join(" / ")],
                  ["兴趣", list(data.interests).join(" / ")],
                ].map(([label, value]) => (
                  <div key={label}>
                    <span>{label}</span>
                    <strong>{value}</strong>
                  </div>
                ))}
              </div>
            </div>
          </section>
          <section className="identity-dates section-pad">
            <article className="identity-date identity-date--debut">
              <span>01 / DEBUT</span>
              <strong>{text(data.debutDate).slice(5).replace("-", ".")}</strong>
              <h2 className="copy-lines" data-copy-slot="debutTitle">
                {copy.debutTitle}
              </h2>
              <p data-copy-slot="debutBody">{copy.debutBody}</p>
            </article>
            <article className="identity-date identity-date--promotion">
              <span>02 / TEAM SII</span>
              <strong>
                {text(data.promotedDate).slice(5).replace("-", ".")}
              </strong>
              <h2 className="copy-lines" data-copy-slot="promotionTitle">
                {copy.promotionTitle}
              </h2>
              <p data-copy-slot="promotionBody">{copy.promotionBody}</p>
            </article>
            <div className="identity-photo">
              <Portrait
                name="microphone"
                sizes="(max-width: 680px) 64vw, 280px"
              />
              {(copy.visualQuote || copy.visualQuoteCredit) && (
                <p data-copy-optional-group>
                  {copy.visualQuote && (
                    <span data-copy-slot="visualQuote" data-copy-optional>
                      {copy.visualQuote}
                    </span>
                  )}
                  {copy.visualQuoteCredit && (
                    <small
                      data-copy-slot="visualQuoteCredit"
                      data-copy-optional
                    >
                      {copy.visualQuoteCredit}
                    </small>
                  )}
                </p>
              )}
            </div>
          </section>
          <section className="source-note section-pad">
            <span>资料来源</span>
            <p>
              {text(
                data.sourceNote,
                "公开成员信息由站长提供，具体公告链接持续核对。",
              )}
            </p>
            <a
              href={text(data.sourceUrl, "https://www.snh48.com/")}
              target="_blank"
              rel="noreferrer"
            >
              查看官方来源 ↗
            </a>
          </section>
        </>
      )}
    </>
  );
}
