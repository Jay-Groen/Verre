import { useEffect, useMemo, useRef, useState } from 'react'
import type { Activity, Idea, Trip } from '../types'
import { useStore } from '../store'
import { buildDays, dayCity, fitIdea, fmtHome, fmtHours, fmtMoney, norm, toHome, uid, type DayInfo } from '../lib/plan'
import { fmtLong } from '../lib/dates'
import { deleteDayTrip, moveActivity, newActivity, planIdea, saveDayTrip, swapDays } from '../lib/actions'
import { ActivityForm, DayTripForm, type DayTripDraft } from './forms'
import { haversine } from '../lib/schedule'
import { cityAt } from '../lib/linkparse'
import { MODE_ICON } from '../types'
import { fmtDuration, fromMin, legSlots } from '../lib/legs'
import { scheduleDay, sortDayByTime } from '../lib/schedule'
import { removeBookingFiles } from '../lib/files'
import { useWeather, weatherIcon, weatherTitle } from '../lib/weather'
import { checkHours } from '../lib/hours'
import { Empty, TrashIcon } from './ui'

const DRAG_ACT = 'application/x-activity'
const DRAG_IDEA = 'application/x-idea'
const DRAG_DAY = 'application/x-day'

/** Melding onderaan met de kans om de laatste stap terug te draaien. */
interface Notice {
  id: string
  text: string
  warn?: string
  undo: () => void
  /** Opruimen dat pas mag als terugdraaien niet meer kan (bijv. bijlagen wissen). */
  done?: () => void
}

/** Heeft deze dag een eigen programma dat je kunt verzetten? */
const hasPlan = (d: DayInfo) => d.activities.length > 0 || !!d.dayTrip

export function DaysView({ trip, onGoRoute }: { trip: Trip; onGoRoute: () => void }) {
  const update = useStore((s) => s.update)
  const days = useMemo(() => buildDays(trip), [trip])
  const slots = useMemo(() => legSlots(trip), [trip])
  const legName = (id: string) => {
    const x = slots.find((y) => y.leg?.id === id)
    return x ? `${x.fromName} → ${x.toName}` : ''
  }
  const outbound = slots[0]?.leg
  const [editing, setEditing] = useState<{ act: Activity; isNew: boolean } | null>(null)
  const [openIdeas, setOpenIdeas] = useState<string | null>(null)
  const [dragOver, setDragOver] = useState<string | null>(null)
  const [editingDT, setEditingDT] = useState<{ draft: DayTripDraft; isNew: boolean; base?: string } | null>(null)
  const [looking, setLooking] = useState<string | null>(null)
  const openDayTrip = (d: DayInfo) => {
    const dt = d.dayTrip
    if (dt)
      setEditingDT({
        draft: { dayTrip: dt, out: trip.legs.find((l) => l.toId === `dt:${dt.id}:out`), back: trip.legs.find((l) => l.toId === `dt:${dt.id}:back`) },
        isNew: false,
        base: d.stop?.city,
      })
    else setEditingDT({ draft: { dayTrip: { id: uid(), date: d.date, city: '' } }, isNew: true, base: d.stop?.city })
  }
  /** Activiteit die zo ver van je verblijf ligt dat het eigenlijk een dagtrip is. */
  const farAway = (d: DayInfo) => {
    if (d.dayTrip || d.travelFrom || d.goingHome || d.stop?.lat === undefined) return undefined
    const home = { lat: d.stop.lat, lng: d.stop.lng! }
    return d.activities
      .filter((a) => a.place?.lat !== undefined && a.place.lng !== undefined)
      .map((a) => ({ a, km: haversine(home, { lat: a.place!.lat!, lng: a.place!.lng! }) }))
      .filter((x) => x.km >= 25)
      .sort((x, y) => y.km - x.km)[0]
  }
  const suggestDayTrip = async (d: DayInfo, a: Activity) => {
    setLooking(d.date)
    const p = a.place!
    const city = (await cityAt(p.lat!, p.lng!)) ?? p.name
    setLooking(null)
    setEditingDT({ draft: { dayTrip: { id: uid(), date: d.date, city, lat: p.lat, lng: p.lng } }, isNew: true, base: d.stop?.city })
  }
  const weather = useWeather(trip)

  const [notice, setNotice] = useState<Notice | null>(null)
  const pending = useRef<Notice | null>(null)
  const settle = () => {
    pending.current?.done?.()
    pending.current = null
  }
  const show = (n: Omit<Notice, 'id'>) => {
    settle()
    const next = { ...n, id: uid() }
    pending.current = next
    setNotice(next)
  }
  const closeNotice = () => {
    settle()
    setNotice(null)
  }
  useEffect(() => {
    if (!notice) return
    const t = setTimeout(closeNotice, 10000)
    return () => clearTimeout(t)
  }, [notice]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => settle, [])

  const removeAct = (a: Activity) => {
    update((t) => {
      t.activities = t.activities.filter((x) => x.id !== a.id)
    })
    show({
      text: a.ideaId ? `'${a.title}' is uit je planning. Het idee staat nog bij Ideeën.` : `'${a.title}' is verwijderd.`,
      undo: () =>
        update((t) => {
          // Intussen opnieuw ingepland? Dan niet dubbel terugzetten.
          if (t.activities.some((x) => x.id === a.id || (a.ideaId && x.ideaId === a.ideaId))) return
          t.activities.push(structuredClone(a))
        }),
      done: () => removeBookingFiles(a.booking),
    })
  }
  const dropIdea = (idea: Idea) => {
    const set = (dropped: boolean) =>
      update((t) => {
        const i = t.ideas.find((x) => x.id === idea.id)
        if (i) i.dropped = dropped
      })
    set(true)
    show({ text: `'${idea.title}' is afgevallen. Je vindt het terug bij Ideeën, onder Alles.`, undo: () => set(false) })
  }

  const [dragDay, setDragDay] = useState<string | null>(null)
  const moveDay = (from: string, to: string) => {
    const a = days.find((d) => d.date === from)
    const b = days.find((d) => d.date === to)
    if (!a || !b || a === b) return
    update((t) => swapDays(t, from, to))
    const swap = hasPlan(b)
    const moved = swap ? [a, b] : [a]
    const booked = moved.some(
      (d) => d.activities.some((x) => x.reserve === 'booked') || d.legs.some((l) => l.toId.startsWith('dt:') && l.booked),
    )
    const otherCity = a.stop && b.stop && norm(a.stop.city) !== norm(b.stop.city)
    const warn = [
      otherCity && `Let op: je slaapt op dag ${a.index + 1} in ${a.stop!.city} en op dag ${b.index + 1} in ${b.stop!.city}.`,
      booked && 'Er zit iets geboekts bij, controleer de datum van je reservering.',
    ].filter(Boolean)
    show({
      text: swap ? `Dag ${a.index + 1} en dag ${b.index + 1} zijn gewisseld.` : `Het programma van dag ${a.index + 1} staat nu op dag ${b.index + 1}.`,
      warn: warn.join(' ') || undefined,
      undo: () => update((t) => swapDays(t, from, to)),
    })
  }

  if (days.length === 0)
    return <Empty title="Geen dagen">Stel eerst de begin- en einddatum van je reis in.</Empty>

  const onDrop = (e: React.DragEvent, date: string, beforeId?: string) => {
    e.preventDefault()
    e.stopPropagation()
    setDragOver(null)
    const actId = e.dataTransfer.getData(DRAG_ACT)
    const ideaId = e.dataTransfer.getData(DRAG_IDEA)
    const day = e.dataTransfer.getData(DRAG_DAY)
    if (day) moveDay(day, date)
    else if (actId) update((t) => moveActivity(t, actId, date, beforeId))
    else if (ideaId) update((t) => planIdea(t, ideaId, date))
  }

  const openIdeasFor = (d: DayInfo) =>
    trip.ideas.filter((i) => {
      const f = fitIdea(i, trip, days)
      return (f.kind === 'fits' || f.kind === 'full') && norm(i.city) === norm(dayCity(d))
    })

  return (
    <div className="days">
      {trip.stops.length === 0 && (
        <div className="notice">
          Tip: voeg eerst je <button className="link" onClick={onGoRoute}>route &amp; verblijven</button> toe,
          dan zie je per dag in welke stad je bent en welke ideeën daar passen.
        </div>
      )}
      {days.map((d) => {
        const plan = scheduleDay(d)
        const busyH = d.loadH + plan.moveMin / 60
        const over = busyH > d.capacityH
        const travelLeg = d.legs.find((l) => !l.toId.startsWith('dt:')) ?? d.legs[0]
        const suggestions = openIdeasFor(d)
        const dayCost = d.activities.reduce(
          (n, a) => n + (a.cost ? toHome(a.cost, a.currency, trip) : 0),
          0,
        )
        return (
          <section
            key={d.date}
            className={'day' + (dragOver === d.date && dragDay !== d.date ? ' drag-over' : '') + (dragDay === d.date ? ' dragging' : '')}
            style={{ '--stop': d.stop?.color ?? 'var(--line)' } as React.CSSProperties}
            onDragOver={(e) => {
              e.preventDefault()
              setDragOver(d.date)
            }}
            onDragLeave={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget as Node)) setDragOver(null)
            }}
            onDrop={(e) => onDrop(e, d.date)}
          >
            {dragDay && dragDay !== d.date && dragOver === d.date && (
              <span className="day-drop-hint">{hasPlan(d) ? `Wissel met dag ${d.index + 1}` : `Verzet naar dag ${d.index + 1}`}</span>
            )}
            <header
              className={'day-head' + (hasPlan(d) ? ' can-drag' : '')}
              draggable={hasPlan(d)}
              title={hasPlan(d) ? 'Sleep om de hele dag te verzetten' : undefined}
              onDragStart={(e) => {
                e.dataTransfer.setData(DRAG_DAY, d.date)
                e.dataTransfer.effectAllowed = 'move'
                const box = e.currentTarget.parentElement!
                const r = box.getBoundingClientRect()
                e.dataTransfer.setDragImage(box, e.clientX - r.left, e.clientY - r.top)
                // Pas na het maken van het sleepplaatje vervagen.
                setTimeout(() => setDragDay(d.date))
              }}
              onDragEnd={() => {
                setDragDay(null)
                setDragOver(null)
              }}
            >
              {hasPlan(d) && <span className="grip day-grip" aria-hidden>⋮⋮</span>}
              <div className="day-num">
                <small>Dag</small>
                <strong>{d.index + 1}</strong>
              </div>
              <div className="day-title">
                <h3>{fmtLong(d.date)}</h3>
                <div className="chips">
                  {d.stop && <span className="chip city">{d.stop.city}</span>}
                  {d.dayTrip && (
                    <button className="chip daytrip" onClick={() => openDayTrip(d)} title="Dagtrip bewerken">
                      {travelLeg && d.legs.some((l) => l.toId.startsWith('dt:')) ? MODE_ICON[travelLeg.mode] : '🧭'} Dagtrip {d.dayTrip.city}
                    </button>
                  )}
                  {weather[d.date] && (
                    <span className={'chip weather ' + weather[d.date].kind} title={weatherTitle(weather[d.date])}>
                      {weatherIcon(weather[d.date].code)[0]} {Math.round(weather[d.date].tmax)}°
                      <small>/{Math.round(weather[d.date].tmin)}°</small>
                    </span>
                  )}
                  {d.travelFrom && (
                    <span className="chip travel">
                      {travelLeg ? MODE_ICON[travelLeg.mode] : '🧳'} {d.travelFrom.city} → {d.stop?.city}
                    </span>
                  )}
                  {d.goingHome && <span className="chip travel">{travelLeg ? MODE_ICON[travelLeg.mode] : '🏠'} Terugreis</span>}
                  {d.index === 0 && (
                    <span className="chip travel">
                      {outbound ? MODE_ICON[outbound.mode] : '✈️'} Aankomst{outbound?.arrive ? ` ${outbound.arrive}` : ''}
                    </span>
                  )}
                  {!d.stop && !d.goingHome && <span className="chip warn">Geen verblijf gepland</span>}
                </div>
              </div>
              <div className={'load' + (over ? ' over' : '')} title="Geplande uren t.o.v. wat haalbaar is">
                <div className="bar">
                  <span style={{ width: `${Math.min(100, (busyH / d.capacityH) * 100)}%` }} />
                </div>
                <small title={plan.moveMin ? `waarvan ${fmtDuration(plan.moveMin / 60)} onderweg` : undefined}>
                  {fmtHours(busyH)} / {fmtHours(d.capacityH)}
                  {over && ' · te vol'}
                </small>
              </div>
            </header>

            <ol className="acts">
              {d.legs
                .filter((l) => !l.depart)
                .map((l) => (
                  <li key={l.id} className="act leg-row">
                    <span className="grip" />
                    <span className="time">—</span>
                    <span className="act-title">
                      {MODE_ICON[l.mode]} {legName(l.id)}
                      {l.carrier && <small className="muted"> · {l.carrier}</small>}
                    </span>
                    <span className="meta">{l.booked ? 'geboekt' : 'nog boeken'}</span>
                  </li>
                ))}
              {plan.entries.map((e, i) => {
                if (e.kind === 'move')
                  return (
                    <li key={'m' + i} className="move" aria-label="Reistijd">
                      {e.mode === 'walk' ? '🚶' : '🚇'} ±{fmtDuration(e.minutes / 60)} ·{' '}
                      {e.km < 10 ? e.km.toFixed(1).replace('.', ',') : Math.round(e.km)} km
                    </li>
                  )
                if (e.kind === 'leg')
                  return (
                    <li key={e.leg.id} className="act leg-row">
                      <span className="grip" />
                      <span className="time">
                        {fromMin(e.start)}
                        <small>{fromMin(e.end)}</small>
                      </span>
                      <span className="act-title">
                        {MODE_ICON[e.leg.mode]} {legName(e.leg.id)}
                        {e.leg.carrier && <small className="muted"> · {e.leg.carrier}</small>}
                      </span>
                      <span className="meta">{e.leg.booked ? 'geboekt' : 'nog boeken'}</span>
                    </li>
                  )
                const a = e.act
                const hours = checkHours(a.place?.hours, d.date, e.start, e.end)
                return (
                  <li
                    key={a.id}
                    className={'act' + (e.conflict || hours?.closed ? ' conflict' : '')}
                    draggable
                    onDragStart={(ev) => {
                      ev.dataTransfer.setData(DRAG_ACT, a.id)
                      ev.dataTransfer.effectAllowed = 'move'
                    }}
                    onDrop={(ev) => onDrop(ev, d.date, a.id)}
                    onClick={() => setEditing({ act: a, isNew: false })}
                  >
                    <span className="grip" aria-hidden>⋮⋮</span>
                    <span className={'time' + (e.fixed ? '' : ' est')} title={e.fixed ? undefined : 'Geschatte tijd'}>
                      {e.fixed ? '' : '~'}
                      {fromMin(e.start)}
                      <small>{fromMin(e.end)}</small>
                    </span>
                    <span className="act-title">
                      {a.title}
                      {a.ideaId && <span className="tag">idee</span>}
                      {a.reserve === 'todo' && <span className="tag todo">reserveren</span>}
                      {a.reserve === 'booked' && <span className="tag ok">🎟️ geboekt</span>}
                      {a.place?.lat !== undefined && <span className="pin" title="Op de kaart">📍</span>}
                      {e.conflict && <small className="warn-text conflict-note">Te krap na het vorige onderdeel</small>}
                      {hours && (
                        <small className="warn-text conflict-note">
                          🕑 {hours.message}
                          {!e.fixed && !hours.closed ? ' (geschatte tijd)' : ''}
                        </small>
                      )}
                    </span>
                    <span className="meta">
                      {fmtHours(a.durationH)}
                      {a.cost ? ` · ${fmtMoney(a.cost, a.currency)}` : ''}
                    </span>
                    <button
                      className="trash"
                      title="Uit planning verwijderen"
                      aria-label={`${a.title} uit planning verwijderen`}
                      onClick={(ev) => {
                        ev.stopPropagation()
                        removeAct(a)
                      }}
                    >
                      <TrashIcon />
                    </button>
                  </li>
                )
              })}
              {d.activities.length === 0 && <li className="act-empty">Nog niets gepland — sleep hier een activiteit of idee heen.</li>}
            </ol>

            <footer className="day-foot">
              <button className="btn small" onClick={() => setEditing({ act: newActivity(trip, d.date), isNew: true })}>
                + Activiteit
              </button>
              {suggestions.length > 0 && (
                <button
                  className={'btn small ghost idea-toggle' + (openIdeas === d.date ? ' on' : '')}
                  onClick={() => setOpenIdeas(openIdeas === d.date ? null : d.date)}
                >
                  💡 {suggestions.length} {suggestions.length === 1 ? 'idee past' : 'ideeën passen'} in {dayCity(d)}
                </button>
              )}
              {!d.dayTrip && d.stop && !d.travelFrom && !d.goingHome && (
                <button className="btn small ghost" onClick={() => openDayTrip(d)} title="Een uitstapje naar een andere plaats">
                  🧭 Dagtrip
                </button>
              )}
              {plan.unsorted && (
                <button className="btn small ghost" onClick={() => update((t) => sortDayByTime(t, d.date))}>
                  ↕ Sorteer op tijd
                </button>
              )}
              {hasPlan(d) && (
                <span className="day-shift" role="group" aria-label="Hele dag verzetten">
                  <small className="muted">Verzet dag</small>
                  {([-1, 1] as const).map((step) => {
                    const to = days[d.index + step]
                    const label = to ? (hasPlan(to) ? `Wissel met dag ${to.index + 1}` : `Verzet naar dag ${to.index + 1}`) : undefined
                    return (
                      <button key={step} className="btn small ghost" disabled={!to} title={label} aria-label={label ?? 'Geen dag om naar te verzetten'} onClick={() => to && moveDay(d.date, to.date)}>
                        {step < 0 ? '↑' : '↓'}
                      </button>
                    )
                  })}
                </span>
              )}
              <span className="spacer" />
              {plan.moveMin > 0 && <small className="muted">±{fmtDuration(plan.moveMin / 60)} onderweg</small>}
              {plan.end !== undefined && d.activities.length > 0 && (
                <small className="muted">klaar ±{fromMin(plan.end)}</small>
              )}
              {dayCost > 0 && <small className="muted">≈ {fmtHome(dayCost, trip)} p.p.</small>}
              {d.stop?.stayName && (
                <small className="muted">
                  🛏️ {d.stop.stayName}
                  {!d.stop.booked && ' (nog boeken)'}
                </small>
              )}
            </footer>

            {(() => {
              const far = farAway(d)
              if (!far) return null
              return (
                <div className="daytrip-hint">
                  <span>
                    📍 <strong>{far.a.title}</strong> ligt {Math.round(far.km)} km van {d.stop?.stayName ?? `je verblijf in ${d.stop?.city}`}. Is dit
                    een dagtrip?
                  </span>
                  <button className="btn small primary" disabled={looking === d.date} onClick={() => suggestDayTrip(d, far.a)}>
                    {looking === d.date ? 'Even kijken…' : 'Als dagtrip instellen'}
                  </button>
                </div>
              )
            })()}

            {openIdeas === d.date && suggestions.length > 0 && (
              <ul className="suggestions">
                {suggestions.map((i) => {
                  const free = d.capacityH - d.loadH
                  return (
                    <li
                      key={i.id}
                      draggable
                      onDragStart={(e) => e.dataTransfer.setData(DRAG_IDEA, i.id)}
                    >
                      <span className="stars">{'★'.repeat(4 - i.priority)}</span>
                      <span className="grow">{i.title}</span>
                      <small className={i.durationH > free ? 'warn-text' : 'muted'}>{fmtHours(i.durationH)}</small>
                      <button className="btn small primary" onClick={() => update((t) => planIdea(t, i.id, d.date))}>
                        Plan hier
                      </button>
                      <button className="trash" title="Idee laten vallen" aria-label={`${i.title} laten vallen`} onClick={() => dropIdea(i)}>
                        <TrashIcon />
                      </button>
                    </li>
                  )
                })}
              </ul>
            )}
          </section>
        )
      })}

      {notice && (
        <div className="snack" role="status" key={notice.id}>
          <span>
            {notice.text}
            {notice.warn && <small>{notice.warn}</small>}
          </span>
          <button
            className="snack-undo"
            onClick={() => {
              pending.current = null
              notice.undo()
              setNotice(null)
            }}
          >
            Ongedaan maken
          </button>
          <button className="snack-close" aria-label="Melding sluiten" onClick={closeNotice}>
            ✕
          </button>
        </div>
      )}

      {editingDT && (
        <DayTripForm
          trip={trip}
          initial={editingDT.draft}
          baseCity={editingDT.base}
          onClose={() => setEditingDT(null)}
          onDelete={
            editingDT.isNew
              ? undefined
              : () => {
                  removeBookingFiles(editingDT.draft.out?.booking)
                  update((t) => deleteDayTrip(t, editingDT.draft.dayTrip.id))
                  setEditingDT(null)
                }
          }
          onSave={(draft) => {
            update((t) => saveDayTrip(t, draft))
            setEditingDT(null)
          }}
        />
      )}

      {editing && (
        <ActivityForm
          trip={trip}
          initial={editing.act}
          onClose={() => setEditing(null)}
          onDelete={
            editing.isNew
              ? undefined
              : () => {
                  removeBookingFiles(editing.act.booking)
                  update((t) => {
                    t.activities = t.activities.filter((x) => x.id !== editing.act.id)
                  })
                  setEditing(null)
                }
          }
          onSave={(a) => {
            update((t) => {
              const old = t.activities.find((x) => x.id === a.id)
              if (old && old.date !== a.date) {
                Object.assign(old, a)
                moveActivity(t, a.id, a.date)
              } else if (old) Object.assign(old, a)
              else t.activities.push(a)
            })
            setEditing(null)
          }}
        />
      )}
    </div>
  )
}
