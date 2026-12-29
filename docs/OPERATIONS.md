# 部署、备份与恢复

## 首次部署

1. 准备一台装有 Docker Engine 与 Compose 插件的 Linux 主机，并把域名解析到该主机。
2. 复制 `.env.docker.example` 为 `.env.docker`，替换所有口令与 32 位以上随机缓存密钥。
3. 把 `SITE_ADDRESS`、`WEB_ORIGIN` 与 `NEXT_PUBLIC_SITE_URL` 设置为实际 HTTPS 域名。
4. 创建 `media/private`、`media/public` 与 `backups`。
5. 先启动数据库和 API：`docker compose --env-file .env.docker up -d --build db api`。
6. 从运行中的 API 导出公开内容快照：
   ```bash
   docker compose --env-file .env.docker run --rm --no-deps \
     -e PUBLIC_API_URL=http://api:3001/api/v1 \
     -e PUBLIC_SNAPSHOT_OUTPUT=/out/public-content-snapshot.json \
     -v "$PWD/apps/web:/out" \
     api node_modules/.bin/tsx apps/api/scripts/export-public-snapshot.ts
   ```
7. 使用该快照构建并启动 Web：`docker compose --env-file .env.docker up -d --build web caddy`。
8. 用 `docker compose --env-file .env.docker run --rm -e ... api node apps/api/dist/create-admin.js` 创建唯一最高管理员；同一命令也可用 `ADMIN_USER_ID` 恢复该账号。
9. 需要初始档案时运行 `docker compose --env-file .env.docker run --rm api ./apps/api/node_modules/.bin/tsx apps/api/prisma/seed.ts`；种子不会覆盖同 slug 的已有内容。

10. 用最高管理员邮箱和密码登录 `/admin`，在“账号与权限”页为成员创建账号和临时密码，并上传第一张已授权素材、发布内容。

后台已移除 QQ 登录与访问申请。成员使用邮箱和密码登录，最高管理员通过“账号与权限”页创建和恢复账号。

公开页面使用 10 分钟后备刷新的 ISR。首次构建必须提供内容快照，否则构建会直接失败，避免把空页冻结进镜像。Web 缓存目录挂载在 `web_cache` 卷中；重建 Web 镜像后普通访问仍直接读取 ISR 产物。内容快照只是构建产物，数据库仍是唯一内容源。

如果部署在需要 ICP 备案的中国大陆主机，域名和公网入口应先完成相应备案。站点没有依赖任何海外运行时分析服务；B 站播放器只在访客点击视频后连接。

## 影像收藏与图床

新的影像收藏只把公开图片交给 Freeimage。图床密钥只放在 API 容器读取的 `.env.docker` 中；网页容器只接收自己的站点地址与缓存刷新密钥。曾在聊天、日志或其他公开位置出现过的密钥必须作废，重新生成后再写入部署环境。

首次部署时先保持 `GALLERY_COLLECTION_ENABLED=false`，让公开页继续使用旧图库。完成数据库迁移后，先预检、再迁移，最后切换：

```bash
docker compose --env-file .env.docker run --rm api \
  ./apps/api/node_modules/.bin/tsx apps/api/scripts/migrate-gallery.ts --dry-run

docker compose --env-file .env.docker run --rm api \
  ./apps/api/node_modules/.bin/tsx apps/api/scripts/migrate-gallery.ts
```

脚本只导入当前已发布且已确认授权的媒体，沿用旧分类名称；重复运行时按清理后母版摘要跳过已导入照片，并重试上次未完成的部分。失败照片不会进入公开接口。确认脚本成功且后台显示全部照片“公开中”后，把 `GALLERY_COLLECTION_ENABLED` 改为 `true` 并重启 Web：

```bash
docker compose --env-file .env.docker up -d --force-recreate web
```

本地母版位于 `MEDIA_ROOT/gallery-private`，不会通过 Caddy 公开。公开图墙只使用图床地址。后台上传或编辑后无需等待内容缓存刷新；图床故障时新照片保持“尚未完成”，修复后可只补传缺失尺寸。永久移除站内记录不会删除图床副本，后台会明确提示这一点。

## 健康检查

```bash
docker compose --env-file .env.docker ps
docker compose --env-file .env.docker exec api node -e "fetch('http://127.0.0.1:3001/api/v1/health').then(async r=>{console.log(await r.text());process.exit(r.ok?0:1)})"
curl -fsS https://example.com/api/v1/public/site
```

API 容器健康检查会执行真实 PostgreSQL 查询。Caddy、Web 与 API 都设置自动重启。

健康接口同时返回运行时长、数据库查询延迟和常驻内存，可用于轻量监控：

```bash
curl -fsS https://example.com/api/v1/health
curl -sI https://example.com/stages
curl -sI https://example.com/videos
```

公开页面由 Next.js ISR 提供。响应中的 `X-Nextjs-Cache` 可区分 `HIT`、`MISS` 与后台再生成，`Cache-Control` 中的 `s-maxage=600` 表示十分钟后备刷新周期。后台发布和批量同步会主动失效 `public-content` 标签，不需要等待该周期。

## 每日备份

`scripts/backup.sh` 用 PostgreSQL 自定义格式导出数据库，并打包整个媒体目录：

```bash
./scripts/backup.sh
```

备份位于 `backups/YYYYMMDDTHHMMSSZ/`，包含 `database.dump`、`media.tar.gz` 和 SHA-256。建议通过主机级 cron 每日执行，并把整个时间戳目录复制到另一台机器或对象存储。保留至少十四天，定期做一次恢复演练。只保留同一主机上的副本不构成灾难恢复。

数据库口令由 Compose 注入。若在宿主机直接运行脚本，请确保当前 shell 中 `POSTGRES_USER` 和 `POSTGRES_DB` 与 `.env.docker` 一致，或先导出它们。

## 恢复

恢复会先校验文件，再停止 Web 和 API、覆盖数据库、恢复媒体并重新启动：

```bash
./scripts/restore.sh backups/YYYYMMDDTHHMMSSZ
```

恢复完成后检查健康接口、首页、后台登录、最近发布版本和一张公开媒体图。不要在损坏的数据库上反复启动迁移；保留失败现场并换一台新主机恢复备份。

## 升级与迁移

- 每次部署先执行一次镜像构建，`migrate` 服务会自动运行 `prisma migrate deploy`。
- API 只有在迁移成功后才启动。
- 数据库或内容 schema 变更必须新增迁移，不修改已经部署的历史迁移。
- 发布前在副本数据库恢复最新备份并试跑迁移与 `pnpm build`。

### Web 静态资源发版门禁

Next standalone 进程只从运行目录内的 `apps/web/.next/standalone/apps/web/.next/static` 和 `apps/web/.next/standalone/apps/web/public` 提供资源。手工发版把 `.next` 复制成不完整目录时，HTML 已经是新版，但 Chunk、CSS、插画和动效仍会 404。发版必须把这两组文件与 standalone 视为同一个原子构建，并依次通过两道门禁：

```bash
# 切换前：逐文件比较构建产物与 standalone 运行副本的路径和 SHA-256。
pnpm release:verify --files-only --web-root /www/wwwroot/liting.aiting.fan/apps/web

# 重启并重载反代后：检查真实页面、HTML 引用的全部资源、固定公开资源、状态码与 MIME。
pnpm release:verify --base https://liting.aiting.fan
```

第一道门禁会拒绝缺失的 `static/public` 文件、内容不一致和多余文件；第二道会拒绝 404、空响应、把 CSS/JS 返回成 `text/plain` 或 `text/html`。脚本非零退出时不得宣布发版成功。PM2 场景必须停止切流并恢复上一份完整 `.next`，Docker 场景应使用保持不健康的新容器不接流。

新版本应先在独立目录完成解包、资源复制和第一道检查，再切换并重启；不能在已经切换页面后逐项补文件。保留上一份可运行的完整 `.next`，直到第二道门禁通过。

PM2 主机使用安装脚本完成上述顺序：

```bash
PATH=/www/server/nodejs/v22.22.0/bin:$PATH \
  scripts/install-web-release.sh <web-artifact.tar.gz> <release-id> https://liting.aiting.fan
```

脚本先在独立目录补齐 standalone 的 `static/public` 并执行文件门禁，失败时线上目录完全不动；切换并重启后如果 HTTP 门禁失败，会自动换回上一份 `.next` 并重启旧版。只有两道门禁都通过，旧版才会移入 `backups/release-web-<id>`。

## 页面文案

后台“页面文案”使用独立的 `CopyPage` 与 `CopyRevision` 表。迁移只建立结构和权限，不会替换现网文字；没有已发布记录的页面继续读取程序中登记的现网原文。

第一次部署后，可以先预检“档案馆说明”版本，再把它逐页保存为待审版本：

```bash
pnpm --filter @liting/api copy:seed-drafts -- --dry-run
pnpm --filter @liting/api copy:seed-drafts
```

脚本需要一个已完成密码设置的站长账号，用来记录提交者。它只提交待审版本，不改变公开页面；重复运行不会为相同内容再建候选稿。在后台确认预览后再由管理员发布。公开内容快照同时包含 `/public/copy/<page>`，因此仍须先导出快照再构建 Web，不能拿升级前的快照构建新代码。

## 日志和审计

- 容器日志使用 `docker compose --env-file .env.docker logs api web caddy`；日志中不得输出密码、会话 token、授权凭证全文。
- 发布、下线、创建用户、修改权限、修改设置与归档媒体写入 `AuditLog`，管理员在后台“操作记录”查看。
- 公开页面与登录后的后台工作台会加载 51.LA 公开统计挂件。统计配置只使用公开站点 ID，不保存访客账号，也不把后台操作记录发送给统计服务。

## 回退

内容回退：管理员选择旧修订版重新发布，不需要改数据库。

代码回退：保留上一版镜像标签与兼容数据库迁移；先备份，再部署旧镜像。若数据库迁移不可向后兼容，应恢复到升级前备份，而不是让旧代码直接连接新结构。
