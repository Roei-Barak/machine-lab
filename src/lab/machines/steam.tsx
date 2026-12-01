/**
 * Steam locomotive: LNER A4 Pacific 4468 Mallard (4-6-2, three cylinders) vs LNER A2.
 * Real-metre cutaway. Lumped model: regulator and cut-off set tractive effort, boiler pressure follows steam demand.
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { LPart, mat, Html } from '../kit'
import { useLab } from '../store'
import { pub, est } from '../../machines/types'
import type { MachineDef, LabStep } from '../types'

const A4 = 'wikipedia-lner-a4', MAL = 'wikipedia-mallard', SCI = 'sciencemuseum-mallard', GRC = 'gracesguide-mallard', A2S = 'wikipedia-lner-a2', VG = 'wikipedia-valve-gear', EXH = 'wikipedia-exhaust-system', SLW = 'steamlocomotives-how-it-works', SBH = 'wikipedia-stephenson-gear'
const L = (he: string, en: string) => ({ he, en })

type V = { id: string; drive: number; pMax: number; Fstart: number; massT: number; vmax: number; color: string; cylR: number }
const VAR: Record<string, V> = {
  mallard: { id: 'mallard', drive: 1.016, pMax: 1.72, Fstart: 157.7, massT: 104.6, vmax: 203, color: '#1e3a8a', cylR: 0.235 },
  a2: { id: 'a2', drive: 0.94, pMax: 1.38, Fstart: 133.1, massT: 100, vmax: 145, color: '#14532d', cylR: 0.24 },
}
const vid = () => VAR[useLab.getState().variant || 'mallard'] ?? VAR.mallard
const TRAIN_T = 300

const S = { v: 0, x: 0, F: 0, p: 1.5, water: 1, ang: 0, slip: false, puff: 0, coal: 1, safety: false }
const wi = () => useLab.getState().whatIf

function stepSim(dt: number) {
  const s = useLab.getState()
  const k = s.playing ? s.speed : 0, dts = dt * k
  if (dts <= 0) return
  const v = vid()
  const reg = (s.params.regulator ?? 70) / 100, cut = (s.params.cutoff ?? 30) / 100
  const vms = S.v / 3.6
  const pf = Math.max(0, S.p / v.pMax)
  const mu = wi() === 'slip' ? 0.14 : 0.27
  const adh = mu * v.massT * 0.62 * 9.81
  const Fcut = v.Fstart * (0.25 + 0.75 * Math.min(1, cut / 0.75))
  const Pmax = 1500 * pf * (1 - 0.35 * Math.max(0, 0.45 - cut))
  let F = Math.min(Fcut * reg * pf, (Pmax * reg) / Math.max(vms, 1))
  S.slip = F > adh
  if (S.slip) F = adh
  if (wi() === 'lowwater') F *= 0.4
  const mTot = (v.massT + 56 + TRAIN_T) * 1000
  const R = 3500 + 90 * vms + 7 * vms * vms
  const a = (F * 1000 - (S.v > 0.01 ? R : 0)) / mTot
  S.v = Math.max(0, Math.min(v.vmax, S.v + a * 3.6 * dts))
  S.x += (S.v / 3.6) * dts
  S.F = F
  const demand = Math.min(1, ((F * vms) / 1500) * 1.6 + 0.05) * reg
  const fire = wi() === 'lowwater' ? 1 : 0.55 + 0.45 * Math.min(1, S.coal)
  S.p += (fire * 0.95 - demand) * 0.06 * v.pMax * dts * 0.5
  S.p = Math.min(v.pMax, Math.max(0.2, S.p))
  S.safety = S.p >= v.pMax - 0.001
  S.water = Math.max(0, S.water - demand * 0.0008 * dts + (wi() === 'lowwater' ? 0 : 0.0004 * dts))
  if (wi() === 'lowwater') S.water = Math.max(0.15, S.water - 0.004 * dts)
  S.coal = Math.max(0, S.coal - 0.0001 * dts)
  S.ang += (vms / v.drive) * dts
  S.puff += (vms / v.drive) * dts * (3 / Math.PI) * 0.5
}

const STEPS: LabStep[] = [
  { id: 'fire', at: 0, name: L('אש וקופסת האש', 'Fire and firebox'), focus: ['firebox', 'tender'],
    basic: L('הפוחלץ שופל פחם מהקרון אל האש. הלהבה מחממת את המים שסביב קופסת האש.', 'The fireman shovels coal from the tender to the fire. The flame heats the water around the firebox.'),
    eng: L('בקטר A4 מיכל הדלק מחזיק 8 טון פחם, ומיכל המים 5,000 גלונים בריטיים (23,000 ליטר). מהירות הצריכה בסימולציה היא הערכה להמחשה.', 'The A4 tender holds 8 long tons of coal and 5,000 imperial gallons (23,000 L) of water. Consumption rates in the simulation are illustrative.') },
  { id: 'boiler', at: 0.17, name: L('דוד: מים הופכים לקיטור', 'Boiler: water becomes steam'), focus: ['boiler'],
    basic: L('גזים חמים עוברים בצינורות בתוך הדוד ומרתיחים את המים, וכך נוצר קיטור בלחץ.', 'Hot gases pass through tubes inside the boiler and boil the water, making pressurised steam.'),
    eng: L('לחץ הדוד של A4 הוא 250 psi (1.72 מגה-פסקל), ולחץ ה-A2 200 psi (1.38 מגה-פסקל). הלחץ הגבוה נותן יותר אנרגיה לכל קילו קיטור.', 'The A4 boiler pressure is 250 psi (1.72 MPa) and the A2 200 psi (1.38 MPa). Higher pressure gives more energy per kilogram of steam.') },
  { id: 'superheat', at: 0.34, name: L('קיטור לצילינדרים', 'Steam to the cylinders'), focus: ['superheater', 'cylinders'],
    basic: L('הנהג פותח את הרגולטור. הקיטור יוצא מהכיפה, מתחמם עוד ונכנס לצילינדרים.', 'The driver opens the regulator. Steam leaves the dome, is heated further and enters the cylinders.'),
    eng: L('הקיטור מועבר דרך מחמם-על לפני הצילינדרים. הדגם של A4 מדווח כבעל שלושה צילינדרים בקוטר 18.5 אינץ׳ (470 מ״מ) ומהלך 26 אינץ׳ (660 מ״מ).', 'Steam passes through a superheater before the cylinders. The A4 is listed with three cylinders of 18.5 in (470 mm) bore and 26 in (660 mm) stroke.') },
  { id: 'valve', at: 0.5, name: L('שסתומים ונקודת חיתוך', 'Valve gear and cut-off'), focus: ['valvegear', 'cylinders'],
    basic: L('מנגנון השסתומים קובע מתי הקיטור נכנס ומתי נחתך. חיתוך מוקדם חוסך קיטור, חיתוך מאוחר נותן כוח.', 'The valve gear decides when steam is admitted and cut off. Early cut-off saves steam, late cut-off gives power.'),
    eng: L('ב-A4 שני הצילינדרים החיצוניים עם מנגנון Walschaerts והפנימי עם מנגנון Gresley משולב. החיתוך משתנה ברציפות במנגנון Walschaerts, והוא פתרון לשיפור מגבלות Stephenson.', 'On the A4 the outside cylinders use Walschaerts gear and the inside cylinder Gresley conjugated gear. Walschaerts allows continuous cut-off adjustment, improving on Stephenson gear.') },
  { id: 'wheels', at: 0.67, name: L('בוכנות, מוטות וגלגלים', 'Pistons, rods and wheels'), focus: ['wheels', 'cylinders'],
    basic: L('הקיטור דוחף בוכנות, והמוטות הופכים את התנועה הישרה לסיבוב גלגלי ההנעה.', 'Steam pushes the pistons and the rods turn the straight motion into wheel rotation.'),
    eng: L('קוטר גלגלי ההנעה של A4 הוא 6 רגל 8 אינץ׳ (2.032 מ׳). משיכת ההתנעה 35,455 ליברות-כוח (157.7 קילו-ניוטון).', 'The A4 driving wheel diameter is 6 ft 8 in (2.032 m). Starting tractive effort is 35,455 lbf (157.7 kN).') },
  { id: 'exhaust', at: 0.84, name: L('פליטה וקריאת אוויר', 'Exhaust and draught'), focus: ['smokebox', 'steam'],
    basic: L('הקיטור המשומש נפלט במעלה הארובה בפעימות. כל פעימה שואבת אוויר דרך האש ומזינה אותה.', 'Used steam is blasted up the chimney in puffs. Each puff draws air through the fire and feeds it.'),
    eng: L('פליטת הקיטור אל הארובה מגבירה את משיכת האוויר דרך האש. ב-Mallard הותקן פליט Kylchap, והוא הראשון בסדרה.', 'Exhaust steam up the chimney increases draught through the fire. Mallard was the first of the class with a Kylchap exhaust.') },
]

function Steam() {
  const v = vid()
  const wheels = useRef<(THREE.Group | null)[]>([]), rods = useRef<THREE.Group>(null), pist = useRef<(THREE.Mesh | null)[]>([]), sleepers = useRef<THREE.Group>(null), puffs = useRef<(THREE.Mesh | null)[]>([]), gauge = useRef<THREE.Mesh>(null), fire = useRef<THREE.Mesh>(null), safe = useRef<(THREE.Mesh | null)[]>([])
  const m = useMemo(() => ({
    body: mat.paint(v.color), dark: mat.dark(), metal: mat.metal('#9aa6b5', 0.4, 0.7), wheel: mat.metal('#334155', 0.5, 0.6), rod: mat.metal('#cbd5e1', 0.3, 0.8), rail: mat.metal('#7b8594', 0.5, 0.5), sleeper: mat.paint('#4a4036'), glass: mat.glass('#9fc7e6', 0.2),
    fire: new THREE.MeshStandardMaterial({ color: '#7c2d12', emissive: '#f97316', emissiveIntensity: 0.9 }), tender: mat.paint('#1f2937'), coal: mat.paint('#111827'), water: new THREE.MeshStandardMaterial({ color: '#3b82f6', transparent: true, opacity: 0.35 }),
    puff: new THREE.MeshStandardMaterial({ color: '#e5e7eb', transparent: true, opacity: 0.5 }), steam: new THREE.MeshStandardMaterial({ color: '#f1f5f9', transparent: true, opacity: 0.55 }),
    sh: new THREE.MeshStandardMaterial({ color: '#7c2d12', emissive: '#ef4444', emissiveIntensity: 0.2 }),
  }), [v.color])
  const DR = v.drive, WX = [-0.6, 1.3, 3.1].map((x) => x - 0.2) // drivers
  const cylX = 5.2, cylZ = 1.05, crankR = 0.33
  useFrame((_, dt) => {
    stepSim(dt)
    wheels.current.forEach((w) => { if (w) w.rotation.z = -S.ang * (S.slip ? 1.0 : 1) - (S.slip ? 0.8 * S.ang : 0) })
    if (rods.current) { /* rods follow crank */ }
    pist.current.forEach((p, i) => { if (p) p.position.x = crankR * Math.cos(S.ang + (i === 0 ? 0 : (2 * Math.PI) / 3 * (i === 1 ? 1 : 2))) })
    if (sleepers.current) sleepers.current.position.x = -(S.x % 0.6)
    m.fire.emissiveIntensity = 0.5 + 1.4 * Math.min(1, S.coal) * (0.7 + 0.3 * Math.sin(performance.now() / 150))
    const pr = S.p / v.pMax
    if (gauge.current) gauge.current.rotation.z = -2.4 + 3.4 * pr
    puffs.current.forEach((pm, i) => { if (pm) { const t = (S.puff + i / 6) % 1; pm.position.set(4.9 - t * 1.0 + (S.v / 3.6) * -0.02, 3.8 + t * 2.6, 0); pm.scale.setScalar(0.25 + t * 0.7); pm.visible = S.v > 0.3 || t < 0.2 } })
    safe.current.forEach((sm, i) => { if (sm) { const t = ((performance.now() / 500) + i / 4) % 1; sm.position.set(0.8, 3.5 + t * 2, 0); sm.scale.setScalar(0.12 + t * 0.35); sm.visible = S.safety } })
    m.sh.emissiveIntensity = 0.2 + 0.9 * pr
  })
  const wr = (r: number) => <cylinderGeometry args={[r, r, 0.12, 28]} />
  return (
    <group>
      <LPart id="firebox" explode={[-1.2, 0.8, 0]}>
        <mesh position={[-1.9, 1.9, 0]} material={m.body}><boxGeometry args={[2.2, 1.6, 2.0]} /></mesh>
        <mesh ref={fire} position={[-1.9, 1.25, 0]} material={m.fire}><boxGeometry args={[1.4, 0.3, 1.3]} /></mesh>
      </LPart>
      <LPart id="boiler" explode={[0, 1.4, 0]}>
        <mesh position={[1.6, 2.45, 0]} rotation={[0, 0, Math.PI / 2]} material={m.body}><cylinderGeometry args={[0.95, 0.95, 6.4, 32]} /></mesh>
        <mesh position={[0.8, 3.45, 0]} material={m.body}><cylinderGeometry args={[0.3, 0.3, 0.3, 16]} /></mesh>
        <mesh position={[-0.3, 3.0, 0.5]} rotation={[0, 0, 0]}><cylinderGeometry args={[0.18, 0.18, 0.08, 16]} /><meshStandardMaterial color="#e5e7eb" /></mesh>
        <mesh ref={gauge} position={[-0.9, 3.0, 0.95]} material={m.metal}><boxGeometry args={[0.22, 0.03, 0.03]} /></mesh>
      </LPart>
      <LPart id="superheater" explode={[0, 2.2, 0]}>
        {[-0.45, 0, 0.45].map((z) => <mesh key={z} position={[2.2, 2.45, z]} rotation={[0, 0, Math.PI / 2]} material={m.sh}><cylinderGeometry args={[0.05, 0.05, 4.2, 8]} /></mesh>)}
      </LPart>
      <LPart id="smokebox" explode={[1.6, 1.4, 0]}>
        <mesh position={[5.2, 2.5, 0]} rotation={[0, 0, Math.PI / 2]} material={m.body}><cylinderGeometry args={[0.95, 0.95, 1.2, 32]} /></mesh>
        <mesh position={[5.0, 3.6, 0]} material={m.dark}><cylinderGeometry args={[0.22, 0.28, 1.0, 16]} /></mesh>
      </LPart>
      <LPart id="cylinders" explode={[1.6, 0, 0]}>
        {[[cylX, 1.0, cylZ], [cylX, 1.0, -cylZ], [cylX - 0.2, 1.0, 0]].map((p, i) => (
          <group key={i} position={p as [number, number, number]}>
            <mesh rotation={[0, 0, Math.PI / 2]} material={m.metal}><cylinderGeometry args={[v.cylR, v.cylR, 0.85, 20]} /></mesh>
            <mesh ref={(el) => { pist.current[i] = el }} rotation={[0, 0, Math.PI / 2]} material={m.dark}><cylinderGeometry args={[v.cylR * 0.9, v.cylR * 0.9, 0.12, 16]} /></mesh>
          </group>
        ))}
      </LPart>
      <LPart id="valvegear" explode={[0, 1.1, 1.4]}>
        {[1, -1].map((s) => <mesh key={s} position={[2.0, 1.45, s * 1.15]} rotation={[0, 0, 0.1]} material={m.rod}><boxGeometry args={[2.8, 0.06, 0.05]} /></mesh>)}
      </LPart>
      <LPart id="wheels" explode={[0, -1.4, 0]}>
        {WX.map((x, i) => (
          <group key={i} ref={(el) => { wheels.current[i] = el }} position={[x + 1.0, DR, 0]}>
            {[-0.75, 0.75].map((z) => <mesh key={z} position={[0, 0, z]} rotation={[Math.PI / 2, 0, 0]} material={m.wheel}>{wr(DR)}</mesh>)}
            <mesh rotation={[Math.PI / 2, 0, 0]} material={m.metal}><cylinderGeometry args={[0.08, 0.08, 1.7, 8]} /></mesh>
            <mesh position={[crankR, 0, 0.88]} material={m.rod}><sphereGeometry args={[0.08, 10, 8]} /></mesh>
          </group>
        ))}
        <group ref={rods}>
          {[0.88, -0.88].map((z) => <mesh key={z} position={[WX[1] + 1.0, DR - 0.05, z]} material={m.rod}><boxGeometry args={[WX[2] - WX[0] + 0.6, 0.1, 0.06]} /></mesh>)}
        </group>
        <mesh position={[4.4, 0.55, 0]} rotation={[Math.PI / 2, 0, 0]} material={m.wheel}><cylinderGeometry args={[0.48, 0.48, 1.4, 20]} /></mesh>
        <mesh position={[-2.7, 0.56, 0]} rotation={[Math.PI / 2, 0, 0]} material={m.wheel}><cylinderGeometry args={[0.56, 0.56, 1.4, 20]} /></mesh>
      </LPart>
      <LPart id="cab" explode={[-2.0, 1.0, 0]}>
        <mesh position={[-3.2, 2.7, 0]} material={m.body}><boxGeometry args={[1.8, 2.2, 2.2]} /></mesh>
        <mesh position={[-2.3, 3.0, 0]} material={m.glass}><boxGeometry args={[0.04, 0.6, 1.4]} /></mesh>
      </LPart>
      <LPart id="tender" explode={[-3.4, 0, 0]}>
        <mesh position={[-7.2, 1.7, 0]} material={m.tender}><boxGeometry args={[5.2, 1.8, 2.5]} /></mesh>
        <mesh position={[-7.7, 2.6, 0]} material={m.coal}><boxGeometry args={[2.4, 0.5, 2.0]} /></mesh>
        <mesh position={[-6.2, 2.5, 0]} material={m.water}><boxGeometry args={[2.0, 0.4, 2.0]} /></mesh>
        {[-8.4, -5.8].map((x) => [-0.8, 0.8].map((z) => <mesh key={`${x}${z}`} position={[x, 0.55, z]} rotation={[Math.PI / 2, 0, 0]} material={m.wheel}><cylinderGeometry args={[0.55, 0.55, 0.12, 20]} /></mesh>))}
      </LPart>
      <LPart id="steam" explode={[0, 2.0, 0]}>
        {Array.from({ length: 6 }, (_, i) => <mesh key={i} ref={(el) => { puffs.current[i] = el }} material={m.puff}><sphereGeometry args={[1, 10, 8]} /></mesh>)}
        {Array.from({ length: 4 }, (_, i) => <mesh key={`s${i}`} ref={(el) => { safe.current[i] = el }} material={m.steam}><sphereGeometry args={[1, 8, 6]} /></mesh>)}
      </LPart>
      <LPart id="track" explode={[0, -2.6, 0]}>
        {[-0.72, 0.72].map((z) => <mesh key={z} position={[0, 0, z]} material={m.rail}><boxGeometry args={[60, 0.15, 0.07]} /></mesh>)}
        <group ref={sleepers}>{Array.from({ length: 100 }, (_, i) => <mesh key={i} position={[(i - 50) * 0.6, -0.12, 0]} material={m.sleeper}><boxGeometry args={[0.25, 0.14, 2.6]} /></mesh>)}</group>
      </LPart>
      <Html position={[0, 5.4, 0]} center><div className="whitespace-nowrap rounded bg-ink-900/80 px-1.5 py-0.5 text-[10.5px] text-slate-400">{document.documentElement.lang === 'en' ? 'steam locomotive (schematic interior)' : 'קטר קיטור (פנים סכמטי)'}</div></Html>
    </group>
  )
}

function SteamHud() {
  const [, tick] = useState(0)
  useEffect(() => { const id = setInterval(() => tick((x) => x + 1), 250); return () => clearInterval(id) }, [])
  const en = document.documentElement.lang === 'en'
  const v = vid()
  return (
    <div dir="ltr" className="inline-flex flex-wrap gap-3 rounded-lg border border-ink-700 bg-ink-900/85 px-2.5 py-1.5 font-mono text-[11px] text-sky-200">
      <span>{S.v.toFixed(0)} km/h</span>
      <span>{(S.p * 145.038).toFixed(0)} / {(v.pMax * 145.038).toFixed(0)} psi</span>
      <span>{S.F.toFixed(0)} kN</span>
      <span>{en ? 'water' : 'מים'} {(S.water * 100).toFixed(0)}%</span>
      {S.slip && <span className="text-red-400">{en ? 'WHEEL SLIP' : 'החלקת גלגלים'}</span>}
      {S.safety && <span className="text-amber-300">{en ? 'SAFETY VALVE' : 'שסתום ביטחון'}</span>}
    </div>
  )
}

export const STEAM: MachineDef = {
  id: 'steam-loco',
  category: 'transport',
  icon: 'train',
  name: L('קטר קיטור', 'Steam locomotive'),
  tagline: L('LNER A4 Mallard מול LNER A2: מהפחם עד הגלגל', 'LNER A4 Mallard vs LNER A2: from coal to the wheel'),
  systems: [
    { id: 'power', name: L('אש, דוד וקיטור', 'Fire, boiler and steam'), color: '#f59e0b' },
    { id: 'motion', name: L('צילינדרים והנעה', 'Cylinders and drive'), color: '#38bdf8' },
    { id: 'body', name: L('גוף ומסילה', 'Body and track'), color: '#cbd5e1' },
  ],
  parts: [
    { id: 'firebox', system: 'power', name: L('קופסת אש', 'Firebox'), basic: L('שם שורף הפחם.', 'Where the coal burns.') },
    { id: 'boiler', system: 'power', name: L('דוד', 'Boiler'), basic: L('מתקן שבו מים הופכים לקיטור בלחץ.', 'Where water becomes pressurised steam.') },
    { id: 'superheater', system: 'power', name: L('מחמם-על', 'Superheater'), basic: L('מחמם את הקיטור עוד לפני הצילינדרים.', 'Heats the steam further before the cylinders.') },
    { id: 'smokebox', system: 'power', name: L('תיבת עשן וארובה', 'Smokebox and chimney'), basic: L('פליטת הקיטור מושכת אוויר דרך האש.', 'Exhaust steam draws air through the fire.') },
    { id: 'steam', system: 'power', name: L('קיטור ופליטה', 'Steam and exhaust'), basic: L('הענן שיוצא מהארובה.', 'The cloud leaving the chimney.') },
    { id: 'cylinders', system: 'motion', name: L('צילינדרים', 'Cylinders'), basic: L('הקיטור דוחף בוכנות בכל כיוון.', 'Steam pushes the pistons both ways.') },
    { id: 'valvegear', system: 'motion', name: L('מנגנון שסתומים', 'Valve gear'), basic: L('קובע מתי הקיטור נכנס ויוצא.', 'Decides when steam enters and leaves.') },
    { id: 'wheels', system: 'motion', name: L('גלגלים ומוטות', 'Wheels and rods'), basic: L('הופכים תנועה ישרה לסיבוב.', 'Turn straight motion into rotation.') },
    { id: 'cab', system: 'body', name: L('תא נהג', 'Cab'), basic: L('מקום הנהג והפוחלץ.', 'The driver’s and fireman’s position.') },
    { id: 'tender', system: 'body', name: L('קרון דלק ומים', 'Tender'), basic: L('נושא את הפחם והמים.', 'Carries the coal and water.') },
    { id: 'track', system: 'body', name: L('מסילה', 'Track'), basic: L('מסילה רגילה.', 'Standard track.') },
  ],
  steps: STEPS,
  cycleSeconds: 46,
  whatIfs: [
    { id: 'slip', name: L('מסילה רטובה: החלקה', 'Wet rail: wheel slip'), focus: ['wheels'],
      basic: L('הגלגלים מסתובבים בלי אחיזה, והמשיכה מוגבלת.', 'The wheels spin without grip and traction is capped.'),
      eng: L('מקדם ההדבקה בסימולציה להמחשה. ערכו יורד על מסילה רטובה.', 'The adhesion coefficient in the simulation is illustrative. It drops on wet rail.') },
    { id: 'lowwater', name: L('מים נמוכים בדוד', 'Low boiler water'), focus: ['boiler', 'firebox'],
      basic: L('מפלס המים יורד והכוח נחלש. הנהג חייב לעצור ולהוריד את האש.', 'The water level drops and power falls. The crew must stop and drop the fire.'),
      eng: L('כשגג קופסת האש חשוף מפלס המים, הוא יכול להתחמם יתר על המידה. ההשפעה בסימולציה פשוטה ומיועדת להמחשה בלבד.', 'When the firebox crown is uncovered by low water it can overheat. The effect in the simulation is simple and illustrative only.') },
  ],
  variants: [
    { id: 'mallard', name: L('LNER A4 Mallard', 'LNER A4 Mallard'), real: true, specs: [
      { title: L('נתונים', 'Data'), rows: [
        { label: L('סידור גלגלים', 'Wheel arrangement'), f: pub('4-6-2 (Pacific)', MAL) },
        { label: L('לחץ דוד', 'Boiler pressure'), f: pub('250', A4), unit: 'psi' },
        { label: L('צילינדרים', 'Cylinders'), f: pub('3 × 18.5 in × 26 in', A4) },
        { label: L('קוטר גלגלי הנעה', 'Driving wheel diameter'), f: pub('2,032', SCI), unit: 'mm' },
        { label: L('משיכת התנעה', 'Starting tractive effort'), f: pub('35,455', A4), unit: 'lbf' },
        { label: L('משקל הקטר', 'Locomotive weight'), f: pub('104,603', SCI), unit: 'kg' },
        { label: L('אורך', 'Length over buffers'), f: pub('21,650', SCI), unit: 'mm' },
        { label: L('מהירות שיא מתועדת', 'Maximum recorded speed'), f: pub('126.4', A4), unit: 'mph' },
      ] },
      { title: L('לא נמצא במקור', 'Not found in a source'), rows: [
        { label: L('הספק משיכה', 'Drawbar power'), f: est('≈1,500 kW', L('הערכה לסימולציה', 'estimate for the simulation')) },
      ] },
    ] },
    { id: 'a2', name: L('LNER A2', 'LNER A2'), real: true, specs: [
      { title: L('נתונים', 'Data'), rows: [
        { label: L('לחץ דוד', 'Boiler pressure'), f: pub('200', A2S), unit: 'psi' },
        { label: L('צילינדרים', 'Cylinders'), f: pub('3 × 19 in × 26 in', A2S) },
        { label: L('משיכת התנעה', 'Starting tractive effort'), f: pub('29,918', A2S), unit: 'lbf' },
        { label: L('מנגנון שסתומים', 'Valve gear'), f: pub('Stephenson', A2S) },
      ] },
      { title: L('לא נמצא במקור', 'Not found in a source'), rows: [
        { label: L('קוטר גלגלי הנעה ומשקל', 'Driver diameter and weight'), f: est('≈1.88 m / ≈100 t', L('לא אומת, לסימולציה בלבד', 'unverified, simulation only')) },
      ] },
    ] },
  ],
  sources: [
    { id: A4, title: 'Wikipedia — LNER Class A4 (250 psi, 3 cylinders, TE 35,455 lbf; secondary)', url: 'https://en.wikipedia.org/wiki/LNER_Class_A4', accessed: '2026-12-01' },
    { id: MAL, title: 'Wikipedia — LNER A4 4468 Mallard (4-6-2, 1938; secondary)', url: 'https://en.wikipedia.org/wiki/LNER_Class_A4_4468_Mallard', accessed: '2026-12-01' },
    { id: SCI, title: 'Science Museum Group — Mallard (length 21,650 mm, driver 2,032 mm, weight 104,603 kg)', url: 'https://collection.sciencemuseum.org.uk/objects/co205732', accessed: '2026-12-01' },
    { id: GRC, title: 'Grace’s Guide — Mallard (three cylinders, 6 ft 8 in drivers)', url: 'https://gracesguide.co.uk/Mallard', accessed: '2026-12-01' },
    { id: A2S, title: 'Wikipedia — LNER Class A2 (200 psi, Stephenson gear; secondary)', url: 'https://en.wikipedia.org/wiki/LNER_Class_A2', accessed: '2026-12-01' },
    { id: VG, title: 'Wikipedia — Valve gear', url: 'https://wikipedia.com/wiki/Valve_gear', accessed: '2026-12-01' },
    { id: EXH, title: 'Wikipedia — Steam locomotive exhaust system', url: 'https://en.wikipedia.org/wiki/Steam_locomotive_exhaust_system', accessed: '2026-12-01' },
    { id: SLW, title: 'SteamLocomotives.org — How a steam locomotive works', url: 'https://www.steamlocomotives.org/how-railways-work/how-a-steam-locomotive-works', accessed: '2026-12-01' },
    { id: SBH, title: 'Wikipedia — Stephenson valve gear', url: 'https://en.wikipedia.org/wiki/Stephenson_valve_gear', accessed: '2026-12-01' },
  ],
  params: [
    { id: 'regulator', name: L('רגולטור (פתיחה)', 'Regulator (opening)'), min: 0, max: 100, step: 5, value: 70, unit: '%' },
    { id: 'cutoff', name: L('חיתוך קיטור', 'Cut-off'), min: 10, max: 75, step: 5, value: 30, unit: '%' },
  ],
  flows: [{ id: 'steam', name: L('קיטור', 'Steam'), color: '#e5e7eb' }],
  quiz: [
    { q: L('איך הקיטור מגביר את האש בקטר קיטור?', 'How does exhaust steam strengthen the fire?'), options: [L('פליטה במעלה הארובה שואבת אוויר דרך האש', 'Exhaust up the chimney draws air through the fire'), L('הקיטור נשרף בקופסת האש', 'The steam burns in the firebox'), L('הוא מקרר את הפחם', 'It cools the coal')], correct: 0, explain: L('זה נקרא משיכה (draught).', 'This is called draught.') },
    { q: L('מה קובע מנגנון השסתומים?', 'What does the valve gear decide?'), options: [L('מתי הקיטור נכנס ויוצא מהצילינדר', 'When steam enters and leaves the cylinder'), L('כמה פחם נשרף', 'How much coal is burnt'), L('רוחב המסילה', 'The track gauge')], correct: 0, explain: L('גם כיוון הנסיעה והחיתוך נקבעים בו.', 'Direction of travel and cut-off are set by it too.') },
    { q: L('כמה צילינדרים יש ל-A4?', 'How many cylinders does the A4 have?'), options: [L('שלושה', 'Three'), L('שניים', 'Two'), L('ארבעה', 'Four')], correct: 0, explain: L('שניים חיצוניים ואחד פנימי (Wikipedia).', 'Two outside and one inside (Wikipedia).') },
    { q: L('מה הלחץ בדוד ה-A4?', 'What is the A4 boiler pressure?'), options: [L('250 psi', '250 psi'), L('50 psi', '50 psi'), L('2,500 psi', '2,500 psi')], correct: 0, explain: L('כ-1.72 מגה-פסקל.', 'About 1.72 MPa.') },
  ],
  camera: { pos: [10, 5, 14], target: [-1, 2.2, 0] },
  Scene: Steam,
  Hud: SteamHud,
  caveat: L('הפנים סכמטי, ומנגנון השסתומים והצילינדרים מפושטים. דינמיקת הנסיעה (קרונות, הדבקה, לחץ ומים) היא מודל להמחשה. נתוני A2 חסרים קוטר גלגלים ומשקל.', 'The interior is schematic; valve gear and cylinders are simplified. Ride dynamics (coaches, adhesion, pressure and water) is an illustrative model. A2 data lacks wheel diameter and weight.'),
}
void GRC
