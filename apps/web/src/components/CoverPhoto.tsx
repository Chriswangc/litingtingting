"use client";

import { useState, type ReactNode, type ComponentProps } from "react";

export function CoverPhoto({ fallback, ...image }: ComponentProps<"img"> & { fallback: ReactNode }) {
  const [failed, setFailed] = useState(false);
  if (failed) return fallback;
  return (
    <img
      {...image}
      ref={(node) => {
        if (node?.complete && !node.naturalWidth) setFailed(true);
      }}
      onError={() => setFailed(true)}
    />
  );
}
