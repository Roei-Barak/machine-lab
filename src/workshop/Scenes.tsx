import { useMemo, useRef, type MutableRefObject } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import { OrbitControls, Environment, Lightformer, Grid } from '@react-three/drei'
import * as THREE from 'three'
import type { Car, Engine, PartId, ProcStep } from './data'
import type { Result } from './sim'

export function Stage({ children, cam = [5, 3, 6], target = [0, 0.6, 0] }: { children: React.ReactNode; cam?: [number, number, number]; target?: [number, number, number] }) {
  return (
    <Canvas shadows dpr={[1, 2]} camera={{ position: cam, fov: 40, near: 0.05, far: 800 }}>
      <color attach="background" args={['#0b1018']} />
      <ambientLight intensity={0.45} />
      <directionalLight position={[6, 10, 6]} intensity={1.6} castShadow />
      <Environment resolution={128} frames={1}>
        <Lightformer intensity={2} position={[0, 6, -6]} scale={[12, 4, 1]} />
        <Lightformer intensity={1} position={[-6, 3, 4]} scale={[6, 3, 1]} />
      </Environment>
      <Grid position={[0, -0.001, 0]} args={[60, 60]} cellColor="#1c2533" sectionColor="#273246" fadeDistance={80} infiniteGrid />
      <OrbitControls makeDefault target={target} />
      {children}
    </Canvas>
  )
}

const paint = (c: string) => new THREE.MeshStandardMaterial({ color: c, metalness: 0.4, roughness: 0.35 })
const tyreM = new THREE.MeshStandardMaterial({ color: '#16181c', roughness: 0.9 })
const rimM = new THREE.MeshStandardMaterial({ color: '#9aa3ad', metalness: 0.8, roughness: 0.3 })
const glassM = new THREE.MeshStandardMaterial({ color: '#2c4058', transparent: true, opacity: 0.55, metalness: 0.2, roughness: 0.1 })

/** Low-poly car sized from the profile's published length, width, height and wheelbase. */
export function CarModel({ car, opacity = 1, wheelSpin }: { car: Car; opacity?: number; wheelSpin?: MutableRefObject<number> }) {
  const b = car.profile.body!, ch = car.profile.chassis
  const L = b.length.v, W = b.width.v, H = b.height.v, WB = ch.wheelbase.v, R = ch.wheelRadius.v / 0.97
  const fo = b.frontOverhang.v
  const xf = L / 2, xFA = xf - fo, xRA = xFA - WB
  const boxy = b.style !== 'hatch'
  const body = useMemo(() => { const m = paint(b.paint); m.transparent = opacity < 1; m.opacity = opacity; return m }, [b.paint, opacity])
  const wheels = useRef<(THREE.Group | null)[]>([])
  useFrame(() => { if (wheelSpin) wheels.current.forEach((w) => { if (w) w.rotation.z = -wheelSpin.current / R }) })
  const sill = b.groundClearance.v + 0.05, beltH = H * (boxy ? 0.58 : 0.52)
  return (
    <group>
      <mesh position={[0, sill + (beltH - sill) / 2, 0]} material={body} castShadow><boxGeometry args={[L, beltH - sill, W]} /></mesh>
      <mesh position={[boxy ? -0.1 : -0.25, beltH + (H - beltH) / 2, 0]} material={glassM}><boxGeometry args={[L * (boxy ? 0.62 : 0.5), H - beltH, W * 0.9]} /></mesh>
      <mesh position={[boxy ? -0.1 : -0.25, H - 0.02, 0]} material={body}><boxGeometry args={[L * (boxy ? 0.62 : 0.5), 0.04, W * 0.9]} /></mesh>
      {[xFA, xRA].flatMap((x, j) => [-1, 1].map((s, k) => (
        <group key={`${x}${s}`} ref={(el) => { wheels.current[j * 2 + k] = el }} position={[x, R, s * (W / 2 - 0.12)]}>
          <mesh rotation={[Math.PI / 2, 0, 0]} material={tyreM}><cylinderGeometry args={[R, R, 0.2, 28]} /></mesh>
          <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0, s * 0.101]} material={rimM}><cylinderGeometry args={[R * 0.62, R * 0.62, 0.01, 20]} /></mesh>
          <mesh position={[R * 0.4, 0, s * 0.11]} material={tyreM}><boxGeometry args={[0.06, 0.06, 0.01]} /></mesh>
        </group>
      )))}
    </group>
  )
}

/** Engine blocks: I4 or V8, transverse or longitudinal, in the bay of the car. Red when it doesn't fit. */
export function EngineBay({ car, engine }: { car: Car; engine: Engine }) {
  const b = car.profile.body!
  const xFA = b.length.v / 2 - b.frontOverhang.v
  const fits = engine.layouts.includes(car.layout)
  const along = engine.layouts.includes(car.layout) ? car.layout === 'longitudinal' : engine.layouts[0] === 'longitudinal'
  const bore = Math.cbrt(engine.litres / (engine.config === "V8" ? 8 : 4)) * 0.14
  const pitch = bore * 1.15
  const block = new THREE.MeshStandardMaterial({ color: fits ? '#8b97a6' : '#b91c1c', metalness: 0.6, roughness: 0.4, emissive: fits ? '#000' : '#7f1d1d', emissiveIntensity: 0.4 })
  const head = new THREE.MeshStandardMaterial({ color: '#2b3440', metalness: 0.5, roughness: 0.5 })
  const turbo = new THREE.MeshStandardMaterial({ color: '#d97706', metalness: 0.7, roughness: 0.3 })
  const banks = engine.config === 'V8' ? [-1, 1] : [0]
  const y0 = 0.62
  return (
    <group position={[xFA - 0.05, 0, 0]} rotation={[0, along ? 0 : Math.PI / 2, 0]}>
      {banks.map((bk) => Array.from({ length: 4 }, (_, i) => (
        <group key={`${bk}${i}`} position={[(i - 1.5) * pitch - (along ? 0.35 : 0), y0 + 0.12, bk * bore * 0.9]} rotation={[bk * 0.6, 0, 0]}>
          <mesh material={block}><cylinderGeometry args={[bore * 0.6, bore * 0.6, bore * 1.8, 16]} /></mesh>
          <mesh position={[0, bore * 1.05, 0]} material={head}><boxGeometry args={[pitch * 0.95, bore * 0.35, bore * 1.25]} /></mesh>
        </group>
      )))}
      <mesh position={[-(along ? 0.35 : 0), y0 - 0.05, 0]} material={block}><boxGeometry args={[pitch * 4.2, bore * 1.2, engine.config === 'V8' ? bore * 2.6 : bore * 1.4]} /></mesh>
      {engine.aspiration === 'turbo' && <mesh position={[pitch * 2.4 - (along ? 0.35 : 0), y0 + 0.1, bore]} material={turbo}><torusGeometry args={[0.07, 0.035, 10, 20]} /></mesh>}
    </group>
  )
}

/** Two cars on a drag strip, positioned from their simulated traces at playback time. */
export function DragRace({ a, b, ra, rb, clock }: { a: Car; b: Car; ra: Result; rb: Result; clock: MutableRefObject<number> }) {
  const ga = useRef<THREE.Group>(null), gb = useRef<THREE.Group>(null)
  const sa = useRef(0), sb = useRef(0)
  const at = (r: Result, t: number) => { const tr = r.trace; if (!tr.length) return 0; let i = 0; while (i < tr.length - 1 && tr[i + 1].t < t) i++; return tr[i].x }
  useFrame(({ camera }) => {
    const t = clock.current
    const xa = at(ra, t), xb = at(rb, t)
    if (ga.current) ga.current.position.x = xa
    if (gb.current) gb.current.position.x = xb
    sa.current = xa; sb.current = xb
    const lead = Math.max(xa, xb)
    camera.position.lerp(new THREE.Vector3(lead - 9, 3.6, 0), 0.08)
    camera.lookAt(lead + 6, 0.6, 0)
  })
  const lane = new THREE.MeshStandardMaterial({ color: '#1f242c', roughness: 0.95 })
  const line = new THREE.MeshBasicMaterial({ color: '#e5e7eb' })
  return (
    <group>
      <mesh position={[200, 0.001, 0]} rotation={[-Math.PI / 2, 0, 0]} material={lane} receiveShadow><planeGeometry args={[440, 9]} /></mesh>
      {[0, 100, 200, 300, 400].map((x) => <mesh key={x} position={[x, 0.004, 0]} rotation={[-Math.PI / 2, 0, 0]} material={line}><planeGeometry args={[0.25, 9]} /></mesh>)}
      <group ref={ga} position={[0, 0, -2.6]}><CarModel car={a} wheelSpin={sa} /></group>
      <group ref={gb} position={[0, 0, 2.6]}><CarModel car={b} wheelSpin={sb} /></group>
    </group>
  )
}

/* --------------------------- garage --------------------------- */

const HI = '#f59e0b'
export function GarageScene({ step, focus, clock }: { step: ProcStep | null; focus: PartId[]; clock: MutableRefObject<number> }) {
  const mats = useMemo(() => {
    const m = (c: string, metal = 0.5) => new THREE.MeshStandardMaterial({ color: c, metalness: metal, roughness: 0.45 })
    return { block: m('#6b7480'), sump: m('#4b5563'), filter: m('#1d4ed8', 0.3), plug: m('#cbd5e1', 0.9), cap: m('#facc15', 0.2), gear: m('#57534e'), rad: m('#334155'), air: m('#111827', 0.1), disc: m('#9ca3af', 0.8), cal: m('#b91c1c', 0.3), pad: m('#78350f', 0.1), pan: m('#1f2937'), oilOld: new THREE.MeshStandardMaterial({ color: '#2b1d0e', roughness: 0.15, transparent: true, opacity: 0.9 }), oilNew: new THREE.MeshStandardMaterial({ color: '#c08a1a', roughness: 0.1, transparent: true, opacity: 0.85 }), cool: new THREE.MeshStandardMaterial({ color: '#22c55e', transparent: true, opacity: 0.8 }), floor: m('#2a2f37', 0.1), dip: m('#e5e7eb', 0.9) }
  }, [])
  const refs = { plug: useRef<THREE.Group>(null), filter: useRef<THREE.Group>(null), stream: useRef<THREE.Mesh>(null), panOil: useRef<THREE.Mesh>(null), funnel: useRef<THREE.Group>(null), dip: useRef<THREE.Group>(null), gplug: useRef<THREE.Group>(null), gstream: useRef<THREE.Mesh>(null), lid: useRef<THREE.Group>(null), cal: useRef<THREE.Group>(null), cool: useRef<THREE.Mesh>(null) }
  const glow = (id: PartId) => focus.includes(id)
  useFrame((_, dt) => {
    clock.current += dt
    const k = (clock.current % 4) / 4 // 0..1 loop
    const a = step?.anim
    const R = refs
    // defaults
    if (R.plug.current) R.plug.current.position.y = 0
    if (R.stream.current) R.stream.current.visible = false
    if (R.filter.current) { R.filter.current.position.y = 0; R.filter.current.rotation.y = 0 }
    if (R.funnel.current) R.funnel.current.visible = false
    if (R.dip.current) R.dip.current.position.y = 0
    if (R.gplug.current) R.gplug.current.position.x = 0
    if (R.gstream.current) R.gstream.current.visible = false
    if (R.lid.current) R.lid.current.position.y = 0
    if (R.cal.current) R.cal.current.position.z = 0
    if (R.cool.current) R.cool.current.visible = false
    if (a === 'drain') { if (R.plug.current) R.plug.current.position.y = -Math.min(1, k * 3) * 0.15; if (R.stream.current) { R.stream.current.visible = k > 0.3; R.stream.current.scale.y = 1 - 0.4 * k } }
    if (a === 'filterOff') { if (R.filter.current) { R.filter.current.rotation.y = k * 12; R.filter.current.position.y = -k * 0.25 } }
    if (a === 'filterOn') { if (R.filter.current) { R.filter.current.rotation.y = -(1 - k) * 12; R.filter.current.position.y = -(1 - k) * 0.25 } }
    if (a === 'plugIn') { if (R.plug.current) R.plug.current.position.y = -(1 - Math.min(1, k * 2)) * 0.15 }
    if (a === 'fill') { if (R.funnel.current) R.funnel.current.visible = true }
    if (a === 'dipstick') { if (R.dip.current) R.dip.current.position.y = Math.sin(k * Math.PI) * 0.45 }
    if (a === 'gearDrain') { if (R.gplug.current) R.gplug.current.position.x = Math.min(1, k * 3) * 0.12; if (R.gstream.current) R.gstream.current.visible = k > 0.3 }
    if (a === 'gearFill') { if (R.gstream.current) { R.gstream.current.visible = k > 0.7 } }
    if (a === 'coolant') { if (R.cool.current) R.cool.current.visible = true }
    if (a === 'airbox') { if (R.lid.current) R.lid.current.position.y = Math.sin(k * Math.PI) * 0.18 }
    if (a === 'pads') { if (R.cal.current) R.cal.current.position.z = Math.sin(k * Math.PI) * 0.2 }
    const drained = a === 'drain' ? k : a === 'filterOff' || a === 'filterOn' || a === 'plugIn' ? 1 : a === 'fill' || a === 'dipstick' ? 1 : 0
    if (R.panOil.current) { R.panOil.current.visible = drained > 0; R.panOil.current.scale.y = Math.max(0.01, drained) }
  })
  const hl = (id: PartId, base: THREE.Material) => {
    if (!glow(id)) return base
    const m = (base as THREE.MeshStandardMaterial).clone(); m.emissive = new THREE.Color(HI); m.emissiveIntensity = 0.55; return m
  }
  return (
    <group position={[0, 0.9, 0]}>
      {/* engine block + head */}
      <mesh position={[0, 0.35, 0]} material={mats.block}><boxGeometry args={[0.55, 0.45, 0.42]} /></mesh>
      <mesh position={[0, 0.66, 0]} material={mats.block}><boxGeometry args={[0.58, 0.16, 0.36]} /></mesh>
      <mesh position={[0.12, 0.76, 0.05]} material={hl('filler', mats.cap)}><cylinderGeometry args={[0.04, 0.04, 0.04, 16]} /></mesh>
      <group ref={refs.funnel} position={[0.12, 0.95, 0.05]}>
        <mesh material={mats.pan}><coneGeometry args={[0.09, 0.2, 18, 1, true]} /></mesh>
        <mesh position={[0, 0.25, 0]} material={mats.oilNew}><cylinderGeometry args={[0.012, 0.012, 0.3, 8]} /></mesh>
      </group>
      <group ref={refs.dip} position={[-0.2, 0.7, 0.18]}><mesh material={hl('dipstick', mats.dip)}><cylinderGeometry args={[0.008, 0.008, 0.5, 8]} /></mesh><mesh position={[0, 0.26, 0]} material={mats.cap}><torusGeometry args={[0.025, 0.008, 8, 16]} /></mesh></group>
      {/* sump + drain plug + filter */}
      <mesh position={[0, 0.06, 0]} material={hl('sump', mats.sump)}><boxGeometry args={[0.5, 0.14, 0.38]} /></mesh>
      <group ref={refs.plug} position={[0.15, -0.02, 0]}><mesh material={hl('plug', mats.plug)}><cylinderGeometry args={[0.025, 0.025, 0.04, 6]} /></mesh></group>
      <mesh ref={refs.stream} position={[0.15, -0.35, 0]} material={mats.oilOld}><cylinderGeometry args={[0.012, 0.02, 0.6, 8]} /></mesh>
      <group ref={refs.filter} position={[-0.32, 0.22, 0.12]}><mesh rotation={[0, 0, 0]} material={hl('filter', mats.filter)}><cylinderGeometry args={[0.05, 0.05, 0.11, 18]} /></mesh></group>
      <mesh position={[0.15, -0.88, 0]} material={mats.pan}><cylinderGeometry args={[0.2, 0.18, 0.08, 24, 1, true]} /></mesh>
      <mesh ref={refs.panOil} position={[0.15, -0.9, 0]} material={mats.oilOld}><cylinderGeometry args={[0.18, 0.18, 0.05, 24]} /></mesh>
      {/* gearbox behind */}
      <mesh position={[-0.55, 0.25, 0]} rotation={[0, 0, Math.PI / 2]} material={hl('gearbox', mats.gear)}><cylinderGeometry args={[0.16, 0.2, 0.55, 18]} /></mesh>
      <group ref={refs.gplug} position={[-0.6, 0.12, 0.2]}><mesh rotation={[Math.PI / 2, 0, 0]} material={hl('gearplug', mats.plug)}><cylinderGeometry args={[0.022, 0.022, 0.03, 6]} /></mesh></group>
      <mesh ref={refs.gstream} position={[-0.6, -0.25, 0.24]} material={mats.oilNew}><cylinderGeometry args={[0.01, 0.015, 0.7, 8]} /></mesh>
      {/* radiator + cap */}
      <mesh position={[0.55, 0.4, 0]} material={hl('radiator', mats.rad)}><boxGeometry args={[0.05, 0.5, 0.6]} /></mesh>
      <mesh position={[0.55, 0.68, 0.2]} material={hl('coolcap', mats.cap)}><cylinderGeometry args={[0.03, 0.03, 0.03, 14]} /></mesh>
      <mesh ref={refs.cool} position={[0.55, 0.9, 0.2]} material={mats.cool}><cylinderGeometry args={[0.01, 0.01, 0.4, 8]} /></mesh>
      {/* airbox */}
      <mesh position={[0.25, 0.7, -0.38]} material={hl('airbox', mats.air)}><boxGeometry args={[0.3, 0.12, 0.22]} /></mesh>
      <group ref={refs.lid} position={[0.25, 0.78, -0.38]}><mesh material={hl('airbox', mats.air)}><boxGeometry args={[0.3, 0.04, 0.22]} /></mesh></group>
      {/* front wheel brake */}
      <group position={[0.4, -0.25, 0.75]}>
        <mesh rotation={[Math.PI / 2, 0, 0]} material={hl('brake', mats.disc)}><cylinderGeometry args={[0.15, 0.15, 0.025, 28]} /></mesh>
        <group ref={refs.cal}><mesh position={[0.11, 0.08, 0]} material={hl('brake', mats.cal)}><boxGeometry args={[0.09, 0.12, 0.08]} /></mesh>
          <mesh position={[0.1, 0.07, 0.02]} material={mats.pad}><boxGeometry args={[0.06, 0.09, 0.012]} /></mesh></group>
      </group>
      {/* lift floor */}
      <mesh position={[0, -0.95, 0]} material={mats.floor}><boxGeometry args={[3, 0.02, 2.2]} /></mesh>
    </group>
  )
}
