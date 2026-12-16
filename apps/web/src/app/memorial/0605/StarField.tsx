import { useEffect, useRef, useState } from "react";
import { createSky, sizes } from "./sky";
import stars from "./stars.json";
import styles from "./memorial.module.css";

function Finder({ close }: { close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [query, setQuery] = useState("");
  const [selected, select] = useState("");
  const search = query.normalize("NFKC").trim().toLowerCase();
  const matches = search
    ? stars.filter(({ name }) =>
        name.normalize("NFKC").toLowerCase().includes(search),
      )
    : [];
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const element = dialog.current!;
    element.showModal();
    input.current?.focus();
    return () => element.close();
  }, []);

  return (
    <dialog
      ref={dialog}
      aria-label="找名字"
      className={styles.dialog}
      onCancel={close}
      onClick={(event) => {
        if (event.target === event.currentTarget) close();
      }}
    >
      {selected ? (
        <div className={styles.found}>
          <strong role="status">{selected}</strong>
          <button autoFocus onClick={close}>
            返回星海
          </button>
        </div>
      ) : (
        <div className={styles.finder}>
          <div className={styles.form}>
            <input
              ref={input}
              type="search"
              aria-label="搜索昵称"
              placeholder="输入昵称或其中几个字"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(event) => {
                if (
                  event.key === "Enter" &&
                  !event.nativeEvent.isComposing &&
                  matches.length === 1
                )
                  select(matches[0]!.name);
              }}
            />
            <button onClick={close}>关闭</button>
          </div>
          <div role="status" className={styles.count}>
            {search &&
              (matches.length
                ? `找到 ${matches.length} 个名字`
                : "没有找到，试试更短的关键词")}
          </div>
          <div className={styles.results} key={search}>
            {matches.map(({ name }) => (
              <button key={name} onClick={() => select(name)}>
                {name}
              </button>
            ))}
          </div>
        </div>
      )}
    </dialog>
  );
}

function StillNames() {
  const [batchSize] = useState(() =>
    window.matchMedia("(max-width: 640px), (max-height: 600px)").matches
      ? 10
      : 20,
  );
  const [page, setPage] = useState(0);
  const total = Math.ceil(stars.length / batchSize);
  return (
    <div className={styles.still}>
      <div
        className={styles.names}
        key={page}
        tabIndex={0}
        aria-label="本批昵称"
      >
        {stars
          .slice(page * batchSize, (page + 1) * batchSize)
          .map(({ name, tier }) => (
            <span key={name} style={{ fontSize: sizes[tier] }}>
              {name}
            </span>
          ))}
      </div>
      <div className={styles.pages}>
        <button onClick={() => setPage((page + total - 1) % total)}>
          上一批
        </button>
        <span aria-live="polite">
          {page + 1} / {total}
        </span>
        <button onClick={() => setPage((page + 1) % total)}>下一批</button>
      </div>
    </div>
  );
}

export function StarField() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [paused, pause] = useState(false);
  const [finding, find] = useState(false);
  const [still, setStill] = useState(false);
  const sky = useRef<ReturnType<typeof createSky> | null>(null);
  const searchButton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () =>
      setStill(media.matches || !canvas.current?.getContext("2d"));
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    const context = canvas.current?.getContext("2d");
    if (!context || still) return;
    const controller = createSky(context, stars);
    sky.current = controller;
    return () => {
      controller.destroy();
      sky.current = null;
    };
  }, [still]);

  useEffect(() => {
    sky.current?.setPaused(paused || finding);
  }, [paused, finding, still]);

  return (
    <div className={styles.sky}>
      <canvas
        ref={canvas}
        className={styles.field}
        hidden={still}
        aria-hidden="true"
      />
      {still && <StillNames />}
      <div className={styles.controls}>
        {!still && (
          <button
            onClick={() => pause(!paused)}
            aria-label={paused ? "继续播放" : "暂停播放"}
          >
            <svg
              width="18"
              height="18"
              viewBox="0 0 20 20"
              fill="currentColor"
              aria-hidden="true"
            >
              <path
                d={paused ? "M5 2L18 10L5 18Z" : "M4 3H8V17H4ZM12 3H16V17H12Z"}
              />
            </svg>
          </button>
        )}
        <button ref={searchButton} onClick={() => find(true)}>
          <svg
            width="19"
            height="19"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            aria-hidden="true"
          >
            <circle cx="10" cy="10" r="7" />
            <path d="M15 15L22 22" />
          </svg>
          找名字
        </button>
      </div>
      <h1 className={styles.message}>聚沙成塔，我们一起！</h1>
      {finding && (
        <Finder
          close={() => {
            find(false);
            searchButton.current?.focus();
          }}
        />
      )}
    </div>
  );
}
