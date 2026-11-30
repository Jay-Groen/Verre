import type { Idea, Trip } from '../types'
import { IDEA_CATEGORIES } from '../types'
import { norm, uid } from './plan'

/**
 * Importformaat voor ideeën (JSON):
 *
 * {
 *   "verre": "ideas",
 *   "ideas": [
 *     { "title": "Ghibli Museum", "city": "Tokyo", "category": "Cultuur", "durationH": 3,
 *       "priority": 1, "cost": 1000, "currency": "JPY", "link": "https://…", "notes": "…",
 *       "place": { "name": "Ghibli Museum", "lat": 35.6962, "lng": 139.5704, "hours": "We-Mo 10:00-18:00; Tu off" } }
 *   ]
 * }
 *
 * Alleen "title" is verplicht. Een losse lijst ([…]) werkt ook.
 */

export interface ImportRow {
  idea: Idea
  /** Er bestaat al een idee met deze naam in de reis. */
  duplicate: boolean
  warnings: string[]
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const str = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : undefined)
const num = (v: unknown) => {
  const n = typeof v === 'string' ? Number(v.replace(',', '.')) : v
  return typeof n === 'number' && Number.isFinite(n) ? n : undefined
}

export function parseIdeasImport(text: string, trip: Trip): { rows: ImportRow[]; error?: string } {
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    return { rows: [], error: 'Dit is geen geldig importbestand (verwacht JSON).' }
  }
  const list = Array.isArray(data) ? data : isObj(data) && Array.isArray(data.ideas) ? data.ideas : null
  if (!list) return { rows: [], error: 'Geen lijst met ideeën gevonden in het bestand.' }

  const cities = [...trip.stops.map((s) => s.city), ...trip.dayTrips.map((d) => d.city)]
  const existing = new Set(trip.ideas.map((i) => norm(i.title)))
  const seen = new Set<string>()
  const rows: ImportRow[] = []

  for (const raw of list) {
    if (!isObj(raw)) continue
    const title = str(raw.title) ?? str(raw.name)
    if (!title) continue
    const warnings: string[] = []

    // Stad: zelfde schrijfwijze als op je route, zodat het idee bij de juiste dagen komt.
    let city = str(raw.city)
    if (city) {
      const match = cities.find((c) => norm(c) === norm(city))
      if (match) city = match
      else warnings.push(`${city} staat niet op je route`)
    }

    const cat = str(raw.category)
    const category = (IDEA_CATEGORIES.find((c) => norm(c) === norm(cat)) ?? 'Overig') as Idea['category']
    if (cat && norm(cat) !== norm(category)) warnings.push(`soort “${cat}” onbekend, wordt Overig`)

    const p = num(raw.priority)
    const priority = (p === 1 || p === 2 || p === 3 ? p : 2) as Idea['priority']
    const currency = (str(raw.currency) ?? trip.localCurrency).toUpperCase()
    if (currency !== trip.localCurrency && currency !== trip.homeCurrency) warnings.push(`valuta ${currency} wijkt af van de reis`)

    let place: Idea['place']
    if (isObj(raw.place)) {
      const lat = num(raw.place.lat)
      const lng = num(raw.place.lng ?? raw.place.lon)
      const ok = lat !== undefined && lng !== undefined && Math.abs(lat) <= 90 && Math.abs(lng) <= 180
      place = {
        name: str(raw.place.name) ?? title,
        lat: ok ? lat : undefined,
        lng: ok ? lng : undefined,
        hours: str(raw.place.hours),
      }
      if (!ok && (raw.place.lat !== undefined || raw.place.lng !== undefined)) warnings.push('locatie ongeldig')
    }

    const link = str(raw.link)
    const idea: Idea = {
      id: uid(),
      title,
      city,
      category,
      priority,
      durationH: Math.max(0, num(raw.durationH) ?? 2),
      cost: num(raw.cost),
      currency,
      link: link && /^https?:\/\//.test(link) ? link : undefined,
      notes: str(raw.notes),
      place,
      dropped: false,
    }
    const key = norm(title)
    rows.push({ idea, duplicate: existing.has(key) || seen.has(key), warnings })
    seen.add(key)
  }
  if (rows.length === 0) return { rows, error: 'Het bestand bevat geen ideeën met een naam.' }
  return { rows }
}
