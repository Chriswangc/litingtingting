import type { ContentType } from "@liting/contracts";
import type { ContentItem, HomeData } from "./types";

const item = (type: ContentType, slug: string, title: string, data: Record<string, unknown>): ContentItem => ({
  id: `${type}-${slug}`,
  type,
  slug,
  title,
  updatedAt: "2026-12-16T00:00:00.000Z",
  data: data as never,
  media: [],
});
const source = { sourceUrl: "https://www.snh48.com/", sourceCheckedAt: "2026-12-16", sourceNote: "站长提供，具体官方链接待细化" };
const site = {
  name: "李婷个人站 ｜ LI TING",
  englishName: "LI TING / STAGE FILE",
  disclaimer: "本站为粉丝整理的非官方个人站，信息以 SNH48 官方发布为准。",
  updatedAt: "2026-12-16",
  activeTopic: "team-sii-promotion",
  navigation: [
    { label: "人物", href: "/about" },
    { label: "时间轴", href: "/timeline" },
    { label: "舞台", href: "/stages" },
    { label: "图库", href: "/gallery" },
    { label: "视频", href: "/videos" },
    { label: "她说", href: "/quotes" },
    { label: "入坑", href: "/guide" },
    { label: "应援", href: "/support" },
  ],
};

const profile = item("PROFILE", "li-ting", "李婷 · 听听", {
  nameZh: "李婷",
  nameEn: "LI TING",
  nickname: "听听",
  birthDate: "2004-02-08",
  birthplace: "江西上饶",
  zodiac: "水瓶座",
  heightCm: 161,
  specialties: ["跳舞"],
  interests: ["跳舞", "看动漫", "玩小游戏"],
  debutDate: "2025-09-23",
  promotedDate: "2026-02-08",
  intro: "从二十三期生的初次亮相，到加入 SNH48 Team SII，听听把对舞台的喜欢写进每一次练习与登场。这里是围绕成长、公演与舞台留下的长期档案。",
  tags: ["Team SII", "二十三期生", "跳舞"],
  ...source,
});
const timelineData = [
  ["twenty-third-generation-debut", "2025-09-23", 2025, "出道", "二十三期生正式出道", "李婷以 SNH48 二十三期生身份亮相。从这一天起，“听听”和跳舞成为舞台档案的起点。"],
  ["brise-dream-door", "2025-10-05", 2025, "舞台", "《B·RISE 梦之门》首演", "新生公演首演，是从练习室走向完整舞台的重要节点。"],
  ["promoted-to-team-sii", "2026-02-08", 2026, "升格", "升格加入 Team SII", "生日当天升格加入 Team SII，开始新的队伍与成长章节。"],
  ["bee-with-u", "2026-03-14", 2026, "荣誉", "《Bee With U》入选皓月组", "金曲大赏《Bee With U》入选皓月组，新的合作舞台继续拓展她的表演边界。"],
] as const;
const timeline = timelineData.map(([slug, date, year, category, title, summary]) =>
  item("TIMELINE", slug, title, { date, year, category, title, summary, tags: [category], ...source }),
);
const stages = [
  item("STAGE", "brise-dream-door-premiere", "《B·RISE 梦之门》首演", {
    date: "2025-10-05",
    year: 2025,
    production: "新生公演《B·RISE 梦之门》",
    title: "首演舞台记录",
    songs: [],
    summary: "作为二十三期生阶段的重要首演，这一页保留公演背景与时间坐标。曲目与站位只补入有明确来源的记录。",
    appearance: "首演",
    mediaIds: [],
    videoIds: [],
    tags: ["新生公演"],
    ...source,
  }),
  item("STAGE", "bee-with-u-preliminary", "《Bee With U》· 皓月组", {
    date: "2026-03-14",
    year: 2026,
    production: "金曲大赏",
    title: "《Bee With U》皓月组舞台",
    songs: ["Bee With U"],
    unit: "皓月组",
    summary: "队伍合作与歌曲舞台共同构成这一阶段的表演记录。",
    appearance: "出演",
    mediaIds: [],
    videoIds: [],
    tags: ["金曲大赏", "Bee With U"],
    ...source,
  }),
];
const quotes = [
  item("QUOTE", "profile-dance", "把喜欢跳舞写进自我介绍", {
    date: "2025-09-23",
    year: 2025,
    text: "特长是跳舞，兴趣也是跳舞、看动漫和玩小游戏。",
    context: "公开成员档案信息摘要",
    tags: ["自我介绍", "跳舞"],
    ...source,
  }),
];
const guides = [
  item("GUIDE", "meet-li-ting", "先认识听听", {
    order: 1,
    eyebrow: "从这里开始",
    title: "先认识听听",
    summary: "从人物档案和成长时间轴开始，再用公演与视频索引补齐舞台记忆。",
    steps: [
      { title: "读人物档案", body: "记住生日、出道、升格与 Team SII 这几个坐标。" },
      { title: "顺着时间轴补课", body: "从 2025 年 9 月出发，理解她作为新生代成员的成长。" },
      { title: "回到官方渠道", body: "完整演出与官方发布请回到 SNH48 官方账号。" },
    ],
    links: [{ label: "SNH48 官方网站", url: "https://www.snh48.com/" }],
    tags: ["新人", "入门"],
    ...source,
  }),
];
const support = [
  item("SUPPORT", "public-support-policy", "应援信息使用说明", {
    date: "2026-12-16",
    year: 2026,
    kind: "教程指引",
    state: "已归档",
    title: "这里只记录公开公告与成果",
    summary: "应援中心用于整理公开公告、线下礼仪与完成后的成果，不提供付款、报名或个人名单。",
    guide: "参与任何应援前，请先核对官方或公开应援账号的原公告。",
    publicOutcome: "本站不展示实时筹款金额、个人报名名单或收款二维码。",
    tags: ["应援说明", "安全提示"],
    ...source,
  }),
];
const activeTopic = item("TOPIC", "team-sii-promotion", "2026.02.08 · 升格 Team SII", {
  kind: "升格纪念",
  date: "2026-02-08",
  year: 2026,
  headline: "新的队伍，新的站位",
  intro: "2026 年 2 月 8 日，既是生日，也是加入 Team SII 的纪念日。成长的刻度与个人的生日在这一天重合。",
  milestone: [
    { date: "2025-09-23", title: "二十三期生出道", text: "带着特长跳舞与对舞台的喜欢第一次亮相。" },
    { date: "2025-10-05", title: "《B·RISE 梦之门》首演", text: "在新生公演中留下第一段重要舞台坐标。" },
    { date: "2026-02-08", title: "加入 Team SII", text: "从新生走向队伍，开始新的合作与成长。" },
  ],
  mediaIds: [],
  tags: ["Team SII", "升格纪念"],
  ...source,
});

export const demoHome: HomeData = {
  site,
  profile,
  timeline: timeline.slice(-3).reverse(),
  stages,
  gallery: [],
  videos: [],
  quotes,
  support,
  guides,
  activeTopic,
};
