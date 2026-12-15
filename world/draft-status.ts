import type { Language } from 'cortico/core/language.ts';
import { bottleI18n, type BottleI18n } from './locales/index.ts';

/** Human-visible status shared by all local entry points; send policy stays unchanged. */
export type DraftStatusCode = 'pending' | 'scheduled' | 'retrying' | 'expired';
export type DraftStatus = string;

export function draftStatusCode(draft: { sendFailure?: string; autoSendAt?: number }, now = Date.now()): DraftStatusCode {
  if (draft.sendFailure) return 'expired';
  if (draft.autoSendAt) return now >= draft.autoSendAt ? 'retrying' : 'scheduled';
  return 'pending';
}

export function draftStatus(
  draft: { sendFailure?: string; autoSendAt?: number },
  now = Date.now(),
  language: Language = 'zh',
  i18n: BottleI18n = bottleI18n,
): DraftStatus {
  return i18n.t(language, `draftStatus.${draftStatusCode(draft, now)}`);
}
