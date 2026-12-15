import type { PushOptions, TriggerMode } from 'cortico/core/types.ts';

/** Shared by the actual push calls and the human-facing event catalog. */
export const BOTTLE_EVENTS = {
  'bottle.request': {
    trigger: 'flush',
    description: {
      zh: '人或控制端请求起草新信或重写指定草稿，立即投递；只起草或改稿，不代表确认寄出。',
      en: 'Partner or controller requests drafting a new letter or rewriting a draft; delivered immediately without confirming send.',
    },
  },
  'bottle.wake': {
    trigger: 'flush',
    description: {
      zh: '人主动点击的写信与打捞邀请，按原有资格与暂停规则立即投递。',
      en: 'Manual write or catch invitation triggered by the partner; delivered immediately under eligibility and pause rules.',
    },
  },
  'bottle.scheduled_invitation': {
    trigger: 'piggyback',
    description: {
      zh: '定时写信与打捞邀请只随其他对话或事件投递，不独立唤醒；投递前重验额度、草稿、间隔、次数与暂停状态。',
      en: 'Scheduled write or catch invitation piggybacks on other events without waking alone; re-checks quota, drafts, interval, daily cap, and pauses before delivery.',
    },
  },
  'bottle.reminder': {
    trigger: 'piggyback',
    description: {
      zh: '待办提醒只随其他事件投递；实际送达后才计数并开始下次间隔，不独立唤醒。',
      en: 'Pending-mailbox reminder piggybacks on other events without waking alone; counts and starts the next interval only after delivery.',
    },
  },
  'bottle.reading': {
    trigger: 'flush',
    description: {
      zh: '人或控制端请求共读或起草回信，立即按对应意图单次递上原文。',
      en: 'Partner or controller requests shared reading or reply drafting; delivers the letter once with matching single-turn intent.',
    },
  },
  'bottle.peruse': {
    trigger: 'flush',
    description: {
      zh: '人或控制端请求一起看归档往来，立即递上；只聊感想，不起草回信。',
      en: 'Partner or controller requests reading archived correspondence together; delivered immediately for discussion only without drafting.',
    },
  },
  'bottle.translate_request': {
    trigger: 'flush',
    description: {
      zh: '伙伴在信箱请求桌宠将外部来信翻译为目标语言，立即单次递上原文；仅提交译文或聊感想，本轮禁止写信或寄出。',
      en: 'Partner asks the companion to translate an external letter into the target language; delivered once with anti-injection rules and no drafting/sending allowed.',
    },
  },
  'bottle.note_request': {
    trigger: 'flush',
    description: {
      zh: '人邀请桌宠起草或重写四十字小纸条，立即投递；人只确认寄出或放弃。',
      en: 'Partner invites drafting or rewriting a 40-character short note; delivered immediately while sending stays partner-confirmed.',
    },
  },
  'bottle.note_reading': {
    trigger: 'flush',
    description: {
      zh: '人点击一起看小纸条，立即递上纸条与原往来，只读和聊感想。',
      en: 'Partner opens a short note for shared reading; delivers the note and original correspondence for reading only.',
    },
  },
  'bottle.headless_reading': {
    trigger: 'flush',
    description: {
      zh: '仅无头模式：桌宠自行捞信后立即自主阅读并分享感想，正文转述按设置，默认仅在伙伴询问时进行；可起草手动回信，本轮禁寄。',
      en: 'Headless mode only: delivers a bot-caught letter immediately for autonomous reading and thoughts; text relay follows settings and sending is forbidden in this turn.',
    },
  },
  'bottle.mail': {
    trigger: 'debounce',
    description: {
      zh: '新回信到达，按宿主的安静间隔合并通知；默认仅数量与相对时间；无头开启则投递正文供自主阅读，仅分享感想，正文转述按设置，默认询问时才转述。',
      en: 'New replies arrived; debounced by host quiet interval with counts and relative time by default, or full text for read-only thoughts when headless mode is enabled.',
    },
  },
  'bottle.note_arrived': {
    trigger: 'debounce',
    description: {
      zh: '收到小纸条，合并投递纸条正文；无头下主动分享感想，伙伴正文转述按设置，默认询问时才转述正文，不附原往来、不授权起草。',
      en: 'Incoming short note arrived; debounced delivery of note text only, without original correspondence or drafting authorization.',
    },
  },
  'bottle.status': {
    trigger: 'piggyback',
    description: {
      zh: '寄出、归还/沉底/收好、首次被捡起与海啸等被动状态更新，随下一批事件带入，不单独唤醒；不含正文、他人身份或运维原因。',
      en: 'Passive status updates (sent, dismissed/sank/kept, first pickup, sea tsunami) piggybacking on the next batch without waking alone; omits bodies, identities, and operator reasons.',
    },
  },
  'bottle.post': {
    trigger: 'piggyback',
    description: {
      zh: '海边邮局系统邮件已放进信箱，随下一批事件告知；默认不递正文；无头下自主阅读并分享感想，正文转述按设置，默认询问时才转述，不能回信。',
      en: 'Seaside post system mail arrived; piggybacks metadata by default or read-only text in headless mode, and cannot be replied to.',
    },
  },
  'bottle.star_memory': {
    trigger: 'piggyback',
    description: {
      zh: '人允许记住的星标往来随下一批事件递入；投递前重验授权，撤回后不递正文。',
      en: 'Delivers partner-authorized starred correspondence on the next batch; re-verifies consent before delivery and drops revoked items.',
    },
  },
} as const satisfies Record<string, { trigger: TriggerMode; description: { zh: string; en: string } }>;

export type BottleEventType = keyof typeof BOTTLE_EVENTS;
export function bottleEventOptions(type: BottleEventType): Pick<PushOptions, 'trigger'> {
  return { trigger: BOTTLE_EVENTS[type].trigger };
}
