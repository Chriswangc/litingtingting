"use client";

import Script from "next/script";

const SITE_ID = "LPs3B6rZ89CtCi0I";

declare global {
  interface Window {
    LA?: {
      init: (config: { id: string; ck: string }) => void;
    };
  }
}

export function Analytics() {
  if (process.env.NODE_ENV !== "production") return null;

  return (
    <Script
      id="LA_COLLECT"
      src="https://sdk.51.la/js-sdk-pro.min.js"
      strategy="afterInteractive"
      onLoad={() => window.LA?.init({ id: SITE_ID, ck: SITE_ID })}
    />
  );
}
