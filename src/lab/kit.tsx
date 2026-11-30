/** Building blocks shared by every lab machine scene. */
import { useEffect, useMemo, useRef, type ReactNode } from 'react'
import { useFrame, type ThreeEvent } from '@react-three/fiber'
import * as THREE from 'three'
import { useLab, stepIndex } from './store'
import { useMachine } from './context'

const HL = new THREE.Color('#f59e0b')

/** Standard materials. Each call returns a fresh material (parts highlight independently). */
export const mat = {
  metal: (c = '#b8c0cc', r = 0.35, m = 0.35) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m }),
  paint: (c: string) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.45, metalness: 0.1 }),
  dark: () => new THREE.MeshStandardMaterial({ color: '#2b313b', roughness: 0.6, metalness: 0.3 }),
  hot: () => new THREE.MeshStandardMaterial({ color: '#7a3b1e', roughness: 0.5, metalness: 0.3, emissive: '#ff5a1a', emissiveIntensity: 0.25 }),
  glass: (c = '#7fb2e5', o = 0.25) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.1, metalness: 0, transparent: true, opacity: o, depthWrite: false }),
  copper: () => new THREE.MeshStandardMaterial({ color: '#b87333', roughness: 0.35, metalness: 0.5 }),
  rubber: () => new THREE.MeshStandardMaterial({ color: '#1b1d21', roughness: 0.9 }),
}

/**
 * A selectable, explodable part. Highlights when selected; fades when another step/what-if is in focus;
 * disappears when a what-if removes it (pass hiddenWhen).
 */
export function LPart({ id, explode = [0, 0, 0], children, position, rotation, hiddenWhen }: {
  id: string; explode?: [number, number, number]; children: ReactNode
  position?: [number, number, number]; rotation?: [number, number, number]; hiddenWhen?: string
}) {
  const g = useRef<THREE.Group>(null)
  const def = useMachine()
  const base = useMemo(() => new THREE.Vector3(...(position ?? [0, 0, 0])), [position])
  const mats = useRef<{ m: THREE.MeshStandardMaterial; e: THREE.Color; o: number; t: boolean }[]>([])
  useEffect(() => {
    const list: typeof mats.current = []
    g.current?.traverse((o) => {
      const mesh = o as THREE.Mesh
      if (!mesh.isMesh || mesh.userData.noHL) return
      const m = mesh.material as THREE.MeshStandardMaterial
      if (!m || !m.emissive || list.some((x) => x.m === m)) return
      list.push({ m, e: m.emissive.clone(), o: m.opacity, t: m.transparent })
    })
    mats.current = list
  }, [])
  useFrame(() => {
    const s = useLab.getState()
    if (!g.current) return
    const k = s.explode
    g.current.position.set(base.x + explode[0] * k, base.y + explode[1] * k, base.z + explode[2] * k)
    g.current.visible = !(hiddenWhen && s.whatIf === hiddenWhen)
    let focus: string[] | null = null
    if (s.mode === 'cycle' && s.focusDim) focus = def.steps[stepIndex(def.steps, s.t)]?.focus ?? null
    if (s.mode === 'whatif' && s.whatIf) focus = def.whatIfs.find((w) => w.id === s.whatIf)?.focus ?? null
    const sel = s.selected === id
    const dim = !sel && focus !== null && focus.length > 0 && !focus.includes(id)
    for (const x of mats.current) {
      if (sel) x.m.emissive.copy(HL).multiplyScalar(0.45)
      else x.m.emissive.copy(x.e)
      const op = dim ? Math.min(x.o, 0.18) : x.o
      x.m.transparent = x.t || dim
      x.m.opacity = op
      x.m.depthWrite = !dim && !x.t
    }
  })
  const onClick = (e: ThreeEvent<MouseEvent>) => { e.stopPropagation(); useLab.getState().set({ selected: id }) }
  return <group ref={g} rotation={rotation} onClick={onClick} userData={{ partId: id }}>{children}</group>
}

/** Particles flowing along a path. `rate` returns 0..1 (0 = stopped/hidden). */
export function FlowLine({ points, color, count = 40, size = 0.03, rate, speed = 1 }: {
  points: [number, number, number][]; color: string; count?: number; size?: number; rate: () => number; speed?: number
}) {
  const curve = useMemo(() => new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)), false, 'catmullrom', 0.1), [points])
  const inst = useRef<THREE.InstancedMesh>(null)
  const off = useRef(Math.random())
  const m = useMemo(() => new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, depthWrite: false }), [color])
  const tmp = useMemo(() => new THREE.Object3D(), [])
  useFrame((_, dt) => {
    const s = useLab.getState()
    const r = rate()
    const show = (s.mode === 'flow' || s.mode === 'cycle' || s.mode === 'whatif') && r > 0.001
    if (!inst.current) return
    inst.current.visible = show
    if (!show) return
    off.current = (off.current + dt * 0.25 * speed * r * (s.playing ? s.speed : 0)) % 1
    for (let i = 0; i < count; i++) {
      const u = (i / count + off.current) % 1
      tmp.position.copy(curve.getPointAt(u))
      tmp.scale.setScalar(1)
      tmp.updateMatrix()
      inst.current.setMatrixAt(i, tmp.matrix)
    }
    inst.current.instanceMatrix.needsUpdate = true
    m.opacity = 0.35 + 0.6 * Math.min(1, r)
  })
  return (
    <instancedMesh ref={inst} args={[undefined, undefined, count]} material={m} userData={{ noHL: true }} raycast={() => null}>
      <sphereGeometry args={[size, 8, 6]} />
    </instancedMesh>
  )
}

/** Small text card floating in the scene. */
export { Html } from '@react-three/drei'

/** Advance the cycle clock (mount once per machine). */
export function CycleClock({ seconds }: { seconds: number }) {
  useFrame((_, dt) => {
    const s = useLab.getState()
    if (!s.playing) return
    s.set({ t: (s.t + (dt * s.speed) / seconds) % 1 })
  })
  return null
}

/** Revolved profile (lathe) around the X axis: pts = [radius, x] pairs. */
export function lathe(pts: [number, number][], seg = 48, phiStart = 0, phiLength = Math.PI * 2): THREE.BufferGeometry {
  const g = new THREE.LatheGeometry(pts.map(([r, x]) => new THREE.Vector2(r, x)), seg, phiStart, phiLength)
  g.rotateZ(-Math.PI / 2)
  return g
}
