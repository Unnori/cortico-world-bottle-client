/** Optional authenticated listener. Loopback and the pure mailbox routes remain unchanged. */
import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { networkInterfaces } from 'node:os';
import { languageTag, type Language } from 'cortico/core/language.ts';
import QRCode from 'qrcode';
import { bottleI18n, type BottleI18n } from './locales/index.ts';
import { pageHandler, readBody, type PageDeps, type PageServer } from './page.ts';

export const LAN_SECRET = 'BOTTLE_LAN_PAIRING_TOKEN';
const YEAR = 365 * 24 * 60 * 60;
export const newPairingToken = (): string => randomBytes(32).toString('base64url');

export function publicOrigin(value: string): string | null {
  if (!value.trim()) return null;
  try {
    const url = new URL(value.trim());
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.pathname !== '/' || url.search || url.hash || value.length > 1024)
      throw new Error();
    return url.origin + '/';
  } catch { throw new Error('对外访问地址须为 http://主机:端口/ 或 https://域名/，不能含路径、账号或查询参数。'); }
}

export function lanUrls(port: number, advertised?: string, interfaces = networkInterfaces()): string[] {
  const urls = new Set<string>();
  const external = publicOrigin(advertised ?? '');
  if (external) urls.add(external);
  for (const addresses of Object.values(interfaces)) {
    for (const item of addresses ?? []) {
      if (item.family === 'IPv4' && !item.internal && !item.address.startsWith('169.254.')) urls.add(`http://${item.address}:${port}/`);
    }
  }
  return [...urls];
}

function same(a: string, b: string): boolean {
  const left = Buffer.from(a), right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

/** Kept in secret storage; only signed session cookies leave the pairing endpoint. */
export class LanPairing {
  constructor(private token: string, private readonly now: () => number = Date.now) {}
  rotate(token: string): void { this.token = token; }
  accepts(token: unknown): boolean { return typeof token === 'string' && same(token, this.token); }
  private sign(expires: string): string { return createHmac('sha256', this.token).update('bottle-session:' + expires).digest('base64url'); }
  issue(): string {
    const expires = String(Math.floor(this.now() / 1000) + YEAR);
    const id=expires+'.'+newPairingToken();
    return id+'.'+this.sign(id);
  }
  valid(value: string): boolean {
    const [expires,nonce,signature]=value.split('.');
    if(!/^\d{10,12}$/.test(expires??'') || Number(expires)<=this.now()/1000)return false;
    if(/^\d+\.[\w-]{43}$/.test(value))return same(nonce!,this.sign(expires!));
    return /^\d+\.[\w-]{43}\.[\w-]{43}$/.test(value) && same(signature!,this.sign(expires+'.'+nonce));
  }
  /** Older cookies lack a per-device nonce. They retain ordinary access only. */
  device(value:string):string|undefined {
    if(!this.valid(value) || value.split('.').length!==3)return;
    return createHash('sha256').update(value).digest('hex');
  }
  async cards(urls: string[]): Promise<Array<{ url: string; qr: string }>> {
    return Promise.all(urls.map(async base => {
      // Fragments are not sent in HTTP requests or Referer headers.
      const url = new URL('pair', base); url.hash = this.token;
      return { url: url.href, qr: await QRCode.toDataURL(url.href, { width: 280, margin: 4, errorCorrectionLevel: 'M' }) };
    }));
  }
}

function escapeHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

export function pairHtml(language: Language = 'zh', i18n: BottleI18n = bottleI18n): string {
  const t = (key: string) => i18n.t(language, key);
  const failedJson = JSON.stringify(t('pair.failed')).replace(/</g, '\\u003c');
  return `<!doctype html><html lang="${languageTag(language)}"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(t('pair.title'))}</title>
<style>:root{color-scheme:light dark}body{font:16px/1.8 system-ui;margin:12vh auto;padding:24px;max-width:440px}input,button{font:inherit;padding:10px;box-sizing:border-box;width:100%;margin:8px 0}#warning{color:#b42332;color:light-dark(#b42332,#ff9ca4)}</style>
<h1>${escapeHtml(t('pair.title'))}</h1><p id="message">${escapeHtml(t('pair.prompt'))}</p><p id="warning">${escapeHtml(t('pair.warning'))}</p>
<form id="pair"><input id="token" type="password" aria-label="${escapeHtml(t('pair.tokenAria'))}" autocomplete="off" maxlength="100" required><button>${escapeHtml(t('pair.submit'))}</button></form>
<script>
const token=document.getElementById('token'), message=document.getElementById('message'), form=document.getElementById('pair');
const failedText=${failedJson};
const scanned=location.hash.slice(1); history.replaceState(null,'',location.pathname); token.value=scanned;
if(location.protocol==='https:') document.getElementById('warning').hidden=true;
let pending=false;
async function pair(){if(pending)return;pending=true;form.querySelector('button').disabled=true;
try{const res=await fetch('/pair',{method:'POST',headers:{'content-type':'application/json','x-bottle':'1'},body:JSON.stringify({token:token.value})});if(!res.ok)throw Error();token.value='';location.replace('/');}
catch{message.textContent=failedText;}
finally{pending=false;form.querySelector('button').disabled=false;}}
form.addEventListener('submit',event=>{event.preventDefault();void pair();});if(scanned)void pair();
</script></html>`;
}

export interface LanServer extends PageServer { urls: string[] }

export async function startLanServer(deps: PageDeps, opts: {
  port: number;
  advertised?: string;
  pairing: LanPairing;
  log?: (line: string) => void;
  language?: (acceptLanguage?: string) => Language;
  i18n?: BottleI18n;
}): Promise<LanServer> {
  if (!Number.isInteger(opts.port) || opts.port < 0 || opts.port > 65535 || opts.port === 7797) throw new Error('请选择可用的对外端口（不能是 7797）。');
  publicOrigin(opts.advertised ?? ''); // Validate before opening a socket.
  const i18n = opts.i18n ?? bottleI18n;
  const resolveLang = (req: IncomingMessage): Language => {
    const header = typeof req.headers['accept-language'] === 'string' ? req.headers['accept-language'] : undefined;
    return opts.language ? opts.language(header) : 'zh';
  };
  const shared = pageHandler(deps, opts.log, true);
  let urls: string[] = [], allowedHosts = new Set<string>(), cookieName = '';
  const reply = (res: ServerResponse, status: number, message: string, ok = false): void => {
    res.writeHead(status, { 'content-type': 'application/json; charset=utf-8' }); res.end(JSON.stringify({ ok, message }));
  };
  const server = createServer((req: IncomingMessage, res: ServerResponse) => {
    const lang = resolveLang(req);
    const t = (key: string) => i18n.t(lang, key);
    res.setHeader('cache-control', 'no-store');
    res.setHeader('referrer-policy', 'no-referrer');
    res.setHeader('x-content-type-options', 'nosniff');
    res.setHeader('x-frame-options', 'DENY');
    const host = (req.headers.host ?? '').toLowerCase();
    if (!host || !allowedHosts.has(host)) { req.resume(); reply(res, 421, t('pair.errHost')); return; }
    const route = (req.url ?? '/').split('?')[0];
    const method = req.method ?? 'GET';
    const origin = req.headers.origin;
    const sameOrigin = origin === `http://${host}` || urls.some(url => new URL(url).origin === origin && new URL(url).host === host);
    if (method !== 'GET' && method !== 'HEAD' && (req.headers['x-bottle'] !== '1' || !sameOrigin)) {
      req.resume(); reply(res, 403, t('pair.errOrigin')); return;
    }
    if (method === 'GET' && route === '/pair') {
      req.resume(); res.writeHead(200, { 'content-type': 'text/html; charset=utf-8',
        'content-security-policy': "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'" });
      res.end(pairHtml(lang, i18n)); return;
    }
    if (method === 'POST' && route === '/pair') {
      void readBody(req).then(body => {
        if (!body.ok) { reply(res, 400, t('pair.errInvalidBody')); return; }
        const token = (body.value as { token?: unknown } | null)?.token;
        if (!opts.pairing.accepts(token)) { reply(res, 401, t('pair.errInvalidToken')); return; }
        const secure = origin?.startsWith('https://') ? '; Secure' : '';
        res.setHeader('set-cookie', `${cookieName}=${opts.pairing.issue()}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${YEAR}${secure}`);
        reply(res, 200, t('pair.okPaired'), true);
      }).catch(() => { if (!res.headersSent) reply(res, 500, t('pair.errUnavailable')); });
      return;
    }
    const cookie = (req.headers.cookie ?? '').split(';').map(item => item.trim()).find(item => item.startsWith(cookieName + '='))?.slice(cookieName.length + 1) ?? '';
    if (!opts.pairing.valid(cookie)) {
      req.resume();
      if (method === 'GET' && route === '/') { res.writeHead(303, { location: '/pair' }); res.end(); }
      else reply(res, 401, t('pair.errAuthRequired'));
      return;
    }
    shared(req, res,opts.pairing.device(cookie));
  });
  try {
    await new Promise<void>((resolve, reject) => { server.once('error', reject); server.listen(opts.port, '0.0.0.0', () => { server.removeListener('error', reject); resolve(); }); });
  } catch (error) { server.close(); throw error; }
  const port = (server.address() as { port: number }).port;
  urls = lanUrls(port, opts.advertised);
  allowedHosts = new Set([...urls.map(url => new URL(url).host.toLowerCase()), `127.0.0.1:${port}`]);
  cookieName = `bottle_lan_${port}`;
  server.unref();
  return { port, url: urls[0] ?? '', urls, close: () => new Promise(resolve => { server.closeAllConnections(); server.close(() => resolve()); }) };
}
