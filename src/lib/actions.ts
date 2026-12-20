import type { Activity, DayTrip, Idea, Leg, Stop, Trip } from '../types'
import { sortActivities, uid } from './plan'
import { addDays, daysBetween } from './dates'

/** Zet een activiteit op een (andere) dag, optioneel vóór een andere activiteit. */
export function moveActivity(trip: Trip, id: string, date: string, beforeId?: string) {
  const act = trip.activities.find((a) => a.id === id)
  if (!act || id === beforeId) return
  act.date = date
  const day = sortActivities(trip.activities.filter((a) => a.date === date && a.id !== id))
  const at = beforeId ? day.findIndex((a) => a.id === beforeId) : -1
  day.splice(at < 0 ? day.length : at, 0, act)
  day.forEach((a, i) => (a.order = i))
}

/**
 * Wisselt het hele programma van twee dagen: activiteiten en dagtrip (met het vervoer daarvan).
 * Is één van de dagen leeg, dan komt dat neer op verplaatsen. Verblijven en reizen tussen steden
 * blijven staan, want die horen bij de route.
 */
export function swapDays(trip: Trip, a: string, b: string) {
  if (a === b) return
  const other = (d: string) => (d === a ? b : d === b ? a : d)
  for (const x of trip.activities) x.date = other(x.date)
  for (const dt of trip.dayTrips) {
    const to = other(dt.date)
    if (to === dt.date) continue
    dt.date = to
    for (const l of trip.legs) if (l.toId === `dt:${dt.id}:out` || l.toId === `dt:${dt.id}:back`) l.date = to
  }
}

export function nextOrder(trip: Trip, date: string) {
  return trip.activities.filter((a) => a.date === date).reduce((m, a) => Math.max(m, a.order + 1), 0)
}

export function activityFromIdea(trip: Trip, idea: Idea, date: string): Activity {
  return {
    id: uid(),
    date,
    title: idea.title,
    place: idea.place && { ...idea.place },
    durationH: idea.durationH,
    cost: idea.cost,
    currency: idea.currency,
    notes: [idea.notes, idea.link].filter(Boolean).join('\n') || undefined,
    ideaId: idea.id,
    order: nextOrder(trip, date),
  }
}

export function planIdea(trip: Trip, ideaId: string, date: string) {
  const idea = trip.ideas.find((i) => i.id === ideaId)
  if (!idea) return
  trip.activities = trip.activities.filter((a) => a.ideaId !== ideaId)
  trip.activities.push(activityFromIdea(trip, idea, date))
}

export function newActivity(trip: Trip, date: string): Activity {
  return { id: uid(), date, title: '', durationH: 2, currency: trip.localCurrency, order: nextOrder(trip, date) }
}

export function newIdea(trip: Trip, city?: string): Idea {
  return { id: uid(), title: '', city, category: 'Bezienswaardigheid', durationH: 2, currency: trip.localCurrency, priority: 2, dropped: false }
}

// ---- Opslaan en verwijderen vanuit formulieren (gedeeld door meerdere tabbladen) ----

export function saveStop(trip: Trip, s: Stop) {
  const old = trip.stops.find((x) => x.id === s.id)
  if (old) Object.assign(old, s)
  else trip.stops.push(s)
}

export function deleteStop(trip: Trip, id: string) {
  trip.stops = trip.stops.filter((x) => x.id !== id)
  trip.legs = trip.legs.filter((l) => l.toId !== id)
}

export function saveLeg(trip: Trip, l: Leg) {
  trip.legs = trip.legs.filter((x) => x.id !== l.id && x.toId !== l.toId)
  trip.legs.push(l)
}

export function saveActivity(trip: Trip, a: Activity) {
  const old = trip.activities.find((x) => x.id === a.id)
  if (old && old.date !== a.date) {
    Object.assign(old, a)
    moveActivity(trip, a.id, a.date)
  } else if (old) Object.assign(old, a)
  else trip.activities.push(a)
}

/**
 * Kopie van een reis als sjabloon: nieuwe id's, alle datums verschoven naar de nieuwe
 * vertrekdatum, en boekingen, betalingen en afgevinkte paklijst weer op nul.
 */
export function duplicateTrip(src: Trip, name: string, startDate: string): Trip {
  const shift = daysBetween(src.startDate, startDate)
  const mv = (d: string) => addDays(d, shift)
  const stopIds = new Map(src.stops.map((s) => [s.id, uid()]))
  const dtIds = new Map((src.dayTrips ?? []).map((d) => [d.id, uid()]))
  const legTo = (to: string) => {
    const m = to.match(/^dt:(.+):(out|back)$/)
    return m ? `dt:${dtIds.get(m[1]) ?? m[1]}:${m[2]}` : (stopIds.get(to) ?? to)
  }
  const ideaIds = new Map(src.ideas.map((i) => [i.id, uid()]))
  return {
    ...structuredClone(src),
    id: uid(),
    name,
    // Het fotobestand hoort bij de oude reis; copyCover maakt er een eigen kopie van.
    cover: undefined,
    startDate: mv(src.startDate),
    endDate: mv(src.endDate),
    stops: src.stops.map((s) => ({ ...s, id: stopIds.get(s.id)!, start: mv(s.start), end: mv(s.end), booked: false, booking: undefined })),
    legs: src.legs.map((l) => ({
      ...l,
      id: uid(),
      toId: legTo(l.toId),
      date: mv(l.date),
      booked: false,
      booking: undefined,
    })),
    dayTrips: (src.dayTrips ?? []).map((d) => ({ ...d, id: dtIds.get(d.id)!, date: mv(d.date) })),
    ideas: src.ideas.map((i) => ({ ...i, id: ideaIds.get(i.id)!, votes: undefined })),
    activities: src.activities.map((a) => ({
      ...a,
      id: uid(),
      date: mv(a.date),
      ideaId: a.ideaId && ideaIds.get(a.ideaId),
      reserve: a.reserve ? 'todo' : undefined,
      booking: undefined,
    })),
    expenses: src.expenses.map((e) => ({ ...e, id: uid(), paid: false })),
    packing: src.packing.map((p) => ({ ...p, id: uid(), done: false })),
    updatedAt: new Date().toISOString(),
  }
}

/** Slaat een dagtrip op met (optioneel) het vervoer heen en terug. Eén dagtrip per dag. */
export function saveDayTrip(trip: Trip, d: { dayTrip: DayTrip; out?: Leg; back?: Leg }) {
  const dt = d.dayTrip
  const gone = trip.dayTrips.filter((x) => x.id !== dt.id && x.date === dt.date).map((x) => x.id)
  trip.dayTrips = trip.dayTrips.filter((x) => x.id !== dt.id && !gone.includes(x.id))
  trip.dayTrips.push(dt)
  const mine = (to: string) => [dt.id, ...gone].some((id) => to === `dt:${id}:out` || to === `dt:${id}:back`)
  trip.legs = trip.legs.filter((l) => !mine(l.toId))
  if (d.out) trip.legs.push({ ...d.out, toId: `dt:${dt.id}:out`, date: dt.date })
  if (d.back) trip.legs.push({ ...d.back, toId: `dt:${dt.id}:back`, date: dt.date })
}

export function deleteDayTrip(trip: Trip, id: string) {
  trip.dayTrips = trip.dayTrips.filter((x) => x.id !== id)
  trip.legs = trip.legs.filter((l) => l.toId !== `dt:${id}:out` && l.toId !== `dt:${id}:back`)
}

/** Zet een dagtrip op een dag als die er nog geen heeft (bijv. bij het plannen van een idee elders). */
export function ensureDayTrip(trip: Trip, date: string, city: string, pos?: { lat?: number; lng?: number }) {
  if (trip.dayTrips.some((x) => x.date === date)) return
  trip.dayTrips.push({ id: uid(), date, city, lat: pos?.lat, lng: pos?.lng })
}
