import { cooldown, cost, type Battle, type Action } from './combat'
import { icon, moves } from './icons'
import './style.css'

const pad = (n: number) => String(n).padStart(2, '0')
export const byId = (id: string) => document.getElementById(id)!
const buttonKeys = Object.keys(moves) as (keyof typeof moves)[]
const hud = byId('hud')
hud.innerHTML = `
  <section class="player">
    <div class="meter">
      <strong>凌风</strong><i></i>
      <div class="bar life"><b id="life"></b>${icon('cross')}<span><em id="hp"></em> / 100</span></div>
      <div class="bar power"><b id="power"></b>${icon('bolt')}<span><em id="ki"></em> / 100</span></div>
    </div>
    <div class="portrait"><img alt="" src="/wind.svg" /></div>
  </section>
  <section class="stage">
    <div class="map">${icon('hills')} 赤岩峡谷</div>
    <div class="waves"><i></i>第 <em id="wave">01</em> <span>/ 03</span> 波<i></i></div>
  </section>
  <section class="options">
    <button id="audio" aria-label="关闭音效">${icon('audio')}</button>
    <button id="pause" aria-label="暂停游戏">${icon('pause')}</button>
  </section>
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
      <div class="eyebrow">赤岩峡谷</div>
      <h1></h1>
      <p id="stats"></p>
      <div id="instructions">
        <p class="keyboard">W A S D 移动　空格跳跃　Shift 闪避　Tab 切换目标</p>
        <p class="keyboard">按住左键或 J 连击，右键或 K 发射能量弹，Q 爆气。</p>
        <p class="mobile">左侧摇杆移动，按住连击连续出拳。<br>瞄准键切换目标，双箭头键跳跃。</p>
        <p>能量弹消耗 14 点，爆气消耗 60 点。近战命中可恢复能量。<br>敌人脚下的内圈变亮时闪避，回复 15 点能量并强化下一次近战。</p>
      </div>
      <div class="buttons"><button id="resume">继续战斗</button><button id="retry">重新挑战</button></div>
    </section>
  </div>`

const overlay = byId('overlay')
export function menu(b: Battle, paused: boolean) {
  const open = paused || b.mode === 'won' || b.mode === 'lost'
  overlay.hidden = !open
  byId('pause').innerHTML = icon(paused ? 'play' : 'pause')
  byId('pause').setAttribute('aria-label', paused ? '继续战斗' : '暂停游戏')
  if (!open) return
  overlay.querySelector('h1')!.textContent = paused ? '战斗暂停' : b.mode === 'won' ? '峡谷制霸' : '挑战失败'
  byId('stats').textContent =
    `第 ${b.wave + 1} 波　 · 　击败 ${b.kills} 人　 · 　用时 ${pad(Math.floor(b.elapsed / 60))}:${pad(Math.floor(b.elapsed % 60))}`
  byId('resume').hidden = byId('instructions').hidden = !paused
  overlay.classList.toggle('result', !paused)
}

function updateText(element: Element, value: string) {
  if (element.textContent !== value) element.textContent = value
}

export function refresh(b: Battle, pressed: Set<Action>) {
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
