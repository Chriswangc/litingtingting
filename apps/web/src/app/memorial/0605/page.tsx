import type { Metadata } from "next";
import { memorialTitle, ticketMessage } from "@/lib/memorial";
import { Memorial } from "./Memorial";

const description = `${ticketMessage}聚沙成塔，我们一起！李婷独立粉丝站，非官方。`;

export const metadata: Metadata = {
  title: memorialTitle,
  description,
  openGraph: {
    title: memorialTitle,
    description,
    type: "website",
    locale: "zh_CN",
    siteName: "李婷个人站 ｜ LI TING",
    images: ["/share.jpg"],
  },
};

export default function MemorialPage() {
  return <Memorial />;
}
