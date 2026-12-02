import { useEffect, useMemo, useState } from 'react'
import { useGLTF } from '@react-three/drei'
import * as THREE from 'three'
import { CAR } from './geom'

export type RealEntry = { file: string; flip?: boolean; credit?: string }
const BASE = import.meta.env.BASE_URL || './'
let cache: Promise<Record<string, RealEntry>> | null = null
const loadIndex = () => (cache ??= fetch(`${BASE}models/index.json`).then((r) => (r.ok ? (r.json() as Promise<Record<string, RealEntry>>) : ({} as Record<string, RealEntry>))).catch(() => ({} as Record<string, RealEntry>)))

/** The real-model entry registered for this profile id, or null (procedural body is used). */
export function useRealEntry(id: string): RealEntry | null {
  const [e, setE] = useState<RealEntry | null>(null)
  useEffect(() => { let on = true; loadIndex().then((idx) => { if (on) setE(idx[id] ?? null) }); return () => { on = false } }, [id])
  return e
}

const WHEEL = /wheel|tire|tyre|rim|brake|disc|caliper/i

/** A glTF body fitted to the profile's real length, on the ground, wheels removed. */
export function RealShell({ entry }: { entry: RealEntry }) {
  const gltf = useGLTF(`${BASE}models/${entry.file}`)
  const obj = useMemo(() => {
    const root = gltf.scene.clone(true)
    root.traverse((o) => { if (WHEEL.test(o.name)) o.visible = false })
    const box = new THREE.Box3().setFromObject(root, true)
    const size = box.getSize(new THREE.Vector3())
    const alongZ = size.z > size.x
    const len = Math.max(size.x, size.z)
    const k = (CAR.frontX - CAR.rearX) / len
    const holder = new THREE.Group()
    holder.add(root)
    const c = box.getCenter(new THREE.Vector3())
    root.position.set(-c.x, -box.min.y, -c.z)
    const wrap = new THREE.Group()
    wrap.add(holder)
    holder.rotation.y = (alongZ ? Math.PI / 2 : 0) + (entry.flip ? Math.PI : 0)
    wrap.scale.setScalar(k)
    wrap.position.set((CAR.frontX + CAR.rearX) / 2, 0, 0)
    wrap.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.castShadow = true; m.receiveShadow = true } })
    return wrap
  }, [gltf, entry.flip])
  return <primitive object={obj} />
}
