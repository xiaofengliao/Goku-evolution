import type { Expression } from '../goku/kid'

export type Reward = {
  title: string
  from: string
  message: string
  expression: Expression
  reply: string
  cheer: string
}
const endings: Reward[] = [
  {
    title: '再接再厉！',
    from: '本次没有奖励',
    message: '这回没凑够三颗，先歇口气吧！',
    expression: 'oops',
    reply: '下回记得采金盏花，再用神识找找！',
    cheer: '呼…',
  },
  {
    title: '克林的称赞',
    from: '克林',
    message: '三颗！悟空，你也太快了吧！下次咱俩比比？',
    expression: 'cheer',
    reply: '好啊！输的人请吃饭！',
    cheer: '嘿！',
  },
  {
    title: '武天老师的称赞',
    from: '武天老师',
    message: '四颗！知道什么时候该出拳，什么时候该动脑了。干得好！',
    expression: 'grin',
    reply: '那明天还要送牛奶吗？',
    cheer: '嘿嘿',
  },
  {
    title: '破坏神比鲁斯的称赞',
    from: '破坏神比鲁斯',
    message: '五颗？能让我放下筷子看你跑完全程，了不起。',
    expression: 'laugh',
    reply: '咦，你在吃什么好吃的？',
    cheer: '哇！',
  },
  {
    title: '琪琪的丰盛晚餐',
    from: '琪琪的留言',
    message: '辛苦啦，悟空！今天做了你最爱吃的，米饭管够！',
    expression: 'hungry',
    reply: '我开动啦！先来十碗！',
    cheer: '咕噜',
  },
  {
    title: '七星集齐，召唤神龙！',
    from: '悟空的愿望',
    message: '明天可以不上班吗？',
    expression: 'wish',
    reply: '可以。明天是星期天。',
    cheer: '轰！',
  },
]
export function ending(score: number) {
  return endings[Math.max(0, score - 2)]
}
