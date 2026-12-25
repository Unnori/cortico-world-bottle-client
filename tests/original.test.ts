import {copyFileSync,mkdirSync,unlinkSync,writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {gzipSync} from 'node:zlib';
import {afterEach,describe,expect,it,vi} from 'vitest';
import type {Api} from '../server/app.ts';
import type {OriginalLookup,Stationery,ThrowRes} from '../shared/contract.ts';
import type {BottleClient} from '../world/client.ts';
import {captureBackup} from '../world/data-backup.ts';
import {LOCAL_DB_NAME,readLocalDocument,recordRows,withDatabase} from '../world/local-db.ts';
import {successorId} from '../world/original.ts';
import {handlePage} from '../world/page.ts';
import {replyAccount} from '../world/reply-landing.ts';
import {LocalStore,type LocalDraft} from '../world/store.ts';
import {FakeHost} from './fake-host.ts';
import {callTool,makeHarness,type Harness} from './helpers.ts';

const rigs:Harness[]=[],closers:Array<()=>void>=[];
const store=(h:Harness)=>Reflect.get(h.world,'store') as LocalStore;
const slots=(h:Harness)=>readLocalDocument(join(h.dir,'bottle-draft.json'));
const reload=(h:Harness)=>{const local=new LocalStore(h.dir);local.load();return local;};
const sync=(h:Harness,force=true):Promise<void>=>Reflect.get(h.world,'syncSea').call(h.world,force);
const page=(h:Harness)=>h.world.pageDeps();
const sent=(h:Harness,id:string)=>page(h).snapshot().sent.find(row=>row.letterId===id);
const sql=(h:Harness,text:string)=>withDatabase(h.dir,db=>db.exec(text));
const paper:Stationery={v:2,paper:'grid',paperColor:'#ffeabb',decorations:[
  {doodle:'rain-cloud',color:'#456789',x:15,y:20,width:25,rotation:30,opacity:.3,layer:'behind',z:1},
  {doodle:'paper-plane',color:'#995566',x:80,y:85,width:15,rotation:-10,opacity:.25,layer:'front',z:0,flipX:true},
]};
const text={body:'海边只记得编号，不记得这行字。',topic:'一朵云',stationery:paper};
const root=process.env.BOTTLE_TEST_SERVER_ROOT;
const cast=(h:Harness,id:string,price:'free'|'charged'='free')=>page(h).repost!(id,'page',price);
afterEach(async()=>{
  for(const close of closers.splice(0))close();
  for(const h of rigs.splice(0))await h.stop();
  vi.restoreAllMocks();
});

function draft(h:Harness,extra:Partial<LocalDraft>={}){
  store(h).setLetterDraft({kind:'letter',at:h.clock.t,...text,...extra});
  return store(h).letterDraft!;
}
function send(h:Harness,d=draft(h)){
  return page(h).send('letter',{draftId:d.draftId!,revision:d.revision!});
}
async function restore(h:Harness,document:ReturnType<typeof captureBackup>,mode:'merge'|'replace'='merge'){
  const action=page(h).dataAction!,bytes=gzipSync(JSON.stringify(document));
  const {id}=await action('begin',{size:bytes.length}) as {id:string};
  await action('chunk',{id,offset:0,data:bytes.toString('base64')});
  const preview=await action('preview',{id}) as {id:string};
  await action('confirm',{id:preview.id,mode,backup:false});
}

describe.skipIf(!root)('P11 World → signed independent sea → two isolated ledgers',()=>{
  async function rig(options:{replyCap?:number;wake?:boolean;seeds?:Array<{id:string;body:string;signature?:string;topic?:string;i18n?:Record<string,{body:string;topic?:string}>}>;seedsGlobalOnce?:boolean;systemMailNotice?:boolean}={}){
    const source=(name:string)=>pathToFileURL(resolve(root!,'server',name+'.ts')).href;
    const {Db}=await import(/* @vite-ignore */ source('db'));
    const {createApi}=await import(/* @vite-ignore */ source('app'));
    const {DEFAULT_TUNING}=await import(/* @vite-ignore */ source('tuning'));
    const {SeedStore}=await import(/* @vite-ignore */ source('seeds'));
    const ledger=makeHarness({port:0});rigs.push(ledger);
    let db:InstanceType<typeof Db>,api:Api;
    const clock={at:ledger.clock.t};
    const tide={...DEFAULT_TUNING.tideOut,blockThrow:false};
    const rules={sendBase:20,sendCap:20,catchBase:20,catchCap:20,poolDivisor:10,replyCap:options.replyCap??10};
    const plan={maintenance:undefined as {id:string;startsAt:string;endsAt:string;status:'planned'|'completed'|'cancelled'}|undefined};
    let seeds:InstanceType<typeof SeedStore>|undefined,seedsDir:string|undefined;
    if(options.seeds){
      seedsDir=join(ledger.dir,'seeds');mkdirSync(seedsDir,{recursive:true});
      for(const seed of options.seeds)writeFileSync(join(seedsDir,seed.id+'.json'),JSON.stringify(seed));
      seeds=new SeedStore({dir:seedsDir});seeds.start();closers.push(()=>seeds!.stop());
    }
    const seedTuning=options.seeds?{seedsEnabled:true,seedsPerDay:2,seedSlotsMin:2,seedSlotsMax:2,
      seedsGlobalOnce:options.seedsGlobalOnce??false,seedMailMinIntervalMinutes:1}:{seedsEnabled:false};
    const mount=()=>{
      db=Db.open(join(ledger.dir,'independent.sqlite'),{now:()=>clock.at});
      api=createApi(db,{now:()=>clock.at,ipLimit:100,rules,seeds,seedChannel:'mail',
        tuning:{current:()=>({...DEFAULT_TUNING,...seedTuning,...plan,tideOut:tide})}});
    };
    mount();closers.push(()=>db.close());
    const calls:Array<{path:string;body:any}>=[],checks:OriginalLookup[]=[];
    const fault={before:'',after:'',corrupt:'',plain:false,legacy:false,hidden:false,mispriced:''};
    const fetchImpl:typeof fetch=async(input,init)=>{
      const path=new URL(String(input)).pathname,body=init?.body?JSON.parse(String(init.body)):undefined;
      calls.push({path,body});
      if(path==='/sync')checks.push(body.originals);
      if(fault.before===path){fault.before='';throw Error('before acceptance');}
      const res=api.handle({path,body,method:init?.method??'GET',token:new Headers(init?.headers).get('authorization')?.slice(7),ip:'fixture'});
      if(fault.after===path){fault.after='';throw Error('response lost');}
      const result=structuredClone(res.body) as any;
      if(fault.corrupt===path){fault.corrupt='';result.delivery.proof.signature='A'.repeat(86);}
      if(fault.mispriced && result.originals){
        for(const loss of result.originals.losses)if(loss.letterId===fault.mispriced)loss.free=!loss.free;
      }
      if(result.quota){
        if(fault.plain)delete result.quota.stationery;
        if(fault.legacy)delete result.quota.stationery_layout;
        if(fault.hidden){delete result.quota.original_v;delete result.originals;}
      }
      return Response.json(result,{status:res.status});
    };
    async function device(copy?:Harness,server?:string,identity='fixture-family'){
      const h=makeHarness({port:0,server,config:{randomWake:options.wake??false,
        ...(options.systemMailNotice!==undefined?{systemMailNotice:options.systemMailNotice}:{})},random:()=>0,fetchImpl});rigs.push(h);
      if(copy)copyFileSync(join(copy.dir,LOCAL_DB_NAME),join(h.dir,LOCAL_DB_NAME));
      if(!copy || identity!=='fixture-family')store(h).setIdentity({clientId:identity,pseudonym:'fixture'});
      await h.world.start(new FakeHost());await sync(h,false);
      return h;
    }
    const h=await device();
    const throwCount=()=>calls.filter(c=>c.path==='/throw').length;
    const casts=()=>calls.filter(c=>c.path.startsWith('/repost'));
    const restart=()=>{db.close();clock.at+=86400000;mount();};
    const legacy=(privateLetter=false,archived=false)=>{
      const token=Reflect.get(h.world,'token').call(h.world);
      const {letterId}=api.handle({path:'/throw',method:'POST',body:text,token,ip:'fixture'}).body as ThrowRes;
      store(h).addSent({letterId,at:clock.at,...text});
      if(privateLetter || archived)db.atomic(()=>{
        const row=db.editLetter(db.letterById(letterId));
        if(privateLetter)row.privateReply=true;
        if(archived){row.state='archived';row.archivedReason='tsunami';row.body='';}
      });
      if(privateLetter)store(h).saveOriginal({letterId,scope:replyAccount(h.cfg.server!,'fixture-family')!.scope,writer:'parent'});
      return letterId;
    };
    async function post(){
      expect(await send(h)).toMatchObject({ok:true});
      const id=store(h).sent[0].letterId;
      expect(store(h).originals.get(id)?.proof).toMatchObject({root:id,issuer:id});
      return id;
    }
    return {h,device,restart,legacy,post,calls,checks,casts,throwCount,fault,tide,rules,clock,plan,seeds,seedsDir,get db(){return db;}};
  }

  const mine={body:'SYNTHETIC-MINE',topic:'HIDDEN-SUBJECT',stationery:paper};
  const replyText='SYNTHETIC-ECHO';
  function desk(h:Harness,action:string,data:Record<string,unknown>={},device?:string):Promise<any>{
    const personalView=device?page(h).snapshot(undefined,'remote',device).personalView:undefined;
    return handlePage(page(h),'POST','/personal',{body:{action,personalView,...data},surface:device?'remote':'page',device}).then(res=>res.json);
  }
  async function prepare(h:Harness,device?:string){
    const {draft}=await desk(h,'save',mine,device);
    expect(draft).toMatchObject(mine);
    const {draftId,revision}=draft;
    const preview=await desk(h,'preview',{draftId,revision},device);
    expect(preview.draft).toEqual(draft);
    return {draftId,revision,token:preview.token,confirm:true};
  }
  async function personalPost(h:Harness){
    expect(await desk(h,'send',await prepare(h))).toMatchObject({ok:true});
    const letterId=store(h).sent[0].letterId;
    expect(reload(h).originals.get(letterId)?.proof?.writer).toBe('parent');
    return letterId;
  }
  async function replyFromPeer(s:Awaited<ReturnType<typeof rig>>,id:string){
    const peer=await s.device(undefined,undefined,'another-synthetic-family');
    const client=Reflect.get(peer.world,'client') as BottleClient;
    expect(await client.catchOne()).toMatchObject({letterId:id});
    const received=await client.letter(id);
    expect(received.body).toBe(mine.body);
    expect(JSON.stringify(received)).not.toMatch(/privateReply|writer|parent/);
    await client.reply(id,replyText);
    await sync(s.h);
  }
  const peerFor=(s:Awaited<ReturnType<typeof rig>>)=>s.device(undefined,undefined,'other-household');
  const clientFor=(h:Harness)=>Reflect.get(h.world,'client') as BottleClient;
  const hostFor=(h:Harness)=>Reflect.get(h.world,'host') as FakeHost;
  const hour=3_600_000;
  it('allows a zero-reply parent to read, star and return once, with a separate choice to continue',async()=>{
    const s=await rig({replyCap:0}),id=await s.post(),peer=await peerFor(s),p=page(peer);
    const [first,second]=await Promise.all([p.request('catch','human'),p.request('catch','human')]);
    expect([first.ok,second.ok]).toEqual([true,false]);
    expect(p.snapshot()).toMatchObject({canReply:false,held:{body:text.body,letterId:id,hoursLeft:24}});
    expect(reload(peer).held?.windowUntil).toBe(s.clock.at+24*hour);
    expect(await p.open('page')).toMatchObject({ok:false});
    expect(await p.read!('page')).toMatchObject({ok:true});
    peer.world.onTurnEnded();
    expect(await p.star!(id,true)).toMatchObject({ok:true});
    expect(await p.request('catch','human')).toMatchObject({ok:false});
    expect(await p.desk!({action:'starReturn',letterId:id})).toMatchObject({ok:true});
    expect(s.db.letterById(id)).toMatchObject({state:'floating',throws:0});
    expect(p.snapshot()).toMatchObject({held:null,stars:[{letterId:id,memoryActive:false}]});
    expect(await p.request('catch','bot')).toMatchObject({ok:false});
    expect(s.calls.filter(c=>c.path==='/catch')).toHaveLength(1);
    expect(reload(peer).received[0]).toMatchObject({body:text.body,stationery:paper,outcome:'dismissed'});
  });
  it('cannot return before the page and star are durable; a lost return response resolves on ordinary sync',async()=>{
    const s=await rig(),id=await s.post(),peer=await peerFor(s),p=page(peer);
    expect((await p.request('catch','human')).ok).toBe(true);
    const giveBack=()=>p.desk!({action:'starReturn',letterId:id});
    sql(peer,"DELETE FROM local_records WHERE bucket='received'");
    for(const bucket of ['received','star']){
      sql(peer,`CREATE TRIGGER fail_save BEFORE INSERT ON local_records WHEN NEW.bucket='${bucket}' BEGIN SELECT RAISE(ABORT,'disk full'); END`);
      expect(await giveBack()).toMatchObject({ok:false});
      expect(s.db.letterById(id).state).toBe('caught');
      expect(s.calls.some(c=>c.path==='/dismiss')).toBe(false);
      expect(p.snapshot().stars).toEqual([]);
      sql(peer,'DROP TRIGGER fail_save');
    }
    s.fault.after='/dismiss';
    expect(await giveBack()).toMatchObject({ok:false});
    expect(p.snapshot()).toMatchObject({held:{letterId:id},stars:[{letterId:id}]});
    expect(s.db.letterById(id)).toMatchObject({state:'floating',throws:1});
    await peer.world.stop();await peer.world.start(new FakeHost());await sync(peer);
    expect(p.snapshot()).toMatchObject({held:null,stars:[{letterId:id}]});
    expect(reload(peer).received[0]).toMatchObject({body:text.body,stationery:paper});
    expect(s.calls.filter(c=>c.path==='/dismiss')).toHaveLength(1);
  });
  it('retains another device’s reservation through ordinary recovery and rejects returning a manual draft',async()=>{
    const s=await rig(),id=await s.post(),peer=await peerFor(s),other=clientFor(peer);
    await other.catchOne();await other.letter(id);
    await other.reserveReplyDraft(id,'booked');
    const next=await peerFor(s),p=page(next);
    expect((await p.request('catch','human')).ok).toBe(true);
    expect(reload(next).held?.protectedUntil).toBe(s.clock.at+26*hour);
    expect((await p.dismiss()).ok).toBe(false);
    await expect(clientFor(next).dismiss(id)).rejects.toMatchObject({detailCode:'reply_draft_conflict'});
    await clientFor(next).reserveReplyDraft(id,'booked',true);
    await sync(next);
    expect(p.snapshot().held?.protectedUntil).toBeUndefined();
    store(next).setDraft({kind:'reply',letterId:id,body:'manual reply',sendPolicy:'manual',at:next.clock.t});
    expect((await p.dismiss()).ok).toBe(false);
    expect((await p.desk!({action:'starReturn',letterId:id})).ok).toBe(false);
    expect(reload(next).draft?.body).toBe('manual reply');
    expect((await p.discard('reply')).ok).toBe(true);
    expect((await p.dismiss()).ok).toBe(true);
    expect(s.db.letterById(id).throws).toBe(1);
  });
  it('keeps the first chance through system post and empty sea, then withdraws a queued invite after a real catch',async()=>{
    const s=await rig({wake:true,systemMailNotice:false,
      seeds:[{id:'seed-story',body:'synthetic story',signature:'post',i18n:{en:{body:'translation'}}}]});
    const {h}=s,p=page(h),host=hostFor(h);
    // Advance past all daily slots so the real independent sea delivers the system post on sync.
    h.clock.t=s.clock.at=Date.parse('2026-10-27T23:55:00+08:00');
    await sync(h);
    expect(reload(h).received[0]).toMatchObject({letterId:'seed-story',seed:true,body:'synthetic story'});
    expect(host.deferred).toHaveLength(0);
    expect(p.snapshot()).toMatchObject({held:null,quota:{firstCatch:true,catches_left:20}});
    // Move to a fresh daytime slot so adding 30 minutes stays on the same local day while firstCatch persists.
    h.clock.t=s.clock.at=Date.parse('2026-10-28T10:00:00+08:00');
    const tick=async()=>{await sync(h);await Reflect.get(h.world,'checkWake').call(h.world);};
    await tick();
    const first=p.snapshot().wake!.lanes.catch;
    expect(first).toMatchObject({early:true,nextAt:h.clock.t+hour/2});
    expect((await p.request('catch','human')).ok).toBe(false);
    expect(p.snapshot().wake!.lanes.catch.nextAt).toBe(first.nextAt);
    h.clock.t=s.clock.at+=hour/2;await tick();
    expect(host.deferred).toMatchObject([{meta:{action:'catch'}}]);
    const peer=await peerFor(s);
    await clientFor(peer).throwLetter('ordinary');
    expect((await p.request('catch','human')).ok).toBe(true);
    expect((await p.dismiss()).ok).toBe(true);
    expect(await host.deliverDeferred(h.world)).toEqual([]);
    expect(p.snapshot().quota?.firstCatch).toBe(false);
    await p.forget();await h.world.stop();await h.world.start(new FakeHost());await tick();
    expect(p.snapshot().wake!.lanes.catch.early).toBeUndefined();
    expect(p.snapshot().wake!.lanes.catch.nextAt).toBeGreaterThan(h.clock.t+hour);
  });
  it('enforces P16 system mail dedup, translation updates on the same ID, and withdrawal without losing local copies',async()=>{
    const s=await rig({systemMailNotice:false,seedsGlobalOnce:false,
      seeds:[{id:'seed-p16',body:'海边灯塔今夜常亮。',signature:'守塔人',i18n:{en:{body:'The lighthouse stays lit tonight.'}}}]});
    const {h}=s;
    h.clock.t=s.clock.at=Date.parse('2026-10-27T23:55:00+08:00');
    await sync(h);await sync(h);
    expect(reload(h).received.filter(r=>r.letterId==='seed-p16')).toHaveLength(1);
    expect(reload(h).received[0]).toMatchObject({letterId:'seed-p16',seed:true,translations:{en:{body:'The lighthouse stays lit tonight.'}}});
    // Updating official translation on the same ID never redelivers to the same household as a new letter.
    writeFileSync(join(s.seedsDir!,'seed-p16.json'),JSON.stringify({id:'seed-p16',body:'海边灯塔今夜常亮。',signature:'守塔人',
      i18n:{en:{body:'Updated lighthouse translation.'}}}));
    s.seeds!.reload();
    h.clock.t=s.clock.at+=24*hour;await sync(h);
    expect(reload(h).received.filter(r=>r.letterId==='seed-p16')).toHaveLength(1);
    // A second household gets the updated translation on the same ID.
    const second=await s.device(undefined,undefined,'second-household');
    second.clock.t=s.clock.at;await sync(second);await sync(second);
    expect(reload(second).received[0]).toMatchObject({letterId:'seed-p16',seed:true,translations:{en:{body:'Updated lighthouse translation.'}}});
    // Withdrawing the seed stops new delivery while preserving already-received local copies.
    unlinkSync(join(s.seedsDir!,'seed-p16.json'));
    s.seeds!.reload();
    const third=await s.device(undefined,undefined,'third-household');
    third.clock.t=s.clock.at;await sync(third);
    expect(reload(third).received).toEqual([]);
    expect(reload(h).received[0]).toMatchObject({letterId:'seed-p16',body:'海边灯塔今夜常亮。'});
    // Global dedup stops a second household from receiving the same seed.
    const g=await rig({systemMailNotice:false,seedsGlobalOnce:true,seeds:[{id:'seed-global',body:'只寄给一户人家。',signature:'邮局'}]});
    g.h.clock.t=g.clock.at=Date.parse('2026-10-27T23:55:00+08:00');
    await sync(g.h);await sync(g.h);
    expect(reload(g.h).received).toMatchObject([{letterId:'seed-global',seed:true}]);
    const other=await g.device(undefined,undefined,'global-second');
    other.clock.t=g.clock.at;await sync(other);
    expect(reload(other).received).toEqual([]);
  });
  it('protects clear-history invariants across disk failure, starred-only private records, pairing reset, scope change and storage clear',async()=>{
    const s=await rig({wake:true}),{h}=s,p=page(h),host=hostFor(h);
    // Ordinary received held bottle + starred + translated, plus an old history sent letter.
    const peer=await peerFor(s);
    const heldId=(await clientFor(peer).throwLetter('目前正握在手里的普通来信。') as ThrowRes).letterId;
    expect((await p.request('catch','human')).ok).toBe(true);
    expect((await p.star!(heldId,true)).ok).toBe(true);
    h.cfg.starMemoryEnabled=true;
    expect((await p.starMemory!(heldId,true)).ok).toBe(true);
    expect((await p.cacheTranslation!({letterId:heldId,part:'body',targetLang:'en',body:'Held translation'})).ok).toBe(true);
    // Personal letter with reply + star memory + queued automatic wake must not block personal read.
    const privateId=await personalPost(h);
    await replyFromPeer(s,privateId);
    const mailNotices=await host.deliverDeferred(h.world);
    expect(mailNotices).toMatchObject([{type:'bottle.star_memory'},{type:'bottle.mail'}]);
    expect(JSON.stringify(mailNotices)).not.toContain(replyText);
    const oldSent=await s.post();
    expect((await p.star!(oldSent,true)).ok).toBe(true);
    expect(await desk(h,'star',{letterId:privateId,enabled:true})).toMatchObject({ok:true});
    expect(await desk(h,'memory',{letterId:privateId,reply:true})).toMatchObject({ok:true});
    // Revoking star memory off->on never revives private memory authorization.
    h.cfg.starMemoryEnabled=false;h.cfg.starMemoryEnabled=true;
    expect(await host.deliverDeferred(h.world)).toEqual([]);
    expect(JSON.stringify(await Reflect.get(h.world,'readStarMemory').call(h.world,1))).not.toContain(replyText);
    // Queued automatic invitation is superseded by parent's explicit personal read.
    await Reflect.get(h.world,'checkWake').call(h.world);
    expect(await desk(h,'read',{letterId:privateId,reply:true,confirm:true})).toMatchObject({ok:true});
    const delivered=await host.deliverDeferred(h.world);
    expect(delivered.some(ev=>ev.text.includes(replyText))).toBe(true);
    h.world.onTurnEnded();
    // Disk failure during clear history leaves stars & history intact (no partial wipe).
    sql(h,"CREATE TRIGGER fail_clear BEFORE INSERT ON local_records WHEN NEW.bucket='forgotten-reply' BEGIN SELECT RAISE(ABORT,'disk full'); END");
    expect((await p.forget()).ok).toBe(false);
    sql(h,'DROP TRIGGER fail_clear');
    expect(p.snapshot().stars?.some(st=>st.letterId===oldSent)).toBe(true);
    expect(p.snapshot().stars?.some(st=>st.letterId===heldId)).toBe(true);
    // Clear history succeeds and preserves held letter, its star/memory and translation, while purging old history.
    expect((await p.forget()).ok).toBe(true);
    expect(p.snapshot().held?.letterId).toBe(heldId);
    expect(p.snapshot().stars?.some(st=>st.letterId===heldId)).toBe(true);
    expect(p.snapshot().stars?.some(st=>st.letterId===oldSent)).toBe(false);
    expect(p.snapshot().held?.translations?.en?.body).toBe('Held translation');
    await h.world.stop();await h.world.start(new FakeHost());await sync(h);
    expect(page(h).snapshot().held?.letterId).toBe(heldId);
    expect(page(h).snapshot().stars?.some(st=>st.letterId===heldId)).toBe(true);
    // Starred-only private record (only private-link + star) appears in personal view and can be unstarred.
    const scope=replyAccount(h.cfg.server!,'fixture-family')!.scope;
    sql(h,`INSERT INTO local_records VALUES('private-link','star-only-id',0,'${JSON.stringify({letterId:'star-only-id',scope})}')`);
    await h.world.stop();await h.world.start(new FakeHost());
    Reflect.get(h.world,'stars').set('star-only-id',true,h.clock.t);
    const starOnlyView=await desk(h,'view');
    expect(starOnlyView.letters.some((l:{letterId:string;starred:boolean})=>l.letterId==='star-only-id' && l.starred===true)).toBe(true);
    expect(await desk(h,'star',{letterId:'star-only-id',enabled:false})).toMatchObject({ok:true});
    // Revocation returns revoked:true for stale phone view, and changing household resets foreign devices & tideReminder.
    const {code}=await desk(h,'requestDevice',{},'phone-z');
    expect(await desk(h,'device',{code,enabled:true})).toMatchObject({ok:true});
    const staleTag=page(h).snapshot(undefined,'remote','phone-z').personalView;
    expect(staleTag).toBeTruthy();
    expect(await desk(h,'device',{code,enabled:false})).toMatchObject({ok:true});
    expect(await handlePage(page(h),'POST','/personal',{body:{action:'check',personalView:staleTag},surface:'remote',device:'phone-z'}).then(r=>r.json))
      .toMatchObject({ok:false,revoked:true});
    // Full storage clear resets forgotten-reply, parentDraft, devices and tideReminder.
    await desk(h,'save',{body:'temp draft'});
    expect((await page(h).dismiss()).ok).toBe(true);
    const localStorage=h.world.webUi().storage!.find(part=>part.key==='bottle-local')!;
    await localStorage.clear!();
    const afterClear=reload(h);
    expect(afterClear.parentDraft).toBeNull();
    expect(afterClear.hasForgottenReply(privateId)).toBe(false);
    // Household change clears foreign devices on startup.
    const {code:code2}=await desk(h,'requestDevice',{},'phone-y');
    expect(await desk(h,'device',{code:code2,enabled:true})).toMatchObject({ok:true});
    store(h).setIdentity({clientId:'another-household-id',pseudonym:'other'});
    await h.world.stop();await h.world.start(new FakeHost());
    expect((await desk(h,'view')).devices).toEqual([]);
  });
  it('never falls back across translation channels on failure and aborts private caching on revocation in flight',async()=>{
    let byokHits=0;
    const s=await rig(),{h}=s,p=page(h),host=hostFor(h);
    h.cfg.translateEnabled=true;
    h.cfg.translateBaseUrl='http://127.0.0.1:18888/v1';
    h.cfg.translateModel='test-model';
    const originalFetch=Reflect.get(Reflect.get(h.world,'quietTranslator'),'opts').fetchImpl;
    Reflect.get(Reflect.get(h.world,'quietTranslator'),'opts').fetchImpl=async(input:Parameters<typeof fetch>[0],init?:Parameters<typeof fetch>[1])=>{
      if(String(input).startsWith('http://127.0.0.1:18888')){byokHits++;return new Response('err',{status:500});}
      return originalFetch(input,init);
    };
    let releaseCognition!:()=>void;
    let cognitionHits=0;
    host.cognition={request:async()=>{cognitionHits++;throw Error('cognition unavailable');}};
    const peer=await peerFor(s);
    const ordId=(await clientFor(peer).throwLetter('Ordinary text for channel isolation.') as ThrowRes).letterId;
    expect((await p.request('catch','human')).ok).toBe(true);
    // Ordinary cognition failure must NEVER fall back to BYOK.
    expect((await p.translateQuiet!({letterId:ordId,part:'body',targetLang:'zh',channel:'cognition'})).ok).toBe(false);
    expect(cognitionHits).toBe(1);
    expect(byokHits).toBe(0);
    // Ordinary BYOK failure must NEVER fall back to cognition.
    expect((await p.translateQuiet!({letterId:ordId,part:'body',targetLang:'zh',channel:'byok'})).ok).toBe(false);
    expect(cognitionHits).toBe(1);
    expect(byokHits).toBe(1);
    // Private reply: cognition failure never falls back to BYOK; deletion mid-flight prevents caching.
    const privateId=await personalPost(h);
    await replyFromPeer(s,privateId);
    expect(await desk(h,'translate',{letterId:privateId,channel:'cognition',targetLang:'zh',confirm:true})).toMatchObject({ok:false});
    expect(byokHits).toBe(1);
    const gate=new Promise<void>(r=>{releaseCognition=r;});
    host.cognition={request:async()=>{await gate;return {text:'迟到的私人译文'};}};
    const inflight=desk(h,'translate',{letterId:privateId,channel:'cognition',targetLang:'zh',confirm:true});
    await Promise.resolve();
    expect((await p.forget(privateId,'page',false)).ok).toBe(true);
    releaseCognition();
    expect(await inflight).toMatchObject({ok:false});
    expect(JSON.stringify(await desk(h,'view'))).not.toContain('迟到的私人译文');
  });
  it('binds a voluntary reminder to one explicit completion across extension, cancellation, replacement and restart',async()=>{
    const s=await rig(),{h,plan,clock}=s,p=page(h);
    draft(h);await prepare(h);
    const schedule=(id:string,delay:number)=>{
      plan.maintenance={id,startsAt:new Date(clock.at+delay).toISOString(),endsAt:new Date(clock.at+delay+hour).toISOString(),status:'planned'};
    };
    const action=(action:string,id:string)=>p.desk!({action,id});
    schedule('first',hour);await sync(h);
    expect((await action('remindTide','first')).ok).toBe(true);
    schedule('first',2*hour);await sync(h);
    expect(p.snapshot()).toMatchObject({tideReminder:'waiting',quota:{maintenance:{phase:'forecast',startsAt:clock.at+2*hour}}});
    plan.maintenance!.status='cancelled';await sync(h);
    expect(p.snapshot().tideReminder).toBeUndefined();
    schedule('second',hour/5);await sync(h);
    expect((await action('remindTide','second')).ok).toBe(true);
    expect((await send(h,store(h).letterDraft!)).ok).toBe(false);
    expect((await desk(h,'view')).canSend).toBe(false);
    schedule('third',hour/5);await sync(h);
    expect(p.snapshot().tideReminder).toBeUndefined();
    expect((await action('remindTide','third')).ok).toBe(true);
    h.clock.t=clock.at+=25*hour;
    s.fault.before='/sync';await sync(h);
    expect((await action('claimTide','third')).ok).toBe(false);
    await h.world.stop();await h.world.start(new FakeHost());await sync(h);
    expect(p.snapshot()).toMatchObject({tideReminder:'waiting',quota:{maintenance:{phase:'maintenance'}}});
    plan.maintenance!.status='completed';await sync(h);
    expect((await action('claimTide','second')).ok).toBe(false);
    expect((await Promise.all([action('claimTide','third'),action('claimTide','third')])).map(r=>r.ok)).toEqual([true,false]);
    await sync(h);
    expect(p.snapshot().tideReminder).toBeUndefined();
    expect(reload(h)).toMatchObject({parentDraft:{body:mine.body},letterDraft:{body:text.body}});
    expect(s.calls.some(row=>row.path.startsWith('/throw'))).toBe(false);
  });
  it('distinguishes exact states beyond both recent lists from a genuinely unknown local record',async()=>{
    const s=await rig(),{h}=s,first=s.legacy(),second=s.legacy();
    const base=s.db.letterById(first);
    s.db.atomic(()=>{
      for(let i=0;i<52;i++){
        const caught={state:'caught',catcherHash:`holder-${i}`,caughtAt:s.clock.at,replyWindowUntil:s.clock.at+24*hour};
        const sunk={state:'archived',archivedReason:'sunk',body:'',throws:8};
        if(!i){
          Object.assign(s.db.editLetter(base),caught);
          Object.assign(s.db.editLetter(s.db.letterById(second)),sunk);
        }else{
          s.db.addLetter({...base,id:`old-caught-${i}`,...caught});
          s.db.addLetter({...base,id:`old-sunk-${i}`,...sunk,catcherHash:null,caughtAt:null,replyWindowUntil:null});
        }
      }
    });
    store(h).addSent({letterId:'missing',body:'unverified',at:h.clock.t});
    await sync(h);
    const quota=page(h).snapshot().quota!;
    expect(quota.heldByOthers).toHaveLength(50);
    expect(quota.heldByOthers).not.toContain(first);
    expect(quota.deadLetters).toHaveLength(50);
    expect(quota.deadLetters!.some(row=>row.id===second)).toBe(false);
    expect(sent(h,first)?.state).toBe('picked');
    expect(sent(h,second)?.state).toBe('sunk');
    expect(sent(h,'missing')?.state).toBe('unknown');
  });
  it('keeps three independent slots, cancels stale previews and requires a fresh confirmed private projection',async()=>{
    const {h,calls}=await rig();
    draft(h);store(h).setDraft({kind:'reply',letterId:'held',at:h.clock.t,body:'reply-draft'});
    const sent=await prepare(h);
    expect(await desk(h,'send',{...sent,confirm:false})).toMatchObject({ok:false});
    expect(await desk(h,'save',{...sent,body:'version-two'})).toMatchObject({ok:true});
    expect(await desk(h,'send',sent)).toMatchObject({ok:false});
    expect(await desk(h,'save',{...sent,body:'lost update'})).toMatchObject({ok:false});
    expect(calls.some(c=>c.path==='/throw/parent')).toBe(false);
    const local=reload(h);
    expect(local.letterDraft?.body).toBe(text.body);
    expect(local.draft?.body).toBe('reply-draft');
    expect(local.parentDraft?.body).toBe('version-two');
    expect(JSON.stringify([captureBackup(h.dir),page(h).snapshot(),page(h).exportArchive!()])).not.toContain('version-two');
    const next={draftId:sent.draftId,revision:sent.revision+1};
    const {token}=await desk(h,'preview',next);
    h.clock.t+=600000;
    expect(await desk(h,'send',{...next,token,confirm:true})).toMatchObject({ok:false});
    expect(await desk(h,'discard',next)).toMatchObject({ok:true});
    expect(reload(h).parentDraft).toBeNull();
  });
  it('binds phone grants to one device, revocation invalidates pending sends and deferred reading, no implicit model access',async()=>{
    const {h}=await rig(),phone='phone-a';
    const {code}=await desk(h,'requestDevice',{},phone);
    expect(await desk(h,'device',{code,enabled:true})).toMatchObject({ok:true});
    const proposal=await prepare(h,phone);
    expect(await desk(h,'view',{},'phone-b')).toEqual({ok:true,locked:true});
    for(const action of ['discard','send','device','backup','restore','memory']){
      expect(await desk(h,action,{...proposal,token:'invalid',code,enabled:true},phone)).toMatchObject({ok:false});
    }
    await desk(h,'device',{code,enabled:false});
    expect(await desk(h,'send',proposal,phone)).toMatchObject({ok:false});
    const again=await desk(h,'requestDevice',{},phone);
    await desk(h,'device',{code:again.code,enabled:true});
    expect(await desk(h,'send',proposal,phone)).toMatchObject({ok:false});
    const {token}=await desk(h,'preview',proposal,phone);
    expect(await desk(h,'send',{...proposal,token},phone)).toMatchObject({ok:true});
    const letterId=store(h).sent[0].letterId;
    expect((await desk(h,'view',{},phone)).letters[0].original.body).toBe(mine.body);
    expect(JSON.stringify(page(h).snapshot(undefined,'remote'))).not.toContain(mine.body);
    expect(await desk(h,'read',{letterId,original:true,confirm:true},phone)).toMatchObject({ok:true});
    await desk(h,'disconnect',{},phone);
    const host=Reflect.get(h.world,'host') as FakeHost;
    expect(await host.deliverDeferred(h.world)).toEqual([]);
    expect(await desk(h,'view',{},phone)).toMatchObject({locked:true});
  });
  it('never charges for an unsupported send, resolves two dropped responses by operation, and retains private recasts',async()=>{
    const s=await rig(),{h,fault,calls}=s;
    fault.hidden=true;await sync(h);
    const proposal=await prepare(h);
    expect(await desk(h,'send',proposal)).toMatchObject({ok:false});
    expect(calls.some(c=>c.path==='/throw/parent')).toBe(false);
    fault.hidden=false;await sync(h);
    fault.after='/throw/parent';
    expect(await desk(h,'send',proposal)).toMatchObject({ok:false});
    expect(reload(h).parentDraft?.deliveryPending).toBe(true);
    fault.after='/throw';expect(await send(h)).toMatchObject({ok:false});
    await h.world.stop();await h.world.start(new FakeHost());await sync(h);await sync(h);
    const local=reload(h);
    expect(local.sent).toHaveLength(2);
    expect(local.parentDraft).toBeNull();expect(local.letterDraft).toBeNull();
    const id=local.sent.find(row=>row.body===mine.body)!.letterId;
    expect(local.originals.get(id)?.proof?.writer).toBe('parent');
    expect(calls.filter(c=>c.path==='/throw/parent')).toHaveLength(1);
    s.restart();await sync(h);
    expect(await cast(h,id)).toMatchObject({ok:true});
    expect(sent(h,successorId(id))?.private).toBe(true);
    expect(JSON.stringify(captureBackup(h.dir))).not.toContain(mine.body);
  });
  it('authorizes a reply independently for one turn, a paper and revocable star memory; restores only encrypted content',async()=>{
    const s=await rig(),{h}=s,letterId=await personalPost(h);
    const host=Reflect.get(h.world,'host') as FakeHost;
    await replyFromPeer(s,letterId);
    const view=async()=>desk(h,'view');
    expect((await view()).letters[0].reply.body).toBe(replyText);
    expect(JSON.stringify([...host.events,...await host.deliverDeferred(h.world),page(h).snapshot(undefined,'remote'),captureBackup(h.dir)]))
      .not.toMatch(/SYNTHETIC-MINE|HIDDEN-SUBJECT|SYNTHETIC-ECHO/);
    h.world.onTurnEnded();
    const ref={letterId,reply:true,confirm:true};
    expect(await desk(h,'read',ref)).toMatchObject({ok:true});
    const together=await host.deliverDeferred(h.world);
    expect(together[0].text).toContain(replyText);
    expect(JSON.stringify(together)).not.toMatch(/SYNTHETIC-MINE|HIDDEN-SUBJECT|rain-cloud/);
    h.world.onTurnEnded();
    expect(await desk(h,'note',{...ref,reply:false,original:true})).toMatchObject({ok:false});
    expect(await desk(h,'note',ref)).toMatchObject({ok:true});
    expect((await host.deliverDeferred(h.world))[0].text).not.toContain(mine.body);
    await Reflect.get(h.world,'doNote').call(h.world,'SYNTHETIC-PAPER');h.world.onTurnEnded();
    const row=(await view()).letters[0];
    expect(row.noteDraft).toBe('SYNTHETIC-PAPER');
    expect(await page(h).note!(letterId)).toMatchObject({ok:false});
    expect(await desk(h,'sendPaper',{...ref,version:'old'})).toMatchObject({ok:false});
    expect(await desk(h,'sendPaper',{...ref,version:row.noteVersion})).toMatchObject({ok:true});
    expect(await desk(h,'translate',{...ref,channel:'browser',targetLang:'en',body:'PRIVATE-TRANSLATION'})).toMatchObject({ok:true});
    h.cfg.starMemoryEnabled=true;
    await desk(h,'star',{letterId,enabled:true});
    expect(await desk(h,'memory',ref)).toMatchObject({ok:true});
    const memory=()=>Reflect.get(h.world,'readStarMemory').call(h.world,1);
    expect(await memory()).toContain(replyText);expect(await memory()).not.toContain(mine.body);
    await desk(h,'memory',{letterId});
    expect(await host.deliverDeferred(h.world)).toEqual([]);
    expect(JSON.stringify(await memory())).not.toContain(replyText);
    await desk(h,'save',{body:'UNSENT-PRIVATE'});
    const password='synthetic-only-password';
    const {file}=await desk(h,'backup',{password});
    expect(file).toBeTruthy();
    expect(Buffer.from(file,'base64').toString()).not.toContain('SYNTHETIC');
    expect(JSON.stringify([captureBackup(h.dir),page(h).exportArchive!()])).not.toMatch(/SYNTHETIC|HIDDEN|PRIVATE/);
    const copy=await s.device(undefined,undefined,'clean-family');
    const compare=()=>desk(copy,'compare',{password,file});
    expect(await desk(copy,'compare',{password:'not-the-password',file})).toMatchObject({ok:false});
    const first=await compare();
    expect(first).toMatchObject({ok:true,count:4,current:0});
    await desk(copy,'save',{body:'local-first'});
    expect(await desk(copy,'restore',{token:first.token})).toMatchObject({ok:false});
    expect(await desk(copy,'restore',{token:(await compare()).token})).toMatchObject({ok:true,added:3});
    expect(await desk(copy,'restore',{token:(await compare()).token})).toMatchObject({ok:true,added:0});
    const restored=await desk(copy,'view');
    expect(restored.draft.body).toBe('local-first');
    expect(restored.letters[0]).toMatchObject({original:{body:mine.body},reply:{body:replyText},note:{body:'SYNTHETIC-PAPER'},starred:false});
    expect(JSON.stringify(restored.letters)).toContain('PRIVATE-TRANSLATION');
    expect(reload(copy).originals.get(letterId)?.proof).toBeUndefined();
    expect(JSON.stringify(captureBackup(copy.dir))).not.toContain('SYNTHETIC');
  });
  it('counts delivered shared readings for a private reply only, without leaking to ordinary views or drifting on disk failure',async()=>{
    const s=await rig(),{h}=s,letterId=await personalPost(h);
    let host=Reflect.get(h.world,'host') as FakeHost;
    await replyFromPeer(s,letterId);
    await host.deliverDeferred(h.world);
    h.world.onTurnEnded();
    const readCount=()=>page(h).snapshot().standaloneReplies?.find(row=>row.letterId===letterId)?.readCount;
    expect(readCount()).toBe(0);

    // Original-only shared reading does not increment reply readCount.
    expect(await desk(h,'read',{letterId,original:true,confirm:true})).toMatchObject({ok:true});
    const origOnly=await host.deliverDeferred(h.world);
    expect(origOnly[0].text).toContain(mine.body);
    expect(readCount()).toBe(0);
    h.world.onTurnEnded();

    // Discarded shared reading with reply does not increment readCount.
    expect(await desk(h,'read',{letterId,original:true,reply:true,confirm:true})).toMatchObject({ok:true});
    const queued=host.deferred.pop()!;
    const discardedText=await queued.render();
    expect(discardedText).toContain(replyText);
    h.world.onEventsSettled([{type:queued.type,source:'bottle',ts:new Date().toISOString(),origin:queued.origin??'external',meta:queued.meta,text:String(discardedText),cursor:1,contextDelivery:'deliver',blobs:[]}],'discarded');
    expect(readCount()).toBe(0);

    // Original + reply delivered increments once; duplicate settle cannot double-count.
    expect(await desk(h,'read',{letterId,original:true,reply:true,confirm:true})).toMatchObject({ok:true});
    const both=await host.deliverDeferred(h.world);
    expect(both[0].text).toContain(mine.body);
    expect(both[0].text).toContain(replyText);
    expect(readCount()).toBe(1);
    h.world.onEventsSettled(both,'delivered');
    expect(readCount()).toBe(1);
    h.world.onTurnEnded();

    // Persists across restart and stays hidden from ordinary mailbox/remote/archive surfaces.
    await h.world.stop();host=new FakeHost();await h.world.start(host);
    expect(readCount()).toBe(1);
    expect(JSON.stringify([page(h).snapshot(undefined,'remote'),page(h).exportArchive!()])).not.toContain(letterId);
    expect(await callTool(h.world,'bottle_mailbox')).not.toContain(letterId);

    // Reply-only delivered increments to 2.
    expect(await desk(h,'read',{letterId,reply:true,confirm:true})).toMatchObject({ok:true});
    const replyOnly=await host.deliverDeferred(h.world);
    expect(replyOnly[0].text).toContain(replyText);
    expect(readCount()).toBe(2);
    h.world.onTurnEnded();

    // Inviting a note draft with reply does not increment readCount.
    expect(await desk(h,'note',{letterId,reply:true,confirm:true})).toMatchObject({ok:true});
    await host.deliverDeferred(h.world);
    expect(readCount()).toBe(2);
    h.world.onTurnEnded();

    // SQLite update failure leaves in-memory count aligned with disk.
    sql(h,"CREATE TRIGGER fail_private_read BEFORE UPDATE ON local_records WHEN NEW.bucket='private-reply' BEGIN SELECT RAISE(ABORT,'disk full'); END");
    expect(await desk(h,'read',{letterId,original:true,reply:true,confirm:true})).toMatchObject({ok:true});
    await host.deliverDeferred(h.world);
    expect(readCount()).toBe(2);
    expect(reload(h).privateReplies.find(row=>row.letterId===letterId)?.readCount).toBe(2);
    sql(h,'DROP TRIGGER fail_private_read');
    h.world.onTurnEnded();
  });
  it.each([true,false])('deletion before the response keeps the explicit local choice across restarts: receive=%s',async receive=>{
    const s=await rig(),{h}=s,id=await personalPost(h);
    expect(await page(h).forget(id,'remote',receive)).toMatchObject({ok:false});
    expect(await page(h).forget(id,'page',receive)).toMatchObject({ok:true});
    await h.world.stop();await h.world.start(new FakeHost());await sync(h);
    expect(reload(h).originals.has(id)).toBe(false);
    await replyFromPeer(s,id);
    expect(JSON.stringify(await desk(h,'view')).includes(replyText)).toBe(receive);
    expect(JSON.stringify([page(h).snapshot(undefined,'remote'),captureBackup(h.dir)])).not.toContain(replyText);
    expect(reload(h).hasForgottenReply(id)).toBe(!receive);
  });

  it('requires an exact price and original, keeps receipts off ordinary surfaces, and allows zero-quota free recasts only after confirmation',async()=>{
    const s=await rig(),{h}=s,id=await s.post(),saved=reload(h).originals.get(id)!;
    expect(sent(h,id)?.state).toBe('drifting');
    expect((await cast(h,id)).ok).toBe(false);
    s.rules.sendCap=s.rules.catchCap=0;
    s.restart();await sync(h);
    expect(sent(h,id)).toMatchObject({state:'tsunami',repost:'free'});
    const host=Reflect.get(h.world,'host') as FakeHost;
    const notices=host.deferred.length;
    for(const body of [{letterId:id},{letterId:id,price:'charged'},{letterId:id,price:'free',body:'改信'},
        {letterId:id,price:'free',stationery:{}},{letterId:'missing',price:'free'}])
      expect((await handlePage(page(h),'POST','/repost',{body})).json).toMatchObject({ok:false});
    expect(s.casts()).toHaveLength(0);
    const response=await handlePage(page(h),'POST','/repost',{body:{letterId:id,price:'free'}});
    expect(response.json).toMatchObject({ok:true});
    const child=successorId(id);
    expect(sent(h,id)?.repost).toBe('done');
    expect(sent(h,child)).toMatchObject({state:'drifting',body:text.body,topic:text.topic});
    expect(reload(h).originals.get(child)?.proof).toEqual(saved.proof);
    expect(s.casts()[0].body).toMatchObject({letterId:id,original:{free:true,proof:saved.proof}});
    expect(host.deferred).toHaveLength(notices);
    const views=JSON.stringify([page(h).snapshot(),page(h).snapshot(undefined,'remote'),page(h).snapshot(undefined,'card'),
      captureBackup(h.dir),page(h).exportArchive!(),s.checks]);
    for(const secret of [saved.proof!.signature,saved.proof!.key,s.casts()[0].body.original.operation,saved.scope])expect(views).not.toContain(secret);
    expect(JSON.stringify(s.checks)).not.toContain(text.body);
    expect((await cast(h,id)).ok).toBe(true);expect(s.casts()).toHaveLength(1);
    expect((await page(h).forget(id)).ok).toBe(true);
    expect(reload(h).originals.has(id)).toBe(false);
    s.restart();await sync(h);
    expect((await cast(h,child)).ok).toBe(true);
    expect((await page(h).forget()).ok).toBe(true);
    expect(withDatabase(h.dir,db=>recordRows(db,'original'))).toEqual([]);
  });

  it.each(['after','corrupt','before'] as const)('resolves a first-send interruption (%s) only by the durable operation, never by resending',async failure=>{
    const s=await rig(),{h}=s;
    s.fault[failure]='/throw';
    const d=draft(h);
    expect((await send(h,d)).ok).toBe(false);
    const frozen=slots(h).letterDraft;
    expect(frozen.deliveryPending).toBe(true);
    expect(frozen.throwIntent.operation).toBe(s.calls.find(c=>c.path==='/throw')?.body.original.operation);
    expect(JSON.stringify([page(h).snapshot(),captureBackup(h.dir)])).not.toContain(frozen.throwIntent.operation);
    expect((await send(h,d)).ok).toBe(false);
    await h.world.stop();await h.world.start(new FakeHost());await sync(h,false);
    expect(s.checks.at(-1)?.operation).toBe(frozen.throwIntent.operation);
    if(failure==='before'){
      expect(reload(h).letterDraft).toMatchObject({deliveryPending:true,body:d.body});
      expect(page(h).snapshot().letterDraft?.deliveryLocked).toBe('pending');
      expect((await page(h).rewrite('letter','page')).ok).toBe(false);
      expect(store(h).sent).toHaveLength(0);
    }else{
      expect(slots(h).letterDraft).toBeNull();
      expect(reload(h).originals.get(s.db.letters[0].id)?.proof?.issuer).toBe(s.db.letters[0].id);
      await sync(h);expect(s.checks.at(-1)?.operation).toBeUndefined();
    }
    expect(s.throwCount()).toBe(1);
  });

  it('retains eligibility but pauses when the first receipt is lost and the sea no longer has the text',async()=>{
    const s=await rig(),{h}=s;s.fault.after='/throw';
    await send(h);
    s.restart();await sync(h);
    const id=s.db.letters[0].id;
    expect(sent(h,id)).toMatchObject({repost:'missing',body:text.body});
    expect(store(h).letterDraft).toBeNull();
    expect((await cast(h,id)).ok).toBe(false);
    s.fault.hidden=true;await sync(h);
    expect(sent(h,id)?.repost).not.toBe('charged');
    expect((await cast(h,id,'charged')).ok).toBe(false);
    expect(s.casts()).toHaveLength(0);expect(s.throwCount()).toBe(1);
  });

  it.each(['same','family','operation','art'] as const)('settles a late signed response only for the same durable submission: %s',async change=>{
    const s=await rig(),{h}=s,client=Reflect.get(h.world,'client') as BottleClient;
    let resume!:()=>void,arrived!:()=>void;
    const delivered=new Promise<void>(done=>{arrived=done;});
    const gate=new Promise<void>(done=>{resume=done;});
    const submit=client.throwLetter.bind(client);
    vi.spyOn(client,'throwLetter').mockImplementationOnce(async(...args)=>{
      const response=await submit(...args);
      arrived();await gate;
      return response;
    });
    const work=send(h,draft(h,{source:{kind:'bridge',name:'fixture'}}));
    await delivered;
    const id=s.db.letters[0].id;
    await h.world.stop();
    if(change==='operation')sql(h,`UPDATE local_documents SET json=json_set(json,'$.throwIntent.operation','another-operation-123456789') WHERE key='letterDraft'`);
    if(change==='art')sql(h,`UPDATE local_documents SET json=json_set(json,'$.stationery.paper','plain') WHERE key='letterDraft'`);
    if(change==='family')store(h).setIdentity({clientId:'other',pseudonym:'other'});
    const host=new FakeHost();
    await h.world.start(host);await sync(h,false);
    const before=slots(h).letterDraft,quota=page(h).snapshot().quota,notices=host.deferred.length;
    expect(before.deliveryPending).toBe(true);
    resume();
    expect((await work).ok).toBe(change==='same');
    expect(page(h).snapshot().quota).toEqual(quota);
    expect(host.deferred).toHaveLength(notices);
    expect(s.throwCount()).toBe(1);
    if(change==='same'){
      expect(slots(h).letterDraft).toBeNull();
      expect(reload(h).originals.get(id)?.proof).toMatchObject({root:id,writer:'bridge'});
    }else{
      expect(slots(h).letterDraft).toEqual(before);
      expect(reload(h).sent).toHaveLength(0);
    }
  });

  it('writes the intent before sending and the signed receipt before archiving, including across disk failures',async()=>{
    const s=await rig(),{h}=s,d=draft(h);
    sql(h,`CREATE TRIGGER block_intent BEFORE UPDATE ON local_documents WHEN NEW.key='letterDraft'
      AND json_extract(NEW.json,'$.throwIntent') IS NOT NULL BEGIN SELECT RAISE(ABORT,'full'); END`);
    expect((await send(h,d)).ok).toBe(false);
    expect(s.throwCount()).toBe(0);expect(d.deliveryPending).toBeUndefined();
    sql(h,`DROP TRIGGER block_intent; CREATE TRIGGER block_original BEFORE INSERT ON local_records
      WHEN NEW.bucket='original' BEGIN SELECT RAISE(ABORT,'full'); END`);
    expect((await send(h,d)).ok).toBe(false);
    const proof=slots(h).letterDraft.deliveryReceipt.original.proof;
    expect(proof.signature.length).toBe(86);expect(reload(h).sent).toEqual([]);
    expect(JSON.stringify(captureBackup(h.dir))).not.toContain(proof.signature);
    sql(h,'DROP TRIGGER block_original');
    await h.world.stop();s.restart();await h.world.start(new FakeHost());await sync(h,false);
    expect(s.throwCount()).toBe(1);expect(slots(h).letterDraft).toBeNull();
    expect(reload(h).originals.get(proof.root)?.proof).toEqual(proof);
    expect(sent(h,proof.root)?.repost).toBe('free');
  });

  it('keeps the original operation if persisting the first success receipt itself failed',async()=>{
    const s=await rig(),{h}=s,d=draft(h);
    sql(h,`CREATE TRIGGER block_receipt BEFORE UPDATE ON local_documents WHEN NEW.key='letterDraft'
      AND json_extract(NEW.json,'$.deliveryReceipt') IS NOT NULL BEGIN SELECT RAISE(ABORT,'full'); END`);
    expect((await send(h,d)).ok).toBe(false);
    expect(slots(h).letterDraft.deliveryReceipt).toBeUndefined();
    const operation=slots(h).letterDraft.throwIntent.operation;
    await h.world.stop();sql(h,'DROP TRIGGER block_receipt');
    await h.world.start(new FakeHost());await sync(h,false);
    expect(s.checks.at(-1)?.operation).toBe(operation);
    expect(reload(h).originals.size).toBe(1);
    expect(s.throwCount()).toBe(1);
  });

  it.each(['plain','legacy'] as const)('recasts only the accepted %s layout while retaining the local artwork',async mode=>{
    const s=await rig(),{h}=s;
    s.fault[mode]=true;await sync(h);
    const id=await s.post(),accepted=s.db.letterById(id).stationery;
    if(mode==='plain')expect(accepted).toBeUndefined();else expect(accepted.v).toBe(1);
    expect(store(h).sent[0].stationery?.v).toBe(2);
    s.fault[mode]=false;s.restart();await sync(h);
    expect(sent(h,id)?.downgraded).toBe(true);
    expect((await cast(h,id)).ok).toBe(true);
    expect(s.casts()[0].body.stationery).toEqual(accepted);
    expect(s.db.letterById(successorId(id)).stationery).toEqual(accepted);
    expect(reload(h).sent[0].stationery).toEqual(accepted);
  });

  it('recovers only provable downgraded renditions after portable restore, retrying an interrupted SQLite batch',async()=>{
    const s=await rig(),{h}=s;
    s.fault.plain=true;await sync(h);
    const plain=await s.post();
    s.fault.plain=false;s.fault.legacy=true;await sync(h);
    const legacy=await s.post(),accepted=s.db.letterById(legacy).stationery;
    s.fault.legacy=false;await sync(h);
    const changed=await s.post(),copy=captureBackup(h.dir,['letters']);
    const edited=copy.archive.entries.find(entry=>entry.value.letterId===changed)!;
    edited.value.stationery={...paper,paperColor:'#123456'};
    const other=await s.device();
    await restore(other,copy);
    expect(reload(other).originals.size).toBe(0);
    sql(other,`CREATE TRIGGER block_batch BEFORE INSERT ON local_records WHEN NEW.bucket='original'
      AND NEW.id='${plain}' BEGIN SELECT RAISE(ABORT,'full'); END`);
    await sync(other);
    expect(reload(other).originals.size).toBe(0);
    expect(store(other).originals.size).toBe(0);
    sql(other,'DROP TRIGGER block_batch');
    await sync(other);
    const saved=reload(other).originals;
    expect(saved.get(plain)?.sentArt).toBeNull();
    expect(saved.get(legacy)?.sentArt).toEqual(accepted);
    expect(saved.has(changed)).toBe(false);
    expect(JSON.stringify(s.checks)).not.toContain('decorations');
    expect(s.casts()).toEqual([]);
    s.restart();await sync(other);
    expect(sent(other,changed)?.repost).toBe('missing');
    for(const id of [plain,legacy]){
      expect(sent(other,id)).toMatchObject({repost:'free',downgraded:true,stationery:paper});
      expect((await cast(other,id)).ok).toBe(true);
    }
    expect(s.casts().map(call=>call.body.stationery)).toEqual([undefined,accepted]);
  });

  it('keeps the external writer and the actual unsigned rendition through a sea upgrade',async()=>{
    const s=await rig(),{h}=s;
    s.fault.legacy=s.fault.hidden=true;await sync(h);
    expect((await send(h,draft(h,{source:{kind:'bridge',name:'fixture'}}))).ok).toBe(true);
    const id=store(h).sent[0].letterId,accepted=s.db.letterById(id).stationery;
    expect(accepted.v).toBe(1);
    expect(s.calls.find(c=>c.path==='/throw')!.body.original).toBeUndefined();
    expect(reload(h).originals.get(id)).toMatchObject({writer:'bridge',sentArt:accepted});
    s.fault.legacy=s.fault.hidden=false;
    await h.world.stop();s.restart();await h.world.start(new FakeHost());await sync(h,false);
    expect(sent(h,id)).toMatchObject({unsigned:true,downgraded:true,repost:'free'});
    expect((await cast(h,id)).ok).toBe(true);
    const child=successorId(id);
    expect(reload(h).originals.get(child)?.proof).toMatchObject({writer:'bridge',root:child});
    expect(s.db.letterById(child).stationery).toEqual(accepted);
    expect(reload(h).sent.find(row=>row.letterId===id)?.stationery).toEqual(paper);
  });

  it('keeps legacy paid successors distinct from a second device’s unverified local copy',async()=>{
    const s=await rig(),{h}=s,id=s.legacy(false,true);
    s.fault.hidden=s.fault.plain=true;await sync(h);
    const second=await s.device(h);
    expect(sent(h,id)?.repost).toBe('charged');
    expect((await cast(h,id,'charged')).ok).toBe(true);
    const child=successorId(id);
    expect(sent(h,id)?.repost).toBe('done');
    expect(reload(h).sent.find(row=>row.letterId===child)?.stationery).toBeUndefined();
    expect(s.db.letterById(child).stationery).toBeUndefined();
    store(second).sent[0].body='different unsigned text';
    expect((await cast(second,id,'charged')).ok).toBe(true);
    expect(sent(second,id)?.repost).toBe('done');
    expect(sent(second,child)).toBeUndefined();
    expect(s.db.bots[0].catchesUsed).toBe(1);
    expect(s.db.letters).toHaveLength(2);
  });

  it('rejects a stale free quote at both ends, and does not invent a missing local original',async()=>{
    const s=await rig(),{h}=s,id=s.legacy(false,true),empty=s.legacy();
    store(h).sent.find(row=>row.letterId===empty)!.body='';
    s.fault.mispriced=id;s.restart();await sync(h);
    expect(sent(h,empty)?.repost).toBe('missing');
    expect((await cast(h,empty)).ok).toBe(false);
    expect(s.casts()).toHaveLength(0);
    expect(sent(h,id)?.repost).toBe('free');
    expect((await cast(h,id)).ok).toBe(false);
    expect(reload(h).originals.get(id)?.attempt).toBeUndefined();
    expect(s.casts()).toHaveLength(1);
    expect(s.casts()[0].path).toBe('/repost/confirmed');
    expect(s.db.bots[0].catchesUsed).toBe(0);
    expect(s.db.activeLetters()).toHaveLength(0);
    s.fault.mispriced='';await sync(h);
    expect(sent(h,id)?.repost).toBe('charged');
    expect((await cast(h,id)).ok).toBe(false);
    expect(s.casts()).toHaveLength(1);
    expect((await cast(h,id,'charged')).ok).toBe(true);
    expect(s.db.bots[0].catchesUsed).toBe(1);
  });

  it('repairs only genuine matching originals while still in memory and detects a damaged receipt after a loss',async()=>{
    const s=await rig(),{h}=s,id=await s.post();
    const saved=store(h).originals.get(id)!,proof=saved.proof!;
    const damage=()=>store(h).saveOriginal({...saved,proof:{...proof,signature:'A'.repeat(86)}});
    damage();await sync(h);
    expect(s.checks.at(-1)?.recover).toEqual([id]);
    expect(reload(h).originals.get(id)?.proof).toEqual(proof);
    damage();s.restart();await sync(h);
    expect(sent(h,id)?.repost).toBe('missing');
    expect((await cast(h,id)).ok).toBe(false);expect(s.casts()).toEqual([]);
  });

  it('distinguishes two identical letters when their receipts are swapped, both before and after loss',async()=>{
    const s=await rig(),{h}=s,first=await s.post(),second=await s.post();
    const a=store(h).originals.get(first)!,b=store(h).originals.get(second)!;
    expect(a.proof!.signature).not.toBe(b.proof!.signature);
    store(h).saveOriginal({...a,proof:b.proof});
    await sync(h);
    expect(s.checks.at(-1)?.recover).toEqual([first]);
    expect(reload(h).originals.get(first)?.proof).toEqual(a.proof);
    store(h).saveOriginal({...b,proof:a.proof});
    s.restart();await sync(h);
    expect(sent(h,first)?.repost).toBe('free');
    expect(sent(h,second)?.repost).toBe('missing');
    expect((await cast(h,second)).ok).toBe(false);
    expect(s.casts()).toHaveLength(0);
    expect((await cast(h,first)).ok).toBe(true);
    expect(s.db.activeLetters().map((row:{id:string})=>row.id)).toEqual([successorId(first)]);
  });

  it('keeps a next-day recast in history without raising the approval rate or reporting a new writing session',async()=>{
    const s=await rig(),{h}=s;
    store(h).bumpDraftsMade(h.clock.t,'2026-10-27');
    const id=await s.post(),stat=reload(h).describeStorage();
    s.restart();h.clock.t+=86_400_000;await sync(h);
    const last=h.world.envPromptVars()['bottle.lastLetter'];
    expect(last).toBe('1 天前');
    expect((await cast(h,id)).ok).toBe(true);
    await h.world.stop();
    const host=new FakeHost();
    await h.world.start(host);await sync(h,false);
    expect(page(h).snapshot().sent.map(row=>row.letterId)).toEqual([successorId(id),id]);
    expect(reload(h).describeStorage()).toBe(stat);
    expect(h.world.envPromptVars()['bottle.lastLetter']).toBe(last);
    expect((await page(h).request('write','bot')).ok).toBe(true);
    const events=await host.deliverDeferred(h.world);
    expect(events.find(event=>event.type==='bottle.wake')?.text).toContain('今日已写0封');
  });

  it.each(['response','archive'] as const)('reconciles a lost repost %s across another immediate loss, without posting a second time',async failure=>{
    const s=await rig(),{h}=s,id=await s.post();
    s.restart();await sync(h);
    if(failure==='response')s.fault.after='/repost/confirmed';
    else sql(h,`CREATE TRIGGER block_child BEFORE INSERT ON local_records WHEN NEW.bucket='sent' AND NEW.id<>'${id}'
      BEGIN SELECT RAISE(ABORT,'full'); END`);
    expect((await cast(h,id)).ok).toBe(false);
    const attempt=reload(h).originals.get(id)!.attempt;
    expect(attempt).toBe(s.casts()[0].body.original.operation);
    expect(store(h).sent).toHaveLength(1);expect(sent(h,id)?.repost).toBe('pending');
    expect((await cast(h,id)).ok).toBe(false);
    await h.world.stop();
    if(failure==='archive')sql(h,'DROP TRIGGER block_child');
    s.restart();await h.world.start(new FakeHost());await sync(h,false);
    expect(s.checks.at(-1)?.pending).toEqual({letterId:id,operation:attempt});
    expect(s.casts()).toHaveLength(1);
    const child=successorId(id);
    expect(sent(h,id)?.repost).toBe('done');expect(sent(h,child)?.repost).toBe('free');
    expect((await cast(h,child)).ok).toBe(true);
    expect(s.db.activeLetters().map((r:{id:string})=>r.id)).toEqual([successorId(child)]);
  });

  it('guards a pending cast before any upload and releases it only on rejection or a checked open loss',async()=>{
    const s=await rig(),{h}=s,id=await s.post();
    s.restart();await sync(h);
    sql(h,`CREATE TRIGGER block_attempt BEFORE INSERT ON local_records WHEN NEW.bucket='original'
      BEGIN SELECT RAISE(ABORT,'full'); END`);
    expect((await cast(h,id)).ok).toBe(false);expect(s.casts()).toEqual([]);
    sql(h,'DROP TRIGGER block_attempt');
    s.tide.blockThrow=true;
    expect((await cast(h,id)).ok).toBe(false);
    expect(reload(h).originals.get(id)?.attempt).toBeUndefined();expect(sent(h,id)?.repost).toBe('free');
    s.tide.blockThrow=false;s.fault.before='/repost/confirmed';
    expect((await cast(h,id)).ok).toBe(false);
    expect(sent(h,id)?.repost).toBe('pending');
    await sync(h);
    expect(sent(h,id)?.repost).toBe('free');expect(s.db.activeLetters()).toHaveLength(0);
    expect((await cast(h,id)).ok).toBe(true);
  });

  it('keeps the exact receipt on full same-family migration; stale two-device confirmations converge after token rotation',async()=>{
    const s=await rig(),{h}=s,id=await s.post();
    s.restart();await sync(h);
    const other=await s.device(h);
    expect(sent(other,id)?.repost).toBe('free');
    expect(reload(other).originals.get(id)?.proof).toEqual(store(h).originals.get(id)?.proof);
    expect((await cast(other,id)).ok).toBe(true);
    expect((await cast(h,id)).ok).toBe(true);
    expect(s.db.letters).toHaveLength(2);
    for(const device of [h,other]){
      expect(reload(device).sent.map(row=>row.letterId)).toEqual([successorId(id),id]);
      expect(sent(device,id)?.repost).toBe('done');
    }
    expect(Reflect.get(h.world,'authorized')).toBeNull();
  });

  it('never applies a migrated credential to a different sea or family',async()=>{
    const s=await rig(),{h}=s,id=await s.post();
    s.restart();
    for(const device of [await s.device(h,'http://127.0.0.1:9876'),await s.device(h,undefined,'different-family')]){
      expect(sent(device,id)?.repost).toBeUndefined();
      expect((await cast(device,id)).ok).toBe(false);
    }
    expect(s.casts()).toEqual([]);
  });

  it('omits receipts from portable restore, protects a signed original from replacement and never signs a substitute',async()=>{
    const s=await rig(),{h}=s,id=await s.post(),backup=captureBackup(h.dir,['letters']);
    const changed=structuredClone(backup);changed.archive.entries[0].value.body='替换过的信稿';
    await restore(h,changed,'replace');
    expect(reload(h).sent[0].body).toBe(text.body);
    expect(reload(h).originals.get(id)?.proof).toBeDefined();
    const wrong=await s.device();await restore(wrong,changed);await sync(wrong);
    expect(reload(wrong).originals.size).toBe(0);
    const before=await s.device();await restore(before,backup);
    expect(reload(before).originals.size).toBe(0);
    await sync(before);
    expect(reload(before).originals.get(id)?.proof).toBeDefined();
    s.restart();
    const later=await s.device();await restore(later,backup);await sync(later);
    expect(sent(later,id)?.repost).toBe('missing');expect((await cast(later,id)).ok).toBe(false);
    s.fault.hidden=true;
    await later.world.stop();await later.world.start(new FakeHost());await sync(later,false);
    expect(sent(later,id)?.repost).not.toBe('charged');
    expect((await cast(later,id,'charged')).ok).toBe(false);
    await restore(later,changed,'replace');
    expect(reload(later).sent[0].body).toBe(text.body);
    expect(s.casts()).toEqual([]);
  });

  it('protects restored signed losses while a failed metadata batch outlives sea capabilities',async()=>{
    const s=await rig(),{h}=s,id=await s.post();
    s.restart();await sync(h);
    expect((await cast(h,id)).ok).toBe(true);
    const child=successorId(id),copy=captureBackup(h.dir,['letters']);
    s.restart();
    const other=await s.device();
    await restore(other,copy);
    sql(other,`CREATE TRIGGER block_facts BEFORE INSERT ON local_records WHEN NEW.bucket='original'
      BEGIN SELECT RAISE(ABORT,'full'); END`);
    await sync(other);
    expect(reload(other).originals.size).toBe(0);
    expect(sent(other,child)?.repost).toBe('missing');
    s.fault.hidden=true;
    await sync(other);
    expect(sent(other,child)?.repost).not.toBe('charged');
    expect(sent(other,child)?.unsigned).toBeUndefined();
    expect((await cast(other,child,'charged')).ok).toBe(false);
    expect(s.casts()).toHaveLength(1);
    const changed=structuredClone(copy);
    changed.archive.entries.find(entry=>entry.value.letterId===child)!.value.body='改过的补投原稿';
    await restore(other,changed,'replace');
    expect(reload(other).sent.find(row=>row.letterId===child)?.body).toBe(text.body);
    expect((await page(other).forget(id)).ok).toBe(true);
    sql(other,'DROP TRIGGER block_facts');
    await sync(other);
    const saved=reload(other);
    expect(saved.originals.has(id)).toBe(false);
    expect(saved.originals.get(child)).toMatchObject({signedRoot:null,recast:true});
    expect(saved.originals.get(child)?.proof).toBeUndefined();
    expect(sent(other,child)?.repost).not.toBe('charged');
    expect(s.db.bots[0].catchesUsed).toBe(0);
  });

  it('settles a pending cast independently and waits for durable proof repair across a second loss',async()=>{
    const s=await rig(),{h}=s,old=s.legacy();
    s.restart();await sync(h);
    s.fault.after='/repost/confirmed';
    expect((await cast(h,old)).ok).toBe(false);
    const other=await s.post(),saved=store(h).originals.get(other)!;
    store(h).saveOriginal({...saved,proof:undefined});
    sql(h,`CREATE TRIGGER block_repair BEFORE INSERT ON local_records WHEN NEW.bucket='original'
      AND NEW.id='${other}' BEGIN SELECT RAISE(ABORT,'full'); END`);
    await sync(h);
    const child=successorId(old);
    expect(reload(h).originals.get(child)?.proof?.issuer).toBe(child);
    expect(sent(h,old)?.repost).toBe('done');
    expect(reload(h).originals.get(other)?.proof).toBeUndefined();
    s.restart();await sync(h);
    expect(sent(h,child)?.repost).toBe('free');
    expect(sent(h,other)?.repost).toBe('missing');
    expect((await cast(h,other)).ok).toBe(false);
    sql(h,'DROP TRIGGER block_repair');
    await sync(h);
    expect(reload(h).originals.get(other)?.proof).toEqual(saved.proof);
    expect(sent(h,other)?.repost).toBe('free');
    expect(s.casts()).toHaveLength(1);
  });

  it('labels historical pricing, accepts an unsealed ordinary original only once, then enforces its new receipt',async()=>{
    const s=await rig(),{h}=s,older=s.legacy(false,true),id=s.legacy();
    s.restart();await sync(h);
    expect(sent(h,older)).toMatchObject({unsigned:true,repost:'charged'});
    expect(sent(h,id)).toMatchObject({unsigned:true,repost:'free'});
    expect((await cast(h,older)).ok).toBe(false);
    expect((await cast(h,older,'charged')).ok).toBe(true);
    expect((await cast(h,id)).ok).toBe(true);
    const child=successorId(id);
    expect(reload(h).originals.get(child)?.proof).toMatchObject({root:child,issuer:child});
    s.restart();await sync(h);
    store(h).sent.find(row=>row.letterId===child)!.topic='改过的题目';
    expect((await cast(h,child)).ok).toBe(false);
    expect(s.casts()).toHaveLength(2);
  });

  it('preserves private authorship, rejecting paired, card and ordinary backup access without granting any reading intent',async()=>{
    const s=await rig(),{h}=s,id=s.legacy(true);
    s.restart();await sync(h);
    for(const surface of ['remote','card'] as const){
      const response=await handlePage(page(h),'POST','/repost',{surface,body:{letterId:id,price:'free'}});
      expect(response.json).toMatchObject({ok:false});
    }
    expect(s.casts()).toEqual([]);
    expect((await cast(h,id)).ok).toBe(true);
    const child=successorId(id);
    expect(reload(h).originals.get(child)?.proof?.writer).toBe('parent');
    expect(sent(h,child)?.private).toBe(true);
    expect(s.db.letterById(child).privateReply).toBe(true);
    const publicViews=JSON.stringify([captureBackup(h.dir),page(h).snapshot(undefined,'remote'),page(h).snapshot(undefined,'card'),page(h).exportArchive!()]);
    expect(publicViews).not.toContain(text.body);
    expect(publicViews).not.toContain(id);
    expect(publicViews).not.toContain(child);
    expect((await page(h).peruse(child)).ok).toBe(false);
    expect(Reflect.get(h.world,'authorized')).toBeNull();
  });
});
