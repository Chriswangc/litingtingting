"use client";

import { useState } from "react";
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
  return (
    <article className="video-card">
      <div className="video-frame">
        {playing ? (
          <iframe
            src={`https://player.bilibili.com/player.html?bvid=${encodeURIComponent(bvid)}&autoplay=0&high_quality=1`}
            title={title}
            loading="lazy"
            allowFullScreen
            referrerPolicy="strict-origin-when-cross-origin"
          />
        ) : (
          <button type="button" onClick={() => setPlaying(true)} aria-label={`加载视频：${title}`}>
            <span className="video-play">
              <PlayCircleOutlined />
            </span>
            <span className="video-kicker">CLICK TO LOAD · BILIBILI</span>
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
