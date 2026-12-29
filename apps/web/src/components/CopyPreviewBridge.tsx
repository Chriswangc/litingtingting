"use client";

import { useEffect } from "react";

type PreviewMessage = {
  type: "liting-copy-preview";
  slots: Record<string, string>;
  meta?: {
    title?: string;
    description?: string;
    shareTitle?: string;
    shareDescription?: string;
  };
};

export function CopyPreviewBridge() {
  useEffect(() => {
    if (window.parent === window) return;
    let latest: PreviewMessage | null = null;

    const apply = () => {
      if (!latest) return;
      for (const [key, value] of Object.entries(latest.slots)) {
        document
          .querySelectorAll<HTMLElement>(`[data-copy-slot="${key}"]`)
          .forEach((element) => {
            if (element.textContent !== value) element.textContent = value;
            element.style.whiteSpace = "pre-line";
            if (element.dataset.copyOptional !== undefined) {
              element.hidden = value.trim() === "";
            }
          });
      }
      document
        .querySelectorAll<HTMLElement>("[data-copy-optional-group]")
        .forEach((group) => {
          const parts = Array.from(
            group.querySelectorAll<HTMLElement>("[data-copy-optional]"),
          );
          group.hidden = parts.length > 0 && parts.every((part) => part.hidden);
        });
      if (latest.meta?.title) document.title = latest.meta.title;
      if (latest.meta?.description) {
        const description = document.querySelector<HTMLMetaElement>(
          'meta[name="description"]',
        );
        if (description) description.content = latest.meta.description;
      }
      const setMeta = (selector: string, content?: string) => {
        if (content === undefined) return;
        const element = document.querySelector<HTMLMetaElement>(selector);
        if (element) element.content = content;
      };
      setMeta('meta[property="og:title"]', latest.meta?.shareTitle);
      setMeta('meta[property="og:description"]', latest.meta?.shareDescription);
    };

    const receive = (event: MessageEvent<PreviewMessage>) => {
      if (
        event.origin !== window.location.origin ||
        event.source !== window.parent
      )
        return;
      if (event.data?.type !== "liting-copy-preview") return;
      latest = event.data;
      apply();
    };
    const observer = new MutationObserver(() => queueMicrotask(apply));
    observer.observe(document.getElementById("main-content") || document.body, {
      childList: true,
      subtree: true,
    });
    window.addEventListener("message", receive);
    window.parent.postMessage(
      { type: "liting-copy-preview-ready" },
      window.location.origin,
    );
    return () => {
      observer.disconnect();
      window.removeEventListener("message", receive);
    };
  }, []);
  return null;
}
