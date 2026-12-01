/**
 * Diesel-electric locomotive: Israel Railways JT 42BW (Prima, EMD 710 engine, Bo'Bo') and EMD SD70ACe (Co-Co).
 * Real-metre cutaway. A lumped model drives engine rpm by throttle notch, tractive effort, speed and dynamic braking.
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { LPart, mat, Html } from '../kit'
import { useLab } from '../store'
import { pub, est } from '../../machines/types'
import type { MachineDef, LabStep, SpecRow } from '../types'

const JT = 'wikipedia-jt42bw', ALP = 'railgazette-alstom-modular', GT = 'wikipedia-gt26cw2', SD1 = 'caterpillar-sd70ace-lci', SD2 = 'diesel-shop-sd70ace', SD3 = 'trains-sd70-te', SD4 = 'american-rails-sd70ace', E710 = 'wikipedia-emd-710', ACH = 'railwayage-ac-traction', FIR = 'firgelli-freight-loco'
const L = (he: string, en: string) => ({ he, en })

type V = { id: string; axles: number; len: number; width: number; massT: number; Pkw: number; Fstart: number; vmax: number; color: string; cyl: number }
const VAR: Record<string, V> = {
  jt42bw: { id: 'jt42bw', axles: 4, len: 20.46, width: 2.85, massT: 90, Pkw: 2200, Fstart: 300, vmax: 140, color: '#1d4ed8', cyl: 12 },
  sd70ace: { id: 'sd70ace', axles: 6, len: 22.63, width: 3.1, massT: 185, Pkw: 3210, Fstart: 850, vmax: 113, color: '#ea580c', cyl: 16 },
}
const vid = () => VAR[useLab.getState().variant || 'jt42bw'] ?? VAR.jt42bw
const TRAIN_T = 800

const S = { v: 0, x: 0, F: 0, rpm: 300, kw: 0, slip: false, dyn: false, crank: 0, fan: 0, smoke: 0 }
const wi = () => useLab.getState().whatIf

function stepSim(dt: number) {
  const s = useLab.getState()
  const k = s.playing ? s.speed : 0, dts = dt * k
  const v = vid(), notch = Math.round(s.params.notch ?? 4)
  S.dyn = wi() === 'dyn'
  const rpmT = S.dyn ? 318 : 318 + (904 - 318) * (notch / 8)
  S.rpm += (rpmT - S.rpm) * Math.min(1, dt * 1.5)
  if (dts <= 0) return
  const vms = S.v / 3.6
  const mu = wi() === 'slip' ? 0.15 : 0.33
  const adh = mu * v.massT * 9.81 // kN
  let F = 0
  if (S.dyn) F = -Math.min(0.5 * v.Fstart, (0.6 * v.Pkw) / Math.max(vms, 3))
  else { const pAvail = v.Pkw * (notch / 8); F = Math.min(v.Fstart * (notch / 8), pAvail / Math.max(vms, 1)); S.slip = F > adh; if (S.slip) F = adh }
  if (S.dyn) S.slip = false
  const mTot = (v.massT + TRAIN_T) * 1000
  const R = 4000 + 120 * vms + 9 * vms * vms
  const a = (F * 1000 - (S.v > 0.01 ? R : 0)) / mTot
  S.v = Math.max(0, Math.min(v.vmax, S.v + a * 3.6 * dts))
  S.x += (S.v / 3.6) * dts
  S.F = F
  S.kw = Math.max(0, F * (S.v / 3.6))
  S.crank += ((S.rpm / 60) * Math.PI * 2 * 0.06) * dts
  S.fan += (S.rpm / 60) * Math.PI * 2 * 0.1 * dts
  S.smoke = S.dyn ? 0.1 : notch / 8
}

const STEPS: LabStep[] = [
  { id: 'fuel', at: 0, name: L('דלק ואוויר', 'Fuel and air'), focus: ['tank', 'turbo'],
    basic: L('משאבות מעבירות סולר ממיכל הדלק אל המנוע. מדחס (טורבו) דוחס אוויר ושולח אותו לצילינדרים.', 'Pumps move diesel from the fuel tank to the engine. A turbocharger compresses air and sends it to the cylinders.'),
    eng: L('האוויר נדחס על ידי טורבו שמונע בגזי פליטה, כך שבכל פעימה נכנסת יותר חמצן, ואפשר לשרוף יותר דלק באותו נפח.', 'A turbocharger driven by exhaust gas compresses the air, so more oxygen enters each cycle and more fuel can be burnt in the same displacement.') },
  { id: 'engine', at: 0.16, name: L('מנוע דיזל דו-פעימתי', 'Two-stroke diesel engine'), focus: ['engine'],
    basic: L('במנוע בצורת V יש 12 עד 16 צילינדרים. בכל אחד הבוכנה דוחסת אוויר, הסולר מוזרק והבעירה דוחפת את הבוכנה למטה.', 'The V engine has 12 to 16 cylinders. In each one the piston compresses air, diesel is injected and combustion pushes the piston down.'),
    eng: L('מנוע EMD 710 הוא מנוע דיזל דו-פעימתי, נפח 710 אינץ׳ מעוקב (11.6 ליטר) לצילינדר, ומהירות מרבית 900 סל״ד. סל״ד המנוע נקבע לפי מצערת הנהג (נוץ׳ 1 עד 8). הסל״ד המוצג בסצנה הוא הערכה להמחשה.', 'The EMD 710 is a two-stroke diesel with 710 cubic inches (11.6 L) per cylinder and a maximum speed of 900 rpm. Engine speed is set by the throttle notch (1 to 8); the rpm shown in the scene is an illustrative estimate.') },
  { id: 'alternator', at: 0.32, name: L('אלטרנטור: מכני לחשמלי', 'Alternator: mechanical to electrical'), focus: ['alternator'],
    basic: L('המנוע מסובב מחולל גדול שיוצר חשמל. בדיזל-חשמלי אין תיבת הילוכים ישירה לגלגלים.', 'The engine spins a big generator that makes electricity. A diesel-electric has no direct gearbox to the wheels.'),
    eng: L('ל-SD70ACe יש אלטרנטור TA17 ולדגמים ישנים יותר מחולל DC. מנוע דיזל לא יכול להתניע עומס כבד מעמידה ישירות, והשדרה החשמלית נותנת מומנט גבוה מאפס מהירות.', 'The SD70ACe uses a TA17 alternator, older designs a DC generator. Electric transmission exists because a diesel cannot start a heavy load from standstill on its own; the electrical drive gives high torque from zero speed.') },
  { id: 'converter', at: 0.48, name: L('מיישר וממיר', 'Rectifier and inverter'), focus: ['converter'],
    basic: L('הציוד האלקטרוני מתאים את החשמל למנועי הגלגלים ושולט בכמה כוח כל ציר מקבל.', 'Electronics condition the power for the wheel motors and decide how much force each axle gets.'),
    eng: L('בדגמי AC (למשל SD70ACe) הממיר מייצר זרם תלת-פאזי בתדר משתנה למנועים אסינכרוניים. מנועי AC נותנים משיכת התנעה גבוהה יותר באותו הספק.', 'In AC designs (for example the SD70ACe) the inverter creates variable-frequency three-phase power for induction motors. AC motors provide higher starting tractive effort at the same power.') },
  { id: 'motors', at: 0.64, name: L('מנועי משיכה', 'Traction motors'), focus: ['motors', 'wheels'],
    basic: L('מנוע חשמלי על כל זוג גלגלים מסובב אותם דרך גלגלי שיניים, והקטר מושך את הרכבת.', 'An electric motor on each wheelset turns it through gears, and the locomotive pulls the train.'),
    eng: L('ל-JT 42BW ארבעה צירים (Bo′Bo′) ול-SD70ACe שישה (C-C). משיכת ההתנעה מוגבלת בהדבקה. ב-SD70ACe היא מדווחת כ-191,000 ליברות-כוח, והמשיכה הרציפה 157,000 ב-12 מייל לשעה.', 'The JT 42BW has four axles (Bo′Bo′), the SD70ACe six (C-C). Starting effort is adhesion-limited. For the SD70ACe it is listed as 191,000 lbf starting and 157,000 lbf continuous at 12 mph.') },
  { id: 'dynamic', at: 0.82, name: L('בלימה דינמית', 'Dynamic braking'), focus: ['motors', 'grid'],
    basic: L('בבלימה המנועים הופכים למחוללים. החשמל נשרף כחום בנגדים על הגג, ומאווררים מקררים אותם.', 'When braking, the motors act as generators. The power is burnt as heat in resistor grids and fans cool them.'),
    eng: L('ב-SD70ACe הבלימה הדינמית מדווחת כ-106,000 ליברות-כוח. בניגוד לקטר חשמלי עילי, אין חוט שאליו אפשר להחזיר את החשמל, ולכן הוא מתפזר כחום.', 'The SD70ACe dynamic braking is listed at 106,000 lbf. Unlike an overhead-wire electric loco there is no line to return power to, so it is dissipated as heat.') },
]

function Loco() {
  const v = vid()
  const pistons = useRef<(THREE.Mesh | null)[]>([]), wheels = useRef<(THREE.Group | null)[]>([]), fans = useRef<THREE.Group>(null), sleepers = useRef<THREE.Group>(null), smoke = useRef<(THREE.Mesh | null)[]>([]), grid = useRef<THREE.Mesh>(null), mot = useRef<(THREE.Mesh | null)[]>([]), alt = useRef<THREE.Mesh>(null)
  const m = useMemo(() => ({
    body: mat.paint(v.color), glass: mat.glass('#9fc7e6', 0.2), dark: mat.dark(), metal: mat.metal('#9aa6b5', 0.4, 0.7), wheel: mat.metal('#4b5563', 0.5, 0.6), rail: mat.metal('#7b8594', 0.5, 0.5), sleeper: mat.paint('#4a4036'),
    cyl: mat.metal('#c7cdd6', 0.35, 0.8), tank: mat.paint('#a16207'), conv: new THREE.MeshStandardMaterial({ color: '#166534', emissive: '#22c55e', emissiveIntensity: 0.1 }),
    alt: new THREE.MeshStandardMaterial({ color: '#334155', emissive: '#38bdf8', emissiveIntensity: 0.1 }), mot: new THREE.MeshStandardMaterial({ color: '#7c2d12', emissive: '#f97316', emissiveIntensity: 0.1 }),
    grid: new THREE.MeshStandardMaterial({ color: '#52525b', emissive: '#ef4444', emissiveIntensity: 0.05 }), smoke: new THREE.MeshStandardMaterial({ color: '#6b7280', transparent: true, opacity: 0.3 }),
    fan: mat.metal('#475569', 0.4, 0.6),
  }), [v.color])
  const BL = v.len, BH = 2.9, BY = 1.2
  
  const bogies = v.axles === 6 ? [-BL * 0.3, BL * 0.3] : [-BL * 0.3, BL * 0.3]
  const axOff = v.axles === 6 ? [-1.85, 0, 1.85] : [-1.3, 1.3]
  const motPos: number[] = bogies.flatMap((b) => axOff.map((a) => b + a))
  const nCyl = v.cyl / 2
  useFrame((_, dt) => {
    stepSim(dt)
    const s = useLab.getState(), k = (s.playing ? s.speed : 0) * dt
    pistons.current.forEach((p, i) => { if (p) p.position.y = 0.18 * Math.sin(S.crank * 1 + (i % nCyl) * 1.3 + (i >= nCyl ? 0.8 : 0)) })
    wheels.current.forEach((w) => { if (w) w.rotation.z -= ((S.v / 3.6) / 0.5) * k * (S.slip ? 1.4 : 1) })
    if (fans.current) fans.current.rotation.y = S.fan
    if (sleepers.current) sleepers.current.position.x = -(S.x % 0.6)
    const pw = Math.min(1, Math.abs(S.kw) / v.Pkw + 0.05)
    m.alt.emissiveIntensity = 0.1 + 1.4 * (S.rpm - 300) / 600
    m.conv.emissiveIntensity = 0.1 + 1.5 * pw
    m.mot.emissiveIntensity = 0.1 + 1.5 * pw
    m.mot.emissive.set(S.F < 0 ? '#22d3ee' : '#f97316')
    m.grid.emissiveIntensity = S.dyn ? 0.4 + 1.4 * Math.min(1, -S.F / 400) : 0.05
    smoke.current.forEach((sm, i) => { if (sm) { const t = ((performance.now() / 1500) + i / 6) % 1; sm.position.set(BL * 0.1 + t * 1.2, BY + BH + 0.9 + t * 2.4, 0); const sc = 0.15 + t * 0.5 * S.smoke; sm.scale.setScalar(sc); sm.visible = S.smoke > 0.15 } })
  })
  return (
    <group>
      <LPart id="body" explode={[0, 1.6, 0]}>
        <mesh position={[0, BY + BH / 2, 0]} material={m.body}><boxGeometry args={[BL, BH, v.width]} /></mesh>
      </LPart>
      <LPart id="tank" explode={[0, -0.8, 0]}>
        <mesh position={[0, 0.85, 0]} material={m.tank}><boxGeometry args={[BL * 0.3, 0.55, v.width - 0.5]} /></mesh>
      </LPart>
      <LPart id="engine" explode={[0, 0.8, 0]}>
        <group position={[-BL * 0.12, BY + 1.0, 0]}>
          {[0, 1].flatMap((bank) => Array.from({ length: nCyl }, (_, i) => (
            <group key={`${bank}${i}`} position={[(i - nCyl / 2) * 0.55, 0.6, (bank ? 1 : -1) * 0.45]} rotation={[(bank ? 1 : -1) * 0.5, 0, 0]}>
              <mesh material={m.cyl}><cylinderGeometry args={[0.2, 0.2, 0.9, 14]} /></mesh>
              <mesh ref={(el) => { pistons.current[bank * nCyl + i] = el }} position={[0, 0, 0]} material={m.dark}><cylinderGeometry args={[0.17, 0.17, 0.25, 12]} /></mesh>
            </group>
          )))}
          <mesh position={[0, 0.0, 0]} rotation={[0, 0, Math.PI / 2]} material={m.metal}><cylinderGeometry args={[0.18, 0.18, nCyl * 0.55, 12]} /></mesh>
        </group>
      </LPart>
      <LPart id="turbo" explode={[0, 1.8, 0]}>
        <mesh position={[-BL * 0.12 - nCyl * 0.3 - 0.4, BY + 2.1, 0]} material={m.metal}><cylinderGeometry args={[0.35, 0.35, 0.6, 16]} /></mesh>
      </LPart>
      <LPart id="alternator" explode={[0, 0.6, 1.4]}>
        <mesh ref={alt} position={[BL * 0.16, BY + 1.0, 0]} rotation={[0, 0, Math.PI / 2]} material={m.alt}><cylinderGeometry args={[0.85, 0.85, 1.7, 24]} /></mesh>
      </LPart>
      <LPart id="converter" explode={[0, 0.8, -1.6]}>
        <mesh position={[BL * 0.3, BY + 1.3, 0]} material={m.conv}><boxGeometry args={[1.6, 1.8, v.width - 0.7]} /></mesh>
      </LPart>
      <LPart id="grid" explode={[0, 2.0, 0]}>
        <mesh ref={grid} position={[-BL * 0.34, BY + BH - 0.2, 0]} material={m.grid}><boxGeometry args={[2.4, 0.6, v.width - 0.9]} /></mesh>
        <group ref={fans} position={[-BL * 0.34, BY + BH + 0.2, 0]}>
          {[0, 1, 2].map((k) => <mesh key={k} rotation={[0, (k * Math.PI) / 3, 0]} material={m.fan}><boxGeometry args={[1.6, 0.04, 0.2]} /></mesh>)}
        </group>
      </LPart>
      <LPart id="motors" explode={[0, -1.2, 0]}>
        {motPos.map((x, i) => <mesh key={i} ref={(el) => { mot.current[i] = el }} position={[x, 0.85, 0]} material={m.mot}><boxGeometry args={[0.8, 0.65, 1.2]} /></mesh>)}
      </LPart>
      <LPart id="wheels" explode={[0, -2.2, 0]}>
        {motPos.map((x, i) => (
          <group key={i} ref={(el) => { wheels.current[i] = el }} position={[x, 0.5, 0]}>
            {[-0.72, 0.72].map((z) => <mesh key={z} position={[0, 0, z]} rotation={[Math.PI / 2, 0, 0]} material={m.wheel}><cylinderGeometry args={[0.5, 0.5, 0.14, 24]} /></mesh>)}
            <mesh rotation={[Math.PI / 2, 0, 0]} material={m.metal}><cylinderGeometry args={[0.07, 0.07, 1.7, 8]} /></mesh>
            <mesh position={[0.3, 0, 0.72]} material={m.dark}><boxGeometry args={[0.1, 0.1, 0.16]} /></mesh>
          </group>
        ))}
      </LPart>
      <LPart id="exhaust" explode={[0, 1.4, 0]}>
        {Array.from({ length: 6 }, (_, i) => <mesh key={i} ref={(el) => { smoke.current[i] = el }} material={m.smoke}><sphereGeometry args={[1, 10, 8]} /></mesh>)}
      </LPart>
      <LPart id="cab" explode={[-1.2, 0.4, 0]}>
        <mesh position={[BL / 2 - 0.4, BY + 2.1, 0]} material={m.glass}><boxGeometry args={[0.04, 0.8, v.width - 0.6]} /></mesh>
      </LPart>
      <LPart id="track" explode={[0, -3.0, 0]}>
        {[-0.72, 0.72].map((z) => <mesh key={z} position={[0, 0.0, z]} material={m.rail}><boxGeometry args={[60, 0.15, 0.07]} /></mesh>)}
        <group ref={sleepers}>{Array.from({ length: 100 }, (_, i) => <mesh key={i} position={[(i - 50) * 0.6, -0.12, 0]} material={m.sleeper}><boxGeometry args={[0.25, 0.14, 2.6]} /></mesh>)}</group>
      </LPart>
      <Html position={[0, BY + BH + 1.4, 0]} center><div className="whitespace-nowrap rounded bg-ink-900/80 px-1.5 py-0.5 text-[10.5px] text-slate-400">{document.documentElement.lang === 'en' ? 'locomotive (real size, schematic interior)' : 'קטר (גודל אמיתי, פנים סכמטי)'}</div></Html>
    </group>
  )
}

function DieselHud() {
  const [, tick] = useState(0)
  useEffect(() => { const id = setInterval(() => tick((x) => x + 1), 250); return () => clearInterval(id) }, [])
  const en = document.documentElement.lang === 'en'
  return (
    <div dir="ltr" className="inline-flex flex-wrap gap-3 rounded-lg border border-ink-700 bg-ink-900/85 px-2.5 py-1.5 font-mono text-[11px] text-sky-200">
      <span>{S.v.toFixed(0)} km/h</span>
      <span>{S.rpm.toFixed(0)} rpm ({en ? 'est.' : 'משוער'})</span>
      <span>{S.F.toFixed(0)} kN</span>
      {S.slip && <span className="text-red-400">{en ? 'WHEEL SLIP' : 'החלקת גלגלים'}</span>}
      {S.dyn && <span className="text-cyan-300">{en ? 'DYNAMIC BRAKE' : 'בלימה דינמית'}</span>}
    </div>
  )
}

const ROWS = (rows: SpecRow[]) => rows

export const DIESEL: MachineDef = {
  id: 'diesel-loco',
  category: 'transport',
  icon: 'train',
  name: L('קטר דיזל-חשמלי', 'Diesel-electric locomotive'),
  tagline: L('JT 42BW של רכבת ישראל מול EMD SD70ACe: מהסולר עד הגלגל', 'Israel Railways JT 42BW vs EMD SD70ACe: from diesel to the wheel'),
  systems: [
    { id: 'engine', name: L('מנוע ודלק', 'Engine and fuel'), color: '#f59e0b' },
    { id: 'elec', name: L('הנעה חשמלית', 'Electric drive'), color: '#38bdf8' },
    { id: 'body', name: L('גוף ומסילה', 'Body and track'), color: '#cbd5e1' },
  ],
  parts: [
    { id: 'tank', system: 'engine', name: L('מיכל דלק', 'Fuel tank'), basic: L('מיכל הסולר מתחת לקטר.', 'The diesel tank under the loco.') },
    { id: 'engine', system: 'engine', name: L('מנוע דיזל V', 'V diesel engine'), basic: L('צילינדרים בשתי שורות שמסובבים גל ארכובה.', 'Cylinders in two banks turning a crankshaft.') },
    { id: 'turbo', system: 'engine', name: L('טורבו', 'Turbocharger'), basic: L('דוחס אוויר לצילינדרים.', 'Compresses air into the cylinders.') },
    { id: 'exhaust', system: 'engine', name: L('פליטה', 'Exhaust'), basic: L('גזי הבעירה שיוצאים מהגג.', 'Combustion gases leaving through the roof.') },
    { id: 'alternator', system: 'elec', name: L('אלטרנטור', 'Alternator'), basic: L('הופך את סיבוב המנוע לחשמל.', 'Turns engine rotation into electricity.') },
    { id: 'converter', system: 'elec', name: L('מיישר וממיר', 'Rectifier and inverter'), basic: L('מתאימים את החשמל למנועי המשיכה.', 'Condition power for the traction motors.') },
    { id: 'motors', system: 'elec', name: L('מנועי משיכה', 'Traction motors'), basic: L('מסובבים את הגלגלים.', 'Turn the wheels.') },
    { id: 'grid', system: 'elec', name: L('נגדי בלימה ומאוורר', 'Brake grids and fan'), basic: L('מפזרים חום בבלימה דינמית.', 'Dissipate heat in dynamic braking.') },
    { id: 'wheels', system: 'body', name: L('גלגלים', 'Wheelsets'), basic: L('ארבעה או שישה צירים.', 'Four or six axles.') },
    { id: 'body', system: 'body', name: L('מרכב', 'Body'), basic: L('הקופסה שבה הציוד.', 'The shell holding the equipment.') },
    { id: 'cab', system: 'body', name: L('תא נהג', 'Cab'), basic: L('מקום הנהג.', 'The driver’s position.') },
    { id: 'track', system: 'body', name: L('מסילה', 'Track'), basic: L('מסילה ברוחב 1,435 מ״מ.', 'Standard-gauge 1,435 mm track.') },
  ],
  steps: STEPS,
  cycleSeconds: 46,
  whatIfs: [
    { id: 'slip', name: L('מסילה רטובה: החלקה', 'Wet rail: wheel slip'), focus: ['wheels', 'motors'],
      basic: L('הגלגלים מסתובבים מהר מדי והמשיכה מוגבלת.', 'The wheels spin too fast and traction is capped.'),
      eng: L('המשיכה המרבית = משקל הקטר כפול מקדם הדבקה. ערכי המקדם כאן להמחשה.', 'Maximum traction = loco weight times the adhesion coefficient. Coefficient values here are illustrative.') },
    { id: 'dyn', name: L('בלימה דינמית', 'Dynamic braking'), focus: ['grid', 'motors'],
      basic: L('המנוע עובר לסרק, והמנועים מבלמים ומשחררים חום בגג.', 'The engine drops to idle while the motors brake and shed heat on the roof.'),
      eng: L('אנרגיית התנועה נשרפת כחום בנגדים. בסימולציה כוח הבלימה הוא מודל פשוט להמחשה.', 'Kinetic energy is burnt as heat in the grids. The braking force in the simulation is a simple illustrative model.') },
  ],
  variants: [
    { id: 'jt42bw', name: L('JT 42BW (רכבת ישראל)', 'JT 42BW (Israel Railways)'), real: true, specs: [
      { title: L('נתונים', 'Data'), rows: ROWS([
        { label: L('מנוע וציוד משיכה', 'Engine and traction equipment'), f: pub('EMD 710 + EMD traction equipment', JT) },
        { label: L('קונפיגורציה', 'Configuration'), f: pub('Bo′Bo′ (UIC)', JT) },
        { label: L('אורך / רוחב', 'Length / width'), f: pub('20.46 / 2.85', JT), unit: 'm' },
        { label: L('כמות שנבנתה', 'Built'), f: pub('48', JT) },
        { label: L('רוחב פסים', 'Gauge'), f: pub('1,435', JT), unit: 'mm' },
      ]) },
      { title: L('לא נמצא במקור', 'Not found in a source'), rows: ROWS([
        { label: L('הספק ומשקל', 'Power and weight'), f: est('≈2,200 kW / ≈90 t', L('לא אומת, משמש רק לסימולציה', 'unverified, used only in the simulation')) },
      ]) },
    ] },
    { id: 'sd70ace', name: L('EMD SD70ACe', 'EMD SD70ACe'), real: true, specs: [
      { title: L('נתונים', 'Data'), rows: ROWS([
        { label: L('מנוע', 'Engine'), f: pub('16-710G3C-T2', SD1) },
        { label: L('הספק משיכה', 'Traction power'), f: pub('3,210', SD1), unit: 'kW' },
        { label: L('מהירות מרבית', 'Max speed'), f: pub('113', SD1), unit: 'km/h' },
        { label: L('אורך', 'Length over couplers'), f: pub('22,631', SD1), unit: 'mm' },
        { label: L('משיכה התחלתית / רציפה', 'Starting / continuous effort'), f: pub('191,000 / 157,000', SD3), unit: 'lbf' },
        { label: L('משקל', 'Weight'), f: pub('408,000', SD2), unit: 'lb' },
        { label: L('מנועי משיכה', 'Traction motors'), f: pub('6 × GM A3432', SD2) },
        { label: L('בלימה דינמית', 'Dynamic braking'), f: pub('106,000', SD3), unit: 'lbf' },
      ]) },
    ] },
  ],
  sources: [
    { id: JT, title: 'Wikipedia — Israel Railways JT 42BW (EMD 710 engine, Bo′Bo′, 20.46 m; secondary)', url: 'https://en.wikipedia.org/wiki/Israel_Railways_JT_42BW', accessed: '2026-12-01' },
    { id: ALP, title: 'Railway Gazette — Alstom unveils modular diesel family (GA-3000 for Israel)', url: 'https://railwaygazette.com/news/alstom-unveils-modular-diesel-family/30087.article', accessed: '2026-12-01' },
    { id: GT, title: 'Wikipedia — EMD GT26CW-2 (Israel Railways, V16 645E3; secondary)', url: 'https://en.wikipedia.org/wiki/EMD_GT26CW-2', accessed: '2026-12-01' },
    { id: SD1, title: 'Caterpillar Progress Rail — EMD SD70ACe/LCi technical details', url: 'https://www.caterpillar.com/content/progressrail/en/Segments/Locomotive/Locomotives/FreightLocomotives/SD70ACe-LCi.html', accessed: '2026-12-01' },
    { id: SD2, title: 'The Diesel Shop — EMD SD70ACe data', url: 'https://www.thedieselshop.us/Data%20EMD%20SD70ACe.HTML', accessed: '2026-12-01' },
    { id: SD3, title: 'Trains.com — SD70M-2 / SD70ACe performance specifications', url: 'https://cs.trains.com/trn/f/111/p/493689/editpost.aspx', accessed: '2026-12-01' },
    { id: SD4, title: 'American-Rails — SD70ACe', url: 'https://american-rails.com/sd70ace.html', accessed: '2026-12-01' },
    { id: E710, title: 'Wikipedia — EMD 710 (two-stroke, 11.6 L per cylinder, 900 rpm; secondary)', url: 'https://en.wikipedia.org/wiki/EMD_710', accessed: '2026-12-01' },
    { id: ACH, title: 'Railway Age — A history of AC traction', url: 'https://www.railwayage.com/mechanical/locomotives/a-history-of-ac-traction/', accessed: '2026-12-01' },
    { id: FIR, title: 'Firgelli — Freight locomotive mechanism (diesel-electric traction)', url: 'https://www.firgelliauto.com/es/blogs/mechanisms/freight-locomotive', accessed: '2026-12-01' },
  ],
  params: [{ id: 'notch', name: L('מצערת (נוץ׳ 0 עד 8)', 'Throttle (notch 0–8)'), min: 0, max: 8, step: 1, value: 4, unit: '' }],
  flows: [{ id: 'power', name: L('הספק', 'Power'), color: '#38bdf8' }],
  quiz: [
    { q: L('למה בקטר דיזל-חשמלי אין תיבת הילוכים ישירה?', 'Why does a diesel-electric loco have no direct gearbox?'), options: [L('המנוע מסובב אלטרנטור, והחשמל מניע את הגלגלים', 'The engine spins an alternator and the electricity drives the wheels'), L('כי הוא עובד בקיטור', 'Because it uses steam'), L('כי אין לו גלגלים', 'It has no wheels')], correct: 0, explain: L('השדרה החשמלית נותנת מומנט גבוה מעמידה.', 'The electric transmission provides high torque from standstill.') },
    { q: L('מה קורה לחשמל בבלימה דינמית בקטר דיזל?', 'What happens to the power in diesel dynamic braking?'), options: [L('נשרף כחום בנגדים', 'It is burnt as heat in resistors'), L('חוזר לחוט', 'It returns to the wire'), L('נשמר בסוללה', 'It is stored in a battery')], correct: 0, explain: L('אין חוט עילי, ולכן האנרגיה מתפזרת כחום.', 'There is no overhead wire, so the energy is dissipated as heat.') },
    { q: L('מה היתרון של מנועי משיכה AC?', 'What is the advantage of AC traction motors?'), options: [L('משיכת התנעה גבוהה יותר באותו הספק', 'Higher starting effort at the same power'), L('הם לא צריכים חשמל', 'They need no electricity'), L('הם קלים מאוד', 'They are very light')], correct: 0, explain: L('לפי Railway Age ומקורות היצרן, זה הסיבה לשימוש ב-AC בקטרי משא כבדים.', 'Per Railway Age and manufacturer sources, this is why AC is used on heavy freight locos.') },
    { q: L('כמה צירים יש ל-JT 42BW?', 'How many axles does the JT 42BW have?'), options: [L('ארבעה (Bo′Bo′)', 'Four (Bo′Bo′)'), L('שישה', 'Six'), L('שניים', 'Two')], correct: 0, explain: L('לפי ויקיפדיה, הקונפיגורציה Bo′Bo′ (מקור משני).', 'Per Wikipedia, configuration Bo′Bo′ (secondary source).') },
  ],
  camera: { pos: [16, 5, 15], target: [0, 2.2, 0] },
  Scene: Loco,
  Hud: DieselHud,
  caveat: L('הגיאומטריה הפנימית סכמטית. דינמיקת הרכבת (800 טון מאחור, תנגודת, הדבקה, סל״ד לפי נוץ׳) היא מודל להמחשה. נתוני JT 42BW הם ממקור משני, וחסרים ממנו הספק ומשקל. נתוני SD70ACe ממקורות יצרן ואתרי נתונים.', 'Interior geometry is schematic. Train dynamics (800 t behind, resistance, adhesion, rpm by notch) is an illustrative model. JT 42BW data is from a secondary source and lacks power and weight. SD70ACe data comes from manufacturer and data sites.'),
}
