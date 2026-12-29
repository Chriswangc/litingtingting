"use client";

import { TransitionProvider } from "./TransitionProvider";
import { memorialPath } from "@/lib/memorial";
import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { Analytics } from "./Analytics";
import { CopyPreviewBridge } from "./CopyPreviewBridge";

export function SiteChrome({
  children,
  footer,
}: {
  children: React.ReactNode;
  footer: React.ReactNode;
}) {
  const pathname = usePathname();
  useEffect(() => {
    if (pathname.startsWith("/admin") || pathname === memorialPath) return;
    const root = document.getElementById("main-content");
    if (!root) return;
    let disposed = false;
    let cleanup: (() => void) | undefined;
    let safety = 0;
    const load = (url: string) =>
      import(/* webpackIgnore: true */ /* turbopackIgnore: true */ url);
    const html = document.documentElement;

    // Arm the entrance before the cached module runs. The head script only does this once
    // for the first document; client-side page changes need a fresh entrance window.
    html.classList.remove("m-enter-done");
    html.classList.add("m-enter");
    safety = window.setTimeout(() => html.classList.add("m-enter-done"), 700);

    async function mount(page: HTMLElement) {
      const [motion, moments] = await Promise.all([
        load("/assets/motion/motion.js"),
        load("/assets/moments/moments.js"),
      ]);
      if (disposed) return;
      motion.refresh();
      const targets = Array.from(page.querySelectorAll("[data-moment]"));
      const controllers = await Promise.all(
        targets.map((target) => moments.mount(target)),
      );
      cleanup = () =>
        controllers.forEach((controller) => controller?.destroy?.());
      if (disposed) cleanup();
      else document.documentElement.dataset.ready = "1";
    }

    void mount(root).catch((error) => console.warn("无法加载页面动效", error));
    return () => {
      disposed = true;
      window.clearTimeout(safety);
      cleanup?.();
      delete document.documentElement.dataset.ready;
    };
  }, [pathname]);

  if (pathname.startsWith("/admin")) {
    return (
      <>
        <a className="skip-link" href="#main-content">
          跳到主要内容
        </a>
        {children}
      </>
    );
  }
  return (
    <TransitionProvider>
      {children}
      {pathname !== memorialPath && footer}
      <CopyPreviewBridge />
      <Analytics />
    </TransitionProvider>
  );
}
