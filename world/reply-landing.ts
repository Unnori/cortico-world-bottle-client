/** The author can prove receipt only for a specific reply saved under this account and service. */
import {createHash} from 'node:crypto';
import type {MailboxItem, ReplyAck, ReplyLanding, ReplyLandingState} from '../shared/contract.ts';
import {checkBody} from '../shared/text.ts';
import {receivedStationery} from '../shared/stationery.ts';
import type {LocalReply} from './store.ts';

export interface ReplyAccount {owner:string; scope:string}
export interface PendingReply extends ReplyAck {scope:string; private?:true}
export interface ReplyEvidence {
  letterId:string;
  scope:string;
  replyId?:string;
  private?:true;
  landed?:true;
  lost?:true;
}
export interface PrivateReply extends LocalReply {scope:string}
const hash=(value:string)=>createHash('sha256').update(value).digest('hex');

export function replyAccount(base:string,clientId?:string):ReplyAccount|undefined {
  if(!clientId)return;
  const owner=hash('reply-landing:'+hash(clientId));
  return {owner,scope:hash(base.replace(/\/+$/,'')+':'+owner)};
}

export function validReplyId(value:unknown):value is string {
  return typeof value==='string' && value.length>0 && value.length<=256 && !!value.trim();
}

/** Ambiguous relationships are retried on the next sync, without picking one version arbitrarily. */
function unique<T extends {letterId:string}>(rows:T[],replyId:(row:T)=>string|undefined):Map<string,T> {
  const result=new Map<string,T>(),byReply=new Map<string,string>(),conflicts=new Set<string>();
  for(const row of rows){
    if(!validReplyId(row?.letterId))continue;
    const id=row.letterId,prior=result.get(id),key=replyId(row);
    if(prior && JSON.stringify(prior)!==JSON.stringify(row))conflicts.add(id);
    if(key){
      const previous=byReply.get(key);
      if(previous && previous!==id){conflicts.add(id);conflicts.add(previous);}
      byReply.set(key,id);
    }
    result.set(id,row);
  }
  for(const id of conflicts)result.delete(id);
  return result;
}

export function indexLanding(landing:ReplyLanding,account:ReplyAccount|undefined,
  previous:(id:string)=>ReplyEvidence|undefined):Map<string,ReplyLandingState> {
  if(!account || landing?.owner!==account.owner || !Array.isArray(landing.states) || !Array.isArray(landing.floating))
    throw Error('回音接收身份或回执不匹配。');
  const states=unique(landing.states,row=>row.replyId);
  for(const [id,row] of states){
    const known=previous(id);
    if(known?.replyId && row.replyId && known.replyId!==row.replyId ||
       known?.private && !row.private || row.private!==undefined && row.private!==true ||
       (row.replyId===undefined ? row.available!==undefined || row.landed!==undefined
         : !validReplyId(row.replyId) || typeof row.available!=='boolean' || typeof row.landed!=='boolean'))
      states.delete(id);
  }
  return states;
}

export function incomingReplies(items:MailboxItem[],account:ReplyAccount|undefined,
  states:Map<string,ReplyLandingState>|undefined,now:number) {
  const incoming:Array<{reply:LocalReply;pending?:PendingReply}>=[];
  for(const [id,item] of unique(items,row=>row.receipt?.replyId)){
    const receipt=item.receipt,state=states?.get(id);
    if(states && (!state?.available || !receipt || receipt.replyId!==state.replyId || receipt.private!==state.private))continue;
    if(receipt!==undefined && (!account || receipt?.owner!==account.owner || !validReplyId(receipt.replyId) ||
       receipt.private!==undefined && (receipt.private!==true || !state?.private)))continue;
    const at=typeof item.at==='string'?Date.parse(item.at):NaN;
    if(!Number.isFinite(at) || at<0 || !validReplyId(item.from) || !checkBody(item.body,'weighted').ok)continue;
    const art=receivedStationery(item.stationery);
    // A rejected attachment cannot be confirmed as a complete copy.
    if(art.stationeryRejected && receipt)continue;
    const reply:LocalReply={letterId:id,body:item.body,from:item.from,at,receivedAt:now,...art};
    const pending=receipt && account ? {
      scope:account.scope,letterId:id,replyId:receipt.replyId,...(receipt.private?{private:true as const}:{})
    } : undefined;
    incoming.push({reply,pending});
  }
  return incoming;
}
