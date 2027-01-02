import { cloudCharge } from './techniques'
import { fullHp, pickupSeconds, type Expedition } from './exploration'
import { rhinoDamage } from './encounters'
import { orbs } from './plan'
import type { Clue, ClueKind } from './clues'
import './quest.css'

const el = (id: string) => document.getElementById(id)!
function label(element: Element, text: string) {
  if (element.textContent !== text) element.textContent = text
}

export function questUi(
  getRun: () => Expedition | undefined,
  pause: () => void,
  focus: (clue: Clue) => void,
) {
  const dialog = el('intel') as HTMLDialogElement
  const choices = el('clueChoice')
  const list = el('clueList')
  const dismiss = el('dismissClues')
  const pickup = el('pickup')
  const damage = el('damage')
  const health = el('health')
  const fallen = el('fallen')

  function show() {
    const run = getRun()
    if (!run) return
    pause()
    choices.hidden = !run.offer
    dismiss.hidden = list.hidden = run.offer
    el('intelTitle').textContent = run.offer ? '选一条寻珠线索' : '龙珠线索'
    el('intelHelp').textContent = run.offer
      ? '两条线索指向同一颗龙珠，只能选一条。'
      : '查看地图上的线索位置，到附近后可用神识搜索。'
    list.replaceChildren()
    if (!run.offer) {
      for (const clue of run.clues.slice().reverse()) {
        const row = document.createElement('div')
        const found = run.balls[clue.star].seen
        const info = document.createElement('div')
        const star = document.createElement('b')
        star.textContent = orbs[clue.star].name
        const action = document.createElement('button')
        action.textContent = found ? '已发现' : '查看位置'
        action.disabled = !!found
        action.onclick = () => {
          dialog.close()
          focus(clue)
        }
        info.append(star, clue.text)
        row.append(info, action)
        list.append(row)
      }
      dismiss.textContent = (el('atlas') as HTMLDialogElement).open ? '返回地图' : '继续探索'
    }
    if (!dialog.open) dialog.showModal()
    list.scrollTop = 0
    if (!run.offer) dismiss.focus()
  }
  function choose(kind: ClueKind) {
    if (getRun()?.chooseClue(kind)) show()
  }
  el('terrainHint').onclick = () => choose('terrain')
  el('buildingHint').onclick = () => choose('building')
  dismiss.onclick = () => dialog.close()
  el('notes').onclick = show
  dialog.oncancel = (e) => {
    if (getRun()?.offer) e.preventDefault()
  }

  function update() {
    const run = getRun()
    if (!run || run.outcome) {
      damage.hidden = fallen.hidden = pickup.hidden = true
      return
    }
    if (run.offer && !dialog.open) show()
    const hp = '♥ ' + run.hp + ' / ' + fullHp
    const hpText = health.querySelector('em')!
    if (hpText.textContent !== hp) {
      hpText.textContent = hp
      health.querySelector('i')!.style.width = (run.hp / fullHp) * 100 + '%'
      health.classList.toggle('critical', run.hp <= rhinoDamage)
    }
    fallen.hidden = !run.respawning
    if (run.respawning) {
      label(fallen.querySelector('b')!, '倒地 · ' + Math.ceil(run.respawning) + ' 秒后复活')
      label(
        fallen.querySelector('span')!,
        run.lost === undefined
          ? '将在原地满血复活'
          : orbs[run.lost].name + '已飞往岛上随机位置 · 将在原地满血复活',
      )
    }
    const hit = run.lastHit
    damage.hidden = !hit || !!run.respawning || run.elapsed - hit.at >= 0.75
    if (hit && !damage.hidden) {
      damage.style.opacity = String(Math.min(1, (0.75 - run.elapsed + hit.at) * 2))
      label(damage.querySelector('b')!, '−' + hit.damage + (hit.interrupted ? ' · 拾取中断' : ''))
    }
    const cloud = run.channeling && run.lastCast?.skill === 'cloud'
    pickup.classList.toggle('summoning', !!cloud)
    pickup.hidden = !run.pickup && !cloud
    if (cloud) {
      const t = run.elapsed - run.lastCast!.at
      label(
        pickup.querySelector('b')!,
        t >= cloudCharge ? '筋斗云 · 腾空！' : '召唤筋斗云 · ' + (cloudCharge - t).toFixed(1) + ' 秒',
      )
      pickup.querySelector('i')!.style.width = 100 * Math.min(1, t / cloudCharge) + '%'
    }
    if (run.pickup) {
      const { seconds, ball } = run.pickup
      label(
        pickup.querySelector('b')!,
        '拾取' + orbs[run.balls.indexOf(ball)].name + ' · ' + (pickupSeconds - seconds).toFixed(1) + ' 秒',
      )
      pickup.querySelector('i')!.style.width = (100 * seconds) / pickupSeconds + '%'
    }
  }
  return { dialog, update }
}
