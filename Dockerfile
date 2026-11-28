# syntax=docker/dockerfile:1.7
# ============================================================
# CircleChat 生产镜像（多阶段）
#
# 构建：
#   docker build -t circlechat .
#
# 运行：
#   docker run -d --name circlechat -p 8090:8090 \
#     -v circlechat-data:/app/data \
#     -v circlechat-uploads:/app/public/uploads \
#     circlechat
#
# 说明：
#   - Node.js ≥ 22.5（服务端使用内建 node:sqlite）
#   - data/ 与 public/uploads/ 必须持久化，否则重建容器会丢数据
#   - 若用 bind mount，宿主机目录需允许容器内 uid 1000 写入
#     （chown -R 1000:1000 /path/to/data /path/to/uploads）
#   - 如需改 public/js/config.js 的 apiBase/displayBase，可单独 bind mount 该文件
# ============================================================

FROM node:22-bookworm-slim AS build
WORKDIR /app

# 先复制依赖清单，利用 Docker 层缓存
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

# 源码 + 构建：Vite 输出 public/dist，Nitro 输出 .output
COPY . .
RUN npm run build

FROM node:22-bookworm-slim AS runtime
WORKDIR /app

ENV NODE_ENV=production \
    PORT=8090 \
    HOST=0.0.0.0

# Nitro node-server 产物
COPY --from=build /app/.output ./.output
# 页面壳、public/js/config.js、构建后的 public/dist
COPY --from=build /app/public ./public

# Nitro 的外部运行时依赖（nodemailer / svg-captcha / rou3 / srvx / opentype.js）
RUN cd .output/server \
    && npm install --omit=dev --no-audit --no-fund \
    && npm cache clean --force

# 运行时持久化目录；使用命名卷时 Docker 会继承这里的属主
RUN mkdir -p data public/uploads \
    && chown -R node:node data public/uploads

USER node

EXPOSE 8090
VOLUME ["/app/data", "/app/public/uploads"]

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||8090)+'/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", ".output/server/index.mjs"]
