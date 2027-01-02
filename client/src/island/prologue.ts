// Times are on the opening clock. The hunt has its own clock, started only after the last card.
export const scatterAt = 16.6
export const questionAt = 20.2
export const filmLength = 22.9
export const scenes = [
  { at: 0, still: 0.4, speaker: '', line: '' },
  { at: 0.65, still: 2.5, speaker: '神龙', line: '很好，你竟然能在8分钟之内集齐所有龙珠，太厉害了！' },
  { at: 5.3, still: 7, speaker: '神龙', line: '我现在可以实现你一个愿望，请说出你的愿望吧。' },
  { at: 9.4, still: 10.9, speaker: '有缘人', line: '我的愿望是……\n「七星入海，月影归舟。」' },
  { at: 12.6, still: 13.3, speaker: '神龙', line: '如你所愿。' },
  { at: 14, still: 14.35, speaker: '', line: '' },
  { at: 14.8, still: 15.5, speaker: '神龙', line: '你的愿望已经实现了。' },
  { at: scatterAt, still: 18.57, speaker: '', line: '' },
  { at: questionAt, still: questionAt, speaker: '', line: '下一个有缘人是谁呢？' },
]

export function openingCue(time: number) {
  for (let i = scenes.length - 1; i > 0; i--) if (time >= scenes[i].at) return scenes[i]
  return scenes[0]
}
