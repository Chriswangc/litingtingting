import type { Metadata, Viewport } from "next";
import "antd/dist/reset.css";
import "./globals.css";
import { AntdRegistry } from "@ant-design/nextjs-registry";
import { ConfigProvider } from "antd";
import zhCN from "antd/locale/zh_CN";
import { getSite } from "@/lib/api";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteChrome } from "@/components/SiteChrome";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000"),
  title: {
    default: "李婷个人站 ｜ LI TING",
    template: "%s · 李婷个人站",
  },
  description: "围绕 SNH48 Team SII 成员李婷（听听）的成长、公演、舞台与应援档案。独立粉丝站，非官方。",
  openGraph: {
    type: "website",
    locale: "zh_CN",
    siteName: "李婷个人站 ｜ LI TING",
    title: "李婷个人站 ｜ LI TING",
    description: "听听的公演、舞台和成长档案，由粉丝整理。",
    images: ["/share.jpg"],
  },
  twitter: { card: "summary_large_image" },
  other: { "page-type": "service", "site-kind": "other" },
  robots: { index: true, follow: true },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#fffdf6",
};

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const site = await getSite();
  return (
    <html lang="zh-CN" data-type="service" data-radius="soft" data-buttons="arrow" data-motion="" data-scroll-behavior="smooth" suppressHydrationWarning>
      <head>
        <link rel="stylesheet" href="/assets/motion/motion.css" />
        <script dangerouslySetInnerHTML={{ __html: "document.documentElement.classList.add('m-enter');setTimeout(()=>document.documentElement.classList.add('m-enter-done'),700)" }} />
      </head>
      <body>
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
                fontFamily: '"Noto Sans SC", "PingFang SC", "Microsoft YaHei", sans-serif',
              },
              components: {
                Button: { primaryShadow: "none", controlHeight: 42 },
                Input: { controlHeight: 42 },
                Select: { controlHeight: 42 },
              },
            }}
          >
            <a className="skip-link" href="#main-content">
              跳到主要内容
            </a>
            <SiteChrome header={<SiteHeader site={site} />} footer={<SiteFooter site={site} />}>
              <main id="main-content">{children}</main>
            </SiteChrome>
          </ConfigProvider>
        </AntdRegistry>
      </body>
    </html>
  );
}
