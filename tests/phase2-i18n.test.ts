import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createContext, Script } from 'node:vm';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ErrorDetailCode } from '../shared/contract.ts';
import {
  deadLetterCard,
  draftLetterCard,
  heldLetterCard,
  replyArrivedCard,
  replyDraftCard,
  seedLetterCard,
  waitingCard,
} from '../world/cards.ts';
import { BottleError } from '../world/client.ts';
import { BOTTLE_CONFIG_FIELDS, bottleConfigFields, bottleConfigGroups } from '../world/config.ts';
import { draftStatus } from '../world/draft-status.ts';
import { scanHints } from '../world/hints.ts';
import { pairHtml, startLanServer } from '../world/lan.ts';
import {
  effectiveLanguage,
  observeHostLanguage,
  parseAcceptLanguage,
  readLanguageState,
  saveLanguagePreference,
} from '../world/language-pref.ts';
import { buildLocaleTemplate, DEFAULT_MAX_LOCALE_FILE_BYTES } from '../world/locales/i18n-kit.ts';
import {
  buildMailboxI18nBundle,
  createBottleI18n,
  EN_LOCALE,
  formatAgo,
  formatBottleError,
  formatSender,
  listOverrideLanguages,
  localeOverrideDir,
  resolveLocalizedText,
  resolveSeedTranslation,
  validateLocaleParity,
  ZH_LOCALE,
} from '../world/locales/index.ts';
import { startPageServer, type PageDeps, type PageSnapshot } from '../world/page.ts';
import { customizationScript } from '../world/page-customization.ts';
import { pageHtml } from '../world/page-view.ts';
import { FakeHost } from './fake-host.ts';
import { makeHarness, toolNamed } from './helpers.ts';

const ALL_DETAIL_CODES: readonly ErrorDetailCode[] = [
  'auth_required',
  'register_rate_limited',
  'invalid_json',
  'body_too_large',
  'invalid_register_hash',
  'title_invalid',
  'body_empty',
  'body_not_string',
  'body_too_long',
  'note_invalid',
  'note_id_missing',
  'sync_invalid',
  'draft_key_invalid',
  'stationery_invalid',
  'quota_no_bottle',
  'quota_no_catch_note',
  'quota_no_catch_repost',
  'quota_no_reply',
  'route_not_found',
  'letter_not_found',
  'letter_not_held',
  'seed_not_taken',
  'note_target_invalid',
  'note_not_found',
  'letter_gone_tsunami',
  'repost_body_missing',
  'seed_no_reply',
  'note_no_reply_yet',
  'already_replied',
  'tide_out_reply',
  'reply_draft_conflict',
  'letter_already_handled',
  'repost_tsunami_only',
  'note_ack_unopened',
  'system_mail_ack_invalid',
  'storage_unavailable',
  'stats_not_ready',
  'server_internal',
];

const tempDirs: string[] = [];
function makeTempDir(prefix = 'bottle-p2-'): string {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) rmSync(dir, { recursive: true, force: true });
  }
});

describe('Phase 2 · 词典一致性与外部覆写 5 条护栏', () => {
  it('zh.json 与 en.json 键集合、占位符完全对齐，且覆盖全部 38 个 ErrorDetailCode 与 panel.* 键', () => {
    const parity = validateLocaleParity(ZH_LOCALE, EN_LOCALE);
    expect(parity).toEqual({
      ok: true,
      missingInEn: [],
      extraInEn: [],
      placeholderMismatches: [],
    });

    expect(ALL_DETAIL_CODES).toHaveLength(38);
    for (const code of ALL_DETAIL_CODES) {
      const key = `error.detail.${code}`;
      expect(ZH_LOCALE[key], `zh missing ${key}`).toBeTruthy();
      expect(EN_LOCALE[key], `en missing ${key}`).toBeTruthy();
    }

    const template = buildLocaleTemplate('cortico-world-bottle', ZH_LOCALE, 'ja');
    expect(template._meta.extension).toBe('cortico-world-bottle');
    expect(template._meta.language).toBe('ja');
    expect(Object.keys(template).filter((k) => k !== '_meta')).toEqual(Object.keys(ZH_LOCALE));

    // Confirm webui/client.ts PANEL_ZH / PANEL_EN stay aligned with zh.json / en.json panel.* keys
    const clientSource = readFileSync(new URL('../webui/client.ts', import.meta.url), 'utf8');
    const panelKeys = Object.keys(ZH_LOCALE).filter((k) => k.startsWith('panel.'));
    expect(panelKeys.length).toBeGreaterThan(80);
    for (const key of panelKeys) {
      expect(clientSource, `webui/client.ts missing ${key}`).toContain(`'${key}':`);
    }
  });

  it('外部覆写槽满足 5 条护栏：合法生效、损坏/超限忽略、禁原型污染、占位符不匹配单键回退', () => {
    const dataDir = makeTempDir();
    const overrideDir = localeOverrideDir(dataDir);
    mkdirSync(overrideDir, { recursive: true });
    const warnings: string[] = [];
    const i18n = createBottleI18n(dataDir, (msg) => warnings.push(msg));

    // 1. Valid third-language ja.json with valid key + broken placeholder key + unknown key + __proto__
    writeFileSync(
      join(overrideDir, 'ja.json'),
      JSON.stringify({
        'panel.title': '海辺のポストを見る',
        'panel.wake.hoursError': '占位符少了 min 和 max',
        'unknown.garbage': 'should-be-ignored',
        __proto__: { polluted: true },
        constructor: 'bad',
        prototype: 'bad',
      }),
      'utf8',
    );

    expect(listOverrideLanguages(dataDir)).toEqual(['ja']);
    expect(i18n.t('ja', 'panel.title')).toBe('海辺のポストを見る');
    // Placeholder mismatch falls back to en built-in (since ja base falls back to en)
    expect(i18n.t('ja', 'panel.wake.hoursError', { min: 2, max: 24 })).toBe(
      EN_LOCALE['panel.wake.hoursError']!.replace('{min}', '2').replace('{max}', '24'),
    );
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    const resolvedJa = i18n.resolve('ja');
    expect(Object.hasOwn(resolvedJa, 'unknown.garbage')).toBe(false);
    expect(warnings.some((w) => w.includes('placeholder mismatch'))).toBe(true);

    // 2. Corrupt JSON fails safely without throwing
    writeFileSync(join(overrideDir, 'ko.json'), '{not valid json', 'utf8');
    expect(i18n.t('ko', 'panel.title')).toBe(EN_LOCALE['panel.title']);
    expect(warnings.some((w) => w.includes('Ignore invalid locale file'))).toBe(true);

    // 3. Oversized file (> 256 KiB) is skipped safely
    writeFileSync(
      join(overrideDir, 'fr.json'),
      JSON.stringify({ 'panel.title': 'x'.repeat(DEFAULT_MAX_LOCALE_FILE_BYTES + 128) }),
      'utf8',
    );
    expect(listOverrideLanguages(dataDir)).not.toContain('fr');
    expect(i18n.t('fr', 'panel.title')).toBe(EN_LOCALE['panel.title']);
    expect(warnings.some((w) => w.includes('exceeds'))).toBe(true);
  });

  it('清空本地信件 (storage.clear) 绝不会删除 <dataDir>/bottle/locales/<lang>.json 外部语言包', async () => {
    const h = makeHarness({ port: 17910 });
    try {
      const overrideFile = join(localeOverrideDir(h.dir), 'ja.json');
      mkdirSync(localeOverrideDir(h.dir), { recursive: true });
      writeFileSync(overrideFile, JSON.stringify({ 'panel.title': '海辺のポスト' }), 'utf8');

      const ui = h.world.webUi('en');
      const letterStorage = ui.storage?.[0];
      expect(letterStorage?.clear).toBeTypeOf('function');
      await letterStorage!.clear!();

      expect(existsSync(overrideFile)).toBe(true);
      expect(JSON.parse(readFileSync(overrideFile, 'utf8'))).toEqual({ 'panel.title': '海辺のポスト' });
    } finally {
      await h.stop();
    }
  });
});

describe('Phase 2 · bottle-language.json 跨端语言同步与优先级', () => {
  it('严格遵循 preference > hostLanguage > Accept-Language > system > zh 优先级，且 observeHostLanguage 幂等', () => {
    const dir = makeTempDir();
    const prevEnv = process.env.CORTICO_LANGUAGE;
    try {
      process.env.CORTICO_LANGUAGE = 'zh';
      expect(readLanguageState(dir)).toEqual({ preference: 'auto' });
      expect(effectiveLanguage(dir)).toBe('zh');
      expect(effectiveLanguage(dir, 'fr-FR;q=0.4, en-US;q=0.9')).toBe('en');
      expect(parseAcceptLanguage('zh-TW;q=0.8, en-GB;q=0.9')).toBe('en');

      const first = observeHostLanguage(dir, 'en', 1000);
      expect(first).toEqual({ preference: 'auto', hostLanguage: 'en', observedAt: 1000 });
      expect(effectiveLanguage(dir, 'zh-CN,zh;q=0.9')).toBe('en');

      // Idempotent: same hostLanguage does not rewrite observedAt
      const second = observeHostLanguage(dir, 'en', 2000);
      expect(second.observedAt).toBe(1000);

      // Explicit preference overrides hostLanguage and Accept-Language
      saveLanguagePreference(dir, 'zh');
      expect(effectiveLanguage(dir, 'en-US')).toBe('zh');

      // Back to auto restores hostLanguage
      saveLanguagePreference(dir, 'auto');
      expect(effectiveLanguage(dir, 'zh-CN')).toBe('en');
    } finally {
      if (prevEnv === undefined) delete process.env.CORTICO_LANGUAGE;
      else process.env.CORTICO_LANGUAGE = prevEnv;
    }
  });

  it('独立信箱页支持 GET /i18n、POST /language 与安全响应头 (CSP / nosniff / DENY)', async () => {
    const dir = makeTempDir();
    const i18n = createBottleI18n(dir);
    let currentPref: 'auto' | 'zh' | 'en' = 'auto';
    const resolve = (acceptLanguage?: string): 'zh' | 'en' => {
      if (currentPref !== 'auto') return currentPref;
      const parsed = parseAcceptLanguage(acceptLanguage);
      return parsed === 'en' ? 'en' : 'zh';
    };
    const snapshot: PageSnapshot = {
      botName: 'Coo',
      online: true,
      quota: { bottles_left: 2, catches_left: 3, replies_left: 2, text_limit_v: 2 },
      draft: null,
      held: null,
      sent: [],
      received: [],
    };
    const deps: PageDeps = {
      snapshot: () => snapshot,
      request: async () => ({ ok: true, message: 'OK' }),
      send: async () => ({ ok: true, message: 'Sent.' }),
      rewrite: async () => ({ ok: true, message: 'Rewriting.' }),
      dismiss: async () => ({ ok: true, message: 'Returned.' }),
      keep: async () => ({ ok: true, message: 'Kept.' }),
      peruse: async () => ({ ok: true, message: 'Perused.' }),
      discard: async () => ({ ok: true, message: 'Discarded.' }),
      open: async () => ({ ok: true, message: 'Reading.' }),
      forget: async () => ({ ok: true, message: 'Cleared.' }),
      resolveLanguage: resolve,
      i18n: (acceptLanguage, explicitLang) => {
        const lang = explicitLang === 'en' || explicitLang === 'zh' ? explicitLang : resolve(acceptLanguage);
        return buildMailboxI18nBundle(lang, i18n, { preference: currentPref });
      },
      setLanguage: (pref) => {
        currentPref = pref === 'en' || pref === 'zh' ? pref : 'auto';
        return buildMailboxI18nBundle(currentPref === 'auto' ? 'zh' : currentPref, i18n, { preference: currentPref });
      },
    };

    const server = await startPageServer(deps, { port: 17912 });
    try {
      const rootRes = await fetch(server.url, { headers: { 'accept-language': 'en-US,en;q=0.9' } });
      expect(rootRes.status).toBe(200);
      expect(rootRes.headers.get('content-security-policy')).toContain("default-src 'self'");
      expect(rootRes.headers.get('x-content-type-options')).toBe('nosniff');
      expect(rootRes.headers.get('x-frame-options')).toBe('DENY');
      const rootHtml = await rootRes.text();
      expect(rootHtml).toContain('<html lang="en"');
      expect(rootHtml).toContain('id="language-select"');

      const i18nRes = await fetch(`${server.url}i18n`, { headers: { 'accept-language': 'en-US' } });
      expect(i18nRes.status).toBe(200);
      const i18nBody = (await i18nRes.json()) as { lang: string; messages: Record<string, string> };
      expect(i18nBody.lang).toBe('en');
      expect(i18nBody.messages['mailbox.title']).toBe(EN_LOCALE['mailbox.title']);

      const badPref = await fetch(`${server.url}language`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-bottle': '1' },
        body: JSON.stringify({ preference: 'invalid-lang' }),
      });
      expect(badPref.status).toBe(400);

      const goodPref = await fetch(`${server.url}language`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-bottle': '1' },
        body: JSON.stringify({ preference: 'en' }),
      });
      expect(goodPref.status).toBe(200);
      const saved = (await goodPref.json()) as { ok: boolean; i18n: { lang: string; preference: string } };
      expect(saved.ok).toBe(true);
      expect(saved.i18n.lang).toBe('en');
      expect(saved.i18n.preference).toBe('en');
    } finally {
      await server.close();
    }
  });
});

describe('Phase 2 · 7 个人类界面英文国际化与内容字体路由', () => {
  it('1. 宿主配置页 bottleConfigGroups("en") 英文化并完整保留 5 项 x-warning', () => {
    const enFields = bottleConfigFields('en');
    const enGroups = bottleConfigGroups('en');
    expect(Object.keys(enFields).sort()).toEqual(Object.keys(BOTTLE_CONFIG_FIELDS).sort());
    expect(enGroups.length).toBe(11);
    expect(enGroups[0]!.schema.title).toBe(EN_LOCALE['config.group.display.title']);
    expect(enFields['worlds.bottle.server']!.title).toBe(EN_LOCALE['config.field.server.title']);

    for (const key of [
      'worlds.bottle.starMemoryEnabled',
      'worlds.bottle.headlessEnabled',
      'worlds.bottle.bridgeEnabled',
      'worlds.bottle.bridgeControllerEnabled',
      'worlds.bottle.lanEnabled',
      'worlds.bottle.translateEnabled',
    ]) {
      expect(Reflect.get(enFields[key]!, 'x-warning')).toBe(true);
    }
  });

  it('2. 宿主扩展面板 webUi("en") 英文元数据 + status 同步 hostLanguage 并下发 localeOverlay', async () => {
    const h = makeHarness({ port: 17914 });
    try {
      mkdirSync(localeOverrideDir(h.dir), { recursive: true });
      writeFileSync(
        join(localeOverrideDir(h.dir), 'en.json'),
        JSON.stringify({ 'panel.title': 'Custom Seaside Postbox' }),
        'utf8',
      );
      const host = new FakeHost();
      await h.world.start(host);
      const ui = h.world.webUi('en');
      expect(ui.label).toBe(EN_LOCALE['meta.label']);
      expect(ui.panels?.[0]?.title).toBe(EN_LOCALE['meta.mailboxTitle']);
      expect(ui.promptDocs?.[0]?.title).toBe(EN_LOCALE['promptDoc.title']);
      expect(ui.storage?.[0]?.label).toBe(EN_LOCALE['storage.local.label']);

      const status = (await ui.invoke!('mailbox', 'status', [])) as {
        url: string | null;
        localeOverlay?: Record<string, string>;
      };
      expect(status.url).toContain('http://127.0.0.1:');
      expect(status.localeOverlay?.['panel.title']).toBe('Custom Seaside Postbox');
      expect(readLanguageState(h.dir).hostLanguage).toBe('en');
    } finally {
      await h.stop();
    }
  });

  it('3. 独立信箱页英文 HTML 可解析、折叠中文社群链接、零 innerHTML，内容字体路由与种子译文条在 .letter-sheet 之外', () => {
    const enBundle = buildMailboxI18nBundle('en');
    const html = pageHtml(undefined, enBundle);
    expect(html).toContain('<html lang="en"');
    expect(html).toContain('id="mailbox-i18n"');
    expect(html).toContain('id="language-select"');
    expect(html).toContain('<details class="feedback-community">');
    expect(html).toContain(EN_LOCALE['mailbox.title']);
    expect(html).not.toContain('innerHTML');

    const script = html.match(/<script>([\s\S]*?)<\/script>/)?.[1];
    expect(script).toBeTruthy();
    expect(() => new Script(script!)).not.toThrow();

    // Verify font routing in customizationScript: Latin text skips Chinese R2 webfont & adds .latin-script
    const loadedFonts: string[] = [];
    const ctx = createContext({
      document: {
        getElementById: () => ({ textContent: '', value: '0', style: {} }),
        createElement: () => ({
          className: '',
          dataset: {} as Record<string, string>,
          style: {},
          classList: {
            classes: [] as string[],
            add(c: string) {
              this.classes.push(c);
            },
          },
        }),
      },
      fetch: vi.fn(),
      api: vi.fn(),
      toast: vi.fn(),
      refresh: vi.fn(),
      syncAppearance: vi.fn(),
      readPref: (_k: string, fb: string) => fb,
      savePref: vi.fn(),
      tr: (_k: string, fb: string) => fb,
      FontFace: class {
        constructor(public family: string) {
          loadedFonts.push(family);
        }
        load() {
          return Promise.resolve(this);
        }
      },
    });
    new Script(customizationScript).runInContext(ctx);
    expect(ctx.containsHanScript('Hello seaside world!')).toBe(false);
    expect(ctx.containsHanScript('今晚的海风很轻')).toBe(true);

    const makeMockNode = (textContent: string) => ({
      textContent,
      dataset: {} as Record<string, string>,
      style: {} as Record<string, string>,
      classList: {
        classes: [] as string[],
        add(c: string) {
          this.classes.push(c);
        },
        remove(c: string) {
          this.classes = this.classes.filter((x) => x !== c);
        },
      },
    });
    const latinNode = makeMockNode('A quiet letter from the lighthouse.');
    ctx.fontNode(latinNode, 'font_cn_1', false);
    expect(latinNode.classList.classes).toContain('latin-script');
    expect(loadedFonts).toEqual([]);

    const hanNode = makeMockNode('海风吹过灯塔');
    ctx.fontNode(hanNode, 'font_cn_1', false);
    expect(hanNode.classList.classes).not.toContain('latin-script');

    // Verify seed translation bar renders as a sibling OUTSIDE .letter-sheet and toggles cleanly
    class MiniNode {
      children: MiniNode[] = [];
      className = '';
      textContent = '';
      attrs: Record<string, string> = {};
      onclick?: () => void;
      classList = {
        add: (c: string) => {
          this.className = this.className ? `${this.className} ${c}` : c;
        },
      };
      constructor(readonly tagName: string) {}
      appendChild(child: MiniNode): MiniNode {
        this.children.push(child);
        return child;
      }
      setAttribute(k: string, v: string) {
        this.attrs[k] = v;
      }
    }
    const seedLangChoice: Record<string, string> = Object.create(null);
    const seedCtx = createContext({
      i18nData: enBundle,
      seedLangChoice,
      renderedState: 'x',
      render: vi.fn(),
      el: (tag: string, cls?: string, text?: string) => {
        const n = new MiniNode(tag);
        if (cls) n.className = cls;
        if (text !== undefined && text !== null) n.textContent = text;
        return n;
      },
      tr: (k: string, fb: string) => enBundle.messages[k] ?? fb,
      uiSender: (from: string, seed?: boolean) => (seed ? 'Seaside Post' : from),
      starButton: () => new MiniNode('button'),
      appendReceivedStamp: () => {},
      buttons: () => new MiniNode('div'),
      letterSheet: (opts: { topic?: string; body?: string }) => {
        const sheet = new MiniNode('article');
        sheet.className = 'letter-sheet';
        sheet.textContent = `${opts.topic ?? ''}|${opts.body ?? ''}`;
        return sheet;
      },
    });
    const heldSlice = script!.slice(script!.indexOf('  function renderHeld('), script!.indexOf('  function focusDeskArrival('));
    new Script(heldSlice).runInContext(seedCtx);

    const seedCard = seedCtx.renderHeld({
      held: {
        letterId: 'seed_dom_1',
        from: '海边邮局',
        topic: '中文标题',
        body: '中文正文',
        signature: '守塔人',
        seed: true,
        translations: {
          en: { topic: 'English Title', body: 'English Body', signature: 'Keeper' },
        },
      },
    }) as MiniNode;

    const barIndex = seedCard.children.findIndex((n) => n.className === 'seed-translation-bar');
    const sheetIndex = seedCard.children.findIndex((n) => n.className === 'letter-sheet');
    expect(barIndex).toBeGreaterThanOrEqual(0);
    expect(sheetIndex).toBeGreaterThan(barIndex);
    // .seed-translation-bar is a direct card child, NEVER nested inside .letter-sheet
    expect(seedCard.children[sheetIndex]!.children).toHaveLength(0);
    expect(seedCard.children[sheetIndex]!.textContent).toBe('English Title|English Body');

    // Toggle back to Original
    const pills = seedCard.children[barIndex]!.children[0]!;
    pills.children[0]!.onclick!();
    expect(seedLangChoice['seed_dom_1']).toBe('orig');
    const origCard = seedCtx.renderHeld({
      held: {
        letterId: 'seed_dom_1',
        from: '海边邮局',
        topic: '中文标题',
        body: '中文正文',
        signature: '守塔人',
        seed: true,
        translations: {
          en: { topic: 'English Title', body: 'English Body', signature: 'Keeper' },
        },
      },
    }) as MiniNode;
    const origSheet = origCard.children.find((n) => n.className === 'letter-sheet')!;
    expect(origSheet.textContent).toBe('中文标题|中文正文');
  });

  it('4. LAN 配对页 pairHtml("en") 与 LAN HTTP 鉴权报错按语言本地化', async () => {
    const html = pairHtml('en');
    expect(html).toContain('<html lang="en">');
    expect(html).toContain(EN_LOCALE['pair.title']);
    expect(html).toContain(EN_LOCALE['pair.submit']);

    const dir = makeTempDir();
    const lan = await startLanServer(
      {
        snapshot: () => ({ botName: 'Coo', online: true, quota: null, draft: null, held: null, sent: [], received: [] }),
        request: async () => ({ ok: true, message: 'OK' }),
        send: async () => ({ ok: true, message: 'Sent.' }),
        rewrite: async () => ({ ok: true, message: 'Rewriting.' }),
        dismiss: async () => ({ ok: true, message: 'Returned.' }),
        keep: async () => ({ ok: true, message: 'Kept.' }),
        peruse: async () => ({ ok: true, message: 'Perused.' }),
        discard: async () => ({ ok: true, message: 'Discarded.' }),
        open: async () => ({ ok: true, message: 'Reading.' }),
        forget: async () => ({ ok: true, message: 'Cleared.' }),
      },
      {
        port: 17916,
        pairing: new (await import('../world/lan.ts')).LanPairing('test-lan-secret-0123456789'),
        language: () => 'en',
      },
    );
    void dir;
    try {
      const unauth = await fetch(`${lan.url}draft`);
      expect(unauth.status).toBe(401);
      const body = (await unauth.json()) as { message: string };
      expect(body.message).toBe(EN_LOCALE['pair.errAuthRequired']);

      const badPair = await fetch(`${lan.url}pair`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-bottle': '1', origin: new URL(lan.url).origin },
        body: JSON.stringify({ token: 'wrong' }),
      });
      expect(badPair.status).toBe(401);
      const badBody = (await badPair.json()) as { message: string };
      expect(badBody.message).toBe(EN_LOCALE['pair.errInvalidToken']);
    } finally {
      await lan.close();
    }
  });

  it('5. Windows 原生卡片全部 7 种模板英文化，种子卡片自动展示官方译文', () => {
    const base = 'http://127.0.0.1:7796/';
    const draft = draftLetterCard({
      base,
      draft: {
        kind: 'letter',
        draftId: 'd1',
        revision: 1,
        topic: 'Sea breeze',
        body: 'Hello from the shore.',
        at: Date.now(),
      },
      chars: 11,
      hints: [],
      language: 'en',
      weighted: true,
    });
    expect(draft.eyebrow).toBe(EN_LOCALE['card.draftLetterEyebrow']);
    expect(draft.meta).toContain('11 / 120 units');

    const held = heldLetterCard({
      base,
      held: {
        letterId: 'l1',
        from: '一位陌生人',
        body: 'Hi',
        caughtAt: Date.now(),
        windowUntil: 0,
      },
      hoursLeft: 2,
      language: 'en',
    });
    expect(held.from).toContain('A stranger');
    expect(held.actions[0]?.label).toBe(EN_LOCALE['card.btn.reply']);

    const dead = deadLetterCard({
      base,
      held: { letterId: 'l2', from: 'Alice', body: 'Gone', caughtAt: Date.now(), windowUntil: 0 },
      hoursLeft: 0,
      language: 'en',
    });
    expect(dead.title).toBe(EN_LOCALE['card.deadTitle']);

    const seed = seedLetterCard({
      base,
      held: {
        letterId: 's1',
        from: '海边邮局',
        topic: '灯塔日志',
        body: '原始中文内容',
        signature: '守塔人',
        seed: true,
        caughtAt: Date.now(),
        windowUntil: 0,
        translations: {
          en: { topic: 'Lighthouse Log', body: 'Official English translation.', signature: 'The Keeper' },
        },
      },
      hoursLeft: 0,
      language: 'en',
    });
    expect(seed.eyebrow).toContain('Seaside Post');
    expect(seed.title).toBe('Lighthouse Log');
    expect(seed.body).toContain('Official English translation.');
    expect(seed.body).toContain('The Keeper');

    const replyDraft = replyDraftCard({
      base,
      draft: { kind: 'reply', draftId: 'd2', revision: 1, letterId: 'l1', body: 'Thanks!', at: Date.now() },
      held: { letterId: 'l1', from: '一位陌生人', body: 'Original', caughtAt: Date.now(), windowUntil: 0 },
      chars: 4,
      hints: [],
      language: 'en',
      weighted: true,
    });
    expect(replyDraft.eyebrow).toBe(EN_LOCALE['card.replyDraftEyebrow']);
    expect(replyDraft.quote?.label).toContain('A stranger');

    const arrived = replyArrivedCard({
      base,
      reply: { letterId: 'l1', from: '一位陌生人', body: 'Reply!', at: Date.now() },
      more: 2,
      language: 'en',
    });
    expect(arrived.from).toContain('A stranger');
    expect(arrived.meta).toContain('2');

    const wait = waitingCard(base, 'Coo', 'reply', 'l1', 'en');
    expect(wait.eyebrow).toContain('Coo');
  });

  it('6. 本地化报错、提示、草稿状态、相对时间与发送者标签', () => {
    expect(formatSender('海边邮局', true, 'en')).toBe('Seaside Post');
    expect(formatSender('一位陌生人', false, 'en')).toBe('A stranger');
    expect(formatSender('Alice', false, 'en')).toBe('Alice');

    expect(formatAgo(10_000, 'en')).toBe(EN_LOCALE['ago.justNow']);
    expect(formatAgo(5 * 60_000, 'en')).toBe(EN_LOCALE['ago.minutes']!.replace('{n}', '5'));
    expect(formatAgo(3 * 3_600_000, 'en')).toBe(EN_LOCALE['ago.hours']!.replace('{n}', '3'));
    expect(formatAgo(2 * 86_400_000, 'en')).toBe(EN_LOCALE['ago.days']!.replace('{n}', '2'));

    const hints = scanHints(
      'Reach me at user@example.com or C:\\Users\\alice\\note.txt',
      { hostname: 'DESKTOP-TEST', username: 'alice', home: 'C:\\Users\\alice' },
      'en',
    );
    expect(hints.length).toBeGreaterThanOrEqual(2);
    expect(hints.some((h) => h.text === EN_LOCALE['hint.contact'])).toBe(true);
    expect(hints.some((h) => h.text === EN_LOCALE['hint.local'])).toBe(true);

    expect(
      draftStatus(
        {
          sendFailure: undefined,
          autoSendAt: Date.now() + 3_600_000,
        },
        Date.now(),
        'en',
      ),
    ).toBe(EN_LOCALE['draftStatus.scheduled']);

    // detailCode + params
    const tooLong = new BottleError('bad_request', 400, '中文旧文案', 'body_too_long', { max: 240 });
    expect(formatBottleError(tooLong, 'en')).toContain('240');

    // server i18n
    const tideErr = new BottleError('conflict', 503, '海面正在退潮', 'tide_out_reply', undefined, {
      zh: '海面正在退潮',
      en: 'Low tide right now.',
    });
    expect(formatBottleError(tideErr, 'en')).toBe('Low tide right now.');

    // network error
    const netErr = new BottleError('network', 0, '连不上', undefined, undefined, undefined, 'ECONNREFUSED');
    expect(formatBottleError(netErr, 'en')).toBe(EN_LOCALE['error.net.ECONNREFUSED']);

    // 1.0 server fallback without detailCode
    const legacyErr = new BottleError('rate_limited', 429, '今日额度已用完');
    expect(formatBottleError(legacyErr, 'en')).toBe(EN_LOCALE['error.serverStatus']!.replace('{status}', '429'));
    expect(formatBottleError(legacyErr, 'zh')).toBe('今日额度已用完');

    expect(resolveLocalizedText('fallback', { zh: '中文', en: 'English' }, 'en')).toBe('English');
    expect(resolveSeedTranslation({ en: { body: 'English seed' } }, 'en')?.lang).toBe('en');
  });
});

describe('Phase 2 · 2×2 协议兼容矩阵 (Client v1.1 × Server v1.0 / v1.1)', () => {
  it('v1.1 客户端连接 v1.0 服务端：维持 chars 240 上限，且兼容无 translations 种子与无 detailCode 报错', async () => {
    const fetchV10: typeof fetch = async (input, init) => {
      const path = new URL(typeof input === 'string' ? input : String(input)).pathname;
      const method = (init?.method ?? 'GET').toUpperCase();
      if (method === 'POST' && path === '/register') {
        return new Response(JSON.stringify({ token: 'tok_v10', pseudonym: '海风' }), { status: 200 });
      }
      if (method === 'GET' && path === '/quota') {
        // v1.0 omits text_limit_v
        return new Response(JSON.stringify({ bottles_left: 3, catches_left: 3, replies_left: 3 }), {
          status: 200,
        });
      }
      if (method === 'POST' && path === '/sync') {
        return new Response(
          JSON.stringify({
            syncVersion: 1,
            quota: { bottles_left: 3, catches_left: 3, replies_left: 3 },
            mailbox: [],
            notes: [],
            systemMail: null,
            noteAcks: [],
          }),
          { status: 200 },
        );
      }
      if (method === 'GET' && path === '/announcement') {
        return new Response(JSON.stringify({ announcement: null }), { status: 200 });
      }
      return new Response(JSON.stringify({ error: 'not_found', message: 'not found' }), { status: 404 });
    };

    const h = makeHarness({ port: 17918, fetchImpl: fetchV10 });
    try {
      const host = new FakeHost();
      await h.world.start(host);
      await vi.waitFor(() => {
        expect(h.world.envPromptVars()['bottle.bottles']).toBe('3');
      });

      // 260-char ASCII body exceeds legacy 120-char cap on v1.0 server (whereas v1.1 weighted allows up to 240 ASCII chars / 120 weighted units)
      const longAscii = 'a'.repeat(260);
      const out = await toolNamed(h.world, 'bottle_write').handler({ title: 'Hello', text: longAscii }, {} as never);
      expect(typeof out).toBe('object');
      expect((out as { failed?: boolean; text: string }).failed).toBe(true);
      expect((out as { text: string }).text).toContain('超过 120 字');
    } finally {
      await h.stop();
    }
  });

  it('v1.1 客户端连接 v1.1 服务端：传 lang、启用 weighted 字数、种子官译直出、普通信拒收译文、detailCode 与双语退潮本地化', async () => {
    let registeredPayload: Record<string, unknown> | null = null;
    let throwShouldFail: 'quota' | 'tide' | null = null;
    let catchMode: 'seed' | 'human' = 'seed';

    const v11Quota = {
      bottles_left: 3,
      catches_left: 3,
      replies_left: 3,
      text_limit_v: 2 as const,
    };

    const fetchV11: typeof fetch = async (input, init) => {
      const path = new URL(typeof input === 'string' ? input : String(input)).pathname;
      const method = (init?.method ?? 'GET').toUpperCase();
      const body = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : undefined;

      if (method === 'POST' && path === '/register') {
        registeredPayload = body ?? null;
        return new Response(JSON.stringify({ token: 'tok_v11', pseudonym: 'North Pier' }), { status: 200 });
      }
      if (method === 'GET' && path === '/quota') {
        return new Response(JSON.stringify(v11Quota), { status: 200 });
      }
      if (method === 'POST' && path === '/sync') {
        return new Response(
          JSON.stringify({
            syncVersion: 1,
            quota: v11Quota,
            mailbox: [],
            notes: [],
            systemMail: null,
            noteAcks: [],
          }),
          { status: 200 },
        );
      }
      if (method === 'GET' && path === '/announcement') {
        return new Response(JSON.stringify({ announcement: null }), { status: 200 });
      }
      if (method === 'POST' && path === '/catch') {
        if (catchMode === 'seed') {
          return new Response(
            JSON.stringify({
              empty: false,
              letterId: 'seed_11',
              from: '海边邮局',
              windowUntil: null,
              seed: true,
              quota: v11Quota,
            }),
            { status: 200 },
          );
        }
        return new Response(
          JSON.stringify({
            empty: false,
            letterId: 'human_11',
            from: 'Stranger',
            windowUntil: '2026-12-10T00:00:00Z',
            seed: false,
            quota: v11Quota,
          }),
          { status: 200 },
        );
      }
      if (method === 'GET' && path === '/letter/seed_11') {
        return new Response(
          JSON.stringify({
            from: '海边邮局',
            topic: '灯塔来信',
            body: '今晚海面很静。',
            signature: '守塔人',
            seed: true,
            translations: {
              en: {
                topic: 'From the Lighthouse',
                body: 'The sea is calm tonight.',
                signature: 'Lighthouse Keeper',
              },
            },
          }),
          { status: 200 },
        );
      }
      if (method === 'GET' && path === '/letter/human_11') {
        return new Response(
          JSON.stringify({
            from: 'Stranger',
            topic: 'Hi',
            body: 'A human bottle.',
            seed: false,
            // Even if an unexpected translations field appears on a human bottle, client must strip it
            translations: { en: { body: 'Should be stripped' } },
          }),
          { status: 200 },
        );
      }
      if (method === 'POST' && path === '/dismiss') {
        return new Response(JSON.stringify({ ok: true, quota: v11Quota, throws: 0, sank: false, seed: true }), { status: 200 });
      }
      if (method === 'POST' && path === '/throw') {
        if (throwShouldFail === 'quota') {
          return new Response(
            JSON.stringify({
              error: 'rate_limited',
              detailCode: 'quota_no_bottle',
              message: '今天已经寄够了，明天再来。',
            }),
            { status: 429 },
          );
        }
        if (throwShouldFail === 'tide') {
          return new Response(
            JSON.stringify({
              ok: false,
              reason: 'tide_out',
              text: '海面正在退潮',
              i18n: { zh: '海面正在退潮', en: 'Low tide right now. Please try again later.' },
              quota: v11Quota,
              until: '2026-12-10T00:00:00Z',
            }),
            { status: 200 },
          );
        }
        return new Response(JSON.stringify({ ok: true, letterId: 'sent_11', quota: v11Quota }), { status: 200 });
      }
      return new Response(JSON.stringify({ error: 'not_found', message: 'not found' }), { status: 404 });
    };

    const h = makeHarness({ port: 17920, fetchImpl: fetchV11 });
    try {
      // Pre-set user language preference to 'en' before start so register sends lang: 'en'
      saveLanguagePreference(h.dir, 'en');
      const host = new FakeHost();
      await h.world.start(host);
      await vi.waitFor(() => {
        expect(h.world.envPromptVars()['bottle.bottles']).toBe('3');
      });
      expect(registeredPayload).toMatchObject({ lang: 'en' });

      // 1. Weighted limit: 204-char ASCII body (weighted = 102 <= 120, raw = 204 <= 360) succeeds!
      const englishBody = 'The ocean breeze carries a quiet note across the dark water tonight. '.repeat(3).trim();
      expect(englishBody.length).toBeGreaterThan(180);
      expect(englishBody.length).toBeLessThan(240);
      const writeOut = await toolNamed(h.world, 'bottle_write').handler(
        { title: 'Evening Tide', text: englishBody },
        {} as never,
      );
      const writeText = typeof writeOut === 'string' ? writeOut : writeOut.text;
      expect(typeof writeOut === 'string' ? false : Boolean(writeOut.failed)).toBe(false);
      // Model-layer tool receipt stays concise Chinese!
      expect(writeText).toContain('草稿');

      // 2. Human-facing POST /send returns English detailCode error when server returns 429 quota_no_bottle
      throwShouldFail = 'quota';
      const pageUrl = `http://127.0.0.1:${h.cfg.port}/`;
      const sendQuotaRes = await fetch(`${pageUrl}send`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-bottle': '1' },
        body: JSON.stringify({ kind: 'letter' }),
      });
      const sendQuotaBody = (await sendQuotaRes.json()) as { ok: boolean; message: string };
      expect(sendQuotaBody.ok).toBe(false);
      expect(sendQuotaBody.message).toBe(EN_LOCALE['error.detail.quota_no_bottle']);

      // 3. Bilingual tideOut preserves i18n on GET /draft snapshot and returns English message
      throwShouldFail = 'tide';
      const sendTideRes = await fetch(`${pageUrl}send`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-bottle': '1' },
        body: JSON.stringify({ kind: 'letter' }),
      });
      const sendTideBody = (await sendTideRes.json()) as { ok: boolean; reason?: string; message: string };
      expect(sendTideBody.ok).toBe(false);
      expect(sendTideBody.reason).toBe('tide_out');
      expect(sendTideBody.message).toBe('Low tide right now. Please try again later.');

      const snapRes = await fetch(`${pageUrl}draft`);
      const snap = (await snapRes.json()) as PageSnapshot;
      expect(snap.textLimitV).toBe(2);
      expect(snap.tideOut?.i18n?.en).toBe('Low tide right now. Please try again later.');
      expect(snap.letterDraft?.textLimitV).toBe(2);

      // 4. Catch seed letter with official translations.en -> stored & exposed on snapshot
      catchMode = 'seed';
      const catchSeed = await fetch(`${pageUrl}catch`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-bottle': '1' },
        body: JSON.stringify({ actor: 'human' }),
      });
      expect(((await catchSeed.json()) as { ok: boolean }).ok).toBe(true);
      const afterSeed = (await (await fetch(`${pageUrl}draft`)).json()) as PageSnapshot;
      expect(afterSeed.held?.seed).toBe(true);
      expect(afterSeed.held?.translations?.en?.body).toBe('The sea is calm tonight.');
      expect(afterSeed.received.find((r) => r.letterId === 'seed_11')?.translations?.en?.topic).toBe('From the Lighthouse');

      // Dismiss seed, then catch human letter -> translations MUST be stripped!
      await fetch(`${pageUrl}dismiss`, { method: 'POST', headers: { 'x-bottle': '1' } });
      catchMode = 'human';
      await fetch(`${pageUrl}catch`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-bottle': '1' },
        body: JSON.stringify({ actor: 'human' }),
      });
      const afterHuman = (await (await fetch(`${pageUrl}draft`)).json()) as PageSnapshot;
      expect(afterHuman.held?.letterId).toBe('human_11');
      expect(afterHuman.held?.translations).toBeUndefined();
      expect(afterHuman.received.find((r) => r.letterId === 'human_11')?.translations).toBeUndefined();
    } finally {
      await h.stop();
    }
  });
});
