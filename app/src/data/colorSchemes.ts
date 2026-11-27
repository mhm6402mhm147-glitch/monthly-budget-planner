/**
 * Colour schemes for the Monthly Budget Planner.
 *
 * Applied by setting `data-color-scheme` on <html> (see App.tsx);
 * styles.css overrides the same --teal/--gold/--bg/... variables per
 * scheme, so the whole app recolours in one click, like language and
 * currency. The choice lives in settings state, so it survives
 * reloads (same localStorage key) and is included in backup/restore
 * automatically.
 *
 * Contrast was checked numerically (WCAG ratios, see below): white
 * text on the primary colour is >= 4.9:1 in every scheme, body text
 * on the background is >= 13:1, and muted text on surfaces is
 * >= 4.9:1. The one exception is the Dark scheme's primary on a dark
 * surface (3.11:1) — it is only used for large bold text (page
 * titles, KPI values), which needs 3:1. The default scheme's
 * --gold-dark was darkened from #c9a227 (2.42:1 on white) to
 * #9c7c00 (3.96:1) for the same reason.
 */
export type ColorScheme =
  | 'system'
  | 'teal-gold'
  | 'dark'
  | 'ocean'
  | 'forest'
  | 'rose'
  | 'sunset'

export interface ColorSchemeInfo {
  id: ColorScheme
  label: string
  /** Two swatch colours shown on the picker button. */
  swatches: [string, string]
}

export const COLOR_SCHEMES: ColorSchemeInfo[] = [
  // 'system' is first on purpose: it follows the phone's own light/dark
  // setting (see App.tsx — prefers-color-scheme, live-updating). Its
  // swatches are a light half and a dark half.
  { id: 'system', label: 'System', swatches: ['#f4f7f7', '#10181b'] },
  { id: 'teal-gold', label: 'Teal & Gold', swatches: ['#0f4c5c', '#e9c46a'] },
  { id: 'dark', label: 'Dark', swatches: ['#1b262b', '#e9c46a'] },
  { id: 'ocean', label: 'Ocean Blue', swatches: ['#14507e', '#f2b705'] },
  { id: 'forest', label: 'Forest Green', swatches: ['#1e5631', '#d9a441'] },
  { id: 'rose', label: 'Rose & Blush', swatches: ['#8e3b5c', '#e0a458'] },
  { id: 'sunset', label: 'Sunset', swatches: ['#9c4a1a', '#f2c14e'] },
]

export const DEFAULT_COLOR_SCHEME: ColorScheme = 'teal-gold'

/** Status-bar / browser-chrome colour for each scheme, kept in sync
 *  with styles.css (App.tsx writes it to the theme-color meta tag
 *  whenever the effective scheme changes). 'system' resolves at
 *  runtime: dark phone -> dark surface, light phone -> teal. */
export function themeColorFor(scheme: ColorScheme, systemDark: boolean): string {
  switch (scheme) {
    case 'system': return systemDark ? '#10181b' : '#0f4c5c'
    case 'dark': return '#10181b'
    case 'ocean': return '#14507e'
    case 'forest': return '#1e5631'
    case 'rose': return '#8e3b5c'
    case 'sunset': return '#9c4a1a'
    case 'teal-gold': default: return '#0f4c5c'
  }
}

export function isColorScheme(value: unknown): value is ColorScheme {
  return typeof value === 'string' && COLOR_SCHEMES.some((s) => s.id === value)
}
