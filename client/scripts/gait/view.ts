import './style.css'
import { cases, fps, metrics, sample } from './sample'
import { path, stage } from './stage'

const cues = [
  {
    key: 54,
    title: '右脚前伸，左手在哪？',
    note: '对照 F036 和 F054。两次落脚时前手和前脚应在对侧。再看两脚经过身体下方的间距，最后观察停步时后脚怎么跟上。',
  },
  {
    key: 37,
    title: '折返时，哪只脚撑住了身体？',
    note: '从 F036 单步走到 F043。先看两只脚尖是否同时大幅移位，再看左右脚踝的横距有没有变成负数。每 0.4 秒换向一次。',
  },
  {
    key: 43,
    title: '上一步来得及走完吗？',
    note: '每 0.25 秒换向一次。对照较慢的折返，观察第一次反向后的膝盖和脚踝，再观察后几次换向时的支点。',
  },
  {
    key: 42,
    title: '转过街角时脚落在哪里？',
    note: '从 F036 开始向右转 90°。注意骨盆已经转了多少，另一只脚是否来得及迈向新方向。',
  },
  {
    key: 57,
    title: '身体在哪几帧突然转过去？',
    note: '每 0.25 秒把输入转过 45°。观察骨盆转角的起伏，再切换到连续弧线，对比同样两秒一圈的动作。',
  },
  {
    key: 95,
    title: '方向平滑后，头有没有带路？',
    note: '连续改变输入方向，每秒转过 180°。比较头与骨盆的朝向差，以及两脚在弯内、弯外的落点。此段只用于对照。',
  },
  {
    key: 52,
    title: '快速移动后怎样收脚？',
    note: '从 F052 松开冲刺和方向键。看哪只脚先着地、后脚如何跟上，再检查最后两脚能否站齐。冲刺和步行的要求不同。',
  },
]
const el = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T
const render = stage(el('model'), el('lines'))
const slider = el<HTMLInputElement>('progress'),
  toggle = el<HTMLInputElement>('skeleton')
const speed = el<HTMLSelectElement>('speed')
const pad = (n: number) => String(n).padStart(3, '0')
const angle = (n: number) => Math.abs(n).toFixed(1) + '°'
const values = [
  '较慢脚尖的单帧位移',
  '骨盆转角 · 近 100 ms',
  '头与骨盆朝向差',
  '脚踝横距 · 沿骨盆横轴',
  '本帧落脚事件',
].map((label) => {
  const row = document.createElement('div'),
    v = document.createElement('strong')
  row.append(label, v)
  el('readings').append(row)
  return v
})
let frames: ReturnType<typeof sample>, data: ReturnType<typeof metrics>
let current = 1,
  view = 0,
  index = 0,
  playing = false,
  last = 0,
  position = 0

function jointTable(f: (typeof frames)[number]) {
  const [origin, head] = f.points
  const c = Math.cos(f.pelvis),
    s = Math.sin(f.pelvis)
  const labels = ['肩', '肘', '腕', '髋', '膝', '踝', '脚跟', '脚尖']
  for (const side of [0, 1]) {
    const parts = [
      f.points[2 + side],
      f.points[4 + side],
      f.wrists[side],
      f.points[6 + side],
      f.points[8 + side],
      f.points[10 + side],
      f.heels[side],
      f.toes[side],
      head,
    ]
    const body = el(side ? 'right' : 'left')
    body.innerHTML = parts
      .map((p, i) => {
        const { x, y, z } = p.clone().sub(origin).divideScalar(f.leg)
        const coords = [-s * x - c * z, c * x - s * z, y]
        const name = i === labels.length ? '头部' : (side ? '右' : '左') + labels[i]
        return (
          '<tr><td>' +
          name +
          '</td>' +
          coords.map((v) => '<td>' + Number(v.toFixed(2)).toFixed(2) + '</td>').join('') +
          '</tr>'
        )
      })
      .join('')
  }
  el('bends').textContent =
    '左膝弯曲 ' +
    angle(f.knees[0]) +
    '　右膝弯曲 ' +
    angle(f.knees[1]) +
    '　肩与骨盆朝向差 ' +
    angle(data[index].shoulder)
}
el('joints').ontoggle = () => jointTable(frames[index])
function draw() {
  const f = frames[index],
    m = data[index]
  render(f, view, toggle.checked)
  path(el('path'), frames, index)
  el('frame').textContent = 'F' + pad(index) + ' / ' + pad(frames.length - 1)
  el('joint-frame').textContent = 'F' + pad(index)
  if (el<HTMLDetailsElement>('joints').open) jointTable(f)
  slider.value = String(index)
  values[0].textContent = m.slowToe.toFixed(1) + '% 腿长'
  values[1].textContent = angle(m.turn)
  values[2].textContent = angle(m.head)
  values[3].textContent = f.width.toFixed(2) + ' 腿长'
  values[4].textContent = f.landings + ' 次'
}
function seek(i: number) {
  playing = false
  el('play').textContent = '播放'
  position = index = Math.min(frames.length - 1, Math.max(0, i))
  draw()
}
function play() {
  if (playing) return seek(index)
  if (index === frames.length - 1) seek(0)
  playing = true
  el('play').textContent = '暂停'
  last = performance.now()
}
function update(now: number) {
  if (playing) {
    position += (Math.max(0, now - last) * fps * Number(speed.value)) / 1000
    if (position >= frames.length - 1) seek(frames.length - 1)
    else if (index !== Math.floor(position)) {
      index = Math.floor(position)
      draw()
    }
    last = now
  }
  requestAnimationFrame(update)
}
function select(i: number) {
  current = i
  const cue = cues[i]
  tabs.forEach((btn, j) => btn.setAttribute('aria-pressed', String(i === j)))
  frames = sample(i)
  data = metrics(frames)
  slider.max = String(frames.length - 1)
  el('moment').textContent = '观察点　/　F' + pad(cue.key)
  el('title').textContent = cue.title
  el('note').textContent = cue.note
  seek(cue.key)
}
const tabs = cases.map((spec, i) => {
  const btn = document.createElement('button')
  btn.textContent = spec.name
  btn.onclick = () => select(i)
  el('cases').append(btn)
  return btn
})
const views = document.querySelectorAll<HTMLButtonElement>('.views button')
views.forEach((button, i) => {
  button.setAttribute('aria-pressed', String(view === i))
  button.onclick = () => {
    view = i
    views.forEach((b, j) => b.setAttribute('aria-pressed', String(i === j)))
    draw()
  }
})
slider.oninput = () => seek(Number(slider.value))
el('prev').onclick = () => seek(index - 1)
el('next').onclick = () => seek(index + 1)
el('focus').onclick = () => seek(cues[current].key)
el('play').onclick = play
toggle.onchange = draw
window.addEventListener('keydown', (e) => {
  if (e.altKey || e.ctrlKey || e.metaKey || e.target === speed) return
  if (e.code === 'ArrowLeft' || e.code === 'ArrowRight') seek(index + (e.code === 'ArrowRight' ? 1 : -1))
  else if (e.code === 'Space' && e.target !== toggle && !(e.target instanceof HTMLButtonElement)) play()
  else return
  e.preventDefault()
})
select(1)
new ResizeObserver(draw).observe(el('stage'))
requestAnimationFrame(update)
