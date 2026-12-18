/**
 * Het landschap in de header van de homepage: een rivierstad met brug in de merkkleuren.
 * Wordt één keer als SVG-tekst opgebouwd, met een vaste "willekeur" zodat het er altijd hetzelfde uitziet.
 * Bewegende delen hebben een klasse (ls-…) die in landing.css een animatie krijgt.
 */
let seed = 11
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
const WALL = ['#f7f8fc', '#e4e9f6', '#c9d0e2', '#f6d9cf', '#b4c1e2']
const ROOF = ['#e0603f', '#c94f31', '#ee7f5f']

function house(x: number, y: number, w: number, h: number) {
  const wall = WALL[Math.floor(rnd() * WALL.length)]
  const roof = ROOF[Math.floor(rnd() * 3)]
  let s = `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${wall}"/><rect x="${x + w * 0.72}" y="${y}" width="${Math.round(w * 0.28)}" height="${h}" fill="#22396a" opacity=".12"/><path d="M${x - 4} ${y} L${x + w / 2} ${y - 18} L${x + w + 4} ${y} Z" fill="${roof}"/>`
  const raam: Record<string, string> = { '#ffd9a0': '', '#3d5a98': '' }
  for (let r = 0; r < Math.floor((h - 14) / 24); r++)
    for (let c = 0; c < Math.floor((w - 8) / 17); c++) raam[rnd() > 0.72 ? '#ffd9a0' : '#3d5a98'] += `M${x + 8 + c * 17} ${y + 12 + r * 24}h8v12h-8z`
  return s + Object.entries(raam).filter(([, d]) => d).map(([k, d]) => `<path d="${d}" fill="${k}"/>`).join('')
}

function town(x0: number, x1: number, top: (x: number) => number, step: number) {
  let s = ''
  for (let row = 0; row < 4; row++)
    for (let x = x0 - 10 + (row % 2) * 24; x < x1; ) {
      const w = 40 + Math.floor(rnd() * 26)
      const base = Math.round(top(x) + row * step)
      if (x + w < x1 + 14 && base < 385) s += house(x, base, w, Math.min(110, 412 - base))
      x += w + 2
    }
  return s
}

const ROUTE = 'M830 190 Q1030 70 1290 176'
const left = town(-480, 500, (x) => 214 + Math.max(x, 0) * 0.17, 46)
const right = town(960, 1920, (x) => 300 - Math.min(x - 960, 480) * 0.16, 44)
const struts = Array.from({ length: 11 }, (_, i) => {
  const x = 520 + i * 42
  const t = (x - 730) / 230
  return `<path d="M${x} 232 V${Math.round(262 + 120 * t * t)}" stroke="#1b2d57" stroke-width="5"/>`
}).join('')
const waves = Array.from({ length: 42 }, () => {
  const x = Math.floor(rnd() * 2300) - 460
  const y = 432 + Math.floor(rnd() * 120)
  return `<rect x="${x}" y="${y}" width="${30 + Math.floor(rnd() * 70)}" height="3" rx="1.5" fill="#c9d0e2" opacity=".35"/>`
}).join('')
const boat = (x: number, y: number, s: number) =>
  `<g transform="translate(${x} ${y}) scale(${s})"><g class="ls-dobber"><path d="M-4 -78 V0" stroke="#16264a" stroke-width="5"/><path d="M2 -76 Q58 -50 46 -10 H2 Z" fill="#f7f8fc"/><path d="M2 -44 Q40 -36 49 -28 L46 -10 H2 Z" fill="#e0603f"/><path d="M-70 -14 Q-60 16 -20 16 H44 Q74 12 84 -18 Q40 0 -10 -2 Q-50 -2 -70 -14 Z" fill="#16264a"/></g></g>`
// Lagen schuiven mee met de muis (variabelen --mx en --my op de header).
const laag = (n: number, inner: string) =>
  `<g class="ls-laag" style="transform: translate(calc(var(--mx, 0) * ${n}px), calc(var(--my, 0) * ${(n / 3).toFixed(1)}px))">${inner}</g>`

export const HERO_SCENE = `<svg class="landing-scene" viewBox="-480 0 2400 560" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
<defs><linearGradient id="ls-rivier" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5d78b8"/><stop offset="1" stop-color="#22396a"/></linearGradient><mask id="ls-routemasker"><path class="ls-trek" d="${ROUTE}" pathLength="100" fill="none" stroke="#fff" stroke-width="14" stroke-dasharray="100"/></mask></defs>
${laag(-6, '<g class="ls-zon"><circle cx="850" cy="262" r="96" fill="#f6b8a4" opacity=".45"/><circle cx="850" cy="262" r="68" fill="#f0866a"/></g>')}
${laag(-10, '<path d="M-500 300 Q-200 250 0 310 Q220 250 430 300 Q600 340 760 300 Q960 240 1130 290 Q1300 330 1440 280 Q1700 240 1940 300 V560 H-500 Z" fill="#7d92ca"/>')}
<rect x="-500" y="410" width="2440" height="160" fill="url(#ls-rivier)"/>
<ellipse cx="850" cy="440" rx="120" ry="9" fill="#f0866a" opacity=".55"/><ellipse cx="850" cy="466" rx="80" ry="6" fill="#f0866a" opacity=".4"/><ellipse cx="850" cy="488" rx="46" ry="4" fill="#f0866a" opacity=".3"/>
<g class="ls-golf">${waves}</g>
${laag(8, `<g class="ls-tram"><rect x="640" y="196" width="46" height="26" rx="5" fill="#f7f8fc"/><rect x="690" y="196" width="46" height="26" rx="5" fill="#f7f8fc"/><rect x="740" y="196" width="46" height="26" rx="5" fill="#f7f8fc"/><rect x="640" y="212" width="146" height="6" fill="#e0603f"/><path d="M647 202 h32 v8 h-32 Z M697 202 h32 v8 h-32 Z M747 202 h32 v8 h-32 Z" fill="#3d5a98"/></g>
<rect x="440" y="221" width="580" height="13" fill="#1b2d57"/>${struts}<path d="M494 400 Q730 136 966 400" fill="none" stroke="#1b2d57" stroke-width="15"/><rect x="470" y="386" width="520" height="11" fill="#1b2d57"/>`)}
${laag(16, `<path d="M-500 262 H0 Q280 262 520 420 V450 H-500 Z" fill="#34508a"/>${left}<rect x="-500" y="410" width="1028" height="22" fill="#16264a"/>`)}
${laag(16, `<path d="M1940 262 H1440 Q1160 262 940 420 V450 H1940 Z" fill="#34508a"/>${right}<rect x="940" y="410" width="1000" height="22" fill="#16264a"/>`)}
${laag(26, boat(610, 506, 0.95) + boat(905, 474, 0.6))}
<path d="${ROUTE}" fill="none" stroke="#fff" stroke-width="3.5" stroke-dasharray="2 13" stroke-linecap="round" mask="url(#ls-routemasker)"/>
<g class="ls-vlieg" style="offset-path: path('${ROUTE}')"><path d="M24 0 Q24 -5 14 -5 H4 L-10 -22 H-16 L-9 -5 H-19 L-25 -12 H-29 L-26 0 L-29 12 H-25 L-19 5 H-9 L-16 22 H-10 L4 5 H14 Q24 5 24 0 Z" fill="#fff"/></g>
</svg>`
