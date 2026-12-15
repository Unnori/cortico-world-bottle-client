import {afterEach,expect,it,vi} from 'vitest';
import {WakeBus} from 'cortico/core/bus.ts';
import {makeHarness,callTool,type Harness} from './helpers.ts';
import {FakeHost} from './fake-host.ts';
import {BottleClient} from '../world/client.ts';
import {BOTTLE} from '../world/definition.ts';

let h:Harness|undefined;
afterEach(async()=>{await h?.stop();h=undefined;vi.restoreAllMocks();vi.useRealTimers();});

async function setup(randomWake=false){
  h=makeHarness({port:0,random:()=>0,config:{randomWake}});
  const host=new FakeHost();await h.world.start(host);
  await vi.waitFor(()=>expect(h!.world.pageDeps().snapshot().quota).not.toBeNull());
  vi.useFakeTimers({toFake:['setTimeout','clearTimeout','Date']});
  const bus=new WakeBus({quietGapMs:2500,minBatchAgeMs:0,maxBatchAgeMs:15000,maxBatchSize:100});
  const push=host.pushEvent.bind(host),defer=host.pushDeferred.bind(host);
  host.pushEvent=async(event,opts)=>{const full=await push(event,opts);bus.push({event:full},opts);return full;};
  host.pushDeferred=(event,opts)=>{
    defer(event,opts);
    bus.push({deferred:{...event,source:'bottle',origin:event.origin??'external'}},opts);
  };
  return {world:h.world,host,bus};
}

it('sending a letter queues a receipt without waking, then a direct writing request delivers both immediately',async()=>{
  const {world,bus}=await setup();
  await callTool(world,'bottle_write',{text:'只存在测试信箱的正文'});
  const draft=world.pageDeps().snapshot().letterDraft!;
  expect((await world.pageDeps().send('letter',{draftId:draft.draftId!,revision:draft.revision!})).ok).toBe(true);
  await vi.advanceTimersByTimeAsync(60000);
  expect(bus.pending()).toBe(1);expect(bus.pendingImmediate()).toBe(0);expect(bus.takeIfReady()).toBeNull();
  expect((await world.pageDeps().request('write','human')).ok).toBe(true);
  expect(bus.takeIfReady()!.map(item=>item.event?.type)).toEqual(['bottle.status','bottle.request']);
});

it('all passive status events stay queued even after a minute and ride the next explicit invitation',async()=>{
  const {world,bus}=await setup();
  const kinds=['sent','dismissed','picked','tsunami'] as const;
  for(const kind of kinds)await Reflect.get(world,'pushInternal').call(world,'bottle.status','状态测试',{kind});
  await Reflect.get(world,'pushInternal').call(world,'bottle.post','状态测试',{});
  await vi.advanceTimersByTimeAsync(60000);
  expect(bus.pending()).toBe(kinds.length+1);expect(bus.takeIfReady()).toBeNull();
  expect((await world.pageDeps().request('write','bot')).ok).toBe(true);
  const batch=bus.takeIfReady()!;
  expect(batch.slice(0,-1).map(item=>item.event?.type)).toEqual(['bottle.status','bottle.status','bottle.status','bottle.status','bottle.post']);
  expect(batch.at(-1)?.deferred?.type).toBe('bottle.wake');
});

it('new replies are debounced into one delivery instead of flushing every arrival',async()=>{
  const {world,bus}=await setup();
  vi.spyOn(BottleClient.prototype,'mailbox')
    .mockResolvedValueOnce([{letterId:'reply1',from:'来客',body:'原文一',at:new Date().toISOString()}])
    .mockResolvedValueOnce([{letterId:'reply2',from:'来客',body:'原文二',at:new Date().toISOString()}]);
  await Reflect.get(world,'refreshMailbox').call(world);
  expect(bus.takeIfReady()).toBeNull();
  await vi.advanceTimersByTimeAsync(1000);
  await Reflect.get(world,'refreshMailbox').call(world);
  await vi.advanceTimersByTimeAsync(2499);expect(bus.takeIfReady()).toBeNull();
  await vi.advanceTimersByTimeAsync(1);
  const batch=bus.takeIfReady()!;expect(batch.map(item=>item.event?.type??item.deferred?.type)).toEqual(['bottle.mail','bottle.mail']);
  expect(JSON.stringify(batch)).not.toMatch(/原文一|原文二/);
});

it.each(['write','catch'] as const)('scheduled %s invitations wait without waking and join the next real conversation',async action=>{
  const {world,bus}=await setup(true);
  if(action==='write')h!.cfg.catchInviteEnabled=false;else h!.cfg.writeInviteEnabled=false;
  await Reflect.get(world,'checkWake').call(world);
  expect(bus.takeIfReady()).toBeNull();
  h!.clock.t+=2*3600000;
  await Reflect.get(world,'checkWake').call(world);
  await vi.advanceTimersByTimeAsync(60000);
  expect(bus.pendingImmediate()).toBe(0);expect(bus.takeIfReady()).toBeNull();
  expect(world.pageDeps().snapshot().wake?.lanes[action].count).toBe(0);
  bus.push({event:{type:'fixture.conversation',origin:'external',source:'fixture',senderKey:'partner',text:'A new conversation about what just happened.',cursor:1,ts:new Date().toISOString()}},{trigger:'flush'});
  const batch=bus.takeIfReady()!,task=batch.find(item=>item.deferred?.type==='bottle.scheduled_invitation')!;
  expect(task.deferred?.meta?.action).toBe(action);
  expect(batch.some(item=>item.event?.type==='fixture.conversation')).toBe(true);
  expect(await task.deferred!.render()).toContain(action==='write'?'今日已写':'今日可捞');
});

it('a manual catch invitation flushes and supersedes a queued scheduled writing invitation',async()=>{
  const {world,host,bus}=await setup(true);
  await Reflect.get(world,'checkWake').call(world);h!.clock.t+=2*3600000;await Reflect.get(world,'checkWake').call(world);
  expect(bus.takeIfReady()).toBeNull();
  expect((await world.pageDeps().request('catch','bot')).ok).toBe(true);
  expect(host.deferred.at(-1)?.type).toBe('bottle.wake');expect(host.deferredOpts.at(-1)?.trigger).toBe('flush');
  const batch=bus.takeIfReady()!;
  expect(await batch.find(item=>item.deferred?.type==='bottle.scheduled_invitation')!.deferred!.render()).toBeNull();
  expect(await batch.find(item=>item.deferred?.type==='bottle.wake')!.deferred!.render()).toContain('今日可捞');
  const wake=world.pageDeps().snapshot().wake!;expect(wake.active?.manual).toBe(true);expect(wake.lanes.write.count).toBe(0);expect(wake.lanes.catch.count).toBe(0);
});

it('a direct writing request still flushes while a scheduled invitation is queued',async()=>{
  const {world,bus}=await setup(true);
  await Reflect.get(world,'checkWake').call(world);h!.clock.t+=2*3600000;await Reflect.get(world,'checkWake').call(world);
  expect((await world.pageDeps().request('write','human')).ok).toBe(true);
  const batch=bus.takeIfReady()!;expect(batch.some(item=>item.event?.type==='bottle.request')).toBe(true);
  expect(await batch.find(item=>item.deferred?.type==='bottle.scheduled_invitation')!.deferred!.render()).toBeNull();
  expect(world.pageDeps().snapshot().wake?.lanes.write.count).toBe(0);
});

it('a scheduled invitation rechecks pending work at delivery and drops stale text without using its budget',async()=>{
  const {world,bus}=await setup(true);
  await Reflect.get(world,'checkWake').call(world);h!.clock.t+=2*3600000;await Reflect.get(world,'checkWake').call(world);
  await callTool(world,'bottle_write',{text:'Already written while the invitation waited.'});
  bus.push({event:{type:'fixture.conversation',origin:'external',source:'fixture',senderKey:'partner',text:'Continue chatting.',cursor:1,ts:new Date().toISOString()}},{trigger:'flush'});
  const task=bus.takeIfReady()!.find(item=>item.deferred?.type==='bottle.scheduled_invitation')!;
  expect(await task.deferred!.render()).toBeNull();expect(world.pageDeps().snapshot().wake?.lanes.write.count).toBe(0);
});

it('the human event catalog declares the actual three delivery classes',()=>{
  const events=BOTTLE.describe!.events;
  expect(events.filter(e=>e.trigger==='flush').map(e=>e.type)).toContain('bottle.wake');
  expect(events.filter(e=>e.trigger==='debounce').map(e=>e.type)).toEqual(['bottle.mail','bottle.note_arrived']);
  expect(events.find(e=>e.type==='bottle.star_memory')?.trigger).toBe('piggyback');
  expect(events.find(e=>e.type==='bottle.reminder')?.trigger).toBe('piggyback');
  expect(events.find(e=>e.type==='bottle.scheduled_invitation')?.trigger).toBe('piggyback');
  expect(events.find(e=>e.type==='bottle.status')?.trigger).toBe('piggyback');
  expect(events.every(e=>!e.type.includes('-'))).toBe(true);
  expect(events.every(e=>typeof e.description==='object' && e.description!==null && typeof e.description.zh==='string' && typeof e.description.en==='string' && e.description.zh.length>0 && e.description.en.length>0)).toBe(true);
});

it('pending-work reminders do not wake the model and start their next interval only after settling delivery',async()=>{
  const {world,host,bus}=await setup(true);
  await callTool(world,'bottle_write',{text:'A pending local draft.'});
  await Reflect.get(world,'checkWake').call(world);h!.clock.t+=3600000;
  await Reflect.get(world,'checkWake').call(world);
  expect(host.deferred.at(-1)?.type).toBe('bottle.reminder');
  expect(host.deferredOpts.at(-1)?.trigger).toBe('piggyback');
  await vi.advanceTimersByTimeAsync(60000);expect(bus.takeIfReady()).toBeNull();
  expect(world.pageDeps().snapshot().wake?.lanes.remind.count).toBe(0);
  h!.clock.t+=3600000;await host.deliverDeferred(world);
  expect(world.pageDeps().snapshot().wake?.lanes.remind.count).toBe(1);
  expect(world.pageDeps().snapshot().wake?.lanes.remind.nextAt).toBe(h!.clock.t+3600000);
});

it('pickup wording calculates the age of the original throw at delayed rendering, not detection time',async()=>{
  const {world,host}=await setup();
  await callTool(world,'bottle_write',{text:'Synthetic bottle.'});await world.pageDeps().send('letter');
  const letter=world.pageDeps().snapshot().sent[0];
  Reflect.get(world,'absorbLetterStates').call(world,{heldByOthers:[letter.letterId]});
  const event=host.deferred.find(e=>e.type==='bottle.status' && e.meta?.kind==='picked')!;
  h!.clock.t+=3*3600000;
  const text=await event.render();expect(text).toContain('3小时前投出的瓶子');
  expect(text).toContain('拾起时刻未知');expect(text).not.toContain('3小时前被捡起');
});
