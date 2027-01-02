import { plantIcon } from './plants'
import { supplies, resourceNames } from './supplies'
import * as T from 'three'
import { orbImages } from '../relics'
import { cost as senseCost, initialSpirit, maxSpirit, senseRange, type Expedition } from './exploration'
import {
  profiles,
  toadWindup,
  earthshaker,
  slam,
  lootText,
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
import { dragonFilm } from './dragon'
import { filmLength, openingCue, questionAt } from './prologue'
import { scenery, giftArt, nightSky } from './story-art'

const el = (id: string) => document.getElementById(id)!
const dialog = (id: string) => el(id) as HTMLDialogElement
const picture = (id: string, url: string) => ((el(id) as HTMLImageElement).src = url)
const enemies: [number, string][] = [
  [0, `靠近后蓄力 ${toadWindup} 秒再逃，跑出画面就地睡着。击败后右键或轻触拾取。`],
  [2, `红圈内每拳 ${rhinoDamage} 点。击败后${lootText(2)}。`],
  [earthshaker, `蓄力 ${slam.windup} 秒后震地，伤害 ${slam.damage} 点。击败后${lootText(earthshaker)}。`],
  [
    driller,
    `进入 ${drillAlertRange} 格黄色虚线圈会被追击，靠近到 ${drillRange} 格才会钻击，一击 ${drillDamage} 点。`,
  ],
]
const skills = [
  [
    '[data-skill="warp"]',
    '瞬间移动',
    `瞬移到 ${techniques.warp.range} 格内已探明的空地。也可在小地图上点选落点。`,
    techniques.warp.cost,
  ],
  [
    '[data-skill="beam"]',
    '龟派气功',
    `蓄力 ${charge} 秒打出 ${beamDamage} 点伤害。可追踪移动中的目标。`,
    techniques.beam.cost,
  ],
  [
    '[data-skill="flare"]',
    '太阳拳',
    `直接释放，致盲周围清醒的怪物  ${blindDuration} 秒，趁机取珠。`,
    techniques.flare.cost,
  ],
  [
    '[data-skill="cloud"]',
    '筋斗云',
    '全岛选点，蓄力 1.5 秒后飞越山海。可飞进迷雾，途中不探查。',
    techniques.cloud.cost,
  ],
  ['#sense', '神识', `预览周围半径 ${senseRange} 屏，确认后消耗灵力并探明。点击画面返回。`, senseCost],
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
  opening.querySelector('.constellation')!.innerHTML = nightSky()
  picture('coverHero', art.art('cheer'))
  picture('kidIcon', art.portrait())
  document.querySelector<HTMLLinkElement>('link[rel="icon"]')!.href = art.portrait()
  function title(code?: number) {
    name = ''
    seed = code
    input.value = ''
    input.setCustomValidity('')
    el('privacy').textContent = records.persistent
      ? '名字会显示在头像旁，挑战记录仅保存在本浏览器。'
      : '浏览器未开启存储，名字和挑战记录仅本页有效。'
  }
  function briefing() {
    if (!el('guideMonsters').childElementCount) {
      for (const [id, tip] of enemies) {
        const profile = profiles[id]
        const item = document.createElement('div')
        item.innerHTML =
          '<img alt="" src="' +
          art.monster(id) +
          '"/><div><b>' +
          species[id].name +
          '</b><em>' +
          '体力 ' +
          profile.hp +
          '</em><p>' +
          tip +
          '</p></div>'
        el('guideMonsters').append(item)
      }
      for (const [small, large, tip] of [
        [
          supplies.marigold,
          supplies.largeMarigold,
          '开局 ' + initialSpirit + ' / ' + maxSpirit + '，攒到 ' + senseCost + ' 点就能释放神识。',
        ],
        [supplies.bluegrass, supplies.largeBluegrass, '蓝色尖叶，采集后恢复气。'],
        [supplies.berry, undefined, '红色果实，采集后恢复生命。'],
      ] as const) {
        const row = document.createElement('div')
        row.className = small.resource + 'Guide'
        const gain =
          resourceNames[small.resource] + ' +' + small.amount + (large ? ' / +' + large.amount : '')
        row.innerHTML =
          plantIcon(small.resource) +
          '<div><b>' +
          small.name +
          '</b><em>' +
          gain +
          '</em><p>' +
          tip +
          '</p></div>'
        el('guideSupplies').append(row)
      }
      for (const [selector, label, tip, cost] of skills) {
        const button = document.querySelector('#deck ' + selector)!
        const item = document.createElement('div')
        if (selector === '#sense') item.className = 'senseGuide'
        const price = selector === '#sense' ? cost + ' 灵力' : cost + ' 气'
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
    else showFilm()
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
  el('same').onclick = showFilm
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
  function finishFilm() {
    if (!opening.open) return
    cancelAnimationFrame(request)
    opening.close()
    briefing()
  }
  el('departStory').onclick = () => {
    guide.close()
    start(seed)
  }
  function showFilm() {
    same.close()
    titlePage.close()
    dialog('journal').close()
    opening.showModal()
    film ??= dragonFilm(renderer)
    let time = 0,
      previous = performance.now()
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
    const caption = el('caption'),
      speaker = el('filmSpeaker')
    let lastFrame = -1
    function draw(now: number) {
      if (!opening.open) return
      if (!document.hidden) time += Math.max(0, Math.min(0.16, (now - previous) / 1000))
      previous = now
      if (time >= filmLength) return finishFilm()
      const cue = openingCue(time)
      if (caption.textContent !== cue.line || time === 0) {
        caption.textContent = cue.line
        speaker.textContent = cue.speaker
        opening.dataset.stage =
          time >= questionAt
            ? 'question'
            : cue.speaker === '有缘人'
              ? 'reply'
              : cue.speaker
                ? 'dragon'
                : 'silent'
      }
      const frame = reduced ? cue.still : time
      if (!document.hidden && frame !== lastFrame && time < questionAt) {
        film!.frame(frame)
        lastFrame = frame
      }
      request = requestAnimationFrame(draw)
    }
    draw(previous)
  }
  opening.oncancel = (e) => {
    e.preventDefault()
    finishFilm()
  }
  el('skipFilm').onclick = finishFilm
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
    get playerName() {
      return name
    },
    title,
    finish,
    retry(code?: number) {
      if (!name) return home()
      seed = code
      showFilm()
    },
  }
}
