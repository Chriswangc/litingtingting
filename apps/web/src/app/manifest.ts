import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "李婷个人站 ｜ LI TING",
    short_name: "李婷个人站",
    description: "李婷（听听）的非官方成长与舞台档案。",
    start_url: "/",
    display: "standalone",
    background_color: "#fffdf6",
    theme_color: "#fffdf6",
    lang: "zh-CN",
  };
}
