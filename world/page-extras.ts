import { NOTE_RAW_MAX } from '../shared/contract.ts';
import { ZH_LOCALE, formatMessage } from './locales/index.ts';
import { renderInlineSvg } from './icons.ts';

type Translator = (key: string, vars?: Readonly<Record<string, string | number>>) => string;
const defaultT: Translator = (key, vars) => formatMessage(ZH_LOCALE[key] ?? key, vars);
const esc = (text: string): string => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function renderExtrasHtml(t: Translator = defaultT): string {
  return `<div id="paper-parking" hidden><section id="paper-compose" class="paper-slip paper-compose" hidden aria-label="${esc(t('mailbox.paper.composeAria'))}" data-i18n-aria="mailbox.paper.composeAria"><strong data-i18n="mailbox.paper.composeTitle">${esc(t('mailbox.paper.composeTitle'))}</strong><p class="paper-hint" data-i18n="mailbox.paper.composeHint">${esc(t('mailbox.paper.composeHint'))}</p><p id="paper-body"></p><div class="actions"><button id="paper-send" class="btn" type="button" data-i18n="mailbox.paper.send">${esc(t('mailbox.paper.send'))}</button><button id="paper-rewrite" class="btn ghost" type="button">${esc(t('mailbox.paper.rewrite', { bot: t('panel.botName') }))}</button><button id="paper-skip" class="btn ghost" type="button" data-i18n="mailbox.paper.skip">${esc(t('mailbox.paper.skip'))}</button></div><p id="paper-result" role="status"></p></section></div>`;
}

export function renderArchiveHtml(t: Translator = defaultT): string {
  return `<details class="archive-tools" id="device-data"><summary><span class="summary-with-icon">${renderInlineSvg('nori-backup', 'summary-icon', 'width="15" height="15"')}<span data-i18n="backup.summary">${esc(t('backup.summary'))}</span></span></summary><p data-i18n="backup.desc1">${esc(t('backup.desc1'))}</p><p data-i18n="backup.desc2">${esc(t('backup.desc2'))}</p><div class="actions"><button type="button" class="btn ghost" id="device-data-collect" data-i18n="backup.collect">${esc(t('backup.collect'))}</button><button type="button" class="btn ghost" id="device-data-refresh" data-i18n="backup.refresh">${esc(t('backup.refresh'))}</button></div><div id="device-data-restore" hidden><label for="device-data-source" data-i18n="backup.sourceLabel">${esc(t('backup.sourceLabel'))}</label><select id="device-data-source"></select><button type="button" class="btn ghost" id="device-data-apply" data-i18n="backup.apply">${esc(t('backup.apply'))}</button></div><small id="device-data-result" role="status" data-i18n="backup.resultDefault">${esc(t('backup.resultDefault'))}</small></details>`;
}

export const extrasHtml = renderExtrasHtml();
export const archiveHtml = renderArchiveHtml();
export const extrasStyles = `.archive-tools{display:block;text-align:center;padding:14px 0 0;margin:0}.archive-tools summary{cursor:pointer}.archive-tools p{font-size:12px;color:var(--muted);line-height:1.7}.archive-tools .actions{justify-content:center;flex-wrap:wrap}.archive-tools small{flex-basis:100%;text-align:center;color:var(--muted);font-size:11px}.archive-tools .link{color:var(--muted)}.archive-tools .link:hover{color:var(--ink)}.paper-compose .actions{flex-wrap:wrap}`;

export const extrasScript = String.raw`
  var paperTarget = null, paperBusy = false, paperFetching = false, paperDraftFocus = false, paperClosed = false;
  var paperRows = new Map(), paperComposer = document.getElementById('paper-compose');
  function renderPaperDraft(draft) {
    var key=draft?draft.letterId+':'+draft.at+':'+draft.body:'';
    var changed=paperComposer.dataset.draftKey!==key;paperComposer.dataset.draftKey=key;
    var nextTarget=draft?draft.letterId:null, firstDraft=nextTarget&&nextTarget!==paperTarget;
    paperTarget=nextTarget;paperComposer.hidden=!draft;
    if(changed)document.getElementById('paper-body').textContent=draft?draft.body:'';
    var rewriting=!!(state&&state.noteRewriting);
    document.getElementById('paper-send').disabled=paperBusy||rewriting||!draft;
    document.getElementById('paper-rewrite').disabled=paperBusy||rewriting||!draft;
    document.getElementById('paper-rewrite').textContent=rewriting?tr('mailbox.paper.rewriting','{bot}正在重写…',{bot:botName()}):tr('mailbox.paper.rewrite','请{bot}重写',{bot:botName()});
    document.getElementById('paper-skip').disabled=paperBusy||!draft;
    if(draft&&changed)document.getElementById('paper-result').textContent='';
    if(firstDraft){
      paperDraftFocus=true;
      category='reply';savePref('bottle-category',category);document.getElementById('letter-date').value='';document.getElementById('letter-search').value='';
      document.getElementById('letterbook').open=true;openedLetters['reply:'+draft.letterId]=true;
    }
  }
  function attachPapers(){
    var parking=document.getElementById('paper-parking'), slots=Array.from(document.querySelectorAll('.paper-slot'));
    function place(node,target){if(node.parentElement!==target)target.appendChild(node);}
    paperRows.forEach(function(row){
      var slot=slots.find(function(slot){return slot.dataset.letterId===row.letterId;});
      place(row.node,slot||parking);
    });
    var draftSlot=slots.find(function(slot){return slot.dataset.letterId===paperTarget&&slot.dataset.category==='reply';});
    place(paperComposer,draftSlot||parking);
    slots.forEach(function(slot){
      var hasDraft=slot===draftSlot&&!paperComposer.hidden;
      var hasNotes=Array.from(slot.children).some(function(node){return node!==paperComposer;});
      var tray=slot.closest('.paper-tray'), invite=tray&&tray.querySelector('.paper-invite');
      if(invite)invite.hidden=hasDraft||Array.from(paperRows.values()).some(function(row){return row.letterId===slot.dataset.letterId&&row.direction==='sent';});
      if(tray)tray.hidden=!hasNotes&&!hasDraft&&!invite;
      var badge=slot.closest('.mail').querySelector('.paper-badge');
      if(badge)badge.hidden=!hasNotes&&!hasDraft;
    });
    if(paperDraftFocus&&draftSlot&&paperComposer.isConnected){
      paperDraftFocus=false;
      var mail=paperComposer.closest('.mail');if(mail)mail.open=true;
      reveal(paperComposer);requestAnimationFrame(function(){
        if(paperComposer.isConnected&&!paperComposer.closest('[hidden]'))paperComposer.scrollIntoView({block:'center',behavior:reducedMotion()?'instant':'smooth'});
      });
    }
  }
  function paperInvite(id){
    var button=el('button','read-together paper-invite-button',tr('mailbox.paper.inviteBtn','请{bot}留张小纸条',{bot:botName()}));button.type='button';
    button.onclick=function(){if(button.disabled)return;button.disabled=true;api('/note/request',{letterId:id}).then(function(r){toast(r.message||tr('mailbox.paper.inviteFailed','未能递出邀请。'),!r.ok);return refresh();}).catch(function(){toast(tr('mailbox.paper.inviteRetry','没有递出邀请，请稍后重试。'),true);}).then(function(){button.disabled=false;});};return button;
  }
  document.getElementById('paper-rewrite').onclick=function(){
    if(!paperTarget||paperBusy||state.noteRewriting)return;paperBusy=true;renderPaperDraft(state.noteDraft);
    api('/note/rewrite',{letterId:paperTarget}).then(function(r){document.getElementById('paper-result').textContent=r.message||tr('mailbox.paper.rewriteFailed','没有递出重写邀请，原稿还在。');}).catch(function(){document.getElementById('paper-result').textContent=tr('mailbox.paper.rewriteFailed','没有递出重写邀请，原稿还在。');}).then(function(){paperBusy=false;if(state)renderPaperDraft(state.noteDraft);refresh();});
  };
  document.getElementById('paper-skip').onclick=function(){if(!paperTarget||paperBusy)return;paperBusy=true;api('/note/discard',{letterId:paperTarget}).then(function(r){if(!r.ok)toast(r.message,true);}).catch(function(){toast(tr('mailbox.paper.discardFailed','没有放弃，请稍后重试。'),true);}).then(function(){paperBusy=false;if(state)renderPaperDraft(state.noteDraft);refresh();});};
  document.getElementById('paper-send').onclick=function(){
    if(paperBusy||!paperTarget||state.noteRewriting)return;paperBusy=true;renderPaperDraft(state.noteDraft);
    api('/note',{letterId:paperTarget}).then(function(r){document.getElementById('paper-result').textContent=r.message||tr('mailbox.paper.sendFailed','纸条没有寄出。');toast(r.message||tr('mailbox.paper.sendFailed','纸条没有寄出。'),!r.ok);}).catch(function(){document.getElementById('paper-result').textContent=tr('mailbox.paper.sendRetry','纸条没有寄出，请稍后重试。');}).then(function(){paperBusy=false;if(state)renderPaperDraft(state.noteDraft);refresh();});
  };
  function refreshPapers(forceRebuild){
    if(paperFetching||document.hidden||paperClosed)return;
    paperFetching=true;
    fetch('/notes',{cache:'no-store'}).then(function(r){return r.json();}).then(function(rows){
      if(!Array.isArray(rows)||paperClosed)return;
      var added=false,live=new Set(rows.map(function(row){return row&&row.id;}));
      paperRows.forEach(function(row,id){if(forceRebuild||!live.has(id)){row.node.textContent='';row.node.remove();paperRows.delete(id);added=true;}});
      rows.forEach(function(row){
        if(!row||typeof row.id!=='string'||typeof row.letterId!=='string'||!row.letterId||typeof row.body!=='string'||typeof row.from!=='string'||!Number.isFinite(Date.parse(row.at))||[...row.body].length>${NOTE_RAW_MAX})return;
        var outgoing=row.direction==='sent',pending=outgoing&&(row.delivery==='pending'||row.delivery==='unconfirmed');
        var trPart='note:'+row.id;
        var noteTrInfo=!outgoing&&typeof letterTranslationState==='function'?letterTranslationState(row.letterId,trPart,row.translations,row.body,null,false):null;
        var noteTrSig=JSON.stringify([row.translations||null,noteTrInfo?noteTrInfo.mode:null,typeof botName==='function'?botName():'Coo',(typeof state!=='undefined'&&state&&state.translationCapabilities)||null]);
        var existing=paperRows.get(row.id);
        if(existing){
          if(existing.read===(row.read===true)&&existing.delivery===row.delivery&&existing.direction===row.direction&&existing.trSig===noteTrSig)return;
          existing.node.remove();paperRows.delete(row.id);
        }
        var node=el('article','paper-slip');node.dataset.noteId=row.id;
        var heading=el('div','paper-heading');heading.appendChild(el('small',null,outgoing?tr('mailbox.paper.sentBy','{from}寄出的小纸条',{from:row.from}):tr('mailbox.paper.leftBy','{from}留下的小纸条',{from:row.from})));
        var status=el('span','paper-status '+(pending||(!outgoing&&!row.read)?'paper-unread':'paper-read'),outgoing?(row.delivery==='unconfirmed'?tr('mailbox.paper.statusUnconfirmed','备份留存 · 寄送结果未知'):pending?tr('mailbox.paper.statusPending','寄送待确认'):tr('mailbox.paper.statusSent','已寄出')):(row.read?tr('mailbox.paper.statusRead','已读'):tr('mailbox.paper.statusUnread','未读')));heading.appendChild(status);node.appendChild(heading);
        if(!outgoing&&typeof buildTranslationBar==='function'){
          var noteBar=buildTranslationBar({letterId:row.letterId,part:trPart,body:row.body,title:null,seed:false,info:noteTrInfo,onChange:function(){refreshPapers(true);},onAfterQuiet:function(){refreshPapers(true);}});
          if(noteBar)node.appendChild(noteBar);
        }
        var noteBodyText=noteTrInfo&&noteTrInfo.mode==='trans'?noteTrInfo.entry.body:row.body;
        var noteP=el('p',null,noteBodyText);
        if(noteTrInfo&&noteTrInfo.mode==='trans'&&typeof textHasHan==='function'&&!textHasHan(noteBodyText))noteP.classList.add('latin-script');
        node.appendChild(noteP);
        if(noteTrInfo&&noteTrInfo.mode==='both'&&typeof buildBilingualPanel==='function')node.appendChild(buildBilingualPanel(noteTrInfo));
        if(!outgoing)appendReceivedStamp(node,row.receivedAt);
        var together=el('button','read-together',pending&&row.delivery!=='unconfirmed'?tr('mailbox.paper.confirmDelivery','确认寄送结果'):tr('mailbox.paper.readTogether','一起看'));together.type='button';
        together.onclick=function(){if(together.disabled)return;together.disabled=true;var retry=pending&&row.delivery!=='unconfirmed';api(retry?'/note':'/note/read',retry?{letterId:row.letterId}:{id:row.id}).then(function(r){toast(r.message||tr('mailbox.paper.readFailed','没有递过去，请稍后重试。'),!r.ok);refreshPapers();refresh();}).catch(function(){toast(tr('mailbox.paper.readFailed','没有递过去，请稍后重试。'),true);}).then(function(){together.disabled=false;});};
        node.appendChild(together);
        paperRows.set(row.id,{node:node,letterId:row.letterId,from:row.from,at:row.at,read:row.read===true,direction:row.direction,delivery:row.delivery,status:status,trSig:noteTrSig});added=true;
      });
      if(added&&state){captureDetails();renderBook();}else attachPapers();
    }).catch(function(){}).then(function(){paperFetching=false;});
  }
  window.addEventListener('pagehide',function(){paperClosed=true;paperRows.forEach(function(r){r.node.textContent='';r.node.remove();});paperRows.clear();document.getElementById('paper-body').textContent='';paperComposer.dataset.draftKey='';paperTarget=null;paperDraftFocus=false;});
  window.addEventListener('pageshow',function(e){if(e.persisted){paperClosed=false;refresh();}});
`;
