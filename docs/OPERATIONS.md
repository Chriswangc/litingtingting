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
8. 用 `docker compose --env-file .env.docker run --rm -e ... api node apps/api/dist/create-admin.js` 创建第一位管理员。
9. 需要初始档案时运行 `docker compose --env-file .env.docker run --rm api ./apps/api/node_modules/.bin/tsx apps/api/prisma/seed.ts`；种子不会覆盖同 slug 的已有内容。
10. 登录 `/admin`，上传第一张已授权素材，再发布内容。

公开页面使用 10 分钟后备刷新的 ISR。首次构建必须提供内容快照，否则构建会直接失败，避免把空页冻结进镜像。Web 缓存目录挂载在 `web_cache` 卷中；重建 Web 镜像后普通访问仍直接读取 ISR 产物。内容快照只是构建产物，数据库仍是唯一内容源。

如果部署在需要 ICP 备案的中国大陆主机，域名和公网入口应先完成相应备案。站点没有依赖任何海外运行时分析服务；B 站播放器只在访客点击视频后连接。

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

## 日志和审计

- 容器日志使用 `docker compose --env-file .env.docker logs api web caddy`；日志中不得输出密码、会话 token、授权凭证全文。
- 发布、下线、创建用户、修改权限、修改设置与归档媒体写入 `AuditLog`，管理员在后台“操作记录”查看。
- 当前版本不接入第三方访问统计，也不保存访客账号、IP 画像或行为分析。

## 回退

内容回退：管理员选择旧修订版重新发布，不需要改数据库。

代码回退：保留上一版镜像标签与兼容数据库迁移；先备份，再部署旧镜像。若数据库迁移不可向后兼容，应恢复到升级前备份，而不是让旧代码直接连接新结构。
