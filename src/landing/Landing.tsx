import { useEffect, useState, type CSSProperties, type ReactNode } from 'react'
import { Wordmark } from '../components/ui'
import { HERO_SCENE } from './scene'
import './landing.css'

/** Volgt de systeeminstelling 'minder beweging'. */
function useReducedMotion() {
  const [rust, setRust] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches)
  useEffect(() => {
    const mq = matchMedia('(prefers-reduced-motion: reduce)')
    const op = () => setRust(mq.matches)
    mq.addEventListener('change', op)
    return () => mq.removeEventListener('change', op)
  }, [])
  return rust
}

/** Telt door zolang de demo's spelen; met minder beweging of op pauze blijft alles op het eindbeeld. */
function useStap(pauze: boolean, rust: boolean) {
  const [stap, setStap] = useState(5)
  useEffect(() => {
    if (pauze || rust) return
    const t = setInterval(() => !document.hidden && setStap((s) => s + 1), 1300)
    return () => clearInterval(t)
  }, [pauze, rust])
  return pauze || rust ? 5 : stap % 7
}

const Check = ({ kleur = 'currentColor' }: { kleur?: string }) => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke={kleur} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden className="lp-check">
    <path d="M5 13l4.5 4.5L19 7" />
  </svg>
)

const Avatar = ({ letter, kleur }: { letter: string; kleur: string }) => (
  <span className="lp-avatar" style={{ background: kleur }} aria-hidden>
    {letter}
  </span>
)

/** Zichtbaar vanaf stap `vanaf`; daarvoor iets verschoven en doorzichtig. */
const toon = (f: number, vanaf: number, dx = 0, dy = 16): CSSProperties =>
  f >= vanaf ? { opacity: 1, transform: 'none' } : { opacity: 0, transform: `translate(${dx}px, ${dy}px)` }

const STOPS = [
  { naam: 'Thuis', sub: 'za 12 juni' },
  { naam: 'Porto', sub: '3 nachten', foto: 'porto', alt: 'Gekleurde huizen aan de rivier in Porto' },
  { naam: 'Coimbra', sub: '1 nacht', foto: 'coimbra', alt: 'De universiteit boven de stad Coimbra' },
  { naam: 'Lissabon', sub: '5 nachten', foto: 'lissabon', alt: 'Gele tram in een straat in Lissabon' },
  { naam: 'Albufeira', sub: '5 nachten', foto: 'albufeira', alt: 'Rotsen in helder water bij Praia de São Rafael, Albufeira' },
]
const VANDAAG: [number, number, string][] = [
  [9, 11, 'Pastéis de Belém'],
  [11, 13, 'Tegelmuseum'],
  [15, 17, 'LX Factory'],
]
const uur = (n: number) => `${String(n).padStart(2, '0')}:00`

export function Landing({ themeButton }: { themeButton: ReactNode }) {
  const rust = useReducedMotion()
  const [pauze, setPauze] = useState(false)
  const f = useStap(pauze, rust)
  const stil = pauze || rust

  // Ideeën-demo
  const getypt = f >= 1
  // Planning-demo
  const dagPct = [22, 24, 45, 49, 69, 69, 69][f]
  // Route-demo
  const halte = Math.min(4, f)
  // Onderweg-demo
  const nu = [8, 9, 11, 12, 13, 15, 17][f]
  const bezig = VANDAAG.find((x) => x[0] <= nu && nu < x[1])
  const straks = VANDAAG.find((x) => x[0] > nu)
  const focus = bezig ?? straks

  return (
    <div className={'landing' + (stil ? ' stil' : '')}>
      <section
        className="lp-hero"
        onMouseMove={(e) => {
          if (stil) return
          const r = e.currentTarget.getBoundingClientRect()
          e.currentTarget.style.setProperty('--mx', String(((0.5 - (e.clientX - r.left) / r.width) * 2).toFixed(3)))
          e.currentTarget.style.setProperty('--my', String(((0.5 - (e.clientY - r.top) / r.height) * 2).toFixed(3)))
        }}
      >
        <div className="lp-scene" dangerouslySetInnerHTML={{ __html: HERO_SCENE }} />
        <header className="lp-nav">
          <a href="#/" className="lp-brand" aria-label="Verre, homepage">
            <img src="/mark-white.svg" alt="" width={44} height={44} />
            <Wordmark />
          </a>
          <span className="spacer" />
          {themeButton}
          <a href="#/inloggen" className="lp-link">
            Inloggen
          </a>
          <a href="#/aanmelden" className="lp-btn light breed">
            Account maken
          </a>
        </header>
        <div className="lp-hero-inner">
          <div className="lp-hero-text">
            <h1 className="lp-in" style={{ '--i': 0 } as CSSProperties}>
              Van los idee naar een hele reis
            </h1>
            <p className="lp-in" style={{ '--i': 2 } as CSSProperties}>
              Verzamel alles wat je tegenkomt, zie meteen op welke dag het past en neem je planning mee onderweg.
            </p>
            <div className="lp-actions lp-in" style={{ '--i': 4 } as CSSProperties}>
              <a href="#/aanmelden" className="lp-btn light big">
                Begin met plannen
              </a>
              <a href="#ideeen" className="lp-btn outline big">
                Bekijk wat je kunt doen
              </a>
            </div>
          </div>
          <div className="lp-hero-card lp-in" style={{ '--i': 5 } as CSSProperties}>
            <div className="lp-zweef">
              <div className="lp-daycard">
                <div className="lp-daycard-head">
                  <strong>2</strong>
                  <div>
                    <b>Zondag 13 juni</b>
                    <span>Porto, ☀️ 24°</span>
                  </div>
                </div>
                <div className="lp-daycard-rows">
                  <strong>09:30</strong>
                  <span>Livraria Lello</span>
                  <strong>11:15</strong>
                  <span>Wandelen door Ribeira</span>
                  <strong>15:00</strong>
                  <span>Port proeven in Gaia</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section id="ideeen" className="lp-wrap lp-tight">
        <div className="lp-head-row">
          <div className="lp-head">
            <h2>Plak een link, en het idee vindt zijn dag</h2>
            <p>
              Een restaurant van Instagram, een uitzicht uit Google Maps. Verre herkent de plek en laat zien op welke dagen
              je er bent en nog tijd hebt.
            </p>
          </div>
          <button className="lp-btn ghost" onClick={() => setPauze(!pauze)} aria-pressed={pauze} disabled={rust}>
            {rust ? 'Animaties staan uit' : pauze ? 'Speel animaties af' : 'Pauzeer animaties'}
          </button>
        </div>
        <div className="lp-ideas lp-scroll-in">
          <div className="lp-ideas-left">
            <div className="lp-card lp-paste">
              <span className="lp-typed" style={{ clipPath: getypt ? 'inset(0 0 0 0)' : 'inset(0 100% 0 0)', transitionDuration: getypt && !stil ? '.9s' : '0s' }}>
                google.com/maps/place/Miradouro+da+Vitória
              </span>
              <span className="lp-btn primary small" style={{ transform: f === 2 && !stil ? 'scale(.93)' : 'none' }}>
                Toevoegen
              </span>
            </div>
            <div className="lp-card lp-idea lp-move" style={toon(f, 2)}>
              <img src="/home/uitzicht.jpg" alt="Uitzicht over de huizen van Porto en de rivier bij avondzon" loading="lazy" />
              <div>
                <div className="lp-idea-title">
                  <span className="lp-stars" aria-hidden>
                    ★★★
                  </span>
                  <strong>Miradouro da Vitória</strong>
                  <span aria-hidden>📍</span>
                </div>
                <span className="muted">Porto, uitzicht, 1 u</span>
                <span className="lp-fits">Past op dag 1, 2 en 3</span>
              </div>
            </div>
          </div>
          <div className="lp-days">
            {[
              ['1', 'za 12 juni', 78, ['Aankomst', 'Eten aan de Douro']],
              ['2', 'zo 13 juni', f >= 4 ? 76 : 64, ['Livraria Lello']],
              ['3', 'ma 14 juni', 90, ['Serralves-park', 'Casa da Música']],
            ].map(([n, d, pct, items]) => (
              <div key={n as string} className="lp-day" style={{ outlineColor: n === '2' && f >= 3 && f < 5 ? 'var(--accent)' : 'transparent' }}>
                <div>
                  <strong>Dag {n}</strong>
                  <span className="muted">{d}</span>
                </div>
                <div className="lp-bar">
                  <i style={{ width: `${pct}%` }} />
                </div>
                {(items as string[]).map((t) => (
                  <div key={t} className="lp-slot">
                    {t}
                  </div>
                ))}
                {n === '2' && (
                  <div className="lp-slot landed lp-move" style={toon(f, 3, -60, 0)}>
                    <img src="/home/uitzicht.jpg" alt="" loading="lazy" />
                    <div>Miradouro da Vitória</div>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="lp-wrap lp-split">
        <div className="lp-card lp-plan lp-scroll-in">
          <div className="lp-plan-head">
            <strong className="lp-big">5</strong>
            <div>
              <b>Woensdag 16 juni</b>
              <span className="muted">Lissabon, 🌤️ 26°</span>
            </div>
            <div className="lp-load">
              <div className="lp-bar">
                <i style={{ width: `${dagPct}%` }} />
              </div>
              {f >= 4 ? 6 : f >= 2 ? 4 : 2} / 9 u
            </div>
          </div>
          {[
            ['09:00', 'Kasteel São Jorge', '2 u', 0],
            ['', '🚶 12 min lopen', '', 1],
            ['11:15', 'Dwalen door Alfama', '2 u', 2],
            ['', '🚋 25 min met de tram', '', 3],
            ['14:00', 'Toren van Belém', '1,5 u', 4],
          ].map(([t, naam, duur, i]) =>
            t ? (
              <div key={naam as string} className="lp-plan-row lp-move" style={toon(f, i as number, 0, 22)}>
                <strong>{t}</strong>
                <span>{naam}</span>
                <span className="muted">{duur}</span>
              </div>
            ) : (
              <div key={naam as string} className="lp-plan-move lp-move" style={toon(f, i as number, 0, 22)}>
                {naam}
              </div>
            ),
          )}
        </div>
        <div className="lp-head">
          <h2>Een dag die ook echt klopt</h2>
          <p>Verre rekent de reistijd tussen je plekken mee, waarschuwt als een dag te vol raakt en zegt het als iets dicht is. Het weer staat erbij.</p>
        </div>
      </section>

      <section className="lp-band">
        <div className="lp-wrap">
          <div className="lp-head lp-scroll-in">
            <h2>Van stad naar stad, zonder gaten</h2>
            <p>Verblijven, treinen en vluchten op één lijn. Mis je nog een nacht of een ticket, dan zie je dat meteen.</p>
          </div>
          <div className="lp-route">
            <div className="lp-route-line" aria-hidden>
              <i style={{ width: `${halte * 25}%` }} />
              <span className="lp-pin" style={{ left: `${halte * 25}%` }}>
                <span>{['✈️', '✈️', '🚄', '🚄', '🚗'][halte]}</span>
              </span>
            </div>
            <ol>
              {STOPS.map((s, n) => (
                <li key={s.naam} className={(halte >= n ? 'langs' : '') + (halte === n && !stil ? ' hier' : '')}>
                  <span className="lp-dot" aria-hidden />
                  <div className="lp-stop-photo">
                    {s.foto ? <img src={`/home/${s.foto}.jpg`} alt={s.alt} loading="lazy" /> : <img src="/mark-white.svg" alt="" className="lp-home-mark" />}
                  </div>
                  <div>
                    <strong>{s.naam}</strong>
                    <span>{s.sub}</span>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </section>

      <section className="lp-photo-band">
        <img className="lp-zoom" src="/home/onderweg.jpg" alt="Iemand kijkt bij avondlicht uit over Lissabon" loading="lazy" />
        <div className="lp-veil" aria-hidden />
        <div className="lp-wrap lp-split">
          <div className="lp-head">
            <h2 style={{ maxWidth: '10em' }}>Onderweg weet je wat er komt</h2>
            <p>Tijdens je reis opent Verre op vandaag: wat je nu doet, hoe je er komt en waar je slaapt. Ook zonder internet.</p>
            <ul className="lp-checks">
              {['Tickets en bevestigingen bij de hand', 'Route naar je volgende plek met één tik', 'Je planning in je agenda of als reisgids op papier', 'Een paklijst, zodat de oplader wél meegaat'].map((t) => (
                <li key={t}>
                  <Check kleur="#f6a48c" />
                  <span>{t}</span>
                </li>
              ))}
            </ul>
          </div>
          <div className="lp-phone lp-scroll-in">
            <div className="lp-phone-screen">
              <div className="lp-phone-top">
                <div>
                  <span>Dag 8, Lissabon</span>
                  <b>Zaterdag 19 juni</b>
                </div>
                <strong>{uur(nu)}</strong>
              </div>
              <div className="lp-phone-body">
                <div className="lp-card lp-focus">
                  <span className="lp-label">{bezig ? `Nu, tot ${uur(bezig[1])}` : straks ? `Straks, om ${uur(straks[0])}` : 'Vanavond'}</span>
                  <strong>{focus ? focus[2] : 'Klaar voor vandaag'}</strong>
                  <span className="muted">{focus ? `${uur(focus[0])} – ${uur(focus[1])}` : 'Tijd voor een terrasje'}</span>
                </div>
                <div className="lp-card lp-today">
                  {VANDAAG.map((x) => (
                    <div key={x[2]} className={x[1] <= nu ? 'klaar' : ''}>
                      <span>{uur(x[0])}</span>
                      <span className="lp-strike">{x[2]}</span>
                    </div>
                  ))}
                </div>
                <div className="lp-card lp-night">
                  <strong>🛏️ Vannacht</strong>
                  <span className="muted">Casa do Castelo</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="lp-wrap">
        <div className="lp-head" style={{ marginBottom: 32 }}>
          <h2>Samen plannen, eerlijk delen</h2>
          <p>Voeg je medereizigers toe. Iedereen stemt mee, past mee aan en ziet wie wat heeft betaald.</p>
        </div>
        <div className="lp-together lp-scroll-in">
          <div className="lp-card lp-votes">
            <strong className="lp-card-title">Waar hebben jullie zin in?</strong>
            {[
              { t: 'Surfles in Albufeira', foto: 'surf', alt: 'Surfplank op het strand bij zonsondergang', mensen: [['S', '#3d5a98'], ['N', '#257350'], ['L', '#8a5bb0']], vanaf: 1 },
              { t: 'Fado-avond in Alfama', foto: 'alfama', alt: 'Verlichte tram in een donkere straat in Lissabon', mensen: [['S', '#3d5a98'], ['N', '#257350']], vanaf: 2 },
            ].map((v) => {
              const n = Math.max(0, Math.min(v.mensen.length, f - v.vanaf + 1))
              return (
                <div key={v.t} className="lp-vote">
                  <img src={`/home/${v.foto}.jpg`} alt={v.alt} loading="lazy" />
                  <strong>{v.t}</strong>
                  <span className="lp-faces">
                    {v.mensen.map(([l, k], i) => (
                      <span key={l} className="lp-move" style={toon(f, v.vanaf + i, 0, -18)}>
                        <Avatar letter={l} kleur={k} />
                      </span>
                    ))}
                  </span>
                  <span className="lp-thumb" style={{ transform: !stil && f >= v.vanaf && f <= 3 ? 'scale(1.12)' : 'none' }}>
                    👍 {n}
                  </span>
                </div>
              )
            })}
          </div>
          <div className="lp-card lp-split-costs">
            <strong className="lp-card-title">Wie betaalt wat terug?</strong>
            {[
              ['Sam', 'betaalde het hotel', '€ 420', '#3d5a98', 1],
              ['Noor', 'betaalde het eten', '€ 180', '#257350', 2],
            ].map(([n, t, b, k, i]) => (
              <div key={n as string} className="lp-cost lp-move" style={toon(f, i as number, 0, 22)}>
                <Avatar letter={(n as string)[0]} kleur={k as string} />
                <span>
                  <strong>{n}</strong> {t}
                </span>
                <strong>{b}</strong>
              </div>
            ))}
            <div className="lp-settle lp-move" style={toon(f, 4, 0, 22)}>
              <Check kleur="var(--ok)" />
              <span>
                Noor betaalt <strong>€ 120</strong> aan Sam, en jullie staan quitte.
              </span>
            </div>
          </div>
        </div>
      </section>

      <section className="lp-final">
        <img className="lp-zoom" src="/home/slot.jpg" alt="Een groep reizigers bij een lage zon langs zee" loading="lazy" />
        <div className="lp-final-veil" aria-hidden />
        <div className="lp-final-inner lp-scroll-in">
          <div>
            <h2>Waar ga jij heen?</h2>
            <p>Maak een account en zet vandaag je eerste idee erin.</p>
          </div>
          <a href="#/aanmelden" className="lp-btn light huge">
            Account maken
          </a>
        </div>
      </section>
      <footer className="lp-footer">
        <Wordmark />
        <span>Plan je reis overzichtelijk</span>
        <a href="#ideeen">Wat je kunt doen</a>
        <a href="#/inloggen">Inloggen</a>
      </footer>
    </div>
  )
}
