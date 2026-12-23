# 李婷个人站 ｜ LI TING

围绕 SNH48 Team SII 成员李婷（听听）的独立粉丝展示站与内容运营后台。本站不是官方站点，信息以 SNH48 官方发布为准。

项目采用 TypeScript 全栈 Monorepo：

- `apps/web`：Next.js 16 App Router、React、Ant Design 6、TanStack Query。
- `apps/api`：NestJS 12、Fastify、Prisma、PostgreSQL、Sharp、Argon2。
- `packages/contracts`：前后端共享的 Zod 内容和接口校验契约。
- `docker-compose.yml`：Caddy、Web、API、PostgreSQL 与迁移任务。

## 已实现的功能

公开端：

- 首页长篇编辑叙事、人物档案、成长时间轴、公演/舞台详情。
- 授权图库、图库灯箱、B 站视频索引、语录、新人指南。
- 只读应援中心与纪念专题。
- 栏目内按年份、类型、标签筛选；不提供跨栏目搜索。
- 响应式布局、键盘焦点、跳转链接、减少动态效果模式和 SEO 元数据。

后台：

- 超级管理员、管理员与编辑三种角色；普通成员使用 QQ 申请准入，密码仅保留给超级管理员。
- 不可变内容修订、草稿/提交/发布/下线、历史版本回退。
- 媒体授权登记、原图私有保存、EXIF 清理、AVIF/WebP/JPEG 多尺寸。
- 纪念专题、账号、操作审计。
- 发布后调用受内部令牌保护的 Next.js 缓存刷新接口。

首版没有访客注册、留言墙、公开投稿、评论、收藏、报名、付款或筹款进度字段。应援 schema 使用严格校验，包含金额、收款、报名或名单等未知字段时会被拒绝。

## 本地开发

要求 Node.js 22+、pnpm 12 和 PostgreSQL 17（或直接使用 Docker Compose）。

```bash
pnpm install
pnpm --filter @liting/contracts build
pnpm --filter @liting/api db:generate
cp -n apps/api/.env.example apps/api/.env
cp -n apps/web/.env.example apps/web/.env.local
pnpm --filter @liting/api exec prisma migrate deploy
```

创建首位超级管理员，然后写入初始内容。这个命令也会把同一邮箱的现有账号恢复为启用状态并重置密码：

```bash
ADMIN_EMAIL=admin@example.com \
ADMIN_PASSWORD='至少十二位的长密码' \
ADMIN_NAME=站长 \
pnpm admin:create

pnpm db:seed
```

后台不开放密码注册。超级管理员可以审批 QQ 申请；普通管理员和编辑获批后只能使用 QQ。所有正式会话在登录后 72 小时固定到期，不会因使用后台而延长。

需要恢复一个没有邮箱的 QQ 超级管理员时，用 `ADMIN_USER_ID` 指定已有账号后再次运行 `pnpm admin:create`；命令会要求 `ADMIN_PASSWORD`，恢复该账号的启用状态和超级管理员角色，并撤销它已有的后台会话。只有拥有服务器环境权限的人可以执行。

需要 QQ 登录时，在 QQ 互联网站应用中登记精确的回调地址，并把 `QQ_APP_ID`、`QQ_APP_KEY` 和 `QQ_REDIRECT_URI` 配置到 API 环境。三项未配齐时 QQ 入口会显示暂未开放，不会影响超级管理员密码入口。应用密钥只能放在服务端环境中，不能写入 `NEXT_PUBLIC_*` 变量或提交到仓库。

`/admin/login` 的 QQ 登录入口使用腾讯官方「QQ登录」长图标 `apps/web/public/qq/Connect_logo_5.png`（230×48，原图不得改画、替换或加滤镜），放在登录卡片首要位置；修改登录页时不要换回通用图标按钮。提交 QQ 互联审核前先访问 `GET /api/v1/auth/providers` 确认为 `{"qqEnabled":true}`，再检查页面出现可点击的官方 QQ 登录按钮。

分别启动 API 与 Next.js：

```bash
pnpm dev
```

开发时公开站为 <http://localhost:3000>，后台为 <http://localhost:3000/admin>，API 文档为 <http://localhost:3001/api/docs>。浏览器端使用 `NEXT_PUBLIC_API_URL`，服务端渲染使用 `API_INTERNAL_URL`；本地跨端口开发必须把 API 地址写成与页面相同的 `localhost` 主机名，Cookie 才能按同站规则发送。

若 3001 端口已被占用，请同步修改 `apps/api/.env` 中的 `PORT` 和 `PUBLIC_MEDIA_URL`，以及 `apps/web/.env.local` 中的 `NEXT_PUBLIC_API_URL` 和 `API_INTERNAL_URL`。Compose 会在运行时把媒体地址改为同源 `/media`，由 Caddy 直接提供公开衍生图。

未登录时访问后台会跳转至 `/admin/login`。启动开发服务后，可运行 `node --test apps/web/test/admin-login.test.mjs` 验证后台入口和登录表单。

## Docker Compose

```bash
cp .env.docker.example .env.docker
# 修改域名、数据库密码、WEB_ORIGIN 与 REVALIDATE 密钥；需要 QQ 登录时填写 QQ 应用配置
mkdir -p media/private media/public backups
docker compose --env-file .env.docker up -d --build
```

首次创建超级管理员：

```bash
docker compose --env-file .env.docker run --rm \
  -e ADMIN_EMAIL=admin@example.com \
  -e ADMIN_PASSWORD='至少十二位的长密码' \
  -e ADMIN_NAME=站长 \
  api node apps/api/dist/create-admin.js
```

超级管理员创建后，可选导入初始档案（已存在的同 slug 内容不会被覆盖）：

```bash
docker compose --env-file .env.docker run --rm api \
  ./apps/api/node_modules/.bin/tsx apps/api/prisma/seed.ts
```

本地没有 TLS 时可把 `SITE_ADDRESS=http://localhost`、`WEB_ORIGIN=http://localhost`、`COOKIE_SECURE=false`，并把 `HTTP_PORT` 设为可用端口。正式域名使用 HTTPS 时保持 `COOKIE_SECURE=true`。

## 内容与授权

- 初始种子只使用需求中提供的身份与成长节点。来源说明会明确标出仍需细化的原始公告，不虚构精确日期；例如只提供月份的“乐曜曲”节点没有写入已发布日期。
- 人物与舞台页面显示来源 URL、核对日期和编辑说明。
- 媒体上传必须填写权利人、授权范围、凭证位置、署名与替代文本。
- 处于 `PENDING`、`REVOKED` 或归档状态的素材不能发布。
- B 站视频只在点击后加载播放器，不下载或代理视频。
- 应援信息不展示实时募资数字、金额、付款入口、报名表或个人名单。

公开页面使用站长提供的 19 张站内设计配图，含电吉他人像抠图。网页衍生图放在 `apps/web/public/portraits`，原片与透明 PNG 母版不进入发布包。配图只装饰页面，不写入图库、授权计数或具体场次的返图。首页封套、人物照、舞台和专题优先使用后台已授权的图片，缺失或加载失败时显示对应配图。

配图的选片、焦点和替代文本由 `apps/web/src/components/Portrait.tsx` 管理。替换配图时同步更新三档 WebP 及尺寸，保留原署名并清除 EXIF。静态配图不受后台下线开关控制，撤回时需删除相应文件和引用，重新发布并清理缓存。

## 验证命令

```bash
pnpm build
pnpm typecheck
pnpm test
```

更完整的结构、权限边界和运行维护说明见：

- [架构与接口](docs/ARCHITECTURE.md)
- [内容与授权政策](docs/CONTENT_POLICY.md)
- [部署、备份与恢复](docs/OPERATIONS.md)

## 设计归属

噜噜是根据“银虎斑缅因猫”设定原创绘制的矢量吉祥物，不冒充真实照片。公开发布时，真人照片、返图、饭绘和素材授权凭证应由站点运营方自行归档并持续维护。
