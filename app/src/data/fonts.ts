/**
 * App font choices for the Monthly Budget Planner.
 *
 * 'system' (the default) uses the phone's own font — the system-ui
 * stack in styles.css — so the app reads like the rest of the
 * device and follows the phone's font settings as far as the
 * WebView allows. 'noto-sans' keeps the bundled offline Noto Sans
 * (needed for Arabic / Devanagari / CJK when the device has no
 * suitable font). The choice lives in settings state, so it
 * survives reloads (same localStorage key) and is included in
 * backup/restore automatically, like the colour scheme.
 */
export type FontChoice = 'system' | 'noto-sans'

export const FONT_CHOICES: FontChoice[] = ['system', 'noto-sans']

export const DEFAULT_FONT: FontChoice = 'system'

export function isFont(value: unknown): value is FontChoice {
  return value === 'system' || value === 'noto-sans'
}

/** Label for a font choice; 'System' is translated in Settings via
 *  t(lang, 'system'), Noto Sans is a proper name. */
export function fontLabel(font: FontChoice): string {
  return font === 'system' ? 'System' : 'Noto Sans'
}
