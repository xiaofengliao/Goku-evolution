import type { BattleEvent } from './combat'

// Short synthesized impacts and movement sounds. Only start audio on user input.
let context: AudioContext | undefined
let enabled = true
export function wake() {
  if (!enabled || !window.AudioContext) return
  context ??= new AudioContext()
  if (context.state === 'suspended') void context.resume()
}
export function toggle() {
  enabled = !enabled
  wake()
  return enabled
}

export function sound({ name }: BattleEvent) {
  if (!enabled || !context) return
  const ctx = context
  const t = ctx.currentTime
  function sweep(f0: number, f1: number, time: number, volume: number, type: OscillatorType = 'sine') {
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = type
    osc.frequency.setValueAtTime(f0, t)
    osc.frequency.exponentialRampToValueAtTime(f1, t + time)
    gain.gain.setValueAtTime(0.001, t)
    gain.gain.exponentialRampToValueAtTime(volume, t + 0.009)
    gain.gain.exponentialRampToValueAtTime(0.0001, t + time)
    osc.connect(gain).connect(ctx.destination)
    osc.start()
    osc.stop(t + time)
  }
  if (name === 'shot' || name === 'enemyShot') sweep(name === 'shot' ? 980 : 490, 66, 0.28, 0.11, 'triangle')
  if (name === 'jump') sweep(120, 370, 0.23, 0.06)
  if (name === 'dash' || name === 'punch') sweep(390, 58, 0.14, 0.058, 'triangle')
  if (name === 'strike' || name === 'impact' || name === 'hurt') {
    sweep(174, 36, 0.19, 0.26)
    sweep(337, 69, 0.12, 0.07, 'sawtooth')
  }
  if (name === 'kill' || name === 'burst' || name === 'lost') {
    sweep(112, 23, 0.62, 0.25)
    sweep(399, 27, 0.53, 0.072, 'sawtooth')
  }
  if (name === 'wave' || name === 'won') sweep(298, 790, 0.54, 0.08)
}
