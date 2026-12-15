/**
 * Local translation cache (`local_translations` table in `bottle-local.sqlite`, schema v2).
 * Stores translated copies strictly beside original letters without ever mutating original bodies.
 */
import type { DatabaseSync } from 'node:sqlite';
import { isLanguage, type Language } from 'cortico/core/language.ts';
import type { SeedTranslation } from '../shared/contract.ts';
import {
  deleteNoteTranslationsFrom,
  deleteTranslationPartFrom,
  deleteTranslationsFrom,
  digest,
  localTransaction,
  withDatabase,
} from './local-db.ts';

export const TRANSLATION_SOURCES = [
  'seed-official',
  'pet',
  'cognition',
  'translator',
  'browser',
] as const;

export type TranslationSource = (typeof TRANSLATION_SOURCES)[number];
export type TranslationPartKind = 'body' | 'reply' | 'note';

export const TRANSLATION_BODY_MAX = 2400;
export const TRANSLATION_TITLE_MAX = 200;
export const TRANSLATION_SIGNATURE_MAX = 120;
export const MAX_BACKUP_TRANSLATIONS = 10_000;

export interface LocalTranslation {
  letterId: string;
  part: string;
  lang: Language;
  title?: string;
  body: string;
  signature?: string;
  source: TranslationSource;
  sourceSha: string;
  updatedAt: number;
}

export interface TranslationView {
  title?: string;
  /** Compatibility alias mirroring `SeedTranslation.topic` for mailbox rendering. */
  topic?: string;
  body: string;
  signature?: string;
  source: TranslationSource;
}

const CONTROL_CHARS = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g;
const SINGLE_LINE_CONTROL = /[\u0000-\u001f\u007f]/g;
const SOURCE_SHA_RE = /^[a-f0-9]{16}$/;

export function isTranslationSource(value: unknown): value is TranslationSource {
  return typeof value === 'string' && (TRANSLATION_SOURCES as readonly string[]).includes(value);
}

export function isTranslationPart(value: unknown): value is string {
  if (typeof value !== 'string' || !value || value.length > 280) return false;
  if (SINGLE_LINE_CONTROL.test(value)) return false;
  if (value === 'body' || value === 'reply') return true;
  if (value.startsWith('note:')) return value.length > 5;
  if (value.startsWith('unsent:')) return value.length > 7;
  return false;
}

export function isValidLetterId(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0 && value.length <= 256 && !SINGLE_LINE_CONTROL.test(value);
}

/** Deterministic 16-hex content hash so edits/refreshes to the original text automatically invalidate cached copies. */
export function translationSourceSha(body: string, title?: string): string {
  return digest(`${title ?? ''}\n${body}`).slice(0, 16);
}

export function sanitizeTranslationBody(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const cleaned = raw.replace(/\r\n?/g, '\n').replace(CONTROL_CHARS, '').trim();
  if (!cleaned || [...cleaned].length > TRANSLATION_BODY_MAX) return null;
  return cleaned;
}

export function sanitizeTranslationLine(raw: unknown, maxLen: number): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const cleaned = raw.replace(SINGLE_LINE_CONTROL, ' ').replace(/\s+/g, ' ').trim();
  if (!cleaned || [...cleaned].length > maxLen) return undefined;
  return cleaned;
}

export function validateLocalTranslation(raw: unknown): LocalTranslation | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const v = raw as Record<string, unknown>;
  if (!isValidLetterId(v.letterId)) return null;
  if (!isTranslationPart(v.part)) return null;
  if (!isLanguage(v.lang)) return null;
  if (!isTranslationSource(v.source)) return null;
  if (typeof v.sourceSha !== 'string' || !SOURCE_SHA_RE.test(v.sourceSha)) return null;
  if (typeof v.updatedAt !== 'number' || !Number.isFinite(v.updatedAt) || v.updatedAt < 0) return null;
  const body = sanitizeTranslationBody(v.body);
  if (!body) return null;
  let title: string | undefined;
  if (v.title !== undefined && v.title !== null && v.title !== '') {
    title = sanitizeTranslationLine(v.title, TRANSLATION_TITLE_MAX);
    if (!title) return null;
  }
  let signature: string | undefined;
  if (v.signature !== undefined && v.signature !== null && v.signature !== '') {
    signature = sanitizeTranslationLine(v.signature, TRANSLATION_SIGNATURE_MAX);
    if (!signature) return null;
  }
  return {
    letterId: v.letterId,
    part: v.part,
    lang: v.lang,
    ...(title ? { title } : {}),
    body,
    ...(signature ? { signature } : {}),
    source: v.source,
    sourceSha: v.sourceSha,
    updatedAt: Math.floor(v.updatedAt),
  };
}

interface TranslationSqlRow {
  letter_id: string;
  part: string;
  lang: string;
  title: string | null;
  body: string;
  signature: string | null;
  source: string;
  source_sha: string;
  updated_at: number;
}

function fromSqlRow(row: TranslationSqlRow): LocalTranslation | null {
  return validateLocalTranslation({
    letterId: row.letter_id,
    part: row.part,
    lang: row.lang,
    ...(row.title !== null ? { title: row.title } : {}),
    body: row.body,
    ...(row.signature !== null ? { signature: row.signature } : {}),
    source: row.source,
    sourceSha: row.source_sha,
    updatedAt: Number(row.updated_at),
  });
}

export function upsertTranslationTo(db: DatabaseSync, entry: LocalTranslation): void {
  const valid = validateLocalTranslation(entry);
  if (!valid) throw new Error('Invalid local translation record');
  db.prepare(
    `INSERT INTO local_translations (letter_id, part, lang, title, body, signature, source, source_sha, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(letter_id, part, lang) DO UPDATE SET
       title = excluded.title,
       body = excluded.body,
       signature = excluded.signature,
       source = excluded.source,
       source_sha = excluded.source_sha,
       updated_at = excluded.updated_at`,
  ).run(
    valid.letterId,
    valid.part,
    valid.lang,
    valid.title ?? null,
    valid.body,
    valid.signature ?? null,
    valid.source,
    valid.sourceSha,
    valid.updatedAt,
  );
}

export function saveLocalTranslation(dir: string, entry: LocalTranslation): LocalTranslation {
  const valid = validateLocalTranslation(entry);
  if (!valid) throw new Error('Invalid local translation record');
  localTransaction(dir, (db) => upsertTranslationTo(db, valid));
  return valid;
}

export function readTranslationsFrom(db: DatabaseSync, letterId?: string): LocalTranslation[] {
  const rows = (
    letterId
      ? db.prepare('SELECT letter_id, part, lang, title, body, signature, source, source_sha, updated_at FROM local_translations WHERE letter_id = ?').all(letterId)
      : db.prepare('SELECT letter_id, part, lang, title, body, signature, source, source_sha, updated_at FROM local_translations').all()
  ) as unknown as TranslationSqlRow[];
  const out: LocalTranslation[] = [];
  for (const row of rows) {
    const parsed = fromSqlRow(row);
    if (parsed) out.push(parsed);
  }
  return out;
}

export function readLetterTranslations(dir: string, letterId: string): LocalTranslation[] {
  return withDatabase(dir, (db) => readTranslationsFrom(db, letterId));
}

export function readAllLocalTranslations(dir: string): LocalTranslation[] {
  return withDatabase(dir, (db) => readTranslationsFrom(db));
}

export function deleteTranslationsForLetter(dir: string, letterId: string): void {
  localTransaction(dir, (db) => deleteTranslationsFrom(db, letterId));
}

export function deleteTranslationPart(dir: string, letterId: string, part: string): void {
  localTransaction(dir, (db) => deleteTranslationPartFrom(db, letterId, part));
}

export function deleteNoteTranslations(dir: string, letterId?: string): void {
  localTransaction(dir, (db) => deleteNoteTranslationsFrom(db, letterId));
}

export function clearAllTranslations(dir: string): void {
  localTransaction(dir, (db) => deleteTranslationsFrom(db));
}

/** Index all stored local translations by `${letterId}\0${part}` for fast snapshot assembly. */
export function indexLocalTranslations(rows: readonly LocalTranslation[]): Map<string, LocalTranslation[]> {
  const map = new Map<string, LocalTranslation[]>();
  for (const row of rows) {
    const key = `${row.letterId}\0${row.part}`;
    const list = map.get(key);
    if (list) list.push(row);
    else map.set(key, [row]);
  }
  return map;
}

/**
 * Project valid (non-stale) translations onto a letter/reply/note view.
 * Official seed translations take precedence for their language when `seed === true`;
 * local cached translations require an exact `sourceSha` match so edited originals never show stale text.
 */
export function projectTranslations(opts: {
  letterId: string;
  part: string;
  body: string;
  title?: string;
  seed?: boolean;
  seedTranslations?: Readonly<Record<string, SeedTranslation>>;
  index: ReadonlyMap<string, readonly LocalTranslation[]>;
}): Readonly<Record<string, TranslationView>> | undefined {
  const out: Record<string, TranslationView> = {};
  const sha = translationSourceSha(opts.body, opts.title);

  const localRows = opts.index.get(`${opts.letterId}\0${opts.part}`);
  if (localRows) {
    for (const row of localRows) {
      if (row.sourceSha !== sha) continue;
      out[row.lang] = {
        ...(row.title ? { title: row.title, topic: row.title } : {}),
        body: row.body,
        ...(row.signature ? { signature: row.signature } : {}),
        source: row.source,
      };
    }
  }

  if (opts.seed && opts.seedTranslations) {
    for (const [lang, entry] of Object.entries(opts.seedTranslations)) {
      if (!entry || typeof entry.body !== 'string' || !entry.body.trim()) continue;
      out[lang] = {
        ...(entry.topic ? { title: entry.topic, topic: entry.topic } : {}),
        body: entry.body,
        ...(entry.signature ? { signature: entry.signature } : {}),
        source: 'seed-official',
      };
    }
  }

  return Object.keys(out).length > 0 ? out : undefined;
}
