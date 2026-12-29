import { PhotoDepth } from "@/components/PhotoDepth";
import { Portrait } from "@/components/Portrait";
import type { Metadata } from "next";
import Link from "@/components/AlbumLink";
import { notFound } from "next/navigation";
import { getCopyPage, getItem, getPublishedSlugs } from "@/lib/api";
import { asRecord, formatDate, list, text } from "@/lib/data";
import { MediaImage } from "@/components/MediaImage";

export const revalidate = 600;

export async function generateStaticParams() {
  return (await getPublishedSlugs("topics")).map((slug) => ({ slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const copy = await getCopyPage("topic-detail");
  try {
    const { slug } = await params;
    const item = await getItem("topics", slug);
    return {
      title: item.title,
      description: text(asRecord(item.data).headline),
    };
  } catch {
    return { title: copy.metaFallbackTitle };
  }
}

export default async function TopicPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  let item;
  try {
    item = await getItem("topics", slug);
  } catch {
    notFound();
  }
  const data = asRecord(item.data);
  const copy = await getCopyPage("topic-detail");
  return (
    <>
      <section className="hero topic-hero" data-enter="">
        <div className="topic-hero-copy">
          <Link className="back-link" href="/">
            ← 返回首页
          </Link>
          <p className="eyebrow">
            {text(data.kind)} · {formatDate(text(data.date))}
          </p>
          <h1>{text(data.headline)}</h1>
          <p>{text(data.intro)}</p>
        </div>
        <PhotoDepth className="topic-hero-art" enter>
          <MediaImage
            item={item}
            mediaId={String(list(data.mediaIds)[0] || "")}
            eager
            fallback={<Portrait name="blue" eager decorative />}
          />
        </PhotoDepth>
      </section>
      <section className="topic-timeline section-pad">
        <header className="section-header">
          <div>
            <p className="eyebrow" data-copy-slot="milestonesEyebrow">
              {copy.milestonesEyebrow}
            </p>
            <h2>
              {text(data.kind)}
              <span data-copy-slot="milestonesSuffix">
                {copy.milestonesSuffix}
              </span>
            </h2>
          </div>
        </header>
        <ol>
          {list(data.milestone).map((entry, index) => {
            const value = entry as Record<string, unknown>;
            return (
              <li key={String(value.date) + String(value.title)}>
                <span>{String(index + 1).padStart(2, "0")}</span>
                <time>{formatDate(text(value.date))}</time>
                <div>
                  <h2>{text(value.title)}</h2>
                  <p>{text(value.text)}</p>
                </div>
              </li>
            );
          })}
        </ol>
      </section>
      <section className="source-note section-pad">
        <span data-copy-slot="sourceLabel">{copy.sourceLabel}</span>
        <p>{text(data.sourceNote)}</p>
        <a
          href={text(data.sourceUrl, "https://www.snh48.com/")}
          target="_blank"
          rel="noreferrer"
        >
          官方来源 ↗
        </a>
      </section>
    </>
  );
}
