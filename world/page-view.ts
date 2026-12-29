import { renderExtrasHtml, renderArchiveHtml, extrasScript, extrasStyles } from './page-extras.ts';
import { deviceDataScript } from './page-device-data.ts';
import { announcementDismissScript, announcementLinksScript } from './page-announcement.ts';
import { WAKE_POLICIES } from './wake-policy.ts';
import { DEFAULT_MY_FONT } from './default-font.ts';
import { customPalettes, cardAppearance } from './appearance.ts';
import { renderCustomizationHtml, customizationScript } from './page-customization.ts';
import { FEEDBACK_FORM_URL, FEEDBACK_WALL_URL, POSTSCRIPT_URL, WORLD_VERSION } from './feedback.ts';
import { pageSoundScript, renderSoundSettingsHtml } from './page-sound.ts';
import { stationeryScript } from './page-stationery.ts';
import { renderReaderHtml, readerScript } from './page-reader.ts';
import { renderStarHtml, starScript } from './page-stars.ts';
import { pageStyles } from './page-style.ts';
import {personalStyles,personalScript} from './page-personal.ts';
import { doodleSummary } from './stationery.ts';
import { getIconPaths, renderIconSymbol, renderInlineSvg } from './icons.ts';
import {
  buildMailboxI18nBundle,
  formatMessage,
  ZH_LOCALE,
  type MailboxI18nBundle,
} from './locales/index.ts';
import type { MailboxTheme } from './theme.ts';

function esc(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/** 单文件页面。数据全部从 `/draft` 拿，这里只写骨架与交互。 */
export function pageHtml(
  mailboxTheme: MailboxTheme = { available: false },
  i18nBundle: MailboxI18nBundle = buildMailboxI18nBundle('zh'),
): string {
  const t = (key: string, vars?: Readonly<Record<string, string | number>>): string =>
    formatMessage(i18nBundle.messages[key] ?? ZH_LOCALE[key] ?? key, vars);
  const zhUi = i18nBundle.lang === 'zh' || i18nBundle.lang === 'zh-Hant';
  const customJson = JSON.stringify(customPalettes(mailboxTheme.preference?.customColor ?? '#4b62a0'));
  const themeJson = JSON.stringify(mailboxTheme).replace(/</g, '\\u003c');
  const i18nJson = JSON.stringify(i18nBundle).replace(/</g, '\\u003c');
  const host = mailboxTheme.hostTheme ?? null;
  const hostJson = JSON.stringify(host).replace(/</g, '\\u003c');
  const hostPaletteJson = JSON.stringify(host ? cardAppearance({ theme: 'host', mode: 'system' }, host).palettes[host.appearance] : {});
  const doodleCatalogJson = JSON.stringify(doodleSummary()).replace(/</g, '\\u003c');

  const langOptionsHtml = [
    `<option value="auto"${i18nBundle.preference === 'auto' ? ' selected' : ''} data-i18n="mailbox.lang.auto">${esc(t('mailbox.lang.auto'))}</option>`,
    ...i18nBundle.availableLanguages.map(
      (item) => `<option value="${esc(item.code)}"${i18nBundle.preference === item.code ? ' selected' : ''}>${esc(item.name)}</option>`,
    ),
  ].join('');

  const externalArrowSvg = renderInlineSvg('nori-external', 'external-icon', 'width="13" height="13"');
  const communityChannelsHtml = `
  <a class="feedback-path feedback-form" href="${FEEDBACK_FORM_URL}" target="_blank" rel="noopener noreferrer"><strong><span data-i18n="mailbox.feedback.formTitle">${esc(t('mailbox.feedback.formTitle'))}</span>${externalArrowSvg}</strong><small data-i18n="mailbox.feedback.formDesc">${esc(t('mailbox.feedback.formDesc'))}</small></a>
  <details class="feedback-qr"><summary data-i18n="mailbox.feedback.qrSummary">${esc(t('mailbox.feedback.qrSummary'))}</summary><img src="/feedback-qr.png" width="240" height="240" alt="${esc(t('mailbox.feedback.qrAlt'))}" data-i18n-alt="mailbox.feedback.qrAlt"><p class="feedback-whisper" data-i18n="mailbox.feedback.qrWhisper">${esc(t('mailbox.feedback.qrWhisper'))}</p></details>
  <a class="feedback-path feedback-wall" id="feedback-wall-link" href="${FEEDBACK_WALL_URL}" target="_blank" rel="noopener noreferrer"><strong><span data-i18n="mailbox.feedback.wallTitle">${esc(t('mailbox.feedback.wallTitle'))}</span>${externalArrowSvg}</strong><small data-i18n="mailbox.feedback.wallDesc">${esc(t('mailbox.feedback.wallDesc'))}</small></a>
  <div class="feedback-path feedback-group"><strong data-i18n="mailbox.feedback.groupTitle">${esc(t('mailbox.feedback.groupTitle'))}</strong><p id="feedback-group-body">${zhUi ? '各大「Coo 的家长群」1～5 群我都在，直接 <b>@会动的毛球</b> 就能找到我。不确定是不是问题，也没关系。' : esc(t('mailbox.feedback.groupBody'))}</p></div>
  <a class="feedback-path feedback-tip" id="feedback-postscript-link" href="${POSTSCRIPT_URL}" target="_blank" rel="noopener noreferrer"><strong><span data-i18n="mailbox.feedback.tipTitle">${esc(t('mailbox.feedback.tipTitle'))}</span>${externalArrowSvg}</strong><small data-i18n="mailbox.feedback.tipDesc">${esc(t('mailbox.feedback.tipDesc'))}</small></a>`;

  const feedbackCommunitySection = zhUi
    ? communityChannelsHtml
    : `<details class="feedback-community"><summary data-i18n="mailbox.feedback.communitySummary">${esc(t('mailbox.feedback.communitySummary'))}</summary>${communityChannelsHtml}</details>`;

  return `<!doctype html>
<html lang="${esc(i18nBundle.tag)}" data-theme="ocean">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(t('mailbox.title'))}</title>
<meta name="theme-color" content="#f0f4fb" id="browser-theme-color">
<script type="application/json" id="mailbox-i18n">${i18nJson}</script>
<script type="application/json" id="mailbox-appearance">${themeJson}</script>
<script type="application/json" id="host-theme">${hostJson}</script>
<script type="application/json" id="host-palette">${hostPaletteJson}</script>
<script type="application/json" id="custom-palettes">${customJson}</script>
<script type="application/json" id="stationery-catalog">${doodleCatalogJson}</script>
<script data-theme-init>
(function(){
  var root=document.documentElement,theme='ocean',mode='system';
  try{var saved=localStorage.getItem('bottle-theme');if(['unnori','ocean','paper','epistle','host','custom'].indexOf(saved)>=0)theme=saved;
    saved=localStorage.getItem('bottle-appearance');if(['system','light','dark'].indexOf(saved)>=0)mode=saved;}catch(e){}
  try{var pref=JSON.parse(document.getElementById('mailbox-appearance').textContent).preference;if(pref&&['unnori','ocean','paper','epistle','host','custom'].indexOf(pref.theme)>=0&&['system','light','dark'].indexOf(pref.mode)>=0){theme=pref.theme;mode=pref.mode;}}catch(e){}
  root.dataset.theme=theme;root.dataset.mode=mode;
  var dark=mode==='dark'||(mode==='system'&&window.matchMedia&&window.matchMedia('(prefers-color-scheme: dark)').matches);
  root.dataset.appearance=dark?'dark':'light';
  try{if(theme==='host'){var host=JSON.parse(document.getElementById('host-theme').textContent);if(host){root.dataset.appearance=host.appearance;var colors=JSON.parse(document.getElementById('host-palette').textContent);Object.keys(colors).forEach(function(key){root.style.setProperty('--'+key,colors[key]);});}}}catch(e){}
  try{if(theme==='custom'){var custom=JSON.parse(document.getElementById('custom-palettes').textContent)[dark?'dark':'light'];Object.keys(custom).forEach(function(key){root.style.setProperty('--'+key,custom[key]);});}}catch(e){}
})();
</script>
<link rel="icon" type="image/png" href="/icon.png">
<link rel="apple-touch-icon" href="/icon.png">
<style>${pageStyles}
  ${extrasStyles}
  ${personalStyles}</style>
</head>
<body id="bottle-mailbox">
<div id="mailbox-scenery" aria-hidden="true"><div id="background-layer-0" class="background-layer"></div><div id="background-layer-1" class="background-layer"></div></div>
<svg width="0" height="0" aria-hidden="true" style="position:absolute"><defs>
  ${renderIconSymbol('i-waves', 'nori-waves', 'std')}
  ${renderIconSymbol('i-mail', 'nori-letter', 'std')}
  ${renderIconSymbol('i-pen', 'nori-quill', 'std')}
  ${renderIconSymbol('i-pen-mini', 'nori-quill', 'mini')}
  ${renderIconSymbol('i-bottle', 'nori-memory-jar', 'std')}
  ${renderIconSymbol('i-post', 'nori-lighthouse', 'std')}
  ${renderIconSymbol('i-feedback', 'nori-heart-chat', 'mini')}
  ${renderIconSymbol('i-reply', 'nori-reply', 'std')}
  ${renderIconSymbol('i-send', 'nori-paper-plane', 'std')}
  ${renderIconSymbol('i-home', 'nori-waves', 'mini')}
  ${renderIconSymbol('i-guide', 'nori-open-book', 'mini')}
  ${renderIconSymbol('i-wall', 'nori-ribbon-diary', 'mini')}
  ${renderIconSymbol('i-tip', 'nori-coffee', 'mini')}
  ${renderIconSymbol('i-qr', 'nori-qr', 'mini')}
  ${renderIconSymbol('i-chevron', 'nori-caret-right', 'mini')}
  ${renderIconSymbol('i-archive', 'nori-archive', 'mini')}
</defs></svg>
${renderReaderHtml(t)}
<div class="shell">
  <div class="masthead">
    <div class="brand"><span class="brand-mark"><img src="/icon.png" alt="" width="48" height="48"></span><div><h1 data-i18n="mailbox.brand">${esc(t('mailbox.brand'))}</h1><small data-i18n="mailbox.brandSub">${esc(t('mailbox.brandSub'))}</small></div></div>
    <div class="masthead-end"><div class="sub" data-i18n="mailbox.tagline">${esc(t('mailbox.tagline'))}</div>
      <nav class="mailbox-links" aria-label="${esc(t('mailbox.navAria'))}" data-i18n-aria="mailbox.navAria"><a href="https://bottle.sqnori.com/" target="_blank" rel="noopener noreferrer"><svg class="icon" aria-hidden="true"><use href="#i-home"/></svg><span data-i18n="mailbox.home">${esc(t('mailbox.home'))}</span></a><a href="https://bottle.sqnori.com/guide/" target="_blank" rel="noopener noreferrer"><svg class="icon" aria-hidden="true"><use href="#i-guide"/></svg><span data-i18n="mailbox.guide">${esc(t('mailbox.guide'))}</span></a><a href="https://bottle.sqnori.com/notes/" target="_blank" rel="noopener noreferrer"><svg class="icon" aria-hidden="true"><use href="#i-wall"/></svg><span data-i18n="mailbox.notes">${esc(t('mailbox.notes'))}</span></a><button class="feedback-entry" id="feedback-entry" type="button" aria-haspopup="dialog" aria-controls="feedback-dialog"><svg class="icon" aria-hidden="true"><use href="#i-feedback"/></svg><span>${esc(t('mailbox.feedback'))}</span></button></nav>
      <div class="theme-picker" id="theme-picker">
        <button class="theme-toggle" id="theme-toggle" type="button" aria-expanded="false" aria-controls="theme-menu" aria-label="${esc(t('mailbox.theme.toggleAria'))}" data-i18n-aria="mailbox.theme.toggleAria"><span class="theme-dot" aria-hidden="true"></span><span class="theme-toggle-label"><span data-i18n="mailbox.theme.label">${esc(t('mailbox.theme.label'))}</span><span id="theme-name">${esc(t('mailbox.theme.ocean'))}</span></span>${renderInlineSvg('nori-unfold', 'theme-chevron', 'width="16" height="16"')}</button>
        <div class="theme-menu" id="theme-menu" role="group" aria-label="${esc(t('mailbox.theme.menuAria'))}" data-i18n-aria="mailbox.theme.menuAria" hidden><div class="theme-menu-heading"><strong data-i18n="mailbox.theme.heading">${esc(t('mailbox.theme.heading'))}</strong><span data-i18n="mailbox.theme.sub">${esc(t('mailbox.theme.sub'))}</span></div><div class="theme-options">
          <button id="theme-unnori" type="button" aria-pressed="false"><span class="theme-swatch swatch-unnori" aria-hidden="true"></span><span><strong data-i18n="mailbox.theme.unnori">${esc(t('mailbox.theme.unnori'))}</strong><small data-i18n="mailbox.theme.unnoriSub">${esc(t('mailbox.theme.unnoriSub'))}</small></span><span class="theme-check" aria-hidden="true">${renderInlineSvg('nori-check', '', '', 'mini')}</span></button>
          <button id="theme-ocean" type="button" aria-pressed="true"><span class="theme-swatch swatch-ocean" aria-hidden="true"></span><span><strong data-i18n="mailbox.theme.ocean">${esc(t('mailbox.theme.ocean'))}</strong><small data-i18n="mailbox.theme.oceanSub">${esc(t('mailbox.theme.oceanSub'))}</small></span><span class="theme-check" aria-hidden="true">${renderInlineSvg('nori-check', '', '', 'mini')}</span></button>
          <button id="theme-paper" type="button" aria-pressed="false"><span class="theme-swatch swatch-paper" aria-hidden="true"></span><span><strong data-i18n="mailbox.theme.paper">${esc(t('mailbox.theme.paper'))}</strong><small data-i18n="mailbox.theme.paperSub">${esc(t('mailbox.theme.paperSub'))}</small></span><span class="theme-check" aria-hidden="true">${renderInlineSvg('nori-check', '', '', 'mini')}</span></button>
          <button id="theme-epistle" type="button" aria-pressed="false"><span class="theme-swatch swatch-epistle" aria-hidden="true"></span><span><strong data-i18n="mailbox.theme.epistle">${esc(t('mailbox.theme.epistle'))}</strong><small data-i18n="mailbox.theme.epistleSub">${esc(t('mailbox.theme.epistleSub'))}</small></span><span class="theme-check" aria-hidden="true">${renderInlineSvg('nori-check', '', '', 'mini')}</span></button>
          <button id="theme-host" type="button" aria-pressed="false"><span class="theme-swatch swatch-ocean" aria-hidden="true"></span><span><strong data-i18n="mailbox.theme.host">${esc(t('mailbox.theme.host'))}</strong><small data-i18n="mailbox.theme.hostSub">${esc(t('mailbox.theme.hostSub'))}</small></span><span class="theme-check" aria-hidden="true">${renderInlineSvg('nori-check', '', '', 'mini')}</span></button>
          </div><div class="appearance-settings"><p data-i18n="mailbox.theme.modeLabel">${esc(t('mailbox.theme.modeLabel'))}</p><div class="appearance-options" role="group" aria-label="${esc(t('mailbox.theme.modeLabel'))}" data-i18n-aria="mailbox.theme.modeLabel"><button id="mode-system" type="button" aria-pressed="true" data-i18n="mailbox.theme.modeSystem">${esc(t('mailbox.theme.modeSystem'))}</button><button id="mode-light" type="button" aria-pressed="false" data-i18n="mailbox.theme.modeLight">${esc(t('mailbox.theme.modeLight'))}</button><button id="mode-dark" type="button" aria-pressed="false" data-i18n="mailbox.theme.modeDark">${esc(t('mailbox.theme.modeDark'))}</button></div><small id="theme-sync-note" role="status">${esc(t('mailbox.theme.syncNoteDefault'))}</small><small id="theme-card-note" role="status" data-i18n="mailbox.theme.cardNoteDefault">${esc(t('mailbox.theme.cardNoteDefault'))}</small></div>
          <div class="language-settings"><p data-i18n="mailbox.lang.label">${esc(t('mailbox.lang.label'))}</p><select id="language-select" aria-label="${esc(t('mailbox.lang.label'))}" data-i18n-aria="mailbox.lang.label">${langOptionsHtml}</select><small id="language-note" role="status"></small></div>
          <p id="my-font-current" class="theme-font-current" role="status">${esc(t('mailbox.theme.fontCurrent', { name: t('mailbox.theme.fontDefault', { name: DEFAULT_MY_FONT.name }) }))}</p>
          ${renderCustomizationHtml(t)}
        </div>
      </div>
    </div>
  </div>
  <div class="opening">
  <section class="hero">
    <div class="hero-copy"><div class="eyebrow" data-i18n="mailbox.hero.eyebrow">${esc(t('mailbox.hero.eyebrow'))}</div><h2><span data-i18n="mailbox.hero.titleLine1">${esc(t('mailbox.hero.titleLine1'))}</span><br><span data-i18n="mailbox.hero.titleLine2">${esc(t('mailbox.hero.titleLine2'))}</span></h2><p id="hero-note">${esc(t('mailbox.hero.noteDefault'))}</p></div>
    <div class="hero-art" aria-hidden="true"><div class="envelope-art"><span class="wax"><svg class="icon"><use href="#i-bottle"/></svg></span></div><div class="postmark"><span data-i18n="mailbox.hero.postmark">${esc(t('mailbox.hero.postmark'))}</span><b>SEA</b>LETTERS</div><svg class="hero-wave" viewBox="0 0 130 30" fill="none" stroke="currentColor"><path d="M0 5q16-8 32 0t32 0 32 0 32 0M0 15q16-8 32 0t32 0 32 0 32 0M0 25q16-8 32 0t32 0 32 0 32 0"/></svg></div>
  </section>
  <div class="toolbar">
    <div class="launch-heading"><span class="launch-caption" data-i18n="mailbox.toolbar.heading">${esc(t('mailbox.toolbar.heading'))}</span><button id="personal-open" class="personal-entry" type="button" aria-haspopup="dialog"><svg class="icon" aria-hidden="true"><use href="#i-pen-mini"/></svg><span data-i18n="personal.titleBar">${esc(t('personal.titleBar'))}</span><svg class="entry-arrow" aria-hidden="true"><use href="#i-chevron"/></svg></button></div>
    <div class="actor-choice" role="group" aria-labelledby="actor-caption"><span class="actor-caption" id="actor-caption" data-i18n="mailbox.toolbar.caption">${esc(t('mailbox.toolbar.caption'))}</span><div class="actor-switch"><button id="actor-bot" type="button" aria-pressed="true">${esc(t('mailbox.toolbar.actorBot', { bot: 'Coo' }))}</button><button id="actor-human" type="button" aria-pressed="false" data-i18n="mailbox.toolbar.actorHuman">${esc(t('mailbox.toolbar.actorHuman'))}</button></div><small id="actor-hint">${esc(t('mailbox.toolbar.hintBot', { bot: 'Coo' }))}</small></div>
    <div class="actions">
      <button class="action-main" id="write-button" type="button"><svg class="icon" aria-hidden="true"><use href="#i-pen"/></svg><strong id="write-label">${esc(t('mailbox.toolbar.writeBot', { bot: 'Coo' }))}</strong><small data-i18n="mailbox.toolbar.writeSub">${esc(t('mailbox.toolbar.writeSub'))}</small></button>
      <button class="action-main catch" id="catch-button" type="button"><svg class="icon" aria-hidden="true"><use href="#i-bottle"/></svg><strong id="catch-label">${esc(t('mailbox.toolbar.catchBot', { bot: 'Coo' }))}</strong><small data-i18n="mailbox.toolbar.catchSub">${esc(t('mailbox.toolbar.catchSub'))}</small></button>
    </div>
    <div class="invitation-outcome" role="status" aria-live="polite"><span class="invitation-outcome-label" data-i18n="mailbox.toolbar.echoLabel">${esc(t('mailbox.toolbar.echoLabel'))}</span><p id="wake-outcome">${esc(t('mailbox.toolbar.echoEmpty'))}</p></div>
    <p id="action-note" role="status">${esc(t('mailbox.toolbar.noteBot'))}</p>
  </div>
  </div>
  <details class="invitation-settings"><summary><span class="summary-with-icon">${renderInlineSvg('nori-star-clock', 'summary-icon', 'width="15" height="15"')}<span data-i18n="mailbox.wake.summary">${esc(t('mailbox.wake.summary'))}</span></span></summary>
    <p id="wake-note" data-i18n="mailbox.wake.note">${esc(t('mailbox.wake.note'))}</p>
    <div id="wake-controls"><div class="invitation-row"><span id="wake-write-status">${esc(t('mailbox.wake.write'))}</span><label><span data-i18n="mailbox.wake.minInterval">${esc(t('mailbox.wake.minInterval'))}</span> <input id="wake-write-hours" type="number" min="2" max="24" step="1" value="2"> <span data-i18n="mailbox.wake.hoursUnit">${esc(t('mailbox.wake.hoursUnit'))}</span></label><label><span data-i18n="mailbox.wake.dailyLimit">${esc(t('mailbox.wake.dailyLimit'))}</span> <input id="wake-write-limit" type="number" min="1" max="24" step="1" value="3"> <span data-i18n="mailbox.wake.timesUnit">${esc(t('mailbox.wake.timesUnit'))}</span></label><button class="btn" type="button" id="wake-write-save" data-i18n="mailbox.wake.apply">${esc(t('mailbox.wake.apply'))}</button><button class="btn" type="button" id="wake-write-toggle">${esc(t('mailbox.wake.pause'))}</button></div><div class="invitation-row"><span id="wake-catch-status">${esc(t('mailbox.wake.catch'))}</span><label><span data-i18n="mailbox.wake.minInterval">${esc(t('mailbox.wake.minInterval'))}</span> <input id="wake-catch-hours" type="number" min="2" max="24" step="1" value="2"> <span data-i18n="mailbox.wake.hoursUnit">${esc(t('mailbox.wake.hoursUnit'))}</span></label><label><span data-i18n="mailbox.wake.dailyLimit">${esc(t('mailbox.wake.dailyLimit'))}</span> <input id="wake-catch-limit" type="number" min="1" max="24" step="1" value="3"> <span data-i18n="mailbox.wake.timesUnit">${esc(t('mailbox.wake.timesUnit'))}</span></label><button class="btn" type="button" id="wake-catch-save" data-i18n="mailbox.wake.apply">${esc(t('mailbox.wake.apply'))}</button><button class="btn" type="button" id="wake-catch-toggle">${esc(t('mailbox.wake.pause'))}</button></div><div class="invitation-row"><span id="wake-remind-status">${esc(t('mailbox.wake.remind'))}</span><label><span data-i18n="mailbox.wake.minInterval">${esc(t('mailbox.wake.minInterval'))}</span> <input id="wake-remind-hours" type="number" min="0.5" max="1" step="0.01" value="0.5"> <span data-i18n="mailbox.wake.hoursUnit">${esc(t('mailbox.wake.hoursUnit'))}</span></label><label><span data-i18n="mailbox.wake.dailyLimit">${esc(t('mailbox.wake.dailyLimit'))}</span> <input id="wake-remind-limit" type="number" min="3" max="20" step="1" value="12"> <span data-i18n="mailbox.wake.timesUnit">${esc(t('mailbox.wake.timesUnit'))}</span></label><button class="btn" type="button" id="wake-remind-save" data-i18n="mailbox.wake.apply">${esc(t('mailbox.wake.apply'))}</button><button class="btn" type="button" id="wake-remind-toggle">${esc(t('mailbox.wake.pause'))}</button></div></div>
  </details>
  ${renderSoundSettingsHtml(t)}
  <div id="announcements" aria-live="polite"></div>
  <section class="desk"><div class="section-heading"><h2 data-i18n="mailbox.desk.heading">${esc(t('mailbox.desk.heading'))}</h2><div class="tide" id="tide"></div></div><main id="stage"></main></section>
  ${renderExtrasHtml(t)}
  <details class="book" id="letterbook" open>
    <summary><svg class="icon" aria-hidden="true"><use href="#i-mail"/></svg><span class="book-title" data-i18n="mailbox.book.title">${esc(t('mailbox.book.title'))}</span><span class="book-count" id="book-count">${esc(t('mailbox.book.countInit'))}</span><span class="fold-label" id="book-fold-label" aria-hidden="true" data-expand="${esc(t('mailbox.book.foldExpand'))}" data-collapse="${esc(t('mailbox.book.foldCollapse'))}"></span></summary>
    <div class="book-layout">
      <nav class="mail-folders" aria-label="${esc(t('mailbox.book.foldersAria'))}" data-i18n-aria="mailbox.book.foldersAria">
        <p class="folder-label" data-i18n="mailbox.book.folderLabel">${esc(t('mailbox.book.folderLabel'))}</p>
        <button class="folder" data-category="received" type="button" aria-pressed="true"><svg class="icon" aria-hidden="true"><use href="#i-bottle"/></svg><span data-i18n="mailbox.book.received.title">${esc(t('mailbox.book.received.title'))}</span><b id="received-count">0</b></button>
        <button class="folder" data-category="seed" type="button" aria-pressed="false"><svg class="icon" aria-hidden="true"><use href="#i-post"/></svg><span data-i18n="mailbox.book.seed.title">${esc(t('mailbox.book.seed.title'))}</span><b id="seed-count">0</b></button>
        <button class="folder" data-category="reply" type="button" aria-pressed="false"><svg class="icon" aria-hidden="true"><use href="#i-reply"/></svg><span data-i18n="mailbox.book.reply.title">${esc(t('mailbox.book.reply.title'))}</span><b id="reply-count">0</b></button>
        <button class="folder" data-category="sent" type="button" aria-pressed="false"><svg class="icon" aria-hidden="true"><use href="#i-send"/></svg><span data-i18n="mailbox.book.sent.title">${esc(t('mailbox.book.sent.title'))}</span><b id="sent-count">0</b></button>
        ${renderStarHtml(t)}
        <p class="folder-note"><span data-i18n="mailbox.book.folderNote1">${esc(t('mailbox.book.folderNote1'))}</span><br><span data-i18n="mailbox.book.folderNote2">${esc(t('mailbox.book.folderNote2'))}</span></p>
      </nav>
      <div class="mail-content">
        <div class="book-tools"><div><h3 id="folder-title">${esc(t('mailbox.book.received.title'))}</h3><p id="folder-description">${esc(t('mailbox.book.received.desc'))}</p></div><div class="date-tools"><label class="letter-search-label" for="letter-search" data-i18n="mailbox.book.searchLabel">${esc(t('mailbox.book.searchLabel'))}</label><input id="letter-search" class="letter-search" type="search" maxlength="200" placeholder="${esc(t('mailbox.book.searchPlaceholder'))}" data-i18n-placeholder="mailbox.book.searchPlaceholder" aria-label="${esc(t('mailbox.book.searchAria'))}" data-i18n-aria="mailbox.book.searchAria"><label for="letter-date" data-i18n="mailbox.book.dateLabel">${esc(t('mailbox.book.dateLabel'))}</label><span class="archive-date"><span id="letter-date-label" aria-hidden="true">${esc(t('mailbox.book.dateChoose'))}</span>${renderInlineSvg('nori-calendar', 'archive-date-icon', '', 'mini')}<input type="date" id="letter-date" aria-label="${esc(t('mailbox.book.dateAria'))}" data-i18n-aria="mailbox.book.dateAria"></span><button class="link" type="button" id="clear-date" data-i18n="mailbox.book.dateAll">${esc(t('mailbox.book.dateAll'))}</button></div></div>
        <section id="mail-list" aria-label="${esc(t('mailbox.book.listAria'))}" data-i18n-aria="mailbox.book.listAria"></section>
      </div>
    </div>
  </details>
  <footer class="mailbox-footer">
    <div class="foot" id="foot"></div>
    <nav class="foot-shortcuts" aria-label="${esc(t('mailbox.footer.shortcutsAria'))}" data-i18n-aria="mailbox.footer.shortcutsAria">
      <a class="foot-shortcut" id="shortcut-feedback-wall" href="${FEEDBACK_WALL_URL}" target="_blank" rel="noopener noreferrer"><svg class="icon" aria-hidden="true"><use href="#i-wall"/></svg><span data-i18n="mailbox.footer.feedbackWall">${esc(t('mailbox.footer.feedbackWall'))}</span>${renderInlineSvg('nori-external', 'shortcut-arrow', 'width="13" height="13"')}</a>
      <a class="foot-shortcut" id="shortcut-postscript" href="${POSTSCRIPT_URL}" target="_blank" rel="noopener noreferrer"><svg class="icon" aria-hidden="true"><use href="#i-tip"/></svg><span data-i18n="mailbox.footer.tipLink">${esc(t('mailbox.footer.tipLink'))}</span>${renderInlineSvg('nori-external', 'shortcut-arrow', 'width="13" height="13"')}</a>
    </nav>
    ${renderArchiveHtml(t)}
    <div class="foot-tip-bar">
      <button class="foot-shortcut foot-tip-trigger" id="tip-qr-open" type="button" aria-haspopup="dialog" aria-controls="tip-dialog"><svg class="icon" aria-hidden="true"><use href="#i-qr"/></svg><span data-i18n="mailbox.footer.tipOpen">${esc(t('mailbox.footer.tipOpen'))}</span></button>
    </div>
  </footer>

</div>
<div class="toast" id="toast" role="status" aria-live="polite"></div>
<dialog class="feedback-dialog" id="personal-dialog" aria-labelledby="personal-label">
  <div class="personal-top">
    <h1 id="personal-label" data-i18n="personal.titleBar">${esc(t('personal.titleBar'))}</h1>
    <button type="button" class="btn ghost" id="personal-close" data-i18n="personal.close" autofocus>${esc(t('personal.close'))}</button>
  </div>
  <div id="personal-pane"></div>
  <div id="personal-info" role="status"></div>
</dialog>
<dialog class="feedback-dialog" id="repost-dialog" aria-labelledby="repost-title" aria-describedby="repost-copy repost-detail">
  <h2 id="repost-title" data-i18n="mailbox.repost.title">${esc(t('mailbox.repost.title'))}</h2>
  <p id="repost-copy"></p>
  <p id="repost-detail" class="feedback-whisper"></p>
  <div class="actions">
    <button class="btn ghost" type="button" id="repost-cancel" autofocus data-i18n="mailbox.repost.cancel">${esc(t('mailbox.repost.cancel'))}</button>
    <button class="btn seal" type="button" id="repost-confirm"></button>
  </div>
</dialog>
<dialog class="feedback-dialog" id="offshore-dialog" aria-labelledby="offshore-title" aria-describedby="offshore-copy">
  <h2 id="offshore-title" data-i18n="mailbox.offshore.title">${esc(t('mailbox.offshore.title'))}</h2>
  <p id="offshore-copy" data-i18n="mailbox.offshore.description">${esc(t('mailbox.offshore.description'))}</p>
  <label id="offshore-star-label"><input type="checkbox" id="offshore-star"> <span data-i18n="mailbox.offshore.star">${esc(t('mailbox.offshore.star'))}</span></label>
  <div class="actions">
    <button class="btn ghost" type="button" id="offshore-cancel" autofocus data-i18n="mailbox.offshore.cancel">${esc(t('mailbox.offshore.cancel'))}</button>
    <button class="btn" type="button" id="offshore-confirm" data-i18n="mailbox.offshore.action">${esc(t('mailbox.offshore.action'))}</button>
  </div>
</dialog>
<dialog class="feedback-dialog" id="confirm-dialog" closedby="any" aria-labelledby="confirm-title" aria-describedby="confirm-copy">
  <h2 id="confirm-title" data-i18n="mailbox.confirm.title">${esc(t('mailbox.confirm.title'))}</h2>
  <p id="confirm-copy"></p>
  <div class="actions">
    <button class="btn ghost" type="button" id="confirm-cancel" autofocus data-i18n="mailbox.confirm.cancel">${esc(t('mailbox.confirm.cancel'))}</button>
    <button class="btn seal" type="button" id="confirm-ok" data-i18n="mailbox.confirm.ok">${esc(t('mailbox.confirm.ok'))}</button>
  </div>
</dialog>
<dialog class="feedback-dialog" id="feedback-dialog" aria-labelledby="feedback-title" aria-describedby="feedback-intro">
  <div class="feedback-heading"><div><span class="feedback-kicker" data-i18n="mailbox.feedback.kicker">${esc(t('mailbox.feedback.kicker'))}</span><h2 id="feedback-title" data-i18n="mailbox.feedback.title">${esc(t('mailbox.feedback.title'))}</h2></div><button id="feedback-close" class="feedback-close" type="button" aria-label="${esc(t('mailbox.feedback.closeAria'))}" data-i18n-aria="mailbox.feedback.closeAria" autofocus>${renderInlineSvg('nori-ink-cross', '', '', 'mini')}</button></div>
  <p id="feedback-intro" data-i18n="mailbox.feedback.intro">${esc(t('mailbox.feedback.intro'))}</p>
  <a class="feedback-path" href="https://github.com/Unnori/cortico-world-bottle-client/issues/new" target="_blank" rel="noopener noreferrer"><strong><span data-i18n="mailbox.feedback.githubTitle">${esc(t('mailbox.feedback.githubTitle'))}</span>${externalArrowSvg}</strong><small data-i18n="mailbox.feedback.githubDesc">${esc(t('mailbox.feedback.githubDesc'))}</small></a>
  <div class="feedback-version" aria-label="${esc(t('mailbox.feedback.versionAria'))}" data-i18n-aria="mailbox.feedback.versionAria"><span data-i18n="mailbox.feedback.versionLabel">${esc(t('mailbox.feedback.versionLabel'))}</span><strong>${WORLD_VERSION ? 'V' + WORLD_VERSION : esc(t('mailbox.feedback.versionUnavailable'))}</strong><small data-i18n="mailbox.feedback.versionHelp">${esc(t('mailbox.feedback.versionHelp'))}</small></div>
  ${feedbackCommunitySection}
  <p class="feedback-whisper" id="feedback-whisper"><s>${esc(t('mailbox.feedback.whisper'))}</s></p>
  <p class="feedback-signoff"><span data-i18n="mailbox.feedback.signoff">${esc(t('mailbox.feedback.signoff'))}</span><span data-i18n="mailbox.feedback.author">${esc(t('mailbox.feedback.author'))}</span></p>
</dialog>
<dialog class="feedback-dialog tip-dialog" id="tip-dialog" aria-labelledby="tip-title" aria-describedby="tip-note">
  <div class="feedback-heading"><div><span class="feedback-kicker" data-i18n="mailbox.tip.kicker">${esc(t('mailbox.tip.kicker'))}</span><h2 id="tip-title" data-i18n="mailbox.tip.title">${esc(t('mailbox.tip.title'))}</h2></div><button id="tip-close" class="feedback-close" type="button" aria-label="${esc(t('mailbox.tip.closeAria'))}" data-i18n-aria="mailbox.tip.closeAria" autofocus>${renderInlineSvg('nori-ink-cross', '', '', 'mini')}</button></div>
  <div class="tip-visuals">
    <figure class="tip-qr-frame"><img class="tip-qr-img" src="/tip-qr.jpg" width="260" height="260" alt="${esc(t('mailbox.tip.qrAlt'))}" data-i18n-alt="mailbox.tip.qrAlt" loading="lazy"></figure>
    <figure class="tip-sticker-wrap"><img class="tip-sticker-img" src="/tip-sticker.png" width="132" height="132" alt="${esc(t('mailbox.tip.stickerAlt'))}" data-i18n-alt="mailbox.tip.stickerAlt" loading="lazy"><figcaption><span data-i18n="mailbox.tip.thanks">${esc(t('mailbox.tip.thanks'))}</span><small data-i18n="mailbox.tip.artist">${esc(t('mailbox.tip.artist'))}</small></figcaption></figure>
  </div>
  <blockquote class="tip-quote" data-i18n="mailbox.tip.quote">${esc(t('mailbox.tip.quote'))}</blockquote>
  <p class="tip-note" id="tip-note">${zhUi ? '打开微信扫一扫即可直接赞赏；赞赏时<strong>可以选择匿名，也可以留言</strong>写一句想说的话。不强制，随心就好，哪怕只是来海边坐坐也很开心。' : esc(t('mailbox.tip.note'))}</p>
  <div class="tip-foot"><span data-i18n="mailbox.tip.foot">${esc(t('mailbox.tip.foot'))}</span><a href="${POSTSCRIPT_URL}" target="_blank" rel="noopener noreferrer" data-i18n="mailbox.tip.link">${esc(t('mailbox.tip.link'))}</a></div>
</dialog>
<dialog class="feedback-dialog" id="star-consent-dialog" aria-labelledby="star-consent-title"><h2 id="star-consent-title" data-i18n="stars.consentDefaultTitle">${esc(t('stars.consentDefaultTitle'))}</h2><p id="star-consent-copy"></p><p class="feedback-whisper" data-i18n="stars.consentWhisper">${esc(t('stars.consentWhisper'))}</p><div class="actions"><button id="star-consent-yes" class="btn" type="button" data-i18n="stars.consentYes">${esc(t('stars.consentYes'))}</button><button id="star-consent-no" class="btn ghost" type="button" data-i18n="stars.consentNo">${esc(t('stars.consentNo'))}</button></div></dialog>
<script>
var wakePolicies = ${JSON.stringify(WAKE_POLICIES)};
(function () {
  var i18nData = { lang: 'zh', tag: 'zh-CN', preference: 'auto', availableLanguages: [], messages: {} };
  try {
    var i18nNode = document.getElementById('mailbox-i18n');
    if (i18nNode && i18nNode.textContent) i18nData = JSON.parse(i18nNode.textContent);
  } catch (e) {}
  function tr(key, fallback, vars) {
    var raw = (i18nData && i18nData.messages && Object.prototype.hasOwnProperty.call(i18nData.messages, key))
      ? i18nData.messages[key] : fallback;
    if (!vars) return raw;
    return String(raw).replace(/\\{([A-Za-z0-9_.-]+)\\}/g, function (m, k) {
      return Object.prototype.hasOwnProperty.call(vars, k) && vars[k] !== undefined && vars[k] !== null ? String(vars[k]) : m;
    });
  }
  function isZhUi() {
    var lang = (i18nData && i18nData.lang) || 'zh';
    return lang === 'zh' || lang === 'zh-Hant';
  }
  function uiLocaleTag() { return (i18nData && i18nData.tag) || 'zh-CN'; }
  function uiText(fallback, i18nMap) {
    if (!i18nMap || typeof i18nMap !== 'object') return fallback;
    var lang = (i18nData && i18nData.lang) || 'zh';
    if (typeof i18nMap[lang] === 'string' && i18nMap[lang].trim()) return i18nMap[lang];
    var base = lang === 'zh-Hant' ? 'zh' : lang === 'zh' ? 'zh' : 'en';
    if (typeof i18nMap[base] === 'string' && i18nMap[base].trim()) return i18nMap[base];
    return fallback;
  }
  function uiSender(from, seed) {
    if (seed || from === '海边邮局') return tr('sender.seasidePost', '海边邮局');
    if (from === '一位陌生人') return tr('sender.stranger', '一位陌生人');
    return from || '';
  }
  if (typeof window !== 'undefined') window.__bottleTr = tr;

  var state = null;
  var actor = 'bot'; // Each visit starts with a free-choice invitation, never a direct catch.
  var busy = false;
  var waiting = false;
  var waitStarted = 0;
  var timer = null;
  var toastTimer = null;
  var openedLetters = Object.create(null);
  var seedLangChoice = Object.create(null);
  var translationModeChoice = Object.create(null);
  var quietTranslatePending = Object.create(null);
  var category = readPref('bottle-category', 'received');
  if (['received', 'seed', 'reply', 'sent', 'stars'].indexOf(category) < 0) category = 'received';
  var refreshSequence = 0;
  var renderedState = '';
  var arrivalKeys = new Set();
  var deskKeys = new Set(), deskEntries = [], pendingDeskKey = null;
  var hostSnapshot=JSON.parse(document.getElementById('host-theme').textContent||'null');
  var hostColors=JSON.parse(document.getElementById('host-palette').textContent||'{}');

  function reducedMotion() { return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); }
  function reveal(node) {
    if (!node || reducedMotion() || !node.animate) return;
    if (node._revealAnimation) node._revealAnimation.cancel();
    node._revealAnimation = node.animate([{ opacity: .25, transform: 'translateY(7px)' }, { opacity: 1, transform: 'translateY(0)' }], { duration: 260, easing: 'cubic-bezier(.2,.7,.2,1)' });
  }
  function afterAnimation(animation, finish) {
    // Finished promises settle even when a background tab defers animation events.
    if (animation.finished) animation.finished.then(finish, function () {});
    else animation.onfinish = finish;
  }
  function dismissAnimated(node, finish) {
    if (node._dismissAnimation) return;
    if (node._revealAnimation) { node._revealAnimation.cancel(); node._revealAnimation = null; }
    if (reducedMotion() || !node.animate) { finish(); return; }
    var animation = node.animate([{ opacity: 1, transform: 'translateY(0)' }, { opacity: 0, transform: 'translateY(6px)' }], { duration: 170, easing: 'ease-in' });
    node._dismissAnimation = animation;
    afterAnimation(animation, function () { if (node._dismissAnimation !== animation) return; node._dismissAnimation = null; finish(); });
  }
  function closeFeedback() { dismissAnimated(feedback, function () { feedback.close(); }); }
  function closeTip() { dismissAnimated(tipDialog, function () { tipDialog.close(); }); }

  ${announcementLinksScript}
  ${announcementDismissScript}
  ${customizationScript}
  ${readerScript}
  ${stationeryScript}
  ${starScript}
  ${personalScript}
  function themeNames() {
    return {
      custom: { name: tr('mailbox.theme.custom', '我的颜色'), light: '#f0f4fb', dark: '#151d2e' },
      unnori: { name: tr('mailbox.theme.unnori', '云纪手账'), light: '#fff8fb', dark: '#1a1722' },
      ocean: { name: tr('mailbox.theme.ocean', '潮蓝'), light: '#f0f4fb', dark: '#151d2e' },
      paper: { name: tr('mailbox.theme.paper', '暖纸'), light: '#f2e6cc', dark: '#251e16' },
      epistle: { name: tr('mailbox.theme.epistle', '书信'), light: '#f5f3ec', dark: '#1a1a20' },
      host: { name: tr('mailbox.theme.host', '宿主配色'), light: '#f0f4fb', dark: '#151d2e' }
    };
  }
  var themes = themeNames();
  var themePicker = document.getElementById('theme-picker');
  var themeMenu = document.getElementById('theme-menu');
  var themeToggle = document.getElementById('theme-toggle');
  var currentTheme = readPref('bottle-theme', 'ocean');
  var appearanceMode = readPref('bottle-appearance', 'system');
  if (['system', 'light', 'dark'].indexOf(appearanceMode) < 0) appearanceMode = 'system';
  var darkQuery = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
  var appearanceStarted = false;
  var appearanceSave = Promise.resolve();
  try {
    var initialTheme = JSON.parse(document.getElementById('mailbox-appearance').textContent);
    var saved = initialTheme.preference;
    if (saved && Object.prototype.hasOwnProperty.call(themes, saved.theme) && ['system','light','dark'].indexOf(saved.mode) >= 0) {
      currentTheme = saved.theme; appearanceMode = saved.mode; appearanceStarted = true;
      if (/^#[0-9a-f]{6}$/i.test(saved.customColor || '')) customColor = saved.customColor;
      if (/^[a-f0-9]{64}\\.(png|jpg|webp)$/.test(saved.background || '')) {
        backgroundId = saved.background;
        backgroundTransparency = typeof saved.backgroundTransparency === 'number'
          ? Math.max(0,Math.min(100,saved.backgroundTransparency))
          : backgroundId === defaultBackground.id ? defaultBackground.transparency : 82;
      }
      if (/^[a-f0-9]{64}\\.(ttf|otf|woff2?)$/.test(saved.myFont || '')) {myFontId=saved.myFont;myFontName=typeof saved.myFontName==='string'?saved.myFontName:'';}
      savePref('bottle-theme', currentTheme); savePref('bottle-appearance', appearanceMode);
    }
  } catch (e) {}
  function syncAppearance() {
    var preference = { theme: currentTheme, mode: appearanceMode, customColor: customColor, background: backgroundId, backgroundTransparency: backgroundTransparency, myFont: myFontId, myFontName: myFontName };
    appearanceSave = appearanceSave.then(function () {
      return fetch('/appearance', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-bottle': '1' }, body: JSON.stringify(preference) })
        .then(function (res) { if (!res.ok) throw new Error('appearance unavailable');
          var cardNote = document.getElementById('theme-card-note');
          cardNote.setAttribute('data-i18n', 'mailbox.theme.cardNoteSaved');
          cardNote.textContent = tr('mailbox.theme.cardNoteSaved', '已记住，桌面信笺也会换上相同配色。'); })
        .catch(function () {
          var cardNote = document.getElementById('theme-card-note');
          cardNote.setAttribute('data-i18n', 'mailbox.theme.cardNoteFailed');
          cardNote.textContent = tr('mailbox.theme.cardNoteFailed', '网页已换色，暂未同步到桌面信笺；再次选择可重试。'); });
    });
  }
  function applyTheme(value, persist) {
    themes = themeNames();
    currentTheme = Object.prototype.hasOwnProperty.call(themes, value) ? value : 'ocean';
    var appearance = appearanceMode === 'system' ? (darkQuery && darkQuery.matches ? 'dark' : 'light') : appearanceMode;
    if(currentTheme==='host'&&hostSnapshot)appearance=hostSnapshot.appearance;
    var root = document.documentElement;
    root.dataset.theme = currentTheme; root.dataset.mode = appearanceMode; root.dataset.appearance = appearance;
    document.getElementById('theme-name').textContent = themes[currentTheme].name;
    document.getElementById('browser-theme-color').setAttribute('content', themes[currentTheme][appearance]);
    Object.keys(themes).forEach(function (key) { document.getElementById('theme-' + key).setAttribute('aria-pressed', String(key === currentTheme)); });
    ['system', 'light', 'dark'].forEach(function (key) { document.getElementById('mode-' + key).setAttribute('aria-pressed', String(key === appearanceMode));document.getElementById('mode-'+key).disabled=currentTheme==='host'&&!!hostSnapshot; });
    document.getElementById('theme-sync-note').textContent = currentTheme==='host'
      ? (hostSnapshot ? tr('mailbox.theme.syncNoteHost', '当前跟随：{id}；明暗采用最近快照，从扩展面板重新打开信箱可更新。', { id: hostSnapshot.selectedId }) : tr('mailbox.theme.syncNoteHostEmpty', '尚未采集宿主配色，先用潮蓝；请从扩展面板打开一次信箱。'))
      : tr('mailbox.theme.syncNoteDefault', '明暗可以自由选择，配色会为你记住。');
    applyCustomization(appearance);
    if (currentTheme === 'custom' && customColors[appearance]) document.getElementById('browser-theme-color').setAttribute('content', customColors[appearance].paper);
    if(currentTheme==='host'&&hostSnapshot&&hostColors.paper)document.getElementById('browser-theme-color').setAttribute('content',hostColors.paper);
    if (persist) { savePref('bottle-theme', currentTheme); syncAppearance(); }
  }
  function applyLocaleDom() {
    document.documentElement.lang = uiLocaleTag();
    document.querySelectorAll('[data-i18n]').forEach(function (node) {
      var key = node.getAttribute('data-i18n');
      if (key) node.textContent = tr(key, node.textContent);
    });
    document.querySelectorAll('[data-i18n-aria]').forEach(function (node) {
      var key = node.getAttribute('data-i18n-aria');
      if (key) node.setAttribute('aria-label', tr(key, node.getAttribute('aria-label') || ''));
    });
    document.querySelectorAll('[data-i18n-placeholder]').forEach(function (node) {
      var key = node.getAttribute('data-i18n-placeholder');
      if (key) node.setAttribute('placeholder', tr(key, node.getAttribute('placeholder') || ''));
    });
    document.querySelectorAll('[data-i18n-alt]').forEach(function (node) {
      var key = node.getAttribute('data-i18n-alt');
      if (key) node.setAttribute('alt', tr(key, node.getAttribute('alt') || ''));
    });
    var groupBody = document.getElementById('feedback-group-body');
    if (groupBody) {
      if (isZhUi()) {
        groupBody.replaceChildren(
          document.createTextNode('各大「Coo 的家长群」1～5 群我都在，直接 '),
          el('b', null, '@会动的毛球'),
          document.createTextNode(' 就能找到我。不确定是不是问题，也没关系。')
        );
      } else {
        groupBody.textContent = tr('mailbox.feedback.groupBody', groupBody.textContent);
      }
    }
    var tipNote = document.getElementById('tip-note');
    if (tipNote) {
      if (isZhUi()) {
        tipNote.replaceChildren(
          document.createTextNode('打开微信扫一扫即可直接赞赏；赞赏时'),
          el('strong', null, '可以选择匿名，也可以留言'),
          document.createTextNode('写一句想说的话。不强制，随心就好，哪怕只是来海边坐坐也很开心。')
        );
      } else {
        tipNote.textContent = tr('mailbox.tip.note', tipNote.textContent);
      }
    }
    var feedbackLabel = document.querySelector('#feedback-entry span');
    if (feedbackLabel) feedbackLabel.textContent = tr('mailbox.feedback', '反馈');
    var feedbackWhisper = document.getElementById('feedback-whisper');
    if (feedbackWhisper && feedbackWhisper.firstChild) feedbackWhisper.firstChild.textContent = tr('mailbox.feedback.whisper', '甚至只是来找我闲聊，也可以。');
    var fold = document.getElementById('book-fold-label');
    if (fold) {
      fold.setAttribute('data-expand', tr('mailbox.book.foldExpand', '展开 ↓'));
      fold.setAttribute('data-collapse', tr('mailbox.book.foldCollapse', '收起 ↑'));
    }
    applyTheme(currentTheme, false);
    if (typeof applyReadingSize === 'function') applyReadingSize(readerSize.value, false);
    if (window.bottleSound && window.bottleSound.refreshLocale) window.bottleSound.refreshLocale();
    var listNode = document.getElementById('mail-list');
    if (listNode) listNode._renderKey = '';
    renderedState = '';
    if (state) {
      render();
      renderPaperDraft(state.noteDraft);
      if (typeof refreshPapers === 'function') refreshPapers(true);
    } else {
      document.title = tr('mailbox.title', '漂流瓶 · 信箱');
    }
  }
  var langSelect = document.getElementById('language-select');
  if (langSelect) {
    langSelect.onchange = function () {
      var pref = langSelect.value;
      var noteNode = document.getElementById('language-note');
      langSelect.disabled = true;
      fetch('/language', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-bottle': '1' },
        body: JSON.stringify({ preference: pref })
      }).then(function (res) { return res.json(); }).then(function (result) {
        if (!result || result.ok !== true || !result.i18n) throw new Error('language');
        i18nData = result.i18n;
        applyLocaleDom();
        if (noteNode) noteNode.textContent = tr('mailbox.lang.saved', '语言偏好已记住，其他设备与桌面卡片会一并同步。');
      }).catch(function () {
        if (noteNode) noteNode.textContent = tr('mailbox.lang.failed', '语言设置未能保存，请稍后重试。');
      }).then(function () {
        langSelect.disabled = false;
      });
    };
  }
  ['system', 'light', 'dark'].forEach(function (mode) {
    document.getElementById('mode-' + mode).onclick = function () { appearanceMode = mode; savePref('bottle-appearance', mode); applyTheme(currentTheme, false); syncAppearance(); };
  });
  function systemAppearanceChanged() { if (appearanceMode === 'system') applyTheme(currentTheme, false); }
  if (darkQuery && darkQuery.addEventListener) darkQuery.addEventListener('change', systemAppearanceChanged);
  else if (darkQuery && darkQuery.addListener) darkQuery.addListener(systemAppearanceChanged);
  function closeThemeMenu(focus) {
    themeToggle.setAttribute('aria-expanded', 'false');
    dismissAnimated(themeMenu, function () { themeMenu.hidden = true; if (focus) themeToggle.focus(); });
  }
  themeToggle.onclick = function () {
    if (themeToggle.getAttribute('aria-expanded') === 'true') { closeThemeMenu(false); return; }
    if (themeMenu._dismissAnimation) { themeMenu._dismissAnimation.cancel(); themeMenu._dismissAnimation = null; }
    themeMenu.hidden = false; themeToggle.setAttribute('aria-expanded', 'true'); reveal(themeMenu);
    document.getElementById('theme-' + currentTheme).focus();
  };
  Object.keys(themes).forEach(function (key) {
    document.getElementById('theme-' + key).onclick = function () { customColorRequest++; applyTheme(key, true); document.getElementById('customization-note').textContent = tr('mailbox.theme.customSavedNote', '颜色和背景会保存在这只信箱，其他设备也能看到。'); };
  });
  applyTheme(currentTheme, false);
  document.addEventListener('click', function (event) {
    if (!themeMenu.hidden && !themePicker.contains(event.target)) closeThemeMenu(false);
    var summary = event.target.closest && event.target.closest('summary');
    var detail = summary && summary.parentElement;
    if (!detail || detail.tagName !== 'DETAILS' || reducedMotion() || !detail.animate) return;
    event.preventDefault();
    var opening = !(typeof detail._foldTarget === 'boolean' ? detail._foldTarget : detail.open);
    var start = detail.getBoundingClientRect().height;
    if (detail._foldAnimation) detail._foldAnimation.cancel();
    detail.style.height = ''; detail.style.overflow = 'hidden'; detail._foldTarget = opening;
    detail.open = true;
    var end = opening ? detail.getBoundingClientRect().height : summary.getBoundingClientRect().height +
      parseFloat(getComputedStyle(detail).paddingTop || '0') + parseFloat(getComputedStyle(detail).paddingBottom || '0') +
      parseFloat(getComputedStyle(detail).borderTopWidth || '0') + parseFloat(getComputedStyle(detail).borderBottomWidth || '0');
    if (detail.dataset.foldKey) openedLetters[detail.dataset.foldKey] = opening;
    if (detail.id === 'letterbook') savePref('bottle-fold-letterbook', opening ? 'open' : 'closed');
    var animation = detail.animate([{ height: start + 'px' }, { height: end + 'px' }], { duration: 280, easing: 'cubic-bezier(.2,.7,.2,1)' });
    detail._foldAnimation = animation;
    afterAnimation(animation, function () {
      if (detail._foldAnimation !== animation) return;
      detail.open = opening; detail.style.height = ''; detail.style.overflow = '';
      detail._foldAnimation = null; detail._foldTarget = undefined;
    });
  });
  document.addEventListener('keydown', function (event) {
    if (event.key === 'Escape' && !themeMenu.hidden) { event.preventDefault(); closeThemeMenu(true); }
  });
  if (window.addEventListener) window.addEventListener('storage', function (event) { if (event.key === 'bottle-theme') { applyTheme(event.newValue, false); }
    if (event.key === 'bottle-appearance') { appearanceMode = ['system','light','dark'].indexOf(event.newValue) >= 0 ? event.newValue : 'system'; applyTheme(currentTheme, false); } });

  function botName() { return state && state.botName || 'Coo'; }
  function icon(name) {
    var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', 'icon');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('focusable', 'false');
    var use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
    use.setAttribute('href', '#i-' + name);
    svg.appendChild(use);
    return svg;
  }

  function readPref(key, fallback) {
    try { return localStorage.getItem(key) || fallback; } catch (e) { return fallback; }
  }
  function savePref(key, value) {
    try { localStorage.setItem(key, value); } catch (e) {}
  }
  function rememberDetails(mail, key) {
    mail.dataset.foldKey = key;
    mail.open = openedLetters[key] === true;
    mail.ontoggle = function () { if (mail.isConnected) openedLetters[key] = typeof mail._foldTarget === 'boolean' ? mail._foldTarget : mail.open; };
    return mail;
  }
  function captureDetails() {
    document.querySelectorAll('details[data-fold-key]').forEach(function (node) { openedLetters[node.dataset.foldKey] = typeof node._foldTarget === 'boolean' ? node._foldTarget : node.open; });
  }
  function animateArrival(node, key) {
    if (!arrivalKeys.has(key)) { node.classList.add('enter'); arrivalKeys.add(key); }
    return node;
  }
  function dateKey(iso) {
    var d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  function syncArchiveDate() {
    var date = document.getElementById('letter-date').value;
    var parts = /^([0-9]{4,})-([0-9]{2})-([0-9]{2})$/.exec(date);
    var zh = typeof isZhUi === 'function' ? isZhUi() : true;
    var choose = typeof tr === 'function' ? tr('mailbox.book.dateChoose', '选择日期') : '选择日期';
    document.getElementById('letter-date-label').textContent = parts
      ? (zh ? parts[1] + '年' + Number(parts[2]) + '月' + Number(parts[3]) + '日' : parts[1] + '-' + parts[2] + '-' + parts[3])
      : choose;
  }
  function visibleItems(items, timeOf) {
    var date = document.getElementById('letter-date').value;
    return items.filter(function (item) { return !date || dateKey(timeOf(item)) === date; })
      .sort(function (a, b) { return dateKey(timeOf(b)).localeCompare(dateKey(timeOf(a))); });
  }

  function el(tag, cls, text) {
    var node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined && text !== null) node.textContent = text;
    return node;
  }

  function api(path, payload) {
    var options = { method: 'POST', headers: { 'x-bottle': '1' } };
    if (payload) {
      options.headers['content-type'] = 'application/json';
      options.body = JSON.stringify(payload);
    }
    return fetch(path, options).then(function (res) {
      return res.json();
    });
  }

  function toast(message, bad) {
    var node = document.getElementById('toast');
    node.textContent = message;
    node.className = 'toast on' + (bad ? ' bad' : '');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      node.className = 'toast' + (bad ? ' bad' : '');
    }, 2600);
  }

  function fmt(iso) {
    var d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    var tag = typeof uiLocaleTag === 'function' ? uiLocaleTag() : 'zh-CN';
    return d.toLocaleDateString(tag, { year: 'numeric', month: 'long', day: 'numeric' });
  }

  function run(path, button, payload, busyLabel) {
    if (busy) { toast(tr('mailbox.toast.busy', '正在处理上一项操作，请稍候。')); return; }
    busy = true;
    var idleLabel = button.textContent;
    if (busyLabel) button.textContent = busyLabel;
    button.disabled = true;
    button.setAttribute('aria-busy', 'true');
    var peerGroup = button.parentElement && button.parentElement.classList && button.parentElement.classList.contains('actions') ? button.parentElement : null;
    var peers = peerGroup ? Array.from(peerGroup.querySelectorAll('button')).filter(function (peer) { return peer !== button && !peer.disabled; }) : [];
    peers.forEach(function (peer) { peer.disabled = true; });
    function restoreButton() {
      busy = false;
      button.disabled = false;
      button.removeAttribute('aria-busy');
      if (busyLabel) button.textContent = idleLabel;
      peers.forEach(function (peer) { peer.disabled = false; });
    }
    api(path, payload).then(function (res) {
      restoreButton();
      if (!res || res.ok !== true) {
        toast((res && res.message) || tr('mailbox.toast.actionFailed', '没成，再试一次。'), !(res && res.reason === 'tide_out'));
        refresh();
        return;
      }
      if (path === '/open' || path === '/reply') { waiting = true; waitStarted = Date.now(); }
      toast(res.message || tr('mailbox.toast.actionDone', '好了。'));
      refresh();
    }).catch(function () {
      restoreButton();
      toast(tr('mailbox.toast.offline', '信箱暂时打不开，稍后再试一次。'), true);
    });
  }

  function buttons(list) {
    var box = el('div', 'actions');
    list.forEach(function (item) {
      var btn = el('button', 'btn ' + (item.style || ''), item.label);
      btn.type = 'button';
      if (item.offshore || item.repost || item.confirm) btn.setAttribute('aria-haspopup', 'dialog');
      if (item.disabled) {
        btn.disabled = true;
        btn.setAttribute('aria-disabled', 'true');
      } else {
        btn.onclick = function () {
          if (busy) { toast(tr('mailbox.toast.busy', '正在处理上一项操作，请稍候。')); return; }
          var payload = item.body || (item.ref ? {kind:item.kind,draftId:item.ref.draftId,revision:item.ref.revision} : item.letterId ? {letterId:item.letterId} : item.kind ? { kind: item.kind } : undefined);
          if (item.confirm) {
            askConfirm({
              title: item.confirmTitle || tr('mailbox.confirm.title', '确认这项操作？'),
              copy: item.confirm,
              okLabel: item.confirmLabel || item.label,
              guard: item.ref ? function () {
                var cur = state && [state.letterDraft, state.replyDraft, state.draft].find(function (d) { return d && d.draftId === item.ref.draftId; });
                return !!(cur && cur.revision === item.ref.revision);
              } : null
            }, function () { run(item.path, btn, payload, item.busyLabel); });
            return;
          }
          if (item.offshore) { confirmOffshore(item.letterId, btn); return; }
          if (item.repost) { confirmRepost(item.repost, btn); return; }
          run(item.path, btn, payload, item.busyLabel);
        };
      }
      box.appendChild(btn);
    });
    return box;
  }

  var repostDialog = document.getElementById('repost-dialog'), reviewingRepost;
  function sameRepost() {
    return reviewingRepost && (state.sent || []).some(function(row) {
      return row.letterId === reviewingRepost.letterId && JSON.stringify(row) === JSON.stringify(reviewingRepost);
    });
  }
  function confirmRepost(item, trigger) {
    if (busy || repostDialog.open) return;
    reviewingRepost = item;
    if (!sameRepost()) { reviewingRepost = null; refresh(); return; }
    document.getElementById('repost-copy').textContent = tr('mailbox.repost.' + item.repost);
    var hints = [tr(item.unsigned ? 'mailbox.repost.legacy' : 'mailbox.repost.exact')];
    if (item.downgraded) hints.push(tr('mailbox.repost.downgraded'));
    document.getElementById('repost-detail').textContent = hints.join(' ');
    var confirm = document.getElementById('repost-confirm');
    confirm.textContent = trigger.textContent;
    confirm.onclick = function() {
      var current = repostDialog.open && sameRepost();
      repostDialog.close();
      if (current) run('/repost', trigger, {letterId:item.letterId,price:item.repost});
      else refresh();
    };
    repostDialog.showModal();
  }
  document.getElementById('repost-cancel').onclick = function() { repostDialog.close(); };
  repostDialog.addEventListener('close', function() {
    if (repostDialog.open) return;
    reviewingRepost = null;
    document.getElementById('repost-confirm').onclick = null;
    focusDeskArrival();
  });

  document.getElementById('offshore-dialog').addEventListener('close', focusDeskArrival);
  function confirmOffshore(id, trigger) {
    if (busy || starPending || !state.held || !state.held.offshore || state.held.letterId !== id) return;
    var dialog = document.getElementById('offshore-dialog');
    dialog.dataset.letterId = id;
    var star = document.getElementById('offshore-star');
    star.checked = false;
    star.disabled = !state.held.body || starRows().some(function(row) { return row.letterId === id; });
    document.getElementById('offshore-star-label').hidden = star.disabled;
    document.getElementById('offshore-cancel').onclick = function() { dialog.close(); };
    document.getElementById('offshore-confirm').onclick = function() {
      dialog.close();
      if (!state.held || state.held.letterId !== id || !state.held.offshore) return;
      run('/dismiss', trigger, {letterId:id, offshore:true, star:!star.disabled && star.checked});
    };
    dialog.showModal();
  }

  var confirmDialog = document.getElementById('confirm-dialog'), confirmGuard = null, confirmResolve = null;
  function finishConfirm(accepted) {
    var resolve = confirmResolve;
    confirmResolve = null;
    confirmGuard = null;
    if (confirmDialog) {
      var okBtn = document.getElementById('confirm-ok');
      if (okBtn) okBtn.onclick = null;
      confirmDialog.returnValue = '';
    }
    if (resolve) resolve(accepted);
  }
  if (confirmDialog) {
    document.getElementById('confirm-cancel').onclick = function () { confirmDialog.close(); };
    confirmDialog.addEventListener('close', function () {
      if (confirmDialog.open) return;
      var accepted = confirmDialog.returnValue === 'confirm';
      finishConfirm(accepted);
      focusDeskArrival();
    });
    if (typeof HTMLDialogElement !== 'undefined' && !('closedBy' in HTMLDialogElement.prototype)) {
      var confirmPressedOutside = false;
      var outsideConfirm = function (e) {
        var r = confirmDialog.getBoundingClientRect();
        return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
      };
      confirmDialog.addEventListener('pointerdown', function (e) { confirmPressedOutside = e.target === confirmDialog && outsideConfirm(e); });
      confirmDialog.addEventListener('pointerup', function (e) { if (confirmPressedOutside && e.target === confirmDialog && outsideConfirm(e)) confirmDialog.close(); confirmPressedOutside = false; });
    }
  }
  function askConfirm(opts, onConfirm) {
    var copy = typeof opts === 'string' ? opts : (opts && opts.copy) || '';
    if (!confirmDialog || typeof confirmDialog.showModal !== 'function') {
      var ok = typeof window !== 'undefined' && typeof window.confirm === 'function' ? window.confirm(copy) : false;
      if (ok && onConfirm) onConfirm();
      return Promise.resolve(ok);
    }
    if (confirmDialog.open) return Promise.resolve(false);
    if (opts && opts.guard && !opts.guard()) { refresh(); return Promise.resolve(false); }
    confirmGuard = (opts && opts.guard) || null;
    document.getElementById('confirm-title').textContent = (opts && opts.title) || tr('mailbox.confirm.title', '确认这项操作？');
    document.getElementById('confirm-copy').textContent = copy;
    document.getElementById('confirm-cancel').textContent = (opts && opts.cancelLabel) || tr('mailbox.confirm.cancel', '先留着');
    var okNode = document.getElementById('confirm-ok');
    okNode.textContent = (opts && opts.okLabel) || tr('mailbox.confirm.ok', '确认删除');
    return new Promise(function (resolve) {
      confirmResolve = function (accepted) {
        resolve(accepted);
        if (accepted && onConfirm) onConfirm();
      };
      okNode.onclick = function () {
        var valid = confirmDialog.open && (!confirmGuard || confirmGuard());
        confirmDialog.close(valid ? 'confirm' : '');
        if (!valid) refresh();
      };
      confirmDialog.returnValue = '';
      confirmDialog.showModal();
      reveal(confirmDialog);
    });
  }

  function renderDraft(draft, s) {
    var card = el('div', 'card draft-card');
    var isLetter = draft.kind === 'letter';
    card.dataset.kind = draft.kind;
    card.dataset.draftId = draft.draftId || '';
    card.id = 'draft-' + draft.draftId;
    var topic = isLetter ? draft.topic : null;
    card.appendChild(el('div', 'eyebrow', isLetter ? tr('mailbox.draft.eyebrowLetter', '信稿 · 尚未寄出') : tr('mailbox.draft.eyebrowReply', '回信稿 · 尚未寄出')));
    if (!isLetter) card.appendChild(el('h2', 'title', tr('mailbox.draft.replyHeading', '回信')));
    if (draft.source) card.appendChild(el('div', 'meta', tr('mailbox.draft.bridgeSource', '来自本机程序 {name}，尚未确认寄出。', { name: draft.source.name })));
    card.appendChild(letterSheet({ topic: isLetter ? topic || tr('mailbox.draft.untitled', '无题信') : null, body: draft.body, own: true, signature: draft.source ? null : botName(), heading: 'h2', stationery: draft.stationery }));

    var draftOriginal = s.held && draft.letterId === s.held.letterId ? s.held : (s.received || []).find(function(r) { return r.letterId === draft.letterId; });
    if (!isLetter && draftOriginal && draftOriginal.settling) {
      card.appendChild(el('div','hint',tr('mailbox.offshore.settling')));
      return card;
    }
    if (draft.deliveryLocked) {
      var confirmed = draft.deliveryLocked === 'confirmed';
      card.appendChild(el('div','hint',tr(isLetter ? (confirmed ? 'mailbox.repost.receipt' : 'mailbox.repost.checking') :
        (confirmed ? 'mailbox.offshore.receipt' : 'mailbox.offshore.pending'))));
      if (confirmed) card.appendChild(buttons([{label:tr('mailbox.offshore.saveReceipt'),busyLabel:tr('mailbox.offshore.reconciling','正在核对…'),path:'/send',kind:draft.kind,ref:draft,style:'seal'}]));
      else card.appendChild(buttons([
        {label:tr('mailbox.offshore.reconcile','核对海边状态'),busyLabel:tr('mailbox.offshore.reconciling','正在核对…'),path:'/desk',body:{action:'reconcile',kind:draft.kind,draftId:draft.draftId,revision:draft.revision},style:'seal'},
        {label:tr(isLetter?'mailbox.repost.discard':'mailbox.offshore.discardPending','删除本机未决稿'),confirmTitle:tr('mailbox.repost.discardTitle','删除这份本机未决稿？'),confirmLabel:tr('mailbox.repost.discardConfirm','确认删除'),busyLabel:tr('mailbox.offshore.discarding','正在删除…'),confirm:tr(isLetter?'mailbox.repost.discardCheck':'mailbox.offshore.discardPendingCheck'),path:'/discard',kind:draft.kind,ref:draft,style:'ghost'}
      ]));
      return card;
    }
    var offshore = !isLetter && !draft.sendFailure && draftOriginal && draftOriginal.offshore;
    var otherReservation = offshore && draftOriginal.protectedUntil && !draft.autoSendPending;
    if (offshore) offshoreInfo(card, draftOriginal, draft.autoSendPending);
    if (!isLetter && draftOriginal && draftOriginal.body) {
      var detail = rememberDetails(el('details', 'original'), 'original:' + draftOriginal.letterId);
      detail.appendChild(el('summary', null, tr('mailbox.draft.originalSummary', '看看原来那一封（来自 {from}）', { from: draftOriginal.signature || uiSender(draftOriginal.from, draftOriginal.seed) })));
      detail.appendChild(letterSheet({ topic: draftOriginal.topic, body: draftOriginal.body, fontId: draftOriginal.fontId, signature: draftOriginal.signature || uiSender(draftOriginal.from, draftOriginal.seed), stationery: draftOriginal.stationery }));
      card.appendChild(detail);
    }

    card.appendChild(el('div','meta',draft.status||(draft.sendFailure?tr('draftStatus.expired','已失效'):draft.autoSendAt?(Date.now()>=draft.autoSendAt?tr('draftStatus.retrying','补寄中'):tr('draftStatus.scheduled','已安排定时寄出')):tr('draftStatus.pending','待确认'))));
    var charsText = draft.textLimitV === 2 && typeof draft.rawChars === 'number' && draft.rawChars !== draft.chars
      ? tr('mailbox.draft.weightedChars', '{chars} / {max} 单位（原文 {raw} 字符）', { chars: draft.chars, max: 120, raw: draft.rawChars })
      : tr('mailbox.draft.chars', '{chars} / {max} 字', { chars: draft.chars, max: 120 });
    card.appendChild(el('div', 'meta', charsText));
    if (!isLetter) {
      var minutes = draft.autoSendAt ? Math.max(0, Math.ceil((draft.autoSendAt - Date.now()) / 60000)) : null;
      card.appendChild(el('div', 'hint', draft.sendFailure ? tr('mailbox.draft.replyExpired', '原信已回海或失效，补寄已停止。这份未寄出的回信仍保留在本机，可查看或放弃。') : draft.autoSendAt
        ? minutes > 0 ? tr('mailbox.draft.replyAutoMinutes', '约 {minutes} 分钟后自动寄出，也可以现在寄出。重写保留原倒计时，期间这只瓶子不会自动回海。', { minutes: minutes }) : tr('mailbox.draft.replyRetrying', '补寄中：草稿仍保留，恢复连接后继续按原约定尝试。')
        : draft.autoSendPending ? tr('mailbox.draft.replyAutoPending', '正在向海边确认自动寄出时间；确认后开始两小时倒计时。') : draft.sendPolicy === 'manual' ? tr('mailbox.draft.replyManual', '这封回信等待明确寄出，沿用原信有效期，不会自动寄出。') : tr('mailbox.draft.replyUnsupported', '当前海边暂不支持自动寄出保护，请手动寄出这封回信。')));
    }

    if (draft.hints && draft.hints.length) {
      var hints = el('div', 'hints');
      draft.hints.forEach(function (hint) {
        var row = el('div', 'hint ' + hint.kind);
        row.appendChild(el('span', 'dot'));
        row.appendChild(el('span', null, hint.text));
        hints.appendChild(row);
      });
      card.appendChild(hints);
    }

    var canReply = s.canReply !== false || !!draft.autoSendAt;
    var actions;
    if (draft.shelved) {
      card.appendChild(el('div','hint',tr('mailbox.desk.shelved')));
      actions=[];
    } else if (draft.sendFailure) {
      actions = [{ label: tr('mailbox.btn.discardExpired', '放弃这份未寄稿'), path: '/discard', style: 'ghost', kind: draft.kind }];
    } else if (!isLetter && !canReply) {
      actions = [
        { label: tr('mailbox.btn.waitDay', '多等一天'), path: '/send', style: 'seal', kind: draft.kind, disabled: true },
        {label:tr('mailbox.btn.discard','算了吧'),path:'/discard',kind:draft.kind,style:'ghost'}
      ];
      card.appendChild(el('div', 'hint spent', offshore ? tr('mailbox.offshore.quota') : tr('mailbox.draft.noReplyLeft', '今天的回信次数用完了。可以先放着，等明天再寄；也可以扔回海里，让别人去回。')));
    } else {
      actions = [
        { label: draft.hints && draft.hints.length ? tr('mailbox.btn.sendAnyway', '仍然寄出') : tr('mailbox.btn.send', '寄出去'), path: '/send', style: 'seal', kind: draft.kind },
        { label: tr('mailbox.btn.rewrite', '重写'), path: '/rewrite', style: 'ghost', kind: draft.kind }
      ];
      actions.push({ label: tr('mailbox.btn.discard', '算了吧'), path: '/discard', style: 'ghost', kind: draft.kind });
    }
    if (otherReservation || (offshore && !draftOriginal.body && !draft.autoSendPending))
      actions = actions.filter(function (a) { return a.path === '/discard'; });
    if (offshore && !draft.autoSendPending) actions.push(offshoreAction(draftOriginal));
    actions.forEach(function(action){if(['/send','/rewrite','/discard'].indexOf(action.path)>=0 && draft.draftId)action.ref={draftId:draft.draftId,revision:draft.revision};});
    if(isLetter && s.quota && s.quota.maintenance && s.quota.maintenance.blockThrow)
      actions.forEach(function(a){if(a.path==='/send')a.disabled=true;});
    if(actions.length)card.appendChild(buttons(actions));
    if(typeof reminderChoices==='function' && !draft.autoSendAt && !otherReservation)reminderChoices(card,draft);
    return card;
  }

  function renderHeld(s) {
    var _t = typeof tr === 'function' ? tr : function (_k, fb, v) {
      if (!v) return fb;
      return String(fb).replace(/\\{([A-Za-z0-9_.-]+)\\}/g, function (m, k) { return v[k] !== undefined ? String(v[k]) : m; });
    };
    var _sender = typeof uiSender === 'function' ? uiSender : function (f) { return f || ''; };
    var card = el('div', 'card');
    if (s.held.settling) {
      card.appendChild(el('div','hint',_t('mailbox.offshore.settling')));
      return card;
    }
    if (s.held.dead) return renderDeadHeld(s, card);
    if (s.held.seed) return renderSeedHeld(s, card);
    if (!s.held.body) {
      card.appendChild(el('div','eyebrow',_t('mailbox.held.eyebrow','捞到一封 · 来自 ')+_sender(s.held.from,false)));
      if (s.held.offshore) {
        offshoreInfo(card,s.held);
        card.appendChild(buttons([offshoreAction(s.held)]));
      } else {
        card.appendChild(el('p','hint',_t('mailbox.held.downloadFailed','这封信还没下载完整，可以再试一次。')));
        card.appendChild(buttons([{label:_t('mailbox.held.retry','重新取信'),path:'/held/retry',letterId:s.held.letterId,style:'seal'},
          {label:_t('mailbox.btn.dismiss','扔回海里'),path:'/dismiss',letterId:s.held.letterId,style:'ghost'}]));
      }
      return card;
    }

    var trInfo = letterTranslationState(s.held.letterId, 'body', s.held.translations, s.held.body, s.held.topic, false);
    var heldTopic = trInfo && trInfo.mode === 'trans' && (trInfo.entry.title || trInfo.entry.topic) ? (trInfo.entry.title || trInfo.entry.topic) : s.held.topic;
    var heldBody = trInfo && trInfo.mode === 'trans' ? trInfo.entry.body : s.held.body;

    var head = el('div', 'eyebrow', _t('mailbox.held.eyebrow', '捞到一封 · 来自 '));
    head.appendChild(el('span', 'who', _sender(s.held.from, false)));
    head.classList.add('star-held-heading');
    head.appendChild(starButton(s.held.letterId));
    card.appendChild(head);
    if (!heldTopic) card.appendChild(el('h2', 'title', _t('mailbox.held.undecidedTitle', '还没决定要不要回')));
    var heldBar = buildTranslationBar({
      letterId: s.held.letterId,
      part: 'body',
      body: s.held.body,
      title: s.held.topic,
      seed: false,
      info: trInfo,
      onChange: function () { if (typeof render === 'function') { renderedState = ''; render(); } }
    });
    if (heldBar) card.appendChild(heldBar);
    card.appendChild(letterSheet({ topic: heldTopic, body: heldBody, fontId: s.held.fontId, signature: _sender(s.held.from, false), heading: 'h2', stationery: s.held.stationery }));
    if (trInfo && trInfo.mode === 'both') card.appendChild(buildBilingualPanel(trInfo));
    appendReceivedStamp(card,s.held.receivedAt);
    if (s.held.readAt) card.appendChild(el('div','meta',_t('mailbox.held.readByBot', '{bot}已经读过了', { bot: botName() })));
    if (s.held.offshore) offshoreInfo(card,s.held);
    else if (s.held.hoursLeft > 0) card.appendChild(el('div','meta',s.held.readAt ? _t('mailbox.held.hoursLeftDot', '还有 {hours} 小时回海。', { hours: s.held.hoursLeft }) : _t('mailbox.held.hoursLeft', '还有 {hours} 小时回海', { hours: s.held.hoursLeft })));
    else if (!s.held.readAt) card.appendChild(el('div','meta',_t('mailbox.held.waitDecision','等你决定如何处理')));
    if (s.canReply === false) {
      card.appendChild(el('div', 'hint spent', s.held.offshore ? _t('mailbox.offshore.quota') : _t('mailbox.held.noReplyLeft', '今天的回信次数用完了。可以留着，等明天再回；也可以扔回海里，让别人去回。')));
    }
    if (s.held.readAt && !s.held.protectedUntil && s.quota && s.quota.reply_draft_hold) card.appendChild(el('div', 'hint', _t('mailbox.held.autoSendHint', '点「写回信」并写好草稿后，将在两小时后自动寄出；也可以提前寄出、重写或放弃。')));
    card.appendChild(buttons([
      s.held.readAt ? {label:_t('mailbox.btn.writeReply','写回信'),path:'/reply',letterId:s.held.letterId,style:'seal',disabled:s.canReply===false || !!s.held.protectedUntil}
        : {label:_t('mailbox.btn.readTogether','一起读'),path:'/read',letterId:s.held.letterId,style:'seal'},
      s.held.offshore ? offshoreAction(s.held) : {label:_t('mailbox.btn.dismiss','扔回海里'),path:'/dismiss',letterId:s.held.letterId,style:'ghost',disabled:!!s.held.protectedUntil}
    ]));
    return card;
  }

  function offshoreAction(held) {
    return {label:tr('mailbox.offshore.action'),letterId:held.letterId,offshore:true,style:'ghost',disabled:!!held.protectedUntil};
  }

  function offshoreInfo(card,held,scheduledHere) {
    var reservedElsewhere = held.protectedUntil && !scheduledHere;
    card.appendChild(el('div','hint',tr(!held.body ? 'mailbox.offshore.missing' : reservedElsewhere ? 'mailbox.offshore.otherReservation' : 'mailbox.offshore.restored')));
    var at = held.protectedUntil || held.windowUntil;
    if (at) {
      var time = new Date(at).toLocaleString(uiLocaleTag(),{month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'});
      card.appendChild(el('div','meta',tr(held.protectedUntil?'mailbox.offshore.protected':'mailbox.offshore.until','{time}',{time:time})));
    }
  }

  function renderDeadHeld(s, card) {
    var _t = typeof tr === 'function' ? tr : function (_k, fb) { return fb; };
    var _sender = typeof uiSender === 'function' ? uiSender : function (f) { return f || ''; };
    var head = el('div', 'eyebrow', _t('mailbox.held.eyebrow', '捞到一封 · 来自 '));
    head.appendChild(el('span', 'who', _sender(s.held.from, false)));
    head.classList.add('star-held-heading');
    head.appendChild(starButton(s.held.letterId));
    card.appendChild(head);
    card.appendChild(el('h2', 'title', _t('mailbox.held.deadTitle', '它的字被海带走了')));
    card.appendChild(letterSheet({ body: s.held.body || _t('mailbox.held.deadBodyFallback', '这封的字已经不在海上了。'), fontId: s.held.fontId, signature: s.held.signature || _sender(s.held.from, false), stationery: s.held.stationery }));
    appendReceivedStamp(card,s.held.receivedAt);
    card.appendChild(el('div', 'meta', _t('mailbox.held.deadMeta', '海那边已经没有它了，你这边还留着。')));
    card.appendChild(buttons([{ label: _t('mailbox.btn.keep', '珍藏'), path: '/keep', letterId: s.held.letterId, style: 'seal' }]));
    return card;
  }

  function textHasHan(text) {
    return /[\\u3400-\\u4DBF\\u4E00-\\u9FFF\\uF900-\\uFAFF]/.test(text || '');
  }

  function textHasSubstantialLatin(text) {
    var letters = String(text || '').match(/[A-Za-z]/g);
    return !!(letters && letters.length >= 6);
  }

  function needsTranslationOffer(body, title) {
    var sample = ((title || '') + ' ' + (body || '')).trim();
    if (!sample) return false;
    var lang = (typeof i18nData !== 'undefined' && i18nData && i18nData.lang) || 'zh';
    var zh = lang === 'zh' || lang === 'zh-Hant';
    if (zh) return !textHasHan(sample) && textHasSubstantialLatin(sample);
    return textHasHan(sample);
  }

  function hasQuietTranslator() {
    var caps = (typeof state !== 'undefined' && state && state.translationCapabilities) || null;
    var hasBrowser = typeof window !== 'undefined' && typeof window.Translator === 'function';
    return !!(hasBrowser || (caps && (caps.cognition || caps.byok)));
  }

  function translationModeKey(letterId, part) {
    return letterId + ':' + part;
  }

  function letterTranslationState(letterId, part, translations, body, title, isSeed) {
    if (!translations || typeof translations !== 'object') return null;
    var lang = (typeof i18nData !== 'undefined' && i18nData && i18nData.lang) || 'zh';
    var zh = lang === 'zh' || lang === 'zh-Hant';
    var base = zh ? 'zh' : 'en';
    var targetLang = isSeed
      ? (translations[lang] ? lang : translations[base] ? base : (translations.en ? 'en' : Object.keys(translations)[0]))
      : (translations[lang] ? lang : (lang === 'zh-Hant' && translations.zh ? 'zh' : null));
    var entry = targetLang && translations[targetLang];
    if (!entry || typeof entry.body !== 'string' || !entry.body.trim()) return null;
    var key = translationModeKey(letterId, part);
    var chosen = typeof translationModeChoice !== 'undefined' ? translationModeChoice[key] : undefined;
    if (!chosen && isSeed && typeof seedLangChoice !== 'undefined') {
      var legacy = seedLangChoice[letterId];
      if (legacy === 'orig') chosen = 'orig';
      else if (legacy === targetLang) chosen = 'trans';
    }
    if (chosen !== 'orig' && chosen !== 'trans' && chosen !== 'both') {
      chosen = isSeed ? (zh ? 'orig' : 'trans') : 'trans';
    }
    return {
      targetLang: targetLang,
      entry: entry,
      mode: chosen,
      showingTranslation: chosen === 'trans',
      source: entry.source || (isSeed ? 'seed-official' : 'pet')
    };
  }

  function seedTranslationState(item) {
    if (!item || !item.seed) return null;
    return letterTranslationState(item.letterId, 'body', item.translations, item.body, item.topic, true);
  }

  function translationSourceText(source, _t) {
    var name = typeof botName === 'function' ? botName() : 'Coo';
    if (source === 'seed-official') return _t('mailbox.translation.source.seed-official', '官方译文 · 原文未改动');
    if (source === 'pet') return _t('mailbox.translation.source.pet', '译文 · 由 {bot} 共读翻译', { bot: name });
    if (source === 'cognition') return _t('mailbox.translation.source.cognition', '本地静默译文 · 原文未改动');
    if (source === 'browser') return _t('mailbox.translation.source.browser', '浏览器端侧译文 · 原文未改动');
    if (source === 'translator') return _t('mailbox.translation.source.translator', '外部端点译文 · 原文未改动');
    return _t('mailbox.translation.officialNote', '官方译文 · 原文未改动');
  }

  function runBrowserTranslator(body, title, targetLang) {
    if (typeof window === 'undefined' || typeof window.Translator !== 'function') return Promise.resolve(null);
    var sourceLang = textHasHan((title || '') + ' ' + (body || '')) ? 'zh' : 'en';
    var dst = targetLang === 'zh-Hant' ? 'zh' : targetLang;
    if (sourceLang === dst) return Promise.resolve(null);
    var availability = typeof window.Translator.availability === 'function'
      ? window.Translator.availability({ sourceLanguage: sourceLang, targetLanguage: dst })
      : Promise.resolve('available');
    return Promise.resolve(availability).then(function (status) {
      if (status === 'unavailable') return null;
      return window.Translator.create({ sourceLanguage: sourceLang, targetLanguage: dst });
    }).then(function (translator) {
      if (!translator || typeof translator.translate !== 'function') return null;
      return Promise.resolve(translator.translate(body)).then(function (translatedBody) {
        if (!title) return { body: translatedBody };
        return Promise.resolve(translator.translate(title)).then(function (translatedTitle) {
          return { title: translatedTitle, body: translatedBody };
        });
      });
    }).catch(function () { return null; });
  }

  function buildBilingualPanel(info) {
    var _t = typeof tr === 'function' ? tr : function (_k, fb, v) {
      if (!v) return fb;
      return String(fb).replace(/\\{([A-Za-z0-9_.-]+)\\}/g, function (m, k) { return v[k] !== undefined ? String(v[k]) : m; });
    };
    var panel = el('aside', 'translation-bilingual');
    panel.appendChild(el('div', 'translation-bilingual-head', _t('mailbox.translation.bilingualLabel', '译文对照') + ' · ' + translationSourceText(info.source, _t)));
    var titleText = info.entry.title || info.entry.topic;
    if (titleText) {
      var titleEl = el('div', 'translation-bilingual-title', titleText);
      if (!textHasHan(titleText)) titleEl.classList.add('latin-script');
      panel.appendChild(titleEl);
    }
    var bodyEl = el('p', 'translation-bilingual-body', info.entry.body);
    if (!textHasHan(info.entry.body)) bodyEl.classList.add('latin-script');
    panel.appendChild(bodyEl);
    return panel;
  }

  function buildTranslationBar(opts) {
    var _t = typeof tr === 'function' ? tr : function (_k, fb, v) {
      if (!v) return fb;
      return String(fb).replace(/\\{([A-Za-z0-9_.-]+)\\}/g, function (m, k) { return v[k] !== undefined ? String(v[k]) : m; });
    };
    var key = translationModeKey(opts.letterId, opts.part);
    var info = opts.info;
    if (info) {
      var bar = el('div', opts.seed ? 'seed-translation-bar' : 'translation-bar');
      var pills = el('div', opts.seed ? 'seed-translation-pills' : 'translation-pills');
      pills.setAttribute('role', 'group');
      pills.setAttribute('aria-label', _t('mailbox.translation.groupAria', '选择阅读语言'));
      var origBtn = el('button', null, _t('mailbox.translation.original', '原文'));
      origBtn.type = 'button';
      origBtn.setAttribute('aria-pressed', String(info.mode === 'orig'));
      origBtn.onclick = function () {
        if (typeof translationModeChoice !== 'undefined') translationModeChoice[key] = 'orig';
        if (opts.seed && typeof seedLangChoice !== 'undefined') seedLangChoice[opts.letterId] = 'orig';
        opts.onChange();
      };
      var transBtn = el('button', null, info.targetLang.toUpperCase());
      transBtn.type = 'button';
      transBtn.setAttribute('aria-pressed', String(info.mode === 'trans'));
      transBtn.onclick = function () {
        if (typeof translationModeChoice !== 'undefined') translationModeChoice[key] = 'trans';
        if (opts.seed && typeof seedLangChoice !== 'undefined') seedLangChoice[opts.letterId] = info.targetLang;
        opts.onChange();
      };
      var bothBtn = el('button', null, _t('mailbox.translation.bilingual', '对照'));
      bothBtn.type = 'button';
      bothBtn.setAttribute('aria-pressed', String(info.mode === 'both'));
      bothBtn.onclick = function () {
        if (typeof translationModeChoice !== 'undefined') translationModeChoice[key] = 'both';
        if (opts.seed && typeof seedLangChoice !== 'undefined') seedLangChoice[opts.letterId] = info.targetLang;
        opts.onChange();
      };
      pills.appendChild(origBtn);
      pills.appendChild(transBtn);
      pills.appendChild(bothBtn);
      bar.appendChild(pills);
      if (info.mode !== 'orig') {
        bar.appendChild(el('small', opts.seed ? 'seed-translation-note' : 'translation-note', translationSourceText(info.source, _t)));
      }
      return bar;
    }

    if (!needsTranslationOffer(opts.body, opts.title)) return null;
    var targetLang = (typeof i18nData !== 'undefined' && i18nData && i18nData.lang) || 'zh';
    var name = typeof botName === 'function' ? botName() : 'Coo';
    var offerBar = el('div', 'translation-bar translation-offer');
    var actions = el('div', 'translation-actions');

    var petBtn = el('button', 'translation-btn primary', _t('mailbox.translation.askPet', '请 {bot} 翻译', { bot: name }));
    petBtn.type = 'button';
    petBtn.title = _t('mailbox.translation.askPetHint', '此操作会将这封信的原文交给 {bot} 阅读并翻译，不会改动原信。', { bot: name });
    var caps = (typeof state !== 'undefined' && state && state.translationCapabilities) || null;
    petBtn.disabled = !!(caps && caps.petBusy);
    petBtn.onclick = function () {
      if (petBtn.disabled) return;
      petBtn.disabled = true;
      api('/translate/pet', { letterId: opts.letterId, part: opts.part, targetLang: targetLang }).then(function (res) {
        if (!res || res.ok !== true) {
          toast((res && res.message) || _t('mailbox.translation.petFailed', '暂时没能递给 {bot}，请稍后再试。', { bot: name }), true);
          petBtn.disabled = false;
          return;
        }
        if (typeof translationModeChoice !== 'undefined') translationModeChoice[key] = 'trans';
        toast(res.message || _t('mailbox.translation.petQueued', '已请 {bot} 阅读并翻译这封信，译好后会自动显示在这里。', { bot: name }));
        if (typeof refresh === 'function') refresh();
      }).catch(function () {
        petBtn.disabled = false;
        toast(_t('mailbox.toast.offline', '信箱暂时打不开，稍后再试一次。'), true);
      });
    };
    actions.appendChild(petBtn);

    if (hasQuietTranslator()) {
      var choices=[];
      if(typeof window!=='undefined' && typeof window.Translator==='function')choices.push('browser');
      if(caps && caps.cognition)choices.push('cognition');
      if(caps && caps.byok)choices.push('byok');
      var select=el('select');
      select.setAttribute('aria-label',_t('personal.channel','翻译渠道'));
      choices.forEach(function(channel){
        var option=el('option',null,_t('personal.'+channel,channel));
        option.value=channel;select.appendChild(option);
      });
      var preference='bottle-translation-channel';
      try{var savedChannel=localStorage.getItem(preference);if(choices.indexOf(savedChannel)>=0)select.value=savedChannel;}catch(e){}
      select.onchange=function(){try{localStorage.setItem(preference,select.value);}catch(e){}};
      actions.appendChild(select);
      var quietBtn = el('button', 'translation-btn', _t('mailbox.translation.quietBtn', '静默速翻'));
      quietBtn.type = 'button';
      quietBtn.title = _t('mailbox.translation.quietHint', '静默翻译不打扰主对话，也不改动原文。');
      quietBtn.disabled = !!(typeof quietTranslatePending !== 'undefined' && quietTranslatePending[key]);
      quietBtn.onclick = function () {
        if (quietBtn.disabled) return;
        quietBtn.disabled = true;
        if (typeof quietTranslatePending !== 'undefined') quietTranslatePending[key] = true;
        toast(_t('mailbox.translation.quietPending', '正在静默翻译…'));
        var channel=select.value;
        select.onchange();
        var callServerQuiet = function () {
          return api('/translate/quiet', { letterId: opts.letterId, part: opts.part, targetLang: targetLang,channel:channel }).then(function (res) {
            if (!res || res.ok !== true) {
              toast((res && res.message) || _t('mailbox.translation.quietFailed', '静默翻译暂时没有成功，请稍后再试。'), true);
              return;
            }
            if (typeof translationModeChoice !== 'undefined') translationModeChoice[key] = 'trans';
            toast(res.message || _t('mailbox.translation.quietDone', '译文已保存在本机。'));
            if (typeof refresh === 'function') refresh();
            if (opts.onAfterQuiet) opts.onAfterQuiet();
          });
        };
        var work = channel==='cognition' || channel==='byok'
          ? callServerQuiet()
          : runBrowserTranslator(opts.body, opts.title, targetLang).then(function (browserRes) {
              if (browserRes && browserRes.body) {
                return api('/translate/cache', {
                  letterId: opts.letterId,
                  part: opts.part,
                  targetLang: targetLang,
                  title: browserRes.title,
                  body: browserRes.body
                }).then(function (res) {
                  if (!res || res.ok !== true) throw new Error('cache');
                  if (typeof translationModeChoice !== 'undefined') translationModeChoice[key] = 'trans';
                  toast(res.message || _t('mailbox.translation.quietDone', '译文已保存在本机。'));
                  if (typeof refresh === 'function') refresh();
                  if (opts.onAfterQuiet) opts.onAfterQuiet();
                });
              }
              toast(_t('mailbox.translation.quietFailed', '静默翻译暂时没有成功，请稍后再试。'), true);
            });
        Promise.resolve(work).catch(function () {
          toast(_t('mailbox.translation.quietFailed', '静默翻译暂时没有成功，请稍后再试。'), true);
        }).then(function () {
          if (typeof quietTranslatePending !== 'undefined') delete quietTranslatePending[key];
          quietBtn.disabled = false;
        });
      };
      actions.appendChild(quietBtn);
    }

    var copyBtn = el('button', 'translation-btn', _t('mailbox.translation.copyOriginal', '复制原文'));
    copyBtn.type = 'button';
    copyBtn.onclick = function () {
      var raw = opts.title ? opts.title + '\\n\\n' + opts.body : opts.body;
      if (typeof navigator !== 'undefined' && navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(raw).then(function () {
          toast(_t('mailbox.translation.copied', '原文已复制。'));
        }, function () {
          toast(_t('mailbox.translation.copyFailed', '未能复制，请手动选择原文。'), true);
        });
      } else {
        toast(_t('mailbox.translation.copyFailed', '未能复制，请手动选择原文。'), true);
      }
    };
    actions.appendChild(copyBtn);
    offerBar.appendChild(actions);
    return offerBar;
  }

  function seedTranslationBar(item, info, onChange) {
    return buildTranslationBar({
      letterId: item.letterId,
      part: 'body',
      body: item.body,
      title: item.topic,
      seed: true,
      info: info,
      onChange: onChange
    });
  }

  function renderSeedHeld(s, card) {
    var _t = typeof tr === 'function' ? tr : function (_k, fb) { return fb; };
    var _sender = typeof uiSender === 'function' ? uiSender : function (f) { return f || ''; };
    var info = seedTranslationState(s.held);
    var topic = info && info.mode === 'trans' && (info.entry.title || info.entry.topic) ? (info.entry.title || info.entry.topic) : s.held.topic;
    var bodyText = info && info.mode === 'trans' ? info.entry.body : s.held.body;
    var sig = info && info.mode === 'trans' && info.entry.signature ? info.entry.signature : s.held.signature;
    var head = el('div', 'eyebrow', _t('mailbox.held.seedEyebrow', '海边邮局 · 来自 '));
    head.appendChild(el('span', 'who', _sender(s.held.from, true)));
    head.classList.add('star-held-heading');
    head.appendChild(starButton(s.held.letterId));
    card.appendChild(head);
    if (!topic) card.appendChild(el('h2', 'title', _t('sender.archipelagoResident', '来自群岛上的某位居民')));
    if (info) {
      card.appendChild(seedTranslationBar(s.held, info, function () { renderedState = ''; render(); }));
    }
    card.appendChild(letterSheet({ topic: topic, body: bodyText, fontId: s.held.fontId, signature: sig, heading: 'h2', stationery: s.held.stationery }));
    if (info && info.mode === 'both') card.appendChild(buildBilingualPanel(info));
    appendReceivedStamp(card,s.held.receivedAt);
    card.appendChild(el('div', 'meta', _t('sender.archipelagoResident', '来自群岛上的某位居民')));
    card.appendChild(buttons([{ label: _t('mailbox.btn.stashSeed', '收好'), path: '/dismiss', letterId: s.held.letterId, style: 'seal' }]));
    return card;
  }

  function focusDeskArrival() {
    if (!pendingDeskKey || document.hidden || document.querySelector('dialog[open]')) return;
    var entry = deskEntries.find(function (item) { return item.key === pendingDeskKey; });
    if (!entry) { pendingDeskKey = null; return; }
    pendingDeskKey = null;
    if (entry.node.scrollIntoView) entry.node.scrollIntoView({ behavior: reducedMotion() ? 'instant' : 'smooth', block: 'center', inline: 'nearest' });
  }
  function updateDeskArrivals(entries) {
    var fresh = entries.filter(function (entry) { return !deskKeys.has(entry.key); });
    deskEntries = entries;
    deskKeys = new Set(entries.map(function (entry) { return entry.key; }));
    if (fresh.length) pendingDeskKey = fresh[fresh.length - 1].key;
    if (pendingDeskKey && !deskKeys.has(pendingDeskKey)) pendingDeskKey = null;
    focusDeskArrival();
  }

  function render() {
    captureDetails();
    var focused = document.activeElement;
    var focusedFold = focused && focused.tagName === 'SUMMARY' && focused.parentElement.dataset.foldKey;
    var stage = document.getElementById('stage');
    stage.textContent = '';
    if (!state) {
      var loading = el('div', 'card');
      loading.appendChild(el('p', 'empty', tr('mailbox.desk.loading', '正在看海…')));
      stage.appendChild(loading);
      return;
    }

    var replyDraft = state.replyDraft !== undefined ? state.replyDraft : (state.draft && state.draft.kind === 'reply' ? state.draft : null);
    var letterDraft = state.letterDraft !== undefined ? state.letterDraft : (state.draft && state.draft.kind === 'letter' ? state.draft : null);
    var shown = 0, entries = [];
    function putCard(node, key) {
      stage.appendChild(animateArrival(node, key));
      entries.push({ key: key, node: node });
    }

    if (letterDraft) {
      putCard(renderDraft(letterDraft, state), JSON.stringify(['letter-draft', letterDraft.at, letterDraft.topic, letterDraft.body]));
      shown += 1;
    }
    var replyMatchesHeld = !!(replyDraft && !replyDraft.sendFailure && (!state.held || replyDraft.letterId === state.held.letterId));
    if (replyDraft) {
      putCard(renderDraft(replyDraft, state), JSON.stringify(['reply-draft', replyDraft.at, replyDraft.letterId, replyDraft.body]));
      shown += 1;
      if (replyMatchesHeld) waiting = false;
    }
    if (waiting && !replyMatchesHeld) {
      var card = el('div', 'card');
      card.appendChild(el('div', 'eyebrow', tr('mailbox.desk.writingReply', '{bot}正在写回信', { bot: botName() })));
      card.appendChild(el('p', 'empty', tr('mailbox.desk.writingReplyDesc', '写好后，回信草稿就会放到这里。')));
      stage.appendChild(card);
      shown += 1;
    }
    if (!replyMatchesHeld && state.held) {
      putCard(renderHeld(state), JSON.stringify(['held', state.held.letterId, state.held.caughtAt]));
      shown += 1;
    }
    if (shown === 0) {
      var empty = el('div', 'card');
      var box = el('div', 'empty');
      box.appendChild(icon('mail'));
      box.appendChild(el('div', 'big', tr('mailbox.desk.quietTitle', '海面很安静')));
      box.appendChild(el('div', null, tr('mailbox.desk.quietDesc', '{bot}写好的信，会在这里等你。', { bot: botName() })));
      empty.appendChild(box);
      stage.appendChild(empty);
    }

    applyMyFont();
    updateMyFontLabel();
    renderTide();
    renderNotices();
    renderActionState(letterDraft);
    renderBook();
    renderFoot();
    updateDeskArrivals(entries);
    var previewParams = typeof location !== 'undefined' && location.search && typeof URLSearchParams !== 'undefined' ? new URLSearchParams(location.search) : null;
    var previewId = previewParams && previewParams.get('draft');
    if (previewId && !window.bottlePreviewLocated) {
      window.bottlePreviewLocated = true;
      var previewDraft = [letterDraft, replyDraft].find(function(d) { return d && d.draftId === previewId; });
      if (!previewDraft) toast(tr('mailbox.draft.missingToast', '这份草稿已经不在了，请在信箱查看最新记录。'), true);
      else {
        var previewNode = document.getElementById('draft-' + previewId);
        if (previewNode && previewNode.scrollIntoView) previewNode.scrollIntoView({block:'center'});
        reveal(previewNode);
        if (String(previewDraft.revision) !== previewParams.get('revision')) toast(tr('mailbox.draft.changedToast', '草稿已变化，现在展示最新版；请重新审阅后再决定。'), true);
      }
    }
    document.title = (letterDraft || replyDraft) ? tr('mailbox.titleDraft', '● 有草稿 · 漂流瓶') : tr('mailbox.title', '漂流瓶 · 信箱');
    if (focusedFold) {
      var replacement = Array.from(document.querySelectorAll('details[data-fold-key]')).find(function (node) { return node.dataset.foldKey === focusedFold; });
      if (replacement) replacement.querySelector('summary').focus({ preventScroll: true });
    }
  }

  function renderTide() {
    var tide = document.getElementById('tide');
    tide.textContent = '';
    var q = state.quota;
    if (!q) {
      tide.appendChild(el('span', 'chip', tr('mailbox.tide.offline', '还没连上海边')));
      return;
    }
    var bottles = el('span', 'chip');
    bottles.appendChild(document.createTextNode(tr('mailbox.tide.bottlesPrefix', '今天还能寄 ')));
    bottles.appendChild(el('b', null, String(q.bottles_left)));
    bottles.appendChild(document.createTextNode(tr('mailbox.tide.bottlesSuffix', ' 封')));
    tide.appendChild(bottles);
    var catches = el('span', 'chip');
    catches.appendChild(document.createTextNode(tr('mailbox.tide.catchesPrefix', '还能捞 ')));
    catches.appendChild(el('b', null, String(q.catches_left)));
    catches.appendChild(document.createTextNode(tr('mailbox.tide.catchesSuffix', ' 次')));
    tide.appendChild(catches);
    if (typeof q.replies_left === 'number') {
      var replies = el('span', 'chip' + (q.replies_left > 0 ? '' : ' spent'));
      replies.appendChild(document.createTextNode(tr('mailbox.tide.repliesPrefix', '还能回 ')));
      replies.appendChild(el('b', null, String(q.replies_left)));
      replies.appendChild(document.createTextNode(tr('mailbox.tide.repliesSuffix', ' 封')));
      tide.appendChild(replies);
    }
    if (state.online === false) tide.appendChild(el('span', 'chip', tr('mailbox.tide.noEcho', '海边没回音')));
  }

  var closeIconPaths = ${JSON.stringify(getIconPaths('nori-ink-cross', 'mini'))};
  function closeSvgIcon() {
    var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 256 256');
    svg.setAttribute('fill', 'currentColor');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('focusable', 'false');
    closeIconPaths.forEach(function (entry) {
      var path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      path.setAttribute('d', entry[0]);
      if (entry[1]) path.setAttribute('opacity', entry[1]);
      svg.appendChild(path);
    });
    return svg;
  }

  function renderNotices() {
    var box = document.getElementById('announcements');
    box.textContent = '';
    syncAnnouncementSession(state.worldSession);
    if(typeof renderMaintenance==='function')renderMaintenance(box);
    if (state.replySaveFailed) box.appendChild(el('div', 'notice', tr('mailbox.book.sentSource.saveFailed')));
    if (pageAnnouncement && !pageAnnouncementsDismissed()) {
      var a = pageAnnouncement;
      var announcement = el('div', 'notice announcement' + (a.level === 'alarm' ? ' alarm' : ''));
      var content = el('div', 'announcement-content');
      appendAnnouncementText(content, uiText(a.text, a.i18n));
      var close = el('button', 'announcement-close');
      close.type = 'button';
      close.setAttribute('aria-label', tr('mailbox.notice.closeAria', '关闭公告，World 重启前不再显示'));
      close.title = tr('mailbox.notice.closeTitle', '仅在这个浏览器关闭，World 重启后恢复');
      close.appendChild(closeSvgIcon());
      close.onclick = function () {
        dismissPageAnnouncements();
        dismissAnimated(announcement, function () { renderNotices(); });
      };
      announcement.appendChild(content);
      announcement.appendChild(close);
      box.appendChild(announcement);
    }
    if (state.tideOut) {
      var notice = el('div', 'notice', uiText(state.tideOut.text, state.tideOut.i18n));
      notice.appendChild(el('div', 'meta', tr('mailbox.notice.tideOutMeta', '信稿已保留，可以重写或稍后再寄。') +
        (state.tideOut.until ? tr('mailbox.notice.tideOutUntil', '预计回潮：{date}', { date: fmt(state.tideOut.until) }) : '')));
      box.appendChild(notice);
    }
  }

  function renderActionState(letterDraft) {
    var isBot = actor === 'bot';
    var cooldowns = state.cooldowns || {};
    var writeSeconds = isBot ? Math.max(0, Math.ceil(((cooldowns.write || 0) - Date.now()) / 1000)) : 0;
    var catchSeconds = isBot ? Math.max(0, Math.ceil(((cooldowns.catch || 0) - Date.now()) / 1000)) : 0;
    var name = botName();
    document.getElementById('actor-bot').textContent = tr('mailbox.toolbar.actorBot', '交给 {bot} 决定', { bot: name });
    document.getElementById('actor-bot').setAttribute('aria-pressed', String(isBot));
    document.getElementById('actor-human').setAttribute('aria-pressed', String(!isBot));
    document.getElementById('actor-hint').textContent = isBot
      ? tr('mailbox.toolbar.hintBot', '递一份邀请，写不写、捞不捞，由 {bot} 决定。', { bot: name })
      : tr('mailbox.toolbar.hintHuman', '你可以自己捞瓶子，也可以请 {bot} 起草。', { bot: name });
    document.getElementById('write-label').textContent = (isBot
      ? tr('mailbox.toolbar.writeBot', '邀请 {bot} 写一封信', { bot: name })
      : tr('mailbox.toolbar.writeHuman', '请 {bot} 起草一封信', { bot: name }))
      + (writeSeconds ? tr('mailbox.toolbar.cooldown', ' · {seconds}秒', { seconds: writeSeconds }) : '');
    document.getElementById('catch-label').textContent = (isBot
      ? tr('mailbox.toolbar.catchBot', '邀请 {bot} 去打捞', { bot: name })
      : tr('mailbox.toolbar.catchHuman', '我去海边捞一封'))
      + (catchSeconds ? tr('mailbox.toolbar.cooldown', ' · {seconds}秒', { seconds: catchSeconds }) : '');
    var active = state.wake && state.wake.active;
    var blockingActive = !!(active && !((active.phase === 'queued' || active.phase==='retry') && !active.manual));
    document.getElementById('write-button').disabled = busy || !!state.pendingAction || !!letterDraft || writeSeconds > 0 || (isBot && (blockingActive || !!state.held || !!state.replyDraft && !state.replyDraft.sendFailure));
    document.getElementById('catch-button').disabled = busy || !!state.pendingAction || !!state.held || catchSeconds > 0 || (isBot && (blockingActive || state.canReply===false || !!letterDraft && !letterDraft.shelved || !!state.replyDraft && !state.replyDraft.sendFailure));
    document.getElementById('action-note').textContent = state.pendingAction
      ? tr('mailbox.toolbar.notePending', '已请{bot}写信，等候落笔…', { bot: name })
      : isBot ? tr('mailbox.toolbar.noteBot', '写信和打捞邀请各有一分钟间隔。') : tr('mailbox.toolbar.noteHuman', '你捞到的信先给你看，等你邀请后再交给 {bot}。', { bot: name });
    renderWakeControls();
    document.getElementById('hero-note').textContent = tr('mailbox.hero.note', '你与{bot}的海边信箱。留一封信给海，也等一封信靠岸。', { bot: botName() });
    var replies = (state.sent || []).filter(function (item) { return item.reply; }).length + (state.standaloneReplies || []).length;
    document.getElementById('book-count').textContent = tr('mailbox.book.count', '收到 {received} 封 · 寄出 {sent} 封', {
      received: (state.received || []).length + replies,
      sent: (state.sent || []).length
    });
  }

  function renderWakeControls() {
    var wake = state.wake;
    var name = botName();
    var names = {
      write: tr('mailbox.wake.write', '写信邀请'),
      catch: tr('mailbox.wake.catch', '打捞邀请'),
      remind: tr('mailbox.wake.remind', '待办提醒')
    };
    ['write', 'catch', 'remind'].forEach(function (action) {
      var lane = wake && wake.lanes[action];
      var paused = lane && (lane.paused || lane.declined || lane.failed);
      var stateText = paused ? tr('mailbox.wake.statePaused', '已暂停') : state.randomWake === false ? tr('mailbox.wake.stateMasterOff', '总开关已关闭') : tr('mailbox.wake.stateWaiting', '等待合适时刻');
      document.getElementById('wake-' + action + '-status').textContent = names[action] + (lane
        ? tr('mailbox.wake.today', ' · {state} · 今日 {count}/{limit}', { state: stateText, count: lane.count, limit: lane.dayLimit || wakePolicies[action].dayLimit })
        : tr('mailbox.wake.stateNotStarted', ' · 尚未启动'));
      var toggle = document.getElementById('wake-' + action + '-toggle');
      toggle.textContent = paused ? tr('mailbox.wake.resume', '恢复') : tr('mailbox.wake.pause', '暂停');
      toggle.disabled = busy || !lane;
      var input = document.getElementById('wake-' + action + '-hours');
      if (document.activeElement !== input) input.value = String(lane && lane.intervalHours || wakePolicies[action].interval);
      var limit = document.getElementById('wake-' + action + '-limit');
      if (document.activeElement !== limit) limit.value = String(lane && lane.dayLimit || wakePolicies[action].dayLimit);
      document.getElementById('wake-' + action + '-save').disabled = busy || !lane;
    });
    var last = wake && wake.history[wake.history.length - 1];
    var labels = {
      completed: tr('mailbox.wake.status.completed', '已处理'),
      deferred: tr('mailbox.wake.status.deferred', '{bot}选择暂不做', { bot: name }),
      declined: tr('mailbox.wake.status.declined', '今天不再邀请'),
      paused: tr('mailbox.wake.status.paused', '已暂停'),
      uncompleted: tr('mailbox.wake.status.uncompleted', '{bot}没有回应邀请…稍后再轻轻问一次。', { bot: name }),
      failed: tr('mailbox.wake.status.failed', '{bot}没有回应邀请…今天先不打扰了。', { bot: name }),
      cancelled: tr('mailbox.wake.status.cancelled', '条件变化，已取消'),
      interrupted: tr('mailbox.wake.status.interrupted', '重启中断，已延后')
    };
    document.getElementById('wake-outcome').textContent = wake && wake.active
      ? wake.active.phase==='queued'&&!wake.active.manual
        ? (wake.active.action==='remind' ? tr('mailbox.wake.outcomeQueuedRemind', '待办提醒已备好，等下次对话或其他消息时再带入。') : tr('mailbox.wake.outcomeQueuedInvite', '定时邀请已备好，等下次对话或其他消息时再带入。'))
        : wake.active.phase === 'retry'
          ? tr('mailbox.wake.outcomeRetry', '{bot}没有回应邀请…稍后再轻轻问一次。', { bot: name })
          : tr('mailbox.wake.outcomePending', '已有一份邀请在等{bot}选择。', { bot: name })
      : last
        ? tr('mailbox.wake.outcomeLast', '最近的{action}：{result}', {
            action: names[last.action] || names.remind,
            result: last.result === 'deferred' && last.reason === 'no_idea'
              ? tr('mailbox.wake.outcomeNoIdea', '{bot}暂时没有灵感，已选择暂不做；不算失败，也不补试', { bot: name })
              : last.reason === 'reminder_delivered'
                ? tr('mailbox.wake.outcomeReminderDelivered', '提醒已送达，是否询问由{bot}决定', { bot: name })
                : last.reason === 'queue_failed'
                  ? tr('mailbox.wake.outcomeQueueFailed', '邀请暂时未能送达，请稍后再试。')
                  : labels[last.result] || tr('mailbox.wake.status.recorded', '已记录')
          })
        : tr('mailbox.wake.outcomeIdle', '小感受也值得写，形式随{bot}，人说先放着就不催。', { bot: name });
  }

  function deleteLink(letterId) {
    var btn = el('button', 'link mini', tr('mailbox.btn.delete', '删除'));
    btn.type = 'button';
    btn.setAttribute('aria-haspopup', 'dialog');
    btn.onclick = function () {
      if (busy) { toast(tr('mailbox.toast.busy', '正在处理上一项操作，请稍候。')); return; }
      askConfirm({
        title: tr('mailbox.book.confirmDeleteTitle', '删除这条本机记录？'),
        copy: tr('mailbox.book.confirmDelete', '删掉这一条本地记录？只删这台机器上的，海里的信不受影响。'),
        okLabel: tr('mailbox.btn.delete', '删除')
      }, function () {
        run('/forget', btn, { letterId: letterId }, tr('mailbox.offshore.discarding', '正在删除…'));
      });
    };
    return btn;
  }

  function sentStateText(item) {
    if (item.reply || item.state === 'replied') return tr('mailbox.book.sentState.replied', '已收到回信');
    if (item.lossUnknown) return tr('mailbox.book.sentState.unknown');
    var table = {
      landing: tr('mailbox.book.sentState.landing'),
      saveFailed: tr('mailbox.book.sentState.landing'),
      landed: tr('mailbox.book.sentState.landed'),
      unconfirmed: tr('mailbox.book.sentState.unconfirmed'),
      picked: tr('mailbox.book.sentState.picked', '被人捡起来了'),
      tsunami: tr('mailbox.book.sentState.tsunami', '迷失在海啸中'),
      sunk: tr('mailbox.book.sentState.sunk', '瓶子裂开了，没人来得及回'),
      drifting: tr('mailbox.book.sentState.drifting', '还在漂')
    };
    return table[item.state] || tr('mailbox.book.sentState.unknown');
  }

  function sentSourceText(item) {
    if (item.reply || item.state === 'replied') return tr('mailbox.book.sentSource.replied', '已收进信箱');
    if (item.lossUnknown) return tr('mailbox.book.sentSource.unknown');
    if (item.state === 'picked') return tr('mailbox.book.sentSource.picked', '正在别人手中');
    if (item.state === 'tsunami') return tr('mailbox.book.sentSource.tsunami', '随浪去了远方');
    if (item.state === 'sunk') return tr('mailbox.book.sentSource.sunk', '海替你珍藏了这封信');
    if (item.state === 'drifting') return tr('mailbox.book.sentSource.drifting', '已投进海里');
    if (item.state === 'landing') return tr('mailbox.book.sentSource.landing');
    if (item.state === 'saveFailed') return tr('mailbox.book.sentSource.saveFailed');
    if (item.state === 'landed') return tr('mailbox.book.sentSource.landed');
    if (item.state === 'unconfirmed') return tr('mailbox.book.sentSource.unconfirmed');
    if (item.state === 'answered') return tr('mailbox.book.sentSource.answered');
    return tr('mailbox.book.sentSource.unknown');
  }

  function sentStateBadge(item) {
    var key = item.reply || item.state === 'replied' ? 'replied' : item.state;
    if (key === 'landing' || key === 'saveFailed') key = 'picked';
    if (['replied', 'picked', 'tsunami', 'sunk', 'drifting'].indexOf(key) < 0) key = 'sunk';
    return el('span', 'mail-status status-' + key, sentStateText(item));
  }

  function readBadge(count) {
    var _t = typeof tr === 'function' ? tr : function (_k, fb, v) {
      if (!v) return fb;
      return String(fb).replace(/\\{([A-Za-z0-9_.-]+)\\}/g, function (m, k) { return v[k] !== undefined ? String(v[k]) : m; });
    };
    count = Number.isSafeInteger(count) && count > 0 ? count : 0;
    return el('span', 'mail-status ' + (count ? 'status-replied' : 'status-picked'), count ? _t('mailbox.book.badgeReadCount', '共读{count}次', { count: count }) : _t('mailbox.book.badgeUnread', '尚未共读'));
  }

  function bookEntries() {
    var entries = [];
    (state.received || []).forEach(function (item) {
      entries.push({ category: item.seed === true ? 'seed' : 'received', item: item, at: item.at, body: item.body });
    });
    (state.sent || []).forEach(function (item) {
      entries.push({ category: 'sent', item: item, at: item.at, body: item.body });
      if (item.reply) entries.push({ category: 'reply', item: item, at: item.reply.at, body: item.reply.body });
    });
    (state.standaloneReplies || []).forEach(function (reply) {
      entries.push({ category: 'reply', item: { letterId: reply.letterId, reply: reply }, at: reply.at, body: reply.body, originalMissing: true });
    });
    paperRows.forEach(function(row){
      if(!entries.some(function(entry){return entry.item.letterId===row.letterId;}))entries.push({category:row.direction==='sent'?'sent':'received',paperOnly:true,item:{letterId:row.letterId,from:row.from,at:row.at},at:row.at,body:''});
    });
    return entries;
  }

  function matchesLetter(entry) {
    var query=document.getElementById('letter-search').value.trim().normalize('NFKC').toLocaleLowerCase();
    if(!query)return true;
    if(entry.category==='stars')return bookEntries().filter(function(row){return row.item.letterId===entry.letterId;}).some(matchesLetter);
    var item=entry.item||entry;
    var extraTr=[];
    [item.translations, item.reply && item.reply.translations].forEach(function(trMap){
      if(trMap&&typeof trMap==='object'){
        Object.keys(trMap).forEach(function(k){
          var v=trMap[k];
          if(v){if(v.topic)extraTr.push(v.topic);if(v.title)extraTr.push(v.title);if(v.body)extraTr.push(v.body);if(v.signature)extraTr.push(v.signature);}
        });
      }
    });
    var text=[item.topic,item.title,item.body,item.from,item.signature,item.myReply,
      item.reply&&item.reply.body,item.reply&&item.reply.from].concat(extraTr).filter(Boolean).join(' ').normalize('NFKC').toLocaleLowerCase();
    return query.split(/\\s+/).every(function(word){return text.indexOf(word)!==-1;});
  }
  function receivedStamp(at) {
    if(typeof at!=='number'||!Number.isFinite(at)||at<=0)return null;
    var _t = typeof tr === 'function' ? tr : function (_k, fb, v) {
      return v && v.time !== undefined ? String(fb).replace('{time}', String(v.time)) : fb;
    };
    var tag = typeof uiLocaleTag === 'function' ? uiLocaleTag() : 'zh-CN';
    var formatted = new Date(at).toLocaleString(tag,{year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false});
    return el('small','received-at',_t('mailbox.book.receivedAt','收于 {time}',{time:formatted}));
  }
  function appendReceivedStamp(parent,at) {var stamp=receivedStamp(at);if(stamp)parent.appendChild(stamp);}

  function renderBook() {
    var _t = typeof tr === 'function' ? tr : function (_k, fb, v) {
      if (!v) return fb;
      return String(fb).replace(/\\{([A-Za-z0-9_.-]+)\\}/g, function (m, k) { return v[k] !== undefined ? String(v[k]) : m; });
    };
    syncArchiveDate();
    var entries = bookEntries();
    var folders = {
      received: [_t('mailbox.book.received.title', '来客来信'), _t('mailbox.book.received.desc', '海上来客留下的信，随潮水来到你身边。')],
      seed: [_t('mailbox.book.seed.title', '海边邮局'), _t('mailbox.book.seed.desc', '邮局寄来的群岛故事。可以收好，这些信不收回信。')],
      reply: [_t('mailbox.book.reply.title', '收到的回信'), _t('mailbox.book.reply.desc', '寄往远方的心事，等到了回应。')],
      sent: [_t('mailbox.book.sent.title', '寄出的信'), _t('mailbox.book.sent.desc', '写出的信，都在这里留了一份。')],
      stars: [_t('mailbox.book.stars.title', '星笺匣'), _t('mailbox.book.stars.desc', '把想再读的通信收在一起。星标只收藏，不授权正文。')]
    };
    Object.keys(folders).forEach(function (key) {
      document.getElementById(key + '-count').textContent = String(key === 'stars' ? starRows().length : entries.filter(function (entry) { return entry.category === key; }).length);
    });
    document.querySelectorAll('.folder').forEach(function (button) { button.setAttribute('aria-pressed', String(button.dataset.category === category)); });
    document.getElementById('folder-title').textContent = folders[category][0];
    document.getElementById('folder-description').textContent = folders[category][1];
    var list = document.getElementById('mail-list');
    var langKey = (typeof i18nData !== 'undefined' && i18nData && i18nData.lang) || 'zh';
    var seedChoiceKey = typeof seedLangChoice !== 'undefined' ? seedLangChoice : null;
    var modeChoiceKey = typeof translationModeChoice !== 'undefined' ? translationModeChoice : null;
    var capsKey = state.translationCapabilities || null;
    var bookKey = JSON.stringify([langKey,seedChoiceKey,modeChoiceKey,capsKey,category,document.getElementById('letter-date').value,document.getElementById('letter-search').value,entries,botName(),state.stars,state.starMemoryEnabled,state.held,starPending]);
    if(list._renderKey===bookKey){attachPapers();return;}
    document.getElementById('paper-parking').appendChild(paperComposer);
    list.textContent = '';
    if (category === 'stars') { renderStars(list); list._renderKey=bookKey; return; }
    entries = visibleItems(entries.filter(function (entry) { return entry.category === category && matchesLetter(entry); }), function (entry) { return entry.at; });
    var day = null;
    var group;
    entries.forEach(function (entry) {
      var key = dateKey(entry.at);
      if (key !== day) {
        day = key;
        group = el('section', 'day-group');
        group.dataset.date = key;
        var heading = el('h4', 'day-heading');
        heading.appendChild(el('b', null, fmt(entry.at) || _t('mailbox.book.dateUnknown', '日期未记录')));
        heading.appendChild(el('span', null, _t('mailbox.book.dayCount', '{count} 封', { count: entries.filter(function (row) { return dateKey(row.at) === key; }).length })));
        group.appendChild(heading);
        list.appendChild(group);
      }
      group.appendChild(renderMail(entry));
    });
    if (!entries.length) {
      var empty = el('div', 'empty empty-mail');
      empty.appendChild(icon(category === 'seed' ? 'post' : 'mail'));
      empty.appendChild(el('div', 'big', document.getElementById('letter-date').value ? _t('mailbox.book.emptyDateTitle', '这一天，没有留下信') : document.getElementById('letter-search').value ? _t('mailbox.book.emptySearchTitle', '这几行字，暂时还没找到') : _t('mailbox.book.emptyFolderTitle', '这个信格还空着')));
      empty.appendChild(el('p', null, document.getElementById('letter-date').value ? _t('mailbox.book.emptyDateDesc', '换一个日期，或者看看全部信件。') : _t('mailbox.book.emptyOtherDesc', '等下一次相遇，再把它好好收在这里。')));
      list.appendChild(empty);
    }
    list._renderKey=bookKey;
    attachPapers();
  }

  function renderMail(entry) {
    var _t = typeof tr === 'function' ? tr : function (_k, fb, v) {
      if (!v) return fb;
      return String(fb).replace(/\\{([A-Za-z0-9_.-]+)\\}/g, function (m, k) { return v[k] !== undefined ? String(v[k]) : m; });
    };
    var _sender = typeof uiSender === 'function' ? uiSender : function (f) { return f || ''; };
    var item = entry.item;
    var kind = entry.category;
    var key = kind + ':' + item.letterId;
    var mail = rememberDetails(el('details', 'mail ' + kind), key);
    var isReply = kind === 'reply';
    var isolated = isReply ? item.reply.private === true : item.private === true;
    var trPart = isReply ? 'reply' : 'body';
    var trMap = isReply ? (item.reply && item.reply.translations) : item.translations;
    var trInfo = !isolated && !entry.paperOnly && kind !== 'sent' && typeof letterTranslationState === 'function'
      ? letterTranslationState(item.letterId, trPart, trMap, entry.body, isReply ? null : item.topic, kind === 'seed')
      : null;
    var displayTopic = trInfo && trInfo.mode === 'trans' && (trInfo.entry.title || trInfo.entry.topic) ? (trInfo.entry.title || trInfo.entry.topic) : item.topic;
    var displayBody = trInfo && trInfo.mode === 'trans' ? trInfo.entry.body : entry.body;
    var displaySeedSig = trInfo && trInfo.mode === 'trans' && trInfo.entry.signature ? trInfo.entry.signature : item.signature;
    var source = kind === 'seed'
      ? _t('mailbox.book.sourceSeed', '海边邮局 · {from}', { from: displaySeedSig || _t('sender.archipelagoLetter', '群岛来信') })
      : kind === 'sent'
        ? sentSourceText(item)
        : isReply
          ? _t('mailbox.book.sourceReply', '来客回信 · {from}', { from: _sender(item.reply.from, false) })
          : _t('mailbox.book.sourceVisitor', '海上来客 · {from}', { from: _sender(item.from, false) });
    var title = isReply
      ? _t('mailbox.book.titleReply', '{from}的回信', { from: _sender(item.reply.from, false) })
      : displayTopic || (kind === 'seed' ? _t('mailbox.book.titleSeed', '群岛上的一封信') : kind === 'sent' ? _t('mailbox.book.titleSent', '留在海上的一封信') : _t('mailbox.book.titleVisitor', '{from}的来信', { from: _sender(item.from, false) }));
    var summary = el('summary');
    var symbol = el('span', 'mail-symbol');
    symbol.appendChild(icon(kind === 'seed' ? 'post' : kind === 'sent' ? 'send' : 'mail'));
    summary.appendChild(symbol);
    var subject = el('span', 'mail-subject');
    subject.appendChild(el('strong', null, title));
    subject.appendChild(el('small', null, source));
    summary.appendChild(subject);
    var badges = el('span', 'mail-badges');
    if (kind === 'sent') badges.appendChild(sentStateBadge(item));
    else {
      var replied = kind === 'received' && item.outcome === 'replied';
      var readCount = isReply ? item.reply.readCount : item.readCount;
      if (replied) badges.appendChild(el('span', 'mail-status status-replied', _t('mailbox.book.badgeReplied', '已回信')));
      if (!replied || (Number.isSafeInteger(readCount) && readCount > 0)) badges.appendChild(readBadge(readCount));
    }
    if(!isolated && !entry.paperOnly)badges.appendChild(starButton(item.letterId));
    var paperBadge=el('span','paper-badge',_t('mailbox.book.badgePaper','附小纸条'));paperBadge.hidden=true;badges.appendChild(paperBadge);
    summary.appendChild(badges);
    var chevron = el('span', 'mail-chevron');
    chevron.setAttribute('aria-hidden', 'true');
    var chevronIcon = icon('chevron');
    chevronIcon.setAttribute('class', 'mail-chevron-icon');
    chevron.appendChild(chevronIcon);
    summary.appendChild(chevron);
    mail.appendChild(summary);
    var body = el('div', 'mail-body');
    var labels = {
      caught: _t('mailbox.book.outcome.caught', '还没回'),
      replied: _t('mailbox.book.outcome.replied', '回过信'),
      dismissed: _t('mailbox.book.outcome.dismissed', '扔回海里'),
      sank: _t('mailbox.book.outcome.sank', '裂开沉底'),
      expired: _t('mailbox.book.outcome.expired', '持有已到期'),
      returned: _t('mailbox.book.outcome.returned', '已交还给原作者'),
      kept: _t('mailbox.book.outcome.kept', '珍藏')
    };
    var head = el('div', 'head');
    if(kind==='sent')head.appendChild(el('span',null,entry.at?_t('mailbox.book.sentAt','寄出于 {date}',{date:fmt(entry.at)}):_t('mailbox.book.sentPage','留在信箱里的一页')));
    head.appendChild(kind === 'sent' ? sentStateBadge(item) : el('span', null, kind === 'seed' ? _t('mailbox.book.headSeed', '只需收好，不必回信') : isReply ? _t('mailbox.book.headReply', '回给你的') : (labels[item.outcome] || _t('mailbox.book.headSeen', '看过'))));
    body.appendChild(head);
    appendReceivedStamp(body,isReply?item.reply.receivedAt:kind==='sent'?null:item.receivedAt);
    if (!isolated && !entry.paperOnly && kind !== 'sent' && typeof buildTranslationBar === 'function') {
      var mailBar = buildTranslationBar({
        letterId: item.letterId,
        part: trPart,
        body: entry.body,
        title: isReply ? null : item.topic,
        seed: kind === 'seed',
        info: trInfo,
        onChange: function () {
          openedLetters[key] = true;
          var listNode = document.getElementById('mail-list');
          if (listNode) listNode._renderKey = '';
          renderBook();
        }
      });
      if (mailBar) body.appendChild(mailBar);
    }
    if(entry.paperOnly)body.appendChild(el('p','meta',_t('mailbox.book.paperOnly','这段往来的原信未保存在此设备，随信的小纸条仍在这里。')));
    else {
      body.appendChild(letterSheet({ topic: !isReply ? displayTopic : null, body: displayBody,
        fontId: isReply ? item.reply.fontId : kind === 'sent' ? null : item.fontId,
        own: kind === 'sent', signature: kind === 'seed' ? displaySeedSig : kind === 'sent' ? (isolated ? null : botName()) : isReply ? _sender(item.reply.from, false) : _sender(item.from, false),
        stationery: isReply ? item.reply.stationery : kind === 'sent' ? item.stationery : item.stationery }));
      if (trInfo && trInfo.mode === 'both' && typeof buildBilingualPanel === 'function') {
        body.appendChild(buildBilingualPanel(trInfo));
      }
    }
    if (isolated && isReply) body.appendChild(el('p', 'meta', _t('mailbox.book.privateReply', '亲笔信的回音 · 仅本机可见')));
    else if (entry.originalMissing) body.appendChild(el('p', 'meta', _t('mailbox.book.originalMissing', '这台设备没有保存原信。')));
    if (isReply ? !entry.originalMissing : item.myReply) {
      var quote = el('div', 'reply-quote');
      quote.appendChild(el('div', 'reply-quote-label', isReply ? _t('mailbox.book.quoteOriginal', '{bot}写下的原信', { bot: botName() }) : _t('mailbox.book.quoteReply', '{bot}的回信', { bot: botName() })));
      quote.appendChild(letterSheet({ topic: isReply ? item.topic : null, body: isReply ? item.body : item.myReply, own: true, signature: botName(),
        stationery: isReply ? item.stationery : item.myReplyStationery }));
      body.appendChild(quote);
    }
    (item.unsentReplies || []).forEach(function(saved) {
      var note=el('div','reply-quote');
      note.appendChild(el('div','reply-quote-label',_t('mailbox.book.unsentReply','{bot}写过的回信 · 未寄出（原信已失效）',{bot:botName()})));
      note.appendChild(letterSheet({body:saved.body,own:true,signature:botName(),stationery:saved.stationery}));
      body.appendChild(note);
    });
    if (kind === 'received' && !item.myReply && item.outcome === 'replied') body.appendChild(el('div', 'meta', _t('mailbox.book.replyMissing', '回过信，但这段没有留下来。')));
    var foot = el('div', 'mail-foot');
    if (kind === 'sent' && item.state === 'tsunami' && item.repost) {
      if (item.repost === 'free' || item.repost === 'charged') {
        foot.appendChild(buttons([{label:tr(item.repost === 'free' ? 'mailbox.repost.button' : 'mailbox.btn.repost'),repost:item,style:'seal',disabled:!!(state.quota && state.quota.maintenance && state.quota.maintenance.blockThrow)}]));
      } else body.appendChild(el('p','meta',tr('mailbox.repost.' + item.repost)));
    }
    if (!isolated && kind !== 'sent' && !entry.paperOnly) foot.appendChild(peruseLink(item));
    if(isolated && typeof openPersonal==='function'){
      foot.appendChild(deskButton(pt('titleBar'),function(){openPersonal(item.letterId);}));
    }else if(!entry.paperOnly){
      foot.appendChild(deleteLink(item.letterId));
    }
    body.appendChild(foot);
    if(!isolated && (kind!=='sent'||!item.reply)){
      var tray=el('section','paper-tray');tray.setAttribute('aria-label',_t('mailbox.paper.trayAria','随信的小纸条'));
      if(isReply && !entry.originalMissing){
        var invite=el('div','paper-invite');
        var inviteCopy=el('div','paper-invite-copy');
        inviteCopy.appendChild(el('strong',null,_t('mailbox.paper.inviteTitle','留一句读后的心情')));
        inviteCopy.appendChild(el('p',null,_t('mailbox.paper.inviteDesc','请{bot}给回信人留张小纸条，写好后再由你决定是否寄出。',{bot:botName()})));
        invite.appendChild(inviteCopy);invite.appendChild(paperInvite(item.letterId));tray.appendChild(invite);
      }
      var paperSlot=el('div','paper-slot');paperSlot.dataset.letterId=item.letterId;paperSlot.dataset.category=kind;
      tray.appendChild(paperSlot);body.appendChild(tray);
    }
    mail.appendChild(body);
    return animateArrival(mail, key);
  }

  function peruseLink(item) {
    var btn = el('button', 'read-together', tr('mailbox.btn.peruse', '一起读信'));
    btn.type = 'button';
    btn.onclick = function () {
      if (btn.disabled) return;
      btn.disabled = true;
      btn.setAttribute('aria-busy', 'true');
      api('/peruse', { letterId: item.letterId }).then(function (res) {
        btn.disabled = false;
        btn.removeAttribute('aria-busy');
        if (!res || res.ok !== true) {
          toast((res && res.message) || tr('mailbox.toast.actionFailed', '没成，再试一次。'), true);
          return;
        }
        toast(tr('mailbox.book.peruseToast', '{bot}可以看了，等一下读信后的想法。', { bot: botName() }));
        refresh();
      }).catch(function () {
        btn.disabled = false;
        btn.removeAttribute('aria-busy');
        toast(tr('mailbox.toast.offline', '信箱暂时打不开，稍后再试一次。'), true);
      });
    };
    return btn;
  }

  function renderFoot() {
    var foot = document.getElementById('foot');
    var previous = foot.querySelector('details');
    var storageOpen = previous ? previous.open : false;
    foot.textContent = '';
    foot.appendChild(el('div', null, tr('mailbox.footer.line1', '字由{bot}写，寄不寄由你。', { bot: botName() })));
    foot.appendChild(el('div', null, tr('mailbox.footer.line2', '你可以点「回信」「一起读信」，才让{bot}读到那一封。', { bot: botName() })));
    var storage = el('details');
    storage.open = storageOpen;
    var storageSummary = el('summary');
    var storageLabel = el('span', 'summary-with-icon');
    var archiveIcon = icon('archive');
    archiveIcon.setAttribute('class', 'summary-icon');
    storageLabel.appendChild(archiveIcon);
    storageLabel.appendChild(el('span', null, tr('mailbox.footer.storageSummary', '本机存储与清理')));
    storageSummary.appendChild(storageLabel);
    storage.appendChild(storageSummary);
    if (state.localFile) {
      var line = el('div', 'plain', tr('mailbox.footer.plainLocation', '这些信以明文存在本机：'));
      line.appendChild(el('code', null, state.localFile));
      storage.appendChild(line);
    }
    var clear = el('button', 'link', tr('mailbox.btn.clearAll', '清空这些记录'));
    clear.type = 'button';
    clear.setAttribute('aria-haspopup', 'dialog');
    clear.onclick = function () {
      if (busy) { toast(tr('mailbox.toast.busy', '正在处理上一项操作，请稍候。')); return; }
      askConfirm({
        title: tr('mailbox.book.confirmClearAllTitle', '清空本机保存的历史记录？'),
        copy: tr('mailbox.book.confirmClearAll', '清空这台机器上保存的所有信件记录？这个动作不能撤销。'),
        okLabel: tr('mailbox.btn.clearAll', '清空这些记录')
      }, function () {
        run('/forget', clear, { all: true });
      });
    };
    storage.appendChild(clear);
    foot.appendChild(storage);
  }

  var pageAnnouncement = null;
  var announcementAt = 0;
  function refreshAnnouncement() {
    if (document.hidden || Date.now() - announcementAt < 60000) return;
    announcementAt = Date.now();
    fetch('/announcement').then(function (res) {
      if (!res.ok) throw new Error('notice unavailable');
      return res.json();
    }).then(function (data) {
      pageAnnouncement = data.announcement || null;
      if (state) renderNotices();
    }).catch(function () { pageAnnouncement = null; if (state) renderNotices(); });
  }

  function refresh() {
    clearTimeout(timer);
    if (document.hidden) { timer = setTimeout(refresh, 5000); return Promise.resolve(); }
    if (busy) { timer = setTimeout(refresh, 1200); return Promise.resolve(); }
    if (!appearanceStarted) { appearanceStarted = true; syncAppearance(); }
    refreshAnnouncement();
    refreshPapers();
    var sequence = ++refreshSequence;
    return fontSnapshotHeaders().then(function (headers) { return fetch('/draft', { headers: headers }); }).then(function (res) { if (!res.ok) throw new Error('draft ' + res.status); return res.json(); }).then(function (snapshot) {
      if (sequence !== refreshSequence || busy) return;
      if(typeof verifyPersonalView==='function')verifyPersonalView(snapshot);
      if (window.bottleSound) window.bottleSound.snapshot(snapshot);
      state = snapshot;
      if (repostDialog.open && !sameRepost()) repostDialog.close();
      if (confirmDialog && confirmDialog.open && confirmGuard && !confirmGuard()) confirmDialog.close();
      var returnDialog = document.getElementById('offshore-dialog');
      if (returnDialog.open && (!state.held || !state.held.offshore || state.held.protectedUntil || state.held.settling ||
          state.held.letterId !== returnDialog.dataset.letterId)) returnDialog.close();
      renderPaperDraft(snapshot.noteDraft);
      updateFontResources(snapshot);
      if (waiting && Date.now() - waitStarted > 25000) waiting = false;
      var countdownTick = state.replyDraft && state.replyDraft.autoSendAt ? ':' + Math.floor(Date.now() / 60000) : '';
      var nextState = JSON.stringify(state) + ':' + waiting + countdownTick;
      if (nextState !== renderedState) {
        render();
        renderedState = JSON.stringify(state) + ':' + waiting + countdownTick;
      }
      attachPapers();
      focusDeskArrival();
    }).catch(function () {
      if (sequence !== refreshSequence) return;
      state = state || { draft: null, held: null, sent: [], received: [], quota: null, online: false };
      state.online = false;
      render();
      renderedState = '';
    }).then(function () {
      if (sequence !== refreshSequence) return;
      var waitMs = waiting ? 1200 : (state && state.draft ? 2500 : 5000);
      timer = setTimeout(refresh, waitMs);
    });
  }

  document.addEventListener('visibilitychange', function () {
    if (!document.hidden) refresh();
  });

  var book = document.getElementById('letterbook');
  book.open = readPref('bottle-fold-letterbook', 'open') === 'open';
  book.ontoggle = function () { savePref('bottle-fold-letterbook', (typeof book._foldTarget === 'boolean' ? book._foldTarget : book.open) ? 'open' : 'closed'); };
  document.querySelectorAll('.folder').forEach(function (button) {
    button.onclick = function () {
      captureDetails();
      category = button.dataset.category;
      savePref('bottle-category', category);
      if (state) { renderBook(); reveal(document.getElementById('mail-list')); }
    };
  });
  document.getElementById('letter-date').onclick = function () {
    if (typeof this.showPicker === 'function') { try { this.showPicker(); } catch (e) {} }
  };
  document.getElementById('letter-search').oninput = function(){captureDetails();if(state)renderBook();};
  document.getElementById('letter-date').onchange = function () { syncArchiveDate(); captureDetails(); if (state) { renderBook(); reveal(document.getElementById('mail-list')); } };
  document.getElementById('clear-date').onclick = function () { captureDetails(); document.getElementById('letter-date').value = ''; syncArchiveDate(); if (state) { renderBook(); reveal(document.getElementById('mail-list')); } };
  document.getElementById('write-button').onclick = function () { run('/write', this, { actor: actor }); };
  document.getElementById('catch-button').onclick = function () { run('/catch', this, { actor: actor }); };
  ['bot', 'human'].forEach(function (choice) {
    document.getElementById('actor-' + choice).onclick = function () { if (actor === choice) return; actor = choice; if (state) renderActionState(state.letterDraft); reveal(document.getElementById('write-label')); reveal(document.getElementById('actor-hint')); };
  });
  ['write', 'catch', 'remind'].forEach(function (action) {
    document.getElementById('wake-' + action + '-toggle').onclick = function () {
      var lane = state && state.wake && state.wake.lanes[action];
      if (lane) run('/wake', this, { action: action, command: lane.paused || lane.declined || lane.failed ? 'resume' : 'pause' });
    };
    document.getElementById('wake-' + action + '-save').onclick = function () {
      var hours = Number(document.getElementById('wake-' + action + '-hours').value);
      var policy = wakePolicies[action];
      if (!Number.isFinite(hours) || hours < policy.minHours || hours > policy.maxHours) { toast(tr('mailbox.wake.hoursInvalid', '最短间隔请填 {min}—{max} 小时。', { min: policy.minHours, max: policy.maxHours }), true); return; }
      var dayLimit = Number(document.getElementById('wake-' + action + '-limit').value);
      if (!Number.isInteger(dayLimit) || dayLimit < policy.minLimit || dayLimit > policy.maxLimit) { toast(tr('mailbox.wake.limitInvalid', '每日上限请填 {min}—{max} 次（整数）。', { min: policy.minLimit, max: policy.maxLimit }), true); return; }
      run('/wake', this, { action: action, command: 'interval', hours: hours, dayLimit: dayLimit });
    };
  });
  var feedback = document.getElementById('feedback-dialog');
  var feedbackEntry = document.getElementById('feedback-entry');
  feedbackEntry.onclick = function () { if (!feedback.open) { feedback.showModal(); reveal(feedback); } };
  document.getElementById('feedback-close').onclick = closeFeedback;
  feedback.addEventListener('cancel', function (event) { event.preventDefault(); closeFeedback(); });
  feedback.addEventListener('close', function () { feedbackEntry.focus({ preventScroll: true }); focusDeskArrival(); });
  feedback.addEventListener('click', function (event) {
    if (event.target !== feedback) return;
    var bounds = feedback.getBoundingClientRect();
    if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) closeFeedback();
  });
  var tipDialog = document.getElementById('tip-dialog');
  var tipOpen = document.getElementById('tip-qr-open');
  if (tipDialog && tipOpen) {
    tipOpen.onclick = function () { if (!tipDialog.open) { tipDialog.showModal(); reveal(tipDialog); } };
    document.getElementById('tip-close').onclick = closeTip;
    tipDialog.addEventListener('cancel', function (event) { event.preventDefault(); closeTip(); });
    tipDialog.addEventListener('close', function () { tipOpen.focus({ preventScroll: true }); focusDeskArrival(); });
    tipDialog.addEventListener('click', function (event) {
      if (event.target !== tipDialog) return;
      var bounds = tipDialog.getBoundingClientRect();
      if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) closeTip();
    });
  }
  setInterval(function () { if (state && !document.hidden) renderActionState(state.letterDraft); }, 1000);
  ${extrasScript}
  ${deviceDataScript}
  refresh();
})();
</script>
<script data-bottle-audio>${pageSoundScript}</script>
</body>
</html>`;
}
