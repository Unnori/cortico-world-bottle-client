import { getIconPaths } from './icons.ts';

/** Only UI state lives here. The World binds every request to its listener, device and current version. */
export const personalStyles=`
  #personal-open {
    display:inline-flex; align-items:center; justify-content:center; gap:7px;
    min-height:36px; padding:6px 12px 6px 13px; border-radius:999px;
    border:1px solid color-mix(in oklab,var(--accent) 24%,var(--line));
    background:color-mix(in oklab,var(--accent) 8%,var(--card));
    color:var(--accent-text,var(--accent));
    font:500 13px/1.3 var(--sans); letter-spacing:.02em; text-decoration:none;
    box-shadow:0 1px 2px color-mix(in oklab,var(--ink) 6%,transparent);
    transition:background-color 180ms var(--ease),border-color 180ms var(--ease),color 180ms var(--ease),box-shadow 180ms var(--ease),transform 180ms var(--ease);
  }
  #personal-open:hover:not(:disabled) {
    background:color-mix(in oklab,var(--accent) 14%,var(--card));
    border-color:color-mix(in oklab,var(--accent) 44%,var(--line));
    box-shadow:0 4px 12px -4px color-mix(in oklab,var(--accent) 26%,transparent);
    transform:translateY(-1px);
  }
  #personal-open:active:not(:disabled) { transform:translateY(0); }
  #personal-open .icon { width:15px; height:15px; opacity:.95; }
  #personal-open .entry-arrow { width:11px; height:11px; flex:none; fill:currentColor; stroke:none; opacity:.55; transition:transform 180ms var(--ease),opacity 180ms var(--ease); }
  #personal-open:hover .entry-arrow { opacity:.95; transform:translateX(2px); }
  @media(prefers-reduced-motion:reduce) { #personal-open,#personal-open .entry-arrow { transition:none; } #personal-open:hover,#personal-open:hover .entry-arrow { transform:none; } }
  #personal-dialog { max-width:720px; overflow-wrap:anywhere; }
  #personal-dialog:modal { overscroll-behavior:contain; }
  #personal-dialog::backdrop { overflow:hidden; overscroll-behavior:contain; }
  .personal-top,.personal-row,.desk-choices { display:flex; align-items:center; flex-wrap:wrap; gap:8px 14px; }
  .personal-top { justify-content:space-between; margin-bottom:12px; }
  .personal-top h1 { font:600 20px/1.4 var(--display); margin:0; }
  #personal-dialog :is(input:not([type=checkbox]):not([type=range]):not([type=color]),textarea,select),.translation-actions select {
    background:var(--card); color:var(--ink); border:1px solid var(--line); border-radius:8px; font:inherit;
    padding:9px; max-width:100%; min-width:0; box-sizing:border-box;
  }
  #personal-dialog :is(input:not([type=checkbox]):not([type=range]):not([type=color]),textarea) { display:block; width:100%; margin:5px 0 12px; }
  #personal-dialog textarea { resize:vertical; min-height:9lh; font:inherit; line-height:1.85;
    background:repeating-linear-gradient(transparent 0 calc(1.85em - 1px),var(--line) calc(1.85em - 1px) 1.85em);
    background-origin:content-box; background-attachment:local; }
  #personal-dialog label { display:block; font-size:14px; line-height:1.7; }
  #personal-dialog select { margin-left:6px; }
  #personal-dialog summary { cursor:pointer; padding-block:12px; color:var(--accent-text); }
  #personal-dialog details { border-block-start:1px solid var(--line); margin-top:16px; }
  #personal-dialog .personal-row { margin:12px 0; }
  #personal-dialog .btn { white-space:normal; min-height:36px; overflow-wrap:anywhere; }
  .desk-pill {
    display:inline-flex; align-items:center; justify-content:center; gap:5px;
    min-height:32px; padding:5px 12px; border-radius:999px;
    border:1px solid color-mix(in oklab,var(--accent) 22%,var(--line));
    background:color-mix(in oklab,var(--accent) 6%,var(--card));
    color:var(--accent-text,var(--ink));
    font:500 12.5px/1.3 var(--sans); text-decoration:none; white-space:normal; overflow-wrap:anywhere;
    cursor:pointer;
    transition:background-color 180ms var(--ease),border-color 180ms var(--ease),transform 180ms var(--ease);
  }
  .desk-pill:hover:not(:disabled) {
    background:color-mix(in oklab,var(--accent) 12%,var(--card));
    border-color:color-mix(in oklab,var(--accent) 40%,var(--line));
    transform:translateY(-1px);
  }
  .desk-pill:active:not(:disabled) { transform:translateY(0); }
  @media(prefers-reduced-motion:reduce) { .desk-pill { transition:none; } .desk-pill:hover:not(:disabled) { transform:none; } }
  #personal-dialog :focus-visible,.desk-choices :focus-visible,.desk-pill:focus-visible { outline:2px solid var(--accent-text); outline-offset:3px; }
  .personal-note { border-inline-start:3px solid var(--sea); padding-inline-start:12px; white-space:pre-wrap; }
  .personal-reply-label { font-size:12px; color:var(--muted); line-height:1.4; }
  #personal-info { position:sticky; bottom:0; background:var(--card); padding-block:8px; z-index:2; color:var(--accent-text); }
  #personal-info:empty { display:none; }
  .desk-choices { margin-top:10px; }
  .translation-actions select { padding:4px 6px; font-size:12px; }
  .personal-field-head { display:flex; align-items:baseline; justify-content:space-between; flex-wrap:wrap; gap:4px 10px; margin-top:8px; }
  .personal-field-head label { margin:0; }
  .personal-counter { font-size:12px; font-variant-numeric:tabular-nums; color:var(--muted); padding:1px 8px; border-radius:999px; background:var(--tint,color-mix(in srgb,var(--line) 32%,transparent)); }
  .personal-counter.over { color:var(--seal); background:var(--danger-bg,color-mix(in srgb,var(--seal) 14%,transparent)); font-weight:600; }
  .personal-art-bar { display:flex; align-items:center; flex-wrap:wrap; gap:10px 14px; margin:10px 0 6px; padding:10px 12px; border:1px solid var(--line); border-radius:12px; background:var(--tint,color-mix(in srgb,var(--card) 92%,var(--line))); }
  .personal-art-bar label { display:inline-flex; align-items:center; flex-wrap:wrap; gap:6px; font-size:13px; margin:0; min-width:0; max-width:100%; }
  .personal-art-bar select { margin:0; padding:6px 9px; font-size:13px; max-width:100%; }
  .personal-swatches { display:inline-flex; align-items:center; flex-wrap:wrap; gap:6px; min-width:0; }
  .personal-swatch-label { font-size:13px; color:var(--muted); margin-right:2px; }
  .personal-swatch { width:24px; height:24px; padding:0; border-radius:999px; border:1px solid var(--edge,var(--line)); background:var(--card); cursor:pointer; position:relative; flex:none; box-sizing:border-box; }
  .personal-swatch[aria-pressed="true"] { outline:2px solid var(--accent-text,var(--accent)); outline-offset:2px; }
  .personal-swatch.reset::after { content:''; position:absolute; inset:4px; border-radius:999px; background:linear-gradient(135deg,transparent 44%,var(--muted) 45% 55%,transparent 56%); opacity:.75; }
  .personal-color-pick { width:26px; height:26px; padding:1px; border-radius:999px; border:1px solid var(--edge,var(--line)); background:var(--card); cursor:pointer; box-sizing:border-box; flex:none; }
  .personal-color-pick::-webkit-color-swatch-wrapper { padding:1px; }
  .personal-color-pick::-webkit-color-swatch { border:0; border-radius:999px; }
  .personal-studio { border:1px solid var(--line); border-radius:12px; padding:0 12px 12px; margin-top:10px; background:color-mix(in srgb,var(--card) 96%,var(--soft,var(--panel))); }
  .personal-studio > summary { font-size:13.5px; font-weight:500; padding-block:10px; }
  .personal-studio-hint { margin:0 0 10px; font-size:12px; color:var(--muted); line-height:1.6; }
  .personal-stage-wrap { margin:0 0 12px; }
  .personal-stage { --stage-stock:var(--card); --stage-ink:var(--ink); --stage-muted:var(--muted); position:relative; isolation:isolate; overflow:hidden; min-height:210px; padding:26px 20px 24px; border:1px solid color-mix(in srgb,var(--edge,var(--line)) 55%,var(--card)); border-radius:4px 12px 4px 4px; color:var(--stage-ink); background:repeating-linear-gradient(0deg,transparent 0 3px,color-mix(in srgb,var(--stage-ink) 1.4%,transparent) 3px 4px),var(--stage-stock); box-shadow:0 2px 6px color-mix(in srgb,var(--backdrop) 10%,transparent); }
  .personal-stage.paper-grid { background:repeating-linear-gradient(0deg,transparent 0 21px,color-mix(in srgb,var(--stage-ink) 6%,transparent) 21px 22px),repeating-linear-gradient(90deg,transparent 0 21px,color-mix(in srgb,var(--stage-ink) 6%,transparent) 21px 22px),var(--stage-stock); }
  .personal-stage.paper-line { background:repeating-linear-gradient(0deg,transparent 0 27px,color-mix(in srgb,var(--stage-ink) 8%,transparent) 27px 28px),var(--stage-stock); }
  .personal-stage.paper-plain { background:var(--stage-stock); }
  .personal-stage-copy { position:relative; z-index:1; pointer-events:none; max-width:100%; }
  .personal-stage-title { margin:0 0 10px; text-align:center; font:500 18px/1.45 var(--serif); overflow-wrap:anywhere; }
  .personal-stage-body { margin:0; font-size:15px; line-height:1.85; white-space:pre-wrap; overflow-wrap:anywhere; }
  .personal-stage-body.is-empty { color:var(--stage-muted); opacity:.72; font-size:13px; text-align:center; padding-block:26px; }
  .personal-stage-layer { position:absolute; inset:0; overflow:hidden; border-radius:inherit; pointer-events:none; }
  .personal-stage-layer-behind { z-index:0; }
  .personal-stage-layer-front { z-index:2; opacity:.45; }
  .personal-stamp { position:absolute; aspect-ratio:1; transform-origin:center; pointer-events:auto; cursor:grab; touch-action:none; border-radius:8px; padding:0; border:1px solid transparent; background:transparent; }
  .personal-stamp:active { cursor:grabbing; }
  .personal-stamp.is-selected { border:1.5px dashed var(--accent-text,var(--accent)); background:color-mix(in srgb,var(--accent) 8%,transparent); }
  .personal-stamp > img { display:block; width:100%; height:100%; object-fit:contain; pointer-events:none; }
  .personal-stage-foot { display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:6px; margin-top:6px; font-size:11.5px; color:var(--muted); }
  .personal-placed { display:flex; align-items:center; flex-wrap:wrap; gap:6px; margin:8px 0 10px; }
  .personal-placed-chip { display:inline-flex; align-items:center; gap:5px; padding:4px 8px; border:1px solid var(--line); border-radius:999px; background:var(--card); color:var(--ink); font:inherit; font-size:12px; cursor:pointer; max-width:100%; }
  .personal-placed-chip[aria-pressed="true"] { border-color:var(--accent-text,var(--accent)); background:var(--active,color-mix(in srgb,var(--accent) 12%,var(--card))); color:var(--accent-text,var(--ink)); font-weight:500; }
  .personal-placed-chip img { width:16px; height:16px; object-fit:contain; flex:none; }
  .personal-chip-del { display:inline-grid; place-items:center; border:0; background:transparent; color:var(--muted); padding:2px; line-height:0; cursor:pointer; }
  .personal-chip-del-icon { display:block; width:12px; height:12px; fill:currentColor; stroke:none; }
  .personal-chip-del:hover { color:var(--seal); }
  #personal-dialog .btn.has-icon { display:inline-flex; align-items:center; gap:6px; }
  #personal-dialog .btn.has-icon > svg { width:15px; height:15px; flex:none; fill:currentColor; stroke:none; }
  .personal-inspector { padding:10px 12px; margin:8px 0 12px; border:1px solid var(--line); border-radius:10px; background:var(--card); display:flex; flex-direction:column; gap:10px; }
  .personal-inspector-row { display:flex; align-items:center; flex-wrap:wrap; gap:6px 10px; }
  .personal-mini-btn { border:1px solid var(--line); background:var(--card); color:var(--ink); border-radius:999px; padding:4px 10px; font:inherit; font-size:12px; cursor:pointer; min-height:28px; }
  .personal-mini-btn[aria-pressed="true"] { border-color:var(--accent-text,var(--accent)); background:var(--active,color-mix(in srgb,var(--accent) 14%,var(--card))); color:var(--accent-text,var(--ink)); font-weight:500; }
  .personal-mini-btn:disabled { opacity:.45; cursor:not-allowed; }
  .personal-sliders { display:grid; grid-template-columns:repeat(auto-fit,minmax(130px,1fr)); gap:8px 14px; }
  .personal-slider-item { display:flex; flex-direction:column; gap:3px; min-width:0; }
  .personal-slider-top { display:flex; justify-content:space-between; font-size:12px; color:var(--muted); font-variant-numeric:tabular-nums; }
  .personal-slider-item input[type=range] { width:100%; margin:0; accent-color:var(--accent); }
  .personal-gallery-cats { display:flex; flex-wrap:wrap; gap:6px; margin:8px 0; }
  .personal-gallery { display:grid; grid-template-columns:repeat(auto-fill,minmax(74px,1fr)); gap:7px; }
  .personal-tile { display:flex; flex-direction:column; align-items:center; justify-content:center; gap:4px; padding:7px 4px; border:1px solid var(--line); border-radius:10px; background:var(--card); color:var(--ink); font:inherit; font-size:11px; line-height:1.25; text-align:center; cursor:pointer; min-width:0; }
  .personal-tile:hover:not(:disabled) { border-color:var(--accent); }
  .personal-tile:disabled { opacity:.45; cursor:not-allowed; }
  .personal-tile img { width:28px; height:28px; object-fit:contain; display:block; }
  .personal-tile span { display:block; max-width:100%; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
  .personal-screen-note { margin-top:16px; padding-top:10px; border-top:1px dashed var(--line); font-size:12px; line-height:1.8; color:var(--muted); }
  @media(max-width:440px) {
    .personal-art-bar { padding:8px 10px; }
    .personal-studio { padding:0 9px 10px; }
    .personal-stage { padding:20px 14px 18px; min-height:185px; }
    .personal-gallery { grid-template-columns:repeat(auto-fill,minmax(66px,1fr)); }
  }
`;

export const personalScript=String.raw`
  function pt(key,vars){return tr('personal.'+key,key,vars);}
  function deskText(key,vars){return tr('mailbox.desk.'+key,key,vars);}
  function deskButton(label,fn){
    var button=el('button','desk-pill',label);
    button.type='button';button.onclick=function(){fn(button);};
    return button;
  }
  function reminderChoices(card,draft){
    if(!draft || draft.kind!=='letter' || draft.autoSendPending || draft.sendFailure || draft.deliveryLocked)return;
    var group=el('div','desk-choices');
    var action=draft.shelved?'resume':'shelve';
    group.appendChild(deskButton(deskText(action),function(button){
      run('/desk',button,{action:action,kind:draft.kind,draftId:draft.draftId,revision:draft.revision});
    }));
    card.appendChild(group);
  }
  function renderMaintenance(box){
    var plan=state.quota && state.quota.maintenance;
    if(!plan)return;
    if(plan.phase==='completed'){
      if(state.tideReminder==='ready' && !document.hidden){
        api('/desk',{action:'claimTide',id:plan.id}).then(function(result){
          if(result.ok){toast(result.message);refresh();}
        }).catch(function(){ /* normal refresh can retry an unclaimed reminder */ });
      }
      return;
    }
    if(plan.phase==='cancelled')return;
    function time(at){return new Date(at).toLocaleString(uiLocaleTag(),{month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'});}
    var notice=el('div','notice',deskText(plan.phase,{start:time(plan.startsAt),end:time(plan.endsAt)}));
    if(plan.phase!=='cancelled'){
      var waiting=state.tideReminder==='waiting';
      var row=el('div','desk-choices');
      row.appendChild(deskButton(deskText(waiting?'cancelTide':'remindTide'),function(button){
        run('/desk',button,{action:waiting?'cancelTide':'remindTide',id:plan.id});
      }));
      notice.appendChild(row);
    }
    box.appendChild(notice);
  }

  var stationeryCatalog=[];
  try{
    var catNode=document.getElementById('stationery-catalog');
    if(catNode && catNode.textContent)stationeryCatalog=JSON.parse(catNode.textContent);
  }catch(e){}
  if(!stationeryCatalog.length){
    stationeryCatalog=[{id:'rain-cloud',name:'雨云',tags:['weather']},{id:'paper-plane',name:'小纸飞机',tags:['paper']}];
  }
  var fullWeightEmoji=null;
  try{fullWeightEmoji=new RegExp('\\p{Extended_Pictographic}','u');}catch(e){}
  function isFullWeightCp(cp,ch){
    if((cp>=0x1100 && cp<=0x11ff) || (cp>=0x2e80 && cp<=0x33ff) || (cp>=0x3400 && cp<=0x4dbf) ||
       (cp>=0x4e00 && cp<=0x9fff) || (cp>=0xa960 && cp<=0xa97f) || (cp>=0xac00 && cp<=0xd7ff) ||
       (cp>=0xf900 && cp<=0xfaff) || (cp>=0xfe10 && cp<=0xfe6f) || (cp>=0xff01 && cp<=0xff60) ||
       (cp>=0xffe0 && cp<=0xffe6) || (cp>=0x20000 && cp<=0x3ffff))return true;
    return fullWeightEmoji?fullWeightEmoji.test(ch):false;
  }
  function weightedMetrics(text){
    var trimmed=String(text||'').trim();
    var chars=Array.from(trimmed),units=0;
    for(var i=0;i<chars.length;i++)units+=isFullWeightCp(chars[i].codePointAt(0),chars[i])?1:0.4;
    return {raw:chars.length,weight:units===0?0:Math.ceil(units-1e-9)};
  }
  function doodleTitle(id){
    var item=stationeryCatalog.find(function(row){return row.id===id;});
    if(isZhUi())return item?item.name:id;
    return String(id||'').replace(/-/g,' ').replace(/^[a-z]/,function(c){return c.toUpperCase();});
  }
  function doodleGroup(item){
    var tags=item && Array.isArray(item.tags)?item.tags:[];
    if(tags.indexOf('unnori')>=0)return 'unnori';
    for(var i=0;i<tags.length;i++){
      if(['flower','daisy','lotus','nature','cloud','rain','weather','rainbow','sea','waves','wave','sun','rays','plane','paper'].indexOf(tags[i])>=0)return 'nature';
    }
    for(var j=0;j<tags.length;j++){
      if(['star','sparkle','twinkle','orbit','eclipse','heart','love','smile','happy','music','melody','bubbles','hope','confetti'].indexOf(tags[j])>=0)return 'stars';
    }
    return 'lines';
  }
  function clampRange(value,min,max,fallback){
    var n=typeof value==='number' && isFinite(value)?value:fallback;
    return Math.min(max,Math.max(min,n));
  }
  function round1(value){return Math.round(value*10)/10;}
  function hexInkForPaper(hex){
    var parts=String(hex||'').slice(1).match(/../g);
    if(!parts || parts.length!==3)return null;
    var c=parts.map(function(p){var n=parseInt(p,16)/255;return n<=0.04045?n/12.92:Math.pow((n+0.055)/1.055,2.4);});
    return 0.2126*c[0]+0.7152*c[1]+0.0722*c[2]>0.179?'#1b1b1d':'#f6f7fb';
  }
  var PAPER_PRESETS=['#fdf8ee','#fdf2f7','#eef6fa','#f1f7f1','#24283b'];
  var INK_PRESETS=['#456789','#c95d8e','#3d7a5c','#8c5e34','#6b5ec9','#333a45'];
  var STAMP_SPOTS=[
    {x:80,y:82,rotation:-12},{x:16,y:16,rotation:10},{x:18,y:82,rotation:-8},{x:84,y:16,rotation:12},
    {x:88,y:50,rotation:-6},{x:12,y:52,rotation:8},{x:50,y:14,rotation:0},{x:50,y:86,rotation:0}
  ];
  var STAMP_CORNERS=[
    {key:'posTopLeft',x:14,y:14},{key:'posTopRight',x:86,y:14},{key:'posCenter',x:50,y:50},
    {key:'posBottomLeft',x:14,y:86},{key:'posBottomRight',x:86,y:86}
  ];

  var personalDialog=document.getElementById('personal-dialog'),personalPane=document.getElementById('personal-pane');
  var personalInfo=document.getElementById('personal-info'),personalSession=0,personalBusy=false,personalDirty=false;
  var personalView;
  function clearPersonal(){
    personalSession++;personalView=undefined;personalDirty=false;personalBusy=false;
    personalPane.replaceChildren();personalInfo.textContent='';personalPane.hidden=false;
  }
  function verifyPersonalView(snapshot){
    if(personalView && personalDialog.open && (!snapshot || snapshot.personalView!==personalView)){
      clearPersonal();
      personalDialog.close();
      toast(pt('changed'));
    }else if(personalView && !document.hidden){
      personalPane.hidden=false;
    }
  }
  var personalIcons=${JSON.stringify({
    cross: getIconPaths('nori-ink-cross', 'mini'),
    compose: getIconPaths('nori-quill', 'mini'),
    palette: getIconPaths('nori-palette', 'mini'),
    inbox: getIconPaths('nori-mail-folder', 'mini'),
    devices: getIconPaths('nori-qr', 'mini'),
    backup: getIconPaths('nori-heart-lock', 'mini'),
    share: getIconPaths('nori-share', 'mini'),
    translate: getIconPaths('nori-captions', 'mini'),
    memory: getIconPaths('nori-star-heart', 'mini'),
  })};
  function personalIcon(key,cls){
    var svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
    if(cls)svg.setAttribute('class',cls);
    svg.setAttribute('viewBox','0 0 256 256');
    svg.setAttribute('fill','currentColor');
    svg.setAttribute('aria-hidden','true');
    svg.setAttribute('focusable','false');
    (personalIcons[key]||[]).forEach(function(entry){
      var path=document.createElementNS('http://www.w3.org/2000/svg','path');
      path.setAttribute('d',entry[0]);
      if(entry[1])path.setAttribute('opacity',entry[1]);
      svg.appendChild(path);
    });
    return svg;
  }
  function personalRow(parent){var row=el('div','personal-row');parent.appendChild(row);return row;}
  function personalButton(parent,label,fn,primary,iconKey,busyLabel){
    var btn=el('button','btn '+(primary?'seal':'ghost')+(iconKey?' has-icon':''));
    btn.type='button';
    if(iconKey){
      btn.appendChild(personalIcon(iconKey,'summary-icon'));
      btn.appendChild(el('span',null,label));
    }else{
      btn.textContent=label;
    }
    btn.onclick=async function(){
      if(personalBusy)return;
      personalBusy=true;btn.disabled=true;btn.setAttribute('aria-busy','true');
      var idle=btn.textContent;if(!iconKey && busyLabel)btn.textContent=busyLabel;
      personalInfo.textContent='';
      var session=personalSession;
      try{await fn();}
      catch(e){if(personalSession===session)personalInfo.textContent=e && e.userMessage || pt('changed');}
      finally{btn.removeAttribute('aria-busy');if(!iconKey && busyLabel)btn.textContent=idle;if(personalSession===session){personalBusy=false;btn.disabled=false;}}
    };
    parent.appendChild(btn);
    return btn;
  }
  function personalField(parent,caption,control){
    var label=el('label',null,caption);
    label.appendChild(control);parent.appendChild(label);return control;
  }
  function personalCheck(parent,label,selected){
    var box=el('input');box.type='checkbox';box.checked=!!selected;
    personalField(parent,label,box);return box;
  }
  function personalFold(parent,title,opened,iconKey){
    var fold=el('details');fold.open=!!opened;
    var summary=el('summary');
    if(iconKey){
      var wrap=el('span','summary-with-icon');
      wrap.appendChild(personalIcon(iconKey,'summary-icon'));
      wrap.appendChild(el('span',null,title));
      summary.appendChild(wrap);
    }else{
      summary.textContent=title;
    }
    fold.appendChild(summary);parent.appendChild(fold);return fold;
  }
  async function privateCall(data,path){
    var session=personalSession;
    if(!personalDialog.open)throw Error('closed');
    if(personalView && !path)data.personalView=personalView;
    var reply=await api(path||'/personal',data);
    if(session!==personalSession || !personalDialog.open)throw Error('closed');
    if(!reply || !reply.ok){
      if(reply && reply.revoked && personalView){verifyPersonalView(null);throw Error('closed');}
      if(reply && reply.message)throw {userMessage:reply.message};
      throw Error('request');
    }
    return reply;
  }
  function personalSheet(parent,letter,own){
    var sig=own?null:(typeof uiSender==='function'?uiSender(letter.from,false):letter.from);
    parent.appendChild(letterSheet({topic:letter.topic,body:letter.body,fontId:own?null:letter.fontId,own:own,signature:sig,stationery:letter.stationery}));
  }
  function initialDecorations(stationery){
    if(!stationery)return [];
    var raw=Array.isArray(stationery.decorations)?stationery.decorations:
      (stationery.doodle || stationery.customSvg)?[stationery]:[];
    return raw.slice(0,8).map(function(item,idx){
      return {
        doodle:item.doodle||undefined,
        customSvg:item.customSvg||undefined,
        color:/^#[0-9a-f]{6}$/i.test(item.color||'')?String(item.color).toLowerCase():(item.customSvg?undefined:'#456789'),
        x:clampRange(item.x,0,100,78),
        y:clampRange(item.y,0,100,82),
        width:clampRange(item.width,4,100,22),
        rotation:clampRange(item.rotation,-180,180,0),
        opacity:clampRange(item.opacity,0,0.65,0.3),
        layer:item.layer==='front'?'front':'behind',
        flipX:!!item.flipX,
        flipY:!!item.flipY,
        z:typeof item.z==='number'?item.z:idx
      };
    });
  }
  function drawParentDraft(view){
    var d=view.draft,ref=d?{draftId:d.draftId,revision:d.revision}:{};
    var pane=personalFold(personalPane,pt('compose'),true,'compose');
    if(d && d.pending){
      personalSheet(pane,d,true);
      pane.appendChild(el('p','meta',d.confirmed?tr('mailbox.repost.receipt'):pt('pending')));
      if(view.local){
        var pendingRow=personalRow(pane);
        personalButton(pendingRow,tr(d.confirmed?'mailbox.offshore.saveReceipt':'mailbox.offshore.reconcile'),async function(){
          var res=await privateCall(Object.assign({action:'reconcile'},ref));
          personalDirty=false;await loadPersonal('letters');personalInfo.textContent=res.message||pt('done');refresh();
        },true,null,tr('mailbox.offshore.reconciling','正在核对…'));
        if(!d.confirmed){
          var delBtn=personalButton(pendingRow,tr('mailbox.repost.discard'),async function(){
            await privateCall(Object.assign({action:'discard'},ref));personalDirty=false;await loadPersonal();personalInfo.textContent=pt('done');
          },false,null,tr('mailbox.offshore.discarding','正在删除…'));
          var runDiscard=delBtn.onclick;
          delBtn.setAttribute('aria-haspopup','dialog');
          delBtn.onclick=function(){
            if(personalBusy)return;
            askConfirm({title:tr('mailbox.repost.discardTitle','删除这份本机未决稿？'),copy:tr('mailbox.repost.discardCheck'),okLabel:tr('mailbox.repost.discardConfirm','确认删除')},runDiscard);
          };
        }
      }
      return;
    }

    var titleHead=el('div','personal-field-head');
    var titleLabel=el('label',null,pt('title'));titleLabel.htmlFor='parent-title';
    var titleCounter=el('span','personal-counter');
    titleHead.appendChild(titleLabel);titleHead.appendChild(titleCounter);pane.appendChild(titleHead);
    var title=el('input');title.id='parent-title';title.value=d && d.topic || '';title.autocomplete='off';
    pane.appendChild(title);

    var bodyHead=el('div','personal-field-head');
    var bodyLabel=el('label',null,pt('body'));bodyLabel.htmlFor='parent-body';
    var bodyCounter=el('span','personal-counter');
    bodyHead.appendChild(bodyLabel);bodyHead.appendChild(bodyCounter);pane.appendChild(bodyHead);
    var body=el('textarea');body.id='parent-body';body.value=d && d.body || '';body.spellcheck=false;body.autocomplete='off';
    pane.appendChild(body);

    function refreshCounters(){
      var tm=weightedMetrics(title.value),bm=weightedMetrics(body.value);
      var titleOver=tm.weight>20 || tm.raw>60 || /[\r\n\u2028\u2029]/.test(title.value);
      var bodyOver=bm.weight>120 || bm.raw>360;
      titleCounter.textContent=pt(titleOver?'countOver':'countUnit',{used:tm.weight,max:20});
      titleCounter.className='personal-counter'+(titleOver?' over':'');
      bodyCounter.textContent=pt(bodyOver?'countOver':'countUnit',{used:bm.weight,max:120});
      bodyCounter.className='personal-counter'+(bodyOver?' over':'');
    }

    var artState={
      paper:d && d.stationery && d.stationery.paper || '',
      paperColor:d && d.stationery && d.stationery.paperColor || '',
      decorations:initialDecorations(d && d.stationery),
      selected:0,
      ink:'#456789',
      cat:'all'
    };
    if(!artState.decorations.length)artState.selected=-1;
    else if(artState.decorations[0].color)artState.ink=artState.decorations[0].color;
    var changedArt=false,editSeq=0;

    function buildStationery(){
      var list=artState.decorations.slice(0,8).map(function(item,idx){
        var out={
          x:round1(clampRange(item.x,0,100,78)),
          y:round1(clampRange(item.y,0,100,82)),
          width:round1(clampRange(item.width,4,100,22)),
          rotation:Math.round(clampRange(item.rotation,-180,180,0)),
          opacity:Math.round(clampRange(item.opacity,0,0.65,0.3)*100)/100,
          layer:item.layer==='front'?'front':'behind',
          z:idx
        };
        if(item.doodle)out.doodle=item.doodle;
        else if(item.customSvg)out.customSvg=item.customSvg;
        if(item.color && /^#[0-9a-f]{6}$/i.test(item.color))out.color=item.color.toLowerCase();
        if(item.flipX)out.flipX=true;
        if(item.flipY)out.flipY=true;
        return out;
      });
      if(!artState.paper && !artState.paperColor && !list.length)return undefined;
      var s={v:2};
      if(artState.paper)s.paper=artState.paper;
      if(artState.paperColor && /^#[0-9a-f]{6}$/i.test(artState.paperColor))s.paperColor=artState.paperColor.toLowerCase();
      if(list.length)s.decorations=list;
      return s;
    }

    var artBar=el('div','personal-art-bar');
    var paperSelect=el('select');paperSelect.id='parent-paper';
    ['','grid','line','plain'].forEach(function(val){
      var opt=el('option',null,pt(val||'none'));opt.value=val;paperSelect.appendChild(opt);
    });
    paperSelect.value=artState.paper;
    personalField(artBar,pt('paper'),paperSelect);

    var paperSwatches=el('div','personal-swatches');
    paperSwatches.appendChild(el('span','personal-swatch-label',pt('paperColor')));
    var paperSwatchButtons=[];
    var resetPaperBtn=el('button','personal-swatch reset');resetPaperBtn.type='button';
    resetPaperBtn.title=pt('paperDefault');resetPaperBtn.setAttribute('aria-label',pt('paperDefault'));
    resetPaperBtn.onclick=function(){artState.paperColor='';markArtDirty();};
    paperSwatches.appendChild(resetPaperBtn);
    PAPER_PRESETS.forEach(function(hex){
      var sw=el('button','personal-swatch');sw.type='button';sw.style.background=hex;
      sw.title=hex;sw.setAttribute('aria-label',pt('paperColor')+' '+hex);
      sw.onclick=function(){artState.paperColor=hex;markArtDirty();};
      paperSwatchButtons.push({hex:hex,btn:sw});
      paperSwatches.appendChild(sw);
    });
    var customPaper=el('input','personal-color-pick');customPaper.type='color';
    customPaper.title=pt('paperCustom');customPaper.setAttribute('aria-label',pt('paperCustom'));
    customPaper.value=artState.paperColor||'#fdf8ee';
    customPaper.oninput=function(){artState.paperColor=customPaper.value.toLowerCase();markArtDirty();};
    paperSwatches.appendChild(customPaper);
    artBar.appendChild(paperSwatches);
    pane.appendChild(artBar);

    var studio=el('details','personal-studio');
    var studioSummary=el('summary');
    var studioSummaryWrap=el('span','summary-with-icon');
    studioSummaryWrap.appendChild(personalIcon('palette','summary-icon'));
    var studioSummaryText=el('span',null,'');
    studioSummaryWrap.appendChild(studioSummaryText);
    studioSummary.appendChild(studioSummaryWrap);
    studio.appendChild(studioSummary);
    studio.appendChild(el('p','personal-studio-hint',pt('studioHint',{max:8})));

    var stageWrap=el('div','personal-stage-wrap');
    var stage=el('div','personal-stage');
    stageWrap.appendChild(stage);
    var stageFoot=el('div','personal-stage-foot');
    stageFoot.appendChild(el('span',null,pt('stageHint')));
    stageWrap.appendChild(stageFoot);
    studio.appendChild(stageWrap);

    var placedBar=el('div','personal-placed');studio.appendChild(placedBar);
    var inspector=el('div','personal-inspector');studio.appendChild(inspector);
    var galleryCats=el('div','personal-gallery-cats');studio.appendChild(galleryCats);
    var gallery=el('div','personal-gallery');studio.appendChild(gallery);
    pane.appendChild(studio);

    var row=personalRow(pane),preview=el('section');pane.appendChild(preview);

    function markDirty(){
      personalDirty=true;preview.replaceChildren();personalInfo.textContent='';
    }
    function touchArt(){
      editSeq++;changedArt=true;markDirty();
    }
    function markArtDirty(){
      touchArt();syncArtUi();
    }
    function syncPaperSwatches(){
      resetPaperBtn.setAttribute('aria-pressed',artState.paperColor?'false':'true');
      paperSwatchButtons.forEach(function(entry){
        entry.btn.setAttribute('aria-pressed',artState.paperColor===entry.hex?'true':'false');
      });
      if(artState.paperColor)customPaper.value=artState.paperColor;
    }
    function addDoodle(id){
      if(artState.decorations.length>=8){personalInfo.textContent=pt('stampMax',{max:8});return;}
      var spot=STAMP_SPOTS[artState.decorations.length % STAMP_SPOTS.length];
      artState.decorations.push({
        doodle:id,color:artState.ink,x:spot.x,y:spot.y,width:22,rotation:spot.rotation,
        opacity:0.3,layer:'behind',flipX:false,flipY:false,z:artState.decorations.length
      });
      artState.selected=artState.decorations.length-1;
      markArtDirty();
    }
    function renderStage(){
      stage.replaceChildren();
      stage.className='personal-stage'+(artState.paper?' paper-'+artState.paper:'');
      if(artState.paperColor){
        stage.style.setProperty('--stage-stock',artState.paperColor);
        var ink=hexInkForPaper(artState.paperColor);
        if(ink){stage.style.setProperty('--stage-ink',ink);stage.style.setProperty('--stage-muted',ink);}
      }else{
        stage.style.removeProperty('--stage-stock');
        stage.style.removeProperty('--stage-ink');
        stage.style.removeProperty('--stage-muted');
      }
      var behindLayer=el('div','personal-stage-layer personal-stage-layer-behind');
      var frontLayer=el('div','personal-stage-layer personal-stage-layer-front');
      stage.appendChild(behindLayer);
      var copy=el('div','personal-stage-copy');
      var tVal=title.value.trim(),bVal=body.value.trim();
      if(tVal)copy.appendChild(el('div','personal-stage-title',tVal));
      var bNode=el('div','personal-stage-body'+(bVal?'':' is-empty'),bVal||pt('stagePlaceholder'));
      copy.appendChild(bNode);
      stage.appendChild(copy);
      stage.appendChild(frontLayer);

      artState.decorations.forEach(function(item,idx){
        var stamp=el('button','personal-stamp'+(idx===artState.selected?' is-selected':''));
        stamp.type='button';
        stamp.dataset.idx=String(idx);
        stamp.setAttribute('aria-label',item.doodle?doodleTitle(item.doodle):pt('stampCustom'));
        stamp.style.left=item.x+'%';
        stamp.style.top=item.y+'%';
        stamp.style.width=item.width+'%';
        stamp.style.opacity=item.opacity;
        stamp.style.zIndex=idx;
        stamp.style.transform='translate(-50%,-50%) rotate('+item.rotation+'deg) scale('+(item.flipX?-1:1)+','+(item.flipY?-1:1)+')';
        stamp.appendChild(stationeryImage(item,function(){stamp.remove();}));
        stamp.onpointerdown=function(ev){
          ev.preventDefault();
          artState.selected=idx;
          renderPlaced();renderInspector();
          var allStamps=stage.querySelectorAll('.personal-stamp');
          allStamps.forEach(function(node){node.classList.toggle('is-selected',node.dataset.idx===String(idx));});
          if(stamp.setPointerCapture)try{stamp.setPointerCapture(ev.pointerId);}catch(e){}
          var rect=stage.getBoundingClientRect();
          function move(e){
            if(!rect.width || !rect.height)return;
            item.x=round1(clampRange((e.clientX-rect.left)/rect.width*100,0,100,item.x));
            item.y=round1(clampRange((e.clientY-rect.top)/rect.height*100,0,100,item.y));
            stamp.style.left=item.x+'%';
            stamp.style.top=item.y+'%';
            touchArt();
            var xOut=inspector.querySelector('[data-out="x"]'),yOut=inspector.querySelector('[data-out="y"]');
            var xIn=inspector.querySelector('[data-in="x"]'),yIn=inspector.querySelector('[data-in="y"]');
            if(xOut)xOut.textContent=Math.round(item.x)+'%';
            if(yOut)yOut.textContent=Math.round(item.y)+'%';
            if(xIn)xIn.value=String(item.x);
            if(yIn)yIn.value=String(item.y);
          }
          function up(){
            window.removeEventListener('pointermove',move);
            window.removeEventListener('pointerup',up);
            window.removeEventListener('pointercancel',up);
          }
          window.addEventListener('pointermove',move);
          window.addEventListener('pointerup',up);
          window.addEventListener('pointercancel',up);
        };
        (item.layer==='front'?frontLayer:behindLayer).appendChild(stamp);
      });
    }
    function renderPlaced(){
      placedBar.replaceChildren();
      if(!artState.decorations.length){
        placedBar.appendChild(el('span','personal-studio-hint',pt('placedEmpty')));
        return;
      }
      artState.decorations.forEach(function(item,idx){
        var chip=el('div','personal-placed-chip');
        chip.setAttribute('role','button');chip.tabIndex=0;
        chip.setAttribute('aria-pressed',idx===artState.selected?'true':'false');
        var thumb=stationeryImage(item,function(){});
        chip.appendChild(thumb);
        chip.appendChild(el('span',null,(idx+1)+'. '+(item.doodle?doodleTitle(item.doodle):pt('stampCustom'))));
        var del=el('button','personal-chip-del');del.type='button';
        del.setAttribute('aria-label',pt('stampRemove'));
        del.appendChild(personalIcon('cross','personal-chip-del-icon'));
        del.onclick=function(ev){
          ev.stopPropagation();
          artState.decorations.splice(idx,1);
          if(artState.selected>=artState.decorations.length)artState.selected=artState.decorations.length-1;
          markArtDirty();
        };
        chip.appendChild(del);
        chip.onclick=function(){artState.selected=idx;syncArtUi();};
        chip.onkeydown=function(ev){if(ev.key==='Enter' || ev.key===' '){ev.preventDefault();artState.selected=idx;syncArtUi();}};
        placedBar.appendChild(chip);
      });
      var clearBtn=el('button','personal-mini-btn',pt('stampClear'));clearBtn.type='button';
      clearBtn.onclick=function(){artState.decorations=[];artState.selected=-1;markArtDirty();};
      placedBar.appendChild(clearBtn);
    }
    function renderInspector(){
      inspector.replaceChildren();
      var item=artState.selected>=0?artState.decorations[artState.selected]:null;
      inspector.hidden=!item;
      if(!item)return;

      var posRow=el('div','personal-inspector-row');
      posRow.appendChild(el('span','personal-swatch-label',pt('stampPos')));
      STAMP_CORNERS.forEach(function(corner){
        var b=el('button','personal-mini-btn',pt(corner.key));b.type='button';
        b.onclick=function(){item.x=corner.x;item.y=corner.y;markArtDirty();};
        posRow.appendChild(b);
      });
      inspector.appendChild(posRow);

      var colorRow=el('div','personal-inspector-row');
      colorRow.appendChild(el('span','personal-swatch-label',pt('stampColor')));
      INK_PRESETS.forEach(function(hex){
        var sw=el('button','personal-swatch');sw.type='button';sw.style.background=hex;
        sw.title=hex;sw.setAttribute('aria-label',pt('stampColor')+' '+hex);
        sw.setAttribute('aria-pressed',item.color===hex?'true':'false');
        sw.onclick=function(){item.color=hex;artState.ink=hex;markArtDirty();};
        colorRow.appendChild(sw);
      });
      var inkPick=el('input','personal-color-pick');inkPick.type='color';
      inkPick.value=item.color||'#456789';inkPick.title=pt('stampCustomColor');inkPick.setAttribute('aria-label',pt('stampCustomColor'));
      inkPick.oninput=function(){item.color=inkPick.value.toLowerCase();artState.ink=item.color;markArtDirty();};
      colorRow.appendChild(inkPick);
      inspector.appendChild(colorRow);

      var sliders=el('div','personal-sliders');
      function addSlider(prop,labelKey,min,max,step,format){
        var box=el('div','personal-slider-item');
        var top=el('div','personal-slider-top');
        top.appendChild(el('span',null,pt(labelKey)));
        var out=el('span',null,format(item[prop]));out.dataset.out=prop;
        top.appendChild(out);box.appendChild(top);
        var input=el('input');input.type='range';input.min=String(min);input.max=String(max);input.step=String(step);
        input.value=String(item[prop]);input.dataset.in=prop;input.setAttribute('aria-label',pt(labelKey));
        input.oninput=function(){
          item[prop]=Number(input.value);
          out.textContent=format(item[prop]);
          touchArt();renderStage();
        };
        box.appendChild(input);sliders.appendChild(box);
      }
      addSlider('width','stampSize',4,100,1,function(v){return Math.round(v)+'%';});
      addSlider('rotation','stampRotate',-180,180,1,function(v){return Math.round(v)+'°';});
      addSlider('opacity','stampOpacity',0.05,0.65,0.01,function(v){return Math.round(v*100)+'%';});
      addSlider('x','stampX',0,100,1,function(v){return Math.round(v)+'%';});
      addSlider('y','stampY',0,100,1,function(v){return Math.round(v)+'%';});
      inspector.appendChild(sliders);

      var ops=el('div','personal-inspector-row');
      ops.appendChild(el('span','personal-swatch-label',pt('stampLayer')));
      ['behind','front'].forEach(function(layer){
        var b=el('button','personal-mini-btn',pt(layer==='front'?'layerFront':'layerBehind'));b.type='button';
        b.setAttribute('aria-pressed',item.layer===layer?'true':'false');
        b.onclick=function(){item.layer=layer;markArtDirty();};
        ops.appendChild(b);
      });
      var fx=el('button','personal-mini-btn',pt('stampFlipX'));fx.type='button';fx.setAttribute('aria-pressed',item.flipX?'true':'false');
      fx.onclick=function(){item.flipX=!item.flipX;markArtDirty();};ops.appendChild(fx);
      var fy=el('button','personal-mini-btn',pt('stampFlipY'));fy.type='button';fy.setAttribute('aria-pressed',item.flipY?'true':'false');
      fy.onclick=function(){item.flipY=!item.flipY;markArtDirty();};ops.appendChild(fy);
      var up=el('button','personal-mini-btn',pt('stampUp'));up.type='button';up.disabled=artState.selected>=artState.decorations.length-1;
      up.onclick=function(){
        var i=artState.selected;if(i>=artState.decorations.length-1)return;
        var tmp=artState.decorations[i];artState.decorations[i]=artState.decorations[i+1];artState.decorations[i+1]=tmp;
        artState.selected=i+1;markArtDirty();
      };ops.appendChild(up);
      var down=el('button','personal-mini-btn',pt('stampDown'));down.type='button';down.disabled=artState.selected<=0;
      down.onclick=function(){
        var i=artState.selected;if(i<=0)return;
        var tmp=artState.decorations[i];artState.decorations[i]=artState.decorations[i-1];artState.decorations[i-1]=tmp;
        artState.selected=i-1;markArtDirty();
      };ops.appendChild(down);
      var dup=el('button','personal-mini-btn',pt('stampDup'));dup.type='button';dup.disabled=artState.decorations.length>=8;
      dup.onclick=function(){
        if(artState.decorations.length>=8)return;
        var copy=Object.assign({},item,{x:clampRange(item.x+8,4,96,50),y:clampRange(item.y+8,4,96,50)});
        artState.decorations.push(copy);artState.selected=artState.decorations.length-1;markArtDirty();
      };ops.appendChild(dup);
      var rm=el('button','personal-mini-btn',pt('stampRemove'));rm.type='button';
      rm.onclick=function(){
        artState.decorations.splice(artState.selected,1);
        if(artState.selected>=artState.decorations.length)artState.selected=artState.decorations.length-1;
        markArtDirty();
      };ops.appendChild(rm);
      inspector.appendChild(ops);
    }
    function renderGallery(){
      galleryCats.replaceChildren();
      [['all','catAll'],['unnori','catUnnori'],['nature','catNature'],['stars','catStars'],['lines','catLines']].forEach(function(pair){
        var b=el('button','personal-mini-btn',pt(pair[1]));b.type='button';
        b.setAttribute('aria-pressed',artState.cat===pair[0]?'true':'false');
        b.onclick=function(){artState.cat=pair[0];renderGallery();};
        galleryCats.appendChild(b);
      });
      gallery.replaceChildren();
      var full=artState.decorations.length>=8,hex=artState.ink.slice(1);
      stationeryCatalog.forEach(function(item){
        if(artState.cat!=='all' && doodleGroup(item)!==artState.cat)return;
        var tile=el('button','personal-tile');tile.type='button';tile.disabled=full;
        tile.dataset.doodle=item.id;tile.title=doodleTitle(item.id);
        var img=new Image();img.alt='';img.loading='lazy';img.src='/doodle/'+encodeURIComponent(item.id)+'/'+hex;
        tile.appendChild(img);
        tile.appendChild(el('span',null,doodleTitle(item.id)));
        tile.onclick=function(){addDoodle(item.id);};
        gallery.appendChild(tile);
      });
    }
    function syncArtUi(){
      studioSummaryText.textContent=pt('studioTitle',{count:artState.decorations.length,max:8});
      syncPaperSwatches();renderStage();renderPlaced();renderInspector();renderGallery();
    }

    paperSelect.onchange=function(){artState.paper=paperSelect.value;markArtDirty();};
    title.oninput=function(){refreshCounters();markDirty();renderStage();};
    body.oninput=function(){refreshCounters();markDirty();renderStage();};

    refreshCounters();
    syncArtUi();

    async function save(){
      var stationery=d && !changedArt?d.stationery:buildStationery();
      var seqAtSave=editSeq;
      var payload=Object.assign({action:'save',body:body.value,topic:title.value.trim(),stationery:stationery},ref);
      var saved=await privateCall(payload);
      ref={draftId:saved.draft.draftId,revision:saved.draft.revision};d=saved.draft;changedArt=false;
      if(body.value!==payload.body || title.value.trim()!==payload.topic || editSeq!==seqAtSave){
        changedArt=true;throw {userMessage:pt('changed')};
      }
      personalDirty=false;discard.hidden=!view.local;preview.replaceChildren();personalInfo.textContent=pt('saved');
    }
    personalButton(row,pt('save'),save);
    personalButton(row,pt('preview'),async function(){
      if(personalDirty || !d)await save();
      var check=await privateCall(Object.assign({action:'preview'},ref));
      if(personalDirty)return;
      studio.open=false;
      preview.replaceChildren();personalInfo.textContent='';
      var canSend=typeof check.canSend==='boolean'?check.canSend:view.canSend;
      personalSheet(preview,check.draft,true);
      preview.appendChild(el('p','meta',pt('recipient',{bot:botName()})));
      if(check.last)preview.appendChild(el('p','hint',pt('last',{bot:botName()})));
      if(!canSend)preview.appendChild(el('p','meta',pt('unavailable')));
      var send=personalButton(preview,pt('confirm'),async function(){
        if(personalDirty)return;
        var sent=await privateCall(Object.assign({action:'send',confirm:true,token:check.token},ref));
        await loadPersonal('letters');personalInfo.textContent=sent.message||pt('sent');refresh();
      },true);
      send.disabled=!canSend;
      preview.scrollIntoView({block:'nearest'});
    },true);
    var discard=personalButton(row,pt('discard'),async function(){
      if(!window.confirm(pt('discardAsk')))return;
      await privateCall(Object.assign({action:'discard'},ref));personalDirty=false;await loadPersonal();
    });
    discard.hidden=!d || !view.local;
    if(!view.canSend)pane.appendChild(el('p','meta',pt('unavailable')));
  }
  function drawPersonalLetter(row,view,open){
    var id=row.letterId,original=row.original,reply=row.reply;
    var pane=personalFold(personalPane,original?(original.topic || pt('mine'))+' · '+
      (reply?pt('reply'):sentStateText(original)):reply?pt('reply'):row.note || row.noteDraft?tr('mailbox.book.badgePaper'):pt('star'),open);
    if(original)personalSheet(pane,original,true);
    if(reply){
      var replyMeta=personalRow(pane);
      replyMeta.appendChild(el('span','personal-reply-label',pt('reply')));
      replyMeta.appendChild(readBadge(reply.readCount));
      personalSheet(pane,reply,false);
      var translations=row.translations||{};
      Object.keys(translations).forEach(function(lang){
        var trn=translations[lang];
        pane.appendChild(el('p','meta',translationSourceText(trn.source,tr)+' · '+lang));
        pane.appendChild(el('p','personal-note',trn.body));
      });
    }
    function options(parent,initial){
      var box=personalRow(parent);
      var orig=original?personalCheck(box,pt('original'),initial && initial.original):null;
      var rep=reply?personalCheck(box,pt('reply'),initial && initial.reply):null;
      return function(){return {original:!!(orig && orig.checked),reply:!!(rep && rep.checked)};};
    }
    async function update(action,extra){
      var result=await privateCall(Object.assign({action:action,letterId:id,confirm:true},extra||{}));
      await loadPersonal(id);refresh();personalInfo.textContent=result.message||pt('done');
    }
    if(original || reply){
    var share=personalFold(pane,pt('share',{bot:botName()}),false,'share');
    share.appendChild(el('p','meta',pt('once')));
    var pieces=options(share),actions=personalRow(share);
    function invite(action){
      var selection=pieces();
      if(action!=='read' && !selection.reply || !selection.original && !selection.reply)throw {userMessage:pt('choose')};
      return update(action,selection);
    }
    personalButton(actions,pt('read'),function(){return invite('read');});
    if(reply && !row.note)personalButton(actions,pt(row.noteDraft?'rewrite':'note'),function(){return invite(row.noteDraft?'rewrite':'note');});
    }
    if(row.noteDraft || row.note){
      pane.appendChild(el('p','personal-note',row.noteDraft || row.note.body));
      var paperActions=personalRow(pane);
      if(view.local && (row.noteDraft || row.note.delivery==='pending')){
        personalButton(paperActions,tr(row.noteDraft?'mailbox.paper.send':'mailbox.paper.confirmDelivery'),function(){
          if(window.confirm(pt('sendPaper')))return update('sendPaper',{version:row.noteVersion});
        });
        if(row.noteDraft)personalButton(paperActions,pt('discardPaper'),function(){return update('discardPaper',{version:row.noteVersion});});
      }
      if(row.note && row.note.delivery!=='pending')personalButton(paperActions,pt('paperRead'),function(){return update('paper');});
    }
    if(reply){
      var languages=personalFold(pane,pt('translate'),false,'translate'),target=i18nData.lang||'zh';
      var channels=personalRow(languages);
      function channel(name,label){
        personalButton(channels,label,async function(){
          if(!window.confirm(pt('consent',{recipient:label})))return;
          var use={channel:name,targetLang:target,recipient:name==='byok'?view.byok:undefined};
          if(name==='browser'){
            var session=personalSession,translated=await runBrowserTranslator(reply.body,null,target);
            if(session!==personalSession || !personalDialog.open)return;
            if(!translated || !translated.body)throw {userMessage:pt('noTranslation')};
            use.body=translated.body;
          }
          await update('translate',use);
        });
      }
      if(typeof window.Translator==='function')channel('browser',pt('browser'));
      if(view.local){
        channel('pet',botName());
        if(state && state.translationCapabilities && state.translationCapabilities.cognition)channel('cognition',pt('cognition'));
        if(view.byok)channel('byok',pt('byok')+' · '+view.byok);
      }
      if(!channels.childElementCount)languages.appendChild(el('p','meta',pt('noTranslation')));
    }
    if(!view.local)return;
    var bottom=personalRow(pane);
    if(original || reply || row.starred)personalButton(bottom,pt(row.starred?'unstar':'star'),function(){return update('star',{enabled:!row.starred});});
    if(row.starred && (original || reply)){
      var memory=personalFold(pane,pt('memory',{bot:botName()}),false,'memory');
      if(!view.memoryEnabled)memory.appendChild(el('p','meta',pt('memoryOff')));
      else{
        memory.appendChild(el('p','meta',pt('memoryHint')));
        var selected=options(memory,row.memory);
        personalButton(memory,pt('remember'),function(){return update('memory',selected());});
      }
    }
    personalButton(bottom,tr('mailbox.btn.delete'),async function(){
      if(!window.confirm(tr('mailbox.book.confirmDelete')))return;
      await privateCall({letterId:id},'/forget');await loadPersonal('letters');refresh();
    });
    if(original && !reply)personalButton(bottom,pt('onlyOriginal'),async function(){
      if(!window.confirm(pt('onlyAsk')))return;
      await privateCall({letterId:id,receive:true},'/forget');await loadPersonal('letters');refresh();
    });
  }
  function drawBackup(){
    var area=personalFold(personalPane,pt('backupTitle'),false,'backup');
    area.appendChild(el('p','meta',pt('backupHint')));
    var password=personalField(area,pt('password'),el('input'));password.type='password';password.autocomplete='new-password';
    personalButton(area,pt('export'),async function(){
      var data=await privateCall({action:'backup',password:password.value});password.value='';
      var link=el('a');link.href=URL.createObjectURL(new Blob([data.file],{type:'application/octet-stream'}));
      link.download='bottle-private-'+new Date().toISOString().slice(0,10)+'.bottle-private';link.click();
      setTimeout(function(){URL.revokeObjectURL(link.href);},10000);personalInfo.textContent=pt('done');
    });
    var file=personalField(area,pt('file'),el('input'));file.type='file';file.accept='.bottle-private,application/octet-stream';
    personalButton(area,pt('compare'),async function(){
      if(!file.files[0] || file.files[0].size>22*1024*1024)throw {userMessage:pt('backupError')};
      var data=await privateCall({action:'compare',password:password.value,file:await file.files[0].text()});password.value='';
      if(!window.confirm(pt('counts',{current:data.current,count:data.count})))return;
      var result=await privateCall({action:'restore',token:data.token});
      await loadPersonal('letters');refresh();personalInfo.textContent=pt('restored',{added:result.added});
    });
  }
  async function loadPersonal(selected){
    var view=await privateCall({action:'view'});
    // A phone may receive an old view after a grant was revoked or replaced.
    if(view.personalView){
      if(personalView && personalView!==view.personalView){verifyPersonalView(null);return;}
      personalView=view.personalView;
      try{await privateCall({action:'check'});}
      catch(e){if(personalView===view.personalView)verifyPersonalView(null);throw e;}
      personalPane.hidden=document.hidden;
    }
    personalView=view.personalView;
    personalPane.replaceChildren();personalDirty=false;
    if(view.locked){
      personalPane.appendChild(el('p',null,pt('locked')));
      personalButton(personalPane,pt('request'),async function(){
        var result=await privateCall({action:'requestDevice'});personalInfo.textContent=pt('code',{code:result.code});
      });
      return;
    }
    if(!selected)drawParentDraft(view);
    else personalButton(personalPane,pt('compose'),function(){return loadPersonal();},false,'compose');
    if(!selected && view.letters.length){
      personalButton(personalPane,pt('inbox',{count:view.letters.length}),function(){
        if(!personalDirty || window.confirm(pt('unsaved')))return loadPersonal('letters');
      },false,'inbox');
    }
    if(selected)view.letters.forEach(function(item){drawPersonalLetter(item,view,selected===item.letterId);});
    if(view.local && !selected){
      var devices=personalFold(personalPane,pt('devices'),false,'devices');
      devices.appendChild(el('p','meta',pt('deviceHint')));
      view.devices.forEach(function(device){
        var line=personalRow(devices);
        line.appendChild(el('strong',null,device.code));
        personalButton(line,pt(device.allowed?'revoke':'allow'),async function(){
          if(!window.confirm(pt(device.allowed?'revokeAsk':'allowAsk',{code:device.code})))return;
          await privateCall({action:'device',code:device.code,enabled:!device.allowed});
          if(!personalDirty){await loadPersonal();return;}
          device.allowed=!device.allowed;
          if(!device.allowed)line.remove();
          else line.lastChild.textContent=pt('revoke');
          personalInfo.textContent=pt('done');
        });
      });
      drawBackup();
    }
    if(!view.local)personalButton(personalPane,pt('disconnect'),async function(){
      if(!window.confirm(pt('disconnectAsk')))return;
      await privateCall({action:'disconnect'});personalDialog.close();
    });
    personalPane.appendChild(el('p','personal-screen-note',pt('screen',{bot:botName()})));
  }
  function openPersonal(selected){
    if(personalDialog.open)return;
    clearPersonal();
    var session=personalSession;
    personalDialog.showModal();
    loadPersonal(selected).catch(function(e){if(session===personalSession)personalInfo.textContent=e && e.userMessage || pt('changed');});
  }
  if(personalDialog){
    document.getElementById('personal-open').onclick=function(){openPersonal();};
    document.getElementById('personal-close').onclick=function(){if(!personalDirty || window.confirm(pt('unsaved')))personalDialog.close();};
    personalDialog.addEventListener('cancel',function(e){if(personalDirty && !window.confirm(pt('unsaved')))e.preventDefault();});
    personalDialog.addEventListener('close',function(){if(!personalDialog.open){clearPersonal();if(typeof focusDeskArrival==='function')focusDeskArrival();}});
    document.addEventListener('visibilitychange',function(){if(document.hidden && personalView)personalPane.hidden=true;});
    window.addEventListener('pagehide',function(){clearPersonal();if(personalDialog.open)personalDialog.close();});
  }
`;
