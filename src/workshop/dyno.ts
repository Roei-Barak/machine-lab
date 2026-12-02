/**
 * Engine "in action": real geometry (bore, stroke, firing order, crank layout) and a free-rev / dyno model.
 * Geometry is used for the 3D motion and the synthesised sound; torque comes from the workshop curves.
 */
import { pub, est, type Sourced } from '../machines/types'
import { SUZUKI_SWIFT_K12C } from '../machines/suzuki-swift-k12c'
import { SUZUKI_VITARA_K14C } from '../machines/suzuki-vitara-k14c'
import { SUZUKI_JIMNY_K15B } from '../machines/suzuki-jimny-k15b'
import { ENGINE_BY_ID, type Engine } from './data'
import { torqueAt } from './sim'

export const DYNO_SOURCES = [
  { id: 'ford-coyote-is', title: 'Ford Performance — 5.0 Coyote crate engine instruction sheet: bore 93 mm, stroke 92.7 mm, firing order 1-5-4-8-6-3-7-2, max 7,500 rpm', url: 'https://performanceparts.ford.com/download/instructionsheets/IS_M-6007-A50NAB_100121.PDF', accessed: '2026-12-02' },
  { id: 'coyote-rod', title: 'Coyote history (forum quoting Wikipedia, secondary): 100 mm bore spacing, 150.7 mm rod', url: 'https://www.ford-trucks.com/forums/1450374-coyote-2.html', accessed: '2026-12-02' },
  { id: 'summit-coyote', title: 'Summit Racing — Coyote cylinder numbering: 1–4 passenger side, 5–8 driver side', url: 'https://help.summitracing.com/knowledgebase/article/HE-04981/en-us', accessed: '2026-12-02' },
  { id: 'autodata-ea888', title: 'auto-data.net — Golf VIII GTI EA888 evo4: bore 82.5 mm, stroke 92.8 mm', url: 'https://www.auto-data.net/en/compare&carId1=51761&carId2=&carId3=', accessed: '2026-12-02' },
]

export type Crank = 'i4' | 'v8-cross'
export interface Geo {
  bore: Sourced<number>; stroke: Sourced<number>; rod: Sourced<number>; pitch: Sourced<number>
  firing: Sourced<number[]>; crank: Sourced<Crank>
  /** turbo only: illustrative boost dynamics */
  turbo?: { lag: number; spoolRpm: number }
}
const I4 = est([1, 3, 4, 2], { he: 'סדר ההצתה המקובל במנוע 4 בטור; לא נבדק במקור לדגם הזה', en: 'The usual inline-4 order; not checked in a source for this model' })
const I4C = est<Crank>('i4', { he: 'גל ארכובה שטוח של 4 בטור (180°)', en: 'Flat 180° inline-4 crank' })
const l = (stroke: number) => est(+(stroke * 1.65).toFixed(4), { he: 'אורך טלטל לא פורסם; יחס טיפוסי 1.65 × מהלך', en: 'Rod length not published; typical 1.65 × stroke' })
const p = (bore: number) => est(+(bore * 1.12).toFixed(4), { he: 'מרווח צילינדרים משוער', en: 'Bore spacing estimated' })

const fromProfile = (pr: typeof SUZUKI_SWIFT_K12C): Geo => ({ bore: pr.engine.bore, stroke: pr.engine.stroke, rod: pr.engine.rodLength, pitch: pr.engine.cylinderPitch, firing: I4, crank: I4C })

export const GEO: Record<string, Geo> = {
  k12c: fromProfile(SUZUKI_SWIFT_K12C),
  k15b: fromProfile(SUZUKI_JIMNY_K15B),
  k14c: { ...fromProfile(SUZUKI_VITARA_K14C), turbo: { lag: SUZUKI_VITARA_K14C.engine.turbo!.lagSeconds.v, spoolRpm: SUZUKI_VITARA_K14C.engine.turbo!.fullBoostRpm.v } },
  m20a: { bore: pub(0.0805, 'carexpert-corolla'), stroke: pub(0.0976, 'carexpert-corolla'), rod: l(0.0976), pitch: p(0.0805), firing: I4, crank: I4C },
  m254: { bore: pub(0.0804, 'autodata-c200'), stroke: pub(0.0737, 'autodata-c200'), rod: l(0.0737), pitch: p(0.0804), firing: I4, crank: I4C, turbo: { lag: 0.5, spoolRpm: 1800 } },
  ea888: { bore: pub(0.0825, 'autodata-ea888'), stroke: pub(0.0928, 'autodata-ea888'), rod: l(0.0928), pitch: p(0.0825), firing: I4, crank: I4C, turbo: { lag: 0.55, spoolRpm: 1600 } },
  coyote: {
    bore: pub(0.093, 'ford-coyote-is'), stroke: pub(0.0927, 'ford-coyote-is'), rod: pub(0.1507, 'coyote-rod'), pitch: pub(0.1, 'coyote-rod'),
    firing: pub([1, 5, 4, 8, 6, 3, 7, 2], 'ford-coyote-is'),
    crank: est<Crank>('v8-cross', { he: 'גל ארכובה "צולב" (90°), כמקובל ב-V8 אמריקאי; לא נבדק במקור', en: 'Cross-plane (90°) crank, as usual for US V8s; not checked in a source' }),
  },
}

export interface Cyl { n: number; bank: -1 | 0 | 1; x: number; beta: number; pinBase: number; fireAt: number }

/** Cylinders with bore-axis tilt (beta, rad), crank-pin base angle and firing time in the 720° cycle. */
export function cylinders(id: string): Cyl[] {
  const g = GEO[id], order = g.firing.v, pitch = g.pitch.v
  const step = 720 / order.length
  const fire = (n: number) => order.indexOf(n) * step
  if (g.crank.v === 'i4') return [1, 2, 3, 4].map((n) => ({ n, bank: 0, x: (n - 2.5) * pitch, beta: 0, pinBase: -fire(n), fireAt: fire(n) }))
  // V8: 1–4 right bank (+45°), 5–8 left bank (−45°); left bank staggered half a rod width
  return [1, 2, 3, 4, 5, 6, 7, 8].map((n) => {
    const right = n <= 4, i = right ? n - 1 : n - 5, beta = (right ? 45 : -45)
    return { n, bank: right ? 1 : -1, x: (i - 1.5) * pitch + (right ? 0 : 0.022), beta: (beta * Math.PI) / 180, pinBase: beta - fire(n), fireAt: fire(n) }
  })
}

/** Piston-pin distance from crank centre along the bore axis, for crank angle γ from TDC (deg). */
export function pinDistance(gammaDeg: number, r: number, rod: number) {
  const g = (gammaDeg * Math.PI) / 180
  return r * Math.cos(g) + Math.sqrt(rod * rod - (r * Math.sin(g)) ** 2)
}

/** Position in the 720° four-stroke cycle: 0–180 power, 180–360 exhaust, 360–540 intake, 540–720 compression. */
export const cyclePhase = (theta: number, fireAt: number) => (((theta - fireAt) % 720) + 720) % 720

export interface Live { rpm: number; theta: number; boost: number; torque: number; kw: number; limiter: boolean }
export const newLive = (idle = 800): Live => ({ rpm: idle, theta: 0, boost: 0, torque: 0, kw: 0, limiter: false })

/** Rotating inertia (kg·m²), estimated from displacement. */
const inertia = (e: Engine) => 0.06 + 0.035 * e.litres
const friction = (e: Engine, rpm: number) => (6 + 0.0022 * rpm) * e.litres

/**
 * One step. mode 'free': only friction loads the engine (it revs freely, limiter at redline).
 * mode 'sweep': a dyno brake holds rpm on a ramp, so torque is measured at each rpm.
 */
export function stepEngine(s: Live, e: Engine, throttle: number, dt: number, mode: 'free' | 'sweep', sweepRpm?: number): Live {
  const g = GEO[e.id]
  let boost = s.boost
  if (g.turbo) {
    const target = throttle * Math.min(1, Math.max(0, (s.rpm - 900) / (g.turbo.spoolRpm - 900)))
    boost += (target - boost) * Math.min(1, dt / g.turbo.lag)
  }
  const full = torqueAt(e, s.rpm)
  const boostFactor = g.turbo ? 0.5 + 0.5 * boost : 1
  const idleHold = s.rpm < 800 ? (800 - s.rpm) * 0.05 * e.litres : 0
  const limiter = s.rpm >= e.redline.v
  const T = limiter ? 0 : full * Math.max(0.04, throttle) * boostFactor + idleHold
  let rpm = s.rpm
  if (mode === 'sweep' && sweepRpm !== undefined) rpm = sweepRpm
  else {
    const w = (rpm * 2 * Math.PI) / 60
    const dw = ((T - friction(e, rpm)) / inertia(e)) * dt
    rpm = Math.max(0, ((w + dw) * 60) / (2 * Math.PI))
  }
  const theta = s.theta // advanced by the renderer (slow motion is visual only)
  return { rpm, theta, boost, torque: T, kw: (T * rpm * 2 * Math.PI) / 60 / 1000, limiter }
}

export const engineIds = () => Object.keys(GEO).filter((k) => ENGINE_BY_ID[k])
