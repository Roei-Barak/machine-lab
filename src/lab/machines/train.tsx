/**
 * 25 kV 50 Hz electric locomotive: Bombardier/Alstom TRAXX AC (Israel Railways) and Siemens Vectron AC.
 * Real-metre cutaway of the loco; a lumped longitudinal dynamics model drives speed, power and regeneration.
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { LPart, mat, Html } from '../kit'
import { useLab } from '../store'
import { pub } from '../../machines/types'
import type { MachineDef, LabStep, SpecRow } from '../types'

const SIE = 'siemens-vectron-datasheet', SIT = 'siemens-vectron-technik', AKI = 'akiem-br185', AKM = 'akiem-br186', RT = 'railtech-isr-traxx', RG = 'railgazette-isr-traxx', RG2 = 'railgazette-isr-electrification', ISRD = 'siemens-desiro-israel', EPFL = 'epfl-traction', EPFL2 = 'epfl-induction', PAT = 'us6523654', WIKIE = 'wikipedia-electric-locomotive'
const L = (he: string, en: string) => ({ he, en })

type V = { id: string; P: number; F0: number; mass: number; vmax: number; len: number; color: string }
const VAR: Record<string, V> = {
  traxx: { id: 'traxx', P: 5600, F0: 300, mass: 84, vmax: 160, len: 18.9, color: '#b91c1c' },
  vectron: { id: 'vectron', P: 6400, F0: 320, mass: 87, vmax: 160, len: 18.98, color: '#e5e7eb' },
}
const vid = () => VAR[useLab.getState().variant || 'traxx'] ?? VAR.traxx
const TRAIN_T = 400 // coaches behind the loco, tonnes (illustrative)

const S = { v: 0, x: 0, F: 0, P: 0, regen: 0, slip: false, pan: 1 }
const wi = () => useLab.getState().whatIf

function stepSim(dt: number) {
  const s = useLab.getState()
  const dts = dt * (s.playing ? s.speed : 0)
  if (dts <= 0) return
  const v = vid(), th = (s.params.throttle ?? 40) / 100
  const power = wi() === 'pantodown' ? 0 : 1
  S.pan += ((wi() === 'pantodown' ? 0 : 1) - S.pan) * Math.min(1, dts * 6)
  const vms = S.v / 3.6
  const mu = wi() === 'slip' ? 0.15 : 0.3
  const adh = mu * v.mass * 1000 * 9.81 / 1000 // kN available
  let F = 0
  if (th >= 0) { F = Math.min(v.F0 * th, v.P * th / Math.max(vms, 1)) * power; if (F > adh) { F = adh; S.slip = true } else S.slip = false }
  else { F = -Math.min(240 * -th, v.P * -th / Math.max(vms, 1)) ; S.slip = false }
  const mTot = (v.mass + TRAIN_T) * 1000
  const R = (3000 + 90 * vms + 7 * vms * vms) // N, Davis-type illustrative
  const a = (F * 1000 - R * (S.v > 0.01 ? 1 : 0)) / mTot
  const sub = 4
  for (let i = 0; i < sub; i++) { S.v = Math.max(0, Math.min(v.vmax, S.v + a * 3.6 * (dts / sub))) }
  S.x += (S.v / 3.6) * dts
  S.F = F
  S.P = (F * (S.v / 3.6))
  S.regen = F < 0 && power ? -S.P : 0
}

const STEPS: LabStep[] = [
  { id: 'pantograph', at: 0, name: L('פנטוגרף: תפיסת זרם', 'Pantograph: collecting current'), focus: ['pantograph', 'catenary'],
    basic: L('זרוע על הגג נלחצת כלפי מעלה אל חוט החשמל שמעל המסילה ולוקחת ממנו זרם ל-25,000 וולט.', 'An arm on the roof presses up against the overhead wire and takes current at 25,000 volts.'),
    eng: L('המסילה מוזנת ב-25 קילו-וולט, 50 הרץ, זרם חילופין חד-פאזי. הרשת בישראל מחושמלת ב-25 kV 50 Hz. הפנטוגרף שומר מגע רצוף עם החוט, והזרם חוזר דרך הגלגלים והמסילה.', 'The line is fed at 25 kV, 50 Hz single-phase AC, the system used in Israel’s electrification. The pantograph keeps continuous contact with the wire and current returns through the wheels and rails.') },
  { id: 'breaker', at: 0.14, name: L('מפסק ראשי', 'Main circuit breaker'), focus: ['breaker'],
    basic: L('מפסק חשמלי חזק בגג מנתק את הקטר מהרשת מיד אם יש תקלה.', 'A heavy-duty switch on the roof disconnects the loco from the wire instantly in a fault.'),
    eng: L('המפסק מאפשר לנתק את השנאי מהמתח גם כשהפנטוגרף עדיין מורם. בחיבור משתמשים בבקרה שמגבילה זרם התנעה בשנאי.', 'The breaker isolates the transformer from line voltage even with the pantograph raised. Connection uses a controlled sequence that limits transformer inrush current.') },
  { id: 'transformer', at: 0.28, name: L('שנאי ראשי: הורדת מתח', 'Main transformer: stepping down'), focus: ['transformer'],
    basic: L('השנאי הכבד מוריד את המתח מ-25,000 וולט לכמה אלפי וולט בלבד.', 'The heavy transformer steps the voltage down from 25,000 volts to a few thousand.'),
    eng: L('המתח הנמוך מזין את ממיר המשיכה ואת הספקי העזר. בשנאי יש גם סלילי הזנה לחימום קרונות הנוסעים בחלק מהדגמים (למשל 1,500 וולט במקרה של וקטרון).', 'The lower voltage feeds the traction converter and auxiliaries. The transformer also has train-supply windings for coaches on some models (for example 1,500 V on the Vectron).') },
  { id: 'rectifier', at: 0.42, name: L('מיישר ומעגל DC', 'Rectifier and DC link'), focus: ['converter'],
    basic: L('האלקטרוניקה הופכת את זרם החילופין לזרם ישר ומאחסנת אותו במעגל ביניים קבוע.', 'Power electronics turn the AC into DC and hold it in a steady intermediate circuit.'),
    eng: L('המיישר הוא שלב רב-רבעוני (PWM): הוא יכול להזרים הספק גם לכיוון ההפוך, ולכן אפשר להחזיר אנרגיה לרשת בבלימה. במעגל הביניים קבלים שמייצבים את המתח.', 'The rectifier is a four-quadrant PWM stage: power can also flow the other way, which is what lets braking energy return to the line. Capacitors in the DC link stabilise the voltage.') },
  { id: 'inverter', at: 0.56, name: L('ממיר: תדר ומתח משתנים', 'Inverter: variable frequency'), focus: ['converter', 'motors'],
    basic: L('אלקטרוניקה אחרת יוצרת זרם תלת-פאזי שהתדר שלו משתנה ושולטת כך במהירות המנועים.', 'More electronics create three-phase current whose frequency varies, which sets motor speed.'),
    eng: L('המנועים אסינכרוניים תלת-פאזיים. כשתדר הממיר גבוה מסיבוב המנוע, המנוע מניע; כשהוא נמוך, המנוע הופך למחולל. זה אותו מערך חומרה בשני המצבים.', 'The motors are three-phase asynchronous machines. When converter frequency is above the rotor speed the machine drives; below it, it generates. Same hardware in both modes.') },
  { id: 'motors', at: 0.7, name: L('מנועי משיכה וגלגלים', 'Traction motors and wheels'), focus: ['motors', 'wheels'],
    basic: L('ארבעה מנועים, אחד לכל זוג גלגלים, מסובבים את הגלגלים דרך תיבת הילוכים ומושכים את הרכבת.', 'Four motors, one per wheelset, turn the wheels through a gearbox and pull the train.'),
    eng: L('המשיכה נקבעת על ידי הכוח המרבי (בזינוק) ועל ידי ההספק: כוח = הספק חלקי מהירות. לכן בקטר משיכת ההתחלה גבוהה ויורדת במהירויות גבוהות. החיכוך בין גלגל למסילה מגביל את המשיכה.', 'Traction is capped by maximum force at low speed and by power above that: force = power / speed. That is why starting force is high and falls at speed. Wheel–rail adhesion also limits it.') },
  { id: 'regen', at: 0.84, name: L('בלימה מחזירה אנרגיה', 'Regenerative braking'), focus: ['converter', 'motors', 'resistor'],
    basic: L('בבלימה המנועים הופכים למחוללים והחשמל חוזר לחוט. אם הרשת לא יכולה לקבל, נגד מפזר אותו כחום.', 'When braking the motors become generators and the power goes back to the wire. If the line cannot take it, a resistor burns it off as heat.'),
    eng: L('לוקומוטיבות מודרניות כאלה מחזירות אנרגיה לרשת וגם יכולות בלימה ראוסטטית לנגד. לוח הנתונים של וקטרון מציין הספק בלימה מתחדשת עד 6,400 קילוואט והספק ראוסטטי עד 2,600 קילוואט (דגם 230 קמ״ש).', 'Modern locomotives like this return energy to the line and can also brake rheostatically into a resistor. The Vectron datasheet lists regenerative braking up to 6,400 kW and rheostatic up to 2,600 kW (230 km/h variant).') },
]

function Loco() {
  const v = vid()
  const wheels = useRef<(THREE.Group | null)[]>([]), sleepers = useRef<THREE.Group>(null), panto = useRef<THREE.Group>(null), conv = useRef<THREE.Mesh>(null), tr = useRef<THREE.Mesh>(null), mot = useRef<(THREE.Mesh | null)[]>([]), res = useRef<THREE.Mesh>(null)
  const m = useMemo(() => ({
    body: mat.paint(v.color), glass: mat.glass('#9fc7e6', 0.2), dark: mat.dark(), metal: mat.metal('#9aa6b5', 0.4, 0.7), wheel: mat.metal('#4b5563', 0.5, 0.6), rail: mat.metal('#7b8594', 0.5, 0.5),
    cop: mat.copper(), roof: mat.paint('#cbd5e1'), sleeper: mat.paint('#4a4036'),
    tr: new THREE.MeshStandardMaterial({ color: '#334155', emissive: '#38bdf8', emissiveIntensity: 0.1 }), conv: new THREE.MeshStandardMaterial({ color: '#166534', emissive: '#22c55e', emissiveIntensity: 0.1 }),
    mot: new THREE.MeshStandardMaterial({ color: '#7c2d12', emissive: '#f97316', emissiveIntensity: 0.1 }), res: new THREE.MeshStandardMaterial({ color: '#52525b', emissive: '#ef4444', emissiveIntensity: 0.05 }),
  }), [v.color])
  const BL = v.len, BH = 3.0, BY = 1.3
  const bogX = [-BL * 0.32, BL * 0.32], axles = [-1.3, 1.3]
  useFrame((_, dt) => {
    stepSim(dt)
    const s = useLab.getState(), k = (s.playing ? s.speed : 0) * dt
    const rate = (S.v / 3.6) / 0.625
    wheels.current.forEach((w) => { if (w) w.rotation.z -= rate * k * (S.slip ? 1.4 : 1) })
    if (sleepers.current) sleepers.current.position.x = -((S.x % 0.6))
    if (panto.current) panto.current.rotation.z = THREE.MathUtils.lerp(panto.current.rotation.z, wi() === 'pantodown' ? 0 : -0.55, 0.1)
    const pw = Math.abs(S.P) / 6000 * S.pan
    m.tr.emissiveIntensity = 0.1 + 1.6 * Math.min(1, pw + 0.05 * S.pan)
    m.conv.emissiveIntensity = 0.1 + 1.6 * Math.min(1, pw)
    m.mot.emissiveIntensity = 0.1 + 1.6 * Math.min(1, pw)
    m.mot.emissive.set(S.F < 0 ? '#22d3ee' : '#f97316')
    m.res.emissiveIntensity = S.regen > 2600 * 0.0 && S.F < 0 && S.v > 5 ? 0.3 + Math.min(1.4, S.regen / 4000) : 0.05
  })
  return (
    <group>
      <LPart id="body" explode={[0, 1.5, 0]}>
        <mesh position={[0, BY + BH / 2, 0]} material={m.body}><boxGeometry args={[BL, BH, 3.0]} /></mesh>
      </LPart>
      <LPart id="cab" explode={[-1, 0, 0]}>
        <mesh position={[-BL / 2 - 0.01, BY + 2.0, 0]} material={m.glass}><boxGeometry args={[0.04, 0.8, 2.4]} /></mesh>
        <mesh position={[BL / 2 + 0.01, BY + 2.0, 0]} material={m.glass}><boxGeometry args={[0.04, 0.8, 2.4]} /></mesh>
      </LPart>
      <LPart id="pantograph" explode={[0, 2.2, 0]}>
        <group position={[BL * 0.22, BY + BH, 0]}>
          <mesh material={m.metal} position={[0, 0.1, 0]}><boxGeometry args={[1.3, 0.2, 0.9]} /></mesh>
          <group ref={panto} position={[0, 0.2, 0]}>
            <mesh material={m.metal} position={[0.5, 0.8, 0]} rotation={[0, 0, -0.6]}><boxGeometry args={[0.07, 1.8, 0.07]} /></mesh>
            <mesh material={m.metal} position={[1.05, 1.62, 0]}><boxGeometry args={[0.1, 0.07, 1.9]} /></mesh>
          </group>
        </group>
      </LPart>
      <LPart id="catenary" explode={[0, 1.2, 0]}>
        <mesh position={[0, BY + BH + 1.6, 0]} rotation={[0, 0, Math.PI / 2]} material={m.cop}><cylinderGeometry args={[0.025, 0.025, 60, 8]} /></mesh>
        <mesh position={[0, BY + BH + 2.0, 0]} rotation={[0, 0, Math.PI / 2]} material={m.metal}><cylinderGeometry args={[0.02, 0.02, 60, 8]} /></mesh>
      </LPart>
      <LPart id="breaker" explode={[0, 2.6, 0]}>
        <mesh position={[BL * 0.04, BY + BH + 0.3, 0.5]} material={m.roof}><cylinderGeometry args={[0.2, 0.2, 0.6, 14]} /></mesh>
      </LPart>
      <LPart id="transformer" explode={[0, 0.6, 1.8]}>
        <mesh ref={tr} position={[0, BY + 1.3, 0]} material={m.tr}><boxGeometry args={[3.6, 1.8, 2.1]} /></mesh>
      </LPart>
      <LPart id="converter" explode={[0, 0.8, -1.8]}>
        <mesh ref={conv} position={[-BL * 0.22, BY + 1.3, 0]} material={m.conv}><boxGeometry args={[3.0, 1.9, 2.1]} /></mesh>
      </LPart>
      <LPart id="resistor" explode={[0, 1.6, 0]}>
        <mesh ref={res} position={[BL * 0.22, BY + 1.0, 0]} material={m.res}><boxGeometry args={[1.8, 1.2, 1.8]} /></mesh>
      </LPart>
      <LPart id="motors" explode={[0, -1.2, 0]}>
        {bogX.flatMap((bx, i) => axles.map((ax, j) => (
          <mesh key={`${i}${j}`} ref={(el) => { mot.current[i * 2 + j] = el }} position={[bx + ax, 0.9, 0]} material={m.mot}><boxGeometry args={[0.8, 0.7, 1.3]} /></mesh>
        )))}
      </LPart>
      <LPart id="wheels" explode={[0, -2.2, 0]}>
        {bogX.flatMap((bx, i) => axles.map((ax, j) => (
          <group key={`${i}${j}`} ref={(el) => { wheels.current[i * 2 + j] = el }} position={[bx + ax, 0.625, 0]}>
            {[-0.72, 0.72].map((z) => <mesh key={z} position={[0, 0, z]} rotation={[Math.PI / 2, 0, 0]} material={m.wheel}><cylinderGeometry args={[0.625, 0.625, 0.14, 28]} /></mesh>)}
            <mesh rotation={[Math.PI / 2, 0, 0]} material={m.metal}><cylinderGeometry args={[0.07, 0.07, 1.7, 8]} /></mesh>
            <mesh position={[0.4, 0, 0.72]} material={m.dark}><boxGeometry args={[0.1, 0.1, 0.16]} /></mesh>
          </group>
        )))}
      </LPart>
      <LPart id="track" explode={[0, -3.0, 0]}>
        {[-0.72, 0.72].map((z) => <mesh key={z} position={[0, 0.03, z]} material={m.rail}><boxGeometry args={[60, 0.15, 0.07]} /></mesh>)}
        <group ref={sleepers}>{Array.from({ length: 100 }, (_, i) => <mesh key={i} position={[(i - 50) * 0.6, -0.1, 0]} material={m.sleeper}><boxGeometry args={[0.25, 0.14, 2.6]} /></mesh>)}</group>
      </LPart>
      <Html position={[0, BY + BH + 3.2, 0]} center><div className="whitespace-nowrap rounded bg-ink-900/80 px-1.5 py-0.5 text-[10.5px] text-slate-400">{document.documentElement.lang === 'en' ? 'locomotive (real size, schematic interior)' : 'קטר (גודל אמיתי, פנים סכמטי)'}</div></Html>
    </group>
  )
}

function TrainHud() {
  const [, tick] = useState(0)
  useEffect(() => { const id = setInterval(() => tick((x) => x + 1), 250); return () => clearInterval(id) }, [])
  const en = document.documentElement.lang === 'en'
  return (
    <div dir="ltr" className="inline-flex flex-wrap gap-3 rounded-lg border border-ink-700 bg-ink-900/85 px-2.5 py-1.5 font-mono text-[11px] text-sky-200">
      <span>{S.v.toFixed(0)} km/h</span>
      <span>{S.F.toFixed(0)} kN</span>
      <span>{(S.P).toFixed(0)} kW ({en ? 'est.' : 'משוער'})</span>
      {S.slip && <span className="text-red-400">{en ? 'WHEEL SLIP' : 'החלקת גלגלים'}</span>}
      {S.regen > 0 && <span className="text-emerald-300">{en ? 'REGEN' : 'מחזיר לרשת'}</span>}
      {wi() === 'pantodown' && <span className="text-orange-300">{en ? 'NO SUPPLY' : 'אין אספקה'}</span>}
    </div>
  )
}

const ROWS = (rows: SpecRow[]) => rows
void PAT

export const TRAIN: MachineDef = {
  id: 'electric-train',
  category: 'transport',
  icon: 'train',
  name: L('קטר חשמלי 25 קילו-וולט', '25 kV electric locomotive'),
  tagline: L('TRAXX AC של רכבת ישראל מול Siemens Vectron: מרשת 25,000 וולט ועד הגלגל', 'Israel Railways TRAXX AC vs Siemens Vectron: from the 25,000 V wire to the wheel'),
  systems: [
    { id: 'power', name: L('הזנה וממירים', 'Supply and converters'), color: '#38bdf8' },
    { id: 'drive', name: L('הנעה', 'Drive'), color: '#f97316' },
    { id: 'body', name: L('גוף ומסילה', 'Body and track'), color: '#cbd5e1' },
  ],
  parts: [
    { id: 'pantograph', system: 'power', name: L('פנטוגרף', 'Pantograph'), basic: L('הזרוע שנוגעת בחוט החשמל.', 'The arm that touches the overhead wire.') },
    { id: 'catenary', system: 'power', name: L('חוט מגע', 'Catenary'), basic: L('חוט החשמל מעל המסילה, 25,000 וולט.', 'The overhead wire at 25,000 volts.') },
    { id: 'breaker', system: 'power', name: L('מפסק ראשי', 'Main breaker'), basic: L('מנתק את הקטר מהרשת בתקלה.', 'Disconnects the loco from the line in a fault.') },
    { id: 'transformer', system: 'power', name: L('שנאי ראשי', 'Main transformer'), basic: L('מוריד את המתח.', 'Steps the voltage down.') },
    { id: 'converter', system: 'power', name: L('ממיר משיכה', 'Traction converter'), basic: L('מיישר ומהפך שיוצרים זרם תלת-פאזי משתנה.', 'Rectifier and inverter creating variable three-phase power.') },
    { id: 'resistor', system: 'power', name: L('נגד בלימה', 'Brake resistor'), basic: L('מפזר כחום אנרגיה שהרשת לא קולטת.', 'Burns off as heat braking energy the line cannot take.') },
    { id: 'motors', system: 'drive', name: L('מנועי משיכה', 'Traction motors'), basic: L('ארבעה מנועים אסינכרוניים.', 'Four asynchronous motors.') },
    { id: 'wheels', system: 'drive', name: L('גלגלים וצירים', 'Wheelsets'), basic: L('שני בוגי ובכל אחד שני צירים (Bo′Bo′).', 'Two bogies with two axles each (Bo′Bo′).') },
    { id: 'body', system: 'body', name: L('מרכב', 'Body'), basic: L('הקופסה שבה הציוד.', 'The shell holding the equipment.') },
    { id: 'cab', system: 'body', name: L('תא נהג', 'Cab'), basic: L('מקום הנהג בשני הקצוות.', 'The driver’s position at each end.') },
    { id: 'track', system: 'body', name: L('מסילה', 'Track'), basic: L('מסילה בפסים בגודל 1,435 מ״מ.', 'Standard-gauge 1,435 mm track.') },
  ],
  steps: STEPS,
  cycleSeconds: 46,
  whatIfs: [
    { id: 'pantodown', name: L('הפנטוגרף יורד', 'Pantograph drops'), focus: ['pantograph', 'breaker', 'transformer'],
      basic: L('אין מגע עם החוט, אין הספק, והרכבת מתגלגלת עד שהיא מאטה.', 'No contact with the wire, no power, and the train coasts until it slows.'),
      eng: L('בלי אספקה אין משיכה. בשיטת הדגמה זו אין גם בלימה מתחדשת, ולכן ההאטה נובעת רק מהתנגדות התנועה.', 'Without supply there is no traction. In this demo there is no regen either, so deceleration comes only from running resistance.') },
    { id: 'slip', name: L('מסילה רטובה: החלקה', 'Wet rail: wheel slip'), focus: ['wheels', 'motors'],
      basic: L('החיכוך נמוך, והגלגלים מסתובבים מהר מדי. המשיכה מוגבלת.', 'Grip is low and the wheels spin too fast. Traction is capped.'),
      eng: L('המשיכה המרבית מוגבלת בכוח ההדבקה (משקל הקטר כפול מקדם חיכוך). ערך המקדם כאן להמחשה בלבד.', 'Maximum traction is limited by adhesion (loco weight times friction coefficient). The coefficient values here are illustrative only.') },
  ],
  variants: [
    { id: 'traxx', name: L('TRAXX AC (רכבת ישראל)', 'TRAXX AC (Israel Railways)'), real: true, specs: [
      { title: L('רכבת ישראל', 'Israel Railways'), rows: ROWS([
        { label: L('כמות שהוזמנה', 'Ordered'), f: pub('62', RT) },
        { label: L('מהירות מרבית', 'Max speed'), f: pub('160', RT), unit: 'km/h' },
        { label: L('רכבת דחיפה-משיכה', 'Push-pull'), f: pub('up to 8 double-deck coaches', RG) },
        { label: L('ממיר', 'Converter'), f: pub('Mitrac TC 3300 AC', RT) },
        { label: L('משיכה', 'Propulsion'), f: pub('three-phase asynchronous', RT) },
      ]) },
      { title: L('נתוני משפחת TRAXX AC (דגם אחות)', 'TRAXX AC family data (sibling model)'), rows: ROWS([
        { label: L('הספק רציף', 'Continuous power'), f: pub('5,600', AKI, L('BR 185 (TRAXX AC2). דגם ISR כנראה זהה אך לא אומת', 'BR 185 (TRAXX AC2); ISR unit is likely the same but not verified')), unit: 'kW' },
        { label: L('כוח התנעה', 'Starting effort'), f: pub('300', AKI, L('BR 185', 'BR 185')), unit: 'kN' },
        { label: L('משקל', 'Weight'), f: pub('84', AKI, L('BR 185', 'BR 185')), unit: 't' },
        { label: L('אורך', 'Length'), f: pub('18.9', AKI, L('BR 185', 'BR 185')), unit: 'm' },
        { label: L('מנועים', 'Motors'), f: pub('4 asynchronous', AKI), unit: '' },
      ]) },
    ] },
    { id: 'vectron', name: L('Siemens Vectron AC', 'Siemens Vectron AC'), real: true, specs: [
      { title: L('נתונים', 'Data'), rows: ROWS([
        { label: L('הספק מרבי בגלגל', 'Max wheel power'), f: pub('6,400', SIE), unit: 'kW' },
        { label: L('כוח התנעה', 'Starting effort'), f: pub('320', SIE), unit: 'kN' },
        { label: L('אורך', 'Length'), f: pub('18,980', SIT), unit: 'mm' },
        { label: L('קוטר גלגל חדש / בלוי', 'Wheel new / worn'), f: pub('1,250 / 1,160', SIT), unit: 'mm' },
        { label: L('משקל', 'Weight'), f: pub('≈85–90', SIT), unit: 't' },
        { label: L('מהירות', 'Max speed'), f: pub('160 / 200', SIT), unit: 'km/h' },
        { label: L('בלימה מתחדשת', 'Regen power'), f: pub('6,400', SIE), unit: 'kW' },
        { label: L('בלימה ראוסטטית', 'Rheostatic power'), f: pub('2,600', SIE, L('גרסת 230 קמ״ש', '230 km/h version')), unit: 'kW' },
      ]) },
    ] },
  ],
  sources: [
    { id: SIE, title: 'Siemens — Vectron datasheet (230 km/h)', url: 'https://assets.new.siemens.com/siemens/assets/api/uuid:c0d82542-6247-4cad-925a-c4a6d260530d/mo-rs-t10070-00-7600-vectron-datasheet-230kmh.pdf', accessed: '2026-11-30' },
    { id: SIT, title: 'Siemens — Vectron technical data', url: 'https://assets.new.siemens.com/siemens/assets/api/uuid:1de4a2dc-fa97-41d3-b3a0-20792369d674/vectron-technik-en.pdf', accessed: '2026-11-30' },
    { id: AKI, title: 'Akiem — BR 185 TRAXX AC2 data sheet', url: 'https://www.akiem.com/wp-content/uploads/2018/07/BR-185-EN-1.pdf', accessed: '2026-11-30' },
    { id: AKM, title: 'Akiem — BR 186 TRAXX MS data sheet', url: 'https://www.akiem.com/wp-content/uploads/2018/07/BR-186-EN-1.pdf', accessed: '2026-11-30' },
    { id: RT, title: 'Railway Technology — Bombardier TRAXX AC for Israel Railways', url: 'https://www.railway-technology.com/?p=19370', accessed: '2026-11-30' },
    { id: RG, title: 'Railway Gazette — Electric locomotive arrives in Israel', url: 'https://railwaygazette.com/traction-and-rolling-stock/electric-locomotive-arrives-in-israel/45079.article', accessed: '2026-11-30' },
    { id: RG2, title: 'Railway Gazette — ISR sets out plans for electric fleet', url: 'https://railwaygazette.com/traction-and-rolling-stock/isr-sets-out-plans-for-electric-fleet/38880.article', accessed: '2026-11-30' },
    { id: ISRD, title: 'Siemens Mobility — Desiro HC Israel', url: 'https://assets.new.siemens.com/siemens/assets/api/uuid:111a416e-9976-41cb-bd15-97514e8356f6/siemens-mobility-desiro-hc-israel-en.pdf', accessed: '2026-11-30' },
    { id: EPFL, title: 'EPFL — Electric traction (locomotive as an energy converter)', url: 'https://documents.epfl.ch/users/a/al/allenbac/www/documents/SummarET.pdf', accessed: '2026-11-30' },
    { id: EPFL2, title: 'EPFL — Induction motor and three-phase converter (motor/generator modes)', url: 'https://documents.epfl.ch/users/a/al/allenbac/www/documents/ResuTE45e.pdf', accessed: '2026-11-30' },
    { id: PAT, title: 'US patent 6,523,654 — Transformer inrush when connecting to the wire', url: 'https://image-ppubs.uspto.gov/dirsearch-public/print/downloadPdf/6523654', accessed: '2026-11-30' },
    { id: WIKIE, title: 'Wikipedia — Electric locomotive (secondary)', url: 'https://en.wikipedia.org/wiki/Electric_locomotive', accessed: '2026-11-30' },
  ],
  params: [{ id: 'throttle', name: L('מצערת (שלילי = בלימה)', 'Throttle (negative = braking)'), min: -100, max: 100, step: 5, value: 40, unit: '%' }],
  flows: [{ id: 'power', name: L('הספק', 'Power'), color: '#38bdf8' }],
  quiz: [
    { q: L('מה תפקיד השנאי בקטר?', 'What does the transformer do in the loco?'), options: [L('מוריד את המתח מ-25,000 וולט', 'Steps down from 25,000 V'), L('מגדיל את המהירות', 'Increases speed'), L('מקרר את המנוע', 'Cools the motor')], correct: 0, explain: L('הממיר והמנועים אינם עובדים במתח של הרשת, אז השנאי מוריד אותו.', 'The converter and motors cannot run at line voltage, so the transformer reduces it.') },
    { q: L('איך הקטר שולט במהירות המנוע האסינכרוני?', 'How does the loco control the induction motor’s speed?'), options: [L('משנה את תדר הזרם התלת-פאזי', 'By changing the frequency of the three-phase supply'), L('משנה את החוט', 'By changing the wire'), L('בולם אותו בבלמים', 'By braking it')], correct: 0, explain: L('הממיר יוצר תדר ומתח משתנים לפי הצורך.', 'The converter produces variable frequency and voltage on demand.') },
    { q: L('מה קורה בבלימה מתחדשת?', 'What happens in regenerative braking?'), options: [L('המנועים הופכים למחוללים ומחזירים חשמל', 'Motors become generators and return power'), L('הגלגלים ננעלים', 'Wheels lock'), L('הפנטוגרף יורד', 'Pantograph drops')], correct: 0, explain: L('כשתדר הממיר נמוך מסיבוב המנוע, הוא פועל כמחולל.', 'When converter frequency falls below rotor speed the machine acts as a generator.') },
    { q: L('למה משיכת הקטר יורדת במהירות גבוהה?', 'Why does tractive force fall at high speed?'), options: [L('כי ההספק מוגבל: כוח = הספק חלקי מהירות', 'Because power is limited: force = power / speed'), L('כי הגלגלים קטנים', 'Wheels are small'), L('כי המסילה ארוכה', 'Track is long')], correct: 0, explain: L('מעל מהירות מסוימת ההספק הוא הגורם המגביל, לא כוח ההתנעה.', 'Above a certain speed power, not starting force, is the limit.') },
  ],
  camera: { pos: [14, 5, 14], target: [0, 2.2, 0] },
  Scene: Loco,
  Hud: TrainHud,
  caveat: L('הגיאומטריה הפנימית סכמטית. דינמיקת הרכבת (מסת 400 טון מאחורי הקטר, תנגודת התנועה והחיכוך) היא מודל להמחשה. נתוני ההספק והמשיכה של ה-TRAXX נלקחו מדגם אחות (BR 185), לא מגיליון של רכבת ישראל.', 'Interior geometry is schematic. Train dynamics (400 t behind the loco, running resistance, friction) is an illustrative model. TRAXX power and effort figures come from a sibling model (BR 185), not an Israel Railways sheet.'),
}
