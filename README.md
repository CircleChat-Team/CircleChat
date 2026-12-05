# CircleChat

[![License: GPL-3.0-or-later](https://img.shields.io/badge/license-GPL--3.0--or--later-blue.svg)](LICENSE)
![Node](https://img.shields.io/badge/node-%3E%3D22.5-brightgreen.svg)
![PRs Welcome](https://img.shields.io/badge/PRs-welcome-brightgreen.svg)
![Vue 3](https://img.shields.io/badge/Vue-3-42b883.svg)
![Nitro](https://img.shields.io/badge/Nitro-node--server-00DC82.svg)
![Docker](https://img.shields.io/badge/docker-ready-2496ED.svg)
![i18n](https://img.shields.io/badge/i18n-zh%20%7C%20en%20%7C%20ja-blue.svg)

<!-- 若仓库镜像到 GitHub，可再加 CI 徽标（把 OWNER/REPO 换成实际路径）：
[![Lint](https://github.com/OWNER/REPO/actions/workflows/lint.yml/badge.svg)](https://github.com/OWNER/REPO/actions/workflows/lint.yml)
-->

自托管的轻量多人聊天服务器。单进程部署，支持群组 / 私聊，含好友关系、开放注册审核、在线状态、消息撤回、表情回应、举报处罚与审计日志。服务端无原生第三方依赖（邮件发送使用纯 JS 的 nodemailer），界面支持中 / 英 / 日三语。基于 [GPL-3.0](LICENSE) 开源。

## 功能

- 群组 / 私聊、好友关系、在线状态、消息撤回、表情回应、消息举报与处罚
- 消息里的 GitHub（仓库 / Issue / PR / commit）、Steam 商店、Discord 邀请链接自动出卡片
- 文件预览：图片、音视频、PDF、EML、ZIP / TAR / GZIP 压缩包；代码高亮、Markdown、数学公式、Mermaid
- 音频读取 ID3 标题、艺术家、专辑与封面
- 用户钱包与每日签到：余额、签到记录；管理员可配置每日额度、修改用户余额
- 积分商店：购买、扣积分、拥有/使用/取消使用；商品支持徽章 / 头衔 / 主题 / 置顶留言四类效果，购买后自动生效并显示在聊天昵称、资料卡与个人主页
- 管理面板：注册审核、用户 / 群组 / 文件管理、登录安全（图形验证码 / GitHub OAuth）、SMTP 邮件配置、钱包 / 商店、审计日志导出与清空
- 中 / 英 / 日三语界面

## 环境要求

- Node.js ≥ 22.5（使用内建 `node:sqlite`，低版本会启动崩溃）
- 运行时自动生成 `data/`、`public/uploads/`，两者都需要持久化
- 可选：Docker（见下方「Docker 部署」）

## 快速开始

```bash
npm ci           # 按 package-lock 安装依赖（构建工具 + 服务端运行时库）
npm run build    # 构建前端与后端
npm start        # 启动服务，默认监听 0.0.0.0:8090
```

浏览器访问 `http://服务器IP:8090`，根路径 `/` 自动跳转登录页。

生产环境建议经 Nginx 反向代理并启用 HTTPS（WebSocket 升级需 `Upgrade` / `Connection` 头透传）。

## Docker 部署

```bash
docker build -t circlechat .

docker run -d --name circlechat -p 8090:8090 \
  -v circlechat-data:/app/data \
  -v circlechat-uploads:/app/public/uploads \
  circlechat
```

- `data/` 保存 SQLite 数据库与访问日志，`public/uploads/` 保存上传文件，**必须挂载**，否则重建容器会丢数据。
- 容器内以非 root 用户 `node`（uid 1000）运行；使用 bind mount 时，宿主机目录需允许 uid 1000 写入。
- 健康检查：`GET /api/health`。
- 如需修改 `public/js/config.js` 的 `apiBase` / `displayBase`，可把该文件单独 bind mount 到容器内。
- 默认监听 8090；如需改端口，同时调整 `-e PORT=...` 与 `-p`。

## 常用命令

| 命令 | 作用 |
| --- | --- |
| `npm ci` | 按 `package-lock.json` 安装依赖（推荐；首次或依赖变更后） |
| `npm install` | 安装依赖（按 semver 解析，可能更新 lock） |
| `npm run build` | 构建前端（Vite）与后端（Nitro） |
| `npm start` | 启动生产服务（默认 `0.0.0.0:8090`） |
| `npm run dev` | 开发模式：监听 `src/` 增量构建 + 启动后端（Nitro dev），改代码即时生效 |
| `npm run typecheck` | 类型检查（前端 `vue-tsc` + 后端 `tsc`，与 CI 一致） |
| `npm run check:i18n` | 检查三语文案键是否齐全 |
| `npm run check:actions` | 检查审计动作分组是否完整 |
| `npm run adduser -- <用户名> [新密码]` | 用户管理：新增用户或重置密码 |

> CI：`.github/workflows/lint.yml` 在 push 到 `main` / `dev` 及 PR 时执行 `npm run typecheck`。

## 分支与协作

- `main`：**默认 / 稳定分支**，用于发布；生产服务器从 `main` 拉取部署。
- `dev`：日常开发分支，功能完成后再合并回 `main`。

```bash
git checkout dev                 # 日常在 dev 上开发、提交
git push                         # 推送 dev

# 发布：把 dev 合入 main 并推送（服务器据此部署）
git checkout main && git merge dev && git push
```

> 远端：`CircleChat`（部署）与 `github`（GitHub 镜像），可用 `git remote -v` 查看。

### 更新服务器

推送到 `main` 后，在部署机上按顺序执行：

```bash
git pull            # 同步源码
npm install         # 仅当 package.json / package-lock.json 有变动时需要
npm run build       # 构建前端（Vite）与后端（Nitro）
# 重启服务进程 / 容器
```

如使用 Docker：重新 `docker build` 并重建容器（保持 data / uploads 卷挂载）。

也可以用远端仓库的 `post-receive` 钩子把上面几步自动化——钩子同步源码后可继续执行
`npm install`（依赖有变动时）、`npm run build` 并重启服务。

> 两个容易踩的坑：
> 1. 构建请用与服务运行时相同（或更高）的 Node 版本，`vite build` 需要 Node ≥ 20.19；
> 2. 旧版 npm（如 9.x）会在 `npm install` 时改写 `package-lock.json`（例如删掉 `libc` 字段），
>    使部署机的 `git pull` 因工作区不干净而中止。建议升级 npm，或让部署目录只做
>    `git fetch` + `git reset --hard`（部署目录不应存在本地改动）。

## 配置

| 项 | 方式 |
| --- | --- |
| 监听端口 | `PORT=8080 npm start`（默认 8090；由 `.output/server/index.mjs` 监听） |
| 上传保留天数 | `FILE_TTL_DAYS=30 npm start`（默认 15 天） |
| SMTP 邮件 | 管理面板「邮件」：服务器 / 端口 / 加密方式 / 账号 / 密码 / 发件人；存 `data/chatplus.db` 的 `app_config` |
| 钱包 / 商店 | 管理面板「钱包」「商店」：每日签到额度、商店名称 / 标题样式 / 商品价格、卡片 CSS、效果类型与生效 CSS；配置存 `app_config`，购买记录与已用效果存 `user_items` |
| 登录安全 | 管理面板「登录安全」：图形验证码开关、GitHub OAuth |
| 审计日志 | 管理面板「日志」：筛选、导出 txt / csv / json、清空 |
| 显示 / 请求地址分离 | 编辑 `public/js/config.js` 的 `apiBase` / `displayBase`（无需重新构建） |

`public/js/config.js` 支持三种部署：同源（两项留空）、反代子路径（`apiBase: '/chat'`）、跨域（`apiBase: 'https://api.example.com'`）。

### 邮件（SMTP）

在管理面板「邮件」中填写 SMTP 服务器、端口、加密方式（STARTTLS / SSL / 不加密）、账号密码和发件人地址，保存后可直接发送测试邮件。密码只保存在服务端，接口不会回传；配置存于 `data/chatplus.db` 的 `app_config` 表。

## 内置账号

首次启动若用户表为空，自动创建管理员 `admin` / `Admin1234`，部署后请尽快改密。老库升级自动补建 `admin` 且不覆盖任何已有密码。

## 安全与数据

- 密码 SHA256 加盐存储；HttpOnly 会话 Cookie（7 天）；同 IP 登录限速（5 次失败锁 10 分钟）。
- 上传类型白名单 + 图片魔数校验 + 路径穿越防护，单文件上限 100MB（服务端 `MAX_UPLOAD`，前端 `MAX_UPLOAD_SIZE`，两处需一致）。
- 上传文件默认保留 15 天（`FILE_TTL_DAYS` 可调），到期后消息保留并显示「已过期」；图片 / 音频 / 视频 / 文件统一参与清理。
- 审计日志支持按用户 / 动作筛选、导出 txt / csv / json、清空；清空需要输入确认词。
- SMTP 密码只保存在服务端，管理接口只回报是否已配置。
- 钱包余额在 `users.balance`，签到记录在 `checkins`（同一用户同一天唯一）；管理员修改余额与签到额度都会写审计日志。
- 商店购买记录在 `user_items`（按用户名 + 商品 id 唯一），购买时写入商品快照；同一用户同一效果类型只能使用一个（`equipped=1` 的部分唯一索引兜底）。
- 每个房间保留最近 500 条消息，持久化于 `data/chatplus.db`（SQLite）。
- 所有 HTTP 请求与 WebSocket 连接写入 `data/access.log`（应用层网络监控）。
- 后端核心模块位于 `server/lib/`（Nitro 版，由原 `server.js` + `lib/` 整体迁移而来），修改后端前请谨慎。
- 公共频道功能已移除，以「群组为主」；服务端房间模型仍保留群聊 / 私聊两类。

## 目录结构

```
CircleChat/
├── nitro.config.ts        # Nitro 配置（node-server 预设；serveStatic:false，静态由内部 serveStatic 服务）
├── tsconfig.json          # 前端类型检查（vue-tsc，覆盖 src/）
├── tsconfig.server.json   # 后端类型检查（tsc，覆盖 server/lib/）
├── Dockerfile             # 多阶段生产镜像（node:22-bookworm-slim）
├── .dockerignore          # 镜像构建忽略项
├── server/
│   ├── lib/     # 后端模块（原 server.js + lib/ 的 1:1 迁移）：runtime/auth/store/groups/friends/ws/moderate/audit/log/migrate
│   ├── routes/  # routes/[...].ts 全量兜底路由，把请求转交 runtime.handleHttp
│   └── plugins/ # bootstrap（启动初始化）、ws（WebSocket 升级）
├── tools/       # adduser.ts（用户管理）、hljs-entry.mjs（highlight.js 打包入口）、security-test.js（安全自检）
├── src/         # 前端源码（Vue3 + TS）：main-{login,chat,group,admin}.ts、components/、core/、i18n/
├── public/      # 页面壳、js/config.js、dist/ 构建产物、css/、vendor/；uploads/ 运行时生成
├── .github/     # workflows/lint.yml（CI：类型检查）
├── .output/     # Nitro 构建产物（node-server）：server/index.mjs
└── data/        # 运行时生成：chatplus.db、access.log（与 public/uploads/ 一起持久化）
```

## 致谢 / 第三方资源

- 音效（收发消息提示音）来自 [Pixabay](https://pixabay.com/)，作者 universfield。
- 代码高亮使用 [highlight.js](https://github.com/highlightjs/highlight.js)（BSD-3-Clause，本地自托管）。
- 邮件发送使用 [nodemailer](https://github.com/nodemailer/nodemailer)（MIT）。

完整的第三方资源与许可列表见 [CREDITS.md](CREDITS.md)。

## 许可证

本项目以 [GNU GPL v3.0](LICENSE) 开源。使用、复制、修改与分发请遵守 GPL-3.0 条款；再分发时须附带本许可证并保留许可声明。本项目按「原样」提供，不提供任何担保。