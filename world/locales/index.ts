import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import {
  baseLanguage,
  isLanguage,
  LANGUAGE_NAMES,
  languageTag,
  type Language,
} from 'cortico/core/language.ts';
import type { SeedTranslation } from '../../shared/contract.ts';
import { isSeedSender } from '../../shared/text.ts';
import type { BottleError } from '../client.ts';
import {
  createI18n,
  DEFAULT_MAX_LOCALE_FILE_BYTES,
  formatMessage,
  validateLocaleParity,
  type LocaleDict,
} from './i18n-kit.ts';

export { createI18n, formatMessage, validateLocaleParity };

const zhRaw = JSON.parse(readFileSync(new URL('./zh.json', import.meta.url), 'utf8')) as Record<string, string>;
const enRaw = JSON.parse(readFileSync(new URL('./en.json', import.meta.url), 'utf8')) as Record<string, string>;

export const ZH_LOCALE: Readonly<Record<string, string>> = Object.freeze({ ...zhRaw });
export const EN_LOCALE: Readonly<Record<string, string>> = Object.freeze({ ...enRaw });

export type BottleLocaleDict = typeof ZH_LOCALE;
export type BottleLocaleKey = keyof BottleLocaleDict & string;

export function localeOverrideDir(dataDir: string): string {
  return join(dataDir, 'bottle', 'locales');
}

export function createBottleI18n(dataDir?: string, onWarn?: (message: string) => void) {
  return createI18n<LocaleDict>({
    extensionId: 'cortico-world-bottle',
    zh: ZH_LOCALE,
    en: EN_LOCALE,
    overrideDir: dataDir ? () => localeOverrideDir(dataDir) : undefined,
    onWarn,
  });
}

export type BottleI18n = ReturnType<typeof createBottleI18n>;
export const bottleI18n: BottleI18n = createBottleI18n();

/** List valid external AI-translated locale override files in `<dataDir>/bottle/locales/`. */
export function listOverrideLanguages(dataDir?: string): Language[] {
  if (!dataDir) return [];
  const dir = localeOverrideDir(dataDir);
  try {
    const out: Language[] = [];
    for (const name of readdirSync(dir)) {
      if (!name.endsWith('.json')) continue;
      const code = name.slice(0, -5);
      if (!isLanguage(code)) continue;
      const full = join(dir, name);
      try {
        const st = statSync(full);
        if (st.isFile() && st.size > 0 && st.size <= DEFAULT_MAX_LOCALE_FILE_BYTES) out.push(code);
      } catch { /* Skip unreadable entries. */ }
    }
    return [...new Set(out)].sort();
  } catch {
    return [];
  }
}

export function resolveLocalizedText(
  fallback: string,
  i18nMap: Readonly<Record<string, string>> | undefined,
  language: Language,
): string {
  if (i18nMap) {
    const exact = i18nMap[language];
    if (typeof exact === 'string' && exact.trim()) return exact;
    const base = i18nMap[baseLanguage(language)];
    if (typeof base === 'string' && base.trim()) return base;
  }
  return fallback;
}

export function resolveSeedTranslation(
  translations: Readonly<Record<string, SeedTranslation>> | undefined,
  language: Language,
): { lang: string; translation: SeedTranslation } | null {
  if (!translations) return null;
  for (const candidate of [language, baseLanguage(language)]) {
    const hit = translations[candidate];
    if (hit && typeof hit.body === 'string' && hit.body.trim()) {
      return { lang: candidate, translation: hit };
    }
  }
  return null;
}

export function formatSender(
  from: string,
  seed: boolean | undefined,
  language: Language = 'zh',
  i18n: BottleI18n = bottleI18n,
): string {
  if (seed || isSeedSender(from)) return i18n.t(language, 'sender.seasidePost');
  if (from === '一位陌生人') return i18n.t(language, 'sender.stranger');
  return from;
}

export function formatAgo(
  diffMs: number,
  language: Language = 'zh',
  i18n: BottleI18n = bottleI18n,
): string {
  const safe = Math.max(0, Number.isFinite(diffMs) ? diffMs : 0);
  const minutes = Math.floor(safe / 60_000);
  if (minutes < 1) return i18n.t(language, 'ago.justNow');
  if (minutes < 60) return i18n.t(language, 'ago.minutes', { n: minutes });
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return i18n.t(language, 'ago.hours', { n: hours });
  return i18n.t(language, 'ago.days', { n: Math.floor(hours / 24) });
}

export function formatBottleError(
  error: BottleError,
  language: Language,
  i18n: BottleI18n = bottleI18n,
): string {
  const safeLang: Language = isLanguage(language) ? language : 'zh';
  if (error.i18n) {
    const localized = resolveLocalizedText('', error.i18n, safeLang);
    if (localized) return localized;
  }
  if (error.detailCode) {
    const key = `error.detail.${error.detailCode}`;
    if (Object.hasOwn(ZH_LOCALE, key)) {
      return i18n.t(safeLang, key, error.params);
    }
  }
  if (error.code === 'network' && error.netCode) {
    const netKey = `error.net.${error.netCode}`;
    if (Object.hasOwn(ZH_LOCALE, netKey)) return i18n.t(safeLang, netKey);
    if (error.netCode === 'TIMEOUT') return i18n.t(safeLang, 'error.net.ETIMEDOUT');
    if (error.netCode === 'UNREADABLE') return i18n.t(safeLang, 'error.unreadable');
    return i18n.t(safeLang, 'error.networkGeneric');
  }
  if (baseLanguage(safeLang) === 'zh') return error.message;
  if (error.status > 0) return i18n.t(safeLang, 'error.serverStatus', { status: error.status });
  return i18n.t(safeLang, 'error.networkGeneric');
}

const MAILBOX_PREFIXES = [
  'personal.',
  'mailbox.',
  'stationery.',
  'reader.',
  'stars.',
  'sound.',
  'backup.',
  'hint.',
  'draftStatus.',
  'sender.',
  'ago.',
  'error.',
] as const;

export interface MailboxI18nBundle {
  lang: Language;
  tag: string;
  preference: Language | 'auto';
  availableLanguages: Array<{ code: Language; name: string }>;
  messages: Record<string, string>;
}

export function buildMailboxI18nBundle(
  language: Language = 'zh',
  i18n: BottleI18n = bottleI18n,
  opts?: { preference?: Language | 'auto'; availableOverrides?: readonly Language[] },
): MailboxI18nBundle {
  const safeLang: Language = isLanguage(language) ? language : 'zh';
  const resolved = i18n.resolve(safeLang);
  const messages: Record<string, string> = {};
  for (const [key, val] of Object.entries(resolved)) {
    if (key === 'panel.botName' || MAILBOX_PREFIXES.some((prefix) => key.startsWith(prefix))) {
      messages[key] = val;
    }
  }
  const codes = new Set<Language>(['zh', 'en', ...(opts?.availableOverrides ?? [])]);
  if (isLanguage(safeLang)) codes.add(safeLang);
  const availableLanguages = [...codes].map((code) => ({
    code,
    name: LANGUAGE_NAMES[code],
  }));
  return {
    lang: safeLang,
    tag: languageTag(safeLang),
    preference: opts?.preference ?? 'auto',
    availableLanguages,
    messages,
  };
}
