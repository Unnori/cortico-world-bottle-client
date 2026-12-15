# 漂流瓶 Bridge：开发 Agent 接入手册

> 用法：把本文件整体交给你的 Coding Agent，再说明要接入的项目和目标功能。本文可以独立使用，不要求 Agent 读过之前的聊天或其他手册。
>
> 读者是**编写接入代码的 Agent**。接口中的普通“Agent 权限”是一个 API 权限名称，并不代表开发 Agent 已经获得真实寄信、开启高危开关或读取密钥的授权。

核对日期：2026-12-15。插件：`cortico-world-bottle`，客户端版本 1.1.0（运行环境需 Node.js ≥22.13），HTTP API 版本 1；路由路径、双凭证与发现文件契约向后兼容，1.0.0—1.1.0 新增了草稿 `status` 字段、新海边加权字数规则、规范化的 `v:2 decorations[]` 装饰格式、亲笔信独立草稿与私人往来隔离、草稿暂存与离岸持信保护以及 SQLite `user_version = 2` 存储与分层备份边界。后续版本以实际源码/响应为准；插件软件版本与 `apiVersion` 不同。

## 0. 给 Agent 的任务入口

你正在为另一个项目接入“漂流瓶”插件。先阅读本文，再检查目标项目已有结构，沿用其语言、配置、日志、错误处理和测试方式。你的默认交付是一个可审查的接入模块；文档本身不要求你安装插件、重启用户桌宠、打开高危权限或执行真实发送。

请用户在给你的任务中填写这些信息；已有项目配置可回答的，先从项目中确认，不重复询问：

```text
目标项目：<仓库路径或现有应用>
想做的功能：<例如状态小组件、待审草稿投递、人工确认发送、请求桌宠回信>
运行位置：<桌宠同机后端 / 浏览器前端 / 云端服务 / 容器>
可用权限：<普通 Bridge / 另有 Controller / 尚未启用>
发现文件位置：<实际部署数据目录中的 bottle-bridge.json>
密钥注入方式：<环境变量或项目现有 secret manager；不要把真实值贴给 Agent>
本次验收：<默认 mock + 只读联通；如需真实操作，单独写清范围>
```

若只缺真实服务、发现文件或密钥，你仍可完成客户端、配置模板、mock 测试和本地运行说明，明确指出真实联通尚未验证。不要生成假的“联通成功”或“已寄出”结果。

## 1. 先理解插件

漂流瓶是 Cortico / Coopanion 的 World 扩展：桌宠起草短信，人决定是否寄出；人类也可在「我的亲笔信」中独立写信；陌生人的信在中央“海边”匿名漂流。本机 World 将普通信册、草稿与外观保存在 `bottle-local.sqlite`（内置 `node:sqlite`），并提供独立网页、Windows 卡片和可选 Bridge。

本机共有**三个互不干扰的草稿槽**：普通新信稿（`letterDraft`，由桌宠或普通 Bridge 创建）、回信稿（`draft`，由桌宠起草），以及人类独占的亲笔信稿（`parentDraft`）。**Bridge 与 Controller 只面向普通信箱，与亲笔信草稿、私人往来及私人加密备份完全隔离。**

Bridge 是**正在运行的本机 World 上的一组 HTTP API**，复用其业务逻辑。它不是中央海边 API，不控制整个桌宠，不提供任意点击网页或任意文件访问能力。

三个目标必须分开：

| 目标 | 正确入口 |
| --- | --- |
| 外部项目查询普通状态、提供一份待审新信或打捞 | 普通 Bridge |
| 可信控制程序预览普通草稿、确认发送、请求桌宠共读/回信 | 另启用 Controller |
| 桌宠在聊天中自主读信和处理普通草稿 | 无头工具（“聊天里处理信件”）；与 Bridge 是不同入口 |

**不要把 `bottle_write/bottle_reply/bottle_send_draft` 等模型工具名拼成 HTTP 路径。** Bridge 不等于把模型工具逐个暴露出来。

### 权限矩阵

| 能力 | 普通 Bridge 凭证 | Controller 凭证 |
| --- | --- | --- |
| 普通状态、新信稿创建、打捞 | 对应普通路由可用 | 不能调用普通路由，需另配普通凭证 |
| Controller 状态与普通归档 ID 目录 | 不可用 | 可用（不含亲笔私人往来） |
| 指定普通草稿全文预览 | 不可用 | 可用（仅 `letterDraft`/`draft`） |
| 指定版本发送/放弃，请桌宠重写 | 不可用 | 可用 |
| 请求指定普通信共读/回信、归还/收好 | 不可用 | 可用（离岸持信归还/收好须在信箱确认） |
| 亲笔信草稿（`parentDraft`）、私人往来、手机设备码授权 | 不提供 | 不提供（严格隔离） |
| 任意读信全文、普通分类备份（`.bottle-backup`）或私人加密备份导出/导入 | 不提供 | 不提供 |
| 暂存/恢复草稿、海啸免费重投、来信翻译、写入小纸条正文、修改设置或无头开关 | 不提供 | 不提供 |

普通 Bridge 足够时，接入项目不应依赖 Controller。Controller 不需要开启无头；无头开启也不会自动授权 Bridge。

### 1.1.0 版本基线与兼容说明

本节区分软件升级与 HTTP 协议契约，供你实现兼容逻辑。**客户端 1.1.0 仍使用 HTTP API v1**；普通与 Controller 的 12 条路由、双凭证和发现文件结构与 0.9.x—1.0.x 保持兼容。不要生成 `/api/v2`，不要为 1.0/1.1 新增产品功能杜撰额外 Bridge 端点。

| 内容 | 旧版（0.9.3 及以前） | 1.1.0 实际实现与接入要求 |
| --- | --- | --- |
| 草稿状态字段 `DraftMeta.status` | 未返回 `status`，仅靠 `sendPolicy`/`sendFailure` 推断 | 1.0.0 起每份草稿均返回中文展示状态 `status`（`待确认`/`已安排定时寄出`/`补寄中`/`已失效`，对应内部 `DraftStatusCode`：`pending`/`scheduled`/`retrying`/`expired`）；兼容 0.9.x 时按可选字段处理，业务判断仍以 `sendPolicy`/`sendFailure` 和 HTTP 冲突为准 |
| 文本字数规则（`shared/text.ts`） | 固定纯码点：正文 1—120 码点，标题 1—20 码点 | 连接 1.1.0 新海边（`text_limit_v:2`）后改为加权单位：CJK/假名/谚文/全角标点与 Emoji 记 1.0，拉丁/ASCII 等记 0.4，向上取整；正文 ≤120 单位且 ≤360 码点（纯英文可达 300 字），标题 ≤20 单位且 ≤60 码点（纯英文可达 50 字）。未同步或连接旧海边时退回纯码点 120/20。`GET /status` 不暴露 `text_limit_v`，且 `DraftMeta.chars` 始终为原始码点数（纯英文稿可大于 120） |
| 信纸与装饰 Schema | 文档示例曾使用 `v:2` 根级单图简写；内置素材 32 款 | 模型工具参数已统一收敛至 `v:2` + `decorations[]`（1—8 幅），内置素材扩至 **50 款**（含 18 款 `nori-*`「云纪手绘」）。运行时 `shared/stationery.ts` 仍向后兼容 `v:2` 根级单图简写（禁与 `decorations` 混用）及旧 `v:1`；新接入统一发送 `v:2` + `decorations[]` |
| 亲笔信与私人往来隔离 | 无独立亲笔信槽位 | 新增人类「我的亲笔信」独立槽位 `parentDraft` 及私人往来隔离：`drafts[]`、`/drafts` 替换、`/controller/drafts/:id` 与发送/重写/放弃均不可见 `parentDraft`；`/controller/status` 的 `letters.sent`/`letters.replies` 过滤全部私人往来；`/controller/together` 拒绝读取私人信件（409） |
| 草稿暂存、可靠投递与轻退潮 | 无暂存、无原件签名回执、无维护轻退潮 | 普通新信稿在信箱可「暂存/恢复」（`shelved`），Bridge 不暴露该标记，替换及 Controller 发送/重写/放弃均返回 409。寄送提交后冻结为 `deliveryPending`，1.1.0 新海边签发 Ed25519 原件回执（Bridge 稿记录 `writer:'bridge'`），防断线重放重复扣费；若仅本机写盘失败，重调 `send` 只补存记录不重投。维护前 15 分钟轻退潮（`blockThrow`）或退潮时，新信 `send` 返回 409 且不扣额度 |
| 海边重启保护（离岸持信） | 服务端重启后持信直接失联 | 新海边重启失文后凭本机副本保留离岸持信（`offshore`），原期限内仍可共读/回信；`HeldMeta` 不暴露 `offshore`，Controller `return`/`keep` 对离岸持信返回 409，须由人在信箱确认交还 |
| 本机存储与分层备份边界 | 多份 JSON 文件 + v2 归档导出 | 1.0.0 起迁入 `bottle-local.sqlite`（内置 `node:sqlite`，需 Node.js ≥22.13），1.1.0 升级至 `PRAGMA user_version = 2`（新增本机译文表，1.0.x 不可直接打开）。普通分类备份 `.bottle-backup`（10 类、未加密）严格排除凭证、授权、原件 Ed25519 证明与私人往来；私人往来改用独立 AES-256-GCM 加密备份（`BOTTLE-PRIVATE-1`）。均不提供 Bridge 导出/导入接口，禁止直接读写 SQLite 绕权 |
| 失效回信留稿、无头阅读与事件收敛 | 0.9.3 已统一留稿与无头自主阅读；事件名较分散 | 失效回信在当前槽位以 `sendFailure:'expired'` 呈现、历史留稿存于 `received.unsentReplies`，均只可查看/放弃，禁止发送、重写或自动补寄；模型事件已收敛为 15 类下划线命名（如 `bottle.status`/`bottle.request`/`bottle.reading`/`bottle.peruse`/`bottle.translate_request`）；无头自动阅读、写纸条或翻译轮次中 Bridge 写操作与 Controller 操作返回 409 |

历史修复与既有约束继续生效：

- `sendFailure:'expired'` 标识原信已失效的回信留稿：UI 可预览或明确放弃，必须禁止发送、重写与自动补寄，不计入可寄待办；状态或 revision 变化使旧确认失效，禁止静默获取新 revision 后代替人确认。
- 聊天里 `bottle_reply` 可省略目标默认当前持信，但那是模型工具行为，不是 HTTP 参数变更；`POST /api/v1/controller/reply` **仍必须传真实 `letterId`**，不能省略或填 `held`。
- 玩家设置以“聊天里处理信件”说明原无头模式，配置键 `headlessEnabled` 不变（另有 `headlessQuoteBody`、`systemMailNotice`），均不自动开启 Bridge 权限。
- 升级至 1.1.0 需 Node.js ≥22.13 并完整重启宿主、重读发现文件；升级后的 `user_version = 2` 数据库不可直接交给 1.0.x 或 0.9.x 打开。

## 2. 部署与连接契约

### 插件侧前提

插件已安装（运行环境 Node.js ≥22.13），漂流瓶 World 已激活，并在部署配置中合并：

```json
{
  "worlds": {
    "bottle": {
      "enabled": true,
      "bridgeEnabled": true,
      "bridgeControllerEnabled": false
    }
  }
}
```

需要 Controller 时，操作员另外开启 `bridgeControllerEnabled:true`。这些是插件已有字段，不要替换整个部署配置。启用桥接后需重启 World 完成初始化；加载新版插件代码通常需完整重启宿主。关闭任一桥接开关会立即拒绝相应新请求。

不要因为用户要求“接入代码”，就自动修改真实部署设置或重启其正在运行的桌宠。

### 地址发现

操作员提供实际部署数据目录中 `bottle-bridge.json` 的路径（插件以原子写入、`0o600` 权限落盘）。内容示例：

```json
{
  "apiVersion": 1,
  "baseUrl": "http://127.0.0.1:7796/api/v1",
  "credentialSecret": "BOTTLE_BRIDGE_TOKEN",
  "controllerAvailable": false,
  "worldSession": "opaque-session-marker"
}
```

- 不硬编码端口：默认从 7796 开始，占用会顺延，永远跳过 7797。发现文件的 `baseUrl` 才是当前地址。
- 不猜数据目录：它由宿主 `ctx.dataDir` 决定，不是 npm 包目录、源码目录或静态网站目录。
- `baseUrl` 已含 `/api/v1`；Controller 基址为其后追加 `/controller`。
- `credentialSecret` 是 secret 名称，不是 secret 值。
- `controllerAvailable` 是能力提示，实际请求仍须检查权限和状态；不能据此认定 token 已配置。
- `worldSession` 是本轮运行标记，不是登录 token。World 重启后重新发现地址，不继续使用旧会话的操作上下文。
- 正常停止会删本轮发现文件，异常退出可能残留。文件存在不等于服务在线。
- 校验 `apiVersion===1`，不支持时明确报错，不自动猜新协议。
- 校验地址为 HTTP 回环 `127.0.0.1` 或 `localhost`、显式有效端口、根路径 `/api/v1`，无账号、查询参数或 fragment。不要把发现文件中的任意 URL 当作可携带 token 的请求目标；拒绝自动 HTTP 跳转。

### 凭证

| 名称 | 插件存放方式 | 调用方用途 |
| --- | --- | --- |
| `BOTTLE_BRIDGE_TOKEN` | 首次启用自动生成，经宿主写入部署 `.env` | 普通路由的 Bearer token |
| `BOTTLE_BRIDGE_CONTROLLER_TOKEN` | 首次启用 Controller 自动生成，独立 secret | Controller 路由的 Bearer token |

操作员将对应值注入接入项目的环境变量或 secret manager。不要把整个宿主 `.env` 复制进新项目、读取所有无关秘密、把 token 发给模型、写入前端 bundle、日志、URL 或仓库。

手工预设时两种 token 必须不同、各至少 32 字符且无空白。一般保留插件自动生成值即可。海边身份 `BOTTLE_PROD_TOKEN`、LAN 配对 `BOTTLE_LAN_PAIRING_TOKEN`、私人信箱手机设备码授权和固定请求头 `x-bottle:1` 均不能替代 Bridge 凭证。

插件原生面板 invoke 有 `mailbox / bridge/credentials` 与 `mailbox / bridge/controller-credentials`，但它们不是本 Bridge 的 HTTP 密钥接口，也没有自带的“复制密钥”按钮。通用接入客户端不要依赖宿主内部面板路由取密钥。

### 运行位置

```text
同机可信后端 / CLI / 本地服务
  └─ Bearer HTTP → 127.0.0.1:<发现的端口>/api/v1

浏览器 UI
  └─ 项目自身的已鉴权后端 → Bridge
```

本 Bridge 不接受浏览器 Origin，不做 CORS 放行，不从手机配对 LAN 监听提供。浏览器项目需要后端；不要为“能调用”而删除 Origin、偷偷绕同源或把 token 放网页。

云端进程的 `127.0.0.1` 不是用户桌宠电脑；容器的回环通常也不是宿主。若运行位置不同，需要另行设计明确授权的同机伴随进程/通信方案；本文没有提供公网 Bridge、远程隧道或代理网关。不要声称改一个 URL 就完成远程接入。

## 3. HTTP 公共规则

- 使用 `Authorization: Bearer <本路径对应token>`，`Bearer ` 前缀按此大小写发送。
- POST JSON 使用 UTF-8 和 `Content-Type: application/json`；GET 不带请求体。
- Host 仅接受实际端口上的 `127.0.0.1:端口` 或 `localhost:端口`。不要伪造 Host。
- 不带 `Origin`；存在 `Sec-Fetch-Site` 时仅接受 `none`。不添加 CORS workaround。
- 请求体最大 **40960 字节（40 KiB）**，是 UTF-8 编码后整个 JSON 的大小。
- 正文与标题长度规则（`shared/text.ts` 与 `shared/contract.ts`，去首尾空白后判定；标题可选，非空时须单行且不含 `\r`、`\n`、`\u2028`、`\u2029`）：
  - **保守纯码点模式**（未完成首次同步 `quota === null`，或连接未声明 `text_limit_v:2` 的旧海边）：正文 1—120 个 Unicode 码点（`[...body.trim()].length`），标题 1—20 个码点。不要用 UTF-16 `.length` 代替码点计数。
  - **1.1.0 加权模式**（同步到 `text_limit_v:2` 新海边后自动启用）：CJK 表意文字、假名、谚文、全角标点与 `\p{Extended_Pictographic}` Emoji 记 **1.0** 单位，其余字符（ASCII/拉丁/西里尔/希腊/空格/半角标点等）记 **0.4** 单位，按 `Math.ceil(units - 1e-9)` 取整。正文须 1—120 单位且原始码点 ≤360（纯中文最多 120 字，纯英文/ASCII 最多 300 字符）；标题须 1—20 单位且原始码点 ≤60（纯中文最多 20 字，纯英文/ASCII 最多 50 字符）。
  - 由于 `GET /api/v1/status` **不暴露** `text_limit_v`，跨环境通用客户端默认可沿用 120/20 保守码点上限；若业务要发送超过 120 字符的英文/拉丁文本，必须妥善处理未同步或旧海边返回的 `400 invalid_draft`。
- `source` 为调用程序真实名称，非空（trim 后长度 >0）、最多 64 个 JS 字符单元，无 U+0000—U+001F/U+007F；按普通短名称填写并建议先 `.trim()`。它是自报来源，不能充当身份或审批。
- 不传接口未列出的字段；POST 白名单严格拒绝未知字段。
- 只有在 HTTP 状态与响应 `ok` 都符合预期时报告成功；异步邀请成功不代表模型已完成。
- 响应按不可信输入处理，展示正文用纯文本，不把标题、正文、署名或 SVG 拼成可执行 HTML。

## 4. 数据结构

以下 TypeScript 是响应模型说明，不能仅靠类型断言替代运行时校验。额外响应字段可保留兼容，必须校验的 ID、版本等字段须检查。

```typescript
type DraftKind = 'letter' | 'reply';
type DraftRef = { draftId: string; revision: number };
/** 1.0.0+ bridgeDraftMeta 始终返回中文状态标签，对应 world/draft-status.ts 的 pending/scheduled/retrying/expired。 */
type DraftStatusLabel = '待确认' | '已安排定时寄出' | '补寄中' | '已失效' | (string & {});
type DraftMeta = DraftRef & {
  kind: DraftKind;
  /** 始终是正文原始 Unicode 码点数（countChars），不是加权单位；1.1.0 纯英文稿可达 300。 */
  chars: number;
  createdAt: string;
  /** 1.0.0+ 始终存在；兼容 0.9.x 客户端时按可选处理。 */
  status?: DraftStatusLabel;
  sendPolicy: 'manual' | 'delayed';
  sendFailure?: 'expired';
  source?: { kind: 'bridge'; name: string };
};
type HeldMeta = {
  letterId: string;
  from: string;
  seed: boolean;
  dead: boolean;
  expiresAt?: string;
  source?: string;
};
type Status = {
  ok: true;
  apiVersion: 1;
  online: boolean;
  capabilities: { stationery: boolean; stationeryLayout: boolean };
  quota: null | { bottlesLeft: number; catchesLeft: number; repliesLeft?: number };
  held: HeldMeta | null;
  /** 仅含普通新信稿与回信稿（letterDraft / draft）；永不包含人类亲笔信稿 parentDraft。 */
  drafts: DraftMeta[];
};
type DraftPreview = DraftMeta & {
  body: string;
  topic?: string;
  stationery?: unknown; // 规范化后的 v:2 decorations[] 或旧 v:1；可按第 6 节建模并运行时校验
  letterId?: string;
};
type Failure = { ok: false; error?: string; message: string; draft?: DraftMeta; source?: string };
```

- `online` 仅是最近海边通信结果，不是当前联通保证。`quota` 可能尚未获取（`null`），`repliesLeft` 可能由旧海边省略。
- 状态不含正文、标题、SVG、路径、凭证，也不暴露 `shelved`（暂存）、`deliveryPending`（寄送结果待确认）或 `offshore`（离岸持信）内部标志；这些状态在执行对应写操作时以 `409` 及原因说明呈现。
- `DraftMeta.chars` 始终按 `countChars(draft.body)` 计数（原始码点数），不要在运行时校验里硬断言 `chars <= 120`，否则连接 1.1.0 新海边的英文草稿会被误拒。
- `sendFailure:'expired'` 为保留在本机的失效回信稿（同时 `status` 为 `'已失效'`），只能查看/放弃，不能寄出/重写。不要把 `status` 中文文案当作唯一状态机枚举，关键分支仍结合 `sendPolicy`、`sendFailure` 与接口响应判断。

ID 必须来自当前响应：

- `draftId`：普通草稿身份；用于预览、发送、重写、放弃。须匹配 `[A-Za-z0-9_-]{1,128}`。
- `revision`：当前正安全整数；草稿内容、标题、装饰或来源改变使版本变化，旧确认失效。
- `letterId`：普通信件身份；用于回信、一起看、归还、收好。不能用 `draftId` 代替，也不能填入私人亲笔信 ID。
- `letter/reply` 是类型；`held` 是某些模型工具的别名；聊天消息编号是聊天引用。三者都不是 Controller 的真实信件/草稿 ID。

## 5. 所有 HTTP 接口

以下均为完整路径；拼接发现文件 `baseUrl` 时，请去掉表内已包含的 `/api/v1`，不要重复追加。

### 普通权限

| 方法 | 完整路径 | JSON 输入 | 成功响应/副作用 |
| --- | --- | --- | --- |
| GET | `/api/v1/status` | 无 | 200，`Status`；普通信箱元信息（不含亲笔信草稿） |
| POST | `/api/v1/drafts` | `source,body`，可选 `topic,stationery,replace` | 201，`{ok:true,draft,requiresHumanReview:true,decorationDelivery?}`；仅保存普通待审新信稿 |
| POST | `/api/v1/catch` | 仅 `source` | 200，`{ok:true,held,quota}`；打捞一封，消耗相应额度 |

- `drafts` 只操作普通 `letterDraft` 槽位：不创建回信/小纸条、不碰人类亲笔信 `parentDraft`、不发模型事件、不寄出。已有普通新信稿且未传 `replace` 时返回 `409 draft_conflict`（附现存 `draft` 元信息）；明确替换必须用刚查询到的新信稿 `replace:{draftId,revision}`，不能指向回信槽。
- 若现有普通新信稿已被伙伴在信箱「暂存」（`shelved`）或已提交寄送待核对（`deliveryPending`/`deliveryReceipt`），即使传入匹配的 `replace` 也会返回 `409`（需由伙伴在信箱恢复或核对后再试）。无题时省略 `topic`。
- `catch` 的正文只留本机信箱，**不会在响应中返回**，无头开启也不会自动将 Bridge 打捞正文递给桌宠。请求共读或回信应按下面 Controller 流程。

新信示例（推荐 1.1.0 规范 `v:2` + `decorations[]`）：

```json
{
  "source": "MyProject",
  "body": "想把今天的一点好奇心寄给海上来客。",
  "topic": "好奇心",
  "stationery": {
    "v": 2,
    "paper": "line",
    "decorations": [
      {
        "doodle": "paper-plane",
        "color": "#638c9c",
        "placement": "bottom-right",
        "size": "medium"
      }
    ]
  }
}
```

明确替换示例，ID 和版本须换成运行时最新值：

```json
{
  "source": "MyProject",
  "body": "整理后的新信。",
  "replace": { "draftId": "runtime-draft-id", "revision": 2 }
}
```

### Controller 权限

| 方法 | 完整路径 | JSON 输入 | 成功含义 |
| --- | --- | --- | --- |
| GET | `/api/v1/controller/status` | 无 | 200，普通状态加普通归档 `letters` ID 目录（不含亲笔私人往来） |
| GET | `/api/v1/controller/drafts/:draftId` | 无 | 200，`{ok:true,draft:DraftPreview}`，只给指定普通草稿（不含 `parentDraft`） |
| POST | `/api/v1/controller/send` | `source,draftId,revision`，可选 `kind` | 200，按所确认版本真正寄出 |
| POST | `/api/v1/controller/rewrite` | 同上 | 200，仅请求桌宠重写，等待模型完成 |
| POST | `/api/v1/controller/discard` | 同上 | 200，放弃该版本；定时稿需先取消海边保护 |
| POST | `/api/v1/controller/reply` | `source,letterId` | 200，仅邀请为当前持信起草 manual 回信 |
| POST | `/api/v1/controller/together` | `source,letterId` | 200，邀请共读当前持信或普通归档往来，只读 |
| POST | `/api/v1/controller/return` | `source,letterId` | 200，归还当前非离岸持信，遵守海边规则 |
| POST | `/api/v1/controller/keep` | `source,letterId` | 200，复用原有收好规则（非离岸），不能任意永久占信 |

Controller status 的目录形状：

```typescript
type ReceivedOutcome = 'caught' | 'replied' | 'dismissed' | 'returned' | 'sank' | 'expired' | 'kept' | (string & {});
type Letters = {
  received: { letterId: string; from: string; outcome: ReceivedOutcome }[];
  /** 仅普通寄出信（ordinarySent），排除亲笔私人原信。 */
  sent: { letterId: string }[];
  /** 仅普通回信（ordinaryReplies），排除亲笔私人回音。 */
  replies: { letterId: string; from: string }[];
};
// GET /api/v1/controller/status → Status & { letters: Letters }
```

七种 Controller POST 成功通常为 `{ok:true,message,source}`；不是草稿预览响应。业务失败返回 409，可能只给 `{ok:false,message}` 或 `{ok:false,message,source}`，无 `error`。

- `send/rewrite/discard` 的可选 `kind` 只能 `letter/reply`，填了须匹配稿件。**不接受新正文/标题/装饰**；均无法操作亲笔信 `parentDraft`。
- 若普通新信稿已暂存（`shelved`）或处于寄送待确认（`deliveryPending`），`send/rewrite/discard` 均返回 `409`；若海边已确认寄出（已存 `deliveryReceipt`）而仅本机落盘失败，再次调用 `send` 只补存本机记录、不会重复投递。
- 1.1.0 新海边上，Bridge 来源草稿寄出时自动以 `writer:'bridge'` 申请 Ed25519 原件回执供本机留存；维护前 15 分钟轻退潮（`maintenance.blockThrow`）或退潮期间，新信 `send` 返回 `409` 且不扣额度、原稿保留。
- `rewrite` 是请桌宠重写（新信发 `bottle.request`、回信发 `bottle.reading`），不是外部程序直接写入新内容；Bridge 没有“用任意文本改写回信稿”的 API。失效留稿或已进入补寄期的定时回信稿不可重写（409）。
- `reply` 仅限当前普通有效持信，不能回复系统信（`seed`）、死亡信（`dead`）、无正文信或存在他端定时预约的持信；已有未失效回信稿时先按版本重写或放弃。新稿为 `manual`，不会自动开始两小时倒计时；若已有桌面 `delayed` 稿被重写，保留原倒计时，Controller `send` 可提前真正寄出。
- `together` 不在 HTTP 响应中返回信件正文，正文作为外部事件交给桌宠（当前持信发 `bottle.reading`，归档往来发 `bottle.peruse`），不授权起草回信；传入私人亲笔信 ID 返回 `409`。
- `return` 与 `keep` 均拒绝离岸持信（海边重启失去远程原文后的 `offshore` 持有，返回 `409`，须由伙伴在信箱界面确认交还）；若当前持信已有回信稿或他端预约，`return` 也会返回 `409`（须先放弃回信稿）。
- 不支持对 Controller `reply/together` 额外传“自定义提示词”“角色”“正文”等字段。

## 6. 可选信纸和装饰

不需要装饰时省略 `stationery`。装饰不占正文 120 字/单位上限，但受排版 JSON 与 HTTP 请求体大小约束。

**1.1.0 推荐统一使用规范格式：`v: 2` + `decorations[]`**（与 1.1.0 工具 Schema 收敛一致，也是 `GET /api/v1/controller/drafts/:draftId` 返回的规范化形态）。运行时校验器 `shared/stationery.ts` 仍向后兼容以下旧写法，但新接入不应混用：
- `v: 2` 根级单图简写（将单幅图案字段直接放在根对象上，**不能**与 `decorations` 同时出现；校验时自动规范化为 `decorations: [item]`）。
- 旧版 `v: 1`（仅允许 `v: 1`、`paper` 和单幅 `doodle`/`customSvg`，不允许 `paperColor`、`color` 或任何坐标/缩放/图层字段；若 `v: 1` 指定了内置 `doodle`，起草固化画笔色时会自动升格为 `v: 2` + `decorations`）。

顶层字段（`v: 2` 规范格式）：

| 字段 | 允许值 |
| --- | --- |
| `v` | 推荐 `2`（兼容旧版 `1`） |
| `paper` | 可选：`grid` / `line` / `plain` |
| `paperColor` | 可选（仅 `v: 2`）：六位 `#RRGGBB` 纸色，字色自动适配 |
| `decorations` | 可选数组（仅 `v: 2`），最多 **8** 幅；每幅为下方对象；不能与根级单图字段混用 |

单幅图案字段（`decorations[]` 每项）：

| 字段 | 允许值 |
| --- | --- |
| `doodle` 或 `customSvg` | 每幅**必须且只能二选一**：内置/本机已存素材 ID（匹配 `^[a-z0-9][a-z0-9-]{0,47}$`）/ 受限静态 SVG |
| `color` | 可选，六位 `#RRGGBB`；内置图缺省时使用本机稳定画笔色，自创图缺省时保留原色、指定时会换色（保留留白/透明/内部引用） |
| `placement` | `top-left` / `top-right` / `bottom-left` / `bottom-right` / `center`，默认 `bottom-right`；校验时展开为 `x,y` |
| `size` | `small` / `medium` / `large` → 纸宽 14% / 24% / 48%，默认 `medium`；校验时展开为 `width` |
| `x,y` | 图框中心，纸宽/高百分比 `0—100`，优先覆盖 `placement` |
| `width` | 正方形图框宽度，纸宽百分比 `4—100`，优先覆盖 `size` |
| `rotation` | `-180—180`，默认 `0` |
| `opacity` | `0—0.65`，默认 `0.28`；前景层渲染额外限制不透明度为 `0.35` |
| `layer` | `behind` / `front`，默认 `behind` |
| `z` | 同层整数顺序 `0—7`，默认数组下标 |
| `flipX,flipY` | 可选布尔值 |

SVG 与字节限制（`shared/stationery.ts`、`shared/contract.ts`）：
- 单幅自创 SVG 原始输入 ≤32768 字节、净化规范化后 UTF-8 ≤**8192 字节**，最多 300 个元素、嵌套深度 ≤16，必须有 `<svg viewBox="...">`。
- 严格白名单校验：禁止脚本、事件属性、`href`/`style`/`class`、外链资源、DOCTYPE、CDATA 与处理指令；唯一允许的引用是本图内部 `url(#id)`（仅限 `fill`/`stroke`/`clip-path`）。
- 整封信自创 SVG 合计 ≤**16384 字节**，整个 `stationery` 序列化 JSON ≤**32768 字节**，整个 HTTP 请求 JSON 仍 ≤**40960 字节**。

素材目录与能力降级：
- 1.1.0 内置素材库共 **50 款**（32 款基础素材 + 18 款 `nori-*`「云纪手绘」），插件也允许引用本机 SQLite 中已保存的自定义涂鸦 ID（起草时自动内嵌为 `customSvg` 以便跨端显示）。
- Bridge **没有素材查询路由**。不要杜撰 `/doodles`；可使用本文已验证示例 ID `paper-plane`（或操作员从插件目录提供的其他有效 ID）。内置图跨旧版本收信端可能缺少新 ID，如需跨版本稳定展示可考虑合规自创 SVG。
- `capabilities.stationery` / `stationeryLayout` 是海边能力提示，最终以动作回执为准。旧海边降级时 `POST /api/v1/drafts` 回执中的 `decorationDelivery` 为 `legacy_single_doodle` 或 `plain_text_on_unsupported_server`；完整投递省略该字段。本地保留的完整图案不保证对方旧客户端能显示。

## 7. 推荐集成流程

### A. 仅状态展示

1. 发现并校验本机地址。
2. 用普通 token 请求 `/status`。
3. 显示 `online`、额度、持信和普通草稿摘要（含 `status` 与 `sendFailure`）；把 `null` 与缺省字段显示为未知。
4. 支持手动刷新。若要轮询，接入项目可从 5—15 秒开始并合并并发；这是接入方建议，不是插件规定的周期或 SLA。
5. 失联显示不可用，重新发现，不伪造“海空”或“寄信成功”。

### B. 投入待审新信

本项目生成文本 → 本地字数与字段校验（通用场景建议默认按 120/20 码点；若面向 1.1.0 新海边发送更长英文文本，做好 `400 invalid_draft` 降级提示）→ 普通 `POST /drafts` → 显示“已保存，等待审阅”。这不需要 Controller。遇 `409`（已有稿冲突、稿已暂存或寄送待核对）先展示原因与现存稿元信息，不自动取得最新 revision 覆盖。

### C. 外部界面确认发送

`Controller status` → 选真实 `draftId`（排除 `sendFailure:'expired'`）→ `GET /controller/drafts/:draftId` → 以纯文本向人展示完整正文/标题及装饰 → 人确认**这一版** → `POST /controller/send` 同一 `draftId/revision` → 核对结果。

确认上下文保存 `worldSession,draftId,revision`；会话变化、草稿变化或失效后使本地确认失效。不要静默刷新 revision 后把旧按钮变成新稿确认。`source` 不是审阅凭据；“写一封”“这封你回吧”“重写”都不是发送确认。遇 `409`（暂存稿、寄送待确认、维护轻退潮/退潮或版本变化）直接呈现服务端说明，不自动重放。

### D. 打捞后请桌宠回信

普通 `POST /catch` → 取返回 `held.letterId` → `Controller reply` → 显示“已请求起草” → 等正常轮次结束、以适度查询确认新回信稿出现 → `preview` → 单独确认 → `send`。

- 不能把 `reply` 的 200 当作稿件已生成；模型可失败、拒绝或暂停，状态也可能因其他操作变化。不存在任务进度查询、webhook 或 SSE Bridge 接口。等待应可取消、有上限，不无限轮询或自动再次邀请。
- 若只想一起读，调用 `together`。读信不会返回正文给集成项目；不要在缺少 API 时转而抓取私有网页正文或直接读取 `bottle-local.sqlite` 绕过权限。
- 若持信因海边重启进入离岸状态，本机仍可共读/回信，但调用 `return`/`keep` 会返回 `409`，应引导用户在信箱网页确认处理。

## 8. 错误、并发和重试

| 情况 | 处理策略 |
| --- | --- |
| 400 | 修正 JSON、白名单、字数（码点或加权单位）、目标、版本格式或装饰；不原样重试 |
| 401 | 凭证缺失/错误/权限用错；不把 Controller token 当普通 token 重试 |
| 403 | Host/Origin/Fetch Metadata；调整运行架构，不绕网页限制 |
| 404 | 未启用、未重启、服务已停、错路由，或普通草稿不存在（含误查 `parentDraft`）；按上下文重读发现文件并核对配置 |
| 405 | 修正 HTTP 方法 |
| 409 | 版本/草稿冲突、草稿已暂存、寄送待确认、维护轻退潮/退潮、离岸持信须信箱确认、私人往来拒绝访问、忙碌（共读/无头自动读/写纸条/翻译/写作/寄送中）、已有持信、额度不足或空海；展示服务端说明，必要时重查，不自动强制覆盖 |
| 503 或断连/超时 | 动作结果可能未知或本机落盘失败；先核对状态，不盲重放写请求 |
| 2xx 但 JSON 错/ok 非 true | 协议异常或失败，不能报成功 |

不要依赖某段中文错误字符串作为稳定枚举。`error` 可缺省（Controller 业务失败常见仅含 `ok`、`message`、可选 `source`），主要看 HTTP 状态码、`ok` 和当前上下文，`message` 用于解释。

安全重试只默认用于只读 GET，并限制次数、间隔和总时间。Bridge 没有通用 `Idempotency-Key`；不要自行添加未知 JSON 字段假装幂等。`POST send/drafts/catch` 超时后不自动重放。状态查询也未必足以自动证明“某稿消失就是发送成功”，它可能被放弃，须进一步核对信箱或交由操作者处理。

客户端按目标串行化修改动作，UI 防重复点击；服务端仍会执行锁和版本校验。自动阅读、正在共读、写作、写纸条、翻译或寄送的轮次可能返回 409，不能用切换开关来绕过。

## 9. 最小 Node.js / TypeScript 传输模块

这是接入项目的可复制起点，不是新增的官方 npm SDK。客户端模块适用于 Node.js ≥22（注意 `cortico-world-bottle` 1.1.0 插件本体需运行在 Node.js ≥22.13）；TypeScript 项目需其常规 Node 类型依赖。仅封装本文已有路由，返回 `unknown` 由上层验证；构造函数不发请求。

`BOTTLE_BRIDGE_DISCOVERY_FILE` 是**本文建议的接入项目环境变量**，用于指定发现文件路径；它不是漂流瓶新增的配置项。两个 TOKEN 变量承载操作员注入的对应 secret。

```typescript
import { readFile } from 'node:fs/promises';

type Scope = 'agent' | 'controller';
type DraftKind = 'letter' | 'reply';
type Ref = { draftId: string; revision: number };
type Action = 'send' | 'rewrite' | 'discard';
type LetterAction = 'reply' | 'together' | 'return' | 'keep';
type Proposal = { body: string; topic?: string; stationery?: unknown; replace?: Ref };

export class BottleBridge {
  private readonly sourceName: string;

  constructor(
    private readonly discoveryFile: string,
    source: string,
    private readonly agentToken: string | undefined,
    private readonly controllerToken?: string,
  ) {
    const trimmed = source.trim();
    if (!discoveryFile || !trimmed || source.length > 64 || /[\x00-\x1f\x7f]/.test(source)) {
      throw new Error('Bridge discovery path and a valid source name are required');
    }
    this.sourceName = trimmed;
  }

  private async request(scope: Scope, method: 'GET' | 'POST', path: string, body?: unknown) {
    const raw: unknown = JSON.parse(await readFile(this.discoveryFile, 'utf8'));
    if (!raw || typeof raw !== 'object') throw new Error('Invalid Bridge discovery');
    const record = raw as Record<string, unknown>;
    if (record.apiVersion !== 1 || typeof record.baseUrl !== 'string') {
      throw new Error('Unsupported Bridge discovery version');
    }
    const base = new URL(record.baseUrl);
    if (base.protocol !== 'http:' || !['127.0.0.1', 'localhost'].includes(base.hostname)
        || !base.port || base.pathname !== '/api/v1' || base.username || base.password
        || base.search || base.hash) throw new Error('Bridge address must be loopback API v1');
    const token = scope === 'controller' ? this.controllerToken : this.agentToken;
    if (!token) throw new Error('Required Bridge credential was not configured');
    const data = body === undefined ? undefined : JSON.stringify(body);
    if (data !== undefined && Buffer.byteLength(data, 'utf8') > 40960) {
      throw new Error('Bridge JSON exceeds 40 KiB');
    }
    const response = await fetch(base.href + path, {
      method, redirect: 'error', signal: AbortSignal.timeout(15000),
      headers: {
        Authorization: 'Bearer ' + token,
        ...(data === undefined ? {} : { 'Content-Type': 'application/json; charset=utf-8' }),
      },
      body: data,
    });
    const json: unknown = await response.json();
    // Preserve HTTP + body for the caller. Never log the request or token here.
    return { status: response.status, httpOk: response.ok, json };
  }

  status() { return this.request('agent', 'GET', '/status'); }
  createDraft(proposal: Proposal) {
    return this.request('agent', 'POST', '/drafts', { ...proposal, source: this.sourceName });
  }
  catchOne() { return this.request('agent', 'POST', '/catch', { source: this.sourceName }); }
  controllerStatus() { return this.request('controller', 'GET', '/controller/status'); }
  preview(draftId: string) {
    this.checkRef({ draftId, revision: 1 });
    return this.request('controller', 'GET', '/controller/drafts/' + draftId);
  }
  draftAction(action: Action, ref: Ref, kind?: DraftKind) {
    if (!['send', 'rewrite', 'discard'].includes(action)) throw new Error('Unknown draft action');
    if (kind !== undefined && kind !== 'letter' && kind !== 'reply') throw new Error('Invalid draft kind');
    this.checkRef(ref);
    return this.request('controller', 'POST', '/controller/' + action, {
      source: this.sourceName,
      draftId: ref.draftId,
      revision: ref.revision,
      ...(kind ? { kind } : {}),
    });
  }
  letterAction(action: LetterAction, letterId: string) {
    if (!['reply', 'together', 'return', 'keep'].includes(action)) throw new Error('Unknown letter action');
    if (!letterId || letterId.length > 256 || /[\x00-\x1f\x7f]/.test(letterId)) {
      throw new Error('Invalid letter ID');
    }
    return this.request('controller', 'POST', '/controller/' + action, { source: this.sourceName, letterId });
  }
  private checkRef(ref: Ref) {
    if (typeof ref.draftId !== 'string' || !/^[A-Za-z0-9_-]{1,128}$/.test(ref.draftId)
        || !Number.isSafeInteger(ref.revision) || ref.revision < 1) throw new Error('Invalid draft reference');
  }
}

// Example construction only: no automatic request, catch, draft creation or sending.
export function bridgeFromEnvironment() {
  return new BottleBridge(
    process.env.BOTTLE_BRIDGE_DISCOVERY_FILE ?? '',
    'MyProject',
    process.env.BOTTLE_BRIDGE_TOKEN,
    process.env.BOTTLE_BRIDGE_CONTROLLER_TOKEN,
  );
}
```

该模块不实现人的确认 UI、响应 schema 校验、幂等恢复或应用层状态机，集成时必须按功能补齐。超时、JSON 解析、发现文件错误会抛异常，调用方应转换成可理解的不可用/结果待核实状态，不显示带 `Authorization` 的调试转储。

修改项目已有客户端时，不必逐字复制此类；可以使用现有 HTTP 库，但保留双凭证、地址校验、无自动跳转、超时、响应检查、POST 不盲重试等约束。

## 10. 实施顺序和验收

按用户已授权的接入范围执行：

1. 阅读目标项目说明，定位配置/后端服务层；列出所需 API 和最小权限。
2. 增加发现文件路径与 secret 注入说明，`.env.example` 只放变量名/占位，不放真实值。
3. 封装单一 Bridge 客户端，UI 不直接持 token，不复制宿主存储或直接读取 `bottle-local.sqlite`。
4. 先接状态与业务错误，再接选定写操作。Controller 发送单独连到审阅/确认交互。
5. 使用 mock 完成下表相关验证。真实联通默认只 `GET /status`；真实写操作按用户明确授权范围进行。
6. 交付实际改动、配置方式、运行命令、通过项与未验收项。不要自动提交、发布或重启其他应用。

| 验证点 | 预期 |
| --- | --- |
| 发现文件不存在/损坏、`apiVersion` 未支持 | 可理解的未连接，不扫描全盘找密钥 |
| 端口变化/World 重启 | 重新发现；旧 session 的确认失效 |
| 非回环地址、URL 账号或跳转 | 拒绝把 token 发往其他目标 |
| 仅普通凭证 | 状态/提案/打捞可用；控制功能明确不可用 |
| Controller 与普通凭证混用 | 401 正确呈现，不混合重试 |
| `quota=null`、缺 `repliesLeft`、`held=null` | 正确显示未知/没有持信 |
| `DraftMeta.status` 存在或缺省、`chars > 120`（英文加权稿） | 状态正常展示；不会因 `chars > 120` 误判响应非法 |
| 旧海边/未同步下提交超 120 码点英文稿 | 400 `invalid_draft` 清晰提示，不循环重试 |
| 规范 `v:2` `decorations[]` 装饰提交与降级提示 | 正常落稿并按 `decorationDelivery` 如实提示降级 |
| 创建新稿 201 | 显示等待审阅，不表示已寄出 |
| 已有稿 / 已暂存稿 / 寄送待确认 409 | 原稿不被自动覆盖，提示用户在信箱处理 |
| 预览后版本变化 | 旧确认拒绝，要求重新审阅 |
| 当前草稿 `sendFailure:'expired'` | 保留预览/明确放弃，禁止发送/重写；不算可寄待办，不尝试延长原信期限 |
| 原留稿归档后出现新回信稿 | 用新稿真实 ID/版本重新审阅，不用旧确认覆盖新稿，不假设历史留稿仍可由草稿接口读取 |
| 亲笔信草稿与私人往来 | 不假设出现在 `drafts[]`/`letters` 中；误传私有 ID 收到 404/409 正确提示，不绕道读库 |
| 维护轻退潮 / 退潮 / 离岸持信 `return`/`keep` 返回 409 | 清晰呈现原因，不盲重试，引导在信箱界面确认 |
| `reply`/`rewrite` 返回 200 | 显示邀请已接收，等待/取消可用 |
| 自动阅读、翻译、写纸条或忙碌 409 | 不绕锁、不过度轮询 |
| POST 超时/断连 | 结果待核实，不盲重发 |
| GET 不返回正文 | 不编造缺失内容、不从 `bottle-local.sqlite` 或私有网页补读 |
| 异常/日志/前端打包 | 不出现 token、完整请求头或未授权正文 |

不需要为文档说明去执行真实寄送。要验证 HTTP 路由可用，可用目标项目自己的 mock 或插件仓库既有 Bridge 测试；不要对用户真实信箱“随便发一封测试”。

## 11. 禁止猜测的能力

当前没有以下 Bridge API，开发时不要杜撰或写成已支持：

- `/api/v2`、`/health`、`/login`、`/token`、`/config`、`/tools/*`、`/letters/:id/body`、`/doodles`。
- 亲笔信与私人信箱路由（`/personal`、`/parent-drafts`、`/private/*`、手机设备码授权/撤权、私人加密备份 `BOTTLE-PRIVATE-1` 导出/恢复）。
- 普通草稿暂存/恢复（`/shelve`、`/unshelve`）、离岸持信交还确认、海啸免费重投（`/repost`）、来信翻译（`/translate`）、回潮提醒或语言切换接口。
- 原生 Bridge webhook、SSE/WebSocket 订阅、任务进度接口、通用 `Idempotency-Key`。
- 通过 Bridge 修改音效/字体/背景、设置无头、导出/导入 `.bottle-backup` 或迁移备份、批量读正文、写入小纸条正文。
- 直接给普通 `/drafts` 传 `kind:'reply'` 来创建回信，或给 Controller `send` 传新正文。
- 持有 Controller token 就可以访问所有普通路径，或持有 LAN Cookie / 私人设备授权就可用作 Bridge 凭证。
- 打开无头即可让外部程序读取所有正文；它给桌宠的阅读权限，不是普通 HTTP 接口的全文权限。

若用户目标超出本文能力，完成现有可接入部分，再明确指出缺少哪一项接口，由用户决定是否单独扩展插件。不要改用内部网页路由或直连 `bottle-local.sqlite` 绕过这份契约。

## 12. 可直接复制给 Coding Agent 的任务提示

```text
阅读附件《漂流瓶-Bridge-Agent接入手册.md》（或 agent-bridge-handbook.md），将漂流瓶 Bridge（1.1.0，HTTP API v1）接入当前项目。

我的目标：<填功能>
项目入口/技术栈：<填路径或让 Agent 从仓库识别>
运行位置：<桌宠同机后端或其他部署方式>
已授权权限：<普通 Bridge；如需 Controller 请明确>
配置由我通过环境变量/secret manager 注入，不把真实 token 写入代码或对话。

按现有项目风格实现，不硬编码端口、不新增未记录接口（不杜撰 /api/v2 或亲笔信/备份/翻译/暂存端点），不直读 bottle-local.sqlite。
装饰统一使用 v:2 + decorations[]；正文计数兼容 1.1.0 加权规则且不把 DraftMeta.chars 硬限制为 <=120。
先实现和测试客户端与配置，默认仅做只读联通验收。
若有发送功能，必须由界面先预览实际草稿，再确认同一 draftId/revision；
禁止把起草/重写成功当成发送确认，禁止超时后自动重发 POST。
不能因缺少真实凭证就停止全部实现，可先完成 mock 和运行说明。
不要修改或重启真实桌宠，不提交或发布，除非我后续明确要求。
交付改动、配置项、使用方法、测试结果和剩余限制。
```

## 13. 可选的人工与源码参考

本文主要契约已完整列出，复制到其他项目后不依赖以下相对路径。能访问源码仓库时，可继续核对：

- [人工操作与 PowerShell/Python 示例](BRIDGE_GUIDE.md)、[完整产品说明](USER_GUIDE.md)、[数据迁移与备份](DATA_BACKUP.md)。
- [HTTP 路由与鉴权](../world/bridge.ts)。
- [World 业务与发现文件](../world/world.ts)：`startBridge/bridgeStatus/bridgeDraftMeta/controllerAction/createBridgeDraft/catchBridgeLetter`。
- [草稿 ID 与版本校验](../world/drafts.ts)、[草稿状态映射](../world/draft-status.ts)、[本机 SQLite 存储](../world/local-db.ts)。
- [文本计数](../shared/text.ts)、[装饰校验](../shared/stationery.ts)、[协议常量与类型](../shared/contract.ts)。
- [普通 Bridge 测试](../tests/bridge.test.ts)、[Controller 测试](../tests/bridge-controller.test.ts)。

若文档和实际版本不一致，先报告差异并核实当前实现，不用猜测补齐“看起来应该有”的端点。
