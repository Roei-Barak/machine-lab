/** Straight-line performance of a car with any engine from the workshop library. Pure functions, no React. */
import type { Car, Engine } from './data'

export interface Config { car: Car; engine: Engine }
export interface Result {
  t100: number | null
  t400: number | null
  vmax: number
  vmaxGear: number
  massKg: number
  kwPerTonne: number
  tractionLimited: boolean
  gearboxOverload: boolean
  fits: boolean
  trace: { t: number; v: number; x: number; gear: number; rpm: number }[]
}

const G = 9.81, RHO = 1.2, MU = 0.9, SHIFT_T = 0.5
/** rotating-mass factor: engine, gearbox and wheels add apparent mass, most in low gears */
const delta = (ig: number) => 1.04 + 0.0025 * ig * ig

export function torqueAt(e: Engine, rpm: number): number {
  const p = e.curve.v
  if (rpm <= p[0][0]) return p[0][1]
  for (let i = 1; i < p.length; i++) if (rpm <= p[i][0]) { const [a, ta] = p[i - 1], [b, tb] = p[i]; return ta + ((rpm - a) / (b - a)) * (tb - ta) }
  return 0
}

export function massOf({ car, engine }: Config) {
  const stock = car.profile.chassis.mass.v
  const stockEngineMass = ENGINE_MASS(car.stockEngine)
  return stock - stockEngineMass + engine.mass.v
}
let massLookup: (id: string) => number = () => 0
export const setEngineMassLookup = (f: (id: string) => number) => { massLookup = f }
const ENGINE_MASS = (id: string) => massLookup(id)

export function simulate(cfg: Config, tMax = 40): Result {
  const { car, engine } = cfg
  const ch = car.profile.chassis, tr = car.profile.transmission
  const gears = tr.gears.v, fd = tr.finalDrive.v, r = ch.wheelRadius.v, eta = ch.driveEfficiency.v
  const m = massOf(cfg)
  const redline = engine.redline.v
  const launch = Math.min(redline * 0.55, Math.max(2500, engine.peakTorque.v.rpm))
  const grip = MU * m * G * car.drivenAxleShare.v
  const res = (v: number) => ch.crr.v * m * G + 0.5 * RHO * ch.cdA.v * v * v
  let t = 0, v = 0, x = 0, gi = 0, shiftLeft = 0
  let t100: number | null = null, t400: number | null = null, tractionLimited = false
  const trace: Result['trace'] = []
  const dt = 0.005
  while (t < tMax) {
    const ratio = gears[gi] * fd
    let rpm = (v / r) * ratio * 60 / (2 * Math.PI)
    if (rpm >= redline - 30 && gi < gears.length - 1 && shiftLeft <= 0) { gi++; shiftLeft = SHIFT_T; continue }
    const rpmEff = Math.max(rpm, gi === 0 ? launch : rpm)
    let F = shiftLeft > 0 ? 0 : (torqueAt(engine, Math.min(rpmEff, redline)) * gears[gi] * fd * eta) / r
    if (rpm >= redline && gi === gears.length - 1) F = Math.min(F, res(v))
    if (F > grip) { F = grip; tractionLimited = true }
    const a = (F - res(v)) / (m * delta(gears[gi]))
    v = Math.max(0, v + a * dt); x += v * dt; t += dt; shiftLeft -= dt
    rpm = (v / r) * ratio * 60 / (2 * Math.PI)
    if (t100 === null && v >= 100 / 3.6) t100 = t
    if (t400 === null && x >= 400) t400 = t
    if (trace.length === 0 || t - trace[trace.length - 1].t >= 0.1) trace.push({ t, v: v * 3.6, x, gear: gi + 1, rpm: Math.max(rpm, gi === 0 && v < 1 ? launch : rpm) })
    if (t100 !== null && t400 !== null && t > 30) break
  }
  // top speed: highest speed where some gear's tractive force (below redline) still beats resistance
  let vmax = 0, vmaxGear = 1
  for (let gIdx = 0; gIdx < gears.length; gIdx++) {
    const ratio = gears[gIdx] * fd
    const vRed = (redline * 2 * Math.PI / 60) * r / ratio
    for (let vv = 1; vv <= vRed; vv += 0.25) {
      const rpm = (vv / r) * ratio * 60 / (2 * Math.PI)
      const F = (torqueAt(engine, rpm) * ratio * eta) / r
      if (F >= res(vv) && vv > vmax) { vmax = vv; vmaxGear = gIdx + 1 }
    }
  }
  return {
    t100, t400, vmax: vmax * 3.6, vmaxGear, massKg: m,
    kwPerTonne: engine.peakPower.v.kw / (m / 1000),
    tractionLimited, gearboxOverload: engine.peakTorque.v.nm > car.gearboxRating.v,
    fits: engine.layouts.includes(car.layout), trace,
  }
}
