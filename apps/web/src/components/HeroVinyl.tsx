"use client";

import { useEffect, useRef } from "react";
import { Vinyl } from "./Vinyl";

const PEEK_MS = 1020;

export function HeroVinyl({ index }: { index: number }) {
  const disc = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const element = disc.current;
    const hero = element?.closest<HTMLElement>(".album-hero");
    const cover = element?.closest<HTMLElement>(".lp-art");
    if (!element || !hero) return;

    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    let visible = false;
    let wait = 0;
    let stop = 0;

    const play = () => {
      if (!visible || reduced.matches || document.hidden) return;
      element.classList.remove("is-peeking");
      void element.offsetWidth;
      element.classList.add("is-peeking");
      window.clearTimeout(stop);
      stop = window.setTimeout(() => element.classList.remove("is-peeking"), PEEK_MS);
    };

    const queue = (first = false) => {
      window.clearTimeout(wait);
      if (!visible || reduced.matches || document.hidden) return;
      const delay = first ? 1100 : 4200 + Math.random() * 2400;
      wait = window.setTimeout(() => {
        play();
        queue();
      }, delay);
    };

    const sync = () => {
      window.clearTimeout(wait);
      window.clearTimeout(stop);
      element.classList.remove("is-peeking");
      if (visible) queue(true);
    };

    const observer = new IntersectionObserver(
      ([entry]) => {
        const next = !!entry?.isIntersecting && entry.intersectionRatio >= 0.45;
        if (next === visible) return;
        visible = next;
        sync();
      },
      { threshold: 0.45 },
    );

    const invite = () => {
      if (!visible || reduced.matches || document.hidden) return;
      play();
      queue();
    };

    observer.observe(hero);
    cover?.addEventListener("pointerenter", invite);
    reduced.addEventListener("change", sync);
    document.addEventListener("visibilitychange", sync);

    return () => {
      observer.disconnect();
      cover?.removeEventListener("pointerenter", invite);
      reduced.removeEventListener("change", sync);
      document.removeEventListener("visibilitychange", sync);
      window.clearTimeout(wait);
      window.clearTimeout(stop);
    };
  }, []);

  return (
    <div className="sleeve-disc" ref={disc}>
      <Vinyl index={index} />
    </div>
  );
}
