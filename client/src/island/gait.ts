import { clamp, floor, smooth, type Point } from './map'

const { abs, atan2, sin, cos, hypot, PI, min, max } = Math
const angle = (a: number, b: number) => atan2(sin(b - a), cos(b - a))

// An ankle target in world space. Height refers to the sole, before toe roll.
interface Foot extends Point {
  y: number
  yaw: number
  pitch: number
}

// Distances from the ankle pivot to the underside and both ends of the boot.
const sole = 0.137,
  toe = 0.27,
  heel = 0.106
export function ankleHeight(pitch: number) {
  return sole * cos(pitch) + (pitch < 0 ? -toe : heel) * sin(pitch)
}

function pushOff(foot: Foot, behind: number): Foot {
  // Roll the heel up around a stationary toe as the hip travels past the foot.
  if (behind <= 0.24) return foot
  const d = behind - 0.24
  const roll = min(0.86, d * (0.91 + 1.45 * d ** 2))
  const shift = toe * (1 - cos(roll)) + sole * sin(roll)
  return { ...foot, x: foot.x - shift * sin(foot.yaw), z: foot.z - shift * cos(foot.yaw), pitch: -roll }
}

function landing(p: Point, yaw: number, side: number, ahead: number, width: number): Foot {
  const x = p.x + side * width * cos(yaw) - ahead * sin(yaw)
  const z = p.z - side * width * sin(yaw) - ahead * cos(yaw)
  const h = floor(p.x, p.z)
  // Don't sample a far bank or cliff top while predicting a future landing.
  const y = clamp(floor(x, z), h - 0.285, h + 0.285)
  return { x, z, y, yaw: yaw - 0.14 * side, pitch: 0 }
}
function swing(from: Foot, to: Foot, t: number, lift: number, roll: number): Foot {
  // Carry toe-off momentum into the swing and ease the reach before landing.
  const push = max(0, -from.pitch) * t * (1 - t) ** 2
  const f = smooth(0, 1, t) + push * (0.85 - 5 * t ** 4)
  const arc = sin(PI * t)
  return {
    x: from.x + (to.x - from.x) * f,
    z: from.z + (to.z - from.z) * f,
    y: from.y + (to.y - from.y) * f + arc * lift,
    yaw: from.yaw + angle(from.yaw, to.yaw) * f,
    pitch: from.pitch * (1 - f) - roll * arc * sin(PI * (t + 0.24)),
  }
}

// Above walking speed gain speed mostly through cadence. The trailing leg
// must still reach the ground when the opposite boot touches down.
function stepLength(speed: number) {
  return clamp(0.48 + min(4, speed) * 0.17 + max(0, speed - 4) * 0.056, 0.49, 1.3)
}

// A change of heading can leave the planted toe far to one side. Shorten
// the current step so the hip stays within reach of that toe through transfer.
function supportTravel(foot: Foot, side: number, p: Point, heading: number) {
  const offset = toe * cos(foot.pitch) + sole * sin(foot.pitch)
  const x = foot.x - offset * sin(foot.yaw) - p.x
  const z = foot.z - offset * cos(foot.yaw) - p.z
  const across = x * cos(heading) - z * sin(heading) - side * 0.134
  const behind = x * sin(heading) + z * cos(heading)
  return max(0, Math.sqrt(max(0, 0.59 ** 2 - across ** 2)) - behind)
}
const landTime = 0.115
const recoverTime = 0.15

export class Gait {
  yaw = PI - 0.45
  feet: Foot[] = []
  private planted: Foot[] = []
  touchdown: Foot | undefined
  private heading = 0
  private support = 0
  private travel = 0
  private length = 0.41
  private wasMoving = false
  private stopping = 0
  private speed = 0
  private settling: Foot[] = []
  private initialShift: Point = { x: 0, z: 0 }
  // World-space offset so turning on the next step doesn't swing the hips
  // around the (already stationary) map position.
  weightShift: Point = { x: 0, z: 0 }
  // Signed longitudinal stride, positive with right leg forward.
  stride = 0
  // Additional knee flexion in radians while taking weight.
  compression = 0
  sway = 0
  activity = 0
  run = 0

  private rest(p: Point, i: number) {
    return landing(p, this.yaw, i * 2 - 1, 0, 0.273)
  }
  private start(heading: number, total: number, projection: number) {
    if (this.stopping > 0 || this.wasMoving) {
      const air = this.feet.map((f) => f.y - floor(f.x, f.z))
      // A tap can resume just as the leading boot finishes landing.
      this.support = abs(air[0] - air[1]) < 0.001 ? 1 - this.support : air[0] < air[1] ? 0 : 1
    } else {
      // Measure from the stance itself, since the hips and both feet may
      // have settled ahead of the map position.
      const [left, right] = this.feet
      const dot = (right.x - left.x) * sin(heading) + (right.z - left.z) * cos(heading)
      this.support = abs(dot) < 0.02 ? 1 - this.support : dot > 0 ? 1 : 0
    }
    this.planted = this.feet.slice()
    this.travel = 0
    this.length = clamp(total, 0.05, 0.41 * projection)
    this.stopping = 0
  }
  update(p: Point, dx: number, dz: number, dt: number, remaining = Infinity, projection = 1) {
    this.touchdown = undefined
    const d = hypot(dx, dz)
    const moving = d > 1e-7
    if (!this.feet.length) {
      const origin = { x: p.x - dx, z: p.z - dz }
      this.feet = [this.rest(origin, 0), this.rest(origin, 1)]
    }
    const blend = 1 - Math.exp(-19 * dt)
    // Time the steps by surface speed, then project each stride onto the map.
    this.speed += ((dt > 0 ? d / (dt * projection) : 0) - this.speed) * blend
    this.activity += ((moving ? 1 : 0) - this.activity) * blend
    this.run = smooth(3, 6.5, this.speed)
    // A burst of taps should finish the landing in progress. Restarting it
    // on every press would leave the same boot pinned indefinitely.
    const heading = moving ? atan2(-dx, -dz) : this.heading
    const turning = abs(angle(this.heading, heading)) > 1.5
    const finishing = this.stopping > 0 && this.stopping < landTime && !turning
    if (moving && !finishing) {
      if (!this.wasMoving || turning) this.start(heading, d + remaining, projection)
      this.heading = heading
      this.yaw += angle(this.yaw, heading) * (1 - Math.exp(-29 * dt))
      // Start a reversal from the settled stance. Pivoting around the map
      // position would place the first step too far from the hips.
      const shift = this.weightShift
      const lag = max(0, -(shift.x * dx + shift.z * dz) / d)
      const pivot = lag ? { x: p.x - (dx / d) * lag, z: p.z - (dz / d) * lag } : p
      // During a sharp pivot let the planted boot turn on its ball before
      // the pelvis crosses over it. Straight steps keep their exact anchor.
      for (const foot of this.planted) {
        const twist = angle(foot.yaw, this.yaw)
        const turn = twist - clamp(twist, -1.12, 1.12)
        if (!turn) continue
        const x = foot.x - pivot.x,
          z = foot.z - pivot.z
        foot.x = pivot.x + x * cos(turn) + z * sin(turn)
        foot.z = pivot.z + z * cos(turn) - x * sin(turn)
        foot.yaw += turn
      }
      this.move(pivot, d, remaining + lag, 1 - Math.exp(-54 * dt), projection)
    } else if (this.wasMoving || this.stopping > 0) {
      if (this.wasMoving) {
        this.settling = this.feet.slice()
        this.initialShift = { ...this.weightShift }
      }
      this.heading = heading
      this.yaw += angle(this.yaw, this.heading) * (1 - Math.exp(-29 * dt))
      this.settle(p, dt)
      this.stride *= 1 - blend
      this.compression *= 1 - blend
      this.sway *= 1 - blend
    }
    this.wasMoving = moving && !finishing
  }
  private move(p: Point, d: number, remaining: number, blend: number, projection: number) {
    const shift = this.weightShift
    const offset = hypot(shift.x, shift.z)
    if (offset > 0) {
      const fraction = max(0, 1 - (0.75 * d) / offset)
      shift.x *= fraction
      shift.z *= fraction
    }
    this.travel += d
    const next = stepLength(this.speed) * projection
    const lead = min((0.405 + 0.055 * smooth(4, 6.5, this.speed)) * projection, next * 0.5)
    // On a known route widen the last landing to an idle stance so neither
    // boot has to take another sideways step at the destination.
    const width = (after: number) => 0.273 - (0.087 + 0.043 * this.run) * smooth(0.45, 0.85, after)
    // One support boot stays planted until the other lands, even while braking.
    const foot = this.planted[this.support]
    this.length = min(this.length, this.travel + supportTravel(foot, 2 * this.support - 1, p, this.heading))
    const behind = (foot.x - p.x) * sin(this.yaw) + (foot.z - p.z) * cos(this.yaw)
    const rolled = pushOff(foot, behind - max(0, this.travel - this.length))
    this.feet[this.support] = rolled
    if (this.travel >= this.length) {
      this.travel -= this.length
      this.planted[this.support] = rolled
      this.support = 1 - this.support
      // Finish a short route at the destination instead of planting halfway
      // there and making a second correction after the map position stops.
      this.length = min(next, max(0.32, remaining + this.travel))
      const ahead = min(remaining, lead - this.travel)
      this.touchdown = this.planted[this.support] = landing(
        p,
        this.yaw,
        2 * this.support - 1,
        ahead,
        width(remaining),
      )
      this.feet[this.support] = this.touchdown
    }
    const phase = this.travel / this.length
    const sign = this.support * 2 - 1
    const left = this.length - this.travel
    const reach = min(remaining, left + lead)
    const other = 1 - this.support
    const target = landing(p, this.yaw, -sign, reach, width(remaining - left))
    const lift = (0.096 + min(0.106 * this.run, 0.06)) * clamp(this.length / 0.37, 0.54, 1)
    const roll = (0.22 + min(0.51 * this.run, 0.23)) * clamp(this.length / 0.37, 0.42, 1)
    this.feet[other] = swing(this.planted[other], target, phase, lift, roll)
    this.stride += (sign * cos(PI * phase) * min(1, this.length / 0.82) - this.stride) * blend
    this.sway += (sign * sin(PI * phase) * (0.036 - 0.021 * this.run) - this.sway) * blend
    // Absorb the landing early, then extend as the other leg passes under the body.
    const load = sin(PI * min(1, phase / 0.46)) ** 2
    this.compression = 0.17 * load + 0.22 * this.run ** 2
  }
  private settle(p: Point, dt: number) {
    this.stopping += dt
    // Project the original contacts onto the current heading. A second tap
    // can move the map position while the first landing is still finishing.
    const ahead = (foot: Foot) => (p.x - foot.x) * sin(this.heading) + (p.z - foot.z) * cos(this.heading)
    const planted = this.settling[this.support]
    const plantedAhead = ahead(planted)
    const free = ahead(this.settling[1 - this.support])
    const side = (planted.x - p.x) * cos(this.heading) - (planted.z - p.z) * sin(this.heading)
    const aligned =
      abs(side - (this.support * 2 - 1) * 0.2) < 0.125 &&
      abs(angle(planted.yaw, this.heading)) < 0.48 &&
      abs(planted.pitch) < 0.01
    const plantedFront = aligned && plantedAhead >= -0.14 && plantedAhead >= free - 0.001
    // Use one line across the path for both ankles and the hips. If the
    // leading boot is already down, keep its exact contact even at midstep.
    const line = plantedFront ? plantedAhead : max(0, plantedAhead, free)
    const transfer = plantedFront ? this.stopping : this.stopping - landTime
    const blend = smooth(0, recoverTime, transfer)
    this.weightShift.x = this.initialShift.x * (1 - blend) - line * sin(this.heading) * blend
    this.weightShift.z = this.initialShift.z * (1 - blend) - line * cos(this.heading) * blend
    for (let i = 0; i < 2; i++) {
      const from = this.settling[i]
      const support = i === this.support
      if (support && plantedFront) {
        this.feet[i] = from
        continue
      }
      const to = landing(p, this.heading, i * 2 - 1, line, 0.273)
      const distance = hypot(to.x - from.x, to.z - from.z)
      const t = clamp(support ? (this.stopping - landTime) / recoverTime : this.stopping / landTime, 0, 1)
      const lift = min(0.105, 0.25 * Math.sqrt(distance) + 0.026 * abs(angle(from.yaw, to.yaw)))
      // Don't lift an already airborne foot twice when braking mid-stride.
      const clearance = max(0, from.y - floor(from.x, from.z))
      this.feet[i] = t === 1 ? to : swing(from, to, smooth(0, 1, t), max(0, lift - clearance), 0.74 * lift)
      if (!support && t === 1 && this.stopping - dt < landTime && distance > 0.04) this.touchdown = to
    }
    if (this.stopping >= landTime + recoverTime) {
      this.stopping = 0
      this.stride = this.compression = this.sway = 0
      this.yaw = this.heading
    }
  }
}
