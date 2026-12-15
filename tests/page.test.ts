import { readFileSync } from 'node:fs';
import { Script } from 'node:vm';
import { describe, expect, it, vi } from 'vitest';
import {
  handlePage,
  pageHtml,
  startPageServer,
  type PageDeps,
  type PageSnapshot,
  type Surface,
} from '../world/page.ts';
import { buildMailboxI18nBundle } from '../world/locales/index.ts';

const snapshot: PageSnapshot = {
  draft: { kind: 'letter', body: '今天的海很平。', chars: 7, hints: [] },
  held: null,
  sent: [],
  received: [],
  quota: { bottles_left: 2, catches_left: 3 },
  online: true,
  localFile: 'C:\\data\\bottle-letterbook.json',
};

it.each([
  ['remind', 0.49, 12], ['remind', 1.01, 12], ['remind', 2, 12],
  ['remind', 0.5, 2], ['remind', 0.5, 21], ['remind', 0.5, 3.5],
  ['write', 0.5, 3], ['catch', 1, 3], ['write', 25, 3],
  ['catch', 2, 0], ['write', 2, 25], ['remind', '0.5', 12],
  ['remind', NaN, 12], ['remind', Infinity, 12], ['remind', 0.5, '12'],
] as const)('rejects invalid %s interval %s / limit %s before saving', async (action, hours, dayLimit) => {
  const wakeControl = vi.fn(async () => ({ ok: true }));
  expect((await handlePage(deps({ wakeControl }), 'POST', '/wake', {
    body: { action, command: 'interval', hours, dayLimit },
  })).status).toBe(400);
  expect(wakeControl).not.toHaveBeenCalled();
});

it.each(['write', 'catch'] as const)('keeps %s invitation bounds at 2–24 hours / 1–24 per day', async action => {
  const wakeControl = vi.fn(async () => ({ ok: true }));
  for (const [hours, dayLimit] of [[2, 1], [24, 24]]) {
    expect((await handlePage(deps({ wakeControl }), 'POST', '/wake', {
      body: { action, command: 'interval', hours, dayLimit },
    })).status).toBe(200);
    expect(wakeControl).toHaveBeenLastCalledWith(action, 'interval', hours, dayLimit);
  }
});

function deps(overrides: Partial<PageDeps> = {}): PageDeps {
  return {
    snapshot: () => snapshot,
    request: vi.fn(async () => ({ ok: true, message: '已告诉 Coo。' })),
    send: vi.fn(async () => ({ ok: true, message: '寄出去了。', close: true })),
    rewrite: vi.fn(async () => ({ ok: true, message: '让它重写。' })),
    dismiss: vi.fn(async () => ({ ok: true, message: '放回海里了。' })),
    discard: vi.fn(async (_kind?: 'letter' | 'reply') => ({ ok: true, message: '这封不写了。', close: true })),
    keep: vi.fn(async () => ({ ok: true, message: '珍藏好了。', close: true })),
    peruse: vi.fn(async (_letterId: string) => ({ ok: true, message: '它可以看了。', close: true })),
    open: vi.fn(async (_surface: Surface) => ({ ok: true, message: '它开始读了。' })),
    forget: vi.fn(async (_letterId?: string) => ({ ok: true, message: '本机保存的信件记录清空了。' })),
    ...overrides,
  };
}

describe('本地信箱页', () => {
  it('GET / 提供本机信箱，资源内嵌', async () => {
    const res = await handlePage(deps(), 'GET', '/');
    expect(res.status).toBe(200);
    expect(res.html).toContain('漂流瓶');
    expect(res.html).toContain("fetch('/draft', { headers: headers })");
    expect(res.html).not.toContain('canvas');
    expect(res.html).not.toContain('装扮');
  });

  // 回归：页面曾经「有草稿就只画草稿」，一封信稿能把刚捞到的信整块藏掉。
  it('页面上信稿与手里那封是两块，按钮各自带上 kind', async () => {
    const html = (await handlePage(deps(), 'GET', '/')).html ?? '';
    expect(html).toContain('state.letterDraft');
    expect(html).toContain('state.replyDraft');
    expect(html).toContain('renderDraft(letterDraft');
    expect(html).toContain('renderDraft(replyDraft');
    expect(html).toContain('kind: draft.kind');
  });

  it('POST /send 与 /rewrite 会把 kind 交给 World', async () => {
    const d = deps();
    await handlePage(d, 'POST', '/send', { body: { kind: 'letter' } });
    expect(d.send).toHaveBeenLastCalledWith('letter');
    await handlePage(d, 'POST', '/send', { body: { kind: 'reply' } });
    expect(d.send).toHaveBeenLastCalledWith('reply');
    await handlePage(d, 'POST', '/rewrite', { body: { kind: 'letter' } });
    expect(d.rewrite).toHaveBeenLastCalledWith('letter', 'page');
  });

  // 回信额度：顶部要有这一格，用完了就是 0，不能只在点了按钮之后被 429 教育。
  it('页面代码里写了回信额度那一格与回不了的灰态', async () => {
    const html = (await handlePage(deps(), 'GET', '/')).html ?? '';
    expect(html).toContain('还能回 ');
    expect(html).toContain('replies_left');
    expect(html).toContain('canReply');
    expect(html).toContain('disabled: true');
    expect(html).toContain('今天的回信次数用完了');
    // 回不了的时候旁边必须留着「扔回海里」，否则这封只能干等过期
    expect(html).toContain("s.held.offshore ? offshoreAction(s.held) : {label:_t('mailbox.btn.dismiss','扔回海里'),path:'/dismiss',letterId:s.held.letterId,style:'ghost',disabled:!!s.held.protectedUntil}");
  });

  it('GET /draft 回当前快照', async () => {
    const res = await handlePage(deps(), 'GET', '/draft');
    expect(res.status).toBe(200);
    expect(res.json).toEqual(snapshot);
  });

  it('四个动作各走各的', async () => {
    const d = deps();
    expect(await handlePage(d, 'POST', '/send')).toEqual({
      status: 200,
      json: { ok: true, message: '寄出去了。', close: true },
    });
    expect(d.send).toHaveBeenCalledOnce();

    expect(await handlePage(d, 'POST', '/rewrite')).toEqual({ status: 200, json: { ok: true, message: '让它重写。' } });
    expect(d.rewrite).toHaveBeenCalledOnce();

    expect(await handlePage(d, 'POST', '/dismiss')).toEqual({ status: 200, json: { ok: true, message: '放回海里了。' } });
    expect(d.dismiss).toHaveBeenCalledOnce();

    expect(await handlePage(d, 'POST', '/open')).toEqual({ status: 200, json: { ok: true, message: '它开始读了。' } });
    expect(d.open).toHaveBeenCalledOnce();
  });

  it('回信这个动作会告诉 World 是谁点的（卡片还是网页）', async () => {
    const d = deps();
    await handlePage(d, 'POST', '/open', { surface: 'card', body:{letterId:'l_7'} });
    expect(d.open).toHaveBeenCalledWith('card','l_7');

    await handlePage(d, 'POST', '/open');
    expect(d.open).toHaveBeenLastCalledWith('page');
  });

  it('清空记录必须显式传 all；带 letterId 就只删那一条', async () => {
    const d = deps();

    // 裸 /forget 不再等于「清空全部」：那会把一个坏掉的请求体变成清空命令
    const bare = await handlePage(d, 'POST', '/forget');
    expect(bare.status).toBe(400);
    expect(d.forget).not.toHaveBeenCalled();

    const all = await handlePage(d, 'POST', '/forget', { body: { all: true } });
    expect(all.status).toBe(200);
    expect(d.forget).toHaveBeenCalledWith(undefined);
    expect(d.send).not.toHaveBeenCalled();

    await handlePage(d, 'POST', '/forget', { body: { letterId: 'l_7' } });
    expect(d.forget).toHaveBeenLastCalledWith('l_7');
  });

  it('页面上的「清空」按钮显式传 all，不是裸请求', () => {
    expect(pageHtml()).toContain("run('/forget', clear, { all: true })");
  });

  it('别的路径一律 404', async () => {
    const res = await handlePage(deps(), 'POST', '/send-all');
    expect(res.status).toBe(404);
  });

  it('页面里没有可执行的外链，也不读别的东西', () => {
    const html = pageHtml();
    expect(html).not.toContain('<script src');
    // External URLs are explicit handbook, notes and feedback links, never auto-loaded assets.
    expect([...html.matchAll(/(?:src|href)=["'](https?:\/\/[^"']+)/g)].map(match => match[1]))
      .toEqual([
        'https://bottle.sqnori.com/',
        'https://bottle.sqnori.com/guide/',
        'https://bottle.sqnori.com/notes/',
        'https://bottle.sqnori.com/notes/#feedback-wall',
        'https://bottle.sqnori.com/notes/#postscript',
        'https://github.com/Unnori/cortico-world-bottle-client/issues/new',
        'https://docs.qq.com/form/page/DZm5DZ3d4V2JiUmt2',
        'https://bottle.sqnori.com/notes/#feedback-wall',
        'https://bottle.sqnori.com/notes/#postscript',
        'https://bottle.sqnori.com/notes/#postscript',
      ]);
    expect(html).toContain('仍然寄出');
    expect(html).toContain('写出的信');
    expect(html).toContain('来客来信');
    expect(html).toContain('海边邮局');
    expect(html).toContain('扔回海里');
    expect(html).toContain('删除');
    expect(html).toContain('清空这些记录');
  });

  it('标题渲染在正确位置：种子的 topic 进 title，状态进 meta', () => {
    // 钉住两个真 bug：
    //   1. 手里那封：title 位置上放的是状态「来自群岛上的某位居民」，topic 被塞进底部 meta
    //   2. 捞到过的信：topic 从来没被渲染，标题直接丢
    const html = pageHtml();

    // 手里那封：h2 用 topic（种子可按官方译文切换 topic/body/signature）
    expect(html).toContain('s.held.topic');
    expect(html).toContain("letterSheet({ topic: topic, body: bodyText, fontId: s.held.fontId, signature: sig, heading: 'h2', stationery: s.held.stationery })");
    // 来源是单独一行小字，不再和 topic 拼在一起
    expect(html).toContain("el('div', 'meta', _t('sender.archipelagoResident', '来自群岛上的某位居民'))");
    // 历史区：topic 必须有位置
    expect(html).toContain('mail-topic');
    expect(html).toContain('item.topic');

    // 样式也得在，否则元素是空的
    const style = html.slice(0, html.indexOf('</style>'));
    expect(style).toContain('.mail .mail-topic');
  });

  it('捞到过的信里，我回的那段必须画出来（0.3.0 曾白存了）', async () => {
    const html = (await handlePage(deps(), 'GET', '/')).html ?? '';
    // 结构化断言：渲染里确实读了 item.myReply，并且用了引用样式
    expect(html).toContain('item.myReply');
    expect(html).toContain("el('div', 'reply-quote-label', isReply ? _t('mailbox.book.quoteOriginal', '{bot}写下的原信', { bot: botName() }) : _t('mailbox.book.quoteReply', '{bot}的回信', { bot: botName() }))");
    // 老记录（回过但没存正文）要说明，不能让人以为字丢了
    expect(html).toContain('回过信，但这段没有留下来');
  });

  it('字没了的信只剩「珍藏」，寄出状态也翻得出来', async () => {
    const html = (await handlePage(deps(), 'GET', '/')).html ?? '';
    // 珍藏：整张卡只有一个按钮，不出现回信／再等一天／扔回海里
    expect(html).toContain('renderDeadHeld(s, card)');
    expect(html).toContain("label: _t('mailbox.btn.keep', '珍藏'), path: '/keep'");
    expect(html).toContain('它的字被海带走了');
    // 寄出去的信的四种漂流状态
    expect(html).toContain('被人捡起来了');
    expect(html).toContain('迷失在海啸中');
    expect(html).toContain('瓶子裂开了，没人来得及回');
    expect(html).toContain('sentStateText(item)');
  });

  it('真 HTTP：卡片带 surface 头，World 知道是谁点的；没带头的 POST 被挡', async () => {
    const seen: Surface[] = [];
    const server = await startPageServer(
      {
        ...deps(),
        open: async (surface: Surface) => {
          seen.push(surface);
          return { ok: true, message: '它开始读了。' };
        },
      },
      { port: 17980 },
    );
    try {
      const page = await fetch(`${server.url}`);
      expect(page.status).toBe(200);
      expect(await page.text()).toContain('漂流瓶');
      const icon = await fetch(`${server.url}icon.png`);
      expect(icon.headers.get('content-type')).toBe('image/png');
      expect(icon.headers.get('cache-control')).toContain('max-age=');
      expect(Buffer.from(await icon.arrayBuffer())).toEqual(readFileSync(new URL('../world/icon.png', import.meta.url)));


      const fromCard = await fetch(`${server.url}open`, {
        method: 'POST',
        headers: { 'x-bottle': '1', 'x-bottle-surface': 'card', 'content-type':'application/json' },
        body: JSON.stringify({letterId:'l_7'}),
      });
      expect(fromCard.status).toBe(200);
      expect(seen).toEqual(['card']);

      const fromPage = await fetch(`${server.url}open`, {
        method: 'POST',
        headers: { 'x-bottle': '1' },
      });
      expect(fromPage.status).toBe(200);
      expect(seen).toEqual(['card', 'page']);

      const crossSite = await fetch(`${server.url}send`, { method: 'POST' });
      expect(crossSite.status).toBe(403);
    } finally {
      await server.close();
    }
  });
});


it('普通信的标题用于草稿、待回信和归档列表，页面脚本可解析', () => {
  const html = pageHtml();
  expect(html).toContain("var topic = isLetter ? draft.topic : null");
  expect(html).toContain("letterSheet({ topic: isLetter ? topic || tr('mailbox.draft.untitled', '无题信') : null, body: draft.body, own: true, signature: draft.source ? null : botName(), heading: 'h2', stationery: draft.stationery })");
  expect(html).toContain('信稿 · 尚未寄出');
  expect(html).not.toContain('这封信还没寄出去');
  expect(html).not.toContain('这封回信还没寄出去');
  expect(html).toContain('s.held.topic');
  expect(html).toContain('s.held.body');
  expect(html).toContain("letterSheet({ topic: heldTopic, body: heldBody, fontId: s.held.fontId, signature: _sender(s.held.from, false), heading: 'h2', stationery: s.held.stationery })");
  expect(html).toContain("_t('mailbox.book.titleReply', '{from}的回信', { from: _sender(item.reply.from, false) })");
  const script = html.match(/<script>([\s\S]*?)<\/script>/)?.[1];
  expect(script).toBeTruthy();
  expect(() => new Script(script!)).not.toThrow();
});


it('界面以海上来客称呼往来者，邮局来信保留独立来源', () => {
  const html = pageHtml();
  expect(html).toContain('海上来客');
  expect(html).toContain('来客来信');
  expect(html).toContain('来客回信');
  expect(html).toContain("_t('mailbox.book.sourceSeed', '海边邮局 · {from}', { from: displaySeedSig || _t('sender.archipelagoLetter', '群岛来信') })");
  expect(html).toContain('这些信不收回信');
  for (const term of ['真实用户', '用户来信', '用户回信', '种子瓶']) expect(html).not.toContain(term);
});


it('折叠摘要显示复用文本的彩色寄信状态，邮局来源显示署名', () => {
  const html = pageHtml();
  expect(html).toContain("if (kind === 'sent') badges.appendChild(sentStateBadge(item))");
  expect(html).toContain('sentStateText(item)');
  for (const status of ['replied', 'drifting', 'picked', 'tsunami', 'sunk']) expect(html).toContain('.status-' + status);
  expect(html).toContain('已投进海里');
  expect(html).not.toContain('寄给海上来客');
});


it('网页 favicon 与标题图标使用扩展同一张 PNG，不经过模型或外部服务', async () => {
  const html = pageHtml();
  expect(html).toContain('<link rel="icon" type="image/png" href="/icon.png">');
  expect(html).toContain('<img src="/icon.png"');
  const original = readFileSync(new URL('../world/icon.png', import.meta.url));
  for (const path of ['/icon.png', '/favicon.ico']) {
    const result = await handlePage(deps(), 'GET', path);
    expect(result.status).toBe(200); expect(result.binary?.mime).toBe('image/png');
    expect(Buffer.from(result.binary!.bytes)).toEqual(original);
  }
});

it('主题桥接只读且异常可降级，首页带当前颜色快照', async () => {
  const theme = { available: false, scheme: 'snapshot-test' };
  const d = deps({ theme: async () => theme });
  expect((await handlePage(d, 'GET', '/theme')).json).toEqual(theme);
  expect((await handlePage(d, 'GET', '/')).html).toContain('snapshot-test');
  expect(d.request).not.toHaveBeenCalled(); expect(d.send).not.toHaveBeenCalled();
  expect((await handlePage(deps({ theme: async () => { throw new Error('unavailable'); } }), 'GET', '/theme')).json).toEqual({ available: false });
});

it('外观接口支持读取和保存，严格限制主题与模式且不触发桌宠行动', async () => {
  const appearance = vi.fn(async () => ({ preference:{ theme:'paper' as const,mode:'dark' as const },palettes:{} as any }));
  const d = deps({ appearance });
  expect((await handlePage(d,'POST','/appearance',{body:{theme:'paper',mode:'dark'}})).status).toBe(200);
  expect(appearance).toHaveBeenLastCalledWith({theme:'paper',mode:'dark'});
  expect((await handlePage(d,'GET','/appearance')).status).toBe(200);
  expect(appearance).toHaveBeenLastCalledWith(undefined);
  expect((await handlePage(d,'POST','/appearance',{body:{theme:'evil',mode:'dark'}})).status).toBe(400);
  expect(d.request).not.toHaveBeenCalled(); expect(d.send).not.toHaveBeenCalled();
});

it('外观保存沿用本地请求保护，不带头不能修改，读取不修改设置', async () => {
  const appearance = vi.fn(async () => ({ preference:{theme:'ocean' as const,mode:'dark' as const},palettes:{} as any }));
  const server = await startPageServer(deps({ appearance }), { port: 18460 });
  try {
    const body = JSON.stringify({theme:'ocean',mode:'dark'});
    const blocked = await fetch(server.url+'appearance',{method:'POST',body});
    expect(blocked.status).toBe(403); expect(appearance).not.toHaveBeenCalled();
    const saved = await fetch(server.url+'appearance',{method:'POST',headers:{'x-bottle':'1','content-type':'application/json'},body});
    expect(saved.status).toBe(200); expect(appearance).toHaveBeenLastCalledWith({theme:'ocean',mode:'dark'});
    await fetch(server.url+'appearance'); expect(appearance).toHaveBeenLastCalledWith(undefined);
  } finally { await server.close(); }
});


it('serves a local feedback QR image and renders this installed package version', async () => {
  const { version } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
  const page = await handlePage(deps(), 'GET', '/');
  expect(page.html).toContain('<strong>V' + version + '</strong>');
  expect(page.html).toContain('https://docs.qq.com/form/page/DZm5DZ3d4V2JiUmt2');
  const image = await handlePage(deps(), 'GET', '/feedback-qr.png');
  expect(image.status).toBe(200);
  expect(image.binary?.mime).toBe('image/png');
  expect(Buffer.from(image.binary!.bytes).subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
});

 it('网页未共读标记不把单纯浏览误称为共同阅读', () => {
  expect(pageHtml()).toContain('尚未共读');
  expect(pageHtml()).not.toContain('尚未阅读');
});

it('亲笔书桌内嵌全部 50 款内置手账图案目录（含 18 款云纪手绘），并以中英文叙事表达寄出与屏幕边界', () => {
  const html = pageHtml();
  const match = html.match(/<script type="application\/json" id="stationery-catalog">([\s\S]*?)<\/script>/);
  expect(match).toBeTruthy();
  const catalog = JSON.parse(match![1]!) as Array<{ id: string; name: string; tags: string[] }>;
  expect(catalog).toHaveLength(50);
  expect(catalog.map((row) => row.id)).toContain('paper-plane');
  expect(catalog.map((row) => row.id)).toContain('saturn-sparkle');
  expect(catalog.map((row) => row.id)).toContain('nori-sakura');
  expect(catalog.map((row) => row.id)).toContain('nori-memory-jar');
  expect(catalog.filter((row) => row.tags.includes('unnori'))).toHaveLength(18);

  const zh = buildMailboxI18nBundle('zh').messages;
  const en = buildMailboxI18nBundle('en').messages;
  expect(zh['personal.recipient']).toContain('{bot}');
  expect(zh['personal.recipient']).toContain('那边的桌宠也可能读到它');
  expect(zh['personal.screen']).toContain('{bot}');
  expect(zh['personal.screen']).toContain('桌面截图或电脑操作');
  expect(en['personal.recipient']).toContain('{bot}');
  expect(en['personal.recipient']).toContain('their companion may read it');
  expect(en['personal.screen']).toContain('{bot}');
  expect(en['personal.screen']).toContain('screen capture or desktop control');
});
