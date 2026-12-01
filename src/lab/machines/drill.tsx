/**
 * 18 V cordless brushless hammer drill: Makita DHP486, Makita DHP484 and Bosch GSB 18V-90 C.
 * Scene is schematic (tool drawn at ~6x scale). Spec numbers are the manufacturers'; the drilling-depth
 * rate is a RELATIVE illustrative model (rpm, blows/min, bit size), not a measured penetration speed.
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { LPart, mat, Html } from '../kit'
import { useLab } from '../store'
import { pub, est } from '../../machines/types'
import type { MachineDef, LabStep, SpecRow } from '../types'

const MK6 = 'makita-nz-dhp486z', MKC = 'makita-nz-compare', MKD = 'cef-makita-dhp486z', MKR = 'rs-makita-dhp484', MKF = 'farnell-dhp484rtj', MKCZ = 'makita-cz-dhp486', BSM = 'bosch-gsb18v90c-manual', BSP = 'bosch-gsb18v90c-page'
const L = (he: string, en: string) => ({ he, en })

type V = { id: string; rpmLo: number; rpmHi: number; ipm: number; concrete: number; torqueHard: number; color: string; color2: string }
const VAR: Record<string, V> = {
  dhp486: { id: 'dhp486', rpmLo: 550, rpmHi: 2100, ipm: 31500, concrete: 16, torqueHard: 125, color: '#0e7490', color2: '#0f172a' },
  dhp484: { id: 'dhp484', rpmLo: 500, rpmHi: 2000, ipm: 30000, concrete: 13, torqueHard: 54, color: '#0e7490', color2: '#0f172a' },
  bosch: { id: 'bosch', rpmLo: 630, rpmHi: 2100, ipm: 29500, concrete: 13, torqueHard: 64, color: '#1d4ed8', color2: '#0f172a' },
}
const vv = () => VAR[useLab.getState().variant || 'dhp486'] ?? VAR.dhp486

const S = { rpm: 0, ipm: 0, depth: 0, rotor: 0, out: 0, cam: 0, over: false, jam: false, torque: 0 }
const wi = () => useLab.getState().whatIf

function stepSim(dt: number) {
  const s = useLab.getState()
  const k = s.playing ? s.speed : 0
  const v = vv(), p = s.params
  const trig = (p.trigger ?? 60) / 100, hi = (p.gear ?? 2) >= 2, hammer = (p.hammer ?? 1) >= 1, bit = p.bit ?? 8
  S.jam = wi() === 'jam'
  const target = S.jam ? 0 : trig * (hi ? v.rpmHi : v.rpmLo)
  S.rpm += (target - S.rpm) * Math.min(1, dt * 8)
  S.ipm = hammer && !S.jam ? (S.rpm / (hi ? v.rpmHi : v.rpmLo)) * v.ipm * (trig > 0 ? 1 : 0) : 0
  S.over = bit > v.concrete
  S.torque = S.jam ? v.torqueHard : trig * v.torqueHard * (hi ? 0.35 : 1)
  S.out += (S.rpm / 60) * Math.PI * 2 * dt * k
  S.rotor += (S.rpm / 60) * Math.PI * 2 * dt * k * 0.35
  S.cam += (S.ipm / 60) * 0.02 * dt * k
  // RELATIVE depth model (mm per second, illustrative): depends on blows rate, rpm, and bit size
  if (S.ipm > 0 && wi() !== 'wood' && !S.jam) {
    const rate = 1.2 * (S.ipm / 30000) * (0.4 + 0.6 * (S.rpm / 2100)) * (8 / bit) * (S.over ? 0.25 : 1)
    S.depth = Math.min(70, S.depth + rate * dt * k)
  }
}

const STEPS: LabStep[] = [
  { id: 'trigger', at: 0, name: L('הדק ובקר אלקטרוני', 'Trigger and electronic controller'), focus: ['battery', 'controller'],
    basic: L('הלחיצה על ההדק קובעת כמה זרם עובר מהסוללה אל המנוע. ככל שלוחצים חזק יותר, הוא מסתובב מהר יותר.', 'The trigger sets how much current goes from the battery to the motor. Press harder, it spins faster.'),
    eng: L('מקדחה ללא מברשות משתמשת בבקר אלקטרוני ולא באשת פחם. הבקר ממתג את סלילי המנוע לפי מיקום הרוטור, ובו גם מגביל זרם והגנת סוללה.', 'A brushless drill uses an electronic controller instead of carbon brushes. The controller switches the motor windings according to rotor position and also handles current limiting and battery protection.') },
  { id: 'motor', at: 0.15, name: L('מנוע ללא מברשות', 'Brushless motor'), focus: ['motor'],
    basic: L('מגנטים בתוך המנוע מסתובבים בין סלילים, והבקר מפעיל את הסלילים בזה אחר זה.', 'Magnets inside the motor spin between coils, and the controller energises the coils in turn.'),
    eng: L('בלי מברשות אין חיכוך ובלאי, ולכן היעילות גבוהה יותר והמנוע קטן יותר. אני מציג את מבנה המנוע באופן סכמטי, לא את הדגם המדויק.', 'With no brushes there is no sliding contact or wear, so efficiency is higher and the motor can be smaller. The motor structure shown is schematic, not the exact motor of any model.') },
  { id: 'gearbox', at: 0.3, name: L('תיבת הילוכים דו-מהירותית', 'Two-speed gearbox'), focus: ['gearbox'],
    basic: L('תיבת גלגלי שיניים מורידה את מהירות המנוע ומגדילה את הכוח. מתג בצד בוחר מהירות נמוכה לכוח גדול או גבוהה למקדחה מהירה.', 'A gearbox reduces motor speed and multiplies force. A switch on top picks low gear for force or high gear for fast drilling.'),
    eng: L('הדגמים כאן מדווחים על שני טווחי מהירות: למשל 0 עד 550 ו-0 עד 2,100 סל״ד ב-Makita DHP486, ו-0 עד 630 ו-0 עד 2,100 ב-Bosch. הנעת מצב נמוך נותנת מומנט גבוה יותר באותו זרם.', 'These models list two speed ranges: for example 0–550 and 0–2,100 rpm on the Makita DHP486, and 0–630 and 0–2,100 on the Bosch. Low gear gives more torque for the same motor current.') },
  { id: 'clutch', at: 0.45, name: L('מצמד מומנט (21 הגדרות)', 'Torque clutch (21 settings)'), focus: ['clutch'],
    basic: L('טבעת עם מספרים קובעת כמה חזק הברגה מתהדקת לפני שהמצמד "מדלג" ועוצר.', 'A numbered ring sets how hard a screw is driven before the clutch "clicks" and stops.'),
    eng: L('ל-Makita DHP486 ול-Bosch GSB 18V-90 C יש 21 הגדרות מומנט. הערך הרך והקשיח (למשל 36 ו-64 Nm ב-Bosch) הם מומנט הברגה מרבי בחיבור רך או קשה.', 'The Makita DHP486 and the Bosch GSB 18V-90 C both have 21 torque settings. The soft and hard values (for example 36 and 64 Nm on the Bosch) are maximum fastening torque on a soft or a hard joint.') },
  { id: 'hammer', at: 0.6, name: L('מנגנון פטיש', 'Hammer mechanism'), focus: ['hammer'],
    basic: L('שני דיסקיות משוננות מחליקות זו על זו, והציר מקבל עשרות אלפי דפיקות קטנות בדקה. כך אפשר לקדוח בבטון.', 'Two toothed discs ratchet over each other, giving the spindle tens of thousands of small blows a minute. That is how it drills concrete.'),
    eng: L('קצב הדפיקות מדווח כ-0 עד 31,500 לדקה ב-DHP486, 30,000 ב-DHP484 ו-29,500 ב-Bosch. בניגוד לפטישון SDS, המקדחה הזו אינה מכה מחסנית שנעה קדימה, ולכן היכולת בבטון קטנה: 13 עד 16 מ״מ.', 'Blow rate is listed as up to 31,500 per minute on the DHP486, 30,000 on the DHP484 and 29,500 on the Bosch. Unlike an SDS rotary hammer there is no moving piston, which is why concrete capacity is modest: 13 to 16 mm.') },
  { id: 'chuck', at: 0.75, name: L('ראש מהדק ומקדח', 'Chuck and bit'), focus: ['chuck', 'bit'],
    basic: L('הראש תופס את המקדח. מקדח לבטון הוא בעל קצה קשה מקרביד.', 'The chuck grips the bit. A masonry bit has a hard carbide tip.'),
    eng: L('קיבולת הראש 1.5 עד 13 מ״מ בכל הדגמים. קיבולת קדיחה בבטון: 16 מ״מ ב-DHP486, 13 מ״מ ב-DHP484 וב-Bosch.', 'Chuck capacity is 1.5–13 mm on all three. Concrete drilling capacity is 16 mm on the DHP486 and 13 mm on the DHP484 and Bosch.') },
  { id: 'drill', at: 0.88, name: L('קדיחה בבטון', 'Drilling concrete'), focus: ['bit', 'block'],
    basic: L('המקדח מסתובב ובו בזמן דופק, והבטון מתפורר והחור העמוק גדל.', 'The bit spins and hammers at once; the concrete crumbles and the hole gets deeper.'),
    eng: L('העומק כאן הוא יחסי ומודל להמחשה: הוא גדל עם קצב הדפיקות והסל״ד ויורד עם קוטר המקדח. אינו מדידה של קצב חדירה של דגם מסוים.', 'Depth here is a relative illustrative model: it rises with blow rate and rpm and falls with bit diameter. It is not a measured penetration rate for any model.') },
]

function Drill() {
  const v = vv()
  const out = useRef<THREE.Group>(null), rotor = useRef<THREE.Group>(null), camA = useRef<THREE.Group>(null), camB = useRef<THREE.Group>(null), planet = useRef<THREE.Group>(null), hole = useRef<THREE.Mesh>(null), bitG = useRef<THREE.Group>(null), clutchR = useRef<THREE.Mesh>(null)
  const m = useMemo(() => ({
    body: mat.paint(v.color), dark: mat.paint(v.color2), glass: mat.glass('#9fc7e6', 0.12), metal: mat.metal('#aeb8c6', 0.35, 0.8), mag: mat.paint('#ef4444'), copper: mat.copper(), rubber: mat.rubber(),
    block: mat.paint('#6b7280'), bat: mat.paint('#1f2937'), led: new THREE.MeshStandardMaterial({ color: '#22c55e', emissive: '#22c55e', emissiveIntensity: 0.6 }), gear: mat.metal('#d1b25a', 0.4, 0.7),
    hole: mat.paint('#0b0f14'),
  }), [v.color, v.color2])
  useFrame((_, dt) => {
    stepSim(dt)
    if (out.current) out.current.rotation.x = S.out
    if (rotor.current) rotor.current.rotation.x = S.rotor
    if (planet.current) planet.current.rotation.x = S.out * 0.5
    if (camA.current) camA.current.rotation.x = S.out
    if (camB.current) { camB.current.rotation.x = S.out; camB.current.position.x = 0.012 * Math.max(0, Math.sin(S.cam * 400)) * (S.ipm > 0 ? 1 : 0) }
    if (bitG.current) { bitG.current.rotation.x = S.out; bitG.current.position.x = 0.012 * Math.max(0, Math.sin(S.cam * 400)) * (S.ipm > 0 ? 1 : 0) }
    if (hole.current) { const hl = Math.max(0.001, S.depth / 100); hole.current.scale.y = hl; hole.current.position.x = 1.35 + hl / 2 }
    if (clutchR.current) clutchR.current.rotation.x = S.jam ? Math.sin(performance.now() / 40) * 0.2 : 0
  })
  const tx = 1.35 // block front face x
  return (
    <group scale={1} position={[-0.4, 0.3, 0]}>
      <LPart id="housing" explode={[0, 0.9, 0]}>
        <mesh position={[0, 0.12, 0]} material={m.glass}><boxGeometry args={[1.5, 0.34, 0.34]} /></mesh>
        <mesh position={[-0.2, -0.35, 0]} rotation={[0, 0, 0.12]} material={m.glass}><boxGeometry args={[0.34, 0.7, 0.3]} /></mesh>
      </LPart>
      <LPart id="battery" explode={[-0.3, -0.7, 0]}>
        <mesh position={[-0.28, -0.82, 0]} material={m.bat}><boxGeometry args={[0.6, 0.3, 0.42]} /></mesh>
        <mesh position={[-0.28, -0.66, 0.22]} material={m.led}><boxGeometry args={[0.2, 0.03, 0.02]} /></mesh>
      </LPart>
      <LPart id="controller" explode={[-0.4, -0.2, 0.5]}>
        <mesh position={[-0.28, -0.52, 0.0]} material={m.mag}><boxGeometry args={[0.2, 0.18, 0.2]} /></mesh>
        <mesh position={[-0.05, -0.28, 0.16]} material={m.dark}><boxGeometry args={[0.06, 0.12, 0.08]} /></mesh>
      </LPart>
      <LPart id="motor" explode={[-0.6, 0.3, 0]}>
        <mesh position={[-0.55, 0.12, 0]} rotation={[0, 0, Math.PI / 2]} material={m.copper}><cylinderGeometry args={[0.14, 0.14, 0.42, 20, 1, true]} /></mesh>
        <group ref={rotor} position={[-0.55, 0.12, 0]}>
          <mesh rotation={[0, 0, Math.PI / 2]} material={m.mag}><cylinderGeometry args={[0.08, 0.08, 0.42, 14]} /></mesh>
          {[0, 1, 2, 3].map((k) => <mesh key={k} position={[0, Math.cos((k * Math.PI) / 2) * 0.1, Math.sin((k * Math.PI) / 2) * 0.1]} material={m.metal}><boxGeometry args={[0.4, 0.035, 0.035]} /></mesh>)}
        </group>
      </LPart>
      <LPart id="gearbox" explode={[-0.2, 0.5, 0]}>
        <mesh position={[-0.12, 0.12, 0]} rotation={[0, 0, Math.PI / 2]} material={m.metal}><cylinderGeometry args={[0.15, 0.15, 0.22, 20, 1, true]} /></mesh>
        <group ref={planet} position={[-0.12, 0.12, 0]}>{[0, 1, 2].map((k) => <mesh key={k} position={[0, Math.cos((k * 2 * Math.PI) / 3) * 0.08, Math.sin((k * 2 * Math.PI) / 3) * 0.08]} rotation={[0, 0, Math.PI / 2]} material={m.gear}><cylinderGeometry args={[0.04, 0.04, 0.18, 10]} /></mesh>)}</group>
      </LPart>
      <LPart id="clutch" explode={[0, 0.7, 0.4]}>
        <mesh ref={clutchR} position={[0.1, 0.12, 0]} rotation={[0, 0, Math.PI / 2]} material={m.dark}><cylinderGeometry args={[0.19, 0.19, 0.1, 24]} /></mesh>
        {Array.from({ length: 21 }, (_, i) => <mesh key={i} position={[0.1, 0.12 + Math.cos((i / 21) * Math.PI * 2) * 0.195, Math.sin((i / 21) * Math.PI * 2) * 0.195]} material={m.metal}><boxGeometry args={[0.1, 0.012, 0.012]} /></mesh>)}
      </LPart>
      <LPart id="hammer" explode={[0.2, 0.7, 0]}>
        <group ref={camA} position={[0.32, 0.12, 0]}><mesh rotation={[0, 0, Math.PI / 2]} material={m.gear}><cylinderGeometry args={[0.12, 0.12, 0.04, 20]} /></mesh></group>
        <group ref={camB} position={[0.37, 0.12, 0]}><mesh rotation={[0, 0, Math.PI / 2]} material={m.metal}><cylinderGeometry args={[0.12, 0.12, 0.04, 20]} /></mesh></group>
      </LPart>
      <LPart id="chuck" explode={[0.5, 0.4, 0]}>
        <group ref={out} position={[0.62, 0.12, 0]}>
          <mesh rotation={[0, 0, Math.PI / 2]} material={m.dark}><cylinderGeometry args={[0.14, 0.12, 0.26, 20]} /></mesh>
          {[0, 1, 2].map((k) => <mesh key={k} position={[0.16, Math.cos((k * 2 * Math.PI) / 3) * 0.05, Math.sin((k * 2 * Math.PI) / 3) * 0.05]} material={m.metal}><boxGeometry args={[0.1, 0.02, 0.02]} /></mesh>)}
        </group>
      </LPart>
      <LPart id="bit" explode={[0.8, 0.4, 0]}>
        <group ref={bitG} position={[0.82, 0.12, 0]}>
          <mesh position={[0.35, 0, 0]} rotation={[0, 0, Math.PI / 2]} material={m.metal}><cylinderGeometry args={[0.025, 0.025, 0.8, 8]} /></mesh>
          {Array.from({ length: 10 }, (_, i) => <mesh key={i} position={[0.1 + i * 0.07, 0, 0]} rotation={[i * 0.6, 0, 0]} material={m.metal}><boxGeometry args={[0.03, 0.06, 0.012]} /></mesh>)}
          <mesh position={[0.77, 0, 0]} material={m.gear}><boxGeometry args={[0.05, 0.05, 0.03]} /></mesh>
        </group>
      </LPart>
      <LPart id="block" explode={[0.8, 0, 0]}>
        <mesh position={[tx + 0.4, 0.12, 0]} material={m.block}><boxGeometry args={[0.8, 0.9, 0.9]} /></mesh>
        <mesh ref={hole} rotation={[0, 0, Math.PI / 2]} position={[tx, 0.12, 0]} material={m.hole}><cylinderGeometry args={[0.04, 0.04, 1, 12]} /></mesh>
      </LPart>
      <Html position={[0.5, 1.1, 0]} center><div className="whitespace-nowrap rounded bg-ink-900/80 px-1.5 py-0.5 text-[10.5px] text-slate-400">{document.documentElement.lang === 'en' ? 'drill (schematic, enlarged)' : 'מקדחה (סכמטי, מוגדל)'}</div></Html>
    </group>
  )
}

function DrillHud() {
  const [, tick] = useState(0)
  useEffect(() => { const id = setInterval(() => tick((x) => x + 1), 250); return () => clearInterval(id) }, [])
  const en = document.documentElement.lang === 'en'
  return (
    <div dir="ltr" className="inline-flex flex-wrap gap-3 rounded-lg border border-ink-700 bg-ink-900/85 px-2.5 py-1.5 font-mono text-[11px] text-sky-200">
      <span>{S.rpm.toFixed(0)} rpm</span>
      <span>{S.ipm.toFixed(0)} ipm</span>
      <span>{en ? 'depth' : 'עומק'} {S.depth.toFixed(1)} mm ({en ? 'relative' : 'יחסי'})</span>
      {S.over && <span className="text-orange-300">{en ? 'OVER RATED CAPACITY' : 'מעל הקיבולת המוצהרת'}</span>}
      {S.jam && <span className="text-red-400">{en ? 'BIT JAMMED' : 'המקדח תקוע'}</span>}
    </div>
  )
}

const ROWS = (rows: SpecRow[]) => rows
const unitless = ''

export const DRILL: MachineDef = {
  id: 'drill',
  category: 'tools',
  icon: 'drill',
  name: L('מקדחה אלחוטית ללא מברשות', 'Cordless brushless drill'),
  tagline: L('Makita DHP486 ו-DHP484 מול Bosch GSB 18V-90 C: מנוע, הילוכים, מצמד ופטיש', 'Makita DHP486 and DHP484 vs Bosch GSB 18V-90 C: motor, gears, clutch and hammer'),
  systems: [
    { id: 'power', name: L('חשמל', 'Electrical'), color: '#f59e0b' },
    { id: 'mech', name: L('מכניקה', 'Mechanics'), color: '#38bdf8' },
    { id: 'work', name: L('עבודה', 'Work'), color: '#a3a3a3' },
  ],
  parts: [
    { id: 'battery', system: 'power', name: L('סוללה 18V', '18 V battery'), basic: L('מאגר החשמל של המקדחה.', 'The drill’s energy store.') },
    { id: 'controller', system: 'power', name: L('בקר ומתג', 'Controller and trigger'), basic: L('קובע כמה זרם עובר למנוע.', 'Decides how much current reaches the motor.') },
    { id: 'motor', system: 'power', name: L('מנוע ללא מברשות', 'Brushless motor'), basic: L('מגנטים מסתובבים בין סלילים.', 'Magnets spinning between coils.') },
    { id: 'gearbox', system: 'mech', name: L('תיבת הילוכים', 'Gearbox'), basic: L('מורידה סל״ד ומגדילה כוח.', 'Lowers rpm, raises force.') },
    { id: 'clutch', system: 'mech', name: L('מצמד מומנט', 'Torque clutch'), basic: L('מגביל את הכוח בהברגה.', 'Limits force when driving screws.') },
    { id: 'hammer', system: 'mech', name: L('מנגנון פטיש', 'Hammer mechanism'), basic: L('שני דיסקיות משוננות שמייצרות דפיקות.', 'Two toothed discs that create blows.') },
    { id: 'chuck', system: 'work', name: L('ראש מהדק', 'Chuck'), basic: L('אוחז במקדח.', 'Holds the bit.') },
    { id: 'bit', system: 'work', name: L('מקדח', 'Drill bit'), basic: L('הכלי שחותך או מפורר את החומר.', 'The tool that cuts or crumbles the material.') },
    { id: 'block', system: 'work', name: L('בלוק בטון', 'Concrete block'), basic: L('החומר שקודחים בו.', 'The material being drilled.') },
    { id: 'housing', system: 'work', name: L('מעטפת', 'Housing'), basic: L('גוף המקדחה.', 'The tool body.') },
  ],
  steps: STEPS,
  cycleSeconds: 40,
  whatIfs: [
    { id: 'jam', name: L('המקדח נתקע', 'Bit jams'), focus: ['clutch', 'motor', 'bit'],
      basic: L('המקדח נתקע בחור. המנוע עוצר, והמצמד נשמע כמו "טרטור".', 'The bit jams in the hole. The motor stops and the clutch ratchets.'),
      eng: L('בחיים האמיתיים המומנט עולה בחדות והבקר מגביל זרם או עוצר כדי להגן על המשתמש והמנוע. כאן מוצגת רק עצירת הסיבוב.', 'In real life torque spikes and the controller limits current or cuts out to protect user and motor. Here only the stall is shown.') },
    { id: 'wood', name: L('מקדח עץ בבטון', 'Wood bit in concrete'), focus: ['bit', 'block'],
      basic: L('מקדח עץ לא מתאים לבטון: אין התקדמות.', 'A wood bit is wrong for concrete: no progress.'),
      eng: L('בבטון נדרש מקדח עם קצה קרביד. במודל, עומק החור אינו גדל עם מקדח שגוי.', 'Concrete needs a carbide-tipped bit. In the model the hole does not deepen with the wrong bit.') },
  ],
  variants: [
    { id: 'dhp486', name: L('Makita DHP486', 'Makita DHP486'), real: true, specs: [
      { title: L('נתוני יצרן', 'Manufacturer data'), rows: ROWS([
        { label: L('מהירות ללא עומס (נמוך / גבוה)', 'No-load speed (Lo / Hi)'), f: pub('0–550 / 0–2,100', MKD), unit: 'rpm' },
        { label: L('קצב דפיקות', 'Impact rate'), f: pub('0–31,500', MK6), unit: 'ipm' },
        { label: L('מומנט הברגה מרבי', 'Max fastening torque'), f: pub('125', MKC), unit: 'Nm' },
        { label: L('קיבולת בבטון / פלדה / עץ', 'Concrete / steel / wood'), f: pub('16 / 13 / 76', MK6), unit: 'mm' },
        { label: L('הגדרות מומנט', 'Torque settings'), f: pub('21', MKCZ) },
      ]) },
    ] },
    { id: 'dhp484', name: L('Makita DHP484', 'Makita DHP484'), real: true, specs: [
      { title: L('נתוני יצרן', 'Manufacturer data'), rows: ROWS([
        { label: L('מהירות ללא עומס (נמוך / גבוה)', 'No-load speed (Lo / Hi)'), f: pub('0–500 / 0–2,000', MKR), unit: 'rpm' },
        { label: L('קצב דפיקות', 'Impact rate'), f: pub('0–30,000', MKF), unit: 'ipm' },
        { label: L('מומנט הברגה (קשה / רך)', 'Fastening torque (hard / soft)'), f: pub('54 / 30', MKF), unit: 'Nm' },
        { label: L('קיבולת בבטון / פלדה / עץ', 'Concrete / steel / wood'), f: pub('13 / 13 / 38', MKF), unit: 'mm' },
        { label: L('משקל', 'Weight'), f: pub('1.8', MKF), unit: 'kg' },
      ]) },
    ] },
    { id: 'bosch', name: L('Bosch GSB 18V-90 C', 'Bosch GSB 18V-90 C'), real: true, specs: [
      { title: L('נתוני יצרן', 'Manufacturer data'), rows: ROWS([
        { label: L('מהירות ללא עומס (נמוך / גבוה)', 'No-load speed (Lo / Hi)'), f: pub('0–630 / 0–2,100', BSM), unit: 'rpm' },
        { label: L('קצב דפיקות', 'Impact rate'), f: pub('0–29,500', BSM), unit: 'ipm' },
        { label: L('מומנט (רך / קשה)', 'Torque (soft / hard)'), f: pub('36 / 64', BSM), unit: 'Nm' },
        { label: L('קיבולת: עץ / פלדה / בנייה', 'Capacity: wood / steel / masonry'), f: pub('68 / 13 / 13', BSM), unit: 'mm' },
        { label: L('משקל', 'Weight'), f: pub('1.55–2.55', BSM, L('לפי הסוללה', 'depending on battery')), unit: 'kg' },
        { label: L('הגדרות מומנט', 'Torque settings'), f: pub('21', BSP) },
      ]) },
      { title: L('הערכות', 'Estimates'), rows: ROWS([{ label: L('מבנה המנוע בסצנה', 'Motor layout in the scene'), f: est(unitless || 'schematic', L('אינו הדגם המדויק', 'not the exact motor')) }]) },
    ] },
  ],
  sources: [
    { id: MK6, title: 'Makita NZ — DHP486Z (concrete 16 mm, 0–31,500 ipm)', url: 'https://www.makita.co.nz/products/model/DHP486', accessed: '2026-11-30' },
    { id: MKC, title: 'Makita NZ — Hammer drills comparison (max fastening torque)', url: 'https://www.makita.co.nz/products/compare/cordless/drilling-hammer/', accessed: '2026-11-30' },
    { id: MKD, title: 'CEF — Makita DHP486Z datasheet (no-load speeds)', url: 'https://assets.cef.co.uk/downloads/pdg/makita_dhp486z_datasheet/makita_dhp486z_datasheet.pdf', accessed: '2026-11-30' },
    { id: MKCZ, title: 'Makita CZ — DHP486 catalogue', url: 'https://katalog.makita.cz/priloha.php?ak=1261149', accessed: '2026-11-30' },
    { id: MKR, title: 'RS — Makita DHP484 datasheet (rpm, 54/30 Nm)', url: 'https://docs.rs-online.com/ee03/A700000016156488.pdf', accessed: '2026-11-30' },
    { id: MKF, title: 'Farnell — Makita DHP484RTJ datasheet (ipm, weight, capacities)', url: 'https://www.farnell.com/datasheets/2574985.pdf', accessed: '2026-11-30' },
    { id: BSM, title: 'Bosch — GSB 18V-90 C technical data (manual)', url: 'https://bosch-professional.com/manuals/professional/be/nl/online-manual/200428946/en-GB/9608033291.html', accessed: '2026-11-30' },
    { id: BSP, title: 'Bosch Professional — GSB 18V-90 C product page', url: 'https://www.bosch-professional.com/om/en/products/gsb-18v-90-c-06019K6100', accessed: '2026-11-30' },
  ],
  params: [
    { id: 'trigger', name: L('לחיצת הדק', 'Trigger'), min: 0, max: 100, step: 5, value: 60, unit: '%' },
    { id: 'gear', name: L('הילוך (1 נמוך, 2 גבוה)', 'Gear (1 low, 2 high)'), min: 1, max: 2, step: 1, value: 2, unit: '' },
    { id: 'hammer', name: L('פטיש (0 כבוי, 1 דולק)', 'Hammer (0 off, 1 on)'), min: 0, max: 1, step: 1, value: 1, unit: '' },
    { id: 'bit', name: L('קוטר מקדח', 'Bit diameter'), min: 4, max: 20, step: 1, value: 8, unit: 'mm' },
  ],
  flows: [{ id: 'power', name: L('חשמל', 'Power'), color: '#f59e0b' }],
  quiz: [
    { q: L('מה היתרון של מנוע ללא מברשות?', 'What is the advantage of a brushless motor?'), options: [L('אין חיכוך ובלאי של מברשות', 'No brush friction or wear'), L('הוא זול יותר תמיד', 'It is always cheaper'), L('הוא לא צריך סוללה', 'It needs no battery')], correct: 0, explain: L('הבקר האלקטרוני מחליף את המברשות, ולכן היעילות עולה והבלאי יורד.', 'An electronic controller replaces the brushes, raising efficiency and cutting wear.') },
    { q: L('מה עושה מצב הילוך נמוך?', 'What does low gear do?'), options: [L('מוריד סל״ד ומגדיל מומנט', 'Lowers rpm and raises torque'), L('מגדיל סל״ד', 'Raises rpm'), L('מכבה את המנוע', 'Stops the motor')], correct: 0, explain: L('תיבת ההילוכים מחליפה מהירות במומנט.', 'The gearbox trades speed for torque.') },
    { q: L('איך מקדחה אלחוטית מבצעת "פטיש"?', 'How does a cordless drill do "hammer"?'), options: [L('דיסקיות משוננות שמחליקות זו על זו', 'Toothed discs ratcheting over each other'), L('בוכנה כמו בפטישון SDS', 'A piston like an SDS hammer'), L('המנוע מתנגש', 'The motor collides')], correct: 0, explain: L('הדפיקות קטנות ותכופות, ולכן היכולת בבטון מוגבלת.', 'Blows are small and frequent, so concrete capacity is limited.') },
    { q: L('מהי קיבולת הבטון המוצהרת של ה-Makita DHP486?', 'What is the Makita DHP486’s rated concrete capacity?'), options: [L('16 מ״מ', '16 mm'), L('8 מ״מ', '8 mm'), L('30 מ״מ', '30 mm')], correct: 0, explain: L('לפי אתר Makita. ה-DHP484 וה-Bosch מדווחים על 13 מ״מ.', 'Per Makita’s site. The DHP484 and Bosch list 13 mm.') },
  ],
  camera: { pos: [1.0, 1.0, 3.6], target: [0.7, 0.25, 0] },
  Scene: Drill,
  Hud: DrillHud,
  caveat: L('הסצנה סכמטית. המספרים בכרטיס הנתונים הם של היצרנים. העומק שבתרחיש הוא מודל יחסי להמחשה, לא קצב חדירה שנמדד לדגם כלשהו. זה לא מבחן מוצר.', 'Scene is schematic. Spec-sheet numbers are the manufacturers’. The scenario depth is a relative illustrative model, not a measured penetration rate for any model. This is not a product test.'),
}
