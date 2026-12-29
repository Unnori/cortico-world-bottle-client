import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Script, createContext } from 'node:vm';
import { gzipSync } from 'node:zlib';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { NOTE_TTL_MS } from '../shared/contract.ts';
import { BOTTLE_DEFAULTS } from '../world/config.ts';
import { DataBackupManager, captureBackup } from '../world/data-backup.ts';
import { withDatabase } from '../world/local-db.ts';
import { bottleI18n, buildMailboxI18nBundle, formatMessage } from '../world/locales/index.ts';
import { handlePage } from '../world/page.ts';
import { renderExtrasHtml } from '../world/page-extras.ts';
import { pageHtml } from '../world/page-view.ts';
import { PrivateBackup } from '../world/private-desk.ts';
import { replyAccount } from '../world/reply-landing.ts';
import { LocalStore } from '../world/store.ts';
import { BottleWorld } from '../world/world.ts';
import { FakeHost } from './fake-host.ts';
import { callTool, makeHarness, type Harness } from './helpers.ts';

const activeHarnesses: Harness[] = [];
const tempDirs: string[] = [];

afterEach(async () => {
  for (const h of activeHarnesses.splice(0)) await h.stop();
  for (const dir of tempDirs.splice(0)) rmSync(dir, { recursive: true, force: true });
  vi.restoreAllMocks();
});

function trackHarness(opts: Parameters<typeof makeHarness>[0] = {}): Harness {
  const h = makeHarness({ port: 0, ...opts });
  activeHarnesses.push(h);
  return h;
}

describe('pre-release client audit fixes', () => {
  it('locks down HTTP /data/action across surfaces and excludes private letters from DataBackupManager counts', async () => {
    const h = trackHarness();
    const host = new FakeHost();
    await h.world.start(host);
    const page = h.world.pageDeps();
    const store = Reflect.get(h.world, 'store') as LocalStore;
    const scope = replyAccount(h.cfg.server!, store.identity?.clientId ?? 'family-1')!.scope;

    store.addSent({ letterId: 'public-sent', body: '普通寄信', at: h.clock.t });
    store.addSent({ letterId: 'private-sent', body: '亲笔私信', at: h.clock.t });
    store.saveOriginal({ letterId: 'private-sent', scope, writer: 'parent', signedRoot: null });

    const manager = new DataBackupManager(h.dir, { isPrivate: (id) => h.world['isPrivateCorrespondence'](id) });
    expect(manager.status().counts.sent).toBe(1);
    const encoded = gzipSync(JSON.stringify(captureBackup(h.dir, ['letters'])));
    const up = manager.begin({ size: encoded.length }) as { id: string };
    manager.chunk({ id: up.id, offset: 0, data: encoded.toString('base64') });
    const preview = (await manager.preview({ id: up.id })) as { current: { sent: number }; incoming: { sent: number } };
    expect(preview.current.sent).toBe(1);
    expect(preview.incoming.sent).toBe(1);

    // Card surface rejected completely.
    expect((await handlePage(page, 'POST', '/data/action', { surface: 'card', body: { method: 'status' } })).status).toBe(403);
    expect((await handlePage(page, 'POST', '/data/device', { surface: 'card', body: { id: 'dev-1', preferences: {}, assets: [] } })).status).toBe(403);

    // Remote and page HTTP /data/action cannot invoke export, backup, download, begin, confirm or removeBackup.
    for (const surface of ['remote', 'page'] as const) {
      for (const method of ['export', 'backup', 'download', 'begin', 'preview', 'confirm', 'removeBackup']) {
        const res = await handlePage(page, 'POST', '/data/action', { surface, body: { method, input: {} } });
        expect(res.status).toBe(403);
      }
    }

    // /data/action status only returns device IDs, never backups or counts.
    await handlePage(page, 'POST', '/data/device', { surface: 'page', body: { id: 'browser-1', preferences: { readingSize: 24 }, assets: [] } });
    const statusRes = await handlePage(page, 'POST', '/data/action', { surface: 'remote', body: { method: 'status' } });
    expect(statusRes.status).toBe(200);
    expect(statusRes.json).toEqual({ devices: ['browser-1'] });
  });

  it('round-trips legacy private replies without receivedAt through PrivateBackup and omits sentinel 0 from standaloneReplies', async () => {
    const dirA = mkdtempSync(join(tmpdir(), 'bottle-priv-a-'));
    const dirB = mkdtempSync(join(tmpdir(), 'bottle-priv-b-'));
    tempDirs.push(dirA, dirB);
    const scope = 'scope_test_private_backup';

    const storeA = new LocalStore(dirA);
    storeA.load();
    storeA.addSent({ letterId: 'priv-1', body: '亲笔原信', at: 1000 });
    storeA.saveOriginal({ letterId: 'priv-1', scope, writer: 'parent', signedRoot: null });
    storeA.addReply({ letterId: 'priv-1', from: '远方来客', body: '旧版无收信时间回音', at: 2000 });
    storeA.load();

    const backupA = new PrivateBackup(dirA, storeA, () => 5000);
    const exported1 = (await backupA.prepare(scope, 'strong-passphrase')) as { ok: true; file: string };
    expect(exported1.ok).toBe(true);

    const storeB = new LocalStore(dirB);
    storeB.load();
    const backupB = new PrivateBackup(dirB, storeB, () => 6000);
    const compared1 = (await backupB.prepare(scope, 'strong-passphrase', exported1.file)) as { ok: true; token: string; count: number };
    expect(backupB.restore(scope, compared1.token)).toBe(2);
    storeB.load();
    expect(storeB.privateReplies[0]?.receivedAt).toBe(0);

    // Subsequent export & compare on the restored DB must NOT throw on sentinel receivedAt: 0.
    const exported2 = (await backupB.prepare(scope, 'strong-passphrase')) as { ok: true; file: string };
    expect(exported2.ok).toBe(true);
    const compared2 = (await backupB.prepare(scope, 'strong-passphrase', exported2.file)) as { ok: true; count: number; current: number };
    expect(compared2).toMatchObject({ ok: true, count: 2, current: 2 });

    // World snapshot omits sentinel 0 on standaloneReplies.
    const h = trackHarness();
    await h.world.start(new FakeHost());
    await Reflect.get(h.world, 'syncSea').call(h.world, true);
    const wStore = Reflect.get(h.world, 'store') as LocalStore;
    const wScope = replyAccount(h.cfg.server!, wStore.identity!.clientId)!.scope;
    withDatabase(h.dir, (db) => {
      db.prepare('INSERT INTO local_records VALUES(?,?,0,?)').run('private-link', 'legacy-priv', JSON.stringify({ letterId: 'legacy-priv', scope: wScope }));
      db.prepare('INSERT INTO local_records VALUES(?,?,0,?)').run(
        'private-reply',
        'legacy-priv',
        JSON.stringify({ letterId: 'legacy-priv', scope: wScope, from: '海客', body: '回音', at: 3000, receivedAt: 0 }),
      );
    });
    wStore.load();
    const snapReply = h.world.pageDeps().snapshot(undefined, 'page').standaloneReplies?.find((r) => r.letterId === 'legacy-priv');
    expect(snapReply).toBeTruthy();
    expect(snapReply?.receivedAt).toBeUndefined();
  });

  it('recovers from 401 after two transient ECONNRESET /register failures without needing a World restart', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'bottle-reauth-net-'));
    tempDirs.push(dir);
    const clock = { t: Date.parse('2026-12-25T08:00:00+08:00') };
    const secrets = new Map<string, string>([['BOTTLE_PROD_TOKEN', 'stale_rejected_token']]);
    let registerShouldReset = true;
    let issued = 0;

    const world = new BottleWorld(
      {
        id: 'bottle',
        cfg: { ...BOTTLE_DEFAULTS, enabled: true, port: 0, surface: 'page' },
        timezone: 'Asia/Shanghai',
        botName: 'Coo',
        botDir: dir,
        packageDir: dir,
        dataDir: dir,
        repoRoot: dir,
        secret: (n) => secrets.get(n) ?? '',
        storeSecret: (n, v) => { secrets.set(n, v); },
        persist: () => {},
        restart: async () => {},
      },
      {
        now: () => clock.t,
        fetchImpl: async (input, init) => {
          const url = new URL(typeof input === 'string' ? input : String(input));
          const auth = new Headers(init?.headers).get('authorization') ?? '';
          if (url.pathname === '/register') {
            if (registerShouldReset) {
              const err = Object.assign(new Error('fetch failed'), { cause: Object.assign(new Error('reset'), { code: 'ECONNRESET' }) });
              throw err;
            }
            const token = `fresh_tok_${++issued}`;
            return new Response(JSON.stringify({ token, pseudonym: '潮声#1024' }), { status: 200, headers: { 'content-type': 'application/json' } });
          }
          if (auth !== `Bearer fresh_tok_${issued}` || issued === 0) {
            return new Response(JSON.stringify({ error: 'unauthorized', message: '无效令牌' }), { status: 401, headers: { 'content-type': 'application/json' } });
          }
          if (url.pathname === '/sync') {
            return new Response(JSON.stringify({ error: 'not_found' }), { status: 404, headers: { 'content-type': 'application/json' } });
          }
          if (url.pathname === '/quota') {
            return new Response(
              JSON.stringify({ bottles_left: 2, catches_left: 3, replies_left: 2, send_cap: 5, catch_cap: 10, reply_window_hours: 72 }),
              { status: 200, headers: { 'content-type': 'application/json' } },
            );
          }
          return new Response(JSON.stringify([]), { status: 200, headers: { 'content-type': 'application/json' } });
        },
      },
    );

    try {
      await world.start(new FakeHost());
      // Burn both reauthTries while /register fails with ECONNRESET.
      await Reflect.get(world, 'refreshQuota').call(world);
      await Reflect.get(world, 'refreshQuota').call(world);
      expect(Reflect.get(world, 'token').call(world)).toBe('');

      // Network recovers: next syncSea / ensureIdentityOnce must self-heal without restart.
      registerShouldReset = false;
      clock.t += 11 * 60_000;
      await Reflect.get(world, 'syncSea').call(world, true);
      expect(secrets.get('BOTTLE_PROD_TOKEN')).toBe('fresh_tok_1');
      expect(Reflect.get(world, 'online')).toBe(true);
    } finally {
      await world.stop();
    }
  });

  it('rolls back staged pending notes on definitive 4xx errors and unblocks deletion after 7-day NOTE_TTL_MS', async () => {
    let failStatus = 429;
    const base = trackHarness();
    const h = trackHarness({
      fetchImpl: async (input, init) => {
        const url = new URL(typeof input === 'string' ? input : String(input));
        if (url.pathname === '/note' && failStatus > 0) {
          return new Response(JSON.stringify({ error: 'quota', message: '今天打捞机会已用完。' }), {
            status: failStatus,
            headers: { 'content-type': 'application/json' },
          });
        }
        return Reflect.get(base.world, 'client').fetchImpl(input, init);
      },
    });
    const host = new FakeHost();
    await h.world.start(host);
    const store = Reflect.get(h.world, 'store') as LocalStore;
    store.addSent({ letterId: 'ordinary-1', body: '原信', at: h.clock.t });
    store.addReply({ letterId: 'ordinary-1', from: '回信人', body: '回信', at: h.clock.t });

    const page = h.world.pageDeps();
    expect((await page.requestNote!('ordinary-1', 'page')).ok).toBe(true);
    await callTool(h.world, 'bottle_note', { text: '谢谢你的回信！' });
    h.world.onTurnEnded();

    // 429 rolls back pending SQLite row while keeping in-memory noteDraft.
    const rejected = await page.note!('ordinary-1', 'page');
    expect(rejected.ok).toBe(false);
    expect(Reflect.get(h.world, 'receivedNotes').outgoing('ordinary-1')).toBeUndefined();
    expect(page.snapshot().noteDraft?.body).toBe('谢谢你的回信！');

    // Genuine network error stages pending; before 7 days /forget is blocked, after 7 days /forget succeeds.
    failStatus = 0;
    const notes = Reflect.get(h.world, 'receivedNotes');
    notes.stageOutgoing('ordinary-1', '断网待确认纸条', 'Coo');
    expect((await page.forget('ordinary-1')).ok).toBe(false);
    h.clock.t += NOTE_TTL_MS + 1000;
    expect((await page.forget('ordinary-1')).ok).toBe(true);
  });

  it('keeps privateNoteDraft isolated from ordinary noteDraft and preserves translate auth across held expiry', async () => {
    const h = trackHarness();
    const host = new FakeHost();
    await h.world.start(host);
    await Reflect.get(h.world, 'syncSea').call(h.world, true);
    const page = h.world.pageDeps();
    const store = Reflect.get(h.world, 'store') as LocalStore;
    const scope = replyAccount(h.cfg.server!, store.identity!.clientId)!.scope;

    // Seed one ordinary replied thread and one private replied thread.
    store.addSent({ letterId: 'pub-thread', body: '普通原信', at: h.clock.t });
    store.addReply({ letterId: 'pub-thread', from: '路人甲', body: '普通回信', at: h.clock.t });
    store.addSent({ letterId: 'priv-thread', body: '亲笔原信', at: h.clock.t });
    store.saveOriginal({ letterId: 'priv-thread', scope, writer: 'parent', signedRoot: null });
    store.addReply({ letterId: 'priv-thread', from: '路人乙', body: '私人回音', at: h.clock.t, receivedAt: h.clock.t }, { letterId: 'priv-thread', replyId: 'r_priv', scope, private: true });

    // Draft a private note: must NOT appear in ordinary snapshot or block ordinary requestNote.
    expect(await page.personal!({ action: 'note', letterId: 'priv-thread', reply: true, confirm: true }, 'page')).toMatchObject({ ok: true });
    await host.deliverDeferred(h.world);
    expect(await callTool(h.world, 'bottle_note', { text: '给私人回音的小纸条' })).toContain('已放进信箱');
    h.world.onTurnEnded();

    expect(page.snapshot(undefined, 'page').noteDraft).toBeNull();
    expect((await page.requestNote!('pub-thread', 'page')).ok).toBe(true);
    expect(await callTool(h.world, 'bottle_note', { text: '给普通回信的小纸条' })).toContain('已放进信箱');
    h.world.onTurnEnded();

    expect(page.snapshot(undefined, 'page').noteDraft?.body).toBe('给普通回信的小纸条');
    const pView = (await page.personal!({ action: 'view' }, 'page')) as { letters: Array<{ letterId: string; noteDraft?: string }> };
    expect(pView.letters.find((l) => l.letterId === 'priv-thread')?.noteDraft).toBe('给私人回音的小纸条');

    // Active model turn blocks hijacking readingGate via peruse.
    h.world.onRunPhase({ state: 'model', running: [], enteredAt: '' });
    expect((await page.peruse('pub-thread')).ok).toBe(false);
    h.world.onRunPhase({ state: 'idle', running: [], enteredAt: '' });

    // Pet translation on held letter survives held window expiry mid-turn (within AUTH_TTL_MS).
    h.throwAs('english-peer', 'Hello from across the sea, wishing you peaceful nights.');
    await page.request('catch', 'human');
    const heldId = page.snapshot().held!.letterId;
    h.clock.t += 71 * 3600_000 + 59 * 60_000;
    expect((await page.translatePet!({ letterId: heldId, part: 'body', targetLang: 'zh' })).ok).toBe(true);
    await host.deliverDeferred(h.world);

    // Expire held letter 2 minutes later (still inside AUTH_TTL_MS) via snapshot() -> pruneExpired().
    h.clock.t += 2 * 60_000;
    expect(page.snapshot().held).toBeNull();
    // Action tools remain gated and bottle_save_translation still succeeds!
    expect(await callTool(h.world, 'bottle_write', { title: '越权写信', text: '不该成功' })).toContain('翻译');
    expect(await callTool(h.world, 'bottle_save_translation', { letterId: heldId, part: 'body', lang: 'zh', body: '来自海对岸的问候，祝你夜里安宁。' })).toContain('译文已保存');
    h.world.onTurnEnded();
    expect(page.snapshot().received.find((r) => r.letterId === heldId)?.translations?.zh?.body).toContain('来自海对岸的问候');
  });

  it('fixes WebUI target letterId bindings, non-seed translation language matching, customSvg color preservation, English botName SSR, BYOK whitespace, and shelved card dismissal', async () => {
    // 1. English SSR bundle includes panel.botName (no Chinese 桌宠 leak in renderExtrasHtml).
    const enBundle = buildMailboxI18nBundle('en', bottleI18n);
    expect(enBundle.messages['panel.botName']).toBe('the companion');
    const enExtras = renderExtrasHtml((key, vars) => formatMessage(enBundle.messages[key] ?? key, vars));
    expect(enExtras).toContain('Ask the companion to rewrite');
    expect(enExtras).not.toContain('桌宠');

    // 2. Evaluate actual inline functions extracted from pageHtml().
    const script = pageHtml().match(/<script>([\s\S]*?)<\/script>/)![1]!;
    const capturedButtons: Array<Array<Record<string, unknown>>> = [];
    const el = (tag: string, cls?: string | null, text?: string) => ({
      tagName: tag,
      className: cls ?? '',
      textContent: text ?? '',
      children: [] as any[],
      classList: { add() {} },
      appendChild(child: any) { this.children.push(child); return child; },
      setAttribute() {},
    });
    const ctx: any = createContext({
      i18nData: { lang: 'zh', messages: {} },
      translationModeChoice: {},
      seedLangChoice: {},
      el,
      tr: (_k: string, fb = _k) => fb,
      uiSender: (f: string) => f,
      starButton: () => el('button'),
      letterSheet: () => el('div'),
      appendReceivedStamp: () => {},
      seedTranslationBar: () => el('div'),
      buildBilingualPanel: () => el('div'),
      clampRange: (v: unknown, min: number, max: number, fb: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fb),
      buttons: (specs: Array<Record<string, unknown>>) => { capturedButtons.push(specs); return el('div'); },
    });
    new Script(script.slice(script.indexOf('  function renderDeadHeld('), script.indexOf('  function translationSourceText('))).runInContext(ctx);
    new Script(script.slice(script.indexOf('  function renderSeedHeld('), script.indexOf('  function focusDeskArrival('))).runInContext(ctx);
    new Script(script.slice(script.indexOf('  function initialDecorations('), script.indexOf('  function drawParentDraft('))).runInContext(ctx);

    ctx.renderDeadHeld({ held: { letterId: 'dead-42', from: '旅人', body: '', dead: true } }, el('section'));
    ctx.renderSeedHeld({ held: { letterId: 'seed-99', from: '海边邮局', body: '故事', seed: true } }, el('section'));
    expect(capturedButtons[0]?.[0]).toMatchObject({ path: '/keep', letterId: 'dead-42' });
    expect(capturedButtons[1]?.[0]).toMatchObject({ path: '/dismiss', letterId: 'seed-99' });

    // Non-seed letter with cached 'en' translation returns null in 'zh' UI (preserving original & offering zh translation), while seed keeps fallback.
    ctx.i18nData = { lang: 'zh', messages: {} };
    expect(ctx.letterTranslationState('v-1', 'body', { en: { body: 'English cached' } }, '中文原信', null, false)).toBeNull();
    expect(ctx.letterTranslationState('v-1', 'body', { zh: { body: '中文译文' } }, 'Bonjour tout le monde', null, false)).toMatchObject({ targetLang: 'zh', mode: 'trans' });
    expect(ctx.letterTranslationState('s-1', 'body', { en: { body: 'Official English' } }, '群岛故事', null, true)).toMatchObject({ targetLang: 'en', mode: 'orig' });

    // customSvg without color keeps color: undefined; doodle without color defaults to #456789.
    const decors = ctx.initialDecorations({
      v: 2,
      decorations: [
        { customSvg: '<svg viewBox="0 0 10 10"><circle cx="5" cy="5" r="4" fill="#ff3366"/></svg>', x: 50, y: 50, width: 20 },
        { doodle: 'rain-cloud', x: 20, y: 20, width: 20 },
      ],
    });
    expect(decors[0].color).toBeUndefined();
    expect(decors[1].color).toBe('#456789');

    // 3. Personal preview fresh canSend, BYOK full-width whitespace URL, and shelve dismissing native card.
    const h = trackHarness({
      config: {
        translateEnabled: true,
        translateBaseUrl: '\u3000https://translate.example.com/v1\u3000',
        translateModel: 'gpt-4o-mini',
      },
    });
    await h.world.start(new FakeHost());
    await Reflect.get(h.world, 'syncSea').call(h.world, true);
    const dismissedCards: string[] = [];
    Reflect.set(h.world, 'card', { available: true, show: vi.fn(), dismiss: (key: string) => dismissedCards.push(key), close: vi.fn(), dispose: vi.fn() });

    await callTool(h.world, 'bottle_write', { title: '暂存测试', text: '先放一放的信稿' });
    const lDraft = h.world.pageDeps().snapshot().letterDraft!;
    expect(await h.world.pageDeps().desk!({ action: 'shelve', kind: 'letter', draftId: lDraft.draftId, revision: lDraft.revision })).toMatchObject({ ok: true });
    expect(dismissedCards).toContain(`draft:${lDraft.draftId}`);

    const pView = (await h.world.pageDeps().personal!({ action: 'view' }, 'page')) as { byok?: string };
    expect(pView.byok).toBe('https://translate.example.com');
    const saved = (await h.world.pageDeps().personal!({ action: 'save', body: '亲笔草稿' }, 'page')) as { draft: { draftId: string; revision: number } };
    const preview = (await h.world.pageDeps().personal!({ action: 'preview', ...saved.draft }, 'page')) as { ok: true; canSend: boolean };
    expect(preview.ok).toBe(true);
    expect(typeof preview.canSend).toBe('boolean');
  });

  it('renders reconcile and discard actions on pending reply drafts and lets local mailbox discard break offline deadlocks', async () => {
    // 1. Verify renderDraft renders both reconcile (/desk) and discard (/discard) for deliveryLocked: 'pending' reply drafts.
    const script = pageHtml().match(/<script>([\s\S]*?)<\/script>/)![1]!;
    const capturedButtons: Array<Array<Record<string, unknown>>> = [];
    const el = (tag: string, cls?: string | null, text?: string) => ({
      tagName: tag,
      className: cls ?? '',
      textContent: text ?? '',
      dataset: {} as Record<string, string>,
      id: '',
      children: [] as any[],
      appendChild(child: any) { this.children.push(child); return child; },
    });
    const ctx: any = createContext({
      el,
      tr: (k: string, fb = k) => fb,
      botName: () => '小可爱',
      letterSheet: () => el('div'),
      buttons: (specs: Array<Record<string, unknown>>) => { capturedButtons.push(specs); return el('div'); },
    });
    new Script(script.slice(script.indexOf('  function renderDraft('), script.indexOf('  function renderHeld('))).runInContext(ctx);
    ctx.renderDraft(
      { kind: 'reply', draftId: 'd-stuck', revision: 2, body: '未决回信', letterId: 'l-1', deliveryLocked: 'pending' },
      { held: { letterId: 'l-1', body: '原信' }, received: [] },
    );
    expect(capturedButtons).toHaveLength(1);
    expect(capturedButtons[0]).toMatchObject([
      { path: '/desk', body: { action: 'reconcile', kind: 'reply', draftId: 'd-stuck', revision: 2 } },
      { path: '/discard', kind: 'reply', ref: { draftId: 'd-stuck', revision: 2 } },
    ]);

    // 2. Offline human-confirmed discard unlocks both replyDraft and past-deadline held letter, while card/tool/unreferenced discard stay blocked.
    let failReply = true;
    const base = trackHarness({ config: { headlessEnabled: true, randomWake: false } });
    const h = trackHarness({
      config: { headlessEnabled: true, randomWake: false },
      fetchImpl: async (input, init) => {
        const url = new URL(typeof input === 'string' ? input : String(input));
        if (url.pathname === '/reply' && failReply) {
          throw Object.assign(new Error('fetch failed'), { cause: Object.assign(new Error('reset'), { code: 'ECONNRESET' }) });
        }
        return Reflect.get(base.world, 'client').fetchImpl(input, init);
      },
    });
    const host = new FakeHost();
    await h.world.start(host);
    base.throwAs('peer', '白塘旧货市场的旧锁');
    await callTool(h.world, 'bottle_catch');
    await host.deliverDeferred(h.world);
    await callTool(h.world, 'bottle_reply', { text: '两分钟，不买也不学，看完就走。' });
    h.world.onTurnEnded();

    const page = h.world.pageDeps();
    expect((await page.send('reply')).ok).toBe(false);
    const stuck = page.snapshot().replyDraft!;
    expect(stuck.deliveryLocked).toBe('pending');
    expect(JSON.stringify(captureBackup(h.dir))).not.toContain('replyKey');

    // Unreferenced discard, card surface discard, and AI tool discard are all blocked.
    expect((await page.discard('reply')).ok).toBe(false);
    expect((await handlePage(page, 'POST', '/discard', { surface: 'card', body: { kind: 'reply', draftId: stuck.draftId, revision: stuck.revision } })).json).toMatchObject({ ok: false });
    expect(await callTool(h.world, 'bottle_discard_draft', { draftId: stuck.draftId!, revision: stuck.revision! })).toContain('待核对');

    // Advance clock past hold window while offline: explicit local page discard clears draft AND expires held.
    h.clock.t += 80 * 3_600_000;
    const released = await handlePage(page, 'POST', '/discard', { surface: 'page', body: { kind: 'reply', draftId: stuck.draftId, revision: stuck.revision } });
    expect(released.json).toMatchObject({ ok: true });
    expect(page.snapshot().replyDraft).toBeNull();
    expect(page.snapshot().held).toBeNull();

    // 3. Personal parentDraft reconcile unlocks an unreceived /throw/parent attempt and blocks remote callers.
    const store = Reflect.get(h.world, 'store') as LocalStore;
    const account = replyAccount(h.cfg.server!, store.identity!.clientId)!;
    const savedParent = (await page.personal!({ action: 'save', body: '待核对亲笔信' }, 'page')) as { draft: { draftId: string; revision: number } };
    store.setDeliveryPending(store.parentDraft!, true, { scope: account.scope, operation: 'op_unreceived_parent_1234567890' });
    expect(await page.personal!({ action: 'reconcile', ...savedParent.draft }, 'remote')).toMatchObject({ ok: false });
    vi.spyOn(Reflect.get(h.world, 'client'), 'sync').mockResolvedValueOnce({
      syncVersion: 1,
      quota: { bottles_left: 2, catches_left: 2, replies_left: 2, original_v: 1, parent_v: 1 },
      mailbox: [],
      notes: [],
      originals: { owner: account.owner, losses: [], recovered: [] },
    });
    expect(await page.personal!({ action: 'reconcile', ...savedParent.draft }, 'page')).toMatchObject({ ok: true });
    expect(store.parentDraft?.deliveryPending).toBeUndefined();
  });

  it('breaks pending letterDraft deadlocks (missing/mismatched throwIntent, in-flight sendPending, background catching)', async () => {
    let blockThrow: (() => void) | null = null;
    let failThrow = false;
    const base = trackHarness({ config: { headlessEnabled: true, randomWake: false } });
    const h = trackHarness({
      config: { headlessEnabled: true, randomWake: false },
      fetchImpl: async (input, init) => {
        const url = new URL(typeof input === 'string' ? input : String(input));
        if (url.pathname === '/throw' && blockThrow) {
          await new Promise<void>((resolve) => {
            const release = blockThrow!;
            blockThrow = () => { release(); resolve(); };
          });
          if (failThrow) {
            throw Object.assign(new Error('fetch failed'), { cause: Object.assign(new Error('timeout'), { code: 'ETIMEDOUT' }) });
          }
        }
        return Reflect.get(base.world, 'client').fetchImpl(input, init);
      },
    });
    const host = new FakeHost();
    await h.world.start(host);
    const page = h.world.pageDeps();
    const store = Reflect.get(h.world, 'store') as LocalStore;

    // 1. Legacy/untracked letterDraft without throwIntent unlocks on explicit /desk reconcile when online.
    await callTool(h.world, 'bottle_write', { text: '我家鱼写了一封没有投递核对号的旧草稿。', title: '无核对号' });
    store.setDeliveryPending(store.letterDraft!, true);
    expect(store.letterDraft?.throwIntent).toBeUndefined();
    const legacyRef = { draftId: store.letterDraft!.draftId!, revision: store.letterDraft!.revision! };
    const legacyRes = await page.desk!({ action: 'reconcile', kind: 'letter', ...legacyRef });
    expect(legacyRes).toMatchObject({ ok: true, message: bottleI18n.t('zh', 'mailbox.repost.reconciledLegacy') });
    expect(store.letterDraft?.deliveryPending).toBeUndefined();

    // 2. Mismatched throwIntent.scope unlocks on explicit /desk reconcile instead of looping on mailbox.repost.checking,
    //    even while background catching is active.
    store.setDeliveryPending(store.letterDraft!, true, { scope: 'f'.repeat(64), operation: 'op_foreign_scope_123456789012345' });
    Reflect.set(h.world, 'catching', true);
    const scopeRes = await page.desk!({
      action: 'reconcile',
      kind: 'letter',
      draftId: store.letterDraft!.draftId!,
      revision: store.letterDraft!.revision!,
    });
    Reflect.set(h.world, 'catching', false);
    expect(scopeRes).toMatchObject({ ok: true, message: bottleI18n.t('zh', 'mailbox.repost.reconciledLegacy') });
    expect(store.letterDraft?.deliveryPending).toBeUndefined();

    // 3. Matching throwIntent with tampered/unverifiable server delivery returns reconcileMismatch without unlocking for duplicate send.
    //    Also verify 1.1.1 regression: a failed /desk reconcile on letterDraft MUST release sendPending so a retry or /discard succeeds!
    const account = replyAccount(h.cfg.server!, store.identity!.clientId)!;
    store.setDeliveryPending(store.letterDraft!, true, { scope: account.scope, operation: 'op_tampered_123456789012345678' });
    Reflect.set(h.world, 'syncSupported', true);
    vi.spyOn(Reflect.get(h.world, 'client'), 'sync').mockRejectedValueOnce(
      Object.assign(new Error('network blip'), { code: 'network' }),
    );
    const failedReconcile = await page.desk!({
      action: 'reconcile',
      kind: 'letter',
      draftId: store.letterDraft!.draftId!,
      revision: store.letterDraft!.revision!,
    });
    expect(failedReconcile.ok).toBe(false);
    expect(Reflect.get(h.world, 'sendPending')).toBeNull();

    vi.spyOn(Reflect.get(h.world, 'client'), 'sync').mockResolvedValueOnce({
      syncVersion: 1,
      quota: { bottles_left: 2, catches_left: 2, replies_left: 2, original_v: 1 },
      mailbox: [],
      notes: [],
      originals: {
        owner: account.owner,
        losses: [],
        recovered: [],
        delivery: { letterId: 'l_forged', operation: 'op_tampered_123456789012345678', at: Date.now() },
      },
    });
    const mismatchRes = await page.desk!({
      action: 'reconcile',
      kind: 'letter',
      draftId: store.letterDraft!.draftId!,
      revision: store.letterDraft!.revision!,
    });
    expect(mismatchRes).toMatchObject({ ok: false, message: bottleI18n.t('zh', 'mailbox.repost.reconcileMismatch') });
    expect(store.letterDraft?.deliveryPending).toBe(true);
    store.setDeliveryPending(store.letterDraft!, false);

    // 4. Clicking reconcile while initial sendPending (/throw) is still in flight awaits sendPending instead of throwing repost.busy.
    let releaseThrow!: () => void;
    blockThrow = () => {};
    const waitGate = new Promise<void>((resolve) => { releaseThrow = resolve; });
    const origBlock = blockThrow;
    blockThrow = () => { origBlock(); };
    failThrow = true;
    let unblockHttp: (() => void) | null = null;
    blockThrow = null;
    vi.spyOn(Reflect.get(h.world, 'client'), 'throwLetter').mockImplementationOnce(async () => {
      await new Promise<void>((r) => { unblockHttp = r; });
      throw Object.assign(new Error('network timeout'), { code: 'network' });
    });
    const activeRef = { draftId: store.letterDraft!.draftId!, revision: store.letterDraft!.revision! };
    const sendPromise = page.send('letter', activeRef);
    await vi.waitFor(() => expect(store.letterDraft?.deliveryPending).toBe(true));
    vi.spyOn(Reflect.get(h.world, 'client'), 'sync').mockResolvedValueOnce({
      syncVersion: 1,
      quota: { bottles_left: 2, catches_left: 2, replies_left: 2, original_v: 1 },
      mailbox: [],
      notes: [],
      originals: { owner: account.owner, losses: [], recovered: [] },
    });
    const reconcilePromise = page.desk!({ action: 'reconcile', kind: 'letter', ...activeRef });
    unblockHttp!();
    void releaseThrow;
    void waitGate;
    expect((await sendPromise).ok).toBe(false);
    const settledReconcile = await reconcilePromise;
    expect(settledReconcile).toMatchObject({ ok: true, message: bottleI18n.t('zh', 'mailbox.offshore.reconciledNotSent') });
    expect(store.letterDraft?.deliveryPending).toBeUndefined();
  });

  it('replaces window.confirm with in-page #confirm-dialog and shows live busyLabel feedback during slow actions', async () => {
    const html = pageHtml();
    expect(html).toContain('id="confirm-dialog" closedby="any"');
    const script = html.match(/<script>([\s\S]*?)<\/script>/)![1]!;
    const afterAskConfirm = script.slice(script.indexOf('  function renderDraft('), script.indexOf('  var paperTarget ='));
    const parentDraftScript = script.slice(script.indexOf('  function drawParentDraft('), script.indexOf('    var titleHead='));
    // Every confirm flow in main mailbox rendering and pending parentDraft routes through askConfirm (#confirm-dialog), never raw window.confirm.
    expect(afterAskConfirm.match(/window\.confirm/g)?.length ?? 0).toBe(0);
    expect(parentDraftScript.match(/window\.confirm/g)?.length ?? 0).toBe(0);

    const nodes = new Map<string, any>();
    const makeNode = (tag: string, cls = '', text = '') => {
      const listeners = new Map<string, Array<(...args: any[]) => void>>();
      const attrs = new Map<string, string>();
      const classSet = new Set(cls.split(/\s+/).filter(Boolean));
      const node: any = {
        tagName: tag.toUpperCase(),
        className: cls,
        textContent: text,
        disabled: false,
        open: false,
        returnValue: '',
        dataset: {} as Record<string, string>,
        id: '',
        parentElement: null as any,
        children: [] as any[],
        classList: {
          add(c: string) { classSet.add(c); },
          contains(c: string) { return classSet.has(c); },
        },
        setAttribute(k: string, v: string) { attrs.set(k, v); },
        getAttribute(k: string) { return attrs.get(k) ?? null; },
        removeAttribute(k: string) { attrs.delete(k); },
        appendChild(child: any) { child.parentElement = node; node.children.push(child); return child; },
        querySelectorAll(sel: string) {
          return sel === 'button' ? node.children.filter((c: any) => c.tagName === 'BUTTON') : [];
        },
        addEventListener(type: string, fn: (...args: any[]) => void) {
          const list = listeners.get(type) ?? [];
          list.push(fn);
          listeners.set(type, list);
        },
        dispatch(type: string, ev: any = {}) {
          for (const fn of listeners.get(type) ?? []) fn(ev);
        },
      };
      return node;
    };

    const confirmDialog = makeNode('dialog', 'feedback-dialog');
    confirmDialog.showModal = vi.fn(() => { confirmDialog.open = true; });
    confirmDialog.close = vi.fn((val?: string) => {
      if (val !== undefined) confirmDialog.returnValue = val;
      confirmDialog.open = false;
      confirmDialog.dispatch('close');
    });
    const confirmTitle = makeNode('h2');
    const confirmCopy = makeNode('p');
    const confirmCancel = makeNode('button');
    const confirmOk = makeNode('button');
    const repostDialog = makeNode('dialog');
    const offshoreDialog = makeNode('dialog');
    nodes.set('confirm-dialog', confirmDialog);
    nodes.set('confirm-title', confirmTitle);
    nodes.set('confirm-copy', confirmCopy);
    nodes.set('confirm-cancel', confirmCancel);
    nodes.set('confirm-ok', confirmOk);
    nodes.set('repost-dialog', repostDialog);
    nodes.set('offshore-dialog', offshoreDialog);

    const toasts: Array<{ msg: string; bad?: boolean }> = [];
    const apiCalls: Array<{ path: string; payload: any; resolve: (v: any) => void }> = [];
    const blockedWindowConfirm = vi.fn(() => false);

    const ctx: any = createContext({
      busy: false,
      waiting: false,
      waitStarted: 0,
      starPending: false,
      state: {
        letterDraft: { kind: 'letter', draftId: 'd-1', revision: 3, topic: '三点半', body: '海风很轻。', deliveryLocked: 'pending' },
        held: null,
        received: [],
      },
      window: { confirm: blockedWindowConfirm },
      document: {
        getElementById: (id: string) => nodes.get(id) ?? makeNode('div'),
      },
      el: (tag: string, cls?: string | null, text?: string) => makeNode(tag, cls ?? '', text ?? ''),
      tr: (k: string, fb?: string) => bottleI18n.t('zh', k as any) || fb || k,
      botName: () => '鱼鱼',
      letterSheet: () => makeNode('div'),
      toast: (msg: string, bad?: boolean) => { toasts.push({ msg, bad }); },
      refresh: vi.fn(),
      reveal: vi.fn(),
      focusDeskArrival: vi.fn(),
      api: (path: string, payload: any) =>
        new Promise((resolve) => {
          apiCalls.push({ path, payload, resolve });
        }),
    });

    const slice = script.slice(script.indexOf('  function run('), script.indexOf('  function renderHeld('));
    new Script(slice).runInContext(ctx);

    const card = ctx.renderDraft(ctx.state.letterDraft, ctx.state);
    const actionsBox = card.children.find((c: any) => c.className === 'actions');
    const [reconcileBtn, discardBtn] = actionsBox.children;
    expect(reconcileBtn.textContent).toBe('核对海边状态');
    expect(discardBtn.textContent).toBe('删除本机未决稿');
    expect(discardBtn.getAttribute('aria-haspopup')).toBe('dialog');

    // 1. Clicking reconcile shows live "正在核对…" label, disables sibling button, and surfaces busy toast on extra clicks.
    reconcileBtn.onclick();
    expect(reconcileBtn.textContent).toBe('正在核对…');
    expect(reconcileBtn.getAttribute('aria-busy')).toBe('true');
    expect(discardBtn.disabled).toBe(true);
    reconcileBtn.onclick();
    expect(toasts.at(-1)?.msg).toBe('正在处理上一项操作，请稍候。');
    expect(apiCalls).toHaveLength(1);
    apiCalls[0]!.resolve({ ok: false, message: '还没连上海边。' });
    await Promise.resolve();
    await Promise.resolve();
    expect(reconcileBtn.textContent).toBe('核对海边状态');
    expect(reconcileBtn.getAttribute('aria-busy')).toBeNull();
    expect(discardBtn.disabled).toBe(false);

    // 2. Even when browser blocks window.confirm (returns false), clicking discard opens #confirm-dialog and deletes on confirm.
    discardBtn.onclick();
    expect(blockedWindowConfirm).not.toHaveBeenCalled();
    expect(confirmDialog.open).toBe(true);
    expect(confirmTitle.textContent).toBe('删除这份本机未决稿？');
    expect(confirmOk.textContent).toBe('确认删除');

    // Cancel leaves draft untouched.
    confirmCancel.onclick();
    expect(confirmDialog.open).toBe(false);
    expect(apiCalls).toHaveLength(1);

    // Reopen and confirm deletion -> sends /discard with exact draftId & revision and shows "正在删除…" while in flight.
    discardBtn.onclick();
    expect(confirmDialog.open).toBe(true);
    confirmOk.onclick();
    await Promise.resolve();
    expect(confirmDialog.open).toBe(false);
    expect(apiCalls).toHaveLength(2);
    expect(apiCalls[1]).toMatchObject({
      path: '/discard',
      payload: { kind: 'letter', draftId: 'd-1', revision: 3 },
    });
    expect(discardBtn.textContent).toBe('正在删除…');
    expect(reconcileBtn.disabled).toBe(true);
    apiCalls[1]!.resolve({ ok: true, message: '这封不写了。' });
    await Promise.resolve();
    await Promise.resolve();
    expect(discardBtn.textContent).toBe('删除本机未决稿');
    expect(reconcileBtn.disabled).toBe(false);
  });
});
