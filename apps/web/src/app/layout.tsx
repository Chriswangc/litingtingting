import type { Metadata, Viewport } from "next";
import "./globals.css";
import "./album.css";
import "./vinyl.css";
import { AntdRegistry } from "@ant-design/nextjs-registry";
import { ConfigProvider } from "antd";
import zhCN from "antd/locale/zh_CN";
import { getCopyPage, getSite } from "@/lib/api";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteChrome } from "@/components/SiteChrome";
import { MotionEnter } from "@/components/MotionEnter";
import { CacheRuntime } from "@/components/CacheRuntime";

export async function generateMetadata(): Promise<Metadata> {
  const copy = await getCopyPage("site");
  return {
    metadataBase: new URL(
      process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000",
    ),
    title: {
      default: copy.metaTitle!,
      template: "%s · 李婷个人站",
    },
    description: copy.metaDescription,
    openGraph: {
      type: "website",
      locale: "zh_CN",
      siteName: copy.metaTitle,
      title: copy.shareTitle,
      description: copy.shareDescription,
      images: ["/share.jpg"],
    },
    twitter: { card: "summary_large_image" },
    other: { "page-type": "service", "site-kind": "other" },
    robots: { index: true, follow: true },
  };
}

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#f8f6f0",
};

export default async function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const site = await getSite();
  return (
    <html
      lang="zh-CN"
      data-type="service"
      data-radius="soft"
      data-buttons="arrow"
      data-motion=""
      className="m-enter"
      suppressHydrationWarning
    >
      <head>
        <link rel="stylesheet" href="/assets/motion/motion.css" />
      </head>
      <body>
        <MotionEnter />
        <CacheRuntime />
        <noscript>
          <style>{`
            html.m-enter:not(.m-enter-done) .hero[data-enter],
            html.m-enter:not(.m-enter-done) .hero[data-enter] * {
              opacity: 1 !important;
              transform: none !important;
              clip-path: none !important;
            }
          `}</style>
        </noscript>
        <AntdRegistry>
          <ConfigProvider
            locale={zhCN}
            theme={{
              token: {
                colorPrimary: "#087eaf",
                colorInfo: "#087eaf",
                colorSuccess: "#24774a",
                colorWarning: "#b56a00",
                colorError: "#b4232e",
                colorText: "#14202a",
                colorTextSecondary: "#52616c",
                borderRadius: 4,
                fontFamily:
                  '"Noto Sans SC", "PingFang SC", "Microsoft YaHei", sans-serif',
              },
              components: {
                Button: { primaryShadow: "none", controlHeight: 42 },
                Input: { controlHeight: 42 },
                Select: { controlHeight: 42 },
              },
            }}
          >
            <SiteChrome footer={<SiteFooter site={site} />}>
              <main id="main-content">{children}</main>
            </SiteChrome>
          </ConfigProvider>
        </AntdRegistry>
      </body>
    </html>
  );
}
