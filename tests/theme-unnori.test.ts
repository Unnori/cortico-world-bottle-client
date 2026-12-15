import { describe, expect, it } from 'vitest';
import { MAILBOX_PALETTES, THEME_CHOICES, cardAppearance, isThemePreference } from '../world/appearance.ts';
import { pageHtml } from '../world/page-view.ts';
import { pageStyles } from '../world/page-style.ts';
import { buildMailboxI18nBundle } from '../world/locales/index.ts';

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5]
    .map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map(c => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const la = luminance(a);
  const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

describe('Unnori Atelier personal theme', () => {
  it('registers unnori in theme choices, validation, and desktop card palettes with WCAG AA contrast', () => {
    expect(THEME_CHOICES).toContain('unnori');
    expect(isThemePreference({ theme: 'unnori', mode: 'system' })).toBe(true);
    expect(isThemePreference({ theme: 'unnori', mode: 'dark' })).toBe(true);

    const card = cardAppearance({ theme: 'unnori', mode: 'dark' });
    expect(card.palettes).toEqual(MAILBOX_PALETTES.unnori);

    for (const mode of ['light', 'dark'] as const) {
      const p = MAILBOX_PALETTES.unnori[mode];
      expect(contrast(p.ink, p.card)).toBeGreaterThanOrEqual(7);
      expect(contrast(p.ink, p.paper)).toBeGreaterThanOrEqual(7);
      expect(contrast(p.muted, p.card)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(p['accent-text'], p.card)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(p['on-accent'], p.seal)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(mode === 'light' ? '#ffffff' : '#0f262c', p.sea)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('renders featured theme option in both zh and en mailbox pages and initializes without flash', () => {
    const zhHtml = pageHtml({ available: true, preference: { theme: 'unnori', mode: 'light' } }, buildMailboxI18nBundle('zh'));
    const enHtml = pageHtml({ available: true, preference: { theme: 'unnori', mode: 'dark' } }, buildMailboxI18nBundle('en'));

    expect(zhHtml).toContain('id="theme-unnori"');
    expect(zhHtml).toContain('swatch-unnori');
    expect(zhHtml).toContain('云纪手账');
    expect(enHtml).toContain('Unnori Atelier');
    expect(zhHtml).toContain("'unnori','ocean','paper','epistle','host','custom'");
  });

  it('scopes upgraded Sakura Night Letters palette, oklab mixes, 5-tone folders, slip, personal studio, and star markers strictly under data-theme="unnori"', () => {
    expect(MAILBOX_PALETTES.unnori.light.paper).toBe('#fff8fb');
    expect(MAILBOX_PALETTES.unnori.light.accent).toBe('#ab376e');
    expect(MAILBOX_PALETTES.unnori.dark.paper).toBe('#1a1722');
    expect(MAILBOX_PALETTES.unnori.dark.accent).toBe('#f5a9cb');
    expect(pageStyles).toContain(':root[data-theme="unnori"]');
    expect(pageStyles).toContain(':root[data-theme="unnori"][data-appearance="dark"]');
    expect(pageStyles).toContain(':root[data-theme="unnori"] .folder[data-category="received"]');
    expect(pageStyles).toContain(':root[data-theme="unnori"] .folder[data-category="seed"]');
    expect(pageStyles).toContain(':root[data-theme="unnori"] .folder[data-category="reply"]');
    expect(pageStyles).toContain(':root[data-theme="unnori"] .folder[data-category="sent"]');
    expect(pageStyles).toContain(':root[data-theme="unnori"] .folder[data-category="stars"]');
    expect(pageStyles).toContain(':root[data-theme="unnori"] .paper-slip');
    expect(pageStyles).toContain(':root[data-theme="unnori"] .toolbar::before');
    expect(pageStyles).toContain(':root[data-theme="unnori"] #personal-dialog');
    expect(pageStyles).toContain(':root[data-theme="unnori"] .personal-studio');
    expect(pageStyles).toContain('color-mix(in oklab,');
    expect(pageStyles).toContain('--un-err-fill:');
    expect(pageStyles).toContain("content:'✦'");
  });
});
