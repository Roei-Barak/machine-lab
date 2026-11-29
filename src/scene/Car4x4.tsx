/**
 * Part-time 4×4 on a ladder frame (Suzuki Jimny layout):
 * longitudinal engine → clutch → 5-speed gearbox (countershaft type, direct 5th) → transfer case (H/L + front output)
 * → rear propshaft → rear axle diff, and in 4H/4L → front propshaft → front axle diff. Rigid axles on coil springs.
 * Geometry is schematic; numbers in the sim come from the machine profile.
 */
import { useMemo, useRef, type ReactNode } from 'react'
import { useFrame } from '@react-three/fiber'
import { RoundedBox, Edges } from '@react-three/drei'
import * as THREE from 'three'
import { useStore, kin } from '../state/store'
import { Part } from './Part'
import { Engine } from './Engine'
import { Flows } from './Flows'
import { WheelMotion, CarRig, BodyTilt } from './Car'
import { M, tyreGeometry, coilGeometry, sprocketGeometry, tube, ENGINE_POS, ENGINE_ROT } from './geom'
import { J, A_C, HEAD, fwdPairs, DIRECT, REAR_PROP, FRONT_PROP, EXHAUST_TAIL_4X4 } from './layout4x4'
import { TRANSFER, fourWheelEngaged, VEHICLE, type TransferMode } from '../sim/drivetrain'

type V3 = [number, number, number]
type Corner = 'fl' | 'fr' | 'rl' | 'rr'

/* ---------------- layout (car frame, metres; +x forward, −z = left) ---------------- */


const ENGAGED = new THREE.Color('#facc15')
const BLACK = new THREE.Color('#000')
const glow = (m: THREE.MeshStandardMaterial, on: boolean, k = 0.5) => m.emissive.copy(on ? ENGAGED : BLACK).multiplyScalar(on ? k : 0)

/** A shaft between two points that spins about its own axis with angle getter `a()`. */
function SpinShaft({ from, to, r, a, mat, joints }: { from: V3; to: V3; r: number; a: () => number; mat: THREE.Material; joints?: THREE.Material }) {
  const spin = useRef<THREE.Group>(null)
  const { pos, quat, len } = useMemo(() => {
    const A = new THREE.Vector3(...from), B = new THREE.Vector3(...to)
    const dir = B.clone().sub(A)
    return { pos: A.clone().add(B).multiplyScalar(0.5), quat: new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize()), len: dir.length() }
  }, [from, to])
  useFrame(() => { if (spin.current) spin.current.rotation.y = a() })
  return (
    <group position={pos} quaternion={quat}>
      <group ref={spin}>
        <mesh material={mat}><cylinderGeometry args={[r, r, len, 14]} /></mesh>
        {/* flats make the rotation visible */}
        <mesh material={joints ?? mat}><boxGeometry args={[r * 2.6, len * 0.25, r * 0.6]} /></mesh>
        {joints && [-1, 1].map((s) => (
          <mesh key={s} position={[0, (s * len) / 2, 0]} material={joints}><boxGeometry args={[r * 3, r * 1.4, r * 3]} /></mesh>
        ))}
      </group>
    </group>
  )
}

/** Children arranged along a shaft parallel to car X at (y, z); local +y of a gear disc faces along X. */
function AxisX({ y, z, children }: { y: number; z: number; children: ReactNode }) {
  return <group position={[0, y, z]} rotation={[0, 0, Math.PI / 2]}>{children}</group>
}

/* ---------------- frame & body ---------------- */
function LadderFrame() {
  const mat = useMemo(() => M.iron(), [])
  return (
    <Part id="ladderFrame:0" explode={[0, -0.25, 0]} label={{ at: [-0.6, 0.45, -0.5], view: 'drivetrain' }}>
      {[-1, 1].map((s) => (
        <mesh key={s} position={[-0.15, J.frameY, s * J.frameZ]} material={mat}><boxGeometry args={[3.45, 0.12, 0.06]} /></mesh>
      ))}
      {[1.5, 0.55, -0.35, -1.0, -1.82].map((x) => (
        <mesh key={x} position={[x, J.frameY - 0.01, 0]} material={mat}><boxGeometry args={[0.06, 0.08, J.frameZ * 2]} /></mesh>
      ))}
    </Part>
  )
}

function Body4x4() {
  const xray = useStore((s) => s.xray)
  const paint = useMemo(() => { const m = M.paint(); m.color.set('#4d6b3c'); return m }, [])
  const glass = useMemo(() => { const g = M.glass(); g.color.set('#2c4058'); g.opacity = 0.55; return g }, [])
  const dark = useMemo(() => M.black(), [])
  const lamp = useMemo(() => new THREE.MeshStandardMaterial({ color: '#e5eefc', emissive: '#cfe3ff', emissiveIntensity: 0.6 }), [])
  return (
    <>
      <Part id="body:0" kind="body" explode={[0, 1.2, 0]} label={{ at: [-0.4, 1.95, 0], view: 'vehicle' }}>
        {/* lower body, bonnet and cabin: deliberately generic boxy off-roader */}
        <RoundedBox args={[3.45, 0.62, 1.62]} radius={0.06} position={[-0.15, 0.96, 0]} material={paint} castShadow>{xray && <Edges threshold={25} color="#38bdf8" />}</RoundedBox>
        <RoundedBox args={[2.05, 0.58, 1.55]} radius={0.05} position={[-0.75, 1.55, 0]} material={paint}>{xray && <Edges threshold={25} color="#38bdf8" />}</RoundedBox>
        {[-1, 1].map((s) => (
          <group key={s}>
            <mesh position={[1.17, 0.85, s * 0.82]} material={dark}><boxGeometry args={[0.7, 0.12, 0.12]} /></mesh>
            <mesh position={[-1.25, 0.85, s * 0.82]} material={dark}><boxGeometry args={[0.7, 0.12, 0.12]} /></mesh>
            <mesh position={[1.6, 1.02, s * 0.6]} rotation={[0, Math.PI / 2, 0]} material={lamp}><cylinderGeometry args={[0.085, 0.085, 0.02, 24]} /></mesh>
          </group>
        ))}
        <mesh position={[1.61, 0.98, 0]} material={dark}><boxGeometry args={[0.02, 0.2, 0.7]} /></mesh>
        <mesh position={[-1.9, 1.15, 0]} rotation={[0, 0, Math.PI / 2]} material={dark}><cylinderGeometry args={[0.33, 0.33, 0.2, 28]} /></mesh>
      </Part>
      <Part id="cabin:0" explode={[0, 1.4, 0]}>
        <mesh position={[0.28, 1.55, 0]} rotation={[0, 0, -0.12]} material={glass} userData={{ kind: 'glass' }}><boxGeometry args={[0.02, 0.5, 1.4]} /></mesh>
        {[-1, 1].map((s) => (
          <mesh key={s} position={[-0.7, 1.58, s * 0.78]} material={glass} userData={{ kind: 'glass' }}><boxGeometry args={[1.8, 0.4, 0.02]} /></mesh>
        ))}
      </Part>
    </>
  )
}

/* ---------------- wheels, brakes, axles ---------------- */
function Wheel4({ id, pos, side }: { id: Corner; pos: V3; side: -1 | 1 }) {
  const tyre = useMemo(() => tyreGeometry(J.wheelR, 0.195, 0.19), [])
  const mats = useMemo(() => ({ rubber: M.rubber(), rim: M.darkSteel(), hub: M.steel() }), [])
  return (
    <Part id={`wheel:${id}`} position={pos} explode={[0, 0, side * 0.5]} label={id === 'fl' ? { at: [0, -0.45, -0.15], view: 'vehicle' } : undefined}>
      <WheelMotion id={id}>
        <mesh geometry={tyre} material={mats.rubber} castShadow />
        {[0, 1, 2, 3, 4].map((k) => (
          <mesh key={k} rotation={[0, 0, (k * 2 * Math.PI) / 5]} position={[0, 0, side * 0.04]} material={mats.rim}><boxGeometry args={[0.05, 0.36, 0.02]} /></mesh>
        ))}
        <mesh position={[0, 0, side * 0.05]} rotation={[Math.PI / 2, 0, 0]} material={mats.hub}><cylinderGeometry args={[0.06, 0.06, 0.03, 20]} /></mesh>
      </WheelMotion>
    </Part>
  )
}

function Brakes4() {
  const mats = useMemo(() => ({ disc: M.darkSteel(), cal: M.red(), drum: M.iron() }), [])
  useFrame(() => {
    const st = useStore.getState()
    const b = st.mode === 'drive' ? st.brake : 0
    mats.cal.emissive.set('#ff2a2a').multiplyScalar(b * 0.9)
    mats.disc.emissive.set('#ff5a00').multiplyScalar(b * Math.min(1, Math.abs(st.drive.v) / 15) * 0.6)
    mats.drum.emissive.set('#ff5a00').multiplyScalar(b * Math.min(1, Math.abs(st.drive.v) / 15) * 0.3)
  })
  return (
    <>
      {(['fl', 'fr'] as const).map((id) => {
        const s = id === 'fl' ? -1 : 1
        return (
          <Part key={id} id={`brakeDisc:${id}`} position={[J.frontAxleX, J.axleY, s * (J.trackHalf - 0.1)]} label={id === 'fr' ? { at: [0, -0.22, 0.1], view: 'vehicle' } : undefined}>
            <WheelMotion id={id}><mesh rotation={[Math.PI / 2, 0, 0]} material={mats.disc} userData={{ selfLit: true }}><cylinderGeometry args={[0.14, 0.14, 0.022, 36]} /></mesh></WheelMotion>
            <WheelMotion id={id} spin={false}><mesh position={[-0.1, 0.1, 0]} rotation={[0, 0, Math.PI / 4]} material={mats.cal} userData={{ selfLit: true }}><boxGeometry args={[0.05, 0.12, 0.06]} /></mesh></WheelMotion>
          </Part>
        )
      })}
      {(['rl', 'rr'] as const).map((id) => {
        const s = id === 'rl' ? -1 : 1
        return (
          <Part key={id} id={`brakeDrum:${id}`} position={[J.rearAxleX, J.axleY, s * (J.trackHalf - 0.11)]} label={id === 'rr' ? { at: [0, -0.22, 0.1], view: 'vehicle' } : undefined}>
            <WheelMotion id={id} steer={false}><mesh rotation={[Math.PI / 2, 0, 0]} material={mats.drum} userData={{ selfLit: true }}><cylinderGeometry args={[0.13, 0.13, 0.07, 32]} /></mesh></WheelMotion>
          </Part>
        )
      })}
    </>
  )
}

function Axle({ which }: { which: 'front' | 'rear' }) {
  const x = which === 'front' ? J.frontAxleX : J.rearAxleX
  const dz = which === 'front' ? J.frontDiffZ : J.rearDiffZ
  const mats = useMemo(() => ({ housing: M.iron(), ring: M.steel(), pinion: M.steel(), spring: M.red(), link: M.darkSteel() }), [])
  const ring = useMemo(() => sprocketGeometry(0.085, 41, 0.018), [])
  const pinion = useMemo(() => sprocketGeometry(0.03, 10, 0.03), [])
  const coil = useMemo(() => coilGeometry(0.065, 0.19, 6, 0.011), [])
  const carrier = useRef<THREE.Group>(null)
  const pin = useRef<THREE.Group>(null)
  const ringMatRef = mats.ring as THREE.MeshStandardMaterial
  useFrame(() => {
    const st = useStore.getState()
    const front = which === 'front'
    if (carrier.current) carrier.current.rotation.y = front ? kin.frontCarrierA : kin.rearCarrierA
    if (pin.current) pin.current.rotation.y = front ? kin.frontPropA : kin.rearPropA
    const driven = st.mode === 'drive' && kin.powerOn && (!front || fourWheelEngaged(st.transfer))
    glow(ringMatRef, driven, 0.4)
    glow(mats.pinion as THREE.MeshStandardMaterial, driven, 0.4)
  })
  return (
    <>
      <Part id={`axle:${which}`} explode={[which === 'front' ? 0.25 : -0.25, -0.2, 0]} label={{ at: [x, J.axleY - 0.16, 0.35], view: 'drivetrain' }}>
        <mesh position={[x, J.axleY, 0]} rotation={[Math.PI / 2, 0, 0]} material={mats.housing}><cylinderGeometry args={[0.04, 0.04, J.trackHalf * 2 - 0.26, 16]} /></mesh>
        {/* trailing links (3-link) */}
        {[-1, 1].map((s) => (
          <mesh key={s} position={[x + (which === 'front' ? -0.3 : 0.3), J.axleY + 0.06, s * 0.4]} rotation={[0, 0, which === 'front' ? 0.25 : -0.25]} material={mats.link}><boxGeometry args={[0.6, 0.04, 0.04]} /></mesh>
        ))}
      </Part>
      <Part id={`axleDiff:${which}`} explode={[0, 0, 0]} label={{ at: [x, J.axleY + 0.2, dz], view: 'drivetrain' }}>
        <mesh position={[x, J.axleY, dz]} material={mats.housing} userData={{ kind: 'block' }}><sphereGeometry args={[0.13, 24, 16]} /></mesh>
        <group position={[x, J.axleY, dz + 0.04]} rotation={[Math.PI / 2, 0, 0]}>
          <group ref={carrier}><mesh rotation={[0, 0, Math.PI / 2]} geometry={ring} material={mats.ring} userData={{ selfLit: true }} /></group>
        </group>
        <group position={[x + (which === 'front' ? -0.11 : 0.11), J.axleY, dz]} rotation={[0, 0, Math.PI / 2]}>
          <group ref={pin}><mesh rotation={[0, 0, Math.PI / 2]} geometry={pinion} material={mats.pinion} userData={{ selfLit: true }} /></group>
        </group>
      </Part>
      <Part id={`coilSpring:${which}`} explode={[0, 0.3, 0]}>
        {[-1, 1].map((s) => (
          <mesh key={s} position={[x, J.axleY + 0.03, s * 0.45]} geometry={coil} material={mats.spring} />
        ))}
      </Part>
    </>
  )
}

/* ---------------- clutch + gearbox (countershaft type, direct top gear) ---------------- */


function Gearbox4x4() {
  const input = useRef<THREE.Group>(null)
  const counter = useRef<THREE.Group>(null)
  const main = useRef<THREE.Group>(null)
  const free = useRef<(THREE.Group | null)[]>([])
  const caseMat = useMemo(() => { const m = M.block(); m.color.set('#a3acb8'); return m }, [])
  const shaftMat = useMemo(() => M.darkSteel(), [])
  const head = useMemo(() => ({ rI: A_C / (1 + HEAD), rC: (A_C * HEAD) / (1 + HEAD) }), [])
  const pairs = useMemo(() => fwdPairs.map((p, k) => {
    const q = p.ratio / HEAD // mainshaft gear / counter gear
    const rK = A_C / (1 + q), rM = A_C - rK
    const x = J.gbFront - 0.1 - k * 0.07
    return { ...p, x, rK, rM, gK: sprocketGeometry(rK, Math.max(9, Math.round(rK * 620)), 0.016), gM: sprocketGeometry(rM, Math.max(9, Math.round(rM * 620)), 0.016), mK: M.steel(), mM: M.steel() }
  }), [])
  const headGeo = useMemo(() => ({ i: sprocketGeometry(head.rI, Math.round(head.rI * 620), 0.018), c: sprocketGeometry(head.rC, Math.round(head.rC * 620), 0.018) }), [head])
  const headMats = useMemo(() => ({ i: M.steel(), c: M.steel(), dog: M.alu() }), [])
  const discMat = useMemo(() => { const m = M.copper(); m.color.set('#8a6b4a'); return m }, [])
  useFrame(() => {
    const st = useStore.getState()
    if (input.current) input.current.rotation.y = kin.inputA
    if (counter.current) counter.current.rotation.y = -kin.inputA / HEAD
    if (main.current) main.current.rotation.y = kin.outputA
    pairs.forEach((p, k) => {
      const f = free.current[k]
      const sel = st.gear === p.g
      if (f) f.rotation.y = sel ? kin.outputA : (kin.inputA / HEAD) * (p.rK / p.rM)
      const on = sel && kin.powerOn
      glow(p.mK, on); glow(p.mM, on)
    })
    const direct = st.gear === DIRECT && kin.powerOn
    const viaCounter = st.gear !== 0 && st.gear !== DIRECT && kin.powerOn
    glow(headMats.i, viaCounter); glow(headMats.c, viaCounter); glow(headMats.dog, direct, 0.6)
    const slip = Math.min(1, kin.clutchSlip / 150)
    discMat.emissive.set('#ff6a00').multiplyScalar(slip * 1.2)
  })
  const y = J.crankY
  return (
    <>
      <Part id="clutch:0" label={{ at: [J.clutchX, y + 0.2, 0.15], view: 'drivetrain' }}>
        <AxisX y={y} z={0}>
          <group ref={input} position={[0, -J.clutchX, 0]}>
            <mesh material={discMat} userData={{ selfLit: true }}><cylinderGeometry args={[0.1, 0.1, 0.008, 40]} /></mesh>
          </group>
        </AxisX>
      </Part>
      <Part id="gearbox:0" kind="block" explode={[0, 0.3, 0.3]} label={{ at: [0.47, y + 0.2, 0.2], view: 'vehicle' }}>
        <mesh position={[(J.gbFront + J.gbRear) / 2, y - 0.04, 0]} material={caseMat}><boxGeometry args={[J.gbFront - J.gbRear, 0.2, 0.16]} /></mesh>
        <mesh position={[J.clutchX, y, 0]} rotation={[0, 0, Math.PI / 2]} material={caseMat}><cylinderGeometry args={[0.13, 0.11, 0.07, 32, 1, true]} /></mesh>
      </Part>
      <Part id="gearSet:0" label={{ at: [0.45, y - 0.2, -0.15], view: 'drivetrain' }}>
        {/* input shaft + head gear */}
        <InputShaft headGeo={headGeo.i} mat={headMats.i} shaft={shaftMat} />
        {/* countershaft: one piece, all its gears fixed */}
        <AxisX y={y + J.counterDy} z={0}>
          <group ref={counter} position={[0, -(J.gbFront + J.gbRear) / 2, 0]}>
            <mesh material={shaftMat}><cylinderGeometry args={[0.01, 0.01, J.gbFront - J.gbRear - 0.04, 12]} /></mesh>
            <mesh position={[0, (J.gbFront + J.gbRear) / 2 - (J.gbFront - 0.04), 0]} rotation={[0, 0, Math.PI / 2]} geometry={headGeo.c} material={headMats.c} userData={{ selfLit: true }} />
            {pairs.map((p) => <mesh key={p.g} position={[0, (J.gbFront + J.gbRear) / 2 - p.x, 0]} rotation={[0, 0, Math.PI / 2]} geometry={p.gK} material={p.mK} userData={{ selfLit: true }} />)}
          </group>
        </AxisX>
        {/* mainshaft (output) with free-running gears, locked by the selected synchro */}
        <AxisX y={y} z={0}>
          <group ref={main} position={[0, -(J.gbFront - 0.14 + J.gbRear) / 2, 0]}>
            <mesh material={shaftMat}><cylinderGeometry args={[0.011, 0.011, J.gbFront - 0.14 - J.gbRear + 0.06, 12]} /></mesh>
            {/* dog clutch for the direct gear */}
            <mesh position={[0, (J.gbFront - 0.14 + J.gbRear) / 2 - (J.gbFront - 0.075), 0]} material={headMats.dog} userData={{ selfLit: true }}><cylinderGeometry args={[0.026, 0.026, 0.02, 20]} /></mesh>
          </group>
          {pairs.map((p, k) => (
            <group key={p.g} ref={(el) => { free.current[k] = el }} position={[0, -p.x, 0]}>
              <mesh rotation={[0, 0, Math.PI / 2]} geometry={p.gM} material={p.mM} userData={{ selfLit: true }} />
            </group>
          ))}
        </AxisX>
      </Part>
    </>
  )
}

function InputShaft({ headGeo, mat, shaft }: { headGeo: THREE.BufferGeometry; mat: THREE.Material; shaft: THREE.Material }) {
  const ref = useRef<THREE.Group>(null)
  useFrame(() => { if (ref.current) ref.current.rotation.y = kin.inputA })
  return (
    <AxisX y={J.crankY} z={0}>
      <group ref={ref} position={[0, -(J.clutchX + J.gbFront - 0.04) / 2, 0]}>
        <mesh material={shaft}><cylinderGeometry args={[0.011, 0.011, J.clutchX - J.gbFront + 0.06, 12]} /></mesh>
        <mesh position={[0, (J.clutchX + J.gbFront - 0.04) / 2 - (J.gbFront - 0.04), 0]} rotation={[0, 0, Math.PI / 2]} geometry={headGeo} material={mat} userData={{ selfLit: true }} />
      </group>
    </AxisX>
  )
}

/* ---------------- transfer case ---------------- */
function TransferCase() {
  const mats = useMemo(() => ({ case: (() => { const m = M.block(); m.color.set('#8d97a4'); return m })(), hi: M.steel(), lo: M.steel(), front: M.steel(), chain: M.darkSteel() }), [])
  const g = useMemo(() => ({
    big: sprocketGeometry(0.055, 34, 0.018), small: sprocketGeometry(0.028, 17, 0.018), out: sprocketGeometry(0.045, 28, 0.02),
  }), [])
  const inRef = useRef<THREE.Group>(null)
  const outRef = useRef<THREE.Group>(null)
  const frontRef = useRef<THREE.Group>(null)
  useFrame(() => {
    const st = useStore.getState()
    const m: TransferMode = st.transfer
    if (inRef.current) inRef.current.rotation.y = kin.outputA
    if (outRef.current) outRef.current.rotation.y = kin.rearPropA
    if (frontRef.current) frontRef.current.rotation.y = kin.frontPropA
    const p = kin.powerOn
    glow(mats.hi as THREE.MeshStandardMaterial, p && m !== '4L')
    glow(mats.lo as THREE.MeshStandardMaterial, p && m === '4L')
    glow(mats.front as THREE.MeshStandardMaterial, p && m !== '2H')
  })
  const xm = (J.tcFront + J.tcRear) / 2
  return (
    <Part id="transferCase:0" explode={[0, -0.2, 0.3]} label={{ at: [xm, J.tcY + 0.2, -0.2], view: 'drivetrain' }}>
      <mesh position={[xm, J.tcY - 0.06, J.frontOutZ / 2]} material={mats.case} userData={{ kind: 'block' }}><boxGeometry args={[J.tcFront - J.tcRear, 0.26, 0.24]} /></mesh>
      {/* input (from gearbox) */}
      <AxisX y={J.crankY} z={0}>
        <group ref={inRef} position={[0, -(J.tcFront - 0.04), 0]}>
          <mesh rotation={[0, 0, Math.PI / 2]} geometry={g.small} material={mats.lo} userData={{ selfLit: true }} />
          <mesh position={[0, -0.03, 0]} material={mats.hi} userData={{ selfLit: true }}><cylinderGeometry args={[0.024, 0.024, 0.02, 16]} /></mesh>
        </group>
      </AxisX>
      {/* rear output + low-range reduction gear */}
      <AxisX y={J.tcY - 0.1} z={0}>
        <group ref={outRef} position={[0, -xm, 0]}>
          <mesh material={mats.chain}><cylinderGeometry args={[0.014, 0.014, J.tcFront - J.tcRear + 0.06, 12]} /></mesh>
          <mesh position={[0, xm - (J.tcFront - 0.04), 0]} rotation={[0, 0, Math.PI / 2]} geometry={g.big} material={mats.lo} userData={{ selfLit: true }} />
          <mesh position={[0, xm - (J.tcRear + 0.05), 0]} rotation={[0, 0, Math.PI / 2]} geometry={g.out} material={mats.front} userData={{ selfLit: true }} />
        </group>
      </AxisX>
      {/* front output (driven by gear/chain from the rear output, engaged in 4H/4L) */}
      <AxisX y={J.frontOutY} z={J.frontOutZ}>
        <group ref={frontRef} position={[0, -(J.tcRear + 0.05), 0]}>
          <mesh rotation={[0, 0, Math.PI / 2]} geometry={g.out} material={mats.front} userData={{ selfLit: true }} />
        </group>
      </AxisX>
    </Part>
  )
}

/* ---------------- propshafts ---------------- */

function PropShafts() {
  const mats = useMemo(() => ({ tube: M.steel(), joint: M.darkSteel() }), [])
  return (
    <>
      <Part id="propShaft:rear" explode={[0, -0.25, 0]} label={{ at: [-0.6, 0.42, 0.1], view: 'drivetrain' }}>
        <SpinShaft from={REAR_PROP[0]} to={REAR_PROP[1]} r={0.025} a={() => kin.rearPropA} mat={mats.tube} joints={mats.joint} />
      </Part>
      <Part id="propShaft:front" explode={[0, -0.25, -0.1]} label={{ at: [0.6, 0.38, -0.2], view: 'drivetrain' }}>
        <SpinShaft from={FRONT_PROP[0]} to={FRONT_PROP[1]} r={0.022} a={() => kin.frontPropA} mat={mats.tube} joints={mats.joint} />
      </Part>
    </>
  )
}

/* ---------------- steering, ancillaries ---------------- */
function Steering4x4() {
  const wheel = useRef<THREE.Group>(null)
  const mats = useMemo(() => ({ wheel: M.black(), col: M.darkSteel(), box: M.alu() }), [])
  const column = useMemo(() => tube([[0.25, 1.35, -0.36], [0.55, 1.1, -0.42], [0.9, 0.85, -0.5], [1.3, 0.66, -0.52]], 0.016, 20), [])
  useFrame(() => {
    const st = useStore.getState()
    const steer = st.mode === 'drive' ? st.steer : 0
    if (wheel.current) wheel.current.rotation.x = -steer * VEHICLE.maxSteer * VEHICLE.steeringRatio
  })
  return (
    <Part id="steeringWheel:0" label={{ at: [0.22, 1.6, -0.36], view: 'drivetrain' }}>
      <group position={[0.22, 1.37, -0.36]} rotation={[0, 0, 0.5]}>
        <group ref={wheel}>
          <mesh rotation={[0, Math.PI / 2, 0]} material={mats.wheel}><torusGeometry args={[0.18, 0.016, 10, 36]} /></mesh>
          {[0, 1, 2].map((k) => <mesh key={k} rotation={[(k * 2 * Math.PI) / 3, 0, 0]} material={mats.wheel}><boxGeometry args={[0.014, 0.17, 0.02]} /></mesh>)}
        </group>
      </group>
      <mesh geometry={column} material={mats.col} />
      <mesh position={[1.32, 0.64, -0.52]} material={mats.box}><boxGeometry args={[0.12, 0.1, 0.1]} /></mesh>
    </Part>
  )
}

function Ancillaries4x4() {
  const mats = useMemo(() => ({ core: M.iron(), bat: M.black(), red: M.red(), pipe: M.hotPipe(), fuel: M.darkSteel() }), [])
  const exhaust = useMemo(() => tube(EXHAUST_TAIL_4X4, 0.025, 80), [])
  return (
    <>
      <Part id="radiator:0" explode={[0.4, 0, 0]} label={{ at: [1.47, 1.25, 0], view: 'vehicle' }}>
        <mesh position={[1.47, 0.95, 0]} material={mats.core}><boxGeometry args={[0.04, 0.4, 0.7]} /></mesh>
      </Part>
      <Part id="battery:0" position={[1.25, 1.0, 0.5]} explode={[0, 0.35, 0.2]} label={{ at: [0, 0.18, 0], view: 'vehicle' }}>
        <mesh material={mats.bat}><boxGeometry args={[0.22, 0.17, 0.16]} /></mesh>
        <mesh position={[0.06, 0.1, 0.05]} material={mats.red}><cylinderGeometry args={[0.012, 0.012, 0.025, 10]} /></mesh>
      </Part>
      <Part id="exhaustSystem:0" explode={[0, -0.3, 0]} label={{ at: [-1.6, 0.35, -0.45], view: 'vehicle' }}>
        <mesh geometry={exhaust} material={mats.pipe} />
        <mesh position={[-1.55, 0.5, -0.4]} material={mats.fuel}><boxGeometry args={[0.4, 0.13, 0.2]} /></mesh>
      </Part>
      <Part id="fuelTank:0" position={[-1.45, 0.52, 0.18]} explode={[0, -0.35, 0]} label={{ at: [0, -0.12, 0.2], view: 'vehicle' }}>
        <mesh material={mats.fuel}><boxGeometry args={[0.45, 0.16, 0.5]} /></mesh>
      </Part>
    </>
  )
}





export function Car4x4() {
  const corners: { id: Corner; pos: V3; side: -1 | 1 }[] = [
    { id: 'fl', pos: [J.frontAxleX, J.axleY, -J.trackHalf], side: -1 },
    { id: 'fr', pos: [J.frontAxleX, J.axleY, J.trackHalf], side: 1 },
    { id: 'rl', pos: [J.rearAxleX, J.axleY, -J.trackHalf], side: -1 },
    { id: 'rr', pos: [J.rearAxleX, J.axleY, J.trackHalf], side: 1 },
  ]
  void TRANSFER
  return (
    <CarRig>
      <BodyTilt>
        <Body4x4 />
      </BodyTilt>
      <LadderFrame />
      {corners.map((c) => <Wheel4 key={c.id} {...c} />)}
      <Brakes4 />
      <Axle which="front" />
      <Axle which="rear" />
      <Steering4x4 />
      <Gearbox4x4 />
      <TransferCase />
      <PropShafts />
      <Ancillaries4x4 />
      <group position={ENGINE_POS} rotation={ENGINE_ROT}>
        <Engine />
      </group>
      <Flows />
    </CarRig>
  )
}
