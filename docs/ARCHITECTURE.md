# 架构与接口

## 请求路径

生产环境由 Caddy 统一域名：

- `/api/*` 反向代理到 NestJS。
- `/media/*` 直接读取公开衍生图目录。
- 其余路径交给 Next.js。

公开 API 与后台 API 同源，因此数据库会话 Cookie 不需要跨站发送。Next.js 服务端通过 Docker 内网访问 API；浏览器后台通过同源 `/api` 访问。

## 内容模型

`ContentEntry` 保存栏目、slug、标题和当前公开修订指针。`ContentRevision` 保存不可变的内容版本、结构化数据、提交/发布时间、年份、类型和标签。

发布时后端会：

1. 使用共享 Zod schema 重新解析修订内容。
2. 收集所有 `mediaId`、`coverMediaId`、`mediaIds` 等引用。
3. 确认素材存在、未归档且授权状态为 `AUTHORIZED`。
4. 在事务中写入修订发布时间与条目的公开指针。
5. 写审计日志并请求 Next.js 刷新缓存。

编辑可以创建草稿、创建新修订、提交和上传素材；发布、下线、归档及站点配置需要管理员。账号创建、登录邮箱、角色、停用、临时密码重置和会话撤销只属于唯一最高管理员。公开接口永远只通过 `publishedRevisionId` 读取版本。

## 公开接口

前缀：`/api/v1/public`

- `GET /site`
- `GET /home`
- `GET /profile`
- `GET /timeline`
- `GET /stages`、`GET /stages/:slug`
- `GET /gallery`、`GET /gallery/:slug`
- `GET /videos`、`GET /videos/:slug`
- `GET /quotes`
- `GET /guide`
- `GET /support`、`GET /support/:slug`
- `GET /topics/:slug`
- `GET /sitemap`

列表接口接受 `page`、`pageSize`、`year`、`kind` 和 `tag`。`GET /home` 返回各栏目最新已发布内容及当前专题，减少首页请求数。所有接口都没有写入方法。

## 后台接口

前缀：`/api/v1/admin`，全部要求数据库会话。

- 内容列表、详情、创建、元信息修改、创建修订。
- 提交修订、发布修订、下线、归档。
- 素材列表、上传、查看私有原图、归档。
- 站点设置读写。
- 最高管理员创建账号、修改登录资料、重置密码与停用成员。
- 管理员与最高管理员读取操作记录。

API 文档运行时位于 `/api/docs`。

## 认证与安全

- 密码使用 Argon2id。
- 所有启用成员都使用唯一的邮箱和 Argon2id 密码登录；最高管理员创建账号和重置后的临时密码必须先修改。
- 用户登录后可以修改自己的显示姓名和密码，修改密码会撤销所有旧会话并签发当前设备的新会话。
- 正式会话在创建后固定 15 天失效，不因访问后台而续期；停用账号会撤销已有会话。
- 浏览器只持有随机会话令牌；数据库只保存其 SHA-256 摘要。
- Cookie 使用 `HttpOnly`、`SameSite=Lax`，正式 HTTPS 环境启用 `Secure`。
- 密码登录按来源地址在数据库中原子限流；API 只信任回环与私有网段代理转发的客户端地址。最高管理员创建、编辑和重置操作写入审计日志。
- 服务端错误不返回堆栈，输入错误返回结构化字段路径。
- Caddy 设置 HSTS 由正式 HTTPS 环境接管，并统一增加 `X-Content-Type-Options`、`X-Frame-Options`、Referrer 与 Permissions Policy。

## 媒体

原图保存为随机 ID 的私有文件，仅在后台鉴权路由可读。公开端只得到随机文件名的衍生图：

- 最大 20 MB，只接受静态 JPEG、PNG、WebP、AVIF。
- Sharp 完整解码并自动旋转，拒绝伪装成图片的文本或脚本。
- 不把原图与 EXIF/GPS 写入公开目录。
- 生成 AVIF、WebP、JPEG 的可用宽度版本；小图保留原生宽度。
- 被已发布内容引用的素材不能直接归档。

## 缓存

公开 API 与页面使用短周期刷新作为兜底。管理员发布或下线后，NestJS 调用 `/api/internal/revalidate`，该路由只接受 `Authorization: Bearer REVALIDATE_SECRET`。

缓存刷新失败不会回滚已经提交的发布事务，操作者会在随后一分钟内看到兜底刷新结果。

浏览器端由版本化 Service Worker 补充弱网体验。版本号来自 Next.js 的构建 ID，Worker 路径随每次构建变化，并在激活时删除上一版本的页面、API 回退缓存与静态资源清单。

- `/_next/static/*` 文件名带构建哈希，可以缓存复用。
- 公开 HTML 和公开只读 API 始终先请求网络，只有断网或超时才回退到上一次成功内容。
- `/admin`、个人账号、认证和后台 API 禁止写入缓存，并绕过浏览器 HTTP 缓存。
- Freeimage 的 480px 网格缩略图与主动打开的高清版本使用独立浏览器 LRU 缓存，最多 600 个版本；成功解码后才写入，失败会清除并有限重试。

图片缓存保存在访客设备中，不占用生产服务器磁盘或带宽。浏览器仍可在存储空间不足时回收这些数据。

## 后续扩展点

访客写入、投稿和社区功能应在新增独立审核域、限流、内容举报与图片重新编码策略后再加入；不应复用管理员 Cookie 或绕过当前只读公开接口。对象存储可将 `MediaService` 的文件写入替换成 S3 兼容实现，数据库和公开 URL 结构无需变化。
