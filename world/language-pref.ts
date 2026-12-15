/**
 * Cross-surface UI language state stored in bottle-local.sqlite (`bottle-language.json`).
 * Mirrors `world/host-theme.ts` so the standalone mailbox, LAN pairing page, and Windows native cards
 * stay in sync with the Cortico host language unless the operator selects an explicit override.
 */
import { join } from 'node:path';
import {
  isLanguage,
  languageOfLocale,
  systemLanguage,
  type Language,
} from 'cortico/core/language.ts';
import { readLocalDocument, writeLocalDocument } from './local-db.ts';

export type LanguagePreference = Language | 'auto';

export interface BottleLanguageState {
  /** User-selected language in the standalone mailbox; `'auto'` follows host/browser/system. */
  preference: LanguagePreference;
  /** Most recently observed Cortico host UI language (`webUi(language)`). */
  hostLanguage?: Language;
  observedAt?: number;
}

const LANGUAGE_FILE = 'bottle-language.json';

function parseState(raw: unknown): BottleLanguageState {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { preference: 'auto' };
  }
  const value = raw as Record<string, unknown>;
  const preference: LanguagePreference =
    value.preference === 'auto'
      ? 'auto'
      : isLanguage(value.preference)
        ? value.preference
        : 'auto';
  const hostLanguage = isLanguage(value.hostLanguage) ? value.hostLanguage : undefined;
  const observedAt =
    typeof value.observedAt === 'number' && Number.isFinite(value.observedAt) && value.observedAt >= 0
      ? value.observedAt
      : undefined;
  return {
    preference,
    ...(hostLanguage ? { hostLanguage } : {}),
    ...(observedAt !== undefined ? { observedAt } : {}),
  };
}

export function readLanguageState(dir: string): BottleLanguageState {
  try {
    return parseState(readLocalDocument(join(dir, LANGUAGE_FILE)));
  } catch {
    return { preference: 'auto' };
  }
}

export function isLanguagePreference(value: unknown): value is LanguagePreference {
  return value === 'auto' || isLanguage(value);
}

export function saveLanguagePreference(dir: string, preference: unknown): BottleLanguageState {
  if (!isLanguagePreference(preference)) {
    throw new Error('Invalid language preference');
  }
  const current = readLanguageState(dir);
  const next: BottleLanguageState = {
    ...current,
    preference,
  };
  writeLocalDocument(join(dir, LANGUAGE_FILE), next);
  return next;
}

/** Observe host UI language without unnecessary disk writes during 5s status polling. */
export function observeHostLanguage(dir: string, language: unknown, now = Date.now()): BottleLanguageState {
  const current = readLanguageState(dir);
  if (!isLanguage(language)) return current;
  if (current.hostLanguage === language) return current;
  const next: BottleLanguageState = {
    preference: current.preference,
    hostLanguage: language,
    observedAt: now,
  };
  try {
    writeLocalDocument(join(dir, LANGUAGE_FILE), next);
  } catch {
    // Non-fatal: keep returning the observed language in memory.
  }
  return next;
}

/** Parse HTTP `Accept-Language` header and return the highest-priority supported Cortico language. */
export function parseAcceptLanguage(header: string | undefined): Language | null {
  if (!header || typeof header !== 'string') return null;
  const entries = header
    .split(',')
    .map((part, index) => {
      const [rawTag, ...params] = part.trim().split(';');
      const tag = (rawTag ?? '').trim();
      let q = 1;
      for (const param of params) {
        const match = /^q=([0-9]+(?:\.[0-9]+)?)$/i.exec(param.trim());
        if (match) {
          const parsed = Number(match[1]);
          if (Number.isFinite(parsed) && parsed >= 0 && parsed <= 1) q = parsed;
        }
      }
      return { tag, q, index };
    })
    .filter((entry) => entry.tag && entry.tag !== '*' && entry.q > 0)
    .sort((a, b) => (b.q !== a.q ? b.q - a.q : a.index - b.index));

  for (const entry of entries) {
    const lang = languageOfLocale(entry.tag);
    if (lang) return lang;
  }
  return null;
}

/**
 * Resolve effective UI language across standalone surfaces:
 * 1. Explicit mailbox preference (when !== 'auto')
 * 2. Latest observed Cortico host language snapshot
 * 3. HTTP request `Accept-Language`
 * 4. Cortico `systemLanguage()` (CORTICO_LANGUAGE env / system locale)
 * 5. Fallback `'zh'`
 */
export function effectiveLanguage(dir: string, acceptLanguage?: string): Language {
  const state = readLanguageState(dir);
  if (state.preference !== 'auto') return state.preference;
  if (state.hostLanguage) return state.hostLanguage;
  const fromHeader = parseAcceptLanguage(acceptLanguage);
  if (fromHeader) return fromHeader;
  const fromSystem = systemLanguage();
  return isLanguage(fromSystem) ? fromSystem : 'zh';
}
