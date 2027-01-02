import { parts, capacity, maxCharge, sparesPerPoint, partName, type Gear } from './gear'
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
// The dialog pauses the expedition. Only confirmation changes the inventory.
function refillPicker(dialog: HTMLDialogElement, gear: Gear, hint: (s: string) => void) {
  const limit = gear.refillLimit
  const selected = parts.map(() => 0)
  label(
    el('refillRule'),
    limit
      ? '每 ' + sparesPerPoint + ' 件备件恢复 1 点耐久，可混用。本次最多选 ' + limit + ' 件。'
      : '耐久已满，无需消耗备件。',
  )
  const confirm = el('refillConfirm') as HTMLButtonElement
  const rows = parts.map(({ name, key, color }, i) => {
    const row = document.createElement('div')
    row.style.setProperty('--part', color)
    const minus = document.createElement('button')
    const plus = document.createElement('button')
    const value = document.createElement('b')
    row.innerHTML =
      '<strong>' + key + '</strong><span>' + name + '</span><small>备用 ' + gear.spares[i] + '</small>'
    row.classList.toggle('empty', !gear.spares[i])
    minus.textContent = '−'
    plus.textContent = '+'
    minus.setAttribute('aria-label', '减少' + name)
    plus.setAttribute('aria-label', '增加' + name)
    minus.onclick = () => {
      selected[i]--
      render()
    }
    plus.onclick = () => {
      selected[i]++
      render()
    }
    row.append(minus, value, plus)
    return { row, minus, value, plus }
  })
  function render() {
    const count = selected.reduce((a, b) => a + b, 0)
    rows.forEach(({ row, minus, value, plus }, i) => {
      label(value, String(selected[i]))
      minus.disabled = selected[i] === 0
      plus.disabled = count >= limit || selected[i] >= gear.spares[i]
      row.classList.toggle('used', selected[i] > 0)
    })
    const paired = count % sparesPerPoint === 0
    const valid = count > 0 && paired && count <= limit
    const preview = valid ? ' → ' + (gear.charge + count / sparesPerPoint) : ''
    label(el('refillPreview'), '耐久 ' + gear.charge + preview + ' / ' + maxCharge)
    label(el('refillCount'), '已选 ' + count + ' 件' + (paired ? '' : ' · 再选 1 件'))
    label(confirm, valid ? '恢复 ' + count / sparesPerPoint + ' 点' : '确认恢复')
    confirm.disabled = !valid
  }
  el('materials').replaceChildren(...rows.map((r) => r.row))
  el('refillCancel').onclick = () => dialog.close()
  confirm.onclick = () => {
    const before = gear.charge
    if (!gear.refill(selected)) return
    dialog.close()
    const gain = gear.charge - before
    hint('寻珠仪耐久 +' + gain + ' · 消耗 ' + gain * sparesPerPoint + ' 件备件')
  }
  render()
  dialog.showModal()
}
export function equipmentHud(
  session: () => Expedition | undefined,
  hint: (s: string) => void,
  pauseInput: () => void,
) {
  const dialog = el('refill') as HTMLDialogElement
  let discard = -1,
    until = 0,
    owner: Expedition | undefined
  const rows = parts.map(({ key, name, monster, color }, i) => {
    const row = document.createElement('button')
    row.style.setProperty('--part', color)
    row.innerHTML = '<strong>' + key + '</strong><b>' + name + '</b><em></em>'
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
    const run = session()
    if (!run || run.respawning || run.outcome) return
    const g = run.gear
    discard = -1
    if (g.complete) {
      if (g.spareCount < sparesPerPoint) return
      pauseInput()
      refillPicker(dialog, g, hint)
    } else {
      const used = g.repair()
      if (used.length) hint('寻珠仪已修复 · 耐久已满')
    }
  }
  const buttons = Array.from(document.querySelectorAll<HTMLButtonElement>('#deck [data-skill]'), (button) => {
    const timer = document.createElement('b')
    timer.className = 'cooldown'
    button.append(timer)
    return { button, timer, skill: button.dataset.skill as Skill | 'dig' }
  })
  function update() {
    const run = session()
    if (!run) return
    const g = run.gear
    if (owner !== run || until <= run.elapsed) {
      discard = -1
      owner = run
    }
    label(el('weight'), g.load + '/' + capacity)
    const broken = !g.complete
    const damaged: string[] = []
    const needed: string[] = []
    rows.forEach((row, i) => {
      const failed = !g.installed[i]
      if (failed) {
        damaged.push(parts[i].key)
        if (!g.spares[i]) needed.push(parts[i].key)
      }
      row.classList.toggle('damaged', failed)
      row.classList.toggle('ready', failed && g.spares[i] > 0)
      row.classList.toggle('discard', discard === i)
      label(row.children[2], discard === i ? '确认' : '×' + g.spares[i])
    })
    el('gearState').classList.toggle('broken', broken)
    const meter = el('durability')
    if (meter.hidden !== broken) meter.hidden = broken
    let tip: string
    if (broken) {
      label(el('gearLabel'), '已损坏')
      label(el('gearDetail'), damaged.join(' '))
      tip = needed.length ? '还缺 ' + needed.join(' ') : '备件已齐 · 修复后回满'
    } else {
      label(el('gearLabel'), '耐久 ' + g.charge + '/' + maxCharge)
      label(el('gearDetail'), g.missingCharge ? '还差 ' + g.missingCharge + ' 点' : '已满')
      meter.style.setProperty('--fill', (g.charge * 100) / maxCharge + '%')
      tip = g.missingCharge
        ? g.nextPoint +
          '秒 +1 · ' +
          (g.canRefill ? '可恢复 ' + g.refillLimit / sparesPerPoint + ' 点' : '备件不足')
        : '点零件查看来源'
    }
    const disabled =
      !!run.respawning || !!run.outcome || (broken ? !g.canRepair : g.spareCount < sparesPerPoint)
    if (repair.disabled !== disabled) repair.disabled = disabled
    label(repair, broken ? '修复仪器' : '恢复耐久')
    label(el('packHint'), g.pending === undefined ? tip : '换入 ' + partName(g.pending))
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
  return { dialog, update }
}
