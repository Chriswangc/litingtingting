import Link from "@/components/AlbumLink";
import { Arrow } from "@/components/ArchiveArt";
import { MediaImage } from "@/components/MediaImage";
import { MemorialTicket, ticketStyles } from "@/components/MemorialTicket";
import { Portrait } from "@/components/Portrait";
import { HeroVinyl } from "@/components/HeroVinyl";
import { HomePointerDepth } from "@/components/HomePointerDepth";
import { getHome } from "@/lib/api";
import { asRecord, formatDate, itemHref, list, text } from "@/lib/data";
import { PhotoDepth } from "@/components/PhotoDepth";
import { findMedia } from "@/lib/media";
import { ticketMessage } from "@/lib/memorial";
import { tracks, trackNumber } from "@/lib/tracks";
import type { ReactNode } from "react";
import type { Metadata } from "next";
import { getCopyPage } from "@/lib/api";

export const revalidate = 600;

export async function generateMetadata(): Promise<Metadata> {
  const site = await getCopyPage("site");
  return { title: { absolute: site.metaTitle! }, description: site.metaDescription };
}

function More({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="link more">
      {children}
      <Arrow />
    </Link>
  );
}
function Chapter({
  index,
  english,
  children,
}: {
  index: number;
  english: string;
  children: ReactNode;
}) {
  const track = tracks[index]!;
  return (
    <section
      className={"spread chapter-" + track.id}
      id={track.id}
      aria-labelledby={track.id + "-title"}
      data-moment={index === 1 ? "word-highlight" : undefined}
    >
      <div className="wrap">
        <h2 id={track.id + "-title"}>
          <span className="folio">
            {trackNumber(index)} <i /> {english}
          </span>
          {track.title}
        </h2>
        {children}
      </div>
    </section>
  );
}
function Stars() {
  return (
    <svg
      className="two-stars"
      width="44"
      height="41"
      viewBox="0 0 44 41"
      fill="currentColor"
      aria-hidden="true"
    >
      <path d="M17 3Q18 21 34 22Q18 23 17 41Q16 23 0 22Q16 21 17 3M36 0Q36 8 44 9Q36 10 36 18Q35 10 28 9Q35 8 36 0" />
    </svg>
  );
}
function Sleeve({ children }: { children: ReactNode }) {
  return (
    <PhotoDepth className="lp-art hero__art">
      <HeroVinyl index={0} />
      <div className="jacket" aria-hidden="true" />
      {children}
      <div className="sleeve-ink" aria-hidden="true">
        <div className="jacket-top">
          <span>SNH48</span>
          <span>STEREO</span>
        </div>
        <Stars />
        <div className="jacket-base">
          <span>TEAM SII</span>
          <span>
            23<sup>RD</sup> GENERATION
          </span>
        </div>
      </div>
    </PhotoDepth>
  );
}

export default async function HomePage() {
  const [home, copy] = await Promise.all([getHome(), getCopyPage("home")]);
  const profile = home.profile ? asRecord(home.profile.data) : {};
  const stage = home.stages[0];
  const performance = stage ? asRecord(stage.data) : {};
  const photos = home.gallery
    .flatMap((item) =>
      list(asRecord(item.data).items).map((entry) => ({
        item,
        media: findMedia(item, text(entry.mediaId)),
      })),
    )
    .filter(
      ({ media }) =>
        media?.rightsStatus === "AUTHORIZED" && media.derivatives.length,
    )
    .slice(0, 3);
  const quote = home.quotes[0] ? asRecord(home.quotes[0].data) : null;
  const guide = home.guides[0] ? asRecord(home.guides[0].data) : null;
  const steps = guide ? list(guide.steps).slice(0, 3) : [];
  const dates = [
    ["生日", text(profile.birthDate, "2004-02-08")],
    ["出道", text(profile.debutDate, "2025-09-23")],
    ["升格", text(profile.promotedDate, "2026-02-08")],
  ] as const;
  return (
    <>
      <HomePointerDepth />
      <section
        id="top"
        className="hero album-hero"
        data-enter=""
        aria-labelledby="artist"
      >
        <div className="wrap">
          <div className="hero-text">
            <div className="cover-copy">
              <p className="roster">
                <i aria-hidden="true">
                  <b />
                  <b />
                  <b />
                  <b />
                  <b />
                </i>
                SNH48 <span /> TEAM SII
              </p>
              <div className="mast">
                <h1 id="artist" data-enter-whole="">
                  李婷
                </h1>
                <svg
                  className="signature"
                  aria-hidden="true"
                  viewBox="0 0 250 128"
                  fill="currentColor"
                >
                  <g transform="rotate(-11 120 64)">
                    <text x="9" y="90" lang="en">
                      Li Ting
                    </text>
                    <path d="M211 21q1 19 17 20-16 1-17 20-1-19-17-20 16-1 17-20m20-10q1 10 10 11-9 1-10 11-1-10-10-11 9-1 10-11" />
                  </g>
                </svg>
              </div>
              <p className="hero__lead copy-lines" data-copy-slot="heroLead">{copy.heroLead}</p>
              <Link className="explore" href="/#profile">
                <svg aria-hidden="true" viewBox="0 0 50 50">
                  <path
                    d="M25 16v18m-8-8 8 8 8-8"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                  />
                </svg>
                探索她的故事
              </Link>
            </div>
            <Sleeve>
              <MediaImage
                item={home.profile}
                mediaId={text(profile.heroMediaId)}
                className="cover-photo"
                eager
                fallback={
                  <div className="guitar-cutout">
                    <Portrait
                      name="guitar"
                      sizes="(max-width: 960px) 90vw, (max-width: 1440px) 53vw, 760px"
                      eager
                    />
                  </div>
                }
              />
            </Sleeve>
          </div>
          <div className="lead-out" aria-hidden="true">
            <span>00</span>
            <i />
            09
          </div>
        </div>
      </section>

      <Chapter index={1} english="PROFILE">
        <div className="spread-copy">
          <p className="mo-wh__text">
            {text(profile.intro, "听听，SNH48 Team SII 成员。")
              .split(/(?<=[，。])/)
              .map((part, i) => (
                <span key={i}>{part}</span>
              ))}
          </p>
          <dl className="key-dates">
            {dates.map(([name, date]) => (
              <div key={name}>
                <dt>{name}</dt>
                <dd>{date.replaceAll("-", ".")}</dd>
              </div>
            ))}
          </dl>
          <More href="/about">完整人物档案</More>
        </div>
        <figure className="art-plate">
          <div className="portrait-print">
            <MediaImage
              item={home.profile}
              mediaId={text(profile.portraitMediaId)}
              layered
              fallback={
                <Portrait
                  name="knit"
                  layered
                  sizes="(max-width: 680px) 64vw, 440px"
                />
              }
            />
          </div>
        </figure>
      </Chapter>

      <Chapter index={2} english="TIMELINE">
        <div className="spread-copy">
          <div className="year-photo">
            <Portrait name="summer" sizes="(max-width: 680px) 75vw, 420px" />
            <svg
              className="year-type"
              viewBox="0 0 480 218"
              aria-label={
                "出道年份 " + text(profile.debutDate, "2025").slice(0, 4)
              }
              role="img"
            >
              <ellipse
                cx="236"
                cy="114"
                rx="237"
                ry="60"
                transform="rotate(-15 236 114)"
                stroke="currentColor"
                strokeWidth="1.5"
                fill="none"
              />
              <text x="202" y="169" textAnchor="middle" fill="currentColor">
                {text(profile.debutDate, "2025").slice(0, 4)}
              </text>
              <g transform="translate(383 15)">
                <Stars />
              </g>
            </svg>
          </div>
          <More href="/timeline">完整时间轴</More>
        </div>
        <div className="chapter-list">
          {home.timeline.slice(0, 3).map((entry) => {
            const data = asRecord(entry.data);
            return (
              <article key={entry.id}>
                <time>{formatDate(text(data.date))}</time>
                <h3>{text(data.title, entry.title)}</h3>
                <p>{text(data.summary)}</p>
              </article>
            );
          })}
          {!home.timeline.length && <p data-copy-slot="timelineEmpty" data-copy-optional>{copy.timelineEmpty}</p>}
        </div>
      </Chapter>

      <Chapter index={3} english="ON STAGE">
        <div className="spread-copy">
          {home.stages.slice(0, 3).map((entry) => (
            <Link className="track-entry" href={itemHref(entry)} key={entry.id}>
              <time>{formatDate(text(asRecord(entry.data).date))}</time>
              <strong>{entry.title}</strong>
              <Arrow />
            </Link>
          ))}
          {!stage && <p data-copy-slot="stageEmpty" data-copy-optional>{copy.stageEmpty}</p>}
          <More href="/stages">全部舞台</More>
        </div>
        <figure className="art-plate">
          <div className="stage-print">
            <MediaImage
              item={stage}
              mediaId={text(performance.coverMediaId)}
              layered
              fallback={<Portrait name="amber" layered />}
            />
          </div>
        </figure>
      </Chapter>

      <Chapter index={4} english="GALLERY">
        <div className="spread-copy">
          {!photos.length && <p data-copy-slot="galleryEmpty" data-copy-optional>{copy.galleryEmpty}</p>}
          <More href="/gallery">打开图库</More>
        </div>
        <figure className="contact-sheet">
          {(["cherries", "sunlight", "closeup"] as const).map((name, i) => (
            <div key={name}>
              <MediaImage
                item={photos[i]?.item}
                mediaId={photos[i]?.media?.id}
                fallback={
                  <Portrait
                    name={name}
                    sizes={
                      i === 0
                        ? "(max-width: 960px) 88vw, 48vw"
                        : "(max-width: 960px) 43vw, 32vw"
                    }
                  />
                }
              />
            </div>
          ))}
        </figure>
      </Chapter>
      <Chapter index={5} english="VIDEO">
        <div className="spread-copy">
          {home.videos.slice(0, 3).map((item) => (
            <Link className="track-entry" key={item.id} href="/videos">
              <time>{formatDate(text(asRecord(item.data).date))}</time>
              <strong>{item.title}</strong>
              <Arrow />
            </Link>
          ))}
          {!home.videos.length && (
            <p data-copy-slot="videoEmpty" data-copy-optional>{copy.videoEmpty}</p>
          )}
          <More href="/videos">浏览视频索引</More>
        </div>
        <figure className="video-print" aria-hidden="true">
          <Portrait name="studio" decorative />
          <i />
          <b>LI TING</b>
          <span>SNH48　·　TEAM SII</span>
          <i />
        </figure>
      </Chapter>
      <Chapter index={6} english="WORDS">
        <Portrait
          name="monochrome"
          className="words-print"
          decorative
          sizes="100vw"
        />
        <div className="spread-copy">
          {quote ? (
            <>
              <svg
                viewBox="0 0 280 52"
                className="sound-wave"
                aria-hidden="true"
              >
                {Array.from({ length: 56 }, (_, i) => {
                  const h = Math.round(
                    3 + Math.abs(Math.sin(i * 0.83) * Math.cos(i * 0.18)) * 44,
                  );
                  return (
                    <rect
                      key={i}
                      x={i * 5}
                      width={2}
                      height={h}
                      y={26 - h / 2}
                      rx={1}
                    />
                  );
                })}
              </svg>
              <p className="excerpt">{text(quote.text)}</p>
              <p className="provenance">
                {text(quote.context)}　{formatDate(text(quote.date))}
              </p>
            </>
          ) : (
            <p data-copy-slot="quoteEmpty" data-copy-optional>{copy.quoteEmpty}</p>
          )}
          <More href="/quotes">阅读更多记录</More>
        </div>
      </Chapter>
      <Chapter index={7} english="FAN GUIDE">
        <div className="spread-copy">
          <Portrait name="terrace" className="guide-print" />
          {guide && <p>{text(guide.summary)}</p>}
          <More href="/guide">打开入坑指南</More>
        </div>
        <div className="chapter-list">
          {steps.map((step, i) => (
            <article key={i}>
              <span>
                <svg
                  viewBox="0 0 56 56"
                  className="step-label"
                  aria-hidden="true"
                >
                  <circle
                    cx="28"
                    cy="28"
                    r="26"
                    stroke="currentColor"
                    strokeWidth="1.5"
                    fill="none"
                  />
                  <circle
                    cx="28"
                    cy="28"
                    r="22"
                    stroke="currentColor"
                    strokeWidth=".5"
                    fill="none"
                  />
                  <text
                    x="28"
                    y="34"
                    textAnchor="middle"
                    fontSize="18"
                    fill="currentColor"
                  >
                    {trackNumber(i + 1)}
                  </text>
                </svg>
              </span>
              <h3>{text(step.title)}</h3>
              <p>{text(step.body)}</p>
            </article>
          ))}
          {!steps.length && <p data-copy-slot="guideEmpty" data-copy-optional>{copy.guideEmpty}</p>}
        </div>
      </Chapter>
      <Chapter index={8} english="SUPPORT">
        <div className="spread-copy">
          {home.support.slice(0, 2).map((entry) => (
            <Link key={entry.id} className="track-entry" href={itemHref(entry)}>
              <time>{formatDate(text(asRecord(entry.data).date))}</time>
              <strong>{entry.title}</strong>
              <Arrow />
            </Link>
          ))}
          {!home.support.length && <p data-copy-slot="supportEmpty" data-copy-optional>{copy.supportEmpty}</p>}
          <More href="/support">查看全部公告</More>
        </div>
        <figure className="support-print" aria-hidden="true">
          <Portrait name="hearts" decorative />
          <svg viewBox="0 0 600 480" fill="none">
            <path
              d="M0 0 264 228Q300 258 336 228L600 0M0 480 229 200M600 480 371 200"
              stroke="white"
              strokeOpacity=".32"
              strokeWidth="2"
            />
            <g transform="translate(246 50) scale(.68)">
              <circle cx="300" cy="232" r="43" fill="#ffcf49" />
              <path
                d="M300 201Q301 231 331 232Q301 233 300 263Q299 233 269 232Q299 231 300 201"
                fill="#1648ba"
              />
              <text
                x="300"
                y="384"
                textAnchor="middle"
                fill="white"
                transform="rotate(-7 300 360)"
              >
                For Ting
              </text>
            </g>
          </svg>
        </figure>
      </Chapter>
      <Chapter index={9} english="MEMORIAL">
        <div className="spread-copy">
          <p>作品展演 · 李婷</p>
          <p>{ticketMessage}</p>
          <Link href={tracks[9].path} className="btn btn--primary">
            进入纪念专题
            <Arrow />
          </Link>
        </div>
        <figure className="ticket-plate">
          <Portrait name="blue" className="ticket-backdrop" decorative />
          <Link
            href={tracks[9].path}
            className={ticketStyles.preview}
            aria-label="查看李婷 0605 纪念门票"
          >
            <MemorialTicket lazy />
          </Link>
        </figure>
      </Chapter>
    </>
  );
}
