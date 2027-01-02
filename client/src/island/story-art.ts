// Inked backgrounds stay sharp in both portrait and landscape, including offline.
const repeat = (n: number, fn: (i: number) => string) => Array.from({ length: n }, (_, i) => fn(i)).join('')
export function scenery() {
  const cloud = (x: number, y: number, s: number) => `<g transform="translate(${x} ${y}) scale(${s})">
 <path fill="#ffeec4" d="M-262 10 L-141 3 Q-137-15-119-9 C-101-42-81-32-70-26 C-73-66-15-84 6-51 C33-63 48-39 47-26 Q80-37 94-12 Q119-20 125-3 L246 7 111 13 -41 18Z"/>
 <path fill="#fffdf4" d="M-123-5 Q-101-39-73-18 C-67-36-60-34-51-36 Q-58-70-23-67 Q-57-65-68-29 Q-100-43-123-5 M-31-47 Q6-81 29-39 Q8-47-2-34 Q-8-52-31-47 M68-18 Q89-18 97-6 L71-8Z"/>
 <path fill="#f4be92" d="M-115 8 Q-59-4-18 6 Q-5-14 21-5 Q25-23 43-19 Q39-11 53-8 L112 10 -53 15Z"/></g>`
  const hills = (y: number, color: string, haze: string, shift: number) =>
    repeat(14, (i) => {
      const x = i * 136 - 70 + shift,
        h = (Math.sin(i * 7.62 + shift) + 1.85) * 60
      return `<g transform="translate(${x},${y}) scale(1,${h / 105})">
   <path fill="${color}" d="M-129 15Q-54-23-47-77Q-45-103-15-109Q6-129 24-102Q40-104 45-73Q56-31 133 15Z"/>
   <path fill="${haze}" d="M-95-3Q-49-33-45-88Q-37-99-17-103L-1-112Q16-114 20-103L-2-98 -9-74 -15-80 -44-27 -35-58Z"/></g>`
    })
  return `<svg viewBox="0 0 1600 920" preserveAspectRatio="xMidYMid slice">
  <defs>
   <linearGradient id="skyDay" x2="0" y2="1"><stop stop-color="#1578b6"/><stop offset=".44" stop-color="#5dd7e5"/><stop offset=".71" stop-color="#ffeebc"/></linearGradient>
   <linearGradient id="seaDay" x2="0" y2="1"><stop stop-color="#8aefdd"/><stop offset="1" stop-color="#137c9a"/></linearGradient>
  </defs>
  <path fill="url(#skyDay)" d="M0 0H1600V920H0Z"/>
  <g transform="translate(1154 382)">
    ${repeat(22, (i) => `<path fill="#ffe5a5" opacity=".17" transform="rotate(${(360 * i) / 22})" d="M0 0L-65-1140H48Z"/>`)}
    <circle r="303" fill="#ffe899"/><circle r="290" fill="#ffb441"/><circle r="274" fill="#ff9746"/>
    ${repeat(8, (i) => `<path fill="#ffbf50" d="M-250 ${i * 24 + 27}h500l-380 6Z"/>`)}
  </g>
  ${cloud(694, 202, 0.67)}${cloud(1444, 245, 0.9)}${cloud(788, 416, 0.92)}${cloud(1289, 487, 1.37)}
  ${hills(628, '#64bcbc', '#c6d495', 96)}${hills(684, '#2b909a', '#75c490', 0)}
  <path fill="url(#seaDay)" d="M0 691H1600V920H0Z"/>
  ${repeat(100, (i) => `<path fill="#fff1b7" opacity="${0.24 + 0.18 * (i % 4)}" d="M${(i * 473) % 1600} ${695 + ((i * 61) % 213)}l${((i * 83) % 160) + 7} -4 -30 6Z"/>`)}
  ${cloud(1594, 810, 1.54)}${cloud(644, 746, 0.74)}
  <g fill="#fffce1">${repeat(39, (i) => `<path transform="translate(${(67 * i) % 1600},${(83 * i) % 610}) scale(${(i % 4) / 5 + 0.3})" d="M0-13L3-3L11 0 2 2 0 12 -2 2 -10 0 -2-2Z"/>`)}</g>
 </svg>`
}

function dinner() {
  const rice = repeat(
    16,
    (i) =>
      `<circle fill="#fff9d6" stroke="none" r="14" cx="${100 + 35 * Math.cos(i * 1.63)}" cy="${130 + 27 * Math.sin(i * 1.63)}"/>`,
  )
  const dumplings = repeat(
    4,
    (i) => `<g transform="translate(${140 + 56 * i} ${221 - (i % 2) * 9}) rotate(-12)">
   <path fill="#f4b665" d="M-26 0Q-21-35 0-30Q22-31 28 1Q0 17-26 0Z"/>
   <path fill="#fff3c4" d="M-26 0Q-17-29-10-23Q-3-40 4-25Q16-26 21-9L1-3Z"/>
   <path stroke-width="2" d="m-10-22 6 11m9-12 4 10"/></g>`,
  )
  return `<ellipse cx="222" cy="221" rx="196" ry="49" fill="#b73626"/>
 <g fill="none" stroke="#fffdeb" stroke-width="8">${repeat(3, (i) => `<path d="M${132 + i * 78} 102q12-19 0-33t2-27"/>`)}</g>
 <ellipse cx="307" cy="172" rx="106" ry="38" fill="#91d3d8"/><ellipse cx="307" cy="164" rx="104" ry="28" fill="#fffdf0"/>
 <path fill="#4ca951" d="M221 172Q175 119 233 142Q227 99 270 143Q312 112 326 142Q358 109 385 156Q372 187 221 172Z"/>
 <g transform="rotate(-20 301 134)">
 <path fill="#fff5d4" d="M334 114L391 113Q401 94 411 106Q422 115 413 123Q419 135 405 140Q393 142 390 128L335 130Z"/>
 <path fill="#b6371f" d="M219 123C220 63 307 51 351 100Q367 128 332 154Q276 193 237 161Z"/>
 <path fill="#ee7930" stroke="none" d="M226 120C229 76 305 56 341 99Q329 106 308 101Q261 140 226 120"/>
 <path stroke="#ffce70" stroke-width="9" d="M245 107Q257 87 285 88"/>
 <path fill="none" stroke="#782517" stroke-width="6" d="M284 116l21 11m-4-25 23 9m-63 17 21 11"/></g>
 <path fill="#fff8e4" d="M77 190H137V217H77Z"/>
 <path fill="#418abc" d="M32 149H175Q163 214 99 209Q42 207 32 149Z"/>
 <ellipse cx="103" cy="145" rx="72" ry="19" fill="#d9f3e8"/>
 <path fill="#fff9d6" d="M40 146Q34 127 49 123Q48 102 68 105Q81 79 97 95Q115 81 127 101Q148 99 149 119Q165 121 164 146Q99 169 40 146Z"/>${rice}
 <path fill="none" stroke="#fff" stroke-width="6" d="M47 170Q98 192 160 170"/>
 <ellipse cx="227" cy="234" rx="130" ry="27" fill="#d9f3e8"/>${dumplings}
 <path fill="none" stroke="#952820" stroke-width="7" d="M314 260L436 182M345 263L441 198"/>`
}
export function giftArt(score: number) {
  const graphic =
    score < 3
      ? `<g transform="translate(225 152) rotate(12)"><circle r="103" fill="#e8ddd2"/><circle r="89" fill="#122941"/>${repeat(3, (i) => `<circle r="${25 + i * 25}" stroke="#419284" stroke-width="2" fill="none"/>`)}
 <path d="M0-88V88M-87 0H87" stroke="#419284" stroke-width="2"/>
 <text y="43" font-size="122" font-weight="900" text-anchor="middle" fill="#ffa338" stroke="#441723">?</text></g>`
      : score === 3
        ? `<g transform="rotate(-12 225 150)"><path d="M80 104L225 32 370 104V246H80Z" fill="#ffab27"/><path d="M114 61H336V214H114Z" fill="#fff9d4"/>
 <path stroke="#d08a59" stroke-width="8" d="M149 91H292M149 116H235"/>
 <path d="M80 104L225 192 370 104V246H80Z" fill="#ffce53"/><path d="M80 246L219 164Q226 161 232 164L370 246" fill="#ffd856"/><circle cx="225" cy="177" r="34" fill="#ec402a"/><path d="M225 154L232 168 247 171 236 181 239 197 225 189 211 197 214 181 203 171 218 168Z" fill="#fff199" stroke="none"/></g>`
        : score === 4
          ? `<g transform="translate(225 116) rotate(10)"><path d="M-60 32L-108 151 -52 125 -18 161 8 73 32 167 60 131 109 153 51 24Z" fill="#ec421c"/><circle r="96" fill="#ec8c14"/><circle r="84" fill="#ffdf5d"/><circle r="68" fill="#fff7cd"/><text text-anchor="middle" y="37" stroke-width="2" font-size="108" font-weight="900" fill="#21172f">龟</text></g>`
          : score === 5
            ? `<g transform="rotate(-19 225 153)"><circle cx="225" cy="153" r="99" fill="#984bcc"/>
 <path d="M143 108Q192 61 264 85M168 126Q222 106 303 122" fill="none" stroke="#d590fa" stroke-width="14"/>
 <path d="M125 121C-123 144 127 248 393 171Q515 131 324 113C562 211 -25 167 125 121Z" fill="#ffe777"/>
 <circle cx="343" cy="64" r="28" fill="#fda952"/><circle cx="77" cy="204" r="16" fill="#ff866e"/></g>`
            : dinner()
  return `<svg viewBox="0 0 450 286" role="img" stroke-linecap="round" stroke-linejoin="round" stroke="#281832" stroke-width="5" fill="none">${graphic}</svg>`
}

// Mountains seen through evening mist. The two shores frame the foreground ledge.
export function nightSky() {
  const hills = (y: number, offset: number, ink: string, light: string) =>
    repeat(15, (i) => {
      const x = i * 111 - 50 + offset,
        peak = (0.75 + 0.31 * Math.sin(i * 4.7 + offset)) * (0.32 + Math.abs(x - 800) / 520)
      return `<g transform="translate(${x} ${y}) scale(1 ${peak})">
      <path fill="${ink}" d="M-140 35Q-85-4-55-92L-41-110Q-28-188-15-175L-2-190L17-184Q27-187 37-145L54-132Q68-42 140 35V640H-140Z"/>
      <path fill="${light}" d="M-74-43L-40-108Q-25-174-14-167L-2-190L17-184L1-176L-5-154L-19-147L-29-118L-30-77L-39-90Z"/>
    </g>`
    })
  return `<svg aria-hidden="true" viewBox="0 0 1600 900" preserveAspectRatio="none">
    ${repeat(240, (i) => `<circle cx="${(i * 787 + i * i * 137) % 1600}" cy="${(i * 129 + i * i * 13) % 648}" r="${0.62 + (i % 4) * 0.29}" fill="#f9f7ce" opacity="${0.35 + (i % 6) * 0.12}"/>`)}
    ${repeat(21, (i) => `<path transform="translate(${(i * 587 + 175) % 1600} ${(i * 193 + 42) % 582}) scale(${0.46 + (i % 3) * 0.23})" fill="#ffedb8" d="M0-11L1-1 8 0 1 1 0 11 -1 1 -8 0 -1-1Z"/>`)}
    ${hills(703, 0, '#376393', '#6c9ebc')}
    ${hills(771, -35, '#253969', '#407399')}
    ${repeat(18, (i) => `<path transform="translate(${(i * 423) % 1600} ${595 + i * 12})" d="M-305 5Q-216 0-144-3Q-102-17-63-9Q-38-30 20-13Q87-7 86-3L262 7L43 5L-36 12Z" fill="#a5e5e5" opacity=".14"/>`)}
    ${hills(910, 24, '#121f47', '#203760')}
  </svg>`
}
