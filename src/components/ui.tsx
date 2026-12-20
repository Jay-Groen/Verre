import { useEffect, useState, type ReactNode } from 'react'
import type { Currency, Place } from '../types'
import { currencySymbol } from '../lib/currency'
import { canNavigate, navUrl, type NavTarget } from '../lib/nav'
import { parseHours } from '../lib/hours'

export function Modal({
  title,
  onClose,
  children,
  footer,
}: {
  title: string
  onClose: () => void
  children: ReactNode
  footer?: ReactNode
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal" role="dialog" aria-modal="true" aria-label={title}>
        <header className="modal-head">
          <h2>{title}</h2>
          <button className="icon-btn" onClick={onClose} aria-label="Sluiten">
            ✕
          </button>
        </header>
        <div className="modal-body">{children}</div>
        {footer && <footer className="modal-foot">{footer}</footer>}
      </div>
    </div>
  )
}

export function Field({ label, children, wide }: { label: string; children: ReactNode; wide?: boolean }) {
  return (
    <label className={'field' + (wide ? ' wide' : '')}>
      <span>{label}</span>
      {children}
    </label>
  )
}

export function MoneyInput({
  amount,
  currency,
  currencies,
  onChange,
}: {
  amount?: number
  currency: Currency
  /** Valuta om uit te kiezen (lokaal en thuis). */
  currencies: Currency[]
  onChange: (amount: number | undefined, currency: Currency) => void
}) {
  const options = currencies.includes(currency) ? currencies : [currency, ...currencies]
  return (
    <div className="money-input">
      <input
        type="number"
        min={0}
        inputMode="decimal"
        value={amount ?? ''}
        placeholder="0"
        onChange={(e) => onChange(e.target.value === '' ? undefined : Number(e.target.value), currency)}
      />
      {options.length > 1 ? (
        <select value={currency} onChange={(e) => onChange(amount, e.target.value)} aria-label="Valuta">
          {options.map((c) => (
            <option key={c} value={c}>
              {currencySymbol(c)}
            </option>
          ))}
        </select>
      ) : (
        <span className="money-unit">{currencySymbol(currency)}</span>
      )}
    </div>
  )
}

interface GeoResult {
  display_name: string
  lat: string
  lon: string
  extratags?: { opening_hours?: string }
}

/** Plaatsnaam + zoeken via OpenStreetMap (Nominatim) zodat het op de kaart komt. */
export function PlaceInput({
  value,
  onChange,
  context,
  placeholder = 'Bijv. Sagrada Família',
}: {
  value?: Place
  onChange: (p: Place | undefined) => void
  context?: string
  placeholder?: string
}) {
  const [results, setResults] = useState<GeoResult[] | null>(null)
  const [busy, setBusy] = useState(false)
  const name = value?.name ?? ''

  const search = async () => {
    if (!name.trim()) return
    setBusy(true)
    try {
      const q = [name, context].filter(Boolean).join(', ')
      const res = await fetch(
        'https://nominatim.openstreetmap.org/search?format=json&limit=5&extratags=1&accept-language=nl&q=' +
          encodeURIComponent(q),
      )
      let data = (await res.json()) as GeoResult[]
      if (data.length === 0 && context) {
        const res2 = await fetch(
          'https://nominatim.openstreetmap.org/search?format=json&limit=5&extratags=1&accept-language=nl&q=' +
            encodeURIComponent(name),
        )
        data = (await res2.json()) as GeoResult[]
      }
      setResults(data)
    } catch {
      setResults([])
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="place-input">
      <div className="row">
        <input
          value={name}
          placeholder={placeholder}
          onChange={(e) =>
            onChange(e.target.value ? { name: e.target.value, hours: value?.hours } : undefined)
          }
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              search()
            }
          }}
        />
        <button type="button" className="btn ghost" onClick={search} disabled={busy || !name.trim()}>
          {busy ? 'Zoeken…' : 'Zoek op kaart'}
        </button>
      </div>
      {value?.lat !== undefined && (
        <small className="ok">
          📍 Op de kaart ({value.lat.toFixed(4)}, {value.lng?.toFixed(4)}){' '}
          <button type="button" className="link" onClick={() => onChange({ name, hours: value?.hours })}>
            wissen
          </button>
        </small>
      )}
      {results && (
        <ul className="geo-results">
          {results.length === 0 && <li className="muted">Niets gevonden, probeer een andere naam.</li>}
          {results.map((r) => (
            <li key={r.lat + r.lon}>
              <button
                type="button"
                onClick={() => {
                  onChange({ name, lat: Number(r.lat), lng: Number(r.lon), hours: r.extratags?.opening_hours ?? value?.hours })
                  setResults(null)
                }}
              >
                {r.display_name}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

/** 'Verre' met het lintje, als echte tekst zodat het meekleurt met het thema. */
export const PencilIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d="M4 20l1-4.5L16 4.5a2 2 0 0 1 2.8 0l.7.7a2 2 0 0 1 0 2.8L8.5 19 4 20ZM14 6.5l3.5 3.5" />
  </svg>
)

export const PhotoIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <rect x="3" y="5" width="18" height="14" rx="2.5" />
    <circle cx="8.5" cy="10" r="1.6" />
    <path d="M4 17l5-4.5 3.5 3 3.5-4 4.5 4.5" />
  </svg>
)

export const TrashIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5" />
  </svg>
)

export function Wordmark() {
  return (
    <span className="wordmark" aria-label="Verre">
      Verre
      <span className="ribbon" aria-hidden />
    </span>
  )
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="empty">
      <h3>{title}</h3>
      {children}
    </div>
  )
}

/** Opent de kaarten-app met een route naar de plek. */
export function NavLink({ to, label = 'Route', className = 'nav-link' }: { to?: NavTarget; label?: string; className?: string }) {
  if (!canNavigate(to)) return null
  return (
    <a className={className} href={navUrl(to!)} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()}>
      🧭 {label}
    </a>
  )
}

/** Openingstijden bij een plek, met directe controle of we ze begrijpen. */
export function HoursInput({ place, fallbackName, onChange }: { place?: Place; fallbackName: string; onChange: (p: Place) => void }) {
  const text = place?.hours ?? ''
  const ok = parseHours(text)
  return (
    <>
      <input
        value={text}
        placeholder="Bijv. ma-vr 09:00-17:00; za 10:00-16:00; zo gesloten"
        onChange={(e) => onChange({ ...(place ?? { name: fallbackName }), hours: e.target.value || undefined })}
      />
      {text && (
        <small className={ok ? 'ok' : 'muted'}>
          {ok ? '✓ Begrepen: je krijgt een seintje als het dicht is.' : 'Niet helemaal begrepen; dit wordt alleen als notitie bewaard.'}
        </small>
      )}
    </>
  )
}
