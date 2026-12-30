# 手工切片录入参考

只在录入合集/系列、需要逐条覆盖元数据或解释状态时读取本文件。

## 支持来源

- BV 号：`BV1W52HzKE1s`。
- 标准视频链接：`https://www.bilibili.com/video/BV...`，可带追踪参数。
- 合集：`https://space.bilibili.com/<mid>/lists/<id>?type=season`。
- 系列：`https://space.bilibili.com/<mid>/lists/<id>?type=series`。

不接受用户主页、搜索页、短链或非 B 站播放器地址。不要自动搜索候选。

## 清单格式

清单写到生产 `/tmp/liting-slices-<唯一标识>.json`。`videos` 适合逐条修正，`collections` 只接受统一的 `kind` 和 `tags`；需要给合集里的某条不同日期或歌曲时，把该条写成单独的视频条目。

```json
{
  "defaults": {
    "kind": "直播切片",
    "tags": []
  },
  "videos": [
    {
      "url": "https://www.bilibili.com/video/BV1W52HzKE1s",
      "date": "2026-12-28",
      "song": "用户明确提供的曲名",
      "kind": "直播切片"
    }
  ],
  "collections": [
    {
      "url": "https://space.bilibili.com/259689/lists/9782181?type=season",
      "kind": "直播切片",
      "tags": ["官方切片"]
    }
  ]
}
```

可用字段：

- `title`：用户明确指定的展示标题；否则使用 B 站原标题做 NFKC 和空白规范化。
- `date`：用户明确给出的 `YYYY-MM-DD`。
- `kind`：`直播切片`、`官方直拍`、`官方切片`、`粉丝二创`，默认 `直播切片`。`直播回放` 由自动同步维护，禁止手工导入。
- `song`、`production`、`summary`、`note`、`tags`：只在用户明确提供时填写，不猜。
- `confirmed`：仅用于逐视频条目。公开元数据没有李婷/听听证据时脚本会拒绝；用户明确确认归属后才能写 `true`。

## 字段推导

1. 标题：用户覆盖值 > B 站原标题规范化值。
2. 类型：逐视频覆盖 > 合集统一值 > 全局默认 > `直播切片`。
3. 日期：显式 `date` > 标题中的完整年月日 > 上海时区视频发布日期。只有前两者算明确演出/内容日期；回退发布日期时 `sourceNote` 会记录依据。
4. 标签：类型、`YYYY-MM` 月份，再合并默认/合集/逐视频标签并去重。
5. UP 主、BVID、CID、播放器地址、发布日期和时长始终取自 B 站详情；`sourceUrl` 固定为规范视频地址。

## 试运行状态

- `CREATE`：新 BV，且当前没有 VIDEO 条目占用。
- `UNCHANGED`：同 BV 的 `bilibili-clip-*` 已存在，除核对日期外内容一致。
- `UPDATE`：仅传入 `--update` 时，允许为已有自管切片创建下一修订。
- `NEEDS_UPDATE`：已有切片与输入不同，但未传 `--update`。整批阻断，向用户展示差异并等明确修正指令。
- `PROTECTED`：已有自管切片已下架或归档；不自动恢复，报告后由用户决定是否使用管理命令 `restore`。
- `CONFLICT`：同一 BV 已属于回放、其他人工条目、类型不一致或对应多个条目；整批阻断。
- `ERROR`：网络、隐私/不可访问、归属不明或契约校验失败；整批阻断。

`--apply` 才会写库；`--allow-over-limit` 只在用户确认超过 20 条新增的清单后使用。写入成功会记录 `content.bilibili_slice.create` 或 `content.bilibili_slice.update` 审计，并在提交后刷新缓存。
