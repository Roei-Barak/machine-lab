import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { RoundedBox } from '@react-three/drei'
import * as THREE from 'three'
import { useStore } from '../state/store'
import { SPEC } from '../machines/spec'
import { spool } from '../sim/drivetrain'
import { Part, Explode, explodeState } from './Part'
import { M, camLobeGeometry, sprocketGeometry, coilGeometry, tube } from './geom'
import {
  GEOMETRY, CRANK_RADIUS, CYCLE_OFFSET, THROW_ANGLE, VALVE_TIMING,
  INTAKE_PEAK_PHASE, EXHAUST_PEAK_PHASE,
  cylinderPhase, pistonPinHeight, crankPin, rodAngle, camAngle,
  intakeValveLift, exhaustValveLift, strokeAt, combustionIntensity, isSparking, isInjecting, strokeProgress,
} from '../sim/engine'

/* ---------------- engine-frame layout (metres) ----------------
   X: along cylinder row (cyl 1 at −X, timing end at −X, flywheel at +X)
   Y: up, crank axis at y = 0
   Z: intake side −Z, exhaust side +Z                                  */
const P = GEOMETRY.cylinderPitch
export const CYL_X = [0, 1, 2, 3].map((i) => (i - 1.5) * P)
const DECK = 0.22
const HEAD_TOP = 0.30
const TILT = (13.5 * Math.PI) / 180
const VDX = 0.019, VDZ = 0.021, VR = 0.013, STEM = 0.1
const CAM_LOCAL = STEM + 0.006 + 0.015
const CAM_Y = DECK + CAM_LOCAL * Math.cos(TILT)
const CAM_Z = VDZ + CAM_LOCAL * Math.sin(TILT)
const TIMING_X = -0.228
const COMPRESSION_HEIGHT = 0.03
/**
 * The block top (DECK) is fixed so manifolds and flows stay put for every profile.
 * The crank axis is raised by Y0 so the piston crown still reaches the deck at TDC
 * for the profile's real stroke and rod length (Y0 ≈ 0 for the original geometry).
 */
const Y0 = DECK - (CRANK_RADIUS + GEOMETRY.rodLength + COMPRESSION_HEIGHT + 0.002)
const BORE_R = GEOMETRY.bore / 2 - 0.0005
const rad = THREE.MathUtils.degToRad

const crank = () => useStore.getState().crankDeg

/* ------------------------------------------------------------------ */
function Crankshaft() {
  const rot = useRef<THREE.Group>(null)
  useFrame(() => { if (rot.current) rot.current.rotation.x = rad(crank()) })
  const r = CRANK_RADIUS
  const sprocket = useMemo(() => sprocketGeometry(0.022, 20, 0.012), [])
  const mats = useMemo(() => ({ steel: M.steel(), dark: M.darkSteel() }), [])
  return (
    <Part id="crankshaft:0" inEngine position={[0, Y0, 0]} explode={[0, -0.04, 0]} label={{ at: [-0.05, -0.07, 0.1], view: 'engine' }}>
      <group ref={rot}>
        {/* main journals + snout */}
        <mesh rotation={[0, 0, Math.PI / 2]} material={mats.steel}><cylinderGeometry args={[0.018, 0.018, 0.47, 20]} /></mesh>
        {[-2, -1, 0, 1, 2].map((k) => (
          <mesh key={k} position={[k * P, 0, 0]} rotation={[0, 0, Math.PI / 2]} material={mats.steel}>
            <cylinderGeometry args={[0.026, 0.026, 0.02, 24]} />
          </mesh>
        ))}
        {/* throws: crank pin at angle −throw so that pin angle = crank − throw = piston α */}
        {CYL_X.map((x, i) => (
          <group key={i} position={[x, 0, 0]} rotation={[rad(-THROW_ANGLE[i]), 0, 0]}>
            <mesh position={[0, r, 0]} rotation={[0, 0, Math.PI / 2]} material={mats.steel}>
              <cylinderGeometry args={[0.024, 0.024, 0.026, 24]} />
            </mesh>
            {[-1, 1].map((s) => (
              <group key={s} position={[s * 0.022, 0, 0]}>
                <mesh position={[0, r / 2, 0]} material={mats.dark}><boxGeometry args={[0.014, r + 0.05, 0.062]} /></mesh>
                <mesh position={[0, -0.034, 0]} material={mats.dark}><boxGeometry args={[0.014, 0.05, 0.11]} /></mesh>
              </group>
            ))}
          </group>
        ))}
        <mesh position={[TIMING_X, 0, 0]} geometry={sprocket} material={mats.dark} />
      </group>
    </Part>
  )
}

function Flywheel() {
  const rot = useRef<THREE.Group>(null)
  useFrame(() => { if (rot.current) rot.current.rotation.x = rad(crank()) })
  const ring = useMemo(() => sprocketGeometry(0.14, 96, 0.018), [])
  const mats = useMemo(() => ({ iron: M.iron(), steel: M.darkSteel() }), [])
  return (
    <Part id="flywheel:0" inEngine position={[0.25, 0, 0]} explode={[0.14, 0, 0]} label={{ at: [0.03, 0.17, 0], view: 'engine' }}>
      <group ref={rot}>
        <mesh rotation={[0, 0, Math.PI / 2]} material={mats.iron}><cylinderGeometry args={[0.135, 0.135, 0.022, 48]} /></mesh>
        <mesh geometry={ring} material={mats.steel} />
        {[0, 1, 2, 3, 4, 5].map((k) => (
          <mesh key={k} position={[-0.012, 0.03 * Math.cos(k), 0.03 * Math.sin(k)]} rotation={[0, 0, Math.PI / 2]} material={mats.steel}>
            <cylinderGeometry args={[0.005, 0.005, 0.006, 8]} />
          </mesh>
        ))}
      </group>
    </Part>
  )
}

function PistonAndRod({ cyl }: { cyl: number }) {
  const i = cyl - 1
  const piston = useRef<THREE.Group>(null)
  const rod = useRef<THREE.Group>(null)
  useFrame(() => {
    const a = cylinderPhase(crank(), cyl) % 360
    const x = pistonPinHeight(a)
    if (piston.current) piston.current.position.y = x + Y0
    const pin = crankPin(a)
    if (rod.current) { rod.current.position.set(0, pin.y + Y0, pin.z); rod.current.rotation.x = rodAngle(a) }
  })
  const l = GEOMETRY.rodLength
  const mats = useMemo(() => ({ alu: M.alu(), steel: M.steel(), ring: M.darkSteel(), rod: M.darkSteel() }), [])
  return (
    <>
      <Part id={`piston:${cyl}`} inEngine position={[CYL_X[i], 0, 0]} label={cyl === 1 ? { at: [0, 0.14, 0.075], view: 'engine' } : undefined}>
        <group ref={piston}>
          <mesh position={[0, 0.0025, 0]} material={mats.alu}><cylinderGeometry args={[BORE_R, BORE_R, 0.055, 40]} /></mesh>
          {[0.023, 0.017, 0.011].map((y) => (
            <mesh key={y} position={[0, y, 0]} material={mats.ring}><cylinderGeometry args={[BORE_R + 0.0003, BORE_R + 0.0003, 0.0025, 40]} /></mesh>
          ))}
          <mesh rotation={[0, 0, Math.PI / 2]} material={mats.steel}><cylinderGeometry args={[0.0105, 0.0105, 0.064, 16]} /></mesh>
        </group>
      </Part>
      <Part id={`connectingRod:${cyl}`} inEngine position={[CYL_X[i], 0, 0]}>
        <group ref={rod}>
          <mesh position={[0, l / 2, 0]} material={mats.rod}><boxGeometry args={[0.012, l - 0.03, 0.018]} /></mesh>
          <mesh rotation={[0, 0, Math.PI / 2]} material={mats.rod}><cylinderGeometry args={[0.031, 0.031, 0.02, 24]} /></mesh>
          <mesh position={[0, l, 0]} rotation={[0, 0, Math.PI / 2]} material={mats.rod}><cylinderGeometry args={[0.016, 0.016, 0.02, 20]} /></mesh>
        </group>
      </Part>
    </>
  )
}

/* ---------------- valves & cams ---------------- */
function Valve({ cyl, side, ab }: { cyl: number; side: -1 | 1; ab: 'a' | 'b' }) {
  const i = cyl - 1
  const type = side < 0 ? 'intakeValve' : 'exhaustValve'
  const moving = useRef<THREE.Group>(null)
  const spring = useRef<THREE.Mesh>(null)
  const SPRING_BASE = 0.045, SPRING_LEN = STEM - 0.008 - SPRING_BASE
  useFrame(() => {
    const ph = cylinderPhase(crank(), cyl)
    const lift = side < 0 ? intakeValveLift(ph) : exhaustValveLift(ph)
    if (moving.current) moving.current.position.y = -lift
    if (spring.current) spring.current.scale.y = (SPRING_LEN - lift) / SPRING_LEN
  })
  const coil = useMemo(() => coilGeometry(0.0095, SPRING_LEN, 6, 0.0014), [SPRING_LEN])
  const mats = useMemo(() => ({
    v: side < 0 ? M.steel() : M.hotPipe(), spring: M.darkSteel(), bucket: M.alu(),
  }), [side])
  const x = CYL_X[i] + (ab === 'a' ? -VDX : VDX)
  const label = cyl === 1 && ab === 'a' ? { at: [0, 0.07, side * 0.03] as [number, number, number], view: 'engine' as const } : undefined
  return (
    <Part id={`${type}:${cyl}${ab}`} inEngine position={[x, DECK, side * VDZ]} rotation={[side * TILT, 0, 0]} explode={[0, 0.16, 0]} label={label}>
      <group ref={moving}>
        <mesh position={[0, -0.0015, 0]} material={mats.v}><cylinderGeometry args={[VR, VR * 0.75, 0.003, 28]} /></mesh>
        <mesh position={[0, STEM / 2, 0]} material={mats.v}><cylinderGeometry args={[0.0028, 0.0028, STEM, 10]} /></mesh>
        <mesh position={[0, STEM - 0.001, 0]} material={mats.bucket}><cylinderGeometry args={[0.011, 0.011, 0.014, 20]} /></mesh>
      </group>
      <mesh ref={spring} position={[0, SPRING_BASE, 0]} geometry={coil} material={mats.spring} />
    </Part>
  )
}

function Camshaft({ side }: { side: -1 | 1 }) {
  const rot = useRef<THREE.Group>(null)
  useFrame(() => { if (rot.current) rot.current.rotation.x = rad(camAngle(crank())) })
  const lobe = useMemo(() => camLobeGeometry(0.015, 0.014), [])
  const sprocket = useMemo(() => sprocketGeometry(0.044, 40, 0.012), [])
  const mats = useMemo(() => ({ steel: M.steel(), dark: M.darkSteel() }), [])
  const peak = side < 0 ? INTAKE_PEAK_PHASE : EXHAUST_PEAK_PHASE
  const id = side < 0 ? 'camshaft:intake' : 'camshaft:exhaust'
  return (
    <Part id={id} inEngine position={[0, CAM_Y, side * CAM_Z]} rotation={[side * TILT, 0, 0]} explode={[0, 0.26, side * 0.04]} label={{ at: [0.26, 0.0, side * 0.02], view: 'engine' }}>
      <group ref={rot}>
        <mesh rotation={[0, 0, Math.PI / 2]} material={mats.steel}><cylinderGeometry args={[0.011, 0.011, 0.46, 16]} /></mesh>
        {CYL_X.map((cx, i) =>
          [-VDX, VDX].map((dx) => (
            <mesh key={`${i}${dx}`} geometry={lobe} material={mats.steel}
              position={[cx + dx, 0, 0]} rotation={[-rad((CYCLE_OFFSET[i] + peak) / 2), 0, 0]} />
          )),
        )}
        <mesh position={[TIMING_X - 0.0, 0, 0]} geometry={sprocket} material={mats.dark} />
      </group>
    </Part>
  )
}

/* ---------------- timing chain ---------------- */
function TimingChain() {
  const N = 72
  const curve = useMemo(() => {
    const rk = 0.027, Rc = 0.049
    const pts: [number, number][] = [
      [Y0 - rk, 0], [Y0, -rk], [CAM_Y - 0.01, -CAM_Z - Rc], [CAM_Y + Rc, -CAM_Z], [CAM_Y + Rc * 0.8, 0],
      [CAM_Y + Rc, CAM_Z], [CAM_Y - 0.01, CAM_Z + Rc], [Y0, rk],
    ]
    return new THREE.CatmullRomCurve3(pts.map(([y, z]) => new THREE.Vector3(0, y, z)), true, 'centripetal')
  }, [])
  const len = useMemo(() => curve.getLength(), [curve])
  const tubeGeo = useMemo(() => new THREE.TubeGeometry(curve, 160, 0.0035, 6, true), [curve])
  const links = useRef<THREE.InstancedMesh>(null)
  const dummy = useMemo(() => new THREE.Object3D(), [])
  const mats = useMemo(() => ({ chain: M.darkSteel(), link: M.steel() }), [])
  useFrame(() => {
    if (!links.current) return
    const travel = rad(crank()) * 0.022 // crank sprocket pitch radius
    const s = travel / len
    for (let k = 0; k < N; k++) {
      const u = (((k / N - s) % 1) + 1) % 1
      curve.getPointAt(u, dummy.position)
      dummy.updateMatrix()
      links.current.setMatrixAt(k, dummy.matrix)
    }
    links.current.instanceMatrix.needsUpdate = true
  })
  return (
    <Part id="timingChain:0" inEngine position={[TIMING_X, 0, 0]} explode={[-0.14, 0, 0]} label={{ at: [-0.02, 0.2, 0.11], view: 'engine' }}>
      <mesh geometry={tubeGeo} material={mats.chain} />
      <instancedMesh ref={links} args={[undefined, undefined, N]} material={mats.link}>
        <boxGeometry args={[0.012, 0.006, 0.006]} />
      </instancedMesh>
    </Part>
  )
}

/* ---------------- static structure ---------------- */
function Block() {
  const mat = useMemo(() => M.block(), [])
  return (
    <Part id="engineBlock:0" inEngine kind="block" label={{ at: [0.2, 0.02, 0.13], view: 'both' }}>
      <mesh position={[0, (DECK - 0.06) / 2, 0]} material={mat}>
        <boxGeometry args={[0.43, DECK + 0.06, 0.2]} />
      </mesh>
      {CYL_X.map((x) => (
        <mesh key={x} position={[x, (DECK + 0.09) / 2, 0]} material={mat}>
          <cylinderGeometry args={[BORE_R + 0.0015, BORE_R + 0.0015, DECK - 0.09, 36, 1, true]} />
        </mesh>
      ))}
    </Part>
  )
}

function Head() {
  const mat = useMemo(() => M.block(), [])
  return (
    <Part id="cylinderHead:0" inEngine kind="block" explode={[0, 0.16, 0]} label={{ at: [0.2, 0.27, 0.13], view: 'engine' }}>
      <mesh position={[0, (DECK + HEAD_TOP) / 2, 0]} material={mat}><boxGeometry args={[0.43, HEAD_TOP - DECK, 0.22]} /></mesh>
    </Part>
  )
}

function ValveCover() {
  const mat = useMemo(() => { const m = M.block(); m.color.set('#3b4452'); return m }, [])
  return (
    <Part id="valveCover:0" inEngine kind="block" explode={[0, 0.36, 0]} label={{ at: [0.14, 0.42, -0.06], view: 'engine' }}>
      <RoundedBox args={[0.42, 0.09, 0.2]} radius={0.02} position={[0, HEAD_TOP + 0.045, 0]} material={mat} />
    </Part>
  )
}

function SparkPlug({ cyl }: { cyl: number }) {
  const mats = useMemo(() => ({ c: M.ceramic(), coil: M.black(), hex: M.steel() }), [])
  return (
    <Part id={`sparkPlug:${cyl}`} inEngine position={[CYL_X[cyl - 1], 0, 0]} explode={[0, 0.46, 0]} label={cyl === 4 ? { at: [0, 0.44, 0], view: 'engine' } : undefined}>
      <mesh position={[0, DECK + 0.025, 0]} material={mats.hex}><cylinderGeometry args={[0.007, 0.006, 0.03, 12]} /></mesh>
      <mesh position={[0, DECK + 0.07, 0]} material={mats.c}><cylinderGeometry args={[0.0055, 0.0055, 0.06, 12]} /></mesh>
      <mesh position={[0, HEAD_TOP + 0.06, 0]} material={mats.coil}><cylinderGeometry args={[0.012, 0.012, 0.12, 16]} /></mesh>
      <mesh position={[0, HEAD_TOP + 0.125, 0.006]} material={mats.coil}><boxGeometry args={[0.03, 0.02, 0.04]} /></mesh>
    </Part>
  )
}

/* intake & exhaust paths (also used by flow particles) */
export const intakePath = (x: number) => [
  new THREE.Vector3(x * 0.6, 0.36, -0.215), new THREE.Vector3(x, 0.335, -0.205), new THREE.Vector3(x, 0.3, -0.165),
  new THREE.Vector3(x, 0.272, -0.13), new THREE.Vector3(x, 0.262, -0.11), new THREE.Vector3(x, 0.245, -0.06), new THREE.Vector3(x, 0.226, -0.022),
]
export const exhaustPath = (x: number) => [
  new THREE.Vector3(x, 0.226, 0.022), new THREE.Vector3(x, 0.245, 0.06), new THREE.Vector3(x, 0.262, 0.11),
  new THREE.Vector3(x, 0.262, 0.15), new THREE.Vector3(x * 0.7, 0.18, 0.2), new THREE.Vector3(x * 0.3, 0.08, 0.215),
  new THREE.Vector3(0, 0.0, 0.215), new THREE.Vector3(0, -0.08, 0.215),
]

function IntakeManifold() {
  const mats = useMemo(() => ({ a: M.castAlu() }), [])
  const runners = useMemo(() => CYL_X.map((x) => tube([[x, 0.335, -0.205], [x, 0.3, -0.165], [x, 0.272, -0.13], [x, 0.262, -0.108]], 0.016, 24)), [])
  return (
    <Part id="intakeManifold:0" inEngine explode={[0, 0.05, -0.2]} label={{ at: [0.05, 0.43, -0.23], view: 'engine' }}>
      <mesh position={[0, 0.36, -0.215]} rotation={[0, 0, Math.PI / 2]} material={mats.a}><cylinderGeometry args={[0.045, 0.045, 0.43, 32]} /></mesh>
      {runners.map((g, k) => <mesh key={k} geometry={g} material={mats.a} />)}
    </Part>
  )
}

function ThrottleBody() {
  const mats = useMemo(() => ({ a: M.alu(), plate: M.darkSteel() }), [])
  const plate = useRef<THREE.Mesh>(null)
  useFrame(() => {
    const st = useStore.getState()
    const open = st.mode === 'drive' ? st.throttle : Math.max(0, (st.rpm - 800) / 5700) * st.speedFactor
    // closed plate sits ~6° from perpendicular; wide open = parallel to the flow
    if (plate.current) plate.current.rotation.x = 0.1 + open * (Math.PI / 2 - 0.1)
  })
  return (
    <Part id="throttleBody:0" inEngine position={[-0.245, 0.36, -0.215]} explode={[-0.08, 0.05, -0.2]} label={{ at: [-0.04, 0.06, 0], view: 'engine' }}>
      <mesh rotation={[0, 0, Math.PI / 2]} material={mats.a}><cylinderGeometry args={[0.034, 0.034, 0.05, 28, 1, true]} /></mesh>
      <mesh rotation={[0, 0, Math.PI / 2]} material={mats.a}><torusGeometry args={[0.034, 0.005, 8, 28]} /></mesh>
      <group rotation={[0, 0, Math.PI / 2]}>
        <mesh ref={plate} material={mats.plate}><cylinderGeometry args={[0.031, 0.031, 0.002, 28]} /></mesh>
      </group>
    </Part>
  )
}

function Injector({ cyl }: { cyl: number }) {
  const x = CYL_X[cyl - 1]
  const mats = useMemo(() => ({ b: M.black(), t: M.steel() }), [])
  return (
    <Part id={`fuelInjector:${cyl}`} inEngine position={[x, 0.292, -0.146]} rotation={[0.75, 0, 0]} explode={[0, 0.05, -0.2]} label={cyl === 1 ? { at: [0, 0.035, -0.02], view: 'engine' } : undefined}>
      <mesh material={mats.b}><cylinderGeometry args={[0.0075, 0.0065, 0.04, 12]} /></mesh>
      <mesh position={[0, -0.024, 0]} material={mats.t}><cylinderGeometry args={[0.004, 0.003, 0.01, 10]} /></mesh>
    </Part>
  )
}

function ExhaustManifold() {
  const mat = useMemo(() => M.hotPipe(), [])
  const pipes = useMemo(() => CYL_X.map((x) => tube(exhaustPath(x).slice(2, 7).map((v) => [v.x, v.y, v.z] as [number, number, number]), 0.016, 40)), [])
  return (
    <Part id="exhaustManifold:0" inEngine explode={[0, 0, 0.2]} label={{ at: [0.12, 0.17, 0.23], view: 'engine' }}>
      {pipes.map((g, k) => <mesh key={k} geometry={g} material={mat} />)}
      <mesh position={[0, -0.04, 0.215]} material={mat}><cylinderGeometry args={[0.028, 0.028, 0.09, 20]} /></mesh>
    </Part>
  )
}

function OilPanAndPump() {
  const pan = useMemo(() => { const m = M.block(); m.color.set('#2f3540'); return m }, [])
  const pump = useMemo(() => M.copper(), [])
  return (
    <>
      <Part id="oilPan:0" inEngine kind="block" explode={[0, -0.55, 0]} label={{ at: [0.2, -0.12, 0.11], view: 'engine' }}>
        <RoundedBox args={[0.41, 0.11, 0.19]} radius={0.015} position={[0, -0.115, 0]} material={pan} />
      </Part>
      <Part id="oilPump:0" inEngine position={[-0.175, -0.085, 0]} explode={[0, -0.42, 0]} label={{ at: [-0.03, -0.02, 0.06], view: 'engine' }}>
        <mesh material={pump}><boxGeometry args={[0.04, 0.035, 0.07]} /></mesh>
        <mesh position={[0.03, -0.035, 0.02]} material={pump}><cylinderGeometry args={[0.006, 0.006, 0.05, 8]} /></mesh>
      </Part>
    </>
  )
}

function CoolingParts() {
  const mats = useMemo(() => ({ alu: M.alu(), blue: M.blue(), dark: M.darkSteel() }), [])
  return (
    <>
      <Part id="waterPump:0" inEngine position={[-0.24, 0.1, 0.075]} explode={[-0.18, 0, 0.05]} label={{ at: [-0.02, 0.01, 0.06], view: 'engine' }}>
        <mesh rotation={[0, 0, Math.PI / 2]} material={mats.alu}><cylinderGeometry args={[0.036, 0.036, 0.012, 32]} /></mesh>
        <mesh position={[0.02, 0, 0]} rotation={[0, 0, Math.PI / 2]} material={mats.dark}><cylinderGeometry args={[0.024, 0.03, 0.03, 20]} /></mesh>
      </Part>
      <Part id="thermostat:0" inEngine position={[-0.2, 0.275, 0.115]} explode={[-0.1, 0.2, 0.05]} label={{ at: [0, 0.035, 0.03], view: 'engine' }}>
        <mesh material={mats.alu}><cylinderGeometry args={[0.018, 0.02, 0.03, 20]} /></mesh>
        <mesh position={[0, 0, 0.03]} rotation={[Math.PI / 2, 0, 0]} material={mats.blue}><cylinderGeometry args={[0.012, 0.012, 0.04, 12]} /></mesh>
      </Part>
    </>
  )
}

/* ---------------- instructional effects (not selectable) ---------------- */
const flowVisible = (st: ReturnType<typeof useStore.getState>) =>
  st.showFlow && explodeState.value < 0.05 && !st.isolate && !st.hiddenSystems.engineCore

const C_INTAKE = new THREE.Color('#3b82f6')
const C_COMP = new THREE.Color('#8b5cf6')
const C_HOT = new THREE.Color('#ff6a00')
const C_EXH = new THREE.Color('#78716c')

function CylinderCharge({ cyl }: { cyl: number }) {
  const ref = useRef<THREE.Mesh>(null)
  const spark = useRef<THREE.Mesh>(null)
  const spray = useRef<THREE.Mesh>(null)
  const mat = useMemo(() => new THREE.MeshStandardMaterial({ color: C_INTAKE, emissive: '#000', transparent: true, opacity: 0.3, depthWrite: false }), [])
  const sparkMat = useMemo(() => new THREE.MeshBasicMaterial({ color: '#7dff9a', toneMapped: false }), [])
  const sprayMat = useMemo(() => new THREE.MeshBasicMaterial({ color: '#fde047', transparent: true, opacity: 0.75, depthWrite: false }), [])
  const x = CYL_X[cyl - 1]
  useFrame(() => {
    const st = useStore.getState()
    const ph = cylinderPhase(st.crankDeg, cyl)
    const show = flowVisible(st)
    const focus = st.selectedCylinder == null || st.selectedCylinder === cyl ? 1 : 0.15
    const m = ref.current
    if (m) {
      m.visible = show
      const top = pistonPinHeight(ph % 360) + COMPRESSION_HEIGHT + Y0
      const h = Math.max(0.001, DECK - top)
      m.scale.set(1, h, 1)
      m.position.set(x, top + h / 2, 0)
      const s = strokeAt(ph), p = strokeProgress(ph)
      const ci = st.faults.misfire3 && cyl === 3 ? 0 : combustionIntensity(ph)
      if (s === 'intake') { mat.color.copy(C_INTAKE); mat.opacity = 0.28 * focus; mat.emissive.set('#000') }
      else if (s === 'compression') { mat.color.copy(C_INTAKE).lerp(C_COMP, p); mat.opacity = (0.3 + 0.3 * p) * focus; mat.emissive.copy(C_HOT).multiplyScalar(ci * 0.6) }
      else if (s === 'power' && st.faults.misfire3 && cyl === 3) { mat.color.copy(C_COMP); mat.opacity = 0.3 * focus; mat.emissive.set('#000') }
      else if (s === 'power') { mat.color.copy(C_HOT).lerp(C_EXH, p); mat.opacity = (0.75 - 0.4 * p) * focus; mat.emissive.copy(C_HOT).multiplyScalar(ci * 2.2) }
      else { mat.color.copy(C_EXH); mat.opacity = 0.35 * (1 - p * 0.5) * focus; mat.emissive.set('#000') }
    }
    if (spark.current) spark.current.visible = show && isSparking(ph) && !(st.faults.misfire3 && cyl === 3)
    if (spray.current) spray.current.visible = show && isInjecting(ph)
  })
  return (
    <group>
      <mesh ref={ref} material={mat} raycast={() => {}}>
        <cylinderGeometry args={[BORE_R - 0.001, BORE_R - 0.001, 1, 32, 1]} />
      </mesh>
      <mesh ref={spark} position={[x, DECK - 0.004, 0]} material={sparkMat} raycast={() => {}}>
        <sphereGeometry args={[0.009, 12, 12]} />
      </mesh>
      {/* fuel spray cone at injector tip, pointing down into the port */}
      <mesh ref={spray} position={[x, 0.268, -0.122]} rotation={[0.75 + Math.PI, 0, 0]} material={sprayMat} raycast={() => {}}>
        <coneGeometry args={[0.012, 0.03, 12, 1, true]} />
      </mesh>
    </group>
  )
}

function FlowParticles() {
  const PER = 7
  const paths = useMemo(() => ({
    intake: CYL_X.map((x) => new THREE.CatmullRomCurve3(intakePath(x))),
    exhaust: CYL_X.map((x) => new THREE.CatmullRomCurve3(exhaustPath(x))),
  }), [])
  const inRef = useRef<THREE.InstancedMesh>(null)
  const exRef = useRef<THREE.InstancedMesh>(null)
  const u = useRef({ in: new Float32Array(4 * PER).map((_, k) => (k % PER) / PER), ex: new Float32Array(4 * PER).map((_, k) => (k % PER) / PER) })
  const last = useRef(0)
  const dummy = useMemo(() => new THREE.Object3D(), [])
  const inMat = useMemo(() => new THREE.MeshBasicMaterial({ color: '#60a5fa', transparent: true, opacity: 0.9 }), [])
  const exMat = useMemo(() => new THREE.MeshBasicMaterial({ color: '#a8a29e', transparent: true, opacity: 0.9 }), [])
  useFrame(() => {
    const st = useStore.getState()
    const show = flowVisible(st)
    if (inRef.current) inRef.current.visible = show
    if (exRef.current) exRef.current.visible = show
    const dCrank = ((st.crankDeg - last.current) % 720 + 720) % 720
    last.current = st.crankDeg
    if (!show) return
    const step = dCrank > 360 ? 0 : dCrank // ignore backward steps
    for (let c = 0; c < 4; c++) {
      const ph = cylinderPhase(st.crankDeg, c + 1)
      const li = intakeValveLift(ph) / VALVE_TIMING.maxLift
      const le = exhaustValveLift(ph) / VALVE_TIMING.maxLift
      const focus = st.selectedCylinder == null || st.selectedCylinder === c + 1
      for (let k = 0; k < PER; k++) {
        const idx = c * PER + k
        u.current.in[idx] = (u.current.in[idx] + step * li * 0.006) % 1
        u.current.ex[idx] = (u.current.ex[idx] + step * le * 0.006) % 1
        const sIn = li > 0.02 && focus ? 1 : 0
        const sEx = le > 0.02 && focus ? 1 : 0
        paths.intake[c].getPointAt(u.current.in[idx], dummy.position)
        dummy.scale.setScalar(sIn); dummy.updateMatrix(); inRef.current!.setMatrixAt(idx, dummy.matrix)
        paths.exhaust[c].getPointAt(u.current.ex[idx], dummy.position)
        dummy.scale.setScalar(sEx); dummy.updateMatrix(); exRef.current!.setMatrixAt(idx, dummy.matrix)
      }
    }
    inRef.current!.instanceMatrix.needsUpdate = true
    exRef.current!.instanceMatrix.needsUpdate = true
  })
  return (
    <>
      <instancedMesh ref={inRef} args={[undefined, undefined, 4 * PER]} material={inMat} raycast={() => {}}>
        <sphereGeometry args={[0.0055, 8, 8]} />
      </instancedMesh>
      <instancedMesh ref={exRef} args={[undefined, undefined, 4 * PER]} material={exMat} raycast={() => {}}>
        <sphereGeometry args={[0.0065, 8, 8]} />
      </instancedMesh>
    </>
  )
}

/* ------------------------------------------------------------------ */

/* ---------------- turbocharger (turbo profiles only) ----------------
   Exhaust spins the turbine (hot side); a shared shaft spins the compressor (cold side),
   which pushes air through the charge pipe into the intake plenum. */
export const TURBO_C = { turbine: [0, -0.12, 0.235] as const, compressor: [0.105, -0.12, 0.235] as const }
export const CHARGE_PIPE: [number, number, number][] = [[0.105, -0.12, 0.235], [0.2, -0.06, 0.27], [0.27, 0.12, 0.22], [0.28, 0.33, 0.05], [0.26, 0.37, -0.12], [0.215, 0.36, -0.215]]
function Turbocharger() {
  const shaft = useRef<THREE.Group>(null)
  const mats = useMemo(() => ({ hot: M.hotPipe(), cold: M.castAlu(), wheelHot: M.darkSteel(), wheelCold: M.alu() }), [])
  const pipe = useMemo(() => tube(CHARGE_PIPE, 0.022, 40), [])
  const wheel = (mat: THREE.Material, r: number) => (
    <group>
      <mesh rotation={[0, 0, Math.PI / 2]} material={mat}><cylinderGeometry args={[r * 0.35, r * 0.6, 0.03, 16]} /></mesh>
      {Array.from({ length: 10 }, (_, k) => (
        <mesh key={k} rotation={[(k * Math.PI) / 5, 0, 0]} position={[0, 0, 0]} material={mat}>
          <boxGeometry args={[0.026, r * 2, 0.0025]} />
        </mesh>
      ))}
    </group>
  )
  useFrame((_, dt) => {
    const st = useStore.getState()
    const b = st.mode === 'drive' ? (st.drive.running ? st.drive.boost * spool(st.drive.engineW * 9.549) : 0) : (st.running ? 0.25 * st.speedFactor : 0)
    const hot = Math.min(1, b * 1.2)
    mats.hot.emissive.set('#ff5a1a').multiplyScalar(hot * 0.35)
    // real turbos spin at 100k+ rpm; shown slowed down so the wheel stays visible
    if (shaft.current) shaft.current.rotation.x += dt * (2 + 40 * b) * Math.max(st.timeScale, 0.05) * 6
  })
  const [tx, ty, tz] = TURBO_C.turbine, [cx] = TURBO_C.compressor
  return (
    <Part id="turbocharger:0" inEngine explode={[0.1, -0.05, 0.25]} label={{ at: [0.05, -0.2, 0.32], view: 'engine' }}>
      {/* housings: open-faced so the wheels show */}
      <mesh position={[tx, ty, tz]} rotation={[0, 0, Math.PI / 2]} material={mats.hot}><torusGeometry args={[0.04, 0.02, 12, 32, Math.PI * 1.6]} /></mesh>
      <mesh position={[cx, ty, tz]} rotation={[0, 0, Math.PI / 2]} material={mats.cold}><torusGeometry args={[0.045, 0.022, 12, 32, Math.PI * 1.6]} /></mesh>
      <mesh position={[(tx + cx) / 2, ty, tz]} rotation={[0, 0, Math.PI / 2]} material={mats.cold}><cylinderGeometry args={[0.022, 0.022, 0.05, 20]} /></mesh>
      <group ref={shaft} position={[0, ty, tz]}>
        <mesh position={[(tx + cx) / 2, 0, 0]} rotation={[0, 0, Math.PI / 2]} material={mats.wheelHot}><cylinderGeometry args={[0.005, 0.005, cx - tx + 0.03, 8]} /></mesh>
        <group position={[tx, 0, 0]}>{wheel(mats.wheelHot, 0.03)}</group>
        <group position={[cx, 0, 0]}>{wheel(mats.wheelCold, 0.034)}</group>
      </group>
      <mesh geometry={pipe} material={mats.cold} />
    </Part>
  )
}

export function Engine() {
  return (
    <group>
      <Block />
      <Head />
      <ValveCover />
      {[1, 2, 3, 4].map((c) => <SparkPlug key={c} cyl={c} />)}
      <Camshaft side={-1} />
      <Camshaft side={1} />
      {[1, 2, 3, 4].map((c) => (
        <group key={c}>
          {(['a', 'b'] as const).map((ab) => (
            <group key={ab}>
              <Valve cyl={c} side={-1} ab={ab} />
              <Valve cyl={c} side={1} ab={ab} />
            </group>
          ))}
        </group>
      ))}
      <TimingChain />
      <IntakeManifold />
      <ThrottleBody />
      {[1, 2, 3, 4].map((c) => <Injector key={c} cyl={c} />)}
      <ExhaustManifold />
      {SPEC.turbo && <Turbocharger />}
      <CoolingParts />
      {/* rotating assembly drops out of the block in exploded view */}
      <Explode offset={[0, -0.3, 0]}>
        <Crankshaft />
        <Flywheel />
        {[1, 2, 3, 4].map((c) => <PistonAndRod key={c} cyl={c} />)}
      </Explode>
      <OilPanAndPump />
      {[1, 2, 3, 4].map((c) => <CylinderCharge key={c} cyl={c} />)}
      <FlowParticles />
    </group>
  )
}

export const ENGINE_CENTER_LOCAL = new THREE.Vector3(0, 0.12, 0)
