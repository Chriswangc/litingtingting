import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  transpilePackages: ["@liting/contracts"],
  poweredByHeader: false,
  images: { unoptimized: true },
  async redirects() {
    return [
      {
        source: "/admin/:path((?!login(?:/|$)).*)?",
        missing: [{ type: "cookie", key: "liting_session" }],
        destination: "/admin/login",
        permanent: false,
      },
    ];
  },
  experimental: {
    optimizePackageImports: ["antd", "@ant-design/icons"],
  },
};

export default nextConfig;
