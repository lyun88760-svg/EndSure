# 云端部署指南（EndSure）

支持两种方式：
- 方式 A：Docker（推荐）
- 方式 B：Node + systemd + Nginx

## 一、部署前检查

1. 机器
- Ubuntu 22.04+/Debian 12+
- 建议 2C4G（启用 OCR 时更稳）

2. 域名与证书
- 已解析域名（例如 `app.example.com`）
- HTTPS 证书（推荐 certbot）

3. 配置文件
```bash
cp .env.example .env
```
至少配置：
- `JWT_SECRET`
- `CORS_ORIGINS`
- `TRUST_PROXY`（Nginx 前建议 `1`，不要用 `true`）
- `LISTEN_HOST`
  - Docker 场景建议 `0.0.0.0`（容器内监听），并通过 `-p 127.0.0.1:3000:3000` 控制宿主机暴露范围
  - systemd 裸机场景建议 `127.0.0.1`（仅本机监听）
- `ADMIN_EMAILS`（可选）
- `APP_ORIGIN`（建议配置，与生产域一致）
- `METRICS_TOKEN`（建议配置，保护 `/metrics`）
- `METRICS_REQUIRE_TOKEN`（建议 `true`）
- `ALLOW_PRIVATE_AI_BASE_URL`（建议生产 `false`，避免 AI 出站请求打到本机/内网）
- `VAPID_*`（可选，启用推送）
- `PASSKEY_*`（可选，启用 Passkey）
- `PLAID_*`（可选，启用云端聚合）
- `PLAID_WEBHOOK_AUTH_TOKEN`（可选，保护 Plaid webhook）
- `PLAID_WEBHOOK_URL`（可选，建议配置为公网回调地址）
- `PLAID_REFRESH_ENABLED`（可选，开启后支持 `/api/plaid/refresh`）
- `COMMUNITY_FEATURE_ENABLED`（可选，默认 `true`，关闭后社区相关接口返回 `410`）

## 二、方式 A：Docker

1. 构建镜像
```bash
docker build -t endsure:latest .
```

2. 启动容器（挂载持久化数据）
```bash
mkdir -p /opt/endsure-data/uploads
docker run -d \
  --name endsure \
  --restart unless-stopped \
  --env-file .env \
  -p 127.0.0.1:3000:3000 \
  -v /opt/endsure-data:/app/data \
  endsure:latest
```

3. 健康检查
```bash
curl http://127.0.0.1:3000/api/health
curl http://127.0.0.1:3000/api/system/capabilities
```
说明：绑定到 `127.0.0.1` 可避免容器端口直接暴露公网，建议通过 Nginx 反代对外提供访问。

## 三、方式 B：systemd + Nginx

1. 部署代码
```bash
sudo mkdir -p /opt/endsure
sudo rsync -av --delete ./ /opt/endsure/
cd /opt/endsure
npm ci --omit=dev
```

2. 创建运行用户与数据目录
```bash
sudo useradd -r -s /usr/sbin/nologin endsure || true
sudo mkdir -p /opt/endsure/data/uploads
sudo chown -R endsure:endsure /opt/endsure
```

3. 环境变量
```bash
sudo mkdir -p /etc/endsure
sudo cp deploy/systemd/endsure.env.example /etc/endsure/endsure.env
sudo nano /etc/endsure/endsure.env
```

4. 安装服务
```bash
sudo cp deploy/systemd/endsure.service /etc/systemd/system/endsure.service
sudo systemctl daemon-reload
sudo systemctl enable --now endsure
sudo systemctl status endsure
```

5. Nginx 反向代理
```bash
sudo cp deploy/nginx/endsure.conf /etc/nginx/sites-available/endsure.conf
sudo ln -sf /etc/nginx/sites-available/endsure.conf /etc/nginx/sites-enabled/endsure.conf
sudo nginx -t
sudo systemctl reload nginx
```
已内置优化：`upstream keepalive`、`gzip`、静态资源缓存、`/api` 禁缓存、上游失败自动重试。
安全默认：`/metrics` 在 Nginx 层仅允许本机访问（`allow 127.0.0.1; deny all;`）。

## 四、上线验收清单

- `GET /api/health` 返回 `ok: true`
- `GET /api/system/capabilities` 返回能力状态
- 注册/登录/发帖/评论/举报/审核台流程正常
- 数据目录可写、重启后数据仍在
- HTTP 自动跳转 HTTPS
- `CORS_ORIGINS` 与生产域名一致
- `JWT_SECRET` 已替换
- `NODE_ENV=production`（systemd 已内置）

部署演练（建议每次发布前执行）：
```bash
npm run test:deploy
npm run backup:db
npm run maintain:db
```
`test:deploy` 现在会额外检查：
- 生产环境 `JWT_SECRET` 强度（非默认且至少 32 字符）
- `TRUST_PROXY` 不能为 `true`（要求明确跳数）
- 生产环境禁止 `CORS_ORIGINS=*`
- `METRICS_REQUIRE_TOKEN=true` 时必须配置 `METRICS_TOKEN`

若已配置 `METRICS_TOKEN`，可验证：
```bash
curl -H "Authorization: Bearer $METRICS_TOKEN" http://127.0.0.1:3000/metrics
```

## 五、SQLite 生产注意事项

- 当前架构适合单机部署（本地卷 + 单实例）
- 备份请使用 SQLite 官方 backup 机制，不建议直接 `cp` 热库文件
- 建议定期执行 `npm run maintain:db`（含 `PRAGMA optimize` + `wal_checkpoint` + `quick_check`）
- 如需多实例水平扩展，建议迁移到 PostgreSQL/MySQL
