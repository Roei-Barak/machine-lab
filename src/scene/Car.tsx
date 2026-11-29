import { useMemo, useRef, type ReactNode } from 'react'
import { useFrame } from '@react-three/fiber'
import { Edges } from '@react-three/drei'
import * as THREE from 'three'
import { useStore, kin } from '../state/store'
import { Part } from './Part'
import { Engine } from './Engine'
import { Transaxle } from './Transaxle'
import { Flows } from './Flows'
import { Climate, Pedals } from './Climate'
import { M, CAR, bodyGeometry, greenhouseGeometry, tyreGeometry, coilGeometry, tube, ENGINE_POS, ENGINE_ROT } from './geom'
import { ackermann, VEHICLE } from '../sim/drivetrain'

type V3 = [number, number, number]
type Corner = 'fl' | 'fr' | 'rl' | 'rr'
export { ENGINE_POS, ENGINE_ROT }

/** Steering angle of a wheel (rad, + = left). */
function steerAngle(id: string) {
  if (id !== 'fl' && id !== 'fr') return 0
  const st = useStore.getState()
  if (st.mode !== 'drive') return 0
  const a = ackermann(st.steer * VEHICLE.maxSteer)
  return id === 'fl' ? a.left : a.right
}

/** Rotates children about Y with the wheel's steering angle and/or about −Z with its rolling angle. */
export function WheelMotion({ id, steer = true, spin = true, children }: { id: Corner; steer?: boolean; spin?: boolean; children: ReactNode }) {
  const s = useRef<THREE.Group>(null)
  const r = useRef<THREE.Group>(null)
  useFrame(() => {
    if (steer && s.current) s.current.rotation.y = steerAngle(id)
    if (spin && r.current) r.current.rotation.z = -kin.wheelA[id]
  })
  return <group ref={s}><group ref={r}>{children}</group></group>
}
/** World-space centre of the engine for camera framing. */
export const ENGINE_FOCUS = new THREE.Vector3(1.5, 0.55, 0)
export const DRIVETRAIN_FOCUS = new THREE.Vector3(1.4, 0.38, -0.3)

function Body() {
  const xray = useStore((s) => s.xray)
  const geo = useMemo(() => bodyGeometry(), [])
  const paint = useMemo(() => M.paint(), [])
  const light = useMemo(() => new THREE.MeshStandardMaterial({ color: '#e5eefc', emissive: '#cfe3ff', emissiveIntensity: 0.6 }), [])
  const tail = useMemo(() => new THREE.MeshStandardMaterial({ color: '#7f1d1d', emissive: '#ef4444', emissiveIntensity: 0.5 }), [])
  const grille = useMemo(() => M.black(), [])
  return (
    <Part id="body:0" kind="body" explode={[0, 1.15, 0]} label={{ at: [-0.6, 1.62, 0], view: 'vehicle' }}>
      <mesh geometry={geo} material={paint} castShadow>
        {xray && <Edges threshold={25} color="#38bdf8" />}
      </mesh>
      {[-1, 1].map((s) => (
        <group key={s}>
          <mesh position={[2.2, 0.68, s * 0.62]} rotation={[0, 0, -0.5]} material={light}><boxGeometry args={[0.04, 0.08, 0.32]} /></mesh>
          <mesh position={[-2.22, 0.82, s * 0.66]} material={tail}><boxGeometry args={[0.04, 0.08, 0.3]} /></mesh>
        </group>
      ))}
      <mesh position={[2.24, 0.52, 0]} material={grille}><boxGeometry args={[0.03, 0.14, 0.7]} /></mesh>
    </Part>
  )
}

function Cabin() {
  const xray = useStore((s) => s.xray)
  const glassGeo = useMemo(() => greenhouseGeometry(), [])
  const mats = useMemo(() => ({ glass: (() => { const g = M.glass(); g.color.set('#2c4058'); g.opacity = 0.6; return g })(), seat: M.interior(), dash: M.black() }), [])
  return (
    <Part id="cabin:0" explode={[0, 1.4, 0]}>
      <mesh geometry={glassGeo} material={mats.glass} userData={{ kind: 'glass' }}>
        {xray && <Edges threshold={25} color="#38bdf8" />}
      </mesh>
      {/* simple interior for context (placeholder) */}
      {[[0.0, -0.36], [0.0, 0.36], [-0.95, -0.36], [-0.95, 0.36]].map(([x, z], k) => (
        <group key={k} position={[x, 0.5, z]}>
          <mesh position={[0, 0.0, 0]} material={mats.seat}><boxGeometry args={[0.5, 0.12, 0.46]} /></mesh>
          <mesh position={[-0.24, 0.3, 0]} rotation={[0, 0, 0.18]} material={mats.seat}><boxGeometry args={[0.1, 0.55, 0.46]} /></mesh>
          <mesh position={[-0.3, 0.63, 0]} rotation={[0, 0, 0.18]} material={mats.seat}><boxGeometry args={[0.08, 0.14, 0.24]} /></mesh>
        </group>
      ))}
      <mesh position={[0.62, 0.8, 0]} material={mats.dash}><boxGeometry args={[0.32, 0.18, 1.5]} /></mesh>
    </Part>
  )
}

function Wheel({ pos, id, side }: { pos: V3; id: Corner; side: -1 | 1 }) {
  const tyre = useMemo(() => tyreGeometry(CAR.wheelR, 0.215, 0.215), [])
  const mats = useMemo(() => ({ rubber: M.rubber(), rim: M.alu(), hub: M.darkSteel() }), [])
  return (
    <Part id={`wheel:${id}`} position={pos} explode={[0, 0, side * 0.5]} label={id === 'fl' ? { at: [0, -0.4, -0.15], view: 'vehicle' } : undefined}>
      <WheelMotion id={id}>
      <mesh geometry={tyre} material={mats.rubber} castShadow />
      <group position={[0, 0, side * 0.06]}>
        <mesh rotation={[Math.PI / 2, 0, 0]} material={mats.rim}><cylinderGeometry args={[0.21, 0.21, 0.02, 48, 1, true]} /></mesh>
        <mesh rotation={[Math.PI / 2, 0, 0]} material={mats.hub}><cylinderGeometry args={[0.05, 0.05, 0.03, 24]} /></mesh>
        {[0, 1, 2, 3, 4].map((k) => (
          <mesh key={k} rotation={[0, 0, (k * 2 * Math.PI) / 5]} position={[0, 0, 0]} material={mats.rim}>
            <boxGeometry args={[0.035, 0.4, 0.018]} />
          </mesh>
        ))}
      </group>
      <mesh position={[0, 0, side * -0.03]} rotation={[Math.PI / 2, 0, 0]} material={mats.rim}><cylinderGeometry args={[0.21, 0.21, 0.15, 48, 1, true]} /></mesh>
      </WheelMotion>
    </Part>
  )
}

function Brake({ pos, id, side }: { pos: V3; id: Corner; side: -1 | 1 }) {
  const mats = useMemo(() => ({ disc: M.darkSteel(), cal: M.red(), vent: M.iron() }), [])
  useFrame(() => {
    const st = useStore.getState()
    const b = st.mode === 'drive' ? st.brake : 0
    mats.cal.emissive.set('#ff2a2a').multiplyScalar(b * 0.9)
    mats.disc.emissive.set('#ff5a00').multiplyScalar(b * Math.min(1, Math.abs(st.drive.v) / 15) * 0.6)
  })
  const [x, y, z] = pos
  const zd = z - side * 0.05
  return (
    <>
      <Part id={`brakeDisc:${id}`} position={[x, y, zd]} explode={[0, 0, side * 0.3]} label={id === 'fr' ? { at: [0.0, -0.22, 0.12], view: 'vehicle' } : undefined}>
        <WheelMotion id={id}>
          <mesh rotation={[Math.PI / 2, 0, 0]} material={mats.disc} userData={{ selfLit: true }}><cylinderGeometry args={[0.15, 0.15, 0.026, 40]} /></mesh>
          {[0, 1, 2, 3, 4, 5].map((k) => (
            <mesh key={k} rotation={[0, 0, (k * Math.PI) / 3]} position={[0, 0, side * 0.014]} material={mats.vent}><boxGeometry args={[0.012, 0.2, 0.004]} /></mesh>
          ))}
        </WheelMotion>
      </Part>
      <Part id={`brakeCaliper:${id}`} position={[x, y, zd]} explode={[0, 0.06, side * 0.36]} label={id === 'fr' ? { at: [-0.1, 0.27, 0.18], view: 'vehicle' } : undefined}>
        <WheelMotion id={id} spin={false}>
          <mesh position={[-0.105, 0.105, 0]} rotation={[0, 0, Math.PI / 4]} material={mats.cal} userData={{ selfLit: true }}><boxGeometry args={[0.06, 0.14, 0.07]} /></mesh>
        </WheelMotion>
      </Part>
    </>
  )
}

function Strut({ pos, id, side }: { pos: V3; id: string; side: -1 | 1 }) {
  const coil = useMemo(() => coilGeometry(0.065, 0.22, 6, 0.009), [])
  const mats = useMemo(() => ({ spring: M.red(), damper: M.darkSteel(), rod: M.steel() }), [])
  const [x, , z] = pos
  return (
    <Part id={`strut:${id}`} position={[x, 0.44, z - side * 0.16]} rotation={[side * 0.12, 0, 0]} explode={[0, 0.3, side * 0.2]} label={id === 'rl' ? { at: [0, 0.5, 0], view: 'vehicle' } : undefined}>
      <mesh position={[0, 0.1, 0]} material={mats.damper}><cylinderGeometry args={[0.03, 0.03, 0.22, 16]} /></mesh>
      <mesh position={[0, 0.3, 0]} material={mats.rod}><cylinderGeometry args={[0.011, 0.011, 0.2, 10]} /></mesh>
      <mesh position={[0, 0.14, 0]} geometry={coil} material={mats.spring} />
      <mesh position={[0, 0.39, 0]} material={mats.damper}><cylinderGeometry args={[0.08, 0.08, 0.02, 24]} /></mesh>
    </Part>
  )
}

function HalfShafts() {
  const mats = useMemo(() => ({ shaft: M.steel(), boot: M.rubber() }), [])
  const shaftL = useMemo(() => tube([[1.3, 0.33, -0.49], [1.3, 0.326, -0.6], [1.3, 0.32, -0.7]], 0.018, 12), [])
  const shaftR = useMemo(() => tube([[1.3, 0.33, -0.36], [1.3, 0.326, 0.1], [1.3, 0.32, 0.7]], 0.018, 24), [])
  const refs = useRef<(THREE.Group | null)[]>([])
  useFrame(() => {
    if (refs.current[0]) refs.current[0].rotation.x = kin.wheelA.fl
    if (refs.current[1]) refs.current[1].rotation.x = kin.wheelA.fr
  })
  // rotating CV-joint boots make the shaft speed visible
  const Boot = ({ z, k }: { z: number; k: number }) => (
    <group position={[1.3, 0.326, z]} rotation={[0, Math.PI / 2, 0]}>
      <group ref={(el) => { refs.current[k] = el }}>
        {[0, 1, 2, 3].map((j) => (
          <mesh key={j} rotation={[(j * Math.PI) / 4, 0, Math.PI / 2]} material={mats.boot}><boxGeometry args={[0.012, 0.075, 0.06]} /></mesh>
        ))}
      </group>
    </group>
  )
  return (
    <>
      <Part id="halfShaft:l" explode={[0, -0.12, -0.25]}>
        <mesh geometry={shaftL} material={mats.shaft} />
        <Boot z={-0.64} k={0} />
      </Part>
      <Part id="halfShaft:r" explode={[0, -0.12, 0.25]} label={{ at: [1.3, 0.22, 0.35], view: 'vehicle' }}>
        <mesh geometry={shaftR} material={mats.shaft} />
        <Boot z={0.62} k={1} />
      </Part>
    </>
  )
}

function Steering() {
  const wheel = useRef<THREE.Group>(null)
  const rack = useRef<THREE.Group>(null)
  const rods = useRef<(THREE.Mesh | null)[]>([])
  const mats = useMemo(() => ({ wheel: M.black(), rack: M.alu(), rod: M.steel(), col: M.darkSteel() }), [])
  const column = useMemo(() => tube([[0.46, 0.84, -0.36], [0.75, 0.62, -0.33], [1.1, 0.44, -0.3]], 0.016, 16), [])
  const a = new THREE.Vector3(), b = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0)
  useFrame(() => {
    const st = useStore.getState()
    const steer = st.mode === 'drive' ? st.steer : 0
    const roadAngle = steer * VEHICLE.maxSteer
    if (wheel.current) wheel.current.rotation.x = -roadAngle * VEHICLE.steeringRatio
    const shift = -steer * 0.035 // rack moves right (+z) for a left turn on a front-of-axle rack… shown here moving toward the inner side
    if (rack.current) rack.current.position.z = shift
    for (const [k, id] of (['fl', 'fr'] as const).entries()) {
      const side = id === 'fl' ? -1 : 1
      const ang = steerAngle(id)
      a.set(1.12, 0.42, side * 0.43 + shift)
      // steering arm point: behind the wheel centre, rotates with the wheel
      const arm = new THREE.Vector3(-0.15, 0.06, -side * 0.12).applyAxisAngle(up, ang)
      b.set(CAR.frontAxleX, CAR.rideY, side * CAR.trackHalf).add(arm)
      const m = rods.current[k]
      if (m) {
        m.position.copy(a).add(b).multiplyScalar(0.5)
        m.scale.set(1, a.distanceTo(b), 1)
        m.quaternion.setFromUnitVectors(up, b.clone().sub(a).normalize())
      }
    }
  })
  return (
    <>
      <Part id="steeringWheel:0" label={{ at: [0.42, 1.12, -0.36], view: 'drivetrain' }}>
        <group position={[0.42, 0.86, -0.36]} rotation={[0, 0, 0.45]}>
          <group ref={wheel}>
            <mesh rotation={[0, Math.PI / 2, 0]} material={mats.wheel}><torusGeometry args={[0.18, 0.016, 10, 36]} /></mesh>
            {[0, 1, 2].map((k) => (
              <mesh key={k} rotation={[(k * 2 * Math.PI) / 3, 0, 0]} position={[0, 0, 0]} material={mats.wheel}>
                <boxGeometry args={[0.014, 0.17, 0.02]} />
              </mesh>
            ))}
          </group>
        </group>
        <mesh geometry={column} material={mats.col} />
      </Part>
      <Part id="steeringRack:0" label={{ at: [1.12, 0.55, 0.2], view: 'drivetrain' }}>
        <mesh position={[1.12, 0.42, 0]} rotation={[Math.PI / 2, 0, 0]} material={mats.rack}><cylinderGeometry args={[0.03, 0.03, 0.55, 16]} /></mesh>
        <group ref={rack}>
          <mesh position={[1.12, 0.42, 0]} rotation={[Math.PI / 2, 0, 0]} material={mats.rod}><cylinderGeometry args={[0.014, 0.014, 0.86, 12]} /></mesh>
        </group>
        {[0, 1].map((k) => (
          <mesh key={k} ref={(el) => { rods.current[k] = el }} material={mats.rod}><cylinderGeometry args={[0.009, 0.009, 1, 8]} /></mesh>
        ))}
      </Part>
    </>
  )
}

function BrakeHydraulics() {
  const mats = useMemo(() => ({ mc: M.alu(), line: M.darkSteel(), res: M.ceramic() }), [])
  const lines = useMemo(() => {
    const mc: V3 = [0.82, 0.72, -0.42]
    const to = (x: number, z: number): V3[] => [mc, [0.95, 0.5, -0.42], [x - 0.2, 0.36, z * 0.75], [x - 0.12, 0.44, z * 0.93]]
    return [
      tube(to(CAR.frontAxleX, -CAR.trackHalf), 0.005, 24), tube(to(CAR.frontAxleX, CAR.trackHalf), 0.005, 24),
      tube([mc, [0.95, 0.5, -0.42], [0.5, 0.3, -0.5], [-1.2, 0.3, -0.5], [CAR.rearAxleX - 0.12, 0.44, -CAR.trackHalf * 0.93]], 0.005, 40),
      tube([mc, [0.95, 0.5, -0.42], [0.5, 0.3, -0.45], [-1.2, 0.3, 0.5], [CAR.rearAxleX - 0.12, 0.44, CAR.trackHalf * 0.93]], 0.005, 40),
    ]
  }, [])
  const red = new THREE.Color('#ef4444')
  useFrame(() => {
    const st = useStore.getState()
    const b = st.mode === 'drive' ? st.brake : 0
    mats.line.emissive.copy(red).multiplyScalar(b)
    mats.mc.emissive.copy(red).multiplyScalar(b * 0.5)
  })
  return (
    <>
      <Part id="masterCylinder:0" label={{ at: [0.82, 0.86, -0.42], view: 'drivetrain' }}>
        <mesh position={[0.82, 0.72, -0.42]} rotation={[0, 0, Math.PI / 2]} material={mats.mc} userData={{ selfLit: true }}><cylinderGeometry args={[0.025, 0.025, 0.16, 16]} /></mesh>
        <mesh position={[0.72, 0.72, -0.42]} rotation={[0, 0, Math.PI / 2]} material={mats.mc} userData={{ selfLit: true }}><cylinderGeometry args={[0.09, 0.09, 0.08, 28]} /></mesh>
        <mesh position={[0.84, 0.78, -0.42]} material={mats.res}><boxGeometry args={[0.07, 0.05, 0.06]} /></mesh>
      </Part>
      <Part id="brakeLines:0" label={{ at: [-0.4, 0.22, -0.5], view: 'drivetrain' }}>
        {lines.map((g, k) => <mesh key={k} geometry={g} material={mats.line} userData={{ selfLit: true }} />)}
      </Part>
    </>
  )
}

/** Moves the whole car with the simulation pose. */
export function CarRig({ children }: { children: ReactNode }) {
  const ref = useRef<THREE.Group>(null)
  useFrame(() => {
    const d = useStore.getState().drive
    if (ref.current) { ref.current.position.set(d.x, 0, d.z); ref.current.rotation.y = d.yaw }
  })
  return <group ref={ref}>{children}</group>
}

/** Body pitch under acceleration and roll in corners (illustrative, not a suspension model). */
export function BodyTilt({ children }: { children: ReactNode }) {
  const ref = useRef<THREE.Group>(null)
  useFrame(() => {
    const st = useStore.getState()
    if (!ref.current) return
    const R = st.steer !== 0 ? VEHICLE.wheelbase / Math.tan(st.steer * VEHICLE.maxSteer) : Infinity
    const lat = isFinite(R) ? (st.drive.v * st.drive.v) / R : 0
    const running = st.mode === 'drive' ? st.drive.running : st.running
    const shake = st.faults.misfire3 && running ? (Math.random() - 0.5) * 0.006 : 0
    ref.current.rotation.z = THREE.MathUtils.clamp(kin.accelSmooth * 0.004, -0.04, 0.04) + shake
    ref.current.rotation.x = THREE.MathUtils.clamp(lat * 0.005, -0.05, 0.05) + shake * 0.7
  })
  return <group ref={ref}>{children}</group>
}

function Ancillaries() {
  const mats = useMemo(() => ({
    core: M.iron(), tank: M.black(), hose: M.blue(), bat: M.black(), red: M.red(), alu: M.alu(), pipe: M.hotPipe(), fuel: M.darkSteel(),
  }), [])
  const upper = useMemo(() => tube([[1.615, 0.69, 0.2], [1.75, 0.72, 0.3], [1.95, 0.68, 0.45]], 0.018, 20), [])
  const lower = useMemo(() => tube([[1.6, 0.5, 0.24], [1.78, 0.4, 0.35], [1.95, 0.36, 0.45]], 0.018, 20), [])
  const exhaust = useMemo(() => tube([[1.715, 0.3, 0], [1.6, 0.2, 0.05], [1.1, 0.19, 0.15], [0.3, 0.2, 0.25], [-1.4, 0.22, 0.3], [-2.28, 0.25, 0.36]], 0.025, 96), [])
  return (
    <>
      <Part id="radiator:0" explode={[0.45, 0, 0]} label={{ at: [1.98, 0.82, 0], view: 'vehicle' }}>
        <mesh position={[1.98, 0.52, 0]} material={mats.core}><boxGeometry args={[0.035, 0.36, 1.0]} /></mesh>
        {[-1, 1].map((s) => <mesh key={s} position={[1.98, 0.52, s * 0.52]} material={mats.tank}><boxGeometry args={[0.05, 0.38, 0.05]} /></mesh>)}
        <mesh geometry={upper} material={mats.hose} />
        <mesh geometry={lower} material={mats.hose} />
      </Part>
      <Part id="battery:0" position={[1.62, 0.56, 0.6]} explode={[0, 0.35, 0.25]} label={{ at: [0, 0.18, 0], view: 'vehicle' }}>
        <mesh material={mats.bat}><boxGeometry args={[0.24, 0.18, 0.17]} /></mesh>
        <mesh position={[0.07, 0.1, 0.05]} material={mats.red}><cylinderGeometry args={[0.012, 0.012, 0.025, 10]} /></mesh>
        <mesh position={[-0.07, 0.1, 0.05]} material={mats.alu}><cylinderGeometry args={[0.012, 0.012, 0.025, 10]} /></mesh>
      </Part>
      <Part id="exhaustSystem:0" explode={[0, -0.3, 0]} label={{ at: [-1.7, 0.05, 0.36], view: 'vehicle' }}>
        <mesh geometry={exhaust} material={mats.pipe} />
        <mesh position={[0.85, 0.2, 0.2]} rotation={[0, 0.06, Math.PI / 2]} material={mats.alu}><cylinderGeometry args={[0.065, 0.065, 0.34, 24]} /></mesh>
        <mesh position={[-1.75, 0.235, 0.33]} material={mats.alu}><boxGeometry args={[0.46, 0.14, 0.26]} /></mesh>
      </Part>
      <Part id="fuelTank:0" position={[-0.92, 0.27, -0.15]} explode={[0, -0.35, 0]} label={{ at: [0, -0.12, -0.2], view: 'vehicle' }}>
        <mesh material={mats.fuel}><boxGeometry args={[0.5, 0.14, 0.6]} /></mesh>
      </Part>
    </>
  )
}

export function Car() {
  const corners: { id: Corner; pos: V3; side: -1 | 1 }[] = [
    { id: 'fl', pos: [CAR.frontAxleX, CAR.rideY, -CAR.trackHalf], side: -1 },
    { id: 'fr', pos: [CAR.frontAxleX, CAR.rideY, CAR.trackHalf], side: 1 },
    { id: 'rl', pos: [CAR.rearAxleX, CAR.rideY, -CAR.trackHalf], side: -1 },
    { id: 'rr', pos: [CAR.rearAxleX, CAR.rideY, CAR.trackHalf], side: 1 },
  ]
  return (
    <CarRig>
      <BodyTilt>
        <Body />
        <Cabin />
      </BodyTilt>
      {corners.map((c) => (
        <group key={c.id}>
          <Wheel {...c} />
          <Brake {...c} />
          <Strut {...c} />
        </group>
      ))}
      <Steering />
      <Pedals />
      <BrakeHydraulics />
      <Climate />
      <Transaxle />
      <HalfShafts />
      <Ancillaries />
      <group position={ENGINE_POS} rotation={ENGINE_ROT}>
        <Engine />
      </group>
      <Flows />
    </CarRig>
  )
}
