// Times are on the opening clock. The hunt has its own clock, started only after the last card.
export const scatterAt = 32.9
export const questionAt = 36.6
export const filmLength = 41.6
export const scenes = [
  { at: 0, still: 0.4, speaker: '', line: '' },
  { at: 0.65, still: 2.5, speaker: '神龙', line: '很好，你竟然能在8分钟之内集齐所有龙珠，太厉害了！' },
  { at: 8.45, still: 11, speaker: '神龙', line: '我现在可以实现你一个愿望，请说出你的愿望吧。' },
  { at: 15.65, still: 17.5, speaker: '有缘人', line: '我的愿望是……\n「七星入海，月影归舟。」' },
  { at: 21.15, still: 22.5, speaker: '神龙', line: '如你所愿。' },
  { at: 23.85, still: 25.4, speaker: '', line: '' },
  { at: 27.5, still: 28.2, speaker: '', line: '' },
  { at: 29.25, still: 30.25, speaker: '神龙', line: '你的愿望已经实现了。' },
  { at: scatterAt, still: 34.87, speaker: '', line: '' },
  { at: questionAt, still: questionAt, speaker: '', line: '下一个有缘人是谁呢？' },
  { at: 39.1, still: 40, speaker: '', line: '你是下一个有缘人！' },
]

export function openingCue(time: number) {
  for (let i = scenes.length - 1; i > 0; i--) if (time >= scenes[i].at) return scenes[i]
  return scenes[0]
}
