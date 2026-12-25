import {createCipheriv,createDecipheriv,randomBytes,randomUUID,scrypt} from 'node:crypto';
import {checkBody,checkTitle} from '../shared/text.ts';
import {checkStationery} from '../shared/stationery.ts';
import {parseArchive} from './archive.ts';
import {localRevision,localTransaction,readDocumentFrom,readSetting,recordRows,withDatabase,writeDocumentTo,writeSetting} from './local-db.ts';
import {readTranslationsFrom,upsertTranslationTo,validateLocalTranslation} from './translations.ts';
import type {LocalDraft,LocalStore} from './store.ts';

export function composeParent(input:Record<string,unknown>,scope:string|undefined,at:number,old?:LocalDraft|null):LocalDraft {
  const text=checkBody(input.body,'weighted'),heading=input.topic===undefined || input.topic===''?null:checkTitle(input.topic,'weighted');
  const art=checkStationery(input.stationery);
  if(!text.ok || heading && !heading.ok || !art.ok)throw Error('invalid_letter');
  return {kind:'letter',parent:true,parentScope:scope,draftId:old?.draftId??randomUUID(),revision:(old?.revision??0)+1,
    sendPolicy:'manual',at,body:text.body,topic:heading?.title,stationery:art.value??undefined};
}

export function draftView(draft:LocalDraft) {
  const {draftId,revision,body,topic,stationery}=draft;
  return {draftId,revision,body,topic,stationery,pending:!!(draft.deliveryPending||draft.deliveryReceipt),
    ...(draft.deliveryReceipt?{confirmed:true as const}:{})};
}

interface Device {key:string;code:string;granted?:string}
interface Registry {scope:string; devices:Device[]}

/** The label shown to the parent is never a bearer credential. A new grant has a
 * fresh incarnation so revoking and granting again cannot revive a queued action. */
export class PrivateDevices {
  constructor(private readonly dir:string){}
  private registry(scope:string):Registry {
    const saved:Registry|null=readSetting(this.dir,'privateDevices');
    if(saved && saved.scope!==scope)this.reset();
    return saved?.scope===scope?saved:{scope,devices:[]};
  }
  reset():void {writeSetting(this.dir,'privateDevices',null);}
  list(scope:string){return this.registry(scope).devices.map(d=>({code:d.code,allowed:!!d.granted}));}
  request(scope:string,key:string):string {
    const record=this.registry(scope),previous=record.devices.find(d=>d.key===key);
    if(previous)return previous.code;
    if(record.devices.length>=64)throw Error('device_limit');
    const code=randomBytes(5).toString('hex').toUpperCase();
    record.devices.push({key,code});
    writeSetting(this.dir,'privateDevices',record);
    return code;
  }
  change(scope:string,code:string,enabled:boolean):void {
    const record=this.registry(scope),device=record.devices.find(d=>d.code===code);
    if(!device)throw Error('unknown_device');
    if(enabled)device.granted=randomUUID();
    else record.devices=record.devices.filter(d=>d!==device);
    writeSetting(this.dir,'privateDevices',record);
  }
  grant(scope:string,key:string):string|undefined {
    return this.registry(scope).devices.find(d=>d.key===key)?.granted;
  }
  disconnect(scope:string,key:string):void {
    const record=this.registry(scope);
    record.devices=record.devices.filter(d=>d.key!==key);
    writeSetting(this.dir,'privateDevices',record);
  }
}

const header=Buffer.from('BOTTLE-PRIVATE-1\0');
function derive(password:unknown,salt:Buffer):Promise<Buffer> {
  if(typeof password!=='string' || password.length<8 || password.length>512)throw Error('password');
  return new Promise((resolve,reject)=>scrypt(password,salt,32,{N:32768,r:8,p:1,maxmem:64*1024*1024},
    (error,key)=>error?reject(error):resolve(key)));
}

/** Portable text only. No operation, receipt, grant, key, session or local identity. */
function content(dir:string,store:LocalStore,scope:string) {
  return withDatabase(dir,db=>{
    const selected=(id:string)=>store.privateReplyScope(id)===scope;
    const entries=[];
    for(const kind of ['sent','reply','private-reply','note'] as const){
      for(const row of recordRows(db,kind)){
        if(!selected(row.letterId))continue;
        const {scope:_scope,...value}=row;
        if(value.receivedAt===0)delete value.receivedAt;
        if(kind==='note' && value.delivery==='pending')value.delivery='unconfirmed';
        entries.push({kind:kind==='private-reply'?'reply':kind,value});
      }
    }
    const archive=parseArchive({schemaVersion:2,exportedAt:new Date().toISOString(),entries});
    const d=store.parentDraft;
    const draft=d && !d.deliveryPending && !d.deliveryReceipt && (!d.parentScope||d.parentScope===scope)
      ? {body:d.body,topic:d.topic,stationery:d.stationery}:undefined;
    return {archive,draft,translations:readTranslationsFrom(db).filter(t=>selected(t.letterId))};
  });
}

function unpack(bytes:Buffer,scope:string,now:number){
  const raw=JSON.parse(bytes.toString('utf8'));
  const archive=parseArchive(raw.archive),seen=new Set<string>(),ids=new Set<string>();
  for(const {kind,value} of archive.entries){
    if(kind!=='sent' && kind!=='reply' && kind!=='note')throw Error('wrong_kind');
    const id=String(value.letterId),key=kind+':'+(kind==='note'?value.id:id);
    if(seen.has(key) || !String(value.body).trim())throw Error('invalid_entry');
    if(kind==='note' && value.direction!=='sent')throw Error('wrong_direction');
    seen.add(key);ids.add(id);
  }
  if(!Array.isArray(raw.translations))throw Error('translations');
  const translations=raw.translations.map((row:unknown)=>{
    const tr=validateLocalTranslation(row);
    if(!tr || !ids.has(tr.letterId))throw Error('invalid_translation');
    return tr;
  });
  const draft=raw.draft===undefined?undefined:composeParent(raw.draft,scope,now);
  return {archive,ids,translations,draft};
}

/** Merge only into empty slots; compare again under the same revision on confirmation. */
export class PrivateBackup {
  private preview?:{token:string;scope:string;revision:number;until:number;data:ReturnType<typeof unpack>};
  private pending=false;
  constructor(private readonly dir:string,private readonly store:LocalStore,private readonly now:()=>number){}
  clear():void{this.preview=undefined;}
  async prepare(scope:string,password:unknown,encoded?:unknown,valid:()=>boolean=()=>true){
    if(this.pending)throw Error('busy');
    this.pending=true;
    try{
      const file=encoded===undefined?null:typeof encoded==='string' && encoded.length<=22*1024*1024?Buffer.from(encoded,'base64'):Buffer.alloc(0);
      const offset=header.length;
      if(file && (!file.subarray(0,offset).equals(header) || file.length<offset+44))throw Error('invalid_file');
      const salt=file?file.subarray(offset,offset+16):randomBytes(16);
      const nonce=file?file.subarray(offset+16,offset+28):randomBytes(12);
      const key=await derive(password,salt);
      try{
        if(!valid())throw Error('expired');
        if(!file){
          const cipher=createCipheriv('aes-256-gcm',key,nonce);
          cipher.setAAD(header);
          const body=cipher.update(JSON.stringify(content(this.dir,this.store,scope)),'utf8');
          if(body.length>16*1024*1024)throw Error('too_large');
          return {ok:true,file:Buffer.concat([header,salt,nonce,body,cipher.final(),cipher.getAuthTag()]).toString('base64')};
        }
        const cipher=createDecipheriv('aes-256-gcm',key,nonce);
        cipher.setAAD(header);
        cipher.setAuthTag(file.subarray(-16));
        const data=unpack(Buffer.concat([cipher.update(file.subarray(offset+28,-16)),cipher.final()]),scope,this.now());
        const token=randomUUID();
        this.preview={token,scope,revision:localRevision(this.dir),until:this.now()+300_000,data};
        const existing=content(this.dir,this.store,scope);
        return {ok:true,token,count:data.archive.entries.length+Number(!!data.draft),
          current:existing.archive.entries.length+Number(!!existing.draft)};
      }finally{key.fill(0);}
    }finally{this.pending=false;}
  }
  restore(scope:string,token:unknown):number {
    const preview=this.preview;
    this.clear();
    if(!preview || preview.scope!==scope || preview.token!==token || preview.until<=this.now() ||
       preview.revision!==localRevision(this.dir))throw Error('stale_preview');
    const {ids,archive,translations,draft}=preview.data;
    return localTransaction(this.dir,db=>{
      const blocked=new Set<string>();
      for(const bucket of ['sent','reply','private-reply','original','received','star','note','forgotten-reply','reply-state','private-link'])
        for(const row of recordRows(db,bucket))blocked.add(row.letterId);
      if(this.store.held)blocked.add(this.store.held.letterId);
      const insert=db.prepare('INSERT INTO local_records VALUES(?,?,0,?)');
      let added=0;
      for(const id of ids)if(!blocked.has(id))insert.run('private-link',id,JSON.stringify({letterId:id,scope}));
      for(const {kind,value} of archive.entries){
        const id=String(value.letterId);
        if(blocked.has(id))continue;
        if(kind==='sent')insert.run('original',id,JSON.stringify({letterId:id,scope,writer:'parent',signedRoot:null}));
        if(kind==='reply')Object.assign(value,{scope,receivedAt:value.receivedAt??0});
        if(kind==='note')Object.assign(value,{imported:true,delivery:value.delivery==='sent'?'sent':'unconfirmed'});
        insert.run(kind==='reply'?'private-reply':kind,kind==='note'?String(value.id):id,JSON.stringify(value));
        added++;
      }
      for(const row of translations)if(!blocked.has(row.letterId))upsertTranslationTo(db,row);
      if(draft && !readDocumentFrom(db,'parentDraft')){writeDocumentTo(db,'parentDraft',draft);added++;}
      return added;
    });
  }
}
