import { test } from 'node:test'
import assert from 'node:assert/strict'
import { cleanName, Records } from '../src/island/records.ts'
import { filmLength, openingCue, questionAt, scatterAt, scenes } from '../src/island/prologue.ts'
import { ending } from '../src/island/rewards.ts'

function browser() {
  const data = new Map<string, string>()
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => {
      data.set(key, value)
    },
  }
}

test('reloads a matching player with games, best and most recent finish, isolating other names', () => {
  const store = browser()
  const records = new Records(() => store)
  assert.equal(cleanName('  　 '), '')
  assert.equal(records.read('悟空'), undefined)
  assert.throws(() => records.finish(' ', 2))
  assert.throws(() => records.finish('悟空', 8))
  records.finish(' 悟空 ', 0, 1000)
  assert.deepEqual(records.read('悟空'), { games: 1, best: 0, last: 1000 })
  records.finish('悟空', 7, 2000)
  records.finish('悟空', 4, 3000)
  records.finish('Kiki', 1, 4000)
  const next = new Records(() => store)
  assert.deepEqual(next.read('悟空 '), { games: 3, best: 7, last: 3000 })
  assert.deepEqual(next.read('Kiki'), { games: 1, best: 1, last: 4000 })
  assert.equal(next.read('孙悟空'), undefined)
  assert.equal(next.persistent, true)
})

test('a damaged or unavailable browser store cannot break the next match', () => {
  for (const sample of ['{', 'null', '{"games":1,"best":7,"last":2e100}', '{"games":1,"best":9,"last":3}']) {
    const records = new Records(() => ({
      getItem: () => sample,
      setItem() {
        throw new Error('Quota')
      },
    }))
    assert.equal(records.read('a'), undefined)
    records.finish('a', 4, 10)
    assert.equal(records.persistent, false)
    assert.deepEqual(records.finish('a', 2, 20), { games: 2, best: 4, last: 20 })
  }
  const offline = new Records(() => {
    throw new Error('No access')
  })
  assert.equal(offline.persistent, false)
  offline.finish('a', 5, 100)
  assert.equal(offline.read('a')?.best, 5)
})

test('each count from zero through seven unlocks its own reward tier', () => {
  for (const count of [0, 1, 2]) {
    assert.match(ending(count).title, /再接再厉/)
    assert.match(ending(count).from, /没有奖励/)
  }
  for (const [i, author] of ['克林', '武天老师', '破坏神比鲁斯', '琪琪'].entries()) {
    assert.ok(ending(3 + i).from.includes(author))
    assert.match(ending(3 + i).title, i === 3 ? /晚餐/ : /称赞/)
  }
  assert.match(ending(7).title, /召唤神龙/)
  assert.equal(ending(7).message, '明天可以不上班吗？')
})

test('the previous wish is granted before scattering, followed by the next challenger’s question', () => {
  const lines = scenes.filter((cue) => cue.speaker)
  assert.deepEqual(
    lines.map(({ speaker }) => speaker),
    ['神龙', '神龙', '有缘人', '神龙', '神龙'],
  )
  assert.match(lines[0].line, /8分钟之内集齐所有龙珠/)
  assert.match(lines[1].line, /请说出你的愿望/)
  assert.match(lines[2].line, /七星入海，月影归舟/)
  assert.match(openingCue(scatterAt - 0.01).line, /已经实现/)
  assert.equal(openingCue(scatterAt).line, '')
  assert.equal(openingCue(questionAt - 0.01).line, '')
  assert.equal(openingCue(questionAt).line, '下一个有缘人是谁呢？')
  for (let i = 0; i < 2; i++) {
    const seconds = lines[i + 1].at - lines[i].at
    assert.ok(seconds > 5 && seconds < 6)
  }
  assert.equal(scenes.at(-1), openingCue(questionAt))
  assert.equal(openingCue(filmLength - 0.1).line, '下一个有缘人是谁呢？')
  assert.equal(filmLength - questionAt, 2.5)
})

test('each reduced-motion still belongs to its own dialogue or effect', () => {
  for (const [index, cue] of scenes.entries()) {
    assert.equal(openingCue(cue.at), cue)
    assert.equal(openingCue(cue.still), cue)
    assert.ok(cue.still < (scenes[index + 1]?.at ?? filmLength))
  }
})
