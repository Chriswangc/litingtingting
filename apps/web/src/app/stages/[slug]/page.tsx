import { PhotoDepth } from "@/components/PhotoDepth";
import { Portrait } from "@/components/Portrait";
import type { Metadata } from "next";
import Link from "@/components/AlbumLink";
import { notFound } from "next/navigation";
import { getItem, getPublishedSlugs } from "@/lib/api";
import { asRecord, formatDate, list, text } from "@/lib/data";
import { MediaImage } from "@/components/MediaImage";
import { StageClips } from "@/components/StageClips";

export const revalidate = 600;

export async function generateStaticParams() {
  return (await getPublishedSlugs("stages")).map((slug) => ({ slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  try {
    const { slug } = await params;
    const item = await getItem("stages", slug);
    return {
      title: item.title,
      description: text(asRecord(item.data).summary).slice(0, 140),
    };
  } catch {
    return { title: "舞台记录" };
  }
}

function isBilibiliUrl(value: string) {
  try {
    const hostname = new URL(value).hostname;
    return hostname === "bilibili.com" || hostname.endsWith(".bilibili.com");
  } catch {
    return false;
  }
}

export default async function StageDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  let item;
  try {
    item = await getItem("stages", slug);
  } catch {
    notFound();
  }
  if (!item) notFound();
  const data = asRecord(item.data);
  const sourceUrl = text(data.sourceUrl);
  return (
    <>
      <article className="hero detail-hero tone-sky" data-enter="">
        <div className="detail-hero-copy">
          <Link className="back-link" href="/stages">
            ← 返回舞台记录
          </Link>
          <p className="eyebrow">
            {text(data.production)} · {formatDate(text(data.date))}
          </p>
          <h1>{text(data.title, item.title)}</h1>
          <p>{text(data.summary)}</p>
          <div className="tag-row">
            {list(data.tags).map((tag) => (
              <span key={String(tag)}>{String(tag)}</span>
            ))}
          </div>
        </div>
        <PhotoDepth className="detail-hero-art" enter>
          <MediaImage
            item={item}
            mediaId={String(data.coverMediaId || "")}
            eager
            fallback={<Portrait name="amber" eager decorative />}
          />
        </PhotoDepth>
      </article>
      <StageClips
        clips={list(data.clips)}
        info={{
          title: text(data.title, item.title),
          summary: text(data.summary),
          date: formatDate(text(data.date)),
          production: text(data.production),
          appearance: text(data.appearance),
          unit: text(data.unit),
          venue: text(data.venue),
          songs: list(data.songs).map(String),
          tags: list(data.tags).map(String),
        }}
      />
      <section className="detail-facts section-pad">
        <dl>
          <div>
            <dt>日期</dt>
            <dd>{formatDate(text(data.date))}</dd>
          </div>
          <div>
            <dt>公演 / 活动</dt>
            <dd>{text(data.production)}</dd>
          </div>
          <div>
            <dt>出演类型</dt>
            <dd>{text(data.appearance)}</dd>
          </div>
          <div>
            <dt>Unit</dt>
            <dd>{text(data.unit, "未记录")}</dd>
          </div>
          {text(data.venue) && (
            <div>
              <dt>场地</dt>
              <dd>{text(data.venue)}</dd>
            </div>
          )}
        </dl>
      </section>
      <section className="detail-body section-pad">
        <div>
          <p className="eyebrow">SETLIST / 曲目</p>
          <h2>这一场唱了什么</h2>
          {list(data.songs).length ? (
            <ol className="setlist">
              {list(data.songs).map((song, index) => (
                <li key={String(song)}>
                  <span>{String(index + 1).padStart(2, "0")}</span>
                  <strong>{String(song)}</strong>
                </li>
              ))}
            </ol>
          ) : (
            <div className="inline-empty">曲目与站位等待有明确来源的补充。</div>
          )}
        </div>
        <aside className="source-card">
          <span>资料依据</span>
          <p>{text(data.sourceNote, "公开舞台资料")}</p>
          <small>核对日期：{text(data.sourceCheckedAt)}</small>
          {!isBilibiliUrl(sourceUrl) && (
            <a
              href={sourceUrl || "https://www.snh48.com/"}
              target="_blank"
              rel="noreferrer"
            >
              查看来源 ↗
            </a>
          )}
        </aside>
      </section>
      <section className="stage-gallery-return section-pad">
        <header className="section-header">
          <div>
            <p className="eyebrow">STILLS / 返图</p>
            <h2>现场留影</h2>
          </div>
        </header>
        <div className="detail-media-grid">
          {list(data.mediaIds).map((id) => (
            <figure key={String(id)}>
              <MediaImage item={item} mediaId={String(id)} />
            </figure>
          ))}
          {!list(data.mediaIds).length && (
            <div className="empty-state empty-state--cat">
              <span>噜噜说：这里还在等授权照片。</span>
            </div>
          )}
        </div>
      </section>
    </>
  );
}
