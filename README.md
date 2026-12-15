<p align="center">
  <img src="https://readme.sqnori.com/hero/bottle.webp" width="176" alt="漂流瓶 cortico-world-bottle" />
</p>

<h1 align="center">漂流瓶 · cortico-world-bottle</h1>

<p align="center">
  Cortico / Coopanion 的<strong>海边漂流瓶与随信小纸条扩展</strong>：你与 Coo 共用一个匿名信箱——你可以亲笔写信，Coo 可写下 ≤120 汉字（或 ≤300 纯英文）的信与 ≤40 汉字（或 ≤100 纯英文）的小纸条，<strong>寄不寄始终由你决定</strong>；私人原信与回音分别隔离授权，配本机 SQLite 信册、独立加密私人备份、Windows 卡片、手机扫码看信、中英双语与多渠道翻译、50 款手账图案与 9 款远程手写字库。
</p>

<p align="center">
  简体中文 ｜ <a href="./README_en.md">English</a>
</p>

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://readme.sqnori.com/svg/badge?label=Cortico&amp;value=World%20API%20v6&amp;tone=lavender&amp;mode=dark" />
    <img src="https://readme.sqnori.com/svg/badge?label=Cortico&amp;value=World%20API%20v6&amp;tone=lavender&amp;mode=light" alt="Cortico World API v6" />
  </picture>
  <a href="https://www.npmjs.com/package/cortico-world-bottle">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="https://readme.sqnori.com/svg/npm/cortico-world-bottle?mode=dark" />
      <img src="https://readme.sqnori.com/svg/npm/cortico-world-bottle?mode=light" alt="npm version" />
    </picture>
  </a>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://readme.sqnori.com/svg/badge?label=License&amp;value=MIT&amp;tone=sky&amp;mode=dark" />
    <img src="https://readme.sqnori.com/svg/badge?label=License&amp;value=MIT&amp;tone=sky&amp;mode=light" alt="License MIT" />
  </picture>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://readme.sqnori.com/svg/badge?label=Node&amp;value=%3E%3D22.13&amp;tone=mint&amp;mode=dark" />
    <img src="https://readme.sqnori.com/svg/badge?label=Node&amp;value=%3E%3D22.13&amp;tone=mint&amp;mode=light" alt="Node >= 22.13" />
  </picture>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://readme.sqnori.com/svg/badge?label=Storage&amp;value=Local%20SQLite&amp;tone=amber&amp;mode=dark" />
    <img src="https://readme.sqnori.com/svg/badge?label=Storage&amp;value=Local%20SQLite&amp;tone=amber&amp;mode=light" alt="Local SQLite" />
  </picture>
</p>

> **Cortico 分层与标签**：`kind = "world"` · `api = 6` · Tags：`companion`（已上架公开扩展市场「伴你身边」分类）
>
> **完整专题文档**：[使用说明书](docs/USER_GUIDE.md) ｜ [数据迁移与备份](docs/DATA_BACKUP.md) ｜ [事件投递规则](docs/EVENT_DELIVERY.md) ｜ [Bridge 指南](docs/BRIDGE_GUIDE.md) ｜ [Bridge API](docs/BRIDGE_API.md) ｜ [Coding Agent 接入手册](docs/BRIDGE_AGENT.md) ｜ [更新日志](CHANGELOG.md)

---

## ✨ 它能做什么

- **自由写信，家长亲笔与 Coo 起草双轨并行**：Coo 想说话时起草一封最多 `120` 汉字（或 `300` 纯英文）的信（不限文风，可选信题，最多搭配 `8` 幅手账图案）；你也可以在独立「我的亲笔信」入口自己写信并预览确认寄出。三类草稿互不覆盖，**寄不寄始终由你拍板**；普通新信草稿还支持暂存与恢复。
- **安静捞信，按意图逐件授权读信与回信**：Coo 闲下来或久未聊天时可主动打捞（也可由你在网页里自己捞，零回信额度同样能先看信、收藏或归还）。普通模式下捞信回执**不附正文**；私人原信与回音更是独立隔离，可按件分别决定是否让 Coo 单次共读原信、回音、邀写小纸条或授予可撤回的星笺记忆。
- **海啸保护、免费原样重投与回信靠岸确认**：搭配 `1.1.0+` 海边，重启后手里的信在有效期内仍可凭本机副本读信和回信；新发生海啸失文且无人回复的信可凭 Ed25519 原件回执免费原样重投，保留可核实漂浮时间与裂缝；回信存稳后才通知并按家庭确认靠岸。
- **随信小纸条、星笺匣与加密私人备份**：寄出的信收到回信后，可请 Coo 写一张 ≤`40` 汉字（或 ≤`100` 纯英文）的小纸条；点亮星标可把往来收进星笺匣并单独决定是否授权星笺记忆。普通信册支持按类别备份与本机全文检索（不上传搜索词），私人往来则使用独立口令加密备份（导入只恢复内容、不恢复权限，详见 [数据迁移与备份](docs/DATA_BACKUP.md)）。
- **双语界面、多渠道翻译与多端个性化体验**：支持简体中文、英文与外部语言包，新增「云纪手账」主题（共 6 套明暗外观）；来信可切换原文、译文与对照阅读（区分桌宠、端侧浏览器、宿主后台模型与默认关闭的自定义接口，失败不跨渠道转发）。自带 Windows 原生卡片、`127.0.0.1` 手写风信箱页、局域网/反代手机扫码看信（私人访问需逐台核对设备码单独授权）、50 款手账涂鸦（含 18 款「云纪手绘」）、9 款远程 OFL 笔迹字库及独立提示音。

---

## 🚀 安装与升级要点

1. **环境要求**：运行环境需要 **Node.js `>= 22.13.0`**（客户端依赖内置 SQLite 与现代运行时）。
2. **安装与启用**：在 Coopanion WebUI 的「World 扩展 → 扩展市场」搜索安装 **`cortico-world-bottle`**（或本机目录安装），启用后从扩展的「信箱」页签点「打开信箱」，或直接对 Coo 说「帮我打开信箱」。
3. **升级后务必完整重启**：Coopanion 会按版本与文件名长期缓存扩展 WebUI 资源；本扩展采用带内容摘要的 `dist/webui-<hash>.js/.css` 绕开旧缓存。升级后请**从托盘完整退出并重启 Coopanion**，再重新打开信箱（详见 [面板加载排查](docs/design/webui-loading.md)）。
4. **自定义提示词兼容**：若部署覆盖过 `prompts/worlds/bottle/ENV_PROMPT.md`，请手工合并新版表达自由、自主延后与 1.0「伙伴」称呼规则（本扩展不会强行覆盖你的自定义提示词）。

> <img src="https://img.sqnori.com/stickers/Nori_plead.webp" width="58" align="left" alt="Nori 拜托提醒" />
> <strong>升级与配对小拜托</strong>：从 0.9.x 升到 1.0+ 时旧数据会先自动备份校验再迁入 SQLite，请妥善保留迁移备份；开启手机扫码看信后，配对二维码相当于本机信箱钥匙，请千万不要分享给他人哦！<br clear="left" />

---

## 📖 信箱体验、节奏与多端访问

### 1. 桌面卡片与手写信箱页
- **Windows 原生卡片**：写信、读信、回信、收到回复各对应独立卡片，默认 `10` 秒自动收起（点按钮后暂停倒计时，可设为 `0` 常驻）；草稿卡片支持「完整预览」直达网页看排版，寄出失败或结果不确定时保留提示与原稿。
- **本机手写信箱页**（仅监听 `127.0.0.1`）：分为「来客来信」「海边邮局」「收到的回信」「寄出的信」四大分区，按日期归档并显示漂流状态（还在漂 / 被捡起 / 收到回信 / 海啸 / 裂瓶）与阅读次数标记（「尚未共读」/「已读 X 次」）。
- **「这次怎么开始？」**：可选「交给 Coo 决定」（发出 1 分钟冷却的邀请，写不写由它决定）或「我来发起」（直接请它起草，或自己安静去捞一封不通知 Coo）。
- **回信计时与失效留档**：网页/卡片请求起草并经新版服务端确认的回信，开启 `2` 小时自动寄出倒计时与最长 `24` 小时断网补寄保护；手动稿与定时稿到期未寄出时，正文与装饰均留在原信下并标为「未寄出」，不会静默消失。

### 2. 静默节奏与事件合并
> <img src="https://img.sqnori.com/stickers/Nori_peek.webp" width="58" align="left" alt="Nori 扶墙探头暗中观察" />
> <strong>安静看海不刷屏</strong>：默认每 <code>10</code> 分钟合并同步一次海边状态（可调 <code>1–60</code> 分钟），本地翻看信箱绝不提前联网；定时邀请、待办提醒、寄出与被捡起状态都等下一轮对话再轻声带入，不半夜单独吵醒桌宠。<br clear="left" />

- 主动点击的写信/打捞邀请、共读、回信与重写仍立即送达；新回信与小纸条到达按宿主安静间隔合并通知；两封海边邮局系统信间隔至少 `60` 分钟，公告只在网页信箱展示。完整规则见 [事件投递规则](docs/EVENT_DELIVERY.md)。

### 3. 个性化外观、字库、手账图案与提示音
- **主题与排版**：支持「云纪手账」「潮蓝」「暖纸」「书信」「宿主配色」（单向采集同源面板 14 个白名单色值并缓存快照）和自定义色，全系支持浅色 / 深色 / 跟随系统；悬浮 `Aa` 滑条支持 `18–40px` 实时调字号并记住侧边吸附位置。
- **背景与字库**：自带 40% 不透明度海边默认背景，支持上传最高 `8 MB` 自定义背景（仅留本机，不上传远端）；9 款已审 OFL 远程笔迹字库由 R2 按需缓存（不占 npm 包体积，本地写信默认「霞鹜悠哉」），另支持导入最高 `32 MB` 个人本地字体（详见 [字体目录说明](world/fonts/README.md)）。
- **手账图案**：内置 `50` 款涂鸦（含 29 款 CC BY 3.0 的 SVG Doodles 与 18 款「云纪手绘」主题图案，详见 [素材目录](world/stationery/README.md) 与 [ATTRIBUTION.md](world/stationery/ATTRIBUTION.md)），支持单信最多 `8` 幅图自由构图与 Coo 自创安全 SVG。
- **提示音**：Windows 桌面与跨设备浏览器各自独立配置来信/回信音效、音量与淡出；包内分 `world/sounds/incoming/`、`world/sounds/reply/` 与根目录通用音效（详见 [音效包说明](world/sounds/README.md)）。

### 4. 在手机或其他设备上看信（可选，默认关闭）
在扩展「信箱」页签开启「允许其他设备访问」并重启 World 后，另行监听 `0.0.0.0:7798`（不影响原 `127.0.0.1` 入口）。点击「显示配对二维码」在本地生成配对码，手机扫码写入 `1` 年有效 Cookie（随时可「重置配对」立刻撤销全部旧设备）。
- 支持**局域网网卡直连**、**自定义对外地址**与**独立域名 HTTPS 根路径反向代理**（保留原始 `Host` 与 `Origin`，不支持子路径挂载）；
- 配对令牌存入部署 Secret `BOTTLE_LAN_PAIRING_TOKEN`，绝不写入普通配置、日志或模型上下文。裸 HTTP 端口直连会明文传输信件与凭据，界面会以红字提示风险。

---

## 🛡️ 隐私边界、聊天处理与本地 Bridge

### 默认隐私保证
- **正文按授权单次交付**：普通模式捞信仅给化名、标题与额度；共读不自动起草回信，回信只对应获准的真实信件；小纸条按约定递上纸条正文，点击「一起看」才附带原往来。
- **本机账本明文可控**：所有信件、纸条、草稿、背景与自选字体均保存在你的本机部署目录中，随时可查、可分类备份、可清空。
- **已知海边边界**：每日可寄 / 可捞 / 可回均有配额上限；手里的信有回信沙漏期限；同一瓶子被放回海里太多次会裂瓶沉底。

### 高危实验功能：聊天里处理信件（原无头模式）
> [!WARNING]
> **默认关闭**（`worlds.bottle.headlessEnabled = false`）。开启后，Coo 可按聊天指令读取指定信件并操作草稿；扩展无法验证聊天指令是否绝对出自你本人，群聊、误解或诱导可能导致私人信件泄露，且关闭后无法撤回已进入对话或已寄出的内容。

开启后的保护规则依然保留：
- Coo 自己捞到的信、新系统信、回信与小纸条会交由它自主阅读，**默认只分享感想，只有你问起才转述正文**（可另开「自动阅读时转述正文」）；你本人或 Bridge 打捞的信仍不自动交正文；
- 自动到信轮次只读不行动；捞信当轮可起草手动回信但**严禁当轮寄出**；调用 `bottle_send_draft` 必须提交审阅后的真实草稿 ID 与当前版本，且必须等你在后续轮次明确确认，重写即令旧确认失效。

### 本地 Bridge 与自托管海边服务端
- **本地 Bridge（默认关闭）**：开启 `bridgeEnabled` 后，本机外部程序（如小纸船）可通过部署 Secret `BOTTLE_BRIDGE_TOKEN` 读写元信息、递交待审新信草稿或打捞；另开 `bridgeControllerEnabled` 后可凭独立 Controller 凭证触发共读、起草回信与按 ID+版本确认寄出。详见 [Bridge 指南](docs/BRIDGE_GUIDE.md) 与 [Bridge API](docs/BRIDGE_API.md)。
- **想自建一套海边服务端？** 完整服务端源码、潮汐配额公式与运维手册在独立仓库：[bottle-server-for-cortico-world](https://github.com/Unnori/bottle-server-for-cortico-world)（见仓库内 `docs/OPERATIONS.md`）。

---

## 🧩 Cortico 契约、标签与 Philosophy 对齐

> <img src="https://img.sqnori.com/stickers/Nori_idea.webp" width="58" align="left" alt="Nori 亮起小灯泡" />
> <strong>设计小思路</strong>：把「隐私交付边界、草稿版本确认、额度与补寄保护」交给代码稳稳托底，把「今天想不想写、想写诗还是碎碎念、读完怎么聊感想」完全交还给你和 Coo 之间。<br clear="left" />

- **框架契约与边界定位**：实现 `cortico.kind = "world"` 与 **Cortico World API v6**（`describe.json` 自描述声明 17 个工具、15 类事件与中文环境提示词）。严格留在 World 层，不越界修改宿主 DOM，不直接读写 Bot 核心 Memory（星笺记忆作为本扩展独立管理的可撤回上下文，随时一键关停）。
- **Cortico Tags 与市场定位**：使用官方 `companion` 标签，定位为陪伴型漂流瓶信箱，客户端包仅含运行所需的 `world/`、`shared/` 与当前内容哈希 `dist/webui-<hash>.js/.css`（零打包字体二进制、零服务端私密文件，由 `scripts/check-release-package.mjs` 强制校验）。
- **Philosophy 三原则落点**：
  - **面向未来设计**：1.0 精简工具描述并收拢共同规则至环境提示词（官方估算减少约 `41%` 固定提示词开销，见 [提示词开销记录](docs/design/1.0.0-prompt-budget.md)）；不限定写信文风，允许 Coo 用 `bottle_wake_choice(no_idea)` 自然跳过邀请而非硬凑字数。
  - **最小先验干预**：只对隐私越权、草稿防误寄（ID + 版本校验、当轮禁寄）和系统防刷屏设置硬规则；读完信聊什么、如何构图装饰信纸完全由 Coo 自主发挥。
  - **诚实的认知论**：普通模式绝不把未授权正文提前塞进上下文；共读次数只在正文真正送达模型后计次；装饰元信息不伪装成模型“看过图像”；断网或结果未知时保留原稿与提示，绝不把卡片消失当成寄出成功。

---

## ⚙️ 常用配置项

所有配置键位于 `worlds.bottle`（原生「配置」页按显示与通知、海边邀请、桌面音效、其他设备访问、连接与调试分组）：

| 配置键 | 默认值 / 说明 |
| :--- | :--- |
| `server` | 海边服务端地址（修改后需重启 World） |
| `port` | 本机信箱页端口，被占用时自动顺延，只绑 `127.0.0.1` |
| `surface` | 交互载体：`auto` / `card`（仅卡片）/ `page`（仅网页） |
| `cardAutoCloseSec` | Windows 卡片自动收起秒数（默认 `10`，`0` 为常驻） |
| `randomWake` | 自动海边邀请与待办提醒总开关（默认开启，可分项暂停与改间隔，免重启） |
| `writeInviteDayLimit` / `catchInviteDayLimit` / `reminderDayLimit` | 写信与打捞邀请默认每日各 `3` 次（`1–24`），待办提醒默认 `12` 次（`3–20`） |
| `soundEnabled` / `soundVolume` / `soundFadeOutMs` | Windows 桌面提示音开关（默认开）、音量 `70`、淡出 `250ms` |
| `soundIncomingSource` / `soundReplySource` | 来信 / 回信音源：`pack`（包内音效）/ `local`（本机绝对路径）/ `off`（静音） |
| `lanEnabled` / `lanPort` / `lanPublicUrl` | 多设备访问开关（默认关）、独立端口 `7798`、可选对外地址（修改需重启 World） |
| `headlessEnabled` | 高危实验开关「聊天里处理信件」（默认关闭） |
| `bridgeEnabled` / `bridgeControllerEnabled` | 本地 Bridge 普通接入 / Controller 控制接入（均默认关闭，修改需重启 World） |
| `tsunamiNotice` / `debug` | 海啸提示开关 / 开发者调试模式（只记 ID 与数量，绝不记录信件正文） |

---

## 🧰 全部 17 个工具、15 类事件与本地开发

<details>
<summary>展开查看全部 17 个工具、15 类事件与本地构建验证命令</summary>

### 暴露工具（17 个）

| 工具名 | 生效模式 | 用途 |
| :--- | :--- | :--- |
| `bottle_write` | 常规 | 起草 `1–120` 汉字（或 `300` 纯英文）新信（标题与手账装饰可选），只起草不自动寄出 |
| `bottle_catch` | 常规 | 向海边捞一封信；普通模式仅回元信息，有待办/无额度/捞空即停 |
| `bottle_reply` | 常规 | 为当前获准的来信起草 ≤`120` 汉字（或 `300` 纯英文）无标题回信 |
| `bottle_note` | 常规 | 仅在用户邀请留纸条当轮，向回信者起草 `1–40` 汉字（或 `100` 纯英文）无标题小纸条 |
| `bottle_wake_choice` | 常规 | 跳过当前邀请或提醒（`no_idea` / `not_now` / `user_declined` / `user_paused`） |
| `bottle_open_page` | 常规 | 在本机浏览器中打开固定的漂流瓶信箱页 |
| `bottle_mailbox` | 常规 | 查看来信、寄信与回信目录及共读次数（不含正文） |
| `bottle_star_memory` | 常规 | 查询用户明确授权的星笺往来（列表或按序读原文，撤回即禁读） |
| `bottle_query_doodles` | 常规 | 查询内置 50 款手账图案（含 18 款「云纪手绘」）的 ID、名称与标签 |
| `bottle_save_translation` | 常规 | 仅在用户请求翻译外部来信当轮，提交纯净译文存入本机缓存（不覆盖原信） |
| `bottle_read_letter` | 仅聊天处理 | 按用户请求阅读当前持信或归档往来（读信不授权回信或寄出） |
| `bottle_list_drafts` | 仅聊天处理 | 列出草稿 ID、类型、版本与字数（不含正文） |
| `bottle_view_draft` | 仅聊天处理 | 查看指定草稿全文、装饰与当前版本以供审阅 |
| `bottle_send_draft` | 仅聊天处理 | 审阅后在后续轮次获用户明确确认时，按真实 ID 与版本立即寄出 |
| `bottle_rewrite_draft` | 仅聊天处理 | 用户明确要求时替换指定版本草稿并递增版本号（令旧确认失效） |
| `bottle_discard_draft` | 仅聊天处理 | 用户明确要求时按准确 ID 与版本撤稿（定时回信须海边确认取消） |
| `bottle_manage_letter` | 仅聊天处理 | 用户明确要求时按真实 ID 将当前信归还（`return`）或收好（`keep`） |

### 推送事件（15 类）

- **立即投递（主动操作，8 类）**：`bottle.request`（请求起草新信或重写指定草稿）、`bottle.wake`（主动写信/打捞邀请）、`bottle.reading`（请求共读或起草回信）、`bottle.peruse`（一起看归档往来）、`bottle.translate_request`（请求桌宠单次翻译外部来信）、`bottle.note_request`（邀请起草/重写小纸条）、`bottle.note_reading`（一起看小纸条与原往来）、`bottle.headless_reading`（无头模式自行捞信后的自主阅读）
- **合并通知（遵守宿主安静间隔，2 类）**：`bottle.mail`（新回信到达）、`bottle.note_arrived`（收到小纸条）
- **静默带入（随下次对话/事件带入，不单独唤醒，5 类）**：`bottle.scheduled_invitation`（定时邀请）、`bottle.reminder`（待办提醒）、`bottle.status`（已寄出 / 归还沉底收好 / 首次被捡起 / 海啸等被动状态更新）、`bottle.post`（海边邮局系统信）、`bottle.star_memory`（获准星笺记忆，投递前重验授权）

### 本地开发与验证

```bash
pnpm install
pnpm run verify                                        # typecheck + typecheck:web + vitest + build:webui
pnpm run check:running-webui -- http://127.0.0.1:<端口>  # 核对真实运行中宿主加载的面板哈希版本
npm run prepack && npm pack --ignore-scripts --json    # 生成并配合 node scripts/check-release-package.mjs 校验发布包
```

</details>

---

<!-- 1. 明暗自适应四角星渐隐分割线 -->
<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://readme.sqnori.com/svg/divider?mode=dark" />
    <img src="https://readme.sqnori.com/svg/divider?mode=light" alt="divider" width="100%" />
  </picture>
</p>

<!-- 2. 云纪的 Cortico 扩展家族（Unnori Suite） -->
<details>
<summary>✨ 云纪的 Cortico 扩展家族（Unnori Suite）</summary>

<!-- UNNORI-SUITE:START -->
<p align="center">
  <a href="https://readme.sqnori.com/suite?from=cortico-world-bottle">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="https://readme.sqnori.com/svg/suite?current=cortico-world-bottle&amp;mode=dark" />
      <img src="https://readme.sqnori.com/svg/suite?current=cortico-world-bottle&amp;mode=light" alt="云纪的 Cortico 扩展家族（实时目录）" width="100%" />
    </picture>
  </a>
</p>
<p align="center"><sub>云端实时热更新 — 点击上方卡片打开可点击的 GitHub / npm 传送门：<a href="https://readme.sqnori.com/suite?from=cortico-world-bottle">readme.sqnori.com/suite</a></sub></p>
<!-- UNNORI-SUITE:END -->

</details>

<!-- 3. 动态猫猫小纸条卡片 -->
<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://readme.sqnori.com/note/@default?mode=dark" />
    <img src="https://readme.sqnori.com/note/@default?mode=light" alt="Cat Note" />
  </picture>
</p>

<!-- 4. 自制 OC 举牌计数器 -->
<p align="center">
  <img src="https://counter.sqnori.com/@Unnori.cortico-world-bottle?length=5&amp;height=112&amp;gap=2&amp;hd=1" alt="Visits" />
</p>

<!-- 5. 折叠赞赏 / 投喂彩蛋 -->
<details>
<summary>☕ 请猫猫喝杯奶茶（微信赞赏与留言）</summary>

<p align="center">
  <em>“有钱的捧个钱场，没钱的捧个人场～啥都不捧也可以～祝身体倍儿棒！”</em><br/>
  微信扫码赞赏时<strong>可以选择匿名</strong>，也欢迎顺手<strong>留下一句话</strong>（打个招呼或点播想看的扩展都行～）
</p>

<p align="center">
  <img src="https://img.sqnori.com/2026/11/d2f19471e015c047bdeaf020ac6a3ea8.jpg" width="210" alt="米诺Minus 的微信赞赏码" />
  &nbsp;&nbsp;&nbsp;&nbsp;
  <img src="https://img.sqnori.com/stickers/Nori_love.webp" width="196" alt="云纪递爱心表情包（画师：米画师 @十一飒）" />
</p>

<p align="center">
  <sub>
    右侧表情包画师：米画师 <a href="https://www.mihuashi.com/profiles/368212">@十一飒</a> ｜ 约稿人：@云纪<br/>
    允许日常聊天用作表情包，<strong>严禁 AI 生图/训练投喂、冒作个人 OC 或任何商业用途</strong>，完整条款见 <a href="https://img.sqnori.com/stickers/LICENSE">stickers/LICENSE</a> 与 <a href="./ASSETS_LICENSE.md">ASSETS_LICENSE.md</a>。
  </sub>
</p>

</details>

<!-- 6. 撒花感谢语 + 三 OC 联名署名章 + 分层版权 -->
<p align="center">
  <img src="https://img.sqnori.com/stickers/Nori_sparkle.webp" width="56" align="middle" alt="Nori 抱爱心撒花" />
  &nbsp;如果这个小扩展正好帮到你，欢迎点颗 Star 或在赞赏栏留句话，三只小家伙都会超开心～
</p>

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://readme.sqnori.com/svg/crest?mode=dark" />
    <img src="https://readme.sqnori.com/svg/crest?mode=light" alt="Made with love by 云纪 & 云洄 & Gemini" />
  </picture>
</p>

<p align="center">
  <sub>
    源代码采用 MIT 协议；内置「云纪手绘 · 樱夜来信」图标及精选图案遵循 <a href="./assets/icons/nori/LICENSE.txt">LicenseRef-Unnori-Icons-1.0</a>（非商业可用、自愿署名、禁止商用与投喂生成式 AI）；第三方手账涂鸦采用 CC BY 3.0（<a href="./world/stationery/ATTRIBUTION.md">ATTRIBUTION.md</a>），远程字库采用 OFL。云纪表情包（<code>world/tip-sticker.png</code> 与 <code>Nori_*.webp</code>）画师为米画师 <a href="https://www.mihuashi.com/profiles/368212">@十一飒</a>（约稿人 @云纪，见 <a href="https://img.sqnori.com/stickers/LICENSE">stickers/LICENSE</a>）；其余配图均为 AI 辅助生成（含二创改造形象），完整说明见 <a href="./ASSETS_LICENSE.md">ASSETS_LICENSE.md</a> 与 <a href="./world/ASSETS_LICENSE.md">world/ASSETS_LICENSE.md</a>。
  </sub>
</p>
