import { useEffect, useRef, useState } from 'react'
import type { Cover, Trip } from '../types'
import { prepareCover, removeCover, saveCover, useCover } from '../lib/cover'
import { daysBetween, fmtDay, todayIso } from '../lib/dates'
import { sortStops } from '../lib/plan'
import { Modal, PencilIcon, PhotoIcon } from './ui'
import { RenameTrip } from './RenameTrip'

/** Omslagfoto die het vak vult. Zolang hij laadt (of als dat mislukt) zie je de kleur eronder. */
export function CoverPhoto({ cover }: { cover: Cover }) {
  const img = useCover(cover)
  return img ? <img className="cover-img" src={img.url} alt="" style={{ objectPosition: `50% ${cover.y}%` }} /> : null
}

/** Kop van een reis met foto: naam, datums en route, met een zachte kleurwaas achter de pagina. */
export function TripHero({ trip, cover }: { trip: Trip; cover: Cover }) {
  const img = useCover(cover)
  const [editing, setEditing] = useState(false)
  const [renaming, setRenaming] = useState(false)
  const title = useRef<HTMLHeadingElement>(null)
  // De naam in de balk is dubbel zolang de grote titel in beeld is.
  useEffect(() => {
    const root = document.documentElement
    const io = new IntersectionObserver(([e]) => root.toggleAttribute('data-hero', e.isIntersecting), { rootMargin: '-60px 0px 0px' })
    io.observe(title.current!)
    return () => {
      io.disconnect()
      root.removeAttribute('data-hero')
    }
  }, [])
  const until = daysBetween(todayIso(), trip.startDate)
  const days = daysBetween(trip.startDate, trip.endDate) + 1
  const cities = [...new Set(sortStops(trip.stops).map((s) => s.city))]
  return (
    <>
      {img?.tint && <div className="cover-tint" style={{ backgroundImage: `url(${img.tint})` }} aria-hidden />}
      <section className="trip-hero">
        {img && <img className="cover-img" src={img.url} alt="" style={{ objectPosition: `50% ${cover.y}%` }} />}
        <div className="trip-hero-veil" aria-hidden />
        <div className="trip-hero-inner">
          <div className="trip-hero-text">
            <h1 ref={title}>{trip.name}</h1>
            <p>
              {fmtDay(trip.startDate)} – {fmtDay(trip.endDate)}, {days} {days === 1 ? 'dag' : 'dagen'}
              {until > 0 && ` · nog ${until} ${until === 1 ? 'dag' : 'dagen'}`}
            </p>
            {cities.length > 0 && <p className="trip-hero-route">{cities.join(' → ')}</p>}
          </div>
          <button className="cover-btn" onClick={() => setRenaming(true)} aria-label="Naam van deze reis wijzigen" title="Naam wijzigen">
            <PencilIcon />
          </button>
          <button className="cover-btn" onClick={() => setEditing(true)} aria-label="Foto van deze reis wijzigen" title="Foto wijzigen">
            <PhotoIcon />
          </button>
        </div>
      </section>
      {editing && <CoverModal trip={trip} onClose={() => setEditing(false)} />}
      {renaming && <RenameTrip trip={trip} onClose={() => setRenaming(false)} />}
    </>
  )
}

/** Foto kiezen of slepen, uitsnede instellen, of weer weghalen. */
export function CoverModal({ trip, onClose }: { trip: Trip; onClose: () => void }) {
  const [picked, setPicked] = useState<{ file: File; url: string } | null>(null)
  const [y, setY] = useState(trip.cover?.y ?? 50)
  const [busy, setBusy] = useState<'prepare' | 'save' | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [over, setOver] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  useEffect(() => () => void (picked && URL.revokeObjectURL(picked.url)), [picked])

  const choose = async (f: File | undefined) => {
    if (!f) return
    setError(null)
    setBusy('prepare')
    try {
      const file = await prepareCover(f)
      setPicked({ file, url: URL.createObjectURL(file) })
      setY(50)
    } catch (e) {
      setError((e as Error).message)
    }
    setBusy(null)
  }
  const save = async () => {
    setError(null)
    setBusy('save')
    try {
      await saveCover(trip, picked?.file ?? null, y)
      onClose()
    } catch (e) {
      setError(navigator.onLine ? `Opslaan mislukt: ${(e as Error).message}` : 'Je bent offline. Een nieuwe foto toevoegen kan alleen met internet.')
      setBusy(null)
    }
  }
  const has = !!picked || !!trip.cover
  const photo = picked ? (
    <img className="cover-img" src={picked.url} alt="" style={{ objectPosition: `50% ${y}%` }} />
  ) : trip.cover ? (
    <CoverPhoto cover={{ ...trip.cover, y }} />
  ) : null

  return (
    <Modal
      title={trip.cover ? 'Foto wijzigen' : 'Foto toevoegen'}
      onClose={onClose}
      footer={
        <>
          {trip.cover && !picked && (
            <button
              className="btn danger"
              disabled={!!busy}
              onClick={() => {
                removeCover(trip)
                onClose()
              }}
            >
              Foto weghalen
            </button>
          )}
          <span className="spacer" />
          <button className="btn ghost" onClick={onClose}>Annuleren</button>
          <button className="btn primary" onClick={save} disabled={!has || !!busy}>
            {busy === 'save' ? 'Opslaan…' : 'Opslaan'}
          </button>
        </>
      }
    >
      <div
        className={'cover-drop' + (over ? ' over' : '')}
        onDragOver={(e) => {
          e.preventDefault()
          setOver(true)
        }}
        onDragLeave={(e) => !e.currentTarget.contains(e.relatedTarget as Node) && setOver(false)}
        onDrop={(e) => {
          e.preventDefault()
          setOver(false)
          choose(e.dataTransfer.files[0])
        }}
      >
        {photo && (
          <div className="cover-previews">
            <figure>
              <div className="cover-preview wide">{photo}</div>
              <figcaption>Bovenaan je reis</figcaption>
            </figure>
            <figure>
              <div className="cover-preview">{photo}</div>
              <figcaption>Bij Mijn reizen</figcaption>
            </figure>
          </div>
        )}
        <div className="cover-pick">
          <button className={'btn ' + (has ? 'ghost' : 'primary')} onClick={() => input.current?.click()} disabled={!!busy}>
            {busy === 'prepare' ? 'Foto laden…' : has ? 'Andere foto kiezen' : 'Foto kiezen'}
          </button>
          <small className="muted">of sleep een foto hierheen</small>
          <input
            ref={input}
            type="file"
            accept="image/*"
            hidden
            onChange={(e) => {
              choose(e.target.files?.[0])
              e.target.value = ''
            }}
          />
        </div>
      </div>
      {has && (
        <label className="field cover-range">
          <span>Uitsnede omhoog of omlaag schuiven</span>
          <input type="range" min={0} max={100} value={y} onChange={(e) => setY(Number(e.target.value))} />
        </label>
      )}
      {error && (
        <p className="warn-text" role="alert">
          {error}
        </p>
      )}
    </Modal>
  )
}
