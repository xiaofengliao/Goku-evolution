import { test } from 'node:test'
import assert from 'node:assert/strict'
import { cleanName, Records } from '../src/island/records.ts'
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
