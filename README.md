# 月底不慌 / 省钱搭子 AI（MVP）

一个本地优先（local-first）的年轻人消费管理应用，支持三端：

- 网页版（浏览器）
- 手机版（PWA + Capacitor 原生 App）
- 电脑版（Electron 桌面壳）

## 已实现能力

- 账户注册/登录（JWT）
- 手动记账、语音记账、OCR 截图记账
- 今日可花额度、预算管理、消费统计
- 冷静清单、订阅提醒、AA 分账
- 储蓄目标追踪、价格观察、冲动消费守卫
- 家庭预算协作（创建家庭、邀请码加入、成员月度支出看板）
- 省钱挑战（进度、每日打卡、连续天数）
- Push 通知（订阅提醒、挑战提醒）
- Passkey 无密码登录（注册设备凭据、快速登录）
- Plaid 自动扣款识别（Recurring Streams）与 7 天资金风险预估
- 数据授权中心（第三方访问范围、状态、到期与撤销）
- 监控指标 `/metrics`（支持 Token 鉴权）
- 聚合数据接口 `/api/dashboard`（减少前端多请求开销）
- 社区互动（发帖、评论、点赞、举报）与管理员审核台（举报处置、风险帖子处置）
- 管理员 AI 配置中心（可在页面内修改 AI 助手接入模型、Base URL 与 API Key）
- 管理员 AI 配置增强（展示最近更新人与时间、支持一键连通性测试、支持防误操作校验）
- 管理员运营台增强（告警处置、审核动作日志、安全事件查看、用户管理、手动触发任务）
- 管理员高危操作防护（管理员写操作独立限流、被停用管理员禁止继续执行管理操作）
- 管理员批量操作（举报/帖子/告警/用户的批量处置）
- 管理员批量操作支持 dry-run 预演（先预估影响再执行）
- 管理员列表全量分页（举报/帖子/告警/动作日志/登录事件/任务记录/用户均支持加载更多）
- 管理员时间范围筛选与 CSV 导出（举报/帖子/告警/动作日志/登录事件/任务记录/用户）
- 云端安全增强（TRUST_PROXY 安全兜底、Nginx `/metrics` 本机限制、隐藏文件拦截、超时收敛）
- 定时任务（每日订阅提醒、每日挑战提醒）
- Plaid 云端聚合脚手架（link token / token exchange / transactions sync）
- 隐私能力（个人数据导出、账号永久删除）
- 安全审计（认证事件日志、失败登录统计、短时失败锁定）
- 注册防滥用（挑战题 + 蜜罐字段 + IP 频控 + 快速提交拦截，防伪造 X-Forwarded-For 绕过）

## 启动

```bash
npm install
npm run dev
```

打开：`http://localhost:3000`

## 电脑版（可点击图标进入）

1. 首次创建桌面图标：

```bash
npm run desktop:shortcut
```

2. 在 Windows 桌面双击 `月底不慌` 图标即可启动桌面版。

也可以直接运行：

```bash
npm run desktop
```

## 手机版（可点击图标进入）

- Android Chrome：打开网页后点击“安装到手机桌面”。
- iPhone/iPad Safari：点击“分享” -> “添加到主屏幕”。

安装后可直接从手机桌面图标进入应用。

## 移动端原生 App（无需部署后端）

项目已接入 Capacitor，并增加本地离线数据层。  
当 `/api/*` 后端不可达时，会自动切换到本地模式（数据保存在设备本地）。

1. 同步 Web 资源到原生工程：

```bash
npm run mobile:sync
```

2. 打开 Android 工程（Windows 可直接执行）：

```bash
npm run mobile:android
```

3. 在 Android Studio 里运行到真机，或构建 APK 安装包。
也可以命令行直接打 Debug APK：

```bash
npm run mobile:apk:debug
```

若构建失败，可先执行环境自检：

```bash
npm run mobile:env
```

若已安装 Android SDK，可自动写入 `android/local.properties`：

```bash
npm run mobile:setup:android
```

APK 产物路径：`android/app/build/outputs/apk/debug/app-debug.apk`

4. iOS 工程（需 macOS + Xcode）：

```bash
npm run mobile:ios
```

离线本地模式说明：

- 可用：注册登录、预算、记账、统计、冷静清单、订阅、AA 分账、省钱挑战、储蓄目标、价格观察、冲动守卫、家庭协作、隐私导出与删号。
- 暂不支持：Passkey、Plaid 云同步、服务端 Push、服务端 OCR。

## 兼容性检查

```bash
npm test
npm run test:whitebox
npm run test:compat
npm run test:deploy
npm run test:concurrency
npm run backup:db
npm run maintain:db
npm run icons:regen
npm run cleanup:testdata
```

`test:compat` 会做桌面视口 + iPhone 视口的核心流程冒烟测试。
`test:deploy` 会检查关键环境变量并探测 `/api/health`、`/api/system/capabilities`（以及可选 `/metrics`）。

## 云端部署

已提供：

- `Dockerfile`
- `deploy/nginx/endsure.conf`
- `deploy/systemd/endsure.service`
- `deploy/DEPLOY.md`

## 环境变量

参考 `.env.example`：

- `JWT_SECRET`（生产必须替换）
- `CORS_ORIGINS`
- `TRUST_PROXY`（建议使用明确跳数如 `1`，不建议 `true`）
- `TOKEN_EXPIRES_IN`
- `PORT`
- `LISTEN_HOST`（Docker 内通常为 `0.0.0.0`，裸机 systemd 建议 `127.0.0.1` + Nginx 反代）
- `TESSERACT_LANG_PATH`（可选）
- `VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY`（可选，启用 Web Push）
- `METRICS_TOKEN`（可选，保护 `/metrics`）
- `METRICS_ENABLED` / `METRICS_REQUIRE_TOKEN`（可选，生产建议启用并要求 Token）
- `PASSKEY_*`（可选，Passkey 域配置）
- `PLAID_*`（可选，启用云端账户聚合）
- `PLAID_WEBHOOK_AUTH_TOKEN`（可选，保护 `/api/plaid/webhook`）
- `PLAID_WEBHOOK_URL`（可选，Link token 自动注入 webhook 回调地址）
- `PLAID_REFRESH_ENABLED`（可选，默认 `false`，开启 `/api/plaid/refresh`）
- `COMMUNITY_FEATURE_ENABLED`（可选，默认 `true`）
- `AI_PROVIDER` / `AI_BASE_URL` / `AI_MODEL` / `AI_API_KEY` / `AI_TIMEOUT_MS`（可选，AI 助手模型接入）
- `ALLOW_PRIVATE_AI_BASE_URL`（可选，默认生产 `false`，阻止 AI Base URL 指向本地/内网地址）
- `REGISTER_BOT_DEFENSE_ENABLED`（可选，默认 `true`，开启注册反机器人防护）
- `REGISTER_LIMIT_WINDOW_MS`（可选，默认 `900000`）
- `REGISTER_LIMIT_PER_WINDOW`（可选，默认 `12`）
- `REGISTER_CHALLENGE_TTL_SECONDS`（可选，默认 `600`）
- `REGISTER_FORM_MIN_FILL_MS`（可选，默认 `1200`）
- `REGISTER_MAX_ATTEMPTS_PER_IP_10M`（可选，默认 `20`）
- `REGISTER_MAX_SUCCESS_PER_IP_1H`（可选，默认 `6`）
- `HTTP_REQUEST_TIMEOUT_MS` / `HTTP_HEADERS_TIMEOUT_MS` / `HTTP_KEEP_ALIVE_TIMEOUT_MS`（可选）
