"use client";

import { useEffect, useRef, useState, type RefObject } from "react";
import Link from "./AlbumLink";
import { tracks, trackNumber } from "@/lib/tracks";
import { Vinyl } from "./Vinyl";
import { Arrow } from "./ArchiveArt";

export function VinylNavigation({
  ref,
  current,
  phase,
  toggle,
  hidden,
}: {
  ref: RefObject<HTMLDivElement | null>;
  current: number;
  phase: string;
  toggle: () => void;
  hidden: boolean;
}) {
  const visible = phase === "menu" || phase === "opening";
  const [preview, setPreview] = useState<number | null>(null);
  const menu = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!visible) {
      setPreview(null);
      return;
    }
    const panel = menu.current!;
    panel.querySelector("button")?.focus({ preventScroll: true });
    panel.querySelector("[aria-current]")?.scrollIntoView({ block: "nearest" });
    const key = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        toggle();
      }
      if (event.key !== "Tab") return;
      const items = panel.querySelectorAll<HTMLElement>("button,a");
      const first = items[0]!,
        last = items[items.length - 1]!;
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", key);
    return () => document.removeEventListener("keydown", key);
  }, [visible, toggle]);

  return (
    <div
      className="vinyl-ui"
      ref={ref}
      data-state={phase}
      data-away={hidden}
      data-compact={current !== 0}
      data-dark={current === 3}
    >
      <button
        className="record-trigger"
        type="button"
        onClick={toggle}
        disabled={phase !== "rest" || hidden}
        aria-label="打开唱片菜单"
        aria-expanded={visible}
        aria-controls="album-menu"
        aria-haspopup="dialog"
        onPointerMove={(event) => {
          const r = event.currentTarget.getBoundingClientRect();
          ref.current?.style.setProperty("--glint", ((event.clientX - r.left) / r.width - 0.5) * 45 + "deg");
        }}
        onPointerLeave={() => ref.current?.style.removeProperty("--glint")}
      >
        <span>MENU</span>
        <i aria-hidden="true" />
      </button>
      <div className="album-curtain" aria-hidden="true" />
      <div className="record-flight" aria-hidden="true">
        <Vinyl index={(visible ? preview : null) ?? current} />
      </div>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="唱片目录"
        id="album-menu"
        ref={menu}
        aria-hidden={!visible}
        inert={!visible}
      >
        <button className="record-close" onClick={toggle} type="button" aria-label="关闭唱片菜单">
          关闭 <span aria-hidden="true">×</span>
        </button>
        <div className="album-layout">
          <div className="record-slot" aria-hidden="true" />
          <nav aria-label="章节导航" className="track-list" onPointerLeave={() => setPreview(null)}>
            <p>
              LI TING <i /> TRACKLIST
            </p>
            {tracks.map(({ id, title, path }, i) => (
              <Link
                key={id}
                href={id === "topic" ? path : "/#" + id}
                aria-current={current === i ? "location" : undefined}
                onFocus={() => setPreview(i)}
                onBlur={() => setPreview(null)}
                onPointerEnter={() => setPreview(i)}
              >
                <span>{trackNumber(i)}</span>
                {title}
                <Arrow />
              </Link>
            ))}
          </nav>
        </div>
      </div>
    </div>
  );
}
