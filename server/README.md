# 英雄营地账号与云存档服务

在项目根目录使用 Node.js 22.18 或更新版本启动。服务同时提供 HTTP 与 WebSocket，读取同一份 SQLite 存档。

```sh
npm --prefix server ci
npm --prefix server start
```

Cocos 的 `MainController` 默认使用 `ws://127.0.0.1:8788/v1/ws`。账号注册成功后进入当前账号。切换 `useWebSocketAccounts` 可让该客户端使用 HTTP，单次操作只走所选链路。本机如果要使用评审稿的 8787，在启动时设置 `PORT=8787` 并同步修改 `accountWebSocketUrl`。

部署时在同机 TLS 反向代理上开放 `wss://域名/v1/ws`，后端继续监听回环地址。代理转发 WebSocket Upgrade，并覆盖 `X-Forwarded-Proto: https` 与 `X-Forwarded-For`。后端设置 `WS_BEHIND_TLS_PROXY=1` 并在 `BROWSER_ORIGINS` 加入实际请求 Origin。微信、抖音使用已配置的合法 WSS 域名。

## 数据与兼容

- 新账号名为 3–32 位英文字母或数字。已有下划线账号仍可登录，查重与登录忽略大小写。密码为 6–128 个字符，保留大小写与空格。密码凭据在 `ACCOUNTS_DIR` 下以带随机盐的 scrypt 哈希保存。
- `SQLITE_FILE` 默认为 `data/saves.json.sqlite`。首次启动时从 `DATA_FILE`（默认 `data/saves.json`）导入旧 HTTP 存档。后续读写统一通过 SQLite。迁移前的进程内账号会话需要重新登录。
- 已提交的写档、导入和退出记录会跨进程重启保留。同一操作重试使用原 `operation_id` 和原载荷。退出结果丢失时可在新连接提交原 token，收到 `INVALID_TOKEN` 后凭原操作号确认退出；该 token 没有业务权限。
- WebSocket 游客导入记录客户端持久化的 `guest_id`。这个 ID 用于阻止同一标识被再次迁移，游客所有权验证需要服务端签发的凭据。旧 HTTP 请求结构只有操作号。
- `PORT`、`HOST`、`BROWSER_ORIGINS`、`ACCOUNTS_DIR`、`DATA_FILE`、`SQLITE_FILE` 和 `TOKEN_TTL_SECONDS` 可配置。显式设置 `MEMORY_STORE=true` 时使用临时数据库和账号存储。

| HTTP 方法 | 路径 | 请求 |
| --- | --- | --- |
| POST | /v1/auth/account/register | JSON `{ account, password }` |
| POST | /v1/auth/account/login | JSON `{ account, password }` |
| DELETE | /v1/auth/account/session | Bearer token |
| GET | /v1/save | Bearer token |
| PUT | /v1/save | Bearer token 和存档 JSON |
| POST | /v1/save/import-guest | Bearer token 和 JSON `{ operationId, backup }` |

## 协议与验证

[hero_camp_v1.proto](../protocol/hero_camp_v1.proto) 是协议源。新增的 13–19 号进度字段承载现有营地与霜原存档。修改 schema 后用 `python3 tools/generate-ws-schema.py` 更新两端共享的 TypeScript schema，生成环境需要 `protoc` 和 Python `protobuf`。

`npm --prefix server test` 用内存双工流运行真实 HTTP 升级与 WebSocket 帧处理，同时使用临时 SQLite 文件。测试可在禁止绑定端口的环境执行。测试覆盖浏览器 WebSocket、微信与抖音 SocketTask 适配，以及 TLS 代理模式的请求校验。真机仍需使用已部署的 WSS 测试地址联验。

本机启动后可用 `curl -fsS http://127.0.0.1:8788/health` 确认监听状态，再在 Cocos 浏览器预览注册测试账号。若启动输出 `EPERM`，需在有本机监听权限的终端启动。
