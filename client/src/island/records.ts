export type PlayerRecord = { games: number; best: number; last: number }
export function cleanName(text: string) {
  return text.trim().normalize('NFC')
}
type StorageLike = Pick<Storage, 'getItem' | 'setItem'>
const key = (name: string) => 'island.challenge.v1.' + name
function valid(record: PlayerRecord) {
  return (
    Number.isSafeInteger(record?.games) &&
    record.games > 0 &&
    Number.isInteger(record.best) &&
    record.best >= 0 &&
    record.best <= 7 &&
    Number.isFinite(new Date(record.last).getTime()) &&
    typeof record.last === 'number'
  )
}

// Each name has its own key. An unavailable or full storage area should never
// prevent offline play, or make scores go backwards during this session.
export class Records {
  private storage?: StorageLike
  private session = new Map<string, PlayerRecord>()
  constructor(getStorage: () => StorageLike = () => localStorage) {
    try {
      this.storage = getStorage()
    } catch {
      /* Private browsing or sandboxed file. */
    }
  }
  get persistent() {
    return !!this.storage
  }
  read(name: string) {
    const id = key(cleanName(name))
    if (this.storage) {
      let raw: string | null = null
      try {
        raw = this.storage.getItem(id)
      } catch {
        this.storage = undefined
      }
      if (raw) {
        try {
          const data = JSON.parse(raw)
          if (valid(data)) return data as PlayerRecord
        } catch {
          /* Leave unrelated records intact. */
        }
      }
    }
    return this.session.get(id)
  }
  finish(name: string, score: number, now = Date.now()) {
    if (!cleanName(name) || !Number.isInteger(score) || score < 0 || score > 7)
      throw new Error('Invalid challenge')
    const prior = this.read(name)
    const record = { games: (prior?.games ?? 0) + 1, best: Math.max(score, prior?.best ?? 0), last: now }
    const id = key(cleanName(name))
    this.session.set(id, record)
    try {
      this.storage?.setItem(id, JSON.stringify(record))
    } catch {
      this.storage = undefined
    }
    return record
  }
}
