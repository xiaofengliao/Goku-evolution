import { parts, capacity, maxCharge, recharge, sparesPerPoint, partName, type Gear } from './gear'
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
  const cost = gear.refillCost
  const selected = parts.map(() => 0)
  // If there is only one valid mix, let the player confirm it immediately.
  if (gear.spareCount === cost || gear.spares.filter(Boolean).length === 1)
    gear.spares.forEach((n, i) => (selected[i] = Math.min(cost, n)))
  label(el('refillPreview'), gear.charge + ' → ' + maxCharge)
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
      plus.disabled = count >= cost || selected[i] >= gear.spares[i]
      row.classList.toggle('used', selected[i] > 0)
    })
    label(el('refillCount'), '已选 ' + count + ' / ' + cost + ' 件')
    confirm.disabled = count !== cost
  }
  el('materials').replaceChildren(...rows.map((r) => r.row))
  el('refillCancel').onclick = () => dialog.close()
  confirm.onclick = () => {
    if (!gear.refill(selected)) return
    dialog.close()
    hint('寻珠仪耐久已满 · 消耗 ' + cost + ' 件备件')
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
    const run = session()
    if (!run || run.respawning || run.outcome) return
    const g = run.gear
    discard = -1
    if (g.complete) {
      if (!g.canRefill) return
      pauseInput()
      refillPicker(dialog, g, hint)
    } else {
      const used = g.repair()
      if (used.length)
        hint(
          '已装回 ' +
            used.map((i) => parts[i].key).join('、') +
            (g.complete ? ' · 寻珠仪耐久已满' : ' · 仍有缺件'),
        )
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
    label(
      el('gearState'),
      '耐久 ' +
        g.charge +
        '/' +
        maxCharge +
        '　' +
        (!g.complete ? '缺件' : g.nextPoint ? g.nextPoint + 's +1' : '完好'),
    )
    el('durability').style.setProperty('--fill', (g.charge * 100) / maxCharge + '%')
    rows.forEach((row, i) => {
      row.classList.toggle('missing', !g.installed[i])
      row.classList.toggle('discard', discard === i)
      label(row.children[2], g.installed[i] ? '装' : '缺')
      label(row.children[3], discard === i ? '确认' : '×' + g.spares[i])
    })
    const disabled = !!run.respawning || !!run.outcome || !(g.complete ? g.canRefill : g.canRepair)
    if (repair.disabled !== disabled) repair.disabled = disabled
    let action = '耐久已满',
      tip = '点零件查看来源'
    if (!g.complete) {
      action = '修复寻珠仪'
      tip =
        '缺 ' +
        parts
          .filter((_, i) => !g.installed[i])
          .map((p) => p.key)
          .join(' ')
    } else if (g.refillCost) {
      const maxPoints = Math.floor((capacity - parts.length) / sparesPerPoint)
      const waitPoints = maxCharge - g.charge - maxPoints
      action = '补满需 ' + g.refillCost + ' 件'
      if (waitPoints > 0) {
        const wait = g.nextPoint + (waitPoints - 1) * recharge
        tip = wait + ' 秒后需 ' + maxPoints * sparesPerPoint + ' 件'
      } else if (g.canRefill) {
        action = '补满耐久'
        tip = '任选 ' + g.refillCost + ' 件备件'
      } else tip = '还差 ' + (g.refillCost - g.spareCount) + ' 件备件'
    }
    label(repair, action)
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
