// Scales are relative to the authored meshes, not the camera or the world grid.
export const heroScale = 2 / 3
export const landmarkScale = 2 / 3
export const sizes = [0.25, 0.375, 0.5, 0.625, 0.75] as const

// One shuffled bag per family. Counts differ by at most one, without a
// repeating small-to-large pattern along paths or in clusters.
export function sizeBag(random: () => number) {
  const bag: number[] = []
  return () => {
    if (!bag.length) {
      bag.push(...sizes)
      for (let i = bag.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1))
        const tmp = bag[i]
        bag[i] = bag[j]
        bag[j] = tmp
      }
    }
    return bag.pop()!
  }
}
