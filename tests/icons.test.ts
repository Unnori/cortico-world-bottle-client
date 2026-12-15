import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { NORI_ICONS, NORI_MINI_MAX_PX } from '../world/icons-data.ts';
import { getIconPaths, renderIconSymbol, renderInlineSvg } from '../world/icons.ts';
import { pageHtml } from '../world/page-view.ts';
import { pageStyles } from '../world/page-style.ts';
import { readerHtml, readerStyles } from '../world/page-reader.ts';

const ROOT = resolve(import.meta.dirname, '..');

describe('unified local Unnori dual-size hand-drawn icon kit', () => {
  it('ships LicenseRef-Unnori-Icons-1.0 license file and dual-size (std + mini) SVGs for every bundled Nori icon with zero Phosphor/custom leftovers', () => {
    const licensePath = resolve(ROOT, 'assets/icons/nori/LICENSE.txt');
    expect(existsSync(licensePath)).toBe(true);
    const licenseText = readFileSync(licensePath, 'utf8');
    expect(licenseText).toContain('LicenseRef-Unnori-Icons-1.0');
    expect(licenseText).toContain('Sakura Night Letters Icon License 1.0');
    expect(licenseText).not.toContain('CC BY-NC-SA 4.0');
    expect(readFileSync(resolve(ROOT, 'world/icons-data.ts'), 'utf8')).toContain('LicenseRef-Unnori-Icons-1.0');
    expect(existsSync(resolve(ROOT, 'assets/icons/phosphor'))).toBe(false);
    expect(existsSync(resolve(ROOT, 'assets/icons/custom'))).toBe(false);
    expect(NORI_MINI_MAX_PX).toBe(18);

    const ids = Object.keys(NORI_ICONS) as Array<keyof typeof NORI_ICONS>;
    expect(ids.length).toBe(31);
    for (const id of ids) {
      expect(existsSync(resolve(ROOT, 'assets/icons/nori', `${id}.svg`))).toBe(true);
      expect(existsSync(resolve(ROOT, 'assets/icons/nori', `${id}-mini.svg`))).toBe(true);
      const stdPaths = getIconPaths(id, 'std');
      const miniPaths = getIconPaths(id, 'mini');
      expect(stdPaths.length).toBeGreaterThanOrEqual(2);
      expect(miniPaths.length).toBeGreaterThanOrEqual(2);
      expect(getIconPaths(id, 24)).toBe(stdPaths);
      expect(getIconPaths(id, 16)).toBe(miniPaths);
    }

    // Optical auto-switching from width/height attributes
    const smallQuill = renderInlineSvg('nori-quill', '', 'width="16" height="16"');
    const largeQuill = renderInlineSvg('nori-quill', '', 'width="24" height="24"');
    expect(smallQuill).toContain(getIconPaths('nori-quill', 'mini')[0][0]);
    expect(largeQuill).toContain(getIconPaths('nori-quill', 'std')[0][0]);
  });

  it('renders 100% Nori 256x256 fill-based icons in mailbox HTML and eliminates raw control glyphs', () => {
    const html = pageHtml();
    for (const [symbolId, iconId, variant] of [
      ['i-waves', 'nori-waves', 'std'],
      ['i-mail', 'nori-letter', 'std'],
      ['i-pen', 'nori-quill', 'std'],
      ['i-pen-mini', 'nori-quill', 'mini'],
      ['i-bottle', 'nori-memory-jar', 'std'],
      ['i-post', 'nori-lighthouse', 'std'],
      ['i-feedback', 'nori-heart-chat', 'mini'],
      ['i-reply', 'nori-reply', 'std'],
      ['i-send', 'nori-paper-plane', 'std'],
      ['i-guide', 'nori-open-book', 'mini'],
      ['i-wall', 'nori-ribbon-diary', 'mini'],
      ['i-tip', 'nori-coffee', 'mini'],
      ['i-qr', 'nori-qr', 'mini'],
      ['i-chevron', 'nori-caret-right', 'mini'],
      ['i-archive', 'nori-archive', 'mini'],
    ] as const) {
      expect(html).toContain(renderIconSymbol(symbolId, iconId, variant));
    }

    // All 5 theme buttons use Nori mini SVG check (no plain text ✓).
    const hostMatch = html.match(/<button id="theme-host"[\s\S]*?<\/button>/);
    expect(hostMatch).not.toBeNull();
    expect(hostMatch![0]).not.toContain('>✓<');
    expect(hostMatch![0]).toContain(renderInlineSvg('nori-check', '', '', 'mini'));

    // Previously existing controls + newly covered slots all use unified 256x256 Nori SVGs.
    expect(html).toContain(renderInlineSvg('nori-unfold', 'theme-chevron', 'width="16" height="16"'));
    expect(html).toContain(renderInlineSvg('nori-calendar', 'archive-date-icon', '', 'mini'));
    expect(html).toContain(renderInlineSvg('nori-moon-frame', 'icon', '', 'std'));
    expect(html).toContain(renderInlineSvg('nori-ink-cross', '', '', 'mini'));
    expect(html).toContain(renderInlineSvg('nori-sprout-plus', 'asset-plus-icon', 'width="16" height="16"'));
    expect(html).toContain(renderInlineSvg('nori-sprout-plus', 'custom-fold-icon', 'width="14" height="14"'));
    expect(html).toContain(renderInlineSvg('nori-external', 'shortcut-arrow', 'width="13" height="13"'));
    expect(html).toContain(renderInlineSvg('nori-external', 'external-icon', 'width="13" height="13"'));
    expect(html).toContain(renderInlineSvg('nori-star-clock', 'summary-icon', 'width="15" height="15"'));
    expect(html).toContain(renderInlineSvg('nori-echo', 'summary-icon', 'width="15" height="15"'));
    expect(html).toContain(renderInlineSvg('nori-backup', 'summary-icon', 'width="15" height="15"'));
    expect(html).toContain(renderInlineSvg('nori-palette', 'summary-icon', 'width="15" height="15"'));
    expect(readerHtml).toContain(renderInlineSvg('nori-caret-right', 'reader-arrow', '', 'mini'));

    // No raw text glyphs left in asset uploads, external arrows, or mail chevrons.
    expect(html).not.toContain('>＋<');
    expect(html).not.toContain('>↗<');
    expect(html).not.toContain("el('span', 'mail-chevron', '›')");
    expect(html).not.toContain("el('button','personal-chip-del','×')");
  });

  it('keeps fill-based currentColor icon CSS, optical alignment, and tabular-nums on dynamic counters', () => {
    expect(pageStyles).toContain('.icon { width:24px; height:24px; flex:none; fill:currentColor; stroke:none; }');
    expect(pageStyles).toContain('.summary-icon { width:15px; height:15px; flex:none; fill:currentColor; stroke:none;');
    expect(pageStyles).toContain('.archive-date-icon { width:16px; height:16px; flex:none; fill:currentColor; stroke:none; color:var(--muted); }');
    expect(readerStyles).toContain('.reader-arrow { display:none; width:18px; height:18px; fill:currentColor; stroke:none; }');
    expect(pageStyles).toContain('.chip { font-size:11px; font-variant-numeric:tabular-nums;');
    expect(pageStyles).toContain('.chip b { font:600 14.5px/1 var(--sans); font-variant-numeric:tabular-nums;');
    expect(pageStyles).toContain('.folder b { margin-left:auto; font:500 12px var(--sans); font-variant-numeric:tabular-nums;');
  });

  it('keeps host panel style.css aligned on semantic danger token and dark fallback tokens', () => {
    const css = readFileSync(resolve(ROOT, 'webui/style.css'), 'utf8');
    expect(css).toContain('var(--danger, #e5484d)');
    expect(css).not.toContain('#fffefa');
    expect(css).not.toContain('#25334f');
    expect(css).not.toContain('#d9e1ed');
  });
});
