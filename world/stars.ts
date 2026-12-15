
import { join, dirname } from 'node:path';

import { readLocalDocument, writeLocalDocument } from './local-db.ts';

export interface LetterStar { letterId: string; starredAt: number; memorySelected: boolean; privateParts?:{scope:string;original:boolean;reply:boolean} }

/** Local collection/consent only. Bodies remain in the letterbook, never in this file. */
export class LetterStars {
  private records = new Map<string, LetterStar>();
  private dirty = false;
  private loaded = false;
  private revokeOnLoad = false;
  readonly file: string;
  constructor(dir: string) { this.file = join(dir, 'bottle-stars.json'); }
  load(forceReload = false): void {
    // Do not overwrite an unsaved denial with stale authorization from disk.
    if (!forceReload && this.dirty && this.loaded) {
      try { this.save(); } catch { return; }
    }
    this.records.clear();
    this.dirty = false;
    this.loaded = false;
    try {
      const data = readLocalDocument(this.file) ?? { stars: [] };
      for (const item of Array.isArray(data.stars) ? data.stars : []) {
        if (!item || typeof item.letterId !== 'string' || !item.letterId || item.letterId.length > 256 ||
            !Number.isFinite(item.starredAt) || item.starredAt < 0 || this.records.has(item.letterId)) continue;
        const p=item.privateParts;
        this.records.set(item.letterId, { letterId: item.letterId, starredAt: item.starredAt, memorySelected: item.memorySelected === true,
          ...(p && typeof p.scope==='string'?{privateParts:{scope:p.scope,original:p.original===true,reply:p.reply===true}}:{}) });
      }
      this.loaded = true;
      if (this.revokeOnLoad) {
        for (const row of this.records.values()){row.memorySelected = false;delete row.privateParts;}
        this.save();
      }
    } catch { /* Corrupt or unreadable authorization fails closed. */ }
  }
  all(): LetterStar[] { return [...this.records.values()].map(item => ({ ...item })).sort((a,b) => b.starredAt-a.starredAt || a.letterId.localeCompare(b.letterId)); }
  get(id: string): LetterStar | undefined { const row = this.records.get(id); return row ? { ...row } : undefined; }
  needsSave(): boolean { return this.dirty || this.revokeOnLoad; }
  set(id: string, enabled: boolean, now: number): void {
    const before=this.records.get(id);
    if (enabled && !this.records.has(id)) this.records.set(id, { letterId: id, starredAt: now, memorySelected: false });
    if (!enabled) this.records.delete(id);
    try{this.save();}catch(error){
      if(enabled && !before)this.records.delete(id);
      throw error;
    }
  }
  select(id: string, enabled: boolean,parts?:LetterStar['privateParts']): void {
    const row = this.records.get(id);
    if (!row) throw Error('not_starred');
    row.memorySelected = enabled;
    if(enabled && parts)row.privateParts=parts;else delete row.privateParts;
    try { this.save(); }
    catch (error) { row.memorySelected = false; delete row.privateParts;throw error; }
  }
  revokeAll(loadBeforeRevoking = false): void {
    if (!this.loaded) {
      if (!loadBeforeRevoking && !this.revokeOnLoad) return;
      this.revokeOnLoad = true;
      this.load();
      if (!this.loaded) throw Error('consent_store_unreadable');
    }
    let changed = false;
    for (const item of this.records.values()) if (item.memorySelected || item.privateParts) { item.memorySelected = false;delete item.privateParts; changed = true; }
    if (changed || this.needsSave()) this.save();
  }
  private save(): void {
    this.dirty = true;
    {
      writeLocalDocument(this.file,{ schemaVersion: 1, stars: this.all() });
      this.dirty = false;
      this.revokeOnLoad = false;
      this.loaded = true;
    }
  }
}
