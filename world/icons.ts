import {
  NORI_ICONS,
  NORI_MINI_MAX_PX,
  type DualIconPaths,
  type IconPath,
  type NoriIconId,
} from './icons-data.ts';

export type BottleIconId = NoriIconId;
export type IconVariant = 'auto' | 'std' | 'mini';
export { NORI_MINI_MAX_PX };
export type { DualIconPaths, IconPath, NoriIconId };

function resolveVariant(sizeOrVariant: number | IconVariant = 'std', extraAttrs = ''): 'std' | 'mini' {
  if (sizeOrVariant === 'mini' || sizeOrVariant === 'std') return sizeOrVariant;
  if (typeof sizeOrVariant === 'number') return sizeOrVariant <= NORI_MINI_MAX_PX ? 'mini' : 'std';
  const match = /\b(?:width|height)="(\d+(?:\.\d+)?)"/.exec(extraAttrs);
  if (match && Number(match[1]) <= NORI_MINI_MAX_PX) return 'mini';
  return 'std';
}

export function getIconPaths(id: BottleIconId, sizeOrVariant: number | IconVariant = 'std'): readonly IconPath[] {
  const entry = NORI_ICONS[id];
  return resolveVariant(sizeOrVariant) === 'mini' ? entry.mini : entry.std;
}

export function renderIconPaths(id: BottleIconId, sizeOrVariant: number | IconVariant = 'std'): string {
  return getIconPaths(id, sizeOrVariant)
    .map(([d, opacity]) => (opacity ? `<path d="${d}" opacity="${opacity}"/>` : `<path d="${d}"/>`))
    .join('');
}

export function renderIconSymbol(
  symbolId: string,
  iconId: BottleIconId,
  sizeOrVariant: number | IconVariant = 'std',
): string {
  return `<symbol id="${symbolId}" viewBox="0 0 256 256">${renderIconPaths(iconId, sizeOrVariant)}</symbol>`;
}

export function renderInlineSvg(
  iconId: BottleIconId,
  className = '',
  extraAttrs = '',
  sizeOrVariant: number | IconVariant = 'auto',
): string {
  const cls = className ? ` class="${className}"` : '';
  const extra = extraAttrs ? ` ${extraAttrs}` : '';
  const variant = resolveVariant(sizeOrVariant, extraAttrs);
  return `<svg${cls} viewBox="0 0 256 256" fill="currentColor" aria-hidden="true" focusable="false"${extra}>${renderIconPaths(iconId, variant)}</svg>`;
}
