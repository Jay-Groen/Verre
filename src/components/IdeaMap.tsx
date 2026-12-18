import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import type { Idea } from '../types'
import { buildCityMap, radius, stationName, useStationNames, type Station } from '../lib/neighbourhoods'

const plural = (n: number) => `${n} ${n === 1 ? 'idee' : 'ideeën'}`
const W = 860
const H = 440

/**
 * Kaart als metrolijnen: elke stip is een buurt met ideeën, elke kleur een zone
 * die je goed op één dag kunt combineren. Klik op een stip om de lijst eronder te filteren.
 */
export function IdeaMap({
  ideas,
  selected,
  onSelect,
}: {
  ideas: Idea[]
  selected: Station | null
  onSelect: (s: Station | null) => void
}) {
  const map = useMemo(() => buildCityMap(ideas, W, H), [ideas])
  useStationNames(map?.stations ?? [])
  const scroller = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState(true)

  // Op een smal scherm de kaart naar de gekozen (of drukste) buurt schuiven.
  useEffect(() => {
    const el = scroller.current
    if (!el || !map || el.scrollWidth <= el.clientWidth) return
    const focus = map.stations.find((s) => s.id === selected?.id) ?? [...map.stations].sort((a, b) => b.ideas.length - a.ideas.length)[0]
    el.scrollTo({ left: (focus.x / W) * el.scrollWidth - el.clientWidth / 2, behavior: 'smooth' })
  }, [map, selected])

  if (!map) return null
  const missing = ideas.length - ideas.filter((i) => i.place?.lat != null).length

  return (
    <section className="idea-map card">
      <header className="row">
        <h3>Buurten</h3>
        <small className="muted grow">Zelfde kleur: goed te combineren op één dag.</small>
        <button className="btn small ghost" aria-expanded={open} onClick={() => setOpen(!open)}>
          {open ? 'Verberg kaart' : 'Toon kaart'}
        </button>
      </header>
      <div className={'unfold' + (open ? ' open' : '')}>
        <div>
          <div className="idea-map-scroll" ref={scroller}>
            <div className="idea-map-board" style={{ aspectRatio: `${W} / ${H}` }}>
              <svg viewBox={`0 0 ${W} ${H}`} aria-hidden>
                {map.zones.map((z) =>
                  z.path.length > 1 ? (
                    <polyline
                      key={z.index}
                      className="idea-map-line"
                      points={z.path.map((s) => `${s.x},${s.y}`).join(' ')}
                      pathLength={100}
                      fill="none"
                      stroke={z.color}
                      strokeWidth={7}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      style={{ animationDelay: `${z.index * 120}ms` }}
                    />
                  ) : null,
                )}
              </svg>
              {map.stations.map((s, i) => {
                const zone = map.zones[s.zone]
                const on = selected?.id === s.id
                const r = radius(s)
                return (
                  <button
                    key={s.id}
                    className={'idea-station side-' + s.side + (on ? ' on' : '')}
                    style={
                      {
                        left: `${(s.x / W) * 100}%`,
                        top: `${(s.y / H) * 100}%`,
                        '--c': zone.color,
                        '--d': `${2 * r}px`,
                        '--i': i,
                      } as CSSProperties
                    }
                    aria-pressed={on}
                    onClick={() => onSelect(on ? null : s)}
                    title={`${stationName(s)}: ${s.ideas.length} ${s.ideas.length === 1 ? 'idee' : 'ideeën'}`}
                  >
                    <span className="dot">{s.ideas.length > 1 ? s.ideas.length : ''}</span>
                    <span className="label">{stationName(s)}</span>
                  </button>
                )
              })}
            </div>
          </div>
          <div className="idea-map-legend">
            {map.zones.map((z) => (
              <span key={z.index}>
                <i style={{ background: z.color }} />
                {z.stations.length} {z.stations.length === 1 ? 'buurt' : 'buurten'}, {plural(z.stations.reduce((n, s) => n + s.ideas.length, 0))}
              </span>
            ))}
            {missing > 0 && <span className="muted">{missing} zonder plek staan niet op de kaart</span>}
          </div>
        </div>
      </div>
    </section>
  )
}
