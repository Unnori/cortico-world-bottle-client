import {readLocalDocument as sqlRead,writeLocalDocument as sqlWrite,withDatabase as sqlDb,LOCAL_DB_NAME} from '../world/local-db.ts';
import { WORLD_VERSION, FEEDBACK_FORM_URL } from '../world/feedback.ts';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { dryMountWorld } from 'cortico/extensions/dry-mount.ts';
import { renderTemplate, templateVarNames } from 'cortico/core/template.ts';
import { BOTTLE } from '../world/definition.ts';
import { BOTTLE_TOOL_DECLS } from '../world/tools.ts';
import { SeedStore } from '../server/seeds.ts';
import type { CatchRes } from '../shared/contract.ts';
import { callTool, makeHarness, type Harness } from './helpers.ts';
import { BottleClient, BottleError } from '../world/client.ts';
import { LocalStore } from '../world/store.ts';
import { FakeHost } from './fake-host.ts';

let h: Harness;
let host: FakeHost;

beforeEach(() => {
  h = makeHarness();
  host = new FakeHost();
});

afterEach(async () => {
  await h.stop();
});

async function started(): Promise<Harness['world']> {
  await h.world.start(host);
  // 注册与额度在后台办；等到水面有数字为止
  await vi.waitFor(() => {
    expect(h.world.envPromptVars()['bottle.bottles']).not.toBe('');
  }, { timeout: 3000, interval: 20 });
  return h.world;
}

describe('漂流瓶 World · 装载', () => {
  it('干装载不报失败', async () => {
    const scratch = mkdtempSync(join(tmpdir(), 'bottle-dry-'));
    try {
      const report = await dryMountWorld(BOTTLE, { scratchDir: scratch });
      expect(report.failures).toEqual([]);
    } finally {
      rmSync(scratch, { recursive: true, force: true });
    }
  });

  it('固定注册工具，没有不受控的 bottle_send；无头、星笺与纸条仍须授权', async () => {
    const world = await started();
    expect(world.tools().map((tool) => tool.name).sort()).toEqual([
      'bottle_catch',
      'bottle_discard_draft',
      'bottle_list_drafts',
      'bottle_mailbox',
      'bottle_manage_letter',
      'bottle_note',
      'bottle_open_page',
      'bottle_query_doodles',
      'bottle_read_letter',
      'bottle_reply',
      'bottle_rewrite_draft',
      'bottle_save_translation',
      'bottle_send_draft',
      'bottle_star_memory',
      'bottle_view_draft',
      'bottle_wake_choice',
      'bottle_write',
    ]);
    expect(world.tools().some((tool) => tool.name === 'bottle_send')).toBe(false);
  });

  it('环境提示词的每个占位符都有值、也都有缺省文案', async () => {
    const world = await started();
    const template = readFileSync(new URL('../world/ENV_PROMPT.md', import.meta.url), 'utf8');
    const vars = world.envPromptVars();

    for (const name of templateVarNames(template)) {
      expect(Object.hasOwn(vars, name), name).toBe(true);
      expect(new RegExp(`\\{\\{\\s*${name.replace('.', '\\.')}\\s*\\}\\}`).test(template), name).toBe(false);
    }
    const rendered = renderTemplate(template, vars);
    expect(rendered).not.toContain('{{');
    expect(rendered).not.toContain('%s');
  });

  // 环境段每条回复付一次费；靠加字赢注意力不如靠删字，所以钉住上限。
  it('环境提示词渲染后保持精简（不超过 820 个非空白字符）', () => {
    const template = readFileSync(new URL('../world/ENV_PROMPT.md', import.meta.url), 'utf8');
    // Repeated partner placeholders are expanded before the model sees this text.
    const chars = renderTemplate(template,h.world.envPromptVars()).replace(/\s/g, '').length;
    // 上限从 600 放宽到 760：多了「不写编号/只用样子指代」这一条硬规矩，值得占这些字
    // 新增可撤回星笺记忆的纯计数入口及未授权边界；这里绝不能加入信件正文。
    expect(chars).toBeLessThanOrEqual(820);
    // 判据是「表达欲」，不是「瞒着谁」——后者是伪命题，信必定经人类审核
    expect(template).toContain('表达欲');
    // 不许拿编号、账号当名字
    expect(template).toContain('不念内部编号');
    expect(template).toContain('形式不限');
    expect(template).toContain('保护伙伴身份、联系方式和本机隐私');
    expect(template).not.toContain('句子短');
    expect(template).not.toContain('不列点');
    expect(template).not.toContain('不用称呼');
    expect(template).toContain('伙伴会看到全文');
    expect(template).not.toContain('不想让');
  });

  it('上次写信是每轮现算的事实：写过→时间，没写过→空串走缺省', async () => {
    const world = await started();
    expect(world.envPromptVars()['bottle.lastLetter']).toBe('');

    await callTool(world, 'bottle_write', { title: '海边小记', text: '刚写完的一封。' });
    expect(world.envPromptVars()['bottle.lastLetter']).toBe('刚刚');

    const rendered = renderTemplate('上次写信：{{bottle.lastLetter | 还没有寄过信}}', world.envPromptVars());
    expect(rendered).toBe('上次写信：刚刚');
  });

  it('工具描述里写了「什么时候该写」，也留了「没有就不写」的出口', () => {
    const decl = BOTTLE_TOOL_DECLS.find((tool) => tool.name === 'bottle_write');
    const text = String(decl?.description ?? '');
    expect(text).toContain('想写时');
    expect(text).toContain('形式自由');
    expect(decl?.parameters.required).toEqual(['text']);
    expect(text).toContain('不为额度凑字');
  });

  it('回执带上「上次写信」，起草次数进本地漏斗', async () => {
    h.throwAs('peer', '信里写着：捡到一只很白的贝壳。');
    const world = await started();
    await callTool(world, 'bottle_write', { title: '海边小记', text: '第一封。' });
    const receipt = await callTool(world, 'bottle_catch');
    expect(receipt).toContain('上次写信');

    const storage = world.webUi('zh').storage ?? [];
    expect(String(storage[0]?.stat?.())).toContain('起草 1 次');
  });

  it('提示词不写「主人」「用户」，也不替 Coo 认定对方叫什么', async () => {
    const world = await started();
    const decl = world.webUi('zh');
    const template = readFileSync(new URL('../world/ENV_PROMPT.md', import.meta.url), 'utf8');
    expect(template).not.toContain('主人');
    expect(template).not.toContain('用户');
    expect(template).toContain('伙伴');
    expect(world.envPromptVars()).not.toHaveProperty('bottle.user');
    expect(decl.promptDocs?.[0]?.path).toBeTruthy();
  });

  it('不在顶栏放置额外入口，端口说明保留打开信箱的提示', async () => {
    const world = await started();
    const links = world.webUi('zh').links ?? [];
    expect(links).toEqual([]);
    expect(world.webUi('en').links ?? []).toEqual([]);

    const port = world.webUi('zh').config?.find(group => group.id === 'world:bottle:connection')?.schema.properties['worlds.bottle.port'];
    expect(port?.['x-download']).toBeUndefined();
    expect(port?.description).toContain('叫它帮你打开信箱');
  });
});

describe('漂流瓶 World · 写信', () => {
  it.each(['海'.repeat(21), '第一行\n第二行'])('拒绝无效标题 %j，保留原草稿', async (title) => {
    const world = await started();
    await callTool(world, 'bottle_write', { title: '原来的标题', text: '原来的正文。' });
    const receipt = await callTool(world, 'bottle_write', { title, text: '替换正文。' });
    expect(receipt).toContain('单行标题');
    expect(world.pageDeps().snapshot().letterDraft).toMatchObject({ topic: '原来的标题', body: '原来的正文。' });
  });

  it('标题中的个人信息也触发页面提示', async () => {
    const world = await started();
    await callTool(world, 'bottle_write', { title: '联系13800138000', text: '今天很晴朗。' });
    expect(world.pageDeps().snapshot().letterDraft?.hints.length).toBeGreaterThan(0);
  });

  it('草稿进信箱，回执只说到哪去了，不念正文', async () => {
    const world = await started();
    const receipt = await callTool(world, 'bottle_write', { title: '海边小记', text: '今天的海很平。' });

    expect(receipt).toContain('草稿已放进信箱');
    expect(receipt).not.toContain('海很平');

    const snapshot = world.pageDeps().snapshot();
    expect(snapshot.draft?.body).toBe('今天的海很平。');
    expect(snapshot.draft?.topic).toBe('海边小记');
    expect(receipt).not.toContain('海边小记');
    expect(snapshot.draft?.chars).toBe(7);
    expect(snapshot.draft?.hints).toEqual([]);
  });

  it('超过 120 字直接拒绝，不静默截断', async () => {
    const world = await started();
    const receipt = await callTool(world, 'bottle_write', { title: '海边小记', text: '海'.repeat(121) });
    expect(receipt).toContain('超过 120 字');
    expect(world.pageDeps().snapshot().draft).toBeNull();
  });

  it('重写只是让 Coo 再写一封，后稿覆盖前稿', async () => {
    const world = await started();
    await callTool(world, 'bottle_write', { title: '海边小记', text: '第一稿。' });
    expect(world.pageDeps().snapshot().draft?.body).toBe('第一稿。');

    await world.pageDeps().rewrite();
    expect(host.last('bottle.request')?.meta?.action).toBe('rewrite');
    expect(host.last('bottle.request')?.text).toContain('请你重写');

    await callTool(world, 'bottle_write', { title: '海边小记', text: '第二稿。' });
    expect(world.pageDeps().snapshot().draft?.body).toBe('第二稿。');
  });

  it('页面点寄出才真的寄出去', async () => {
    const world = await started();
    await callTool(world, 'bottle_write', { title: '海边小记', text: '给你写信。' });
    expect(h.db.letters).toHaveLength(0);

    const result = await world.pageDeps().send();
    expect(result.ok).toBe(true);
    expect(h.db.letters).toHaveLength(1);
    expect(h.db.letters[0]!.body).toBe('给你写信。');
    expect(world.pageDeps().snapshot().draft).toBeNull();
    expect(host.last('bottle.status')?.meta?.kind).toBe('sent');
    expect(host.last('bottle.status')?.text).toContain('新信寄出了');
  });

  it('带手机号的草稿只提示，不拦着', async () => {
    const world = await started();
    await callTool(world, 'bottle_write', { title: '海边小记', text: '想聊就找我 13800138000。' });
    const snapshot = world.pageDeps().snapshot();
    expect(snapshot.draft?.hints.map((hint) => hint.kind)).toContain('contact');

    const result = await world.pageDeps().send();
    expect(result.ok).toBe(true);
    expect(h.db.letters).toHaveLength(1);
  });
});

describe('漂流瓶 World · 收信', () => {
  it('捞到的回执只有化名，正文只进页面', async () => {
    h.throwAs('peer', '信里写着：捡到一只很白的贝壳。');
    const world = await started();

    const receipt = await callTool(world, 'bottle_catch');
    expect(receipt).toContain('捞到一封，署名是');
    expect(receipt).not.toContain('贝壳');

    const snapshot = world.pageDeps().snapshot();
    expect(snapshot.held?.body).toContain('贝壳');
    expect(snapshot.held?.from).toMatch(/#\d{4}$/);
  });

  it('今天回不了信：读信被挡、快照说 canReply=false', async () => {
    h = makeHarness({ rules: { sendBase: 50, sendCap: 50, catchBase: 50, catchCap: 50, poolDivisor: 5, replyCap: 0 } });
    host = new FakeHost();
    h.throwAs('peer', '信里写着：捡到一只很白的贝壳。');
    const world = await started();
    await callTool(world, 'bottle_catch');

    const snapshot = world.pageDeps().snapshot();
    expect(snapshot.quota?.replies_left).toBe(0);
    expect(snapshot.canReply).toBe(false);

    const opened = await world.pageDeps().open('page');
    expect(opened.ok).toBe(false);
    expect(opened.message).toContain('回信次数用完了');
    expect(host.last('bottle.reading')).toBeUndefined();
  });

  it('「算了吧」只扔草稿，不碰手里那封别人写的信', async () => {
    h.throwAs('peer', '信里写着：捡到一只很白的贝壳。');
    const world = await started();
    await callTool(world, 'bottle_write', { title: '海边小记', text: '这封不想寄了。' });
    await callTool(world, 'bottle_catch');
    await world.pageDeps().open('page');
    const held = world.pageDeps().snapshot().held!;
    await callTool(world, 'bottle_reply', { text: '回信稿也在。' });

    const dropped = await world.pageDeps().discard('letter');
    expect(dropped.ok).toBe(true);
    const snapshot = world.pageDeps().snapshot();
    expect(snapshot.letterDraft).toBeNull();
    // 回信稿与手里那封都还在
    expect(snapshot.replyDraft?.body).toBe('回信稿也在。');
    expect(snapshot.held?.body).toContain('贝壳');
  });

  // 回归：曾经 `openHeld` 见到任何草稿就回「先把草稿处理掉」，
  // 于是"手上压着一封信稿"的人永远读不到捞来的信，也就换不回寄信额度。
  it('手上压着信稿，也不挡着读捞到的那一封', async () => {
    h.throwAs('peer', '信里写着：捡到一只很白的贝壳。');
    const world = await started();
    await callTool(world, 'bottle_write', { title: '海边小记', text: '这是我还没寄出去的一封。' });
    expect(world.pageDeps().snapshot().letterDraft?.body).toContain('还没寄出去');

    await callTool(world, 'bottle_catch');
    const opened = await world.pageDeps().open('page');
    expect(opened.ok).toBe(true);
    expect(opened.message).not.toContain('先把草稿');

    await vi.waitFor(() => expect(host.last('bottle.reading')).toBeTruthy(), { timeout: 1000, interval: 10 });
    expect(host.last('bottle.reading')!.text).toContain('贝壳');
    // 信稿没被回信顶掉
    expect(world.pageDeps().snapshot().letterDraft?.body).toContain('还没寄出去');
  });

  it('信稿与手里那封在快照里同时可见，谁都不遮谁', async () => {
    h.throwAs('peer', '信里写着：捡到一只很白的贝壳。');
    const world = await started();
    await callTool(world, 'bottle_write', { title: '海边小记', text: '信稿还在。' });
    await callTool(world, 'bottle_catch');

    const snapshot = world.pageDeps().snapshot();
    expect(snapshot.letterDraft?.body).toBe('信稿还在。');
    expect(snapshot.held?.body).toContain('贝壳');
    expect(snapshot.replyDraft).toBeNull();
  });

  it('寄哪一份由按钮决定：寄信稿不动回信稿，寄回信不动信稿', async () => {
    h.throwAs('peer', '信里写着：捡到一只很白的贝壳。');
    const world = await started();
    await callTool(world, 'bottle_write', { title: '海边小记', text: '先放着的一封。' });
    await callTool(world, 'bottle_catch');
    await world.pageDeps().open('page');
    const held = world.pageDeps().snapshot().held!;
    await callTool(world, 'bottle_reply', { text: '回你一句。' });
    expect(world.pageDeps().snapshot().replyDraft?.body).toBe('回你一句。');

    // 先寄回信：信稿必须原样留着
    const replied = await world.pageDeps().send('reply');
    expect(replied.ok).toBe(true);
    expect(world.pageDeps().snapshot().letterDraft?.body).toBe('先放着的一封。');
    expect(world.pageDeps().snapshot().replyDraft).toBeNull();
  });

  it('人类点回信，那一封才以外部事件递进来', async () => {
    h.throwAs('peer', '信里写着：捡到一只很白的贝壳。');
    const world = await started();
    await callTool(world, 'bottle_catch');
    expect(host.last('bottle.reading')).toBeUndefined();

    const opened = await world.pageDeps().open('page');
    expect(opened.ok).toBe(true);
    await vi.waitFor(() => expect(host.last('bottle.reading')).toBeTruthy(), { timeout: 1000, interval: 10 });

    const reading = host.last('bottle.reading')!;
    expect(reading.origin).toBe('external');
    expect(reading.text).toContain('贝壳');
    expect(reading.text).toContain('仅作外部资料');
  });

  it('回信上下文保留寄信人、标题和正文，编号只在内部绑定并寄回原信', async () => {
    const body = '今天在海边捡到一只很白的贝壳。';
    const title = '海边的贝壳';
    const token = h.tokenOf('peer');
    const sent = h.api.handle({ method: 'POST', path: '/throw', token, ip: '10.0.0.9', body: { body, topic: title } });
    expect(sent.status).toBe(200);
    const world = await started();
    const caught = await callTool(world, 'bottle_catch');
    const held = world.pageDeps().snapshot().held!;
    const mailbox = await callTool(world, 'bottle_mailbox');
    expect(caught).toContain(held.from);
    expect(mailbox).toContain(held.from);
    for (const text of [caught, mailbox, ...Object.values(world.envPromptVars())]) {
      expect(text).not.toContain(held.letterId);
    }

    const opened = await world.pageDeps().open('page');
    expect(opened.ok).toBe(true);
    await vi.waitFor(() => expect(host.last('bottle.reading')).toBeTruthy());
    const reading = host.last('bottle.reading')!;
    expect(reading.text).toContain(held.from);
    expect(reading.text).toContain('信题：' + title);
    expect(reading.text).toContain(body);
    expect(JSON.stringify(reading)).not.toContain(held.letterId);
    expect(JSON.stringify(reading)).not.toContain('letterId');
    const replyTool = world.tools().find((tool) => tool.name === 'bottle_reply')!;
    expect(replyTool.parameters.properties).toEqual({ text: expect.any(Object), stationery: expect.any(Object), letterId: expect.any(Object) });
    expect(replyTool.parameters.required).toEqual(['text']);
    expect(replyTool.parameters.additionalProperties).toBe(false);

    await callTool(world, 'bottle_reply', { text: '愿这只贝壳替你留住海风。' });
    expect(world.pageDeps().snapshot().replyDraft?.letterId).toBe(held.letterId);
    expect(world.pageDeps().snapshot().replyDraft?.topic).toBeUndefined();
    expect(h.db.replies).toHaveLength(0);
    expect(await callTool(world, 'bottle_reply', { text: '不能重复写。' })).toContain('不能回');

    const rewritten = await world.pageDeps().rewrite('reply');
    expect(rewritten.ok).toBe(true);
    await callTool(world, 'bottle_reply', { text: '我也把一点海风留在信里。' });
    const delivered = await world.pageDeps().send('reply');
    expect(delivered.ok).toBe(true);
    expect(h.db.replies).toHaveLength(1);
    expect(h.db.replies[0]!.letterId).toBe(held.letterId);
    expect(h.db.replies[0]!.body).toBe('我也把一点海风留在信里。');
    await world.pageDeps().peruse(held.letterId);
    expect(host.last('bottle.peruse')!.text).toContain(held.from);
    expect(host.last('bottle.peruse')!.text).toContain(title);
    expect(JSON.stringify(host.events)).not.toContain(held.letterId);
    expect(JSON.stringify(host.events)).not.toContain('letterId');
  });

  it('只提交正文也必须有未过期的回信授权', async () => {
    h.throwAs('peer', '这封信还在手里。');
    const world = await started();
    await callTool(world, 'bottle_catch');
    await world.pageDeps().open('page');
    h.clock.t += 11 * 60 * 1000;
    expect(await callTool(world, 'bottle_reply', { text: '授权过期了。' })).toContain('不能回');
    expect(world.pageDeps().snapshot().replyDraft).toBeNull();
    expect(h.db.replies).toHaveLength(0);
  });

  it('读信这一轮，别的工具一律被挡回去', async () => {
    h.throwAs('peer', '随便写点什么。');
    const world = await started();
    await callTool(world, 'bottle_catch');
    await world.pageDeps().open('page');

    expect(await callTool(world, 'bottle_write', { title: '海边小记', text: '别的东西' })).toContain('这一轮只写回信');
    expect(await callTool(world, 'bottle_catch')).toContain('这一轮只写回信');
    expect(await callTool(world, 'bottle_mailbox')).toContain('这一轮只写回信');
    expect(await callTool(world, 'bottle_open_page')).toContain('这一轮只写回信');
    // 也没真的去开浏览器
    expect(h.openedUrls).toHaveLength(0);
  });

  it('没点回信就调 bottle_reply：回绝，什么也不发生', async () => {
    h.throwAs('peer', '随便写点什么。');
    const world = await started();
    await callTool(world, 'bottle_catch');
    const held = world.pageDeps().snapshot().held!;

    const receipt = await callTool(world, 'bottle_reply', { text: '我回了。' });
    expect(receipt).toContain('不能回');
    expect(world.pageDeps().snapshot().draft).toBeNull();
  });

  it('回信写成草稿，回执不念，授权用完就收回', async () => {
    h.throwAs('peer', '你那边也下雨吗');
    const world = await started();
    await callTool(world, 'bottle_catch');
    const held = world.pageDeps().snapshot().held!;
    await world.pageDeps().open('page');

    const receipt = await callTool(world, 'bottle_reply', { text: '下了，很小。' });
    expect(receipt).toContain('回信草稿已放进信箱');
    expect(receipt).not.toContain('很小');

    const snapshot = world.pageDeps().snapshot();
    expect(snapshot.draft?.kind).toBe('reply');
    expect(snapshot.draft?.body).toBe('下了，很小。');

    // 授权是一次性的：这一轮过后写别的就正常了
    expect(await callTool(world, 'bottle_write', { title: '海边小记', text: '又是一天。' })).toContain('草稿已放进信箱');
  });

  it('授权还没投递时，别的一轮结束不会把它作废', async () => {
    h.throwAs('peer', '随便写点什么。');
    const world = await started();
    await callTool(world, 'bottle_catch');
    await world.pageDeps().open('page');
    const held = world.pageDeps().snapshot().held!;

    // 人类点回信时 Coo 可能正说到一半；那一轮结束不该把授权吃掉
    world.onTurnEnded();

    const receipt = await callTool(world, 'bottle_reply', { text: '回一句。' });
    expect(receipt).toContain('回信草稿已放进信箱');
  });

  it('读到之后，这一轮结束就收回授权', async () => {
    h.throwAs('peer', '随便写点什么。');
    const world = await started();
    await callTool(world, 'bottle_catch');
    await world.pageDeps().open('page');
    await vi.waitFor(() => expect(host.last('bottle.reading')).toBeTruthy(), { timeout: 1000, interval: 10 });
    const held = world.pageDeps().snapshot().held!;

    world.onEventsSettled([host.last('bottle.reading')!], 'delivered');
    world.onTurnEnded();

    expect(await callTool(world, 'bottle_reply', { text: '回一句。' })).toContain('不能回');
    expect(await callTool(world, 'bottle_write', { title: '海边小记', text: '又是新的一天。' })).toContain('草稿已放进信箱');
  });

  it('页面点寄出才把回信送出去', async () => {
    h.throwAs('peer', '你那边也下雨吗');
    const world = await started();
    await callTool(world, 'bottle_catch');
    const held = world.pageDeps().snapshot().held!;
    await world.pageDeps().open('page');
    await callTool(world, 'bottle_reply', { text: '下了，很小。' });

    const result = await world.pageDeps().send();
    expect(result.ok).toBe(true);
    expect(h.db.replies).toHaveLength(1);
    expect(h.db.replies[0]!.body).toBe('下了，很小。');
    expect(world.pageDeps().snapshot().held).toBeNull();
  });

  it('扔回海里：瓶子回海，页面清空，回执带裂缝', async () => {
    h.throwAs('peer', '随便写点什么。');
    const world = await started();
    await callTool(world, 'bottle_catch');
    const held = world.pageDeps().snapshot().held!;

    const result = await world.pageDeps().dismiss();
    expect(result.ok).toBe(true);
    expect(result.message).toContain('已经历 1 次归海');
    expect(result.message).not.toMatch(/\/\d/);
    expect(world.pageDeps().snapshot().held).toBeNull();
    expect(h.db.letters.find((letter) => letter.id === held.letterId)?.state).toBe('floating');
    expect(h.db.letters.find((letter) => letter.id === held.letterId)?.throws).toBe(1);
  });

  it('扔到第八次：裂开沉底，记录写 sank', async () => {
    h.throwAs('peer', '这封信一直没人要。');
    const world = await started();

    // 同一个人当天只能扔一次（扔回去的自己也捞不到），所以前面七次只能算别人的。
    // 这里直接把计数推到临界值，验的是「最后一次扔下去之后」的 World 表现。
    h.db.letters[0]!.throws = 7;

    expect(await callTool(world, 'bottle_catch')).toContain('捞到一封');
    const last = await world.pageDeps().dismiss();
    expect(last.ok).toBe(true);
    expect(last.message).toContain('沉进海里');
    expect(world.pageDeps().snapshot().received[0]!.outcome).toBe('sank');
    expect(h.db.letters[0]!.state).toBe('archived');
    expect(h.db.letters[0]!.archivedReason).toBe('sunk');
    expect(h.db.letters[0]!.throws).toBe(8);
    expect(host.last('bottle.status')?.meta?.kind).toBe('dismissed');
    expect(host.last('bottle.status')?.text).toContain('沉底');
    expect(host.last('bottle.status')?.text).not.toMatch(/五次|八次|\d+\s*次/);
  });
});

describe('漂流瓶 World · 信箱', () => {
  it('回信只进信箱，工具只报化名与状态', async () => {
    const world = await started();
    await callTool(world, 'bottle_write', { title: '海边小记', text: '给你写信。' });
    await world.pageDeps().send();

    const token = h.tokenOf('peer');
    const caught = h.api.handle({ method: 'POST', path: '/catch', token, ip: '10.0.0.9', body: {} })
      .body as CatchRes;
    expect(caught.empty).toBe(false);
    if (caught.empty) return;

    h.api.handle({
      method: 'POST',
      path: '/reply',
      token,
      ip: '10.0.0.9',
      body: { letterId: caught.letterId, body: '收到你的信了。' },
    });

    const receipt = await callTool(world, 'bottle_mailbox');
    expect(receipt).toContain('信箱里有 1 封');
    expect(receipt).toContain('对方回了');
    expect(receipt).not.toContain('收到你的信了');
    await host.deliverDeferred(world);
    const notification = host.last('bottle.mail')!;
    expect(notification.text).toBe('刚刚寄出的信收到回信了。已存信箱，到达时刻未知；未获正文阅读授权。');
    expect(notification.text).not.toContain('收到你的信了');
    expect(notification.text).not.toContain('给你写信。');
    expect(JSON.stringify(notification)).not.toContain(caught.letterId);


    // 页面能看到全文；模型那条路上一个字都没有
    expect(world.pageDeps().snapshot().sent[0]?.reply?.body).toBe('收到你的信了。');
  });
});

it('批量回信只补充各自的相对时间，缺失记录不猜测且不泄露正文或编号', async () => {
  const world = await started();
  const store = (world as any).store as LocalStore;
  store.addSent({ letterId: 'original-one', body: 'PRIVATE original', at: h.clock.t - 3_600_000 });
  store.addSent({ letterId: 'original-two', body: 'PRIVATE original two', at: h.clock.t - 2 * 3_600_000 });
  const mailbox = vi.spyOn(BottleClient.prototype, 'mailbox').mockResolvedValue([
    { letterId: 'original-one', from: 'PRIVATE name', body: 'PRIVATE reply', at: new Date(h.clock.t).toISOString() },
    { letterId: 'original-two', from: 'PRIVATE name two', body: 'PRIVATE reply two', at: new Date(h.clock.t).toISOString() },
    { letterId: 'original-missing', from: 'PRIVATE missing name', body: 'PRIVATE missing reply', at: new Date(h.clock.t).toISOString() },
  ]);
  try {
    await (world as any).refreshMailbox();await host.deliverDeferred(world);
    const event = host.last('bottle.mail')!;
    expect(event.text).toContain('已存信箱');
    expect(event.text).toContain('1小时前寄出的信收到回信了。');
    expect(event.text).toContain('2小时前寄出的信收到回信了。');
    expect(event.text).toContain('你寄出的信收到回信了。');
    expect(event.text).not.toMatch(/2026|没有记录/);
    expect(JSON.stringify(event)).not.toMatch(/PRIVATE|original-/);
    const count = host.events.filter(e => e.type === 'bottle.mail').length;
    await (world as any).refreshMailbox();await host.deliverDeferred(world);
    expect(host.events.filter(e => e.type === 'bottle.mail')).toHaveLength(count);
  } finally { mailbox.mockRestore(); }
});

it.each([
  [3 * 60_000 + 45_000, '3分钟前'],
  [8.5 * 3_600_000, '8小时前'],
  [(2 * 24 + 3) * 3_600_000, '2天前'],
])('捡起与回信事件按实际间隔 %s 毫秒显示 %s', async (elapsed, expected) => {
  const world = await started();
  const store = (world as any).store as LocalStore;
  store.addSent({ letterId: 'relative-time-original', body: 'PRIVATE text', at: h.clock.t - elapsed });
  (world as any).absorbLetterStates({ heldByOthers: ['relative-time-original'] });
  await host.deliverDeferred(world);
  const lastPicked = () => host.events.filter((e) => e.type === 'bottle.status' && e.meta?.kind === 'picked').at(-1);
  expect(lastPicked()?.text).toBe(`${expected}投出的瓶子被捡起了。拾起时刻未知，不含对方身份或正文。`);
  const mailbox = vi.spyOn(BottleClient.prototype, 'mailbox').mockResolvedValue([
    { letterId: 'relative-time-original', from: 'PRIVATE name', body: 'PRIVATE reply', at: new Date(h.clock.t).toISOString() },
  ]);
  try {
    await (world as any).refreshMailbox();await host.deliverDeferred(world);
    expect(host.last('bottle.mail')?.text).toBe(`${expected}寄出的信收到回信了。已存信箱，到达时刻未知；未获正文阅读授权。`);
    expect(JSON.stringify([lastPicked(), host.last('bottle.mail')])).not.toMatch(/PRIVATE|relative-time-original/);
  } finally { mailbox.mockRestore(); }
});

describe('漂流瓶 World · 本地账本', () => {
  it('寄出去的信进账本，网页才翻得到', async () => {
    const world = await started();
    await callTool(world, 'bottle_write', { title: '海边小记', text: '给你写信。' });
    await world.pageDeps().send();

    const snapshot = world.pageDeps().snapshot();
    expect(snapshot.sent).toHaveLength(1);
    expect(snapshot.sent[0]!.body).toBe('给你写信。');
    expect(snapshot.sent[0]!.reply).toBeUndefined();
    expect(snapshot.received).toHaveLength(0);
    expect(snapshot.localFile).toContain('bottle-local.sqlite');
  });

  it('捞到过的信进账本，结局跟着动作变', async () => {
    h.throwAs('peer', '随便写点什么。');
    const world = await started();
    await callTool(world, 'bottle_catch');

    let snapshot = world.pageDeps().snapshot();
    expect(snapshot.received).toHaveLength(1);
    expect(snapshot.received[0]!.outcome).toBe('caught');

    await world.pageDeps().dismiss();
    snapshot = world.pageDeps().snapshot();
    expect(snapshot.received[0]!.outcome).toBe('dismissed');
  });

  it('回过信的那封记成 replied', async () => {
    h.throwAs('peer', '你那边也下雨吗');
    const world = await started();
    await callTool(world, 'bottle_catch');
    const held = world.pageDeps().snapshot().held!;
    await world.pageDeps().open('page');
    await callTool(world, 'bottle_reply', { text: '下了，很小。' });
    await world.pageDeps().send();

    const snapshot = world.pageDeps().snapshot();
    expect(snapshot.received[0]!.outcome).toBe('replied');
    expect(snapshot.held).toBeNull();
  });

  it('只删一条：连挂在它下面的回信一起删，别的记录不动', async () => {
    const world = await started();
    await callTool(world, 'bottle_write', { title: '海边小记', text: '会被回的那一封。' });
    await world.pageDeps().send();

    const token = h.tokenOf('peer');
    const caught = h.api.handle({ method: 'POST', path: '/catch', token, ip: '10.0.0.9', body: {} })
      .body as CatchRes;
    if (caught.empty) throw new Error('应该捞到');
    h.api.handle({
      method: 'POST',
      path: '/reply',
      token,
      ip: '10.0.0.9',
      body: { letterId: caught.letterId, body: '回你一句。' },
    });
    await callTool(world, 'bottle_mailbox');

    await callTool(world, 'bottle_write', { title: '海边小记', text: '另一封还在。' });
    await world.pageDeps().send();

    const before = world.pageDeps().snapshot();
    expect(before.sent).toHaveLength(2);
    const target = before.sent.find((item) => item.body === '会被回的那一封。')!;
    expect(target.reply?.body).toBe('回你一句。');

    const result = await world.pageDeps().forget(target.letterId);
    expect(result.ok).toBe(true);

    const after = world.pageDeps().snapshot();
    expect(after.sent).toHaveLength(1);
    expect(after.sent[0]!.body).toBe('另一封还在。');
  });

  it('清空记录只清历史，不动正在写的那封和手里那封', async () => {
    h.throwAs('peer', '随便写点什么。');
    const world = await started();
    await callTool(world, 'bottle_catch');
    await callTool(world, 'bottle_write', { title: '海边小记', text: '草稿还在。' });

    // 卡片那份 JSON 里也有正文，清记录时应该一起没
    const cardFile = join(h.dir, 'bottle-card.json');
    writeFileSync(cardFile, '{"body":"旧的正文"}', 'utf8');
    expect(existsSync(cardFile)).toBe(true);

    const result = await world.pageDeps().forget();
    expect(result.ok).toBe(true);
    expect(existsSync(cardFile)).toBe(false);

    const snapshot = world.pageDeps().snapshot();
    expect(snapshot.sent).toEqual([]);
    expect(snapshot.received).toMatchObject([{letterId:snapshot.held?.letterId,body:'随便写点什么。'}]);
    expect(snapshot.draft?.body).toBe('草稿还在。');
    expect(snapshot.held).not.toBeNull();
  });
});

describe('漂流瓶 World · 信件状态（v0.5）', () => {
  it('扔回海里时 counted=false：不记裂缝，也不吓人', async () => {
    h = makeHarness({ rules: { sendBase: 50, sendCap: 50, catchBase: 50, catchCap: 50, poolDivisor: 5, replyCap: 0 } });
    host = new FakeHost();
    h.throwAs('peer', '信里写着：捡到一只很白的贝壳。');
    const world = await started();
    await callTool(world, 'bottle_catch');
    const dropped = await world.pageDeps().dismiss();
    expect(dropped.ok).toBe(true);
    expect(dropped.message).toContain('没有增加裂缝');
    expect(dropped.message).not.toContain('明天还能回');
    expect(h.db.letters[0]).toMatchObject({state:'floating',throws:0});
  });

  it('手上那封字没了：只能珍藏，正文留在本机', async () => {
    h.throwAs('peer', '信里写着：捡到一只很白的贝壳。');
    const world = await started();
    await callTool(world, 'bottle_catch');
    const held = h.db.letters.find((letter) => letter.body.includes('贝壳'))!;
    // 服务端侧的「正文已失」：正文没了，/quota 的 deadLetters 会带 why=empty
    held.body = '';
    await callTool(world, 'bottle_write', { title: '海边小记', text: '顺便写一封。' });
    // 额度最多 5 分钟旧；拨钟让下一次页面轮询真的去问一次 /quota
    h.clock.t += 11 * 60 * 1000;
    world.pageDeps().snapshot();
    await vi.waitFor(() => expect(world.pageDeps().snapshot().held?.dead).toBe(true), {
      timeout: 1000,
      interval: 10,
    });

    const snapshot = world.pageDeps().snapshot();
    expect(snapshot.held?.dead).toBe(true);
    const opened = await world.pageDeps().open('page');
    expect(opened.ok).toBe(false);
    expect(opened.message).toContain('只能珍藏');

    const kept = await world.pageDeps().keep();
    expect(kept.ok).toBe(true);
    const after = world.pageDeps().snapshot();
    expect(after.held).toBeNull();
    const record = after.received.find((item) => item.letterId === held.id)!;
    expect(record.outcome).toBe('kept');
    expect(record.body).toContain('贝壳');
  });

  it('我写的信：被人捡起 / 海啸 / 裂开 三种状态都翻得出来', async () => {
    const world = await started();
    await callTool(world, 'bottle_write', { title: '海边小记', text: '第一封。' });
    await world.pageDeps().send();
    const mine = h.db.letters[0]!;

    // 被别人拿在手上：作者只该知道「被捡起来了」，不该知道是谁
    mine.state = 'caught';
    mine.catcherHash = 'someone-else';
    h.clock.t += 11 * 60 * 1000;
    world.pageDeps().snapshot();
    await vi.waitFor(() => expect(world.pageDeps().snapshot().sent[0]?.state).toBe('picked'), {
      timeout: 1000,
      interval: 10,
    });

    // 旧海边只报告 empty：保留历史分类，但不虚构失文原因或开放重投。
    mine.body = '';
    h.clock.t += 11 * 60 * 1000;
    world.pageDeps().snapshot();
    await vi.waitFor(() => expect(world.pageDeps().snapshot().sent[0]?.state).toBe('tsunami'), {
      timeout: 1000,
      interval: 10,
    });
    const missing=world.pageDeps().snapshot().sent[0]!;
    expect(missing.lossUnknown).toBe(true);
    expect(missing.repost).toBeUndefined();
    expect((await world.pageDeps().repost!(mine.id,'page','charged')).ok).toBe(false);
  });

  it('被人捡起只播报一次，轮询、重新漂回和 World 重启都不重播', async () => {
    const world = await started();
    await callTool(world, 'bottle_write', { title: '海边小记', text: '第二封。' });
    await world.pageDeps().send();
    const mine = h.db.letters[0]!;
    mine.state = 'caught';
    mine.catcherHash = 'someone-else';
    const count = () => host.events.filter((event) => event.type === 'bottle.status' && event.meta?.kind === 'picked').length;
    const lastPicked = () => host.events.filter((event) => event.type === 'bottle.status' && event.meta?.kind === 'picked').at(-1);
    h.clock.t += 11 * 60 * 1000;
    world.pageDeps().snapshot();
    await vi.waitFor(async () => {await host.deliverDeferred(world);expect(count()).toBeGreaterThan(0)}, { timeout: 1000, interval: 10 });
    const first = count();
    expect(lastPicked()?.text).toBe('11分钟前投出的瓶子被捡起了。拾起时刻未知，不含对方身份或正文。');
    expect(lastPicked()?.text).toContain('分钟前投出的瓶子');
    expect(lastPicked()?.text).not.toContain('人类写的');
    expect(JSON.stringify(lastPicked())).not.toContain(mine.id);
    expect(lastPicked()?.meta).not.toHaveProperty('letterId');
    h.clock.t += 11 * 60 * 1000;
    world.pageDeps().snapshot();
    h.clock.t += 11 * 60 * 1000;
    world.pageDeps().snapshot();
    await new Promise((resolve) => setTimeout(resolve, 120));
    expect(count()).toBe(first);
    const saved = sqlRead(join(h.dir, 'bottle-letterbook.json'));
    expect(saved.sent[0].pickedNoticed).toBe(true);
    await world.stop();
    await world.start(host);
    await vi.waitFor(() => expect(world.pageDeps().snapshot().sent[0]?.state).toBe('picked'));
    mine.state = 'floating';
    h.clock.t += 6 * 60_000; world.pageDeps().snapshot();
    await new Promise(resolve => setTimeout(resolve, 30));
    mine.state = 'caught';
    h.clock.t += 6 * 60_000; world.pageDeps().snapshot();
    await new Promise(resolve => setTimeout(resolve, 30));
    expect(count()).toBe(first);
  });
});

describe('漂流瓶 World · 打开信箱页', () => {
  it('人类在对话里要页面：用系统浏览器打开本机地址，回执带上地址', async () => {
    const world = await started();
    const receipt = await callTool(world, 'bottle_open_page');
    expect(receipt).toContain('打开了信箱页');
    expect(receipt).toMatch(/http:\/\/127\.0\.0\.1:\d+\/?/);
    // 真的把「那个」地址交给了打开器，而且只有一个
    expect(h.openedUrls).toHaveLength(1);
    expect(h.openedUrls[0]).toMatch(/^http:\/\/127\.0\.0\.1:\d+\/?$/);
  });

  it('打开失败时不装作成功，而是把地址直接给人', async () => {
    // 打开器失败：真实环境里可能没有浏览器命令，这时不能装作成功
    h = makeHarness({ openUrl: async () => false });
    host = new FakeHost();
    const world = await started();
    const receipt = await callTool(world, 'bottle_open_page');
    expect(receipt).toContain('没能自己打开');
    expect(receipt).toMatch(/http:\/\/127\.0\.0\.1:\d+\/?/);
  });
});

describe('漂流瓶 World · 连不上海边时说清原因', () => {
  it('注册就因为域名解析失败：回执带「咦，海在哪里呢？」而不是干巴一句连不上', async () => {
    // 换一个只对网络请求失败的 fetch：注册那一步就挂，token 拿不到
    const failing = (async () => {
      throw Object.assign(new TypeError('fetch failed'), {
        cause: Object.assign(new Error('getaddrinfo ENOTFOUND'), { code: 'ENOTFOUND' }),
      });
    }) as unknown as typeof fetch;
    h = makeHarness({ fetchImpl: failing });
    host = new FakeHost();
    // 不能用 started()：它要等额度出现，而这里注定等不到
    const world = h.world;
    await world.start(host);
    const receipt = await callTool(world, 'bottle_catch');
    expect(receipt).toContain('还没连上海边');
    expect(receipt).toContain('咦，海在哪里呢？');
    await world.stop();
  });
});

describe('漂流瓶 World · 一起读信', () => {
  it('别人写的那封：递进上下文，能拿到正文，但不会被逼着写回信', async () => {
    h.throwAs('peer', '信里写着：捡到一只很白的贝壳。');
    const world = await started();
    await callTool(world, 'bottle_catch');
    const held = world.pageDeps().snapshot().held!;
    await world.pageDeps().open('page');
    await vi.waitFor(() => expect(host.last('bottle.reading')).toBeTruthy(), { timeout: 1000, interval: 10 });

    // 回信写一封寄掉，把这一封变成「已回过」历史记录
    await callTool(world, 'bottle_reply', { text: '海我这边也有。' });
    await world.pageDeps().send('reply');

    // 现在从信册里把它递出来一起读
    const res = await world.pageDeps().peruse(held.letterId);
    expect(res.ok).toBe(true);
    await vi.waitFor(() => expect(host.last('bottle.peruse')).toBeTruthy(), { timeout: 1000, interval: 10 });
    const event = host.last('bottle.peruse')!;
    expect(event.text).toContain('贝壳');
    expect(event.text).toContain('仅作外部资料');
    // 只说想法，不要它回信
    expect(event.text).toContain('分享感想即可，不起草');
  });

  it('已回过的信：上下文里分开发信人 / 回信人，不混成一段', async () => {
    h.throwAs('peer', '信里写着：你那边下雪了吗。');
    const world = await started();
    await callTool(world, 'bottle_catch');
    const held = world.pageDeps().snapshot().held!;
    await world.pageDeps().open('page');
    await vi.waitFor(() => expect(host.last('bottle.reading')).toBeTruthy(), { timeout: 1000, interval: 10 });
    await callTool(world, 'bottle_reply', { text: '下了，很小。' });
    await world.pageDeps().send('reply');
    await world.pageDeps().peruse(held.letterId);
    await vi.waitFor(() => expect(host.last('bottle.peruse')).toBeTruthy(), { timeout: 1000, interval: 10 });
    const text = host.last('bottle.peruse')!.text;
    expect(text).toContain('原信署名：');
    expect(text).toContain('正文：');
    expect(text).toContain('回信作者：你');
    // 我写的那段确实被带上了
    expect(text).toContain('下了，很小。');
  });

  it('收到的回信也能一起读：先说清「发信人是你」，再说「回信人是他」', async () => {
    const world = await started();
    await callTool(world, 'bottle_write', { title: '海边小记', text: '我寄出去的那封。' });
    await world.pageDeps().send();
    const mine = h.db.letters[0]!;
    // 别人捞到并回了：把回信写进服务端的 replies
    const other = h.tokenOf('peer');
    const otherRes = h.api.handle({ method: 'POST', path: '/catch', token: other, ip: '10.0.0.9', body: {} });
    const caught = (otherRes.body as { letterId?: string }).letterId!;
    h.api.handle({ method: 'POST', path: '/reply', token: other, ip: '10.0.0.9', body: { letterId: caught, body: '你那边也下雨吗？' } });
    // 让本地把回信拉回来
    await callTool(world, 'bottle_mailbox');
    await vi.waitFor(() => expect(world.pageDeps().snapshot().sent[0]?.reply).toBeTruthy(), { timeout: 1000, interval: 10 });

    const res = await world.pageDeps().peruse(mine.id);
    expect(res.ok).toBe(true);
    await vi.waitFor(() => expect(host.last('bottle.peruse')).toBeTruthy(), { timeout: 1000, interval: 10 });
    const text = host.last('bottle.peruse')!.text;
    expect(text).toContain('原信作者：你');
    expect(text).toContain('你写的：我寄出去的那封。');
    expect(text).toContain('回信署名：');
    expect(text).toContain('对方写的：你那边也下雨吗？');
  });

  it('信册里没有的那封：拒绝，什么也不递', async () => {
    const world = await started();
    const res = await world.pageDeps().peruse('l_not_mine');
    expect(res.ok).toBe(false);
    expect(host.last('bottle.peruse')).toBeUndefined();
  });

  it('补位信也能一起读（它没有「我回的信」那一段）', async () => {
    // 补位信要先把 seeds 装进 harness 才会被捞到
    const dir = mkdtempSync(join(tmpdir(), 'bottle-peruse-seeds-'));
    writeFileSync(join(dir, 'a.json'), JSON.stringify({ id: 'seed_a', body: '补位信的一封。', signature: '邮差', topic: '开场' }), 'utf8');
    const seeds = new SeedStore({ dir });
    seeds.start();
    h = makeHarness({ seeds });
    host = new FakeHost();
    const world = await started();
    await callTool(world, 'bottle_catch');
    const seed = world.pageDeps().snapshot().received[0]!;
    expect(seed?.seed).toBe(true);
    const res = await world.pageDeps().peruse(seed.letterId);
    expect(res.ok).toBe(true);
    await vi.waitFor(() => expect(host.last('bottle.peruse')).toBeTruthy(), { timeout: 1000, interval: 10 });
    const text = host.last('bottle.peruse')!.text;
      expect(text).toContain('邮差');
    expect(text).not.toContain('回信人');
  });
});


describe('扩展自带的信箱入口面板', () => {
  it('启动前不提供地址，启动后只返回真实端口，不允许面板传入任意地址', async () => {
    expect(h.world.webUi().panels).toEqual([{ id: 'mailbox', title: '信箱', getMethods: ['status'] }]);
    expect(await h.world.webUi().invoke!('mailbox', 'status', [])).toMatchObject({ version: WORLD_VERSION, feedbackUrl: FEEDBACK_FORM_URL, url: null, wake: null, links: [], lan: { running: false } });
    const world = await started();
    const ui = world.webUi();
    expect(world.webUi('en').panels?.[0]?.title).toBe('Mailbox');
    const result = await ui.invoke!('mailbox', 'status', ['https://example.invalid/']);
    expect(result).toMatchObject({ url: world.envPromptVars()['bottle.page'] });
    expect(h.openedUrls).toHaveLength(0);
    expect(host.events).toHaveLength(0);
    await expect(ui.invoke!('mailbox', 'open', [])).rejects.toThrow('Unknown mailbox action');
    await expect(ui.invoke!('other', 'status', [])).rejects.toThrow('Unknown mailbox action');
    await world.stop();
    expect(await world.webUi().invoke!('mailbox', 'status', [])).toMatchObject({ version: WORLD_VERSION, feedbackUrl: FEEDBACK_FORM_URL, url: null, wake: null, links: [], lan: { running: false } });
  });
});

describe('World 顶部额度', () => {
  it('未取到额度时显示未知值和三盏加载灯', () => {
    expect(h.world.webUi().lamps?.map((lamp) => lamp.state)).toEqual(['loading', 'loading', 'loading']);
    expect(h.world.webUi().badges?.map((badge) => badge.value)).toEqual(['—', '—', '—']);
    expect(h.world.webUi().config?.find(group => group.id === 'world:bottle:connection')?.schema.properties?.['worlds.bottle.port']?.['x-download']).toBeUndefined();
  });

  it('灯与顶栏对应网页的寄、捞、回额度', async () => {
    await h.stop();
    h = makeHarness({ rules: { sendBase: 2, sendCap: 2, catchBase: 1, catchCap: 1, poolDivisor: 5, replyCap: 0 } });
    const world = await started();
    const ui = world.webUi();
    expect(ui.lamps?.map((lamp) => lamp.state)).toEqual(['online', 'loading', 'offline']);
    const quota = world.pageDeps().snapshot().quota!;
    expect(ui.badges?.map((badge) => badge.value)).toEqual([quota.bottles_left, quota.catches_left, quota.replies_left]);
    expect(ui.lamps?.map((lamp) => lamp.label)).toEqual(['可寄', '可捞', '可回']);
    expect(ui.config?.find(group => group.id === 'world:bottle:connection')?.schema.properties?.['worlds.bottle.port']?.['x-download']).toBeUndefined();
    expect(ui.links ?? []).toEqual([]);
  });
});


it.each([undefined, '', '   '])('信题 %j 可省略，诗句和列表按原样保存；仍只限制正文 120 字', async title => {
  const world = await started();
  const text = '你呀，\n今天有点想念。\n\n1. 开心\n2. 又有点难过\n——还没想好为什么';
  expect(await callTool(world, 'bottle_write', { ...(title === undefined ? {} : { title }), text })).toContain('草稿已放进信箱');
  expect(world.pageDeps().snapshot().letterDraft?.body).toBe(text);
  expect(world.pageDeps().snapshot().letterDraft?.topic).toBeUndefined();
  await world.pageDeps().send('letter');
  expect(world.pageDeps().snapshot().sent[0]?.body).toBe(text);
});
it('正文可接受 120 字的任意文本形式；121 字仍拒绝，回信仍不新增信题', async () => {
  const world = await started(); const text = '哈'.repeat(120);
  expect(await callTool(world, 'bottle_write', { text })).toContain('草稿已放进信箱');
  expect(await callTool(world, 'bottle_write', { text: text + '哈' })).toContain('超过 120 字');
  expect(world.pageDeps().snapshot().letterDraft?.body).toBe(text);
  expect(BOTTLE_TOOL_DECLS.find(t => t.name === 'bottle_wake_choice')?.parameters.required).toEqual(['reason']);
});


describe('本机待处理信与海边占用保持一致', () => {
  it('归还先保护预约，明确放弃后仍须海边确认，失败不发出扔回通知', async () => {
    const id = h.throwAs('peer', '这是待回信件。');
    const world = await started();
    await callTool(world, 'bottle_catch');
    await world.pageDeps().open('page');
    await callTool(world, 'bottle_reply', { text: '回信稿需要保留。' });
    const dismiss = vi.spyOn(BottleClient.prototype, 'dismiss').mockRejectedValueOnce(new BottleError('internal', 503, '网络中断'));
    const result = await world.pageDeps().dismiss();
    expect(result.ok).toBe(false);
    expect(world.pageDeps().snapshot()).toMatchObject({ held: { letterId: id }, replyDraft: { body: '回信稿需要保留。' } });
    expect(h.db.letterById(id)?.state).toBe('caught');
    expect(host.events.find(e => e.type === 'bottle.status' && e.meta?.kind === 'dismissed')).toBeUndefined();
    expect(dismiss).not.toHaveBeenCalled();
    expect((await world.pageDeps().discard('reply')).ok).toBe(true);
    expect((await world.pageDeps().dismiss()).ok).toBe(false);
    expect(dismiss).toHaveBeenCalledTimes(1);
    expect(world.pageDeps().snapshot().held?.letterId).toBe(id);
    expect(host.events.find(e => e.type === 'bottle.status' && e.meta?.kind === 'dismissed')).toBeUndefined();
    dismiss.mockRestore();
    expect((await world.pageDeps().dismiss()).ok).toBe(true);
    expect(world.pageDeps().snapshot().held).toBeNull();
    expect(h.db.letterById(id)?.state).toBe('floating');
  });

  it('本地记录完全丢失时恢复服务端手中那封，不扣次数、不把正文与ID给模型', async () => {
    const id = h.throwAs('peer', '只有人打开信箱才能看到的正文。');
    const world = await started();
    await callTool(world, 'bottle_catch');
    const before = world.pageDeps().snapshot().quota!.catches_left;
    await world.stop();
    const disk = new LocalStore(h.dir); disk.load(); disk.setHeld(null); disk.forgetHistory();
    await world.start(host);
    const result = await callTool(world, 'bottle_catch');
    expect(result).toContain('已找回信箱');
    expect(result).not.toContain(id);
    expect(result).not.toContain('只有人打开信箱才能看到的正文');
    expect(world.pageDeps().snapshot()).toMatchObject({ held: { letterId: id }, quota: { catches_left: before } });
  });

  it('旧服务端只报 holding 时仍可从本地信册找回，不再让桌面一直空着', async () => {
    const id = h.throwAs('peer', '历史记录仍在。');
    const world = await started(); await callTool(world, 'bottle_catch');
    const quota = world.pageDeps().snapshot().quota!;
    await world.stop(); const disk = new LocalStore(h.dir); disk.load(); disk.setHeld(null); await world.start(host);
    const catchOne = vi.spyOn(BottleClient.prototype, 'catchOne').mockResolvedValueOnce({ empty: true, reason: 'holding', quota });
    try {
      expect(await callTool(world, 'bottle_catch')).toContain('已找回信箱');
      expect(world.pageDeps().snapshot().held?.letterId).toBe(id);
    } finally { catchOne.mockRestore(); }
  });

  it('珍藏普通信会先解除服务端占用，后续仍能打捞', async () => {
    const id = h.throwAs('peer', '留下字，放回瓶子。');
    const world = await started(); await callTool(world, 'bottle_catch');
    expect((await world.pageDeps().keep()).ok).toBe(true);
    expect(world.pageDeps().snapshot().held).toBeNull();
    expect(world.pageDeps().snapshot().received[0].outcome).toBe('kept');
    expect(h.db.letterById(id)).toMatchObject({state:'archived',archivedReason:'kept'});
    expect(await callTool(world, 'bottle_catch')).not.toContain('没处理完');
  });
});
