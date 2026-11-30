import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { useStore, kin, acCompressorOn } from '../state/store'
import { Part } from './Part'
import { FX, M, tube } from './geom'

/* A/C layout (car frame) */
export const AC = {
  comp: new THREE.Vector3(1.74, 0.27, 0.42), // compressor, low on the engine front
  cond: new THREE.Vector3(2.04 + FX, 0.52, 0), // condenser in front of radiator
  evap: new THREE.Vector3(0.55, 0.72, 0.12), // behind the dashboard
  valve: new THREE.Vector3(0.74, 0.74, 0.18), // expansion valve at the bulkhead
}
type P3 = [number, number, number]
export const AC_HIGH: P3[] = [[1.74, 0.33, 0.42], [1.88 + FX, 0.42, 0.45], [2.04 + FX, 0.68, 0.45], [2.04 + FX, 0.66, -0.45], [2.04 + FX, 0.58, -0.45], [2.04 + FX, 0.56, 0.45], [2.04 + FX, 0.48, 0.45], [2.04 + FX, 0.46, -0.45], [2.04 + FX, 0.38, -0.45], [2.04 + FX, 0.36, 0.45], [1.9 + FX, 0.62, 0.5], [1.3, 0.86, 0.45], [0.74, 0.74, 0.18]]
export const AC_LOW: P3[] = [[0.74, 0.74, 0.18], [0.6, 0.78, 0.05], [0.5, 0.7, 0.2], [0.62, 0.66, 0.25], [0.74, 0.7, 0.28], [1.2, 0.8, 0.35], [1.6, 0.5, 0.45], [1.74, 0.33, 0.42]]

export function Climate() {
  const pulley = useRef<THREE.Group>(null)
  const plate = useRef<THREE.Group>(null)
  const mats = useMemo(() => ({ comp: M.alu(), plate: M.darkSteel(), cond: M.iron(), evap: M.alu(), hi: M.darkSteel(), lo: M.alu(), valve: M.copper() }), [])
  const hiGeo = useMemo(() => tube([[1.74, 0.33, 0.42], [1.88 + FX, 0.42, 0.45], [2.04 + FX, 0.68, 0.45]], 0.007, 20), [])
  const liqGeo = useMemo(() => tube([[2.04 + FX, 0.36, 0.45], [1.9 + FX, 0.62, 0.5], [1.3, 0.86, 0.45], [0.74, 0.74, 0.18]], 0.006, 40), [])
  const loGeo = useMemo(() => tube([[0.74, 0.7, 0.28], [1.2, 0.8, 0.35], [1.6, 0.5, 0.45], [1.74, 0.33, 0.42]], 0.011, 40), [])
  const hot = new THREE.Color('#ff7a1a'), cold = new THREE.Color('#60a5fa')
  useFrame(() => {
    const st = useStore.getState()
    const on = acCompressorOn(st) && (st.mode === 'drive' ? st.drive.running : st.running)
    const crank = THREE.MathUtils.degToRad(st.crankDeg)
    if (pulley.current) pulley.current.rotation.x = crank * 1.3 // belt ratio (illustrative)
    if (plate.current) plate.current.rotation.x = on ? crank * 1.3 : plate.current.rotation.x
    const charge = st.levels.refrigerant
    mats.cond.emissive.copy(hot).multiplyScalar(on ? 0.25 * charge : 0)
    mats.hi.emissive.copy(hot).multiplyScalar(on ? 0.35 * charge : 0)
    mats.lo.emissive.copy(cold).multiplyScalar(on ? 0.45 * charge : 0)
    mats.evap.emissive.copy(cold).multiplyScalar(on ? 0.5 * charge : 0)
    void kin
  })
  return (
    <>
      <Part id="acCompressor:0" position={[AC.comp.x, AC.comp.y, AC.comp.z]} label={{ at: [0.05, -0.1, 0.08], view: 'vehicle' }}>
        <mesh rotation={[Math.PI / 2, 0, 0]} material={mats.comp}><cylinderGeometry args={[0.055, 0.055, 0.16, 24]} /></mesh>
        <group position={[0, 0, -0.095]} rotation={[0, Math.PI / 2, 0]}>
          <group ref={pulley}><mesh rotation={[0, 0, Math.PI / 2]} material={mats.plate}><cylinderGeometry args={[0.06, 0.06, 0.02, 24]} /></mesh>
            <mesh position={[0, 0.045, 0]} material={mats.comp}><boxGeometry args={[0.022, 0.012, 0.012]} /></mesh></group>
          <group ref={plate} position={[-0.012, 0, 0]}><mesh rotation={[0, 0, Math.PI / 2]} material={mats.comp}><cylinderGeometry args={[0.04, 0.04, 0.006, 3]} /></mesh></group>
        </group>
      </Part>
      <Part id="acCondenser:0" label={{ at: [2.06 + FX, 0.78, -0.3], view: 'vehicle' }}>
        <mesh position={[AC.cond.x, AC.cond.y, AC.cond.z]} material={mats.cond} userData={{ selfLit: true }}><boxGeometry args={[0.018, 0.34, 0.95]} /></mesh>
      </Part>
      <Part id="acEvaporator:0" label={{ at: [0.55, 0.9, 0.12], view: 'vehicle' }}>
        <mesh position={[AC.evap.x, AC.evap.y, AC.evap.z]} material={mats.evap} userData={{ selfLit: true }}><boxGeometry args={[0.18, 0.16, 0.26]} /></mesh>
        <mesh position={[AC.valve.x, AC.valve.y, AC.valve.z]} material={mats.valve}><boxGeometry args={[0.035, 0.035, 0.035]} /></mesh>
      </Part>
      <Part id="acLines:0">
        <mesh geometry={hiGeo} material={mats.hi} userData={{ selfLit: true }} />
        <mesh geometry={liqGeo} material={mats.hi} userData={{ selfLit: true }} />
        <mesh geometry={loGeo} material={mats.lo} userData={{ selfLit: true }} />
      </Part>
    </>
  )
}

/** Clutch, brake and throttle pedals (driver on the −Z side). Pivot at the top. */
export function Pedals() {
  const refs = useRef<(THREE.Group | null)[]>([])
  const mats = useMemo(() => ({ arm: M.darkSteel(), pad: M.rubber(), brake: M.red() }), [])
  useFrame(() => {
    const st = useStore.getState()
    const drive = st.mode === 'drive'
    const vals = [drive ? kin.clutchPedal : 0, drive ? st.brake * (1 + (1 - Math.min(1, st.levels.brakeFluid / 0.4)) * 0.8) : 0, drive ? st.throttle : 0]
    vals.forEach((v, k) => { const r = refs.current[k]; if (r) r.rotation.z = -Math.min(1.6, v) * 0.38 })
    mats.brake.emissive.set('#ff2a2a').multiplyScalar(drive ? st.brake * 0.6 : 0)
  })
  const zs = [-0.5, -0.38, -0.25]
  return (
    <Part id="pedals:0" label={{ at: [0.6, 0.68, -0.38], view: 'vehicle' }}>
      {zs.map((z, k) => (
        <group key={k} position={[0.7, 0.62, z]}>
          <group ref={(el) => { refs.current[k] = el }}>
            <mesh position={[-0.04, -0.1, 0]} rotation={[0, 0, -0.35]} material={mats.arm}><boxGeometry args={[0.015, 0.22, 0.015]} /></mesh>
            <mesh position={[-0.08, -0.2, 0]} rotation={[0, 0, -0.35]} material={k === 1 ? mats.brake : mats.pad} userData={k === 1 ? { selfLit: true } : undefined}>
              <boxGeometry args={[0.02, k === 2 ? 0.12 : 0.06, 0.065]} />
            </mesh>
          </group>
        </group>
      ))}
    </Part>
  )
}
