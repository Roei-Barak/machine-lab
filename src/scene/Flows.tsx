import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { useStore, kin, type AppState, type FlowKey } from '../state/store'
import { explodeState } from './Part'
import { CYL_X, intakePath, exhaustPath, CHARGE_PIPE } from './Engine'
import { SPEC } from '../machines/spec'
import { IS_4X4 } from '../sim/drivetrain'
import { EXHAUST_TAIL_4X4, powerPath4x4 } from './layout4x4'
import { powerPath, IN, OUT, DIFF, slotZ, GEAR_OIL_SLOTS } from './Transaxle'
import { AC_HIGH, AC_LOW } from './Climate'
import { acCompressorOn } from '../state/store'
import { FX, RX, engineToCar } from './geom'
import { radToRpm, thermostatOpening, oilPressure } from '../sim/drivetrain'

type P3 = [number, number, number]
/** Engine-local → car frame (engine is rotated +90° about Y at ENGINE_POS). */
export const E = (x: number, y: number, z: number): P3 => engineToCar(x, y, z)
const EV = (v: THREE.Vector3): P3 => E(v.x, v.y, v.z)

export const FLOW_COLOR: Record<FlowKey, string> = {
  power: '#facc15', intake: '#60a5fa', exhaust: '#a8a29e', oil: '#f59e0b', coolant: '#22d3ee', fuel: '#fde047', gearOil: '#b45309', ac: '#93c5fd',
}

function polyline(points: P3[]) {
  const path = new THREE.CurvePath<THREE.Vector3>()
  for (let i = 1; i < points.length; i++) path.add(new THREE.LineCurve3(new THREE.Vector3(...points[i - 1]), new THREE.Vector3(...points[i])))
  return path
}

const rpmOf = (st: AppState) => (st.mode === 'drive' ? radToRpm(st.drive.engineW) : st.rpm * st.speedFactor)
const runningOf = (st: AppState) => (st.mode === 'drive' ? st.drive.running : st.running && st.speedFactor > 0.05)
const loadOf = (st: AppState) => (st.mode === 'drive' ? Math.max(0.1, st.throttle) : 0.1)

interface StreamProps {
  paths: P3[][]
  flow: FlowKey
  perPath: number
  size: number
  speed: (st: AppState) => number // visual m/s
  weight?: (st: AppState, pathIndex: number) => number // 0..1 share of particles shown
  color?: (u: number, st: AppState) => THREE.Color
}

/** Round sprite for particles. */
const DOT = (() => {
  if (typeof document === 'undefined') return null
  const c = document.createElement('canvas'); c.width = c.height = 64
  const g = c.getContext('2d')!
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32)
  grd.addColorStop(0, 'rgba(255,255,255,1)'); grd.addColorStop(0.55, 'rgba(255,255,255,0.95)'); grd.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = grd; g.fillRect(0, 0, 64, 64)
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace
  return t
})()

/** Particles moving along polylines. Fixed on-screen size; drawn on top so they stay visible through shells. */
export function Stream({ paths, flow, perPath, size, speed, weight, color }: StreamProps) {
  const curves = useMemo(() => paths.map(polyline), [paths])
  const lens = useMemo(() => curves.map((c) => c.getLength()), [curves])
  const N = perPath * paths.length
  const ref = useRef<THREE.Points>(null)
  const u = useMemo(() => Float32Array.from({ length: N }, (_, k) => ((k % perPath) + Math.random() * 0.5) / perPath), [N, perPath])
  const geo = useMemo(() => {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3))
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(N * 3), 3))
    return g
  }, [N])
  const tmpV = useMemo(() => new THREE.Vector3(), [])
  const col = useMemo(() => new THREE.Color(), [])
  const hidden = useMemo(() => new THREE.Vector3(0, -1000, 0), [])
  // size prop is legacy world size; convert to pixels
  const mat = useMemo(() => new THREE.PointsMaterial({ size: Math.max(5, size * 900), sizeAttenuation: false, map: DOT, vertexColors: true, transparent: true, depthTest: false, depthWrite: false, toneMapped: false, alphaTest: 0.05 }), [size])
  useFrame((_, dt) => {
    const st = useStore.getState()
    const m = ref.current
    if (!m) return
    const on = st.flows[flow] && explodeState.value < 0.05 && !st.paused
    m.visible = st.flows[flow] && explodeState.value < 0.05
    if (!m.visible) return
    const v = on ? speed(st) * Math.sqrt(Math.max(st.timeScale, 0.005)) : 0
    const pos = geo.attributes.position as THREE.BufferAttribute
    const cl = geo.attributes.color as THREE.BufferAttribute
    for (let p = 0; p < paths.length; p++) {
      const w = weight ? weight(st, p) : 1
      const shown = Math.round(perPath * w)
      for (let k = 0; k < perPath; k++) {
        const i = p * perPath + k
        u[i] = (u[i] + (v * dt) / lens[p]) % 1
        if (k < shown && (v > 0.001 || st.paused)) curves[p].getPointAt(u[i], tmpV)
        else tmpV.copy(hidden)
        pos.setXYZ(i, tmpV.x, tmpV.y, tmpV.z)
        const c = color ? color(u[i], st) : col.set(FLOW_COLOR[flow])
        cl.setXYZ(i, c.r, c.g, c.b)
      }
    }
    pos.needsUpdate = true
    cl.needsUpdate = true
  })
  return <points ref={ref} geometry={geo} material={mat} renderOrder={10} raycast={() => {}} frustumCulled={false} />
}

/* ---------------- path definitions (car frame) ---------------- */
const EXHAUST_TAIL: P3[] = [[1.715, 0.3, 0], [1.6, 0.2, 0.05], [1.1, 0.19, 0.15], [0.3, 0.2, 0.25], [-1.4, 0.22, 0.3], [-2.28 + RX, 0.25, 0.36], [-2.7 + RX, 0.3, 0.4]]
const TURBINE: P3[] = SPEC.turbo ? [E(0, -0.12, 0.235), E(-0.02, -0.12, 0.25)] : []
const exhaustPaths: P3[][] = CYL_X.map((x) => [...exhaustPath(x).map(EV), ...TURBINE, ...(IS_4X4 ? EXHAUST_TAIL_4X4 : EXHAUST_TAIL)])
const intakePaths: P3[][] = IS_4X4
  ? CYL_X.map((x) => [[1.35, 1.05, 0.4], [1.3, 1.12, 0.3], E(-0.3, 0.36, -0.215), ...intakePath(x).map(EV)])
  : SPEC.turbo
  // turbo: airbox → compressor → charge pipe → plenum → runners
  ? CYL_X.map((x) => [[2.25 + FX, 0.62, 0.3], [2.05 + FX, 0.5, 0.25], E(0.17, -0.12, 0.235), ...CHARGE_PIPE.map(([a, b, c]) => E(a, b, c)), ...intakePath(x).map(EV)])
  : CYL_X.map((x) => [[2.25 + FX, 0.62, 0.3], [2.0 + FX, 0.78, 0.3], [1.55, 0.84, 0.28], E(-0.3, 0.36, -0.215), ...intakePath(x).map(EV)])
const FUEL_LINE: P3[] = IS_4X4
  ? [[-1.45, 0.52, 0.18], [-1.2, 0.5, 0.38], [0.5, 0.52, 0.38], [1.1, 0.95, 0.32]]
  : [[-0.92, 0.3, -0.15], [-0.7, 0.22, -0.32], [1.0, 0.22, -0.36], [1.25, 0.6, -0.32]]
const fuelPaths: P3[][] = CYL_X.map((x) => [...FUEL_LINE, E(-0.25, 0.31, -0.146), E(x, 0.31, -0.146), E(x, 0.27, -0.12)])
const oilPaths: P3[][] = [
  // pickup → pump → filter → main gallery → main bearings → crank → back to sump
  ...[-2, -1, 0, 1, 2].map((k) => [E(-0.15, -0.155, 0.03), E(-0.175, -0.085, 0), E(-0.2, -0.02, 0.08), E(-0.2, 0.04, 0.09), E(k * 0.095, 0.04, 0.09), E(k * 0.095, 0.0, 0.03), E(k * 0.095, -0.02, 0), E(k * 0.095 + 0.03, -0.12, 0.02)]),
  // gallery → riser → camshafts → drain at timing end
  [E(-0.2, 0.04, 0.09), E(0.205, 0.04, 0.09), E(0.205, 0.3, 0.05), E(-0.2, 0.33, 0.05), E(-0.215, 0.2, 0.0), E(-0.215, -0.12, 0.0)],
  [E(0.205, 0.3, 0.05), E(0.205, 0.33, -0.05), E(-0.2, 0.33, -0.05), E(-0.215, 0.2, -0.02), E(-0.215, -0.12, 0.0)],
]
const coolantEngine: P3[][] = [[E(-0.24, 0.1, 0.075), E(-0.2, 0.13, 0.07), E(0.2, 0.13, 0.07), E(0.2, 0.13, -0.07), E(-0.2, 0.13, -0.07), E(-0.2, 0.25, -0.08), E(0.2, 0.25, -0.08), E(0.2, 0.25, 0.08), E(-0.2, 0.27, 0.1), E(-0.2, 0.275, 0.115)]]
const coolantBypass: P3[][] = [[E(-0.2, 0.275, 0.115), E(-0.235, 0.2, 0.1), E(-0.24, 0.1, 0.075)]]
const coolantRadiator: P3[][] = IS_4X4 ? [[
  E(-0.2, 0.275, 0.115), [1.4, 1.12, 0.1], [1.47, 1.12, 0.3], [1.47, 1.05, -0.3], [1.47, 0.95, 0.3], [1.47, 0.85, -0.3], [1.47, 0.78, 0.3], [1.38, 0.8, 0.15], E(-0.24, 0.1, 0.075),
]] : [[
  E(-0.2, 0.275, 0.115), [1.615, 0.69, 0.2], [1.75, 0.72, 0.3], [1.95 + FX, 0.68, 0.45], [1.98 + FX, 0.66, 0.5], [1.98 + FX, 0.62, -0.5], [1.98 + FX, 0.53, -0.5], [1.98 + FX, 0.5, 0.5], [1.98 + FX, 0.43, 0.5], [1.98 + FX, 0.4, -0.5], [1.98 + FX, 0.36, -0.5], [1.98 + FX, 0.36, 0.45],
  [1.95 + FX, 0.36, 0.45], [1.78, 0.4, 0.35], [1.6, 0.5, 0.24], E(-0.24, 0.1, 0.075),
]]

/* gear oil: splash loops thrown up by the gears from the oil in the bottom of the case */
const gearOilPaths: P3[][] = GEAR_OIL_SLOTS.map((k) => {
  const z = slotZ(k)
  return [[1.47, 0.28, z], [OUT.x - 0.05, OUT.y + 0.02, z], [OUT.x, OUT.y + 0.09, z + 0.004], [IN.x, IN.y + 0.07, z], [IN.x + 0.06, IN.y - 0.02, z], [1.52, 0.29, z], [1.47, 0.28, z]] as P3[]
}).concat([[[DIFF.x, DIFF.y - 0.11, -0.43], [DIFF.x - 0.09, DIFF.y, -0.43], [DIFF.x, DIFF.y + 0.1, -0.4], [DIFF.x + 0.09, DIFF.y + 0.02, -0.45], [DIFF.x, DIFF.y - 0.11, -0.43]]])

const C_COLD = new THREE.Color('#38bdf8'), C_HOT = new THREE.Color('#ef4444'), C_EXH_HOT = new THREE.Color('#ff7a1a'), C_EXH = new THREE.Color('#a8a29e')
const tmp = new THREE.Color()
const tempColor = (T: number) => tmp.copy(C_COLD).lerp(C_HOT, Math.max(0, Math.min(1, (T - 20) / 85)))

function PowerStream() {
  const gear = useStore((s) => (s.mode === 'drive' ? s.gear : 0))
  const transfer = useStore((s) => s.transfer)
  const paths = useMemo(() => (IS_4X4 ? powerPath4x4(gear, transfer) : powerPath(gear)), [gear, transfer])
  return (
    <Stream key={`${gear}${transfer}`} paths={paths} flow="power" perPath={26} size={0.0045}
      speed={(st) => (runningOf(st) ? 0.3 + Math.min(3, Math.abs(st.mode === 'drive' ? st.drive.engineTorque * st.drive.engineW : 0) / 15000) : 0)}
      weight={(st, p) => (paths.length === 1 ? (runningOf(st) ? 1 : 0) : kin.powerOn ? (p === 0 ? 1 : 1) : 0)} />
  )
}

export function Flows() {
  return (
    <group>
      <PowerStream />
      <Stream paths={intakePaths} flow="intake" perPath={14} size={0.009}
        speed={(st) => (runningOf(st) ? 0.25 + (rpmOf(st) / 1500) * loadOf(st) * 2 : 0)} />
      <Stream paths={exhaustPaths} flow="exhaust" perPath={16} size={0.011}
        speed={(st) => (runningOf(st) ? 0.4 + (rpmOf(st) / 1000) * (0.3 + loadOf(st)) : 0)}
        color={(u) => tmp.copy(C_EXH_HOT).lerp(C_EXH, Math.min(1, u * 1.6))} />
      <Stream paths={fuelPaths} flow="fuel" perPath={14} size={0.006}
        speed={(st) => (runningOf(st) ? 0.15 + (rpmOf(st) / 3000) * loadOf(st) * 2 : 0)} />
      <Stream paths={oilPaths} flow="oil" perPath={10} size={0.006}
        speed={(st) => oilPressure(rpmOf(st), runningOf(st), st.levels.oil) * 0.12}
        weight={(st) => Math.min(1, st.levels.oil / 0.3)} />
      {!IS_4X4 && <Stream paths={gearOilPaths} flow="gearOil" perPath={10} size={0.006}
        speed={(st) => Math.min(1.2, Math.abs(kin.outputW) / 60 + Math.abs(kin.inputW) / 200) * Math.min(1, st.levels.gearOil / 0.3)}
        weight={(st) => Math.min(1, st.levels.gearOil / 0.4)} />}
      {!IS_4X4 && <Stream paths={[AC_HIGH, AC_LOW]} flow="ac" perPath={40} size={0.007}
        speed={(st) => (acCompressorOn(st) && runningOf(st) ? 0.35 + rpmOf(st) / 5000 : 0)}
        weight={(st) => Math.min(1, st.levels.refrigerant / 0.6)}
        color={(u, st) => { void st; return tmp.copy(C_EXH_HOT).lerp(C_COLD, u > 0.5 ? 1 : Math.max(0, (u - 0.25) / 0.25) * 0.4) }} />}
      <Stream paths={coolantEngine} flow="coolant" perPath={30} size={0.008}
        speed={(st) => (runningOf(st) ? (0.15 + rpmOf(st) / 6000) * (st.faults.waterPumpFail ? 0.3 : 1) : 0)}
        weight={(st) => Math.min(1, st.levels.coolant / 0.3)}
        color={(u, st) => tempColor(st.coolantT - 6 + 6 * u)} />
      <Stream paths={coolantBypass} flow="coolant" perPath={8} size={0.008}
        speed={(st) => (runningOf(st) ? 0.15 + rpmOf(st) / 6000 : 0)}
        weight={(st) => (st.faults.thermostatStuckClosed ? 1 : st.faults.thermostatStuckOpen ? 0 : 1 - thermostatOpening(st.coolantT)) * Math.min(1, st.levels.coolant / 0.3)}
        color={(_, st) => tempColor(st.coolantT)} />
      <Stream paths={coolantRadiator} flow="coolant" perPath={60} size={0.009}
        speed={(st) => (runningOf(st) ? 0.3 + rpmOf(st) / 4000 : 0)}
        weight={(st) => (st.faults.thermostatStuckClosed ? 0 : st.faults.thermostatStuckOpen ? 1 : thermostatOpening(st.coolantT)) * Math.min(1, st.levels.coolant / 0.3)}
        color={(u, st) => tempColor(st.coolantT - Math.max(0, Math.min(1, (u - 0.18) / 0.55)) * 18)} />
    </group>
  )
}
