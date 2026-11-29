import { useMemo, useRef, type ReactNode } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { useStore, kin } from '../state/store'
import { Part } from './Part'
import { M, sprocketGeometry } from './geom'
import { GEAR_RATIOS, FINAL_DRIVE, N_GEARS, FORWARD_GEARS } from '../sim/drivetrain'

/* ---------------- layout in car frame (metres). Shafts run along Z. ----------------
   Positive angular speed = rotation about world −Z (same convention as crankshaft & rolling wheels). */
export const IN = new THREE.Vector2(1.5, 0.4) // input shaft (x, y) – coaxial with crankshaft
const A_IO = 0.09 // input–output centre distance
export const OUT = new THREE.Vector2(1.5 - 0.8 * A_IO, 0.4 - 0.6 * A_IO)
export const DIFF = new THREE.Vector2(1.3, 0.33)
const A_OD = OUT.distanceTo(DIFF)
export const R_PINION = A_OD / (1 + FINAL_DRIVE)
export const R_RING = A_OD - R_PINION
export const Z_PINION = -0.36
const SLOT0 = -0.395, SLOT_STEP = N_GEARS === 6 ? -0.026 : -0.031
export const slotZ = (k: number) => SLOT0 + SLOT_STEP * k
/** slot of each gear: 1,2,3,4,5,R and of each synchro */
export const GEAR_SLOT: Record<string, number> = N_GEARS === 6
  ? { '1': 0, '2': 2, '3': 3, '4': 5, '5': 6, '6': 8, '-1': 10 }
  : { '1': 0, '2': 2, '3': 3, '4': 5, '5': 6, '-1': 8 }
/** 5-speed: 5th shares its synchro with reverse. 6-speed: 5/6 share one, reverse has its own. */
const SYNC = N_GEARS === 6
  ? [{ slot: 1, lo: 1, hi: 2 }, { slot: 4, lo: 3, hi: 4 }, { slot: 7, lo: 5, hi: 6 }, { slot: 9, lo: 99, hi: -1 }]
  : [{ slot: 1, lo: 1, hi: 2 }, { slot: 4, lo: 3, hi: 4 }, { slot: 7, lo: 5, hi: -1 }]
export const GEAR_OIL_SLOTS = Object.values(GEAR_SLOT)
const ratioOf = (g: number) => (g === -1 ? -GEAR_RATIOS[0] : GEAR_RATIOS[g])
const teethFor = (r: number) => Math.max(9, Math.round(r * 620))

/** Places children on a shaft axis at (x, y); local +X runs along world −Z. */
function Axis({ at, children }: { at: THREE.Vector2; children: ReactNode }) {
  return <group position={[at.x, at.y, 0]} rotation={[0, Math.PI / 2, 0]}>{children}</group>
}
const lx = (zWorld: number) => -zWorld

const ENGAGED = new THREE.Color('#facc15')
const BLACK = new THREE.Color('#000')

/* reverse idler position: |P−IN| = rA + rI, |P−OUT| = rB + rI */
const R_RA = 0.02, R_RI = 0.016, R_RB = R_RA * -GEAR_RATIOS[0]
function idlerPos() {
  const d = A_IO, r0 = R_RA + R_RI, r1 = R_RB + R_RI
  const a = (r0 * r0 - r1 * r1 + d * d) / (2 * d)
  const h = Math.sqrt(Math.max(0, r0 * r0 - a * a))
  const dir = OUT.clone().sub(IN).normalize()
  const base = IN.clone().add(dir.clone().multiplyScalar(a))
  const perp = new THREE.Vector2(-dir.y, dir.x)
  return base.add(perp.multiplyScalar(h)) // relative position in (x,y)
}
const IDLER = idlerPos()

/* ------------------------------------------------------------------ */
function Clutch() {
  const plate = useRef<THREE.Group>(null)
  const disc = useRef<THREE.Group>(null)
  const discMat = useMemo(() => { const m = M.copper(); m.color.set('#8a6b4a'); return m }, [])
  const mats = useMemo(() => ({ cover: M.darkSteel(), spring: M.steel() }), [])
  useFrame(() => {
    const st = useStore.getState()
    const sep = kin.clutchPedal
    if (plate.current) { plate.current.rotation.x = THREE.MathUtils.degToRad(st.crankDeg); plate.current.position.x = lx(-0.292) + 0.012 * sep }
    if (disc.current) { disc.current.rotation.x = kin.inputA; disc.current.position.x = lx(-0.27) + 0.005 * sep }
    const slip = Math.min(1, kin.clutchSlip / 150)
    discMat.emissive.set('#ff6a00').multiplyScalar(slip * 1.2)
  })
  return (
    <Part id="clutch:0" label={{ at: [1.5, 0.56, -0.29], view: 'drivetrain' }}>
      <Axis at={IN}>
        <group ref={disc}>
          <mesh material={discMat} userData={{ selfLit: true }}><cylinderGeometry args={[0.105, 0.105, 0.008, 40]} /></mesh>
          {[0, 1, 2, 3, 4, 5].map((k) => (
            <mesh key={k} position={[0, 0.06 * Math.cos(k), 0.06 * Math.sin(k)]} rotation={[k, 0, 0]} material={mats.spring}><boxGeometry args={[0.012, 0.018, 0.006]} /></mesh>
          ))}
        </group>
        <group ref={plate}>
          <mesh rotation={[0, 0, Math.PI / 2]} material={mats.cover}><cylinderGeometry args={[0.12, 0.12, 0.012, 40, 1, true]} /></mesh>
          <mesh rotation={[0, 0, Math.PI / 2]} material={mats.cover}><torusGeometry args={[0.085, 0.025, 8, 40]} /></mesh>
          {[0, 1, 2, 3, 4, 5, 6, 7].map((k) => (
            <mesh key={k} position={[0.004, 0.045 * Math.cos((k * Math.PI) / 4), 0.045 * Math.sin((k * Math.PI) / 4)]} rotation={[(k * Math.PI) / 4, 0, 0]} material={mats.spring}>
              <boxGeometry args={[0.003, 0.05, 0.012]} />
            </mesh>
          ))}
        </group>
      </Axis>
    </Part>
  )
}

function GearSet() {
  const inRot = useRef<THREE.Group>(null)
  const outGears = useRef<(THREE.Group | null)[]>([])
  const idler = useRef<THREE.Group>(null)
  const revOut = useRef<THREE.Group>(null)
  const outShaft = useRef<THREE.Group>(null)
  const pairs = useMemo(() => FORWARD_GEARS.map((g) => {
    const i = ratioOf(g)
    const rIn = A_IO / (1 + i), rOut = (A_IO * i) / (1 + i)
    return { g, i, rIn, rOut, z: slotZ(GEAR_SLOT[g]), gIn: sprocketGeometry(rIn, teethFor(rIn), 0.016), gOut: sprocketGeometry(rOut, teethFor(rOut), 0.016) }
  }), [])
  const rev = useMemo(() => ({
    z: slotZ(GEAR_SLOT['-1']),
    a: sprocketGeometry(R_RA, teethFor(R_RA), 0.014), i: sprocketGeometry(R_RI, teethFor(R_RI), 0.014), b: sprocketGeometry(R_RB, teethFor(R_RB), 0.014),
  }), [])
  const pinion = useMemo(() => sprocketGeometry(R_PINION, 10, 0.022), [])
  // one material per gear so the engaged pair can glow
  const inMats = useMemo(() => pairs.map(() => M.steel()), [pairs])
  const outMats = useMemo(() => [...pairs.map(() => M.steel()), M.steel()], [pairs])
  const revInMat = useMemo(() => M.steel(), [])
  const shaftMat = useMemo(() => M.darkSteel(), [])
  useFrame(() => {
    const st = useStore.getState()
    if (inRot.current) inRot.current.rotation.x = kin.inputA
    if (outShaft.current) outShaft.current.rotation.x = kin.outputA
    pairs.forEach((p, k) => {
      const o = outGears.current[k]
      if (o) o.rotation.x = st.gear === p.g ? kin.outputA : -kin.inputA / p.i
      const on = st.gear === p.g && kin.powerOn
      inMats[k].emissive.copy(on ? ENGAGED : BLACK).multiplyScalar(on ? 0.5 : 0)
      outMats[k].emissive.copy(on ? ENGAGED : BLACK).multiplyScalar(on ? 0.5 : 0)
    })
    if (idler.current) idler.current.rotation.x = (-kin.inputA * R_RA) / R_RI
    if (revOut.current) revOut.current.rotation.x = st.gear === -1 ? kin.outputA : (kin.inputA * R_RA) / R_RB
    const onR = st.gear === -1 && kin.powerOn
    outMats[pairs.length].emissive.copy(onR ? ENGAGED : BLACK).multiplyScalar(onR ? 0.5 : 0)
    revInMat.emissive.copy(onR ? ENGAGED : BLACK).multiplyScalar(onR ? 0.5 : 0)
  })
  return (
    <Part id="gearSet:0" label={{ at: [1.47, 0.52, -0.52], view: 'drivetrain' }}>
      {/* input shaft with fixed gears */}
      <Axis at={IN}>
        <group ref={inRot}>
          <mesh position={[lx(-0.47), 0, 0]} rotation={[0, 0, Math.PI / 2]} material={shaftMat}><cylinderGeometry args={[0.011, 0.011, 0.4, 16]} /></mesh>
          {pairs.map((p, k) => <mesh key={p.g} position={[lx(p.z), 0, 0]} geometry={p.gIn} material={inMats[k]} userData={{ selfLit: true }} />)}
          <mesh position={[lx(rev.z), 0, 0]} geometry={rev.a} material={revInMat} userData={{ selfLit: true }} />
        </group>
      </Axis>
      {/* output shaft: free-running gears (locked only when selected) + final-drive pinion */}
      <Axis at={OUT}>
        <group ref={outShaft}>
          <mesh position={[lx(-0.505), 0, 0]} rotation={[0, 0, Math.PI / 2]} material={shaftMat}><cylinderGeometry args={[0.012, 0.012, 0.33, 16]} /></mesh>
          <mesh position={[lx(Z_PINION), 0, 0]} geometry={pinion} material={shaftMat} />
        </group>
        {pairs.map((p, k) => (
          <group key={p.g} ref={(el) => { outGears.current[k] = el }} position={[lx(p.z), 0, 0]}>
            <mesh geometry={p.gOut} material={outMats[k]} userData={{ selfLit: true }} />
          </group>
        ))}
        <group ref={revOut} position={[lx(rev.z), 0, 0]}>
          <mesh geometry={rev.b} material={outMats[pairs.length]} userData={{ selfLit: true }} />
        </group>
      </Axis>
      {/* reverse idler (flips the direction) */}
      <Axis at={IDLER}>
        <group ref={idler} position={[lx(rev.z), 0, 0]}>
          <mesh geometry={rev.i} material={shaftMat} />
        </group>
      </Axis>
    </Part>
  )
}

function Synchronizers() {
  const refs = useRef<(THREE.Group | null)[]>([])
  const offs = useRef(SYNC.map(() => 0))
  const mats = useMemo(() => SYNC.map(() => M.alu()), [])
  useFrame((_, dt) => {
    const g = useStore.getState().gear
    SYNC.forEach((s, k) => {
      const target = g === s.lo ? -1 : g === s.hi ? 1 : 0
      offs.current[k] += (target - offs.current[k]) * Math.min(1, dt * 10)
      const r = refs.current[k]
      if (r) { r.position.x = lx(slotZ(s.slot)) + offs.current[k] * 0.0075; r.rotation.x = kin.outputA }
      const on = target !== 0
      mats[k].emissive.set(on ? '#facc15' : '#000').multiplyScalar(on ? 0.35 : 0)
    })
  })
  return (
    <Part id="synchronizer:0" label={{ at: [1.42, 0.25, -0.51], view: 'drivetrain' }}>
      <Axis at={OUT}>
        {SYNC.map((s, k) => (
          <group key={s.slot} ref={(el) => { refs.current[k] = el }} position={[lx(slotZ(s.slot)), 0, 0]}>
            <mesh rotation={[0, 0, Math.PI / 2]} material={mats[k]} userData={{ selfLit: true }}><cylinderGeometry args={[0.03, 0.03, 0.016, 28]} /></mesh>
            <mesh rotation={[0, Math.PI / 2, 0]} material={mats[k]} userData={{ selfLit: true }}><torusGeometry args={[0.031, 0.003, 6, 28]} /></mesh>
          </group>
        ))}
      </Axis>
    </Part>
  )
}

function FinalDriveAndDiff() {
  const carrier = useRef<THREE.Group>(null)
  const spiders = useRef<(THREE.Group | null)[]>([])
  const sideL = useRef<THREE.Group>(null)
  const sideR = useRef<THREE.Group>(null)
  const ring = useMemo(() => sprocketGeometry(R_RING, Math.round(10 * FINAL_DRIVE), 0.022), [])
  const side = useMemo(() => sprocketGeometry(0.027, 16, 0.012), [])
  const spider = useMemo(() => sprocketGeometry(0.017, 10, 0.01), [])
  const mats = useMemo(() => ({ ring: M.steel(), case: M.castAlu(), spider: M.copper(), sideL: M.steel(), sideR: M.steel(), pin: M.darkSteel() }), [])
  useFrame(() => {
    if (carrier.current) carrier.current.rotation.x = kin.carrierA
    spiders.current.forEach((s, k) => { if (s) s.rotation.x = (k === 0 ? 1 : -1) * kin.spiderA })
    if (sideL.current) sideL.current.rotation.x = kin.wheelA.fl
    if (sideR.current) sideR.current.rotation.x = kin.wheelA.fr
    const spin = Math.min(1, Math.abs(kin.spiderW) / 3)
    mats.spider.emissive.set('#facc15').multiplyScalar(spin * 0.6)
  })
  const cz = -0.43
  return (
    <>
      <Part id="finalDrive:0" label={{ at: [1.3, 0.47, -0.36], view: 'drivetrain' }}>
        <Axis at={DIFF}>
          {/* ring gear is bolted to the carrier */}
          <RingFollower geometry={ring} material={mats.ring} />
        </Axis>
      </Part>
      <Part id="differential:0" label={{ at: [1.3, 0.2, -0.47], view: 'drivetrain' }}>
        <Axis at={DIFF}>
          <group ref={carrier}>
            {/* open cage */}
            {[-1, 1].map((s) => (
              <mesh key={s} position={[lx(cz), s * 0.045, 0]} material={mats.case}><boxGeometry args={[0.09, 0.008, 0.03]} /></mesh>
            ))}
            <mesh position={[lx(cz) - 0.047, 0, 0]} rotation={[0, 0, Math.PI / 2]} material={mats.case}><cylinderGeometry args={[0.05, 0.05, 0.006, 32, 1, true]} /></mesh>
            {/* cross pin + spider gears */}
            <mesh position={[lx(cz), 0, 0]} material={mats.pin}><cylinderGeometry args={[0.006, 0.006, 0.09, 10]} /></mesh>
            {[1, -1].map((s, k) => (
              <group key={s} position={[lx(cz), s * 0.03, 0]} rotation={[0, 0, (s * Math.PI) / 2]}>
                <group ref={(el) => { spiders.current[k] = el }}>
                  <mesh geometry={spider} material={mats.spider} userData={{ selfLit: true }} />
                </group>
              </group>
            ))}
          </group>
          {/* side gears → half-shafts (left = −Z side) */}
          <group ref={sideR} position={[lx(cz + 0.03), 0, 0]}>
            <mesh geometry={side} material={mats.sideR} />
          </group>
          <group ref={sideL} position={[lx(cz - 0.03), 0, 0]}>
            <mesh geometry={side} material={mats.sideL} />
          </group>
        </Axis>
      </Part>
    </>
  )
}

function RingFollower({ geometry, material }: { geometry: THREE.BufferGeometry; material: THREE.Material }) {
  const ref = useRef<THREE.Mesh>(null)
  useFrame(() => { if (ref.current) ref.current.rotation.x = kin.carrierA })
  return <mesh ref={ref} position={[lx(Z_PINION), 0, 0]} geometry={geometry} material={material} />
}

function Case() {
  const mat = useMemo(() => { const m = M.block(); m.color.set('#a3acb8'); return m }, [])
  return (
    <Part id="gearbox:0" kind="block" explode={[0, 0, -0.35]} label={{ at: [1.48, 0.62, -0.5], view: 'vehicle' }}>
      <mesh position={[IN.x, IN.y, -0.3]} rotation={[Math.PI / 2, 0, 0]} material={mat}><cylinderGeometry args={[0.15, 0.13, 0.08, 36, 1, true]} /></mesh>
      <mesh position={[1.465, 0.375, -0.53]} material={mat}><boxGeometry args={[0.25, 0.23, 0.3]} /></mesh>
      <mesh position={[DIFF.x, DIFF.y, -0.43]} rotation={[Math.PI / 2, 0, 0]} material={mat}><cylinderGeometry args={[0.122, 0.122, 0.17, 36]} /></mesh>
    </Part>
  )
}

export function Transaxle() {
  return (
    <group>
      <Case />
      <Clutch />
      <GearSet />
      <Synchronizers />
      <FinalDriveAndDiff />
    </group>
  )
}

/** Power path through the gearbox for the given gear (car frame), used by the power-flow stream. */
export function powerPath(gear: number): [number, number, number][][] {
  const start: [number, number, number][] = [[1.5, 0.4, 0.2], [1.5, 0.4, -0.25], [IN.x, IN.y, -0.29]]
  if (gear === 0) return [start]
  const z = slotZ(GEAR_SLOT[String(gear)])
  const via: [number, number, number][] = gear === -1 ? [[IN.x, IN.y, z], [IDLER.x, IDLER.y, z], [OUT.x, OUT.y, z]] : [[IN.x, IN.y, z], [OUT.x, OUT.y, z]]
  const shared: [number, number, number][] = [...start, ...via, [OUT.x, OUT.y, Z_PINION], [DIFF.x, DIFF.y + R_RING * 0.7, Z_PINION], [DIFF.x, DIFF.y, -0.43]]
  return [
    [...shared, [DIFF.x, DIFF.y, -0.5], [1.3, 0.32, -0.78]],
    [...shared, [DIFF.x, DIFF.y, -0.36], [1.3, 0.32, 0.78]],
  ]
}
