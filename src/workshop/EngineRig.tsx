import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { GEO, cylinders, pinDistance, cyclePhase, type Live } from './dyno'
import type { Engine } from './data'

const UP = new THREE.Vector3(0, 1, 0)
const tmpA = new THREE.Vector3(), tmpB = new THREE.Vector3(), tmpD = new THREE.Vector3()
function placeBetween(m: THREE.Object3D, a: THREE.Vector3, b: THREE.Vector3) {
  tmpD.subVectors(b, a); const len = tmpD.length()
  m.position.copy(a).addScaledVector(tmpD, 0.5)
  m.quaternion.setFromUnitVectors(UP, tmpD.normalize())
  m.scale.set(1, len, 1)
}

const COL = { power: new THREE.Color('#ff7a18'), exhaust: new THREE.Color('#6b5b4b'), intake: new THREE.Color('#3b82f6'), compression: new THREE.Color('#a78bfa') }

/** A real-geometry cutaway engine: bore, stroke, rod length, crank layout and firing order from data. */
export function EngineRig({ engine, live, position = [0, 0, 0] }: { engine: Engine; live: { current: Live }; position?: [number, number, number] }) {
  const g = GEO[engine.id], cyls = useMemo(() => cylinders(engine.id), [engine.id])
  const r = g.stroke.v / 2, rod = g.rod.v, bore = g.bore.v
  const compH = bore * 0.35, deck = r + rod + compH + 0.004
  const mats = useMemo(() => ({
    liner: new THREE.MeshStandardMaterial({ color: '#9fb3c8', transparent: true, opacity: 0.16, metalness: 0.3, roughness: 0.2, depthWrite: false, side: THREE.DoubleSide }),
    piston: new THREE.MeshStandardMaterial({ color: '#d6dde6', metalness: 0.85, roughness: 0.25 }),
    rod: new THREE.MeshStandardMaterial({ color: '#8b95a3', metalness: 0.9, roughness: 0.3 }),
    crank: new THREE.MeshStandardMaterial({ color: '#5b6470', metalness: 0.9, roughness: 0.35 }),
    head: new THREE.MeshStandardMaterial({ color: '#3a4450', metalness: 0.6, roughness: 0.4, transparent: true, opacity: 0.55 }),
    block: new THREE.MeshStandardMaterial({ color: '#7a8796', metalness: 0.5, roughness: 0.5, transparent: true, opacity: 0.1, depthWrite: false }),
    fly: new THREE.MeshStandardMaterial({ color: '#4b5563', metalness: 0.9, roughness: 0.3 }),
    spark: new THREE.MeshBasicMaterial({ color: '#ffffff' }),
    turbo: new THREE.MeshStandardMaterial({ color: '#d97706', metalness: 0.8, roughness: 0.3 }),
    chambers: cyls.map(() => new THREE.MeshStandardMaterial({ color: '#000', emissive: '#000', transparent: true, opacity: 0.85, depthWrite: false })),
    pipes: [-1, 0, 1].map(() => new THREE.MeshStandardMaterial({ color: '#57534e', emissive: '#ff5a1f', emissiveIntensity: 0, metalness: 0.6, roughness: 0.4 })),
  }), [cyls])
  const pistons = useRef<(THREE.Mesh | null)[]>([]), rods = useRef<(THREE.Mesh | null)[]>([]), pins = useRef<(THREE.Mesh | null)[]>([]), chambers = useRef<(THREE.Mesh | null)[]>([]), sparks = useRef<(THREE.Mesh | null)[]>([])
  const crank = useRef<THREE.Group>(null), turbo = useRef<THREE.Group>(null)
  const pipeHeat = useRef([0, 0, 0])
  const xs = cyls.map((c) => c.x), xMin = Math.min(...xs) - g.pitch.v * 0.6, xMax = Math.max(...xs) + g.pitch.v * 0.6
  const axis = (c: (typeof cyls)[number]) => tmpD.set(0, Math.cos(c.beta), Math.sin(c.beta))
  useFrame(() => {
    const th = live.current.theta
    if (crank.current) crank.current.rotation.x = (th * Math.PI) / 180
    cyls.forEach((c, i) => {
      const gamma = c.pinBase + th - (c.beta * 180) / Math.PI
      const d = axis(c).clone()
      const s = pinDistance(gamma, r, rod)
      const a = ((c.pinBase + th) * Math.PI) / 180
      tmpA.set(c.x, r * Math.cos(a), r * Math.sin(a)) // crank pin
      tmpB.set(c.x, 0, 0).addScaledVector(d, s) // piston pin
      const rm = rods.current[i]; if (rm) placeBetween(rm, tmpA, tmpB)
      const pm = pins.current[i]; if (pm) pm.position.copy(tmpA)
      const pi = pistons.current[i]
      if (pi) { pi.position.set(c.x, 0, 0).addScaledVector(d, s + compH * 0.5); pi.quaternion.setFromUnitVectors(UP, d) }
      // gas in the chamber between piston crown and deck
      const ch = chambers.current[i]
      const crown = s + compH, gap = Math.max(0.002, deck - crown)
      if (ch) { ch.position.set(c.x, 0, 0).addScaledVector(d, crown + gap / 2); ch.quaternion.setFromUnitVectors(UP, d); ch.scale.set(1, gap / 0.01, 1) }
      const ph = cyclePhase(th, c.fireAt), m = mats.chambers[i]
      if (ph < 180) { const k = Math.max(0, 1 - ph / 120); m.color.copy(COL.power); m.emissive.copy(COL.power); m.emissiveIntensity = 0.4 + 2.6 * k; m.opacity = 0.35 + 0.55 * k }
      else if (ph < 360) { m.color.copy(COL.exhaust); m.emissive.copy(COL.exhaust); m.emissiveIntensity = 0.25; m.opacity = 0.5 }
      else if (ph < 540) { m.color.copy(COL.intake); m.emissive.copy(COL.intake); m.emissiveIntensity = 0.35; m.opacity = 0.35 }
      else { const k = (ph - 540) / 180; m.color.copy(COL.compression); m.emissive.copy(COL.compression); m.emissiveIntensity = 0.2 + 0.6 * k; m.opacity = 0.3 + 0.4 * k }
      const sp = sparks.current[i]; if (sp) { sp.visible = ph > 708 || ph < 4; sp.position.set(c.x, 0, 0).addScaledVector(d, deck - 0.004) }
      if (ph >= 180 && ph < 200) pipeHeat.current[c.bank + 1] = 1
    })
    pipeHeat.current = pipeHeat.current.map((h) => h * 0.9)
    mats.pipes.forEach((m, k) => { m.emissiveIntensity = 0.05 + 0.9 * pipeHeat.current[k] })
    if (turbo.current) turbo.current.rotation.x += 0.02 + live.current.boost * 0.9
  })
  const banks = [...new Set(cyls.map((c) => c.bank))]
  return (
    <group position={position}>
      {/* crankshaft: main journal + one pin/web per cylinder pair */}
      <group ref={crank}>
        <mesh rotation={[0, 0, Math.PI / 2]} material={mats.crank}><cylinderGeometry args={[r * 0.45, r * 0.45, xMax - xMin, 16]} /></mesh>
        <mesh position={[xMax + 0.01, 0, 0]} rotation={[0, 0, Math.PI / 2]} material={mats.fly}><cylinderGeometry args={[r * 2.4, r * 2.4, 0.015, 40]} /></mesh>
      </group>
      {cyls.map((c, i) => {
        const d = new THREE.Vector3(0, Math.cos(c.beta), Math.sin(c.beta))
        const linerC = new THREE.Vector3(c.x, 0, 0).addScaledVector(d, (deck + rod - r) / 2)
        const headC = new THREE.Vector3(c.x, 0, 0).addScaledVector(d, deck + bore * 0.25)
        const q = new THREE.Quaternion().setFromUnitVectors(UP, d)
        return (
          <group key={c.n}>
            <mesh position={linerC} quaternion={q} material={mats.liner}><cylinderGeometry args={[bore / 2 + 0.002, bore / 2 + 0.002, deck - (rod - r), 24, 1, true]} /></mesh>
            <mesh position={headC} quaternion={q} material={mats.head}><boxGeometry args={[g.pitch.v * 0.98, bore * 0.5, bore * 1.25]} /></mesh>
            <mesh ref={(el) => { pistons.current[i] = el }} material={mats.piston}><cylinderGeometry args={[bore / 2 - 0.001, bore / 2 - 0.001, compH, 24]} /></mesh>
            <mesh ref={(el) => { rods.current[i] = el }} material={mats.rod}><cylinderGeometry args={[bore * 0.07, bore * 0.09, 1, 10]} /></mesh>
            <mesh ref={(el) => { pins.current[i] = el }} rotation={[0, 0, Math.PI / 2]} material={mats.crank}><cylinderGeometry args={[r * 0.35, r * 0.35, g.pitch.v * 0.5, 12]} /></mesh>
            <mesh ref={(el) => { chambers.current[i] = el }} material={mats.chambers[i]}><cylinderGeometry args={[bore / 2 - 0.002, bore / 2 - 0.002, 0.01, 24]} /></mesh>
            <mesh ref={(el) => { sparks.current[i] = el }} material={mats.spark}><sphereGeometry args={[bore * 0.09, 10, 8]} /></mesh>
          </group>
        )
      })}
      {/* exhaust manifold per bank glows on each exhaust pulse */}
      {banks.map((bk) => {
        const ang = bk === 0 ? 0 : bk * Math.PI / 4
        const out = new THREE.Vector3(0, Math.cos(ang), Math.sin(ang)).multiplyScalar(deck + bore * 0.2)
        const side = new THREE.Vector3(0, -Math.sin(ang), Math.cos(ang)).multiplyScalar(bk === 0 ? bore * 0.9 : bk * bore * 0.95)
        return <mesh key={bk} position={[(xMin + xMax) / 2, out.y + side.y, out.z + side.z]} rotation={[0, 0, Math.PI / 2]} material={mats.pipes[bk + 1]}><cylinderGeometry args={[bore * 0.14, bore * 0.14, xMax - xMin, 14]} /></mesh>
      })}
      {GEO[engine.id].turbo && (
        <group ref={turbo} position={[xMin - 0.06, deck * 0.7, bore * 1.1]}>
          {Array.from({ length: 8 }, (_, k) => <mesh key={k} rotation={[(k * Math.PI) / 4, 0, 0]} material={mats.turbo}><boxGeometry args={[0.02, 0.07, 0.008]} /></mesh>)}
        </group>
      )}
      <mesh position={[(xMin + xMax) / 2, -r * 1.6, 0]} material={mats.block}><boxGeometry args={[xMax - xMin, r * 2.2, banks.length > 1 ? bore * 2.6 : bore * 1.4]} /></mesh>
    </group>
  )
}
