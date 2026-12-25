/**
 * 本机留的东西。全部是「环境状态」：草稿、手里那封信、信箱里的回信、这台机器的身份。
 * 没有一条属于人格记忆——丢了最多是这封没寄出去，不会改变它是谁。
 *
 * 文件名都以 `bottle-` 开头：`ctx.dataDir` 是 Core 和所有 World 共用的。
 */
import { randomUUID } from 'node:crypto';
import { existsSync, unlinkSync } from 'node:fs';
import { dirname, join } from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import { isDeepStrictEqual } from 'node:util';
import type { Language } from 'cortico/core/language.ts';
import {
  deleteTranslationPartFrom,
  deleteTranslationsFrom,
  LOCAL_DB_NAME,
  readLocalDocument,
  readDocumentFrom,
  writeSetting,
  recordRows,
  writeLocalDocument,
  withDatabase,
  localBackups,
  localTransaction,
  writeDocumentTo,
} from './local-db.ts';
import type { HeldEnd, ReplyAck, ReplyLandingState, SeedTranslation, Stationery } from '../shared/contract.ts';
import {validReplyId, type PendingReply, type PrivateReply, type ReplyEvidence} from './reply-landing.ts';
import type {SavedOriginal,ThrowIntent} from './original.ts';
import type { DraftRef } from './drafts.ts';
import { storedStationery } from '../shared/stationery.ts';
import { bottleI18n, type BottleI18n } from './locales/index.ts';

export type DraftKind = 'letter' | 'reply';
export interface DeliveryReceipt { letterId: string; at: number; original?:SavedOriginal }

/** In-memory transaction intent. Only an exact server result can resolve an uncertain send. */
export interface HoldingSettlement {
  id:string;
  outcome:HeldEnd['outcome']|'dismissed'|'sank';
  discard?: DraftRef;
  notAccepted?: true;
}

export interface LocalDraft {
  shelved?:true;
  /** Only the independent parentDraft slot may carry this attribute. */
  parent?:true;
  parentScope?:string;
  /** External attribution only; never evidence of human approval. Deleted with draft. */
  source?: { kind: 'bridge'; name: string };
  /** Persisted with the draft; deleted on send/discard/delete/clear. */
  draftId?: string;
  revision?: number;
  sendPolicy?: 'manual' | 'delayed';
  /** Reply only. Both are removed with the draft on send/discard/delete/clear. */
  autoSendKey?: string;
  autoSendAt?: number;
  replyKey?: string;
  /** Confirmed delivery became impossible; body stays local until discard/delete/clear. */
  sendFailure?: 'expired';
  /** Remote delivery is confirmed; only local archival may be retried. Removed with this draft. */
  deliveryReceipt?: DeliveryReceipt;
  /** Freeze the submitted version until resolved. Only a matching scheduled key permits retry. */
  deliveryPending?: true;
  throwIntent?:ThrowIntent;
  topic?: string;
  kind: DraftKind;
  /** kind 为 reply 时，这是被回的那一封。 */
  letterId?: string;
  body: string;
  at: number;
  /** 可选的信纸与装饰。 */
  stationery?: Stationery;
}

/** 捞起来、还没决定的那一封。正文只给页面看，永远不进工具回执。 */
/** readAt 随 held 在寄出/收好/归还/删除时清除，不传给下一位收信人。 */
export interface LocalHeld {
  /** Actual durable local reception; absent in older records. Deleted with correspondence. */
  receivedAt?:number;
  readAt?: number;
  caughtBy?: 'bot' | 'human' | 'bridge';
  catchSource?: string;
  letterId: string;
  from: string;
  body: string;
  caughtAt: number;
  /** 服务端给的 72 小时窗口终点；种子信为 0，不会自己回海。 */
  windowUntil: number;
  /** Service-confirmed loss of the remote copy and finite reservation, cleared with this hold. */
  offshore?: true;
  protectedUntil?: number;
  /** 海边邮局的种子信：寄不出去，只能收好。 */
  seed?: boolean;
  /**
   * 这一封的字已经没了（服务端 410 `gone`，或出现在 `/quota` 的 `deadLetters` 里）。
   *
   * 这时它不再有「回信 / 再等一天 / 扔回海里」三条路，只剩「珍藏」：
   * 本地信册保留正文，海那边已经没有了。
   */
  dead?: boolean;
  /** 种子信的落款，以及所有信件可选的标题。 */
  signature?: string;
  topic?: string;
  /** 收到的信纸与装饰。随 held 清除；信册里的 ReceivedLetter 另存一份。 */
  stationery?: Stationery;
  /** 来信带了装饰但没通过校验：正文照常保存，页面如实说明图案没有显示。 */
  stationeryRejected?: true;
  /** 仅海边邮局种子信的官方预审译文；真人信绝不存此字段。 */
  translations?: Readonly<Record<string, SeedTranslation>>;
}
/** 别人回给我的一封。只读，没有选项。 */
export interface LocalReply {
  /** Actual durable local reception; absent in older records. Deleted with correspondence. */
  receivedAt?:number;
  readCount?: number;
  lastReadAt?: number;
  letterId: string;
  from: string;
  body: string;
  at: number;
  /** 对方回信的装饰。 */
  stationery?: Stationery;
  stationeryRejected?: true;
}

/** 我寄出去的信。留一份在本地，网页上才看得到自己写过什么。 */
export interface SentLetter {
  topic?: string;
  letterId: string;
  body: string;
  at: number;
  /** 首次拾信播报的持久标记，随信册保存。 */
  pickedNoticed?: boolean;
  /** 我寄信时的装饰。 */
  stationery?: Stationery;
}

export type ReceivedOutcome = 'caught' | 'replied' | 'dismissed' | 'returned' | 'sank' | 'expired' | 'kept';

/** 我捞到过的信。outcome 记的是这件事最后怎么收场。 */
export interface ReceivedLetter {
  /** Actual durable local reception; absent in older records. Deleted with correspondence. */
  receivedAt?:number;
  /** Expired expressions, never sendable; removed by explicit discard or correspondence deletion/clear. */
  unsentReplies?: Array<Pick<LocalDraft,'draftId'|'body'|'at'|'stationery'>>;
  /** Latest catch; at remains the date first collected in the letterbook. */
  lastCaughtAt?: number;
  readCount?: number;
  lastReadAt?: number;
  letterId: string;
  from: string;
  body: string;
  at: number;
  outcome: ReceivedOutcome;
  /** 我回过这封时写下的正文；「一起读信」要用它当上文。 */
  myReply?: string;
  /** 种子信在历史里也要认得出：它不是某个人类写的。 */
  seed?: boolean;
  signature?: string;
  topic?: string;
  /** 收到的信纸与装饰。 */
  stationery?: Stationery;
  stationeryRejected?: true;
  /** 我回信时的装饰（与收到的装饰分开保存，互不覆盖）。 */
  myReplyStationery?: Stationery;
  myReplyStationeryRejected?: true;
  /** 仅海边邮局种子信的官方预审译文；真人信绝不存此字段。 */
  translations?: Readonly<Record<string, SeedTranslation>>;
}

export interface Identity {
  clientId: string;
  pseudonym: string;
}

export function readingCount(value: unknown): number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : 0;
}

function readJson<T>(path: string): T | null {
  return readLocalDocument(path) as T | null;
}

/**
 * 上一次写盘失败的原因（`null` = 上次成功或还没写过）。
 *
 * 为什么要把失败暴露出来：以前这里 `catch {}` 全吞掉，注释写着"下一次动作还会再写一次"。
 * 但「手里那封信的 letterId」只写一次——写失败就再也没有下一次了：
 * 服务端占着信、本机不知道是哪封，玩家永久卡在「海边还记着一封未处理的信」。
 * 所以现在至少留一个可读的状态，让上层能发现"这台机器的本机记录没写进去"。
 */
let lastWriteError: string | null = null;

export function lastStoreWriteError(): string | null {
  return lastWriteError;
}

function writeJson(path: string, value: unknown): void {
  try {
    writeLocalDocument(path,value);
    lastWriteError = null;
  } catch (error) {
    // 仍然不打断主流程（一次 UI 动作不该因为磁盘满而整条失败），
    // 但把原因记下来，别再让它无声无息。
    lastWriteError = error instanceof Error ? error.message : String(error);
  }
}

export class LocalStore {
  identity: Identity | null = null;
  /**
   * 回信草稿：绑在手里那一封上，`kind` 恒为 `reply`。
   *
   * 与 `letterDraft` 分开存，是因为两者会同时存在：手里压着一封信稿的人类，
   * 照样该能去读别人捞给他的那一封，回信稿不能把信稿顶掉。
   */
  draft: LocalDraft | null = null;
  /** 信稿：还没寄出去的一封新信，`kind` 恒为 `letter`。 */
  letterDraft: LocalDraft | null = null;
  held: LocalHeld | null = null;
  replies: LocalReply[] = [];
  /** Outside the ordinary book so older clients, exports and model tools cannot read them. */
  privateReplies: PrivateReply[] = [];
  parentDraft:LocalDraft|null=null;
  private waitingPrivate=new Map<string,string>();
  private savedReplyIndex = new Map<string,LocalReply|PrivateReply>();
  private ackCursor = 0;
  private replyEvidence = new Map<string,ReplyEvidence>();
  originals = new Map<string,SavedOriginal>();
  /** Sync-only updates. Until committed they protect a row from replacement, never authorize a cast. */
  readonly deferredOriginals = new Map<string,SavedOriginal>();
  /** A write failure cannot make a verified private relationship public again. No bodies or ACKs. */
  private pendingIsolation = new Map<string,ReplyEvidence>();
  /** 本机保留已删除回信的编号，防止海边重发。随本机库保存，便携备份只导出可见记录。 */
  private forgottenReplies = new Set<string>();
  sent: SentLetter[] = [];
  received: ReceivedLetter[] = [];
  /**
   * 已经看过几次海啸。`null` = 还没建立基线：第一次连上时只记录不打扰，
   * 否则新装的世界会为历史上每一次海啸都弹一条，那些跟这个人类没关系。
   */
  tsunamiSeen: number | null = null;
  lastWrittenAt = 0;
  lastCaughtAt = 0;
  writeDay = '';
  writesToday = 0;
  /**
   * 这个 Coo 一共起草过几封信（含被重写覆盖的）。
   *
   * 它与新信寄出数一起构成本机统计：起草多、寄出少 = 卡在人类审核；
   * 起草也少 = 它根本没有表达的时机。只记次数，不记内容。
   */
  draftsMade = 0;

  private readonly identityFile: string;
  private readonly draftFile: string;
  /** 只存本地小状态（目前是海啸基线）。不属于信册，`clear()` 不动它。 */
  private readonly stateFile: string;
  /** 页面会把这个路径念给人类听：信是明文存在这里的。 */
  readonly letterbookFile: string;
  private readonly bookDocument: string;
  /** 卡片宿主写的那一份，也是明文；清记录时一并删掉。 */
  private readonly cardFile: string;

  constructor(private readonly dir: string) {
    this.identityFile = join(dir, 'bottle-id.json');
    this.draftFile = join(dir, 'bottle-draft.json');
    this.stateFile = join(dir, 'bottle-state.json');
    this.letterbookFile = join(dir, LOCAL_DB_NAME);
    this.bookDocument = join(dir, 'bottle-letterbook.json');
    this.cardFile = join(dir, 'bottle-card.json');
  }

  load(): void {
    withDatabase(this.dir,()=>undefined); // Failed migration must never look like an empty letterbook.
    this.identity=null;
    // Restarting the same World instance must not keep records removed on disk.
    this.held = null;
    this.draft = null;
    this.letterDraft = null;
    const id = readJson<Partial<Identity>>(this.identityFile);
    if (id && typeof id.clientId === 'string' && id.clientId) {
      this.identity = { clientId: id.clientId, pseudonym: typeof id.pseudonym === 'string' ? id.pseudonym : '' };
    }

    const state = readJson<Record<string, unknown>>(this.stateFile);
    this.tsunamiSeen = typeof state?.tsunamiSeen === 'number' ? state.tsunamiSeen : null;
    const count = (key: string) => typeof state?.[key] === 'number' && Number.isFinite(state[key]) && state[key] >= 0 ? Math.floor(state[key]) : 0;
    this.draftsMade = count('draftsMade');
    this.lastWrittenAt = count('lastWrittenAt');
    this.lastCaughtAt = count('lastCaughtAt');
    this.writeDay = typeof state?.writeDay === 'string' ? state.writeDay : '';
    this.writesToday = count('writesToday');

    // 落盘格式是 `{ draft, letterDraft }` 两个槽：`draft` 是回信草稿，`letterDraft` 是信稿。
    // 分开存是因为两者会同时存在——手里有信稿的人照样能去读别人那一封，回信稿不能把信稿顶掉。
    // 旧格式只有 `{ draft }`（或裸草稿），按 `kind` 归槽，免得升级后吃掉别人手里的字。
    const raw = readJson<{
      draft?: Partial<LocalDraft> | null;
      letterDraft?: Partial<LocalDraft> | null;
    } | Partial<LocalDraft>>(this.draftFile);
    const wrapped = !!raw && typeof raw === 'object' && ('draft' in raw || 'letterDraft' in raw);
    const legacy = wrapped ? null : (raw as Partial<LocalDraft> | null);

    const readDraft = (value: Partial<LocalDraft> | null | undefined, kind: DraftKind): LocalDraft | null => {
      if (!value || typeof value.body !== 'string' || !value.body) return null;
      if (value.kind !== undefined && value.kind !== kind) return null;
      if(value.parent || value.deliveryReceipt?.original?.writer==='parent')throw Error('私人稿件误入普通槽位。');
      return {
        kind,
        ...(kind==='letter' && value.shelved===true?{shelved:true as const}:{}),
        ...(value.source?.kind === 'bridge' && typeof value.source.name === 'string' && value.source.name.length <= 64 && !/[\u0000-\u001f\u007f]/.test(value.source.name) ? {source:{kind:'bridge' as const,name:value.source.name}} : {}),
        draftId: typeof value.draftId === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(value.draftId) ? value.draftId : randomUUID(),
        revision: Number.isSafeInteger(value.revision) && value.revision! > 0 ? value.revision : 1,
        sendPolicy: kind === 'reply' && value.sendFailure !== 'expired' && value.autoSendKey && value.sendPolicy !== 'manual' ? 'delayed' : 'manual',
        ...(kind === 'reply' && value.sendFailure === 'expired' ? {sendFailure:'expired' as const} : {}),
        ...(value.deliveryReceipt && typeof value.deliveryReceipt.letterId === 'string' && value.deliveryReceipt.letterId &&
          Number.isFinite(value.deliveryReceipt.at) && value.deliveryReceipt.at >= 0
          ? {deliveryReceipt:{letterId:value.deliveryReceipt.letterId,at:value.deliveryReceipt.at,
             ...(kind==='letter' && value.deliveryReceipt.original?.letterId===value.deliveryReceipt.letterId
               ? {original:value.deliveryReceipt.original}:{})}} : {}),
        ...(kind==='letter' && value.deliveryPending && value.throwIntent &&
          /^[\w-]{24,80}$/.test(value.throwIntent.operation) && /^[a-f0-9]{64}$/.test(value.throwIntent.scope)
          ? {throwIntent:value.throwIntent}:{}),
        ...(value.deliveryPending === true ? {deliveryPending:true as const,
          ...(kind==='reply'&&typeof value.replyKey==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(value.replyKey)?{replyKey:value.replyKey}:{})} : {}),
        ...(kind === 'reply' && typeof value.letterId === 'string' ? { letterId: value.letterId } : {}),
        body: value.body,
        ...(kind === 'letter' && typeof value.topic === 'string' && value.topic ? { topic: value.topic } : {}),
        at: Number(value.at ?? 0),
        ...stationeryField(value.stationery),
        ...(kind==='reply'&&value.sendFailure!=='expired'&&value.sendPolicy!=='manual'&&typeof value.autoSendKey==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(value.autoSendKey)?{autoSendKey:value.autoSendKey,
          ...(typeof value.autoSendAt==='number'&&Number.isFinite(value.autoSendAt)&&value.autoSendAt>0?{autoSendAt:value.autoSendAt}:{})}:{}),
      };
    };

    if (wrapped) {
      const oldDraft = (raw as { draft?: Partial<LocalDraft> | null }).draft;
      // 旧格式把信稿也写在 `draft` 里（只是 kind 不同），所以回信槽读不到时要再看一眼 kind。
      this.draft = readDraft(oldDraft, 'reply');
      this.letterDraft =
        readDraft((raw as { letterDraft?: Partial<LocalDraft> | null }).letterDraft, 'letter')
        ?? readDraft(oldDraft, 'letter');
    } else if (legacy?.kind === 'letter') {
      this.letterDraft = readDraft(legacy, 'letter');
    } else {
      this.draft = readDraft(legacy, 'reply');
    }

    if (this.draft || this.letterDraft) this.saveDrafts();

    const book = readJson<{
      held?: Partial<LocalHeld>;
      replies?: Array<Partial<LocalReply>>;
      sent?: Array<Partial<SentLetter>>;
      received?: Array<Partial<ReceivedLetter>>;
    }>(this.bookDocument);
    const held = book?.held;
    if (held && typeof held.letterId === 'string' && typeof held.body === 'string') {
      this.held = {
        letterId: held.letterId,
        from: typeof held.from === 'string' ? held.from : '一位陌生人',
        body: held.body,
        caughtBy: held.caughtBy === 'bridge' ? 'bridge' : held.caughtBy === 'human' ? 'human' : 'bot',
        ...(typeof held.catchSource === 'string' && held.catchSource.length <= 64 ? {catchSource:held.catchSource} : {}),
        caughtAt: Number(held.caughtAt ?? 0),
        windowUntil: Number(held.windowUntil ?? 0),
        ...(held.offshore === true ? {offshore:true as const} : {}),
        ...(Number.isSafeInteger(held.protectedUntil) ? {protectedUntil:held.protectedUntil} : {}),
        ...(typeof held.receivedAt==='number'&&Number.isFinite(held.receivedAt)&&held.receivedAt>0?{receivedAt:held.receivedAt}:{}),
        ...(typeof held.readAt === 'number' && Number.isFinite(held.readAt) && held.readAt > 0 ? { readAt: held.readAt } : {}),
        ...(held.seed === true ? { seed: true } : {}),
        ...(held.dead === true ? { dead: true } : {}),
        ...(typeof held.signature === 'string' && held.signature ? { signature: held.signature } : {}),
        ...(typeof held.topic === 'string' && held.topic ? { topic: held.topic } : {}),
        ...stationeryField(held.stationery),
        ...rejectedField(held.stationeryRejected),
        ...(held.seed === true ? translationsField(held.translations) : {}),
      };
    }
    const replies = Array.isArray(book?.replies) ? book.replies : [];
    withDatabase(this.dir, db => {
      this.forgottenReplies=new Set(recordRows(db,'forgotten-reply').map(row=>row.letterId));
      this.waitingPrivate=new Map(recordRows(db,'private-link').map(row=>[row.letterId,row.scope]));
      const parent=readDocumentFrom(db,'parentDraft');
      if(parent && (parent.parent!==true || parent.kind!=='letter' || !validReplyId(parent.draftId) ||
         !Number.isSafeInteger(parent.revision) || typeof parent.body!=='string'))throw Error('私人稿记录不完整。');
      this.parentDraft=parent??null;
      this.replyEvidence=new Map(recordRows(db,'reply-state').map(row=>[row.letterId,row]));
      this.originals=new Map(recordRows(db,'original').map(row=>[row.letterId,row]));
      this.privateReplies=recordRows(db,'private-reply').map((row:PrivateReply)=>{
        if(!validReplyId(row?.letterId) || !validReplyId(row.scope) || !validReplyId(row.from) ||
            typeof row.body!=='string' || !row.body.trim() || !Number.isFinite(row.at) || !Number.isFinite(row.receivedAt))
          throw Error('本机私人回音记录不完整。');
        return {...row,stationery:storedStationery(row.stationery)};
      });
    });
    this.replies = replies
      .filter((item): item is Partial<LocalReply> & { letterId: string; body: string } =>
        typeof item?.letterId === 'string' && typeof item.body === 'string' && !!item.body.trim())
      .map((item) => ({
        ...stationeryField(item.stationery),
        ...rejectedField(item.stationeryRejected),
        letterId: item.letterId,
        from: typeof item.from === 'string' ? item.from : '一位陌生人',
        body: item.body,
        at: Number(item.at ?? 0),
        ...(typeof item.receivedAt==='number'&&Number.isFinite(item.receivedAt)&&item.receivedAt>0?{receivedAt:item.receivedAt}:{}),
        readCount: readingCount(item.readCount),
        ...(typeof item.lastReadAt === 'number' && Number.isFinite(item.lastReadAt) && item.lastReadAt > 0 ? { lastReadAt: item.lastReadAt } : {}),
      }));

    this.indexSavedReplies();
    this.ackCursor=0;
    const sent = Array.isArray(book?.sent) ? book.sent : [];
    this.sent = sent
      .filter((item): item is Partial<SentLetter> & { letterId: string; body: string } =>
        typeof item?.letterId === 'string' && typeof item.body === 'string')
      .map((item) => ({ ...stationeryField(item.stationery), letterId: item.letterId, body: item.body,...(typeof item.topic === 'string' && item.topic ? { topic: item.topic } : {}), at: Number(item.at ?? 0), ...(item.pickedNoticed === true ? { pickedNoticed: true } : {}) }));
    if(this.deferredOriginals.size){
      const present=new Set(this.sent.map(row=>row.letterId));
      for(const [id,row] of this.deferredOriginals){
        const saved=this.originals.get(id);
        if(!present.has(id) || saved && (saved.scope!==row.scope || saved.attempt))this.deferredOriginals.delete(id);
      }
    }

    const received = Array.isArray(book?.received) ? book.received : [];
    this.received = received
      .filter((item): item is Partial<ReceivedLetter> & { letterId: string; body: string } =>
        typeof item?.letterId === 'string' && typeof item.body === 'string')
      .map((item) => ({
        letterId: item.letterId,
        from: typeof item.from === 'string' ? item.from : '一位陌生人',
        body: item.body,
        at: Number(item.at ?? 0),
        ...(typeof item.receivedAt==='number'&&Number.isFinite(item.receivedAt)&&item.receivedAt>0?{receivedAt:item.receivedAt}:{}),
        readCount: readingCount(item.readCount),
        ...(typeof item.lastReadAt === 'number' && Number.isFinite(item.lastReadAt) && item.lastReadAt > 0 ? { lastReadAt: item.lastReadAt } : {}),
        outcome: normalizeOutcome(item.outcome),
        ...(typeof item.lastCaughtAt === 'number' && Number.isFinite(item.lastCaughtAt) && item.lastCaughtAt > 0 ? { lastCaughtAt: item.lastCaughtAt } : {}),
        ...(item.seed === true ? { seed: true } : {}),
        ...(typeof item.myReply === 'string' && item.myReply ? { myReply: item.myReply } : {}),
        ...(typeof item.signature === 'string' && item.signature ? { signature: item.signature } : {}),
        ...(typeof item.topic === 'string' && item.topic ? { topic: item.topic } : {}),
        ...stationeryField(item.stationery),
        ...rejectedField(item.stationeryRejected),
        ...myReplyStationeryField(item.myReplyStationery),
        ...(item.seed === true ? translationsField(item.translations) : {}),
        ...(Array.isArray(item.unsentReplies)?{unsentReplies:item.unsentReplies.filter(r=>typeof r?.draftId==='string' && typeof r.body==='string' && Number.isFinite(r.at)).map(r=>({draftId:r.draftId,body:r.body,at:r.at,...stationeryField(r.stationery)}))}:{}),
      }));
    // A legacy empty history row must not hide the held copy from the book or stars.
    // Absence is different: deleting history can deliberately leave just the hold.
    const current=this.held;
    if(current?.body && this.received.some(row=>row.letterId===current.letterId && !row.body))
      this.received=this.replaceReceived(this.receivedOriginal(current.letterId));
    // A confirmed send never needs another network call, including after a restart.
    for (const draft of [this.letterDraft, this.draft,this.parentDraft]) if (draft?.deliveryReceipt) {
      try { this.commitDelivery(draft, draft.deliveryReceipt); }
      catch { /* Keep the receipt and original draft until local storage is writable again. */ }
    }
  }

  /** Imported records follow normal letter deletion/clear; no separate retained import history. */
  commitImported(sent: SentLetter[], received: ReceivedLetter[], replies: LocalReply[]): void {
    writeJson(this.bookDocument,{held:this.held,sent,received,replies});
    if (lastStoreWriteError()) throw Error('信册未能保存，原有信件没有改动。');
    this.sent=sent; this.received=received; this.replies=replies;
    this.indexSavedReplies();
  }

  setIdentity(identity: Identity): void {
    this.identity = identity;
    writeJson(this.identityFile, identity);
  }

  /** 记下「已经看过几次海啸」。`null` 基线由 `load()` 决定，这里只写非空值。 */
  setTsunamiSeen(count: number): void {
    this.tsunamiSeen = count;
    this.saveState();
  }

  /** 又起草了一封信（被重写覆盖的也算一次）。只记次数，不记内容。 */
  bumpDraftsMade(at: number, day: string): void {
    this.draftsMade += 1;
    this.lastWrittenAt = at;
    this.writesToday = this.writeDay === day ? this.writesToday + 1 : 1;
    this.writeDay = day;
    this.saveState();
  }

  private saveState(): void {
    writeJson(this.stateFile, {
      tsunamiSeen: this.tsunamiSeen, draftsMade: this.draftsMade,
      lastWrittenAt: this.lastWrittenAt, lastCaughtAt: this.lastCaughtAt,
      writeDay: this.writeDay, writesToday: this.writesToday,
    });
  }

  noteCaught(at: number): void {
    this.lastCaughtAt = at;
    this.saveState();
  }

  markPickedNoticed(letterId: string): void {
    const letter = this.sent.find(item => item.letterId === letterId);
    if (!letter || letter.pickedNoticed) return;
    letter.pickedNoticed = true;
    this.saveLetterbook();
  }

  /** 写回信草稿（`kind` 一律按 reply 归槽）；信稿走 `setLetterDraft`。 */
  setDraft(draft: LocalDraft | null): void {
    if(this.draft?.sendFailure==='expired')this.retainReply(this.draft);
    this.draft = draft && draft.kind === 'reply' ? this.versionDraft(draft, this.draft) : null;
    this.saveDrafts();
  }

  /** 写信稿；不动回信草稿。 */
  setLetterDraft(draft: LocalDraft | null): void {
    if(draft?.parent)throw Error('私人稿件不能放入普通槽位。');
    this.letterDraft = draft && draft.kind === 'letter' ? this.versionDraft(draft, this.letterDraft) : null;
    this.saveDrafts();
  }

  private versionDraft(draft: LocalDraft, previous: LocalDraft | null): LocalDraft {
    const same = previous?.kind === draft.kind && previous.letterId === draft.letterId && !(previous.sendFailure && !draft.sendFailure);
    const changed = same && (previous.body !== draft.body || previous.topic !== draft.topic ||
      JSON.stringify(previous.stationery) !== JSON.stringify(draft.stationery) || JSON.stringify(previous.source) !== JSON.stringify(draft.source) || previous.sendFailure !== draft.sendFailure);
    draft.draftId = same ? previous.draftId ?? randomUUID() : draft.draftId ?? randomUUID();
    if(same && previous.shelved)draft.shelved=true;
    draft.revision = same ? (previous.revision ?? 1) + (changed ? 1 : 0) : draft.revision ?? 1;
    draft.sendPolicy ??= draft.autoSendKey ? 'delayed' : 'manual';
    if (draft.sendPolicy === 'manual') { delete draft.autoSendKey; delete draft.autoSendAt; }
    return draft;
  }

  private saveDrafts(): void {
    writeJson(this.draftFile, { draft: this.draft, letterDraft: this.letterDraft });
  }

  setHeld(held: LocalHeld | null): void {
    this.held = held;
    this.saveLetterbook();
  }

  shelve(shelved:boolean):void {
    if(!this.letterDraft || this.letterDraft.deliveryPending || this.letterDraft.deliveryReceipt)throw Error('draft_changed');
    const next={...this.letterDraft};
    if(shelved)next.shelved=true;else delete next.shelved;
    writeLocalDocument(this.draftFile,{draft:this.draft,letterDraft:next});
    this.letterDraft=next;
  }

  /** A hold by itself is not a lasting copy. Archive the complete page before starring. */
  saveHeldPage(id:string):void {
    if(this.held?.letterId!==id || !this.held.body)throw Error('not_held');
    const record=this.receivedOriginal(id);
    const saved=readLocalDocument(this.bookDocument)?.received?.find((row:ReceivedLetter)=>row.letterId===id);
    if(record.body!==this.held.body || record.topic!==this.held.topic ||
       !isDeepStrictEqual(record.stationery,this.held.stationery))throw Error('original_changed');
    if(saved && isDeepStrictEqual(saved,JSON.parse(JSON.stringify(record))))return;
    const received=this.replaceReceived(record);
    writeLocalDocument(this.bookDocument,{held:this.held,sent:this.sent,received,replies:this.savedReplies});
    this.received=received;
  }

  /** 同一编号可能只存过空占位；重取原文或恢复持有后要核对整份记录。 */
  heldPersisted(): boolean {
    if (!this.held) return true;
    this.saveLetterbook();
    if (lastWriteError) return false;
    try {
      const disk = readJson<{held?:LocalHeld}>(this.bookDocument);
      return JSON.stringify(disk?.held) === JSON.stringify(this.held);
    } catch { return false; }
  }

  private indexSavedReplies():void {
    this.savedReplyIndex=new Map([...this.replies,...this.privateReplies].map(row=>[row.letterId,row]));
  }

  hasSavedReply(id:string):boolean { return this.savedReplyIndex.has(id); }

  get hasPendingIsolation():boolean {
    if(this.pendingIsolation.size)return true;
    for(const row of this.deferredOriginals.values())if(row.writer==='parent')return true;
    return false;
  }

  setParentDraft(value:LocalDraft|null):void {
    writeSetting(this.dir,'parentDraft',value);
    this.parentDraft=value;
  }

  get hasPrivateHistory():boolean {
    if(this.privateReplies.length || this.waitingPrivate.size || this.hasPendingIsolation)return true;
    for(const row of this.originals.values())if(row.writer==='parent')return true;
    for(const fact of this.replyEvidence.values())if(fact.private)return true;
    return false;
  }

  /** A private reply also identifies the original. Never expose that association via the ordinary book. */
  privateReplyScope(id:string):string|undefined {
    if(this.waitingPrivate.has(id))return this.waitingPrivate.get(id);
    const original=this.originalEvidence(id);
    if(original?.writer==='parent')return original.scope;
    const saved=this.savedReplyIndex.get(id);
    if(saved && 'scope' in saved)return saved.scope;
    const fact=this.pendingIsolation.get(id)??this.replyEvidence.get(id);
    return fact?.private ? fact.scope : undefined;
  }

  /** Never expose an uncommitted in-memory row or flush it via an unrelated letterbook edit. */
  get savedReplies():LocalReply[] {
    return this.replies.filter(row=>this.savedReplyIndex.get(row.letterId)===row);
  }

  /** One transaction per item: a failed attachment or ACK write cannot poison the rest of a batch. */
  addReply(reply: LocalReply, pending?:PendingReply): boolean {
    const id=reply.letterId;
    if(!reply.body.trim() || this.hasSavedReply(id) || this.hasForgottenReply(id))return false;
    const isolated=pending?.private ? {...reply,scope:pending.scope} : undefined;
    const bucket=isolated?'private-reply':'reply';
    const saved=localTransaction(this.dir,db=>{
      const exists=db.prepare(`SELECT 1 FROM local_records WHERE id=? AND
        (bucket='forgotten-reply' OR bucket IN ('reply','private-reply') AND length(trim(json_extract(json,'$.body')))>0)`).get(id);
      if(exists)return false;
      const put=db.prepare(`INSERT INTO local_records(bucket,id,ordinal,json)
        VALUES(?,?,(SELECT coalesce(min(ordinal),0)-1 FROM local_records WHERE bucket=?),?)
        ON CONFLICT(bucket,id) DO UPDATE SET ordinal=excluded.ordinal,json=excluded.json`);
      const get=db.prepare('SELECT json FROM local_records WHERE bucket=? AND id=?');
      function insert(kind:string,value:unknown){
        const json=JSON.stringify(value);
        put.run(kind,id,kind,json);
        if(get.get(kind,id)?.json!==json)throw Error('回信未完整保存。');
      }
      insert(bucket,isolated??reply);
      if(pending)insert('reply-ack',pending);
      return true;
    });
    if(!saved)return false;
    this.savedReplyIndex.set(id,isolated??reply);
    this.replies=this.replies.filter(row=>row.letterId!==id);
    if(isolated)this.privateReplies.unshift(isolated);
    else this.replies.unshift(reply);
    return true;
  }

  pendingReplyAcks(scope:string,byteLimit:number=10*1024):ReplyAck[] {
    return withDatabase(this.dir,db=>{
      // Rotate a bounded batch without changing durable receipts on a failed request.
      // A stale pair at the head must not starve later saved copies.
      const rows=db.prepare(`SELECT a.rowid AS cursor,a.json FROM local_records a JOIN local_records r ON r.id=a.id
        AND r.bucket=CASE WHEN json_extract(a.json,'$.private') THEN 'private-reply' ELSE 'reply' END
        WHERE a.bucket='reply-ack' AND json_extract(a.json,'$.scope')=? AND json_extract(a.json,'$.letterId')=a.id
        AND json_extract(r.json,'$.letterId')=a.id AND json_extract(r.json,'$.receivedAt')>0
        AND length(trim(json_extract(r.json,'$.body')))>0
        AND (r.bucket='reply' OR json_extract(r.json,'$.scope')=json_extract(a.json,'$.scope'))
        AND NOT EXISTS(SELECT 1 FROM local_records f WHERE f.bucket='forgotten-reply' AND f.id=a.id)
        ORDER BY a.rowid<=?,a.rowid LIMIT 100`).all(scope,this.ackCursor);
      const acks:ReplyAck[]=[];
      let bytes=0;
      for(const row of rows){
        const {letterId,replyId}=JSON.parse(String(row.json)) as PendingReply;
        if(!this.hasSavedReply(letterId) || !validReplyId(replyId) || !validReplyId(letterId)){
          this.ackCursor=Number(row.cursor);
          continue;
        }
        // Share the 16 KiB request budget with the note and system-mail receipts.
        bytes+=Buffer.byteLength(JSON.stringify({letterId,replyId}))+1;
        if(bytes>byteLimit)break;
        acks.push({letterId,replyId});
        this.ackCursor=Number(row.cursor);
      }
      return acks;
    });
  }

  knownReply(id:string,scope?:string):ReplyEvidence|undefined {
    const fact=this.pendingIsolation.get(id)??this.replyEvidence.get(id);
    return fact && fact.scope===scope ? fact : undefined;
  }

  /** Only exact, positive household receipts retire pending work. A missing list entry proves nothing. */
  reconcileReplies(scope:string,states:Map<string,ReplyLandingState>,submitted:ReplyAck[],linkedIds:ReadonlySet<string>):void {
    const confirmed=submitted.filter(({letterId,replyId})=>{
      const state=states.get(letterId);
      return state?.landed && state.replyId===replyId;
    });
    const changed=new Map(this.pendingIsolation);
    for(const [letterId,state] of states){
      const saved=this.savedReplyIndex.get(letterId);
      // An older copy can predate an explicit privacy flag. Keep the copy, never infer a receipt.
      if(!saved && !linkedIds.has(letterId))continue;
      if(saved && (!state.private || 'scope' in saved))continue;
      const owner=this.privateReplyScope(letterId);
      if(owner && owner!==scope)continue;
      const old=this.knownReply(letterId,scope);
      if(old?.replyId && state.replyId && old.replyId!==state.replyId)continue;
      const fact:ReplyEvidence={letterId,scope,replyId:state.replyId??old?.replyId,
        ...(state.private || old?.private ? {private:true} : {}),
        ...(state.landed || old?.landed ? {landed:true} : {}),
        ...(state.available===false || old?.lost ? {lost:true} : {})};
      if(!old || old.replyId!==fact.replyId || old.private!==fact.private || old.landed!==fact.landed || old.lost!==fact.lost){
        changed.set(letterId,fact);
        if(fact.private)this.pendingIsolation.set(letterId,fact);
      }
    }
    if(!confirmed.length && !changed.size)return;
    localTransaction(this.dir,db=>{
      const remove=db.prepare(`DELETE FROM local_records WHERE bucket='reply-ack' AND id=?
        AND json_extract(json,'$.scope')=? AND json_extract(json,'$.replyId')=?`);
      for(const ack of confirmed)remove.run(ack.letterId,scope,ack.replyId);
      const save=db.prepare(`INSERT INTO local_records VALUES ('reply-state',?,0,?)
        ON CONFLICT(bucket,id) DO UPDATE SET json=excluded.json`);
      for(const fact of changed.values())save.run(fact.letterId,JSON.stringify(fact));
    });
    for(const [id,fact] of changed)this.replyEvidence.set(id,fact);
    this.pendingIsolation.clear();
  }

  addSent(letter: SentLetter): void {
    if (this.sent.some((item) => item.letterId === letter.letterId)) return;
    this.sent.unshift(letter);
    this.saveLetterbook();
  }

  private putOriginal(db:DatabaseSync,row:SavedOriginal):void {
    db.prepare(`INSERT INTO local_records VALUES ('original',?,0,?)
      ON CONFLICT(bucket,id) DO UPDATE SET json=excluded.json`).run(row.letterId,JSON.stringify(row));
  }

  saveOriginal(row:SavedOriginal):void {
    this.saveOriginals([row]);
  }

  /** Classification may precede persistence. Submission always reads the committed originals. */
  originalEvidence(id:string):SavedOriginal|undefined {
    return this.deferredOriginals.get(id)??this.originals.get(id);
  }

  /** Keep an interrupted batch separate from submission intents and retry on ordinary sync. */
  reconcileOriginals(scope:string,updates:SavedOriginal[]=[]):void {
    for(const row of updates)this.deferredOriginals.set(row.letterId,row);
    const rows=[...this.deferredOriginals.values()].filter(row=>row.scope===scope);
    if(rows.length)this.saveOriginals(rows);
  }

  private saveOriginals(rows:SavedOriginal[]):void {
    const present=new Set(this.sent.map(s=>s.letterId));
    if(rows.some(row=>!present.has(row.letterId)))throw Error('本机没有对应原件。');
    localTransaction(this.dir,db=>{for(const row of rows)this.putOriginal(db,row);});
    for(const row of rows){
      this.originals.set(row.letterId,row);
      this.deferredOriginals.delete(row.letterId);
    }
  }

  /** The pending marker survives any failed local commit. Sync only looks up its successor. */
  commitRepost(old:SavedOriginal,next:SentLetter,proof?:SavedOriginal['proof']):void {
    const closed={...old,attempt:undefined,reposted:true as const};
    const successor:SavedOriginal={letterId:next.letterId,scope:old.scope,writer:old.writer,recast:true,proof,
      ...(old.attempt?{signedRoot:proof?.root??old.signedRoot??next.letterId}:{})};
    const present=this.sent.some(row=>row.letterId===next.letterId);
    const sent=present?this.sent:[next,...this.sent];
    localTransaction(this.dir,db=>{
      this.putOriginal(db,closed);
      if(!present){
        this.putOriginal(db,successor);
        writeDocumentTo(db,'bottle-letterbook.json',{sent,held:this.held,received:this.received,replies:this.savedReplies});
      }
    });
    this.sent=sent;
    this.originals.set(old.letterId,closed);
    if(!present)this.originals.set(next.letterId,successor);
  }

  setDeliveryPending(draft: LocalDraft, pending: boolean,intent?:ThrowIntent,replyKey?:string): void {
    const current = this.deliveryDraft(draft), previous = current.deliveryPending, previousOriginal = draft.deliveryPending;
    const beforeIntent=current.throwIntent,beforeReplyKey=current.replyKey;
    if(intent)current.throwIntent=draft.throwIntent=intent;
    else if(!pending){delete current.throwIntent;delete draft.throwIntent;}
    if(replyKey)current.replyKey=draft.replyKey=replyKey;
    else if(!pending){delete current.replyKey;delete draft.replyKey;}
    if (pending) {current.deliveryPending = true; draft.deliveryPending = true;}
    else {delete current.deliveryPending; delete draft.deliveryPending;}
    try {
      if(current.parent)this.setParentDraft(current);
      else writeLocalDocument(this.draftFile, {draft:this.draft, letterDraft:this.letterDraft});
      lastWriteError = null;
    } catch (error) {
      if(beforeIntent)current.throwIntent=draft.throwIntent=beforeIntent;
      else {delete current.throwIntent;delete draft.throwIntent;}
      if(beforeReplyKey)current.replyKey=draft.replyKey=beforeReplyKey;
      else {delete current.replyKey;delete draft.replyKey;}
      if (previous) current.deliveryPending = previous; else delete current.deliveryPending;
      if (previousOriginal) draft.deliveryPending = previousOriginal; else delete draft.deliveryPending;
      lastWriteError = error instanceof Error ? error.message : String(error);
      throw error;
    }
  }

  /** Persist the remote receipt before atomically archiving the text and clearing its draft. */
  commitDelivery(draft: LocalDraft, receipt: DeliveryReceipt): void {
    if (!receipt.letterId || !Number.isFinite(receipt.at) || receipt.at < 0 ||
        draft.kind === 'reply' && receipt.letterId !== draft.letterId) throw Error('寄送回执不完整，原稿已保留。');
    const current = this.deliveryDraft(draft);
    if(draft.parent && (current!==this.parentDraft || receipt.original?.writer!=='parent'))throw Error('亲笔稿已变化。');
    current.deliveryReceipt = { ...receipt };
    draft.deliveryReceipt = { ...receipt };
    try {
      // This small durable receipt also prevents another send if the larger history write fails.
      if(current.parent)this.setParentDraft(current);
      else writeLocalDocument(this.draftFile, { draft:this.draft, letterDraft:this.letterDraft });
      let sent = this.sent, received = this.received, held = this.held;
      if (draft.kind === 'letter') {
        if (!sent.some(row => row.letterId === receipt.letterId)) sent = [{
          letterId:receipt.letterId, body:draft.body, at:receipt.at,
          ...(draft.topic ? {topic:draft.topic} : {}), ...(draft.stationery ? {stationery:draft.stationery} : {}),
        }, ...sent];
      } else {
        const original = this.receivedOriginal(receipt.letterId);
        const record: ReceivedLetter = {...original, outcome:'replied', myReply:draft.body};
        if (draft.stationery) record.myReplyStationery = draft.stationery;
        else delete record.myReplyStationery;
        received = this.replaceReceived(record);
        if (held?.letterId === receipt.letterId) held = null;
      }
      const original=draft.kind==='letter'?receipt.original:undefined;
      this.commitCorrespondence({sent, received, held,
        draft:this.draft === current ? null : this.draft,
        letterDraft:this.letterDraft === current ? null : this.letterDraft},
        (original || current.parent)?db=>{
          if(original)this.putOriginal(db,original);
          if(current.parent)writeDocumentTo(db,'parentDraft',null);
        }:undefined);
      if(current.parent)this.parentDraft=null;
      if(original)this.originals.set(original.letterId,original);
    } catch (error) {
      lastWriteError = error instanceof Error ? error.message : String(error);
      throw error;
    }
  }

  /** A late response may resolve the same durable submission after a restart, never a replacement. */
  pendingLetter(draft:LocalDraft):LocalDraft|undefined {
    const current=draft.parent?this.parentDraft:this.letterDraft;
    if(!current?.deliveryPending || current.deliveryReceipt || current!==this.deliveryDraft(draft))return;
    if(current!==draft && (!isDeepStrictEqual(current.throwIntent,draft.throwIntent) ||
        !isDeepStrictEqual(current.source,draft.source) ||
        !isDeepStrictEqual(current.stationery,storedStationery(draft.stationery))))return;
    return current;
  }

  private deliveryDraft(draft: LocalDraft): LocalDraft {
    const slot = draft.parent ? this.parentDraft : draft.kind === 'letter' ? this.letterDraft : this.draft;
    return slot && slot.draftId === draft.draftId && slot.revision === draft.revision &&
      slot.kind === draft.kind && slot.letterId === draft.letterId && slot.body === draft.body && slot.topic === draft.topic
      ? slot : draft;
  }

  /** Commit the original, unsent expression and slot changes together, before changing live state. */
  finishHolding({id:letterId,outcome,discard,notAccepted}:HoldingSettlement):void {
    const draft=this.draft?.letterId===letterId ? this.draft : null;
    const discarded=discard && draft?.draftId===discard.draftId && draft.revision===discard.revision;
    if(draft?.deliveryReceipt || draft?.deliveryPending && !notAccepted)
      throw Error('寄送结果尚未核对。');
    const held=this.held?.letterId===letterId ? this.held : null;
    const original=held?.body || draft ? this.receivedOriginal(letterId)
      : this.received.find(row=>row.letterId===letterId);
    let nextDraft=discarded ? null : this.draft;
    const record=original && {...original,outcome};
    if(draft && record && !discarded){
      const saved=[...(record.unsentReplies??[])];
      if(!saved.some(row=>row.draftId===draft.draftId))saved.push({
        draftId:draft.draftId,body:draft.body,at:draft.at,...(draft.stationery?{stationery:draft.stationery}:{}),
      });
      record.unsentReplies=saved;
      // A definitive loss may arrive via sync before the initial reservation is retried.
      nextDraft=draft.autoSendKey && !draft.autoSendAt ? null
        : this.versionDraft({...draft,sendPolicy:'manual',sendFailure:'expired'},draft);
      if(nextDraft){delete nextDraft.deliveryPending;delete nextDraft.replyKey;}
    }
    this.commitCorrespondence({sent:this.sent,
      received:record ? this.replaceReceived(record) : this.received,
      held:held ? null : this.held, draft:nextDraft,letterDraft:this.letterDraft});
  }

  private receivedOriginal(letterId: string): ReceivedLetter {
    const original = this.received.find(row => row.letterId === letterId);
    const held = this.held;
    // Older clients could save an empty history row before the original was downloaded.
    if (original && (original.body || held?.letterId !== letterId || !held.body)) return original;
    if (!held || held.letterId !== letterId) throw Error('原信记录无法保存，回信稿已保留。');
    const {caughtAt,windowUntil,readAt,caughtBy,catchSource,dead,offshore,protectedUntil,...letter} = held;
    return {...original,...letter, at:original?.at??caughtAt, outcome:'caught'};
  }

  private replaceReceived(record: ReceivedLetter): ReceivedLetter[] {
    return this.received.some(row => row.letterId === record.letterId)
      ? this.received.map(row => row.letterId === record.letterId ? record : row) : [record, ...this.received];
  }

  hasForgottenReply(letterId: string): boolean {
    return this.forgottenReplies.has(letterId);
  }

  private commitCorrespondence(
    next: Pick<LocalStore,'sent'|'received'|'held'|'draft'|'letterDraft'> & { replies?: LocalReply[] },
    onDb?: (db: DatabaseSync) => void,
    forget?:{letterId?:string;receive?:boolean;reset?:boolean;keep?:ReadonlySet<string>},
  ): void {
    const replies = next.replies ?? this.savedReplies;
    const keptReplyIds = next.replies && new Set(replies.map(reply => reply.letterId));
    const removedReplies = keptReplyIds ? this.savedReplies.filter(reply => !keptReplyIds.has(reply.letterId)) : [];
    const removing=(id:string)=>!forget?.keep?.has(id) && (!forget?.letterId || forget.letterId===id);
    if(forget)removedReplies.push(...this.privateReplies.filter(row=>removing(row.letterId)));
    const ignore=new Set(removedReplies.map(r=>r.letterId));
    const retain=forget?.receive && forget.letterId ? this.privateReplyScope(forget.letterId):undefined;
    if(forget && !forget.receive){
      for(const id of [...this.sent.map(row=>row.letterId),...this.waitingPrivate.keys(),...this.replyEvidence.keys()])
        if(removing(id))ignore.add(id);
    }
    try {
      localTransaction(this.dir, db => {
        if (ignore.size) {
          // The sea repeats replies on sync. Remember intentional deletions without storing the content.
          const remember = db.prepare("INSERT OR IGNORE INTO local_records VALUES ('forgotten-reply', ?, 0, ?)");
          for (const letterId of ignore) remember.run(letterId, JSON.stringify({ letterId }));
        }
        if(forget)db.prepare(`DELETE FROM local_records WHERE bucket IN ('reply-ack','reply-state','private-reply','original','private-link')
          AND (? IS NULL OR id=?) AND id NOT IN (SELECT value FROM json_each(?))`)
          .run(forget.letterId??null,forget.letterId??null,JSON.stringify([...(forget.keep??[])]));
        if(retain && forget?.letterId)db.prepare("INSERT INTO local_records VALUES ('private-link',?,0,?)")
          .run(forget.letterId,JSON.stringify({letterId:forget.letterId,scope:retain}));
        if(forget?.reset){
          db.exec("DELETE FROM local_records WHERE bucket='forgotten-reply'");
          for(const key of ['parentDraft','privateDevices','tideReminder'])writeDocumentTo(db,key,null);
        }
        writeDocumentTo(db, 'bottle-letterbook.json', {held:next.held, replies, sent:next.sent, received:next.received});
        writeDocumentTo(db, 'bottle-draft.json', {draft:next.draft, letterDraft:next.letterDraft});
        onDb?.(db);
      });
      Object.assign(this, next);
      for (const letterId of ignore) {
        this.forgottenReplies.add(letterId);
        this.savedReplyIndex.delete(letterId);
      }
      if(forget){
        if(forget.reset){this.forgottenReplies.clear();this.parentDraft=null;}
        for(const bucket of [this.waitingPrivate,this.originals,this.deferredOriginals,this.replyEvidence,this.pendingIsolation])
          for(const id of bucket.keys())if(removing(id))bucket.delete(id);
        if(retain && forget.letterId)this.waitingPrivate.set(forget.letterId,retain);
        this.privateReplies=this.privateReplies.filter(row=>!removing(row.letterId));
      }
      lastWriteError = null;
    } catch (error) {
      lastWriteError = error instanceof Error ? error.message : String(error);
      throw error;
    }
  }

  addReceived(letter: ReceivedLetter): void {
    const existing = this.received.find((item) => item.letterId === letter.letterId);
    if (existing) {
      // 同一封被捞到第二次（上一次放回去了）：更新正文与结局，时间留第一次
      existing.body = letter.body;
      existing.from = letter.from;
      existing.outcome = letter.outcome;
      if (letter.lastCaughtAt) existing.lastCaughtAt = letter.lastCaughtAt;
      if (letter.receivedAt) existing.receivedAt = letter.receivedAt;
      if (letter.seed === true) existing.seed = true;
      if (letter.signature) existing.signature = letter.signature;
      if (letter.topic) existing.topic = letter.topic;
      // 再次捞到时以这一次服务端给的为准：没带装饰就清掉旧的，免得显示另一次的图。
      if (letter.stationery) existing.stationery = letter.stationery; else delete existing.stationery;
      if (letter.stationeryRejected) existing.stationeryRejected = true; else delete existing.stationeryRejected;
      if (letter.seed === true && letter.translations) existing.translations = letter.translations;
    } else {
      this.received.unshift(letter);
    }
    this.saveLetterbook();
  }

  /** Count shared-reading hand-offs or valid reply drafts, never failed reply attempts/page expansion. */
  noteRead(kind: 'received' | 'reply', letterId: string, at = Date.now()): void {
    const rows = kind === 'received' ? this.received : this.savedReplies;
    const record = rows.find(item => item.letterId === letterId);
    if (!record) return;
    record.lastReadAt = at;
    record.readCount = Math.min(Number.MAX_SAFE_INTEGER, readingCount(record.readCount) + 1);
    this.saveLetterbook();
  }

  /** Count delivered shared reading for a private reply without touching ordinary buckets or other scopes. */
  notePrivateReplyRead(scope: string, letterId: string, at = Date.now()): void {
    const index = this.privateReplies.findIndex(item => item.letterId === letterId && item.scope === scope);
    if (index >= 0) {
      const record = this.privateReplies[index]!;
      const updated: PrivateReply = {
        ...record,
        lastReadAt: at,
        readCount: Math.min(Number.MAX_SAFE_INTEGER, readingCount(record.readCount) + 1),
      };
      try {
        localTransaction(this.dir, db => {
          const result = db.prepare("UPDATE local_records SET json=? WHERE bucket='private-reply' AND id=? AND json_extract(json,'$.scope')=?")
            .run(JSON.stringify(updated), letterId, scope);
          if (Number(result.changes) !== 1) throw Error('私人回音未完整保存。');
        });
        this.privateReplies[index] = updated;
        if (this.savedReplyIndex.get(letterId) === record) this.savedReplyIndex.set(letterId, updated);
        lastWriteError = null;
      } catch (error) {
        lastWriteError = error instanceof Error ? error.message : String(error);
        throw error;
      }
      return;
    }
    if (this.privateReplyScope(letterId) === scope) this.noteRead('reply', letterId, at);
  }

  /** 记下我回过的那段正文（只用于「一起读信」的上文）。 */
  setReceivedMyReply(letterId: string, body: string, stationery?: Stationery): void {
    const hit = this.received.find((item) => item.letterId === letterId);
    if (!hit) return;
    hit.myReply = body;
    if (stationery) hit.myReplyStationery = stationery; else delete hit.myReplyStationery;
    this.saveLetterbook();
  }

  retainReply(draft:LocalDraft):void {
    const record=this.received.find(r=>r.letterId===draft.letterId);
    if(!record || !draft.draftId)return;
    record.unsentReplies??=[];
    if(!record.unsentReplies.some(r=>r.draftId===draft.draftId))record.unsentReplies.push({draftId:draft.draftId,body:draft.body,at:draft.at,...(draft.stationery?{stationery:draft.stationery}:{})});
    this.saveLetterbook();
  }

  discardRetainedReply(letterId:string,draftId:string,clearCurrentDraft=false):void {
    const record=this.received.find(r=>r.letterId===letterId);
    if(!record && !clearCurrentDraft)return;
    const nextUnsent=record?.unsentReplies?.filter(r=>r.draftId!==draftId);
    const nextReceived=record?this.received.map(r=>r===record?{...record,unsentReplies:nextUnsent}:r):this.received;
    try {
      localTransaction(this.dir, db => {
        if (clearCurrentDraft) {
          writeDocumentTo(db, 'bottle-draft.json', { draft: null, letterDraft: this.letterDraft });
        }
        if (record) {
          writeDocumentTo(db, 'bottle-letterbook.json', { held: this.held, replies: this.savedReplies, sent: this.sent, received: nextReceived });
          deleteTranslationPartFrom(db, letterId, `unsent:${draftId}`);
        }
      });
      if (record) record.unsentReplies=nextUnsent;
      if (clearCurrentDraft) this.draft = null;
      lastWriteError = null;
    } catch (error) {
      lastWriteError = error instanceof Error ? error.message : String(error);
      throw error;
    }
  }

  setReceivedOutcome(letterId: string, outcome: ReceivedOutcome): void {
    const hit = this.received.find((item) => item.letterId === letterId);
    if (!hit || hit.outcome === outcome) return;
    hit.outcome = outcome;
    this.saveLetterbook();
  }

  private saveLetterbook(): void {
    writeJson(this.bookDocument, {
      held: this.held,
      replies: this.savedReplies,
      sent: this.sent,
      received: this.received,
    });
  }

  /** WebUI 的存储页要一句实时的规模说明；起草/寄出是两个数，一眼看出漏斗卡在哪。 */
  describeStorage(language: Language = 'zh', i18n: BottleI18n = bottleI18n): string {
    const drafts = (this.draft ? 1 : 0) + (this.letterDraft ? 1 : 0);
    const sent=this.sent.filter(row=>{
      const entry=this.originalEvidence(row.letterId);
      return !entry?.recast && entry?.writer!=='bridge' && !this.privateReplyScope(row.letterId);
    }).length;
    // 审核通过率：分母只有客户端有（服务端看不见「起草过几次」）
    const rate = this.draftsMade > 0
      ? i18n.t(language, 'storage.local.rate', { pct: Math.round((sent / this.draftsMade) * 100) })
      : '';
    return i18n.t(language, 'storage.local.stat', {
      draftsMade: this.draftsMade,
      sent,
      rate,
      drafts,
      held: this.held ? 1 : 0,
      received: this.received.length,
      replies: this.savedReplies.length+this.privateReplies.length,
    });
  }

  /** 只清历史，不动正在写的那封与手里那封。 */
  forgetHistory(keep:ReadonlySet<string>=new Set()): string {
    const retained=(row:{letterId:string})=>keep.has(row.letterId);
    const translations=new Set(keep);
    if(this.held)translations.add(this.held.letterId);
    this.commitCorrespondence(
      { sent:this.sent.filter(retained),received:this.received.filter(retained),replies:this.savedReplies.filter(retained),
        held:this.held,draft:this.draft,letterDraft:this.letterDraft },
      db=>db.prepare('DELETE FROM local_translations WHERE letter_id NOT IN (SELECT value FROM json_each(?))').run(JSON.stringify([...translations])),
      {keep},
    );
    this.dropCardFile();
    return '本机保存的信件记录清空了。'+this.backupNotice();
  }

  /** 删掉一条记录；寄出的信连同挂在它下面的回信一起删。 */
  forgetRecord(letterId: string,receive=false): string {
    if(receive && (this.hasSavedReply(letterId) || !this.sent.some(row=>row.letterId===letterId)))throw Error('原信状态已改变。');
    const saved=this.savedReplies;
    const before = this.sent.length + this.received.length + saved.length +
      Number(this.privateReplies.some(row=>row.letterId===letterId));
    const sent = this.sent.filter(item => item.letterId !== letterId);
    const received = this.received.filter(item => item.letterId !== letterId);
    const replies = saved.filter(item => item.letterId !== letterId);
    const after = sent.length + received.length + replies.length;
    // An independently restored paper or star can be the last local link to a private reply.
    const removed=after!==before || !!this.privateReplyScope(letterId);
    if (removed)
      this.commitCorrespondence(
        { sent, received, replies, held: this.held, draft: this.draft, letterDraft: this.letterDraft },
        (db) => deleteTranslationsFrom(db, letterId), {letterId,receive},
      );
    return (removed ? '这一条记录删掉了。' : '这一条已经不在了。')+this.backupNotice();
  }

  clear(language: Language = 'zh', i18n: BottleI18n = bottleI18n): string {
    this.commitCorrespondence(
      { sent: [], received: [], replies: [], held: null, draft: null, letterDraft: null },
      (db) => deleteTranslationsFrom(db), {reset:true},
    );
    this.dropCardFile();
    return i18n.t(language, 'storage.local.cleared') + this.backupNotice(language, i18n);
  }

  private backupNotice(language: Language = 'zh', i18n: BottleI18n = bottleI18n): string {
    return localBackups(this.dir).length ? i18n.t(language, 'storage.local.backupNotice') : '';
  }

  /** 卡片那份 JSON 里也有正文，清记录时不能留着。 */
  private dropCardFile(): void {
    try {
      if (existsSync(this.cardFile)) unlinkSync(this.cardFile);
    } catch {
      // 删不掉下次覆盖也一样
    }
  }
}

/** 读盘时重新校验装饰；不合格的静默丢弃，正文不受影响。 */
function stationeryField(value: unknown): { stationery?: Stationery } {
  const stationery = storedStationery(value);
  return stationery === undefined ? {} : { stationery };
}
function myReplyStationeryField(value: unknown): { myReplyStationery?: Stationery } {
  const stationery = storedStationery(value);
  return stationery === undefined ? {} : { myReplyStationery: stationery };
}
function rejectedField(value: unknown): { stationeryRejected?: true } {
  if (value === true) return { stationeryRejected: true };
  return {};
}

export function sanitizeSeedTranslations(value: unknown): Readonly<Record<string, SeedTranslation>> | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined;
  const out: Record<string, SeedTranslation> = {};
  for (const [lang, raw] of Object.entries(value as Record<string, unknown>)) {
    if (!/^[a-z]{2,3}(?:-[A-Za-z0-9]{2,8})?$/.test(lang)) continue;
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) continue;
    const entry = raw as Record<string, unknown>;
    if (typeof entry.body !== 'string' || !entry.body.trim()) continue;
    const item: SeedTranslation = { body: entry.body };
    if (typeof entry.signature === 'string' && entry.signature.trim()) item.signature = entry.signature;
    if (typeof entry.topic === 'string' && entry.topic.trim()) item.topic = entry.topic;
    out[lang] = item;
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

function translationsField(value: unknown): { translations?: Readonly<Record<string, SeedTranslation>> } {
  const translations = sanitizeSeedTranslations(value);
  return translations ? { translations } : {};
}

function normalizeOutcome(value: unknown): ReceivedOutcome {
  if (value === 'caught' || value === 'replied' || value === 'dismissed' || value === 'returned' || value === 'sank' || value === 'expired' || value === 'kept') {
    return value;
  }
  // 不认识的 outcome（老存档、以后新增的）按「扔回海里」处理：
  // 它至少是「不再等回信」的语义，比默认成「还没回」安全。
  return 'dismissed';
}
