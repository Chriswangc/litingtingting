"use client";

import { useEffect } from "react";

export function CacheRuntime() {
  useEffect(() => {
    if (
      process.env.NODE_ENV !== "production" ||
      !("serviceWorker" in navigator)
    ) {
      return;
    }

    let cancelled = false;
    const register = async () => {
      try {
        const response = await fetch("/cache-version", { cache: "no-store" });
        if (!response.ok) return;
        const data = (await response.json()) as { version?: unknown };
        if (typeof data.version !== "string" || !data.version) return;
        const registration = await navigator.serviceWorker.register(
          `/cache-worker/${encodeURIComponent(data.version)}/sw.js`,
          { scope: "/" },
        );
        if (!cancelled) await registration.update();
      } catch {
        // Caching is an enhancement; a registration failure must not block the page.
      }
    };
    void register();
    return () => {
      cancelled = true;
    };
  }, []);

  return null;
}
