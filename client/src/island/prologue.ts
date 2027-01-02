// Times are on the opening clock. The hunt has its own clock, started only after the last card.
export const scatterAt = 28.9
export const questionAt = 32.6
export const filmLength = questionAt + 2.5
export const scenes = [
  { at: 0, still: 0.4, speaker: '', line: '' },
  { at: 0.65, still: 2.5, speaker: '神龙', line: '很好，你竟然能在8分钟之内集齐所有龙珠，太厉害了！' },
  { at: 6.25, still: 8.8, speaker: '神龙', line: '我现在可以实现你一个愿望，请说出你的愿望吧。' },
  { at: 11.65, still: 13.5, speaker: '有缘人', line: '我的愿望是……\n「七星入海，月影归舟。」' },
  { at: 17.15, still: 18.5, speaker: '神龙', line: '如你所愿。' },
  { at: 19.85, still: 21.4, speaker: '', line: '' },
  { at: 23.5, still: 24.2, speaker: '', line: '' },
  { at: 25.25, still: 26.25, speaker: '神龙', line: '你的愿望已经实现了。' },
  { at: scatterAt, still: 30.87, speaker: '', line: '' },
  { at: questionAt, still: questionAt, speaker: '', line: '下一个有缘人是谁呢？' },
]

export function openingCue(time: number) {
  for (let i = scenes.length - 1; i > 0; i--) if (time >= scenes[i].at) return scenes[i]
  return scenes[0]
}
