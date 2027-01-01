import { orbImages } from '../relics'
import { clock, cost, type Expedition } from './exploration'
import { charge, blindDuration } from './techniques'
import { formatSeed, parseSeed } from './placements'
import { orbs } from './plan'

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
    metric('击败 / 神水收入', run.defeated + ' 只 / ' + run.earned + ' 瓶'),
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
          (b.source === 'radar' ? '雷达' : b.source ? '神识' : '—') +
          '</td><td>' +
          stamp(b.taken) +
          '</td></tr>',
      )
      .join('') +
    '</tbody></table>'
  const { warp, beam, flare } = run.uses
  el('history').innerHTML =
    '<b>招式使用</b><div>瞬移 ' + warp + ' 次　气功 ' + beam + ' 次　太阳拳 ' + flare + ' 次</div>'
  el('history').innerHTML += run.pulses.length
    ? '<b>神识记录</b>' +
      run.pulses
        .map((p) => '<div>' + clock(p.time) + '　新探 ' + p.land + ' 格　发现 ' + p.found + ' 颗</div>')
        .join('')
    : '本局尚未使用神识'
}

export function journal(
  openMap: (sense: boolean, slot?: number) => void,
  reset: (mode: 'hunt' | 'roam' | 'title', code?: number) => void,
  pause: () => void,
) {
  const dialog = el('journal') as HTMLDialogElement
  const launch = el('launch') as HTMLDialogElement
  const overlay = el('overlay')
  const news = el('news')
  const remaining = el('remaining')
  const sense = el('sense')
  let run: Expedition | undefined
  let until = 0
  let pending: 'hunt' | 'title' = 'title'
  let pendingSeed: number | undefined
  let lastSecond = -1,
    water = -1,
    earned = 0
  let chasing = false,
    lastCast: Expedition['lastCast']
  const slots = orbImages.map((src, i) => {
    const btn = document.createElement('button')
    const icon = new Image()
    icon.src = src
    icon.alt = orbs[i].name
    el('prizes').append(icon.cloneNode())
    btn.append(icon)
    btn.disabled = true
    btn.onclick = () => openMap(false, i)
    el('slots').append(btn)
    return btn
  })
  function update() {
    if (!run) return
    const seconds = Math.ceil(run.remaining)
    if (lastSecond !== seconds) {
      lastSecond = seconds
      remaining.textContent = clock(seconds)
      remaining.classList.toggle('urgent', seconds <= 60)
    }
    if (water !== run.water) {
      water = run.water
      sense.classList.toggle('empty', water < cost)
      el('water').textContent = '神水 ' + water + '/' + cost
    }
    if (run.lastCast && run.lastCast !== lastCast) {
      lastCast = run.lastCast
      news.textContent =
        lastCast.skill === 'warp'
          ? '瞬间移动 · 已抵达'
          : lastCast.skill === 'beam'
            ? '龟派气功 · 蓄力中'
            : '太阳拳 · 致盲 ' + blindDuration + ' 秒'
      until = run.elapsed + (lastCast.skill === 'beam' ? charge : 1.8)
      news.classList.add('show')
    }
    const gain = run.earned - earned
    if (gain) {
      news.textContent = '击败怪物 · 神水 +' + gain
      until = run.elapsed + 2.6
      news.classList.add('show')
      earned = run.earned
    }
    if (run.elapsed >= until) news.classList.remove('show')
    for (const [i, b] of run.balls.entries()) {
      const state =
        b.taken !== undefined
          ? 'taken'
          : b.seen?.state === 'carried'
            ? 'carried'
            : b.seen
              ? 'found'
              : 'unknown'
      const btn = slots[i]
      if (btn.className === state) continue
      const dropped = btn.className === 'carried'
      btn.className = state
      btn.disabled = state === 'unknown' || state === 'taken'
      btn.title =
        orbs[i].name +
        (state === 'taken'
          ? ' · 已收集'
          : state === 'carried'
            ? ' · 宝袋蟾持有'
            : state === 'found'
              ? ' · 查看位置'
              : ' · 未发现')
      el('count').textContent = run.collected + ' / 7'
      if (state !== 'unknown') {
        news.textContent =
          state === 'taken'
            ? '收集到' + orbs[i].name
            : state === 'carried'
              ? orbs[i].name + '在宝袋蟾手中 · 击败可夺回'
              : dropped
                ? orbs[i].name + '已掉落 · 靠近收集'
                : '发现' + orbs[i].name + ' · 点亮起的龙珠寻路'
        if (gain) news.textContent += ' · 神水 +' + gain
        until = run.elapsed + 3.5
        news.classList.add('show')
      }
    }
    const race = run.monsters.some((m) => m.seen?.live && m.seen.activity === 'chase' && !m.seen.blind)
    if (race && !chasing) {
      news.textContent = '宝袋蟾惊醒了 · 正在抢珠'
      until = run.elapsed + 2.3
      news.classList.add('show')
    }
    chasing = race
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
    lastSecond = water = -1
    until = earned = 0
    chasing = false
    lastCast = undefined
    news.classList.remove('show')
    for (const btn of slots) btn.className = ''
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
  el('huntStart').onsubmit = (e) => {
    e.preventDefault()
    const input = el('seedInput') as HTMLInputElement
    const code = parseSeed(input.value)
    input.value = ''
    reset('hunt', code)
  }
  el('roam').onclick = () => reset('roam')
  sense.onclick = () => openMap(true)
  el('time').onclick = open
  el('menu').onclick = open
  return { dialog, launch, open, setMode, update }
}
