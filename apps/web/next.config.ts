import type { NextConfig } from "next";

const configuredApi = process.env.NEXT_PUBLIC_API_URL;
let apiOrigin = "";
try {
  if (configuredApi) apiOrigin = new URL(configuredApi).origin;
} catch {
  apiOrigin = "";
}

const adminContentSecurityPolicy = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline' https://v6-widget.51.la${process.env.NODE_ENV === "production" ? "" : " 'unsafe-eval'"}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https://iili.io https://*.iili.io https://freeimage.host https://*.freeimage.host",
  "font-src 'self' data:",
  "frame-src 'none'",
  `connect-src 'self'${apiOrigin ? ` ${apiOrigin}` : ""}${process.env.NODE_ENV === "production" ? "" : " ws: wss:"}`,
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

const nextConfig: NextConfig = {
  distDir: process.env.NEXT_DIST_DIR || ".next",
  output: "standalone",
  generateBuildId: async () => process.env.NEXT_BUILD_ID || crypto.randomUUID(),
  transpilePackages: ["@liting/contracts"],
  poweredByHeader: false,
  images: { unoptimized: true },
  async redirects() {
    return [
      {
        source: "/admin/:path((?!login(?:/|$)|super-login(?:/|$)|access(?:/|$)).*)?",
        missing: [{ type: "cookie", key: "liting_session" }],
        destination: "/admin/login",
        permanent: false,
      },
    ];
  },
  async headers() {
    return [
      {
        source: "/admin/:path*",
        headers: [
          { key: "Content-Security-Policy", value: adminContentSecurityPolicy },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "no-referrer" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        ],
      },
    ];
  },
  experimental: {
    optimizePackageImports: ["antd", "@ant-design/icons"],
    parallelServerBuildTraces: false,
    parallelServerCompiles: false,
    webpackMemoryOptimizations: true,
  },
};

export default nextConfig;
