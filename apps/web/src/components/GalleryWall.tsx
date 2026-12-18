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
import {
  forgetCachedImage,
  rememberCachedImage,
} from "@/lib/client-image-cache";
import styles from "./GalleryWall.module.css";
import { LayeredPhoto } from "./LayeredPhoto";

const PAGE_SIZE = 24;
const GAP = 8;

type GalleryItem = GalleryPublicData["items"][number];
type GalleryRow = { items: GalleryItem[]; height: number };
type ImageState = {
  attempt: number;
  failed: boolean;
  retrying: boolean;
  loaded: boolean;
};

const idleImageState: ImageState = {
  attempt: 0,
  failed: false,
  retrying: false,
  loaded: false,
};
const autoRetryDelays = [600, 1500];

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

function thumbnailUrl(item: GalleryItem, attempt = 0) {
  const variant =
    [...item.variants]
      .filter((candidate) => candidate.width <= 480)
      .sort((left, right) => right.width - left.width)[0] ?? item.variants[0];
  return retryUrl(variant?.url ?? "", attempt);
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
  const retryTimers = useRef(new Map<string, ReturnType<typeof setTimeout>>());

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
  const activeImageState = active
    ? imageStates[active.id] || idleImageState
    : idleImageState;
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

  useEffect(
    () => () => {
      for (const timer of retryTimers.current.values()) clearTimeout(timer);
      retryTimers.current.clear();
    },
    [],
  );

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

  const clearRetry = (id: string) => {
    const timer = retryTimers.current.get(id);
    if (timer) clearTimeout(timer);
    retryTimers.current.delete(id);
  };

  const retry = (id: string) => {
    clearRetry(id);
    setImageStates((current) => ({
      ...current,
      [id]: {
        attempt: (current[id]?.attempt || 0) + 1,
        failed: false,
        retrying: false,
        loaded: false,
      },
    }));
  };

  const loaded = (id: string, source: string) => {
    rememberCachedImage(source);
    setImageStates((current) => ({
      ...current,
      [id]: {
        attempt: current[id]?.attempt || 0,
        failed: false,
        retrying: false,
        loaded: true,
      },
    }));
  };

  const fail = (id: string, attempt: number, source: string) => {
    forgetCachedImage(source);
    clearRetry(id);
    if (attempt < autoRetryDelays.length) {
      setImageStates((current) => ({
        ...current,
        [id]: {
          attempt,
          failed: false,
          retrying: true,
          loaded: false,
        },
      }));
      const timer = setTimeout(
        () => {
          retryTimers.current.delete(id);
          setImageStates((current) => ({
            ...current,
            [id]: {
              attempt: attempt + 1,
              failed: false,
              retrying: false,
              loaded: false,
            },
          }));
        },
        autoRetryDelays[attempt],
      );
      retryTimers.current.set(id, timer);
      return;
    }
    setImageStates((current) => ({
      ...current,
      [id]: {
        attempt,
        failed: true,
        retrying: false,
        loaded: false,
      },
    }));
  };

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
                {row.items.map((item, itemIndex) => {
                  const state = imageStates[item.id] || idleImageState;
                  const source = thumbnailUrl(item, state.attempt);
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
                        <>
                          {(!state.loaded || state.retrying) && (
                            <span
                              className={styles.imagePlaceholder}
                              aria-hidden="true"
                            />
                          )}
                          {!state.retrying && (
                            <img
                              key={`${item.id}-${state.attempt}`}
                              src={source}
                              width={item.width}
                              height={item.height}
                              alt={item.altText}
                              loading={rowIndex < 1 ? "eager" : "lazy"}
                              fetchPriority={
                                rowIndex === 0 && itemIndex === 0
                                  ? "high"
                                  : "auto"
                              }
                              decoding="async"
                              data-loaded={state.loaded ? "true" : "false"}
                              onLoad={() => loaded(item.id, source)}
                              onError={() =>
                                fail(item.id, state.attempt, source)
                              }
                            />
                          )}
                        </>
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
                {activeImageState.failed ? (
                  <div className={styles.viewerError}>
                    <span>这张照片暂时无法显示。</span>
                    <button type="button" onClick={() => retry(active.id)}>
                      重新加载
                    </button>
                  </div>
                ) : activeImageState.retrying ? (
                  <div className={styles.viewerLoading} role="status">
                    正在重新加载…
                  </div>
                ) : (
                  <LayeredPhoto
                    key={`${active.id}-${activeImageState.attempt}`}
                    src={depthSource(
                      active,
                      activeImageState.attempt,
                    )}
                    srcSet={srcSet(
                      active,
                      activeImageState.attempt,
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
                    onImageLoad={(source) => loaded(active.id, source)}
                    onImageError={(source) =>
                      fail(active.id, activeImageState.attempt, source)
                    }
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
