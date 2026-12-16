"use client";

import { useEffect } from "react";

export function HomePointerDepth() {
  useEffect(() => {
    const root = document.getElementById("main-content");
    if (!root) return;

    const sections = Array.from(root.querySelectorAll<HTMLElement>(".album-hero, .spread"));
    const fine = matchMedia("(hover: hover) and (pointer: fine)");
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    let cleanup: Array<() => void> = [];

    const rest = (section: HTMLElement) => {
      section.style.setProperty("--pointer-x", "0");
      section.style.setProperty("--pointer-y", "0");
    };

    const bind = () => {
      cleanup.forEach((stop) => stop());
      cleanup = [];
      sections.forEach(rest);
      if (!fine.matches || reduced.matches) return;

      sections.forEach((section) => {
        let frame = 0;
        let x = 0;
        let y = 0;

        const draw = () => {
          frame = 0;
          section.style.setProperty("--pointer-x", x.toFixed(3));
          section.style.setProperty("--pointer-y", y.toFixed(3));
        };

        const move = (event: PointerEvent) => {
          if (event.pointerType === "touch") return;
          const rect = section.getBoundingClientRect();
          x = Math.max(-1, Math.min(1, ((event.clientX - rect.left) / rect.width - 0.5) * 2));
          y = Math.max(-1, Math.min(1, ((event.clientY - rect.top) / rect.height - 0.5) * 2));
          if (!frame) frame = requestAnimationFrame(draw);
        };

        const leave = () => {
          cancelAnimationFrame(frame);
          frame = 0;
          x = 0;
          y = 0;
          rest(section);
        };

        section.addEventListener("pointermove", move, { passive: true });
        section.addEventListener("pointerleave", leave);
        cleanup.push(() => {
          cancelAnimationFrame(frame);
          section.removeEventListener("pointermove", move);
          section.removeEventListener("pointerleave", leave);
          rest(section);
        });
      });
    };

    bind();
    fine.addEventListener("change", bind);
    reduced.addEventListener("change", bind);

    return () => {
      fine.removeEventListener("change", bind);
      reduced.removeEventListener("change", bind);
      cleanup.forEach((stop) => stop());
    };
  }, []);

  return null;
}
