"use client";

import { useEffect } from "react";

export function MotionEnter() {
  useEffect(() => {
    const timer = window.setTimeout(
      () => document.documentElement.classList.add("m-enter-done"),
      700,
    );
    return () => window.clearTimeout(timer);
  }, []);
  return null;
}
