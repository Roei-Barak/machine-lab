import { useEffect, useLayoutEffect, useMemo, useRef, type ReactNode } from 'react'
import { useFrame, type ThreeEvent } from '@react-three/fiber'
import { Html } from '@react-three/drei'
import * as THREE from 'three'
import { useStore } from '../state/store'
import { isPartVisible, cylinderFocusFactor } from '../state/visibility'
import { COMPONENT_BY_TYPE, typeOf, type SystemId } from '../content/catalog'

/* ---------- global animated explode factor (0..1) ---------- */
export const explodeState = { value: 0 }

/** Registry of part root objects, used by the camera to frame a selection. */
export const partObjects = new Map<string, THREE.Object3D>()

type V3 = [number, number, number]

/** Moves its children by `offset × explode`. */
export function Explode({ offset, children, position = [0, 0, 0] }: { offset: V3; position?: V3; children: ReactNode }) {
  const ref = useRef<THREE.Group>(null)
  useFrame(() => {
    const e = explodeState.value
    ref.current?.position.set(position[0] + offset[0] * e, position[1] + offset[1] * e, position[2] + offset[2] * e)
  })
  return <group ref={ref} position={position}>{children}</group>
}

export type OpacityKind = 'normal' | 'body' | 'glass' | 'block'

interface PartProps {
  id: string
  position?: V3
  rotation?: V3
  explode?: V3
  inEngine?: boolean
  kind?: OpacityKind
  /** Show a 3D label at this local offset, in the given view. */
  label?: { at: V3; view: 'vehicle' | 'engine' | 'drivetrain' | 'both' }
  children: ReactNode
}

interface MatRecord { mat: THREE.Material & { opacity: number; emissive?: THREE.Color; emissiveIntensity?: number }; mesh: THREE.Mesh; baseOpacity: number; baseTransparent: boolean; baseEmissive: THREE.Color | null; baseEmissiveIntensity: number; kind: OpacityKind; ghostable: boolean; selfLit: boolean }

const HIGHLIGHT = new THREE.Color('#facc15')
const noRaycast = () => {}

export function Part({ id, position = [0, 0, 0], rotation = [0, 0, 0], explode, inEngine = false, kind = 'normal', label, children }: PartProps) {
  const outer = useRef<THREE.Group>(null)
  const inner = useRef<THREE.Group>(null)
  const mats = useRef<MatRecord[]>([])
  const meshes = useRef<{ mesh: THREE.Mesh; raycast: THREE.Mesh['raycast'] }[]>([])
  const info = COMPONENT_BY_TYPE[typeOf(id)]
  const system: SystemId = info?.system ?? 'body'

  // visibility & labels are rare changes → React subscription
  const hiddenSystems = useStore((s) => s.hiddenSystems)
  const isolate = useStore((s) => s.isolate)
  const viewLevel = useStore((s) => s.viewLevel)
  const labels = useStore((s) => s.labels)
  const lang = useStore((s) => s.lang)
  const visible = isPartVisible({ partId: id, system, hiddenSystems, isolate, viewLevel, inEngine })
  const visibleRef = useRef(visible)
  visibleRef.current = visible

  // clone materials once so each part can be faded/highlighted independently
  useLayoutEffect(() => {
    const g = inner.current
    if (!g) return
    const recs: MatRecord[] = []
    const ms: typeof meshes.current = []
    g.traverse((o) => {
      const m = o as THREE.Mesh
      if (!m.isMesh || o.userData.decor) return
      const src = m.material as THREE.Material
      const mat = src.clone() as MatRecord['mat']
      m.material = mat
      const em = (mat as THREE.MeshStandardMaterial).emissive
      recs.push({
        mat, mesh: m, baseOpacity: mat.opacity, baseTransparent: mat.transparent, selfLit: !!o.userData.selfLit,
        baseEmissive: em ? em.clone() : null,
        baseEmissiveIntensity: (mat as THREE.MeshStandardMaterial).emissiveIntensity ?? 1,
        kind: (o.userData.kind as OpacityKind) ?? kind,
        ghostable: !o.userData.noGhost,
      })
      ms.push({ mesh: m, raycast: m.raycast })
    })
    mats.current = recs
    meshes.current = ms
    partObjects.set(id, g)
    return () => { partObjects.delete(id); recs.forEach((r) => r.mat.dispose()) }
  }, [id, kind])

  const explodeVec = useMemo(() => new THREE.Vector3(...(explode ?? [0, 0, 0])), [explode])

  useFrame(() => {
    const st = useStore.getState()
    if (outer.current && explode) {
      const e = explodeState.value
      outer.current.position.set(position[0] + explodeVec.x * e, position[1] + explodeVec.y * e, position[2] + explodeVec.z * e)
    }
    const selected = st.selectedId === id
    const hovered = st.hoveredId === id
    const focus = inEngine ? cylinderFocusFactor(id, st.selectedCylinder) : 1
    const ghosted = !!st.ghostKeep && !st.ghostKeep.includes(typeOf(id)) && !selected
    let minMul = 1
    for (const r of mats.current) {
      let mul = 1
      if (r.kind === 'body') mul = st.xray ? 0.05 : st.bodyOpacity
      else if (r.kind === 'glass') mul = st.xray ? 0.15 : Math.min(1, st.bodyOpacity * 1.2)
      else if (r.kind === 'block') mul = st.blockOpacity
      if (!st.shells && r.kind !== 'normal') mul = 0
      if (r.ghostable) mul *= focus
      if (ghosted) mul *= 0.06
      if (selected && (st.shells || r.kind === 'normal')) mul = Math.max(mul, r.kind === 'block' ? 0.45 : 0.85)
      r.mesh.visible = mul > 0.005
      minMul = Math.min(minMul, mul)
      const op = r.baseOpacity * mul
      const transparent = r.baseTransparent || op < 0.999
      if (r.mat.transparent !== transparent) { r.mat.transparent = transparent; r.mat.needsUpdate = true }
      r.mat.opacity = op
      r.mat.depthWrite = !transparent
      const em = (r.mat as THREE.MeshStandardMaterial).emissive
      if (em && r.baseEmissive && !r.selfLit) {
        if (selected) { em.copy(HIGHLIGHT); (r.mat as THREE.MeshStandardMaterial).emissiveIntensity = 0.55 }
        else if (hovered) { em.copy(HIGHLIGHT); (r.mat as THREE.MeshStandardMaterial).emissiveIntensity = 0.22 }
        else { em.copy(r.baseEmissive); (r.mat as THREE.MeshStandardMaterial).emissiveIntensity = r.baseEmissiveIntensity }
      }
    }
    // see-through parts must not block clicks on what's behind them
    // (three's raycaster does not skip invisible objects)
    const pickable = visibleRef.current && minMul >= 0.3
    for (const m of meshes.current) m.mesh.raycast = pickable ? m.raycast : noRaycast
  })

  useEffect(() => () => { if (useStore.getState().hoveredId === id) useStore.setState({ hoveredId: null }) }, [id])

  const onClick = (e: ThreeEvent<MouseEvent>) => {
    if (e.delta > 5) return
    e.stopPropagation()
    useStore.getState().select(id)
  }
  const onOver = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation()
    useStore.setState({ hoveredId: id })
    document.body.style.cursor = 'pointer'
  }
  const onOut = () => {
    if (useStore.getState().hoveredId === id) useStore.setState({ hoveredId: null })
    document.body.style.cursor = ''
  }

  const showLabel = !!label && labels && visible && (label.view === viewLevel || label.view === 'both')

  return (
    <group ref={outer} position={position} rotation={rotation} visible={visible}>
      <group ref={inner} name={id} onClick={onClick} onPointerOver={onOver} onPointerOut={onOut}>
        {children}
      </group>
      {label && info && (
        <Html position={label.at} center zIndexRange={[20, 0]} style={{ pointerEvents: 'none' }}>
          <button
            className="part-label"
            style={{ pointerEvents: showLabel ? 'auto' : 'none', display: showLabel ? undefined : 'none' }}
            tabIndex={showLabel ? 0 : -1}
            onClick={() => useStore.getState().select(id)}
          >
            {info.name[lang]}
          </button>
        </Html>
      )}
    </group>
  )
}
