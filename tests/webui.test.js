import { expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { WAKE_POLICIES } from '../world/wake-policy.ts';
import { mailboxUrl, reachableMailbox, mountMailbox, captureHostTheme,HOST_THEME_KEYS } from '../webui/client.ts';
import {HOST_THEME_KEYS as SERVER_HOST_THEME_KEYS} from '../world/host-theme.ts';

it('uses the same fourteen whitelisted color tokens on the panel and World',()=>{
  expect(HOST_THEME_KEYS).toEqual(SERVER_HOST_THEME_KEYS);expect(HOST_THEME_KEYS).toHaveLength(14);
});

function findClass(node, name) { return node.classes?.has(name) ? node : node.children?.map(n => findClass(n, name)).find(Boolean); }

it('saves observed colors before navigating the reserved mailbox window',async()=>{
  const h=context();await mountMailbox(h.ctx);const view=h.ctx.root.ownerDocument.defaultView;
  view.getComputedStyle=()=>({colorScheme:'dark',getPropertyValue:()=> '#112233'});
  view.fetch=vi.fn(async()=>({ok:true,json:async()=>({theme:{selectedId:'mint',mode:'dark'}})}));
  let finish;h.ctx.invoke.mockImplementation(async(method)=>method==='hostTheme'?new Promise(resolve=>{finish=resolve;}):{});
  const click=h.button().click();
  await vi.waitFor(()=>expect(h.ctx.invoke).toHaveBeenCalledWith('hostTheme',[expect.objectContaining({selectedId:'mint',appearance:'dark',palette:Object.fromEntries(HOST_THEME_KEYS.map(key=>[key,'#112233']))})]));
  expect(h.navigate).not.toHaveBeenCalled();expect(h.popup.opener).toBeNull();finish({selectedId:'mint'});await click;
  expect(h.navigate).toHaveBeenCalledWith('http://127.0.0.1:7798/');expect(findClass(h.ctx.root,'bottle-host-theme-note')).toBeUndefined();h.abort.abort();
});

it('opens with the old snapshot when collection fails instead of submitting invalid CSS',async()=>{
  const h=context();await mountMailbox(h.ctx);const view=h.ctx.root.ownerDocument.defaultView;
  view.getComputedStyle=()=>({colorScheme:'light',getPropertyValue:()=> 'url(https://not-a-color)'});
  view.fetch=vi.fn(async()=>({ok:true,json:async()=>({theme:{selectedId:'mint',mode:'light'}})}));
  await h.button().click();expect(h.navigate).toHaveBeenCalled();expect(h.ctx.invoke.mock.calls.some(([method])=>method==='hostTheme')).toBe(false);h.abort.abort();
});

function context(language = 'zh') {
  const navigate=vi.fn(),popup={opener:{},location:{replace:navigate},close:vi.fn(),closed:false};
  const open = vi.fn(()=>popup);
  const node = (tag, cls, text) => ({
    tag, textContent: text ?? '', children: [], disabled: false,
    classes: new Set((cls ?? '').split(' ').filter(Boolean)),
    append(...children) { this.children.push(...children); },
    replaceChildren(...children) { this.children = children; },
    querySelectorAll(tag) { return this.children.flatMap(child=>[...(child.tag===tag?[child]:[]),...(child.querySelectorAll?.(tag)||[])]); },
    setAttribute: vi.fn(), select: vi.fn(),
    classList: { add: vi.fn() },
  });
  const root = node('div');
  root.ownerDocument = { defaultView: { open } };
  const abort = new AbortController();
  let button;
  const buttons = [];
  const ctx = {
    root, language, signal: abort.signal,
    invoke: vi.fn().mockResolvedValue({url: 'http://127.0.0.1:7798/'}),
    interval: vi.fn(),
    own: resource=>resource, timeout:vi.fn(), notifyOnUnmount:vi.fn(),
    refresh: vi.fn().mockResolvedValue(undefined),
    setConfig: vi.fn().mockResolvedValue('saved'),
    ui: {
      h: node,
      button(label, options) {
        const current = node('button', null, label);
        current.click = () => { if (!current.disabled) return options.onClick(); };
        current.variant = options.variant;
        buttons.push(current);
        button ??= current;
        return current;
      },
    },
  };
  return { ctx, abort, open, navigate,popup,buttons, button: () => button, note: () => root.children[0].children.at(-1) };
}

it.each([
  'javascript:alert(1)', 'file:///tmp/mail',
  'http://127.0.0.1:7796/other',
  'http://127.0.0.1:7796/?url=https://example.invalid/', 'http://user@127.0.0.1:7796/', null,
])('rejects non-mailbox destination %s', value => {
  expect(mailboxUrl(value)).toBeNull();
});

it('opens the actual fallback port from a filled button without a model call', async () => {
  const h = context();
  await mountMailbox(h.ctx);
  expect(h.button().textContent).toBe('打开信箱');
  expect(h.button().variant).toBe('primary');
  expect(h.button().disabled).toBe(false);
  expect(h.ctx.invoke).toHaveBeenCalledWith('status');
  await h.button().click();
  expect(h.navigate).toHaveBeenCalledWith('http://127.0.0.1:7798/');
  h.abort.abort();
  h.button().click();
  expect(h.open).toHaveBeenCalledTimes(1);
});

it('shows an English label and disables the button until a mailbox is running', async () => {
  const h = context('en');
  h.ctx.invoke.mockResolvedValueOnce({url:null});
  await mountMailbox(h.ctx);
  expect(h.button().textContent).toBe('Open mailbox');
  expect(h.button().disabled).toBe(true);
  expect(h.note().textContent).toContain('not running');
  const refresh = h.ctx.interval.mock.calls[0][0];
  refresh();
  await vi.waitFor(() => expect(h.button().disabled).toBe(false));
  h.button().click();
  expect(h.open).toHaveBeenCalledTimes(1);
});

it('disables stale links after RPC failure and recovers on the next refresh', async () => {
  const h = context();
  await mountMailbox(h.ctx);
  h.ctx.invoke.mockRejectedValueOnce(new Error('offline'));
  const refresh = h.ctx.interval.mock.calls[0][0];
  refresh();
  await vi.waitFor(() => expect(h.button().disabled).toBe(true));
  expect(h.note().textContent).toContain('暂时没找到信箱');
  h.button().click();
  expect(h.open).not.toHaveBeenCalled();
  refresh();
  await vi.waitFor(() => expect(h.button().disabled).toBe(false));
});

it('does not update an unmounted panel after a pending request completes', async () => {
  const h = context();
  let resolve;
  h.ctx.invoke.mockReturnValue(new Promise(done => { resolve = done; }));
  const mounted = mountMailbox(h.ctx);
  h.abort.abort();
  resolve({url:'http://127.0.0.1:7796/'});
  await mounted;
  expect(h.button().disabled).toBe(true);
  expect(h.ctx.interval).not.toHaveBeenCalled();
});

it('persists pause/resume choices and displays exhausted-task failures without any internal ID', async () => {
  const h = context();
  const wake = {
    lanes: { write: { paused: false, declined: false, failed: false, count: 2 }, catch: { paused: true, count: 0 } },
    history: [{ id: 'private-task-id', action: 'write', result: 'failed' }],
  };
  h.ctx.invoke.mockImplementation(async (method, args) => {
    if (method === 'wake') {
      wake.lanes[args[0]].paused = args[1] === 'pause';
      return {ok:true};
    }
    return {url:'http://127.0.0.1:7798/', wake};
  });
  await mountMailbox(h.ctx);
  expect(h.buttons[1].textContent).toBe('暂停邀请');
  expect(h.buttons[3].textContent).toBe('恢复邀请');
  const outcome = h.ctx.root.children[1].children.at(-1);
  expect(outcome.textContent).toContain('桌宠没有回应邀请…');
  expect(outcome.textContent).not.toContain('private-task-id');
  h.buttons[1].click();
  await vi.waitFor(() => expect(h.buttons[1].textContent).toBe('恢复邀请'));
  expect(h.ctx.invoke).toHaveBeenCalledWith('wake', ['write', 'pause']);
  h.buttons[1].click();
  await vi.waitFor(() => expect(h.buttons[1].textContent).toBe('暂停邀请'));
  expect(h.ctx.invoke).toHaveBeenCalledWith('wake', ['write', 'resume']);
});


it('refreshes the host header through its public API on the mailbox tab, without touching host DOM', async () => {
  const h = context(); await mountMailbox(h.ctx);
  expect(h.ctx.refresh).toHaveBeenCalledTimes(1);
  expect(h.ctx.interval).toHaveBeenCalledWith(expect.any(Function), 5000);
  h.ctx.interval.mock.calls[0][0]();
  await vi.waitFor(() => expect(h.ctx.refresh).toHaveBeenCalledTimes(2));
});
it('a header refresh error does not hide an otherwise working mailbox entry', async () => {
  const h = context(); h.ctx.refresh.mockRejectedValue(new Error('manifest unavailable'));
  await mountMailbox(h.ctx);
  expect(h.button().disabled).toBe(false);
  expect(h.note().textContent).toContain('顶栏暂未同步');
});
it('the panel interval control invokes the same validated wake settings endpoint', async () => {
  const h = context();
  const wake = { lanes: { write: { count: 0, intervalHours: 2 }, catch: { count: 0 }, remind: { count: 0 } }, history: [] };
  h.ctx.invoke.mockImplementation(async (method, args) => {
    if (method === 'wake') { wake.lanes.write.intervalHours = args[2]; return { ok: true }; }
    return { url: 'http://127.0.0.1:7798/', wake };
  });
  await mountMailbox(h.ctx);
  const row = h.ctx.root.children[1].children[1];
  const input = row.children[1].children[0]; input.value = '8';
  h.buttons[2].click();
  await vi.waitFor(() => expect(h.ctx.invoke).toHaveBeenCalledWith('wake', ['write', 'interval', 8, 3]));
});


it('shows no_idea as a voluntary choice, never as an exhausted failure', async () => {
  const h = context();
  h.ctx.invoke.mockResolvedValue({ url: 'http://127.0.0.1:7798/', wake: {
    lanes: { write: { count: 1 }, catch: { count: 0 }, remind: { count: 0 } },
    history: [{ action: 'write', result: 'deferred', reason: 'no_idea' }],
  } });
  await mountMailbox(h.ctx);
  const outcome = h.ctx.root.children[1].children.at(-1).textContent;
  expect(outcome).toContain('暂时没有灵感'); expect(outcome).toContain('不算失败');
  expect(outcome).not.toContain('未完成');
});


it('the manifest points to content-addressed JS/CSS, with the current invitation controls in the shipped bundle', async () => {
  const root = new URL('../', import.meta.url);
  const manifest = JSON.parse(readFileSync(new URL('package.json', root), 'utf8'));
  for (const [key, extension] of [['webUiClient', 'js'], ['webUiStyle', 'css']]) {
    const path = manifest.cortico[key];
    const bytes = readFileSync(new URL(path, root));
    const hash = createHash('sha256').update(bytes).digest('hex').slice(0, 12);
    expect(path).toBe(`dist/webui-${hash}.${extension}`);
    expect(bytes.equals(readFileSync(new URL(`dist/webui.${extension}`, root)))).toBe(true);
  }
  const bundled = await import(new URL(manifest.cortico.webUiClient, root).href);
  const h = context();
  h.ctx.invoke.mockResolvedValue({ url: 'http://127.0.0.1:7798/', wake: { lanes: {
    write: { paused: false, intervalHours: 4 }, catch: { paused: true, intervalHours: 6 },
    remind: { paused: false, intervalHours: 8 },
  }, history: [] } });
  await bundled.default.panels.mailbox.mount(h.ctx);
  const settings = h.ctx.root.children[1];
  expect(settings.children[0].textContent).toBe('海边的邀请');
  expect(settings.children.filter(n => n.classes.has('bottle-wake-row'))).toHaveLength(3);
  expect(h.buttons.filter(n => n.textContent === '调整')).toHaveLength(3);
  expect(h.buttons.filter(n => n.textContent === '暂停邀请')).toHaveLength(2);
  expect(h.buttons.filter(n => n.textContent === '恢复邀请')).toHaveLength(1);
});


it('selects server-advertised links without sending a phone to its own loopback', () => {
  const links = [{href:'http://127.0.0.1:7796/'}, {href:'https://mail.example.test/'}, {href:'http://192.168.1.8:7798/'}];
  expect(reachableMailbox(links,'127.0.0.1')).toBe(links[0].href);
  expect(reachableMailbox(links,'192.168.1.8')).toBe(links[2].href);
  expect(reachableMailbox(links,'server.example.test')).toBe(links[1].href);
  expect(reachableMailbox(links.slice(0,1),'192.168.1.8')).toBeNull();
});

it('renders a separate pairing card, only reveals secrets on click, and resets after confirmation', async () => {
  const h = context();
  h.ctx.root.ownerDocument.defaultView.location = {hostname:'192.168.1.8'};
  const status = { links:[{href:'http://127.0.0.1:7796/'},{href:'http://192.168.1.8:7798/'}],
    lan:{enabled:true,running:true,urls:['http://192.168.1.8:7798/'],port:7798,publicUrl:''} };
  h.ctx.invoke.mockImplementation(async method => method==='status' ? status : {cards:[{url:'http://192.168.1.8:7798/pair#test-secret',qr:'data:image/png;base64,AAAA'}]});
  await mountMailbox(h.ctx);
  expect(h.ctx.invoke).not.toHaveBeenCalledWith('pairing');
  await h.button().click(); expect(h.navigate).toHaveBeenCalledWith('http://192.168.1.8:7798/');
  const card = h.ctx.root.children[2];
  expect(card.classes.has('bottle-lan-card')).toBe(true);
  expect(findClass(card, 'bottle-lan-warning').textContent).toContain('明文');
  const pair = h.buttons.find(b=>b.textContent==='显示配对二维码'); pair.click();
  await vi.waitFor(()=>expect(findClass(card, 'bottle-lan-qr-list').children).toHaveLength(1));
  expect(findClass(card, 'bottle-lan-qr-list').children[0].children[0].src).toMatch(/^data:image/);
  const reset = h.buttons.find(b=>b.textContent==='重置配对'); reset.click();
  expect(h.ctx.invoke).not.toHaveBeenCalledWith('resetPairing'); reset.click();
  await vi.waitFor(()=>expect(h.ctx.invoke).toHaveBeenCalledWith('resetPairing'));
});

it('saves the independent listener settings through public config API', async () => {
  const h = context(); await mountMailbox(h.ctx);
  const settings = findClass(h.ctx.root, 'bottle-lan-settings');
  settings.children[1].children[0].checked = true;
  settings.children[2].children[0].value = '8811';
  settings.children[3].children[0].value = 'https://mail.example.test/';
  h.buttons.find(b=>b.textContent==='保存访问设置').click();
  await vi.waitFor(()=>expect(h.ctx.setConfig).toHaveBeenCalledWith('world:bottle', {
    'worlds.bottle.lanEnabled':true,'worlds.bottle.lanPort':8811,'worlds.bottle.lanPublicUrl':'https://mail.example.test/',
  }));
});


it('shows only the selected QR, switches addresses without another RPC and can hide the secret', async () => {
  const h = context();
  const urls = ['http://100.64.1.2:7798/', 'http://192.168.1.8:7798/'];
  h.ctx.invoke.mockImplementation(async method => method === 'status'
    ? {lan:{enabled:true,running:true,urls,port:7798,publicUrl:''}}
    : {cards:urls.map((url,i)=>({url:url+'pair#test-'+i,qr:'data:image/png;base64,AAAA'+i}))});
  await mountMailbox(h.ctx);
  const pairing = findClass(h.ctx.root,'bottle-lan-pairing');
  const select = pairing.children[1].children[0];
  expect(select.value).toBe(urls[1]);
  const reveal = h.buttons.find(n=>n.textContent==='显示配对二维码');reveal.click();
  await vi.waitFor(()=>expect(reveal.textContent).toBe('收起二维码'));
  const list=findClass(h.ctx.root,'bottle-lan-qr-list');
  expect(list.children).toHaveLength(1);
  expect(list.children[0].children[0].src).toBe('data:image/png;base64,AAAA1');
  select.value=urls[0];select.onchange();
  expect(list.children).toHaveLength(1);
  expect(list.children[0].children[0].src).toBe('data:image/png;base64,AAAA0');
  expect(h.ctx.invoke.mock.calls.filter(([method])=>method==='pairing')).toHaveLength(1);
  const figure=list.children[0];h.ctx.interval.mock.calls[0][0]();
  await vi.waitFor(()=>expect(h.ctx.refresh).toHaveBeenCalledTimes(2));
  expect(list.children[0]).toBe(figure);
  reveal.click();expect(findClass(h.ctx.root,'bottle-lan-qr')).toBeUndefined();
});


it('opens the feedback form with the actual World version from status', async () => {
  const h = context();
  const feedbackUrl = 'https://docs.qq.com/form/page/DZm5DZ3d4V2JiUmt2';
  h.ctx.invoke.mockResolvedValue({ url: null, version: '9.8.7-beta.1', feedbackUrl });
  await mountMailbox(h.ctx);
  const feedback = findClass(h.ctx.root, 'bottle-feedback');
  expect(feedback.textContent).toBe('反馈收集 · V9.8.7-beta.1');
  expect(feedback.disabled).toBe(false);
  feedback.onclick();
  expect(h.open).toHaveBeenCalledWith(feedbackUrl, '_blank', 'noopener,noreferrer');
  expect(h.ctx.invoke).toHaveBeenCalledTimes(1);
  h.abort.abort(); feedback.onclick();
  expect(h.open).toHaveBeenCalledTimes(1);
});

it('does not invent a version or destination for an older World', async () => {
  const h = context(); await mountMailbox(h.ctx);
  const feedback = findClass(h.ctx.root, 'bottle-feedback');
  expect(feedback.textContent).toBe('反馈收集 · 版本暂不可用');
  expect(feedback.disabled).toBe(true);
  feedback.onclick(); expect(h.open).not.toHaveBeenCalled();
});

it.each(['javascript:alert(1)', 'https://example.invalid/', 'https://user@docs.qq.com/form'])('rejects unexpected feedback destination %s', async feedbackUrl => {
  const h = context(); h.ctx.invoke.mockResolvedValue({ url: null, feedbackUrl });
  await mountMailbox(h.ctx);
  const feedback = findClass(h.ctx.root, 'bottle-feedback');
  expect(feedback.disabled).toBe(true); feedback.onclick(); expect(h.open).not.toHaveBeenCalled();
});


it('all native invitation controls mirror the shared scheduler bounds and defaults', async () => {
  const h = context();
  h.ctx.invoke.mockResolvedValue({ wake: { lanes: { write: { count: 0 }, catch: { count: 0 }, remind: { count: 0 } }, history: [] } });
  await mountMailbox(h.ctx);
  const rows = h.ctx.root.children[1].children.filter(node => node.classes?.has('bottle-wake-row'));
  for (const [n, action] of ['write', 'catch', 'remind'].entries()) {
    const policy = WAKE_POLICIES[action];
    const [label, hoursLabel, limitLabel, apply] = rows[n].children;
    const hours = hoursLabel.children[0], limit = limitLabel.children[0];
    expect([+hours.min, +hours.max, +hours.value]).toEqual([policy.minHours, policy.maxHours, policy.interval]);
    expect([+limit.min, +limit.max, +limit.value]).toEqual([policy.minLimit, policy.maxLimit, policy.dayLimit]);
    expect(label.textContent).toContain('0/' + policy.dayLimit);
    limit.value = String(policy.minLimit - 1);
    apply.click();
    expect(h.ctx.invoke).not.toHaveBeenCalledWith('wake', expect.anything());
    limit.value = String(policy.maxLimit + 1);
    apply.click();
    expect(h.ctx.invoke).not.toHaveBeenCalledWith('wake', expect.anything());
  }
});


it('puts the data migration and backup card last with selectable categories and no old instant-import controls',async()=>{
  const h=context();await mountMailbox(h.ctx);
  const card=findClass(h.ctx.root,'bottle-data-card');
  expect(h.ctx.root.children.at(-1)).toBe(card);
  expect(card.children[0].textContent).toBe('数据迁移与备份');
  const types=findClass(card,'bottle-data-types');
  expect(types.children.filter(n=>n.tag==='label')).toHaveLength(10);
  const load=h.ctx.timeout.mock.calls.find(call=>call[1]===0);await load[0]();
  await vi.waitFor(()=>expect(h.ctx.invoke).toHaveBeenCalledWith('data:status',[]));
  expect(h.ctx.invoke.mock.calls.some(([method])=>method==='archiveImport')).toBe(false);
  h.abort.abort();
});
it('rejects an oversized backup locally and respects panel unmount before upload',async()=>{
  const h=context();await mountMailbox(h.ctx);
  const card=findClass(h.ctx.root,'bottle-data-card'),input=card.children.find(n=>n.tag==='input');
  h.ctx.invoke.mockClear();input.files=[{size:129*1024*1024}];input.onchange();
  await vi.waitFor(()=>expect(card.children[6].textContent).toContain('128 MiB'));
  expect(h.ctx.invoke).not.toHaveBeenCalledWith('data:begin',expect.anything());
  h.abort.abort();input.files=[{size:10}];input.onchange();expect(h.ctx.invoke).not.toHaveBeenCalled();
});

it('falls back to non-empty selectedId when host theme payload has theme=null and empty defaultScheme', async () => {
  const view = {
    getComputedStyle: () => ({ colorScheme: 'light', getPropertyValue: () => '#223344' }),
    fetch: vi.fn(async () => ({ ok: true, json: async () => ({ theme: null, defaultScheme: '' }) })),
  };
  const ctx = { root: { ownerDocument: { documentElement: {}, defaultView: view } } };
  const snap = await captureHostTheme(ctx);
  expect(snap).not.toBeNull();
  expect(snap.selectedId).toBe('unknown');
  expect(snap.appearance).toBe('light');
});
