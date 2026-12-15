import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import type { ToolOutcome } from 'cortico/core/types.ts';
import { PROTOCOL_REVISION } from '../shared/contract.ts';
import { BottleClient, BottleError } from '../world/client.ts';
import { BOTTLE } from '../world/definition.ts';
import type { LocalStore } from '../world/store.ts';
import { FakeHost } from './fake-host.ts';
import { makeHarness, toolNamed, type Harness } from './helpers.ts';

const ROOT_DIR = fileURLToPath(new URL('..', import.meta.url));

let h: Harness | undefined;
afterEach(async () => {
  await h?.stop();
  h = undefined;
});

function rawCall(world: Harness['world'], name: string, args: Record<string, unknown> = {}): Promise<string | ToolOutcome> {
  return toolNamed(world, name).handler(args, {} as never) as Promise<string | ToolOutcome>;
}

describe('Phase 0 协议边界与防漂移', () => {
  it('shared/ 仅包含 6 份线协议文件，且 sync-shared-protocol --check 通过', () => {
    const sharedFiles = readdirSync(join(ROOT_DIR, 'shared')).filter(f => f.endsWith('.ts')).sort();
    expect(sharedFiles).toEqual(['ago.ts', 'contract.ts', 'seedSlots.ts', 'stationery.ts', 'text.ts', 'tide.ts']);
    const script = join(ROOT_DIR, 'scripts', 'sync-shared-protocol.mjs');
    const out = execFileSync(process.execPath, [script, '--check'], { encoding: 'utf8' });
    const parsed = JSON.parse(out) as { ok: boolean; protocolRevision: number; errors: string[] };
    expect(parsed.ok).toBe(true);
    expect(parsed.protocolRevision).toBe(PROTOCOL_REVISION);
    expect(PROTOCOL_REVISION).toBe(2);
    expect(parsed.errors).toEqual([]);
  });

  it('BottleClient 透传服务端 v1.1 的 detailCode / params / i18n 与 register lang', async () => {
    let seenBody: unknown = null;
    const client = new BottleClient({
      base: 'http://127.0.0.1:8787',
      token: () => 'tok',
      retryDelaysMs: [],
      fetchImpl: async (input, init) => {
        const url = String(input);
        seenBody = init?.body ? JSON.parse(String(init.body)) : null;
        if (url.endsWith('/register')) {
          return new Response(JSON.stringify({ token: 't1', pseudonym: 'SeaSalt Sailor#4821' }), { status: 200 });
        }
        return new Response(
          JSON.stringify({
            error: 'conflict',
            detailCode: 'tide_out_reply',
            params: { until: '2026-12-06T12:00:00Z' },
            i18n: { en: 'Low tide.' },
            message: '海面正在退潮。',
          }),
          { status: 409 },
        );
      },
    });
    const reg = await client.register('a'.repeat(64), 'en');
    expect(seenBody).toEqual({ hash: 'a'.repeat(64), lang: 'en' });
    expect(reg.pseudonym).toBe('SeaSalt Sailor#4821');
    await expect(client.reply('l_1', 'hello')).rejects.toSatisfy((err: unknown) => {
      return err instanceof BottleError
        && err.code === 'conflict'
        && err.detailCode === 'tide_out_reply'
        && err.params?.until === '2026-12-06T12:00:00Z'
        && err.i18n?.en === 'Low tide.';
    });
  });
});

describe('Phase 0 工具失败回执与空态边界', () => {
  it('失败与拒绝路径返回 ToolOutcome { failed: true }，真实空态返回纯字符串', async () => {
    h = makeHarness({ port: 0, config: { headlessEnabled: true }, openUrl: async () => false });
    await h.world.start(new FakeHost());

    // 真实空态：普通字符串（非 failed）
    const quietCatch = await rawCall(h.world, 'bottle_catch');
    expect(typeof quietCatch).toBe('string');
    expect(quietCatch).toContain('安静');

    const emptyDrafts = await rawCall(h.world, 'bottle_list_drafts');
    expect(emptyDrafts).toBe('没有草稿。');

    const emptyStars = await rawCall(h.world, 'bottle_star_memory');
    expect(typeof emptyStars).toBe('string');
    expect(emptyStars).toContain('没有人授权');

    // 失败 / 拒绝路径：{ text, failed: true }
    expect(await rawCall(h.world, 'bottle_write', { text: '' })).toEqual({
      text: expect.stringContaining('还没写'),
      failed: true,
    });
    expect(await rawCall(h.world, 'bottle_write', { text: '字'.repeat(121) })).toEqual({
      text: expect.stringContaining('超过 120 字'),
      failed: true,
    });
    expect(await rawCall(h.world, 'bottle_reply', { text: '没有原信' })).toEqual({
      text: expect.stringContaining('手里没有可回信'),
      failed: true,
    });
    expect(await rawCall(h.world, 'bottle_open_page')).toEqual({
      text: expect.stringContaining('没能自己打开'),
      failed: true,
    });
    expect(await rawCall(h.world, 'bottle_wake_choice', { action: 'invalid', reason: 'no_idea' })).toEqual({
      text: expect.stringContaining('请选写信、打捞或待办提醒'),
      failed: true,
    });
    expect(await rawCall(h.world, 'bottle_star_memory', { index: 1 })).toEqual({
      text: expect.stringContaining('没有人授权'),
      failed: true,
    });

    await h.stop();

    // 额度耗尽属于拒绝（failed: true）
    h = makeHarness({ port: 0, rules: { sendBase: 50, sendCap: 50, catchBase: 0, catchCap: 0, poolDivisor: 5 } });
    await h.world.start(new FakeHost());
    h.throwAs('alice', '一封海上的信');
    expect(await rawCall(h.world, 'bottle_catch')).toEqual({
      text: expect.stringContaining('捞取次数用完了'),
      failed: true,
    });
  });

  it('bottle_query_doodles 返回纯中文说明，不含英文说明段落', async () => {
    h = makeHarness({ port: 0 });
    await h.world.start(new FakeHost());
    const out = await rawCall(h.world, 'bottle_query_doodles');
    expect(typeof out).toBe('string');
    const text = out as string;
    expect(text).toContain('内置图案：');
    expect(text).toContain('装饰完全可选');
    expect(text).not.toContain('Use stationery v:2');
    expect(text).not.toContain('Built-ins without color');
  });
});

describe('Phase 0 列表分页与 5,000 字符上限', () => {
  it('bottle_mailbox 在多封往来下支持 limit/offset 分页并限制单次字符上限', async () => {
    h = makeHarness({ port: 0, config: { headlessEnabled: true } });
    await h.world.start(new FakeHost());
    const store = Reflect.get(h.world, 'store') as LocalStore;
    for (let i = 1; i <= 45; i++) {
      store.addReceived({
        letterId: `letter-${String(i).padStart(3, '0')}`,
        from: `远方的漂流瓶旅人编号${i}号海湾的守灯人`,
        body: `第 ${i} 封来信正文`,
        at: h.clock.t + i * 1000,
        outcome: 'kept',
      });
    }

    const first = await rawCall(h.world, 'bottle_mailbox', { limit: 10, offset: 0 });
    expect(typeof first).toBe('string');
    const firstText = first as string;
    expect(firstText).toContain('letter-045');
    expect(firstText).toContain('letter-036');
    expect(firstText).not.toContain('letter-035');
    expect(firstText).toContain('共 45 条');
    expect(firstText).toContain('offset=10');

    const second = await rawCall(h.world, 'bottle_mailbox', { limit: 10, offset: 10 });
    expect(typeof second).toBe('string');
    const secondText = second as string;
    expect(secondText).toContain('letter-035');
    expect(secondText).toContain('letter-026');
    expect(secondText).not.toContain('letter-045');

    // 大 limit 触发单次 5,000 字符上限保护
    for (let i = 46; i <= 140; i++) {
      store.addReceived({
        letterId: `long-letter-identifier-${String(i).padStart(4, '0')}-${'x'.repeat(30)}`,
        from: `很长的远方来信署名编号${i}_${'海'.repeat(20)}`,
        body: '正文',
        at: h.clock.t + i * 1000,
        outcome: 'kept',
      });
    }
    const capped = await rawCall(h.world, 'bottle_mailbox', { limit: 100, offset: 0 });
    expect(typeof capped).toBe('string');
    expect((capped as string).length).toBeLessThanOrEqual(5000);
    expect(capped as string).toContain('续查请传 offset=');
  });

  it('bottle_star_memory 目录支持 limit/offset 分页并限制 5,000 字符上限', async () => {
    h = makeHarness({ port: 0, config: { starMemoryEnabled: true } });
    await h.world.start(new FakeHost());
    const store = Reflect.get(h.world, 'store') as LocalStore;
    const deps = h.world.pageDeps();
    for (let i = 1; i <= 40; i++) {
      const id = `star-${String(i).padStart(3, '0')}`;
      store.addSent({ letterId: id, topic: `星笺主题${i}_${'星'.repeat(10)}`, body: `寄出的第 ${i} 封信`, at: h.clock.t + i * 1000 });
      await deps.star!(id, true);
      await deps.starMemory!(id, true);
    }

    const page1 = await rawCall(h.world, 'bottle_star_memory', { limit: 12, offset: 0 });
    expect(typeof page1).toBe('string');
    expect(page1 as string).toContain('1. ');
    expect(page1 as string).toContain('12. ');
    expect(page1 as string).not.toContain('13. ');
    expect(page1 as string).toContain('共 40 条');
    expect(page1 as string).toContain('offset=12');

    const pageAll = await rawCall(h.world, 'bottle_star_memory', { limit: 100, offset: 0 });
    expect(typeof pageAll).toBe('string');
    expect((pageAll as string).length).toBeLessThanOrEqual(5000);
  });
});

describe('Phase 0 存储声明、双语 pick 与停机校验', () => {
  it('webUi(language) 声明完整 StoragePart、getMethods 并按语言返回标签', async () => {
    h = makeHarness({ port: 0 });
    await h.world.start(new FakeHost());

    const zhUi = h.world.webUi('zh');
    const enUi = h.world.webUi('en');
    expect(zhUi.panels?.[0]).toEqual({ id: 'mailbox', title: '信箱', getMethods: ['status'] });
    expect(enUi.panels?.[0]).toEqual({ id: 'mailbox', title: 'Mailbox', getMethods: ['status'] });
    expect(zhUi.storage?.map(p => ({ key: p.key, danger: p.danger }))).toEqual([
      { key: 'bottle-local', danger: true },
      { key: 'bottle-backups', danger: true },
      { key: 'bottle-runtime-cache', danger: false },
    ]);
    expect(enUi.storage?.map(p => p.label)).toEqual([
      'Local letters',
      'Local backups',
      'Runtime temp cache',
    ]);

    // 验证 runtime-cache StoragePart 的 stat / clear 只清理临时缓存不破坏 SQLite
    const cacheDir = join(h.dir, 'bottle-runtime-audio');
    mkdirSync(cacheDir, { recursive: true });
    const cachedFile = join(cacheDir, `${'a'.repeat(64)}.wav`);
    writeFileSync(cachedFile, Buffer.alloc(128, 1));
    const cachePart = zhUi.storage!.find(p => p.key === 'bottle-runtime-cache')!;
    expect(cachePart.stat()).toContain('1');
    const cacheCleared = await cachePart.clear();
    expect(cacheCleared).toContain('已清理');
    expect(existsSync(cachedFile)).toBe(false);
    expect(cachePart.stat()).toContain('暂无');

    // 验证 backups StoragePart 的 stat / clear 清理备份目录
    const backupDir = join(h.dir, 'bottle-backups');
    mkdirSync(backupDir, { recursive: true });
    const backupFile = join(backupDir, 'migration-1000-00000000-0000-0000-0000-000000000001.bottle-backup');
    writeFileSync(backupFile, Buffer.alloc(64, 2));
    const backupPart = zhUi.storage!.find(p => p.key === 'bottle-backups')!;
    expect(backupPart.stat()).toContain('1 份备份');
    const backupCleared = await backupPart.clear();
    expect(backupCleared).toContain('已删除 1 份');
    expect(existsSync(backupFile)).toBe(false);
    expect(backupPart.stat()).toContain('暂无');
  });

  it('shutdownVerification(language) 在 stop 后回报双语核验结果', async () => {
    h = makeHarness({ port: 0 });
    await h.world.start(new FakeHost());
    await h.world.stop();

    const zhChecks = h.world.shutdownVerification('zh');
    const enChecks = h.world.shutdownVerification('en');
    expect(zhChecks[0]).toMatchObject({
      key: 'bottle-http',
      status: 'verified-ended',
      label: '漂流瓶本地信箱服务',
    });
    expect(enChecks[0]).toMatchObject({
      key: 'bottle-http',
      status: 'verified-ended',
      label: 'Bottle local mailbox server',
    });
  });

  it('BOTTLE.configOptions 使用官方 pick 正确响应 zh / en', () => {
    const zhOpts = BOTTLE.configOptions!('bottle-sound-incoming', 'zh');
    const enOpts = BOTTLE.configOptions!('bottle-sound-incoming', 'en');
    expect(zhOpts.some(o => o.label.startsWith('通用 · '))).toBe(true);
    expect(enOpts.some(o => o.label.startsWith('Shared · '))).toBe(true);
  });
});
