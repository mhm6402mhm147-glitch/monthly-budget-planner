import { useEffect, useState } from 'react'

/**
 * One consistent popup list for every choice in Settings — language,
 * currency, colour scheme, font, bill-alert window, and the
 * new-profile kind / preset / currency.
 *
 * - On phones (<=640px) it is a bottom sheet above the footer, like
 *   the "More sections" menu from round 1; on desktop it is a
 *   centred modal. Same component, same behaviour everywhere.
 * - Long lists get a search box (154 currencies, 11 languages).
 * - The current choice has a checkmark; tapping outside the panel
 *   or pressing Escape closes it; every row is a 44px tap target.
 * - The search is internal and resets each time the popup opens,
 *   so a stale query can never hide the current choice.
 */
export interface PickerOption {
  value: string
  label: string
  /** Second line, e.g. a currency's full name or "Follows your phone". */
  sub?: string
  /** Two swatch colours, for colour-scheme rows. */
  swatches?: [string, string]
}

interface OptionPickerProps {
  open: boolean
  title: string
  options: PickerOption[]
  value: string
  onSelect: (value: string) => void
  onClose: () => void
  searchable?: boolean
  searchPlaceholder?: string
  emptyText?: string
}

export default function OptionPicker({
  open,
  title,
  options,
  value,
  onSelect,
  onClose,
  searchable = false,
  searchPlaceholder = '',
  emptyText = '',
}: OptionPickerProps) {
  const [query, setQuery] = useState('')

  // Reset the search whenever the popup opens.
  useEffect(() => {
    if (open) setQuery('')
  }, [open ])

  // Escape closes, like the "More sections" menu.
  useEffect(() => {
    if (!open) return
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  if (!open) return null

  const q = query.trim().toLowerCase()
  const shown = !q
    ? options
    : options.filter((o) =>
        o.label.toLowerCase().includes(q) ||
        (o.sub ?? '').toLowerCase().includes(q) ||
        o.value.toLowerCase().includes(q),
      )

  return (
    <>
      <button
        className="picker-backdrop"
        aria-label="Close"
        onClick={onClose}
      />
      <div className="picker-panel" role="dialog" aria-modal="true" aria-label={title}>
        <div className="picker-header">
          <h3>{title}</h3>
          <button onClick={onClose} aria-label="Close">
            ✕
          </button>
        </div>
        {searchable && (
          <input
            className="picker-search"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={searchPlaceholder}
            aria-label={searchPlaceholder}
          />
        )}
        <div className="picker-list" role="listbox" aria-label={title}>
          {shown.map((o) => (
            <button
              key={o.value}
              role="option"
              aria-selected={o.value === value}
              className={o.value === value ? 'picker-option selected' : 'picker-option'}
              onClick={() => {
                onSelect(o.value)
                onClose()
              }}
            >
              {o.swatches && (
                <span aria-hidden className="picker-swatches">
                  <span style={{ background: o.swatches[0] }} />
                  <span style={{ background: o.swatches[1] }} />
                </span>
              )}
              <span className="picker-label">
                {o.label}
                {o.sub && <span className="picker-sub">{o.sub}</span>}
              </span>
              {o.value === value && (
                <span aria-hidden className="picker-check">✓</span>
              )}
            </button>
          ))}
          {shown.length === 0 && emptyText && (
            <p className="muted picker-empty">{emptyText}</p>
          )}
        </div>
      </div>
    </>
  )
}
