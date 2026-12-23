import test from "node:test";
import assert from "node:assert/strict";
import {
  bilibiliSourcesSchema,
  bilibiliPlaybackUrl,
  defaultSupportCenterConfig,
  galleryPhotoUpdateSchema,
  normalizeBilibiliPlayerUrl,
  normalizeStoredSupportCenterConfig,
  parseContentData,
  supportCenterSchema,
  supportSchema,
  videoSchema,
} from "./index.js";

const source = {
  sourceUrl: "https://www.snh48.com/",
  sourceCheckedAt: "2026-12-16",
  sourceNote: "公开资料核对",
};

test("support content rejects fundraising fields", () => {
  assert.throws(() =>
    parseContentData("SUPPORT", {
      date: "2026-02-08",
      year: 2026,
      kind: "公开成果",
      state: "已归档",
      title: "生日公演应援",
      summary: "记录现场公开完成情况",
      targetAmount: 10000,
      ...source,
    }),
  );
  assert.equal(supportSchema.safeParse({}).success, false);
});

test("gallery photo metadata accepts optional web sources and rejects scripts", () => {
  const base = {
    categoryId: "833bb2c8-60e4-45ec-87f9-259bc09f87e5",
    altText: "舞台上转身的瞬间",
    tags: ["舞台"],
  };
  assert.equal(
    galleryPhotoUpdateSchema.safeParse({ ...base, source: "https://example.com/photo" }).success,
    true,
  );
  assert.equal(
    galleryPhotoUpdateSchema.safeParse({ ...base, source: "javascript:alert(1)" }).success,
    false,
  );
  assert.equal(
    galleryPhotoUpdateSchema.safeParse({ ...base, altText: "" }).success,
    false,
  );
});

test("support announcements also accept activities", () => {
  const result = supportSchema.safeParse({
    date: "2026-12-20",
    year: 2026,
    kind: "活动公告",
    state: "进行中",
    title: "冬季线下活动说明",
    summary: "仅整理已经公开发布的活动时间、地点与参与边界。",
    ...source,
  });
  assert.equal(result.success, true);
});

test("support center links keep two groups and only public web protocols", () => {
  const config = structuredClone(defaultSupportCenterConfig);
  config.groups[0]!.accounts = [
    {
      id: "00000000-0000-4000-8000-000000000001",
      platform: "WEIBO",
      name: "应援会公开账号",
      handle: "@example",
      url: "https://example.com/public",
      note: "一号链接与应援会公告入口",
      isPrimary: true,
      checkedAt: "2026-12-16",
      enabled: true,
    },
  ];
  assert.equal(supportCenterSchema.safeParse(config).success, true);

  const unsafe = structuredClone(config);
  unsafe.groups[0]!.accounts[0]!.url = "javascript:alert(1)";
  assert.equal(supportCenterSchema.safeParse(unsafe).success, false);

  const duplicate = structuredClone(config);
  duplicate.groups[1]!.id = duplicate.groups[0]!.id;
  assert.equal(supportCenterSchema.safeParse(duplicate).success, false);

  const secondPrimary = structuredClone(config);
  secondPrimary.groups[0]!.accounts.push({
    ...secondPrimary.groups[0]!.accounts[0]!,
    id: "00000000-0000-4000-8000-000000000002",
    isPrimary: true,
  });
  assert.equal(supportCenterSchema.safeParse(secondPrimary).success, false);

  const reversed = structuredClone(config);
  reversed.groups.reverse();
  const normalized = supportCenterSchema.parse(reversed);
  assert.deepEqual(
    normalized.groups.map((group) => group.id),
    ["fanclub", "idol"],
  );
});

test("support center ships the five verified accounts", () => {
  const config = supportCenterSchema.parse(defaultSupportCenterConfig);
  const accounts = config.groups.flatMap((group) => group.accounts);
  assert.equal(accounts.length, 5);
  assert.equal(
    accounts.filter((account) => account.platform === "QQ_GROUP").length,
    1,
  );
  assert.equal(accounts[0]?.platform, "QQ_GROUP");
  assert.equal(accounts[0]?.handle, "961957039");
  assert.equal(accounts[0]?.isPrimary, true);
  assert.equal(
    accounts.some(
      (account) =>
        account.url?.includes("?") || account.url?.includes("utm_"),
    ),
    false,
  );
});

test("QQ groups use numeric handles while other accounts require links", () => {
  const invalidGroup = structuredClone(defaultSupportCenterConfig);
  invalidGroup.groups[0]!.accounts[0]!.handle = "not-a-number";
  assert.equal(supportCenterSchema.safeParse(invalidGroup).success, false);

  const missingLink = structuredClone(defaultSupportCenterConfig);
  delete missingLink.groups[1]!.accounts[0]!.url;
  assert.equal(supportCenterSchema.safeParse(missingLink).success, false);

  const qqOnly = structuredClone(defaultSupportCenterConfig);
  qqOnly.groups[0]!.accounts[0]!.url = "https://example.com/ignored";
  assert.equal(supportCenterSchema.safeParse(qqOnly).success, true);
});

test("legacy empty starter configs upgrade without replacing custom settings", () => {
  const legacy = {
    version: 1,
    eyebrow: "应援中心",
    title: "应援中心与公开账号",
    lead: "先找到应援会与李婷的公开账号，再核对公告和活动。每个入口都列出平台、账号名与核对日期。",
    notice:
      "请以已核对账号发布的原公告为准。本站不提供付款、报名、收款码或个人名单。",
    primaryActionLabel: "查看公开账号",
    groups: [
      {
        id: "fanclub",
        title: "应援会媒体矩阵",
        description: "集中列出应援会公开账号与一号链接，参与前先核对账号名。",
        accounts: [],
      },
      {
        id: "idol",
        title: "李婷的媒体矩阵",
        description: "按平台整理李婷相关的公开账号与官方页面。",
        accounts: [],
      },
    ],
  };
  assert.equal(
    normalizeStoredSupportCenterConfig(legacy)?.groups.flatMap(
      (group) => group.accounts,
    ).length,
    5,
  );

  const custom = structuredClone(legacy);
  custom.title = "站点自定义账号页";
  const normalized = normalizeStoredSupportCenterConfig(custom);
  assert.equal(normalized?.title, "站点自定义账号页");
  assert.equal(normalized?.groups[0]?.accounts.length, 0);
});

test("video references must be Bilibili BV ids", () => {
  const base = {
    date: "2026-04-01",
    year: 2026,
    title: "《看春春欲晚》舞台",
    kind: "官方直拍",
    platform: "bilibili",
    bvid: "BV1p5sm6vEJR",
    sourceUrl: "https://www.bilibili.com/video/BV1p5sm6vEJR",
    sourceCheckedAt: "2026-12-16",
  };
  assert.equal(videoSchema.safeParse(base).success, true);
  assert.equal(
    videoSchema.safeParse({ ...base, bvid: "not-a-bv" }).success,
    false,
  );
});

test("video records support monthly live replays and normalized iframe players", () => {
  const live = parseContentData("VIDEO", {
    date: "2026-12-15",
    year: 2026,
    month: "2026-12",
    title: "李婷直播回放 · 2026.12.15",
    kind: "直播回放",
    platform: "bilibili",
    bvid: "BV1BdrDBGEag",
    playerUrl:
      '<iframe src="//player.bilibili.com/player.html?bvid=BV1BdrDBGEag&cid=35451047540&p=1"></iframe>',
    sourceUrl: "https://www.bilibili.com/video/BV1BdrDBGEag",
    sourceCheckedAt: "2026-12-16",
  });
  assert.equal(live.month, "2026-12");
  assert.match(
    live.playerUrl || "",
    /^https:\/\/player\.bilibili\.com\/player\.html\?/,
  );
});

test("Bilibili sync sources are validated database configuration", () => {
  const config = bilibiliSourcesSchema.parse({
    stages: [
      {
        kind: "collection",
        mid: 259689,
        id: 7699597,
        name: "李婷 | focus",
        production: "B站合集「李婷 | focus」",
        pageUrl: "https://space.bilibili.com/259689/lists/7699597",
      },
    ],
    videos: [
      {
        kind: "collection",
        mid: 259689,
        id: 9782181,
        name: "李婷直播合集202612",
        month: "2026-12",
      },
    ],
  });
  assert.equal(config.stages[0]?.enabled, true);
  assert.equal(config.videos[0]?.month, "2026-12");
  assert.equal(
    bilibiliSourcesSchema.safeParse({
      stages: [{ kind: "series", mid: 1, name: "缺少 id" }],
      videos: [],
    }).success,
    false,
  );
});

test("stage clips accept pasted Bilibili iframe code and normalize its player address", () => {
  const iframe = String.raw`<iframe src="//player.bilibili.com/player.html?isOutside=true&amp;aid=115911470157951&amp;bvid=BV1BdrDBGEag&amp;cid=35451047540&amp;p=1&amp;autoplay=1&amp;unknown=value" scrolling="no" allowfullscreen="true"></iframe>`;
  const normalized = normalizeBilibiliPlayerUrl(iframe);
  assert.equal(
    normalized,
    "https://player.bilibili.com/player.html?isOutside=true&autoplay=0&bvid=BV1BdrDBGEag&aid=115911470157951&cid=35451047540&p=1",
  );
  const stage = parseContentData("STAGE", {
    date: "2026-12-16",
    year: 2026,
    production: "公开演出",
    title: "舞台直拍",
    summary: "记录一段有明确演出信息的舞台直拍。",
    clips: [{ title: "舞台直拍", playerUrl: iframe }],
    ...source,
  });
  assert.equal(stage.clips[0]?.playerUrl, normalized);
});

test("public stage playback starts muted at the best quality available to the official player", () => {
  const playback = bilibiliPlaybackUrl(
    "https://player.bilibili.com/player.html?autoplay=0&bvid=BV1BdrDBGEag&cid=35451047540&p=1",
  );
  assert.equal(
    playback,
    "https://player.bilibili.com/player.html?isOutside=true&autoplay=1&bvid=BV1BdrDBGEag&cid=35451047540&p=1&muted=1&high_quality=1&danmaku=0&poster=0",
  );
  assert.equal(
    bilibiliPlaybackUrl(
      "https://player.bilibili.com/player.html?autoplay=0&bvid=BV1BdrDBGEag&cid=35451047540&p=1",
      { muted: false },
    ),
    "https://player.bilibili.com/player.html?isOutside=true&autoplay=1&bvid=BV1BdrDBGEag&cid=35451047540&p=1&muted=0&high_quality=1&danmaku=0&poster=0",
  );
});

test("stage clips reject non-Bilibili players and scripts", () => {
  assert.equal(
    normalizeBilibiliPlayerUrl(
      '<iframe src="https://example.com/player.html?bvid=BV1BdrDBGEag"></iframe>',
    ),
    null,
  );
  assert.equal(normalizeBilibiliPlayerUrl("javascript:alert(1)"), null);
  assert.equal(
    normalizeBilibiliPlayerUrl(
      "https://player.bilibili.com/player.html?bvid=invalid",
    ),
    null,
  );
  assert.equal(
    parseContentData("STAGE", {
      date: "2026-12-16",
      year: 2026,
      production: "公开演出",
      title: "舞台直拍",
      summary: "记录一段有明确演出信息的舞台直拍。",
      ...source,
    }).clips.length,
    0,
  );
});

test("timeline day order is optional for existing records", () => {
  const event = parseContentData("TIMELINE", {
    date: "2026-02-08",
    year: 2026,
    category: "舞台",
    title: "第一次公开舞台",
    summary: "记录第一次站上公开舞台的经历。",
    ...source,
  });

  assert.equal(event.dayOrder, 0);
  assert.equal(
    parseContentData("TIMELINE", { ...event, dayOrder: 2 }).dayOrder,
    2,
  );
  assert.throws(() =>
    parseContentData("TIMELINE", { ...event, dayOrder: 1.5 }),
  );
});
