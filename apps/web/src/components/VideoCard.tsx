"use client";

import { bilibiliPlaybackUrl } from "@liting/contracts";
import { useEffect, useState } from "react";
import { Button } from "antd";
import { PlayCircleOutlined } from "@ant-design/icons";

export function VideoCard({
  bvid,
  title,
  sourceUrl,
  meta,
}: {
  bvid: string;
  title: string;
  sourceUrl: string;
  meta: string;
}) {
  const [playing, setPlaying] = useState(false);
  const [mobileDevice, setMobileDevice] = useState(false);
  const playerUrl =
    bilibiliPlaybackUrl(
      `https://player.bilibili.com/player.html?${new URLSearchParams({ bvid })}`,
      { muted: false },
    ) || "";

  useEffect(() => {
    setMobileDevice(
      /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) ||
        (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1),
    );
  }, []);

  return (
    <article className="video-card">
      <div className="video-frame">
        {playing ? (
          <iframe
            src={playerUrl}
            title={title}
            loading="lazy"
            allow="autoplay; encrypted-media"
            allowFullScreen
            referrerPolicy="strict-origin-when-cross-origin"
          />
        ) : (
          <button
            type="button"
            onClick={() => {
              if (mobileDevice) {
                window.open(sourceUrl, "_blank", "noopener,noreferrer");
              } else {
                setPlaying(true);
              }
            }}
            aria-label={
              mobileDevice ? `在哔哩哔哩播放：${title}` : `加载视频：${title}`
            }
          >
            <span className="video-play">
              <PlayCircleOutlined />
            </span>
            <span className="video-kicker">
              {mobileDevice
                ? "OPEN IN BILIBILI · MOBILE"
                : "CLICK TO LOAD · BILIBILI"}
            </span>
            <strong>{title}</strong>
          </button>
        )}
      </div>
      <div className="video-meta">
        <p>{meta}</p>
        <Button type="link" href={sourceUrl} target="_blank" rel="noreferrer">
          在 B 站打开 ↗
        </Button>
      </div>
    </article>
  );
}
