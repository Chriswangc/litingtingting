"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { memorialPath } from "@/lib/memorial";
import { tracks, trackIndex } from "@/lib/tracks";
import { AlbumNavigation } from "./AlbumLink";
import { VinylNavigation } from "./VinylNavigation";
import { createFlight } from "./vinylFlight";

type Phase = "rest" | "opening" | "menu" | "closing" | "flight";
const keyOf = (url: URL) => url.pathname + url.search + url.hash;

export function TransitionProvider({ children }: { children: ReactNode }) {
  const path = usePathname();
  const router = useRouter();
  const root = useRef<HTMLDivElement>(null);
  const flight = useRef<ReturnType<typeof createFlight> | null>(null);
  const [current, setCurrent] = useState(() => trackIndex(path));
  const [phase, setPhase] = useState<Phase>("rest");
  const phaseRef = useRef<Phase>("rest");
  const positions = useRef(new Map<string, number>());
  const pending = useRef<{ path: string; ready: () => void } | null>(null);
  const change = useCallback((next: Phase) => {
    phaseRef.current = next;
    setPhase(next);
  }, []);

  useLayoutEffect(() => {
    const animator = createFlight(root.current!);
    flight.current = animator;
    return () => {
      animator.destroy();
      flight.current = null;
      pending.current?.ready();
    };
  }, []);

  useLayoutEffect(() => {
    if (pending.current?.path === path) pending.current.ready();
    if (phaseRef.current === "rest") setCurrent(trackIndex(path, location.hash));
  }, [path]);

  useEffect(() => {
    if (path !== "/") return;
    const sections = tracks.map((track) => document.getElementById(track.id));
    let frame = 0;
    function update() {
      frame = 0;
      if (phaseRef.current !== "rest") return;
      let active = 0;
      sections.forEach((section, i) => {
        if (section && section.getBoundingClientRect().top <= innerHeight * 0.46) active = i;
      });
      setCurrent(active);
    }
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    schedule();
    addEventListener("scroll", schedule, { passive: true });
    addEventListener("resize", schedule);
    return () => {
      cancelAnimationFrame(frame);
      removeEventListener("scroll", schedule);
      removeEventListener("resize", schedule);
    };
  }, [path, phase]);

  useLayoutEffect(() => {
    if (phase === "rest") return;
    const html = document.documentElement;
    const body = document.body;
    const oldOverflow = html.style.overflow;
    const oldPadding = body.style.paddingRight;
    const scrollbar = window.innerWidth - html.clientWidth;
    const currentPadding = Number.parseFloat(getComputedStyle(body).paddingRight) || 0;
    if (scrollbar > 0) body.style.paddingRight = `${currentPadding + scrollbar}px`;
    html.style.overflow = "hidden";
    const content = document.querySelectorAll<HTMLElement>("#main-content,.site-footer");
    content.forEach((element) => (element.inert = true));
    return () => {
      html.style.overflow = oldOverflow;
      body.style.paddingRight = oldPadding;
      content.forEach((element) => (element.inert = false));
    };
  }, [phase === "rest"]);

  const toggle = useCallback(async () => {
    const anim = flight.current;
    if (!anim) return;
    if (phaseRef.current === "rest") {
      change("opening");
      await anim.open();
      if ((phaseRef.current as Phase) === "opening") change("menu");
    } else if (phaseRef.current === "menu" || phaseRef.current === "opening") {
      change("closing");
      await anim.close();
      if ((phaseRef.current as Phase) === "closing") {
        change("rest");
        requestAnimationFrame(() =>
          root.current?.querySelector<HTMLButtonElement>(".record-trigger")?.focus({ preventScroll: true }),
        );
      }
    }
  }, [change]);

  useEffect(() => {
    if (path !== "/" || phaseRef.current !== "rest") return;
    if (location.hash === "#profile-number") document.getElementById("profile")?.scrollIntoView();
    if (location.hash === "#directory") void toggle();
  }, [path, toggle]);

  const navigate = useCallback(
    async (href: string, pop = false) => {
      const anim = flight.current;
      if (!anim) return;
      const url = new URL(href, location.href);
      const from = phaseRef.current;
      if (from === "flight" || from === "closing") {
        if (!pop) return;
        pending.current?.ready();
        anim.cancel();
      }
      const destination = keyOf(url);
      const origin = keyOf(new URL(location.href));
      const samePage = path === url.pathname;

      const index = trackIndex(url.pathname, url.hash);
      const returning = pop || (path !== "/" && (url.pathname === "/" || path.startsWith(url.pathname + "/")));
      const target = url.hash === "#profile-number" ? "profile" : url.hash.slice(1);
      const restoring =
        pop || (!target && path.startsWith(url.pathname + "/")) ? positions.current.get(destination) : undefined;
      const wasMenu = from === "menu" || from === "opening";
      if (
        wasMenu &&
        !pop &&
        samePage &&
        target &&
        Math.abs(document.getElementById(target)?.getBoundingClientRect().top ?? Infinity) < 2
      ) {
        void toggle();
        return;
      }
      if (!pop) positions.current.set(origin, scrollY);
      change("flight");
      setCurrent(index);
      const token = anim.cancel();
      const valid = () => flight.current === anim && token === anim.token;
      const time = wasMenu || samePage ? 1080 : returning ? 750 : 850;
      try {
        // History changes have already started. Cover the old view in the same frame.
        const covered = anim.leave(wasMenu, returning, time, pop);
        if (!pop || samePage) await covered;
        if (!valid()) return;
        if (!samePage) {
          await Promise.all([
            covered,
            new Promise<void>((resolve, reject) => {
              const timeout = window.setTimeout(reject, 4500);
              pending.current = {
                path: url.pathname,
                ready: () => {
                  clearTimeout(timeout);
                  resolve();
                },
              };
              // Keep the chapter in the URL even when Next falls back to a full navigation.
              if (!pop) router.push(destination, { scroll: false });
            }),
          ]);
          if (!valid()) return;
          pending.current = null;
        }
        if (!pop && location.pathname === url.pathname && keyOf(new URL(location.href)) !== destination) {
          if (samePage) history.pushState(null, "", destination);
          else history.replaceState(history.state, "", destination);
        }
        await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
        if (!valid()) return;
        const section = target ? document.getElementById(target) : null;
        const y = restoring ?? (section ? scrollY + section.getBoundingClientRect().top : 0);
        scrollTo({ top: y, behavior: "instant" });
        await anim.arrive(returning, time, pop);
        if (!valid()) return;
        change("rest");
        requestAnimationFrame(() => {
          const heading =
            (section ?? document.getElementById("main-content"))?.querySelector<HTMLElement>("h1,h2") ??
            document.getElementById("main-content");
          if (heading) {
            heading.tabIndex = -1;
            heading.focus({ preventScroll: true });
          }
        });
      } catch {
        if (valid()) {
          pending.current = null;
          anim.cancel();
          change("rest");
          anim.reset();
          if (!pop) location.assign(destination);
        }
      }
    },
    [path, router, change, toggle],
  );

  const navigateRef = useRef(navigate);
  useLayoutEffect(() => {
    navigateRef.current = navigate;
  }, [navigate]);
  useLayoutEffect(() => {
    const remember = () => {
      if (phaseRef.current === "rest") positions.current.set(keyOf(new URL(location.href)), scrollY);
    };
    const back = () => {
      void navigateRef.current(location.href, true);
    };
    remember();
    window.addEventListener("scroll", remember, { passive: true });
    window.addEventListener("popstate", back, true);
    return () => {
      window.removeEventListener("scroll", remember);
      window.removeEventListener("popstate", back, true);
    };
  }, []);

  return (
    <AlbumNavigation.Provider value={navigate}>
      <a className="skip-link" href="#main-content">
        跳到主要内容
      </a>
      <VinylNavigation ref={root} current={current} phase={phase} hidden={path === memorialPath} toggle={toggle} />
      {children}
    </AlbumNavigation.Provider>
  );
}
