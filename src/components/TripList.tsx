import { useEffect, useState } from 'react'
import { loadProfiles, useProfileCache } from '../lib/profiles'
import { useStore } from '../store'
import { sampleJapanTrip } from '../sample'
import { daysBetween, fmtDay, todayIso } from '../lib/dates'
import { Field, Modal, PencilIcon, PhotoIcon } from './ui'
import { RenameTrip } from './RenameTrip'
import { CurrencyFields } from './CurrencyFields'
import { addDays } from '../lib/dates'
import { duplicateTrip } from '../lib/actions'
import type { Trip } from '../types'
import { copyCover } from '../lib/cover'
import { CoverModal, CoverPhoto } from './Cover'

export function TripList() {
  const { trips, select, createTrip, addTrip, deleteTrip, localTrips, importLocal, mode, access } = useStore()
  const [creating, setCreating] = useState(false)
  const [name, setName] = useState('')
  const [money, setMoney] = useState({ homeCurrency: 'EUR', localCurrency: 'EUR', rate: 1 })
  const [start, setStart] = useState(addDays(todayIso(), 90))
  const [end, setEnd] = useState(addDays(todayIso(), 103))
  const byId = useProfileCache((s) => s.byId)
  useEffect(() => {
    loadProfiles(Object.values(access).flatMap((a) => (a.owner ? [] : [a.ownerId ?? ''])))
  }, [access])
  const [covering, setCovering] = useState<string | null>(null)
  const coverTrip = trips.find((t) => t.id === covering)
  const [renaming, setRenaming] = useState<string | null>(null)
  const renameTrip = trips.find((t) => t.id === renaming)
  const [copying, setCopying] = useState<{ trip: Trip; name: string; start: string } | null>(null)

  return (
    <div className="trip-list">
      <div className="section-head">
        <h1>Mijn reizen</h1>
        <div className="row">
          <button className="btn ghost" onClick={() => addTrip(sampleJapanTrip())}>Voorbeeldreis bekijken</button>
          <button className="btn primary" onClick={() => setCreating(true)}>+ Nieuwe reis</button>
        </div>
      </div>

      {mode === 'cloud' && localTrips.length > 0 && (
        <div className="notice">
          Er staan {localTrips.length} reis(zen) lokaal in deze browser.{' '}
          <button className="link" onClick={importLocal}>Zet ze in je account</button>
        </div>
      )}

      {trips.length === 0 ? (
        <div className="empty hero">
          <img className="logo huge" src="/favicon.svg" alt="" />
          <h2>Waar gaat de reis heen?</h2>
          <p className="muted">
            Begin met een nieuwe reis, of bekijk de voorbeeldreis door Japan om te zien hoe ideeën, dagplanning,
            verblijven, kaart en budget samenwerken.
          </p>
        </div>
      ) : (
        <div className="trip-cards">
          {trips.map((t) => {
            const nights = daysBetween(t.startDate, t.endDate)
            const until = daysBetween(todayIso(), t.startDate)
            const guest = access[t.id] && !access[t.id].owner
            return (
              <article key={t.id} className="trip-card" onClick={() => select(t.id)}>
                <div className={'trip-cover' + (t.cover ? '' : ' none')}>
                  {t.cover && <CoverPhoto cover={t.cover} />}
                  <button
                    className="cover-btn"
                    aria-label={t.cover ? `Foto van ${t.name} wijzigen` : undefined}
                    title={t.cover ? 'Foto wijzigen' : undefined}
                    onClick={(e) => {
                      e.stopPropagation()
                      setCovering(t.id)
                    }}
                  >
                    <PhotoIcon />
                    {!t.cover && 'Foto toevoegen'}
                  </button>
                </div>
                <div className="trip-name">
                  <h3>{t.name}</h3>
                  <button
                    className="icon-btn"
                    aria-label={`Naam van ${t.name} wijzigen`}
                    title="Naam wijzigen"
                    onClick={(e) => {
                      e.stopPropagation()
                      setRenaming(t.id)
                    }}
                  >
                    <PencilIcon />
                  </button>
                </div>
                {guest && <span className="badge soft shared-badge">👥 van {byId[access[t.id].ownerId ?? '']?.name ?? 'een medereiziger'}</span>}
                <p>
                  {fmtDay(t.startDate)} – {fmtDay(t.endDate)} · {nights + 1} dagen
                </p>
                <p className="muted">
                  {[...new Set(t.stops.map((s) => s.city))].join(' → ') || 'Nog geen route'}
                </p>
                <footer>
                  <small className="muted">
                    {until > 0 ? `Nog ${until} dagen` : until > -nights ? 'Onderweg!' : 'Geweest'} · {t.ideas.length} ideeën ·{' '}
                    {t.activities.length} activiteiten
                  </small>
                  <button
                    className="icon-btn"
                    aria-label="Reis dupliceren"
                    title="Dupliceren als nieuwe reis"
                    onClick={(e) => {
                      e.stopPropagation()
                      setCopying({ trip: t, name: `${t.name} (kopie)`, start: t.startDate })
                    }}
                  >
                    ⧉
                  </button>
                  <button
                    className="icon-btn"
                    aria-label={guest ? 'Reis verlaten' : 'Reis verwijderen'}
                    title={guest ? 'Reis verlaten' : 'Reis verwijderen'}
                    onClick={(e) => {
                      e.stopPropagation()
                      const q = guest
                        ? `“${t.name}” verlaten? Je ziet de reis daarna niet meer.`
                        : `“${t.name}” definitief verwijderen?`
                      if (confirm(q)) deleteTrip(t.id)
                    }}
                  >
                    🗑
                  </button>
                </footer>
              </article>
            )
          })}
        </div>
      )}

      {coverTrip && <CoverModal trip={coverTrip} onClose={() => setCovering(null)} />}

      {renameTrip && <RenameTrip trip={renameTrip} onClose={() => setRenaming(null)} />}

      {copying && (
        <Modal
          title="Reis dupliceren"
          onClose={() => setCopying(null)}
          footer={
            <>
              <span className="spacer" />
              <button className="btn ghost" onClick={() => setCopying(null)}>Annuleren</button>
              <button type="submit" form="copy-trip" className="btn primary" disabled={!copying.name.trim() || !copying.start}>
                Dupliceren
              </button>
            </>
          }
        >
          <form
            id="copy-trip"
            className="form-grid"
            onSubmit={(e) => {
              e.preventDefault()
              const copy = duplicateTrip(copying.trip, copying.name.trim(), copying.start)
              addTrip(copy)
              copyCover(copying.trip, copy.id)
              setCopying(null)
            }}
          >
            <Field label="Naam" wide>
              <input autoFocus value={copying.name} onChange={(e) => setCopying({ ...copying, name: e.target.value })} />
            </Field>
            <Field label="Nieuwe vertrekdatum">
              <input type="date" value={copying.start} onChange={(e) => setCopying({ ...copying, start: e.target.value })} />
            </Field>
            <Field label="Terug">
              <input
                type="date"
                disabled
                value={copying.start ? addDays(copying.start, daysBetween(copying.trip.startDate, copying.trip.endDate)) : ''}
              />
            </Field>
            <p className="muted wide-note">
              Route, vervoer, planning, ideeën, budget en paklijst gaan mee en schuiven mee naar de nieuwe datums.
              Boekingen, bijlagen en wat al betaald of ingepakt was, beginnen opnieuw.
            </p>
          </form>
        </Modal>
      )}

      {creating && (
        <Modal
          title="Nieuwe reis"
          onClose={() => setCreating(false)}
          footer={
            <>
              <span className="spacer" />
              <button className="btn ghost" onClick={() => setCreating(false)}>Annuleren</button>
              <button type="submit" form="new-trip" className="btn primary" disabled={!name.trim() || end < start}>
                Aanmaken
              </button>
            </>
          }
        >
          <form
            id="new-trip"
            className="form-grid"
            onSubmit={(e) => {
              e.preventDefault()
              createTrip({ name: name.trim(), startDate: start, endDate: end, ...money })
              setCreating(false)
            }}
          >
            <Field label="Naam" wide>
              <input autoFocus value={name} placeholder="Bijv. Roadtrip Portugal" onChange={(e) => setName(e.target.value)} />
            </Field>
            <Field label="Vertrek">
              <input type="date" value={start} onChange={(e) => setStart(e.target.value)} />
            </Field>
            <Field label="Terug">
              <input type="date" value={end} min={start} onChange={(e) => setEnd(e.target.value)} />
            </Field>
            <CurrencyFields value={money} onChange={(v) => setMoney((m) => ({ ...m, ...v }))} />
          </form>
        </Modal>
      )}
    </div>
  )
}
