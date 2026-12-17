"use client";

import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import type { GalleryPublicData } from "@/lib/types";
import { galleryMediaProxyPath } from "@/lib/gallery-media-proxy";
import styles from "./GalleryWall.module.css";
import { LayeredPhoto } from "./LayeredPhoto";

const PAGE_SIZE = 24;
const GAP = 8;

type GalleryItem = GalleryPublicData["items"][number];
type GalleryRow = { items: GalleryItem[]; height: number };
type ImageState = { attempt: number; failed: boolean };

function retryUrl(url: string, attempt: number) {
  if (!attempt) return url;
  const target = new URL(url);
  target.searchParams.set("retry", String(attempt));
  return target.toString();
}

function srcSet(item: GalleryItem, attempt = 0) {
  return item.variants
    .map((variant) => `${retryUrl(variant.url, attempt)} ${variant.width}w`)
    .join(", ");
}

function fallbackUrl(item: GalleryItem, attempt = 0) {
  const url =
    item.variants[Math.min(1, item.variants.length - 1)]?.url ||
    item.variants[0]?.url ||
    "";
  return retryUrl(url, attempt);
}

function depthSource(item: GalleryItem, attempt = 0) {
  const variant =
    [...item.variants]
      .filter((candidate) => candidate.width <= 1600)
      .sort((left, right) => right.width - left.width)[0] ?? item.variants[0];
  const original = retryUrl(variant?.url ?? "", attempt);
  return galleryMediaProxyPath(original) ?? original;
}

function packRows(items: GalleryItem[], width: number): GalleryRow[] {
  if (!width) return [];
  const target = width < 540 ? 190 : width < 900 ? 220 : 270;
  const rows: GalleryRow[] = [];
  let current: GalleryItem[] = [];
  let ratios = 0;

  const finish = (row: GalleryItem[], rowRatios: number) => {
    const available = Math.max(1, width - GAP * (row.length - 1));
    const ideal = available / rowRatios;
    rows.push({
      items: row,
      height: ideal > target * 1.35 ? target * 1.35 : ideal,
    });
  };

  for (const item of items) {
    const ratio = Math.max(0.35, item.width / item.height);
    current.push(item);
    ratios += ratio;
    if (ratios * target >= width - GAP * (current.length - 1)) {
      finish(current, ratios);
      current = [];
      ratios = 0;
    }
  }
  if (current.length) finish(current, ratios);
  return rows;
}

export function GalleryWall({
  data,
  initialCategory,
}: {
  data: GalleryPublicData;
  initialCategory: string;
}) {
  const [category, setCategory] = useState(initialCategory);
  const [limit, setLimit] = useState(PAGE_SIZE);
  const [width, setWidth] = useState(1200);
  const [viewSize, setViewSize] = useState({ width: 0, height: 0 });
  const [activeId, setActiveId] = useState<string | null>(null);
  const [imageStates, setImageStates] = useState<Record<string, ImageState>>(
    {},
  );
  const wallRef = useRef<HTMLDivElement>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const returnFocus = useRef<HTMLElement | null>(null);

  const filtered = useMemo(
    () =>
      data.items.filter(
        (item) => category === "all" || item.categoryId === category,
      ),
    [category, data.items],
  );
  const shown = filtered.slice(0, limit);
  const rows = useMemo(() => packRows(shown, width), [shown, width]);
  const activeIndex = filtered.findIndex((item) => item.id === activeId);
  const active = activeIndex >= 0 ? filtered[activeIndex] : null;
  const photoRatio = active ? Math.max(0.35, active.width / active.height) : 1;
  const portraitCard = Boolean(active && photoRatio < 0.89);
  const maxPortraitCardHeight = Math.max(300, viewSize.height - 184);
  const portraitCardWidth = Math.max(
    176,
    Math.min(
      350,
      viewSize.width - 40,
      (maxPortraitCardHeight - 54) * photoRatio,
    ),
  );

  useLayoutEffect(() => {
    const node = wallRef.current;
    if (!node) return;
    const resize = () => setWidth(node.clientWidth);
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const sync = () => setViewSize({ width: innerWidth, height: innerHeight });
    sync();
    addEventListener("resize", sync);
    visualViewport?.addEventListener("resize", sync);
    return () => {
      removeEventListener("resize", sync);
      visualViewport?.removeEventListener("resize", sync);
    };
  }, []);

  useEffect(() => {
    const restore = () => {
      const value = new URL(window.location.href).searchParams.get("category");
      const valid = data.categories.some((item) => item.id === value);
      setCategory(valid ? value! : "all");
      setLimit(PAGE_SIZE);
    };
    window.addEventListener("popstate", restore);
    return () => window.removeEventListener("popstate", restore);
  }, [data.categories]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (active && !dialog.open) dialog.showModal();
    if (!active && dialog.open) dialog.close();
    return () => {
      if (dialog.open) dialog.close();
    };
  }, [active]);

  useEffect(() => {
    if (!active) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, [active]);

  useEffect(() => {
    if (!active) return;
    for (const index of [activeIndex - 1, activeIndex + 1]) {
      const neighbor = filtered[index];
      if (neighbor) new Image().src = fallbackUrl(neighbor);
    }
  }, [active, activeIndex, filtered]);

  const choose = (id: string) => {
    setCategory(id);
    setLimit(PAGE_SIZE);
    const url = new URL(window.location.href);
    if (id === "all") url.searchParams.delete("category");
    else url.searchParams.set("category", id);
    window.history.replaceState(null, "", url);
  };

  const open = (id: string, element: HTMLElement) => {
    returnFocus.current = element;
    setActiveId(id);
  };

  const close = () => {
    const target = returnFocus.current;
    dialogRef.current?.close();
    setActiveId(null);
    window.requestAnimationFrame(() => target?.focus());
  };

  const step = (amount: number) => {
    if (activeIndex < 0) return;
    const next = filtered[activeIndex + amount];
    if (next) setActiveId(next.id);
  };

  const retry = (id: string) =>
    setImageStates((current) => ({
      ...current,
      [id]: { attempt: (current[id]?.attempt || 0) + 1, failed: false },
    }));

  const fail = (id: string) =>
    setImageStates((current) => ({
      ...current,
      [id]: { attempt: current[id]?.attempt || 0, failed: true },
    }));

  return (
    <div className={styles.gallery}>
      <nav className={styles.filters} aria-label="影像分类">
        <button
          type="button"
          className={`${styles.filter} ${category === "all" ? styles.filterActive : ""}`}
          aria-pressed={category === "all"}
          onClick={() => choose("all")}
        >
          全部 <span>{data.total}</span>
        </button>
        {data.categories.map((item) => (
          <button
            type="button"
            key={item.id}
            className={`${styles.filter} ${category === item.id ? styles.filterActive : ""}`}
            aria-pressed={category === item.id}
            onClick={() => choose(item.id)}
          >
            {item.name} <span>{item.count}</span>
          </button>
        ))}
      </nav>

      {shown.length ? (
        <>
          <div ref={wallRef} className={styles.wall} aria-label="影像图墙">
            {rows.map((row, rowIndex) => (
              <div
                className={styles.row}
                style={{ height: row.height }}
                key={`${category}-${rowIndex}`}
              >
                {row.items.map((item) => {
                  const state = imageStates[item.id] || {
                    attempt: 0,
                    failed: false,
                  };
                  return (
                    <button
                      type="button"
                      key={item.id}
                      className={styles.card}
                      style={{
                        width: `${(item.width / item.height) * row.height}px`,
                      }}
                      aria-label={item.altText}
                      onClick={(event) =>
                        state.failed
                          ? retry(item.id)
                          : open(item.id, event.currentTarget)
                      }
                    >
                      {state.failed ? (
                        <span className={styles.imageError}>
                          图片暂时无法显示，点击重试
                        </span>
                      ) : (
                        <img
                          key={`${item.id}-${state.attempt}`}
                          src={fallbackUrl(item, state.attempt)}
                          srcSet={srcSet(item, state.attempt)}
                          sizes={
                            width < 540
                              ? "90vw"
                              : width < 900
                                ? "50vw"
                                : `${Math.round((item.width / item.height) * 24)}vw`
                          }
                          width={item.width}
                          height={item.height}
                          alt={item.altText}
                          loading={rowIndex < 1 ? "eager" : "lazy"}
                          decoding="async"
                          onError={() => fail(item.id)}
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
          {shown.length < filtered.length && (
            <button
              type="button"
              className={styles.loadMore}
              onClick={() => setLimit((current) => current + PAGE_SIZE)}
            >
              查看更多影像
              <small>
                {shown.length} / {filtered.length}
              </small>
            </button>
          )}
        </>
      ) : (
        <div className={styles.empty}>这个分类暂时没有公开影像。</div>
      )}

      <dialog
        ref={dialogRef}
        className={styles.viewer}
        aria-label={active ? `${active.altText}，全屏查看` : "查看照片"}
        onCancel={(event) => {
          event.preventDefault();
          close();
        }}
        onKeyDown={(event) => {
          if (event.key === "ArrowLeft") step(-1);
          if (event.key === "ArrowRight") step(1);
        }}
        onClick={(event) => {
          if (event.target === event.currentTarget) close();
        }}
      >
        {active && (
          <>
            <button
              type="button"
              className={styles.close}
              aria-label="关闭查看器"
              onClick={close}
            >
              <span aria-hidden="true">×</span>
            </button>
            <button
              type="button"
              className={`${styles.navButton} ${styles.previous}`}
              aria-label="上一张照片"
              disabled={activeIndex === 0}
              onClick={() => step(-1)}
            >
              <span aria-hidden="true">←</span>
            </button>
            <div
              className={`${styles.viewerCard} ${
                portraitCard
                  ? styles.viewerCardPortrait
                  : styles.viewerCardLandscape
              }`}
              style={
                {
                  "--card-width": portraitCard
                    ? `${portraitCardWidth}px`
                    : undefined,
                } as CSSProperties
              }
            >
              <div
                className={styles.viewerStage}
                onTouchStart={(event) => {
                  const touch = event.touches[0];
                  if (touch)
                    event.currentTarget.dataset.startX = String(touch.clientX);
                }}
                onTouchEnd={(event) => {
                  const start = Number(event.currentTarget.dataset.startX);
                  const end = event.changedTouches[0]?.clientX;
                  if (!end || !Number.isFinite(start)) return;
                  if (Math.abs(end - start) > 55) step(end < start ? 1 : -1);
                }}
              >
                {imageStates[active.id]?.failed ? (
                  <div className={styles.viewerError}>
                    <span>这张照片暂时无法显示。</span>
                    <button type="button" onClick={() => retry(active.id)}>
                      重新加载
                    </button>
                  </div>
                ) : (
                  <LayeredPhoto
                    key={`${active.id}-${imageStates[active.id]?.attempt || 0}`}
                    src={depthSource(
                      active,
                      imageStates[active.id]?.attempt || 0,
                    )}
                    srcSet={srcSet(
                      active,
                      imageStates[active.id]?.attempt || 0,
                    )}
                    sizes="calc(100vw - 136px)"
                    width={active.width}
                    height={active.height}
                    alt={active.altText}
                    depthUrl={galleryMediaProxyPath(active.depthUrl)}
                    depthStrength={active.depthStrength}
                    depthCutoff={active.depthCutoff}
                    depthStatus={active.depthStatus}
                    depthMode="gallery"
                    fit="contain"
                    fallback={
                      <div className={styles.viewerError}>
                        <span>这张照片暂时无法显示。</span>
                        <button type="button" onClick={() => retry(active.id)}>
                          重新加载
                        </button>
                      </div>
                    }
                  />
                )}
              </div>
              <div className={styles.info}>
                <span>
                  {String(activeIndex + 1).padStart(2, "0")} /{" "}
                  {String(filtered.length).padStart(2, "0")}
                </span>
                <div className={styles.meta}>
                  {active.credit && <span>摄影 · {active.credit}</span>}
                  {active.source && (
                    <a href={active.source} target="_blank" rel="noreferrer">
                      查看来源
                    </a>
                  )}
                </div>
              </div>
            </div>
            <button
              type="button"
              className={`${styles.navButton} ${styles.next}`}
              aria-label="下一张照片"
              disabled={activeIndex === filtered.length - 1}
              onClick={() => step(1)}
            >
              <span aria-hidden="true">→</span>
            </button>
          </>
        )}
      </dialog>
    </div>
  );
}
