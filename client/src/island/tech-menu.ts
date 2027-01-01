import { activities, distance, lootText, shownHp, orbHpMultiplier, type Monster } from './encounters'
import { pickupRadius, type Expedition } from './exploration'
import { orbs, type Point } from './plan'
import { localScale } from './radar'
import { species } from './creatures'
import {
  beamDamage,
  charge,
  blindDuration,
  contacts,
  maxKi,
  skills,
  techniques,
  type Aim,
  type Skill,
} from './techniques'
import './techniques.css'

const rules = {
  warp: '点地图选落点，可越过山河。落在警戒线内会惊醒宝袋蟾。',
  beam: '点怪物锁定。蓄力 ' + charge + ' 秒后造成 ' + beamDamage + ' 点伤害。山脊可阻挡。',
  flare: '致盲范围内所有清醒怪物 ' + blindDuration + ' 秒。打断抢珠、还击与主动攻击，不造成伤害。',
}
const el = (id: string) => document.getElementById(id)!
const byDistance = (p: Point) => (a: Point, b: Point) => distance(p, a) - distance(p, b)
const name = (m: Monster) => species[m.id].name
const priority = (m: Monster) =>
  m.carrying || m.activity === 'charge' || m.target
    ? 0
    : m.activity === 'attack' || m.activity === 'chase'
      ? 1
      : m.activity === 'sleep'
        ? 3
        : 2
export const shortcut = (code: string) =>
  skills.find((_, i) => code === 'Digit' + (i + 1) || code === 'Numpad' + (i + 1))

export function techniqueMenu(
  getRun: () => Expedition | undefined,
  draw: (canvas: HTMLCanvasElement) => void,
  onOpen: () => void,
  onCast: (skill: Skill) => void,
) {
  const dialog = el('technique') as HTMLDialogElement
  const canvas = el('targetMap') as HTMLCanvasElement
  const ctx = canvas.getContext('2d')!
  const confirm = el('castTech') as HTMLButtonElement
  const result = el('aimResult')
  const tabs = Array.from(dialog.querySelectorAll<HTMLButtonElement>('[data-skill]'))
  const buttons = Array.from(el('deck').querySelectorAll<HTMLButtonElement>('[data-skill]'))
  for (const button of [el('melee'), ...buttons, ...tabs]) {
    const cost = button.dataset.skill ? techniques[button.dataset.skill as Skill].cost : 0
    const price = document.createElement('b')
    price.className = 'kiCost'
    price.textContent = String(cost)
    price.setAttribute('aria-label', '耗气 ' + cost)
    button.append(price)
  }
  const scale = localScale(canvas)
  let aim: Aim = { skill: 'warp' },
    lastKi = -1
  function update() {
    const run = getRun()
    if (!run) return
    const ki = run.ki
    if (ki !== lastKi) {
      lastKi = ki
      el('ki').textContent = String(ki)
      el('kiLabel').setAttribute('aria-valuenow', String(ki))
      el('kiLabel').style.setProperty('--ki', (100 * ki) / maxKi + '%')
      for (const b of buttons) b.classList.toggle('spent', ki < techniques[b.dataset.skill as Skill].cost)
    }
    for (const b of buttons) if (b.disabled !== run.channeling) b.disabled = run.channeling
  }
  function paint(run: Expedition, points: Point[], error?: string) {
    draw(canvas)
    ctx.save()
    ctx.translate(canvas.width / 2, canvas.height / 2)
    ctx.beginPath()
    ctx.arc(0, 0, scale * techniques[aim.skill].range, 0, Math.PI * 2)
    ctx.lineWidth = 4
    ctx.strokeStyle = '#fcf4b2'
    ctx.setLineDash([14, 10])
    ctx.stroke()
    ctx.rect(-canvas.width / 2, -canvas.height / 2, canvas.width, canvas.height)
    ctx.fillStyle = '#081c30a6'
    ctx.fill('evenodd')
    for (const p of points) {
      const x = (p.x - run.position.x) * scale,
        z = (p.z - run.position.z) * scale
      ctx.strokeStyle = error ? '#ff8266' : '#ffed83'
      ctx.shadowBlur = 5
      ctx.shadowColor = '#0b1928'
      if (aim.skill !== 'flare') {
        ctx.beginPath()
        ctx.moveTo(0, 0)
        ctx.lineTo(x, z)
        ctx.stroke()
      }
      ctx.setLineDash([])
      ctx.beginPath()
      ctx.arc(x, z, aim.skill === 'warp' ? 28 : 55, 0, Math.PI * 2)
      ctx.stroke()
      ctx.beginPath()
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2,
          r = aim.skill === 'warp' ? 21 : 47
        ctx.moveTo(x + r * Math.cos(a), z + r * Math.sin(a))
        ctx.lineTo(x + (r + 24) * Math.cos(a), z + (r + 24) * Math.sin(a))
      }
      ctx.stroke()
    }
    ctx.restore()
  }
  function render() {
    const run = getRun()!
    const { skill } = aim,
      info = techniques[skill]
    const { landing, targets, error } = run.previewSkill(aim)
    for (const tab of tabs) tab.setAttribute('aria-pressed', String(tab.dataset.skill === skill))
    el('techName').textContent = info.name + ' · ' + info.range + ' 格'
    el('techRule').textContent = rules[skill]
    el('reserve').textContent = '气 ' + run.ki + ' / ' + maxKi
    let title = '',
      hint = ''
    const points: Point[] = []
    if (aim.skill === 'warp') {
      if (aim.point) points.push(aim.point)
      if (landing) {
        const pickup = run.balls.findIndex(
          (b) => b.seen?.live && b.state === 'ground' && distance(landing, b) <= pickupRadius,
        )
        title =
          '瞬移 ' +
          distance(run.position, landing).toFixed(1) +
          ' 格' +
          (pickup >= 0 ? ' · 落地后拾取需 2 秒' : '')
        const threat = targets.find((m) => m.profile.attack && distance(landing, m) <= m.profile.attack.range)
        const chase = targets.find((m) => m.profile.attack)
        hint = threat
          ? '落点在' + name(threat) + '的攻击范围内'
          : chase
            ? '落点在' + name(chase) + '的警戒范围内，会被追击'
            : targets.length
              ? '将惊醒' + targets.map(name).join('、')
              : '未发现警戒威胁 · 仅预判雷达内怪物'
      }
    } else if (aim.skill === 'beam' && aim.target) {
      const m = aim.target
      points.push(m)
      title = name(m) + ' · ' + (m.blind ? '致盲' : activities[m.activity]) + ' · 体力 ' + shownHp(m.hp)
      hint =
        m.hp <= beamDamage
          ? '可击败 · ' + lootText(m.profile)
          : '命中后约剩 ' + shownHp(m.hp - beamDamage) + ' 点体力'
      if (m.carrying && m.hp <= beamDamage) hint += ' · 龙珠掉落'
      if (m.pickupDelay <= charge) hint = '若命中前捡到龙珠，体力将变为 ' + shownHp(m.hp * orbHpMultiplier)
    } else if (aim.skill === 'flare' && targets.length) {
      points.push(...targets)
      title = '致盲 ' + targets.length + ' 只 · ' + targets.map(name).join('、')
      hint = targets.some((m) => m.profile.attack)
        ? '攻击暂停，趁机脱身或拾取龙珠'
        : targets.some((m) => m.airborne)
          ? '宝袋蟾落地后暂时无法捡珠'
          : '怪物暂时停在原地'
    }
    result.classList.toggle('invalid', !!error)
    result.querySelector('strong')!.textContent = title || error || ''
    result.querySelector('span')!.textContent = title
      ? error || hint
      : skill === 'warp'
        ? '点击空地或龙珠，方向键微调'
        : '可取消并继续探索'
    confirm.disabled = !!error
    confirm.textContent = '释放 · ' + info.cost + ' 气'
    paint(run, points, error)
  }
  function open(skill: Skill) {
    const run = getRun()
    if (!run || run.outcome || run.channeling) return
    if (!dialog.open) {
      onOpen()
      dialog.showModal()
    }
    if (skill === 'warp') {
      const ball = run.balls
        .filter(
          (b) => b.seen?.live && b.state === 'ground' && distance(b, run.position) <= techniques.warp.range,
        )
        .sort(byDistance(run.position))[0]
      aim = { skill, point: ball ? { x: ball.x, z: ball.z } : undefined }
    } else if (skill === 'beam') {
      const options = contacts(run, skill).sort(
        (a, b) => priority(a) - priority(b) || byDistance(run.position)(a, b),
      )
      const target =
        run.selected ?? options.find((target) => !run.previewSkill({ skill, target }).error) ?? options[0]
      aim = { skill, target }
    } else aim = { skill }
    render()
  }
  function fire() {
    const run = getRun()
    if (!dialog.open || !run || !run.cast(aim)) return
    onCast(aim.skill)
    dialog.close()
    update()
  }
  for (const b of tabs) b.onclick = () => open(b.dataset.skill as Skill)
  confirm.onclick = fire
  el('dismissTech').onclick = () => dialog.close()
  canvas.onclick = (e) => {
    const run = getRun()!
    const r = canvas.getBoundingClientRect()
    const p = {
      x: run.position.x + (((e.clientX - r.left) / r.width - 0.5) * canvas.width) / scale,
      z: run.position.z + (((e.clientY - r.top) / r.height - 0.5) * canvas.height) / scale,
    }
    if (aim.skill === 'warp') {
      const ball = run.balls.find(
        (b) =>
          b.seen?.live &&
          b.state === 'ground' &&
          distance(p, b) < 1.8 &&
          distance(b, run.position) <= techniques.warp.range,
      )
      aim.point = ball ? { x: ball.x, z: ball.z } : p
    } else if (aim.skill === 'beam') {
      const m = contacts(run, 'beam').sort(byDistance(p))[0]
      aim.target = m && distance(p, m) < 3.4 ? m : undefined
    }
    render()
  }
  dialog.onkeydown = (e) => {
    const run = getRun()!
    if (e.ctrlKey || e.metaKey || e.altKey) return
    const skill = shortcut(e.code)
    if (skill) {
      e.preventDefault()
      if (!e.repeat) open(skill)
    } else if (e.code === 'Enter' && e.target !== el('dismissTech')) {
      e.preventDefault()
      if (!e.repeat && !confirm.disabled) fire()
    } else if (e.code.startsWith('Arrow')) {
      e.preventDefault()
      const dx = Number(e.code === 'ArrowRight') - Number(e.code === 'ArrowLeft')
      const dz = Number(e.code === 'ArrowDown') - Number(e.code === 'ArrowUp')
      if (aim.skill === 'warp') {
        const p = aim.point ?? run.position
        aim.point = { x: p.x + dx, z: p.z + dz }
      } else if (aim.skill === 'beam') {
        const choices = contacts(run, 'beam')
        const i = aim.target ? choices.indexOf(aim.target) : -1
        if (choices.length) aim.target = choices[(i + dx + dz + choices.length) % choices.length]
      }
      render()
    }
    e.stopPropagation()
  }
  return { dialog, open, update }
}
