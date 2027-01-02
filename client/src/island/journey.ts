import { parts, partName } from './gear'
import * as T from 'three'
import { orbImages } from '../relics'
import type { Expedition } from './exploration'
import {
  profiles,
  smallHp,
  retaliationDamage,
  earthshaker,
  slam,
  rhinoRange,
  rhinoDamage,
  driller,
  drillDamage,
  drillRange,
  guardRange,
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
const guardTips: [number, string][] = [
  [2, `警戒 ${guardRange} 格，向 ${rhinoRange} 格内的目标发射拳风，每秒 ${rhinoDamage} 点。`],
  [earthshaker, `警戒 ${guardRange} 格，进入 ${slam.range} 格后蓄力 ${slam.windup} 秒震地，伤害 ${slam.damage} 点，眩晕 1 秒。`],
  [driller, `进入 ${guardRange} 格红圈会被追击，靠近到 ${drillRange} 格才会钻击，一击 ${drillDamage} 点。`],
]
const skills = [
  [
    '[data-skill="warp"]',
    '瞬间移动',
    `瞬移到 ${techniques.warp.range} 格内已探明的空地。也可在小地图上点选落点。`,
    techniques.warp.cooldown,
  ],
  [
    '[data-skill="beam"]',
    '龟派气功',
    `锁定 ${techniques.beam.range} 格内的目标，蓄力 ${charge} 秒造成 ${beamDamage} 点伤害。蓄力时冷却。`,
    techniques.beam.cooldown,
  ],
  [
    '[data-skill="flare"]',
    '太阳拳',
    `直接释放，致盲周围清醒的怪物  ${blindDuration} 秒，趁机取珠。`,
    techniques.flare.cooldown,
  ],
  [
    '[data-skill="cloud"]',
    '筋斗云',
    '全岛选点，蓄力 1.5 秒后飞越山海。可飞进迷雾，途中不探查。',
    techniques.cloud.cooldown,
  ],
  ['#dig', '挖掘', '原地挖 1.5 秒，半径 2 格。移动或受击会中断，挖空也会冷却。', 10],
  ['#sense', '神识', '探查自身周围 100 格。击败对应小怪补齐组件后可再次探查。', '损坏 1–4 件'],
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
      el('smallStats').textContent =
        '体力均为 ' +
        smallHp +
        '，受到攻击才会反击，每次 ' +
        retaliationDamage +
        ' 点伤害。野猪怪的顶撞会短暂打断连拳。'
      for (const [i, { monster, color }] of parts.entries()) {
        const item = document.createElement('div')
        item.innerHTML =
          '<img alt="" src="' +
          art.monster(monster) +
          '"/><div><b>' +
          species[monster].name +
          '</b><em>' +
          partName(i) +
          '</em></div>'
        item.querySelector('em')!.style.color = color
        el('guideMonsters').append(item)
      }
      for (const [id, tip] of guardTips) {
        const profile = profiles[id]
        const item = document.createElement('div')
        item.innerHTML =
          '<img alt="" src="' +
          art.monster(id) +
          '"/><div><b>' +
          species[id].name +
          '</b><em>体力 ' +
          profile.hp +
          '</em><p>' +
          tip +
          '</p></div>'
        el('guideGuards').append(item)
      }
      for (const [selector, label, tip, cost] of skills) {
        const button = document.querySelector('#deck ' + selector)!
        const item = document.createElement('div')
        if (selector === '#sense') item.className = 'senseGuide'
        const price = selector === '#sense' ? cost : '冷却 ' + cost + ' 秒'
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
