"use client";

import { TransitionProvider } from "./TransitionProvider";
import { memorialPath } from "@/lib/memorial";
import { useEffect } from "react";
import { usePathname } from "next/navigation";

export function SiteChrome({ children, footer }: { children: React.ReactNode; footer: React.ReactNode }) {
  const pathname = usePathname();
  useEffect(() => {
    if (pathname !== "/") return;
    const root = document.getElementById("main-content");
    if (!root) return;
    let disposed = false;
    let cleanup: (() => void) | undefined;
    const load = (url: string) => import(/* webpackIgnore: true */ /* turbopackIgnore: true */ url);

    async function mount(page: HTMLElement) {
      const [motion, moments] = await Promise.all([
        load("/assets/motion/motion.js"),
        load("/assets/moments/moments.js"),
      ]);
      if (disposed) return;
      motion.refresh();
      const targets = Array.from(page.querySelectorAll("[data-moment]"));
      const controllers = await Promise.all(targets.map((target) => moments.mount(target)));
      cleanup = () => controllers.forEach((controller) => controller?.destroy?.());
      if (disposed) cleanup();
      else document.documentElement.dataset.ready = "1";
    }

    void mount(root).catch((error) => console.warn("无法加载页面动效", error));
    return () => {
      disposed = true;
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
    </TransitionProvider>
  );
}
