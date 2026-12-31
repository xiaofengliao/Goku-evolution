import type { BattleEvent } from './combat'

let context: AudioContext | undefined
let noise: AudioBuffer
let bus: DynamicsCompressorNode
let enabled = true

export function wake() {
  if (!enabled || !window.AudioContext) return
  if (!context) {
    context = new AudioContext()
    bus = context.createDynamicsCompressor()
    bus.threshold.value = -12
    bus.ratio.value = 5
    bus.attack.value = 0.002
    bus.release.value = 0.11
    bus.connect(context.destination)
    noise = context.createBuffer(1, context.sampleRate * 0.65, context.sampleRate)
    const data = noise.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = 2 * Math.random() - 1
  }
  if (context.state === 'suspended') void context.resume()
}
export function toggle() {
  enabled = !enabled
  wake()
  return enabled
}

export function sound({ name, value, heavy }: BattleEvent) {
  if (!enabled || !context) return
  const ctx = context
  const start = ctx.currentTime
  // Layer filtered noise (attack and cloth) over low pitched, short transients.
  function envelope(
    source: AudioScheduledSourceNode,
    output: AudioNode,
    gain: number,
    duration: number,
    attack: number,
  ) {
    const amp = ctx.createGain()
    amp.gain.setValueAtTime(0.0001, start)
    amp.gain.linearRampToValueAtTime(gain, start + attack)
    amp.gain.exponentialRampToValueAtTime(0.0001, start + duration)
    output.connect(amp).connect(bus)
    source.start(start)
    source.stop(start + duration)
  }
  function thump(from: number, to: number, duration: number, gain: number, type: OscillatorType = 'sine') {
    const osc = ctx.createOscillator()
    osc.type = type
    osc.frequency.setValueAtTime(from, start)
    osc.frequency.exponentialRampToValueAtTime(to, start + duration * 0.64)
    envelope(osc, osc, gain, duration, 0.003)
  }
  function hiss(from: number, to: number, duration: number, gain: number, attack = 0.002) {
    const source = ctx.createBufferSource()
    source.buffer = noise
    const filter = ctx.createBiquadFilter()
    filter.type = 'bandpass'
    filter.Q.value = 0.85
    filter.frequency.setValueAtTime(from, start)
    filter.frequency.exponentialRampToValueAtTime(to, start + duration * 0.67)
    source.connect(filter)
    envelope(source, filter, gain, duration, attack)
  }
  switch (name) {
    case 'punch':
      hiss(value === 3 ? 2700 : 1750, 215, value === 3 ? 0.28 : 0.16, 0.26, 0.025)
      break
    case 'strike':
    case 'hurt':
      hiss(heavy ? 4000 : 5600, 710, heavy ? 0.18 : 0.09, 0.43)
      hiss(670, 135, heavy ? 0.34 : 0.25, 0.64)
      thump(heavy ? 168 : 225, heavy ? 34 : 51, heavy ? 0.37 : 0.21, heavy ? 0.52 : 0.34)
      thump(385, 93, 0.095, 0.19, 'triangle')
      break
    case 'impact':
    case 'land':
      hiss(570, 90, 0.24, 0.28)
      thump(132, 43, 0.13, 0.145)
      break
    case 'dash':
    case 'jump':
    case 'rush':
      hiss(2700, 200, 0.3, 0.34, 0.038)
      hiss(320, 86, 0.36, 0.34)
      break
    case 'perfect':
      hiss(4200, 9600, 0.25, 0.21)
      thump(890, 1620, 0.28, 0.11)
      break
    case 'charge':
      thump(170, 1200, 0.17, 0.15, 'triangle')
      break
    case 'burst':
    case 'kill':
    case 'lost':
      if (name === 'kill' && value) thump(1450, 2850, 0.38, 0.09)
      thump(132, 25, 0.58, 0.35)
      hiss(1700, 92, 0.61, 0.52)
      break
    case 'shot':
    case 'enemyShot':
      thump(name === 'shot' ? 1080 : 620, 83, 0.28, 0.14, 'triangle')
      hiss(3700, 380, 0.26, 0.24)
      break
    case 'won':
    case 'wave':
      thump(340, 930, 0.45, 0.1)
  }
}
