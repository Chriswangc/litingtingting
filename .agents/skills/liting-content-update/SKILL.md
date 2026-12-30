---
name: liting-content-update
description: 更新李婷个人站（liting.aiting.fan）的 B 站公演舞台、直播回放，或按用户提供的 B 站链接/合集录入、修正、下架、归档和恢复切片。只在运营该站内容时使用；不用于一般代码开发或其他成员站点。
---

# 李婷站内容更新

操作李婷站线上内容。内容规则和边界优先于速度：常规新增与更新可以在用户明确说“更新/同步/录入”后写生产；修正已有切片、超过新增上限、下架、归档、恢复和补齐归属证据都必须先展示计划再等用户确认。

## 固定环境

- 生产仓库：`/www/wwwroot/liting.aiting.fan`，API 目录：`/www/wwwroot/liting.aiting.fan/apps/api`。
- 线上域名：`https://liting.aiting.fan`。API 本机地址：`http://127.0.0.1:3101/api/v1`，Next 本机端口 `3100`。
- 生产访问使用可用的 `mcp__baota_mcp__Bash`、`mcp__baota_mcp__Read` 等宝塔工具。没有生产访问权限就停止并说明，不寻找或保存其他登录方式。
- Node：`/www/server/nodejs/v22.22.0/bin/node`；脚本通过生产仓库内的 `./node_modules/tsx/dist/cli.mjs --env-file-if-exists=.env` 运行。
- 不读取或输出口令、会话令牌、缓存密钥、`.env` 全文。只可查看非敏感配置或数据库聚合结果。

## 先判断用户要做什么

| 用户表达 | 范围 |
| --- | --- |
| “更新舞台/公演/直拍” | 只同步舞台 `STAGE` |
| “更新切片/视频/回放”，但没有给具体切片链接 | 只同步直播回放 `VIDEO` |
| “舞台和切片都更新/更新全部内容” | 依次同步舞台和直播回放 |
| 给出新的 B 站视频、合集或系列链接，要求“加切片/录入” | 用手工切片导入，不再重复导入回放 |
| “这条标题/日期/歌曲错了，改成……” | 只修正 `bilibili-clip-*` 自管切片，需展示差异并确认 |
| 明确要求下架、归档或恢复某条受管内容 | 管理受管内容，先试运行并单独确认 |

不要把“更新切片”理解成自动去 B 站搜索新切片。真正的手工切片来源始终由用户提供。

## 生产预检

每次写入前用宝塔 Bash 做只读检查：

```bash
G="git -c safe.directory=/www/wwwroot/liting.aiting.fan"
cd /www/wwwroot/liting.aiting.fan
$G status --short
$G log -1 --oneline
curl -fsS http://127.0.0.1:3101/api/v1/health
ls apps/api/scripts/import-bilibili-fancams.ts \
   apps/api/scripts/import-bilibili-live-replays.ts \
   apps/api/scripts/import-bilibili-slices.ts \
   apps/api/scripts/manage-bilibili-content.ts
```

生产工作区不干净、所需脚本不存在或健康检查失败时停止，不强行重置生产仓库。记录写入前基线，例如：

```sql
select type, "publishedKind", count(*)
from "ContentEntry"
where type in ('STAGE','VIDEO') and "archivedAt" is null and "publishedRevisionId" is not null
group by type, "publishedKind" order by type, "publishedKind";
```

生产数据库用 `sudo -u postgres psql -d liting -X` 只读查询。

## 自动同步舞台和回放

生产脚本较长，通过后台任务运行并把退出码与输出写到 `/tmp` 唯一日志，再用宝塔 Read 或 Bash 检查。执行前删除同名旧日志，不能把旧输出当成本次结果。

1. 先对请求的每个栏目运行 `--dry-run`：

   ```bash
   cd /www/wwwroot/liting.aiting.fan/apps/api
   /www/server/nodejs/v22.22.0/bin/node ./node_modules/tsx/dist/cli.mjs \
     --env-file-if-exists=.env scripts/import-bilibili-fancams.ts --dry-run

   /www/server/nodejs/v22.22.0/bin/node ./node_modules/tsx/dist/cli.mjs \
     --env-file-if-exists=.env scripts/import-bilibili-live-replays.ts --dry-run
   ```

2. 读取逐条状态和汇总。`NEW` 才是新增；`UPDATE` 是已发布受管条目的正常刷新；`UNCHANGED` 不写；`PROTECTED` 是已下架或归档条目，必须保持原状并写进报告。B 站错误、分页不完整、试运行非零退出时不得正式写入。
3. 每个栏目本轮 `NEW` 超过 20 条时，展示新增 BVID、标题和数量等用户确认。只有用户针对这份清单明确确认后，正式命令才加 `--allow-over-limit`。
4. 正式执行时去掉 `--dry-run`，其余参数不变。脚本会直接发布新增和普通更新、写入修订，并尝试刷新缓存。两个栏目都请求时按舞台、回放的顺序执行；一个成功一个失败要如实报告部分完成状态，不能把前一个成功回滚成“全部失败”。
5. `HTTP 412` 表示 B 站限流。脚本已带匿名 Cookie、退避和降并发；仍失败时停止本次，不立即反复重试，更不修改代码。

## 录入真正的手工切片

读取 [references/slice-intake.md](references/slice-intake.md) 获取清单格式、字段优先级和状态含义。

- 只在用户提供具体视频或合集/系列后操作，把标准化输入写到生产 `/tmp/liting-slices-<id>.json`，不要把临时清单提交到仓库。
- 默认类型 `直播切片`。只有用户明确说官方直拍、官方切片或粉丝二创时才覆盖。歌曲、制作信息不从标题猜测；用户没给就省略。
- 标题、日期、归属校验由脚本完成。`confirmed: true` 只能在用户看过归属不明提示并明确确认“这条确实属于李婷/听听”后填写。
- 先不带 `--apply` 运行：

  ```bash
  /www/server/nodejs/v22.22.0/bin/node ./node_modules/tsx/dist/cli.mjs \
    --env-file-if-exists=.env scripts/import-bilibili-slices.ts --manifest /tmp/liting-slices-<id>.json
  ```

- `CREATE` 在不超过 20 条且无其他阻断时属于用户已授权的常规录入；确认后加 `--apply`。超过 20 条先展示清单并等待确认，之后加 `--apply --allow-over-limit`。
- `CONFLICT`、`ERROR`、`NEEDS_UPDATE` 任一存在时整批不写。`PROTECTED` 保持不动并报告。
- 修正已有手工切片只在用户明确要求修正后使用 `--update` 试运行，展示字段变化并得到确认，再加 `--apply --update`。类型创建后不可改；同 BV 已属于回放或人工条目时不要绕过冲突。
- 新脚本整批在一个事务中写入；任何执行前复核失败都不应部分落库。成功后按输出核验，并清理临时清单。

## 明确确认后的管理动作

`unpublish`、`archive`、`restore` 只能用于 `bilibili-focus-*`、`bilibili-live-*`、`bilibili-clip-*`。先不带 `--apply` 试运行并展示结果，等用户单独确认后再执行：

```bash
/www/server/nodejs/v22.22.0/bin/node ./node_modules/tsx/dist/cli.mjs \
  --env-file-if-exists=.env scripts/manage-bilibili-content.ts unpublish <slug或BV> --apply
```

- `unpublish` 只清空公开指针，保留修订；`archive` 记录归档时间并下线；`restore` 只恢复最后一份历史上真正发布过的修订，不发布草稿。
- 不永久删除数据库记录，不直接改人工维护或其他非托管 slug。
- 下架后的受管舞台/回放以后同步时会被标为 `PROTECTED` 并跳过；只有用户明确要求恢复才使用 `restore`。

## 写入后核验与报告

写入后至少核验：

1. 数据库总数、`publishedKind` 分布、相关 slug 的修订版本、`sourceCheckedAt` 和最近审计动作。
2. 本机 API 健康与公开列表 `total`；新增或修正条目请求公开详情 URL 应返回 200 且字段符合预期。
3. 对应公开页 `/stages`、`/videos` 返回 200，页面中能找到新增标题；删除/下架后确认页面或公开接口不再返回该条。可用 `curl --resolve liting.aiting.fan:443:127.0.0.1` 检查真实 Nginx 链路，`x-nextjs-cache: HIT` 表示已读缓存产物。
4. 脚本报告缓存刷新失败时，内容可能已入库但页面仍可能滞后至多约 10 分钟。必须明确写“已写入，页面缓存待刷新”，不能宣称完整上线。

报告按以下顺序简洁输出：请求范围；更新前后数量；新增/修正的具体标题和 BVID；受保护跳过或冲突；缓存与页面核验；失败位置或等待用户确认的事项。不要粘贴密钥、完整环境文件或无关日志。

## 停止条件

遇到以下情况只诊断并报告：生产仓库有未知改动或脚本缺失；试运行失败或来源数据不完整；归属、日期、类型、来源有歧义；需要修改同步脚本、接口、schema 或部署代码；缓存刷新失败需说明滞后；用户未确认修正、超限、下架、归档或恢复。内容运营不授权改代码或自动部署。
