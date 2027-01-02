import { cloudCharge, cloudDuration } from './techniques'
import { fullHp, digSeconds, type Expedition } from './exploration'
import { rhinoDamage, slam } from './encounters'
import { orbs } from './plan'
import './quest.css'

const el = (id: string) => document.getElementById(id)!
function label(element: Element, text: string) {
  if (element.textContent !== text) element.textContent = text
}

export function questUi(getRun: () => Expedition | undefined) {
  const pickup = el('pickup')
  const damage = el('damage')
  const health = el('health')
  const fallen = el('fallen')

  function update() {
    const run = getRun()
    if (!run || run.outcome) {
      damage.hidden = fallen.hidden = pickup.hidden = true
      return
    }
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
    const hitDuration = hit?.interrupted ? 2.5 : 1.2
    damage.hidden = !hit || !!run.respawning || run.elapsed - hit.at >= hitDuration
    if (hit && !damage.hidden) {
      const age = run.elapsed - hit.at
      damage.style.opacity = String(Math.min(1, (hitDuration - age) * 2))
      damage.style.setProperty('--flash', String(Math.max(0, 1 - age / 0.65)))
      label(damage.querySelector('b')!, '−' + hit.damage + (hit.interrupted ? ' · 动作中断' : ''))
    }
    const cloud = run.channeling && run.lastCast?.skill === 'cloud'
    pickup.hidden = !run.digging && !cloud && !run.stunned
    if (run.stunned) {
      label(
        pickup.querySelector('b')!,
        '震地 · 眩晕 ' + (Math.ceil(run.stunLeft * 10) / 10).toFixed(1) + ' 秒',
      )
      pickup.querySelector('i')!.style.width = (100 * run.stunLeft) / slam.stun + '%'
    }
    if (cloud) {
      const t = run.elapsed - run.lastCast!.at
      label(
        pickup.querySelector('b')!,
        t >= cloudCharge
          ? t >= cloudDuration - 0.48
            ? '筋斗云 · 降落'
            : '筋斗云 · 腾空！'
          : '召唤筋斗云 · ' + (Math.ceil((cloudCharge - t) * 10) / 10).toFixed(1) + ' 秒',
      )
      pickup.querySelector('i')!.style.width = 100 * Math.min(1, t / cloudCharge) + '%'
    }
    if (run.digging) {
      const { seconds } = run.digging
      const duration = digSeconds,
        action = '挖掘中'
      label(pickup.querySelector('b')!, action + ' · ' + (duration - seconds).toFixed(1) + ' 秒')
      pickup.querySelector('i')!.style.width = (100 * seconds) / duration + '%'
    }
  }
  return { update }
}
