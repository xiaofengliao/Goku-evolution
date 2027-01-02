import { parts } from './gear'
import { skills, type Skill } from './techniques'
import { species } from './creatures'
import type { Expedition } from './exploration'
import './techniques.css'

export const shortcut = (code: string) =>
  skills.find((_, i) => code === 'Digit' + (i + 1) || code === 'Numpad' + (i + 1))
const el = (id: string) => document.getElementById(id)!
function label(node: Element, text: string) {
  if (node.textContent !== text) node.textContent = text
}
export function equipmentHud(session: () => Expedition | undefined) {
  const instrument = el('instrument')
  const missing = el('missingParts')
  const rows = parts.map(({ key, name, monster, color }) => {
    const row = document.createElement('li')
    row.style.setProperty('--part', color)
    row.innerHTML =
      '<strong>' + key + '</strong><b>' + name + '</b><span>击败' + species[monster].name + '</span>'
    missing.append(row)
    return row
  })
  const buttons = Array.from(document.querySelectorAll<HTMLButtonElement>('#deck [data-skill]'), (button) => {
    const timer = document.createElement('b')
    timer.className = 'cooldown'
    button.append(timer)
    return { button, timer, skill: button.dataset.skill as Skill | 'dig' }
  })
  function update() {
    const run = session()
    if (!run) return
    const gear = run.gear
    let count = 0
    rows.forEach((row, i) => {
      const needed = gear.needs(i)
      if (needed) count++
      if (row.hidden === needed) row.hidden = !needed
    })
    if (missing.hidden !== gear.complete) missing.hidden = gear.complete
    instrument.classList.toggle('broken', !gear.complete)
    label(el('gearState'), gear.complete ? '完好' : '缺 ' + count + ' 件')
    for (const { button, timer, skill } of buttons) {
      const left = Math.ceil(skill === 'dig' ? run.digReady - run.elapsed : run.cooldown(skill))
      const disabled = left > 0 || !!run.respawning || run.stunned || run.channeling
      if (button.disabled !== disabled) button.disabled = disabled
      label(timer, left > 0 ? String(left) : '')
    }
    const n = run.signal
    el('dig').classList.toggle('hot', n === 5)
    el('detector').classList.toggle('active', n > 0)
    label(el('signal'), n === 5 ? '可以挖掘' : n ? '信号 ' + n + '/5' : '无信号')
    for (const [i, node] of Array.from(el('bars').children).entries()) node.classList.toggle('lit', i < n)
  }
  return { update }
}
