import { create } from 'zustand'
import type { Lang, SystemId } from '../content/catalog'
import type { Level } from '../content/i18n'
import type { IsolateTarget } from './visibility'
import { crankDegPerSecond, mod } from '../sim/engine'
import {
  VEHICLE, FINAL_DRIVE, initialDrive, stepDrive, assistClutch, autoShift, wheelSpeeds, differential, gearRatio,
  radToRpm, rpmToRad, coolantRate, THERMO, type DriveState, type Gear,
  IS_4X4, transferRatio, fourWheelEngaged, windup, type TransferMode,
} from '../sim/drivetrain'
import { DEMOS, genericDemo, type Demo } from '../content/demos'
import { FAULTS, FAULT_BY_ID, type FaultId, type Fluid } from '../content/faults'
import { oilPressure, thermostatOpening, type DriveMods } from '../sim/drivetrain'

export const RPM_MIN = 700
export const RPM_MAX = VEHICLE.redline
export const RPM_IDLE = VEHICLE.idleRpm
export const RPM_HIGH = Math.round((VEHICLE.redline - 500) / 100) * 100
export const TIME_SCALES = [1, 0.1, 0.02, 0.005] as const

export type ViewLevel = 'vehicle' | 'engine' | 'drivetrain'
export type FlowKey = 'intake' | 'exhaust' | 'oil' | 'coolant' | 'fuel' | 'power' | 'gearOil' | 'ac'
export const FLOW_KEYS: FlowKey[] = ['power', 'intake', 'exhaust', 'oil', 'gearOil', 'coolant', 'fuel', 'ac']
export type { FaultId, Fluid }

export interface AppState {
  lang: Lang
  level: Level
  // selection & view
  selectedId: string | null
  hoveredId: string | null
  hiddenSystems: Partial<Record<SystemId, boolean>>
  isolate: IsolateTarget
  viewLevel: ViewLevel
  xray: boolean
  bodyOpacity: number
  blockOpacity: number
  /** false = remove all shells (body, glass, engine block/head, gearbox case). */
  shells: boolean
  exploded: boolean
  labels: boolean
  showFlow: boolean
  showLegend: boolean
  flows: Record<FlowKey, boolean>
  followCar: boolean
  cameraRequest: { kind: 'reset' | 'focus' | 'view' | 'point'; n: number; tight?: boolean; point?: [number, number, number] }
  // bench engine
  mode: 'bench' | 'drive'
  running: boolean
  paused: boolean
  rpm: number
  timeScale: number
  crankDeg: number
  speedFactor: number
  selectedCylinder: number | null
  // driving
  transmission: 'manual' | 'auto'
  clutchAssist: boolean
  throttle: number
  brake: number
  steer: number
  clutchPedal: number
  gear: Gear
  drive: DriveState
  shiftTimer: number
  message: { text: 'needClutch' | 'stalled' | 'started' | 'batteryDead' | 'transferStop' | null; t: number }
  /** part-time 4WD transfer-case mode (4x4 profiles) */
  transfer: TransferMode
  coolantT: number
  // faults, fluids, accessories (illustrative, time-accelerated)
  faults: Partial<Record<FaultId, boolean>>
  levels: Record<Fluid, number> // 0..1
  leaked: Record<Fluid, number> // litres-ish for puddle size (visual)
  acOn: boolean
  risk: { oil: number; heat: number } // 0..1, illustrative damage-risk meters
  // demos
  demo: { type: string; step: number; t: number } | null
  ghostKeep: string[] | null

  set: (p: Partial<AppState>) => void
  select: (id: string | null) => void
  toggleSystem: (s: SystemId) => void
  setIsolate: (t: IsolateTarget) => void
  setViewLevel: (v: ViewLevel) => void
  requestCamera: (kind: 'reset' | 'focus' | 'view' | 'point', tight?: boolean, point?: [number, number, number]) => void
  toggleEngine: () => void
  stepCrank: (deg: number) => void
  setMode: (m: 'bench' | 'drive') => void
  shift: (g: Gear) => void
  setTransfer: (m: TransferMode) => void
  toggleFlow: (k: FlowKey) => void
  tick: (dtSeconds: number) => void
  startTour: () => void
  startDemo: (type: string) => void
  stopDemo: () => void
  toggleFault: (id: FaultId) => void
  repairAll: () => void
  startFaultDemo: (id: FaultId) => void
}

const FULL = (): Record<Fluid, number> => ({ oil: 1, coolant: 1, brakeFluid: 1, gearOil: 1, refrigerant: 1 })
const ZERO = (): Record<Fluid, number> => ({ oil: 0, coolant: 0, brakeFluid: 0, gearOil: 0, refrigerant: 0 })

/** Fault + fluid effects on the drivetrain model. Pure; exported for tests. */
export function driveMods(st: Pick<AppState, 'faults' | 'levels' | 'acOn'>): DriveMods {
  const f = st.faults
  return {
    torqueScale: f.misfire3 ? 0.75 : 1,
    clutchScale: f.clutchWorn ? 0.38 : 1,
    brakeScale: Math.min(1, st.levels.brakeFluid / 0.4),
    throttleCap: f.fuelPumpWeak ? 0.45 : 1,
    accessoryTorque: acCompressorOn(st) ? 7 : 0,
  }
}
export const acCompressorOn = (st: Pick<AppState, 'levels' | 'acOn'>) => st.acOn && st.levels.refrigerant > 0.15
/** Cooling-system options for the thermal model. */
export function coolingOpts(st: Pick<AppState, 'faults' | 'levels' | 'acOn' | 'coolantT'>) {
  const f = st.faults
  const opening = f.thermostatStuckClosed ? 0 : f.thermostatStuckOpen ? 1 : undefined
  const coolingScale = Math.min(1, st.levels.coolant / 0.5) * (f.waterPumpFail ? 0.35 : 1)
  return { opening, coolingScale, extraHeat: acCompressorOn(st) ? 0.25 : 0 }
}

/** Per-frame kinematic angles for the 3D layer (mutable; not React state). */
export const kin = {
  inputW: 0, outputW: 0, carrierW: 0, spiderW: 0,
  inputA: 0, outputA: 0, carrierA: 0, spiderA: 0,
  wheelW: { fl: 0, fr: 0, rl: 0, rr: 0 },
  wheelA: { fl: 0, fr: 0, rl: 0, rr: 0 },
  powerOn: false,
  clutchPedal: 0, // effective (user | assist | shift)
  clutchSlip: 0, // rad/s
  accelSmooth: 0,
  // 4x4 driveline (part-time transfer case, two propshafts, two axle diffs)
  rearCarrierW: 0, frontCarrierW: 0, rearPropW: 0, frontPropW: 0, transferW: 0,
  rearCarrierA: 0, frontCarrierA: 0, rearPropA: 0, frontPropA: 0, transferA: 0,
  windup: 0,
}

/** Keyboard-held driving inputs. */
export const keysHeld = { up: false, down: false, left: false, right: false, clutch: false }

const SPIN_UP_S = 0.8
const SPIN_DOWN_S = 1.5
const SUBSTEP = 0.002

const desktop = typeof window === 'undefined' || window.innerWidth >= 768

export const useStore = create<AppState>((set, get) => ({
  lang: 'he',
  level: 'beginner',
  selectedId: null,
  hoveredId: null,
  hiddenSystems: {},
  isolate: null,
  viewLevel: 'vehicle',
  xray: false,
  bodyOpacity: 1,
  blockOpacity: 0.35,
  shells: true,
  exploded: false,
  labels: false,
  showFlow: true,
  showLegend: desktop,
  flows: { intake: false, exhaust: false, oil: false, coolant: false, fuel: false, power: true, gearOil: false, ac: false },
  followCar: true,
  cameraRequest: { kind: 'reset', n: 0 },
  mode: 'bench',
  running: false,
  paused: false,
  rpm: RPM_IDLE,
  timeScale: 0.02,
  crankDeg: 0,
  speedFactor: 0,
  selectedCylinder: null,
  transmission: 'manual',
  clutchAssist: true,
  throttle: 0,
  brake: 0,
  steer: 0,
  clutchPedal: 0,
  gear: 0,
  transfer: '2H',
  drive: initialDrive(),
  shiftTimer: 0,
  message: { text: null, t: 0 },
  coolantT: 20,
  faults: {},
  levels: FULL(),
  leaked: ZERO(),
  acOn: false,
  risk: { oil: 0, heat: 0 },
  demo: null,
  ghostKeep: null,

  set: (p) => set(p),

  toggleFault: (id) => set((st) => ({ faults: { ...st.faults, [id]: !st.faults[id] } })),
  repairAll: () => set({ faults: {}, levels: FULL(), leaked: ZERO(), risk: { oil: 0, heat: 0 }, coolantT: Math.min(get().coolantT, 90) }),
  startFaultDemo: (id) => {
    const f = FAULT_BY_ID[id]
    get().stopDemo()
    if (f.drive) get().setMode('drive')
    const flows = { ...get().flows }
    for (const k of FLOW_KEYS) flows[k] = f.flows.includes(k)
    set({ faults: { ...get().faults, [id]: true }, flows, viewLevel: f.view, xray: f.view === 'vehicle', shells: f.view !== 'drivetrain', selectedId: f.focus, isolate: null, exploded: false, paused: false })
    if (id === 'thermostatStuckOpen') set({ coolantT: 40 })
    if (id === 'misfire3') set({ selectedCylinder: 3 })
    const st = get()
    if (id !== 'batteryDead') {
      if (st.mode === 'drive' && !st.drive.running) set({ drive: { ...st.drive, running: true, engineW: rpmToRad(800) } })
      if (st.mode === 'bench') set({ running: true, rpm: id === 'misfire3' ? 800 : 1500, timeScale: id === 'misfire3' ? 0.02 : 0.1 })
    }
    // leaks: low side view of the leak point so drops and the puddle on the ground are visible
    setTimeout(() => (f.leak ? get().requestCamera('point', false, f.leak.at) : get().requestCamera('focus', false)), 40)
  },

  select: (id) => {
    const cyl = id ? Number((id.split(':')[1] ?? '').match(/^([1-4])/)?.[1]) : NaN
    set({ selectedId: id, ...(Number.isFinite(cyl) ? { selectedCylinder: cyl } : {}) })
  },

  toggleSystem: (s) => set((st) => ({ hiddenSystems: { ...st.hiddenSystems, [s]: !st.hiddenSystems[s] } })),
  setIsolate: (t) => set({ isolate: t }),
  setViewLevel: (v) => { set({ viewLevel: v }); get().requestCamera('view') },
  requestCamera: (kind, tight, point) => set((st) => ({ cameraRequest: { kind, n: st.cameraRequest.n + 1, tight, point } })),
  toggleFlow: (k) => set((st) => ({ flows: { ...st.flows, [k]: !st.flows[k] } })),

  toggleEngine: () => {
    const st = get()
    if (st.mode === 'drive') {
      const d = { ...st.drive }
      if (d.running) d.running = false
      else if (st.faults.batteryDead) { set({ message: { text: 'batteryDead', t: 3 } }); return }
      else { d.running = true; d.engineW = Math.max(d.engineW, rpmToRad(350)); d.stalled = false }
      set({ drive: d, paused: false, message: { text: d.running ? 'started' : null, t: 2 } })
    } else if (!st.running && st.faults.batteryDead) set({ message: { text: 'batteryDead', t: 3 } })
    else set({ running: !st.running, paused: false })
  },

  stepCrank: (deg) => set((st) => ({ crankDeg: mod(st.crankDeg + deg, 720), paused: true })),

  setMode: (m) => {
    const st = get()
    if (m === st.mode) return
    if (m === 'drive') {
      const d = { ...st.drive, running: st.running, engineW: st.running ? rpmToRad(st.rpm * Math.max(st.speedFactor, 0.5)) : 0 }
      set({ mode: 'drive', drive: d, timeScale: 1, gear: 0, throttle: 0, brake: 0, exploded: false, followCar: true, viewLevel: st.viewLevel === 'engine' ? 'vehicle' : st.viewLevel })
    } else {
      set({ mode: 'bench', running: st.drive.running, timeScale: 0.02, speedFactor: st.drive.running ? 1 : 0, throttle: 0, brake: 0, steer: 0 })
    }
    get().requestCamera('view')
  },

  shift: (g) => {
    const st = get()
    if (g === st.gear) return
    if (st.transmission === 'auto' && g === 1 && st.gear > 0) return
    const moving = Math.abs(st.drive.v) > 0.3
    // shifting into a gear without the clutch: refused, like a real synchromesh box would grind
    if (st.transmission === 'manual' && !st.clutchAssist && g !== 0 && st.clutchPedal < 0.6 && st.drive.running) {
      set({ message: { text: 'needClutch', t: 2.5 } }); return
    }
    // reverse only when (nearly) stopped
    if (g === -1 && st.drive.v > 0.5) { set({ message: { text: 'needClutch', t: 1.5 } }); return }
    set({ gear: g, shiftTimer: st.clutchAssist || st.transmission === 'auto' ? (moving ? 0.35 : 0) : 0 })
  },

  setTransfer: (m) => {
    const st = get()
    if (!IS_4X4 || m === st.transfer) return
    // shifting into or out of low range needs the vehicle stopped (and the clutch down / neutral)
    const lowChange = m === '4L' || st.transfer === '4L'
    if (lowChange && (Math.abs(st.drive.v) > 0.5 || (st.gear !== 0 && st.clutchPedal < 0.6 && !st.clutchAssist && st.drive.running))) {
      set({ message: { text: 'transferStop', t: 3 } }); return
    }
    set({ transfer: m })
  },

  tick: (dtReal) => {
    const st0 = get()
    /* ---- demo script (real time); applied before the physics reads the inputs ---- */
    if (st0.demo) {
      const demo = DEMOS[st0.demo.type] ?? genericDemo(st0.demo.type)
      let { step, t } = st0.demo
      t += dtReal
      if (t >= demo.steps[step].dur) {
        step += 1; t = 0
        if (step >= demo.steps.length) step = demo.loop ? demo.loopFrom ?? 0 : -1
        if (step >= 0) applyDemoStep(demo, step, get, set)
      }
      set(step >= 0 ? { demo: { type: st0.demo.type, step, t } } : { demo: null, ghostKeep: null })
    }
    const st = get()
    const patch: Partial<AppState> = {}
    if (st.message.text) patch.message = st.message.t - dtReal > 0 ? { text: st.message.text, t: st.message.t - dtReal } : { text: null, t: 0 }

    if (st.paused) { set(patch); return }

    if (st.mode === 'bench') {
      const target = st.running ? 1 : 0
      let f = st.speedFactor
      if (f !== target) {
        const rate = dtReal / (target > f ? SPIN_UP_S : SPIN_DOWN_S)
        f = target > f ? Math.min(1, f + rate) : Math.max(0, f - rate)
      }
      patch.speedFactor = f
      if (f > 0) patch.crankDeg = mod(st.crankDeg + crankDegPerSecond(st.rpm) * st.timeScale * f * dtReal, 720)
      // bench: engine in neutral, clutch engaged → input shaft follows engine
      kin.inputW = rpmToRad(st.rpm * f)
      kin.outputW = 0; kin.carrierW = 0; kin.spiderW = 0
      kin.wheelW = { fl: 0, fr: 0, rl: 0, rr: 0 }; kin.rearCarrierW = kin.frontCarrierW = kin.rearPropW = kin.frontPropW = kin.transferW = kin.windup = 0
      kin.powerOn = false
      kin.clutchPedal = 0; kin.clutchSlip = 0; kin.accelSmooth = 0
      const rpmNow = st.rpm * f
      patch.coolantT = st.coolantT + coolantRate(st.coolantT, rpmNow, 0, f > 0, 0, coolingOpts(st)) * dtReal * st.timeScale ** 0.5
      Object.assign(patch, fluidStep(st, rpmNow, f > 0, dtReal))
      advanceAngles(dtReal * st.timeScale)
      set(patch); return
    }

    /* ---- drive mode ---- */
    const dtSim = dtReal * st.timeScale
    // keyboard ramps
    let throttle = st.throttle, brake = st.brake, steer = st.steer
    if (keysHeld.up) throttle = Math.min(1, throttle + dtReal * 2.5)
    else if (st.demo == null && !throttleHold) throttle = Math.max(0, throttle - dtReal * 3)
    if (keysHeld.down) brake = Math.min(1, brake + dtReal * 3)
    else if (st.demo == null && !brakeHold) brake = Math.max(0, brake - dtReal * 4)
    if (keysHeld.left) steer = Math.min(1, steer + dtReal * 1.5)
    else if (keysHeld.right) steer = Math.max(-1, steer - dtReal * 1.5)
    else if (steerSelfCenter) steer = Math.abs(steer) < dtReal * 1.5 ? 0 : steer - Math.sign(steer) * dtReal * 1.5

    let gear = st.gear
    let shiftTimer = Math.max(0, st.shiftTimer - dtSim)
    let d = st.drive
    if (st.transmission === 'auto' && gear > 0 && shiftTimer === 0) {
      const g2 = autoShift(gear, radToRpm(d.engineW), throttle, d.v)
      if (g2 !== gear) { gear = g2; shiftTimer = 0.35 }
    }
    const userPedal = keysHeld.clutch ? 1 : st.clutchPedal
    const mods = driveMods(st)
    const n = Math.max(1, Math.ceil(dtSim / SUBSTEP))
    const h = dtSim / n
    const wasRunning = d.running
    for (let i = 0; i < n; i++) {
      const assist = st.clutchAssist || st.transmission === 'auto' ? assistClutch(d, throttle, gear) : 0
      const pedal = shiftTimer > 0 ? 1 : Math.max(userPedal, assist)
      d = stepDrive(d, { throttle: shiftTimer > 0 ? 0 : throttle, brake, steer, clutchPedal: pedal, gear, transfer: st.transfer, mods }, h)
    }
    kin.clutchPedal = shiftTimer > 0 ? 1 : Math.max(userPedal, st.clutchAssist || st.transmission === 'auto' ? assistClutch(d, throttle, gear) : 0)
    kin.clutchSlip = gear !== 0 && !d.clutchLocked ? Math.abs(d.clutchTorque) : 0
    kin.accelSmooth += (d.accel - kin.accelSmooth) * Math.min(1, dtReal * 4)
    if (wasRunning && !d.running && d.stalled) patch.message = { text: 'stalled', t: 3 }

    const rpm = radToRpm(d.engineW)
    patch.crankDeg = mod(st.crankDeg + (rpm / 60) * 360 * dtSim, 720)
    Object.assign(patch, { drive: d, throttle, brake, steer, gear, shiftTimer })
    const load = Math.max(0, d.engineTorque) / 200
    patch.coolantT = st.coolantT + coolantRate(st.coolantT, rpm, load, d.running, d.v, coolingOpts(st)) * dtSim
    Object.assign(patch, fluidStep(st, rpm, d.running, dtReal))

    // kinematics for visuals
    const ws = wheelSpeeds(d.v, steer)
    kin.wheelW = ws
    const diff = differential(ws.fl, ws.fr)
    kin.carrierW = diff.carrier
    kin.spiderW = diff.spider
    kin.outputW = -diff.carrier * FINAL_DRIVE
    const ratio = gearRatio(gear)
    if (IS_4X4) {
      // rear axle always driven; front propshaft locked to rear in 4H/4L, otherwise turned by the front wheels
      const rear = (ws.rl + ws.rr) / 2, front = (ws.fl + ws.fr) / 2
      kin.rearCarrierW = rear
      kin.frontCarrierW = fourWheelEngaged(st.transfer) ? rear : front
      kin.rearPropW = rear * FINAL_DRIVE
      kin.frontPropW = kin.frontCarrierW * FINAL_DRIVE
      kin.transferW = kin.rearPropW * transferRatio(st.transfer)
      kin.outputW = kin.transferW
      kin.windup = windup(steer, st.transfer) * Math.min(1, Math.abs(d.v) / 3)
    }
    if (gear !== 0) kin.inputW = IS_4X4 ? kin.transferW * ratio : diff.carrier * FINAL_DRIVE * ratio
    else kin.inputW = userPedal > 0.5 ? kin.inputW * Math.exp(-dtSim * 1.5) : d.engineW
    kin.powerOn = gear !== 0 && Math.abs(d.clutchTorque) > 3 && d.running
    advanceAngles(dtSim)
    set(patch)
  },

  startTour: () => {
    get().setMode('bench')
    set({
      viewLevel: 'engine', blockOpacity: 0.12, xray: false, exploded: false, isolate: null, shells: true,
      hiddenSystems: {}, running: true, paused: false, rpm: RPM_IDLE, timeScale: 0.02,
      selectedCylinder: 1, selectedId: 'piston:1', labels: true, showFlow: true,
    })
    get().requestCamera('view')
  },

  startDemo: (type) => {
    const demo = DEMOS[type] ?? genericDemo(type)
    set({ demo: { type, step: 0, t: 0 }, ghostKeep: demo.keep ?? [type], isolate: null, exploded: false, paused: false })
    applyDemoStep(demo, 0, get, set)
  },

  stopDemo: () => {
    set({ demo: null, ghostKeep: null, throttle: 0, brake: 0 })
    throttleHold = false; brakeHold = false; steerSelfCenter = true
  },
}))

/* held-pedal flags for on-screen controls (pointer down) */
export let throttleHold = false
export let brakeHold = false
export let steerSelfCenter = true
export function setPedalHold(p: 'throttle' | 'brake', v: boolean) { if (p === 'throttle') throttleHold = v; else brakeHold = v }
export function setSteerSelfCenter(v: boolean) { steerSelfCenter = v }

/** Leaks drain levels; low oil pressure / overheating raise illustrative risk meters. Real-time based. */
function fluidStep(st: AppState, rpm: number, running: boolean, dt: number): Partial<AppState> {
  const levels = { ...st.levels }, leaked = { ...st.leaked }
  let changed = false
  for (const f of FAULTS) {
    if (!st.faults[f.id] || !f.leak || f.leak.ratePerMin === 0) continue
    const k = f.leak.fluid
    const speed = k === 'oil' && running ? 1.4 : 1 // pressurised when running
    const d = Math.min(levels[k], (f.leak.ratePerMin / 60) * dt * speed)
    if (d > 0) { levels[k] -= d; leaked[k] += d; changed = true }
  }
  const risk = { ...st.risk }
  const p = oilPressure(rpm, running, levels.oil)
  if (running && p < 0.5) risk.oil = Math.min(1, risk.oil + dt * 0.04 * (0.4 + rpm / 3000))
  if (st.coolantT > 112) risk.heat = Math.min(1, risk.heat + dt * 0.03 * ((st.coolantT - 112) / 10 + 0.3))
  const riskChanged = risk.oil !== st.risk.oil || risk.heat !== st.risk.heat
  return { ...(changed ? { levels, leaked } : {}), ...(riskChanged ? { risk } : {}) }
}

function advanceAngles(dt: number) {
  kin.inputA += kin.inputW * dt
  kin.outputA += kin.outputW * dt
  kin.carrierA += kin.carrierW * dt
  kin.spiderA += kin.spiderW * dt
  for (const k of ['fl', 'fr', 'rl', 'rr'] as const) kin.wheelA[k] += kin.wheelW[k] * dt
  kin.rearCarrierA += kin.rearCarrierW * dt
  kin.frontCarrierA += kin.frontCarrierW * dt
  kin.rearPropA += kin.rearPropW * dt
  kin.frontPropA += kin.frontPropW * dt
  kin.transferA += kin.transferW * dt
}

function applyDemoStep(demo: Demo, step: number, get: () => AppState, set: (p: Partial<AppState>) => void) {
  const s = demo.steps[step]
  if (s.mode) get().setMode(s.mode)
  if (s.patch) set(s.patch)
  // driving demos need a running engine
  const st = get()
  if (st.mode === 'drive' && !st.drive.running && (s.patch?.gear || s.patch?.throttle)) {
    set({ drive: { ...st.drive, running: true, engineW: Math.max(st.drive.engineW, rpmToRad(800)), stalled: false } })
  }
  if (st.mode === 'bench' && !st.running && s.mode === 'bench') set({ running: true })
  if (s.hold) { throttleHold = !!s.hold.throttle; brakeHold = !!s.hold.brake; steerSelfCenter = !s.hold.steer }
  if (s.patch?.coolantT !== undefined) set({ coolantT: s.patch.coolantT })
  if (s.focus) {
    set({ selectedId: s.focus })
    setTimeout(() => get().requestCamera('focus', s.tight ?? true), 40)
  }
}

/** Effective (displayed) engine rpm. */
export const effectiveRpm = (s: Pick<AppState, 'rpm' | 'speedFactor' | 'mode' | 'drive'>) =>
  s.mode === 'drive' ? radToRpm(s.drive.engineW) : s.rpm * s.speedFactor

export { VEHICLE, THERMO, thermostatOpening }
