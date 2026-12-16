# 李婷成长时间轴补充调研

- 人物：SNH48 Team SII 成员李婷（二十三期生，昵称“听听”）
- 核对日期：2026-12-16
- 用途：为个人站「TIMELINE / 成长时间轴」补充可公开的成长节点
- 原则：同名人物、粉丝推测、缺少日期或把合作舞台误归为个人成果的信息不进入已发布内容。

## 本次建议上线

| 日期 | 节点 | 证据等级 | 原始来源 |
| --- | --- | --- | --- |
| 2025-12-31 | “燃call派对”跨年全团联合公演，留下《Battle Cry》《十字路口》《重生计划》等直拍 | 公开现场记录 | [Battle Cry Focus](https://www.bilibili.com/video/BV1MCicBzE5p)、[另两首 Focus](https://www.bilibili.com/video/BV1cficBbEH2) |
| 2026-01-17 | Team SII《INTO THE LIGHT》剧场公演，个人直拍记录 Unit《Over & Over》 | 公开现场记录 | [视频标题注明剧目及日期](https://www.bilibili.com/video/BV17rr9BJEnz) |
| 2026-06-05 | 年度青春盛典《最好的朋友》个人舞台 | 官方一手 | [SNH48 官方账号视频](https://www.bilibili.com/video/BV1T57k61E5t) |
| 2026-09-21 | 东方风云榜·上海大学生音乐节 | 公开现场记录 | [4K Focus](https://www.bilibili.com/video/BV13Vh66yEa7) |
| 2026-10-10 | Team SII 校园主题焕新公演《48Hz》首演 | 官方说明 + 现场记录 | [官方合集](https://space.bilibili.com/2832224/lists/9365158?type=season)、[李婷全场 Focus](https://www.bilibili.com/video/BV12FpJ6WEV7) |
| 2026-11-01 | 广州巡演《复苏》 | 公开现场记录 | [4K Focus](https://www.bilibili.com/video/BV1aK4F6pEeF) |
| 2026-12-13 | Team SII《13lue：未蓝》十三周年特别公演 | 官方视频 + 现场记录 | [官方全场视频](https://www.bilibili.com/video/BV1F7CyzQEjS)、[李婷全场 Focus](https://www.bilibili.com/video/BV1VUCXzYEs4)、[《春夏秋冬》片段](https://www.bilibili.com/video/BV1jMC1z2E5y)、[《今日之星》片段](https://www.bilibili.com/video/BV1yLCUzBEoE) |

### 核对说明

- **官方合集说明**：SNH48 官方账号《48Hz》直播回放合集写明：“2026年10月10日-10月11日，TEAM SII校园主题焕新公演《48Hz》迎来首演。”
- **官方单人舞台**：[《李婷〈最好的朋友〉》](https://www.bilibili.com/video/BV1T57k61E5t) 由 SNH48 官方账号于 2026-06-05 发布，也收录在官方账号的“2026年度青春盛典”合集。
- **周年公演日期**：官方全场视频标题写明 20261213；另外多份独立现场直拍也明确标注 2026-12-13。部分 Focus 的发布日期为 12 月 14 日，不能把上传日期当成演出日期。
- **粉丝直拍的用法**：公开直拍用于证明“某个具体舞台确有李婷的现场记录”；页面摘要只描述视频能直接支持的事实，不把 UP 主的评价扩写为官方奖项或身份。

## 暂不上线

- **2026-08-08 年度青春盛典领奖**：现有依据是一份公开 Focus 的标题，能说明李婷在总选舞台有记录，但奖项名称和具体领奖身份没有拿到官方出处。先不写成“获得某奖”。
- **2026 年 5 月 24 日《看春春欲晚》乐曜曲**：SNH48 官方账号的 4 月乐曜曲视频以刘增艳为表演者；另有李婷个人 Focus 记录，但李婷在该舞台中的具体角色没有核实，不能当成个人作品节点。
- **《1&1》考核与首演**：公开视频能确认李婷参加了考核并留下舞台记录，但最终入选名单、名次与项目身份未从官方说明中确认，暂不写成“入选”或“结业”。
- **2025-09-23 出道、2025-10-05《B·RISE 梦之门》首演、2026-02-08 升格**：这三项是站内已有档案。本轮没有找到比站长原始资料更具体、可直接引用的官方原公告，因此保留原记录；在补到一手链接前不据此扩写额外事实。

## 维护建议

新节点通过 `apps/api/prisma/timeline-stories.ts` 保存，并由可重复执行的导入脚本发布到现有内容版本体系。以后补充新材料时，优先替换 `sourceUrl` 为官方原帖或官方视频，再把粉丝直拍作为交叉核对链接放进内部备注。
