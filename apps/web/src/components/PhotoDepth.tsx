"use client";

import { useEffect, useRef, type ReactNode } from "react";

// Measure the stationary page header, never the layers being translated.
export function PhotoDepth({
  className,
  children,
  enter = false,
}: {
  className: string;
  children: ReactNode;
  enter?: boolean;
}) {
  const frame = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const element = frame.current;
    const header = element?.closest("section, article");
    if (!element || !header) return;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    let visible = false;
    let pending = 0;
    const update = () => {
      pending = 0;
      const { top, height } = header.getBoundingClientRect();
      const progress = Math.min(1, Math.max(0, -top / Math.max(1, height)));
      element.style.setProperty("--depth", progress.toFixed(4));
    };
    function schedule() {
      if (!pending) pending = requestAnimationFrame(update);
    }
    function stop() {
      removeEventListener("scroll", schedule);
      removeEventListener("resize", schedule);
      cancelAnimationFrame(pending);
      pending = 0;
    }
    const sync = () => {
      stop();
      if (reduced.matches) element.style.removeProperty("--depth");
      else if (visible) {
        addEventListener("scroll", schedule, { passive: true });
        addEventListener("resize", schedule);
        schedule();
      }
    };
    const observer = new IntersectionObserver(([entry]) => {
      visible = !!entry?.isIntersecting;
      sync();
    });
    observer.observe(header);
    reduced.addEventListener("change", sync);
    return () => {
      observer.disconnect();
      reduced.removeEventListener("change", sync);
      stop();
    };
  }, []);

  return (
    <div className={className + " photo-depth"} data-enter-media={enter ? "" : undefined} ref={frame}>
      {children}
    </div>
  );
}
