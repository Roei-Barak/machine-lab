import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { useStore } from '../state/store'
import { FAULTS } from '../content/faults'

/**
 * Leak drops, puddles on the ground, steam and escaping gases — world frame,
 * so puddles stay where the car dripped while it drives on. Illustrative visuals.
 */
const MAX_DROPS = 240, MAX_SPOTS = 160
const Y = new THREE.Vector3(0, 1, 0)

function carToWorld(p: THREE.Vector3, out: THREE.Vector3) {
  const d = useStore.getState().drive
  return out.copy(p).applyAxisAngle(Y, d.yaw).add(new THREE.Vector3(d.x, 0, d.z))
}

const DOT = (() => {
  if (typeof document === 'undefined') return null
  const c = document.createElement('canvas'); c.width = c.height = 64
  const g = c.getContext('2d')!
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32)
  grd.addColorStop(0, 'rgba(255,255,255,1)'); grd.addColorStop(0.6, 'rgba(255,255,255,0.8)'); grd.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = grd; g.fillRect(0, 0, 64, 64)
  return new THREE.CanvasTexture(c)
})()

interface Drop { p: THREE.Vector3; v: THREE.Vector3; color: THREE.Color; gas: boolean; life: number }
interface Spot { p: THREE.Vector3; r: number; color: THREE.Color }

export function Effects() {
  const drops = useRef<Drop[]>([])
  const spots = useRef<Spot[]>([])
  const spawnAcc = useRef<Record<string, number>>({})
  const dropGeo = useMemo(() => {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(MAX_DROPS * 3), 3))
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(MAX_DROPS * 3), 3))
    return g
  }, [])
  const dropMat = useMemo(() => new THREE.PointsMaterial({ size: 10, sizeAttenuation: false, map: DOT, vertexColors: true, transparent: true, depthWrite: false, alphaTest: 0.05 }), [])
  const gasGeo = useMemo(() => {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(MAX_DROPS * 3), 3))
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(MAX_DROPS * 3), 3))
    return g
  }, [])
  const gasMat = useMemo(() => new THREE.PointsMaterial({ size: 0.12, sizeAttenuation: true, map: DOT, vertexColors: true, transparent: true, opacity: 0.45, depthWrite: false }), [])
  const spotRef = useRef<THREE.InstancedMesh>(null)
  const spotMat = useMemo(() => new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.75, depthWrite: false }), [])
  const dummy = useMemo(() => new THREE.Object3D(), [])
  const tmp = useMemo(() => new THREE.Vector3(), [])
  const steamColor = useMemo(() => new THREE.Color('#e5e7eb'), [])
  const exhColor = useMemo(() => new THREE.Color('#9ca3af'), [])

  useFrame((_, dtRaw) => {
    const st = useStore.getState()
    if (st.paused) return
    const dt = Math.min(dtRaw, 0.1)
    const running = st.mode === 'drive' ? st.drive.running : st.running
    // reset when repaired
    if (Object.values(st.leaked).every((v) => v === 0) && !Object.values(st.faults).some(Boolean)) { spots.current = []; drops.current = drops.current.filter((d) => d.gas) }

    const emit = (key: string, rate: number, at: THREE.Vector3, color: THREE.Color, gas: boolean, spread = 0.03) => {
      spawnAcc.current[key] = (spawnAcc.current[key] ?? 0) + rate * dt
      while (spawnAcc.current[key] >= 1 && drops.current.length < MAX_DROPS) {
        spawnAcc.current[key] -= 1
        const p = carToWorld(at, new THREE.Vector3()).add(new THREE.Vector3((Math.random() - 0.5) * spread, 0, (Math.random() - 0.5) * spread))
        const v = gas ? new THREE.Vector3((Math.random() - 0.5) * 0.3, 0.5 + Math.random() * 0.4, (Math.random() - 0.5) * 0.3) : new THREE.Vector3(0, -0.2, 0)
        drops.current.push({ p, v, color, gas, life: gas ? 1.6 : 4 })
      }
      if (spawnAcc.current[key] > 3) spawnAcc.current[key] = 0
    }

    for (const f of FAULTS) {
      if (!st.faults[f.id] || !f.leak) continue
      const lvl = st.levels[f.leak.fluid]
      if (f.leak.ratePerMin > 0 && lvl <= 0.001) continue
      const color = new THREE.Color(f.leak.color)
      const at = new THREE.Vector3(...f.leak.at)
      if (f.leak.fluid === 'refrigerant') emit(f.id, 6, at, new THREE.Color('#f0f9ff'), true, 0.1)
      else emit(f.id, f.id === 'cvBootTorn' ? (Math.abs(st.drive.v) > 1 ? 4 : 0) : 2 + f.leak.ratePerMin * 6 * (running ? 1.4 : 1), at, color, false)
    }
    // steam when overheating or coolant nearly gone while hot
    if (running && (st.coolantT > 110 || (st.levels.coolant < 0.15 && st.coolantT > 90))) emit('steam', 14, new THREE.Vector3(1.75, 0.85, 0.1), steamColor, true, 0.5)
    // exhaust leak at the manifold
    if (running && st.faults.exhaustLeak) emit('exh', 10, new THREE.Vector3(1.72, 0.55, -0.05), exhColor, true, 0.15)

    // integrate
    const keep: Drop[] = []
    for (const d of drops.current) {
      d.life -= dt
      if (d.gas) { d.p.addScaledVector(d.v, dt); d.v.multiplyScalar(0.98); if (d.life > 0) keep.push(d); continue }
      d.v.y -= 9.81 * dt * 0.35 // slowed for visibility
      d.p.addScaledVector(d.v, dt)
      if (d.p.y <= 0.003) {
        // land: grow nearest spot or make a new one
        const near = spots.current.find((s) => s.p.distanceToSquared(d.p) < 0.03 && s.color.equals(d.color))
        if (near) near.r = Math.min(0.6, Math.sqrt(near.r * near.r + 0.0006))
        else if (spots.current.length < MAX_SPOTS) spots.current.push({ p: d.p.clone().setY(0.002), r: 0.035, color: d.color })
        continue
      }
      if (d.life > 0) keep.push(d)
    }
    drops.current = keep

    // write buffers
    const write = (geo: THREE.BufferGeometry, gas: boolean) => {
      const pos = geo.attributes.position as THREE.BufferAttribute, col = geo.attributes.color as THREE.BufferAttribute
      let i = 0
      for (const d of drops.current) {
        if (d.gas !== gas) continue
        pos.setXYZ(i, d.p.x, d.p.y, d.p.z); col.setXYZ(i, d.color.r, d.color.g, d.color.b); i++
      }
      for (; i < MAX_DROPS; i++) pos.setXYZ(i, 0, -1000, 0)
      pos.needsUpdate = true; col.needsUpdate = true
    }
    write(dropGeo, false); write(gasGeo, true)
    const m = spotRef.current
    if (m) {
      spots.current.forEach((s, k) => {
        dummy.position.copy(s.p); dummy.rotation.set(-Math.PI / 2, 0, 0); dummy.scale.set(s.r, s.r * 0.8, 1); dummy.updateMatrix()
        m.setMatrixAt(k, dummy.matrix); m.setColorAt(k, s.color)
      })
      for (let k = spots.current.length; k < MAX_SPOTS; k++) { dummy.scale.setScalar(0); dummy.updateMatrix(); m.setMatrixAt(k, dummy.matrix) }
      m.instanceMatrix.needsUpdate = true
      if (m.instanceColor) m.instanceColor.needsUpdate = true
    }
    void tmp
  })

  return (
    <group>
      <points geometry={dropGeo} material={dropMat} frustumCulled={false} raycast={() => {}} renderOrder={5} />
      <points geometry={gasGeo} material={gasMat} frustumCulled={false} raycast={() => {}} renderOrder={6} />
      <instancedMesh ref={spotRef} args={[undefined, undefined, MAX_SPOTS]} material={spotMat} frustumCulled={false} raycast={() => {}}>
        <circleGeometry args={[1, 24]} />
      </instancedMesh>
    </group>
  )
}
