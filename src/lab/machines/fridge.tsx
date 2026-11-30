/**
 * Household fridge-freezer (R600a, no-frost): Bosch KGN39VLEB and Liebherr CNd 5724 as real models.
 * Real metres, 1:1. A small lumped thermal model drives thermostat cycling, the damper, frost build-up and defrost.
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { LPart, FlowLine, mat, Html } from '../kit'
import { useLab, stepIndex } from '../store'
import { pub, der, est } from '../../machines/types'
import type { MachineDef, LabStep, SpecRow } from '../types'

const EPB = 'eprel-kgn39vleb', BSS = 'bosch-kgn39vleag-spec', ALZ = 'alza-cnd5724', COO = 'coolblue-cnd5724', VDB = 'vandenborre-cnd5724', IIR = 'iifiir-hydrocarbons', UL = 'ul-charge-limits', EPA = 'epa-2011-hc', WIKI = 'wikipedia-auto-defrost', IFX = 'ifixit-glossary', DAN = 'danfoss-r600a', GEA = 'ge-defrost', PSU = 'psu-refrigerators', EPR2 = 'eprel-temps'
const L = (he: string, en: string) => ({ he, en })

type V = { id: string; H: number; W: number; D: number; fz: number; color: string }
const VAR: Record<string, V> = {
  bosch: { id: 'bosch', H: 2.03, W: 0.6, D: 0.66, fz: 89 / 368, color: '#c9ced6' },
  liebherr: { id: 'liebherr', H: 2.015, W: 0.6, D: 0.66, fz: 132 / 359, color: '#eef0f3' },
}
const useVar = () => VAR[useLab((s) => s.variant) || 'bosch'] ?? VAR.bosch

/* ---------- lumped thermal / control model (illustrative) ---------- */
const S = { Tz: -18, Tr: 4, comp: false, damper: false, frost: 0.15, defr: false, duty: 0.3, fanOn: false }
const ambient = () => useLab.getState().params.ambient ?? 25
const wi = () => useLab.getState().whatIf
const stepIsDefrost = () => STEPS[stepIndex(STEPS, useLab.getState().t)].id === 'defrost'
const SCALE = 30 // simulated seconds per real second (at 1×)

function stepSim(dt: number) {
  const s = useLab.getState()
  const dm = (dt * s.speed * SCALE) / 60 // simulated minutes
  if (dm <= 0) return
  const Ta = ambient()
  const door = wi() === 'door'
  const noHeater = wi() === 'heater'
  // defrost trigger: step window, or frost has built up and heater works
  const forced = stepIsDefrost()
  if (!S.defr && (forced || (S.frost >= 1 && !noHeater))) S.defr = true
  if (S.defr && !forced && (S.frost <= 0.02 || noHeater)) S.defr = false
  const heater = S.defr && !noHeater
  if (S.defr && noHeater && !forced) S.defr = false
  // thermostat with hysteresis
  if (!S.defr) {
    if (S.Tz > -16 || door && S.Tz > -17) S.comp = true
    else if (S.Tz < -20 && !door) S.comp = false
  } else S.comp = false
  S.fanOn = S.comp
  const air = 1 - 0.6 * S.frost
  const leakZ = ((Ta - S.Tz) / 215) * (door ? 6 : 1)
  const leakR = ((Ta - S.Tr) / 150) * (door ? 4 : 1)
  S.Tz += (leakZ - (S.comp ? 0.7 * air : 0) + (heater ? 0.5 : 0)) * dm
  // fridge damper
  if (wi() === 'damper') S.damper = false
  else if (S.Tr > 5) S.damper = true
  else if (S.Tr < 3) S.damper = false
  S.Tr += (leakR - (S.comp && S.damper ? 0.9 * air : 0)) * dm
  S.Tr = Math.max(-2, Math.min(Ta, S.Tr))
  S.Tz = Math.max(-30, Math.min(Ta, S.Tz))
  // frost builds while cold air circulates; melts in defrost
  if (S.comp) S.frost = Math.min(1, S.frost + 0.007 * dm * (door ? 4 : 1))
  if (heater) S.frost = Math.max(0, S.frost - 0.04 * dm)
  S.duty += ((S.comp ? 1 : 0) - S.duty) * Math.min(1, dm / 120)
}

const STEPS: LabStep[] = [
  { id: 'compress', at: 0, name: L('דחיסה', 'Compression'), focus: ['compressor'],
    basic: L('המדחס בתחתית האחורית שואב אדי גז קר ודוחס אותם. הגז יוצא חם ובלחץ גבוה.', 'The compressor at the bottom-rear draws in cold vapour and squeezes it. The gas leaves hot and at high pressure.'),
    eng: L('המדחס הוא הצרכן החשמלי העיקרי. הוא סגור הרמטית עם המנוע שלו בתוך מעטפת אחת, כך שאין אטמי ציר ואין דליפה. הגז R600a (איזובוטן) דליק, ולכן מותר בו רק מטען קטן, עד 150 גרם בקירור ביתי.', 'The compressor is the main electrical load, hermetically sealed with its motor so there are no shaft seals to leak. R600a (isobutane) is flammable, so only a small charge is allowed: up to 150 g in domestic refrigeration.') },
  { id: 'condense', at: 0.14, name: L('עיבוי: פליטת חום לחדר', 'Condensation: heat to the room'), focus: ['condenser'],
    basic: L('הגז החם עובר בצינור שמאחורי המקרר. הוא משחרר חום לחדר ומתעבה לנוזל. לכן גב המקרר חם.', 'The hot gas flows through tubing behind the fridge. It gives heat to the room and condenses to liquid, which is why the back feels warm.'),
    eng: L('החום שנפלט לחדר = החום שנלקח מהמזון + עבודת המדחס. לכן מקרר פתוח בחדר סגור לא מקרר את החדר אלא מחמם אותו קצת. עיבוי סטטי (ללא מאוורר) שקט אך דורש מרווח אוורור מאחור.', 'Heat rejected to the room = heat taken from the food + compressor work, so a fridge left open in a closed room warms it slightly. Static (fanless) condensers are quiet but need ventilation space behind.') },
  { id: 'expand', at: 0.28, name: L('התפשטות: צינורית נימית', 'Expansion: capillary tube'), focus: ['capillary'],
    basic: L('הנוזל עובר בצינור דק וארוך מאוד, והלחץ יורד בהדרגה. הנוזל מתקרר, וחלק ממנו הופך לאדים.', 'The liquid flows through a very long, thin tube and pressure drops gradually. It cools and part of it turns to vapour.'),
    eng: L('בקירור ביתי אין שסתום התפשטות אלא צינורית נימית קבועה, פשוטה וזולה. היא מצומדת תרמית לקו היניקה, וכך הנוזל מתקרר מעט נוסף והגז שחוזר מתחמם. מסנן-מייבש מונע חסימה בלחות ובלכלוך.', 'Household fridges use a fixed capillary tube rather than an expansion valve: simple and cheap. It is thermally bonded to the suction line, which sub-cools the liquid slightly and superheats the returning vapour. A filter-drier prevents blockage by moisture and dirt.') },
  { id: 'evaporate', at: 0.42, name: L('אידוי: המקפיא', 'Evaporation: the freezer'), focus: ['evaporator', 'frost'],
    basic: L('התערובת הקרה מגיעה לסליל שמאחורי המקפיא ולוקחת חום מהאוויר. הנוזל מתאדה וחוזר למדחס.', 'The cold mixture reaches the coil behind the freezer and takes heat from the air. It evaporates and returns to the compressor.'),
    eng: L('כדי להחזיק במקפיא 18 מעלות מתחת לאפס, הסליל חייב להיות קר מכך, ולכן הלחות באוויר מתעבה ונקפאת עליו. הכפור מבודד את הסליל ומחסם את זרימת האוויר, ולכן צריך הפשרה.', 'To hold −18 °C in the freezer the coil must be colder still, so moisture in the air freezes onto it as frost. Frost insulates the coil and blocks airflow, hence the need for defrosting.') },
  { id: 'air', at: 0.56, name: L('זרימת אוויר: No Frost', 'Air circulation: No Frost'), focus: ['evapFan', 'damper', 'duct', 'evaporator'],
    basic: L('מאוורר מזרים אוויר קר דרך הסליל אל המקפיא, וחלק ממנו דרך תעלה אל המקרר. שסתום (דמפר) קובע כמה אוויר עולה למקרר.', 'A fan pushes cold air across the coil into the freezer, and part of it up a duct to the fridge. A damper decides how much goes up.'),
    eng: L('המקרר מקבל קור רק מהמקפיא. הדמפר נפתח כשטמפרטורת המקרר עולה מעל כ-5°C ונסגר כשהיא יורדת מתחת לכ-3°C (ערכים להמחשה). דמפר תקוע סגור הוא תקלה נפוצה: המקפיא קר והמקרר חם.', 'The fridge gets its cold only from the freezer. The damper opens when fridge temperature rises above about 5 °C and closes below about 3 °C (illustrative values). A damper stuck closed is a common fault: freezer cold, fridge warm.') },
  { id: 'thermostat', at: 0.7, name: L('תרמוסטט וסיבובי עבודה', 'Thermostat and duty cycle'), focus: ['sensor', 'controlBoard', 'compressor'],
    basic: L('חיישן מודד את הטמפרטורה. כשהיא עולה מעט, המדחס נדלק. כשהיא יורדת מספיק, הוא נכבה. לכן המקרר "מזמזם" ונעצר לסירוגין.', 'A sensor measures temperature. When it rises a little, the compressor starts; when low enough, it stops. That is why a fridge hums and stops in turns.'),
    eng: L('בקרת היסטרזיס (ערכים להמחשה: דולק כשהמקפיא מתחמם לכ-16 מעלות מתחת לאפס, ונכבה בכ-20 מעלות מתחת לאפס). יחס ההפעלה (duty) עולה עם טמפרטורת הסביבה: זה הערך שבו הצריכה השנתית נקבעת. מכאן ההגדרה של סוג אקלים (SN-T: סביבה 10–43°C).', 'Hysteresis control (illustrative: on above −16 °C, off below −20 °C). Duty cycle rises with ambient temperature, which largely sets annual energy. Hence the climate class (SN-T: ambient 10–43 °C).') },
  { id: 'defrost', at: 0.84, name: L('הפשרה אוטומטית', 'Automatic defrost'), focus: ['heater', 'frost', 'drain', 'evaporator'],
    basic: L('מדי כמה שעות המדחס נעצר וחימום חשמלי מפשיר את הכפור. המים נשפכים בצינור אל מגש ליד המדחס ומתאדים שם. האוכל לא מופשר.', 'Every few hours the compressor stops and an electric heater melts the frost. The water drains down a tube to a tray by the compressor and evaporates. The food does not thaw.'),
    eng: L('חימום ההפשרה הוא בהספק אופייני של 350–600 W. תרמוסטט הפשרה מנתק אותו כשהסליל מגיע לכ-5°C, ומאוורר ההזרמה נעצר כדי שלא ינשוף אוויר חם אל המזון. מחיר ההפשרה: חימום מיותר שמגדיל צריכה.', 'The defrost heater typically draws 350–600 W. A defrost thermostat opens its circuit when the coil reaches about 5 °C, and the circulation fan stops so warm air is not blown onto food. The price: extra heating that raises energy use.') },
]

/* ---------- geometry ---------- */
type P3 = [number, number, number]
const tubeGeo = (pts: P3[], r: number) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), false, 'centripetal'), Math.max(8, pts.length * 6), r, 8)

function Fridge() {
  const v = useVar()
  const { H, W, D } = v
  const yB = 0.14, yT = H - 0.05
  const yDiv = yB + (yT - yB) * v.fz // freezer top
  const fan = useRef<THREE.Group>(null), heat = useRef<THREE.Mesh>(null), damperR = useRef<THREE.Mesh>(null), frostG = useRef<THREE.Mesh>(null), compRef = useRef<THREE.Group>(null), doorG = useRef<THREE.Group>(null), board = useRef<THREE.Mesh>(null)
  const m = useMemo(() => ({
    shell: mat.paint(v.color), glass: mat.glass('#cfe3f5', 0.14), liner: mat.paint('#f3f5f7'), shelf: mat.glass('#bcd7ee', 0.45), drawer: mat.paint('#dbe6f0'),
    fin: mat.metal('#9fb4c8', 0.35, 0.6), copper: mat.copper(), blade: mat.metal('#4b5563', 0.4, 0.3), dark: mat.dark(), comp: mat.paint('#262c36'), duct: mat.paint('#8ea0b4'),
    heat: new THREE.MeshStandardMaterial({ color: '#7a2b1c', emissive: '#ff5a1a', emissiveIntensity: 0.1 }), frost: new THREE.MeshStandardMaterial({ color: '#f1f9ff', transparent: true, opacity: 0.3, roughness: 0.3 }),
    pan: mat.paint('#6b9ad0'), board: mat.paint('#15803d'), sensor: mat.paint('#fbbf24'), cond: mat.metal('#303640', 0.5, 0.5),
  }), [v.color])
  useFrame((_, dt) => {
    stepSim(dt)
    const s = useLab.getState()
    const k = (s.playing ? s.speed : 0) * dt
    if (fan.current) fan.current.rotation.z += 18 * (S.fanOn ? 1 : 0) * k
    m.heat.emissiveIntensity = S.defr && wi() !== 'heater' ? 1.6 : 0.1
    if (damperR.current) damperR.current.rotation.x = THREE.MathUtils.lerp(damperR.current.rotation.x, S.damper ? 0.9 : 0, 0.1)
    if (frostG.current) { const mt = frostG.current.material as THREE.MeshStandardMaterial; mt.opacity = 0.1 + 0.75 * S.frost; frostG.current.scale.z = 0.4 + 2.2 * S.frost }
    if (compRef.current) { const j = S.comp ? 0.0012 : 0; compRef.current.position.x = 0.12 + Math.sin(performance.now() / 16) * j }
    if (doorG.current) doorG.current.rotation.y = THREE.MathUtils.lerp(doorG.current.rotation.y, wi() === 'door' ? -1.35 : 0, 0.08)
    if (board.current) (board.current.material as THREE.MeshStandardMaterial).color.set(S.comp ? '#22c55e' : '#15803d')
  })
  const zB = -D / 2 + 0.09 // evaporator/duct depth
  const evY = yB + 0.2 + (yDiv - yB) * 0.55
  return (
    <group>
      <LPart id="cabinet" explode={[0.4, 0, 0]}>
        {[[-1, 0], [1, 0]].map(([s]) => <mesh key={s} position={[s * (W / 2 - 0.015), H / 2, 0]} material={m.shell}><boxGeometry args={[0.03, H, D]} /></mesh>)}
        <mesh position={[0, H - 0.015, 0]} material={m.shell}><boxGeometry args={[W, 0.03, D]} /></mesh>
        <mesh position={[0, 0.08, 0]} material={m.shell}><boxGeometry args={[W, 0.16, D]} /></mesh>
        <mesh position={[0, H / 2, -D / 2 + 0.005]} material={m.liner}><boxGeometry args={[W - 0.06, H - 0.2, 0.01]} /></mesh>
      </LPart>
      <LPart id="doors" explode={[0, 0, 0.5]}>
        <group ref={doorG} position={[-W / 2, 0, D / 2]}>
          <mesh position={[W / 2, (yDiv + yT) / 2, 0.01]} material={m.glass}><boxGeometry args={[W - 0.02, yT - yDiv - 0.02, 0.04]} /></mesh>
          <mesh position={[W / 2, (yB + yDiv) / 2, 0.01]} material={m.glass}><boxGeometry args={[W - 0.02, yDiv - yB - 0.02, 0.04]} /></mesh>
          <mesh position={[0.05, H * 0.5, 0.05]} material={m.dark}><boxGeometry args={[0.02, H * 0.55, 0.02]} /></mesh>
        </group>
      </LPart>
      <LPart id="shelves" explode={[0, 0.3, 0.3]}>
        {[0.25, 0.5, 0.75].map((f) => <mesh key={f} position={[0, yDiv + (yT - yDiv) * f, 0.0]} material={m.shelf}><boxGeometry args={[W - 0.1, 0.012, D - 0.2]} /></mesh>)}
        <mesh position={[0, yDiv + 0.1, 0.02]} material={m.drawer}><boxGeometry args={[W - 0.14, 0.17, D - 0.24]} /></mesh>
        {[0, 1, 2].map((i) => <mesh key={i} position={[0, yB + 0.05 + (yDiv - yB - 0.1) * ((i + 0.5) / 3), 0.06]} material={m.drawer}><boxGeometry args={[W - 0.14, (yDiv - yB - 0.1) / 3 - 0.03, D - 0.26]} /></mesh>)}
      </LPart>
      <LPart id="evaporator" explode={[0, 0, -0.5]}>
        <mesh position={[0, evY, zB]} material={m.fin}><boxGeometry args={[W - 0.16, 0.28, 0.05]} /></mesh>
        {[-0.1, -0.05, 0, 0.05, 0.1].map((y) => <mesh key={y} position={[0, evY + y, zB + 0.03]} rotation={[0, 0, Math.PI / 2]} material={m.copper}><cylinderGeometry args={[0.005, 0.005, W - 0.2, 8]} /></mesh>)}
      </LPart>
      <LPart id="frost" explode={[0, 0, 0.1]}>
        <mesh ref={frostG} position={[0, evY, zB + 0.05]} material={m.frost} userData={{ noHL: true }}><boxGeometry args={[W - 0.15, 0.27, 0.02]} /></mesh>
      </LPart>
      <LPart id="heater" explode={[0, -0.4, 0.1]}>
        <mesh ref={heat} position={[0, evY - 0.17, zB + 0.01]} rotation={[0, 0, Math.PI / 2]} material={m.heat}><cylinderGeometry args={[0.008, 0.008, W - 0.2, 8]} /></mesh>
      </LPart>
      <LPart id="evapFan" explode={[0, 0.4, 0.2]}>
        <group position={[0, evY + 0.2, zB + 0.06]}>
          <group ref={fan}>{[0, 1, 2, 3, 4].map((k) => <group key={k} rotation={[0, 0, (k / 5) * Math.PI * 2]}><mesh position={[0.04, 0, 0]} rotation={[0.5, 0, 0]} material={m.blade}><boxGeometry args={[0.07, 0.03, 0.004]} /></mesh></group>)}</group>
          <mesh rotation={[Math.PI / 2, 0, 0]} material={m.dark}><cylinderGeometry args={[0.012, 0.012, 0.02, 10]} /></mesh>
        </group>
      </LPart>
      <LPart id="duct" explode={[0, 0, -0.5]}>
        <mesh position={[0, (yDiv + yT) / 2 + 0.05, zB]} material={m.duct}><boxGeometry args={[0.3, yT - yDiv - 0.12, 0.03]} /></mesh>
      </LPart>
      <LPart id="damper" explode={[0.3, 0, 0.2]}>
        <mesh ref={damperR} position={[0, yDiv + 0.04, zB + 0.03]} material={m.sensor}><boxGeometry args={[0.2, 0.01, 0.06]} /></mesh>
      </LPart>
      <LPart id="sensor" explode={[0.3, 0.3, 0.2]}>
        <mesh position={[0.18, yDiv + (yT - yDiv) * 0.5, zB + 0.04]} material={m.sensor}><sphereGeometry args={[0.015, 10, 8]} /></mesh>
      </LPart>
      <LPart id="controlBoard" explode={[0.3, 0.4, 0]}>
        <mesh ref={board} position={[-0.15, yT - 0.06, zB + 0.01]} material={m.board}><boxGeometry args={[0.14, 0.09, 0.012]} /></mesh>
      </LPart>
      <LPart id="compressor" explode={[0.2, -0.2, -0.3]}>
        <group ref={compRef} position={[0.12, 0.09, -D / 2 + 0.2]}>
          <mesh material={m.comp}><cylinderGeometry args={[0.07, 0.07, 0.12, 20]} /></mesh>
          <mesh position={[0, 0.06, 0]} material={m.comp}><sphereGeometry args={[0.07, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2]} /></mesh>
        </group>
      </LPart>
      <LPart id="condenser" explode={[0, 0, -0.5]}>
        <mesh position={[0, H / 2, -D / 2 - 0.01]} material={m.cond}><boxGeometry args={[W - 0.08, H - 0.3, 0.012]} /></mesh>
        {Array.from({ length: 12 }, (_, i) => <mesh key={i} position={[0, 0.35 + i * ((H - 0.7) / 11), -D / 2 - 0.022]} rotation={[0, 0, Math.PI / 2]} material={m.copper}><cylinderGeometry args={[0.004, 0.004, W - 0.12, 8]} /></mesh>)}
      </LPart>
      <LPart id="capillary" explode={[-0.3, 0, -0.3]}>
        <mesh position={[-0.12, 0.09, -D / 2 + 0.12]} rotation={[Math.PI / 2, 0, 0]} material={m.copper}><torusGeometry args={[0.04, 0.004, 8, 24]} /></mesh>
        <mesh position={[-0.2, 0.09, -D / 2 + 0.12]} rotation={[0, 0, Math.PI / 2]} material={m.sensor}><cylinderGeometry args={[0.014, 0.014, 0.08, 10]} /></mesh>
      </LPart>
      <LPart id="drain" explode={[0.2, 0, 0]}>
        <mesh position={[-0.05, 0.07, -D / 2 + 0.28]} material={m.pan}><boxGeometry args={[0.16, 0.03, 0.1]} /></mesh>
        <mesh geometry={tubeGeo([[-0.05, evY - 0.2, zB + 0.01], [-0.05, 0.4, zB + 0.01], [-0.05, 0.12, -D / 2 + 0.26]], 0.005)} material={m.pan} />
      </LPart>
      <Html position={[0, H + 0.1, 0]} center><div className="whitespace-nowrap rounded bg-ink-900/80 px-1.5 py-0.5 text-[10.5px] text-slate-400">{document.documentElement.lang === 'en' ? 'fridge-freezer (real size, cutaway)' : 'מקרר-מקפיא (גודל אמיתי, חתך)'}</div></Html>
      <Flows W={W} D={D} yDiv={yDiv} yT={yT} yB={yB} evY={evY} zB={zB} />
    </group>
  )
}

const C = { hot: '#f87171', liq: '#fb923c', cold: '#22d3ee', gas: '#93c5fd' }
function Flows({ W, D, yDiv, yT, yB, evY, zB }: { W: number; D: number; yDiv: number; yT: number; yB: number; evY: number; zB: number }) {
  const zc = -D / 2 - 0.02
  const comp = () => (S.comp ? 1 : 0)
  const hot: P3[] = [[0.12, 0.17, -D / 2 + 0.2], [0.22, 0.3, zc], [-0.22, 0.38, zc], [0.22, 0.5, zc], [-0.22, 0.62, zc], [0.22, 0.74, zc], [-0.22, 0.86, zc], [0.22, 0.98, zc], [-0.22, 1.1, zc]]
  const liq: P3[] = [[-0.22, 1.1, zc], [-0.26, 0.5, zc], [-0.26, 0.15, -D / 2 + 0.12], [-0.2, 0.09, -D / 2 + 0.12], [-0.12, 0.13, -D / 2 + 0.12]]
  const cap: P3[] = [[-0.12, 0.13, -D / 2 + 0.12], [-0.05, 0.12, -D / 2 + 0.08], [0.1, 0.3, -D / 2 + 0.04], [0.15, evY - 0.12, zB + 0.04]]
  const evap: P3[] = [[0.15, evY - 0.1, zB + 0.04], [-0.15, evY - 0.05, zB + 0.04], [0.15, evY, zB + 0.04], [-0.15, evY + 0.05, zB + 0.04], [0.15, evY + 0.1, zB + 0.04]]
  const suc: P3[] = [[0.15, evY + 0.1, zB + 0.04], [0.2, evY - 0.3, zB + 0.04], [0.22, 0.3, -D / 2 + 0.06], [0.12, 0.14, -D / 2 + 0.2]]
  const zf = zB + 0.12
  const frz = () => (S.comp ? 1 : 0)
  return (
    <>
      <FlowLine points={hot} color={C.hot} count={22} size={0.011} rate={comp} />
      <FlowLine points={liq} color={C.liq} count={14} size={0.011} rate={comp} />
      <FlowLine points={cap} color={C.cold} count={10} size={0.011} rate={comp} />
      <FlowLine points={evap} color={C.cold} count={14} size={0.011} rate={comp} />
      <FlowLine points={suc} color={C.gas} count={12} size={0.011} rate={comp} />
      {/* air: freezer loop */}
      <FlowLine points={[[0.2, evY + 0.2, zf], [0.22, yB + 0.1, zf + 0.15], [0, yB + 0.08, zf + 0.35], [-0.22, evY - 0.1, zf + 0.2], [-0.2, evY, zf]]} color="#7dd3fc" count={20} size={0.012} rate={frz} />
      {/* air: fridge loop via duct */}
      <FlowLine points={[[0, yDiv + 0.04, zB + 0.05], [0, (yDiv + yT) / 2, zB + 0.05], [0, yT - 0.1, zB + 0.1], [0.15, yT - 0.2, 0.1], [0.2, yDiv + 0.3, 0.1], [0.1, yDiv + 0.06, 0.0]]} color="#7dd3fc" count={22} size={0.012} rate={() => (S.comp && S.damper ? 1 : 0)} />
      <FlowLine points={[[-W / 2 + 0.2, yDiv + 0.1, D / 2 - 0.1], [-W / 2 + 0.2, yDiv + 0.5, D / 2 - 0.1]]} color="#fdba74" count={6} size={0.011} rate={() => (wi() === 'door' ? 1 : 0)} />
    </>
  )
}

function FridgeHud() {
  const [, tick] = useState(0)
  useEffect(() => { const id = setInterval(() => tick((x) => x + 1), 250); return () => clearInterval(id) }, [])
  const en = document.documentElement.lang === 'en'
  const watts = S.comp ? 85 : 0
  const w = watts + (S.defr && wi() !== 'heater' ? 450 : 0) + (S.fanOn ? 6 : 0)
  return (
    <div dir="ltr" className="inline-flex flex-wrap gap-3 rounded-lg border border-ink-700 bg-ink-900/85 px-2.5 py-1.5 font-mono text-[11px] text-sky-200">
      <span>{en ? 'freezer' : 'מקפיא'} {S.Tz.toFixed(1)}°C</span>
      <span>{en ? 'fridge' : 'מקרר'} {S.Tr.toFixed(1)}°C</span>
      <span className={S.comp ? 'text-emerald-300' : S.defr ? 'text-orange-300' : 'text-slate-400'}>{S.defr ? (en ? 'DEFROST' : 'הפשרה') : S.comp ? (en ? 'COMP ON' : 'מדחס דולק') : (en ? 'COMP OFF' : 'מדחס כבוי')}</span>
      <span>{en ? 'duty' : 'עבודה'} {(S.duty * 100).toFixed(0)}%</span>
      <span className="text-amber-300/80">{w.toFixed(0)} W ({en ? 'est.' : 'משוער'})</span>
    </div>
  )
}

const ROWS = (rows: SpecRow[]) => rows

export const FRIDGE: MachineDef = {
  id: 'fridge',
  category: 'home',
  icon: 'fridge',
  name: L('מקרר ביתי', 'Household fridge'),
  tagline: L('מקרר-מקפיא No Frost עם R600a: Bosch KGN39VLEB ו-Liebherr CNd 5724', 'No Frost fridge-freezer with R600a: Bosch KGN39VLEB and Liebherr CNd 5724'),
  systems: [
    { id: 'circuit', name: L('מעגל קירור', 'Refrigerant circuit'), color: '#22d3ee' },
    { id: 'air', name: L('זרימת אוויר', 'Air path'), color: '#7dd3fc' },
    { id: 'defrost', name: L('הפשרה', 'Defrost'), color: '#fb923c' },
    { id: 'body', name: L('גוף ובקרה', 'Body and control'), color: '#cbd5e1' },
  ],
  parts: [
    { id: 'compressor', system: 'circuit', name: L('מדחס', 'Compressor'), basic: L('הלב של המקרר. סגור הרמטית וממוקם בתחתית האחורית.', 'The fridge’s heart: hermetically sealed, at the bottom-rear.'), eng: L('מדחס בוכנה או רוטרי סגור עם מנוע חשמלי (סוג מוערך). בדגמי אינוורטר המהירות משתנה.', 'A sealed reciprocating or rotary unit with an electric motor (type estimated). Inverter models vary the speed.') },
    { id: 'condenser', system: 'circuit', name: L('מעבה (גב המקרר)', 'Condenser (back)'), basic: L('צינורות שמאחור שבהם הגז החם משחרר חום לחדר.', 'Tubing at the back where hot gas releases heat to the room.') },
    { id: 'capillary', system: 'circuit', name: L('צינורית נימית ומסנן-מייבש', 'Capillary tube and filter-drier'), basic: L('צינור דק וארוך שמוריד את הלחץ, ומסנן קטן שתופס לחות.', 'A long thin tube that drops the pressure, plus a small filter that traps moisture.') },
    { id: 'evaporator', system: 'circuit', name: L('מאייד', 'Evaporator'), basic: L('סליל שמאחורי לוח במקפיא. האוויר עובר דרכו ומתקרר.', 'A coil behind a panel in the freezer; air flowing through it gets cold.') },
    { id: 'evapFan', system: 'air', name: L('מאוורר מאייד', 'Evaporator fan'), basic: L('מזרים את האוויר הקר אל המקפיא ואל המקרר.', 'Circulates the cold air into the freezer and fridge.') },
    { id: 'duct', system: 'air', name: L('תעלת אוויר', 'Air duct'), basic: L('תעלה בגב המקרר שמעבירה אוויר קר מהמקפיא למעלה.', 'A duct in the back of the fridge carrying cold air up from the freezer.') },
    { id: 'damper', system: 'air', name: L('דמפר', 'Damper'), basic: L('דלת קטנה שנפתחת ונסגרת וקובעת כמה אוויר קר נכנס למקרר.', 'A small flap that opens and closes to set how much cold air enters the fridge.') },
    { id: 'frost', system: 'defrost', name: L('כפור', 'Frost'), basic: L('הלחות קופאת על הסליל. ככל שיש יותר כפור, זרימת האוויר והקירור נחלשים.', 'Moisture freezes onto the coil. More frost means weaker airflow and cooling.') },
    { id: 'heater', system: 'defrost', name: L('חימום הפשרה', 'Defrost heater'), basic: L('מוט חימום מתחת לסליל שנדלק רק בהפשרה.', 'A heating rod under the coil that only runs during defrost.') },
    { id: 'drain', system: 'defrost', name: L('ניקוז ומגש אידוי', 'Drain and tray'), basic: L('צינור שמוביל את מי ההפשרה אל מגש שליד המדחס, שם הם מתאדים.', 'A tube carrying meltwater to a tray by the compressor where it evaporates.') },
    { id: 'sensor', system: 'body', name: L('חיישן טמפרטורה', 'Temperature sensor'), basic: L('מודד את הטמפרטורה ומעדכן את הבקרה.', 'Measures temperature and informs the controller.') },
    { id: 'controlBoard', system: 'body', name: L('לוח בקרה', 'Control board'), basic: L('מפעיל את המדחס, המאוורר והדמפר לפי החיישנים.', 'Runs the compressor, fan and damper from the sensors.') },
    { id: 'shelves', system: 'body', name: L('מדפים ומגירות', 'Shelves and drawers'), basic: L('מקום האחסון.', 'The storage space.') },
    { id: 'doors', system: 'body', name: L('דלתות', 'Doors'), basic: L('מבודדות עם אטם גומי.', 'Insulated, with rubber gaskets.') },
    { id: 'cabinet', system: 'body', name: L('גוף מבודד', 'Insulated cabinet'), basic: L('דפנות עבות עם בידוד קצף שמונע כניסת חום.', 'Thick walls with foam insulation that keeps heat out.') },
  ],
  steps: STEPS,
  cycleSeconds: 44,
  whatIfs: [
    { id: 'heater', name: L('חימום ההפשרה נשרף', 'Defrost heater fails'), focus: ['heater', 'frost', 'evaporator'],
      basic: L('הכפור לא נמס, והוא מצטבר עד שהסליל קבור בקרח. האוויר כמעט לא עובר, והמקרר נאבק לשמור על הקור ועובד כמעט כל הזמן.', 'Frost never melts and builds until the coil is buried in ice. Air barely passes and the fridge struggles, running almost nonstop.'),
      eng: L('כפור מבודד את הסליל ומקטין ספיקה, ולכן יחס העבודה עולה והצריכה גדלה. אחת התקלות הנפוצות ב-No Frost היא חימום הפשרה שרוף, או תרמוסטט הפשרה תקול.', 'Frost insulates the coil and reduces flow, so duty cycle and energy use climb. A burnt defrost heater or faulty defrost thermostat is among the common No Frost faults.') },
    { id: 'damper', name: L('דמפר תקוע סגור', 'Damper stuck closed'), focus: ['damper', 'duct', 'sensor'],
      basic: L('המקפיא נשאר קר, אבל לא עולה אוויר קר למקרר, והוא מתחמם.', 'The freezer stays cold, but no cold air reaches the fridge, which warms up.'),
      eng: L('במקרר No Frost יש מקור קור אחד, והוא במקפיא. בלי דמפר פתוח אין העברת קור. אפשר לזהות תקלה כזו כשהמקפיא תקין והמקרר חם.', 'A No Frost fridge has one cold source, in the freezer. Without an open damper, no cold gets across. The tell-tale symptom is a healthy freezer and a warm fridge.') },
    { id: 'door', name: L('דלת פתוחה', 'Door left open'), focus: ['doors', 'compressor'],
      basic: L('אוויר חם נכנס כל הזמן. המדחס רץ ברצף, והכפור מצטבר מהר מאוד.', 'Warm air keeps flooding in. The compressor runs continuously and frost builds up fast.'),
      eng: L('עומס החום הגדל מקצר את מחזור העבודה ל-100%, והלחות הנכנסת מאיצה את היווצרות הכפור. לכן דלת פתוחה מבזבזת חשמל ופוגעת במזון.', 'The extra heat load pushes duty cycle to 100% and incoming moisture speeds frost formation, wasting energy and risking food.') },
  ],
  variants: [
    { id: 'bosch', name: L('Bosch KGN39VLEB', 'Bosch KGN39VLEB'), real: true, specs: [
      { title: L('נתוני תווית אנרגיה', 'Energy label data'), rows: ROWS([
        { label: L('נפח כולל', 'Total volume'), f: pub('368', EPB), unit: 'l' },
        { label: L('נפח מקרר / מקפיא', 'Fridge / freezer volume'), f: pub('279 / 89', BSS, L('מדגם אחות KGN39VLEAG', 'From sibling model KGN39VLEAG')), unit: 'l' },
        { label: L('מידות (ג׳ × ר׳ × ע׳)', 'Dimensions (H × W × D)'), f: pub('2030 × 600 × 660', EPB), unit: 'mm' },
        { label: L('מחלקת אנרגיה (EEI)', 'Energy class (EEI)'), f: pub('E (100)', EPB) },
        { label: L('צריכה שנתית', 'Annual energy'), f: pub('238', BSS, L('מדגם אחות KGN39VLEAG, מאותה סדרה ובאותו נפח', 'From sibling KGN39VLEAG, same series and volume')), unit: 'kWh' },
        { label: L('רעש', 'Noise'), f: pub('39 dB(A) re 1 pW', EPB) },
        { label: L('הפשרה', 'Defrost'), f: pub('Total NoFrost', BSS) },
      ]) },
      { title: L('מעגל קירור', 'Refrigeration circuit'), rows: ROWS([
        { label: L('גז', 'Refrigerant'), f: est('R600a', L('לא מצאתי אישור בגיליונות שבדקתי. אופייני למקררים אירופיים', 'Not confirmed in the sheets I checked; typical for European fridges')) },
        { label: L('מדחס', 'Compressor'), f: est('hermetic reciprocating', L('סוג מוערך', 'type estimated')) },
        { label: L('התפשטות', 'Expansion device'), f: est('capillary tube', L('אופייני לקירור ביתי', 'typical for household refrigeration')) },
      ]) },
    ] },
    { id: 'liebherr', name: L('Liebherr CNd 5724', 'Liebherr CNd 5724'), real: true, specs: [
      { title: L('נתונים', 'Data'), rows: ROWS([
        { label: L('נפח מקרר / מקפיא', 'Fridge / freezer volume'), f: pub('227 / 132', VDB), unit: 'l' },
        { label: L('גובה', 'Height'), f: pub('201.5', COO), unit: 'cm' },
        { label: L('משקל', 'Weight'), f: pub('78.9', ALZ), unit: 'kg' },
        { label: L('צריכה שנתית', 'Annual energy'), f: pub('210', COO, L('דגם CNd 5724-20 באותו קטלוג', 'Model CNd 5724-20 in the same catalogue')), unit: 'kWh' },
        { label: L('מחלקת אנרגיה', 'Energy class'), f: pub('D', COO) },
        { label: L('רעש', 'Noise'), f: pub('35 dB', COO, L('מקסימלי לפי הקטלוג', 'Maximum per the catalogue')) },
        { label: L('הפשרה', 'Defrost'), f: pub('No Frost', COO) },
      ]) },
      { title: L('מעגל קירור', 'Refrigeration circuit'), rows: ROWS([
        { label: L('גז', 'Refrigerant'), f: pub('R600a', ALZ) },
        { label: L('מחלקת אקלים', 'Climate class'), f: est('SN-T (10–43 °C)', L('מהדגמים הדומים של Liebherr. לא אומת לדגם זה', 'From similar Liebherr models; not verified for this one')) },
      ]) },
    ] },
  ],
  sources: [
    { id: EPB, title: 'EPREL — Bosch KGN39VLEB product information sheet', url: 'https://eprel.ec.europa.eu/fiches/refrigeratingappliances2019/Fiche_260517_EN.pdf', accessed: '2026-11-30' },
    { id: BSS, title: 'Bosch — KGN39VLEAG specification sheet', url: 'https://media3.bosch-home.com/Documents/specsheet/en-IE/KGN39VLEAG.pdf', accessed: '2026-11-30' },
    { id: ALZ, title: 'Alza — Liebherr CNd 5724 (R600a, weight)', url: 'https://m.alza.cz/liebherr-cnd-5724-d7075557.htm', accessed: '2026-11-30' },
    { id: COO, title: 'Coolblue — Liebherr CNd 5724-20', url: 'https://www.coolblue.nl/en/product/905022/liebherr-cnd-5724-20.html', accessed: '2026-11-30' },
    { id: VDB, title: 'Vanden Borre — Liebherr CNd 5724 volumes', url: 'https://www.vandenborre.be/fr/frigo-congelateur/cnd-5724', accessed: '2026-11-30' },
    { id: IIR, title: 'IIR — Hydrocarbon refrigerants (R600a boiling point, GWP, 150 g limit)', url: 'https://iifiir.org/en/encyclopedia-of-refrigeration/hydrocarbon-refrigerants', accessed: '2026-11-30' },
    { id: UL, title: 'UL Solutions — Charge limits for A3 refrigerants', url: 'https://www.ul.com/thecodeauthority/knowledge/charge-limits-safety-class-a3-refrigerants', accessed: '2026-11-30' },
    { id: EPA, title: 'US Federal Register 2011 — isobutane in household refrigeration', url: 'https://www.govinfo.gov/content/pkg/FR-2011-12-20/html/2011-32175.htm', accessed: '2026-11-30' },
    { id: DAN, title: 'Danfoss — Practical application of R600a in domestic refrigerators', url: 'https://assets.danfoss.com/documents/latest/27733/AN000086421702en-000101.pdf', accessed: '2026-11-30' },
    { id: WIKI, title: 'Wikipedia — Auto-defrost (heater 350–600 W, 5 °C termination)', url: 'https://en.wikipedia.org/wiki/Auto-defrost', accessed: '2026-11-30' },
    { id: IFX, title: 'iFixit — Refrigerator parts and terms glossary (defrost timer 8–10 h)', url: 'https://www.ifixit.com/Wiki/Refrigerator_Parts_and_Terms_Glossary', accessed: '2026-11-30' },
    { id: GEA, title: 'GE Appliances — Automatic defrost system', url: 'https://products.geappliances.com/appliance/gea-support-search-content?contentId=16679', accessed: '2026-11-30' },
    { id: PSU, title: 'Penn State EGEE 102 — Refrigerators (37–40 °F fresh, 0–5 °F freezer)', url: 'https://courses.ems.psu.edu/egee102/book/export/html/1993', accessed: '2026-11-30' },
    { id: EPR2, title: 'EPREL — example listing (recommended 3–4 °C fresh food)', url: 'https://eprel.ec.europa.eu/qr/2177298', accessed: '2026-11-30' },
  ],
  params: [{ id: 'ambient', name: L('טמפרטורת החדר', 'Room temperature'), min: 10, max: 43, step: 1, value: 25, unit: '°C' }],
  flows: [
    { id: 'hot', name: L('גז חם', 'Hot gas'), color: '#f87171' },
    { id: 'liq', name: L('נוזל', 'Liquid'), color: '#fb923c' },
    { id: 'cold', name: L('תערובת קרה', 'Cold mixture'), color: '#22d3ee' },
    { id: 'air', name: L('אוויר קר', 'Cold air'), color: '#7dd3fc' },
  ],
  quiz: [
    { q: L('למה אסור להכניס למקרר ביתי הרבה גז R600a?', 'Why is only a small R600a charge allowed in a household fridge?'), options: [L('כי הוא יקר', 'It is expensive'), L('כי הוא דליק, והתקן מגביל את המטען לכ-150 גרם', 'It is flammable, and standards limit the charge to about 150 g'), L('כי הוא מקרר פחות מדי', 'It cools too little')], correct: 1, explain: L('איזובוטן הוא גז טבעי עם GWP נמוך מאוד, אך דליק. לכן מותר בו מטען קטן בלבד בקירור ביתי.', 'Isobutane is a natural gas with very low GWP but it is flammable, so only a small charge is allowed in household refrigeration.') },
    { q: L('איפה משתחרר החום שנלקח מהאוכל?', 'Where does the heat removed from the food end up?'), options: [L('בחדר, דרך המעבה בגב המקרר', 'In the room, through the condenser at the back'), L('בתוך המקרר', 'Inside the fridge'), L('הוא נעלם', 'It vanishes')], correct: 0, explain: L('המקרר מעביר חום מבפנים החוצה. החום שמשתחרר שווה לחום שנלקח ועוד עבודת המדחס.', 'The fridge moves heat from inside to outside; heat released = heat removed + compressor work.') },
    { q: L('מה מאפשר למקרר No Frost לא להתכסות בקרח?', 'What keeps a No Frost fridge from icing up?'), options: [L('מחזור הפשרה עם חימום חשמלי קטן', 'A defrost cycle with a small electric heater'), L('גז מיוחד', 'A special gas'), L('דלת כפולה', 'A double door')], correct: 0, explain: L('מדי כמה שעות נדלק חימום, הכפור נמס והמים מנוקזים החוצה. האוכל לא מופשר.', 'Every few hours a heater melts the frost and the water drains out; the food does not thaw.') },
    { q: L('מקרר עם מקפיא קר אך מקרר חם. מה החשד העיקרי?', 'Cold freezer but warm fridge: the main suspect?'), options: [L('דמפר תקוע סגור', 'A damper stuck closed'), L('המדחס שרוף', 'A dead compressor'), L('גז עודף', 'Too much refrigerant')], correct: 0, explain: L('הקור מגיע אל המקרר רק דרך הדמפר. אם הוא סגור, המקפיא תקין והמקרר מתחמם.', 'Cold only reaches the fridge through the damper. If it is closed the freezer is fine and the fridge warms.') },
    { q: L('מה קורה ליחס העבודה של המדחס כשהחדר חם יותר?', 'What happens to compressor duty when the room is warmer?'), options: [L('הוא עולה: נכנס יותר חום והמדחס רץ יותר זמן', 'It rises: more heat leaks in so the compressor runs longer'), L('הוא יורד', 'It falls'), L('אין שינוי', 'No change')], correct: 0, explain: L('בסימולציה: שנה את הטמפרטורה והסתכל על יחס העבודה ב-HUD.', 'Try it in the simulation: change room temperature and watch duty in the HUD.') },
  ],
  camera: { pos: [1.9, 1.5, 2.1], target: [0, 0.95, -0.1] },
  Scene: Fridge,
  Hud: FridgeHud,
  caveat: L('הגיאומטריה סכמטית בגודל אמיתי. הטמפרטורות, ספי ההפעלה, קצב הכפור והספקים ב-HUD הם מודל מופשט להמחשה, לא מדידות של דגם מסוים. הדגם של Bosch ללא אישור פומבי לגז R600a בגיליונות שבדקתי.', 'Geometry is schematic at real size. HUD temperatures, thresholds, frost rate and power come from an abstract model for illustration, not measurements of a particular unit. For the Bosch I found no public confirmation of R600a in the sheets I checked.'),
}
void der
