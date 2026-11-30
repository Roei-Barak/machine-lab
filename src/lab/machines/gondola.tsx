/**
 * Detachable monocable gondola lift: Doppelmayr D-Line 10-MGD and Leitner GD10 (Diamond cabin).
 * Schematic scene (cabins and station are not to scale vs. real spacing). The slow-down/accelerate
 * kinematics are real: every cabin follows the same speed-versus-position profile, so gaps shrink in the station.
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { LPart, mat, Html } from '../kit'
import { useLab, stepIndex } from '../store'
import { pub, est } from '../../machines/types'
import type { MachineDef, LabStep, SpecRow } from '../types'

const DOP = 'doppelmayr-dline', DOPN = 'doppelmayr-dline-newsroom', DOP13 = 'doppelmayr-gondola-2013', LEI = 'leitner-gondola', LVEH = 'leitner-vehicles', LPOMA = 'leitner-poma-gondola', VEC = 'vectree-grip', PAT1 = 'us5226368', PAT2 = 'us4441430', PAT3 = 'us7806055', PAT4 = 'us4785738'
const L = (he: string, en: string) => ({ he, en })

/* ---------- geometry of the loop (plan view, metres) ---------- */
const R = 3.5, LS = 60, HR = 3.4, N = 4, DA = 4
const LTOT = 2 * LS + 2 * Math.PI * R
const S0 = LTOT / N
const U_MID_R = LS + (Math.PI * R) / 2
const U_MID_L = 2 * LS + Math.PI * R + (Math.PI * R) / 2
const HALF = (Math.PI * R) / 2
const VC = 0.5 // creep speed in station (secondary source, estimated)

function pathAt(u0: number): { x: number; z: number; hx: number; hz: number } {
  let u = ((u0 % LTOT) + LTOT) % LTOT
  const arc = Math.PI * R
  if (u < LS) return { x: u, z: R, hx: 1, hz: 0 }
  u -= LS
  if (u < arc) { const a = u / R; return { x: LS + R * Math.sin(a), z: R * Math.cos(a), hx: Math.cos(a), hz: -Math.sin(a) } }
  u -= arc
  if (u < LS) return { x: LS - u, z: -R, hx: -1, hz: 0 }
  u -= LS
  const a = u / R
  return { x: -R * Math.sin(a), z: -R * Math.cos(a), hx: -Math.cos(a), hz: Math.sin(a) }
}
const wrap = (d: number) => ((((d + LTOT / 2) % LTOT) + LTOT) % LTOT) - LTOT / 2
function stationDist(u: number): number { return Math.min(Math.abs(wrap(u - U_MID_L)), Math.abs(wrap(u - U_MID_R))) }
const speedProfile = (u: number, vL: number) => {
  const vc = Math.min(VC, vL)
  const w = Math.max(0, Math.min(1, (stationDist(u) - HALF) / DA))
  return vc + (vL - vc) * w
}

/* ---------- state ---------- */
const VMAX: Record<string, number> = { doppelmayr: 7, leitner: 6 }
const S = { u: Array.from({ length: N }, (_, i) => i * S0), fac: 1, tripped: false, vL: 5, nStation: 0, openAmt: Array<number>(N).fill(0), rope: 0 }
const wi = () => useLab.getState().whatIf
const variantId = () => useLab.getState().variant || 'doppelmayr'

function stepSim(dt: number) {
  const s = useLab.getState()
  const dts = dt * (s.playing ? s.speed : 0)
  const vReq = Math.min(s.params.speed ?? 5, VMAX[variantId()] ?? 6)
  if (wi() === 'stop') S.fac = Math.max(0, S.fac - dts * 1.2)
  else if (wi() === 'gripfail') { if (S.tripped) S.fac = Math.max(0, S.fac - dts * 1.5) }
  else { S.tripped = false; S.fac = Math.min(1, S.fac + dts * 0.8) }
  S.vL = vReq * S.fac
  if (dts <= 0) return
  const sub = 3
  for (let k = 0; k < sub; k++) for (let i = 0; i < N; i++) S.u[i] = (S.u[i] + speedProfile(S.u[i], S.vL) * (dts / sub)) % LTOT
  S.rope = (S.rope + S.vL * dts) % LTOT
  // grip failure on cabin 2 at the exit of the left station: the sensing switch trips the line
  if (wi() === 'gripfail' && !S.tripped) {
    const d = wrap(S.u[2] - U_MID_L)
    if (d > HALF + DA * 0.9 && d < HALF + DA) S.tripped = true
  }
  S.nStation = S.u.filter((u) => stationDist(u) < HALF + DA).length
}

const STEPS: LabStep[] = [
  { id: 'grip', at: 0, name: L('מלחצת סגורה על החבל', 'Grip clamped on the rope'), focus: ['grip', 'rope'],
    basic: L('בקו הקבינה מחוברת לחבל במלחצת קפיצים חזקה. החבל נע ברציפות, והקבינה נעה איתו באותה מהירות.', 'On the line the cabin is held on the rope by a strong spring-loaded grip. The rope moves continuously and the cabin moves with it at the same speed.'),
    eng: L('כוח האחיזה מגיע מקפיצים, לא ממנוע ולא מלחץ הידראולי, ולכן המלחצת נשארת סגורה גם בהפסקת חשמל. המלחצת מתוכננת לקוטר חבל של 30 עד 64 מ״מ, והצורה שלה שומרת על כוח אחיזה כמעט קבוע גם בחיבור (שחבור) של החבל.', 'The clamp force comes from springs, not a motor or hydraulics, so the grip stays shut even in a power cut. Grips are designed for rope diameters of 30 to 64 mm, and the geometry keeps grip force nearly constant even at a rope splice.') },
  { id: 'detach', at: 0.14, name: L('ניתוק בכניסה לתחנה', 'Detaching at the station'), focus: ['camrail', 'grip', 'rail'],
    basic: L('בכניסה לתחנה ידית של המלחצת פוגשת מסילה מוטה, פותחת את הלסתות, והקבינה משתחררת מהחבל ועולה על מסילת העברה.', 'At the station entry a lever on the grip meets an inclined rail that pushes the jaws open. The cabin lets go of the rope and rolls onto a transfer rail.'),
    eng: L('המלחצת עצמה נשארת על הקבינה. המסלול הפותח (מסילת בקרה) מתגבר על כוח הקפיצים, ואחרי הפתיחה הקבינה נישאת על גלגלי ריצה במסילת ההעברה. החבל ממשיך לנוע סביב גלגל הקצה במהירות הקו.', 'The grip stays on the cabin. The control rail overcomes the spring force, and once open the cabin rides on running rollers along the transfer rail. The rope continues around the bullwheel at line speed.') },
  { id: 'slow', at: 0.28, name: L('האטה במסוע צמיגים', 'Slowing on tyre conveyor'), focus: ['tyres', 'rail'],
    basic: L('שורה של גלגלי גומי נוגעת בלוחית של הקבינה ומאטה אותה בהדרגה ממהירות הקו להליכה איטית.', 'A row of rubber wheels rubs on a plate on the cabin and slows it smoothly from line speed to a crawl.'),
    eng: L('כל הקבינות עוברות את אותו פרופיל מהירות, ולכן המרווח ביניהן בתחנה קטן ביחס ישר לירידה במהירות. אם יחס המהירויות הוא כ-12 (6 מול 0.5 מ/ש), מרווח של 60 מטר בקו הופך לחמישה מטרים בתחנה. ערכי ההאטה כאן הם להמחשה.', 'Every cabin follows the same speed profile, so the gap between cabins in the station shrinks in proportion to speed. At a speed ratio of about 12 (6 versus 0.5 m/s), a 60 m gap on the line becomes about 5 m in the station. Deceleration values here are illustrative.') },
  { id: 'board', at: 0.42, name: L('עלייה וירידה בהליכה', 'Boarding at walking pace'), focus: ['cabin', 'rail'],
    basic: L('הקבינה נעה לאט מאוד לאורך הרציף. נוסעים יורדים ועולים בלי שהקו צריך לעצור.', 'The cabin creeps along the platform. People step off and on without the line stopping.'),
    eng: L('זו הסיבה שהטכנולוגיה קיימת: הקו מהיר (עד 6 עד 7 מ/ש) והעלייה נוחה. מהירות הזחילה בתחנה (כ-0.5 מ/ש) מבוססת על מקור משני, ולכן סומנה כהערכה.', 'This is the point of the technology: a fast line (up to 6 to 7 m/s) with comfortable boarding. The station creep speed (about 0.5 m/s) comes from a secondary source, hence marked as an estimate.') },
  { id: 'accel', at: 0.56, name: L('האצה חזרה למהירות החבל', 'Accelerating back to rope speed'), focus: ['tyres', 'rail'],
    basic: L('מסוע צמיגים שני מאיץ את הקבינה עד שמהירותה שווה לזו של החבל.', 'A second tyre conveyor speeds the cabin up until it matches the rope.'),
    eng: L('ההצמדה מחדש אפשרית רק כשמהירות הקבינה כמעט שווה למהירות החבל, אחרת המלחצת הייתה מתחככת ונפגעת.', 'Re-coupling only works when cabin speed nearly equals rope speed; otherwise the jaws would scrape and wear.') },
  { id: 'couple', at: 0.7, name: L('הצמדה ובדיקת בטיחות', 'Re-coupling and safety check'), focus: ['camrail', 'grip', 'sensor'],
    basic: L('המלחצת נסגרת על החבל. חיישן בודק שהיא באמת נסגרה לפני שהקבינה יוצאת מהתחנה.', 'The grip closes on the rope. A sensor checks it really closed before the cabin leaves the station.'),
    eng: L('מתג חישה סמוך למסלול בודק את מצב הלסתות בסוף קטע ההצמדה, ועוצר את המתקן אם המלחצת לא סגורה. אם לא היה בודק, קבינה עם מלחצת פתוחה הייתה נופלת בקצה מסילת ההעברה.', 'A sensing switch next to the rail checks jaw position at the end of the coupling section and stops the installation if the grip is not closed. Without it, a cabin with an open grip would drop at the end of the transfer rail.') },
  { id: 'line', at: 0.84, name: L('בקו: עמודים וגלגלות', 'On the line: towers and sheaves'), focus: ['tower', 'rope', 'cabin'],
    basic: L('הקבינות עוברות עם החבל על עמודי תמיכה. החבל נשען על שורות גלגלות, והקבינה עוברת מתחתן.', 'The cabins ride with the rope past support towers. The rope rests on rows of sheaves and the cabin passes beneath.'),
    eng: L('באחד העמודים החבל נשען על מערך גלגלות. ל-D-Line של Doppelmayr יש מערך כזה עם הפחתת רעידות ורעש, לחבל בקוטר עד 64 מ״מ. כל מלחצת של Leitner מכילה בנוסף בולם אורך שמרסן נדנודים במעבר עמודים.', 'At a tower the rope rests on a sheave assembly. Doppelmayr’s D-Line uses vibration- and noise-reduced assemblies for ropes up to 64 mm. Each Leitner grip also includes a longitudinal damper that calms oscillations when crossing towers.') },
]

function Gondola() {
  const vid = variantId()
  const cabRefs = useRef<(THREE.Group | null)[]>([]), gripRefs = useRef<(THREE.Group | null)[]>([]), jawL = useRef<(THREE.Mesh | null)[]>([]), jawR = useRef<(THREE.Mesh | null)[]>([])
  const tyreRefs = useRef<(THREE.Mesh | null)[]>([]), wheelL = useRef<THREE.Group>(null), wheelR = useRef<THREE.Group>(null), sensor = useRef<THREE.Mesh>(null), markers = useRef<(THREE.Mesh | null)[]>([])
  const bodyCol = vid === 'doppelmayr' ? '#c5ccd6' : '#d7e3ee'
  const m = useMemo(() => ({
    cabin: mat.paint(bodyCol), glass: mat.glass('#9fc7e6', 0.4), dark: mat.dark(), metal: mat.metal('#aab4c2', 0.4, 0.7), rubber: mat.rubber(),
    rope: new THREE.MeshStandardMaterial({ color: '#7d6a56', roughness: 0.8 }), rail: mat.metal('#6b7686', 0.5, 0.6), wheel: mat.paint('#2f3a4a'),
    sensorOk: new THREE.MeshStandardMaterial({ color: '#22c55e', emissive: '#22c55e', emissiveIntensity: 0.6 }), grip: mat.paint('#f59e0b'), build: mat.glass('#8fa3b8', 0.1), drive: mat.paint('#3b82f6'),
    mark: new THREE.MeshStandardMaterial({ color: '#fb923c', emissive: '#fb923c', emissiveIntensity: 0.7 }),
  }), [bodyCol])
  const ropeGeo = useMemo(() => {
    const pts = Array.from({ length: 160 }, (_, i) => { const p = pathAt((i / 160) * LTOT); return new THREE.Vector3(p.x, HR, p.z) })
    return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true, 'centripetal'), 320, 0.05, 6, true)
  }, [])
  const railGeo = useMemo(() => {
    // transfer rail follows the loop through both stations only (semicircle plus approach)
    const mk = (uMid: number) => {
      const pts: THREE.Vector3[] = []
      for (let k = -20; k <= 20; k++) { const p = pathAt(uMid + (k / 20) * (HALF + DA)); pts.push(new THREE.Vector3(p.x, HR + 0.28, p.z)) }
      return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 80, 0.07, 6, false)
    }
    return [mk(U_MID_L), mk(U_MID_R)]
  }, [])
  const tyreSpots = useMemo(() => {
    const out: { x: number; z: number; ang: number; u: number }[] = []
    for (const mid of [U_MID_L, U_MID_R]) for (let d = -(HALF + DA); d <= HALF + DA; d += 1.1) {
      const u = mid + d, p = pathAt(u)
      const nx = -p.hz, nz = p.hx // inner side: toward loop centre
      const side = Math.abs(wrap(u - mid)) > HALF ? 0.45 : 0.45
      const cx = LS / 2, cz = 0
      const flip = (cx - p.x) * nx + (cz - p.z) * nz > 0 ? 1 : -1
      out.push({ x: p.x + nx * side * flip, z: p.z + nz * side * flip, ang: 0, u })
    }
    return out
  }, [])
  useFrame((_, dt) => {
    stepSim(dt)
    const s = useLab.getState()
    const k = (s.playing ? s.speed : 0) * dt
    S.u.forEach((u, i) => {
      const p = pathAt(u)
      const g = cabRefs.current[i], gr = gripRefs.current[i]
      if (g) { g.position.set(p.x, HR, p.z); g.rotation.y = Math.atan2(p.hx, p.hz) }
      if (gr) { gr.position.set(p.x, HR, p.z); gr.rotation.y = Math.atan2(p.hx, p.hz) }
      const detached = stationDist(u) <= HALF + DA
      const failing = wi() === 'gripfail' && i === 2 && stationDist(u) <= HALF + DA * 1.0 && wrap(u - U_MID_L) > 0
      const target = detached || failing ? 1 : 0
      S.openAmt[i] += (target - S.openAmt[i]) * Math.min(1, dt * 8)
      const a = S.openAmt[i] * 0.45
      const jl = jawL.current[i], jr = jawR.current[i]
      if (jl) jl.rotation.z = a
      if (jr) jr.rotation.z = -a
    })
    if (wheelL.current) wheelL.current.rotation.y -= (S.vL / R) * k
    if (wheelR.current) wheelR.current.rotation.y -= (S.vL / R) * k
    tyreRefs.current.forEach((t, i) => { if (t) t.rotation.y -= (speedProfile(tyreSpots[i].u, S.vL) / 0.18) * k })
    markers.current.forEach((mk, i) => { if (mk) { const p = pathAt(S.rope + (i * LTOT) / 14); mk.position.set(p.x, HR + 0.07, p.z) } })
    if (sensor.current) (sensor.current.material as THREE.MeshStandardMaterial).color.set(S.tripped ? '#ef4444' : '#22c55e')
    if (sensor.current) (sensor.current.material as THREE.MeshStandardMaterial).emissive.set(S.tripped ? '#ef4444' : '#22c55e')
  })
  const sensorP = pathAt(U_MID_L + HALF + DA * 0.95)
  const towerU = LS * 0.55
  return (
    <group>
      <LPart id="rope" explode={[0, 1.2, 0]}>
        <mesh geometry={ropeGeo} material={m.rope} />
        {Array.from({ length: 14 }, (_, i) => <mesh key={i} ref={(el) => { markers.current[i] = el }} material={m.mark}><sphereGeometry args={[0.1, 8, 6]} /></mesh>)}
      </LPart>
      <LPart id="bullwheel" explode={[0, -0.6, 0]}>
        <group ref={wheelL} position={[0, HR - 0.2, 0]}>
          <mesh material={m.wheel}><cylinderGeometry args={[R - 0.05, R - 0.05, 0.25, 48]} /></mesh>
          <mesh rotation={[Math.PI / 2, 0, 0]} material={m.metal}><torusGeometry args={[R, 0.07, 8, 64]} /></mesh>
          {[0, 1, 2, 3, 4, 5].map((k) => <mesh key={k} rotation={[0, (k / 6) * Math.PI, 0]} material={m.metal} position={[0, 0.15, 0]}><boxGeometry args={[(R - 0.2) * 2, 0.06, 0.12]} /></mesh>)}
        </group>
        <group ref={wheelR} position={[LS, HR - 0.2, 0]}>
          <mesh material={m.wheel}><cylinderGeometry args={[R - 0.05, R - 0.05, 0.25, 48]} /></mesh>
          <mesh rotation={[Math.PI / 2, 0, 0]} material={m.metal}><torusGeometry args={[R, 0.07, 8, 64]} /></mesh>
          {[0, 1, 2, 3, 4, 5].map((k) => <mesh key={k} rotation={[0, (k / 6) * Math.PI, 0]} material={m.metal} position={[0, 0.15, 0]}><boxGeometry args={[(R - 0.2) * 2, 0.06, 0.12]} /></mesh>)}
        </group>
        <mesh position={[0, 0.9, 0]} material={m.metal}><cylinderGeometry args={[0.18, 0.18, HR - 1.0, 12]} /></mesh>
      </LPart>
      <LPart id="drive" explode={[-1.2, 0, 0]}>
        <mesh position={[-R - 1.3, 0.6, 0]} material={m.drive}><boxGeometry args={[1.2, 1.0, 1.2]} /></mesh>
        <mesh position={[-R - 0.5, 0.7, 0]} rotation={[0, 0, Math.PI / 2]} material={m.metal}><cylinderGeometry args={[0.18, 0.18, 1.0, 12]} /></mesh>
      </LPart>
      <LPart id="rail" explode={[0, 0.8, 0]}>
        {railGeo.map((g, i) => <mesh key={i} geometry={g} material={m.rail} />)}
      </LPart>
      <LPart id="camrail" explode={[0, 1.6, 0]}>
        {[pathAt(U_MID_L - HALF - DA), pathAt(U_MID_L + HALF + DA), pathAt(U_MID_R - HALF - DA), pathAt(U_MID_R + HALF + DA)].map((p, i) => (
          <mesh key={i} position={[p.x, HR + 0.5, p.z]} rotation={[0, Math.atan2(p.hx, p.hz), 0.3]} material={m.mark}><boxGeometry args={[0.15, 0.18, 1.4]} /></mesh>
        ))}
      </LPart>
      <LPart id="tyres" explode={[0, -0.5, 0]}>
        {tyreSpots.map((t, i) => <mesh key={i} ref={(el) => { tyreRefs.current[i] = el }} position={[t.x, HR - 0.1, t.z]} material={m.rubber}><cylinderGeometry args={[0.18, 0.18, 0.14, 14]} /></mesh>)}
      </LPart>
      <LPart id="sensor" explode={[0, 1.2, 0]}>
        <mesh ref={sensor} position={[sensorP.x - sensorP.hz * 0.0 - 0.9, HR + 0.5, sensorP.z + 0.0]} material={m.sensorOk}><boxGeometry args={[0.3, 0.3, 0.3]} /></mesh>
      </LPart>
      <LPart id="tower" explode={[0, 1.4, 0]}>
        {[R, -R].map((z) => (
          <group key={z} position={[towerU, 0, z]}>
            <mesh position={[0, (HR - 0.4) / 2, 0]} material={m.metal}><boxGeometry args={[0.35, HR - 0.4, 0.35]} /></mesh>
            {[-0.5, 0, 0.5].map((dx) => <mesh key={dx} position={[dx, HR - 0.12, 0]} rotation={[Math.PI / 2, 0, 0]} material={m.wheel}><cylinderGeometry args={[0.16, 0.16, 0.14, 12]} /></mesh>)}
          </group>
        ))}
      </LPart>
      <LPart id="cabin" explode={[0, -1.2, 0]}>
        {Array.from({ length: N }, (_, i) => (
          <group key={i} ref={(el) => { cabRefs.current[i] = el }}>
            <mesh position={[0, -0.55, 0]} material={m.metal}><boxGeometry args={[0.06, 1.0, 0.06]} /></mesh>
            <mesh position={[0, -1.55, 0]} material={m.cabin}><boxGeometry args={[0.7, 0.14, 0.75]} /></mesh>
            <mesh position={[0, -1.18, 0]} material={m.glass}><boxGeometry args={[0.66, 0.6, 0.72]} /></mesh>
            <mesh position={[0, -0.82, 0]} material={m.cabin}><boxGeometry args={[0.7, 0.12, 0.75]} /></mesh>
          </group>
        ))}
      </LPart>
      <LPart id="grip" explode={[0, 2.0, 0]}>
        {Array.from({ length: N }, (_, i) => (
          <group key={i} ref={(el) => { gripRefs.current[i] = el }}>
            <mesh position={[0, 0.2, 0]} material={m.grip}><boxGeometry args={[0.34, 0.2, 0.4]} /></mesh>
            <mesh ref={(el) => { jawL.current[i] = el }} position={[-0.09, 0.02, 0]} material={m.grip}><boxGeometry args={[0.1, 0.22, 0.34]} /></mesh>
            <mesh ref={(el) => { jawR.current[i] = el }} position={[0.09, 0.02, 0]} material={m.grip}><boxGeometry args={[0.1, 0.22, 0.34]} /></mesh>
          </group>
        ))}
      </LPart>
      <Html position={[0, 0.2, R + 1.4]} center><div className="whitespace-nowrap rounded bg-ink-900/80 px-1.5 py-0.5 text-[10.5px] text-slate-400">{document.documentElement.lang === 'en' ? 'station (not to scale)' : 'תחנה (לא בקנה מידה)'}</div></Html>
    </group>
  )
}

function GondolaHud() {
  const [, tick] = useState(0)
  useEffect(() => { const id = setInterval(() => tick((x) => x + 1), 250); return () => clearInterval(id) }, [])
  const en = document.documentElement.lang === 'en'
  const v = S.vL
  return (
    <div dir="ltr" className="inline-flex flex-wrap gap-3 rounded-lg border border-ink-700 bg-ink-900/85 px-2.5 py-1.5 font-mono text-[11px] text-sky-200">
      <span>{en ? 'line' : 'קו'} {v.toFixed(1)} m/s</span>
      <span>{en ? 'station' : 'תחנה'} {Math.min(VC, v).toFixed(2)} m/s</span>
      <span>{en ? 'in stations' : 'בתחנות'} {S.nStation}/{N}</span>
      <span className={S.tripped ? 'text-red-400' : wi() === 'stop' ? 'text-orange-300' : 'text-emerald-300'}>{S.tripped ? (en ? 'SAFETY STOP' : 'עצירת בטיחות') : wi() === 'stop' ? (en ? 'STOPPED' : 'עצור') : (en ? 'RUNNING' : 'פעיל')}</span>
    </div>
  )
}

const ROWS = (rows: SpecRow[]) => rows
void stepIndex

export const GONDOLA: MachineDef = {
  id: 'gondola',
  category: 'transport',
  icon: 'cable',
  name: L('רכבל גונדולה מתנתק', 'Detachable gondola lift'),
  tagline: L('Doppelmayr D-Line 10-MGD מול Leitner GD10: איך קבינה עוזבת את החבל ומאטה בתחנה', 'Doppelmayr D-Line 10-MGD vs Leitner GD10: how a cabin lets go of the rope and slows in the station'),
  systems: [
    { id: 'line', name: L('חבל וקו', 'Rope and line'), color: '#a78b6d' },
    { id: 'station', name: L('תחנה', 'Station'), color: '#38bdf8' },
    { id: 'carrier', name: L('נשא (מלחצת וקבינה)', 'Carrier (grip and cabin)'), color: '#f59e0b' },
  ],
  parts: [
    { id: 'rope', system: 'line', name: L('חבל נושא-מושך', 'Haul rope'), basic: L('חבל פלדה אחד בלולאה סגורה שגם נושא את הקבינות וגם מושך אותן.', 'One steel rope in a closed loop that both carries and pulls the cabins.') },
    { id: 'tower', system: 'line', name: L('עמוד וגלגלות', 'Tower and sheaves'), basic: L('עמוד תמיכה עם גלגלות שהחבל נשען עליהן.', 'A support tower with sheaves the rope rests on.') },
    { id: 'bullwheel', system: 'station', name: L('גלגל קצה', 'Bullwheel'), basic: L('גלגל אופקי גדול בתחנה שסביבו החבל מסתובב.', 'A big horizontal wheel in the station the rope loops around.') },
    { id: 'drive', system: 'station', name: L('מנוע הנעה', 'Drive'), basic: L('מניע את גלגל הקצה ואיתו את החבל כולו.', 'Turns the bullwheel and thereby the whole rope.') },
    { id: 'rail', system: 'station', name: L('מסילת העברה', 'Transfer rail'), basic: L('מסילה בתחנה שהקבינה המנותקת מתגלגלת עליה.', 'The station rail the detached cabin rolls along.') },
    { id: 'camrail', system: 'station', name: L('מסילת בקרה', 'Control rail'), basic: L('הרמפה שפותחת את המלחצת בכניסה וסוגרת אותה ביציאה.', 'The ramp that opens the grip on entry and closes it on exit.') },
    { id: 'tyres', system: 'station', name: L('מסוע צמיגים', 'Tyre conveyor'), basic: L('גלגלי גומי שמאטים ומאיצים את הקבינה בתחנה.', 'Rubber wheels that slow and speed up the cabin in the station.') },
    { id: 'sensor', system: 'station', name: L('חיישן סגירה', 'Closure sensor'), basic: L('בודק שהמלחצת נסגרה לפני היציאה מהתחנה.', 'Checks the grip closed before the exit.') },
    { id: 'grip', system: 'carrier', name: L('מלחצת מתנתקת', 'Detachable grip'), basic: L('לסתות עם קפיצים שאוחזות בחבל וניתנות לפתיחה בתחנה.', 'Spring-loaded jaws that grip the rope and can be opened in the station.') },
    { id: 'cabin', system: 'carrier', name: L('קבינה', 'Cabin'), basic: L('התא שבו נוסעים, תלוי מהמלחצת.', 'The passenger compartment hanging from the grip.') },
  ],
  steps: STEPS,
  cycleSeconds: 42,
  whatIfs: [
    { id: 'gripfail', name: L('מלחצת לא נסגרת', 'Grip fails to close'), focus: ['grip', 'sensor'],
      basic: L('אחת הקבינות יוצאת מהתחנה עם מלחצת פתוחה. החיישן מזהה את זה והקו נעצר.', 'One cabin heads out with an open grip. The sensor catches it and the line stops.'),
      eng: L('מתג חישה בסוף קטע ההצמדה עוצר את המתקן כשהלסתות לא סגורות. בלי הבדיקה, הקבינה הייתה נופלת בקצה מסילת ההעברה.', 'A sensing switch at the end of the coupling section stops the installation when jaws are open. Without the check the cabin would fall at the end of the transfer rail.') },
    { id: 'stop', name: L('עצירת חירום', 'Emergency stop'), focus: ['drive', 'rope', 'grip'],
      basic: L('הקו נעצר והקבינות נשארות תלויות על החבל.', 'The line stops and the cabins stay hanging on the rope.'),
      eng: L('המלחצות נשארות סגורות כי הן נשענות על קפיצים ולא על חשמל. כל קבינה ממשיכה לתלות מהחבל ללא תלות במצב ההנעה.', 'Grips stay shut because they rely on springs, not electricity, so each cabin simply stays on the rope whatever the drive is doing.') },
  ],
  variants: [
    { id: 'doppelmayr', name: L('Doppelmayr D-Line 10-MGD', 'Doppelmayr D-Line 10-MGD'), real: true, specs: [
      { title: L('נתונים', 'Data'), rows: ROWS([
        { label: L('מהירות קו מרבית', 'Max line speed'), f: pub('7', DOPN), unit: 'm/s' },
        { label: L('קוטר חבל', 'Rope diameter'), f: pub('up to 64', DOPN), unit: 'mm' },
        { label: L('רוחב קו (בין חבלים)', 'Gauge'), f: pub('6.4', DOPN, L('10-MGD', '10-MGD')), unit: 'm' },
        { label: L('שיפוע 100% עם נשא', 'Gradient 100% with carrier'), f: pub('1,800', DOPN), unit: 'kg' },
        { label: L('רוחב מושב', 'Seat width'), f: pub('460', DOP), unit: 'mm' },
        { label: L('אורך קבינה', 'Cabin length'), f: pub('2,656', DOP), unit: 'mm' },
        { label: L('גובה קבינה', 'Cabin height'), f: pub('2.22', DOP), unit: 'm' },
        { label: L('קיבולת הובלה', 'Capacity'), f: pub('up to 3,600', DOP13, L('מוצהר לפי גודל הקבינה, מחוברת Doppelmayr כללית (2013)', 'Stated by cabin size, general Doppelmayr brochure (2013)')), unit: 'PPH' },
      ]) },
      { title: L('הערכות', 'Estimates'), rows: ROWS([
        { label: L('מהירות זחילה בתחנה', 'Station creep speed'), f: est('~0.5 m/s', L('ממקור משני, לא מיצרן', 'Secondary source, not the manufacturer')) },
      ]) },
    ] },
    { id: 'leitner', name: L('Leitner GD10 (Diamond)', 'Leitner GD10 (Diamond)'), real: true, specs: [
      { title: L('נתונים', 'Data'), rows: ROWS([
        { label: L('מהירות קו מרבית', 'Max line speed'), f: pub('6', LEI), unit: 'm/s' },
        { label: L('קבינה', 'Cabin'), f: pub('up to 10', LEI), unit: L('נוסעים', 'passengers') as unknown as string },
        { label: L('קיבולת הובלה', 'Capacity'), f: pub('up to 4,500', LEI), unit: 'PPH' },
        { label: L('קוטר חבל (מלחצת LPA)', 'Rope diameter (LPA grip)'), f: pub('30–64', LVEH), unit: 'mm' },
        { label: L('דוגמה: Piz Seteur I+II', 'Example: Piz Seteur I+II'), f: pub('3,600 PPH at 6.0 m/s', LVEH) },
      ]) },
      { title: L('הערכות', 'Estimates'), rows: ROWS([
        { label: L('מהירות זחילה בתחנה', 'Station creep speed'), f: est('~0.5 m/s', L('ממקור משני, לא מיצרן', 'Secondary source, not the manufacturer')) },
      ]) },
    ] },
  ],
  sources: [
    { id: DOPN, title: 'Doppelmayr — D-Line at a glance (7 m/s, 64 mm, 6.4 m gauge, 1,800 kg)', url: 'https://newsroom.doppelmayr.com/download/file/4851', accessed: '2026-11-30' },
    { id: DOP, title: 'Doppelmayr — D-Line (cabin dimensions, grip)', url: 'https://doppelmayr.com/pt/produtos/d-line', accessed: '2026-11-30' },
    { id: DOP13, title: 'Doppelmayr — Detachable gondola lifts brochure (up to 6 m/s, up to 3,600 PPH)', url: 'https://www.doppelmayr.com/uploads/tx_vcs/Gondelbahnen2013_ENG-Doppelmayr_01.pdf', accessed: '2026-11-30' },
    { id: LEI, title: 'LEITNER — Detachable gondola lifts (6 m/s, 4,500 p/h, 10 per cabin)', url: 'https://www.leitner.com/en/products/ropeway-systems/detail/detachable-gondola-lifts/', accessed: '2026-11-30' },
    { id: LVEH, title: 'LEITNER — The Vehicles (LPA grip 30–64 mm; reference projects)', url: 'https://leitner.com/fileadmin/userdaten/00-home/Ordner-Facelift/PDF_s_Logo_neu/Fahrzeuge/The_LEITNER_Vehicles.pdf', accessed: '2026-11-30' },
    { id: LPOMA, title: 'Leitner-Poma — Detachable grip gondolas', url: 'https://www.leitner-poma.com/products/detachable-grip-gondolas', accessed: '2026-11-30' },
    { id: VEC, title: 'Vectree — Detachable grip mechanisms (6 to 0.5 m/s; secondary)', url: 'https://vectree.io/pdf/c/aerial-lift-engineering', accessed: '2026-11-30' },
    { id: PAT1, title: 'US patent 5,226,368 — Safety device to ensure proper grip upon coupling', url: 'https://image-ppubs.uspto.gov/dirsearch-public/print/downloadPdf/5226368', accessed: '2026-11-30' },
    { id: PAT2, title: 'US patent 4,441,430 — Detachable grip with spring means', url: 'https://image-ppubs.uspto.gov/dirsearch-public/print/downloadPdf/4441430', accessed: '2026-11-30' },
    { id: PAT3, title: 'US patent 7,806,055 — Slowing-down and speeding-up wheels with pneumatic tyres', url: 'https://image-ppubs.uspto.gov/dirsearch-public/print/downloadPdf/7806055', accessed: '2026-11-30' },
    { id: PAT4, title: 'US patent 4,785,738 — Detachable gondola lift (spacing, control rail)', url: 'https://image-ppubs.uspto.gov/dirsearch-public/print/downloadPdf/4785738', accessed: '2026-11-30' },
  ],
  params: [{ id: 'speed', name: L('מהירות קו (חסומה לפי הדגם)', 'Line speed (capped by model)'), min: 0, max: 7, step: 0.5, value: 5, unit: 'm/s' }],
  flows: [{ id: 'rope', name: L('חבל', 'Rope'), color: '#fb923c' }],
  quiz: [
    { q: L('למה הקבינה מאטה בתחנה כשהחבל ממשיך במהירות מלאה?', 'Why does the cabin slow in the station while the rope keeps full speed?'), options: [L('כי היא מנותקת מהחבל', 'Because it is detached from the rope'), L('כי החבל מתקצר', 'The rope shortens'), L('כי הנוסעים דוחפים אותה', 'Passengers push it')], correct: 0, explain: L('המלחצת נפתחת, והקבינה נישאת על מסילה ומוארת על ידי צמיגים. החבל לא מושפע.', 'The grip opens and the cabin rides a rail slowed by tyres. The rope is unaffected.') },
    { q: L('מה מחזיק את המלחצת סגורה על החבל?', 'What keeps the grip closed on the rope?'), options: [L('קפיצים', 'Springs'), L('מנוע חשמלי קטן', 'A small electric motor'), L('לחץ הידראולי', 'Hydraulic pressure')], correct: 0, explain: L('הלסתות סגורות בכוח קפיצים, ולכן הן נשארות סגורות גם בהפסקת חשמל.', 'The jaws are closed by spring force, so they stay shut even with no power.') },
    { q: L('מה קורה למרווח בין קבינות כשהן מאטות בתחנה?', 'What happens to the gap between cabins as they slow in the station?'), options: [L('הוא קטן ביחס למהירות', 'It shrinks in proportion to speed'), L('הוא גדל', 'It grows'), L('לא משתנה', 'No change')], correct: 0, explain: L('כל הקבינות עוברות אותו פרופיל מהירות, ולכן מרווח בתחנה הוא מרווח הקו כפול יחס המהירויות.', 'All cabins follow the same speed profile, so station gap equals line gap times the speed ratio.') },
    { q: L('מה בודק החיישן לפני יציאה מהתחנה?', 'What does the sensor check before the exit?'), options: [L('שהמלחצת סגורה על החבל', 'That the grip is closed on the rope'), L('משקל הנוסעים', 'Passenger weight'), L('מזג האוויר', 'The weather')], correct: 0, explain: L('אם הלסתות פתוחות הקו נעצר, אחרת הקבינה הייתה נופלת בקצה מסילת ההעברה.', 'If the jaws are open the line stops; otherwise the cabin would fall at the end of the transfer rail.') },
  ],
  camera: { pos: [-7, 6, 10], target: [4, 2.2, 0] },
  Scene: Gondola,
  Hud: GondolaHud,
  caveat: L('הסצנה סכמטית: הקבינות מוקטנות והמרווחים קצרים בהרבה מבמציאות. הקינמטיקה (כל קבינה עוברת את אותו פרופיל מהירות) נכונה, אבל פרמטרי ההאטה ומהירות הזחילה הם להמחשה. המהירות והקיבולת של הדגמים לקוחות מהיצרנים.', 'The scene is schematic: cabins are shrunk and gaps are far shorter than real. The kinematics (every cabin follows one speed profile) is right, but deceleration parameters and creep speed are illustrative. Model speeds and capacities are from the manufacturers.'),
}
