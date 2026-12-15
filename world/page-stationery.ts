/** One sheet per letter. Text is rendered verbatim; interface labels stay outside the paper. */
export const stationeryScript = String.raw`
  function stationeryImage(drawing, failed) {
    var img = new Image();
    img.setAttribute('alt', '');
    img.setAttribute('aria-hidden', 'true');
    img.draggable = false;
    img.addEventListener('error', failed, { once: true });
    if (drawing.doodle) {
      img.src = '/doodle/' + encodeURIComponent(drawing.doodle) + (drawing.color ? '/' + drawing.color.slice(1) : '');
    } else if (drawing.customSvg) {
      var url = URL.createObjectURL(new Blob([drawing.customSvg], { type: 'image/svg+xml' }));
      img.addEventListener('load', function() { URL.revokeObjectURL(url); }, { once: true });
      img.addEventListener('error', function() { URL.revokeObjectURL(url); }, { once: true });
      img.src = url;
    }
    return img;
  }

  function applyStationery(sheet, stationery) {
    if (!stationery) return;
    if (stationery.paper) sheet.classList.add('paper-' + stationery.paper);
    if (stationery.v === 2) {
      sheet.classList.add('layout-sheet');
      if (stationery.paperColor) {
        sheet.style.setProperty('--letter-stock', stationery.paperColor);
        var channels = stationery.paperColor.slice(1).match(/../g).map(function(c) {
          var n = parseInt(c, 16) / 255;
          return n <= .04045 ? n / 12.92 : Math.pow((n + .055) / 1.055, 2.4);
        });
        var ink = .2126 * channels[0] + .7152 * channels[1] + .0722 * channels[2] > .179 ? '#000000' : '#ffffff';
        sheet.style.setProperty('--ink', ink);
        sheet.style.setProperty('--muted', ink);
      }
      var layers = {};
      (stationery.decorations || []).forEach(function(drawing) {
        var name = drawing.layer === 'front' ? 'front' : 'behind';
        if (!layers[name]) {
          layers[name] = el('div', 'letter-decor letter-decor-' + name);
          layers[name].setAttribute('aria-hidden', 'true');
          sheet.appendChild(layers[name]);
        }
        var stamp = el('div', 'letter-stamp');
        stamp.style.left = drawing.x + '%';
        stamp.style.top = drawing.y + '%';
        stamp.style.width = drawing.width + '%';
        stamp.style.opacity = drawing.opacity;
        stamp.style.zIndex = drawing.z;
        stamp.style.transform = 'translate(-50%, -50%) rotate(' + drawing.rotation + 'deg) scale(' + (drawing.flipX ? -1 : 1) + ',' + (drawing.flipY ? -1 : 1) + ')';
        stamp.appendChild(stationeryImage(drawing, function() { stamp.remove(); }));
        layers[name].appendChild(stamp);
      });
      return;
    }
    if (stationery.doodle || stationery.customSvg) {
      var decor = document.createElement('div');
      decor.className = 'letter-decor';
      decor.setAttribute('aria-hidden', 'true');
      var img = stationeryImage(stationery, function() { decor.remove(); });
      img.className = 'letter-doodle';
      decor.appendChild(img);
      sheet.appendChild(decor);
    }
  }

  function letterSheet(options) {
    var sheet = el('article', 'letter-sheet' + (options.own ? ' own-sheet' : ''));
    var sheetLabel = typeof tr === 'function'
      ? (options.own ? tr('stationery.sheetOwnAria', '{bot}写下的信', { bot: botName() }) : tr('stationery.sheetBodyAria', '信笺正文'))
      : (options.own ? botName() + '写下的信' : '信笺正文');
    sheet.setAttribute('aria-label', options.topic || sheetLabel);
    var mark = el('div', 'letter-watermark');
    mark.setAttribute('aria-hidden', 'true');
    mark.appendChild(icon('waves'));
    sheet.appendChild(mark);
    var copy = el('div', 'letter-copy');
    if (options.topic) copy.appendChild(fontNode(el(options.heading || 'h3', 'mail-topic letter-title' + (options.heading === 'h2' ? ' title' : ''), options.topic), options.fontId, options.own));
    copy.appendChild(fontLetter(options.body, options.fontId, false, options.own));
    if (options.signature) copy.appendChild(fontNode(el('div', 'letter-signature', '—— ' + options.signature), options.fontId, options.own));
    sheet.appendChild(copy);
    applyStationery(sheet, options.stationery);
    return sheet;
  }
`;

export const stationeryStyles = `
  /* The mailbox holds paper; status and controls never become part of the letter. */
  #bottle-mailbox .mail-body { padding:16px clamp(12px,2vw,24px) 24px; background:transparent; }
  #bottle-mailbox .mail-body > .head { max-width:780px; padding:0 0 4px; margin:0 auto; gap:14px; flex-wrap:wrap; font-size:11px; }
  .letter-sheet { --letter-stock:var(--card); position:relative; isolation:isolate; min-width:0; max-width:780px; margin:18px auto 24px; padding:46px clamp(22px,4vw,44px) 32px; border:1px solid color-mix(in srgb,var(--edge) 48%,var(--card)); border-radius:2px 12px 3px 3px; color:var(--ink); background:repeating-linear-gradient(0deg,transparent 0 3px,color-mix(in srgb,var(--ink) 1.3%,transparent) 3px 4px),var(--letter-stock); box-shadow:0 2px 3px color-mix(in srgb,var(--backdrop) 10%,transparent),0 8px 20px color-mix(in srgb,var(--backdrop) 8%,transparent); }
  .letter-sheet::before { content:''; position:absolute; z-index:-1; inset:0; pointer-events:none; background:linear-gradient(90deg,transparent 49.7%,color-mix(in srgb,var(--ink) 2.5%,transparent) 50%,transparent 50.5%); }
  .letter-sheet::after { content:''; position:absolute; top:-1px; right:-1px; width:23px; height:23px; border-radius:0 10px 0 5px; background:linear-gradient(225deg,var(--panel) 47%,var(--edge) 49%,var(--letter-stock) 54%); opacity:.65; pointer-events:none; }
  .letter-sheet.own-sheet { --letter-stock:color-mix(in srgb,var(--card) 96%,var(--accent)); }
  /* 纸张纹理：方格、横线、空白 */
  .letter-sheet.paper-grid { background:repeating-linear-gradient(0deg,transparent 0 23px,color-mix(in srgb,var(--ink) 5%,transparent) 23px 24px),repeating-linear-gradient(90deg,transparent 0 23px,color-mix(in srgb,var(--ink) 5%,transparent) 23px 24px),var(--letter-stock); }
  .letter-sheet.paper-line { background:repeating-linear-gradient(0deg,transparent 0 calc(var(--letter-size,26px) * 1.95 - 1px),color-mix(in srgb,var(--ink) 8%,transparent) calc(var(--letter-size,26px) * 1.95 - 1px) calc(var(--letter-size,26px) * 1.95)),var(--letter-stock); }
  .letter-sheet.paper-plain { background:var(--letter-stock); }
  /* 手账装饰图案 */
  .letter-decor { position:absolute; inset:0; pointer-events:none; overflow:hidden; border-radius:inherit; }
  .letter-doodle { position:absolute; bottom:12px; right:12px; width:clamp(60px,15%,120px); height:auto; opacity:.45; object-fit:contain; display:block; }
  .letter-sheet.own-sheet .letter-doodle { opacity:.35; }
  .layout-sheet > .letter-decor-behind { z-index:0; }
  .layout-sheet > :is(.letter-copy,.letter-watermark) { position:relative; z-index:1; }
  .layout-sheet > .letter-decor-front { z-index:2; opacity:.35; }
  .layout-sheet::after { z-index:3; }
  .letter-stamp { position:absolute; aspect-ratio:1; transform-origin:center; }
  .letter-stamp > img { display:block; width:100%; height:100%; object-fit:contain; }
  .letter-watermark { display:flex; justify-content:center; margin:-28px 0 22px; color:color-mix(in srgb,var(--accent-text,var(--accent)) 50%,var(--muted)); }
  .letter-watermark .icon { width:34px; height:18px; stroke-width:1; }
  .letter-copy { max-width:620px; min-width:0; margin:0 auto; }
  #bottle-mailbox .letter-sheet .letter-title { margin:0 0 28px; padding:0; border:0; font:500 calc(var(--letter-size,26px) * 1.16)/1.55 var(--serif); color:var(--ink); text-align:center; letter-spacing:.04em; white-space:pre-wrap; overflow-wrap:anywhere; text-wrap:pretty; }
  #bottle-mailbox .letter-sheet .letter { max-width:none; margin:0; padding:0; font-size:var(--letter-size,26px); line-height:1.95; letter-spacing:.025em; white-space:pre-wrap; overflow-wrap:anywhere; text-align:start; }
  #bottle-mailbox .letter-sheet .letter-signature { margin:28px 0 0; font-size:var(--letter-size,26px); line-height:1.8; text-align:end; letter-spacing:.02em; }
  #bottle-mailbox .letter-sheet .latin-script { font-family:Georgia,"Palatino Linotype","Book Antiqua","Times New Roman",serif; letter-spacing:.01em; line-height:1.75; }
  .seed-translation-bar { max-width:780px; margin:12px auto -6px; display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:8px 12px; }
  .seed-translation-pills { display:inline-flex; padding:2px; gap:2px; border:1px solid var(--line); border-radius:999px; background:var(--soft); }
  .seed-translation-pills button { border:0; background:transparent; color:var(--muted); border-radius:999px; padding:4px 12px; font-size:11px; line-height:1.5; cursor:pointer; }
  .seed-translation-pills button[aria-pressed="true"] { background:var(--accent); color:var(--on-accent); font-weight:500; }
  .seed-translation-note { font-size:11px; color:var(--muted); }
  #bottle-mailbox .reply-quote { max-width:780px; margin:26px auto 0; padding:0; border:0; border-radius:0; background:transparent; }
  .reply-quote-label { display:flex; align-items:center; justify-content:flex-start; gap:12px; font-size:12px; color:var(--muted); }
  .reply-quote-label::before,.reply-quote-label::after { content:''; flex:1; max-width:64px; border-top:1px solid var(--line); }
  .reply-quote-label::before { display:none; }
  .reply-quote-label::after { max-width:none; }
  .reply-quote > .letter-sheet { margin-top:14px; }
  #bottle-mailbox .mail-foot { max-width:780px; margin:20px auto 0; padding-top:14px; justify-content:flex-start; gap:10px 16px; }
  .mail-foot > .link { margin-left:auto; }
  #bottle-mailbox .original { margin:16px 0; padding:12px 0 0; background:transparent; border:0; border-top:1px solid var(--line); }
  .original > summary { color:var(--muted); font-size:12px; }
  .original > .letter-sheet { margin-top:16px; }
  .card > .letter-sheet { margin-top:18px; }
  .letter-sheet,.letter-watermark,.reply-quote-label { transition:background-color var(--motion) var(--ease),border-color var(--motion) var(--ease),color var(--motion) var(--ease),box-shadow var(--motion) var(--ease); }
  @media(max-width:560px) {
    #bottle-mailbox .mail-body { padding-left:10px; padding-right:10px; }
    #bottle-mailbox .mail-body > .head,#bottle-mailbox .mail-foot { margin-left:0; margin-right:0; }
    .letter-sheet { margin-top:16px; margin-bottom:22px; padding:42px 18px 28px; }
    .letter-watermark { margin-top:-20px; margin-bottom:18px; }
    #bottle-mailbox .letter-sheet .letter-title { margin-bottom:24px; letter-spacing:.03em; }
    #bottle-mailbox .letter-sheet .letter { line-height:1.85; letter-spacing:0; }
    #bottle-mailbox .letter-sheet .letter-signature { margin-top:24px; }
    #bottle-mailbox .card:has(> .letter-sheet) { padding-left:12px; padding-right:12px; }
    .card > :is(.eyebrow,.meta,.actions,.hints,.hint) { margin-left:7px; margin-right:7px; }
  }
`;
