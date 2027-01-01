import * as T from 'three'
import { orbImages } from '../relics'
import { cost as senseCost, senseRange, type Expedition } from './exploration'
import {
  profiles,
  reach,
  informant,
  windupSeconds,
  orbHpMultiplier,
  rhinoDamage,
  driller,
  drillDamage,
  drillRange,
  drillAlertRange,
} from './encounters'
import { species } from './creatures'
import { techniques, beamDamage, charge, blindDuration } from './techniques'
import { cleanName, Records, type PlayerRecord } from './records'
import { ending } from './rewards'
import { studio } from './studio'
import { dragonFilm, filmLength } from './dragon'
import { scenery, giftArt } from './story-art'

const el = (id: string) => document.getElementById(id)!
const dialog = (id: string) => el(id) as HTMLDialogElement
const picture = (id: string, url: string) => ((el(id) as HTMLImageElement).src = url)
const enemies: [number, string][] = [
  [0, `金圈内惊醒。附近有珠才蓄力 ${windupSeconds} 秒抢珠，持珠后体力变 ${orbHpMultiplier} 倍。`],
  [2, `红圈内主动出拳，一击 ${rhinoDamage} 点。瞬移出圈或用太阳拳。`],
  [driller, `进入 ${drillAlertRange} 格虚线圈会被追击，${drillRange} 格红圈内钻击，一击 ${drillDamage} 点。`],
  [informant, '击败有 1/3 概率获得线索。地形、附近建筑二选一。'],
  [5, '血少，适合快速补神水。'],
  [6, '会顶撞，短暂打断连拳。'],
  [7, '击败后自动喝下小药水。'],
  [8, '更耐打，掉落大药水。'],
]
const skills = [
  ['[data-basic]', '连拳', `追到 ${reach} 格内持续出拳。再次按下停手，注意怪物还击。`, 0],
  [
    '[data-skill="warp"]',
    '瞬间移动',
    `瞬移到 ${techniques.warp.range} 格内已探明的空地，能躲重拳、越过山河。`,
    techniques.warp.cost,
  ],
  [
    '[data-skill="beam"]',
    '龟派气功',
    `蓄力 ${charge} 秒打出 ${beamDamage} 点伤害。抢在宝袋蟾起跳前出手！`,
    techniques.beam.cost,
  ],
  [
    '[data-skill="flare"]',
    '太阳拳',
    `让周围清醒的怪物致盲 ${blindDuration} 秒，趁机取珠。`,
    techniques.flare.cost,
  ],
  [
    '#sense',
    '神识',
    `在全岛地图任意选点，永久探明半径 ${senseRange} 屏。神水集满后可预览，确认才扣除。`,
    senseCost,
  ],
] as const

export function journey(start: (code?: number) => void, home: () => void, report: () => void) {
  const titlePage = dialog('launch'),
    same = dialog('returning'),
    guide = dialog('guide'),
    opening = dialog('opening'),
    comic = dialog('comic')
  const input = el('playerName') as HTMLInputElement
  const records = new Records()
  const renderer = new T.WebGLRenderer({
    canvas: el('film') as HTMLCanvasElement,
    alpha: true,
    antialias: true,
  })
  const art = studio(renderer)
  let film: ReturnType<typeof dragonFilm> | undefined
  let name = '',
    seed: number | undefined
  const finished = new WeakSet<Expedition>()
  const busy = () => same.open || guide.open || opening.open || comic.open
  el('horizon').innerHTML = scenery()
  picture('coverHero', art.art('cheer'))
  picture('kidIcon', art.portrait())
  document.querySelector<HTMLLinkElement>('link[rel="icon"]')!.href = art.portrait()
  function title(code?: number) {
    name = ''
    seed = code
    input.value = ''
    input.setCustomValidity('')
    el('privacy').textContent = records.persistent
      ? '名字仅用于在本浏览器保存挑战记录。'
      : '浏览器未开启存储，名字和挑战记录仅本页有效。'
  }
  function briefing() {
    titlePage.close()
    same.close()
    dialog('journal').close()
    if (!el('guideMonsters').childElementCount) {
      for (const [id, tip] of enemies) {
        const profile = profiles[id]
        const drop =
          id === informant ? '线索' : profile.water ? '神水 +' + profile.water : '回气 +' + profile.ki
        const item = document.createElement('div')
        if (profile.water || profile.ki) item.className = profile.water ? 'waterGuide' : 'potionGuide'
        item.innerHTML =
          '<img alt="" src="' +
          art.monster(id) +
          '"/><div><b>' +
          species[id].name +
          '</b><em>' +
          drop +
          '</em><p>' +
          tip +
          '</p></div>'
        el('guideMonsters').append(item)
      }
      for (const [selector, label, tip, cost] of skills) {
        const button = document.querySelector('#deck ' + selector)!
        const item = document.createElement('div')
        if (selector === '#sense') item.className = 'senseGuide'
        const price = selector === '#sense' ? cost + ' 神水' : cost + ' 气'
        item.innerHTML =
          button.querySelector('svg')!.outerHTML +
          '<div><b>' +
          label +
          '</b><em>' +
          price +
          '</em>' +
          button.querySelector('kbd')!.outerHTML +
          '<p>' +
          tip +
          '</p></div>'
        el('guideSkills').append(item)
      }
    }
    guide.showModal()
    guide.scrollTop = 0
    el('departStory').focus({ preventScroll: true })
  }
  function confirm(player: PlayerRecord) {
    el('lastPlayer').textContent = name
    const last = new Date(player.last).toLocaleString('zh-CN', { hour12: false })
    el('past').innerHTML =
      '<p>已完成 <b>' +
      player.games +
      ' 盘</b>　最佳 <b>' +
      player.best +
      ' 颗龙珠</b></p><p>最近一次　' +
      last +
      '</p>'
    same.showModal()
  }
  input.oninput = () => input.setCustomValidity('')
  el('huntStart').onsubmit = (e) => {
    e.preventDefault()
    name = cleanName(input.value)
    if (!name) {
      input.setCustomValidity('请输入名字，不能全是空格')
      input.reportValidity()
      return
    }
    input.blur()
    const previous = records.read(name)
    if (previous) confirm(previous)
    else briefing()
  }
  function reenter() {
    name = ''
    same.close()
    input.value = ''
    input.focus()
  }
  same.oncancel = (e) => {
    e.preventDefault()
    reenter()
  }
  el('different').onclick = reenter
  el('same').onclick = briefing
  function back() {
    guide.close()
    home()
    input.focus()
  }
  guide.oncancel = (e) => {
    e.preventDefault()
    back()
  }
  el('changeName').onclick = back
  let request = 0
  function begin() {
    if (!opening.open) return
    cancelAnimationFrame(request)
    opening.close()
    start(seed)
  }
  el('departStory').onclick = () => {
    guide.close()
    opening.showModal()
    film ??= dragonFilm(renderer)
    let time = 0,
      previous = performance.now()
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
    function draw(now: number) {
      if (!opening.open) return
      if (!document.hidden) time += Math.max(0, Math.min(0.16, (now - previous) / 1000))
      previous = now
      if (time >= (reduced ? 1.8 : filmLength)) return begin()
      const caption = time < (reduced ? 0.85 : 2.6) ? '愿望已成，神龙即将离去……' : '七颗龙珠，散落龟仙岛！'
      if (el('caption').textContent !== caption) el('caption').textContent = caption
      if (!document.hidden) film!.frame(reduced ? (time < 0.85 ? 1.6 : 4) : time)
      request = requestAnimationFrame(draw)
    }
    draw(previous)
  }
  opening.oncancel = (e) => {
    e.preventDefault()
    begin()
  }
  el('skipFilm').onclick = begin
  function toReport() {
    comic.close()
    report()
  }
  comic.oncancel = (e) => {
    e.preventDefault()
    toReport()
  }
  el('showReport').onclick = toReport
  function finish(run: Expedition) {
    if (!run.outcome || finished.has(run)) return
    finished.add(run)
    const score = run.collected
    const result = ending(score)
    const record = records.finish(name, score)
    el('scoreLine').textContent = name + '　·　收集 ' + score + ' / 7'
    el('endTitle').textContent = result.title
    el('wonStars').replaceChildren()
    for (const [i, ball] of run.balls.entries())
      if (ball.taken !== undefined) {
        const image = new Image()
        image.src = orbImages[i]
        image.alt = i + 1 + ' 星珠'
        el('wonStars').append(image)
      }
    el('recordSummary').textContent =
      '已完成 ' +
      record.games +
      ' 盘　最佳 ' +
      record.best +
      ' 颗' +
      (records.persistent ? '' : '　仅本页保存')
    el('author').textContent = result.from
    el('message').textContent = result.message
    el('soundWord').textContent = result.cheer
    el('speaker').textContent = score === 7 ? '神龙' : '悟空'
    el('reply').textContent = result.reply
    comic.dataset.score = String(score)
    if (score === 7) {
      const image = new Image()
      image.alt = '合掌许愿的小悟空'
      image.src = art.art('wish')
      el('gift').replaceChildren(image)
      film ??= dragonFilm(renderer)
      picture('reaction', film.still())
    } else {
      el('gift').innerHTML = giftArt(score)
      picture('reaction', art.art(result.expression))
    }
    comic.showModal()
    comic.scrollTop = 0
  }
  return {
    busy,
    title,
    finish,
    retry(code?: number) {
      if (!name) return home()
      seed = code
      briefing()
    },
  }
}
