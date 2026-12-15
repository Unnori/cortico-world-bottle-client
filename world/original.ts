import {createHash,createPublicKey,verify} from 'node:crypto';
import {originalMessage,type OriginalDelivery,type OriginalLookup,type OriginalProof,type OriginalSync,
  type RepostStatus,type Stationery} from '../shared/contract.ts';
import {checkStationery} from '../shared/stationery.ts';
import {checkBody,checkTitle} from '../shared/text.ts';
import {validReplyId,type ReplyAccount} from './reply-landing.ts';
import {legacyStationery} from './stationery.ts';
import type {DeliveryReceipt,LocalDraft,LocalStore,SentLetter} from './store.ts';

/** This association belongs only in the full local database, never in a portable letter. */
export interface SavedOriginal {
  letterId:string;
  scope:string;
  writer?:OriginalProof['writer'];
  /** null: the sea confirmed a signed loss, but this device never received the proof. */
  signedRoot?:string|null;
  proof?:OriginalProof;
  /** null means the accepted rendition had no art, despite the richer local draft. */
  sentArt?:Stationery|null;
  attempt?:string;
  /** This instance is a recast, not another writing session. */
  recast?:true;
  /** This instance has already been replaced. */
  reposted?:true;
}
export interface ThrowIntent {
  scope:string;
  operation:string;
  sentArt?:Stationery|null;
}
export type RepostView='free'|'charged'|'missing'|'done'|'pending';
const hash=(value:string)=>createHash('sha256').update(value).digest('hex').slice(0,32);
const validTime=(at:number)=>Number.isSafeInteger(at) && at>=0 && at<=8.64e15;

export function sentArt(row:{stationery?:Stationery},saved?:{sentArt?:Stationery|null}):Stationery|undefined {
  return saved?.sentArt===undefined ? row.stationery : saved.sentArt??undefined;
}

/** Local check prevents attaching a receipt to an unrelated restored copy. The authoritative
 * key/lineage check is performed independently by the sea at submission. */
function verifiedProof(account:ReplyAccount,row:Pick<SentLetter,'body'|'topic'|'stationery'>,
  proof?:OriginalProof,writer?:SavedOriginal['writer']):OriginalProof|undefined {
  if(!proof || proof.v!==1 || !validReplyId(proof.root) || !validReplyId(proof.issuer) ||
    !['bot','bridge','parent'].includes(proof.writer) || writer && writer!==proof.writer ||
    typeof proof.signature!=='string' || !/^[\w-]{86}$/.test(proof.signature) ||
    typeof proof.key!=='string' || !/^[\w-]{43}$/.test(proof.key))return;
  const body=checkBody(row.body,'weighted'),title=row.topic===undefined?undefined:checkTitle(row.topic,'weighted');
  const art=checkStationery(row.stationery);
  if(!body.ok || title && !title.ok || !art.ok)return;
  const message=originalMessage(account.owner,proof,{body:body.body,topic:title?.title,stationery:art.value??undefined});
  try{
    const key=createPublicKey({key:{kty:'OKP',crv:'Ed25519',x:proof.key},format:'jwk'});
    const signature=Buffer.from(proof.signature,'base64url');
    if(signature.toString('base64url')===proof.signature && verify(null,Buffer.from(message),key,signature))
      return {v:1,root:proof.root,issuer:proof.issuer,key:proof.key,writer:proof.writer,signature:proof.signature};
  }catch{return;}
}

export function savedProof(account:ReplyAccount,row:SentLetter,saved?:SavedOriginal):OriginalProof|undefined {
  if(!saved?.proof || !saved.writer || saved.scope!==account.scope || saved.letterId!==row.letterId ||
     saved.signedRoot!==saved.proof.root)return;
  return verifiedProof(account,{...row,stationery:sentArt(row,saved)},saved.proof,saved.writer);
}

export function wasSigned(saved?:SavedOriginal):boolean {
  return saved?.signedRoot!==undefined || !!saved?.proof;
}

/** A portable backup has the full draft, not the rendition accepted by an older sea.
 * Check the existing downgrade formats locally against a fresh signature for this exact row. */
function recoverOriginal(account:ReplyAccount,row:SentLetter,old:SavedOriginal|undefined,receipt:OriginalProof):SavedOriginal|undefined {
  if(old?.signedRoot && old.signedRoot!==receipt.root)return;
  const match=(art:Stationery|undefined)=>verifiedProof(account,{...row,stationery:art},receipt,old?.writer);
  let art=old?.sentArt,proof=match(sentArt(row,old));
  if(!proof && !wasSigned(old) && art===undefined && row.stationery){
    if(row.stationery.v===2){
      art=legacyStationery(row.stationery)??null;
      proof=match(art??undefined);
    }
    if(!proof && art!==null){art=null;proof=match(undefined);}
  }
  if(proof)return {...old,letterId:row.letterId,scope:account.scope,writer:proof.writer,
    signedRoot:proof.root,proof,sentArt:art};
}

export function throwReceipt(draft:LocalDraft,account:ReplyAccount,delivery?:OriginalDelivery):DeliveryReceipt|undefined {
  const intent=draft.throwIntent;
  if(!intent || intent.scope!==account.scope || !delivery || delivery.operation!==intent.operation ||
    delivery.letterId!=='l_'+hash('original:'+account.owner+':'+intent.operation) || !validTime(delivery.at))return;
  const writer=draft.parent?'parent':draft.source?'bridge':'bot';
  const proof=verifiedProof(account,{...draft,stationery:sentArt(draft,intent)},delivery.proof,writer);
  if(delivery.proof && (!proof || proof.issuer!==delivery.letterId || proof.root!==delivery.letterId))return;
  return {letterId:delivery.letterId,at:delivery.at,original:{letterId:delivery.letterId,scope:account.scope,
    writer,signedRoot:delivery.letterId,proof,sentArt:intent.sentArt}};
}

export function successorId(id:string):string {return 'l_'+hash('repost:'+id);}

export class OriginalBook {
  private losses=new Map<string,RepostStatus>();
  private scope?:string;
  private cursor=0;
  private pendingCursor=0;
  private operationCursor=0;
  private invalid=new Set<string>();

  reset():void {this.losses.clear();this.invalid.clear();this.scope=undefined;this.cursor=0;this.pendingCursor=0;}
  loss(id:string,scope?:string):RepostStatus|undefined {return this.scope===scope?this.losses.get(id):undefined;}
  invalidProof(id:string):boolean {return this.invalid.has(id);}

  /** Rotate short, body-free requests with normal sync. An absent response never authorizes a send. */
  lookup(store:LocalStore,account:ReplyAccount):OriginalLookup {
    const input:OriginalLookup={owner:account.owner};
    const drafts=[store.letterDraft,store.parentDraft].filter(d=>d?.deliveryPending && d.throwIntent?.scope===account.scope);
    if(drafts.length)input.operation=drafts[this.operationCursor++%drafts.length]!.throwIntent!.operation;
    const pending=[...store.originals.values()].filter(row=>row.scope===account.scope && row.attempt);
    if(pending.length){
      const row=pending[this.pendingCursor++%pending.length]!;
      input.pending={letterId:row.letterId,operation:row.attempt!};
    }
    const recover:string[]=[];
    for(let i=0;i<Math.min(store.sent.length,32);i++){
      const row=store.sent[this.cursor++%store.sent.length]!,saved=store.originalEvidence(row.letterId);
      if(saved && saved.scope!==account.scope || store.hasSavedReply(row.letterId) ||
         this.loss(row.letterId,account.scope) || !/^[\w-]{1,64}$/.test(row.letterId))continue;
      if(!savedProof(account,row,saved))recover.push(row.letterId);
    }
    if(recover.length)input.recover=recover;
    return input;
  }

  accept(store:LocalStore,account:ReplyAccount,request:OriginalLookup,result:OriginalSync):void {
    if(result?.owner!==account.owner || !Array.isArray(result.losses) || !Array.isArray(result.recovered))return;
    const losses=new Map<string,RepostStatus>(),successors=new Set<string>();
    for(const loss of result.losses){
      if(!validReplyId(loss?.letterId) || typeof loss.signed!=='boolean' || typeof loss.free!=='boolean' ||
         losses.has(loss.letterId) || loss.successor!==undefined && (loss.successor?.letterId!==successorId(loss.letterId) ||
         !validTime(loss.successor.at)))return;
      const {letterId,free,signed,successor}=loss;
      if(successor)successors.add(successor.letterId);
      losses.set(letterId,{letterId,free,signed,...(successor?{successor:{letterId:successor.letterId,at:successor.at}}:{})});
    }
    this.scope=account.scope;
    this.invalid.clear();
    this.losses=losses;
    const recovered=new Map<string,OriginalProof>(),updates:SavedOriginal[]=[];
    for(const receipt of result.recovered){
      if(receipt?.proof && receipt.proof.issuer===receipt.letterId && request.recover?.includes(receipt.letterId))
        recovered.set(receipt.letterId,receipt.proof);
    }
    for(const row of store.sent){
      const id=row.letterId,old=store.originalEvidence(id),loss=losses.get(id);
      if(old && (old.scope!==account.scope || old.attempt))continue;
      if(loss?.signed && !loss.successor && old?.proof && !savedProof(account,row,old))this.invalid.add(id);
      const receipt=recovered.get(id);
      const restored=receipt && !loss ? recoverOriginal(account,row,old,receipt) : undefined;
      // A portable copy may have neither a receipt nor the fact that it was a recast.
      // Only the author's ledger can supply those facts, even after all text has been lost.
      const recast=successors.has(id) || restored && restored.signedRoot!==id;
      const signed=loss?.signed && old?.signedRoot===undefined;
      const reposted=loss?.successor && !old?.reposted;
      if(!restored && !signed && !reposted && (!recast || old?.recast))continue;
      const update=restored??{...old,letterId:id,scope:account.scope};
      if(recast)update.recast=true;
      if(signed)update.signedRoot=null;
      if(reposted)update.reposted=true;
      updates.push(update);
    }
    // A failing restore batch must not discard the receipt for an unrelated pending submission.
    try{store.reconcileOriginals(account.scope,updates);}
    finally{
      const pending=request.pending;
      if(pending){
        const old=store.originals.get(pending.letterId),loss=result.losses.find(row=>row.letterId===pending.letterId);
        if(loss && old?.scope===account.scope && old.attempt===pending.operation){
          if(loss.successor)this.settle(store,account,old,loss.successor);
          else store.saveOriginal({...old,attempt:undefined});
        }
      }
    }
  }

  settle(store:LocalStore,account:ReplyAccount,old:SavedOriginal,delivery:OriginalDelivery):boolean {
    const row=store.sent.find(s=>s.letterId===old.letterId);
    if(!row || !old.attempt || old.scope!==account.scope || delivery?.letterId!==successorId(old.letterId) ||
       !validTime(delivery.at) || store.originals.get(old.letterId)?.attempt!==old.attempt)return false;
    const stationery=sentArt(row,old);
    const content={...row,stationery};
    const issued=verifiedProof(account,content,delivery.proof,old.writer);
    const inherited=savedProof(account,row,old);
    if(issued && (issued.issuer!==delivery.letterId || issued.root!==(old.signedRoot??inherited?.root??delivery.letterId)))return false;
    // A different device's success does not certify this device's unsigned local text.
    if(delivery.operation!==old.attempt && !issued && !inherited){
      store.saveOriginal({...old,attempt:undefined,reposted:true});
      return true;
    }
    if(delivery.proof && !issued)return false;
    const next={letterId:delivery.letterId,at:delivery.at,body:row.body,topic:row.topic,stationery};
    store.commitRepost(old,next,inherited??issued);
    return true;
  }
}
