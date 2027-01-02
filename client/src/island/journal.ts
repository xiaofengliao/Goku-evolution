import { orbImages } from '../relics'
import { supplies, resourceNames } from './supplies'
import { clock, maxSpirit, cost, type Expedition } from './exploration'
import { blindDuration } from './techniques'
import { formatSeed } from './placements'
import { orbs } from './plan'
import { species } from './creatures'
import { profiles } from './encounters'

const el = (id: string) => document.getElementById(id)!
const pct = (f: number) => (100 * f).toFixed(1) + '%'
const stamp = (s?: number) => (s === undefined ? '—' : clock(s))
const metric = (name: string, value: string) =>
  '<div><small>' + name + '</small><strong>' + value + '</strong></div>'

function report(run: Expedition) {
  el('metrics').innerHTML = [
    metric('已收集', run.collected + ' / 7'),
    metric('用时', clock(run.elapsed)),
    metric('陆地探索', pct(run.coverage)),
    metric('移动距离', Math.round(run.distance) + ' 格'),
    metric('重复路程', pct(run.retrace)),
    metric('击败 / 获得灵力', run.defeated + ' 只 / ' + run.earned + ' 点'),
  ].join('')
  el('timeline').innerHTML =
    '<table><thead><tr><th>龙珠</th><th>首次发现</th><th>来源</th><th>收集</th></tr></thead><tbody>' +
    run.balls
      .map(
        (b, i) =>
          '<tr><td><img src="' +
          orbImages[i] +
          '">' +
          orbs[i].name +
          '</td><td>' +
          stamp(b.found) +
          '</td><td>' +
          (b.source === 'camera' ? '镜头' : b.source ? '神识' : '—') +
          '</td><td>' +
          stamp(b.taken) +
          '</td></tr>',
      )
      .join('') +
    '</tbody></table>'
  const { warp, beam, flare } = run.uses
  el('history').innerHTML =
    '<b>生存记录</b><div>剩余生命 ' +
    run.hp +
    '　倒地 ' +
    run.deaths +
    ' 次　采集 ' +
    run.plants.filter((b) => b.state === 'collected').length +
    ' 次</div><b>招式使用</b><div>瞬移 ' +
    warp +
    ' 次　气功 ' +
    beam +
    ' 次　太阳拳 ' +
    flare +
    ' 次　筋斗云 ' +
    run.uses.cloud +
    ' 次</div>'
  el('history').innerHTML += run.pulses.length
    ? '<b>神识记录</b>' +
      run.pulses
        .map((p) => '<div>' + clock(p.time) + '　新探 ' + p.land + ' 格　发现 ' + p.found + ' 颗</div>')
        .join('')
    : '本局尚未使用神识'
}

export function journal(
  activateSense: () => void,
  reset: (mode: 'hunt' | 'roam' | 'title', code?: number) => void,
  pause: () => void,
) {
  const dialog = el('journal') as HTMLDialogElement
  const launch = el('launch') as HTMLDialogElement
  const overlay = el('overlay')
  const news = el('news')
  const remaining = el('remaining')
  const sense = el('sense') as HTMLButtonElement
  const price = el('spiritCost')
  price.textContent = String(cost)
  price.setAttribute('aria-label', '消耗灵力 ' + cost)
  let run: Expedition | undefined
  // Both roam and hunt use the same paused game clock and the same message slot.
  let remainingNotice = 0
  let isHint = false
  function notify(text: string, seconds = 4.5) {
    isHint = false
    remainingNotice = seconds
    news.textContent = text
    news.classList.add('show')
  }
  function hint(text: string, seconds?: number) {
    notify(text, seconds)
    isHint = true
  }
  function dismissHint() {
    if (isHint) {
      remainingNotice = 0
      news.classList.remove('show')
      isHint = false
    }
  }
  let pending: 'hunt' | 'title' = 'title'
  let pendingSeed: number | undefined
  let lastSecond = -1,
    spirit = -1
  let defeated = 0
  let lastHarvest: Expedition['lastHarvest']
  let fleeing = false,
    lastCast: Expedition['lastCast']
  const slots = orbImages.map((src, i) => {
    const icon = new Image()
    icon.src = src
    icon.alt = orbs[i].name
    el('prizes').append(icon.cloneNode())
    icon.hidden = true
    el('slots').append(icon)
    return icon
  })
  const previous = slots.map(() => '')
  function update(dt = 0) {
    if (remainingNotice > 0) {
      remainingNotice -= dt
      if (remainingNotice <= 0) news.classList.remove('show')
    }
    if (!run) return
    const seconds = Math.ceil(run.remaining)
    if (lastSecond !== seconds) {
      lastSecond = seconds
      remaining.textContent = clock(seconds)
      remaining.classList.toggle('urgent', seconds <= 60)
    }
    const disabled = !run.canSense
    if (sense.disabled !== disabled) sense.disabled = disabled
    if (spirit !== run.spirit) {
      spirit = run.spirit
      el('spirit').textContent = '灵力 ' + spirit + '/' + maxSpirit
    }
    if (run.lastCast && run.lastCast !== lastCast) {
      lastCast = run.lastCast
      // The cloud has a live progress strip through takeoff and landing.
      if (lastCast.skill !== 'cloud')
        notify(
          lastCast.skill === 'warp'
            ? '瞬间移动 · 已抵达'
            : lastCast.skill === 'beam'
              ? '已施放龟派气功'
              : '太阳拳 · 致盲 ' + blindDuration + ' 秒',
        )
    }
    const gain = run.lastHarvest !== lastHarvest ? run.lastHarvest : undefined
    if (gain || defeated !== run.defeated) {
      if (gain) {
        const { resource, name } = supplies[gain.kind]
        const gauge = resourceNames[resource]
        notify(
          gain.amount ? name + ' · ' + gauge + ' +' + gain.amount : '已采集' + name + ' · ' + gauge + '已满',
        )
      } else if (run.lastDefeat) {
        const { id, ki, spirit } = run.lastDefeat
        const reward = profiles[id].bounty
          ? ' · ' + (ki ? '气 +' + ki : '气已满') + ' · ' + (spirit ? '灵力 +' + spirit : '灵力已满')
          : ''
        notify('击败' + species[id].name + reward)
      }
      lastHarvest = run.lastHarvest
      defeated = run.defeated
    }
    for (const [i, b] of run.balls.entries()) {
      const state =
        b.taken !== undefined
          ? 'taken'
          : b.seen?.state === 'carried'
            ? 'carried'
            : b.seen
              ? 'found'
              : 'unknown'
      if (previous[i] === state) continue
      const dropped = previous[i] === 'carried' || previous[i] === 'taken'
      previous[i] = state
      slots[i].hidden = state !== 'taken'
      el('count').textContent = run.collected + ' / 7'
      if (state !== 'unknown') {
        notify(
          state === 'taken'
            ? '收集到' + orbs[i].name
            : state === 'carried'
              ? orbs[i].name + '在宝袋蟾手中 · 击败可夺回'
              : dropped
                ? orbs[i].name + '已掉落 · 右键或轻触拾取'
                : '发现新信号 · 点击小地图查看',
          5,
        )
      }
    }
    const race = run.monsters.some((m) => m.seen?.live && m.seen.activity === 'flee' && m.moving)
    if (race && !fleeing) {
      notify('宝袋蟾正在逃跑 · 跑出画面后会原地睡着')
    }
    fleeing = race
  }
  function setMode(mode: 'hunt' | 'roam' | 'title', session?: Expedition) {
    run = session
    if (dialog.open) dialog.close()
    if (launch.open) launch.close()
    overlay.hidden = mode === 'title'
    overlay.classList.remove('hidden')
    overlay.classList.toggle('hunt', !!run)
    el('menu').querySelector('span')!.textContent = run ? '记录' : '菜单'
    if (mode === 'title') launch.showModal()
    lastSecond = spirit = -1
    remainingNotice = 0
    isHint = false
    defeated = 0
    lastHarvest = undefined
    fleeing = false
    lastCast = undefined
    news.classList.remove('show')
    previous.fill('')
    for (const icon of slots) icon.hidden = true
    update()
  }
  function open() {
    if (dialog.open || launch.open) return
    pause()
    el('journalMode').textContent =
      run?.seed !== undefined ? '寻珠挑战 · 局号 ' + formatSeed(run.seed) : '龟仙岛 · 自由漫游'
    el('retrySeed').hidden = run?.seed === undefined
    el('journalTitle').textContent =
      run?.outcome === 'complete'
        ? '七星集齐！'
        : run?.outcome
          ? '时间到 · 收集 ' + run.collected + ' 颗'
          : '已暂停'
    el('resume').hidden = !!run?.outcome
    el('report').hidden = !run
    el('restart').textContent = run ? '随机新局' : '开始寻珠'
    el('confirmExit').hidden = true
    dialog.querySelector('footer')!.hidden = false
    if (run) report(run)
    dialog.showModal()
    dialog.scrollTop = 0
  }
  function change(mode: 'hunt' | 'title', code?: number) {
    if (!run || run.outcome) return reset(mode, code)
    pending = mode
    pendingSeed = code
    el('confirmExit').querySelector('p')!.textContent =
      mode === 'title'
        ? '离开后将清空本局进度。'
        : code === undefined
          ? '清空当前进度，开始随机新局？'
          : '保留布点，清空进度重新挑战？'
    dialog.querySelector('footer')!.hidden = true
    el('confirmExit').hidden = false
    el('keep').focus()
  }
  dialog.oncancel = (e) => {
    if (run?.outcome) e.preventDefault()
  }
  launch.oncancel = (e) => e.preventDefault()
  el('keep').onclick = () => {
    el('confirmExit').hidden = true
    dialog.querySelector('footer')!.hidden = false
  }
  el('leave').onclick = () => reset(pending, pendingSeed)
  el('retrySeed').onclick = () => change('hunt', run?.seed)
  el('resume').onclick = () => dialog.close()
  el('restart').onclick = () => change('hunt')
  el('quit').onclick = () => change('title')
  el('roam').onclick = () => reset('roam')
  sense.onclick = activateSense
  el('time').onclick = open
  el('menu').onclick = open
  return { dialog, launch, open, setMode, update, hint, dismissHint }
}
