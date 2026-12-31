import { cooldown, cost, type Battle, type Action } from './combat'
import { icon, moves } from './icons'
import { imageSource, orbImages, radarSVG, starCounts } from './relics'
import './style.css'

const pad = (n: number) => String(n).padStart(2, '0')
export const byId = (id: string) => document.getElementById(id)!
const buttonKeys = Object.keys(moves) as (keyof typeof moves)[]
const hud = byId('hud')
const orbs = starCounts.map((n) => `<img src="${orbImages[n - 1]}" alt="${n}星球" />`).join('')
hud.innerHTML = `
  <section class="player">
    <div class="meter">
      <strong>孙悟空</strong><i></i>
      <div class="bar life"><b id="life"></b>${icon('cross')}<span><em id="hp"></em> / 100</span></div>
      <div class="bar power"><b id="power"></b>${icon('bolt')}<span><em id="ki"></em> / 100</span></div>
    </div>
    <div id="collection"><div>${orbs}</div><span><em id="count">0</em> / 7</span></div>
    <button id="character" class="portrait" aria-label="查看孙悟空模型" title="查看角色 (C)"><img alt="" src="/goku.png" /></button>
  </section>
  <section class="stage">
    <div class="map" id="map"></div>
    <div class="waves"><i></i>第 <em id="wave">01</em> <span>/ 03</span> 波<i></i></div>
  </section>
  <section class="options">
    <button id="audio" aria-label="关闭音效">${icon('audio')}</button>
    <button id="pause" aria-label="暂停游戏">${icon('pause')}</button>
  </section>
  <div id="radar" role="img" aria-label="寻珠雷达">
    <img alt="" src="${imageSource(radarSVG)}"/>
    ${starCounts.map((n) => `<i hidden id="signal-${n}"></i>`).join('')}
  </div>
  <div id="perfect" hidden>极限闪避 <small>追击强化</small></div>
  <div id="combo" hidden><em></em> 连击</div>
  <div id="next" hidden>击破！<small>下一波即将到来</small></div>
  <section class="guide">
    <div><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd>移动</div>
    <div><kbd>Space</kbd>跳跃</div>
    <div><kbd>Tab</kbd>切换目标</div>
  </section>
  <div id="stick"><div></div></div>
  <section class="moves">
    <button class="touch" data-action="jump" aria-label="跳跃">${icon('jump')}</button>
    <button class="touch" id="lock" aria-label="切换目标">${icon('lock')}</button>
    ${buttonKeys
      .map((action) => {
        const { name, key, tint, path } = moves[action]
        return `<div class="skill" style="--tint:${tint}">
        <button aria-label="${name}" data-action="${action}" id="${action}">
          <div class="tile"><svg aria-hidden="true" viewBox="0 0 64 64">${path}</svg><b></b></div>
          <kbd>${key}</kbd>
        </button><strong>${name}</strong>
      </div>`
      })
      .join('')}
  </section>
  <div id="damage"></div>
  <div id="overlay" hidden>
    <section class="dialog">
      <div class="eyebrow" id="location"></div>
      <h1></h1>
      <div id="prize">${orbs}</div>
      <p id="stats"></p>
      <div id="instructions">
        <p class="keyboard">W A S D 移动　空格跳跃　Shift 闪避　Tab 切换目标</p>
        <p class="keyboard">按住左键或 J 连击，右键或 K 发射能量弹，Q 爆气。</p>
        <p class="mobile">左侧摇杆移动，按住连击连续出拳。<br>瞄准键切换目标，双箭头键跳跃。</p>
        <p>雷达上的亮点代表携带龙珠的对手，击败他们即可收集龙珠。</p>
        <p>能量弹消耗 14 点，爆气消耗 60 点。近战命中可恢复能量。<br>敌人脚下的内圈变亮时闪避，回复 15 点能量并强化下一次近战。</p>
      </div>
      <div class="buttons"><button id="resume">继续战斗</button><button id="retry">重新挑战</button><button id="switch"></button></div>
    </section>
  </div>`

const overlay = byId('overlay')
let title = ''
export function stageInfo(tournament: boolean) {
  const name = tournament ? '武道会擂台' : '赤岩峡谷'
  const badge = tournament ? `<img alt="" src="${orbImages[3]}"/>` : icon('hills')
  byId('map').innerHTML = badge + name
  byId('location').textContent = name
  byId('game').setAttribute('aria-label', name + '格斗场')
  byId('switch').textContent = tournament ? '切换到赤岩峡谷' : '切换到武道会'
  document.title = '裂空 · ' + name
  title = tournament ? '武道会冠军' : '峡谷制霸'
}
export function menu(b: Battle, paused: boolean) {
  const open = paused || b.mode === 'won' || b.mode === 'lost'
  overlay.hidden = !open
  byId('pause').innerHTML = icon(paused ? 'play' : 'pause')
  byId('pause').setAttribute('aria-label', paused ? '继续战斗' : '暂停游戏')
  if (!open) return
  overlay.querySelector('h1')!.textContent = paused ? '战斗暂停' : b.mode === 'won' ? title : '挑战失败'
  byId('prize').hidden = b.mode !== 'won'
  byId('switch').hidden = !paused
  byId('stats').textContent =
    `龙珠 ${b.collected.size} / 7　 · 　击败 ${b.kills} 人　 · 　用时 ${pad(Math.floor(b.elapsed / 60))}:${pad(Math.floor(b.elapsed % 60))}`
  byId('resume').hidden = byId('instructions').hidden = !paused
  overlay.classList.toggle('result', !paused)
}

function updateText(element: Element, value: string) {
  if (element.textContent !== value) element.textContent = value
}

const slots = byId('collection').querySelectorAll('img')
const signals = starCounts.map((n) => byId('signal-' + n))

export function pickup(stars: number, x: number, y: number) {
  const slot = slots[stars - 1]
  const dest = slot.getBoundingClientRect()
  const dx = x - dest.x - dest.width / 2,
    dy = y - dest.y - dest.height / 2
  const flying = slot.cloneNode() as HTMLImageElement
  flying.className = 'pickup'
  flying.style.cssText = `left:${dest.x}px;top:${dest.y}px;width:${dest.width}px`
  hud.appendChild(flying)
  const flight = flying.animate(
    [
      { transform: `translate(${dx}px,${dy}px) scale(0.6)` },
      { transform: `translate(${dx}px,${dy - 50}px) scale(2.3)`, offset: 0.32 },
      { transform: 'scale(1)' },
    ],
    { duration: 570, easing: 'ease-in-out' },
  )
  flight.onfinish = () => flying.remove()
  slot.animate(
    [
      { opacity: 0.24, offset: 0 },
      { opacity: 0.24, offset: 0.74 },
      { opacity: 1, filter: 'brightness(2.8)', offset: 0.82 },
      { opacity: 1, filter: 'none' },
    ],
    680,
  )
}

function radar(b: Battle, heading: number) {
  const c = Math.cos(heading),
    s = Math.sin(heading)
  for (const n of starCounts) {
    const dot = signals[n - 1]
    const enemy = b.enemies.find((f) => f.orb === n)
    dot.hidden = !enemy
    if (!enemy) continue
    const x = enemy.x - b.player.x,
      z = enemy.z - b.player.z
    const scale = 32 / Math.max(11, Math.hypot(x, z))
    dot.style.left = 50 + (x * c + z * s) * scale + '%'
    dot.style.top = 52.34 + (z * c - x * s) * scale + '%'
    dot.classList.toggle('selected', enemy === b.target)
  }
}
export function refresh(b: Battle, pressed: Set<Action>, heading: number) {
  radar(b, heading)
  updateText(byId('count'), String(b.collected.size))
  for (const n of starCounts) slots[n - 1].classList.toggle('found', b.collected.has(n))
  byId('life').style.width = b.player.hp + '%'
  byId('power').style.width = b.energy + '%'
  updateText(byId('hp'), String(b.player.hp))
  updateText(byId('ki'), String(Math.floor(b.energy)))
  updateText(byId('wave'), pad(b.wave + 1))
  byId('perfect').hidden = !(b.counter > 0 && b.mode === 'playing' && !b.intermission)
  byId('combo').hidden = b.combo < 2
  const counter = byId('combo').firstElementChild!
  if (counter.textContent !== b.combo + '×') {
    counter.textContent = b.combo + '×'
    if (b.combo > 1)
      byId('combo').animate([{ scale: 1.32 }, { scale: 1 }], { duration: 180, easing: 'ease-out' })
  }
  byId('next').hidden = !b.intermission
  for (const k of buttonKeys) {
    const button = byId(k)
    const notEnough = (k === 'burst' || k === 'shot') && b.energy < cost[k]
    button.classList.toggle('empty', notEnough)
    button.classList.toggle('pressed', pressed.has(k))
    const timer = button.querySelector('b')!
    timer.style.height =
      (100 * b.cd[k]) / (k === 'punch' ? b.player.duration || cooldown.punch : cooldown[k]) + '%'
    updateText(timer, notEnough ? '能量不足' : b.cd[k] > 0.55 ? b.cd[k].toFixed(1) : '')
  }
}
