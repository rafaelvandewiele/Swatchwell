import { useId, useState } from 'react'
import { SwatchSearch } from '../../components/SwatchSearch'
import { IMPORT_RETAILER_NAMES, retailerImportHelp, type ImportFeedback } from '@swatchwell/shared'

type Translate = (key: string) => string
const titles = { error: 'Import failed', warning: 'Imported with missing details', success: 'Product details imported', info: 'Link details only' } as const

export function ImportStatus({ notice, t, id }: { notice: ImportFeedback; t: Translate; id?: string }) {
  return <div id={id} className={`wardrobe-import-status wardrobe-import-status--${notice.tone}`} role={notice.tone === 'error' ? 'alert' : 'status'}>
    <span className="wardrobe-import-status-icon" aria-hidden="true">{notice.tone === 'success' ? '✓' : notice.tone === 'info' ? 'i' : '!'}</span>
    <div><strong>{t(titles[notice.tone])}</strong><p>{notice.message}</p>{notice.detail && <p className="wardrobe-import-status-detail">{notice.detail}</p>}</div>
  </div>
}

/** Mouse hover, keyboard focus and touch all reveal the same help. Escape dismisses it. */
export function ImportHelp({ label, text }: { label: string; text: string }) {
  const id = useId()
  const [hovered, setHovered] = useState(false)
  const [focused, setFocused] = useState(false)
  const [pinned, setPinned] = useState(false)
  const open = hovered || focused || pinned
  function dismiss() { setHovered(false); setFocused(false); setPinned(false) }
  return <span className="wardrobe-import-help" data-open={open}
    onPointerEnter={event => { if (event.pointerType === 'mouse') setHovered(true) }}
    onPointerLeave={() => setHovered(false)}>
    <button type="button" className="wardrobe-import-help-button" aria-label={label} aria-describedby={id} aria-expanded={open}
      onFocus={event => { if (event.currentTarget.matches(':focus-visible')) setFocused(true) }}
      onBlur={dismiss} onClick={() => setPinned(value => !value)}
      onKeyDown={event => { if (event.key === 'Escape' && open) { event.stopPropagation(); dismiss() } }}>?</button>
    <span id={id} role="tooltip" className="wardrobe-import-tooltip" hidden={!open}>{text}</span>
  </span>
}

const initialCount = 12

export function RetailerDirectory({ t }: { t: Translate }) {
  const [query, setQuery] = useState('')
  const [showAll, setShowAll] = useState(false)
  const shops = IMPORT_RETAILER_NAMES.filter(name => name.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()))
  const visible = showAll ? shops : shops.slice(0, initialCount)
  return <details className="wardrobe-retailer-details">
    <summary>{t('Recognised shops')} ({IMPORT_RETAILER_NAMES.length})</summary>
    <p className="wardrobe-field-hint">{t('Shop notes are based on previous checks, not real-time availability. An import can vary by product.')}</p>
    <SwatchSearch className="wardrobe-shop-search" label={t('Find a shop')} placeholder={t('Find a shop')} value={query}
      clearLabel={t('Clear search')} onValueChange={value => { setQuery(value); setShowAll(false) }} />
    <div className="wardrobe-retailer-list">
      {visible.map(name => <div key={name} className="wardrobe-shop-row"><span>{name}</span><ImportHelp label={name + ': ' + t('Import information')} text={t(retailerImportHelp(name))} /></div>)}
    </div>
    {!shops.length && <p className="wardrobe-field-hint" role="status">{t('No matching shops.')}</p>}
    {shops.length > initialCount && <button type="button" className="wardrobe-import-secondary" onClick={() => setShowAll(value => !value)}>{t(showAll ? 'Show fewer shops' : 'Show all shops')}{!showAll && ' (' + shops.length + ')'}</button>}
  </details>
}
