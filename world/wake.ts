/** Random invitations are World tasks, never promises to send a letter. */
import { WAKE_POLICIES } from './wake-policy.ts';
import { randomUUID } from 'node:crypto';


import { readLocalDocument, writeLocalDocument } from './local-db.ts';

export type WakeAction = 'write' | 'catch' | 'remind';
const ACTIONS: WakeAction[] = ['write', 'catch', 'remind'];
export type WakeReason = 'no_idea' | 'not_now' | 'user_declined' | 'user_paused';
export type WakeResult = 'completed' | 'deferred' | 'declined' | 'paused' | 'uncompleted' | 'failed' | 'cancelled' | 'interrupted';
export interface WakeTask {
  id: string; action: WakeAction; phase: 'queued' | 'rendered' | 'delivered' | 'retry';
  attempts: number; createdAt: number; dueAt: number; manual?: boolean; remote?: boolean;
  items?:string[];
}
export interface WakeOutcome { id: string; action: WakeAction; result: WakeResult; reason: string; at: number; attempts: number }
interface Lane { frozen?:{at:number;remaining:number}; early?:true; lastDeliveredAt?:number; intervalHours?: number; dayLimit?: number; nextAt: number | null; count: number; paused: boolean; declined: boolean; failed: boolean }
interface Reminder {key:string;count:number;nextAt:number;muted?:true}
interface Context {
  firstCatch?:boolean;
  freeze?:Partial<Record<'write'|'catch',boolean>>;
  items?:string[];
  /** Includes temporarily unavailable items so regaining eligibility cannot reset the budget. */
  present?:string[];
}
export interface WakeState {
  version: 1; day: string; lastInviteAt: number; active: WakeTask | null;
  firstScheduled?:true;
  reminders?:Reminder[];
  cooldowns?: Partial<Record<WakeAction, number>>;
  lanes: Record<WakeAction, Lane>; history: WakeOutcome[];
}
export const WAKE_DAY_LIMIT = 3;
export const WAKE_CHECK_MS = 60_000;
const HOUR = 3_600_000;
const freshLane = (): Lane => ({ nextAt: null, count: 0, paused: false, declined: false, failed: false });
export function localDay(at: number, timeZone: string): string {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(at);
  const part = (key: string) => parts.find(p => p.type === key)!.value;
  return `${part('year')}-${part('month')}-${part('day')}`;
}

export class WakeScheduler {
  private state: WakeState;
  constructor(private readonly file: string, private readonly now: () => number,
    private readonly random: () => number, private readonly timeZone: string) {
    this.state = { version: 1, day: this.day(), lastInviteAt: 0, active: null,
      lanes: { write: freshLane(), catch: freshLane(), remind: freshLane() }, cooldowns: {}, history: [] };
    let recovered = false;
    try {
      const saved = (readLocalDocument(file)??{}) as Partial<WakeState>;
      if (saved.version === 1 && typeof saved.day === 'string') {
        this.state.day = saved.day;
        if(saved.firstScheduled)this.state.firstScheduled=true;
        if(Array.isArray(saved.reminders))this.state.reminders=saved.reminders.filter(r=>r && typeof r.key==='string' &&
          Number.isSafeInteger(r.count) && r.count>=0 && Number.isFinite(r.nextAt)).slice(0,3);
        for (const action of ACTIONS) {
          const until = saved.cooldowns?.[action];
          if (typeof until === 'number' && Number.isFinite(until)) this.state.cooldowns![action] = until;
        }
        this.state.lastInviteAt = Number.isFinite(saved.lastInviteAt) ? saved.lastInviteAt! : 0;
        for (const action of ACTIONS) {
          const lane = saved.lanes?.[action];
          if (!lane) continue;
          this.state.lanes[action] = {
            ...(lane.early?{early:true as const}:{}),
            ...(lane.frozen && Number.isFinite(lane.frozen.at) && Number.isFinite(lane.frozen.remaining)?{frozen:lane.frozen}:{}),
            ...(typeof lane.lastDeliveredAt==='number'&&Number.isFinite(lane.lastDeliveredAt)?{lastDeliveredAt:lane.lastDeliveredAt}:{}),
            nextAt: typeof lane.nextAt === 'number' && Number.isFinite(lane.nextAt) ? lane.nextAt : null,
            count: Number.isInteger(lane.count) && lane.count >= 0 ? lane.count : 0,
            paused: lane.paused === true, declined: lane.declined === true, failed: lane.failed === true, intervalHours: this.validInterval(lane.intervalHours, action), dayLimit: this.validLimit(lane.dayLimit, action),
          };
          if(lane.nextAt!==null && lane.nextAt<=this.now() && !lane.paused){
            const current=this.state.lanes[action];
            delete current.early;
            current.nextAt=this.now()+this.delay(false,action);
            recovered=true;
          }
          // Old reminder schedules may be hours away. Rebase timing, retaining counts and pauses.
          if (action === 'remind' && lane.nextAt !== null && lane.intervalHours !== this.state.lanes[action].intervalHours) {
            this.state.lanes[action].nextAt = this.now() + this.delay(false, action);
            recovered = true;
          }
        }
        this.state.history = Array.isArray(saved.history) ? saved.history.filter(item => item &&
          typeof item.id === 'string' && ACTIONS.includes(item.action) &&
          typeof item.result === 'string' && typeof item.reason === 'string' && Number.isFinite(item.at)).slice(-24) : [];
        const task = saved.active;
        if (task && typeof task.id === 'string' && ACTIONS.includes(task.action)) {
          // Deferred queue entries do not survive Core restart. Never immediately re-wake an old task.
          this.record({ ...task, attempts: Number.isFinite(task.attempts) ? task.attempts : 0 }, 'interrupted', 'world_restarted');
          this.state.lanes[task.action].nextAt = this.now() + this.delay(false, task.action);
          delete this.state.lanes[task.action].early;
          recovered = true;
        }
        for(const r of this.state.reminders??[])if(r.nextAt<=this.now() && !r.muted && r.count<3){
          r.nextAt=this.now()+this.itemDelay(r.count);recovered=true;
        }
      }
    } catch { /* A new/old deployment starts without any pending invitation. */ }
    this.rollDay();
    if (recovered) this.save();
  }
  private day(): string { return localDay(this.now(), this.timeZone); }
  private validInterval(value: unknown, action: WakeAction): number {
    const policy = WAKE_POLICIES[action];
    if (action === 'remind' && (typeof value !== 'number' || !Number.isFinite(value) || value < policy.minHours || value > policy.maxHours)) return policy.interval;
    return typeof value === 'number' && Number.isFinite(value) ? Math.min(policy.maxHours, Math.max(policy.minHours, value)) : policy.interval;
  }
  private validLimit(value: unknown, action: WakeAction): number {
    const policy = WAKE_POLICIES[action];
    return typeof value === 'number' && Number.isInteger(value) && value >= policy.minLimit && value <= policy.maxLimit ? value : policy.dayLimit;
  }
  private delay(retry = false, action?: WakeAction): number {
    const value = Math.max(0, Math.min(1, this.random()));
    const kind = action ?? 'write';
    const base = this.validInterval(this.state.lanes[kind].intervalHours, kind);
    return retry ? (0.5 + value * 0.5) * HOUR : Math.min(WAKE_POLICIES[kind].maxDelay, base + value * base) * HOUR;
  }
  private save(): void {
    writeLocalDocument(this.file,this.state);
  }
  private itemDelay(count:number):number {
    const roll=Math.max(0,Math.min(1,this.random()));
    const minimum=this.validInterval(this.state.lanes.remind.intervalHours,'remind');
    return Math.max(minimum,count===0?.5+.5*roll:count===1?1+roll:3+roll)*HOUR;
  }
  private reminderTime(items?:string[]):number|null {
    const lane=this.state.lanes.remind;
    const next=Math.min(...(this.state.reminders??[]).filter(r=>(!items || items.includes(r.key)) && !r.muted && r.count<3).map(r=>r.nextAt));
    return Number.isFinite(next)?Math.max(next,(lane.lastDeliveredAt??0)+this.validInterval(lane.intervalHours,'remind')*HOUR):null;
  }
  private syncItems(items:string[],present=items):void {
    const before=this.state.reminders??[],rows=before.filter(r=>present.includes(r.key));
    for(const key of items)if(!rows.some(row=>row.key===key))rows.push({key,count:0,nextAt:this.now()+this.itemDelay(0)});
    if(!this.state.reminders || before.length!==rows.length || rows.some((r,i)=>r!==before[i])){
      this.state.reminders=rows;this.save();
    }
  }
  dueItems(items:string[]):string[] {
    return (this.state.reminders??[]).filter(r=>items.includes(r.key) && !r.muted && r.count<3 && r.nextAt<=this.now()).map(r=>r.key);
  }
  deferItem(key:string,today:boolean):void {
    this.rollDay();
    const rows=this.state.reminders??=[];
    let item=rows.find(r=>r.key===key);
    if(!item){item={key,count:0,nextAt:this.now()};rows.push(item);}
    if(today)item.muted=true;else item.nextAt=Math.max(item.nextAt,this.now()+2*HOUR);
    this.state.lanes.remind.nextAt=this.reminderTime();this.save();
  }
  private rollDay(): void {
    if (this.state.day === this.day()) return;
    if (this.state.active) this.record(this.state.active, 'cancelled', 'day_changed');
    this.state.active = null;
    this.state.day = this.day();
    this.state.reminders=undefined;
    for (const action of ACTIONS) {
      const { paused, intervalHours, dayLimit, lastDeliveredAt } = this.state.lanes[action];
      this.state.lanes[action] = { ...freshLane(), paused, intervalHours, dayLimit, lastDeliveredAt };
    }
    this.save();
  }
  private record(task: WakeTask, result: WakeResult, reason: string): void {
    this.state.history.push({ id: task.id, action: task.action, attempts: task.attempts, result, reason, at: this.now() });
    this.state.history = this.state.history.slice(-24);
  }
  snapshot(): WakeState { return structuredClone(this.state); }
  /** Called only by the World timer; conditions are rechecked again by render(). */
  check(eligible: Record<'write' | 'catch', boolean> & Partial<Record<'remind', boolean>>, idle: boolean,context:Context={}): WakeTask | null {
    const first=this.state.lanes.catch;
    if(first.early && context.firstCatch===false){
      delete first.early;delete first.frozen;
      if(this.state.active?.action==='catch' && this.state.active.phase==='queued' && !this.state.active.manual)
        this.finish('cancelled','already_caught');
      first.nextAt=null;this.save();
    }
    // Core may be paused for days: keep just one deferred item, not one per day.
    if(this.state.active?.phase==='queued' && this.state.active.action==='remind' &&
       (!eligible.remind || context.items && !this.dueItems(context.items).length))this.finish('cancelled','conditions_changed');
    if (this.state.active?.phase === 'queued') return null;
    this.rollDay();
    const now = this.now();
    if(context.items)this.syncItems(context.items,context.present);
    for (const action of ACTIONS) {
      const lane = this.state.lanes[action];
      if(!this.blocked(action) && action!=='remind' && context.freeze?.[action]){
        if(lane.nextAt!==null){
          lane.frozen={at:now,remaining:Math.max(0,lane.nextAt-now)};lane.nextAt=null;this.save();
        }else if(lane.frozen && now-lane.frozen.at>2*HOUR){delete lane.frozen;delete lane.early;this.save();}
        continue;
      }
      if (!eligible[action] || this.blocked(action)) {
        if (lane.nextAt !== null || lane.frozen) { lane.nextAt = null;delete lane.frozen;delete lane.early;this.save(); }
      } else if(action==='remind' && context.items){
        const next=this.reminderTime(context.items);
        if(lane.nextAt!==next){lane.nextAt=next;this.save();}
      } else if(lane.frozen){
        if(now-lane.frozen.at>2*HOUR)delete lane.early;
        lane.nextAt=now+(now-lane.frozen.at<=2*HOUR?lane.frozen.remaining:this.delay(false,action));
        delete lane.frozen;this.save();
      } else if(action==='catch' && context.firstCatch && !this.state.firstScheduled){
        this.state.firstScheduled=true;
        if(this.validInterval(lane.intervalHours,action)===WAKE_POLICIES.catch.interval && lane.count===0){
          lane.early=true;lane.nextAt=now+this.delay(true,action);
        }else lane.nextAt??=now+this.delay(false,action);
        this.save();
      } else if (lane.nextAt === null) { lane.nextAt = now + this.delay(false, action); this.save(); }
    }
    const active = this.state.active;
    if (active) {
      if (active.phase !== 'retry') {
        if (idle && active.phase !== 'queued' && now >= active.dueAt) this.uncompleted('turn_timeout');
        return null;
      }
      if (!eligible[active.action] || this.blocked(active.action)) { this.finish('cancelled', 'conditions_changed'); return null; }
      if (!idle || now < active.dueAt) return null;
      active.phase = 'queued'; this.save(); return { ...active };
    }
    if (!idle) return null;
    const due = (ACTIONS).filter(action => eligible[action] && !this.blocked(action) &&
      now - this.state.lastInviteAt >= (action === 'remind' ? 0.5 : 1) * HOUR &&
      this.state.lanes[action].nextAt !== null && now >= this.state.lanes[action].nextAt!);
    if (!due.length) return null;
    const priority=(a:WakeAction,b:WakeAction)=>this.state.lanes[a].nextAt!-this.state.lanes[b].nextAt! ||
      this.state.lanes[a].count-this.state.lanes[b].count;
    due.sort(priority);
    const ties=due.filter(k=>priority(k,due[0])===0);
    const action=ties.length===1?ties[0]:ties[Math.min(ties.length-1,Math.floor(this.random()*ties.length))];
    const task: WakeTask = { id: randomUUID(), action, phase: 'queued', attempts: 0, createdAt: now, dueAt: now };
    this.state.active = task; this.save(); return { ...task };
  }
  /** Explicit human click: same task contract, independent of the automatic daily budget. */
  invite(action: 'write' | 'catch', eligible: boolean, remote = false): WakeTask | null {
    this.rollDay();
    const lane = this.state.lanes[action];
    if (!eligible || lane.paused || lane.declined ||
      (this.state.cooldowns?.[action] ?? 0) > this.now()) return null;
    this.supersedeQueued();
    if(this.state.active)return null;
    const task: WakeTask = { id: randomUUID(), action, phase: 'queued', attempts: 0,
      createdAt: this.now(), dueAt: this.now(), manual: true, ...(remote ? { remote: true } : {}) };
    this.state.active = task;
    this.state.cooldowns![action] = this.now() + 60_000;
    this.save(); return { ...task };
  }
  /** A human request takes priority over an automatic invitation that has not been delivered. */
  supersedeQueued(): void {
    if(this.state.active && ['queued','retry'].includes(this.state.active.phase)&&!this.state.active.manual)this.finish('cancelled','explicit_invitation');
  }
  configure(action: WakeAction, hours: number, dayLimit?: number): void {
    const policy = WAKE_POLICIES[action];
    if (!Number.isFinite(hours) || hours < policy.minHours || hours > policy.maxHours) throw new Error(`间隔须为 ${policy.minHours}—${policy.maxHours} 小时`);
    const lane = this.state.lanes[action];
    if (dayLimit !== undefined && (!Number.isInteger(dayLimit) || dayLimit < policy.minLimit || dayLimit > policy.maxLimit)) throw new Error(`每日上限须为 ${policy.minLimit}—${policy.maxLimit} 次（整数）`);
    const changed = this.validInterval(lane.intervalHours, action) !== hours;
    lane.intervalHours = hours;
    if (dayLimit !== undefined) lane.dayLimit = dayLimit;
    if(changed){
      delete lane.frozen;delete lane.early;
      if(lane.nextAt!==null)lane.nextAt=this.now()+this.delay(false,action);
      if(action==='remind')for(const item of this.state.reminders??[])
        item.nextAt=Math.max(item.nextAt,(lane.lastDeliveredAt??this.now())+hours*HOUR);
    }
    this.save();
  }
  private blocked(action: WakeAction): boolean {
    const lane = this.state.lanes[action];
    return lane.paused || lane.declined || lane.failed || lane.count >= this.validLimit(lane.dayLimit, action);
  }
  /** A paused Core never calls this. No stale quota/text is queued in its session. */
  render(id: string, eligible: boolean,items?:string[]): boolean {
    this.rollDay();
    const task = this.state.active;
    if (!task || task.id !== id || task.phase !== 'queued') return false;
    if(task.action==='remind' && items){
      task.items=this.dueItems(items);
      if(!task.items.length)eligible=false;
    }
    if (!eligible || (task.manual ? this.state.lanes[task.action].paused || this.state.lanes[task.action].declined : this.blocked(task.action))) { this.finish('cancelled', 'conditions_changed'); return false; }
    if(task.action==='remind' && this.state.lanes.remind.lastDeliveredAt){
      const minNext = this.state.lanes.remind.lastDeliveredAt + this.validInterval(this.state.lanes.remind.intervalHours,'remind')*HOUR;
      if(this.now() < minNext){
        this.finish('cancelled','conditions_changed');
        this.state.lanes.remind.nextAt = Math.max(this.state.lanes.remind.nextAt ?? 0, minNext);
        this.save();
        return false;
      }
    }
    task.phase = 'rendered'; task.attempts += 1; task.dueAt = this.now() + 10 * 60_000;
    if(task.action!=='remind') {
      delete this.state.lanes[task.action].early;
      this.state.lastInviteAt = this.now();
      if (!task.manual) this.state.lanes[task.action].count += 1;
    }
    this.save(); return true;
  }
  queueFailed(id: string): void {
    const task=this.state.active;
    if(task?.id!==id || task.phase!=='queued')return;
    task.attempts++;
    if(!task.manual && task.action!=='remind'){
      const lane=this.state.lanes[task.action];
      lane.count++;delete lane.early;
      if(task.attempts<2 && !this.blocked(task.action)){
        this.record(task,'failed','queue_failed');
        task.phase='retry';task.dueAt=this.now()+this.delay(true);this.save();return;
      }
    }
    this.finish('failed','queue_failed');
  }
  settled(id: string, outcome: 'delivered' | 'discarded'): void {
    const task = this.state.active;
    if (!task || task.id !== id || task.phase !== 'rendered') return;
    if (outcome === 'discarded') { this.finish('declined', 'queue_discarded'); return; }
    if(task.action==='remind') {
      const lane=this.state.lanes.remind;
      lane.count+=1;lane.lastDeliveredAt=this.now();
      for(const item of this.state.reminders??[])if(task.items?.includes(item.key)){
        item.count++;item.nextAt=this.now()+this.itemDelay(item.count);
      }
      lane.nextAt=task.items?this.reminderTime():this.now()+this.delay(false,'remind');
    }
    task.phase = 'delivered'; this.save();
  }
  turnEnded(): void {
    if (this.state.active?.phase === 'delivered') {
      if (this.state.active.action === 'remind') this.finish('completed', 'reminder_delivered');
      else this.uncompleted('no_result');
    }
  }
  private uncompleted(reason: string): void {
    const task = this.state.active;
    if (!task) return;
    if (task.action === 'remind' && task.phase === 'delivered') { this.finish('completed', 'reminder_delivered'); return; }
    this.finish('uncompleted',reason);
  }
  success(action: WakeAction): void {
    const lane=this.state.lanes[action];
    delete lane.frozen;delete lane.early;
    if(this.state.active?.action===action){
      const pending=['queued','retry'].includes(this.state.active.phase);
      this.finish(pending?'cancelled':'completed',pending?'already_handled':'tool_succeeded');
    }else if(!this.blocked(action)){lane.nextAt=this.now()+this.delay(false,action);this.save();}
  }
  decide(action: WakeAction | undefined, reason: WakeReason): boolean {
    this.rollDay();
    const task = this.state.active;
    const current = task && (task.phase === 'rendered' || task.phase === 'delivered') ? task : null;
    // There is exactly one invitation in this turn. Voluntary deferrals settle that task,
    // even if an older model supplies the wrong action (e.g. remind for a write invite).
    if (reason === 'no_idea' || reason === 'not_now') {
      if (!current) return false;
      this.finish('deferred', reason); return true;
    }
    const target = action ?? current?.action;
    if (!target) return false;
    if (reason === 'user_paused') { this.pause(target, true); return true; }
    if (reason === 'user_declined') {
      this.state.lanes[target].declined = true;
      if (task?.action === target) this.finish('declined', reason);
      else this.save();
      return true;
    }
    return false;
  }
  pause(action: WakeAction, paused: boolean): void {
    this.rollDay();
    const lane = this.state.lanes[action];
    delete lane.frozen;delete lane.early;
    lane.paused = paused; lane.nextAt = paused ? null : this.now() + this.delay(false, action);
    if (!paused) { lane.declined = false; lane.failed = false; }
    if (paused && this.state.active?.action === action) this.finish('paused', 'user_paused');
    else this.save();
  }
  private finish(result: WakeResult, reason: string): void {
    const task = this.state.active;
    if (!task) return;
    this.record(task, result, reason);
    const lane = this.state.lanes[task.action];
    if (result === 'failed' && !task.manual) lane.failed = true;
    if (result === 'declined') lane.declined = true;
    if(task.action!=='remind'||!lane.lastDeliveredAt)lane.nextAt = this.now() + this.delay(false, task.action);
    if(lane.paused || lane.declined || lane.failed)lane.nextAt=null;
    delete lane.early;
    this.state.active = null; this.save();
  }
}
