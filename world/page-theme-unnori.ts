import { paletteDeclarations } from './appearance.ts';

/**
 * Unnori Atelier（「云纪手账 · 樱夜来信」）个人设计主题。
 *
 * 视觉语言对齐 Unnori 现代轻融合体系（Unnori-Moments-Preview、unnori-tokens.css、webui-light-blend.md）：
 * - 通透雾樱玻璃：卡片与信册采用半透明柔雾磨砂（backdrop-filter + oklab 柔混），让海景与云层轻盈透出；
 * - 柔和轻色阶主操作：以樱粉轻雾与海沫冰青的柔和卡片替代厚重深色实心色块，高对比深色字 + 独立点缀图标徽章；
 * - 克制层次：细樱岚渐变顶光替代杂色斑马条、珍珠白分段胶囊、五色语义索引文件夹、樱粉×薄荷小纸条、
 *   独立告警绯红状态，并完整覆盖 1.1.0 家长亲笔书桌、潮汐公告与译文对照条。
 */
export const unnoriThemeStyles = `
  /* 主题选择器中的云纪手账旗舰跨栏色卡（任意主题下均可见） */
  .swatch-unnori {
    background:linear-gradient(135deg,#fff8fb 0 32%,#fce2ef 32.5% 50%,#d9669a 50.5% 65%,#7a6bc7 65.5% 82%,#3ea3b0 82.5% 100%);
  }
  #bottle-mailbox .theme-options #theme-unnori {
    grid-column:1 / -1;
    display:grid;
    grid-template-columns:86px minmax(0,1fr);
    align-items:center;
    gap:12px;
    padding:9px 32px 9px 9px;
  }
  #bottle-mailbox .theme-options #theme-unnori .theme-swatch {
    width:86px;
    height:44px;
    border-radius:7px;
  }

  /* ── 白昼：樱昼手账（Airy Frosted Sakura Light） ─────────────────────── */
  :root[data-theme="unnori"] {
    ${paletteDeclarations('unnori', 'light')}

    --edge:#e3d4e8;
    --focus:#ab376e;
    --tint:#faf0f6;
    --active:#f6e7f1;
    --active-line:#e6c4d8;
    --sea-soft:#e1f4f6;
    --on-sea:#ffffff;
    --wash-a:#f7c5de38;
    --wash-b:#cbc3fa24;

    --info-bg:#e1f4f6;
    --info-text:#0e4f58;
    --danger-bg:#fde8ed;
    --ok:#1b6b45;
    --backdrop:#291a2e4a;
    --shadow:0 2px 8px #31162a08,0 14px 36px -6px #31162a0e;
    --rule:1px solid color-mix(in oklab,var(--line) 82%,transparent);
    --rule-dash:1px dashed color-mix(in oklab,#e3d3e5 85%,transparent);

    /* Unnori 五色低饱和语义板 + 独立告警色 */
    --un-lav-fill:#efeafd; --un-lav-text:#43357a; --un-lav-dot:#6c5bc4; --un-lav-line:#d9d0f6;
    --un-sak-fill:#fce9f3; --un-sak-text:#6c2246; --un-sak-dot:#b53e76; --un-sak-line:#f0c9dd;
    --un-mnt-fill:#dff5eb; --un-mnt-text:#1b563a; --un-mnt-dot:#2f9968; --un-mnt-line:#bce4d1;
    --un-sky-fill:#dff3f7; --un-sky-text:#104b57; --un-sky-dot:#127d8a; --un-sky-line:#bae0e8;
    --un-amb-fill:#fdf1d4; --un-amb-text:#6a460b; --un-amb-dot:#cf8f1c; --un-amb-line:#eed7a1;
    --un-err-fill:#fde8ed; --un-err-text:#8d1f35; --un-err-dot:#c8334e; --un-err-line:#f2c1cb;
    --un-slt-fill:#f0ecf4; --un-slt-text:#4c445e; --un-slt-dot:#867c99; --un-slt-line:#ddd5e6;

    /* 通透雾樱玻璃表面与柔和纸影 */
    --un-surface:color-mix(in oklab,var(--card) 84%,transparent);
    --un-surface-strong:color-mix(in oklab,var(--card) 92%,transparent);
    --un-surface-border:color-mix(in oklab,var(--un-sak-line) 68%,#ffffffb8);
    --un-elev-sm:0 1px 3px #31162a08,0 4px 12px -2px #31162a08;
    --un-elev-md:0 2px 8px #31162a0a,0 14px 34px -10px #31162a12;
    --un-elev-lg:0 6px 18px #31162a0e,0 24px 58px -14px #31162a1c;
    --un-glass:color-mix(in oklab,var(--card) 88%,transparent);
    --un-tape:linear-gradient(90deg,transparent 2%,color-mix(in oklab,#d9669a 54%,transparent) 24%,color-mix(in oklab,#7b6cd4 46%,transparent) 54%,color-mix(in oklab,#2a9aa6 48%,transparent) 80%,transparent 98%);

    /* 柔和轻色阶双主操作卡片 */
    --un-write-bg:linear-gradient(135deg,color-mix(in oklab,#fce9f3 92%,#ffffff),color-mix(in oklab,#f2ecfe 66%,#ffffff));
    --un-write-bg-hover:linear-gradient(135deg,color-mix(in oklab,#fae0ee 94%,#ffffff),color-mix(in oklab,#ece4fd 72%,#ffffff));
    --un-write-border:color-mix(in oklab,var(--un-sak-dot) 24%,var(--un-sak-line));
    --un-write-icon-bg:color-mix(in oklab,var(--un-sak-dot) 12%,#ffffff);
    --un-catch-bg:linear-gradient(135deg,color-mix(in oklab,#dff3f7 92%,#ffffff),color-mix(in oklab,#e3f6ee 64%,#ffffff));
    --un-catch-bg-hover:linear-gradient(135deg,color-mix(in oklab,#d4edf3 94%,#ffffff),color-mix(in oklab,#d8f2e7 72%,#ffffff));
    --un-catch-border:color-mix(in oklab,var(--un-sky-dot) 24%,var(--un-sky-line));
    --un-catch-icon-bg:color-mix(in oklab,var(--un-sky-dot) 12%,#ffffff);

    /* 小纸条：云纪樱粉宣纸 + 薄荷和纸胶带 */
    --slip-stock:linear-gradient(178deg,#fff9fc 0%,#fdeef6 100%);
    --slip-ink:#422339;
    --slip-muted:#7d4e6e;
    --slip-border:#f1c8dd;
    --slip-fold-color:#f5cfe2;
    --slip-fold-back:#dfa5c4;
    --slip-tape:#93dbb39e;
  }

  /* ── 星夜：樱夜来信（Airy Frosted Sakura Dark） ──────────────────────── */
  :root[data-theme="unnori"][data-appearance="dark"] {
    ${paletteDeclarations('unnori', 'dark')}
    color-scheme:dark;

    --edge:#504864;
    --focus:#f5a9cb;
    --tint:#282334;
    --active:#332b42;
    --active-line:#6e5178;
    --sea-soft:#19353c;
    --on-sea:#0f262c;
    --wash-a:#f5a9cb14;
    --wash-b:#b3bdfa12;

    --info-bg:#19353c;
    --info-text:#c1f0f2;
    --danger-bg:#472230;
    --ok:#8de0af;
    --backdrop:#0b0912a8;
    --shadow:0 3px 10px #06040e34,0 18px 46px #06040e46;
    --rule:1px solid color-mix(in oklab,var(--line) 86%,transparent);
    --rule-dash:1px dashed #473f5c;

    --un-lav-fill:#2d2952; --un-lav-text:#f3f1ff; --un-lav-dot:#b3bdfa; --un-lav-line:#554e96;
    --un-sak-fill:#452338; --un-sak-text:#fff1f7; --un-sak-dot:#f5a9cb; --un-sak-line:#7d4264;
    --un-mnt-fill:#1b3e2f; --un-mnt-text:#edfff4; --un-mnt-dot:#8de0af; --un-mnt-line:#316e52;
    --un-sky-fill:#183a44; --un-sky-text:#ebfbff; --un-sky-dot:#7cd8d6; --un-sky-line:#2f6c7a;
    --un-amb-fill:#453316; --un-amb-text:#fff7e6; --un-amb-dot:#f5cf7a; --un-amb-line:#825f24;
    --un-err-fill:#4d202d; --un-err-text:#ffedf1; --un-err-dot:#ff8c9a; --un-err-line:#8f3c50;
    --un-slt-fill:#2c283b; --un-slt-text:#ece9f5; --un-slt-dot:#b2abc4; --un-slt-line:#4b4561;

    --un-surface:color-mix(in oklab,var(--card) 82%,transparent);
    --un-surface-strong:color-mix(in oklab,var(--card) 92%,transparent);
    --un-surface-border:color-mix(in oklab,var(--un-sak-line) 56%,#ffffff1a);
    --un-elev-sm:0 2px 6px #05040c2c,0 6px 18px #05040c22;
    --un-elev-md:0 4px 12px #05040c36,0 16px 38px -10px #05040c48;
    --un-elev-lg:0 8px 24px #05040c42,0 26px 64px -12px #05040c62;
    --un-glass:color-mix(in oklab,var(--card) 86%,transparent);
    --un-tape:linear-gradient(90deg,transparent 2%,color-mix(in oklab,#f5a9cb 62%,transparent) 24%,color-mix(in oklab,#b3bdfa 56%,transparent) 54%,color-mix(in oklab,#7cd8d6 56%,transparent) 80%,transparent 98%);

    --un-write-bg:linear-gradient(135deg,color-mix(in oklab,#452338 86%,#221f2d),color-mix(in oklab,#2f2952 68%,#221f2d));
    --un-write-bg-hover:linear-gradient(135deg,color-mix(in oklab,#522943 90%,#221f2d),color-mix(in oklab,#383161 74%,#221f2d));
    --un-write-border:color-mix(in oklab,var(--un-sak-dot) 30%,var(--un-sak-line));
    --un-write-icon-bg:color-mix(in oklab,var(--un-sak-dot) 16%,#1a1722);
    --un-catch-bg:linear-gradient(135deg,color-mix(in oklab,#183a44 86%,#221f2d),color-mix(in oklab,#1b3e33 68%,#221f2d));
    --un-catch-bg-hover:linear-gradient(135deg,color-mix(in oklab,#1e4752 90%,#221f2d),color-mix(in oklab,#204a3d 74%,#221f2d));
    --un-catch-border:color-mix(in oklab,var(--un-sky-dot) 30%,var(--un-sky-line));
    --un-catch-icon-bg:color-mix(in oklab,var(--un-sky-dot) 16%,#1a1722);

    --slip-stock:linear-gradient(178deg,#2a1e2e 0%,#221727 100%);
    --slip-ink:#f6e9f2;
    --slip-muted:#cba6c0;
    --slip-border:#613954;
    --slip-fold-color:#4b2942;
    --slip-fold-back:#7c486c;
    --slip-tape:#68c4957a;
  }

  /* 星标琉璃黄金 */
  :root[data-theme="unnori"] #bottle-mailbox { --star-gold:#c78b0c; }
  :root[data-theme="unnori"][data-appearance="dark"] #bottle-mailbox { --star-gold:#f5cf52; }

  /* 1. 柔和樱岚微晕、细光顶栏与磨砂弹层 */
  :root[data-theme="unnori"] body#bottle-mailbox {
    background:
      radial-gradient(ellipse 52% 38% at 90% 2%, var(--wash-a), transparent 66%),
      radial-gradient(ellipse 46% 42% at 6% 32%, var(--wash-b), transparent 68%),
      var(--paper);
  }
  :root[data-theme="unnori"] .masthead::after {
    height:1px;
    background:linear-gradient(90deg, color-mix(in oklab, var(--un-sak-dot) 55%, transparent) 0%, color-mix(in oklab, var(--un-lav-dot) 45%, transparent) 48%, color-mix(in oklab, var(--un-sky-dot) 42%, transparent) 84%, transparent 100%);
  }
  :root[data-theme="unnori"] .theme-dot {
    background:linear-gradient(135deg, var(--un-sak-dot), var(--un-lav-dot) 58%, var(--un-sky-dot));
  }
  :root[data-theme="unnori"] #bottle-mailbox .theme-toggle {
    background:var(--un-surface-strong);
    backdrop-filter:blur(12px) saturate(1.15);
    -webkit-backdrop-filter:blur(12px) saturate(1.15);
    border-color:var(--un-surface-border);
    box-shadow:var(--un-elev-sm);
  }
  :root[data-theme="unnori"] #bottle-mailbox .theme-toggle:hover {
    border-color:var(--un-sak-dot);
    box-shadow:var(--un-elev-md);
  }
  :root[data-theme="unnori"] #bottle-mailbox .theme-menu,
  :root[data-theme="unnori"] #bottle-mailbox .reader-panel {
    background:var(--un-glass);
    backdrop-filter:blur(18px) saturate(1.22);
    -webkit-backdrop-filter:blur(18px) saturate(1.22);
    border-color:var(--un-surface-border);
    box-shadow:var(--un-elev-lg);
  }
  :root[data-theme="unnori"] .summary-with-icon .summary-icon {
    color:var(--un-sak-dot);
    opacity:.88;
  }

  /* 2. 四角星芒排版记号 + Hero 柔樱信封与火漆邮戳 */
  :root[data-theme="unnori"] .hero .eyebrow {
    color:var(--un-sak-dot);
    font-weight:600;
  }
  :root[data-theme="unnori"] .hero .eyebrow::before {
    content:'✦';
    color:var(--un-lav-dot);
    font-size:12px;
    letter-spacing:0;
  }
  :root[data-theme="unnori"] .hero .eyebrow::after {
    background:linear-gradient(90deg, var(--un-sak-dot), var(--un-lav-dot), transparent);
    opacity:.42;
  }
  :root[data-theme="unnori"] .section-heading h2::before {
    content:'✦';
    color:var(--un-sak-dot);
    font-size:13px;
  }
  :root[data-theme="unnori"] .envelope-art {
    border-color:var(--un-surface-border);
    border-radius:10px;
    background:
      linear-gradient(148deg, transparent 49.4%, color-mix(in oklab, var(--un-sak-fill) 78%, var(--card)) 50%, transparent 50.6%),
      linear-gradient(32deg, color-mix(in oklab, var(--un-lav-fill) 68%, var(--card)) 49.4%, var(--un-sak-line) 50%, color-mix(in oklab, var(--card) 92%, transparent) 50.6%);
    box-shadow:var(--un-elev-md);
  }
  :root[data-theme="unnori"] .envelope-art::before {
    border-color:var(--un-lav-line);
    background:
      repeating-linear-gradient(transparent 0 18px, color-mix(in oklab, var(--un-lav-dot) 15%, transparent) 18px 19px),
      var(--card);
  }
  :root[data-theme="unnori"] .wax {
    background:radial-gradient(circle at 34% 30%, color-mix(in oklab, var(--seal) 66%, #ffffff), color-mix(in oklab, var(--seal) 92%, #7d2350) 74%);
    box-shadow:
      0 0 0 3px color-mix(in oklab, var(--un-sak-fill) 78%, transparent),
      inset 0 0 0 2px #ffffff2e,
      0 6px 16px -4px color-mix(in oklab, var(--seal) 38%, transparent);
  }
  :root[data-theme="unnori"] .hero .postmark {
    border:1.5px dashed color-mix(in oklab, var(--un-sky-dot) 75%, transparent);
    background:color-mix(in oklab, var(--un-sky-fill) 56%, var(--un-surface));
    color:var(--un-sky-text);
    box-shadow:inset 0 0 0 4px color-mix(in oklab, var(--un-sky-dot) 14%, transparent);
  }

  /* 3. 通透雾樱写信台、柔润分段器、亲笔入口胶囊与轻色阶主操作卡 */
  :root[data-theme="unnori"] .toolbar {
    background:var(--un-surface);
    backdrop-filter:blur(20px) saturate(1.22);
    -webkit-backdrop-filter:blur(20px) saturate(1.22);
    border:1px solid var(--un-surface-border);
    border-radius:16px;
    box-shadow:var(--un-elev-md);
  }
  :root[data-theme="unnori"] .toolbar::before {
    height:2px;
    background:var(--un-tape);
    opacity:.92;
    border-radius:16px 16px 0 0;
  }
  :root[data-theme="unnori"] details.invitation-settings {
    background:var(--un-surface);
    backdrop-filter:blur(18px) saturate(1.18);
    -webkit-backdrop-filter:blur(18px) saturate(1.18);
    border:1px solid var(--un-surface-border);
    border-radius:14px;
    box-shadow:var(--un-elev-sm);
  }
  :root[data-theme="unnori"] .launch-heading {
    color:var(--muted);
  }
  :root[data-theme="unnori"] #personal-open {
    background:color-mix(in oklab, var(--un-sak-fill) 78%, var(--card));
    border-color:var(--un-sak-line);
    color:var(--un-sak-text);
    box-shadow:var(--un-elev-sm);
  }
  :root[data-theme="unnori"] #personal-open .icon {
    color:var(--un-sak-dot);
  }
  :root[data-theme="unnori"] #personal-open:hover:not(:disabled) {
    background:color-mix(in oklab, var(--un-sak-fill) 95%, var(--card));
    border-color:color-mix(in oklab, var(--un-sak-dot) 48%, var(--un-sak-line));
    box-shadow:0 6px 16px -6px color-mix(in oklab, var(--un-sak-dot) 32%, transparent);
  }
  :root[data-theme="unnori"] .actor-switch {
    background:color-mix(in oklab, var(--un-sak-fill) 52%, var(--un-surface));
    border:1px solid color-mix(in oklab, var(--un-sak-line) 76%, transparent);
    border-radius:11px;
  }
  :root[data-theme="unnori"] .actor-switch button {
    color:var(--muted);
    border:1px solid transparent;
    border-radius:8px;
  }
  :root[data-theme="unnori"] #bottle-mailbox .actor-switch button[aria-pressed="true"] {
    background:var(--card);
    color:var(--un-sak-text);
    border-color:color-mix(in oklab, var(--un-sak-dot) 24%, var(--un-sak-line));
    box-shadow:var(--un-elev-sm);
    font-weight:600;
  }

  /* 轻色阶主操作卡片（取代生硬深色实心大块） */
  :root[data-theme="unnori"] .action-main {
    background:var(--un-write-bg);
    color:var(--un-sak-text);
    border:1px solid var(--un-write-border);
    border-radius:14px;
    padding:16px 18px;
    box-shadow:var(--un-elev-sm);
  }
  :root[data-theme="unnori"] .action-main .icon {
    width:40px;
    height:40px;
    padding:8px;
    border-radius:11px;
    background:var(--un-write-icon-bg);
    color:var(--un-sak-dot);
    box-shadow:inset 0 0 0 1px color-mix(in oklab, var(--un-sak-dot) 16%, transparent);
  }
  :root[data-theme="unnori"] .action-main strong {
    color:var(--un-sak-text);
    font-weight:600;
  }
  :root[data-theme="unnori"] .action-main small {
    color:color-mix(in oklab, var(--un-sak-text) 78%, var(--muted));
    opacity:1;
  }
  :root[data-theme="unnori"] .action-main:hover:not(:disabled) {
    background:var(--un-write-bg-hover);
    border-color:color-mix(in oklab, var(--un-sak-dot) 48%, var(--un-sak-line));
    transform:translateY(-2px);
    box-shadow:0 10px 24px -10px color-mix(in oklab, var(--un-sak-dot) 32%, transparent);
  }
  :root[data-theme="unnori"] .action-main:active:not(:disabled) {
    transform:translateY(0);
    box-shadow:var(--un-elev-sm);
  }
  :root[data-theme="unnori"] .action-main.catch {
    background:var(--un-catch-bg);
    color:var(--un-sky-text);
    border-color:var(--un-catch-border);
  }
  :root[data-theme="unnori"] .action-main.catch .icon {
    background:var(--un-catch-icon-bg);
    color:var(--un-sky-dot);
    box-shadow:inset 0 0 0 1px color-mix(in oklab, var(--un-sky-dot) 16%, transparent);
  }
  :root[data-theme="unnori"] .action-main.catch strong {
    color:var(--un-sky-text);
  }
  :root[data-theme="unnori"] .action-main.catch small {
    color:color-mix(in oklab, var(--un-sky-text) 78%, var(--muted));
  }
  :root[data-theme="unnori"] .action-main.catch:hover:not(:disabled) {
    background:var(--un-catch-bg-hover);
    border-color:color-mix(in oklab, var(--un-sky-dot) 48%, var(--un-sky-line));
    box-shadow:0 10px 24px -10px color-mix(in oklab, var(--un-sky-dot) 30%, transparent);
  }

  :root[data-theme="unnori"] .invitation-outcome {
    border-color:var(--un-lav-line);
    border-left:2.5px solid var(--un-lav-dot);
    border-radius:11px;
    background:color-mix(in oklab, var(--un-lav-fill) 36%, var(--un-surface));
  }
  :root[data-theme="unnori"] .notice {
    border-color:var(--un-sky-line);
    border-left:3px solid var(--un-sky-dot);
    background:color-mix(in oklab, var(--un-sky-fill) 56%, var(--un-surface-strong));
    backdrop-filter:blur(12px);
    -webkit-backdrop-filter:blur(12px);
    color:var(--un-sky-text);
    border-radius:12px;
    box-shadow:var(--un-elev-sm);
  }
  :root[data-theme="unnori"] .notice.alarm {
    border-color:var(--un-amb-line);
    border-left-color:var(--un-amb-dot);
    background:color-mix(in oklab, var(--un-amb-fill) 64%, var(--un-surface-strong));
    color:var(--un-amb-text);
  }

  /* 4. 通透雾樱信册壳层 + 五色语义索引文件夹 */
  :root[data-theme="unnori"] .book {
    background:var(--un-surface);
    backdrop-filter:blur(20px) saturate(1.2);
    -webkit-backdrop-filter:blur(20px) saturate(1.2);
    border:1px solid var(--un-surface-border);
    border-radius:16px;
    box-shadow:var(--un-elev-md);
  }
  :root[data-theme="unnori"] .book > summary {
    background:linear-gradient(90deg, color-mix(in oklab, var(--un-sak-fill) 34%, transparent), color-mix(in oklab, var(--un-lav-fill) 20%, transparent) 58%, transparent);
    border-bottom:1px solid color-mix(in oklab, var(--un-sak-line) 65%, transparent);
  }
  :root[data-theme="unnori"] .mail-folders {
    background:color-mix(in oklab, var(--un-sak-fill) 22%, transparent);
    border-right:1px solid color-mix(in oklab, var(--un-sak-line) 65%, transparent);
  }
  :root[data-theme="unnori"] .folder {
    border-radius:10px;
    border:1px solid transparent;
  }
  :root[data-theme="unnori"] .folder[data-category="received"] .icon { color:var(--un-sky-dot); }
  :root[data-theme="unnori"] .folder[data-category="seed"] .icon { color:var(--un-mnt-dot); }
  :root[data-theme="unnori"] .folder[data-category="reply"] .icon { color:var(--un-sak-dot); }
  :root[data-theme="unnori"] .folder[data-category="sent"] .icon { color:var(--un-lav-dot); }
  :root[data-theme="unnori"] .folder[data-category="stars"] .star-icon { color:var(--un-amb-dot); }

  :root[data-theme="unnori"] .folder[data-category="received"]:hover,
  :root[data-theme="unnori"] .folder[data-category="received"][aria-pressed="true"] {
    background:color-mix(in oklab, var(--un-sky-fill) 86%, var(--card));
    color:var(--un-sky-text);
    border-color:var(--un-sky-line);
  }
  :root[data-theme="unnori"] .folder[data-category="received"][aria-pressed="true"] {
    box-shadow:inset 3px 0 0 var(--un-sky-dot);
  }
  :root[data-theme="unnori"] .folder[data-category="received"][aria-pressed="true"] b {
    background:var(--card); border-color:var(--un-sky-line); color:var(--un-sky-text);
  }

  :root[data-theme="unnori"] .folder[data-category="seed"]:hover,
  :root[data-theme="unnori"] .folder[data-category="seed"][aria-pressed="true"] {
    background:color-mix(in oklab, var(--un-mnt-fill) 86%, var(--card));
    color:var(--un-mnt-text);
    border-color:var(--un-mnt-line);
  }
  :root[data-theme="unnori"] .folder[data-category="seed"][aria-pressed="true"] {
    box-shadow:inset 3px 0 0 var(--un-mnt-dot);
  }
  :root[data-theme="unnori"] .folder[data-category="seed"][aria-pressed="true"] b {
    background:var(--card); border-color:var(--un-mnt-line); color:var(--un-mnt-text);
  }

  :root[data-theme="unnori"] .folder[data-category="reply"]:hover,
  :root[data-theme="unnori"] .folder[data-category="reply"][aria-pressed="true"] {
    background:color-mix(in oklab, var(--un-sak-fill) 86%, var(--card));
    color:var(--un-sak-text);
    border-color:var(--un-sak-line);
  }
  :root[data-theme="unnori"] .folder[data-category="reply"][aria-pressed="true"] {
    box-shadow:inset 3px 0 0 var(--un-sak-dot);
  }
  :root[data-theme="unnori"] .folder[data-category="reply"][aria-pressed="true"] b {
    background:var(--card); border-color:var(--un-sak-line); color:var(--un-sak-text);
  }

  :root[data-theme="unnori"] .folder[data-category="sent"]:hover,
  :root[data-theme="unnori"] .folder[data-category="sent"][aria-pressed="true"] {
    background:color-mix(in oklab, var(--un-lav-fill) 86%, var(--card));
    color:var(--un-lav-text);
    border-color:var(--un-lav-line);
  }
  :root[data-theme="unnori"] .folder[data-category="sent"][aria-pressed="true"] {
    box-shadow:inset 3px 0 0 var(--un-lav-dot);
  }
  :root[data-theme="unnori"] .folder[data-category="sent"][aria-pressed="true"] b {
    background:var(--card); border-color:var(--un-lav-line); color:var(--un-lav-text);
  }

  :root[data-theme="unnori"] .folder[data-category="stars"]:hover,
  :root[data-theme="unnori"] .folder[data-category="stars"][aria-pressed="true"] {
    background:color-mix(in oklab, var(--un-amb-fill) 86%, var(--card));
    color:var(--un-amb-text);
    border-color:var(--un-amb-line);
  }
  :root[data-theme="unnori"] .folder[data-category="stars"][aria-pressed="true"] {
    box-shadow:inset 3px 0 0 var(--un-amb-dot);
  }
  :root[data-theme="unnori"] .folder[data-category="stars"][aria-pressed="true"] b {
    background:var(--card); border-color:var(--un-amb-line); color:var(--un-amb-text);
  }

  /* 5. 邮票缩略框与低饱和状态胶囊 */
  :root[data-theme="unnori"] .mail-symbol {
    border-radius:8px;
    border-style:dashed;
  }
  :root[data-theme="unnori"] .mail.received .mail-symbol {
    background:var(--un-sky-fill); border-color:var(--un-sky-line); color:var(--un-sky-dot);
  }
  :root[data-theme="unnori"] .mail.seed .mail-symbol {
    background:var(--un-mnt-fill); border-color:var(--un-mnt-line); color:var(--un-mnt-dot);
  }
  :root[data-theme="unnori"] .mail.reply .mail-symbol {
    background:var(--un-sak-fill); border-color:var(--un-sak-line); color:var(--un-sak-dot);
  }
  :root[data-theme="unnori"] .mail.sent .mail-symbol {
    background:var(--un-lav-fill); border-color:var(--un-lav-line); color:var(--un-lav-dot);
  }
  :root[data-theme="unnori"] .mail-status {
    display:inline-flex;
    align-items:center;
    gap:5px;
    border:1px solid transparent;
    font-weight:600;
  }
  :root[data-theme="unnori"] .mail-status::before {
    content:'';
    width:5px;
    height:5px;
    border-radius:999px;
    flex:none;
    background:currentColor;
  }
  :root[data-theme="unnori"] .status-replied {
    color:var(--un-mnt-text); background:var(--un-mnt-fill); border-color:var(--un-mnt-line);
  }
  :root[data-theme="unnori"] .status-replied::before { background:var(--un-mnt-dot); }
  :root[data-theme="unnori"] .status-drifting {
    color:var(--un-sky-text); background:var(--un-sky-fill); border-color:var(--un-sky-line);
  }
  :root[data-theme="unnori"] .status-drifting::before { background:var(--un-sky-dot); }
  :root[data-theme="unnori"] .status-picked {
    color:var(--un-amb-text); background:var(--un-amb-fill); border-color:var(--un-amb-line);
  }
  :root[data-theme="unnori"] .status-picked::before { background:var(--un-amb-dot); }
  :root[data-theme="unnori"] .status-tsunami {
    color:var(--un-err-text); background:var(--un-err-fill); border-color:var(--un-err-line);
  }
  :root[data-theme="unnori"] .status-tsunami::before { background:var(--un-err-dot); }
  :root[data-theme="unnori"] .status-sunk {
    color:var(--un-slt-text); background:var(--un-slt-fill); border-color:var(--un-slt-line);
  }
  :root[data-theme="unnori"] .status-sunk::before { background:var(--un-slt-dot); }
  :root[data-theme="unnori"] .paper-badge {
    display:inline-flex;
    align-items:center;
    padding:2px 8px;
    border-radius:999px;
    background:var(--un-sak-fill);
    border:1px solid var(--un-sak-line);
    color:var(--un-sak-text);
    font-weight:600;
  }
  :root[data-theme="unnori"] .read-together {
    border-color:var(--un-sky-line);
    background:var(--un-sky-fill);
    color:var(--un-sky-text);
    font-weight:500;
  }
  :root[data-theme="unnori"] .read-together:hover:not(:disabled) {
    border-color:var(--un-sky-dot);
  }

  /* 6. 云纪樱粉宣纸 + 薄荷绿和纸胶带小纸条 */
  :root[data-theme="unnori"] .paper-slip {
    border-color:var(--slip-border);
    background:var(--slip-stock);
    color:var(--slip-ink);
    box-shadow:var(--un-elev-md);
  }
  :root[data-theme="unnori"] .paper-slip::after {
    background:
      linear-gradient(225deg, var(--slip-fold-color) 0 49%, transparent 50%),
      linear-gradient(45deg, transparent 49%, var(--slip-fold-back) 50%);
  }
  :root[data-theme="unnori"] .paper-slip .paper-heading small,
  :root[data-theme="unnori"] .paper-slip small,
  :root[data-theme="unnori"] .paper-slip .paper-hint,
  :root[data-theme="unnori"] #paper-result {
    color:var(--slip-muted);
  }
  :root[data-theme="unnori"] .paper-slip .paper-status.paper-unread {
    color:var(--un-sak-text);
    background:var(--un-sak-fill);
    border:1px solid var(--un-sak-line);
  }
  :root[data-theme="unnori"] .paper-slip .paper-status.paper-read {
    color:var(--un-mnt-text);
    background:var(--un-mnt-fill);
    border:1px solid var(--un-mnt-line);
  }
  :root[data-theme="unnori"] .paper-slip .btn {
    border-color:var(--un-sak-line);
    background:color-mix(in oklab, var(--card) 86%, var(--un-sak-fill));
    color:var(--un-sak-text);
  }
  :root[data-theme="unnori"] .paper-slip .btn:hover:not(:disabled) {
    background:var(--card);
    border-color:var(--un-sak-dot);
    box-shadow:0 4px 12px -6px color-mix(in oklab, var(--un-sak-dot) 42%, transparent);
  }
  :root[data-theme="unnori"] .paper-slip .btn.ghost {
    background:transparent;
    border-color:var(--slip-border);
    color:var(--slip-muted);
  }
  :root[data-theme="unnori"] .paper-slip .read-together {
    border:1px dashed var(--un-mnt-dot);
    background:var(--un-mnt-fill);
    color:var(--un-mnt-text);
  }

  /* 7. 信纸折角、波纹水印、译文票据条、字号浮球与底栏 */
  :root[data-theme="unnori"] .letter-sheet {
    border-color:var(--un-sak-line);
    box-shadow:var(--un-elev-md);
  }
  :root[data-theme="unnori"] .letter-sheet.own-sheet {
    --letter-stock:color-mix(in oklab, var(--card) 94%, var(--un-sak-fill));
  }
  :root[data-theme="unnori"] .letter-sheet::after {
    background:linear-gradient(225deg, var(--un-sak-fill) 47%, var(--un-sak-line) 49%, var(--letter-stock) 54%);
  }
  :root[data-theme="unnori"] .letter-watermark {
    color:color-mix(in oklab, var(--un-sak-dot) 62%, var(--un-lav-dot));
  }
  :root[data-theme="unnori"] .translation-bar,
  :root[data-theme="unnori"] .seed-translation-bar {
    border:1px dashed var(--un-lav-line);
    background:color-mix(in oklab, var(--un-lav-fill) 42%, var(--card));
  }
  :root[data-theme="unnori"] .translation-pills,
  :root[data-theme="unnori"] .seed-translation-pills {
    border-color:var(--un-lav-line);
  }
  :root[data-theme="unnori"] .translation-bilingual {
    border-color:var(--un-sak-line);
    background:color-mix(in oklab, var(--un-sak-fill) 28%, var(--card));
  }
  :root[data-theme="unnori"] #bottle-mailbox .reader-toggle {
    background:var(--un-surface-strong);
    backdrop-filter:blur(12px);
    -webkit-backdrop-filter:blur(12px);
    border-color:var(--un-surface-border);
    box-shadow:var(--un-elev-md);
  }
  :root[data-theme="unnori"] .foot-shortcut {
    border-color:var(--un-surface-border);
    background:var(--un-surface-strong);
    backdrop-filter:blur(12px);
    -webkit-backdrop-filter:blur(12px);
    box-shadow:var(--un-elev-sm);
  }
  :root[data-theme="unnori"] .foot-shortcut:hover {
    border-color:var(--un-sak-dot);
    box-shadow:var(--un-elev-md);
  }
  :root[data-theme="unnori"] .feedback-dialog {
    background:var(--un-surface-strong);
    backdrop-filter:blur(18px) saturate(1.18);
    -webkit-backdrop-filter:blur(18px) saturate(1.18);
    border-color:var(--un-surface-border);
    box-shadow:var(--un-elev-lg);
  }
  :root[data-theme="unnori"] .tip-quote {
    border-left-color:var(--un-sak-dot);
    background:color-mix(in oklab, var(--un-sak-fill) 40%, var(--card));
  }
  :root[data-theme="unnori"] .toast {
    border:1px solid var(--un-surface-border);
    box-shadow:var(--un-elev-md);
  }

  /* 8. 1.1.0 家长亲笔书桌与手账工坊主题融合 */
  :root[data-theme="unnori"] #personal-dialog {
    border-color:var(--un-surface-border);
  }
  :root[data-theme="unnori"] #personal-dialog .personal-top {
    padding-bottom:10px;
    border-bottom:1px dashed var(--un-sak-line);
  }
  :root[data-theme="unnori"] .personal-counter {
    background:var(--un-lav-fill);
    color:var(--un-lav-text);
  }
  :root[data-theme="unnori"] .personal-counter.over {
    background:var(--un-err-fill);
    color:var(--un-err-text);
  }
  :root[data-theme="unnori"] .personal-art-bar {
    border-color:var(--un-sak-line);
    background:color-mix(in oklab, var(--un-sak-fill) 32%, var(--card));
  }
  :root[data-theme="unnori"] .personal-studio {
    border-color:var(--un-lav-line);
    background:color-mix(in oklab, var(--un-lav-fill) 22%, var(--card));
  }
  :root[data-theme="unnori"] .personal-stage {
    border-color:var(--un-sak-line);
    box-shadow:var(--un-elev-sm);
  }
  :root[data-theme="unnori"] .personal-stamp.is-selected {
    border-color:var(--accent);
    background:color-mix(in oklab, var(--accent) 10%, transparent);
  }
  :root[data-theme="unnori"] .personal-placed-chip {
    border-color:var(--un-sak-line);
  }
  :root[data-theme="unnori"] .personal-placed-chip[aria-pressed="true"],
  :root[data-theme="unnori"] .personal-mini-btn[aria-pressed="true"] {
    border-color:var(--un-sak-dot);
    background:var(--un-sak-fill);
    color:var(--un-sak-text);
  }
  :root[data-theme="unnori"] .personal-inspector {
    border-color:var(--un-lav-line);
    box-shadow:var(--un-elev-sm);
  }
  :root[data-theme="unnori"] .personal-tile {
    border-color:var(--line);
    transition:border-color 180ms var(--ease),background-color 180ms var(--ease),transform 180ms var(--ease);
  }
  :root[data-theme="unnori"] .personal-tile:hover:not(:disabled) {
    border-color:var(--un-sak-dot);
    background:color-mix(in oklab, var(--un-sak-fill) 38%, var(--card));
    transform:translateY(-1px);
  }
  :root[data-theme="unnori"] .personal-screen-note {
    border-top-color:var(--un-sak-line);
  }
  @media(prefers-reduced-motion:reduce) {
    :root[data-theme="unnori"] .personal-tile { transition:none; }
    :root[data-theme="unnori"] .personal-tile:hover:not(:disabled) { transform:none; }
  }
`;
