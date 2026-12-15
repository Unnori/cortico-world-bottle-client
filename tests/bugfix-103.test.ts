import { mkdtempSync, readFileSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { request as httpRequest } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createApi, sha256 } from '../server/app.ts';
import { makeLedgerReader } from '../server/blind.ts';
import { Db } from '../server/db.ts';
import { startBottleServer } from '../server/main.ts';
import { makeTuningReader } from '../server/tuning.ts';
import { parseArchive } from '../world/archive.ts';
import {
  DataBackupManager,
  TRANSFER_CHUNK_BYTES,
  captureBackup,
  parseBackup,
} from '../world/data-backup.ts';
import { FEEDBACK_WALL_URL, POSTSCRIPT_URL, WORLD_VERSION } from '../world/feedback.ts';
import { isLoopbackUrl } from '../world/host-open.ts';
import { LanPairing, startLanServer } from '../world/lan.ts';
import { digest, writeLocalDocument } from '../world/local-db.ts';
import { NoteCache } from '../world/note-cache.ts';
import { handlePage, pageHtml, type PageDeps, type PageServer } from '../world/page.ts';
import { LocalStore } from '../world/store.ts';
import { WakeScheduler } from '../world/wake.ts';
import { FakeHost } from './fake-host.ts';
import { makeHarness, type Harness } from './helpers.ts';

const dirs: string[] = [];
const harnesses: Harness[] = [];
const pageServers: PageServer[] = [];
const bottleServers: Array<{ close(): Promise<void> }> = [];
const managers: DataBackupManager[] = [];

function tempDir(prefix = 'bottle-103-'): string {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  dirs.push(dir);
  return dir;
}

async function stageBackup(manager: DataBackupManager, payload: unknown): Promise<any> {
  const bytes = Buffer.isBuffer(payload) ? payload : gzipSync(JSON.stringify(payload));
  const started = manager.begin({ size: bytes.length }) as { id: string };
  for (let offset = 0; offset < bytes.length; offset += TRANSFER_CHUNK_BYTES) {
    manager.chunk({
      id: started.id,
      offset,
      data: bytes.subarray(offset, offset + TRANSFER_CHUNK_BYTES).toString('base64'),
    });
  }
  return manager.preview({ id: started.id });
}

function minimalPageDeps(): PageDeps {
  return {
    snapshot: () => ({ draft: null, held: null, sent: [], received: [], quota: null, online: true }),
    request: vi.fn(async () => ({ ok: true })),
    send: vi.fn(async () => ({ ok: true })),
    rewrite: vi.fn(async () => ({ ok: true })),
    dismiss: vi.fn(async () => ({ ok: true })),
    keep: vi.fn(async () => ({ ok: true })),
    peruse: vi.fn(async () => ({ ok: true })),
    discard: vi.fn(async () => ({ ok: true })),
    open: vi.fn(async () => ({ ok: true })),
    forget: vi.fn(async () => ({ ok: true })),
  };
}

afterEach(async () => {
  for (const h of harnesses.splice(0)) await h.stop();
  for (const s of pageServers.splice(0)) await s.close();
  for (const s of bottleServers.splice(0)) await s.close();
  for (const m of managers.splice(0)) m.dispose();
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

describe('1.0.3 quick-jump buttons & page rendering', () => {
  it('renders feedback-wall and postscript quick-jump buttons in both footer and feedback dialog', () => {
    const html = pageHtml();
    const manifest=JSON.parse(readFileSync(new URL('../package.json',import.meta.url),'utf8'));
    expect(WORLD_VERSION).toBe(manifest.version);
    expect(html).toContain(`V${manifest.version}`);
    expect(html).toContain(`id="shortcut-feedback-wall" href="${FEEDBACK_WALL_URL}" target="_blank" rel="noopener noreferrer"`);
    expect(html).toContain(`id="shortcut-postscript" href="${POSTSCRIPT_URL}" target="_blank" rel="noopener noreferrer"`);
    expect(html).toContain(`id="feedback-wall-link" href="${FEEDBACK_WALL_URL}" target="_blank" rel="noopener noreferrer"`);
    expect(html).toContain(`id="feedback-postscript-link" href="${POSTSCRIPT_URL}" target="_blank" rel="noopener noreferrer"`);
    expect(html).toContain('--ok:#246743');
    expect(html).toContain('--ok:#a2ddba');
    expect(html).not.toContain('.letter-card .buttons');

    // Direct offline WeChat appreciation modal button at the very bottom of the mailbox footer.
    const footerStart = html.indexOf('<footer class="mailbox-footer">');
    const footerEnd = html.indexOf('</footer>', footerStart);
    const footerHtml = html.slice(footerStart, footerEnd);
    const dataIdx = footerHtml.indexOf('id="device-data"');
    const tipBtnIdx = footerHtml.indexOf('id="tip-qr-open"');
    expect(dataIdx).toBeGreaterThan(-1);
    expect(tipBtnIdx).toBeGreaterThan(dataIdx);
    expect(html).toContain('id="tip-dialog"');
    expect(html).toContain('src="/tip-qr.jpg"');
    expect(html).toContain('src="/tip-sticker.png"');
    expect(html).toContain('有钱的捧个钱场，没钱的捧个人场');
    expect(html).toContain('可以选择匿名，也可以留言');
  });

  it('serves bundled offline tip QR and sticker images without external fetches', async () => {
    const deps = minimalPageDeps();
    const qr = await handlePage(deps, 'GET', '/tip-qr.jpg');
    expect(qr.status).toBe(200);
    expect(qr.binary?.mime).toBe('image/jpeg');
    expect(qr.binary?.bytes.byteLength).toBeGreaterThan(10_000);

    const sticker = await handlePage(deps, 'GET', '/tip-sticker.png');
    expect(sticker.status).toBe(200);
    expect(sticker.binary?.mime).toBe('image/png');
    expect(sticker.binary?.bytes.byteLength).toBeGreaterThan(10_000);
  });

  it('handles non-object JSON bodies on POST routes without throwing HTTP 500', async () => {
    const deps: PageDeps = {
      ...minimalPageDeps(),
      appearance: vi.fn(async () => ({ theme: 'sea', mode: 'light', palette: {} } as any)),
    };
    expect((await handlePage(deps, 'POST', '/open', { body: 'primitive' as any })).status).toBe(200);
    expect((await handlePage(deps, 'POST', '/send', { body: 'primitive' as any })).status).toBe(200);
    expect((await handlePage(deps, 'POST', '/note', { body: 'primitive' as any })).status).toBe(400);
    expect((await handlePage(deps, 'POST', '/wake', { body: 42 as any })).status).toBe(400);
    expect((await handlePage(deps, 'POST', '/appearance', { body: null as any })).status).toBe(400);
  });
});

describe('1.0.3 WakeScheduler, World & WebUI fixes', () => {
  it('clears queued remind task instead of deadlocking when interval increases before render', () => {
    const dir = tempDir();
    let now = Date.parse('2026-11-29T10:00:00+08:00');
    const wake = new WakeScheduler(join(dir, 'bottle-wake.json'), () => now, () => 0, 'Asia/Shanghai');

    // Arm remind lane, deliver one reminder.
    expect(wake.check({ write: false, catch: false, remind: true }, true)).toBeNull();
    now += 31 * 60_000;
    const first = wake.check({ write: false, catch: false, remind: true }, true);
    expect(first?.action).toBe('remind');
    expect(wake.render(first!.id, true)).toBe(true);
    wake.settled(first!.id, 'delivered');
    wake.turnEnded();

    // Queue next reminder after 35 minutes, then increase interval to 1 hour before render().
    now += 35 * 60_000;
    const second = wake.check({ write: false, catch: false, remind: true }, true);
    expect(second?.action).toBe('remind');
    wake.configure('remind', 1);
    expect(wake.render(second!.id, true)).toBe(false);
    expect(wake.snapshot().active).toBeNull();

    // After the new 1-hour interval elapses, check() schedules a new reminder cleanly.
    now += 61 * 60_000;
    const third = wake.check({ write: false, catch: false, remind: true }, true);
    expect(third?.action).toBe('remind');
  });

  it('reauth returns false on failed /register, coalesces concurrent 401s, and resets retry budget after success', async () => {
    let failRegister = false;
    let registerCalls = 0;
    let denyNextQuota = 0;
    let quotaAuths: string[] = [];

    const db = Db.open(null);
    let tokSeq = 0;
    const api = createApi(db, {
      now: () => Date.parse('2026-11-29T10:00:00+08:00'),
      timeZone: 'Asia/Shanghai',
      random: () => 0.5,
      newToken: () => `tok_${++tokSeq}`,
      ipLimit: 100,
    });

    const fetchImpl: typeof fetch = async (input, init) => {
      const url = new URL(typeof input === 'string' ? input : String(input));
      const headers = new Headers(init?.headers);
      const auth = headers.get('authorization') ?? '';
      if (url.pathname === '/register') {
        registerCalls++;
        if (failRegister) {
          return new Response(JSON.stringify({ error: 'down', message: 'unavailable' }), {
            status: 503,
            headers: { 'content-type': 'application/json' },
          });
        }
      }
      if (url.pathname === '/quota') {
        quotaAuths.push(auth);
        if (denyNextQuota > 0) {
          denyNextQuota--;
          return new Response(JSON.stringify({ error: 'unauthorized', message: 'expired' }), {
            status: 401,
            headers: { 'content-type': 'application/json' },
          });
        }
      }
      const res = api.handle({
        method: (init?.method ?? 'GET').toUpperCase(),
        path: url.pathname,
        token: auth.toLowerCase().startsWith('bearer ') ? auth.slice(7) : undefined,
        ip: '127.0.0.1',
        body: init?.body ? JSON.parse(String(init.body)) : undefined,
      });
      return new Response(JSON.stringify(res.body), {
        status: res.status,
        headers: { 'content-type': 'application/json' },
      });
    };

    const h = makeHarness({ fetchImpl, port: 0 });
    harnesses.push(h);
    await h.world.start(new FakeHost());
    await Reflect.get(h.world, 'syncPending');
    expect(registerCalls).toBe(1);

    // 1. Failed /register during 401 must NOT claim success using stale token.
    quotaAuths = [];
    failRegister = true;
    denyNextQuota = 1;
    const ok = await Reflect.get(h.world, 'reauth').call(h.world);
    expect(ok).toBe(false);
    expect(quotaAuths).toHaveLength(0);

    // 2. Concurrent 401s coalesce into a single /register call and succeed; retry count resets across 4 separate recoveries.
    failRegister = false;
    const authed = Reflect.get(h.world, 'authed').bind(h.world);
    for (let round = 0; round < 4; round++) {
      const beforeReg = registerCalls;
      denyNextQuota = 2;
      const [a, b] = await Promise.all([
        authed(() => Reflect.get(h.world, 'client').quota()),
        authed(() => Reflect.get(h.world, 'client').quota()),
      ]);
      expect(typeof a.bottles_left).toBe('number');
      expect(typeof b.bottles_left).toBe('number');
      expect(registerCalls - beforeReg).toBe(1);
    }
  });

  it('delivers non-headless bottle.mail summary after disabling headlessEnabled mid-queue', async () => {
    const h = makeHarness({ config: { headlessEnabled: true }, port: 0 });
    harnesses.push(h);
    const host = new FakeHost();
    await h.world.start(host);
    await Reflect.get(h.world, 'syncPending');

    // Enqueue a reply notification while headless is on, then disable headless before deferred delivery.
    await Reflect.get(h.world, 'acceptReplies').call(h.world, [{
      letterId: 'letter-1',
      from: '一位远方来客',
      body: '秘密回信正文',
      at: new Date(h.clock.t).toISOString(),
    }]);
    expect(host.deferred.length).toBeGreaterThan(0);

    h.cfg.headlessEnabled = false;
    Reflect.get(h.world, 'observeHeadlessSetting').call(h.world);

    const delivered = await host.deliverDeferred(h.world);
    const mail = delivered.find(e => e.type === 'bottle.mail');
    expect(mail).toBeDefined();
    expect(mail!.text).not.toContain('秘密回信正文');
    expect(mail!.text).toContain('收到回信');
  });

  it('accepts explicit letterId in bottle_reply during desktop open() when headlessEnabled is true, and opens re-caught letter past expired reply draft', async () => {
    const h = makeHarness({ config: { headlessEnabled: true }, port: 0 });
    harnesses.push(h);
    await h.world.start(new FakeHost());
    await Reflect.get(h.world, 'syncPending');

    const letterId = h.throwAs('alice', '海风吹来一封信。');
    const catchTool = h.world.tools().find(t => t.name === 'bottle_catch')!;
    await catchTool.handler({}, {} as any);

    // Simulate an expired reply draft retained for the same letterId, then openHeld() must still succeed.
    const store = Reflect.get(h.world, 'store') as LocalStore;
    store.setDraft({
      kind: 'reply',
      letterId,
      body: '上次超时未寄出的回信',
      at: h.clock.t - 1000,
      draftId: 'expired-draft-1',
      revision: 1,
      sendPolicy: 'manual',
      sendFailure: 'expired',
    });

    const openRes = await h.world.pageDeps().open('page');
    expect(openRes.ok).toBe(true);

    const replyTool = h.world.tools().find(t => t.name === 'bottle_reply')!;
    const mismatch = await replyTool.handler({ text: '写错目标的回信', letterId: 'other-id' }, {} as any);
    expect(mismatch).toEqual({ text: expect.stringContaining('回信目标与当前一起读的信不一致'), failed: true });

    const okReply = await replyTool.handler({ text: '认真写给你的新回信', letterId }, {} as any);
    expect(okReply).toContain('回信草稿已放进信箱');
  });

  it('recognizes IPv6 loopback URLs and returns { ok: true } from LAN /pair', async () => {
    expect(isLoopbackUrl('http://[::1]:7796/')).toBe(true);
    expect(isLoopbackUrl('http://127.0.0.1:7796/')).toBe(true);
    expect(isLoopbackUrl('https://example.com/')).toBe(false);

    const token = 'pair-token-103';
    const server = await startLanServer(minimalPageDeps(), { port: 0, pairing: new LanPairing(token) });
    pageServers.push(server);
    const base = `http://127.0.0.1:${server.port}`;
    const res = await fetch(`${base}/pair`, {
      method: 'POST',
      headers: { origin: base, 'x-bottle': '1', 'content-type': 'application/json' },
      body: JSON.stringify({ token }),
    });
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ ok: true });
  });
});

describe('1.0.3 archive & DataBackupManager fixes', () => {
  it('preserves schemaVersion in parseArchive and preserves local notes on v1 replace', async () => {
    const at = Date.parse('2026-11-29T10:00:00+08:00');
    const v1 = parseArchive({ schemaVersion: 1, exportedAt: new Date(at).toISOString(), entries: [] });
    const v2 = parseArchive({ schemaVersion: 2, exportedAt: new Date(at).toISOString(), entries: [] });
    expect(v1.schemaVersion).toBe(1);
    expect(v2.schemaVersion).toBe(2);

    const dest = tempDir();
    writeLocalDocument(join(dest, 'bottle-letterbook.json'), { sent: [{ letterId: 'old', body: '旧信', at }] });
    writeLocalDocument(join(dest, 'bottle-notes.json'), {
      schemaVersion: 1,
      notes: [{
        id: 'n1',
        letterId: 'old',
        from: '伙伴',
        body: '留在本机的小纸条',
        at: new Date(at).toISOString(),
        expiresAt: new Date(at + 86_400_000).toISOString(),
      }],
    });
    const m = new DataBackupManager(dest);
    managers.push(m);
    const preview = await stageBackup(m, Buffer.from(JSON.stringify({
      schemaVersion: 1,
      exportedAt: new Date(at).toISOString(),
      entries: [{ kind: 'sent', value: { letterId: 'new-sent', body: '导入的新信', at } }],
    })));
    expect(preview.categories.map((c: any) => c.id)).not.toContain('notes');
    await m.confirm({ id: preview.id, mode: 'replace', backup: false });

    const notes = new NoteCache(dest, () => at);
    notes.load();
    expect(notes.all().map(n => n.body)).toEqual(['留在本机的小纸条']);
  });

  it('restores legacy bare drafts without kind, deduplicates expired reply drafts, and rejects malformed drafts cleanly', async () => {
    const at = Date.parse('2026-11-29T10:00:00+08:00');
    const rawDraft = Buffer.from(JSON.stringify({ body: '旧版无 kind 新信草稿' }));
    const legacyDoc = {
      format: 'bottle-legacy-source',
      version: 1,
      createdAt: new Date(at).toISOString(),
      files: [{ path: 'bottle-draft.json', sha256: digest(rawDraft), data: rawDraft.toString('base64') }],
    };
    const parsedLegacy = parseBackup(legacyDoc);
    expect(parsedLegacy.categories).toEqual(['drafts']);
    expect(parsedLegacy.drafts).toEqual([expect.objectContaining({ kind: 'letter', body: '旧版无 kind 新信草稿', at: 0 })]);

    const src = tempDir();
    writeLocalDocument(join(src, 'bottle-letterbook.json'), {
      received: [{
        letterId: 'inc1',
        from: '海客',
        body: '原信',
        at,
        outcome: 'expired',
        unsentReplies: [{ draftId: 'd-expired', body: '超时未寄回信', at }],
      }],
    });
    writeLocalDocument(join(src, 'bottle-draft.json'), {
      draft: { kind: 'reply', letterId: 'inc1', draftId: 'd-expired', body: '超时未寄回信', at, sendFailure: 'expired' },
    });
    const backup = captureBackup(src, ['letters', 'drafts']);
    expect(backup.drafts).toEqual([]);

    const malformed = structuredClone(backup) as any;
    malformed.drafts = ['not-an-object'];
    expect(() => parseBackup(malformed)).toThrow('草稿记录不完整');
  });
});

describe('1.0.3 server fixes', () => {
  it('archives bodyless held letter on reply-draft expiry and cancel so POST /catch is not deadlocked', () => {
    let now = Date.parse('2026-11-29T10:00:00+08:00');
    const db = Db.open(null);
    let seq = 0;
    const api = createApi(db, {
      now: () => now,
      timeZone: 'Asia/Shanghai',
      random: () => 0.1,
      newToken: () => `tok_${++seq}`,
      ipLimit: 100,
      rules: { sendBase: 10, sendCap: 10, catchBase: 10, catchCap: 10, poolDivisor: 5, replyCap: 10 },
    });
    const reg = (id: string) => (api.handle({ method: 'POST', path: '/register', ip: '127.0.0.1', body: { hash: sha256(id) } }).body as any).token as string;
    const alice = reg('alice');
    const bob = reg('bob');

    // Case 1: cancel bodyless held letter via POST /reply/draft { cancel: true }
    const l1 = (api.handle({ method: 'POST', path: '/throw', token: alice, ip: '127.0.0.1', body: { body: '第一封信' } }).body as any).letterId as string;
    const c1 = api.handle({ method: 'POST', path: '/catch', token: bob, ip: '127.0.0.1' });
    expect(c1.status).toBe(200);
    // Simulate tsunami/restart clearing body while reply draft protection holds the letter
    const rec1 = db.letterById(l1)!;
    rec1.body = '';
    rec1.replyDraftKey = 'key1';
    rec1.replyDraftDueAt = now + 60_000;
    const cancelRes = api.handle({ method: 'POST', path: '/reply/draft', token: bob, ip: '127.0.0.1', body: { letterId: l1, draftKey: 'key1', cancel: true } });
    expect(cancelRes.status).toBe(200);
    expect(db.letterById(l1)!.state).toBe('archived');

    // Case 2: expired replyDraft on bodyless held letter in sweep() releases hold immediately
    const l2 = (api.handle({ method: 'POST', path: '/throw', token: alice, ip: '127.0.0.1', body: { body: '第二封信' } }).body as any).letterId as string;
    const l3 = (api.handle({ method: 'POST', path: '/throw', token: alice, ip: '127.0.0.1', body: { body: '第三封信' } }).body as any).letterId as string;
    expect(api.handle({ method: 'POST', path: '/catch', token: bob, ip: '127.0.0.1' }).status).toBe(200);
    const heldId = db.letterById(l2)!.state === 'caught' ? l2 : l3;
    const rec2 = db.letterById(heldId)!;
    rec2.body = '';
    rec2.replyDraftKey = 'key2';
    rec2.replyDraftDueAt = now + 1000;
    now += 24 * 60 * 60_000 + 2000;
    const quotaRes = api.handle({ method: 'GET', path: '/quota', token: bob, ip: '127.0.0.1' });
    expect((quotaRes.body as any).deadLetters).toEqual(expect.arrayContaining([{ id: heldId, why: 'empty' }]));
    const nextCatch = api.handle({ method: 'POST', path: '/catch', token: bob, ip: '127.0.0.1' });
    expect(nextCatch.status).toBe(200);
    expect((nextCatch.body as any).empty).toBe(false);
    expect(db.letterById(heldId)!.state).toBe('archived');
  });

  it('expires tideOut and announcement dynamically, retains tuning/ledger cache on bad JSON, and ignores blank numbers', () => {
    const dir = tempDir();
    const tuningFile = join(dir, 'tuning.json');
    const soon = new Date(Date.now() + 80).toISOString();
    writeFileSync(tuningFile, JSON.stringify({
      sendBase: 4,
      catchBase: '',
      replyCap: null,
      maxThrows: false,
      tideOut: { until: soon, blockThrow: true, blockReply: true, text: '正在退潮' },
      announcement: { id: 'a1', text: '短公告', showUntil: soon, level: 'notice' },
    }));
    const reader = makeTuningReader(tuningFile);
    const live = reader.current();
    expect(live.sendBase).toBe(4);
    expect(live.catchBase).toBe(2);
    expect(live.replyCap).toBe(3);
    expect(live.maxThrows).toBe(8);
    expect(live.tideOut.blockThrow).toBe(true);
    expect(live.announcement?.id).toBe('a1');

    // Corrupt file + bump mtime and advance Date.now past cache TTL & expiry.
    const future = Date.now() + 10_000;
    writeFileSync(tuningFile, '{broken json');
    utimesSync(tuningFile, future / 1000, future / 1000);
    const spy = vi.spyOn(Date, 'now').mockReturnValue(future);
    try {
      const expired = reader.current();
      expect(expired.sendBase).toBe(4);
      expect(expired.tideOut.blockThrow).toBe(false);
      expect(expired.tideOut.blockReply).toBe(false);
      expect(expired.announcement).toBeNull();
    } finally {
      spy.mockRestore();
    }

    const ledgerFile = join(dir, 'ledger.json');
    writeFileSync(ledgerFile, JSON.stringify({ islands: 7, harbors: '', tideLetterFactor: null }));
    const ledgerReader = makeLedgerReader(ledgerFile);
    expect(ledgerReader.current()).toMatchObject({ islands: 7, harbors: 0, tideLetterFactor: 0 });
    writeFileSync(ledgerFile, '{not valid');
    utimesSync(ledgerFile, (future + 5000) / 1000, (future + 5000) / 1000);
    const spy2 = vi.spyOn(Date, 'now').mockReturnValue(future + 10_000);
    try {
      expect(ledgerReader.current().islands).toBe(7);
    } finally {
      spy2.mockRestore();
    }
  });

  it('returns HTTP 400 JSON for oversized request bodies and renders literal $& in campaign text', async () => {
    const dir = tempDir();
    const dataFile = join(dir, 'bottle.json');
    writeFileSync(join(dir, 'tuning.json'), JSON.stringify({
      campaignText: '活动价 $& $` $\'',
      campaignLink: 'https://bottle.sqnori.com/notes/',
    }));
    const srv = await startBottleServer({ dataFile, seedsDir: null, port: 0, host: '127.0.0.1' });
    bottleServers.push(srv);

    const html = await (await fetch(`http://127.0.0.1:${srv.port}/`)).text();
    expect(html).toContain('活动价 $&amp; $` $&#39;');
    expect(html).not.toContain('<!--SEA-->');

    const res = await new Promise<{ status: number; body: string }>((resolve, reject) => {
      const req = httpRequest(`http://127.0.0.1:${srv.port}/register`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
      }, response => {
        const chunks: Buffer[] = [];
        response.on('data', c => chunks.push(c));
        response.on('end', () => resolve({ status: response.statusCode ?? 0, body: Buffer.concat(chunks).toString('utf8') }));
      });
      req.on('error', reject);
      req.end(JSON.stringify({ clientId: 'x'.repeat(20 * 1024) }));
    });
    expect(res.status).toBe(400);
    expect(JSON.parse(res.body)).toMatchObject({ error: 'bad_request' });
  });
});
