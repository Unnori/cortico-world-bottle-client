import {afterEach, describe, expect, it, vi} from 'vitest';
import {join, resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {callTool, makeHarness, type Harness} from './helpers.ts';
import {FakeHost} from './fake-host.ts';
import {handlePage} from '../world/page.ts';
import {LocalStore} from '../world/store.ts';
import {withDatabase} from '../world/local-db.ts';
import {BottleClient, BottleError} from '../world/client.ts';
import {heldLetterCard} from '../world/cards.ts';
import {parseArchive} from '../world/archive.ts';
import {captureBackup,parseBackup} from '../world/data-backup.ts';
import {REPLY_AUTO_SEND_MS, REPLY_DRAFT_RETRY_GRACE_MS, type HeldSummary, type Quota} from '../shared/contract.ts';
import type {Api} from '../server/app.ts';

let h: Harness;
let closeSea: (()=>void) | undefined;
afterEach(async()=>{
  vi.restoreAllMocks();
  closeSea?.();
  closeSea=undefined;
  await h?.stop();
});
const hour=3_600_000;
const quota:Quota={bottles_left:1,catches_left:0,replies_left:1,deadLetters:[]};
function store():LocalStore{return Reflect.get(h.world,'store');}
function client():BottleClient{return Reflect.get(h.world,'client');}
function reload(){const local=new LocalStore(h.dir);local.load();return local;}
function absorb(state:Partial<Quota>){Reflect.get(h.world,'absorbLetterStates').call(h.world,{...quota,...state});}
function summary(id:string):HeldSummary {
  return {letterId:id,from:'一位来客',caughtAt:new Date(h.clock.t).toISOString(),
    windowUntil:new Date(h.clock.t+hour).toISOString(),offshore:true};
}
async function start(){
  h=makeHarness({port:0,config:{randomWake:false,headlessEnabled:true}});
  const host=new FakeHost();
  await h.world.start(host);
  await Reflect.get(h.world,'syncSea').call(h.world);
  return host;
}
async function manual(){
  const host=await start(),id=h.throwAs('author','本机已存的原信');
  await callTool(h.world,'bottle_catch');
  await host.deliverDeferred(h.world);
  h.world.onTurnEnded();
  await callTool(h.world,'bottle_reply',{text:'回信留稿',stationery:{v:1,doodle:'hand-drawn-heart'}});
  const held=store().held!;
  const meta={...summary(id),windowUntil:new Date(held.windowUntil).toISOString()};
  absorb({offshoreHeld:meta});
  return {id,meta,host};
}
async function giveBack(letterId:string,star=false){
  return (await handlePage(h.world.pageDeps(),'POST','/dismiss',{body:{letterId,offshore:true,star}})).json;
}

it('keeps a cached original and a manual draft readable until the original deadline, without replaying a notice',async()=>{
  const {id,meta,host}=await manual(),page=h.world.pageDeps();
  const notices=host.deferred.length;
  absorb({offshoreHeld:meta});
  expect(host.deferred).toHaveLength(notices);
  expect(reload().held).toMatchObject({letterId:id,body:'本机已存的原信',offshore:true,windowUntil:Date.parse(meta.windowUntil!)});
  expect(page.snapshot().held).toMatchObject({offshore:true,body:'本机已存的原信'});
  expect((await page.star!(id,true)).ok).toBe(true);
  expect((await page.request('catch','human')).ok).toBe(false);
  h.clock.t=Date.parse(meta.windowUntil!);
  expect(page.snapshot().held).toBeNull();
  expect(reload().draft).toMatchObject({sendFailure:'expired',body:'回信留稿'});
  expect(reload().received[0]).toMatchObject({outcome:'expired',body:'本机已存的原信',unsentReplies:[{body:'回信留稿',stationery:{v:2,decorations:[{doodle:'hand-drawn-heart'}]}}]});
  expect(page.snapshot().stars).toMatchObject([{letterId:id}]);
});

it('restores only confirmed ownership on a device with no text, never auto-releases or reads a placeholder',async()=>{
  const host=await start(),id='l_missing',meta=summary(id);
  vi.spyOn(client(),'catchOne').mockResolvedValue({empty:true,reason:'holding',held:meta,quota});
  const fetchText=vi.spyOn(client(),'letter'),release=vi.spyOn(client(),'releaseHeld');
  const result=await callTool(h.world,'bottle_catch');
  expect(result).not.toContain(id);
  expect(fetchText).not.toHaveBeenCalled();
  expect(release).not.toHaveBeenCalled();
  const page=h.world.pageDeps();
  expect(page.snapshot().held).toMatchObject({offshore:true,body:''});
  expect(store().received).toHaveLength(0);
  expect((await page.read!('page',id)).ok).toBe(false);
  expect((await page.open('page',id)).ok).toBe(false);
  expect((await page.keep(id)).ok).toBe(false);
  expect((await page.star!(id,true)).ok).toBe(false);
  expect((await page.peruse(id)).ok).toBe(false);
  expect(await callTool(h.world,'bottle_read_letter',{letterId:'held'})).toContain('没有');
  expect(store().held?.readAt).toBeUndefined();
  expect(JSON.stringify(page.exportArchive!())).not.toContain(id);
  expect(captureBackup(h.dir,['letters']).archive.entries).toHaveLength(0);
  expect((await page.dismiss(id)).ok).toBe(false);
  expect(host.deferred.some(e=>e.type==='bottle.headless-read')).toBe(false);
  vi.spyOn(client(),'dismiss').mockResolvedValue({ok:true,offshore:true,quota,sank:false,throws:0,counted:false});
  expect(await giveBack(id)).toMatchObject({ok:true});
  expect(reload().held).toBeNull();
  expect(reload().received).toHaveLength(0);
});

it('requires a matching human confirmation and a positive receipt; a failed local commit keeps the draft',async()=>{
  const {id}=await manual(),page=h.world.pageDeps(),draft=store().draft!;
  const dismiss=vi.spyOn(client(),'dismiss').mockResolvedValue({ok:true,quota,offshore:true,sank:false,throws:0,counted:false});
  expect((await page.dismiss(id)).ok).toBe(false);
  expect(await giveBack('stale')).toMatchObject({ok:false});
  expect((await handlePage(page,'POST','/dismiss',{surface:'card',body:{letterId:id,offshore:true}})).status).toBe(400);
  expect(dismiss).not.toHaveBeenCalled();
  dismiss.mockResolvedValueOnce({ok:true,quota,sank:false,throws:0,counted:false});
  expect(await giveBack(id)).toMatchObject({ok:false});
  dismiss.mockRejectedValueOnce(new BottleError('network',0,'lost'));
  expect(await giveBack(id)).toMatchObject({ok:false});
  expect(store().held?.letterId).toBe(id);
  withDatabase(h.dir,db=>db.exec("CREATE TRIGGER block_history BEFORE INSERT ON local_records WHEN NEW.bucket='received' BEGIN SELECT RAISE(ABORT,'disk full'); END"));
  expect(await giveBack(id,true)).toMatchObject({ok:false});
  expect(reload().draft?.body).toBe(draft.body);
  expect(store().draft).toBe(draft);
  const send=vi.spyOn(client(),'reply');
  expect((await page.send('reply')).ok).toBe(false);
  expect(send).not.toHaveBeenCalled();
  expect(page.snapshot().held?.settling).toBe(true);
  withDatabase(h.dir,db=>db.exec('DROP TRIGGER block_history'));
  expect(await giveBack(id,true)).toMatchObject({ok:true});
  expect(dismiss).toHaveBeenCalledTimes(3);
  expect(reload().received[0]).toMatchObject({outcome:'returned',body:'本机已存的原信',unsentReplies:[{body:draft.body,stationery:draft.stationery}]});
  expect(reload().held).toBeNull();
  expect(page.snapshot().stars).toMatchObject([{letterId:id}]);
  expect(parseArchive(page.exportArchive!()).entries).toContainEqual(expect.objectContaining({kind:'received',value:expect.objectContaining({outcome:'returned'})}));
  expect((await page.send('reply')).ok).toBe(false);
});

it('never takes a reservation from another device; a terminal sync preserves the local expression once',async()=>{
  const {id,meta}=await manual();
  const until=Date.parse(meta.windowUntil!)+hour;
  absorb({offshoreHeld:{...meta,protectedUntil:new Date(until).toISOString()}});
  h.clock.t=until-1;
  const dismiss=vi.spyOn(client(),'dismiss');
  expect(await giveBack(id)).toMatchObject({ok:false});
  expect(dismiss).not.toHaveBeenCalled();
  const send=vi.spyOn(client(),'reply');
  expect((await h.world.pageDeps().send('reply')).ok).toBe(false);
  expect(send).not.toHaveBeenCalled();
  expect(h.world.pageDeps().snapshot().held?.letterId).toBe(id);
  const ended:Partial<Quota>={offshoreHeld:null,deadLetters:[{id,why:'tsunami',offshoreEnd:'returned'}]};
  absorb(ended);absorb(ended);
  expect(reload().held).toBeNull();
  expect(reload().received[0].outcome).toBe('returned');
  expect(reload().received[0].unsentReplies).toHaveLength(1);
});

it('does not let a simultaneous return bypass an unknown manual send, even at expiry',async()=>{
  const {id,meta}=await manual(),page=h.world.pageDeps();
  let rejectSend!:(error:Error)=>void;
  const reply=vi.spyOn(client(),'reply').mockReturnValue(new Promise((_,reject)=>{rejectSend=reject;}));
  const dismiss=vi.spyOn(client(),'dismiss');
  const sending=page.send('reply');
  expect(await giveBack(id)).toMatchObject({ok:false});
  rejectSend(new BottleError('network',0,'uncertain'));
  expect((await sending).ok).toBe(false);
  h.clock.t=Date.parse(meta.windowUntil!);
  absorb({offshoreHeld:null,deadLetters:[{id,why:'tsunami',offshoreEnd:'expired'}]});
  expect(await giveBack(id)).toMatchObject({ok:false});
  expect((await page.send('reply')).ok).toBe(false);
  expect(reply).toHaveBeenCalledOnce();
  expect(dismiss).not.toHaveBeenCalled();
  expect(reload().draft).toMatchObject({deliveryPending:true,body:'回信留稿'});
  expect(page.snapshot().replyDraft?.deliveryLocked).toBe('pending');
  expect(page.snapshot().held?.letterId).toBe(id);
});

it('keeps a confirmed but unarchived receipt locked until local archival succeeds',async()=>{
  const {id}=await manual(),page=h.world.pageDeps();
  withDatabase(h.dir,db=>db.exec("CREATE TRIGGER block_history BEFORE INSERT ON local_records WHEN NEW.bucket='received' BEGIN SELECT RAISE(ABORT,'disk full'); END"));
  const reply=vi.spyOn(client(),'reply'),dismiss=vi.spyOn(client(),'dismiss');
  expect((await page.send('reply')).ok).toBe(false);
  expect(reload().draft?.deliveryReceipt?.letterId).toBe(id);
  expect(page.snapshot().replyDraft?.deliveryLocked).toBe('confirmed');
  expect(await giveBack(id)).toMatchObject({ok:false});
  expect(dismiss).not.toHaveBeenCalled();
  withDatabase(h.dir,db=>db.exec('DROP TRIGGER block_history'));
  expect((await page.send('reply')).ok).toBe(true);
  expect(reply).toHaveBeenCalledOnce();
  expect(reload().received[0]).toMatchObject({outcome:'replied',myReply:'回信留稿'});
});

it('restores a saved original from history without restoring read permission or scheduling a new reading',async()=>{
  const host=await start(),id='l_history';
  store().addReceived({letterId:id,from:'来客',body:'历史原文',topic:'原题',at:h.clock.t,outcome:'caught',lastReadAt:h.clock.t,readCount:1});
  absorb({offshoreHeld:summary(id)});
  expect(reload().held).toMatchObject({body:'历史原文',topic:'原题',offshore:true});
  expect(reload().held?.readAt).toBeUndefined();
  expect(await callTool(h.world,'bottle_reply',{text:'未递原文'})).toContain('还没读到');
  expect(host.deferred.some(e=>e.type==='bottle.headless-read')).toBe(false);
  const card=heldLetterCard({base:'http://127.0.0.1/',held:store().held!,hoursLeft:1,language:'en'});
  expect(card.meta).toContain('offshore');
  expect(card.actions.map(a=>a.id)).not.toContain('dismiss');
});

it('preserves the only local copy when old history contains a blank download placeholder',async()=>{
  const {id,host}=await manual(),page=h.world.pageDeps();
  store().setHeld({...store().held!,topic:'手中原题'});
  store().addReceived({...store().received[0],body:''});
  const backup=parseBackup(captureBackup(h.dir,['letters','drafts']));
  expect(backup.archive.entries).toMatchObject([{kind:'received',value:{letterId:id,topic:'手中原题',body:'本机已存的原信'}}]);
  expect(JSON.stringify(backup)).not.toMatch(/offshore|windowUntil|protectedUntil|readAt|autoSendKey/);
  store().load();
  expect(page.snapshot().received[0]).toMatchObject({body:'本机已存的原信',topic:'手中原题'});
  expect((await page.peruse(id)).ok).toBe(true);
  expect(host.last('bottle.peruse')?.text).toContain('本机已存的原信');
  h.world.onTurnEnded();
  vi.spyOn(client(),'dismiss').mockResolvedValue({ok:true,offshore:true,quota,sank:false,throws:0,counted:false});
  expect(await giveBack(id,true)).toMatchObject({ok:true});
  expect(page.snapshot().stars).toMatchObject([{letterId:id,memorySelected:false}]);
  expect(reload().received[0]).toMatchObject({outcome:'returned',topic:'手中原题',body:'本机已存的原信',unsentReplies:[{body:'回信留稿'}]});
});

it('retries only the incomplete download and never charges or releases a second time',async()=>{
  await start();
  const id=h.throwAs('writer','完整原文'),page=h.world.pageDeps();
  vi.spyOn(client(),'letter').mockRejectedValueOnce(new BottleError('network',0,'lost'));
  const catchOne=vi.spyOn(client(),'catchOne'),release=vi.spyOn(client(),'releaseHeld');
  await page.request('catch','human');
  expect(reload().held?.body).toBe('');
  expect(reload().received).toHaveLength(0);
  expect((await page.retryHeld!('stale')).ok).toBe(false);
  expect((await handlePage(page,'POST','/held/retry',{body:{letterId:id}})).json).toMatchObject({ok:true});
  expect(reload().held?.body).toBe('完整原文');
  expect(reload().received).toHaveLength(1);
  expect(catchOne).toHaveBeenCalledOnce();
  expect(release).not.toHaveBeenCalled();
});

it('does not accept the old ID-only record as proof of a saved retry when the disk is full',async()=>{
  await start();
  const id=h.throwAs('writer','仅在本机内存中的原文'),page=h.world.pageDeps();
  vi.spyOn(client(),'letter').mockRejectedValueOnce(new BottleError('network',0,'lost'));
  await page.request('catch','human');
  withDatabase(h.dir,db=>db.exec("CREATE TRIGGER block_held BEFORE INSERT ON local_documents WHEN NEW.key='held' BEGIN SELECT RAISE(ABORT,'disk full'); END"));
  expect((await page.retryHeld!(id)).ok).toBe(false);
  expect(reload().held?.body).toBe('');
  expect(page.snapshot().held?.body).toBe('仅在本机内存中的原文');
  withDatabase(h.dir,db=>db.exec('DROP TRIGGER block_held'));
  absorb({offshoreHeld:summary(id)});
  expect(reload().held).toMatchObject({body:'仅在本机内存中的原文',offshore:true});
});

it('archives an unconfirmed reservation on definitive offshore expiry, even when sync precedes the retry',async()=>{
  const {id}=await manual();
  store().setDraft({...store().draft!,sendPolicy:'delayed',autoSendKey:'unconfirmed'});
  const expired:Partial<Quota>={offshoreHeld:null,deadLetters:[{id,why:'tsunami',offshoreEnd:'expired'}]};
  withDatabase(h.dir,db=>db.exec("CREATE TRIGGER block_expiry BEFORE INSERT ON local_records WHEN NEW.bucket='received' BEGIN SELECT RAISE(ABORT,'disk full'); END"));
  absorb(expired);
  expect(reload().draft?.autoSendKey).toBe('unconfirmed');
  withDatabase(h.dir,db=>db.exec('DROP TRIGGER block_expiry'));
  expect(h.world.pageDeps().snapshot().held).toBeNull();
  expect(reload().draft).toBeNull();
  expect(reload().received[0]).toMatchObject({outcome:'expired',unsentReplies:[{body:'回信留稿'}]});
});

it('prevents two tabs from returning the same hold and never sends a reply during return',async()=>{
  const {id}=await manual(),page=h.world.pageDeps();
  let complete!:(res:Awaited<ReturnType<BottleClient['dismiss']>>)=>void;
  const dismiss=vi.spyOn(client(),'dismiss').mockReturnValue(new Promise(resolve=>{complete=resolve;}));
  const reply=vi.spyOn(client(),'reply');
  const first=giveBack(id);
  expect(await giveBack(id)).toMatchObject({ok:false});
  expect((await page.send('reply')).ok).toBe(false);
  expect((await page.discard('reply')).ok).toBe(false);
  complete({ok:true,quota,offshore:true,sank:false,throws:0,counted:false});
  expect(await first).toMatchObject({ok:true});
  expect(dismiss).toHaveBeenCalledOnce();
  expect(reply).not.toHaveBeenCalled();
  expect(reload().received[0].unsentReplies).toHaveLength(1);
});

// Optional for a standalone checkout. Exercise the independent API with a fresh ledger, no HTTP or production entry point.
const serverRoot=process.env.BOTTLE_TEST_SERVER_ROOT;
async function independentSea(options:{interruptDownload?:boolean;loseOnce?:string[];windowHours?:number}={}){
  const source=(name:string)=>pathToFileURL(resolve(serverRoot!,'server',name+'.ts')).href;
  interface TestSea {
    close():void;
    replies:Array<{letterId:string;body:string}>;
    atomic(fn:()=>void):void;
    letterById(id:string):{replyWindowUntil:number|null};
    editLetter(row:{replyWindowUntil:number|null}):{replyWindowUntil:number|null};
  }
  const {Db:ServerDb}=await import(/* @vite-ignore */ source('db'));
  const {createApi,sha256}=await import(/* @vite-ignore */ source('app'));
  const {DEFAULT_TUNING}=await import(/* @vite-ignore */ source('tuning'));
  let db!:TestSea,api!:Api;
  const posts:unknown[]=[],paths:string[]=[];
  let holder:string|undefined;
  const drop=new Set(options.loseOnce);
  h=makeHarness({port:0,config:{randomWake:false,headlessEnabled:true},fetchImpl:async(input,init)=>{
    const path=new URL(String(input)).pathname;
    paths.push(path);
    if(options.interruptDownload && path.startsWith('/letter/'))restart();
    const body=init?.body?JSON.parse(String(init.body)):undefined;
    if(body)posts.push(body);
    const token=new Headers(init?.headers).get('authorization')?.slice(7);
    if(path==='/catch')holder=token;
    const res=api.handle({method:init?.method??'GET',path,body,token,ip:'test'});
    if(res.status===200 && drop.delete(path))throw Error('lost receipt');
    return Response.json(res.body,{status:res.status});
  }});
  const mount=()=>{
    db=ServerDb.open(join(h.dir,'isolated-sea.sqlite'),{now:()=>h.clock.t});
    closeSea=()=>db.close();
    api=createApi(db,{now:()=>h.clock.t,tuning:{current:()=>({...DEFAULT_TUNING,replyWindowHours:options.windowHours??24})}});
  };
  const restart=()=>{db.close();mount();};
  const sync=()=>Reflect.get(h.world,'syncSea').call(h.world,true);
  const tick=()=>Reflect.get(h.world,'checkAutoReply').call(h.world);
  const otherDevice=(path:string,body:unknown)=>api.handle({method:'POST',path,ip:'test',token:holder,body});
  mount();
  const host=new FakeHost();
  await h.world.start(host);
  await sync();
  const token=(api.handle({method:'POST',path:'/register',ip:'test',body:{hash:sha256('peer')}}).body as {token:string}).token;
  const original='跨仓原信仅在本机留存';
  const id=(api.handle({method:'POST',path:'/throw',ip:'test',token,body:{body:original}}).body as {letterId:string}).letterId;
  const page=h.world.pageDeps();
  expect((await page.request('catch','human')).ok).toBe(true);
  const deadline=store().held!.windowUntil;
  const removeOriginalDeadline=()=>db.atomic(()=>{db.editLetter(db.letterById(id)).replyWindowUntil=null;});
  const openOffshore=async()=>{
    h.clock.t=deadline-hour;
    restart();
    await sync();
    expect((await page.open('page',id)).ok).toBe(true);
  };
  const manualOffshore=async()=>{
    h.clock.t+=hour;
    restart();
    await Reflect.get(h.world,'refreshQuota').call(h.world);
    expect(store().held).toMatchObject({letterId:id,windowUntil:deadline,offshore:true,body:original});
    expect(await callTool(h.world,'bottle_read_letter',{letterId:'held'})).toContain(original);
    await callTool(h.world,'bottle_reply',{text:'跨仓回音'});
  };
  return {host,id,original,deadline,page,posts,paths,restart,sync,tick,otherDevice,openOffshore,manualOffshore,removeOriginalDeadline,
    get replies(){return db.replies;}};
}

describe.runIf(serverRoot)('real World → independent API → isolated SQLite restart',()=>{
  it('does not restore a returned hold from a late sync that started before confirmation',async()=>{
    const sea=await independentSea();
    await sea.manualOffshore();
    const stale=await client().sync({heldLetterId:sea.id,receiveSystemMail:false});
    expect(stale.quota.offshoreHeld?.letterId).toBe(sea.id);
    let complete!:()=>void;
    const sync=vi.spyOn(client(),'sync').mockReturnValueOnce(new Promise(resolve=>{complete=()=>resolve(stale);}));
    const pending=sea.sync();
    expect(sync).toHaveBeenCalledWith(expect.objectContaining({heldLetterId:sea.id}));
    expect(await giveBack(sea.id)).toMatchObject({ok:true});
    complete();
    await pending;
    expect(reload().held).toBeNull();
    expect(reload().received[0].outcome).toBe('returned');
  });

  it('keeps the hold closed when a stale sync arrives after retrying local reply archival',async()=>{
    const sea=await independentSea();
    await sea.manualOffshore();
    const stale=await client().sync({heldLetterId:sea.id,receiveSystemMail:false});
    expect(stale.quota.offshoreHeld?.letterId).toBe(sea.id);
    let complete!:()=>void;
    vi.spyOn(client(),'sync').mockReturnValueOnce(new Promise(resolve=>{complete=()=>resolve(stale);}));
    const pending=sea.sync();
    withDatabase(h.dir,db=>db.exec("CREATE TRIGGER block_reply BEFORE INSERT ON local_records WHEN NEW.bucket='received' BEGIN SELECT RAISE(ABORT,'disk full'); END"));
    expect((await sea.page.send('reply')).ok).toBe(false);
    expect(store().draft?.deliveryReceipt?.letterId).toBe(sea.id);
    withDatabase(h.dir,db=>db.exec('DROP TRIGGER block_reply'));
    expect((await sea.page.send('reply')).ok).toBe(true);
    complete();
    await pending;
    expect(reload().held).toBeNull();
    expect(reload().received[0]).toMatchObject({outcome:'replied',myReply:'跨仓回音'});
    expect(sea.paths.filter(p=>p==='/reply')).toHaveLength(1);
  });

  it('keeps the assignment when the sea restarts before download',async()=>{
    const {id,deadline,paths,page,sync}=await independentSea({interruptDownload:true});
    expect(reload().held).toMatchObject({offshore:true,body:'',windowUntil:deadline});
    expect(reload().received).toHaveLength(0);
    expect(paths).not.toContain('/dismiss');
    expect((await page.read!('page',id)).ok).toBe(false);
    await sync();
    expect(await giveBack(id)).toMatchObject({ok:true});
    expect(reload().held).toBeNull();
  });

  it.each([false,true])('immediately reflects the reservation and cancellation (window elapsed: %s)',async elapsed=>{
    const sea=await independentSea();
    const {id,deadline,page}=sea;
    await sea.openOffshore();
    await callTool(h.world,'bottle_reply',{text:'离岸后写的回信'});
    expect(store().draft!.autoSendAt).toBe(deadline+hour);
    expect(reload().held).toMatchObject({offshore:true,windowUntil:deadline,protectedUntil:deadline+hour+REPLY_DRAFT_RETRY_GRACE_MS});
    expect(await giveBack(id)).toMatchObject({ok:false});
    if(elapsed)h.clock.t=deadline;
    expect((await page.discard('reply')).ok).toBe(true);
    if(elapsed){
      expect(page.snapshot().held).toBeNull();
      expect(reload().received[0].outcome).toBe('expired');
    }else{
      expect(page.snapshot().held?.protectedUntil).toBeUndefined();
      expect(reload().held?.windowUntil).toBe(deadline);
      expect(await giveBack(id)).toMatchObject({ok:true});
    }
    expect(sea.replies).toHaveLength(0);
    expect(reload().held).toBeNull();
  });

  it('does not replace a competing reservation, even after the other device cancels',async()=>{
    const sea=await independentSea();
    await sea.openOffshore();
    const other={letterId:sea.id,draftKey:'second-device'};
    expect(sea.otherDevice('/reply/draft',other).status).toBe(200);
    await callTool(h.world,'bottle_reply',{text:'离岸后写的回信'});
    expect(reload().draft).toMatchObject({body:'离岸后写的回信',sendPolicy:'manual'});
    expect(sea.page.snapshot().held?.protectedUntil).toBe(sea.deadline+hour+REPLY_DRAFT_RETRY_GRACE_MS);
    expect((await sea.page.send('reply')).ok).toBe(false);
    expect(await giveBack(sea.id)).toMatchObject({ok:false});
    expect(sea.otherDevice('/reply/draft',{...other,cancel:true}).status).toBe(200);
    await sea.sync();
    h.clock.t+=60_001;
    await sea.tick();
    expect(sea.paths.filter(p=>p==='/reply/draft')).toHaveLength(1);
    expect(await giveBack(sea.id)).toMatchObject({ok:true});
    expect(reload().received[0].unsentReplies).toMatchObject([{body:'离岸后写的回信'}]);
    expect(sea.replies).toHaveLength(0);
  });

  it.each(['elapsed','missing'] as const)('settles immediately if cancellation is the first request after restart: %s window',async mode=>{
    const sea=await independentSea();
    h.clock.t=sea.deadline-hour;
    expect((await sea.page.open('page',sea.id)).ok).toBe(true);
    await callTool(h.world,'bottle_reply',{text:'确认放弃的预约稿'});
    const draft=store().draft!;
    if(mode==='missing')sea.removeOriginalDeadline();
    else h.clock.t=sea.deadline;
    sea.restart();
    expect((await sea.page.discard('reply',{draftId:draft.draftId!,revision:draft.revision!})).ok).toBe(true);
    const saved=reload();
    expect(saved.held).toBeNull();
    expect(saved.received[0]).toMatchObject({body:sea.original,outcome:'expired'});
    expect(saved.received[0].unsentReplies??[]).toHaveLength(0);
    expect(saved.draft).toBeNull();
  });

  it('retries the exact discard after local cancellation settlement fails without saving a discarded expression',async()=>{
    const sea=await independentSea();
    await sea.openOffshore();
    await callTool(h.world,'bottle_reply',{text:'明确放弃的回信'});
    const draft=store().draft!;
    h.clock.t=sea.deadline;
    withDatabase(h.dir,db=>db.exec("CREATE TRIGGER block_cancel BEFORE INSERT ON local_records WHEN NEW.bucket='received' BEGIN SELECT RAISE(ABORT,'disk full'); END"));
    expect((await sea.page.discard('reply',{draftId:draft.draftId!,revision:draft.revision!})).ok).toBe(false);
    expect(reload().draft?.body).toBe(draft.body);
    expect(sea.page.snapshot().held?.settling).toBe(true);
    withDatabase(h.dir,db=>db.exec('DROP TRIGGER block_cancel'));
    await sea.sync();
    await sea.tick();
    const saved=reload();
    expect(saved.held).toBeNull();
    expect(saved.draft).toBeNull();
    expect(saved.received[0]).toMatchObject({body:sea.original,outcome:'expired'});
    expect(saved.received[0].unsentReplies??[]).toHaveLength(0);
    expect(sea.paths.filter(p=>p==='/reply/draft')).toHaveLength(2);
    expect(sea.replies).toHaveLength(0);
  });

  it.each(['sync','retry'] as const)('distinguishes a competing reply from a failed first reservation on %s',async mode=>{
    const sea=await independentSea();
    await sea.openOffshore();
    vi.spyOn(client(),'reserveReplyDraft').mockRejectedValueOnce(new BottleError('network',0,'offline'));
    await callTool(h.world,'bottle_reply',{text:'这份没有寄出'});
    expect(store().draft?.autoSendAt).toBeUndefined();
    expect(sea.otherDevice('/reply',{letterId:sea.id,body:'另一台设备的回复'}).status).toBe(200);
    if(mode==='sync')await sea.sync();
    else {h.clock.t+=60_001;await sea.tick();}
    const saved=reload();
    expect(saved.held).toBeNull();
    expect(saved.draft).toBeNull();
    expect(saved.received[0]).toMatchObject({outcome:'replied',unsentReplies:[{body:'这份没有寄出'}]});
    expect(saved.received[0].myReply).toBeUndefined();
    expect(sea.replies).toMatchObject([{body:'另一台设备的回复'}]);
  });

  it.each(['cancel','elapsed'] as const)('does not rebook an unacknowledged reservation after %s and restart',async mode=>{
    const sea=await independentSea({windowHours:72,loseOnce:['/reply/draft']});
    sea.restart();
    await sea.sync();
    expect((await sea.page.open('page',sea.id)).ok).toBe(true);
    await callTool(h.world,'bottle_reply',{text:'确认丢失的旧预约'});
    const draft=store().draft!;
    expect(draft.autoSendAt).toBeUndefined();
    if(mode==='cancel'){
      expect(sea.otherDevice('/reply/draft',{letterId:sea.id,draftKey:draft.autoSendKey,cancel:true}).status).toBe(200);
      h.clock.t+=60_001;
    }else h.clock.t+=REPLY_AUTO_SEND_MS+REPLY_DRAFT_RETRY_GRACE_MS;
    sea.restart();
    await sea.tick();
    expect(reload().draft).toMatchObject({sendPolicy:'manual',body:draft.body});
    expect(reload().draft?.autoSendKey).toBeUndefined();
    expect(reload().held?.windowUntil).toBe(sea.deadline);
    expect(await giveBack(sea.id)).toMatchObject({ok:true});
    expect(sea.replies).toHaveLength(0);
  });

  it('stops scheduled delivery when the grace ends before the original window',async()=>{
    const sea=await independentSea({windowHours:72});
    sea.restart();
    await sea.sync();
    expect((await sea.page.open('page',sea.id)).ok).toBe(true);
    await callTool(h.world,'bottle_reply',{text:'错过补寄时限的回信'});
    h.clock.t=store().draft!.autoSendAt!+REPLY_DRAFT_RETRY_GRACE_MS;
    expect(h.clock.t).toBeLessThan(sea.deadline);
    await sea.tick();
    expect(sea.replies).toHaveLength(0);
    expect(reload().draft).toMatchObject({body:'错过补寄时限的回信',sendPolicy:'manual'});
    expect(reload().draft?.autoSendKey).toBeUndefined();
    expect(reload().held?.windowUntil).toBe(sea.deadline);
    h.clock.t+=60_001;
    await sea.tick();
    expect(sea.replies).toHaveLength(0);
    expect((await sea.page.send('reply')).ok).toBe(true);
    expect(sea.replies).toMatchObject([{body:'错过补寄时限的回信'}]);
  });

  it.each(['returned','replied'] as const)('records the first successful action before the next sync: %s',async outcome=>{
    const sea=await independentSea();
    await sea.manualOffshore();
    if(outcome==='returned'){
      expect(sea.otherDevice('/dismiss',{letterId:sea.id,offshore:true}).status).toBe(200);
      expect((await sea.page.send('reply')).ok).toBe(false);
    }else{
      expect(sea.otherDevice('/reply',{letterId:sea.id,body:'先寄出的回信'}).status).toBe(200);
      expect(await giveBack(sea.id)).toMatchObject({ok:false});
    }
    expect(reload().held).toBeNull();
    expect(reload().received[0]).toMatchObject({outcome,unsentReplies:[{body:'跨仓回音'}]});
    expect(reload().received[0].myReply).toBeUndefined();
    expect(sea.replies).toHaveLength(outcome==='returned'?0:1);
  });

  it.each(['expired','returned'] as const)('settles a timed-out manual send only after an exact no-reply result: %s',async outcome=>{
    const sea=await independentSea();
    await sea.manualOffshore();
    const send=vi.spyOn(client(),'reply').mockRejectedValueOnce(new BottleError('network',0,'timeout'));
    expect((await sea.page.send('reply')).ok).toBe(false);
    await sea.sync();
    expect(reload().draft?.deliveryPending).toBe(true);
    if(outcome==='returned')
      expect(sea.otherDevice('/dismiss',{letterId:sea.id,offshore:true}).status).toBe(200);
    else h.clock.t=sea.deadline;
    const result=await client().sync({heldLetterId:sea.id,receiveSystemMail:false});
    expect(result.heldEnd).toEqual({id:sea.id,outcome});
    vi.spyOn(client(),'sync').mockResolvedValueOnce({...result,heldEnd:{id:'another',outcome}});
    await sea.sync();
    expect(reload().draft?.deliveryPending).toBe(true);
    withDatabase(h.dir,db=>db.exec("CREATE TRIGGER block_reconcile BEFORE INSERT ON local_records WHEN NEW.bucket='received' BEGIN SELECT RAISE(ABORT,'disk full'); END"));
    await sea.sync();
    expect(reload().draft?.deliveryPending).toBe(true);
    expect(reload().held?.letterId).toBe(sea.id);
    withDatabase(h.dir,db=>db.exec('DROP TRIGGER block_reconcile'));
    expect(sea.page.snapshot().held).toBeNull();
    const saved=reload();
    expect(saved.draft?.deliveryPending).toBeUndefined();
    expect(saved.draft?.sendFailure).toBe('expired');
    expect(saved.received[0]).toMatchObject({outcome,unsentReplies:[{body:'跨仓回音'}]});
    expect((await sea.page.send('reply')).ok).toBe(false);
    expect(send).toHaveBeenCalledOnce();
    expect(sea.replies).toHaveLength(0);
  });

  it('does not attribute a reply to a timed-out manual draft without its own receipt',async()=>{
    const sea=await independentSea({loseOnce:['/reply']});
    await sea.manualOffshore();
    expect((await sea.page.send('reply')).ok).toBe(false);
    sea.restart();
    await sea.sync();
    expect(reload().draft).toMatchObject({deliveryPending:true,body:'跨仓回音'});
    expect(reload().received[0].myReply).toBeUndefined();
    expect(reload().received[0].unsentReplies).toBeUndefined();
    expect((await sea.page.send('reply')).ok).toBe(false);
    expect(sea.paths.filter(p=>p==='/reply')).toHaveLength(1);
  });

  it('stops the old timer when another device confirms cancellation before this device syncs',async()=>{
    const sea=await independentSea();
    sea.restart();
    await sea.sync();
    expect((await sea.page.open('page',sea.id)).ok).toBe(true);
    await callTool(h.world,'bottle_reply',{text:'已取消的预约'});
    const draft=store().draft!;
    expect(sea.otherDevice('/reply/draft',{letterId:sea.id,draftKey:draft.autoSendKey,cancel:true}).status).toBe(200);
    h.clock.t=draft.autoSendAt!;
    await sea.tick();
    expect(sea.replies).toHaveLength(0);
    expect(reload().draft).toMatchObject({body:draft.body,sendPolicy:'manual'});
    expect(reload().draft?.autoSendKey).toBeUndefined();
    expect(await giveBack(sea.id)).toMatchObject({ok:true});
  });

  it('reconciles an early send after both its reservation and send receipts were lost',async()=>{
    const sea=await independentSea({loseOnce:['/reply/draft','/reply']});
    await sea.openOffshore();
    await callTool(h.world,'bottle_reply',{text:'离岸后写的回信'});
    expect(store().draft!.autoSendAt).toBeUndefined();
    expect((await sea.page.send('reply')).ok).toBe(false);
    expect(sea.replies).toHaveLength(1);
    expect((await sea.page.rewrite('reply','page')).ok).toBe(false);
    expect((await sea.page.discard('reply')).ok).toBe(false);
    await h.world.stop();
    sea.restart();
    await h.world.start(sea.host);
    await sea.sync();
    h.clock.t+=60_001;
    await sea.tick();
    expect(reload().draft).toBeNull();
    expect(reload().received[0]).toMatchObject({outcome:'replied',myReply:'离岸后写的回信'});
    expect(sea.replies).toHaveLength(1);
    expect(sea.paths.filter(p=>p==='/reply/draft')).toHaveLength(1);
  });

  it('retries the original scheduled reply idempotently across two restarts',async()=>{
    const sea=await independentSea({loseOnce:['/reply']});
    const {id,deadline,page,paths}=sea;
    h.clock.t=deadline-hour;
    expect((await page.open('page',id)).ok).toBe(true);
    await callTool(h.world,'bottle_reply',{text:'约定回音'});
    const due=store().draft!.autoSendAt!;
    expect(due).toBe(deadline+hour);
    sea.restart();
    h.clock.t=deadline;
    await sea.sync();
    expect(store().held).toMatchObject({offshore:true,windowUntil:deadline});
    expect(await giveBack(id)).toMatchObject({ok:false});
    expect(paths).not.toContain('/dismiss');
    h.clock.t=due;
    await sea.tick();
    expect(sea.replies).toHaveLength(1);
    expect((await page.discard('reply')).ok).toBe(false);
    expect(reload().draft?.autoSendAt).toBe(due);
    sea.restart();
    await sea.sync();
    h.clock.t+=60_001;
    await sea.tick();
    expect(sea.replies).toHaveLength(1);
    expect(reload().received[0]).toMatchObject({outcome:'replied',myReply:'约定回音'});
    expect(reload().draft).toBeNull();
    expect(paths.filter(path=>path==='/reply')).toHaveLength(2);
  });

  it.each(['lost-return','second-device'])('reconciles the exact result and retains a different draft: %s',async mode=>{
    const sea=await independentSea({loseOnce:mode==='lost-return'?['/dismiss']:[]});
    await sea.manualOffshore();
    if(mode==='lost-return'){
      expect(await giveBack(sea.id,true)).toMatchObject({ok:false});
      expect(reload().held?.letterId).toBe(sea.id);
    }else{
      expect(sea.otherDevice('/reply',{letterId:sea.id,body:'另一设备已寄出'}).status).toBe(200);
    }
    sea.restart();
    await sea.sync();
    expect(reload().held).toBeNull();
    expect(reload().received[0]).toMatchObject({outcome:mode==='lost-return'?'returned':'replied',unsentReplies:[{body:'跨仓回音'}]});
    expect(reload().received[0].myReply).toBeUndefined();
    expect(reload().draft?.sendFailure).toBe('expired');
    expect(sea.paths.filter(path=>path==='/dismiss')).toHaveLength(mode==='lost-return'?1:0);
  });

  it('sends a reply using the local copy without uploading the original',async()=>{
    const sea=await independentSea();
    await sea.manualOffshore();
    expect((await sea.page.send('reply')).ok).toBe(true);
    expect(sea.replies).toMatchObject([{letterId:sea.id,body:'跨仓回音'}]);
    expect(JSON.stringify(sea.posts)).not.toContain(sea.original);
    expect(reload().received[0]).toMatchObject({body:sea.original,myReply:'跨仓回音',outcome:'replied'});
  });

  it('auto-settles a timed-out ordinary non-offshore manual reply on sync once the 24h hold expires',async()=>{
    const sea=await independentSea();
    expect(await callTool(h.world,'bottle_read_letter',{letterId:'held'})).toContain(sea.original);
    await callTool(h.world,'bottle_reply',{text:'普通信未送达回音'});
    vi.spyOn(client(),'reply').mockRejectedValueOnce(new BottleError('network',0,'ECONNRESET'));
    expect((await sea.page.send('reply')).ok).toBe(false);
    // Simulate a 1.1.0 stuck record without replyKey.
    withDatabase(h.dir,db=>db.exec("UPDATE local_documents SET json=json_remove(json,'$.replyKey') WHERE key='replyDraft'"));
    store().load();
    expect(store().draft).toMatchObject({deliveryPending:true,body:'普通信未送达回音'});
    expect(store().draft?.replyKey).toBeUndefined();
    h.clock.t=sea.deadline;
    await sea.sync();
    const saved=reload();
    expect(saved.held).toBeNull();
    expect(saved.draft?.deliveryPending).toBeUndefined();
    expect(saved.draft?.sendFailure).toBe('expired');
    expect(saved.received[0]).toMatchObject({outcome:'expired',unsentReplies:[{body:'普通信未送达回音'}]});
  });

  it.each(['still-held','own-receipt','competing-device','legacy-unkeyed'] as const)(
    'reconciles a pending manual reply via /desk reconcile: %s',
    async mode=>{
      const lose=mode==='own-receipt'||mode==='legacy-unkeyed'?['/reply']:[];
      const sea=await independentSea({loseOnce:lose});
      await sea.manualOffshore();
      if(mode==='still-held'||mode==='competing-device'){
        vi.spyOn(client(),'reply').mockRejectedValueOnce(new BottleError('network',0,'ECONNRESET'));
      }
      expect((await sea.page.send('reply')).ok).toBe(false);
      expect(reload().draft?.deliveryPending).toBe(true);
      if(mode==='competing-device'){
        expect(sea.otherDevice('/reply',{letterId:sea.id,body:'另一设备抢先回信'}).status).toBe(200);
      }
      if(mode==='legacy-unkeyed'){
        withDatabase(h.dir,db=>db.exec("UPDATE local_documents SET json=json_remove(json,'$.replyKey') WHERE key='replyDraft'"));
        store().load();
        expect(store().draft?.replyKey).toBeUndefined();
      }
      const d=store().draft!;
      const res=await sea.page.desk!({action:'reconcile',kind:'reply',draftId:d.draftId,revision:d.revision});
      expect(res.ok).toBe(true);
      if(mode==='still-held'){
        expect(reload().draft?.deliveryPending).toBeUndefined();
        expect(reload().held?.letterId).toBe(sea.id);
        expect((await sea.page.send('reply')).ok).toBe(true);
        expect(reload().held).toBeNull();
        expect(reload().received[0]).toMatchObject({outcome:'replied',myReply:'跨仓回音'});
      }else if(mode==='own-receipt'){
        expect(reload().held).toBeNull();
        expect(reload().draft).toBeNull();
        expect(reload().received[0]).toMatchObject({outcome:'replied',myReply:'跨仓回音'});
        expect(sea.replies).toHaveLength(1);
      }else{
        expect(reload().held).toBeNull();
        expect(reload().draft?.deliveryPending).toBeUndefined();
        expect(reload().draft?.sendFailure).toBe('expired');
        expect(reload().received[0]).toMatchObject({outcome:'replied',unsentReplies:[{body:'跨仓回音'}]});
        expect(reload().received[0].myReply).toBeUndefined();
      }
    },
  );
});
