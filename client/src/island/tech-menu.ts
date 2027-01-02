import { parts, capacity, partName } from './gear'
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
export function equipmentHud(session: () => Expedition | undefined, hint: (s: string) => void) {
  let discard = -1,
    until = 0,
    owner: Expedition | undefined
  const rows = parts.map(({ key, name, monster, color }, i) => {
    const row = document.createElement('button')
    row.style.setProperty('--part', color)
    row.innerHTML = '<strong>' + key + '</strong><b>' + name + '</b><span></span><em></em>'
    row.title = species[monster].name + '掉落 · 点击管理备件'
    row.onclick = () => {
      const run = session()
      if (!run || run.respawning) return
      const g = run.gear
      if (!g.spares[i]) return hint(partName(i) + ' · 击败' + species[monster].name + '获得')
      if (discard === i && until > run.elapsed) {
        const pending = g.pending
        g.discard(i)
        discard = -1
        hint(pending === undefined ? '丢弃 ' + name : '换入 ' + partName(pending))
      } else {
        discard = i
        until = run.elapsed + 3
        hint('再次点击' + name + (g.pending === undefined ? '丢弃一件备件' : '换入 ' + partName(g.pending)))
      }
    }
    el('parts').append(row)
    return row
  })
  const repair = el('repair') as HTMLButtonElement
  repair.onclick = () => {
    const g = session()?.gear
    if (!g) return
    discard = -1
    hint(
      '已装回 ' +
        g
          .repair()
          .map((i) => parts[i].key)
          .join('、') +
        (g.complete ? ' · 神识已恢复' : ''),
    )
  }
  const buttons = Array.from(document.querySelectorAll<HTMLButtonElement>('#deck [data-skill]'), (button) => {
    const timer = document.createElement('b')
    timer.className = 'cooldown'
    button.append(timer)
    return { button, timer, skill: button.dataset.skill as Skill | 'dig' }
  })
  return () => {
    const run = session()
    if (!run) return
    const g = run.gear
    if (owner !== run || until <= run.elapsed) {
      discard = -1
      owner = run
    }
    label(el('weight'), g.load + '/' + capacity)
    label(
      el('gearState'),
      '耐久 ' + g.charge + '/10　' + (!g.complete ? '缺件' : g.nextPoint ? g.nextPoint + 's +1' : '完好'),
    )
    el('durability').style.setProperty('--fill', g.charge * 10 + '%')
    rows.forEach((row, i) => {
      row.classList.toggle('missing', !g.installed[i])
      row.classList.toggle('discard', discard === i)
      label(row.children[2], g.installed[i] ? '装' : '缺')
      label(row.children[3], discard === i ? '确认' : '×' + g.spares[i])
    })
    repair.disabled = !g.canRepair || !!run.respawning
    label(el('packHint'), g.pending === undefined ? '点零件查看来源' : '换入 ' + partName(g.pending))
    for (const { button, timer, skill } of buttons) {
      const left = Math.ceil(skill === 'dig' ? run.digReady - run.elapsed : run.cooldown(skill))
      const disabled = left > 0 || !!run.respawning || run.channeling
      if (button.disabled !== disabled) button.disabled = disabled
      label(timer, left > 0 ? String(left) : '')
    }
    const n = run.signal
    el('dig').classList.toggle('hot', n === 5)
    el('detector').classList.toggle('active', n > 0)
    label(el('signal'), n === 5 ? '可以挖掘' : n ? '信号 ' + n + '/5' : '无信号')
    for (const [i, node] of Array.from(el('bars').children).entries()) node.classList.toggle('lit', i < n)
  }
}
