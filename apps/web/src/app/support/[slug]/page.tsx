import { PhotoDepth } from "@/components/PhotoDepth";
import { Portrait } from "@/components/Portrait";
import type { Metadata } from "next";
import Link from "@/components/AlbumLink";
import { notFound } from "next/navigation";
import { getCopyPage, getItem, getPublishedSlugs } from "@/lib/api";
import { asRecord, formatDate, list, text } from "@/lib/data";

export const revalidate = 600;

export async function generateStaticParams() {
  return (await getPublishedSlugs("support")).map((slug) => ({ slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const copy = await getCopyPage("support-detail");
  try {
    const { slug } = await params;
    const item = await getItem("support", slug);
    return {
      title: item.title,
      description: text(asRecord(item.data).summary),
    };
  } catch {
    return { title: copy.metaFallbackTitle };
  }
}

export default async function SupportDetail({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  let item;
  try {
    item = await getItem("support", slug);
  } catch {
    notFound();
  }
  const data = asRecord(item.data);
  const copy = await getCopyPage("support-detail");
  return (
    <>
      <article className="hero support-detail tone-sky" data-enter="">
        <div>
          <Link className="back-link" href="/support">
            ← 返回应援中心
          </Link>
          <p className="eyebrow">
            {text(data.kind)} · {formatDate(text(data.date))} ·{" "}
            {text(data.state)}
          </p>
          <h1>{text(data.title, item.title)}</h1>
          <p>{text(data.summary)}</p>
          <div className="tag-row">
            {list(data.tags).map((tag) => (
              <span key={String(tag)}>{String(tag)}</span>
            ))}
          </div>
        </div>
        <PhotoDepth className="support-portrait" enter>
          <Portrait name="hearts" eager decorative />
        </PhotoDepth>
      </article>
      <section className="support-body section-pad">
        {text(data.guide) && (
          <div>
            <p className="eyebrow" data-copy-slot="guideEyebrow">
              {copy.guideEyebrow}
            </p>
            <h2 data-copy-slot="guideTitle">{copy.guideTitle}</h2>
            <p>{text(data.guide)}</p>
          </div>
        )}
        {text(data.publicOutcome) && (
          <div>
            <p className="eyebrow" data-copy-slot="outcomeEyebrow">
              {copy.outcomeEyebrow}
            </p>
            <h2 data-copy-slot="outcomeTitle">{copy.outcomeTitle}</h2>
            <p>{text(data.publicOutcome)}</p>
          </div>
        )}
        <aside className="source-card">
          <span>信息边界</span>
          <p>本页不提供付款、报名、实时金额或个人名单。</p>
          <small>核对日期：{text(data.sourceCheckedAt)}</small>
          <a
            href={text(data.sourceUrl, "https://www.snh48.com/")}
            target="_blank"
            rel="noreferrer"
          >
            查看来源 ↗
          </a>
        </aside>
      </section>
    </>
  );
}
