"use client";

import { bilibiliPlaybackUrl } from "@liting/contracts";
import { text } from "@/lib/data";
import { useEffect, useRef, useState } from "react";

type PlayableClip = {
  id: string;
  title: string;
  playerUrl: string;
  credit: string;
  note: string;
  sourceUrl: string;
};

function isHttpUrl(value: unknown): value is string {
  if (typeof value !== "string" || !value) return false;
  try {
    return ["http:", "https:"].includes(new URL(value).protocol);
  } catch {
    return false;
  }
}

function isMobileDevice() {
  if (typeof navigator === "undefined") return false;
  return (
    /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)
  );
}

export type StageClipInfo = {
  title: string;
  summary: string;
  date: string;
  production: string;
  appearance: string;
  unit: string;
  venue: string;
  songs: string[];
  tags: string[];
};

function StageClipCard({ clip }: { clip: PlayableClip }) {
  const deviceRef = useRef<HTMLDivElement>(null);
  const [started, setStarted] = useState(false);
  const [mobileDevice, setMobileDevice] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    setMobileDevice(isMobileDevice());
  }, []);

  useEffect(() => {
    const sync = () =>
      setFullscreen(document.fullscreenElement === deviceRef.current);
    document.addEventListener("fullscreenchange", sync);
    return () => document.removeEventListener("fullscreenchange", sync);
  }, []);

  useEffect(() => {
    if (!expanded) return;
    const previousOverflow = document.body.style.overflow;
    const close = (event: KeyboardEvent) => {
      if (event.key === "Escape") setExpanded(false);
    };
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", close);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", close);
    };
  }, [expanded]);

  const toggleFullscreen = async () => {
    if (expanded) {
      setExpanded(false);
      return;
    }
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else if (deviceRef.current?.requestFullscreen) {
        await deviceRef.current.requestFullscreen();
      } else {
        setExpanded(true);
      }
    } catch {
      setFullscreen(false);
      setExpanded(true);
    }
  };

  const startPlayback = () => {
    setStarted(true);
  };

  return (
    <figure className="stage-clip" id={clip.id}>
      <div
        className={`stage-clip__device${expanded ? " is-expanded" : ""}`}
        ref={deviceRef}
      >
        <div className="stage-clip__phone-bar">
          <span>
            <i aria-hidden="true" />
            官方内嵌 · 有声
          </span>
          <span className="stage-clip__island" aria-hidden="true" />
          {started ? (
            <button type="button" onClick={toggleFullscreen}>
              {fullscreen || expanded ? "退出全屏" : "全屏"}
            </button>
          ) : (
            <span className="stage-clip__phone-bar-spacer" aria-hidden="true" />
          )}
        </div>
        <div className="stage-clip__frame">
          {!started ? (
            mobileDevice ? (
              <a
                className="stage-clip__start"
                href={clip.sourceUrl}
                target="_blank"
                rel="noreferrer"
                aria-label={`在哔哩哔哩播放舞台直拍：${clip.title}`}
              >
                <span className="stage-clip__start-icon" aria-hidden="true" />
                <span>
                  <strong>在哔哩哔哩播放</strong>
                  <small>移动端由 B 站官方页面提供播放</small>
                </span>
              </a>
            ) : (
              <button
                className="stage-clip__start"
                type="button"
                onClick={startPlayback}
                aria-label={`播放舞台直拍：${clip.title}`}
              >
                <span className="stage-clip__start-icon" aria-hidden="true" />
                <span>
                  <strong>播放舞台直拍</strong>
                  <small>官方内嵌播放器 · 点击即有声音</small>
                </span>
              </button>
            )
          ) : (
            <>
              <iframe
                src={clip.playerUrl}
                title={`哔哩哔哩舞台直拍：${clip.title}`}
                loading="eager"
                allow="autoplay; encrypted-media"
                sandbox="allow-scripts allow-same-origin allow-forms allow-presentation"
                referrerPolicy="strict-origin-when-cross-origin"
              />
              <div className="stage-clip__click-guard" aria-hidden="true" />
              <button
                className="stage-clip__native-fullscreen"
                type="button"
                onClick={toggleFullscreen}
                aria-label={fullscreen || expanded ? "退出全屏" : "全屏"}
              />
            </>
          )}
        </div>
      </div>
    </figure>
  );
}

export function StageClips({
  clips,
  info,
}: {
  clips: unknown[];
  info: StageClipInfo;
}) {
  const playable = clips.flatMap((entry, index) => {
    const clip = (entry && typeof entry === "object" ? entry : {}) as Record<
      string,
      unknown
    >;
    const playerUrl =
      typeof clip.playerUrl === "string"
        ? bilibiliPlaybackUrl(clip.playerUrl, { muted: false })
        : null;
    if (!playerUrl) return [];
    const bvid = new URL(playerUrl).searchParams.get("bvid");
    const sourceUrl = isHttpUrl(clip.sourceUrl)
      ? clip.sourceUrl
      : bvid
        ? `https://www.bilibili.com/video/${bvid}`
        : "";
    return [
      {
        id: `stage-clip-${index + 1}`,
        title: text(clip.title, `舞台直拍 ${index + 1}`),
        playerUrl,
        credit: text(clip.credit),
        note: text(clip.note),
        sourceUrl,
      },
    ];
  });
  if (!playable.length) return null;
  const primarySourceUrl =
    playable.find((clip) => clip.sourceUrl)?.sourceUrl || "";
  const credits = [
    ...new Set(playable.map((clip) => clip.credit).filter(Boolean)),
  ];
  const facts = [
    { label: "日期", value: info.date },
    { label: "公演 / 活动", value: info.production },
    { label: "出演类型", value: info.appearance },
    { label: "Unit", value: info.unit },
    { label: "场地", value: info.venue },
  ].filter((fact) => fact.value);

  return (
    <section
      className="stage-clips section-pad"
      aria-labelledby="stage-clips-title"
    >
      <header className="stage-clips__header">
        <div>
          <p className="eyebrow">LIVE CLIPS / 舞台直拍</p>
          <h2 id="stage-clips-title">把这一场，留在镜头里。</h2>
        </div>
      </header>
      <div
        className={`stage-clips__layout${playable.length > 1 ? " has-multiple" : ""}`}
      >
        <div
          className={`stage-clips__grid${playable.length === 1 ? " is-single" : ""}`}
        >
          {playable.map((clip) => (
            <StageClipCard clip={clip} key={clip.id} />
          ))}
        </div>
        <aside className="stage-clip-info" aria-label="舞台介绍">
          <p className="eyebrow">STAGE FILE / 舞台档案</p>
          <h3>{info.title}</h3>
          {primarySourceUrl && (
            <a
              className="stage-clips__bilibili-link"
              href={primarySourceUrl}
              target="_blank"
              rel="noreferrer"
            >
              去哔哩哔哩看原视频
              <span aria-hidden="true">↗</span>
            </a>
          )}
          <p className="stage-clip-info__lead">{info.summary}</p>
          {facts.length > 0 && (
            <dl className="stage-clip-info__facts">
              {facts.map((fact) => (
                <div key={fact.label}>
                  <dt>{fact.label}</dt>
                  <dd>{fact.value}</dd>
                </div>
              ))}
            </dl>
          )}
          {info.songs.length > 0 && (
            <div className="stage-clip-info__section">
              <span>收录曲目</span>
              <ol>
                {info.songs.map((song, index) => (
                  <li key={`${song}-${index}`}>
                    <b>{String(index + 1).padStart(2, "0")}</b>
                    {song}
                  </li>
                ))}
              </ol>
            </div>
          )}
          {info.tags.length > 0 && (
            <div className="stage-clip-info__tags">
              {info.tags.map((tag) => (
                <span key={tag}>{tag}</span>
              ))}
            </div>
          )}
          {credits.length > 0 && (
            <div className="stage-clip-info__credit">
              <span>直拍署名</span>
              <p>{credits.join(" · ")}</p>
            </div>
          )}
        </aside>
      </div>
    </section>
  );
}
