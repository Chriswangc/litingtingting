"use client";

import { useEffect, useState } from "react";
import type { TimelineChronology, TimelineEvent, TimelineImage } from "@/lib/types";

function dateParts(value: string) {
  const [year, month, day] = value.split("-");
  return { year, month, day, display: `${year}.${month}.${day}` };
}

function srcSet(media: TimelineImage, format: string) {
  return media.derivatives
    .filter((variant) => variant.format === format)
    .sort((a, b) => a.width - b.width)
    .map((variant) => `${variant.url} ${variant.width}w`)
    .join(", ");
}

function TimelinePhoto({ media }: { media: TimelineImage }) {
  const [failed, setFailed] = useState(false);
  const avif = srcSet(media, "avif");
  const webp = srcSet(media, "webp");
  const fallback =
    media.derivatives.find((variant) => variant.format === "webp") ||
    media.derivatives.find((variant) => variant.format === "jpeg") ||
    media.derivatives[0];

  if (failed || !fallback) {
    return (
      <div className="timeline-photo timeline-photo--unavailable" role="status">
        这张照片暂时无法显示
      </div>
    );
  }

  return (
    <div className="timeline-photo">
      <picture>
        {avif && <source type="image/avif" srcSet={avif} sizes="(max-width: 767px) calc(100vw - 98px), (max-width: 1279px) 38vw, 500px" />}
        {webp && <source type="image/webp" srcSet={webp} sizes="(max-width: 767px) calc(100vw - 98px), (max-width: 1279px) 38vw, 500px" />}
        <img src={fallback.url} alt={media.altText} loading="lazy" decoding="async" onError={() => setFailed(true)} />
      </picture>
    </div>
  );
}

function TimelineEventItem({ event, index }: { event: TimelineEvent; index: number }) {
  const date = dateParts(event.date);
  const checkedDate = event.sourceCheckedAt.replaceAll("-", ".");
  const side = index % 2 === 0 ? "left" : "right";
  const milestone = event.category === "出道" || event.category === "升格";

  return (
    <li
      className={`timeline-event timeline-event--${side}${milestone ? " timeline-event--milestone" : ""}`}
      id={event.anchor}
      data-timeline-event
    >
      <span className="timeline-node" aria-hidden="true" />
      <span className="timeline-connector" aria-hidden="true" />
      <article className="timeline-event__article">
        <div className="timeline-event__meta">
          <time dateTime={event.date}>{date.display}</time>
          <span>{event.category}</span>
        </div>
        <h4>{event.title}</h4>
        <p>{event.summary}</p>
        <div className="timeline-event__source">
          <a href={event.sourceUrl} target="_blank" rel="noreferrer">
            查看资料出处 <span aria-hidden="true">↗</span>
          </a>
          <span>{checkedDate} 核对</span>
        </div>
        {event.media && <TimelinePhoto media={event.media} />}
      </article>
    </li>
  );
}

export function TimelineChronicle({ data }: { data: TimelineChronology }) {
  useEffect(() => {
    const events = Array.from(document.querySelectorAll<HTMLElement>("[data-timeline-event]"));
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || !("IntersectionObserver" in window)) return;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const element = entry.target as HTMLElement;
          element.classList.remove("timeline-event--pending");
          element.classList.add("timeline-event--entering");
          observer.unobserve(element);
        }
      },
      { rootMargin: "0px 0px -10% 0px", threshold: [0.08, 0.18] },
    );

    for (const element of events) {
      const rect = element.getBoundingClientRect();
      if (rect.top < window.innerHeight * 0.9) continue;
      element.classList.add("timeline-event--pending");
      observer.observe(element);
    }

    return () => observer.disconnect();
  }, []);

  const positionByAnchor = new Map(data.items.map((event, index) => [event.anchor, index]));

  return (
    <div className="timeline-chronicle">
      <span className="timeline-axis" aria-hidden="true" />
      {data.years.map((year) => {
        const events = data.items.filter((event) => event.year === year.year);
        return (
          <section className="timeline-year" key={year.year} aria-labelledby={year.anchor}>
            <h3 className="timeline-year__heading">
              <a className="timeline-year__label" id={year.anchor} href={`#${year.firstEventAnchor}`}>
                <strong>{year.year}</strong>
                <span>{year.count} 条记录</span>
              </a>
            </h3>
            <ol className="timeline-events">
              {events.map((event) => (
                <TimelineEventItem key={event.id} event={event} index={positionByAnchor.get(event.anchor) || 0} />
              ))}
            </ol>
          </section>
        );
      })}
    </div>
  );
}
