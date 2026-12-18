/**
 * Deelt de ideeën van één stad op in buurten ("stations") en buurten in zones ("lijnen"),
 * zodat je ziet wat je goed op één dag kunt combineren. Alles wordt uitgerekend uit de
 * coördinaten van de ideeën; de namen van buurten komen van OpenStreetMap en worden bewaard.
 */
import { useEffect, useState } from 'react'
import type { Idea } from '../types'

export interface Station {
  id: string
  ideas: Idea[]
  lat: number
  lng: number
  /** Plek op de kaart, 0..W en 0..H */
  x: number
  y: number
  zone: number
  /** Waar het label staat ten opzichte van de stip. */
  side: 'r' | 'l' | 't' | 'b'
}
export interface Zone {
  index: number
  color: string
  stations: Station[]
  /** Volgorde voor de lijn op de kaart. */
  path: Station[]
}
export interface CityMap {
  stations: Station[]
  zones: Zone[]
  width: number
  height: number
}

export const ZONE_COLORS = ['#00a650', '#e8461e', '#0079c2', '#9b59b6', '#f39c12', '#00a3a6', '#e84393', '#7f8c8d']

/** Afstand in km. */
function km(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const r = Math.PI / 180
  const x = (b.lng - a.lng) * r * Math.cos(((a.lat + b.lat) / 2) * r)
  const y = (b.lat - a.lat) * r
  return Math.sqrt(x * x + y * y) * 6371
}

/**
 * Groepen waarin geen twee punten verder dan `max` km uit elkaar liggen. Steeds de twee
 * groepen samenvoegen die het dichtst bij elkaar liggen, zolang de groep compact blijft.
 * Zo ontstaat geen lange ketting door de hele stad.
 */
function linkGroups<T extends { lat: number; lng: number }>(items: T[], max: number): T[][] {
  const groups = items.map((it) => [it])
  const span = (a: T[], b: T[]) => Math.max(...a.flatMap((x) => b.map((y) => km(x, y))))
  for (;;) {
    let best: [number, number] | null = null
    let bestD = Infinity
    for (let i = 0; i < groups.length; i++)
      for (let j = i + 1; j < groups.length; j++) {
        const d = span(groups[i], groups[j])
        if (d <= max && d < bestD) (bestD = d), (best = [i, j])
      }
    if (!best) return groups
    groups[best[0]].push(...groups[best[1]])
    groups.splice(best[1], 1)
  }
}

/** Buurten van de grootte van een wandeling. */
const STATION_KM = 1.4
/** Zones: wat je op één dag combineert. */
const ZONE_KM = 4.5

export function buildCityMap(ideas: Idea[], width = 860, height = 440): CityMap | null {
  const located = ideas.filter((i) => i.place?.lat != null && i.place?.lng != null) as (Idea & { place: { lat: number; lng: number } })[]
  if (!located.length) return null
  const pts = located.map((idea) => ({ idea, lat: idea.place.lat, lng: idea.place.lng }))
  const groups = linkGroups(pts, STATION_KM)
  const stations: Station[] = groups.map((g) => {
    const lat = g.reduce((n, p) => n + p.lat, 0) / g.length
    const lng = g.reduce((n, p) => n + p.lng, 0) / g.length
    const ids = g.map((p) => p.idea.id).sort()
    return { id: ids[0], ideas: g.map((p) => p.idea), lat, lng, x: 0, y: 0, zone: 0, side: 'r' }
  })

  // Projectie: rond het midden ware afstand, verder weg samengedrukt (log), zodat
  // een uitschieter de stad niet tot een puntje maakt.
  const med = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)]
  const c = { lat: med(stations.map((s) => s.lat)), lng: med(stations.map((s) => s.lng)) }
  const raw = stations.map((s) => {
    const dx = km(c, { lat: c.lat, lng: s.lng }) * Math.sign(s.lng - c.lng)
    const dy = km(c, { lat: s.lat, lng: c.lng }) * Math.sign(c.lat - s.lat)
    const d = Math.hypot(dx, dy)
    const f = d > 0 ? (Math.log1p(d / 2.5) * 2.5) / d : 1
    return { x: dx * f, y: dy * f }
  })
  const pad = { x: 90, y: 50 }
  const minX = Math.min(...raw.map((p) => p.x)), maxX = Math.max(...raw.map((p) => p.x))
  const minY = Math.min(...raw.map((p) => p.y)), maxY = Math.max(...raw.map((p) => p.y))
  const scale = Math.min((width - 2 * pad.x) / Math.max(maxX - minX, 0.01), (height - 2 * pad.y) / Math.max(maxY - minY, 0.01), 160)
  const offX = (width - (maxX - minX) * scale) / 2
  const offY = (height - (maxY - minY) * scale) / 2
  stations.forEach((s, i) => {
    s.x = Math.round(offX + (raw[i].x - minX) * scale)
    s.y = Math.round(offY + (raw[i].y - minY) * scale)
  })
  // Stippen die elkaar raken iets uit elkaar duwen.
  for (let k = 0; k < 30; k++)
    for (const a of stations)
      for (const b of stations) {
        if (a === b) continue
        const dx = b.x - a.x, dy = b.y - a.y
        const d = Math.hypot(dx, dy) || 1
        const min = radius(a) + radius(b) + 10
        if (d < min) {
          const p = (min - d) / 2
          a.x -= (dx / d) * p; a.y -= (dy / d) * p
          b.x += (dx / d) * p; b.y += (dy / d) * p
        }
      }
  for (const s of stations) {
    s.x = Math.round(Math.min(width - 20, Math.max(20, s.x)))
    s.y = Math.round(Math.min(height - 20, Math.max(20, s.y)))
  }

  // Zones, grootste eerst (krijgt de eerste kleur).
  const zoneGroups = linkGroups(stations, ZONE_KM).sort((a, b) => count(b) - count(a))
  const zones: Zone[] = zoneGroups.map((g, index) => {
    g.forEach((s) => (s.zone = index))
    return { index, color: ZONE_COLORS[index % ZONE_COLORS.length], stations: g, path: chain(g) }
  })
  placeLabels(stations, width)
  return { stations, zones, width, height }
}

const count = (g: Station[]) => g.reduce((n, s) => n + s.ideas.length, 0)
export const radius = (s: Station) => 7.5 + 2.5 * Math.sqrt(s.ideas.length)

/** Een lijn door alle stations: begin aan een uiteinde en pak steeds het dichtstbijzijnde. */
function chain(g: Station[]): Station[] {
  if (g.length < 3) return g
  const far = (from: Station) => g.reduce((best, s) => (Math.hypot(s.x - from.x, s.y - from.y) > Math.hypot(best.x - from.x, best.y - from.y) ? s : best))
  const out = [far(g[0])]
  const rest = new Set(g.filter((s) => s !== out[0]))
  while (rest.size) {
    const last = out[out.length - 1]
    let best: Station | null = null
    for (const s of rest) if (!best || Math.hypot(s.x - last.x, s.y - last.y) < Math.hypot(best.x - last.x, best.y - last.y)) best = s
    out.push(best!)
    rest.delete(best!)
  }
  return out
}

/** Kies per station de kant waar het label het minst over andere stippen of labels valt. */
function placeLabels(stations: Station[], width: number) {
  const LW = 120, LH = 18
  const boxes: { x: number; y: number; w: number; h: number }[] = []
  const box = (s: Station, side: Station['side']) => {
    const r = radius(s) + 6
    if (side === 'r') return { x: s.x + r, y: s.y - LH / 2, w: LW, h: LH }
    if (side === 'l') return { x: s.x - r - LW, y: s.y - LH / 2, w: LW, h: LH }
    if (side === 't') return { x: s.x - LW / 2, y: s.y - r - LH, w: LW, h: LH }
    return { x: s.x - LW / 2, y: s.y + r, w: LW, h: LH }
  }
  const overlap = (a: { x: number; y: number; w: number; h: number }, b: typeof a) =>
    Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y))
  for (const s of [...stations].sort((a, b) => b.ideas.length - a.ideas.length)) {
    let best: Station['side'] = 'r', score = Infinity
    for (const side of ['r', 'l', 't', 'b'] as const) {
      const b = box(s, side)
      let pen = side === 'r' ? 0 : side === 'l' ? 1 : 3
      if (b.x < 0 || b.x + b.w > width) pen += 4000
      for (const o of stations) if (o !== s) pen += overlap(b, { x: o.x - radius(o), y: o.y - radius(o), w: 2 * radius(o), h: 2 * radius(o) }) * 3
      for (const o of boxes) pen += overlap(b, o)
      if (pen < score) (score = pen), (best = side)
    }
    s.side = best
    boxes.push(box(s, best))
  }
}

// ---- Namen van buurten (OpenStreetMap, bewaard op dit apparaat) ----
const NAME_KEY = 'verre.buurtnamen.v2'
const cache: Record<string, string> = (() => {
  try {
    return JSON.parse(localStorage.getItem(NAME_KEY) ?? '{}')
  } catch {
    return {}
  }
})()
const nameKey = (s: { lat: number; lng: number }) => `${s.lat.toFixed(3)},${s.lng.toFixed(3)}`
const queue: { key: string; lat: number; lng: number }[] = []
const listeners = new Set<() => void>()
let running = false

async function runQueue() {
  if (running) return
  running = true
  while (queue.length) {
    const q = queue.shift()!
    if (cache[q.key] != null) continue
    try {
      const r = await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=15&accept-language=nl,en&lat=${q.lat}&lon=${q.lng}`)
      const j = await r.json()
      const a = j.address ?? {}
      const raw: string = a.quarter ?? a.suburb ?? a.neighbourhood ?? a.city_district ?? a.borough ?? a.town ?? a.village ?? ''
      cache[q.key] = raw
      try {
        localStorage.setItem(NAME_KEY, JSON.stringify(cache))
      } catch {
        /* vol */
      }
      listeners.forEach((l) => l())
    } catch {
      break // offline: probeer het later opnieuw
    }
    await new Promise((r) => setTimeout(r, 1100)) // Nominatim: hooguit één verzoek per seconde
  }
  running = false
}

/** Naam van een buurt; zolang die er niet is de titel van het bekendste idee erin. */
export function stationName(s: Station) {
  // Huisbloknummers en bestuurlijke achtervoegsels weg: 'Shinjuku 4', 'Ginza 2-chōme', 'Higashiyama Ward' → 'Shinjuku', 'Ginza', 'Higashiyama'.
  const n = cache[nameKey(s)]
    ?.replace(/[\s-]*\d+([\s-]*(chōme|chome|丁目))?$/i, '')
    .replace(/(\s+ward|-ku|\s+district)$/i, '')
    .trim()
  if (n) return n
  const top = [...s.ideas].sort((a, b) => a.priority - b.priority)[0]
  return s.ideas.length > 1 ? `Rond ${top.title}` : top.title
}

/** Haalt ontbrekende buurtnamen op en tekent opnieuw zodra er een binnen is. */
export function useStationNames(stations: Station[]) {
  const [, setTick] = useState(0)
  useEffect(() => {
    const l = () => setTick((t) => t + 1)
    listeners.add(l)
    for (const s of stations) {
      if (s.ideas.length < 2) continue // losse plekken houden de naam van het idee
      const key = nameKey(s)
      if (cache[key] == null && !queue.some((q) => q.key === key)) queue.push({ key, lat: s.lat, lng: s.lng })
    }
    runQueue()
    return () => {
      listeners.delete(l)
    }
  }, [stations])
}
