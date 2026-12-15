import {createHash} from 'node:crypto';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {gzipSync} from 'node:zlib';
import {afterEach,describe,expect,it,vi} from 'vitest';
import type {Api} from '../server/app.ts';
import type {MailboxItem,ReplyAck,ReplyLandingState,SyncReq,SyncRes} from '../shared/contract.ts';
import {captureBackup} from '../world/data-backup.ts';
import {recordRows,withDatabase} from '../world/local-db.ts';
import {handlePage} from '../world/page.ts';
import {LocalStore} from '../world/store.ts';
import {FakeHost} from './fake-host.ts';
import {callTool,makeHarness,type Harness} from './helpers.ts';

const hash=(text:string)=>createHash('sha256').update(text).digest('hex');
const owner=hash('reply-landing:'+hash('family'));
const hostOf=(h:Harness)=>Reflect.get(h.world,'host') as FakeHost;
const store=(h:Harness)=>Reflect.get(h.world,'store') as LocalStore;
const reload=(h:Harness)=>{const saved=new LocalStore(h.dir);saved.load();return saved;};
const sync=(h:Harness,force=true):Promise<void>=>Reflect.get(h.world,'syncSea').call(h.world,force);
const rigs:Harness[]=[];
let closeSea:(()=>void)|undefined;
afterEach(async()=>{
  closeSea?.();closeSea=undefined;
  for(const h of rigs.splice(0))await h.stop();
  vi.restoreAllMocks();
});

async function device(fetchImpl:typeof fetch,headlessEnabled=false){
  const h=makeHarness({port:0,config:{headlessEnabled,randomWake:false},fetchImpl});
  rigs.push(h);
  store(h).setIdentity({clientId:'family',pseudonym:'Fixture'});
  await h.world.start(new FakeHost());await sync(h,false);
  return h;
}

function item(letterId:string,privateReply=false):MailboxItem {
  return {letterId,from:`署名-${letterId}`,body:`回音-${letterId}`,at:'2026-10-26T00:00:00.000Z',
    stationery:{v:1,paper:'grid'},receipt:{owner,replyId:'r_'+letterId,...(privateReply?{private:true}:{})}};
}
function status(row:MailboxItem,available=true,landed=false):ReplyLandingState {
  return {letterId:row.letterId,replyId:row.receipt!.replyId,available,landed,...(row.receipt?.private?{private:true}:{})};
}
const ack=(row:MailboxItem):ReplyAck=>({letterId:row.letterId,replyId:row.receipt!.replyId});
function original(h:Harness,letterId:string){store(h).addSent({letterId,body:'原信-'+letterId,at:h.clock.t-86400000});}
const pageOf=(h:Harness)=>h.world.pageDeps();
const sent=(h:Harness,id:string)=>pageOf(h).snapshot().sent.find(s=>s.letterId===id)!;
const notices=(h:Harness)=>hostOf(h).deferred.filter(event=>event.type==='bottle.mail');
async function prepareRestore(target:Harness,document:ReturnType<typeof captureBackup>){
  const action=pageOf(target).dataAction!;
  const bytes=gzipSync(JSON.stringify(document));
  const {id}=await action('begin',{size:bytes.length}) as {id:string};
  await action('chunk',{id,offset:0,data:bytes.toString('base64')});
  const preview=await action('preview',{id}) as {id:string};
  return (mode:'merge'|'replace')=>action('confirm',{id:preview.id,mode,backup:false});
}
async function local(headless=false){
  const requests:SyncReq[]=[];
  const response:SyncRes={syncVersion:1,mailbox:[],noteAcks:[],notes:[],systemMail:null,
    quota:{bottles_left:4,catches_left:4,replies_left:4},replyLanding:{owner,states:[],floating:[]}};
  const h=await device(async(input,init)=>{
    const path=new URL(String(input)).pathname;
    if(path==='/register')return Response.json({token:'test',pseudonym:'Fixture'});
    if(path==='/sync'){requests.push(JSON.parse(String(init?.body)));return Response.json(response);}
    return Response.json([]);
  },headless);
  const deliver=(...items:MailboxItem[])=>{
    response.mailbox=items;response.replyLanding!.states=items.map(row=>status(row));
    return sync(h);
  };
  return {h,response,requests,deliver,last:()=>requests.at(-1)?.replyLanding?.acks};
}

it.each(['reply','reply-ack'])('only queues durably committed replies after a partial %s failure and retries despite a stale memory ID',async bucket=>{
  const {h,deliver,last,requests}=await local();
  for(const id of ['a','b','c'])original(h,id);
  const [a,b,c]=['a','b','c'].map(id=>item(id));
  withDatabase(h.dir,db=>db.exec(`CREATE TRIGGER fail_one BEFORE INSERT ON local_records WHEN NEW.bucket='${bucket}' AND NEW.id='b' BEGIN SELECT RAISE(ABORT,'disk full'); END`));
  await deliver(a,b,c);
  expect(last()).toEqual([]);
  expect(reload(h).replies.map(r=>r.letterId).sort()).toEqual(['a','c']);
  expect(sent(h,'b')).toMatchObject({state:'saveFailed'});
  expect(sent(h,'b')).not.toHaveProperty('reply');
  expect(notices(h).map(n=>n.meta?.count)).toEqual([2]);
  withDatabase(h.dir,db=>db.exec('DROP TRIGGER fail_one'));
  store(h).replies.push({letterId:'b',body:'内存中残留',from:'incomplete',at:0});
  expect(sent(h,'b')).not.toHaveProperty('reply');
  expect(sent(h,'b').state).toBe('saveFailed');
  h.clock.t+=60000;
  await deliver(a,b,c);
  expect(last()).toEqual([ack(a),ack(c)]);
  expect(reload(h).replies).toHaveLength(3);
  expect(sent(h,'b').reply).toMatchObject({body:b.body,from:b.from,at:b.at,receivedAt:h.clock.t,stationery:b.stationery,readCount:0});
  expect(notices(h).map(n=>n.meta?.count)).toEqual([2,1]);
  expect(pageOf(h).snapshot().replySaveFailed).toBeUndefined();
  expect(JSON.stringify(requests)).not.toMatch(/回音|原信|署名|grid|receivedAt|readCount/);
});

it('does not infer delivery from an old saved copy, a deleted reply, or a repeated download',async()=>{
  const {h,deliver,last}=await local();
  const old=item('legacy'),fresh=item('new');
  store(h).addReply({letterId:old.letterId,body:'旧版已保存',at:1,from:'旧署名'});
  await deliver(old,fresh);
  expect(notices(h)).toHaveLength(1);
  expect((await pageOf(h).forget('new')).ok).toBe(true);
  await deliver(old,fresh);
  expect(last()).toEqual([]);
  expect(reload(h).replies).toMatchObject([{body:'旧版已保存'}]);
  expect(reload(h).replies[0].receivedAt).toBeUndefined();
  expect(reload(h).hasForgottenReply('new')).toBe(true);
  expect((await hostOf(h).deliverDeferred(h.world)).filter(e=>e.type==='bottle.mail')).toEqual([]);
});

it('requires matched, complete, unique replies; a bad item cannot block the rest of a batch',async()=>{
  const {h,response,last}=await local();
  const a=item('a'),b=item('b'),c=item('c'),d=item('d'),e=item('e'),f=item('f');
  response.replyLanding!.states=[a,b,c,d,e,f].map(row=>status(row));
  response.mailbox=[{...a,receipt:{...a.receipt!,owner:'not-me'}},{...b,receipt:c.receipt},
    {...c,at:'broken'},d,{...d,body:'different'},e,{...f,body:''}];
  await sync(h);
  expect(reload(h).replies.map(r=>r.letterId)).toEqual(['e']);
  response.mailbox=[];response.replyLanding!.states=[];
  await sync(h);
  expect(last()).toEqual([ack(e)]);
  expect(notices(h)).toHaveLength(1);
});

it('rejects a damaged attachment without silently downgrading the reply or acknowledging it',async()=>{
  const {h,deliver,last,response}=await local();
  const a=item('damaged');
  original(h,a.letterId);
  await deliver({...a,stationery:{v:1,customSvg:'<not-svg/>'}});
  expect(sent(h,a.letterId).state).toBe('landing');
  expect(notices(h)).toHaveLength(0);
  expect(reload(h).replies).toHaveLength(0);
  await deliver(a,a);
  expect(last()).toEqual([]);
  expect(sent(h,a.letterId).reply?.stationery).toEqual(a.stationery);
  expect(notices(h)).toHaveLength(1);
  response.replyLanding!.states=[{...status(a,false,true),replyId:'another'}];
  response.mailbox=[];
  await sync(h);await sync(h);
  expect(last()).toEqual([ack(a)]);
  expect(sent(h,a.letterId).state).toBe('replied');
});

it('does not use another receipt to report a loss or a household landing for an accepted reply',async()=>{
  const {h,response}=await local();
  const row=item('bound');
  original(h,row.letterId);
  response.replyLanding!.states=[status(row,false,false)];
  await sync(h);
  expect(sent(h,row.letterId).state).toBe('unconfirmed');
  response.replyLanding!.states=[{...status(row,false,true),replyId:'unrelated'}];
  await sync(h);
  expect(sent(h,row.letterId).state).toBe('unconfirmed');
  response.replyLanding!.states=[status(row,false,true)];
  await sync(h);
  expect(sent(h,row.letterId).state).toBe('landed');
  expect(notices(h)).toHaveLength(0);
});

it('shares the sync byte limit with other receipts and gives later replies a turn when earlier pairs stay unresolved',async()=>{
  const {h,response,deliver,last,requests}=await local();
  const batch=Array.from({length:105},(_,n)=>item('batch-'+n));
  for(const row of batch)row.receipt!.replyId+='海'.repeat(80);
  await deliver(...batch);
  response.mailbox=[];
  response.replyLanding!.states=[];
  const papers=Array.from({length:100},(_,n)=>'note-'+n+'x'.repeat(50));
  for(const id of papers)Reflect.get(h.world,'pendingNoteAcks').add(id);
  const submitted=new Set<string>();
  for(let i=0;i<4;i++){
    await sync(h);
    expect(Buffer.byteLength(JSON.stringify(requests.at(-1)))).toBeLessThanOrEqual(16*1024);
    expect(requests.at(-1)!.noteAcks).toEqual(papers);
    expect(last()!.length).toBeLessThanOrEqual(100);
    for(const pair of last()!)submitted.add(pair.letterId);
  }
  expect(submitted.size).toBe(batch.length);
  expect(withDatabase(h.dir,db=>recordRows(db,'reply-ack'))).toHaveLength(batch.length);
  response.replyLanding!.states=batch.map(row=>status(row,false,true));
  response.noteAcks=papers;
  for(let i=0;i<4;i++)await sync(h);
  expect(last()).toEqual([]);
  expect(notices(h)).toHaveLength(1);
});

it('stops promising a retry once loss is explicit; late household evidence can still correct the status',async()=>{
  const {h,deliver,response,last}=await local();
  const row=item('lost');
  original(h,row.letterId);
  withDatabase(h.dir,db=>db.exec("CREATE TRIGGER block_save BEFORE INSERT ON local_records WHEN NEW.bucket='reply' BEGIN SELECT RAISE(ABORT,'disk full'); END"));
  await deliver(row);
  expect(pageOf(h).snapshot().replySaveFailed).toBe(true);
  response.mailbox=[];response.replyLanding!.states=[status(row,false,false)];
  await sync(h);
  expect(pageOf(h).snapshot().replySaveFailed).toBeUndefined();
  expect(sent(h,row.letterId).state).toBe('unconfirmed');
  response.replyLanding!.states=[status(row,false,true)];
  await sync(h);
  expect(sent(h,row.letterId).state).toBe('landed');
  expect(last()).toEqual([]);
  expect(notices(h)).toHaveLength(0);
});

it('ties pending work, delayed notices and private views to the current account, even while a request is in flight',async()=>{
  const {h,deliver,response,last,requests}=await local(true);
  const row=item('isolated',true),later=item('late');
  await deliver(row);
  const before=store(h).identity!;
  const other={clientId:'unrelated',pseudonym:'Other'};
  store(h).setIdentity(other);
  expect(pageOf(h).snapshot().standaloneReplies).toEqual([]);
  expect(await notices(h)[0].render()).toBeNull();
  await deliver(later);
  expect(last()).toEqual([]);
  expect(requests.at(-1)?.replyLanding?.owner).not.toBe(owner);
  expect(store(h).replies).toHaveLength(0);
  store(h).setIdentity(before);
  const client=Reflect.get(h.world,'client');
  let resolveResponse!:(response:SyncRes)=>void;
  const pending=new Promise<SyncRes>(resolve=>{resolveResponse=resolve;});
  vi.spyOn(client,'sync').mockReturnValueOnce(pending);
  const work=sync(h);
  store(h).setIdentity(other);
  resolveResponse(response);
  await work;
  expect(reload(h).replies).toHaveLength(0);
  store(h).setIdentity(before);
  await deliver(row);
  expect(last()).toEqual([ack(row)]);
  expect(pageOf(h).snapshot().standaloneReplies?.[0].body).toBe(row.body);
});

it('preserves real pending copies on replacement, never exports or imports an ACK, private text or a notification grant',async()=>{
  const {h,deliver,last}=await local(true);
  const normal=item('normal'),isolated=item('hidden',true);
  await deliver(normal,isolated);
  const snapshot=captureBackup(h.dir,['letters']);
  expect(JSON.stringify(snapshot)).not.toMatch(/hidden|replyId|r_normal|scope|reply-ack|reply-state|owner/);
  expect(snapshot.archive.entries).toHaveLength(1);
  const replace=async(target:Harness)=>{
    const confirm=await prepareRestore(target,snapshot);
    expect(await confirm('replace')).toMatchObject({ok:true});
  };
  const second=await local();
  await replace(second.h);
  await second.deliver(normal);
  expect(second.last()).toEqual([]);
  expect(notices(second.h)).toHaveLength(0);
  expect(reload(second.h).privateReplies).toHaveLength(0);
  snapshot.archive.entries[0].value.body='不覆盖正在确认的副本';
  await replace(h);
  expect(reload(h).replies[0].body).toBe(normal.body);
  expect(reload(h).privateReplies[0].body).toBe(isolated.body);
  await deliver(normal,isolated);
  expect(last()).toEqual([ack(normal),ack(isolated)]);
  expect(await notices(h)[0].render()).toBeNull();
  snapshot.archive.entries[0].value.letterId=isolated.letterId;
  await expect(replace(h)).rejects.toThrow(/私人/);
  expect(reload(h).replies.map(row=>row.letterId)).toEqual([normal.letterId]);
  expect(reload(h).privateReplies[0].body).toBe(isolated.body);
});

it('keeps only explicit drift, pickup and reply evidence; never turns a missing list entry into a loss or a repost',async()=>{
  const {h,response}=await local();
  const a=item('a'),b=item('b'),c=item('c');
  for(const id of ['a','b','c','d','e','f','g'])original(h,id);
  response.replyLanding!.states=[status(a,false,true),status(b,false,false),status(c),{letterId:'d'}];
  response.quota.heldByOthers=['e'];
  response.replyLanding!.floating=['f'];
  await sync(h);
  const states=()=>['a','b','c','d','e','f','g'].map(id=>sent(h,id).state);
  expect(states()).toEqual(['landed','unconfirmed','landing','answered','picked','drifting','unknown']);
  expect(notices(h)).toHaveLength(0);
  expect(store(h).replies).toHaveLength(0);
  delete response.replyLanding;
  response.quota.heldByOthers=[];response.quota.deadLetters=[{id:'a',why:'tsunami'}];
  await h.world.stop();await h.world.start(new FakeHost());await sync(h,false);
  expect(states()).toEqual(['landed','unconfirmed','answered','answered','unknown','unknown','unknown']);
  const repost=vi.spyOn(Reflect.get(h.world,'client'),'repost');
  expect((await pageOf(h).repost!('a')).ok).toBe(false);
  expect(repost).not.toHaveBeenCalled();
  expect(notices(h)).toHaveLength(0);
});

it('isolates private bodies from ordinary storage, paired pages, tools, exports and mixed automatic reading',async()=>{
  const {h,deliver,last}=await local(true);
  h.cfg.headlessQuoteBody=true;
  original(h,'ordinary');
  const normal=item('ordinary'),privateRow=item('secret',true),orphan=item('orphan');
  const card=vi.fn();
  Reflect.set(h.world,'card',{available:true,show:card,dispose:vi.fn()});
  h.cfg.surface='card';
  await deliver(normal,privateRow,orphan);
  expect(card).toHaveBeenCalledTimes(1);
  expect(card.mock.calls[0][0]).toMatchObject({body:normal.body});
  expect(notices(h)).toHaveLength(1);
  const event=(await hostOf(h).deliverDeferred(h.world)).find(e=>e.type==='bottle.mail')!;
  expect(event.text).toContain(normal.body);
  expect(event.text).toContain('伙伴的亲笔信收到了回音');
  expect(JSON.stringify(event)).not.toMatch(/secret|orphan/);
  expect(sent(h,'ordinary').reply?.readCount).toBe(1);
  const page=pageOf(h);
  expect(page.snapshot().standaloneReplies).toEqual(expect.arrayContaining([
    expect.objectContaining({letterId:'secret',body:privateRow.body,private:true,readCount:0}),
    expect.objectContaining({letterId:'orphan',readCount:0})]));
  h.world.onTurnEnded();
  const remote=await handlePage(page,'GET','/draft',{surface:'remote'});
  expect(JSON.stringify([remote.json,page.snapshot(undefined,'card'),store(h).replies,page.exportArchive!(),card.mock.calls,
    await callTool(h.world,'bottle_mailbox'),await callTool(h.world,'bottle_read_letter',{letterId:'secret'})])).not.toMatch(/secret/);
  for(const body of [{letterId:'secret'},{all:true}]){
    expect((await handlePage(page,'POST','/forget',{surface:'remote',body})).json).toMatchObject({ok:false});
  }
  expect((await page.peruse('secret')).ok).toBe(false);
  expect((await page.star!('secret',true)).ok).toBe(false);
  expect((await page.requestNote!('secret','page')).ok).toBe(false);
  expect((await page.translatePet!({letterId:'secret',part:'reply',targetLang:'en'})).ok).toBe(false);
  expect((await page.translateQuiet!({letterId:'secret',part:'reply',targetLang:'en'})).ok).toBe(false);
  await deliver(normal,privateRow,orphan);
  expect(last()).toEqual([ack(normal),ack(privateRow),ack(orphan)]);
  expect(notices(h)).toHaveLength(0);
  expect((await page.forget('secret')).ok).toBe(true);
  await deliver(normal,privateRow,orphan);
  expect(last()).not.toContainEqual(ack(privateRow));
  expect(JSON.stringify(page.snapshot())).not.toContain(privateRow.body);
});

it('renders a metadata-only desktop notice and keeps private isolation after ACK, restart, failed deletion and successful erasure',async()=>{
  const {h,deliver,response,last}=await local(true);
  const row=item('private-only',true);
  const card=vi.fn();
  Reflect.set(h.world,'card',{available:true,show:card,dispose:vi.fn()});
  h.cfg.surface='card';
  await deliver(row);
  expect(card.mock.calls[0][0]).toMatchObject({key:'reply:notice'});
  expect(JSON.stringify(card.mock.calls)).not.toMatch(/private-only|grid/);
  response.replyLanding!.states=[status(row,true,true)];
  await sync(h);
  expect(last()).toEqual([ack(row)]);
  await h.world.stop();await h.world.start(new FakeHost());await sync(h,false);
  expect(last()).toEqual([]);
  expect(notices(h)).toHaveLength(0);
  expect(store(h).replies).toHaveLength(0);
  expect(pageOf(h).snapshot().standaloneReplies?.[0]).toMatchObject({private:true,body:row.body,stationery:row.stationery});
  withDatabase(h.dir,db=>db.exec("CREATE TRIGGER stop_delete BEFORE DELETE ON local_records WHEN OLD.bucket='private-reply' BEGIN SELECT RAISE(ABORT,'locked'); END"));
  expect((await pageOf(h).forget(row.letterId)).ok).toBe(false);
  expect(reload(h).privateReplies[0].body).toBe(row.body);
  expect(reload(h).hasForgottenReply(row.letterId)).toBe(false);
  withDatabase(h.dir,db=>db.exec('DROP TRIGGER stop_delete'));
  expect((await pageOf(h).forget()).ok).toBe(true);
  await sync(h);
  expect(reload(h).privateReplies).toHaveLength(0);
  expect(reload(h).hasForgottenReply(row.letterId)).toBe(true);
  expect(notices(h)).toHaveLength(0);
  expect(last()).toEqual([]);
});

it('a matching local original cannot reveal the private reply identifier through ordinary projections',async()=>{
  const {h,deliver}=await local(true);
  const row=item('sealed-id',true);
  original(h,row.letterId);
  await deliver(row);
  expect(sent(h,row.letterId).state).toBe('replied');
  expect(sent(h,row.letterId)).not.toHaveProperty('reply');
  const page=pageOf(h);
  expect(page.snapshot().standaloneReplies).toMatchObject([{body:row.body,private:true}]);
  expect(JSON.stringify([await notices(h)[0].render(),await callTool(h.world,'bottle_mailbox'),
    await callTool(h.world,'bottle_read_letter',{letterId:row.letterId}),page.snapshot(undefined,'remote'),
    page.exportArchive!(),captureBackup(h.dir,['letters'])])).not.toMatch(/sealed-id/);
  expect((await page.star!(row.letterId,true)).ok).toBe(false);
  expect((await page.peruse(row.letterId)).ok).toBe(false);
});

it.each([true,false])('honors an explicit private relationship even when an older copy predates it (original present: %s)',async hasOriginal=>{
  const {h,deliver,last,response}=await local(true);
  const row=item('sealed-legacy',true);
  if(hasOriginal)original(h,row.letterId);
  store(h).addReply({letterId:row.letterId,body:'old-copy-canary',from:row.from,at:1});
  const papers=Reflect.get(h.world,'receivedNotes');
  papers.stageOutgoing(row.letterId,'old-note-canary','Fixture');
  papers.confirmOutgoing(row.letterId);
  const action=pageOf(h).dataAction!;
  const staged=await action('export',['letters','notes']) as {id:string};
  await deliver(row);
  await expect(action('download',{id:staged.id,offset:0})).rejects.toThrow(/过期/);
  const check=async()=>{
    const page=pageOf(h);
    expect((await handlePage(page,'GET','/notes',{surface:'remote'})).json).toEqual([]);
    for(const view of [page.exportArchive!(),captureBackup(h.dir,['letters','notes']),page.snapshot(undefined,'remote'),
      page.snapshot(undefined,'card'),await callTool(h.world,'bottle_mailbox')])
      expect(JSON.stringify(view)).not.toMatch(/sealed-legacy|old-copy-canary|old-note-canary/);
    expect((await page.readNote!('sent:'+row.letterId)).ok).toBe(false);
    expect((await page.peruse(row.letterId)).ok).toBe(false);
    expect((await page.requestNote!(row.letterId,'page')).ok).toBe(false);
    expect((await page.translatePet!({letterId:row.letterId,part:'reply',targetLang:'en'})).ok).toBe(false);
    expect((await page.forget(undefined,'remote')).ok).toBe(false);
    if(hasOriginal)expect(sent(h,row.letterId)).toMatchObject({private:true,state:'replied'});
    expect(page.snapshot().standaloneReplies).toMatchObject([{private:true,body:'old-copy-canary'}]);
    expect(reload(h).replies[0]).not.toHaveProperty('receivedAt');
    expect(notices(h)).toHaveLength(0);
    expect(last()).toEqual([]);
  };
  await check();
  response.replyLanding!.states=[];response.mailbox=[];
  await h.world.stop();await h.world.start(new FakeHost());await sync(h,false);
  await check();
});

it('isolates a private link when a selective restore left only a paper or star, without acknowledging a missing reply',async()=>{
  const {h,response,last}=await local(true),page=pageOf(h),action=page.dataAction!;
  const paper=item('paper-only',true),star=item('star-only',true);
  const source=await local();
  const papers=Reflect.get(source.h.world,'receivedNotes');
  papers.stageOutgoing(paper.letterId,'paper-canary','Fixture');
  papers.confirmOutgoing(paper.letterId);
  original(source.h,star.letterId);
  expect((await pageOf(source.h).star!(star.letterId,true)).ok).toBe(true);
  const restore=await prepareRestore(h,captureBackup(source.h.dir,['notes','stars']));
  expect(await restore('replace')).toMatchObject({ok:true});
  expect(page.exportArchive!().entries).toHaveLength(2);
  const staged=await action('export',['notes','stars']) as {id:string};
  response.replyLanding!.states=[status(paper,false),status(star,false)];
  await sync(h);
  await expect(action('download',{id:staged.id,offset:0})).rejects.toThrow(/过期/);
  const check=async()=>{
    expect(await page.notes!()).toEqual([]);
    expect(await page.personal!({action:'view'},'page')).toMatchObject({
      letters:[{letterId:paper.letterId,note:{body:'paper-canary',delivery:'sent'}},{letterId:star.letterId,starred:true}],
    });
    expect(await page.notes!('remote')).toEqual([]);
    expect((await handlePage(page,'POST','/note/ack',{surface:'remote',body:{id:'sent:'+paper.letterId}})).json).toMatchObject({ok:false});
    expect(page.exportArchive!().entries).toEqual([]);
    expect(captureBackup(h.dir,['notes','stars']).archive.entries).toEqual([]);
    expect((await page.forget(undefined,'remote')).ok).toBe(false);
    expect(last()).toEqual([]);
    expect(notices(h)).toHaveLength(0);
  };
  await check();
  response.replyLanding!.states=[];
  const replace=await prepareRestore(h,captureBackup(h.dir,['letters']));
  expect(await replace('replace')).toMatchObject({ok:true});
  await h.world.stop();await h.world.start(new FakeHost());await sync(h,false);
  await check();
  for(const row of [paper,star])expect((await page.forget(row.letterId)).ok).toBe(true);
  expect(withDatabase(h.dir,db=>recordRows(db,'reply-state'))).toEqual([]);
  expect(await page.notes!()).toEqual([]);
});

it('checks a private relationship learned without a local copy both at preview and before restoring an older backup',async()=>{
  const {h,response,last}=await local(),source=await local();
  const row=item('sea-only',true);
  store(source.h).addReply({letterId:row.letterId,body:'old-private-copy',from:row.from,at:1});
  const old=captureBackup(source.h.dir,['letters']);
  const confirm=await prepareRestore(h,old);
  response.replyLanding!.states=[status(row,false,true)];
  await sync(h);
  await expect(confirm('merge')).rejects.toThrow(/私人/);
  await expect(confirm('replace')).rejects.toThrow(/过期/);
  const unrelated=await prepareRestore(h,captureBackup(source.h.dir,['notes']));
  expect(await unrelated('merge')).toMatchObject({ok:true});
  await expect(prepareRestore(h,old)).rejects.toThrow(/私人/);
  expect(pageOf(h).exportArchive!().entries).toEqual([]);
  expect(reload(h).replies).toHaveLength(0);
  expect(last()).toEqual([]);
  expect(notices(h)).toHaveLength(0);
});

it('blocks stale paired paper actions after the sea identifies the correspondence as private',async()=>{
  const {h,deliver}=await local(true);
  const row=item('stale-note',true),id=row.letterId,page=pageOf(h);
  original(h,id);
  store(h).addReply({letterId:id,body:'legacy',from:row.from,at:1});
  expect((await page.requestNote!(id,'page')).ok).toBe(true);
  await callTool(h.world,'bottle_note',{text:'pending-paper'});
  expect(page.snapshot(undefined,'remote').noteDraft?.body).toBe('pending-paper');
  await deliver(row);
  expect(page.snapshot(undefined,'remote').noteDraft).toBeNull();
  const send=vi.spyOn(Reflect.get(h.world,'client'),'note');
  for(const path of ['/note','/note/discard']){
    expect((await handlePage(page,'POST',path,{body:{letterId:id},surface:'remote'})).json).toMatchObject({ok:false});
  }
  expect(send).not.toHaveBeenCalled();
  expect(page.snapshot().noteDraft).toBeNull();
  const view=await page.personal!({action:'view'},'page');
  expect(view).toMatchObject({letters:[{letterId:id,noteDraft:'pending-paper',noteVersion:expect.any(String)}]});
  expect(await page.personal!({action:'discardPaper',letterId:id,version:'old',confirm:true},'page')).toMatchObject({ok:false});
  expect(await page.personal!({action:'view'},'page')).toEqual(view);
});

it('keeps a private original sealed during a storage outage and retries the evidence with normal sync',async()=>{
  const {h,deliver,response,last}=await local(true);
  const row=item('sealed-outage',true);
  original(h,row.letterId);
  withDatabase(h.dir,db=>db.exec(`CREATE TRIGGER reject_reply BEFORE INSERT ON local_records
    WHEN NEW.bucket IN ('private-reply','reply-state') BEGIN SELECT RAISE(ABORT,'disk full'); END`));
  await deliver(row);
  const page=pageOf(h);
  expect(sent(h,row.letterId).state).toBe('saveFailed');
  expect(page.exportArchive!().entries).toEqual([]);
  await expect(page.dataAction!('export',['letters'])).rejects.toThrow(/保存/);
  expect(notices(h)).toHaveLength(0);
  withDatabase(h.dir,db=>db.exec('DROP TRIGGER reject_reply'));
  response.replyLanding!.states=[];response.mailbox=[];
  await sync(h);
  expect(last()).toEqual([]);
  expect(captureBackup(h.dir,['letters']).archive.entries).toEqual([]);
  expect(JSON.stringify(page.snapshot(undefined,'remote').sent)).not.toContain('sealed-outage');
  await deliver(row);
  expect(last()).toEqual([]);
  expect(page.snapshot().standaloneReplies).toMatchObject([{private:true,body:row.body}]);
  await sync(h);
  expect(last()).toEqual([ack(row)]);
  expect(notices(h)).toHaveLength(1);
});

const serverRoot=process.env.BOTTLE_TEST_SERVER_ROOT;
describe.skipIf(!serverRoot)('real author World → independent API → isolated SQLite',()=>{
  async function sea(){
    const source=(name:string)=>pathToFileURL(resolve(serverRoot!,'server',name+'.ts')).href;
    const {Db}=await import(/* @vite-ignore */ source('db'));
    const {createApi}=await import(/* @vite-ignore */ source('app'));
    const clock=Date.parse('2026-10-26T00:00:00Z');
    let db:{close():void;replyFor(id:string):{landed?:true;body:string;id:string}};
    let api:Api;
    const dir=makeHarness({port:0});rigs.push(dir);
    const mount=()=>{db=Db.open(join(dir.dir,'isolated.sqlite'),{now:()=>clock});api=createApi(db,{now:()=>clock});closeSea=()=>db.close();};
    mount();
    const requests:SyncReq[]=[],paths:string[]=[];
    let lose:'before'|'after'|undefined;
    const fetchImpl:typeof fetch=async(input,init)=>{
      const path=new URL(String(input)).pathname,body=init?.body?JSON.parse(String(init.body)):undefined;
      paths.push(path);
      if(path==='/sync'){
        requests.push(body);
        if(lose==='before'){lose=undefined;throw Error('download interrupted');}
      }
      const res=api.handle({method:init?.method??'GET',path,body,token:new Headers(init?.headers).get('authorization')?.slice(7),ip:'fixture'});
      if(path==='/sync'&&lose==='after'){lose=undefined;throw Error('response lost');}
      return Response.json(res.body,{status:res.status});
    };
    const h=await device(fetchImpl);
    const call=(path:string,token:string|undefined,body:unknown)=>api.handle({method:'POST',path,token,body,ip:'fixture'});
    const author=Reflect.get(h.world,'token').call(h.world);
    const peer=(call('/register',undefined,{hash:hash('peer')}).body as {token:string}).token;
    const id=(call('/throw',author,{body:'作者发出的信'}).body as {letterId:string}).letterId;
    original(h,id);
    expect(call('/catch',peer,{}).body).toMatchObject({letterId:id});
    expect(call('/reply',peer,{letterId:id,body:'独立海边的回信',stationery:{v:1,paper:'grid'}}).status).toBe(200);
    return {h,id,paths,requests,second:()=>device(fetchImpl),reply:()=>db.replyFor(id),
      restart:()=>{db.close();mount();},lose:(where:typeof lose)=>{lose=where;}};
  }

  it('survives an interrupted download, immediate exit, sea restart, lost ACK response and local retry without extra polls',async()=>{
    const s=await sea(),{h,id}=s;
    s.lose('before');await sync(h);
    expect(reload(h).replies).toHaveLength(0);expect(notices(h)).toHaveLength(0);
    await sync(h);
    expect(s.requests.at(-1)?.replyLanding?.acks).toEqual([]);
    const copy=sent(h,id).reply;
    expect(copy).toMatchObject({body:'独立海边的回信',stationery:{paper:'grid'},receivedAt:h.clock.t,readCount:0});
    expect(s.reply().landed).toBeUndefined();
    expect(notices(h)).toHaveLength(1);
    await h.world.stop();s.restart();s.lose('after');
    await h.world.start(new FakeHost());await sync(h,false);
    const pair={letterId:id,replyId:s.reply().id};
    expect(s.requests.at(-1)?.replyLanding?.acks).toEqual([pair]);
    expect(s.reply()).toMatchObject({landed:true,body:''});
    expect(sent(h,id).reply).toEqual(copy);
    for(let i=0;i<4;i++){h.clock.t+=60000;pageOf(h).snapshot();await sync(h,false);}
    expect(s.paths).toEqual(['/register','/sync','/sync','/sync','/sync']);
    h.clock.t+=360000;await sync(h,false);
    expect(s.requests.at(-1)?.replyLanding?.acks).toEqual([pair]);
    await sync(h);
    expect(s.requests.at(-1)?.replyLanding?.acks).toEqual([]);
    expect(notices(h)).toHaveLength(0);
    expect(sent(h,id)).toMatchObject({state:'replied',reply:copy});
    expect(withDatabase(h.dir,db=>recordRows(db,'reply-ack'))).toEqual([]);
    expect(JSON.stringify(s.requests)).not.toMatch(/独立海边|作者|grid|readCount|receivedAt/);
  });

  it('receives via the manual split endpoint first, then retries a dropped ACK and a failed local confirmation cleanup',async()=>{
    const s=await sea(),{h,id}=s;
    await callTool(h.world,'bottle_mailbox');
    expect(s.paths).toContain('/mailbox');
    expect(sent(h,id).state).toBe('replied');
    const pair={letterId:id,replyId:s.reply().id};
    expect(s.reply().landed).toBeUndefined();
    s.lose('before');await sync(h);
    expect(s.requests.at(-1)?.replyLanding?.acks).toEqual([pair]);
    expect(s.reply().landed).toBeUndefined();
    withDatabase(h.dir,db=>db.exec("CREATE TRIGGER refuse_clear BEFORE DELETE ON local_records WHEN OLD.bucket='reply-ack' BEGIN SELECT RAISE(ABORT,'busy'); END"));
    await sync(h);
    expect(s.reply().landed).toBe(true);
    expect(withDatabase(h.dir,db=>recordRows(db,'reply-ack'))).toHaveLength(1);
    withDatabase(h.dir,db=>db.exec('DROP TRIGGER refuse_clear'));
    await sync(h);
    expect(s.requests.at(-1)?.replyLanding?.acks).toEqual([pair]);
    await sync(h);
    expect(s.requests.at(-1)?.replyLanding?.acks).toEqual([]);
    expect(notices(h)).toHaveLength(1);
    expect(reload(h).replies).toHaveLength(1);
  });

  it.each(['available','landed','unconfirmed'] as const)('a second device distinguishes %s without fabricating a reply or replaying history',async mode=>{
    const s=await sea(),{h,id}=s;
    await sync(h);
    if(mode!=='unconfirmed')await sync(h);
    if(mode!=='available')s.restart();
    const other=await s.second();
    original(other,id);await sync(other);
    if(mode==='available'){
      expect(sent(other,id)).toMatchObject({state:'replied',reply:{body:'独立海边的回信'}});
      expect(notices(other)).toHaveLength(1);
    }else{
      expect(sent(other,id).state).toBe(mode);
      expect(sent(other,id)).not.toHaveProperty('reply');
      expect(notices(other)).toHaveLength(0);
    }
    expect(sent(h,id).reply?.body).toBe('独立海边的回信');
  });
});
