/**
 * Inverter split air conditioner (R32): Daikin Perfera FTXM35R + RXM35R9 as the real unit,
 * plus a fixed-speed "teaching" variant to see why the inverter matters.
 * Scene is in real metres, drawn enlarged by K. Refrigerant paths are drawn from the real circuit order.
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { LPart, FlowLine, mat, Html } from '../kit'
import { useLab, stepIndex } from '../store'
import { pub, der, est } from '../../machines/types'
import type { MachineDef, LabStep, SpecRow } from '../types'

const FLY = 'daikin-perfera-flyer', EUR = 'eurovent-rxm35r9', DB = 'daikin-rxm-r-databook', R32G = 'lg-r32', KTH = 'kth-r32', CAR = 'carrier-inverter', LEN = 'lennox-inverter', EPR = 'eprel-daikin', PAN = 'panasonic-inverter'
const L = (he: string, en: string) => ({ he, en })
const K = 2.2

/* ---------- control model ---------- */
const demand = () => (useLab.getState().params.demand ?? 60) / 100
const isFixed = () => useLab.getState().variant === 'fixed'
const leak = () => useLab.getState().whatIf === 'leak'
const dirty = () => useLab.getState().whatIf === 'dirty'
const heating = () => STEPS[stepIndex(STEPS, useLab.getState().t)].id === 'reverse'
const clock = () => performance.now() / 1000
/** compressor speed fraction 0..1 (inverter modulates, fixed-speed cycles on/off) */
const comp = () => {
  const d = demand()
  if (isFixed()) return (clock() % 8) / 8 < Math.max(0.12, d) ? 1 : 0
  return d < 0.02 ? 0 : 0.28 + 0.72 * d
}
const airIn = () => (dirty() ? 0.4 : 1)
const capFactor = () => (leak() ? 0.6 : dirty() ? 0.75 : 1)

/* published part-load points (Eurovent, RXM35R9/FTXM35R): cooling kW → EER */
const PL: [number, number][] = [[1.07, 16.34], [1.62, 10.16], [2.51, 6.27], [3.4, 4.23]]
const eerAt = (q: number) => {
  if (q <= PL[0][0]) return PL[0][1]
  for (let i = 1; i < PL.length; i++) if (q <= PL[i][0]) { const [a, b] = [PL[i - 1], PL[i]]; return a[1] + ((b[1] - a[1]) * (q - a[0])) / (b[0] - a[0]) }
  return PL[PL.length - 1][1]
}

const STEPS: LabStep[] = [
  { id: 'compress', at: 0, name: L('דחיסה', 'Compression'), focus: ['compressor', 'accumulator'],
    basic: L('המדחס שואב גז קר ובלחץ נמוך ודוחס אותו. הדחיסה מחממת את הגז, והוא יוצא חם ובלחץ גבוה.', 'The compressor draws in cool low-pressure gas and squeezes it. Compression heats the gas, so it leaves hot and at high pressure.'),
    eng: L('דחיסה כמעט אדיאבטית: הספק החשמלי נכנס לגז כעבודה. טמפרטורת הפריקה גבוהה בהרבה מטמפרטורת האוויר בחוץ, ולכן החום ניתן לפלוט החוצה. מצבר (accumulator) לפני המדחס מונע כניסת נוזל, שמזיק לדחסן.', 'Near-adiabatic: electrical power enters the gas as work. Discharge temperature is far above outdoor air, so heat can be rejected outside. An accumulator before the compressor stops liquid from reaching it, which would damage it.') },
  { id: 'condense', at: 0.14, name: L('עיבוי (בחוץ)', 'Condensation (outdoors)'), focus: ['condenser', 'outdoorFan'],
    basic: L('הגז החם עובר בסלילים של היחידה החיצונית. מאוורר מעביר אוויר, והגז משחרר חום לאוויר ומתעבה לנוזל.', 'Hot gas flows through the outdoor coil. A fan blows air across it; the gas gives heat to the air and condenses to liquid.'),
    eng: L('בעיבוי הקירור הוא בטמפרטורה כמעט קבועה (חום כמוס). החום שנפלט = חום שנקלט בחדר + הספק המדחס. לכן היחידה החיצונית תמיד "חמה".', 'Condensation is nearly isothermal (latent heat). Heat rejected = heat absorbed indoors + compressor power, which is why the outdoor unit always blows warm air.') },
  { id: 'expand', at: 0.28, name: L('התפשטות', 'Expansion'), focus: ['eev', 'linesets'],
    basic: L('הנוזל הלחוץ עובר דרך שסתום זעיר, והלחץ צונח בבת אחת. הנוזל מתקרר מאוד וחלקו הופך לאדים קרים.', 'The pressurised liquid squeezes through a tiny valve and its pressure drops sharply. It gets very cold and part of it flashes to vapour.'),
    eng: L('שסתום התפשטות אלקטרוני (EEV) שומר על רמת התחממות-יתר קבועה בצאת המאייד. ההתפשטות איזואנתלפית (h קבוע), ולכן הטמפרטורה יורדת לפי הלחץ.', 'An electronic expansion valve (EEV) holds a set superheat at the evaporator outlet. Expansion is isenthalpic (h constant), so temperature falls with pressure.') },
  { id: 'evaporate', at: 0.42, name: L('אידוי (בפנים)', 'Evaporation (indoors)'), focus: ['evaporator', 'filter'],
    basic: L('התערובת הקרה עוברת בסלילים של היחידה הפנימית. האוויר החם של החדר נושב עליהם, החום עובר לנוזל, והוא מתאדה.', 'The cold mixture runs through the indoor coil. Warm room air blows across it, heat moves into the fluid and it boils off.'),
    eng: L('האידוי קולט חום כמוס מהאוויר. אם טמפרטורת פני הסליל נמוכה מנקודת הטל, אדי מים מתעבים (הסרת לחות); אם היא מתחת ל-0°C, נוצר קרח. הסינון המלוכלך מקטין ספיקת אוויר ומקרב לכך.', 'Evaporation absorbs latent heat from the air. If the coil surface is below the dew point, water condenses (dehumidification); below 0 °C, ice forms. A dirty filter cuts airflow and pushes toward that.') },
  { id: 'air', at: 0.56, name: L('פיזור אוויר', 'Air delivery'), focus: ['indoorFan', 'louver', 'evaporator'],
    basic: L('מאוורר ארוך (צלבי) שואב את האוויר דרך הסליל ופולט אותו קר לחדר, כשהתריסים מכוונים אותו.', 'A long cross-flow fan pulls air through the coil and pushes it out cold, steered by the louver.'),
    eng: L('מאוורר צלבי (tangential) נותן ספיקה אחידה לאורך כל היחידה בקול נמוך. מהירות המאוורר מתכווננת, ולכן ההספק הקולי משתנה בין מצב שקט לגבוה.', 'A tangential (cross-flow) fan gives even flow along the whole width at low noise. Fan speed is adjustable, so sound level changes between silent and high.') },
  { id: 'inverter', at: 0.7, name: L('האינוורטר', 'The inverter'), focus: ['inverterBoard', 'compressor'],
    basic: L('מערכת רגילה מדליקה ומכבה את המדחס. באינוורטר הוא מסתובב לאט כשצריך מעט קירור ומהר כשצריך הרבה, כך שהוא כמעט אף פעם לא נעצר.', 'An ordinary AC switches the compressor on and off. An inverter spins it slowly when little cooling is needed and fast when a lot is, so it hardly ever stops.'),
    eng: L('הממיר מייצר AC בתדר ובמתח משתנים מ-DC. הספק קירור ≈ ספיקת המסה × הפרש אנתלפיה, ולכן הוא עולה פחות או יותר עם התדר. ביעילות: בעומס חלקי המעבים והמאייד גדולים ביחס לעומס, ההפרש בטמפרטורה קטן, וה-EER עולה. בנתוני Eurovent: EER 4.23 בעומס מלא, ו-16.34 ב-1.07 kW.', 'The drive makes variable-frequency, variable-voltage AC from DC. Cooling ≈ mass flow × enthalpy difference, so it follows frequency. At part load the coils are oversized for the duty, temperature lift shrinks and EER rises. Eurovent data: EER 4.23 at full load, 16.34 at 1.07 kW.') },
  { id: 'reverse', at: 0.84, name: L('חימום: מחזור הפוך', 'Heating: reversed cycle'), focus: ['fourWay', 'linesets'],
    basic: L('שסתום ארבע-דרכי הופך את כיוון הזרימה. הסליל הפנימי הופך לחם והחיצוני לקר, והמזגן מושך חום מהחוץ אל הבית.', 'A four-way valve reverses the flow. The indoor coil becomes the hot one and the outdoor coil the cold one, pulling heat from outside into the house.'),
    eng: L('משאבת חום: COP = חום מועבר / הספק חשמלי. ביחידה זו COP 4.04: על כל 1 kW חשמל מועברים כ-4 kW חום, כי רוב החום נשאב מהאוויר החיצוני ולא נוצר. בטמפרטורות נמוכות הסליל החיצוני מתכסה בקרח ויש הפשרה.', 'A heat pump: COP = heat delivered / electrical power. This unit has COP 4.04: about 4 kW of heat per 1 kW of electricity because most of it is moved from outside air rather than made. In cold weather the outdoor coil frosts and the unit defrosts.') },
]

/* ---------- geometry helpers ---------- */
type P3 = [number, number, number]
const tubeGeo = (pts: P3[], r: number) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), false, 'centripetal'), Math.max(8, pts.length * 6), r, 8)

const OUT: P3 = [1.0, 0, 0]
const IND: P3 = [-1.2, 0.8, 0]
const O = (x: number, y: number, z: number): P3 => [OUT[0] + x, OUT[1] + y, OUT[2] + z]
const I = (x: number, y: number, z: number): P3 => [IND[0] + x, IND[1] + y, IND[2] + z]

/* refrigerant circuit segments, each in COOLING direction */
const SEG = (() => {
  const oc: P3[] = []
  for (let i = 0; i < 6; i++) { const y = 0.27 - i * 0.07; const a = i % 2 === 0 ? -0.36 : 0.36; oc.push(O(a, y, -0.15), O(-a, y, -0.15)) }
  const ic: P3[] = []
  for (let i = 0; i < 4; i++) { const y = 0.1 - i * 0.025; const a = i % 2 === 0 ? 0.34 : -0.34; ic.push(I(a, y, 0.045), I(-a, y, 0.045)) }
  // indoor coil goes liquid-in (right) → gas-out; start at x=+.34
  return {
    suc: [O(-0.1, -0.1, 0.0), O(-0.2, -0.12, 0.0), O(-0.22, -0.1, 0.0)] as P3[],
    dis: [O(-0.22, -0.02, 0.02), O(-0.22, 0.08, 0.02), O(-0.2, 0.14, 0.02)] as P3[],
    x1: [O(-0.2, 0.14, 0.02), O(-0.3, 0.2, -0.05), O(-0.36, 0.27, -0.15)] as P3[],
    oc,
    l1: [oc[oc.length - 1], O(0.3, -0.12, -0.1), O(0.32, -0.26, 0.0)] as P3[],
    l2: [O(0.32, -0.26, 0.0), O(0.36, -0.3, 0.08), O(0.42, -0.33, 0.1)] as P3[],
    ll: [O(0.42, -0.33, 0.1), O(0.42, -0.5, 0.1), [-0.62, -0.5, 0.1], [-0.62, 0.65, 0.1], I(0.38, -0.12, 0.06)] as P3[],
    ic: [I(0.38, -0.12, 0.06), ...ic.slice(0), I(-0.38, -0.05, 0.05)] as P3[],
    gl: [I(-0.38, -0.05, 0.05), I(-0.43, -0.13, 0.08), [-0.7, 0.65, 0.18], [-0.7, -0.56, 0.18], O(0.5, -0.56, 0.18), O(0.45, -0.34, 0.14)] as P3[],
    g2: [O(0.45, -0.34, 0.14), O(0.1, -0.3, 0.1), O(-0.2, 0.12, 0.05)] as P3[],
    x2: [O(-0.2, 0.12, 0.05), O(-0.12, 0.0, 0.0), O(-0.1, -0.1, 0.0)] as P3[],
  }
})()
const rev = (p: P3[]) => [...p].reverse()

/* ---------- indoor unit ---------- */
function IndoorUnit() {
  const fan = useRef<THREE.Group>(null), louver = useRef<THREE.Group>(null), ice = useRef<THREE.Group>(null)
  const m = useMemo(() => ({
    shell: mat.paint('#eef1f5'), glass: mat.glass('#cfd8e3', 0.22), fin: mat.metal('#9fb4c8', 0.35, 0.6), copper: mat.copper(),
    blade: mat.metal('#dfe5ec', 0.4, 0.3), dark: mat.dark(), filter: new THREE.MeshStandardMaterial({ color: '#f3f4f6', transparent: true, opacity: 0.5, roughness: 0.9 }),
    ice: new THREE.MeshStandardMaterial({ color: '#e6f6ff', roughness: 0.2, transparent: true, opacity: 0.85 }), pan: mat.paint('#7aa2c8'),
  }), [])
  useFrame((_, dt) => {
    const s = useLab.getState()
    const k = (s.playing ? s.speed : 0) * dt
    const c = comp()
    if (fan.current) fan.current.rotation.x += 14 * (c > 0 ? 0.35 + 0.65 * c : 0.2) * airIn() * k
    if (louver.current) louver.current.rotation.x = THREE.MathUtils.lerp(louver.current.rotation.x, STEPS[stepIndex(STEPS, s.t)].id === 'air' ? 0.5 + 0.2 * Math.sin(clock() * 1.5) : 0.15, 0.06)
    if (ice.current) ice.current.visible = leak() || dirty()
    m.filter.color.set(dirty() ? '#8b6f47' : '#f3f4f6'); m.filter.opacity = dirty() ? 0.8 : 0.5
  })
  return (
    <group position={IND}>
      <LPart id="indoorShell" explode={[0, 0.3, 0.3]}>
        <mesh position={[0, 0, 0.1]} material={m.glass}><boxGeometry args={[0.8, 0.29, 0.02]} /></mesh>
        <mesh position={[0, 0.145, 0]} material={m.shell}><boxGeometry args={[0.8, 0.012, 0.21]} /></mesh>
        <mesh position={[0, -0.145, -0.02]} material={m.shell}><boxGeometry args={[0.8, 0.012, 0.17]} /></mesh>
        <mesh position={[0, 0, -0.1]} material={m.shell}><boxGeometry args={[0.8, 0.29, 0.012]} /></mesh>
      </LPart>
      <LPart id="filter" explode={[0, 0.2, 0.4]}>
        <mesh position={[0, 0.09, 0.085]} rotation={[0.25, 0, 0]} material={m.filter}><boxGeometry args={[0.74, 0.12, 0.004]} /></mesh>
      </LPart>
      <LPart id="evaporator" explode={[0, 0.3, 0.2]}>
        <mesh position={[0, 0.06, 0.055]} rotation={[-0.55, 0, 0]} material={m.fin}><boxGeometry args={[0.74, 0.12, 0.016]} /></mesh>
        <mesh position={[0, 0.05, -0.035]} rotation={[0.6, 0, 0]} material={m.fin}><boxGeometry args={[0.74, 0.1, 0.016]} /></mesh>
        {[0.1, 0.075, 0.05, 0.025].map((y, i) => <mesh key={i} position={[0, y, 0.045]} rotation={[0, 0, Math.PI / 2]} material={m.copper}><cylinderGeometry args={[0.005, 0.005, 0.76, 8]} /></mesh>)}
        <group ref={ice}>
          <mesh position={[0, 0.06, 0.066]} rotation={[-0.55, 0, 0]} material={m.ice}><boxGeometry args={[0.74, 0.12, 0.006]} /></mesh>
          <mesh position={[0, 0.05, -0.046]} rotation={[0.6, 0, 0]} material={m.ice}><boxGeometry args={[0.74, 0.1, 0.006]} /></mesh>
        </group>
        <mesh position={[0, -0.05, 0.02]} material={m.pan}><boxGeometry args={[0.76, 0.01, 0.07]} /></mesh>
      </LPart>
      <LPart id="indoorFan" explode={[0, -0.2, 0.3]}>
        <group ref={fan} position={[0, -0.03, 0.01]}>
          {Array.from({ length: 20 }, (_, k) => (
            <group key={k} rotation={[(k / 20) * Math.PI * 2, 0, 0]}><mesh position={[0, 0.045, 0]} rotation={[0.3, 0, 0]} material={m.blade}><boxGeometry args={[0.7, 0.025, 0.003]} /></mesh></group>
          ))}
          <mesh rotation={[0, 0, Math.PI / 2]} material={m.dark}><cylinderGeometry args={[0.008, 0.008, 0.78, 8]} /></mesh>
        </group>
      </LPart>
      <LPart id="louver" explode={[0, -0.3, 0.3]}>
        <group ref={louver} position={[0, -0.14, 0.07]}><mesh position={[0, -0.02, 0.0]} material={m.shell}><boxGeometry args={[0.72, 0.04, 0.006]} /></mesh></group>
      </LPart>
      <Html position={[0, 0.3, 0]} center><div className="whitespace-nowrap rounded bg-ink-900/80 px-1.5 py-0.5 text-[10.5px] text-slate-400">{document.documentElement.lang === 'en' ? 'indoor unit' : 'יחידה פנימית'}</div></Html>
    </group>
  )
}

/* ---------- outdoor unit ---------- */
function OutdoorUnit() {
  const prop = useRef<THREE.Group>(null), cmp = useRef<THREE.Group>(null), valve = useRef<THREE.Mesh>(null)
  const m = useMemo(() => ({
    shell: mat.paint('#d7dce3'), glass: mat.glass('#cfd8e3', 0.18), fin: mat.metal('#a0b0c2', 0.4, 0.6), copper: mat.copper(),
    blade: mat.metal('#4b5563', 0.4, 0.3), comp: mat.paint('#2f3a49'), acc: mat.paint('#6b7280'), board: mat.paint('#15803d'), dark: mat.dark(), eev: mat.metal('#d4a017', 0.35, 0.6), four: mat.metal('#c0c6cf', 0.3, 0.6), sv: mat.metal('#b0884a', 0.35, 0.6),
  }), [])
  useFrame((_, dt) => {
    const s = useLab.getState()
    const k = (s.playing ? s.speed : 0) * dt
    const c = comp()
    if (prop.current) prop.current.rotation.z -= 12 * (0.15 + 0.85 * c) * k
    if (cmp.current) { const j = 0.0015 * c; cmp.current.position.x = -0.22 + Math.sin(clock() * 60) * j; cmp.current.position.z = Math.cos(clock() * 53) * j }
    if (valve.current) valve.current.rotation.z = THREE.MathUtils.lerp(valve.current.rotation.z, heating() ? Math.PI : 0, 0.08)
  })
  return (
    <group position={OUT}>
      <LPart id="outdoorShell" explode={[0, 0, 0.5]}>
        <mesh position={[0, 0, 0.185]} material={m.glass}><boxGeometry args={[0.87, 0.73, 0.012]} /></mesh>
        <mesh position={[0, 0.365, 0]} material={m.shell}><boxGeometry args={[0.87, 0.012, 0.37]} /></mesh>
        <mesh position={[0, -0.365, 0]} material={m.shell}><boxGeometry args={[0.87, 0.012, 0.37]} /></mesh>
      </LPart>
      <LPart id="condenser" explode={[0, 0, -0.6]}>
        <mesh position={[0, 0, -0.165]} material={m.fin}><boxGeometry args={[0.8, 0.66, 0.03]} /></mesh>
        {[0.27, 0.2, 0.13, 0.06, -0.01, -0.08].map((y, i) => <mesh key={i} position={[0, y, -0.15]} rotation={[0, 0, Math.PI / 2]} material={m.copper}><cylinderGeometry args={[0.005, 0.005, 0.74, 8]} /></mesh>)}
      </LPart>
      <LPart id="outdoorFan" explode={[0, 0, 0.8]}>
        <group position={[0.12, 0.02, 0.15]}>
          <mesh material={m.dark}><torusGeometry args={[0.21, 0.01, 8, 40]} /></mesh>
          <group ref={prop}>
            {[0, 1, 2].map((k) => <group key={k} rotation={[0, 0, (k / 3) * Math.PI * 2]}><mesh position={[0.1, 0, 0]} rotation={[0.5, 0, 0]} material={m.blade}><boxGeometry args={[0.18, 0.1, 0.006]} /></mesh></group>)}
            <mesh rotation={[Math.PI / 2, 0, 0]} material={m.dark}><cylinderGeometry args={[0.03, 0.03, 0.04, 12]} /></mesh>
          </group>
        </group>
      </LPart>
      <LPart id="compressor" explode={[-0.3, 0.2, 0]}>
        <group ref={cmp} position={[-0.22, -0.18, 0]}>
          <mesh material={m.comp}><cylinderGeometry args={[0.075, 0.075, 0.26, 20]} /></mesh>
          <mesh position={[0, 0.14, 0]} material={m.comp}><sphereGeometry args={[0.075, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2]} /></mesh>
        </group>
      </LPart>
      <LPart id="accumulator" explode={[0.0, 0.3, 0.3]}>
        <mesh position={[-0.08, -0.18, 0.0]} material={m.acc}><cylinderGeometry args={[0.04, 0.04, 0.22, 16]} /></mesh>
      </LPart>
      <LPart id="fourWay" explode={[-0.2, 0.3, 0.1]}>
        <mesh position={[-0.2, 0.12, 0.04]} rotation={[0, 0, Math.PI / 2]} material={m.four}><cylinderGeometry args={[0.022, 0.022, 0.12, 12]} /></mesh>
        <mesh ref={valve} position={[-0.2, 0.12, 0.04]} material={m.dark}><boxGeometry args={[0.04, 0.012, 0.012]} /></mesh>
      </LPart>
      <LPart id="eev" explode={[0, -0.3, 0.3]}>
        <mesh position={[0.32, -0.26, 0]} material={m.eev}><cylinderGeometry args={[0.022, 0.022, 0.05, 12]} /></mesh>
        <mesh position={[0.32, -0.21, 0]} material={m.dark}><cylinderGeometry args={[0.028, 0.028, 0.05, 12]} /></mesh>
      </LPart>
      <LPart id="inverterBoard" explode={[0.2, 0.5, 0]}>
        <mesh position={[0.3, 0.26, -0.08]} material={m.board}><boxGeometry args={[0.22, 0.16, 0.012]} /></mesh>
        {[[0.24, 0.3], [0.32, 0.3], [0.28, 0.22]].map(([x, y], i) => <mesh key={i} position={[x, y, -0.065]} material={m.dark}><boxGeometry args={[0.05, 0.04, 0.025]} /></mesh>)}
      </LPart>
      <LPart id="serviceValves" explode={[0.3, -0.2, 0.3]}>
        <mesh position={[0.42, -0.33, 0.1]} material={m.sv}><cylinderGeometry args={[0.016, 0.016, 0.04, 10]} /></mesh>
        <mesh position={[0.45, -0.34, 0.14]} material={m.sv}><cylinderGeometry args={[0.02, 0.02, 0.04, 10]} /></mesh>
      </LPart>
      <Html position={[0, 0.5, 0]} center><div className="whitespace-nowrap rounded bg-ink-900/80 px-1.5 py-0.5 text-[10.5px] text-slate-400">{document.documentElement.lang === 'en' ? 'outdoor unit' : 'יחידה חיצונית'}</div></Html>
    </group>
  )
}

/* ---------- pipes and flows ---------- */
function Lines() {
  const m = useMemo(() => ({ cu: mat.copper(), ins: new THREE.MeshStandardMaterial({ color: '#e8e8ea', roughness: 0.9, transparent: true, opacity: 0.55 }) }), [])
  const geos = useMemo(() => {
    const all = Object.entries(SEG).map(([k, v]) => [k, tubeGeo(v, k === 'll' || k === 'l1' || k === 'l2' ? 0.006 : k === 'oc' || k === 'ic' ? 0.0055 : 0.008)] as const)
    return all
  }, [])
  const insul = useMemo(() => [tubeGeo(SEG.ll, 0.014), tubeGeo(SEG.gl, 0.02)], [])
  return (
    <LPart id="linesets" explode={[0, 0, 0.5]}>
      {geos.map(([k, g]) => <mesh key={k} geometry={g} material={m.cu} />)}
      {insul.map((g, i) => <mesh key={i} geometry={g} material={m.ins} userData={{ noHL: true }} />)}
    </LPart>
  )
}

const C = { hot: '#f87171', liq: '#fb923c', cold: '#22d3ee', gas: '#93c5fd' }
function Flows() {
  const on = () => comp()
  const cool = () => (heating() ? 0 : on() * capFactor())
  const heat = () => (heating() ? on() * capFactor() : 0)
  const always = () => on() * capFactor()
  const F = (pts: P3[], color: string, rate: () => number, count = 10, key?: string) => <FlowLine key={key} points={pts} color={color} count={count} size={0.014} rate={rate} speed={1.1} />
  return (
    <>
      {/* shared segments */}
      {F(SEG.suc, C.gas, always, 5, 'suc')}
      {F(SEG.dis, C.hot, always, 5, 'dis')}
      {F(SEG.x2, C.gas, always, 5, 'x2')}
      {/* cooling direction */}
      {F(SEG.x1, C.hot, cool, 6, 'c-x1')}
      {F(SEG.oc, C.hot, cool, 22, 'c-oc')}
      {F(SEG.l1, C.liq, cool, 8, 'c-l1')}
      {F(SEG.l2, C.liq, cool, 6, 'c-l2')}
      {F(SEG.ll, C.liq, cool, 30, 'c-ll')}
      {F(SEG.ic, C.cold, cool, 18, 'c-ic')}
      {F(SEG.gl, C.gas, cool, 30, 'c-gl')}
      {F(SEG.g2, C.gas, cool, 8, 'c-g2')}
      {/* heating: reversed */}
      {F(rev(SEG.g2), C.hot, heat, 8, 'h-g2')}
      {F(rev(SEG.gl), C.hot, heat, 30, 'h-gl')}
      {F(rev(SEG.ic), C.hot, heat, 18, 'h-ic')}
      {F(rev(SEG.ll), C.liq, heat, 30, 'h-ll')}
      {F(rev(SEG.l2), C.liq, heat, 6, 'h-l2')}
      {F(rev(SEG.l1), C.cold, heat, 8, 'h-l1')}
      {F(rev(SEG.oc), C.cold, heat, 22, 'h-oc')}
      {F(rev(SEG.x1), C.gas, heat, 6, 'h-x1')}
      {/* room and outdoor air */}
      <FlowLine points={[I(0.2, 0.2, 0.2), I(0.2, 0.12, 0.1), I(0.2, 0.06, 0.04)]} color="#fdba74" count={12} size={0.012} rate={() => (comp() > 0 ? 0.3 + 0.7 * comp() : 0.15) * airIn()} />
      <FlowLine points={[I(-0.2, 0.2, 0.2), I(-0.2, 0.12, 0.1), I(-0.2, 0.06, 0.04)]} color="#fdba74" count={12} size={0.012} rate={() => (comp() > 0 ? 0.3 + 0.7 * comp() : 0.15) * airIn()} />
      <FlowLine points={[I(0.2, -0.03, 0.01), I(0.2, -0.16, 0.08), I(0.2, -0.4, 0.3)]} color="#7dd3fc" count={14} size={0.014} rate={() => (heating() ? 0 : comp() * 0.9 * airIn())} />
      <FlowLine points={[I(-0.2, -0.03, 0.01), I(-0.2, -0.16, 0.08), I(-0.2, -0.4, 0.3)]} color="#7dd3fc" count={14} size={0.014} rate={() => (heating() ? 0 : comp() * 0.9 * airIn())} />
      <FlowLine points={[I(0.2, -0.03, 0.01), I(0.2, -0.16, 0.08), I(0.2, -0.4, 0.3)]} color="#fb923c" count={14} size={0.014} rate={() => (heating() ? comp() * 0.9 * airIn() : 0)} />
      <FlowLine points={[I(-0.2, -0.03, 0.01), I(-0.2, -0.16, 0.08), I(-0.2, -0.4, 0.3)]} color="#fb923c" count={14} size={0.014} rate={() => (heating() ? comp() * 0.9 * airIn() : 0)} />
      <FlowLine points={[O(-0.5, 0.2, -0.45), O(-0.3, 0.2, -0.2), O(0.0, 0.1, 0.05), O(0.12, 0.02, 0.5)]} color={'#93c5fd'} count={16} size={0.016} rate={() => (heating() ? comp() * 0.9 : comp())} />
      <FlowLine points={[O(0.4, -0.1, -0.45), O(0.3, -0.1, -0.2), O(0.1, 0.0, 0.05), O(0.12, 0.02, 0.5)]} color={'#93c5fd'} count={16} size={0.016} rate={() => (heating() ? comp() * 0.9 : comp())} />
    </>
  )
}

function ACHud() {
  const variant = useLab((st) => st.variant) || 'daikin'
  const [, tick] = useState(0)
  useEffect(() => { const id = setInterval(() => tick((x) => x + 1), 250); return () => clearInterval(id) }, [])
  const en = document.documentElement.lang === 'en'
  const d = demand()
  const c = comp()
  const hf = heating()
  const full = hf ? 4.0 : 3.4
  const fixed = variant === 'fixed'
  const q = fixed ? (c > 0 ? full * capFactor() : 0) : (c > 0 ? (1.07 + (full - 1.07) * d) * capFactor() : 0)
  const eer = fixed ? 4.23 * (leak() ? 0.8 : 1) : eerAt(hf ? Math.min(q, 3.4) : q) * (leak() ? 0.8 : 1)
  const p = q > 0 ? (q / eer) * 1000 : 0
  const hz = fixed ? (c > 0 ? 50 : 0) : c > 0 ? Math.round(20 + 70 * d) : 0
  return (
    <div dir="ltr" className="inline-flex flex-wrap gap-3 rounded-lg border border-ink-700 bg-ink-900/85 px-2.5 py-1.5 font-mono text-[11px] text-sky-200">
      <span>{hf ? (en ? 'heat' : 'חימום') : (en ? 'cool' : 'קירור')} {q.toFixed(2)} kW</span>
      <span>{en ? 'power' : 'הספק'} {p.toFixed(0)} W</span>
      <span>EER {q > 0 ? eer.toFixed(1) : '–'}</span>
      <span className="text-amber-300/80">{hz} Hz ({en ? 'est.' : 'משוער'})</span>
    </div>
  )
}

function Plant() {
  const wall = useMemo(() => mat.paint('#2a3140'), [])
  return (
    <group scale={K} position={[0.2, 0.3, -0.4]}>
      <mesh position={[-1.2, 0.8, -0.14]} material={wall}><boxGeometry args={[1.5, 0.8, 0.03]} /></mesh>
      <IndoorUnit />
      <OutdoorUnit />
      <Lines />
      <Flows />
    </group>
  )
}

const AIR = (rows: SpecRow[]) => rows

export const AC: MachineDef = {
  id: 'inverter-ac',
  category: 'home',
  icon: 'snow',
  name: L('מזגן מפוצל אינוורטר', 'Inverter split AC'),
  tagline: L('Daikin Perfera FTXM35R/RXM35R9 עם R32, ומקבילה ללא אינוורטר להשוואה', 'Daikin Perfera FTXM35R/RXM35R9 with R32, and a fixed-speed twin for comparison'),
  systems: [
    { id: 'indoor', name: L('יחידה פנימית', 'Indoor unit'), color: '#60a5fa' },
    { id: 'outdoor', name: L('יחידה חיצונית', 'Outdoor unit'), color: '#fb923c' },
    { id: 'circuit', name: L('מעגל קירור', 'Refrigerant circuit'), color: '#22d3ee' },
    { id: 'control', name: L('בקרה', 'Control'), color: '#4ade80' },
  ],
  parts: [
    { id: 'compressor', system: 'outdoor', name: L('מדחס', 'Compressor'), basic: L('הלב של המזגן. דוחס את גז הקירור, ומסתובב לפי הצורך.', 'The heart of the AC. Squeezes the refrigerant gas and spins at the speed needed.'), eng: L('מדחס רוטרי הרמטי בהנעת מנוע DC ללא מברשות (סוג מוערך). שמן: FW68DA לפי דף הנתונים של סדרת RXM-R.', 'A hermetic rotary compressor with a brushless DC motor (type estimated). Oil: FW68DA per the RXM-R data book.') },
    { id: 'accumulator', system: 'outdoor', name: L('מצבר (Accumulator)', 'Accumulator'), basic: L('מכל קטן לפני המדחס שמונע כניסת נוזל. המדחס עשוי לגז בלבד.', 'A small tank before the compressor that keeps liquid out. The compressor is built for gas only.') },
    { id: 'condenser', system: 'outdoor', name: L('מעבה (סליל חיצוני)', 'Condenser (outdoor coil)'), basic: L('סליל נחושת עם סנפירי אלומיניום. הגז החם משחרר בו חום לאוויר החיצוני.', 'A copper coil with aluminium fins where hot gas gives heat to outdoor air.') },
    { id: 'outdoorFan', system: 'outdoor', name: L('מאוורר חיצוני', 'Outdoor fan'), basic: L('מדחף שמעביר אוויר דרך המעבה. מהירותו עולה עם עומס המדחס.', 'A propeller moving air through the condenser; it speeds up with compressor load.') },
    { id: 'fourWay', system: 'circuit', name: L('שסתום ארבע-דרכי', 'Four-way reversing valve'), basic: L('הופך את כיוון הזרימה, וכך המזגן עובר מקירור לחימום.', 'Reverses the flow so the unit can switch between cooling and heating.') },
    { id: 'eev', system: 'circuit', name: L('שסתום התפשטות אלקטרוני (EEV)', 'Electronic expansion valve (EEV)'), basic: L('הפתח הזעיר שבו הלחץ צונח והנוזל מתקרר. מנוע זעיר מתאים את הפתיחה.', 'The tiny opening where pressure drops and the liquid chills; a small motor sets the opening.') },
    { id: 'linesets', system: 'circuit', name: L('צנרת נחושת מבודדת', 'Insulated copper lines'), basic: L('שני צינורות בין היחידות: דק לנוזל ועבה לגז. העבה מבודד כי הוא קר.', 'Two pipes between the units: thin for liquid, thick for gas. The thick one is insulated because it runs cold.'), eng: L('קוטר הנוזל 6.4 מ״מ והגז 9.5 מ״מ. עד 10 מ׳ אין צורך בגז נוסף, ומעבר לכך 0.02 ק״ג למטר.', 'Liquid 6.4 mm, gas 9.5 mm. Up to 10 m needs no extra charge; beyond that 0.02 kg per metre.') },
    { id: 'serviceValves', system: 'circuit', name: L('שסתומי שירות', 'Service valves'), basic: L('נקודות חיבור של הצנרת ליחידה החיצונית. משמשים להתקנה ולמילוי.', 'Where the lines connect to the outdoor unit, used for installation and charging.') },
    { id: 'inverterBoard', system: 'control', name: L('לוח אינוורטר', 'Inverter board'), basic: L('מקבל חשמל רגיל ומייצר ממנו תדר משתנה למדחס, כדי שיסתובב לאט או מהר.', 'Takes mains power and makes a variable frequency for the compressor so it spins slow or fast.') },
    { id: 'evaporator', system: 'indoor', name: L('מאייד (סליל פנימי)', 'Evaporator (indoor coil)'), basic: L('הסליל הקר. האוויר החם של החדר מושך בו חום, והנוזל מתאדה.', 'The cold coil. Warm room air gives up heat to it and the fluid boils away.') },
    { id: 'filter', system: 'indoor', name: L('מסנן אבק', 'Air filter'), basic: L('רשת שלוכדת אבק לפני הסליל. כשהיא סתומה, זרימת האוויר יורדת.', 'A mesh that traps dust before the coil. When clogged, airflow falls.') },
    { id: 'indoorFan', system: 'indoor', name: L('מאוורר צלבי', 'Cross-flow fan'), basic: L('גליל ארוך עם להבים, שמוציא אוויר לאורך כל רוחב היחידה.', 'A long bladed drum that blows air along the full width of the unit.') },
    { id: 'louver', system: 'indoor', name: L('תריס', 'Louver'), basic: L('הלוח התחתון שמכוון את האוויר.', 'The lower flap that steers the air.') },
    { id: 'indoorShell', system: 'indoor', name: L('מארז פנימי', 'Indoor casing'), basic: L('המארז, מוצג שקוף למחצה.', 'The casing, shown half-transparent.') },
    { id: 'outdoorShell', system: 'outdoor', name: L('מארז חיצוני', 'Outdoor casing'), basic: L('המארז, מוצג שקוף למחצה.', 'The casing, shown half-transparent.') },
  ],
  steps: STEPS,
  cycleSeconds: 42,
  whatIfs: [
    { id: 'leak', name: L('נזילת גז', 'Refrigerant leak'), focus: ['linesets', 'evaporator', 'eev'],
      basic: L('כשחסר גז, הלחץ יורד והמאייד קר מדי בחלקים ממנו. הקירור נחלש, והסליל מתכסה בקרח.', 'With too little refrigerant, pressure falls and parts of the evaporator get too cold. Cooling weakens and the coil ices up.'),
      eng: L('מטען נמוך מוריד את לחץ ההתאדות, ואיתו את טמפרטורת הסליל. אם היא מתחת ל-0°C, נוצר קרח שחוסם אוויר. התחממות-יתר גבוהה מעידה על חוסר גז. R32 הוא A2L (דליק קלות), ולכן נזילה מחייבת תיקון מקצועי.', 'Low charge lowers evaporating pressure and coil temperature; below 0 °C ice forms and blocks airflow. High superheat indicates undercharge. R32 is classed A2L (mildly flammable), so leaks need professional repair.') },
    { id: 'dirty', name: L('מסנן סתום', 'Clogged filter'), focus: ['filter', 'evaporator', 'indoorFan'],
      basic: L('המסנן כהה והאוויר שעובר בו קטן. הסליל מקבל פחות חום ויכול להתקרר עד קרח, והחדר מתקרר לאט יותר.', 'The filter turns brown and less air passes. The coil gets less heat and can freeze, and the room cools slower.'),
      eng: L('ספיקה נמוכה מקטינה את מקדם העברת החום האפקטיבי ואת קיבולת הקירור, וטמפרטורת פני הסליל יורדת. לכן ניקוי מסננים הוא התחזוקה העיקרית של מזגן מפוצל.', 'Less airflow reduces effective heat transfer and capacity while coil surface temperature drops. That is why cleaning filters is the main upkeep on a split AC.') },
  ],
  variants: [
    { id: 'daikin', name: L('Daikin Perfera FTXM35R + RXM35R9 (אינוורטר)', 'Daikin Perfera FTXM35R + RXM35R9 (inverter)'), real: true, specs: [
      { title: L('קירור וחימום', 'Cooling and heating'), rows: AIR([
        { label: L('הספק קירור נומינלי', 'Rated cooling'), f: pub('3.40', EUR), unit: 'kW' },
        { label: L('הספק חשמלי בקירור', 'Cooling input power'), f: pub('0.80', EUR), unit: 'kW' },
        { label: L('EER', 'EER'), f: pub('4.23', EUR, L('3.40/0.80 = 4.25, והפער עיגול', '3.40/0.80 = 4.25; the gap is rounding')) },
        { label: L('הספק חימום נומינלי', 'Rated heating'), f: pub('4.00', EUR), unit: 'kW' },
        { label: L('הספק חשמלי בחימום', 'Heating input power'), f: pub('0.99', EUR), unit: 'kW' },
        { label: L('COP', 'COP'), f: pub('4.04', EUR) },
        { label: L('SEER / SCOP', 'SEER / SCOP'), f: pub('8.65 / 5.10', EUR) },
        { label: L('צריכה שנתית בקירור', 'Annual cooling energy'), f: pub('137', EUR), unit: 'kWh' },
      ]) },
      { title: L('יעילות בעומס חלקי (הנקודות המפורסמות)', 'Part-load efficiency (published points)'), rows: AIR([
        { label: L('1.07 kW', 'at 1.07 kW'), f: pub('EER 16.34', EUR, L('נקודות הבדיקה לפי EN 14825 הן בתנאי חוץ שונים מהעומס המלא. אין להשוות חד-משמעית', 'EN 14825 part-load test points use different outdoor conditions from full load, so do not compare them one-to-one')) },
        { label: L('1.62 kW', 'at 1.62 kW'), f: pub('EER 10.16', EUR) },
        { label: L('2.51 kW', 'at 2.51 kW'), f: pub('EER 6.27', EUR) },
      ]) },
      { title: L('גז ומערכת', 'Refrigerant and system'), rows: AIR([
        { label: L('גז קירור', 'Refrigerant'), f: pub('R32', FLY) },
        { label: L('GWP', 'GWP'), f: pub('675', FLY, L('ערך GWP ל-100 שנה', '100-year GWP'))},
        { label: L('מטען מהמפעל', 'Factory charge'), f: pub('0.76', EUR), unit: 'kg' },
        { label: L('שווה ערך CO₂', 'CO₂-equivalent'), f: der('0.51 t', L('0.76 × 675 / 1000. דף Daikin מציין 0.52, פער קטן בעיגול', '0.76 × 675 / 1000. Daikin’s flyer prints 0.52, a small rounding gap'), FLY) },
        { label: L('צנרת: נוזל / גז', 'Pipes: liquid / gas'), f: pub('6.4 / 9.5 mm', FLY, L('מטבלה משותפת לכמה דגמים. כדאי לאמת לדגם הספציפי', 'From a multi-model table; verify for your exact model')) },
        { label: L('אורך צנרת מרבי', 'Max pipe length'), f: pub('20 m', FLY, L('מטבלה משותפת לכמה דגמים', 'From a multi-model table')) },
        { label: L('ללא מילוי נוסף עד', 'No extra charge up to'), f: pub('10 m', FLY) },
        { label: L('מילוי נוסף', 'Additional charge'), f: pub('0.02 kg/m', FLY) },
        { label: L('שמן במדחס', 'Compressor oil'), f: pub('FW68DA', DB) },
        { label: L('סוג המדחס', 'Compressor type'), f: est('rotary', L('לא מצאתי פרסום רשמי. סוג מוערך', 'No official publication found; type estimated')) },
      ]) },
      { title: L('יחידה פנימית', 'Indoor unit'), rows: AIR([
        { label: L('משקל', 'Weight'), f: pub('10', FLY, L('עותק מארח של חוברת Daikin', 'Hosted copy of the Daikin brochure')), unit: 'kg' },
        { label: L('רעש מרבי / שקט', 'Sound: high / silent'), f: pub('45 / 19 dB(A)', FLY, L('הלחץ הקולי בקירור', 'Sound pressure, cooling')) },
        { label: L('מידות (ג׳ × ר׳ × ע׳)', 'Dimensions (H × W × D)'), f: est('0.29 × 0.80 × 0.21 m', L('לצורך הציור בלבד', 'For the drawing only')) },
      ]) },
    ] },
    { id: 'fixed', name: L('מזגן רגיל ללא אינוורטר (להשוואה)', 'Fixed-speed AC (for comparison)'), real: false, specs: [
      { title: L('ערכים לימודיים', 'Teaching values'), rows: AIR([
        { label: L('הספק קירור', 'Cooling'), f: est('3.40 kW', L('זהה למזגן האמיתי לצורך השוואה', 'Same as the real unit, for comparison')) },
        { label: L('EER בעומס מלא', 'Full-load EER'), f: est('4.23', L('זהה. ההבדל הוא שהמדחס מקבל תמיד מהירות מלאה ומחזוריות כיבוי והדלקה', 'Same; the difference is that the compressor always runs at full speed and cycles on/off')) },
        { label: L('התנהגות', 'Behaviour'), f: est('on/off', L('כשצריך פחות קירור הוא מכבה ומדליק לסירוגין', 'When less cooling is needed it cycles on and off')) },
      ]) },
    ] },
  ],
  sources: [
    { id: EUR, title: 'Eurovent Certified — Daikin RXM35R9 / FTXM35R', url: 'https://www.eurovent-certification.com/en/catalog/program/certificate/participant/model/show/201724435', accessed: '2026-11-30' },
    { id: FLY, title: 'Daikin — Perfera FTXM-R / RXM-R product flyer (hosted copy)', url: 'https://admin3698.webygroup.sk/obchod_homedir/data/3459/prilohy/perfera-ftxm-r-rxm-r-product-flyer-ecpen21-022-english.pdf', accessed: '2026-11-30' },
    { id: DB, title: 'Daikin — RXM-R data book (English)', url: 'https://daichi.ru/upload/iblock/3c5/zzgxi8dx3mhawwwzlzisk5ek6rukjysw/RXM-R_EEDEN20_Data books_English.pdf', accessed: '2026-11-30' },
    { id: EPR, title: 'EU EPREL — Daikin energy label (GWP 675)', url: 'https://eprel.ec.europa.eu/fiches/airconditioners/Fiche_2476466_LT.pdf', accessed: '2026-11-30' },
    { id: R32G, title: 'LG — R-32 refrigerant explained (GWP 675, class A2L)', url: 'https://www.lg.com/global/business/insights/hvac/blog/r32-refrigerant-explained/', accessed: '2026-11-30' },
    { id: KTH, title: 'KTH — New opportunities for R32 (critical point, flammability range)', url: 'https://kth.se/polopoly_fs/1.1118128.1636468441!/Kyla%202015%2003%20-%20New%20opportunities%20for%20R32%20ENG.pdf', accessed: '2026-11-30' },
    { id: CAR, title: 'Carrier — Your guide to inverter air conditioners', url: 'https://www.carrier.com/us/en/residential/hvac-resources/air-conditioners/inverter-air-conditioners.html', accessed: '2026-11-30' },
    { id: LEN, title: 'Lennox — Inverter technology', url: 'https://www.lennox.com/buyers-guide/guide-to-hvac/glossary/inverter-technology', accessed: '2026-11-30' },
    { id: PAN, title: 'Panasonic — Inverter technology', url: 'https://www.panasonic.com/my/air-solutions/learn-more/inverter-technology.html', accessed: '2026-11-30' },
  ],
  params: [{ id: 'demand', name: L('עומס קירור (מה החדר צריך)', 'Room cooling demand'), min: 0, max: 100, step: 1, value: 60, unit: '%' }],
  flows: [
    { id: 'hot', name: L('גז חם בלחץ גבוה', 'Hot high-pressure gas'), color: '#f87171' },
    { id: 'liq', name: L('נוזל בלחץ גבוה', 'High-pressure liquid'), color: '#fb923c' },
    { id: 'cold', name: L('תערובת קרה בלחץ נמוך', 'Cold low-pressure mix'), color: '#22d3ee' },
    { id: 'gas', name: L('גז קר בלחץ נמוך', 'Cool low-pressure gas'), color: '#93c5fd' },
  ],
  quiz: [
    { q: L('איזה רכיב מוריד את הלחץ ומקרר את הנוזל?', 'Which part drops the pressure and chills the liquid?'), options: [L('המדחס', 'The compressor'), L('שסתום ההתפשטות', 'The expansion valve'), L('המאוורר', 'The fan')], correct: 1, explain: L('הנוזל הלחוץ עובר דרך פתח זעיר, הלחץ יורד, ומתקבלת תערובת קרה שיכולה לקלוט חום.', 'The pressurised liquid passes a tiny orifice; pressure drops and the cold mix that results can absorb heat.') },
    { q: L('איפה נפלט החום שנלקח מהחדר?', 'Where does the heat taken from the room go?'), options: [L('לאוויר החיצוני דרך המעבה', 'To outdoor air through the condenser'), L('הוא נעלם', 'It vanishes'), L('לתוך המדחס ונשאר שם', 'Into the compressor and stays there')], correct: 0, explain: L('המזגן מעביר חום, לא יוצר קור. החום שנפלט בחוץ = החום מהחדר + הספק המדחס.', 'An AC moves heat, it does not make cold. Heat rejected outside = room heat + compressor power.') },
    { q: L('מה היתרון של אינוורטר?', 'What is an inverter’s advantage?'), options: [L('המדחס מסתובב מהר או לאט לפי הצורך, ולא מתנתק כל הזמן', 'The compressor runs fast or slow as needed instead of cycling off'), L('הוא מקרר יותר מהר תמיד', 'It always cools faster'), L('הוא לא צריך גז', 'It needs no refrigerant')], correct: 0, explain: L('בעומס חלקי היעילות עולה. בנתוני Eurovent ל-RXM35R9, ה-EER הוא 4.23 בעומס מלא ו-16.34 ב-1.07 kW (בתנאי בדיקה שונים).', 'At part load efficiency rises: Eurovent lists EER 4.23 at full load and 16.34 at 1.07 kW for the RXM35R9 (under different test conditions).') },
    { q: L('איזה רכיב מאפשר למזגן גם לחמם?', 'Which part lets the AC also heat?'), options: [L('שסתום ארבע-דרכי שהופך את הזרימה', 'A four-way valve that reverses the flow'), L('מאוורר שני', 'A second fan'), L('מסנן מיוחד', 'A special filter')], correct: 0, explain: L('הסליל הפנימי הופך למעבה והחיצוני למאייד. COP של 4.04 אומר שעל 1 kW חשמל מועברים כ-4 kW חום.', 'The indoor coil becomes the condenser and the outdoor one the evaporator. COP 4.04 means ~4 kW of heat per 1 kW of electricity.') },
    { q: L('למה מנקים את מסנן האבק של המזגן?', 'Why clean the AC’s dust filter?'), options: [L('כדי שיראה יפה', 'To look nice'), L('כדי שיעבור מספיק אוויר ויימנעו ירידת קיבולת וקרח על הסליל', 'So enough air flows, avoiding lost capacity and ice on the coil'), L('כדי להוסיף גז', 'To top up the gas')], correct: 1, explain: L('ספיקת אוויר נמוכה מקטינה את הקיבולת וטמפרטורת הסליל יורדת מתחת לאפס.', 'Low airflow cuts capacity and drops coil temperature below freezing.') },
  ],
  camera: { pos: [3.2, 2.4, 8.2], target: [-0.1, 1.0, 0] },
  Scene: Plant,
  Hud: ACHud,
  caveat: L('המידות הפנימיות סכמטיות והן מוגדלות פי 2.2. סדר רכיבי המעגל נכון, אך מיקומם בפועל שונה בין דגמים. ההספק וה-EER ב-HUD מבוססים על ארבע נקודות מפורסמות, בנקודות ביניים הם משוערים, ותדר המדחס משוער.', 'Internal dimensions are schematic and shown 2.2× enlarged. The circuit order is real; exact component placement differs by model. HUD power and EER come from four published points, interpolated between them; compressor frequency is estimated.'),
}
