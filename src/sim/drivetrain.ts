/**
 * Vehicle + drivetrain model (front-wheel drive, transverse engine, 5-speed manual transaxle, open differential).
 *
 * CALCULATED (exact kinematics for the stated parameters):
 *   gear/final-drive speed relations, open-differential kinematics, Ackermann steering geometry,
 *   wheel speeds in a turn, torque multiplication through gears (with a stated efficiency),
 *   longitudinal dynamics F = m·a with rolling + aerodynamic resistance.
 *
 * PARAMETERS come from the active machine profile (src/machines), each marked published / derived / estimated.
 * ILLUSTRATIVE regardless of profile: clutch model, thermal and oil-pressure models.
 */

import { PROFILE } from '../machines/registry'

const C = PROFILE.chassis, E = PROFILE.engine, T = PROFILE.transmission

/** Vehicle parameters of the active machine profile (see src/machines for provenance). */
export const VEHICLE = {
  mass: C.mass.v, // kg
  wheelRadius: C.wheelRadius.v, // m (dynamic)
  wheelbase: C.wheelbase.v, // m
  track: C.track.v, // m
  crr: C.crr.v,
  cdA: C.cdA.v, // m²
  rho: 1.2, // kg/m³
  g: 9.81,
  maxSteer: (C.maxSteerDeg.v * Math.PI) / 180, // road-wheel angle of the inner-equivalent bicycle model
  steeringRatio: C.steeringRatio.v, // steering-wheel angle / road-wheel angle
  maxBrakeForce: C.maxBrakeForce.v, // N
  driveEfficiency: C.driveEfficiency.v,
  engineInertia: C.engineInertia.v, // kg·m² (crank + flywheel + clutch)
  clutchCapacity: C.clutchCapacity.v, // N·m
  idleRpm: E.idleRpm.v,
  redline: E.redline.v,
  stallRpm: 450,
} as const

/** 5-speed manual ratios from the profile. Index 0 = reverse (negative), 1..5 = forward. */
export const GEAR_RATIOS = [-T.reverse.v, ...T.gears.v] as const
export const FINAL_DRIVE = T.finalDrive.v
export type Gear = -1 | 0 | 1 | 2 | 3 | 4 | 5 | 6 // -1 = R, 0 = N
/** Number of forward gears of the active profile (5 or 6). */
export const N_GEARS = T.gears.v.length as 5 | 6
export const FORWARD_GEARS = Array.from({ length: N_GEARS }, (_, i) => (i + 1) as Gear)

export function gearRatio(g: Gear): number {
  if (g === 0) return 0
  return g === -1 ? GEAR_RATIOS[0] : GEAR_RATIOS[g]
}
/* ---------------- layout & part-time 4WD transfer case ---------------- */
export const LAYOUT = PROFILE.layout
export const IS_4X4 = LAYOUT === 'longitudinal-4x4-ladder'
export type TransferMode = '2H' | '4H' | '4L'
export const TRANSFER = T.transfer ? { high: T.transfer.high.v, low: T.transfer.low.v } : null
export const transferRatio = (m: TransferMode = '2H') => (TRANSFER ? (m === '4L' ? TRANSFER.low : TRANSFER.high) : 1)
export const fourWheelEngaged = (m: TransferMode = '2H') => IS_4X4 && m !== '2H'
export const totalRatio = (g: Gear, m: TransferMode = '2H') => gearRatio(g) * FINAL_DRIVE * transferRatio(m)
/**
 * Part-time 4WD has no centre differential: with 4WD engaged both propshafts turn at the same speed.
 * In a turn the front axle wants to turn faster than the rear (its wheels travel further), so the
 * driveline "winds up" and the tyres must scrub. Returns the speed mismatch as a fraction (0 = none).
 */
export function windup(steer: number, m: TransferMode): number {
  if (!fourWheelEngaged(m)) return 0
  return Math.abs(frontFactor(steer * VEHICLE.maxSteer) - 1)
}

export const rpmToRad = (rpm: number) => (rpm * 2 * Math.PI) / 60
export const radToRpm = (w: number) => (w * 60) / (2 * Math.PI)

const TORQUE_PTS = E.torqueCurve.v

/** Full-load torque curve of the active profile (N·m), linear between points. */
export const fullLoadTorque = (rpm: number) => interpCurve(TORQUE_PTS, rpm)

export function interpCurve(pts: readonly (readonly [number, number])[], rpm: number): number {
  if (rpm <= 0) return 0
  for (let i = 1; i < pts.length; i++) {
    if (rpm <= pts[i][0]) {
      const [x0, y0] = pts[i - 1], [x1, y1] = pts[i]
      return y0 + ((y1 - y0) * (rpm - x0)) / (x1 - x0)
    }
  }
  return 0
}

/** Friction / pumping drag when throttle is closed (engine braking), N·m. */
export const engineDrag = (rpm: number) => (rpm > 0 ? 12 + rpm * 0.004 : 0)

/** Net engine torque for throttle 0..1. Idle governor keeps idle when running. */
/* ---------------- turbocharger (illustrative lag model) ----------------
   The published full-load curve is the steady state WITH boost. Without boost the engine
   breathes at ~1 atm, so its torque is roughly T_full / (1 + p_boost). Boost b (0..1) builds
   with a first-order lag, so stamping on the throttle gives atmospheric torque first ("turbo lag"). */
const TB = E.aspiration === 'turbo' ? E.turbo : undefined
export const TURBO = TB ? {
  maxBoostBar: TB.maxBoostBar.v, spoolStart: TB.spoolStartRpm.v, fullBoost: TB.fullBoostRpm.v, lag: TB.lagSeconds.v,
} : null
/** 0..1: how much of full boost the turbine can make at this rpm. */
export function spool(rpm: number): number {
  if (!TURBO) return 0
  return Math.max(0, Math.min(1, (rpm - TURBO.spoolStart) / (TURBO.fullBoost - TURBO.spoolStart)))
}
/** Boost pressure (bar gauge) for boost state b at rpm. */
export const boostBar = (b: number, rpm: number) => (TURBO ? b * TURBO.maxBoostBar * spool(rpm) : 0)
/** Advance boost state b toward the throttle-commanded target. */
export function stepBoost(b: number, throttle: number, dt: number): number {
  if (!TURBO) return 0
  return b + (throttle - b) * Math.min(1, dt / TURBO.lag)
}

export function engineTorque(rpm: number, throttle: number, running: boolean, boost = 1): number {
  if (!running) return -engineDrag(rpm)
  if (rpm >= VEHICLE.redline) return -engineDrag(rpm) // fuel cut
  // idle governor: adds just enough throttle to hold idle
  const gov = rpm < VEHICLE.idleRpm + 50 ? Math.min(0.25, (VEHICLE.idleRpm + 50 - rpm) / 400) : 0
  const thr = Math.max(throttle, gov)
  const full = fullLoadTorque(rpm)
  if (!TURBO) return thr * full - (1 - thr) * engineDrag(rpm)
  const atm = full / (1 + TURBO.maxBoostBar * spool(rpm))
  return thr * atm + (full - atm) * Math.min(boost, thr) - (1 - thr) * engineDrag(rpm)
}

/* ---------------- steering & differential kinematics ---------------- */

/** Turning radius at the rear-axle centre for road-wheel (bicycle) angle δ. Infinity when straight. */
export function turnRadius(delta: number): number {
  if (Math.abs(delta) < 1e-4) return Infinity
  return VEHICLE.wheelbase / Math.tan(delta)
}

/** Ackermann angles of the two front wheels (positive = left turn). */
export function ackermann(delta: number) {
  const R = turnRadius(delta)
  if (!isFinite(R)) return { left: 0, right: 0 }
  const L = VEHICLE.wheelbase, h = VEHICLE.track / 2
  // R > 0 → left turn: left wheel is the inner one
  return { left: Math.atan(L / (R - h)), right: Math.atan(L / (R + h)) }
}

/**
 * Path radius of each wheel relative to the rear-axle centre radius.
 * Returns speed ratios (wheel ground speed / vehicle speed at rear-axle centre).
 */
export function wheelSpeedRatios(delta: number) {
  const R = turnRadius(delta)
  if (!isFinite(R)) return { fl: 1, fr: 1, rl: 1, rr: 1 }
  const L = VEHICLE.wheelbase, h = VEHICLE.track / 2
  const r = Math.abs(R), s = Math.sign(R) // s>0: left turn
  const inner = r - h, outer = r + h
  const fi = Math.hypot(inner, L) / r, fo = Math.hypot(outer, L) / r
  const ri = inner / r, ro = outer / r
  return s > 0 ? { fl: fi, fr: fo, rl: ri, rr: ro } : { fl: fo, fr: fi, rl: ro, rr: ri }
}

/** Open differential: ω_carrier = (ω_L + ω_R)/2. Spider speed about its pin (rad/s). */
export const SIDE_TEETH = 16, SPIDER_TEETH = 10
export function differential(wLeft: number, wRight: number) {
  const carrier = (wLeft + wRight) / 2
  const spider = ((wRight - wLeft) / 2) * (SIDE_TEETH / SPIDER_TEETH)
  return { carrier, spider }
}

/** Resistive force (N), always opposing motion. */
export function resistance(v: number): number {
  if (Math.abs(v) < 1e-3) return 0
  const roll = VEHICLE.crr * VEHICLE.mass * VEHICLE.g
  const aero = 0.5 * VEHICLE.rho * VEHICLE.cdA * v * v
  return Math.sign(v) * (roll + aero)
}

/* ---------------- full state & step ---------------- */

export interface DriveInputs {
  throttle: number // 0..1
  brake: number // 0..1
  steer: number // -1..1 (positive = left)
  clutchPedal: number // 0 (released) .. 1 (pressed)
  gear: Gear
  transfer?: TransferMode
  mods?: DriveMods
}

/** Fault / accessory modifiers (1 = healthy). */
export interface DriveMods {
  torqueScale?: number // misfire etc.
  clutchScale?: number // worn clutch
  brakeScale?: number // brake-fluid loss
  throttleCap?: number // weak fuel pump
  accessoryTorque?: number // N·m drawn by AC compressor etc.
}

export interface DriveState {
  v: number // m/s, along heading, at rear-axle centre
  engineW: number // rad/s
  running: boolean
  clutchLocked: boolean
  x: number; z: number; yaw: number // world pose (yaw: 0 = +X)
  // diagnostic outputs (for UI)
  engineTorque: number
  clutchTorque: number
  wheelTorque: number // total at driven wheels
  driveForce: number
  accel: number
  stalled: boolean
  /** turbo boost state 0..1 (always 0 for NA engines) */
  boost: number
}

export const initialDrive = (): DriveState => ({
  v: 0, engineW: 0, running: false, clutchLocked: false, x: 0, z: 0, yaw: 0,
  engineTorque: 0, clutchTorque: 0, wheelTorque: 0, driveForce: 0, accel: 0, stalled: false, boost: 0,
})

/** Average front-wheel (= diff carrier) ground-speed factor for the current steer angle. */
export function frontFactor(delta: number) {
  const r = wheelSpeedRatios(delta)
  return (r.fl + r.fr) / 2
}

/**
 * One physics step. Two-inertia clutch model:
 *  - slipping: engine and vehicle each integrate with the friction torque T_c = cap·engagement·sign(Δω)
 *  - locked: combined inertia, engine speed = carrier speed × total ratio
 */
export function stepDrive(s: DriveState, inp: DriveInputs, dt: number): DriveState {
  const P = VEHICLE
  const n = { ...s }
  const delta = inp.steer * P.maxSteer
  // driven axle: front on FWD; rear (axle centre, factor 1) on a part-time 4x4 — in 4H/4L the
  // locked transfer case forces the front propshaft to the rear speed
  const k = IS_4X4 ? 1 : frontFactor(delta)
  const ratio = totalRatio(inp.gear, inp.transfer)
  const m = inp.mods ?? {}
  const engagement = inp.gear === 0 ? 0 : 1 - inp.clutchPedal
  const cap = P.clutchCapacity * (m.clutchScale ?? 1) * engagement
  const rpm = radToRpm(n.engineW)
  const thrIn = Math.min(inp.throttle, m.throttleCap ?? 1)
  n.boost = n.running ? stepBoost(n.boost, thrIn, dt) : stepBoost(n.boost, 0, dt)
  const Traw = engineTorque(rpm, thrIn, n.running, n.boost)
  const Te = (Traw > 0 ? Traw * (m.torqueScale ?? 1) : Traw) - (n.running ? m.accessoryTorque ?? 0 : 0)

  // speed the gearbox input shaft would have, driven back from the wheels
  const wWheel = (n.v * k) / P.wheelRadius
  const wIn = wWheel * ratio

  // brake + resistance
  const Fres = resistance(n.v)
  const brakeF = inp.brake * P.maxBrakeForce * (m.brakeScale ?? 1)

  let Tc = 0
  let locked = n.clutchLocked && engagement > 0.98 && ratio !== 0
  const reflectedI = ratio !== 0 ? P.engineInertia * (ratio / P.wheelRadius) ** 2 : 0

  if (locked) {
    // torque needed to keep engine and wheels together
    const mEff = P.mass + reflectedI
    const Fdrive = (Te * ratio * P.driveEfficiency) / P.wheelRadius
    let a = (Fdrive - Fres) / mEff
    // brakes
    const Fb = Math.abs(n.v) > 0.05 ? Math.sign(n.v) * brakeF : 0
    a -= Fb / mEff
    // clutch torque implied by vehicle accel
    Tc = Te - P.engineInertia * (a / P.wheelRadius) * ratio
    if (Math.abs(Tc) > cap * 1.02) locked = false
    else {
      n.v += a * dt
      n.engineW = (n.v * k / P.wheelRadius) * ratio
      n.driveForce = Fdrive
    }
  }

  if (!locked) {
    const dw = n.engineW - wIn
    Tc = engagement > 0 && ratio !== 0 ? Math.max(-cap, Math.min(cap, dw * 40)) : 0 // smooth near zero slip
    // engine
    n.engineW += ((Te - Tc) / P.engineInertia) * dt
    // vehicle
    const Fdrive = ratio !== 0 ? (Tc * ratio * P.driveEfficiency) / P.wheelRadius : 0
    n.driveForce = Fdrive
    let a = (Fdrive - Fres) / P.mass
    n.v += a * dt
    // brakes: never reverse direction
    if (brakeF > 0) {
      const dv = (brakeF / P.mass) * dt
      if (Math.abs(n.v) <= dv) n.v = Math.abs(Fdrive) > brakeF ? n.v : 0
      else n.v -= Math.sign(n.v) * dv
    }
    // engagement: lock when slip vanishes
    const wInNew = (n.v * k / P.wheelRadius) * ratio
    if (engagement > 0.98 && ratio !== 0 && Math.abs(n.engineW - wInNew) < 2) {
      n.engineW = wInNew
      locked = true
    }
  }
  n.clutchLocked = locked

  if (n.engineW < 0) n.engineW = 0
  // stall: a running engine dragged below stall speed
  n.stalled = false
  if (n.running && radToRpm(n.engineW) < P.stallRpm && locked) {
    n.running = false
    n.stalled = true
  }
  if (!n.running && !locked) n.engineW = Math.max(0, n.engineW - 300 * dt) // spin down

  // kinematics in the plane (bicycle model at rear axle)
  const R = turnRadius(delta)
  const yawRate = isFinite(R) ? n.v / R : 0
  n.yaw += yawRate * dt
  n.x += Math.cos(n.yaw) * n.v * dt
  n.z -= Math.sin(n.yaw) * n.v * dt // three.js: +yaw about Y turns +X toward −Z

  n.engineTorque = Te
  n.clutchTorque = Tc
  n.wheelTorque = Tc * ratio * P.driveEfficiency
  n.accel = (n.v - s.v) / Math.max(dt, 1e-6)
  return n
}

/** Wheel angular speeds (rad/s, + = forward) for the current state. */
export function wheelSpeeds(v: number, steer: number) {
  const r = wheelSpeedRatios(steer * VEHICLE.maxSteer)
  const w = v / VEHICLE.wheelRadius
  return { fl: w * r.fl, fr: w * r.fr, rl: w * r.rl, rr: w * r.rr }
}

/** Automatic-mode shift schedule (illustrative). Returns the gear to use. */
export function autoShift(gear: Gear, rpm: number, throttle: number, v: number): Gear {
  if (gear <= 0) return gear
  const up = 2000 + throttle * 4000
  const down = 1100 + throttle * 1200
  if (rpm > up && gear < N_GEARS) return (gear + 1) as Gear
  if (rpm < down && gear > 1 && v > 0.5) return (gear - 1) as Gear
  if (v < 1 && gear > 1) return 1
  return gear
}

/* ---------------- thermal & oil (illustrative, accelerated) ---------------- */

export const THERMO = { open: 88, full: 98, ambient: 20 }
/** Thermostat opening 0..1 (linear between open and full temperatures). */
export const thermostatOpening = (T: number) => Math.max(0, Math.min(1, (T - THERMO.open) / (THERMO.full - THERMO.open)))

/** Coolant temperature rate (°C/s), time-accelerated so warm-up takes ~1 minute. */
export function coolantRate(T: number, rpm: number, load: number, running: boolean, v: number,
  opts: { coolingScale?: number; opening?: number; extraHeat?: number } = {}) {
  const heat = running ? 0.6 + (rpm / 6000) * (0.8 + 2.5 * load) + (opts.extraHeat ?? 0) : 0
  const airflow = 0.4 + Math.min(1.6, Math.abs(v) / 15) // ram air + fan
  const opening = opts.opening ?? thermostatOpening(T)
  const radiator = opening * airflow * (T - THERMO.ambient) * 0.06 * (opts.coolingScale ?? 1)
  const passive = (T - THERMO.ambient) * 0.004
  return heat - radiator - passive
}

/** Illustrative oil pressure (bar). */
export const oilPressure = (rpm: number, running: boolean, level = 1) =>
  (running || rpm > 100 ? Math.min(4.5, 0.4 + rpm / 1400) : 0) * Math.min(1, level / 0.35)

/**
 * Clutch assist (for players without a clutch pedal). Returns an effective pedal 0..1.
 *  - locked & healthy rpm → fully engaged
 *  - rpm falling toward stall → disengage
 *  - launching → engagement proportional to rpm above 1100 (like a slipping take-off)
 */
export function assistClutch(s: Pick<DriveState, 'engineW' | 'clutchLocked' | 'running'>, throttle: number, gear: Gear): number {
  if (gear === 0 || !s.running) return 1
  const rpm = radToRpm(s.engineW)
  if (s.clutchLocked) return rpm < 950 ? 1 : 0
  if (throttle < 0.02) return 1
  return 1 - Math.max(0, Math.min(1, (rpm - 1100) / 1000))
}
