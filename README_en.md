<p align="center">
  <img src="https://readme.sqnori.com/hero/bottle.webp" width="176" alt="Message in a Bottle cortico-world-bottle" />
</p>

<h1 align="center">Message in a Bottle · cortico-world-bottle</h1>

<p align="center">
  A <strong>seaside bottle-letter and short-note World extension</strong> for Cortico / Coopanion: share an anonymous mailbox with Coo—write your own personal letters or invite Coo to draft letters (≤120 CJK / ≤300 ASCII chars) and follow-up notes (≤40 CJK / ≤100 ASCII chars), while <strong>you always decide whether to send</strong>. Personal letters and replies are isolated and authorized separately, backed by a local SQLite mailbox, encrypted personal backup, Windows cards, LAN mobile access, bilingual UI & multi-channel translation, 50 stationery doodles, and 9 remote OFL handwriting fonts.
</p>

<p align="center">
  <a href="./README.md">简体中文</a> ｜ English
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

> **Cortico Layer & Tags**: `kind = "world"` · `api = 6` · Tags: `companion` (listed on the public extension market)
>
> **Detailed Guides (ZH)**: [User Guide](docs/USER_GUIDE.md) | [Backup & Migration](docs/DATA_BACKUP.md) | [Event Delivery](docs/EVENT_DELIVERY.md) | [Bridge Guide](docs/BRIDGE_GUIDE.md) | [Bridge API](docs/BRIDGE_API.md) | [Coding Agent Guide](docs/BRIDGE_AGENT.md) | [Changelog](CHANGELOG.md)

---

## ✨ What It Does

- **Freeform drafting & personal letters side by side**: Coo drafts letters up to `120` CJK characters (or `300` ASCII characters, with optional title and up to `8` stationery doodles), while you can also write your own letters in the dedicated **My Personal Letters** drawer with explicit preview and send confirmation. Companion drafts, reply drafts, and personal drafts stay in three separate slots; ordinary drafts also support shelving and resuming.
- **Quiet bottle catching & per-item reading consent**: Coo can fish for bottles when idle, or you can catch quietly yourself (even with zero reply quota, you can still read, star, or return a letter). Standard catch receipts contain **zero body text**; personal letters and their replies stay isolated from ordinary lists, cards, and backups, and can be shared with Coo per item for one-turn reading, note drafting, or revocable starred memory.
- **Tsunami protection, free exact reposts & reply landing ACK**: Paired with a `1.1.0+` seaside server, held letters remain replyable from your local copy after a server restart; newly tsunami-lost unanswered letters can be reposted verbatim for free using local Ed25519 original receipts while preserving verified drift time and crack count; replies notify only after durable local save with family-level landing ACK.
- **Follow-up notes, Starbox & encrypted personal backup**: Invite Coo to write a `≤40` CJK (`≤100` ASCII) note after receiving a reply, tuck favorites into your Starbox, and export/import ordinary categories locally with on-device search (see [DATA_BACKUP.md](docs/DATA_BACKUP.md)). Personal correspondence exports separately via password-encrypted local backup (restoring content only, never granting model permissions).
- **Bilingual UI, multi-channel translation & customizable themes**: Ships with Simplified Chinese, English, external language packs, and `6` light/dark palettes including **Unnori Atelier**. Switch letters between original, translation, and side-by-side view across companion, browser on-device, host background cognition, or opt-in custom endpoint channels (strictly no automatic cross-channel fallback; private replies require per-item channel consent). Paired LAN mobile viewing requires per-device host approval before accessing personal letters.

---

## 🚀 Setup & Upgrade Notes

1. **Runtime requirement**: **Node.js `>= 22.13.0`** (required for built-in SQLite storage and backup workers).
2. **Install**: Install **`cortico-world-bottle`** from Coopanion's **World extensions → Extension market** (or from a local folder), enable it, then click **Open Mailbox** in the World's **Mailbox** tab—or ask Coo to open the mailbox.
3. **Full restart after updating**: Coopanion caches extension WebUI assets aggressively by filename; this package emits content-hashed `dist/webui-<hash>.js/.css` bundles. After upgrading, **fully quit Coopanion from the tray and relaunch** before opening the Mailbox tab (see [webui-loading.md](docs/design/webui-loading.md)).
4. **Custom prompt overrides**: If your deployment overrides `prompts/worlds/bottle/ENV_PROMPT.md`, manually merge the `1.0.0` prompt updates (plain `partner` phrasing and free-expression rules)—your custom prompt is never overwritten automatically.

> <img src="https://img.sqnori.com/stickers/Nori_plead.webp" width="58" align="left" alt="Nori pleading reminder" />
> <strong>Quick reminder</strong>: Upgrading from `0.9.x` automatically backs up and verifies old local files before migrating into SQLite—please keep that backup safe. If you enable LAN mobile viewing, treat the pairing QR code like a private house key and never share it!<br clear="left" />

---

## 📖 Mailbox Experience, Pacing & Multi-Device Viewing

### 1. Desktop Cards & Local Stationery Mailbox
- **Windows native cards**: Separate cards for drafts, incoming letters, replies, and arrival notices; auto-collapse after `10s` by default (pauses once clicked; set `0` to stay open). Draft cards offer **Full Preview** to inspect full layout in the browser.
- **Local mailbox (`127.0.0.1`)**: Organized into Incoming Letters, Seaside Post, Received Replies, and Sent Letters with date filtering, delivery status tags, and co-reading counters (`Unread` / `Read N times`).
- **Scheduled reply window**: Web/card replies confirmed with a `0.9.0+` server start a 2-hour auto-send countdown with up to 24 hours of offline retry protection; expired unsent drafts always remain archived under the original letter instead of vanishing.

### 2. Gentle Sync & Quiet Notifications
> <img src="https://img.sqnori.com/stickers/Nori_peek.webp" width="58" align="left" alt="Nori peeking" />
> <strong>Unintrusive seaside rhythm</strong>: Syncs with the server every <code>10</code> minutes by default (<code>1–60</code> min configurable) without extra network hits when refreshing locally. Scheduled invitations, reminders, and passive delivery statuses ride along on your next conversation turn instead of waking your desktop pet unexpectedly.<br clear="left" />

- Manual write/catch invitations, co-reading, replies, and rewrites still deliver immediately; incoming replies and notes batch cleanly under the host's quiet interval. See [EVENT_DELIVERY.md](docs/EVENT_DELIVERY.md).

### 3. Themes, Fonts, Stationery Doodles & Audio
- **Themes & typography**: `Unnori Atelier`, `Ocean`, `Warm Paper`, `Epistle`, `Host palette` (one-way 14-token CSS snapshot from the extension panel), and custom accent colors—all with Light / Dark / System modes plus a floating `Aa` (`18–40px`) font-size adjuster.
- **Backgrounds & fonts**: Ships with a 40% opacity seaside default backdrop and accepts local backgrounds up to `8 MB` (never uploaded). Nine audited **OFL** handwriting WOFF2 fonts stream on demand from R2 (`fontsforletters.sqnori.com`) so npm packages stay lean; optional local custom fonts up to `32 MB` are also supported ([world/fonts/README.md](world/fonts/README.md)).
- **Stationery doodles**: `50` built-in doodles (including `29` **CC BY 3.0** SVG Doodles and `18` curated **Unnori Hand-Drawn** illustrations—see [world/stationery/ATTRIBUTION.md](world/stationery/ATTRIBUTION.md)), supporting up to `8` positioned/rotated/colored ornaments per letter plus safe Coo-authored SVG doodles.
- **Sounds**: Separate incoming (`world/sounds/incoming/`), reply (`world/sounds/reply/`), and shared root sounds, with independent browser-side audio settings stored in IndexedDB on paired mobile devices ([world/sounds/README.md](world/sounds/README.md)).

### 4. Mobile & Multi-Device Access (Optional, Disabled by Default)
Enable **Allow other devices** in the Mailbox tab and restart the World to open an isolated listener on `0.0.0.0:7798`. Scan the locally generated QR code to issue a 1-year pairing cookie (revocable anytime via **Reset Pairing**).
- Supports LAN NIC addresses, custom public URLs, and dedicated-domain HTTPS root reverse proxies (preserving `Host` and `Origin`; subpath mounts are unsupported).
- The pairing secret lives in deployment secret `BOTTLE_LAN_PAIRING_TOKEN` and never leaks into configs, logs, or prompts. Plain HTTP warns clearly about cleartext transmission.

---

## 🛡️ Privacy, Chat-Handled Letters & Local Bridge

### Core Privacy Guarantees
- **Explicit body consent**: Standard catching reveals only alias, title, and remaining quota; co-reading never authorizes replying; sending a draft requires exact draft ID and version confirmation.
- **Plain local ledger**: All letters, notes, drafts, backgrounds, and personal fonts stay on your own machine—inspectable, selectively exportable, and erasable at any time.
- **Seaside limits**: Daily send/catch/reply quotas apply; held letters expire back to sea if unaddressed; bottles returned too many times crack and sink.

### High-Risk Experimental Mode: Handle Letters in Chat (Headless Mode)
> [!WARNING]
> **Disabled by default** (`worlds.bottle.headlessEnabled = false`). When enabled, Coo can read letters and manage drafts directly from chat instructions. The extension cannot cryptographically verify who typed a chat message—group chats, misunderstandings, or prompt injection could expose or send private letters, and disabling the flag cannot undo already-sent content.

Guardrails still enforced when enabled:
- Self-caught letters, system post, replies, and notes are read autonomously with **impressions shared first** (full quotes only if you ask, unless verbatim quoting is explicitly turned on); letters caught by you or Bridge are never auto-exposed;
- Background arrival turns are read-only; catching turns cannot send drafts; `bottle_send_draft` requires verified draft ID + current version and explicit confirmation in a subsequent turn (rewrites invalidate prior approvals).

### Local Bridge & Self-Hosted Server
- **Local Bridge (disabled by default)**: `bridgeEnabled` allows trusted local programs to inspect metadata, stage reviewable drafts, or catch using deployment secret `BOTTLE_BRIDGE_TOKEN`; `bridgeControllerEnabled` adds a separate Controller token for co-reading, reply drafting, and version-pinned sending. See [BRIDGE_GUIDE.md](docs/BRIDGE_GUIDE.md) and [BRIDGE_API.md](docs/BRIDGE_API.md).
- **Self-host the seaside server**: Complete server code, tide formulas, and operations guide live in [bottle-server-for-cortico-world](https://github.com/Unnori/bottle-server-for-cortico-world).

---

## 🧩 Cortico Contract, Tags & Philosophy Alignment

> <img src="https://img.sqnori.com/stickers/Nori_idea.webp" width="58" align="left" alt="Nori lightbulb idea" />
> <strong>Design philosophy</strong>: Let code strictly guard privacy boundaries, draft version integrity, and offline retry safety—while leaving whether to write, what mood to express, and how to talk about a letter completely to you and Coo.<br clear="left" />

- **Contract & Layering**: Implements `cortico.kind = "world"` under **Cortico World API v6**, with `describe.json` declaring all `17` tools, `15` events, and environment prompt rules. Stays strictly within the World layer—no host DOM tampering, no direct Bot Memory writes (Starbox memory is extension-scoped and independently revocable).
- **Tags & Lean Packaging**: Tagged `companion` for the public marketplace. Tarball contents are audited by `scripts/check-release-package.mjs` to ship only runtime client code, hashed WebUI assets, audio, and remote font metadata (`0` bundled font binaries, `0` server secrets or dev files).
- **Philosophy Alignment**:
  - **Design for the future**: `1.0.0` consolidated shared rules into the environment prompt (~`41%` lower fixed prompt overhead—see [1.0.0-prompt-budget.md](docs/design/1.0.0-prompt-budget.md)); Coo may freely decline an invitation with `bottle_wake_choice(no_idea)` instead of forcing hollow prose.
  - **Minimal prior intervention**: Hard checks apply strictly to consent, version-pinned sending, and quiet pacing; letter style, doodle art direction, and conversation reactions remain entirely open.
  - **Honest epistemology**: Unread letters are never leaked early; co-reading counts increment only after confirmed delivery to the model; doodle metadata is never disguised as visual inspection; failed/uncertain sends preserve drafts instead of faking success.

---

## ⚙️ Key Configuration Options

All options live under `worlds.bottle`:

| Key | Default / Purpose |
| :--- | :--- |
| `server` | Seaside server URL (restart World after changing) |
| `port` | Local mailbox port (auto-increments if busy; bound strictly to `127.0.0.1`) |
| `surface` | UI surface: `auto` / `card` / `page` |
| `cardAutoCloseSec` | Windows card auto-close seconds (`10` default; `0` stays open) |
| `randomWake` | Master toggle for scheduled invitations & pending reminders (live-configurable) |
| `writeInviteDayLimit` / `catchInviteDayLimit` / `reminderDayLimit` | Daily caps (`3` / `3` / `12` default) |
| `soundEnabled` / `soundVolume` / `soundFadeOutMs` | Desktop notification sound toggle, volume (`70`), fade-out (`250ms`) |
| `soundIncomingSource` / `soundReplySource` | Audio source: `pack`, `local`, or `off` |
| `lanEnabled` / `lanPort` / `lanPublicUrl` | Multi-device listener (`false` default, port `7798`, optional public URL; restart required) |
| `headlessEnabled` | High-risk chat-handled letters mode (`false` default) |
| `bridgeEnabled` / `bridgeControllerEnabled` | Local Bridge & Controller API toggles (`false` default; restart required) |
| `tsunamiNotice` / `debug` | Tsunami notice toggle / debug logging (IDs & counts only, never letter bodies) |

---

## 🧰 All 17 Tools, 15 Events & Local Verification

<details>
<summary>Expand for all 17 tools, 15 events, and verification commands</summary>

### Tools (17)

- **Core (10)**: `bottle_write`, `bottle_catch`, `bottle_reply`, `bottle_note`, `bottle_wake_choice`, `bottle_open_page`, `bottle_mailbox`, `bottle_star_memory`, `bottle_query_doodles`, `bottle_save_translation`
- **Chat-Handled / Headless Only (7, gated by `headlessEnabled`)**: `bottle_read_letter`, `bottle_list_drafts`, `bottle_view_draft`, `bottle_send_draft`, `bottle_rewrite_draft`, `bottle_discard_draft`, `bottle_manage_letter`

### Events (15)

- **Immediate (8)**: `bottle.request` (new letter or draft rewrite), `bottle.wake`, `bottle.reading`, `bottle.peruse`, `bottle.translate_request`, `bottle.note_request`, `bottle.note_reading`, `bottle.headless_reading`
- **Batched under host quiet window (2)**: `bottle.mail`, `bottle.note_arrived`
- **Passive ride-along (no standalone wake, 5)**: `bottle.scheduled_invitation`, `bottle.reminder`, `bottle.status` (sent / dismissed / picked / tsunami), `bottle.post`, `bottle.star_memory`

### Local Development & Verification

```bash
pnpm install
pnpm run verify                                        # typecheck + typecheck:web + vitest + build:webui
pnpm run check:running-webui -- http://127.0.0.1:<port> # verify running host matches current WebUI hash
npm run prepack && npm pack --ignore-scripts --json    # verify archive with node scripts/check-release-package.mjs
```

</details>

---

<!-- 1. Adaptive Star Divider -->
<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://readme.sqnori.com/svg/divider?mode=dark" />
    <img src="https://readme.sqnori.com/svg/divider?mode=light" alt="divider" width="100%" />
  </picture>
</p>

<!-- 2. Unnori Cortico Extension Suite -->
<details>
<summary>✨ Unnori's Cortico Extension Suite</summary>

<!-- UNNORI-SUITE-EN:START -->
<p align="center">
  <a href="https://readme.sqnori.com/suite?lang=en&amp;from=cortico-world-bottle">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="https://readme.sqnori.com/svg/suite?current=cortico-world-bottle&amp;mode=dark&amp;lang=en" />
      <img src="https://readme.sqnori.com/svg/suite?current=cortico-world-bottle&amp;mode=light&amp;lang=en" alt="Unnori's Cortico Extension Suite (Live Directory)" width="100%" />
    </picture>
  </a>
</p>
<p align="center"><sub>Live cloud directory — click the card above to open clickable GitHub &amp; npm links at <a href="https://readme.sqnori.com/suite?lang=en&amp;from=cortico-world-bottle">readme.sqnori.com/suite</a>.</sub></p>
<!-- UNNORI-SUITE-EN:END -->

</details>

<!-- 3. Dynamic Cat Note Card -->
<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://readme.sqnori.com/note/@default?mode=dark&amp;lang=en" />
    <img src="https://readme.sqnori.com/note/@default?mode=light&amp;lang=en" alt="Cat Note" />
  </picture>
</p>

<!-- 4. Custom OC Visitor Counter -->
<p align="center">
  <img src="https://counter.sqnori.com/@Unnori.cortico-world-bottle?length=5&amp;height=112&amp;gap=2&amp;hd=1" alt="Visits" />
</p>

<!-- 5. Collapsible WeChat Tip & Message -->
<details>
<summary>☕ Buy the Studio a Milk Tea (WeChat Tip &amp; Message)</summary>

<p align="center">
  <em>“Pitch in if you feel like it, cheer us on if you don't — or just take care and stay healthy!”</em><br/>
  WeChat tipping supports both <strong>anonymous tips</strong> and <strong>optional messages</strong> — feel free to say hi!
</p>

<p align="center">
  <img src="https://img.sqnori.com/2026/11/d2f19471e015c047bdeaf020ac6a3ea8.jpg" width="210" alt="Minus WeChat Tip QR Code" />
  &nbsp;&nbsp;&nbsp;&nbsp;
  <img src="https://img.sqnori.com/stickers/Nori_love.webp" width="196" alt="Nori Heart Sticker (Artist: MihuaShi @十一飒)" />
</p>

<p align="center">
  <sub>
    Sticker artist: MihuaShi <a href="https://www.mihuashi.com/profiles/368212">@十一飒</a> | Commissioner: @云纪<br/>
    Personal casual chat sticker use is allowed; <strong>no AI training/img2img/feeding, claiming as your own OC, or commercial use</strong>. See <a href="https://img.sqnori.com/stickers/LICENSE">stickers/LICENSE</a> &amp; <a href="./ASSETS_LICENSE.md">ASSETS_LICENSE.md</a>.
  </sub>
</p>

</details>

<!-- 6. Sparkle Thank-You + Studio Crest + Layered Copyright -->
<p align="center">
  <img src="https://img.sqnori.com/stickers/Nori_sparkle.webp" width="56" align="middle" alt="Nori sparkling heart" />
  &nbsp;If this extension brings a smile to your setup, feel free to drop a Star or leave a message!
</p>

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://readme.sqnori.com/svg/crest?mode=dark&amp;lang=en" />
    <img src="https://readme.sqnori.com/svg/crest?mode=light&amp;lang=en" alt="Made with love by Nori, Yuni &amp; Gemini" />
  </picture>
</p>

<p align="center">
  <sub>
    Source code: MIT License; bundled Sakura Night Letters icons &amp; curated stationery: <a href="./assets/icons/nori/LICENSE.txt">LicenseRef-Unnori-Icons-1.0</a> (non-commercial, optional credit, no commercial use or generative AI input); third-party SVG Doodles: CC BY 3.0 (<a href="./world/stationery/ATTRIBUTION.md">ATTRIBUTION.md</a>); remote fonts: OFL. Nori stickers (<code>world/tip-sticker.png</code> &amp; <code>Nori_*.webp</code>) copyright MihuaShi <a href="https://www.mihuashi.com/profiles/368212">@十一飒</a> (commissioned by @云纪; <a href="https://img.sqnori.com/stickers/LICENSE">stickers/LICENSE</a>). All other decorative images are AI-generated (including fan-art adaptations); see <a href="./ASSETS_LICENSE.md">ASSETS_LICENSE.md</a> &amp; <a href="./world/ASSETS_LICENSE.md">world/ASSETS_LICENSE.md</a>.
  </sub>
</p>
