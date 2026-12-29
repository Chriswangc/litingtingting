import { z } from "zod";

export type CopySlotKind = "single" | "lines" | "paragraph";

export type CopySlotDefinition = {
  id: string;
  section: string;
  label: string;
  help: string;
  kind: CopySlotKind;
  required: boolean;
  maxLength: number;
  maxLines?: number;
  defaultValue: string;
};

export type CopyPageDefinition = {
  id: string;
  label: string;
  description: string;
  previewPath: string;
  paths: string[];
  slots: CopySlotDefinition[];
};

export type CopyValues = Record<string, string>;

const slot = (
  id: string,
  section: string,
  label: string,
  kind: CopySlotKind,
  defaultValue: string,
  help: string,
  options: { required?: boolean; maxLength?: number; maxLines?: number } = {},
): CopySlotDefinition => ({
  id,
  section,
  label,
  help,
  kind,
  required: options.required ?? true,
  maxLength:
    options.maxLength ??
    (kind === "single" ? 90 : kind === "lines" ? 100 : 360),
  maxLines: options.maxLines ?? (kind === "lines" ? 2 : undefined),
  defaultValue,
});

const pageDefinitions = [
  {
    id: "site",
    label: "全站标题与分享",
    description: "浏览器标题、搜索摘要和默认分享信息。",
    previewPath: "/",
    paths: ["/"],
    slots: [
      slot(
        "metaTitle",
        "搜索与分享",
        "默认页面标题",
        "single",
        "李婷个人站 ｜ LI TING",
        "会在浏览器标签和默认分享卡片中出现。",
      ),
      slot(
        "metaDescription",
        "搜索与分享",
        "搜索与分享摘要",
        "paragraph",
        "围绕 SNH48 Team SII 成员李婷（听听）的成长、公演、舞台与应援档案。独立粉丝站，非官方。",
        "用于搜索结果和默认分享描述。",
        { maxLength: 220 },
      ),
      slot(
        "shareTitle",
        "搜索与分享",
        "分享卡片标题",
        "single",
        "李婷个人站 ｜ LI TING",
        "分享链接时显示，可与浏览器标题不同。",
      ),
      slot(
        "shareDescription",
        "搜索与分享",
        "分享卡片说明",
        "paragraph",
        "听听的公演、舞台和成长档案，由粉丝整理。",
        "用于分享卡片的短说明。",
        { maxLength: 180 },
      ),
    ],
  },
  {
    id: "home",
    label: "首页",
    description: "首页开场和各档案入口的空状态。",
    previewPath: "/",
    paths: ["/"],
    slots: [
      slot(
        "heroLead",
        "开场",
        "姓名下的开场句",
        "single",
        "听听，SNH48 二十三期生。",
        "简短说明她是谁，不再叠加口号。",
      ),
      slot(
        "timelineEmpty",
        "成长轨迹",
        "没有时间轴记录时",
        "paragraph",
        "成长记录正在整理。",
        "时间轴暂无公开条目时显示。",
      ),
      slot(
        "stageEmpty",
        "舞台直拍",
        "没有舞台记录时",
        "paragraph",
        "公演记录正在整理。",
        "舞台暂无公开条目时显示。",
      ),
      slot(
        "galleryEmpty",
        "影像收藏",
        "没有已授权图片时",
        "paragraph",
        "演出返图、活动照和饭绘将在获得授权后收录。",
        "图库没有可公开图片时显示，不要承诺具体收录时间。",
      ),
      slot(
        "videoEmpty",
        "切片瞬间",
        "没有视频记录时",
        "paragraph",
        "舞台直拍和切片瞬间正在整理。想找某场演出，可以先从舞台直拍查起。",
        "视频暂无公开条目时显示。",
      ),
      slot(
        "quoteEmpty",
        "她说",
        "没有语录时",
        "paragraph",
        "语录和出处正在整理。",
        "语录暂无公开条目时显示。",
      ),
      slot(
        "guideEmpty",
        "入坑指南",
        "没有指南步骤时",
        "paragraph",
        "新人指南正在整理。",
        "入坑指南暂无公开条目时显示。",
      ),
      slot(
        "supportEmpty",
        "应援中心",
        "没有公告时",
        "paragraph",
        "暂无公开应援公告。",
        "应援中心暂无公开公告时显示。",
      ),
    ],
  },
  {
    id: "about",
    label: "人物档案",
    description: "人物页的开场、成长节点说明与空状态。",
    previewPath: "/about",
    paths: ["/about"],
    slots: [
      slot(
        "metaTitle",
        "搜索与分享",
        "页面标题",
        "single",
        "人物档案",
        "浏览器标签中的页面标题。",
      ),
      slot(
        "metaDescription",
        "搜索与分享",
        "页面描述",
        "paragraph",
        "认识 SNH48 Team SII 成员李婷（听听）：基础资料、成长坐标与舞台方向。",
        "用于搜索结果和分享描述。",
        { maxLength: 180 },
      ),
      slot(
        "eyebrow",
        "开场",
        "栏目小标题",
        "single",
        "ABOUT TING / 人物档案",
        "标题上方的小字。",
      ),
      slot(
        "title",
        "开场",
        "主标题",
        "lines",
        "听听，\n把喜欢跳成光。",
        "最多两行；换行就是页面上的断行。",
      ),
      slot(
        "lead",
        "开场",
        "导语",
        "paragraph",
        "2004 年出生的水瓶座女孩，来自江西上饶。从 SNH48 二十三期生到 Team SII，她把“擅长跳舞”写进每一次自我介绍。",
        "标题下的背景介绍，事实须与人物资料一致。",
      ),
      slot(
        "empty",
        "空状态",
        "没有人物资料时",
        "paragraph",
        "人物档案正在整理。",
        "尚未发布人物资料时显示。",
      ),
      slot(
        "debutTitle",
        "成长节点",
        "出道节点标题",
        "lines",
        "二十三期生\n正式出道",
        "日期由资料决定，这里只写节点名称。",
      ),
      slot(
        "debutBody",
        "成长节点",
        "出道节点说明",
        "paragraph",
        "2025 年。名字从这一天开始被更多人记住。",
        "不要补写资料中没有的经历。",
      ),
      slot(
        "promotionTitle",
        "成长节点",
        "升格节点标题",
        "lines",
        "升格加入\nTeam SII",
        "最多两行。",
      ),
      slot(
        "promotionBody",
        "成长节点",
        "升格节点说明",
        "paragraph",
        "生日与升格重合，成长有了新的队伍坐标。",
        "与公开资料保持一致。",
      ),
      slot(
        "visualQuote",
        "视觉寄语",
        "人物页插画旁寄语",
        "paragraph",
        "“菜园里新长出来的一颗星。”",
        "这是本站编写的视觉寄语，不是成员原话；留空后整段寄语不显示。",
        { required: false, maxLength: 80 },
      ),
      slot(
        "visualQuoteCredit",
        "视觉寄语",
        "视觉寄语说明",
        "single",
        "—— 本站视觉寄语，非成员语录",
        "与寄语一起出现；不能改成成员语录或官方评价，留空时不显示这行说明。",
        { required: false, maxLength: 60 },
      ),
    ],
  },
  {
    id: "timeline",
    label: "成长时间轴",
    description: "时间轴页的开场和整理状态。",
    previewPath: "/timeline",
    paths: ["/timeline"],
    slots: [
      slot(
        "metaTitle",
        "搜索与分享",
        "页面标题",
        "single",
        "成长时间轴",
        "浏览器标签中的页面标题。",
      ),
      slot(
        "metaDescription",
        "搜索与分享",
        "页面描述",
        "paragraph",
        "李婷从二十三期生出道、舞台历练到年度青春盛典、Team SII 十三周年公演的成长时间轴。",
        "用于搜索结果和分享描述。",
        { maxLength: 200 },
      ),
      slot(
        "eyebrow",
        "开场",
        "栏目小标题",
        "single",
        "TIMELINE / 成长时间轴",
        "标题上方的小字。",
      ),
      slot(
        "title",
        "开场",
        "主标题",
        "lines",
        "每一步，\n都有日期。",
        "最多两行。",
      ),
      slot(
        "lead",
        "开场",
        "导语",
        "paragraph",
        "从第一次公开亮相到如今，沿着日期重走每一段成长。这里收录全部已发布的时间节点。",
        "说明这里按日期收录什么。",
      ),
      slot(
        "archiveEyebrow",
        "档案标题",
        "列表上方小标题",
        "single",
        "完整时间轴",
        "列表前的短标签。",
      ),
      slot(
        "archiveTitle",
        "档案标题",
        "列表主标题",
        "single",
        "从最早的一步，读到现在。",
        "列表上方的一句说明。",
      ),
      slot(
        "emptyTitle",
        "空状态",
        "没有记录时的标题",
        "single",
        "时间轴正在整理",
        "时间轴暂无公开条目时显示。",
      ),
      slot(
        "emptyBody",
        "空状态",
        "没有记录时的说明",
        "paragraph",
        "这里会按日期收录每一次公开亮相、舞台与成长节点。",
        "说明之后会收录哪些公开记录。",
      ),
    ],
  },
  {
    id: "stages",
    label: "公演与舞台",
    description: "舞台档案的开场。",
    previewPath: "/stages",
    paths: ["/stages"],
    slots: [
      slot(
        "metaTitle",
        "搜索与分享",
        "页面标题",
        "single",
        "公演与舞台",
        "浏览器标签中的页面标题。",
      ),
      slot(
        "metaDescription",
        "搜索与分享",
        "页面描述",
        "paragraph",
        "按公演、歌曲和 Unit 整理李婷（听听）的 SNH48 舞台直拍记录。",
        "用于搜索结果和分享描述。",
        { maxLength: 180 },
      ),
      slot(
        "eyebrow",
        "开场",
        "栏目小标题",
        "single",
        "ON STAGE / 公演与舞台",
        "标题上方的小字。",
      ),
      slot(
        "title",
        "开场",
        "主标题",
        "lines",
        "灯亮之后，\n让站位说话。",
        "最多两行。",
      ),
      slot(
        "lead",
        "开场",
        "导语",
        "paragraph",
        "公演不是一张海报，而是曲目、Unit、站位与日期共同组成的现场坐标。这里持续收录有来源的舞台记录。",
        "说明舞台档案如何整理、依据什么。",
      ),
    ],
  },
  {
    id: "gallery",
    label: "影像收藏",
    description: "新版图墙与旧版图库共用的开场文字。",
    previewPath: "/gallery",
    paths: ["/gallery"],
    slots: [
      slot(
        "metaTitle",
        "搜索与分享",
        "页面标题",
        "single",
        "影像收藏",
        "浏览器标签中的页面标题。",
      ),
      slot(
        "metaDescription",
        "搜索与分享",
        "页面描述",
        "paragraph",
        "按舞台、日常与活动浏览李婷的影像收藏，沿策展顺序查看每一张照片。",
        "用于搜索结果和分享描述。",
        { maxLength: 180 },
      ),
      slot(
        "eyebrow",
        "新版图墙",
        "栏目小标题",
        "single",
        "ARCHIVE / 影像收藏",
        "新版图墙标题上方的小字。",
      ),
      slot(
        "title",
        "新版图墙",
        "主标题",
        "single",
        "影像收藏",
        "新版图墙的大标题。",
      ),
      slot(
        "intro",
        "新版图墙",
        "图墙导语",
        "paragraph",
        "从舞台到日常，按主题收拢每一次被镜头留住的相见。",
        "图墙标题旁的简短说明。",
      ),
      slot(
        "legacyEyebrow",
        "旧版图库",
        "旧版小标题",
        "single",
        "GALLERY / 影像收藏",
        "仅旧版图库启用时显示。",
      ),
      slot(
        "legacyTitle",
        "旧版图库",
        "旧版主标题",
        "lines",
        "把灯光，\n留在画幅里。",
        "仅旧版图库启用时显示。",
      ),
      slot(
        "legacyLead",
        "旧版图库",
        "旧版导语",
        "paragraph",
        "公演返图、外务、生日节日与应援存档。旧版图库会在影像迁移完成后切换到新的图墙。",
        "仅旧版图库启用时显示。",
      ),
      slot(
        "countLabel",
        "旧版图库",
        "图片数量说明",
        "single",
        "已收录影像",
        "数字由系统统计，这里只写数量含义。",
      ),
    ],
  },
  {
    id: "videos",
    label: "切片瞬间",
    description: "视频索引的开场和播放说明。",
    previewPath: "/videos",
    paths: ["/videos"],
    slots: [
      slot(
        "metaTitle",
        "搜索与分享",
        "页面标题",
        "single",
        "切片瞬间",
        "浏览器标签中的页面标题。",
      ),
      slot(
        "metaDescription",
        "搜索与分享",
        "页面描述",
        "paragraph",
        "按月份整理李婷的直播回放、切片与舞台片段。",
        "用于搜索结果和分享描述。",
        { maxLength: 180 },
      ),
      slot(
        "eyebrow",
        "开场",
        "栏目小标题",
        "single",
        "LIVE & MOMENTS / 切片瞬间",
        "标题上方的小字。",
      ),
      slot(
        "title",
        "开场",
        "主标题",
        "lines",
        "直播落下以后，\n片刻继续发光。",
        "最多两行。",
      ),
      slot(
        "lead",
        "开场",
        "导语",
        "paragraph",
        "按月份归档直播回放、直播切片、舞台片段与创作。点击前不加载播放器，点击后才连接 B 站并保留原视频出处。",
        "说明收录方式与播放器的加载时机。",
      ),
    ],
  },
  {
    id: "quotes",
    label: "她说",
    description: "语录档案的开场、来源说明与筛选空状态。",
    previewPath: "/quotes",
    paths: ["/quotes"],
    slots: [
      slot(
        "metaTitle",
        "搜索与分享",
        "页面标题",
        "single",
        "她说",
        "浏览器标签中的页面标题。",
      ),
      slot(
        "metaDescription",
        "搜索与分享",
        "页面描述",
        "paragraph",
        "按日期、场景和来源整理的 Li Ting 原话语录档案。",
        "用于搜索结果和分享描述。",
        { maxLength: 180 },
      ),
      slot(
        "eyebrow",
        "开场",
        "栏目小标题",
        "single",
        "IN HER WORDS / 她说",
        "标题上方的小字。",
      ),
      slot(
        "title",
        "开场",
        "主标题",
        "lines",
        "记住原话，\n也记住语境。",
        "最多两行。",
      ),
      slot(
        "lead",
        "开场",
        "导语",
        "paragraph",
        "这里把逐字语录与资料摘要明确分开。每一句话都保留日期、场景与来源，不用浪漫化转述代替她真正说过的话。",
        "说明语录、摘要与来源的边界。",
      ),
      slot(
        "empty",
        "空状态",
        "筛选后没有记录时",
        "paragraph",
        "当前筛选下还没有记录。",
        "访客选择的年份或标签下没有语录时显示。",
      ),
    ],
  },
  {
    id: "guide",
    label: "入坑指南",
    description: "指南页的开场和整理状态。",
    previewPath: "/guide",
    paths: ["/guide"],
    slots: [
      slot(
        "metaTitle",
        "搜索与分享",
        "页面标题",
        "single",
        "入坑指南",
        "浏览器标签中的页面标题。",
      ),
      slot(
        "metaDescription",
        "搜索与分享",
        "页面描述",
        "paragraph",
        "面向新粉丝的李婷入坑顺序、舞台观看方式与官方渠道指南。",
        "用于搜索结果和分享描述。",
        { maxLength: 180 },
      ),
      slot(
        "eyebrow",
        "开场",
        "栏目小标题",
        "single",
        "NEW FAN GUIDE / 入坑指南",
        "标题上方的小字。",
      ),
      slot(
        "title",
        "开场",
        "主标题",
        "lines",
        "现在入坑，\n正好赶上她成长。",
        "最多两行。",
      ),
      slot(
        "lead",
        "开场",
        "导语",
        "paragraph",
        "不用一次补齐所有年份。先认识她是谁，再学会怎么看公演，最后把完整舞台交还给官方渠道。",
        "告诉新访客可以从哪里开始。",
      ),
      slot(
        "empty",
        "空状态",
        "没有指南时",
        "paragraph",
        "入坑指南正在整理。",
        "指南暂无公开条目时显示。",
      ),
    ],
  },
  {
    id: "support",
    label: "应援中心",
    description:
      "公开账号、公告列表和筛选状态中的固定文字；账号与公告资料在原入口维护。",
    previewPath: "/support",
    paths: ["/support"],
    slots: [
      slot(
        "metaTitle",
        "搜索与分享",
        "页面标题",
        "single",
        "应援中心与公开账号",
        "浏览器标签中的页面标题。",
      ),
      slot(
        "metaDescription",
        "搜索与分享",
        "页面描述",
        "paragraph",
        "核对应援会与李婷的公开媒体账号，并查看有来源的公告、活动与应援档案。",
        "用于搜索结果和分享描述。",
        { maxLength: 180 },
      ),
      slot(
        "heroEyebrow",
        "首屏",
        "页面眉题",
        "single",
        "SUPPORT CENTER / 应援中心",
        "应援中心首屏标题上方的小字。",
      ),
      slot(
        "heroTitle",
        "首屏",
        "页面主标题",
        "single",
        "应援中心与公开账号",
        "应援中心首屏的大标题。",
      ),
      slot(
        "heroLead",
        "首屏",
        "页面导语",
        "paragraph",
        "先找到应援会与李婷的公开账号，再核对公告和活动。QQ 群号可直接复制，其他账号会打开对应平台主页。",
        "标题下的导语，说明应援中心提供什么。",
      ),
      slot(
        "fanclubTitle",
        "应援会账号",
        "应援会分组标题",
        "single",
        "应援会媒体矩阵",
        "应援会账号分组的标题。",
      ),
      slot(
        "fanclubDescription",
        "应援会账号",
        "应援会分组说明",
        "paragraph",
        "应援会公开入口与一号关注点，参与前先核对群名和群号。",
        "应援会账号分组标题下的说明。",
        { maxLength: 180 },
      ),
      slot(
        "idolTitle",
        "李婷账号",
        "李婷账号分组标题",
        "single",
        "李婷的媒体矩阵",
        "李婷本人账号分组的标题。",
      ),
      slot(
        "idolDescription",
        "李婷账号",
        "李婷账号分组说明",
        "paragraph",
        "李婷官方与个人账号按平台整理，打开后请再次核对账号名。",
        "李婷本人账号分组标题下的说明。",
        { maxLength: 180 },
      ),
      slot(
        "matrixEyebrow",
        "媒体矩阵",
        "媒体矩阵小标题",
        "single",
        "MEDIA MATRIX / 媒体入口",
        "媒体矩阵标题上方的小字。",
      ),
      slot(
        "matrixTitle",
        "媒体矩阵",
        "媒体矩阵标题",
        "single",
        "媒体矩阵",
        "公开账号区域的大标题。",
      ),
      slot(
        "matrixLead",
        "媒体矩阵",
        "媒体矩阵说明",
        "paragraph",
        "QQ 群号可直接复制，其他入口会打开对应平台主页。一号入口单独标记，打开后请再次核对账号名。",
        "说明这些入口怎样使用。",
      ),
      slot(
        "groupEmptyTitle",
        "媒体矩阵",
        "账号尚未核对时",
        "single",
        "入口核对中",
        "某一组暂无已启用账号时显示。",
      ),
      slot(
        "groupEmptyBody",
        "媒体矩阵",
        "账号尚未核对时的说明",
        "paragraph",
        "该组公开账号尚未完成核对。平台、账号名和目标链接确认后，会在这里列出。",
        "说明为什么暂时没有入口。",
      ),
      slot(
        "archiveEyebrow",
        "公告档案",
        "公告档案小标题",
        "single",
        "NOTICES & EVENTS / 公告档案",
        "公告区域标题上方的小字。",
      ),
      slot(
        "archiveTitle",
        "公告档案",
        "公告档案标题",
        "single",
        "公告与活动",
        "公告区域的大标题。",
      ),
      slot(
        "archiveLead",
        "公告档案",
        "公告档案说明",
        "paragraph",
        "这里保存已公开发布的应援公告、活动说明与完成记录。参与前请回到原公告核对。",
        "提醒访客回到原公告核对。",
      ),
      slot(
        "archiveEmpty",
        "公告档案",
        "没有可显示公告时",
        "paragraph",
        "目前没有可显示的应援记录。",
        "公告为空或筛选后没有条目时显示。",
      ),
    ],
  },
  {
    id: "stage-detail",
    label: "舞台详情共用文案",
    description: "所有舞台详情页共用的曲目、资料和返图区域文字。",
    previewPath: "/stages",
    paths: ["/stages"],
    slots: [
      slot(
        "metaFallbackTitle",
        "搜索与分享",
        "无法读取条目时的标题",
        "single",
        "舞台记录",
        "只在舞台条目无法读取时作为页面标题。",
      ),
      slot(
        "setlistEyebrow",
        "曲目",
        "曲目区小标题",
        "single",
        "SETLIST / 曲目",
        "曲目列表上方的小字。",
      ),
      slot(
        "setlistTitle",
        "曲目",
        "曲目区标题",
        "single",
        "这一场唱了什么",
        "曲目列表的标题。",
      ),
      slot(
        "setlistEmpty",
        "曲目",
        "没有曲目记录时",
        "paragraph",
        "曲目与站位等待有明确来源的补充。",
        "未收录曲目或站位时显示。",
      ),
      slot(
        "sourceLabel",
        "资料",
        "资料依据标签",
        "single",
        "资料依据",
        "舞台资料来源上方的短标签。",
        { maxLength: 30 },
      ),
      slot(
        "stillsEyebrow",
        "返图",
        "返图区小标题",
        "single",
        "STILLS / 返图",
        "现场照片区域上方的小字。",
      ),
      slot(
        "stillsTitle",
        "返图",
        "返图区标题",
        "single",
        "现场留影",
        "现场照片区域的标题。",
      ),
      slot(
        "stillsEmpty",
        "返图",
        "没有授权照片时",
        "paragraph",
        "噜噜说：这里还在等授权照片。",
        "舞台条目没有可公开展示的照片时显示。",
      ),
    ],
  },
  {
    id: "support-detail",
    label: "应援详情共用文案",
    description: "所有应援公告、活动与公开成果详情页共用的分区文字。",
    previewPath: "/support",
    paths: ["/support"],
    slots: [
      slot(
        "metaFallbackTitle",
        "搜索与分享",
        "无法读取条目时的标题",
        "single",
        "应援档案",
        "只在应援条目无法读取时作为页面标题。",
      ),
      slot(
        "guideEyebrow",
        "参与指引",
        "参与指引小标题",
        "single",
        "GUIDE / 参与前先读",
        "条目填写公开指引时显示在正文上方。",
      ),
      slot(
        "guideTitle",
        "参与指引",
        "参与指引标题",
        "single",
        "公开指引",
        "公告或活动填写公开指引时显示。",
      ),
      slot(
        "outcomeEyebrow",
        "公开成果",
        "公开成果小标题",
        "single",
        "OUTCOME / 公开成果",
        "条目填写已确认的公开成果时显示。",
      ),
      slot(
        "outcomeTitle",
        "公开成果",
        "公开成果标题",
        "single",
        "已经确认的部分",
        "公告或活动填写公开成果时显示。",
      ),
    ],
  },
  {
    id: "topic-detail",
    label: "专题详情共用文案",
    description: "常规专题详情页共用的节点和来源标签；纪念专题除外。",
    previewPath: "/",
    paths: ["/"],
    slots: [
      slot(
        "metaFallbackTitle",
        "搜索与分享",
        "无法读取专题时的标题",
        "single",
        "纪念专题",
        "只在专题条目无法读取时作为页面标题。",
      ),
      slot(
        "milestonesEyebrow",
        "专题节点",
        "专题节点小标题",
        "single",
        "MILESTONES / 纪念节点",
        "专题节点列表上方的小字。",
      ),
      slot(
        "milestonesSuffix",
        "专题节点",
        "节点标题后缀",
        "single",
        "的成长刻度",
        "接在专题类型后组成节点标题，例如“生日的成长刻度”。",
        { maxLength: 40 },
      ),
      slot(
        "sourceLabel",
        "资料",
        "资料来源标签",
        "single",
        "资料记录",
        "专题资料来源上方的短标签。",
        { maxLength: 30 },
      ),
    ],
  },
] as const satisfies readonly CopyPageDefinition[];

export const copyPageDefinitions =
  pageDefinitions as unknown as readonly CopyPageDefinition[];
export const copyPageIds = pageDefinitions.map(
  (definition) => definition.id,
) as [
  "site",
  "home",
  "about",
  "timeline",
  "stages",
  "gallery",
  "videos",
  "quotes",
  "guide",
  "support",
  "stage-detail",
  "support-detail",
  "topic-detail",
];
export type CopyPageId = (typeof copyPageIds)[number];

const definitionsByPage = new Map(
  copyPageDefinitions.map((definition) => [definition.id, definition]),
);

export function getCopyPageDefinition(page: string): CopyPageDefinition {
  const definition = definitionsByPage.get(page);
  if (!definition) throw new Error(`未知的文案页面：${page}`);
  return definition;
}

export function isCopyPageId(page: string): page is CopyPageId {
  return definitionsByPage.has(page);
}

export function defaultCopyValues(page: string): CopyValues {
  return Object.fromEntries(
    getCopyPageDefinition(page).slots.map((item) => [
      item.id,
      item.defaultValue,
    ]),
  );
}

export function resolveCopyValues(page: string, stored: unknown): CopyValues {
  const source =
    stored && typeof stored === "object" && !Array.isArray(stored)
      ? (stored as Record<string, unknown>)
      : {};
  const values: CopyValues = {};
  for (const item of getCopyPageDefinition(page).slots) {
    const storedValue = source[item.id];
    values[item.id] =
      typeof storedValue === "string" ? storedValue : item.defaultValue;
  }
  return values;
}

function slotSchema(item: CopySlotDefinition) {
  let value = z
    .string()
    .trim()
    .min(
      item.required ? 1 : 0,
      item.required ? `请填写“${item.label}”` : undefined,
    )
    .max(item.maxLength, `“${item.label}”不能超过 ${item.maxLength} 个字符`)
    .refine(
      (text) => !/<\/?[a-z][^>]*>/i.test(text),
      `“${item.label}”只能填写纯文本，不能包含 HTML 标签`,
    );
  if (item.maxLines) {
    value = value.refine(
      (text) => text.split(/\r?\n/).length <= item.maxLines!,
      `“${item.label}”最多填写 ${item.maxLines} 行`,
    );
  }
  return value;
}

export function copyValuesSchema(page: string) {
  const definition = getCopyPageDefinition(page);
  return z
    .object(
      Object.fromEntries(
        definition.slots.map((item) => [item.id, slotSchema(item)]),
      ),
    )
    .strict()
    .transform(
      (values) =>
        Object.fromEntries(
          Object.entries(values).map(([key, value]) => [
            key,
            String(value).replace(/\r\n/g, "\n"),
          ]),
        ) as CopyValues,
    );
}

export function validateCopySlot(
  page: string,
  slotId: string,
  input: string,
): { ok: true; value: string } | { ok: false; message: string } {
  const item = getCopyPageDefinition(page).slots.find(
    (candidate) => candidate.id === slotId,
  );
  if (!item) return { ok: false, message: "这个位置已不在当前文案清单中" };
  const result = slotSchema(item).safeParse(input);
  if (!result.success)
    return {
      ok: false,
      message: result.error.issues[0]?.message || "内容不符合要求",
    };
  return { ok: true, value: result.data.replace(/\r\n/g, "\n") };
}

export function changedCopySlots(
  page: string,
  before: CopyValues,
  after: CopyValues,
) {
  return getCopyPageDefinition(page)
    .slots.filter((item) => before[item.id] !== after[item.id])
    .map((item) => ({
      id: item.id,
      label: item.label,
      before: before[item.id] ?? "",
      after: after[item.id] ?? "",
    }));
}

const archivalOverrides: Partial<Record<CopyPageId, CopyValues>> = {
  site: {
    metaTitle: "李婷个人站 ｜ LI TING",
    metaDescription:
      "李婷（听听）的公开活动、舞台、影像与语录档案。由粉丝整理，非官方。",
    shareTitle: "李婷个人站 ｜ LI TING",
    shareDescription: "按日期和来源整理的公开资料。",
  },
  home: {
    heroLead: "听听，SNH48 二十三期生，Team SII 成员。",
    timelineEmpty: "时间轴暂无公开记录。",
    stageEmpty: "舞台档案暂无公开记录。",
    galleryEmpty: "影像在确认授权后收录。",
    videoEmpty: "视频索引暂无公开记录。可以先去舞台直拍查找演出。",
    quoteEmpty: "语录档案暂无公开记录。",
    guideEmpty: "入坑指南暂无公开条目。",
    supportEmpty: "应援中心暂无公开公告。",
  },
  about: {
    metaTitle: "人物档案",
    metaDescription: "李婷（听听）的基础资料、公开经历与出道、升格记录。",
    title: "李婷\n人物档案",
    lead: "李婷，昵称听听，2004 年 2 月 8 日出生于江西上饶。2025 年 9 月 23 日作为 SNH48 二十三期生出道，2026 年 2 月 8 日升格加入 Team SII。",
    empty: "人物档案暂无公开资料。",
    debutTitle: "二十三期生\n正式出道",
    debutBody: "2025 年 9 月 23 日，李婷作为 SNH48 二十三期生正式出道。",
    promotionTitle: "升格加入\nTeam SII",
    promotionBody: "2026 年 2 月 8 日，李婷升格加入 Team SII。",
    visualQuote: "",
    visualQuoteCredit: "",
  },
  timeline: {
    metaTitle: "成长时间轴",
    metaDescription: "按日期整理的李婷公开活动、舞台与成长节点。",
    title: "成长时间轴",
    lead: "这里按日期收录李婷的公开活动、舞台与成长节点。每条记录保留已知的时间和出处。",
    archiveEyebrow: "按日期排列",
    archiveTitle: "全部公开记录",
    emptyTitle: "时间轴暂无公开记录",
    emptyBody: "公开活动和成长节点核对来源后，会按日期列在这里。",
  },
  stages: {
    metaTitle: "公演与舞台",
    metaDescription: "按公演、曲目和日期整理的 Li Ting 舞台档案。",
    title: "公演与舞台",
    lead: "这里按公演、曲目、Unit 和日期整理李婷的舞台记录，并标明可核对的资料来源。",
  },
  gallery: {
    metaTitle: "影像收藏",
    metaDescription: "按主题和授权情况整理的 Li Ting 公开影像。",
    title: "影像收藏",
    intro: "这里按主题整理已确认授权的公开影像。",
    legacyTitle: "影像收藏",
    legacyLead: "按活动与主题整理已确认授权的公开影像。",
    countLabel: "张公开影像",
  },
  videos: {
    metaTitle: "切片瞬间",
    metaDescription: "按月份整理的 Li Ting 直播回放、舞台片段与视频出处。",
    title: "切片瞬间",
    lead: "这里按月份收录直播回放、切片和舞台片段。播放器只在你点击后加载，来源链接会一直保留。",
  },
  quotes: {
    metaTitle: "她说",
    metaDescription: "按日期、场景和来源整理的 Li Ting 语录档案。",
    title: "她说",
    lead: "这里分别记录原话与资料摘要。每条内容保留日期、场景和来源；没有可靠出处的引语不会收入。",
    empty: "当前筛选条件下没有记录。",
  },
  guide: {
    metaTitle: "入坑指南",
    metaDescription:
      "供新访客使用的 Li Ting 资料入口、舞台观看方法与官方渠道说明。",
    title: "入坑指南",
    lead: "第一次了解李婷，可以先读人物档案，再确认在哪里观看公演，最后从官方渠道查找完整内容。",
    empty: "入坑指南暂无公开条目。",
  },
  support: {
    metaTitle: "应援中心与公开账号",
    metaDescription: "李婷相关的公开账号、应援公告与活动记录。",
    heroEyebrow: "SUPPORT CENTER / 应援中心",
    heroTitle: "应援中心与公开账号",
    heroLead:
      "这里列出已核对的应援会与李婷公开账号，以及有来源的公告和活动记录。QQ 群号可直接复制，其他入口会打开对应平台。",
    fanclubTitle: "应援会公开入口",
    fanclubDescription: "应援会账号与 QQ 群入口。参与前先核对群名和群号。",
    idolTitle: "李婷公开账号",
    idolDescription: "按平台整理的官方与个人账号。打开后请再次核对账号名。",
    matrixTitle: "公开账号",
    matrixLead:
      "QQ 群号可以直接复制，其他入口会打开对应平台。标出一号的入口只有一个，打开后请再次核对账号名。",
    groupEmptyTitle: "暂无已核对账号",
    groupEmptyBody: "这一组账号完成核对后，会在这里列出平台、名称和入口。",
    archiveTitle: "公告与活动",
    archiveLead:
      "这里收录已公开发布的应援公告、活动说明和公开成果。参与前请回到原公告核对。",
    archiveEmpty: "暂无可显示的应援记录。",
  },
  "stage-detail": {
    setlistEyebrow: "曲目",
    setlistTitle: "本场曲目",
    setlistEmpty: "暂未收录可确认的曲目或站位资料。",
    stillsEyebrow: "现场照片",
    stillsTitle: "现场照片",
    stillsEmpty: "暂未收录已确认授权的现场照片。",
  },
  "support-detail": {
    guideEyebrow: "参与说明",
    guideTitle: "公开指引",
    outcomeEyebrow: "公开记录",
    outcomeTitle: "已经确认的成果",
  },
  "topic-detail": {
    milestonesEyebrow: "专题节点",
    milestonesSuffix: "的活动记录",
  },
};

export function archivalCopyValues(page: CopyPageId): CopyValues {
  return { ...defaultCopyValues(page), ...(archivalOverrides[page] || {}) };
}
