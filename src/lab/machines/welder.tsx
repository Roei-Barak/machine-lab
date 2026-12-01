/**
 * Inverter MIG/MMA welder: Fronius TransSteel 3500 (3-phase) vs TransSteel 2200 Compact (1-phase).
 * Metre-scale cutaway; lumped duty-cycle thermal model interpolated from published rating points.
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { LPart, mat, Html } from '../kit'
import { useLab } from '../store'
import { pub, est } from '../../machines/types'
import type { MachineDef, LabStep } from '../types'

const F35 = 'fronius-ts3500-us', F35G = 'fronius-ts3500-gb', F22 = 'fronius-ts2200c', INV1 = 'wikipedia-welding-power-supply', INV2 = 'cwb-welding-transformer', INV3 = 'unimig-inverter', DUTY = 'pressbooks-duty-cycle', MILL = 'miller-fast-switch'
const L = (he: string, en: string) => ({ he, en })

type V = { id: string; min: number; max: number; duty: [number, number][]; ocv: number; color: string; wfsK: number }
const VAR: Record<string, V> = {
  ts3500: { id: 'ts3500', min: 10, max: 350, duty: [[250, 1], [300, 0.6], [350, 0.4]], ocv: 60, color: '#dc2626', wfsK: 0.03 },
  ts2200: { id: 'ts2200', min: 10, max: 230, duty: [[150, 1], [170, 0.6], [210, 0.3]], ocv: 90, color: '#dc2626', wfsK: 0.03 },
}
const vid = () => VAR[useLab.getState().variant || 'ts3500'] ?? VAR.ts3500
function dutyAt(v: V, I: number) {
  const d = v.duty
  if (I <= d[0][0]) return 1
  for (let i = 1; i < d.length; i++) if (I <= d[i][0]) { const [i0, d0] = d[i - 1], [i1, d1] = d[i]; return d0 + ((I - i0) / (i1 - i0)) * (d1 - d0) }
  return d[d.length - 1][1]
}

const S = { I: 0, U: 0, T: 0, tripped: false, wfs: 0, bead: 0, arc: false, ph: 0, fan: 0, pw: 0 }
const wi = () => useLab.getState().whatIf

function stepSim(dt: number) {
  const s = useLab.getState()
  const k = s.playing ? s.speed : 0, dts = dt * k
  if (dts <= 0) return
  const v = vid()
  const I = Math.min(v.max, Math.max(v.min, s.params.current ?? 180))
  const weld = (s.params.trigger ?? 1) >= 0.5 && !S.tripped
  const mma = wi() === 'mma'
  S.arc = weld
  S.I = weld ? I : 0
  S.U = weld ? (mma ? 20 + 0.04 * I : 14 + 0.05 * I) : v.ocv
  S.pw = S.U * S.I / 1000
  S.wfs = weld && !mma ? v.wfsK * I * 1 : 0
  const D = dutyAt(v, I)
  const heat = wi() === 'overheat' ? 2.5 : 1
  if (weld && D < 1) S.T += dts * heat / (D * 300)
  else S.T -= dts / (300 * Math.max(0.05, 1 - D))
  S.T = Math.min(1.05, Math.max(0, S.T))
  if (S.T >= 1) S.tripped = true
  if (S.tripped && S.T <= 0.5) S.tripped = false
  if (weld) S.bead = (S.bead + dts * 0.012) % 0.5
  S.fan += dts * (6 + 30 * S.T)
  S.ph += dts * 9
}

const STEPS: LabStep[] = [
  { id: 'mains', at: 0, name: L('חשמל מהרשת ומיישר', 'Mains power and rectifier'), focus: ['rectifier'],
    basic: L('החשמל נכנס מהקיר. מיישר הופך אותו מזרם חילופין לזרם ישר.', 'Power enters from the wall. A rectifier turns the alternating current into direct current.'),
    eng: L('מכונת TransSteel 3500 עובדת על 3×380/400/460 וולט, ו-TransSteel 2200 Compact על 230 וולט חד-פאזי. הממיר מתחיל במיישר ראשי ומסנן קבלים.', 'The TransSteel 3500 runs on 3×380/400/460 V and the TransSteel 2200 Compact on 230 V single phase. An inverter begins with a primary rectifier and a smoothing capacitor.') },
  { id: 'capacitor', at: 0.17, name: L('קבלים מחליקים את הזרם', 'Capacitors smooth the DC'), focus: ['capacitor'],
    basic: L('הקבלים מחזיקים מתח ישר יציב לפני המשך הדרך.', 'The capacitors hold a steady DC voltage before the next stage.'),
    eng: L('לפי מקורות, הזרם עובר לקבל שמחליק אותו לפני קפיצה לתדר גבוה.', 'Per the sources, the current runs through a capacitor that smooths it before it is switched at high frequency.') },
  { id: 'igbt', at: 0.33, name: L('טרנזיסטורי IGBT: מיתוג מהיר', 'IGBT transistors: fast switching'), focus: ['igbt'],
    basic: L('טרנזיסטורים מדליקים ומכבים את הזרם אלפי פעמים בשנייה ויוצרים זרם בתדר גבוה.', 'Transistors switch the current on and off thousands of times a second, making a high-frequency current.'),
    eng: L('מקורות מדווחים על תדר מיתוג טיפוסי של 10 עד 100 קילוהרץ. תדר גבוה מאפשר שנאי קטן וקל בהרבה.', 'Sources report typical switching frequencies of 10 to 100 kHz. A high frequency allows a much smaller and lighter transformer.') },
  { id: 'transformer', at: 0.5, name: L('שנאי בתדר גבוה', 'High-frequency transformer'), focus: ['transformer'],
    basic: L('השנאי מוריד את המתח הגבוה למתח נמוך של עשרות וולטים, ומעלה את הזרם למאות אמפר.', 'The transformer steps the high voltage down to tens of volts and raises the current to hundreds of amps.'),
    eng: L('מתח ריק של TransSteel 3500 הוא 60 וולט, ושל 2200 Compact 90 וולט. מתח העבודה נקבע על ידי הקשת.', 'Open-circuit voltage is 60 V for the TransSteel 3500 and 90 V for the 2200 Compact. Working voltage is set by the arc.') },
  { id: 'output', at: 0.66, name: L('מיישר מוצא וסליל', 'Output rectifier and choke'), focus: ['outrect'],
    basic: L('מיישר נוסף וסליל מחליקים את הזרם לזרם ישר חלק לקשת.', 'Another rectifier and a choke smooth it into steady DC for the arc.'),
    eng: L('התכונות החיצוניות והדינמיות של הקשת נקבעות על ידי הבקרה, לפי חיישני זרם ומתח.', 'The static and dynamic arc characteristics are set by the control loop, from current and voltage sensing.') },
  { id: 'arc', at: 0.83, name: L('קשת, חוט וגז מגן', 'Arc, wire and shielding gas'), focus: ['feeder', 'torch', 'gas', 'work'],
    basic: L('חוט ריתוך מוזן בקצב קבוע דרך הלפיד. הקשת ממיסה אותו ואת המתכת, וגז מגן מונע חמצון.', 'Welding wire is fed through the torch. The arc melts it and the metal, and shielding gas prevents oxidation.'),
    eng: L('ב-MMA במקום חוט ממיסים אלקטרודה. בסימולציה קצב החוט הוא יחסי לזרם (הערכה להמחשה).', 'In MMA a stick electrode replaces the wire. In the simulation wire speed is proportional to current (illustrative).') },
]

function Welder() {
  const v = vid()
  const fan = useRef<THREE.Group>(null), arc = useRef<THREE.Mesh>(null), bead = useRef<THREE.Mesh>(null), spool = useRef<THREE.Group>(null), wire = useRef<THREE.Mesh>(null), glow = useRef<(THREE.Mesh | null)[]>([]), pl = useRef<THREE.PointLight>(null)
  const m = useMemo(() => ({
    body: mat.paint(v.color), dark: mat.dark(), metal: mat.metal('#9aa6b5', 0.4, 0.7), copper: mat.copper(),
    rect: new THREE.MeshStandardMaterial({ color: '#334155', emissive: '#38bdf8', emissiveIntensity: 0.1 }),
    cap: new THREE.MeshStandardMaterial({ color: '#1d4ed8', emissive: '#60a5fa', emissiveIntensity: 0.1 }),
    igbt: new THREE.MeshStandardMaterial({ color: '#166534', emissive: '#22c55e', emissiveIntensity: 0.1 }),
    tx: new THREE.MeshStandardMaterial({ color: '#b45309', emissive: '#f59e0b', emissiveIntensity: 0.1 }),
    out: new THREE.MeshStandardMaterial({ color: '#7c2d12', emissive: '#f97316', emissiveIntensity: 0.1 }),
    plate: mat.metal('#6b7280', 0.6, 0.6), bead: new THREE.MeshStandardMaterial({ color: '#f97316', emissive: '#f97316', emissiveIntensity: 0.4 }),
    arc: new THREE.MeshBasicMaterial({ color: '#e0f2fe' }), gas: mat.paint('#0e7490'), wireM: mat.metal('#d1d5db', 0.3, 0.8), glass: mat.glass('#9fc7e6', 0.2), bench: mat.paint('#27272a'),
  }), [v.color])
  useFrame((_, dt) => {
    stepSim(dt)
    if (fan.current) fan.current.rotation.x = S.fan
    const on = S.arc, pw = Math.min(1, S.I / v.max)
    m.rect.emissiveIntensity = 0.1 + 1.0 * pw * (on ? 1 : 0.2)
    m.cap.emissiveIntensity = 0.15 + 0.9 * pw
    m.igbt.emissiveIntensity = 0.1 + 1.5 * pw * (0.6 + 0.4 * Math.sin(S.ph * 40))
    m.tx.emissiveIntensity = 0.1 + 1.2 * pw
    m.out.emissiveIntensity = 0.1 + 1.3 * pw + 1.2 * S.T * 0.5
    if (arc.current) { arc.current.visible = on; arc.current.scale.setScalar(0.7 + 0.5 * Math.random()) }
    if (pl.current) pl.current.intensity = on ? 1.5 + Math.random() : 0
    if (bead.current) { bead.current.scale.x = Math.max(0.001, S.bead * 2); bead.current.position.x = 0.95 + S.bead - 0.25 + 0.25 }
    if (spool.current) spool.current.rotation.z -= S.wfs * dt * 0.1
    if (wire.current) wire.current.visible = true
    glow.current.forEach((g) => { if (g) g.visible = on })
  })
  return (
    <group>
      <LPart id="housing" explode={[0, 0.5, 0]}>
        <mesh position={[0, 0.25, 0]} material={m.body}><boxGeometry args={[0.75, 0.5, 0.3]} /></mesh>
        <mesh position={[-0.37, 0.25, 0.151]} material={m.dark}><boxGeometry args={[0.1, 0.2, 0.01]} /></mesh>
      </LPart>
      <LPart id="rectifier" explode={[-0.3, 0.1, 0.4]}>
        <mesh position={[-0.28, 0.2, 0]} material={m.rect}><boxGeometry args={[0.1, 0.2, 0.18]} /></mesh>
      </LPart>
      <LPart id="capacitor" explode={[-0.15, 0.1, -0.4]}>
        {[-0.05, 0.05].map((z) => <mesh key={z} position={[-0.17, 0.2, z]} material={m.cap}><cylinderGeometry args={[0.04, 0.04, 0.2, 14]} /></mesh>)}
      </LPart>
      <LPart id="igbt" explode={[0, 0.2, 0.4]}>
        <mesh position={[-0.05, 0.2, 0]} material={m.igbt}><boxGeometry args={[0.09, 0.14, 0.2]} /></mesh>
      </LPart>
      <LPart id="transformer" explode={[0.1, 0.2, -0.4]}>
        <mesh position={[0.08, 0.2, 0]} material={m.tx}><boxGeometry args={[0.1, 0.1, 0.1]} /></mesh>
        <mesh position={[0.08, 0.2, 0]} rotation={[0, 0, Math.PI / 2]} material={m.copper}><torusGeometry args={[0.055, 0.015, 8, 20]} /></mesh>
      </LPart>
      <LPart id="outrect" explode={[0.3, 0.1, 0.4]}>
        <mesh position={[0.22, 0.2, 0]} material={m.out}><boxGeometry args={[0.1, 0.16, 0.18]} /></mesh>
        <mesh position={[0.22, 0.34, 0]} rotation={[Math.PI / 2, 0, 0]} material={m.copper}><torusGeometry args={[0.04, 0.012, 8, 18]} /></mesh>
      </LPart>
      <LPart id="control" explode={[0, 0.6, 0]}>
        <mesh position={[-0.05, 0.38, 0]} material={m.dark}><boxGeometry args={[0.3, 0.02, 0.2]} /></mesh>
      </LPart>
      <LPart id="fan" explode={[0.45, 0, 0]}>
        <group ref={fan} position={[0.34, 0.2, 0]}>
          {[0, 1, 2].map((k) => <mesh key={k} rotation={[(k * Math.PI) / 3, 0, 0]} material={m.metal}><boxGeometry args={[0.01, 0.16, 0.03]} /></mesh>)}
        </group>
      </LPart>
      <LPart id="feeder" explode={[-0.2, 0.9, 0]}>
        <group ref={spool} position={[-0.12, 0.6, 0]}>
          <mesh rotation={[Math.PI / 2, 0, 0]} material={m.wireM}><cylinderGeometry args={[0.13, 0.13, 0.08, 28]} /></mesh>
        </group>
        <mesh position={[0.12, 0.58, 0]} material={m.dark}><boxGeometry args={[0.1, 0.08, 0.1]} /></mesh>
      </LPart>
      <LPart id="gas" explode={[-0.4, 0, 0.3]}>
        <mesh position={[-0.7, 0.4, 0.1]} material={m.gas}><cylinderGeometry args={[0.07, 0.07, 0.8, 18]} /></mesh>
      </LPart>
      <LPart id="torch" explode={[0.5, 0.4, 0]}>
        <mesh position={[0.4, 0.35, 0]} rotation={[0, 0, -0.9]} material={m.dark}><cylinderGeometry args={[0.012, 0.012, 0.35, 10]} /></mesh>
        <mesh position={[0.65, 0.2, 0]} rotation={[0, 0, -0.5]} material={m.metal}><cylinderGeometry args={[0.025, 0.018, 0.18, 12]} /></mesh>
        <mesh ref={wire} position={[0.73, 0.12, 0]} rotation={[0, 0, -0.5]} material={m.wireM}><cylinderGeometry args={[0.004, 0.004, 0.12, 6]} /></mesh>
      </LPart>
      <LPart id="work" explode={[0.6, 0, 0]}>
        <mesh position={[1.2, 0.02, 0]} material={m.plate}><boxGeometry args={[0.7, 0.03, 0.3]} /></mesh>
        <mesh ref={bead} position={[1.2, 0.045, 0]} material={m.bead}><boxGeometry args={[0.5, 0.012, 0.025]} /></mesh>
        <mesh ref={arc} position={[0.95, 0.06, 0]} material={m.arc}><sphereGeometry args={[0.025, 10, 8]} /></mesh>
        <pointLight ref={pl} position={[0.95, 0.1, 0]} color="#cfe9ff" distance={1.5} intensity={0} />
        <mesh position={[0.5, -0.01, 0]} material={m.bench}><boxGeometry args={[2.4, 0.02, 0.8]} /></mesh>
      </LPart>
      <Html position={[0.3, 0.8, 0]} center><div className="whitespace-nowrap rounded bg-ink-900/80 px-1.5 py-0.5 text-[10.5px] text-slate-400">{document.documentElement.lang === 'en' ? 'inverter welder (schematic interior)' : 'מכונת ריתוך אינוורטר (פנים סכמטי)'}</div></Html>
    </group>
  )
}

function WelderHud() {
  const [, tick] = useState(0)
  useEffect(() => { const id = setInterval(() => tick((x) => x + 1), 250); return () => clearInterval(id) }, [])
  const en = document.documentElement.lang === 'en'
  const v = vid()
  const I = Math.min(v.max, Math.max(v.min, useLab.getState().params.current ?? 180))
  return (
    <div dir="ltr" className="inline-flex flex-wrap gap-3 rounded-lg border border-ink-700 bg-ink-900/85 px-2.5 py-1.5 font-mono text-[11px] text-sky-200">
      <span>{S.I.toFixed(0)} A</span>
      <span>{S.U.toFixed(0)} V</span>
      <span>{S.pw.toFixed(1)} kW</span>
      <span>{en ? 'wire' : 'חוט'} {S.wfs.toFixed(1)} m/min ({en ? 'est.' : 'משוער'})</span>
      <span>{en ? 'duty' : 'מחזור עבודה'} {(dutyAt(v, I) * 100).toFixed(0)}%</span>
      <span>{en ? 'temp' : 'חום'} {(S.T * 100).toFixed(0)}%</span>
      {S.tripped && <span className="text-red-400">{en ? 'THERMAL TRIP' : 'הגנת חום: כבוי'}</span>}
    </div>
  )
}

export const WELDER: MachineDef = {
  id: 'welder',
  category: 'tools',
  icon: 'weld',
  name: L('מכונת ריתוך אינוורטר', 'Inverter welder'),
  tagline: L('Fronius TransSteel 3500 מול 2200 Compact: מהשקע עד הקשת', 'Fronius TransSteel 3500 vs 2200 Compact: from the socket to the arc'),
  systems: [
    { id: 'power', name: L('הספק (ממיר)', 'Power (inverter)'), color: '#38bdf8' },
    { id: 'weld', name: L('ריתוך', 'Welding'), color: '#f59e0b' },
    { id: 'body', name: L('גוף', 'Body'), color: '#cbd5e1' },
  ],
  parts: [
    { id: 'rectifier', system: 'power', name: L('מיישר כניסה', 'Input rectifier'), basic: L('הופך זרם חילופין לישר.', 'Turns AC into DC.') },
    { id: 'capacitor', system: 'power', name: L('קבלים', 'Capacitors'), basic: L('מחליקים את הזרם הישר.', 'Smooth the DC.') },
    { id: 'igbt', system: 'power', name: L('טרנזיסטורי IGBT', 'IGBT transistors'), basic: L('ממתגים את הזרם בתדר גבוה.', 'Switch the current at high frequency.') },
    { id: 'transformer', system: 'power', name: L('שנאי תדר גבוה', 'HF transformer'), basic: L('מוריד מתח ומעלה זרם.', 'Lowers voltage and raises current.') },
    { id: 'outrect', system: 'power', name: L('מיישר מוצא וסליל', 'Output rectifier and choke'), basic: L('מחליקים את זרם הריתוך.', 'Smooth the welding current.') },
    { id: 'control', system: 'power', name: L('כרטיס בקרה', 'Control board'), basic: L('שולט בקשת לפי חיישנים.', 'Controls the arc from sensors.') },
    { id: 'fan', system: 'body', name: L('מאוורר', 'Fan'), basic: L('מקרר את הרכיבים.', 'Cools the parts.') },
    { id: 'housing', system: 'body', name: L('מארז', 'Housing'), basic: L('הקופסה החיצונית.', 'The outer box.') },
    { id: 'feeder', system: 'weld', name: L('מזין חוט', 'Wire feeder'), basic: L('מושך חוט מהסליל לפיד.', 'Pulls wire from the spool to the torch.') },
    { id: 'torch', system: 'weld', name: L('לפיד', 'Torch'), basic: L('מוביל חוט וגז לקשת.', 'Carries wire and gas to the arc.') },
    { id: 'gas', system: 'weld', name: L('בלון גז מגן', 'Gas cylinder'), basic: L('גז שמגן על הריתוך מחמצון.', 'Gas that shields the weld from oxidation.') },
    { id: 'work', system: 'weld', name: L('חומר עבודה וקשת', 'Workpiece and arc'), basic: L('המקום שבו הקשת ממיסה מתכת.', 'Where the arc melts metal.') },
  ],
  steps: STEPS,
  cycleSeconds: 30,
  whatIfs: [
    { id: 'mma', name: L('ריתוך MMA (אלקטרודה)', 'MMA (stick) welding'), focus: ['torch', 'work'],
      basic: L('אין חוט ואין גז. אלקטרודה מצופה נשרפת בזמן הריתוך.', 'No wire or gas. A coated electrode burns as you weld.'),
      eng: L('שתי המכונות מרתכות גם ב-MMA. מתח הריתוך בסימולציה הוא מודל פשוט להמחשה.', 'Both machines also do MMA. Arc voltage in the simulation is a simple illustrative model.') },
    { id: 'overheat', name: L('עומס חם: הגנת חום', 'Heavy load: thermal trip'), focus: ['fan', 'outrect'],
      basic: L('המכונה מתחממת מהר יותר, ולבסוף נכבית עד שהיא מתקררת.', 'The machine heats faster and eventually shuts down until it cools.'),
      eng: L('מחזור העבודה הוא אחוז הזמן ב-10 דקות (40 מעלות) שבו אפשר לרתך בזרם נתון. החימום כאן מודל להמחשה.', 'Duty cycle is the share of a 10-minute period (at 40 °C) you can weld at a given current. The heating here is an illustrative model.') },
  ],
  variants: [
    { id: 'ts3500', name: L('Fronius TransSteel 3500', 'Fronius TransSteel 3500'), real: true, specs: [
      { title: L('נתונים', 'Data'), rows: [
        { label: L('מתח רשת', 'Mains voltage'), f: pub('3 × 380 / 400 / 460', F35), unit: 'V' },
        { label: L('טווח זרם', 'Welding current'), f: pub('10–350', F35), unit: 'A' },
        { label: L('מחזור עבודה', 'Duty cycle'), f: pub('350 A / 40%; 300 A / 60%; 250 A / 100%', F35), unit: '' },
        { label: L('מתח ריק', 'Open-circuit voltage'), f: pub('60', F35G), unit: 'V' },
        { label: L('משקל', 'Weight'), f: pub('26.45', F35G), unit: 'kg' },
        { label: L('מידות', 'Dimensions'), f: pub('747 × 300 × 497', F35G), unit: 'mm' },
      ] },
    ] },
    { id: 'ts2200', name: L('Fronius TransSteel 2200 Compact', 'Fronius TransSteel 2200 Compact'), real: true, specs: [
      { title: L('נתונים', 'Data'), rows: [
        { label: L('מתח רשת', 'Mains voltage'), f: pub('230 (1-phase)', F22), unit: 'V' },
        { label: L('טווח זרם', 'Welding current'), f: pub('10–230', F22), unit: 'A' },
        { label: L('מחזור עבודה MAG', 'MAG duty cycle'), f: pub('210 A / 30%; 170 A / 60%; 150 A / 100%', F22), unit: '' },
        { label: L('מתח ריק', 'Open-circuit voltage'), f: pub('90', F22), unit: 'V' },
      ] },
    ] },
  ],
  sources: [
    { id: F35, title: 'Fronius — TransSteel 3500 (350 A / 40%, 300 A / 60%, 3×380–460 V)', url: 'https://www.fronius.com/en-ca/canada/welding-technology/products/manual-welding/migmag/transsteel/transsteel/transsteel-3500', accessed: '2026-12-01' },
    { id: F35G, title: 'Fronius UK — TransSteel 3500 (250 A / 100%, 60 V OCV, 26.45 kg)', url: 'https://www.fronius.com/en-in/india/welding-technology/products/manual-welding/migmag/transsteel/transsteel/transsteel-3500', accessed: '2026-12-01' },
    { id: F22, title: 'Fronius — TransSteel 2200 Compact (230 V single-phase, MAG duty points, 90 V OCV)', url: 'https://www.fronius.com/en-in/india/welding-technology/products/manual-welding/migmag/transsteel/transsteel-compact/transsteel-2200-c', accessed: '2026-12-01' },
    { id: INV1, title: 'Wikipedia — Welding power supply (IGBT, 10 kHz+ switching; secondary)', url: 'https://en.wikipedia.org/wiki/Welding_power_supply', accessed: '2026-12-01' },
    { id: INV2, title: 'CWB Group — What is a welding transformer?', url: 'https://www.cwbgroup.org/resources/articles/what-is-a-welding-transformer', accessed: '2026-12-01' },
    { id: INV3, title: 'UNIMIG — Inverter vs transformer welders (20–100 kHz switching)', url: 'https://unimig.com.au/blog/inverter-vs-transformer-welders-which-one-is-better-for-you/', accessed: '2026-12-01' },
    { id: DUTY, title: 'Open Welding (Pressbooks) — Duty cycle in a 10-minute period', url: 'https://oer.pressbooks.pub/welding1/?p=169', accessed: '2026-12-01' },
    { id: MILL, title: 'Miller — Fast Switch inverter technology (100 kHz; 40 °C duty cycle rating)', url: 'https://www.millerwelds.com/resources/article-library/new-miller-fast-switch-inverter-technology-enables-lighter-more-powerful-welding-machines', accessed: '2026-12-01' },
  ],
  params: [
    { id: 'current', name: L('זרם ריתוך', 'Welding current'), min: 10, max: 350, step: 10, value: 180, unit: 'A' },
    { id: 'trigger', name: L('הדק (0 כבוי, 1 דלוק)', 'Trigger (0 off, 1 on)'), min: 0, max: 1, step: 1, value: 1, unit: '' },
  ],
  flows: [{ id: 'power', name: L('הספק', 'Power'), color: '#38bdf8' }],
  quiz: [
    { q: L('למה מכונת אינוורטר קלה יותר משנאי ישן?', 'Why is an inverter lighter than an old transformer welder?'), options: [L('תדר מיתוג גבוה מאפשר שנאי קטן בהרבה', 'A high switching frequency allows a much smaller transformer'), L('אין בה שנאי', 'It has no transformer'), L('היא עובדת בלי חשמל', 'It works without electricity')], correct: 0, explain: L('תדר של 10 עד 100 קילוהרץ מצמצם את הליבה והסלילים.', 'A frequency of 10 to 100 kHz shrinks the core and windings.') },
    { q: L('מה פירוש מחזור עבודה של 60% ב-300 אמפר?', 'What does a 60% duty cycle at 300 A mean?'), options: [L('אפשר לרתך 6 מתוך 10 דקות בזרם הזה', 'You can weld 6 of every 10 minutes at that current'), L('המכונה עובדת ב-60% מהזרם', 'The machine runs at 60% of the current'), L('היא כבויה 60% מהחיים', 'It is off for 60% of its life')], correct: 0, explain: L('החישוב הוא על 10 דקות בטמפרטורת סביבה של 40 מעלות.', 'It is measured over 10 minutes at 40 °C ambient.') },
    { q: L('מה תפקיד הגז במיג?', 'What is shielding gas for in MIG?'), options: [L('להגן על הבריכה המותכת מחמצון', 'To protect the molten pool from oxidation'), L('להניע את החוט', 'To drive the wire'), L('לקרר את הטרנזיסטורים', 'To cool the transistors')], correct: 0, explain: L('ב-MMA הציפוי על האלקטרודה מבצע את התפקיד.', 'In MMA the electrode coating does the job.') },
    { q: L('מה קורה בשלב הראשון בממיר?', 'What happens in the first inverter stage?'), options: [L('הרשת מיושרת לזרם ישר', 'The mains is rectified to DC'), L('החוט נמס', 'The wire melts'), L('הגז נפתח', 'The gas opens')], correct: 0, explain: L('אחר כך הוא מומתג שוב לתדר גבוה.', 'Then it is switched again at a high frequency.') },
  ],
  camera: { pos: [1.7, 1.1, 1.9], target: [0.35, 0.25, 0] },
  Scene: Welder,
  Hud: WelderHud,
  caveat: L('הפנים סכמטי ואינו משחזר את מבנה Fronius. קצב החוט, מתח הקשת והדינמיקה התרמית הם מודל להמחשה. מחזור העבודה נלקח מהנתונים שפורסמו ומשולב בין נקודות.', 'The interior is schematic and does not reproduce Fronius’ design. Wire speed, arc voltage and thermal dynamics are illustrative models. Duty cycle comes from published rating points, interpolated between them.'),
}
void est
