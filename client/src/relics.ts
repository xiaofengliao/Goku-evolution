// A shared 100-unit drawing grid for the HUD, item artwork and 3D models.
export const starCounts = [1, 2, 3, 4, 5, 6, 7] as const
export type Stars = (typeof starCounts)[number]

export function starLayout(count: Stars) {
  const size = [0, 26, 16, 15, 14, 12.5, 11, 10.5][count]
  const n = Math.min(count, 6)
  const stars = []
  for (let i = 0; i < n; i++) {
    const a = ((i + (count === 4 ? 0.5 : 0)) * 2 * Math.PI) / n - (count === 2 ? Math.PI / 4 : Math.PI / 2)
    const r = count === 1 ? 0 : count === 2 ? 18 : count === 3 ? 20 : 23
    stars.push({ x: 50 + r * Math.cos(a), y: 50 + r * Math.sin(a), size })
  }
  if (count === 7) stars.push({ x: 50, y: 50, size })
  return stars
}

export function orbSVG(count: Stars) {
  const stars = starLayout(count)
    .map(
      ({ x, y, size }) =>
        `<path transform="translate(${x.toFixed(2)} ${y.toFixed(2)}) scale(${size / 100})" d="M0 -100 24 -32 95 -31 38 12 59 81 0 40 -59 81 -38 12 -95 -31 -24 -32Z"/>`,
    )
    .join('')
  return `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 100 100">
    <defs>
      <radialGradient id="amber" cx=".48" cy=".58" r=".56">
        <stop stop-color="#fff47d"/><stop offset=".38" stop-color="#ffb514"/><stop offset=".68" stop-color="#ff8000"/>
        <stop offset=".87" stop-color="#f43f00"/><stop offset=".95" stop-color="#ba2400"/><stop offset="1" stop-color="#ffad04"/>
      </radialGradient>
      <linearGradient id="sun" x2=".14" y2="1">
        <stop stop-color="#fffac2"/><stop offset=".56" stop-color="#ffc64f" stop-opacity=".76"/><stop offset="1" stop-color="#fff1a2" stop-opacity="0"/>
      </linearGradient>
      <linearGradient id="ruby" x2=".16" y2="1">
        <stop stop-color="#ff2714"/><stop offset=".65" stop-color="#db1006"/><stop offset="1" stop-color="#a41000"/>
      </linearGradient>
    </defs>
    <circle cx="50" cy="50" r="48" fill="url(#amber)" stroke="#811e0a" stroke-width="2.5"/>
    <path fill="url(#sun)" d="M7 46C9 14 43 -6 73 12Q92 25 86 44Q52 24 7 55Z"/>
    <path fill="#ffaf00" d="M7 59Q32 105 87 69C76 96 24 107 7 59"/>
    <path fill="#ffef63" d="M29 83Q65 95 89 63Q74 100 29 83"/>
    <g fill="url(#ruby)" stroke="#b72100" stroke-width="3" stroke-linejoin="round">${stars}</g>
    <g fill="#fff">
      <ellipse cx="29" cy="19" rx="14" ry="6" transform="rotate(-33 29 19)"/>
      <ellipse cx="13" cy="36" rx="3.3" ry="5.2" transform="rotate(27 13 36)"/>
      <path d="M79 22L81 29 88 31 81 32 79 40 77 32 71 31 77 29Z"/>
      <ellipse cx="76" cy="77" rx="5" ry="2" transform="rotate(-42 76 77)" opacity=".92"/>
    </g>
  </svg>`
}

export const radarSVG = `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 128 128">
  <defs>
    <linearGradient id="body" x2=".32" y2="1"><stop stop-color="#fff"/><stop offset=".56" stop-color="#e5f6ff"/><stop offset=".61" stop-color="#b4c8dc"/><stop offset=".94" stop-color="#7790af"/><stop offset="1" stop-color="#eaf9ff"/></linearGradient>
    <radialGradient id="tube"><stop stop-color="#97ef63"/><stop offset=".69" stop-color="#49d96a"/><stop offset="1" stop-color="#098460"/></radialGradient>
    <pattern id="grid" width="10" height="10" x="4" y="7" patternUnits="userSpaceOnUse">
      <path d="M0 10V0H10" fill="none" stroke="#085132" stroke-width="1.8"/>
    </pattern>
  </defs>
  <g stroke="#141d33" stroke-width="2.6" fill="url(#body)">
    <path d="M58 6H70V17H58Z"/>
    <rect x="54" y="1.5" width="20" height="7" rx="2"/>
    <circle cx="64" cy="67" r="59"/>
    <circle cx="64" cy="67" r="50" fill="#41617c"/>
    <circle cx="64" cy="67" r="46" fill="url(#tube)"/>
  </g>
  <circle cx="64" cy="67" r="45" fill="url(#grid)"/>
  <path fill="#eaffd7" opacity=".29" d="M22 63A43 43 0 0 1 96 39L30 88Q22 78 22 63"/>
  <path d="M13 59A52 52 0 0 1 49 17" fill="none" stroke="white" stroke-width="4" stroke-linecap="round"/>
  <path d="M64 58L58 72 64 69 70 72Z" fill="#ff3030" stroke="#4e1722" stroke-width="1.5" stroke-linejoin="round"/>
</svg>`

export const imageSource = (svg: string) => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg)
export const orbImages = starCounts.map((n) => imageSource(orbSVG(n)))

// The atlas and the 3D billboard use the same four inward-pointing marks.
export const orbReticle = imageSource(`<svg xmlns="http://www.w3.org/2000/svg" width="192" height="192" viewBox="0 0 100 100">
  <g transform="rotate(12 50 50)" fill="none" stroke-linecap="round" stroke-dasharray="37 13.265">
    <circle cx="50" cy="50" r="32" stroke="#063646" stroke-width="5"/>
    <circle cx="50" cy="50" r="32" stroke="#83fff0" stroke-width="2.6"/>
  </g>
  <path fill="#fff8cc" stroke="#063646" stroke-width="2" stroke-linejoin="round"
    d="M44 5H56L50 18Z M95 44V56L82 50Z M56 95H44L50 82Z M5 56V44L18 50Z"/>
</svg>`)
