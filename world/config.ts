import type { Language } from 'cortico/core/language.ts';
import type { ConfigGroup, ConfigProperty } from 'cortico/core/types.ts';
import { bottleI18n, type BottleI18n } from './locales/index.ts';
import { DEFAULT_SOUND_PACK, soundPackChoice, type SoundConfig } from './sound.ts';
import { WAKE_POLICIES } from './wake-policy.ts';

/**
 * `config.json` 的 `worlds.bottle` 段。
 *
 * 这里**不放 token**：凭据走 `ctx.storeSecret('BOTTLE_TOKEN', …)`，落部署 `.env`。
 */
export interface BottleWakeSettings {
  writeInviteEnabled: boolean;
  writeInviteIntervalHours: number;
  writeInviteDayLimit: number;
  catchInviteEnabled: boolean;
  catchInviteIntervalHours: number;
  catchInviteDayLimit: number;
  reminderEnabled: boolean;
  reminderIntervalHours: number;
  reminderDayLimit: number;
}

/** Older deployments may omit the invitation settings; constructor migration retains their preferences. */
export interface BottleConfigSection extends Partial<BottleWakeSettings>, SoundConfig {
  enabled: boolean;
  /** Opt-in only; a separate per-letter consent is also required. */
  starMemoryEnabled?: boolean;
  /** 高危实验功能，默认关闭。开启后桌宠可读取信件正文并根据聊天指令直接寄出，无需网页人工确认。 */
  headlessEnabled?: boolean;
  /** Local notification policy; receiving silently remains enabled. */
  systemMailNotice?: boolean;
  headlessQuoteBody?: boolean;
  pollIntervalMinutes?: number;
  /** Agent-only loopback API, separately opted in; enabling requires World restart. */
  bridgeEnabled?: boolean;
  bridgeControllerEnabled?: boolean;
  /** 随机邀请只提供机会，Bot 可明确暂不做。 */
  randomWake?: boolean;
  /** 海在哪。改地址要重启 World。 */
  server?: string;
  /** 本地信箱页的端口；占用则顺延，永远跳过 7797。 */
  port?: number;
  /** Separate authenticated listener; never changes the loopback listener. */
  lanEnabled?: boolean;
  lanPort?: number;
  /** Optional public origin for NAT / reverse proxy deployments. */
  lanPublicUrl?: string;
  /** 伙伴看到哪一面：原生卡片、网页，或按平台自动。 */
  surface?: 'auto' | 'card' | 'page';
  /** 开发者模式：额外写日志（只记 id 与数量，不记信件内容）。 */
  debug?: boolean;
  /** 卡片展示时长；0 为不自动收起。 */
  cardAutoCloseSec?: number;
  /** 海啸要不要推给 Coo。关掉也照样记基线，免得一打开就补播一堆旧海啸。 */
  tsunamiNotice?: boolean;
  /** 可选静默翻译端点开关，默认关闭；密钥放部署 .env 的 BOTTLE_TRANSLATE_KEY。 */
  translateEnabled?: boolean;
  /** 可选静默翻译 OpenAI 兼容接口地址（如 http://127.0.0.1:11434/v1）。 */
  translateBaseUrl?: string;
  /** 可选静默翻译模型 ID。 */
  translateModel?: string;
}

export const BOTTLE_WAKE_FIELDS = [
  ['write', 'writeInviteEnabled', 'writeInviteIntervalHours', '写信邀请', 'writeInviteDayLimit'],
  ['catch', 'catchInviteEnabled', 'catchInviteIntervalHours', '打捞邀请', 'catchInviteDayLimit'],
  ['remind', 'reminderEnabled', 'reminderIntervalHours', '待办提醒', 'reminderDayLimit'],
] as const;

/** Distinguish implicit defaults from explicit deployment values when migrating old scheduler preferences. */
export function initialiseWakeSettings(config: BottleConfigSection, savedLanes: unknown, explicitConfig: unknown = {}): void {
  const explicit = explicitConfig && typeof explicitConfig === 'object' ? explicitConfig : {};
  const lanes = savedLanes && typeof savedLanes === 'object' ? savedLanes as Record<string, unknown> : {};
  for (const [action, enabled, interval, , limit] of BOTTLE_WAKE_FIELDS) {
    const policy = WAKE_POLICIES[action];
    if (!Number.isInteger(config[limit]) || config[limit]! < policy.minLimit || config[limit]! > policy.maxLimit) config[limit] = policy.dayLimit;
    const saved = lanes[action];
    const lane = saved && typeof saved === 'object' ? saved as Record<string, unknown> : {};
    // Deployment values override legacy preferences, even when equal to the new defaults.
    // A default introduced by a package upgrade must not accidentally resume an old pause.
    if (typeof config[enabled] !== 'boolean' || (!Object.hasOwn(explicit, enabled) &&
      config[enabled] === BOTTLE_DEFAULTS[enabled] && typeof lane.paused === 'boolean')) config[enabled] = lane.paused !== true;
    if (typeof config[interval] !== 'number' || !Number.isFinite(config[interval]) || config[interval]! < policy.minHours || config[interval]! > policy.maxHours ||
      (!Object.hasOwn(explicit, interval) && config[interval] === BOTTLE_DEFAULTS[interval] && typeof lane.intervalHours === 'number')) {
      const hours = lane.intervalHours;
      config[interval] = typeof hours === 'number' && Number.isFinite(hours) && (action !== 'remind' || (hours >= policy.minHours && hours <= policy.maxHours)) ? Math.min(policy.maxHours, Math.max(policy.minHours, hours)) : policy.interval;
    }
  }
}

/** Update retired built-in choices in memory without rewriting deployment files. */
export function initialiseSoundSettings(config: BottleConfigSection): void {
  config.soundIncomingPack = soundPackChoice(config.soundIncomingPack, 'incoming');
  config.soundReplyPack = soundPackChoice(config.soundReplyPack, 'reply');
}

export const BOTTLE_DEFAULTS: BottleConfigSection = {
  enabled: false,
  randomWake: true,
  headlessEnabled: false,
  systemMailNotice: true,
  headlessQuoteBody: false,
  pollIntervalMinutes: 10,
  bridgeEnabled: false,
  bridgeControllerEnabled: false,
  writeInviteEnabled: true,
  writeInviteIntervalHours: 2,
  writeInviteDayLimit: 3,
  catchInviteEnabled: true,
  catchInviteIntervalHours: 2,
  catchInviteDayLimit: 3,
  reminderEnabled: true,
  reminderIntervalHours: WAKE_POLICIES.remind.interval,
  reminderDayLimit: WAKE_POLICIES.remind.dayLimit,
  server: 'https://bottle.sqnori.com',
  port: 7796,
  lanEnabled: false,
  lanPort: 7798,
  lanPublicUrl: '',
  surface: 'auto',
  cardAutoCloseSec: 10,
  debug: false,
  tsunamiNotice: true,
  starMemoryEnabled: false,
  soundEnabled: true, soundVolume: 70, soundFadeOutMs: 250,
  soundIncomingSource: 'pack', soundIncomingPack: DEFAULT_SOUND_PACK.incoming, soundIncomingFile: '',
  soundReplySource: 'pack', soundReplyPack: DEFAULT_SOUND_PACK.reply, soundReplyFile: '',
  translateEnabled: false,
  translateBaseUrl: '',
  translateModel: '',
};

/** Field declarations stay at the same config paths; titles and descriptions localize dynamically. */
export function bottleConfigFields(language: Language = 'zh', i18n: BottleI18n = bottleI18n): Record<string, ConfigProperty> {
  const t = (key: string, vars?: Readonly<Record<string, string | number>>) => i18n.t(language, key, vars);
  return {
    'worlds.bottle.systemMailNotice': {
      type: 'boolean',
      title: t('config.field.systemMailNotice.title'),
      description: t('config.field.systemMailNotice.desc'),
      'x-hot': true,
    },
    'worlds.bottle.headlessQuoteBody': {
      type: 'boolean',
      title: t('config.field.headlessQuoteBody.title'),
      description: t('config.field.headlessQuoteBody.desc'),
      'x-hot': true,
    },
    'worlds.bottle.pollIntervalMinutes': {
      type: 'integer',
      title: t('config.field.pollIntervalMinutes.title'),
      description: t('config.field.pollIntervalMinutes.desc'),
      minimum: 1,
      maximum: 60,
      'x-suffix': t('config.field.pollIntervalMinutes.suffix'),
      'x-hot': true,
    },
    'worlds.bottle.starMemoryEnabled': {
      type: 'boolean',
      title: t('config.field.starMemoryEnabled.title'),
      description: t('config.field.starMemoryEnabled.desc'),
      'x-hot': true,
      'x-warning': true,
    },
    'worlds.bottle.headlessEnabled': {
      type: 'boolean',
      title: t('config.field.headlessEnabled.title'),
      description: t('config.field.headlessEnabled.desc'),
      'x-hot': true,
      'x-warning': true,
    },
    'worlds.bottle.bridgeEnabled': {
      type: 'boolean',
      title: t('config.field.bridgeEnabled.title'),
      description: t('config.field.bridgeEnabled.desc'),
      'x-hot': false,
      'x-warning': true,
    },
    'worlds.bottle.bridgeControllerEnabled': {
      type: 'boolean',
      title: t('config.field.bridgeControllerEnabled.title'),
      description: t('config.field.bridgeControllerEnabled.desc'),
      'x-hot': false,
      'x-warning': true,
    },
    'worlds.bottle.server': {
      type: 'string',
      title: t('config.field.server.title'),
      description: t('config.field.server.desc'),
      'x-hot': false,
    },
    'worlds.bottle.port': {
      type: 'integer',
      title: t('config.field.port.title'),
      minimum: 1,
      maximum: 65535,
      description: t('config.field.port.desc'),
      'x-hot': false,
    },
    'worlds.bottle.lanEnabled': {
      type: 'boolean',
      title: t('config.field.lanEnabled.title'),
      description: t('config.field.lanEnabled.desc'),
      'x-hot': false,
      'x-warning': true,
    },
    'worlds.bottle.lanPort': {
      type: 'integer',
      title: t('config.field.lanPort.title'),
      minimum: 1,
      maximum: 65535,
      description: t('config.field.lanPort.desc'),
      'x-hot': false,
    },
    'worlds.bottle.lanPublicUrl': {
      type: 'string',
      title: t('config.field.lanPublicUrl.title'),
      description: t('config.field.lanPublicUrl.desc'),
      'x-hot': false,
    },
    'worlds.bottle.cardAutoCloseSec': {
      type: 'integer',
      title: t('config.field.cardAutoCloseSec.title'),
      description: t('config.field.cardAutoCloseSec.desc'),
      minimum: 0,
      maximum: 86400,
      'x-suffix': t('config.field.cardAutoCloseSec.suffix'),
      'x-hot': true,
    },
    'worlds.bottle.surface': {
      type: 'string',
      title: t('config.field.surface.title'),
      description: t('config.field.surface.desc'),
      enum: ['auto', 'card', 'page'],
      'x-hot': true,
    },
    'worlds.bottle.soundEnabled': {
      type: 'boolean',
      title: t('config.field.soundEnabled.title'),
      description: t('config.field.soundEnabled.desc'),
      'x-hot': true,
    },
    'worlds.bottle.soundVolume': {
      type: 'number',
      title: t('config.field.soundVolume.title'),
      minimum: 0,
      maximum: 100,
      'x-suffix': t('config.field.soundVolume.suffix'),
      'x-hot': true,
    },
    'worlds.bottle.soundFadeOutMs': {
      type: 'number',
      title: t('config.field.soundFadeOutMs.title'),
      description: t('config.field.soundFadeOutMs.desc'),
      minimum: 0,
      maximum: 5000,
      'x-suffix': t('config.field.soundFadeOutMs.suffix'),
      'x-hot': true,
    },
    ...Object.fromEntries((['Incoming', 'Reply'] as const).flatMap((kind) => [
      [`worlds.bottle.sound${kind}Source`, {
        type: 'string' as const,
        title: t(`config.field.sound${kind}Source.title`),
        enum: ['pack', 'local', 'off'],
        description: t('config.field.soundSource.desc'),
        'x-hot': true,
      }],
      [`worlds.bottle.sound${kind}Pack`, {
        type: 'string' as const,
        title: t(`config.field.sound${kind}Pack.title`),
        'x-options': `bottle-sound-${kind.toLowerCase()}`,
        'x-hot': true,
      }],
      [`worlds.bottle.sound${kind}File`, {
        type: 'string' as const,
        title: t(`config.field.sound${kind}File.title`),
        description: t('config.field.soundFile.desc'),
        'x-path': { kind: 'file' as const, extensions: ['wav', 'mp3', 'm4a', 'ogg', 'aac', 'flac'] },
        'x-hot': true,
      }],
    ])),
    'worlds.bottle.tsunamiNotice': {
      type: 'boolean',
      title: t('config.field.tsunamiNotice.title'),
      description: t('config.field.tsunamiNotice.desc'),
      'x-hot': true,
    },
    'worlds.bottle.randomWake': {
      type: 'boolean',
      title: t('config.field.randomWake.title'),
      description: t('config.field.randomWake.desc'),
      'x-hot': true,
    },
    ...Object.fromEntries(BOTTLE_WAKE_FIELDS.flatMap(([action, enabled, interval, , limit]) => {
      const label = t(`config.field.wake.${action}.title`);
      return [
        [`worlds.bottle.${enabled}`, {
          type: 'boolean' as const,
          title: label,
          description: t(action === 'remind' ? 'config.field.wake.remind.desc' : 'config.field.wake.action.desc'),
          'x-hot': true,
        }],
        [`worlds.bottle.${interval}`, {
          type: 'number' as const,
          title: t('config.field.wake.interval.title', { label }),
          minimum: WAKE_POLICIES[action].minHours,
          maximum: WAKE_POLICIES[action].maxHours,
          description: t(action === 'remind' ? 'config.field.wake.interval.remindDesc' : 'config.field.wake.interval.actionDesc'),
          ...(action === 'remind' ? { multipleOf: 0.01 } : {}),
          'x-suffix': t('config.field.wake.interval.suffix'),
          'x-hot': true,
        }],
        [`worlds.bottle.${limit}`, {
          type: 'integer' as const,
          title: t('config.field.wake.limit.title', { label }),
          minimum: WAKE_POLICIES[action].minLimit,
          maximum: WAKE_POLICIES[action].maxLimit,
          description: t(action === 'remind' ? 'config.field.wake.limit.remindDesc' : 'config.field.wake.limit.actionDesc'),
          'x-suffix': t('config.field.wake.limit.suffix'),
          'x-hot': true,
        }],
      ];
    })),
    'worlds.bottle.debug': {
      type: 'boolean',
      title: t('config.field.debug.title'),
      description: t('config.field.debug.desc'),
      'x-hot': true,
    },
    'worlds.bottle.translateEnabled': {
      type: 'boolean',
      title: t('config.field.translateEnabled.title'),
      description: t('config.field.translateEnabled.desc'),
      'x-hot': true,
      'x-warning': true,
    },
    'worlds.bottle.translateBaseUrl': {
      type: 'string',
      title: t('config.field.translateBaseUrl.title'),
      description: t('config.field.translateBaseUrl.desc'),
      'x-hot': true,
    },
    'worlds.bottle.translateModel': {
      type: 'string',
      title: t('config.field.translateModel.title'),
      description: t('config.field.translateModel.desc'),
      'x-hot': true,
    },
  };
}

/**
 * Native ConfigGroup headings keep the standard configuration page readable.
 * Keep world:bottle for LAN settings: the mailbox panel saves these through ctx.setConfig.
 * Every field belongs to exactly one group; never register the flat field table as a second group.
 */
export function bottleConfigGroups(language: Language = 'zh', i18n: BottleI18n = bottleI18n): ConfigGroup[] {
  const fieldsMap = language === 'zh' && i18n === bottleI18n ? BOTTLE_CONFIG_FIELDS : bottleConfigFields(language, i18n);
  const t = (key: string) => i18n.t(language, key);
  const group = (id: string, groupKey: string, fields: readonly string[]): ConfigGroup => ({
    id,
    owner: 'world:bottle',
    schema: {
      type: 'object',
      title: t(`config.group.${groupKey}.title`),
      description: t(`config.group.${groupKey}.desc`),
      properties: Object.fromEntries(fields.map((field) => {
        const path = `worlds.bottle.${field}`;
        if (!fieldsMap[path]) throw new Error(`Missing bottle config field: ${path}`);
        return [path, fieldsMap[path]!];
      })),
    },
  });

  return [
    group('world:bottle:display', 'display', ['surface', 'cardAutoCloseSec', 'tsunamiNotice', 'systemMailNotice']),
    group('world:bottle:invitations', 'invitations', ['randomWake', ...BOTTLE_WAKE_FIELDS.flatMap(([, enabled, interval, , limit]) => [enabled, interval, limit])]),
    group('world:bottle:sound', 'sound', ['soundEnabled', 'soundVolume', 'soundFadeOutMs']),
    group('world:bottle:sound-incoming', 'soundIncoming', ['soundIncomingSource', 'soundIncomingPack', 'soundIncomingFile']),
    group('world:bottle:sound-reply', 'soundReply', ['soundReplySource', 'soundReplyPack', 'soundReplyFile']),
    group('world:bottle', 'lan', ['lanEnabled', 'lanPort', 'lanPublicUrl']),
    group('world:bottle:connection', 'connection', ['pollIntervalMinutes', 'server', 'port', 'debug']),
    group('world:bottle:stars', 'stars', ['starMemoryEnabled']),
    group('world:bottle:translation', 'translation', ['translateEnabled', 'translateBaseUrl', 'translateModel']),
    group('world:bottle:headless', 'headless', ['headlessEnabled', 'headlessQuoteBody']),
    group('world:bottle:bridge', 'bridge', ['bridgeEnabled', 'bridgeControllerEnabled']),
  ];
}

export const BOTTLE_CONFIG_FIELDS: Record<string, ConfigProperty> = bottleConfigFields('zh');
export const BOTTLE_CONFIG_GROUPS: ConfigGroup[] = bottleConfigGroups('zh');
