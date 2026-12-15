import { PrismaClient, type ContentType } from "@prisma/client";
import { parseContentData } from "@liting/contracts";

const prisma = new PrismaClient();
const checked = "2026-12-16";
const official = "https://www.snh48.com/";
const source = (note: string) => ({ sourceUrl: official, sourceCheckedAt: checked, sourceNote: note });

const entries: Array<{ type: ContentType; slug: string; title: string; data: Record<string, unknown> }> = [
  {
    type: "PROFILE",
    slug: "li-ting",
    title: "李婷 · 听听",
    data: {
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
      ...source("站长提供的成员档案；正式替换媒体时请同步补齐更具体的官方出处"),
    },
  },
  {
    type: "TIMELINE",
    slug: "twenty-third-generation-debut",
    title: "二十三期生正式出道",
    data: {
      date: "2025-09-23",
      year: 2025,
      category: "出道",
      title: "二十三期生正式出道",
      summary: "李婷以 SNH48 二十三期生身份亮相。从这一天起，“听听”和跳舞成为舞台档案的起点。",
      tags: ["出道", "二十三期生"],
      ...source("站长提供的成长节点"),
    },
  },
  {
    type: "TIMELINE",
    slug: "brise-dream-door",
    title: "《B·RISE 梦之门》首演",
    data: {
      date: "2025-10-05",
      year: 2025,
      category: "舞台",
      title: "新生公演《B·RISE 梦之门》首演",
      summary: "新生公演首演，是新人从练习室走向完整舞台的重要节点，也让更多观众第一次在公演里看见她。",
      tags: ["B·RISE 梦之门", "首演"],
      ...source("站长提供的成长节点"),
    },
  },
  {
    type: "TIMELINE",
    slug: "promoted-to-team-sii",
    title: "升格加入 Team SII",
    data: {
      date: "2026-02-08",
      year: 2026,
      category: "升格",
      title: "升格加入 SNH48 Team SII",
      summary: "生日当天升格加入 Team SII。身份变化意味着新的队伍、新的站位，也意味着新的成长章节。",
      tags: ["Team SII", "升格"],
      ...source("站长提供的成长节点"),
    },
  },
  {
    type: "TIMELINE",
    slug: "bee-with-u",
    title: "《Bee With U》入选皓月组",
    data: {
      date: "2026-03-14",
      year: 2026,
      category: "荣誉",
      title: "金曲大赏《Bee With U》入选皓月组",
      summary: "金曲大赏《Bee With U》入选皓月组，新的合作舞台继续拓展她的表演边界。",
      tags: ["金曲大赏", "Bee With U"],
      ...source("站长提供的成长节点"),
    },
  },
  {
    type: "STAGE",
    slug: "brise-dream-door-premiere",
    title: "《B·RISE 梦之门》首演",
    data: {
      date: "2025-10-05",
      year: 2025,
      production: "新生公演《B·RISE 梦之门》",
      title: "首演舞台记录",
      songs: [],
      summary: "作为二十三期生阶段的重要首演，这一页先保留公演背景与时间坐标。出演曲目、站位和 Unit 信息只补入有明确来源的记录。",
      appearance: "首演",
      mediaIds: [],
      videoIds: [],
      tags: ["B·RISE 梦之门", "新生公演"],
      ...source("站长提供的成长节点，曲目与站位待补官方出处"),
    },
  },
  {
    type: "STAGE",
    slug: "bee-with-u-preliminary",
    title: "《Bee With U》· 皓月组",
    data: {
      date: "2026-03-14",
      year: 2026,
      production: "金曲大赏",
      title: "《Bee With U》皓月组舞台",
      songs: ["Bee With U"],
      unit: "皓月组",
      summary: "金曲大赏《Bee With U》进入皓月组。队伍合作与歌曲舞台共同构成这一阶段的表演记录。",
      appearance: "出演",
      mediaIds: [],
      videoIds: [],
      tags: ["金曲大赏", "Bee With U", "皓月组"],
      ...source("站长提供的成长节点"),
    },
  },
  {
    type: "QUOTE",
    slug: "official-profile-dance",
    title: "把喜欢跳舞写进自我介绍",
    data: {
      date: "2025-09-23",
      year: 2025,
      text: "特长是跳舞，兴趣也是跳舞、看动漫和玩小游戏。",
      context: "根据公开成员档案整理的自我介绍信息，并非逐字语录。",
      tags: ["自我介绍", "跳舞"],
      ...source("成员档案信息摘要；引号式逐字语录需等待可核对原话"),
    },
  },
  {
    type: "GUIDE",
    slug: "meet-li-ting",
    title: "先认识听听",
    data: {
      order: 1,
      eyebrow: "从这里开始",
      title: "先认识听听",
      summary: "从人物档案和成长时间轴开始，再用公演与视频索引补齐舞台记忆。这个指南不追求一次看完，而是帮助新朋友找到顺序。",
      steps: [
        { title: "读人物档案", body: "先记住生日、出道、升格与 Team SII 这几个坐标，再看她喜欢的事。" },
        { title: "顺着时间轴补课", body: "从 2025 年 9 月出发，按舞台、升格和作品节点理解她作为新生代成员的成长。" },
        { title: "去官方渠道看完整内容", body: "公演与视频索引只负责指路，完整演出与官方发布请回到 SNH48 官方账号。" },
      ],
      links: [{ label: "SNH48 官方网站", url: official }],
      tags: ["新人", "入门"],
      ...source("站点编辑整理的新人阅读路径"),
    },
  },
  {
    type: "GUIDE",
    slug: "watch-stages",
    title: "怎么补公演与舞台",
    data: {
      order: 2,
      eyebrow: "舞台指南",
      title: "先看整场，再看切片",
      summary: "完整公演帮助理解站位、流程与成员关系；直拍和切片帮助记住动作与表情。两种观看方式交替使用，比只刷短视频更接近剧场。",
      steps: [
        { title: "认公演名称", body: "把舞台放回所属公演，不把不同日期的妆造和 Unit 混在一起。" },
        { title: "对照歌曲和 Unit", body: "先看歌曲信息，再寻找对应直拍；没有来源的曲目和站位不会被站点补齐。" },
        { title: "收藏官方原视频", body: "视频页只提供点击后加载的 B 站官方播放器与原链接，不搬运视频。" },
      ],
      links: [{ label: "SNH48 官方网站", url: official }],
      tags: ["公演", "新人"],
      ...source("站点编辑整理的观看指南"),
    },
  },
  {
    type: "SUPPORT",
    slug: "public-support-policy",
    title: "应援信息使用说明",
    data: {
      date: "2026-12-16",
      year: 2026,
      kind: "教程指引",
      state: "已归档",
      title: "这里只记录公开公告与成果",
      summary: "应援中心用于整理已经公开的公告、可复用的线下礼仪与完成后的成果记录，不提供付款、报名或个人名单。",
      guide: "参与任何应援前，请先核对官方或公开应援账号的原公告。不要通过陌生人提供的链接转账，也不要向第三方提交身份证件、手机号或住址。",
      publicOutcome: "本站不展示实时筹款金额、目标金额、个人报名名单或收款二维码。",
      tags: ["应援说明", "安全提示"],
      ...source("站点公开信息边界与安全提示"),
    },
  },
  {
    type: "TOPIC",
    slug: "team-sii-promotion",
    title: "2026.02.08 · 升格 Team SII",
    data: {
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
      ...source("站长提供的成长节点，官方原公告链接待进一步细化"),
    },
  },
  {
    type: "TOPIC",
    slug: "birthday-2026",
    title: "听听的生日档案",
    data: {
      kind: "生日",
      date: "2026-02-08",
      year: 2026,
      headline: "把舞台的灯留给你",
      intro: "2 月 8 日是听听的生日，也恰逢升格 Team SII 的纪念日。这里收集时间轴、舞台与公开成果，不设置粉丝投稿。",
      milestone: [
        { date: "2004-02-08", title: "听听出生", text: "来自江西上饶，水瓶座。" },
        { date: "2026-02-08", title: "生日与升格重合", text: "个人成长与 Team SII 新章节同一天发生。" },
      ],
      mediaIds: [],
      tags: ["生日", "2026"],
      ...source("站长提供的个人档案与成长节点"),
    },
  },
];

async function main() {
  for (const item of entries) {
    const exists = await prisma.contentEntry.findUnique({ where: { type_slug: { type: item.type, slug: item.slug } } });
    if (exists) continue;
    const data = parseContentData(item.type, item.data) as Record<string, unknown>;
    const year = typeof data.year === "number" ? data.year : null;
    const kind = (data.category || data.kind || data.appearance || null) as string | null;
    const tags = Array.isArray(data.tags) ? (data.tags as string[]) : [];
    const entry = await prisma.contentEntry.create({ data: { type: item.type, slug: item.slug, title: item.title } });
    const revision = await prisma.contentRevision.create({
      data: {
        entryId: entry.id,
        version: 1,
        data: data as never,
        note: "官方资料核对前的初始整理版",
        year,
        kind,
        tags,
        submittedAt: new Date(),
        publishedAt: new Date(),
        createdById: (await prisma.user.findFirstOrThrow({ where: { role: "ADMIN" } })).id,
      },
    });
    await prisma.contentEntry.update({
      where: { id: entry.id },
      data: { publishedRevisionId: revision.id, publishedYear: year, publishedKind: kind, publishedTags: tags },
    });
  }
  const admin = await prisma.user.findFirstOrThrow({ where: { role: "ADMIN" } });
  await prisma.siteSetting.upsert({
    where: { key: "activeTopic" },
    update: { value: { activeTopic: "team-sii-promotion" }, isPublic: true, updatedById: admin.id },
    create: { key: "activeTopic", value: { activeTopic: "team-sii-promotion" }, isPublic: true, updatedById: admin.id },
  });
  console.log("Seed complete. Some early facts are marked for further official-link verification in sourceNote.");
}

main().finally(() => prisma.$disconnect());
