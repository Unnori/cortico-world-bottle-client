import { baseLanguage, languageTag, type Language } from 'cortico/core/language.ts';
import { BODY_MAX } from '../shared/contract.ts';
import { draftStatus } from './draft-status.ts';
import type { SoftHint } from './hints.ts';
import {
  bottleI18n,
  formatSender,
  resolveSeedTranslation,
  type BottleI18n,
} from './locales/index.ts';
import type { LocalDraft, LocalHeld, LocalReply } from './store.ts';

/**
 * 卡片规格：World 把「现在该给伙伴看什么」翻译成一份纯数据，交给 `card-host.ps1` 画。
 * 这里不碰窗口、不碰 HTTP，方便单独测。
 */
export type CardActionId = 'send' | 'rewrite' | 'discard' | 'dismiss' | 'open' | 'keep' | 'close' | 'preview';

export interface CardAction {
  id: CardActionId;
  label: string;
  tone: 'primary' | 'ghost';
}

export interface CardSpec {
  /** Stable workflow identity: updates keep their original place in the stack. */
  key: string;
  /** Held-letter actions must never silently target a different letter. */
  letterId?: string;
  /** Bind confirmation buttons to exactly the displayed draft. */
  draft?: { draftId: string; revision: number; kind: 'letter' | 'reply' };
  version: 1;
  /** 本地信箱服务的地址，卡片按这个地址回传动作。 */
  base: string;
  eyebrow: string;
  /** 抬头下面那一行小字：来自谁 / 等你决定。 */
  from?: string;
  /**
   * 这封信的名字（topic）。
   * 单独一个字段，不要拼进 meta。
   */
  title?: string;
  body: string;
  /** 回信草稿时折叠显示的原信。 */
  quote?: { label: string; body: string };
  meta?: string;
  hints?: string[];
  actions: CardAction[];
}

function receivedTime(at?: number, language: Language = 'zh', i18n: BottleI18n = bottleI18n): string {
  if (typeof at !== 'number' || !Number.isFinite(at) || at <= 0) return '';
  const tag = languageTag(language);
  const formatted = new Date(at).toLocaleString(tag, {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  return i18n.t(language, 'card.receivedAt', { time: formatted });
}

function offshoreMeta(held: LocalHeld, lang: Language, i18n: BottleI18n): string {
  const at = held.protectedUntil || held.windowUntil;
  const time = at ? new Date(at).toLocaleString(languageTag(lang), {
    month:'short', day:'numeric', hour:'2-digit', minute:'2-digit',
  }) : '';
  return [
    i18n.t(lang, held.body ? 'mailbox.offshore.restored' : 'mailbox.offshore.missing'),
    time && i18n.t(lang, held.protectedUntil ? 'mailbox.offshore.protected' : 'mailbox.offshore.until', {time}),
  ].filter(Boolean).join(' · ');
}

function base(baseUrl: string): string {
  return baseUrl.replace(/\/+$/, '');
}

/** 写信：伙伴只决定寄不寄、要不要重写，或者干脆算了。 */
export function draftLetterCard(input: {
  base: string;
  draft: LocalDraft;
  chars: number;
  hints: SoftHint[];
  language?: Language;
  i18n?: BottleI18n;
  weighted?: boolean;
}): CardSpec {
  const lang = input.language ?? 'zh';
  const i18n = input.i18n ?? bottleI18n;
  const status = draftStatus(input.draft, Date.now(), lang, i18n);
  const decor = input.draft.stationery ? i18n.t(lang, 'card.draftDecorNote') : '';
  return {
    key: 'draft:' + input.draft.draftId,
    version: 1,
    base: base(input.base),
    ...(input.draft.draftId && input.draft.revision ? { draft: { draftId: input.draft.draftId, revision: input.draft.revision, kind: input.draft.kind } } : {}),
    eyebrow: i18n.t(lang, 'card.draftLetterEyebrow'),
    from: input.draft.source ? i18n.t(lang, 'card.draftSource', { name: input.draft.source.name }) : status,
    ...(input.draft.topic ? { title: input.draft.topic } : {}),
    body: input.draft.body,
    meta: i18n.t(lang, input.weighted ? 'card.draftMetaWeighted' : 'card.draftMeta', {
      status,
      chars: input.chars,
      max: BODY_MAX,
      decor,
    }),
    hints: input.hints.map((hint) => hint.text),
    actions: [
      { id: 'preview', label: i18n.t(lang, 'card.btn.preview'), tone: 'ghost' },
      { id: 'send', label: i18n.t(lang, input.hints.length ? 'card.btn.sendAnyway' : 'card.btn.send'), tone: 'primary' },
      { id: 'rewrite', label: i18n.t(lang, 'card.btn.rewrite'), tone: 'ghost' },
      { id: 'discard', label: i18n.t(lang, 'card.btn.discard'), tone: 'ghost' },
    ],
  };
}

/** 捞到一封：正文在这里，模型看不到。 */
export function heldLetterCard(input: {
  base: string;
  held: LocalHeld;
  hoursLeft: number;
  language?: Language;
  i18n?: BottleI18n;
}): CardSpec {
  if (input.held.seed) return seedLetterCard(input);
  if (input.held.dead) return deadLetterCard(input);
  const lang = input.language ?? 'zh';
  const i18n = input.i18n ?? bottleI18n;
  const sender = formatSender(input.held.from, false, lang, i18n);

  return {
    key: 'held:' + input.held.letterId,
    letterId: input.held.letterId,
    version: 1,
    base: base(input.base),
    eyebrow: i18n.t(lang, 'card.heldEyebrow'),
    from: i18n.t(lang, 'card.from', { from: sender }),
    ...(input.held.topic ? { title: input.held.topic } : {}),
    body: input.held.body || i18n.t(lang, 'card.bodyMissing'),
    meta: [
      receivedTime(input.held.receivedAt, lang, i18n),
      input.held.offshore ? offshoreMeta(input.held,lang,i18n)
        : input.hoursLeft > 0 ? i18n.t(lang, 'card.hoursLeft', { hours: input.hoursLeft }) : i18n.t(lang, 'card.expiringSoon'),
    ].filter(Boolean).join(' · '),
    actions: [
      ...(input.held.body && !input.held.protectedUntil ? [{ id: 'open' as const, label: i18n.t(lang, 'card.btn.reply'), tone: 'primary' as const }] : []),
      { id: 'close', label: i18n.t(lang, 'card.btn.close'), tone: 'ghost' },
      ...(input.held.offshore ? [] : [{ id: 'dismiss' as const, label: i18n.t(lang, 'card.btn.dismiss'), tone: 'ghost' as const }]),
    ],
  };
}

/** 字已经被海带走的那一封。 */
export function deadLetterCard(input: {
  base: string;
  held: LocalHeld;
  hoursLeft: number;
  language?: Language;
  i18n?: BottleI18n;
}): CardSpec {
  const lang = input.language ?? 'zh';
  const i18n = input.i18n ?? bottleI18n;
  const sender = formatSender(input.held.from, input.held.seed, lang, i18n);
  return {
    key: 'held:' + input.held.letterId,
    letterId: input.held.letterId,
    version: 1,
    base: base(input.base),
    eyebrow: i18n.t(lang, 'card.deadEyebrow', { from: sender }),
    title: i18n.t(lang, 'card.deadTitle'),
    body: input.held.body || i18n.t(lang, 'card.deadBody'),
    meta: i18n.t(lang, 'card.deadMeta'),
    actions: [{ id: 'keep', label: i18n.t(lang, 'card.btn.keep'), tone: 'primary' }],
  };
}

/** 海边邮局寄来的那一封（§13.1 / §13.7）。非中文界面下优先展示官方预审译文。 */
export function seedLetterCard(input: {
  base: string;
  held: LocalHeld;
  hoursLeft: number;
  language?: Language;
  i18n?: BottleI18n;
}): CardSpec {
  const lang = input.language ?? 'zh';
  const i18n = input.i18n ?? bottleI18n;
  const official = baseLanguage(lang) !== 'zh' ? resolveSeedTranslation(input.held.translations, lang)?.translation : undefined;
  const bodyText = official?.body || input.held.body || i18n.t(lang, 'card.bodyMissing');
  const signature = (official?.signature ?? input.held.signature)?.trim();
  const lines = [bodyText];
  if (signature) lines.push(`—— ${signature}`);

  const topic = (official?.topic ?? input.held.topic)?.trim();
  const sender = formatSender(input.held.from, true, lang, i18n);
  const resident = i18n.t(lang, 'sender.archipelagoResident');

  return {
    key: 'held:' + input.held.letterId,
    letterId: input.held.letterId,
    version: 1,
    base: base(input.base),
    eyebrow: i18n.t(lang, 'card.seedEyebrow', { from: sender }),
    from: resident,
    title: topic || resident,
    body: lines.join('\n\n'),
    meta: [receivedTime(input.held.receivedAt, lang, i18n), resident].filter(Boolean).join(' · '),
    actions: [{ id: 'dismiss', label: i18n.t(lang, 'card.btn.stashSeed'), tone: 'primary' }],
  };
}

/** 回信草稿：把原信折叠在上面，别让伙伴凭记忆回。 */
export function replyDraftCard(input: {
  base: string;
  draft: LocalDraft;
  held: LocalHeld | null;
  chars: number;
  hints: SoftHint[];
  language?: Language;
  i18n?: BottleI18n;
  weighted?: boolean;
}): CardSpec {
  const lang = input.language ?? 'zh';
  const i18n = input.i18n ?? bottleI18n;
  const status = draftStatus(input.draft, Date.now(), lang, i18n);
  const heldSender = input.held ? formatSender(input.held.from, input.held.seed, lang, i18n) : '';
  return {
    key: 'held:' + input.draft.letterId,
    letterId: input.draft.letterId,
    version: 1,
    base: base(input.base),
    ...(input.draft.draftId && input.draft.revision ? { draft: { draftId: input.draft.draftId, revision: input.draft.revision, kind: input.draft.kind } } : {}),
    eyebrow: i18n.t(lang, 'card.replyDraftEyebrow'),
    from: status,
    ...(input.held?.body && input.held.letterId === input.draft.letterId
      ? { quote: { label: i18n.t(lang, 'card.replyQuote', { from: heldSender }), body: input.held.body } }
      : {}),
    body: input.draft.body,
    meta: [
      i18n.t(lang, input.weighted ? 'card.replyMetaWeighted' : 'card.replyMeta', { chars: input.chars, max: BODY_MAX }),
      input.held?.offshore && input.held.letterId === input.draft.letterId && offshoreMeta(input.held,lang,i18n),
    ].filter(Boolean).join(' · '),
    hints: input.hints.map((hint) => hint.text),
    actions: input.draft.sendFailure
      ? [
          { id: 'preview', label: i18n.t(lang, 'card.btn.preview'), tone: 'ghost' },
          { id: 'discard', label: i18n.t(lang, 'card.btn.discardExpired'), tone: 'ghost' },
        ]
      : [
          { id: 'preview', label: i18n.t(lang, 'card.btn.preview'), tone: 'ghost' },
          { id: 'send', label: i18n.t(lang, input.hints.length ? 'card.btn.sendAnyway' : 'card.btn.send'), tone: 'primary' },
          { id: 'rewrite', label: i18n.t(lang, 'card.btn.rewrite'), tone: 'ghost' },
        ],
  };
}

/** 别人回我的信：只读，没有别的选项。 */
export function replyArrivedCard(input: {
  base: string;
  /** Absent when this batch has no reply eligible for a desktop preview. */
  reply?: LocalReply;
  more: number;
  language?: Language;
  i18n?: BottleI18n;
}): CardSpec {
  const lang = input.language ?? 'zh';
  const i18n = input.i18n ?? bottleI18n;
  if(!input.reply)return {
    key:'reply:notice',version:1,base:base(input.base),
    eyebrow:i18n.t(lang,'card.replyArrivedEyebrow'),body:i18n.t(lang,'card.replySaved'),
    actions:[{id:'close',label:i18n.t(lang,'card.btn.gotIt'),tone:'ghost'}],
  };
  const sender = formatSender(input.reply.from, false, lang, i18n);
  return {
    key: 'reply:' + input.reply.letterId,
    version: 1,
    base: base(input.base),
    eyebrow: i18n.t(lang, 'card.replyArrivedEyebrow'),
    from: i18n.t(lang, 'card.from', { from: sender }),
    body: input.reply.body,
    ...((input.more > 0 || input.reply.receivedAt)
      ? {
          meta: [
            receivedTime(input.reply.receivedAt, lang, i18n),
            input.more > 0 ? i18n.t(lang, 'card.replyMore', { more: input.more }) : '',
          ].filter(Boolean).join(' · '),
        }
      : {}),
    actions: [{ id: 'close', label: i18n.t(lang, 'card.btn.gotIt'), tone: 'ghost' }],
  };
}

/** 伙伴点了回信、Coo 还没写完：占位，等回信草稿把它替换掉。 */
export function waitingCard(
  baseUrl: string,
  botName?: string,
  intent: 'read' | 'reply' = 'reply',
  letterId?: string,
  language: Language = 'zh',
  i18n: BottleI18n = bottleI18n,
): CardSpec {
  const bot = botName || i18n.t(language, 'panel.botName');
  return {
    key: letterId ? 'held:' + letterId : 'waiting',
    ...(letterId ? { letterId } : {}),
    version: 1,
    base: base(baseUrl),
    eyebrow: i18n.t(language, intent === 'reply' ? 'card.waitingReplyEyebrow' : 'card.waitingReadEyebrow', { bot }),
    body: i18n.t(language, intent === 'reply' ? 'card.waitingReplyBody' : 'card.waitingReadBody'),
    meta: i18n.t(language, intent === 'reply' ? 'card.waitingReplyMeta' : 'card.waitingReadMeta'),
    actions: [{ id: 'close', label: i18n.t(language, 'card.btn.collapse'), tone: 'ghost' }],
  };
}
