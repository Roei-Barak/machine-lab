/**
 * Jet airliner: Boeing 737 MAX 8 (CFM LEAP-1B) vs Airbus A320neo (CFM LEAP-1A).
 * Left: a half-cutaway high-bypass turbofan at real scale (metres). Right/back: the aircraft at 1:10.
 * The cycle walks air through the engine (7 steps), then three flight steps for the control surfaces.
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { LPart, FlowLine, lathe, mat, Html } from '../kit'
import { useLab, stepIndex } from '../store'
import { pub, der, est } from '../../machines/types'
import type { MachineDef, LabStep } from '../types'

const CFM = 'cfm-leap', SAF = 'safran-leap1a', MTU = 'mtu-leap', BOE = 'boeing-737max', AIR = 'airbus-a320neo-ff', AIRW = 'airbus-a320neo-web', SKY = 'skybrary-b38m', LEE = 'leeham-engine'

/* ---------------- variant geometry ---------------- */
type V = { fanR: number; lptStages: number; len: number; acLen: number; fuselageR: number; gearH: number; winglet: 'split' | 'sharklet'; color: string; maxThrustKN: number; bpr: number }
const IN = 0.0254, LBF = 0.0044482
const VAR: Record<string, V> = {
  b38m: { fanR: (69 * IN) / 2, lptStages: 5, len: 3.15, acLen: 39.52, fuselageR: 1.88, gearH: 0.55, winglet: 'split', color: '#2f6fb3', maxThrustKN: 28000 * LBF, bpr: 8.6 },
  a20n: { fanR: (78 * IN) / 2, lptStages: 7, len: 3.35, acLen: 37.57, fuselageR: 1.98, gearH: 0.95, winglet: 'sharklet', color: '#1d3f7a', maxThrustKN: 35000 * LBF, bpr: 11 },
}
const useVar = () => VAR[useLab((s) => s.variant) || 'b38m'] ?? VAR.b38m

const thr = () => (useLab.getState().params.thrust ?? 85) / 100
const flameout = () => useLab.getState().whatIf === 'flameout'
/** N1 fraction (fan speed) for the current lever, with flameout spool-down. */
const n1 = () => (flameout() ? 0.08 : 0.22 + 0.78 * thr())

const STEPS: LabStep[] = [
  { id: 'fan', at: 0, name: { he: 'יניקה והמניפה', en: 'Intake and fan' }, focus: ['fan', 'spinner', 'nacelle'],
    basic: { he: 'המניפה הגדולה בחזית יונקת כמות אדירה של אוויר ודוחפת אותו אחורה. היא מסתובבת כמו מאוורר ענק.', en: 'The big front fan sucks in a huge amount of air and pushes it back, like a giant electric fan.' },
    eng: { he: 'המניפה היא שלב דחיסה ראשון עם יחס לחץ נמוך. להבי מרוכבים ארוגים בתלת-ממד חוסכים משקל. מהירות המניפה (N1) היא המדד העיקרי לדחף בתא הטייס.', en: 'The fan is a low-pressure-ratio first compressor stage; 3D-woven composite blades save weight. Fan speed (N1) is the main thrust indication in the cockpit.' } },
  { id: 'bypass', at: 0.12, name: { he: 'האוויר העוקף', en: 'Bypass air' }, focus: ['fan', 'nacelle', 'bypassDuct'],
    basic: { he: 'רוב האוויר לא נכנס למנוע עצמו. הוא עוקף את הליבה בתעלה החיצונית ויוצא מאחור, והוא שנותן את רוב הדחף.', en: 'Most of the air never enters the engine core. It flows around it through the outer duct and leaves at the back, making most of the thrust.' },
    eng: { he: 'יחס עקיפה (BPR) = מסת אוויר עוקף / מסת אוויר בליבה: כ-8.6 ב-LEAP-1B וכ-11 ב-LEAP-1A. יעילות הנעה η = 2 / (1 + v_jet / v_flight): להאיץ הרבה אוויר מעט יעיל יותר מלהאיץ מעט אוויר הרבה.', en: 'Bypass ratio = bypass mass flow / core mass flow: ~8.6 on LEAP-1B, ~11 on LEAP-1A. Propulsive efficiency η = 2 / (1 + v_jet / v_flight): accelerating lots of air a little beats accelerating a little air a lot.' } },
  { id: 'compress', at: 0.24, name: { he: 'דחיסה', en: 'Compression' }, focus: ['booster', 'hpc', 'hpSpool', 'lpShaft'],
    basic: { he: 'האוויר שנכנס לליבה עובר דרך הרבה שורות של להבים קטנים שדוחסים אותו שוב ושוב, עד שהוא לחוץ פי 40 בערך וחם מאוד.', en: 'Air entering the core passes many rows of small blades that squeeze it again and again, to about 40 times its pressure, and it gets very hot.' },
    eng: { he: 'מדחס בלחץ נמוך (Booster) על ציר N1, ואחריו מדחס בלחץ גבוה עם 10 שלבים על ציר N2. יחס לחץ כולל ≈ 40–41:1. בדחיסה אדיאבטית T₂/T₁ = (p₂/p₁)^((γ−1)/γ).', en: 'Low-pressure booster on the N1 shaft, then a 10-stage high-pressure compressor on N2. Overall pressure ratio ≈ 40–41:1. Adiabatic: T₂/T₁ = (p₂/p₁)^((γ−1)/γ).' } },
  { id: 'burn', at: 0.38, name: { he: 'שריפה', en: 'Combustion' }, focus: ['combustor', 'fuelNozzles'],
    basic: { he: 'מזרקים מרססים דלק לאוויר הלחוץ והוא נשרף בלהבה רציפה. הגזים מתחממים מאוד ומתפשטים.', en: 'Injectors spray fuel into the squeezed air and it burns in a continuous flame. The gas gets extremely hot and expands.' },
    eng: { he: 'תוספת חום בלחץ קבוע בקירוב (מחזור ברייטון). תא שריפה טבעתי (TAPS II) מערבב דלק ואוויר מראש ושורף "דל" כדי להפחית NOx. הטמפרטורה ביציאה גבוהה מנקודת ההיתוך של להבי הטורבינה, ולכן הם מקוררים באוויר.', en: 'Roughly constant-pressure heat addition (Brayton cycle). The annular TAPS II combustor pre-mixes and burns lean to cut NOx. Exit temperature exceeds the turbine blades’ melting point, so they are air-cooled.' } },
  { id: 'hpt', at: 0.5, name: { he: 'טורבינה בלחץ גבוה', en: 'High-pressure turbine' }, focus: ['hpt', 'hpSpool', 'hpc'],
    basic: { he: 'הגזים החמים מסובבים טורבינה קטנה, והיא מסובבת דרך ציר את המדחס שלפניה. המנוע "מניע את עצמו".', en: 'The hot gas spins a small turbine, which drives the compressor in front of it through a shaft. The engine powers itself.' },
    eng: { he: 'טורבינה בלחץ גבוה עם 2 שלבים על ציר N2. היא מפיקה בדיוק את ההספק שהמדחס צורך (מאזן הספקים על הציר).', en: '2-stage high-pressure turbine on N2; it extracts exactly the power the HP compressor absorbs (shaft power balance).' } },
  { id: 'lpt', at: 0.62, name: { he: 'טורבינה בלחץ נמוך', en: 'Low-pressure turbine' }, focus: ['lpt', 'lpShaft', 'fan'],
    basic: { he: 'טורבינה שנייה, גדולה יותר, מסובבת דרך ציר ארוך שעובר בתוך המנוע את המניפה שבחזית.', en: 'A second, larger turbine turns the front fan through a long shaft running inside the engine.' },
    eng: { he: 'LEAP-1B: טורבינה בלחץ נמוך עם 5 שלבים. LEAP-1A: עם 7 שלבים, כי המניפה שלו גדולה יותר. ציר N1 עובר קואקסיאלית בתוך ציר N2, והם מסתובבים במהירויות שונות.', en: 'LEAP-1B has a 5-stage LPT; LEAP-1A has 7 for its bigger fan. The N1 shaft runs coaxially inside the N2 spool, at a different speed.' } },
  { id: 'exhaust', at: 0.74, name: { he: 'פליטה ודחף', en: 'Exhaust and thrust' }, focus: ['nozzle', 'nacelle', 'bypassDuct'],
    basic: { he: 'האוויר העוקף והגזים החמים יוצאים מאחור מהר יותר משנכנסו. התגובה לזה, לפי החוק השלישי של ניוטון, דוחפת את המטוס קדימה.', en: 'Bypass air and hot gas leave the back faster than they came in. By Newton’s third law the reaction pushes the aircraft forward.' },
    eng: { he: 'F = ṁ_bypass(v_bp − v₀) + ṁ_core(v_core − v₀). במנועי עקיפה גבוהה רוב הדחף מגיע מהמניפה. בהמראה הדחף המרבי הוא 28,000 lbf ב-LEAP-1B ו-35,000 lbf ב-LEAP-1A.', en: 'F = ṁ_bypass(v_bp − v₀) + ṁ_core(v_core − v₀). On high-bypass engines most thrust comes from the fan. Max take-off thrust: 28,000 lbf (LEAP-1B), 35,000 lbf (LEAP-1A).' } },
  { id: 'takeoff', at: 0.82, name: { he: 'המראה: מדפים', en: 'Take-off: flaps & slats' }, focus: ['wing', 'flaps', 'slats'],
    basic: { he: 'בהמראה ובנחיתה הכנף "מתארכת" ומתעקלת: מדפים מאחור ו-slats מלפנים. כך היא מייצרת מספיק עילוי גם במהירות נמוכה.', en: 'For take-off and landing the wing grows and curves more: flaps at the back, slats at the front. That makes enough lift at low speed.' },
    eng: { he: 'L = ½ρv²·S·C_L. מדפים ו-slats מגדילים את C_L המרבי (וגם את S), כך שמהירות ההזדקרות יורדת: v_s = √(2W / (ρ·S·C_Lmax)).', en: 'L = ½ρv²·S·C_L. Flaps and slats raise C_Lmax (and S), lowering stall speed: v_s = √(2W / (ρ·S·C_Lmax)).' } },
  { id: 'rotate', at: 0.88, name: { he: 'הרמת אף: הגה גובה', en: 'Rotation: elevator' }, focus: ['tail', 'elevator'],
    basic: { he: 'הגה הגובה בזנב נוטה למעלה, הזנב יורד, האף עולה, והכנף פוגשת את האוויר בזווית גדולה יותר.', en: 'The elevator on the tail tilts up, the tail drops, the nose rises and the wing meets the air at a steeper angle.' },
    eng: { he: 'הגה הגובה משנה את העילוי של המייצב האופקי ויוצר מומנט סביב מרכז הכובד, וכך משתנה זווית ההתקפה (α). ב-A320 הבקרה היא Fly-by-wire עם הגנות; ב-737 הבקרה הידראולית עם כבלים.', en: 'The elevator changes tailplane lift, making a pitching moment about the CG that sets angle of attack α. The A320 is fly-by-wire with envelope protection; the 737 uses cable-driven hydraulic controls.' } },
  { id: 'turn', at: 0.94, name: { he: 'פנייה: מאזנות', en: 'Turning: ailerons' }, focus: ['ailerons', 'fin', 'rudder'],
    basic: { he: 'מאזנות בקצות הכנפיים זזות בכיוונים הפוכים: כנף אחת עולה והשנייה יורדת, והמטוס נוטה ופונה.', en: 'Ailerons near the wingtips move opposite ways: one wing rises, the other drops, and the aircraft banks into the turn.' },
    eng: { he: 'בנטייה, רכיב אופקי של העילוי הוא הכוח שמסובב את המטוס. ספוילרים עוזרים למאזנות, והגה הכיוון מתאם את הפנייה (מבטל Adverse yaw).', en: 'In a bank the horizontal lift component turns the aircraft. Spoilers assist the ailerons; the rudder coordinates the turn (cancels adverse yaw).' } },
]

/* ---------------- engine ---------------- */
function Engine() {
  const v = useVar()
  const R = v.fanR, L = v.len
  const xFan = L * 0.42, xRear = -L * 0.58
  const fan = useRef<THREE.Group>(null), lp = useRef<THREE.Group>(null), hp = useRef<THREE.Group>(null)
  const m = useMemo(() => ({
    nacelle: (() => { const x = mat.paint('#d9dee6'); x.side = THREE.DoubleSide; return x })(),
    core: (() => { const x = mat.metal('#8c96a3'); x.side = THREE.DoubleSide; return x })(),
    blade: mat.metal('#5b6b80', 0.3, 0.5), booster: mat.metal('#9aa7b6'), hpc: mat.metal('#c7cdd6'), hpt: mat.metal('#a46a3c'), lpt: mat.metal('#8a7a68'),
    comb: mat.hot(), spinner: mat.metal('#e6e9ee', 0.25, 0.4), lpShaft: mat.paint('#3aa0ff'), hpShaft: mat.paint('#ff8a3a'), fuel: mat.paint('#facc15'),
  }), [])
  // half-cutaway shells (opening faces +z, toward the camera)
  const geo = useMemo(() => ({
    nacelle: lathe([[R * 1.0, xFan + 0.45], [R * 1.12, xFan + 0.5], [R * 1.16, xFan + 0.2], [R * 1.12, xFan - 1.2], [R * 0.86, xRear + 0.6]], 64, Math.PI * 0.25, Math.PI * 1.3),
    bypassInner: lathe([[R * 0.5, xFan - 0.3], [R * 0.56, xFan - 0.6], [R * 0.52, xRear + 0.6], [R * 0.42, xRear + 0.15]], 48, Math.PI * 0.25, Math.PI * 1.3),
    spinner: lathe([[0.001, xFan + 0.42], [R * 0.18, xFan + 0.28], [R * 0.3, xFan + 0.05]], 32),
    plug: lathe([[R * 0.24, xRear + 0.25], [R * 0.16, xRear - 0.05], [0.001, xRear - 0.3]], 32),
    comb: new THREE.TorusGeometry(R * 0.3, R * 0.07, 12, 40, Math.PI * 1.7),
  }), [R, xFan, xRear])
  const disc = (r0: number, r1: number, n: number, material: THREE.Material, x: number, w = 0.025, twist = 0.5) => (
    <group position={[x, 0, 0]}>
      <mesh rotation={[0, 0, Math.PI / 2]} material={material}><cylinderGeometry args={[r0, r0, w * 1.4, 24]} /></mesh>
      {Array.from({ length: n }, (_, k) => (
        <group key={k} rotation={[(k / n) * Math.PI * 2, 0, 0]}>
          <mesh position={[0, (r0 + r1) / 2, 0]} rotation={[0, twist, 0]} material={material}><boxGeometry args={[w, r1 - r0, w * 3]} /></mesh>
        </group>
      ))}
    </group>
  )
  // stage layout along x
  const boosterX = [xFan - 0.32, xFan - 0.4, xFan - 0.48]
  const hpcX = Array.from({ length: 10 }, (_, i) => xFan - 0.62 - i * 0.065)
  const combX = hpcX[9] - 0.16
  const hptX = [combX - 0.17, combX - 0.24]
  const lpt0 = hptX[1] - 0.12, lpt1 = xRear + 0.45
  const lptX = Array.from({ length: v.lptStages }, (_, i) => lpt0 + ((lpt1 - lpt0) * i) / Math.max(1, v.lptStages - 1))

  useFrame((_, dt) => {
    const s = useLab.getState()
    const k = (s.playing ? s.speed : 0) * dt
    // shown slowed: real N1 ≈ several thousand rpm
    const w1 = 6 * n1() * k, w2 = 14 * (flameout() ? 0.1 : 0.55 + 0.45 * thr()) * k
    if (fan.current) fan.current.rotation.x += w1
    if (lp.current) lp.current.rotation.x += w1
    if (hp.current) hp.current.rotation.x += w2
    m.comb.emissiveIntensity = flameout() ? 0 : 0.4 + 1.4 * thr()
  })

  return (
    <group position={[0, R * 1.25 + 0.2, 0]}>
      <LPart id="nacelle" explode={[0, 0, -1.4]}><mesh geometry={geo.nacelle} material={m.nacelle} /></LPart>
      <LPart id="bypassDuct" explode={[0, 0, -0.8]}><mesh geometry={geo.bypassInner} material={m.core} /></LPart>
      <group ref={fan}>
        <LPart id="spinner" explode={[0.8, 0, 0]}><mesh geometry={geo.spinner} material={m.spinner} /></LPart>
        <LPart id="fan" explode={[0.6, 0, 0]}>{disc(R * 0.3, R * 0.98, 18, m.blade, xFan, 0.04, 0.9)}</LPart>
      </group>
      <group ref={lp}>
        <LPart id="booster" explode={[0.35, 0.6, 0]}>{boosterX.map((x) => <group key={x}>{disc(R * 0.32, R * 0.48, 24, m.booster, x, 0.02)}</group>)}</LPart>
        <LPart id="lpt" explode={[-0.6, 0.6, 0]}>{lptX.map((x, i) => <group key={x}>{disc(R * 0.3, R * (0.42 + i * 0.012), 30, m.lpt, x, 0.02, 0.6)}</group>)}</LPart>
        <LPart id="lpShaft" explode={[0, -0.7, 0]}><mesh position={[(xFan + lptX[lptX.length - 1]) / 2, 0, 0]} rotation={[0, 0, Math.PI / 2]} material={m.lpShaft}><cylinderGeometry args={[R * 0.045, R * 0.045, xFan - lptX[lptX.length - 1], 12]} /></mesh></LPart>
      </group>
      <group ref={hp}>
        <LPart id="hpc" explode={[0, 0.9, 0]}>{hpcX.map((x, i) => <group key={x}>{disc(R * 0.2, R * (0.36 - i * 0.012), 36, m.hpc, x, 0.016)}</group>)}</LPart>
        <LPart id="hpt" explode={[0, 0.9, 0]}>{hptX.map((x) => <group key={x}>{disc(R * 0.2, R * 0.33, 40, m.hpt, x, 0.02, 0.7)}</group>)}</LPart>
        <LPart id="hpSpool" explode={[0, -0.45, 0]}><mesh position={[(hpcX[0] + hptX[1]) / 2, 0, 0]} rotation={[0, 0, Math.PI / 2]} material={m.hpShaft}><cylinderGeometry args={[R * 0.09, R * 0.09, hpcX[0] - hptX[1], 16, 1, true]} /></mesh></LPart>
      </group>
      <LPart id="combustor" explode={[0, 1.2, 0]}><mesh geometry={geo.comb} position={[combX, 0, 0]} rotation={[0, Math.PI / 2, Math.PI * 0.15]} material={m.comb} /></LPart>
      <LPart id="fuelNozzles" explode={[0, 1.5, 0.3]}>
        {Array.from({ length: 10 }, (_, k) => { const a = Math.PI * 0.15 + (k / 9) * Math.PI * 1.7; return <mesh key={k} position={[combX + 0.08, Math.cos(a) * R * 0.3, Math.sin(a) * R * 0.3]} rotation={[0, 0, Math.PI / 2]} material={m.fuel}><cylinderGeometry args={[0.012, 0.012, 0.08, 8]} /></mesh> })}
      </LPart>
      <LPart id="nozzle" explode={[-0.8, 0, 0]}><mesh geometry={geo.plug} material={m.core} /></LPart>
      <EngineFlows R={R} xFan={xFan} xRear={xRear} combX={combX} />
    </group>
  )
}

function EngineFlows({ R, xFan, xRear, combX }: { R: number; xFan: number; xRear: number; combX: number }) {
  const rows = [0.75, 0.86, 0.68]
  const bypass = useMemo(() => rows.map((r) => [[xFan + 1.2, R * r, R * 0.2], [xFan + 0.3, R * r, R * 0.2], [xFan - 0.5, R * (r - 0.02), R * 0.2], [xRear + 0.7, R * (r - 0.08), R * 0.2], [xRear - 1.4, R * (r - 0.14), R * 0.2]] as [number, number, number][]), [R, xFan, xRear]) // eslint-disable-line react-hooks/exhaustive-deps
  const coreCold: [number, number, number][] = [[xFan + 1.2, R * 0.3, R * 0.05], [xFan + 0.2, R * 0.3, R * 0.05], [xFan - 0.4, R * 0.38, R * 0.05], [xFan - 0.62, R * 0.3, R * 0.05], [combX + 0.12, R * 0.27, R * 0.05]]
  const coreHot: [number, number, number][] = [[combX + 0.05, R * 0.3, R * 0.05], [combX - 0.25, R * 0.28, R * 0.05], [xRear + 0.6, R * 0.36, R * 0.05], [xRear - 0.2, R * 0.2, R * 0.05], [xRear - 1.5, R * 0.15, R * 0.05]]
  const fuel: [number, number, number][] = [[combX + 0.3, R * 0.9, R * 0.3], [combX + 0.2, R * 0.6, R * 0.3], [combX + 0.08, R * 0.32, R * 0.25]]
  const air = () => n1()
  const burning = () => (flameout() ? 0 : 0.3 + thr())
  return (
    <>
      {bypass.map((p, i) => <FlowLine key={i} points={p} color="#60a5fa" count={34} size={0.025} rate={air} speed={1.4} />)}
      <FlowLine points={coreCold} color="#93c5fd" count={26} size={0.022} rate={air} />
      <FlowLine points={coreHot} color="#fb923c" count={28} size={0.026} rate={burning} speed={1.8} />
      <FlowLine points={fuel} color="#fde047" count={10} size={0.018} rate={() => (flameout() ? 0 : thr())} />
    </>
  )
}

function JetHud() {
  const variant = useLab((st) => st.variant) || 'b38m'
  const v = VAR[variant] ?? VAR.b38m
  const [, tick] = useState(0)
  useEffect(() => { const id = setInterval(() => tick((x) => x + 1), 250); return () => clearInterval(id) }, [])
  const en = document.documentElement.lang === 'en'
  const n = n1()
  // static thrust roughly ∝ N1² (illustrative, estimated)
  const F = flameout() ? 0 : v.maxThrustKN * Math.max(0, (n * n - 0.05) / 0.95)
  return (
    <div dir="ltr" className="inline-flex gap-3 rounded-lg border border-ink-700 bg-ink-900/85 px-2.5 py-1.5 font-mono text-[11px] text-sky-200">
      <span>N1 {(n * 100).toFixed(0)}%</span>
      <span>{en ? 'thrust' : 'דחף'} ≈ {F.toFixed(0)} kN <span className="text-amber-300/80">({en ? 'est.' : 'משוער'})</span></span>
      <span>{en ? 'bypass' : 'עקיפה'} {v.bpr}:1</span>
    </div>
  )
}

/* ---------------- aircraft (1:10) ---------------- */
function Aircraft() {
  const v = useVar()
  const S = 0.14
  const Lr = v.acLen, R = v.fuselageR, span = 35.85
  const m = useMemo(() => ({ body: mat.paint('#eef1f5'), tail: mat.paint(v.color), wing: mat.metal('#c9d1dc', 0.4, 0.3), surf: mat.paint('#f59e0b'), eng: mat.paint('#dfe4ea'), dark: mat.dark() }), [v.color])
  const flapRef = useRef<THREE.Group[]>([]), slatRef = useRef<THREE.Group[]>([]), ailRef = useRef<THREE.Group[]>([]), eleRef = useRef<THREE.Group>(null), rudRef = useRef<THREE.Group>(null), whole = useRef<THREE.Group>(null)
  useFrame(() => {
    const s = useLab.getState()
    const id = STEPS[stepIndex(STEPS, s.t)].id
    const noFlaps = s.whatIf === 'noflaps'
    const fl = (id === 'takeoff' || id === 'rotate') && !noFlaps ? 0.35 : 0
    flapRef.current.forEach((g) => g && (g.rotation.z = THREE.MathUtils.lerp(g.rotation.z, -fl, 0.08)))
    slatRef.current.forEach((g) => g && (g.position.x = THREE.MathUtils.lerp(g.position.x, fl ? 0.25 : 0, 0.08)))
    const ail = id === 'turn' ? 0.35 : 0
    ailRef.current.forEach((g, i) => g && (g.rotation.z = THREE.MathUtils.lerp(g.rotation.z, i === 0 ? ail : -ail, 0.08)))
    if (eleRef.current) eleRef.current.rotation.z = THREE.MathUtils.lerp(eleRef.current.rotation.z, id === 'rotate' ? 0.35 : 0, 0.08)
    const yawFix = s.whatIf === 'flameout' ? 0.3 : 0
    if (rudRef.current) rudRef.current.rotation.y = THREE.MathUtils.lerp(rudRef.current.rotation.y, id === 'turn' ? 0.2 : yawFix, 0.08)
    if (whole.current) {
      whole.current.rotation.z = THREE.MathUtils.lerp(whole.current.rotation.z, id === 'rotate' ? 0.12 : 0, 0.05)
      whole.current.rotation.x = THREE.MathUtils.lerp(whole.current.rotation.x, id === 'turn' ? 0.35 : 0, 0.05)
    }
  })
  const half = span / 2
  const bigFan = useLab((s) => s.whatIf === 'bigfan') && v === VAR.b38m
  const sweep = Math.tan((25 * Math.PI) / 180)
  // wing planform as an extruded quad (root chord 6 m, tip 1.6 m, 25° sweep)
  const wingGeo = (side: 1 | -1) => {
    const sh = new THREE.Shape()
    sh.moveTo(2, 0); sh.lineTo(-4, 0); sh.lineTo(-4 - half * sweep + 0.2, side * half); sh.lineTo(-4 - half * sweep + 1.8, side * half); sh.closePath()
    const g = new THREE.ExtrudeGeometry(sh, { depth: 0.35, bevelEnabled: false }); g.rotateX(Math.PI / 2); return g
  }
  const wings = useMemo(() => [wingGeo(1), wingGeo(-1)], [span]) // eslint-disable-line react-hooks/exhaustive-deps
  const yWing = -R * 0.55, engZ = 5.8, gx = 1.5
  const engY = yWing - (v.winglet === 'split' ? 1.0 : 1.35)
  return (
    <group position={[1.5, 3.2, -6.5]} scale={S}>
      <group ref={whole}>
        <LPart id="fuselage" explode={[0, 12, 0]}>
          <mesh rotation={[0, 0, Math.PI / 2]} material={m.body}><capsuleGeometry args={[R, Lr - 2 * R - 4, 8, 24]} /></mesh>
          <mesh position={[Lr / 2 - 2.5, R * 0.3, 0]} material={m.dark}><boxGeometry args={[0.8, 0.5, R * 1.2]} /></mesh>
        </LPart>
        <LPart id="wing" explode={[0, 6, 0]}>
          {wings.map((g, i) => <mesh key={i} geometry={g} position={[gx, yWing + 0.17, 0]} material={m.wing} />)}
          {[1, -1].map((s) => <mesh key={s} position={[gx - 4 - half * sweep + 1.2, yWing + (v.winglet === 'split' ? 0.9 : 1.2), s * half]} rotation={[s * (v.winglet === 'split' ? 0.2 : 0.35), 0, 0]} material={m.tail}><boxGeometry args={[1.2, v.winglet === 'split' ? 2.0 : 2.4, 0.12]} /></mesh>)}
        </LPart>
        <LPart id="slats" explode={[3, 6, 0]}>
          {[1, -1].map((s, i) => (
            <group key={s} ref={(el) => { if (el) slatRef.current[i] = el }}>
              <mesh position={[gx + 2 - (half * 0.55) * sweep, yWing + 0.15, s * half * 0.55]} rotation={[0, s * -0.42, 0]} material={m.surf}><boxGeometry args={[0.35, 0.1, half * 0.75]} /></mesh>
            </group>
          ))}
        </LPart>
        <LPart id="flaps" explode={[-3, 6, 0]}>
          {[1, -1].map((s, i) => (
            <group key={s} position={[gx - 4 - (half * 0.3) * sweep, yWing + 0.1, s * half * 0.3]}>
              <group ref={(el) => { if (el) flapRef.current[i] = el }}><mesh position={[-0.6, 0, 0]} rotation={[0, s * -0.3, 0]} material={m.surf}><boxGeometry args={[1.2, 0.1, half * 0.45]} /></mesh></group>
            </group>
          ))}
        </LPart>
        <LPart id="ailerons" explode={[-3, 7, 0]}>
          {[1, -1].map((s, i) => (
            <group key={s} position={[gx - 4 - (half * 0.8) * sweep + 0.8, yWing + 0.1, s * half * 0.8]}>
              <group ref={(el) => { if (el) ailRef.current[i] = el }}><mesh position={[-0.4, 0, 0]} rotation={[0, s * -0.42, 0]} material={m.surf}><boxGeometry args={[0.8, 0.1, half * 0.25]} /></mesh></group>
            </group>
          ))}
        </LPart>
        <LPart id="tail" explode={[-6, 4, 0]}>
          {[1, -1].map((s) => <mesh key={s} position={[-Lr / 2 + 3.5, R * 0.2, s * 3.2]} rotation={[0, s * 0.4, 0]} material={m.wing}><boxGeometry args={[2.6, 0.2, 6]} /></mesh>)}
          <group ref={eleRef} position={[-Lr / 2 + 1.9, R * 0.2, 0]}><LPart id="elevator"><mesh position={[-0.4, 0, 0]} material={m.surf}><boxGeometry args={[0.8, 0.15, 10]} /></mesh></LPart></group>
        </LPart>
        <LPart id="fin" explode={[-6, 8, 0]}>
          <mesh position={[-Lr / 2 + 3.2, R + 3, 0]} rotation={[0, 0, -0.5]} material={m.tail}><boxGeometry args={[4.5, 6.5, 0.3]} /></mesh>
          <group ref={rudRef} position={[-Lr / 2 + 1.1, R + 2.6, 0]}><LPart id="rudder"><mesh position={[-0.5, 0, 0]} rotation={[0, 0, -0.5]} material={m.surf}><boxGeometry args={[1, 5.6, 0.25]} /></mesh></LPart></group>
        </LPart>
        <LPart id="aircraftEngines" explode={[6, -6, 0]}>
          {[1, -1].map((s) => (
            <group key={s} position={[gx + 3.2, engY, s * engZ]}>
              <mesh rotation={[0, 0, Math.PI / 2]} material={m.eng}><cylinderGeometry args={[v.fanR * 1.15, v.fanR * 0.9, 4.2, 24]} /></mesh>
              <mesh position={[-1.2, 0.9, 0]} material={m.eng}><boxGeometry args={[2.4, 0.8, 0.3]} /></mesh>
            </group>
          ))}
        </LPart>
        {bigFan && [1, -1].map((s) => (
          <mesh key={s} position={[gx + 3.2, engY, s * engZ]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[VAR.a20n.fanR * 1.15, VAR.a20n.fanR * 1.15, 4.3, 32]} />
            <meshStandardMaterial color="#ef4444" transparent opacity={0.55} />
          </mesh>
        ))}
        {bigFan && <mesh position={[0, -R - v.gearH - 0.55 - 0.05, 0]}><boxGeometry args={[Lr, 0.1, span]} /><meshStandardMaterial color="#ef4444" transparent opacity={0.12} /></mesh>}
        <LPart id="landingGear" explode={[0, -8, 0]}>
          {[[Lr / 2 - 5, 0], [gx - 1.5, 2.9], [gx - 1.5, -2.9]].map(([x, z], i) => (
            <group key={i} position={[x, -R - v.gearH, z]}>
              <mesh position={[0, v.gearH / 2 + 0.5, 0]} material={m.dark}><cylinderGeometry args={[0.15, 0.15, v.gearH + 1, 8]} /></mesh>
              <mesh rotation={[Math.PI / 2, 0, 0]} material={m.dark}><cylinderGeometry args={[0.55, 0.55, 0.6, 16]} /></mesh>
            </group>
          ))}
        </LPart>
      </group>
      <Html position={[0, R + 9, 0]} center><div className="whitespace-nowrap rounded bg-ink-900/80 px-1.5 py-0.5 text-[10.5px] text-slate-400">{document.documentElement.lang === 'en' ? 'aircraft (scaled down)' : 'המטוס (מוקטן)'}</div></Html>
    </group>
  )
}

function JetScene() {
  return (
    <>
      <Engine />
      <Aircraft />
    </>
  )
}

const L = (he: string, en: string) => ({ he, en })

export const JET: MachineDef = {
  id: 'jet-airliner',
  category: 'air',
  icon: 'plane',
  name: L('מטוס נוסעים סילוני', 'Jet airliner'),
  tagline: L('בואינג 737 MAX 8 מול איירבוס A320neo, ומנוע ה-LEAP שמניע את שניהם', 'Boeing 737 MAX 8 vs Airbus A320neo, and the LEAP engine that powers both'),
  systems: [
    { id: 'engine', name: L('מנוע טורבו-מניפה', 'Turbofan engine'), color: '#60a5fa' },
    { id: 'hot', name: L('ליבה חמה', 'Hot section'), color: '#fb923c' },
    { id: 'airframe', name: L('גוף המטוס', 'Airframe'), color: '#cbd5e1' },
    { id: 'controls', name: L('הגאים ומשטחי שליטה', 'Flight controls'), color: '#f59e0b' },
  ],
  parts: [
    { id: 'nacelle', system: 'engine', name: L('מעטפת המנוע (נאסל)', 'Nacelle'), basic: L('הכיסוי החיצוני של המנוע. הוא מעצב את פתח היניקה ואת תעלת האוויר העוקף.', 'The engine’s outer cowling; it shapes the inlet and the bypass duct.'), eng: L('צורת שפת היניקה מאיטה את האוויר לפני המניפה ומונעת היפרדות זרימה בזוויות גבוהות. בחלק האחורי יש מהפך דחף לבלימה בנחיתה.', 'The inlet lip slows air before the fan and avoids separation at high angles; the rear houses the thrust reverser used on landing.') },
    { id: 'spinner', system: 'engine', name: L('קונוס (ספינר)', 'Spinner'), basic: L('החרוט שבמרכז המניפה. מכוון את האוויר אל הלהבים.', 'The cone at the fan’s centre guiding air onto the blades.') },
    { id: 'fan', system: 'engine', name: L('מניפה', 'Fan'), basic: L('ב-LEAP יש 18 להבים מחומר מרוכב. רוב האוויר שהמניפה דוחפת עוקף את הליבה, והוא נותן את רוב הדחף.', 'On the LEAP: 18 composite blades. Most of the air it moves bypasses the core and gives most of the thrust.'), eng: L('קוטר המניפה: 69 אינץ׳ (1.75 מ׳) ב-LEAP-1B ו-78 אינץ׳ (1.98 מ׳) ב-LEAP-1A. מניפה גדולה יותר מאפשרת יחס עקיפה גבוה יותר ויעילות טובה יותר, אבל צריך מקום מתחת לכנף.', 'Fan diameter: 69 in (1.75 m) LEAP-1B, 78 in (1.98 m) LEAP-1A. A bigger fan allows higher bypass and efficiency, but needs room under the wing.') },
    { id: 'bypassDuct', system: 'engine', name: L('תעלת עקיפה', 'Bypass duct'), basic: L('הטבעת שבין הליבה לנאסל, שדרכה זורם האוויר העוקף.', 'The ring between core and nacelle the bypass air flows through.') },
    { id: 'booster', system: 'engine', name: L('מדחס לחץ נמוך (Booster)', 'Booster (LP compressor)'), basic: L('שלבי דחיסה ראשונים לאוויר שנכנס לליבה. הם מסתובבים יחד עם המניפה.', 'First compression stages for core air, spinning with the fan.') },
    { id: 'hpc', system: 'engine', name: L('מדחס לחץ גבוה', 'High-pressure compressor'), basic: L('10 שורות להבים שמכווצות את האוויר שוב ושוב.', '10 rows of blades squeezing the air again and again.'), eng: L('10 שלבים, ויחס לחץ כולל של כ-40:1 במנוע כולו. להבים קטנים במהירות גבוהה, על ציר N2.', '10 stages; ~40:1 overall pressure ratio for the whole engine; small blades at high speed on N2.') },
    { id: 'combustor', system: 'hot', name: L('תא שריפה', 'Combustor'), basic: L('טבעת שבה הדלק נשרף ברציפות באוויר הדחוס.', 'A ring where fuel burns continuously in the compressed air.'), eng: L('תא שריפה טבעתי TAPS II עם ערבוב מוקדם ושריפה "דלה", להפחתת תחמוצות חנקן.', 'Annular TAPS II with pre-mixing and lean burn to reduce NOx.') },
    { id: 'fuelNozzles', system: 'hot', name: L('מזרקי דלק', 'Fuel nozzles'), basic: L('מרססים את הדלק לתא השריפה.', 'Spray fuel into the combustor.'), eng: L('ב-LEAP חלק ממזרקי הדלק מודפסים בהדפסת מתכת (ייצור שכבתי).', 'Some LEAP fuel nozzles are additively manufactured (3D-printed metal).') },
    { id: 'hpt', system: 'hot', name: L('טורבינת לחץ גבוה', 'High-pressure turbine'), basic: L('2 שלבים שמקבלים את הגזים הכי חמים ומסובבים את מדחס הלחץ הגבוה.', '2 stages taking the hottest gas and driving the HP compressor.'), eng: L('הלהבים מקוררים באוויר שנלקח מהמדחס, ונעזרים בחומרים קרמיים מרוכבים (CMC).', 'Blades are cooled with compressor air and helped by ceramic-matrix composites (CMC).') },
    { id: 'lpt', system: 'hot', name: L('טורבינת לחץ נמוך', 'Low-pressure turbine'), basic: L('מסובבת את המניפה דרך הציר הארוך.', 'Drives the fan through the long shaft.'), eng: L('5 שלבים ב-LEAP-1B, ו-7 שלבים ב-LEAP-1A עם המניפה הגדולה יותר.', '5 stages on LEAP-1B, 7 on the bigger-fan LEAP-1A.') },
    { id: 'lpShaft', system: 'engine', name: L('ציר לחץ נמוך (N1)', 'LP shaft (N1)'), basic: L('ציר כחול ארוך שמחבר את טורבינת הלחץ הנמוך למניפה.', 'Blue long shaft joining the LP turbine to the fan.') },
    { id: 'hpSpool', system: 'engine', name: L('ציר לחץ גבוה (N2)', 'HP spool (N2)'), basic: L('צינור כתום קצר שמחבר את טורבינת הלחץ הגבוה למדחס. הוא מסתובב מהר יותר מ-N1.', 'Short orange tube joining HP turbine and compressor; faster than N1.') },
    { id: 'nozzle', system: 'engine', name: L('נחיר וגוף זנב', 'Exhaust nozzle & plug'), basic: L('הגזים החמים מהליבה יוצאים כאן.', 'Where the hot core gas leaves.') },
    { id: 'fuselage', system: 'airframe', name: L('גוף המטוס', 'Fuselage'), basic: L('צינור בלחץ שבו יושבים הנוסעים.', 'The pressurised tube the passengers sit in.'), eng: L('אורך: 39.52 מ׳ ב-737-8 ו-37.57 מ׳ ב-A320neo. רוחב הגוף של ה-A320 גדול מעט יותר.', '737-8: 39.52 m long; A320neo: 37.57 m. The A320 fuselage is slightly wider.') },
    { id: 'wing', system: 'airframe', name: L('כנף וכנפונים', 'Wing & winglets'), basic: L('הכנף יוצרת עילוי. הכנפונים בקצה מקטינים מערבולות ובזבוז דלק.', 'The wing makes lift; tip winglets reduce vortices and wasted fuel.'), eng: L('מוטת כנפיים: 35.9 מ׳ ב-737-8 ו-35.8 מ׳ ב-A320neo. ב-737 MAX יש כנפון מפוצל (AT winglet), וב-A320neo יש Sharklet.', 'Span 35.9 m (737-8), 35.8 m (A320neo). 737 MAX: split-tip AT winglet; A320neo: Sharklet.') },
    { id: 'aircraftEngines', system: 'airframe', name: L('מנועים מתחת לכנף', 'Underwing engines'), basic: L('ה-737 נמוך לקרקע, ולכן המנוע שלו קטן יותר וממוקם גבוה וקדימה.', 'The 737 sits low, so its engine is smaller and mounted higher and further forward.') },
    { id: 'landingGear', system: 'airframe', name: L('כני נסע', 'Landing gear'), basic: L('ה-737 תוכנן בשנות ה-60 עם כני נסע קצרים, וזה מגביל את גודל המנוע עד היום.', 'The 737 was designed in the 1960s with short gear, which still limits engine size.') },
    { id: 'slats', system: 'controls', name: L('Slats (חרטומים נשלפים)', 'Slats'), basic: L('נשלפים מקדמת הכנף בהמראה ובנחיתה.', 'Extend from the leading edge for take-off and landing.') },
    { id: 'flaps', system: 'controls', name: L('מדפים (Flaps)', 'Flaps'), basic: L('נשלפים ונוטים מאחורי הכנף ומגדילים את העילוי במהירות נמוכה.', 'Extend and droop from the trailing edge, adding lift at low speed.') },
    { id: 'ailerons', system: 'controls', name: L('מאזנות', 'Ailerons'), basic: L('מטות את המטוס לצדדים.', 'Roll the aircraft.') },
    { id: 'tail', system: 'controls', name: L('מייצב אופקי', 'Horizontal stabiliser'), basic: L('שומר על האף ביציבות.', 'Keeps the nose steady.') },
    { id: 'elevator', system: 'controls', name: L('הגה גובה', 'Elevator'), basic: L('מרים ומוריד את האף.', 'Raises and lowers the nose.') },
    { id: 'fin', system: 'controls', name: L('מייצב אנכי', 'Fin'), basic: L('שומר שהמטוס לא יסטה ימינה ושמאלה.', 'Keeps the aircraft from yawing.') },
    { id: 'rudder', system: 'controls', name: L('הגה כיוון', 'Rudder'), basic: L('מזיז את האף ימינה ושמאלה. קריטי כשמנוע אחד מושבת.', 'Swings the nose left/right; critical when one engine fails.') },
  ],
  steps: STEPS,
  cycleSeconds: 40,
  whatIfs: [
    { id: 'flameout', name: L('מנוע כבה באוויר', 'Engine flame-out'), focus: ['combustor', 'fan', 'rudder', 'fin'],
      basic: L('בלי דלק אין שריפה. המניפה ממשיכה להסתובב לאט מהרוח בלבד ("Windmilling") והדחף כמעט אפס. במטוס דו-מנועי הדחף מהמנוע השני מסובב את האף הצידה, והטייס מתקן עם הגה הכיוון (הגה הכיוון הכתום זז).', 'No fuel, no fire. The fan keeps turning slowly in the airflow ("windmilling") and thrust is near zero. On a twin the other engine yaws the nose sideways; the pilot corrects with rudder (watch the orange rudder).'),
      eng: L('מטוסי נוסעים מתוכננים להמשיך להמריא גם אם מנוע כושל מעל מהירות V1, ולהמשיך לטפס על מנוע אחד. מהירות המינימום לשליטה (VMC) נקבעת לפי יכולת הגה הכיוון להתגבר על הדחף הא-סימטרי.', 'Airliners are certified to continue a take-off after an engine failure above V1 and climb on one engine. Minimum control speed (VMC) is set by the rudder’s ability to cancel asymmetric thrust.') },
    { id: 'noflaps', name: L('המראה בלי מדפים', 'Take-off without flaps'), focus: ['flaps', 'slats', 'wing'],
      basic: L('בלי מדפים הכנף מייצרת פחות עילוי במהירות נמוכה, ולכן צריך מהירות גבוהה הרבה יותר ומסלול ארוך יותר. זו סיבה מוכרת לתאונות, ולכן מטוסים מזהירים בקול אם מנסים להמריא כך.', 'Without flaps the wing makes less lift at low speed, needing much more speed and runway. It has caused accidents, so aircraft sound a take-off configuration warning.'),
      eng: L('מכיוון ש-v_s ∝ 1/√C_Lmax, ירידה של כ-30% ב-C_Lmax מעלה את מהירות ההזדקרות בכ-20%. אורך ההאצה גדל בערך ביחס ל-v², ולכן המסלול הנדרש מתארך הרבה.', 'v_s ∝ 1/√C_Lmax: a ~30% drop in C_Lmax raises stall speed ~20%; ground-roll distance grows roughly with v², so the runway needed rises steeply.') },
    { id: 'bigfan', name: L('737 עם המניפה של A320', '737 with the A320’s fan'), focus: ['aircraftEngines', 'landingGear', 'fan'],
      basic: L('מניפה של 78 אינץ׳ לא נכנסת מתחת לכנף הנמוכה של ה-737 (העיגול האדום). לכן ל-737 MAX יש מנוע עם מניפה של 69 אינץ׳, שממוקם קדימה ולמעלה.', 'A 78-inch fan doesn’t fit under the 737’s low wing (red ring). That is why the 737 MAX got a 69-inch-fan engine mounted further forward and up.'),
      eng: L('המיקום הקדמי והגבוה של המנוע ב-737 MAX שינה את תגובת המטוס בזוויות התקפה גבוהות, ובואינג הוסיפה את מערכת MCAS כדי לפצות. זו הייתה מעורבת בשתי התרסקויות קטלניות (2018–2019) ותוכננה מחדש.', 'Moving the engines forward and up changed the 737 MAX’s pitch behaviour at high angle of attack; Boeing added MCAS to compensate, which was involved in two fatal crashes (2018–2019) and was redesigned.') },
    { id: 'turbojet', name: L('מנוע בלי עקיפה (טורבו-סילון)', 'No bypass (turbojet)'), focus: ['nozzle', 'combustor', 'hpc'],
      basic: L('בלי המניפה הגדולה, כל הדחף חייב לבוא מסילון קטן ומהיר מאוד. המנוע כזה רועש ושורף הרבה יותר דלק במהירות שיוט של מטוס נוסעים.', 'Without the big fan, all thrust must come from a small, very fast jet: much noisier and far thirstier at airliner cruise speeds.'),
      eng: L('בדחף נתון, F = ṁ·Δv. מסה קטנה פירושה Δv גדול, ואנרגיה קינטית מבוזבזת ∝ ṁ·Δv²/2. לכן יעילות ההנעה η = 2/(1 + v_j/v₀) יורדת.', 'For a given F = ṁ·Δv, small ṁ means large Δv; wasted kinetic energy ∝ ṁ·Δv²/2, so propulsive efficiency η = 2/(1 + v_j/v₀) drops.') },
  ],
  variants: [
    { id: 'b38m', name: L('בואינג 737 MAX 8', 'Boeing 737 MAX 8'), real: true, specs: [
      { title: L('מטוס', 'Aircraft'), rows: [
        { label: L('מוטת כנפיים', 'Wingspan'), f: pub('35.9', BOE), unit: 'm' },
        { label: L('אורך', 'Length'), f: pub('39.52', BOE), unit: 'm' },
        { label: L('גובה', 'Height'), f: pub('12.3', BOE), unit: 'm' },
        { label: L('טווח', 'Range'), f: pub('3,500 nmi (6,480 km)', BOE) },
        { label: L('מושבים מרבי', 'Max seats'), f: pub(210, BOE, L('גרסת 737-8-200', '737-8-200 version')) },
        { label: L('משקל המראה מרבי', 'MTOW'), f: pub('82,191', SKY, L('מקור משני (SKYbrary)', 'Secondary source (SKYbrary)')), unit: 'kg' },
      ] },
      { title: L('מנוע: CFM LEAP-1B', 'Engine: CFM LEAP-1B'), rows: [
        { label: L('דחף המראה מרבי', 'Max take-off thrust'), f: pub('28,000 lbf', CFM) },
        { label: L('דחף ב-kN', 'Thrust in kN'), f: der((28000 * LBF).toFixed(1), L('1 lbf = 4.448 N', '1 lbf = 4.448 N'), CFM), unit: 'kN' },
        { label: L('קוטר מניפה', 'Fan diameter'), f: pub('69 in (1.75 m)', CFM) },
        { label: L('יחס עקיפה', 'Bypass ratio'), f: pub('8.6:1', MTU) },
        { label: L('יחס לחץ כולל', 'Overall pressure ratio'), f: pub('41:1', MTU) },
        { label: L('שלבי מדחס ל.ג. / טורבינה ל.ג. / טורבינה ל.נ.', 'HPC / HPT / LPT stages'), f: pub('10 / 2 / 5', MTU) },
        { label: L('משקל מנוע', 'Engine weight'), f: pub('6,128 lb', MTU) },
      ] },
    ] },
    { id: 'a20n', name: L('איירבוס A320neo', 'Airbus A320neo'), real: true, specs: [
      { title: L('מטוס', 'Aircraft'), rows: [
        { label: L('מוטת כנפיים', 'Wingspan'), f: pub('35.80', AIR), unit: 'm' },
        { label: L('אורך', 'Length'), f: pub('37.57', AIR), unit: 'm' },
        { label: L('גובה', 'Height'), f: pub('11.76', AIR), unit: 'm' },
        { label: L('טווח', 'Range'), f: pub('3,450 nmi (6,400 km)', AIR, L('באתר איירבוס מופיע גם 3,400 nmi', 'Airbus’s website also lists 3,400 nmi')) },
        { label: L('מושבים מרבי', 'Max seats'), f: pub(194, AIRW) },
        { label: L('משקל המראה מרבי', 'MTOW'), f: pub('79,000', AIR), unit: 'kg' },
        { label: L('מאך מרבי (MMO)', 'Max Mach (MMO)'), f: pub('0.82', AIRW) },
      ] },
      { title: L('מנוע: CFM LEAP-1A', 'Engine: CFM LEAP-1A'), rows: [
        { label: L('דחף המראה מרבי', 'Max take-off thrust'), f: pub('35,000 lbf', SAF, L('CFM מציינת גם 33,000 lbf, תלוי בגרסה. ה-A320neo מוצע גם עם PW1100G', 'CFM also lists 33,000 lbf depending on rating; the A320neo is also offered with the PW1100G')) },
        { label: L('קוטר מניפה', 'Fan diameter'), f: pub('78 in (1.98 m)', SAF) },
        { label: L('יחס עקיפה', 'Bypass ratio'), f: pub('11:1', MTU) },
        { label: L('יחס לחץ כולל', 'Overall pressure ratio'), f: pub('40:1', MTU) },
        { label: L('שלבי טורבינה ל.נ.', 'LPT stages'), f: pub(7, MTU) },
        { label: L('משקל מנוע', 'Engine weight'), f: pub('6,631 lb', MTU) },
      ] },
    ] },
  ],
  sources: [
    { id: CFM, title: 'CFM International — The LEAP engine family', url: 'https://cfmaeroengines.com/leap', accessed: '2026-11-30' },
    { id: SAF, title: 'Safran — LEAP-1A engine', url: 'https://www.safran-group.com/products-services/leap-1a-new-generation-engine-single-aisle-commercial-jets', accessed: '2026-11-30' },
    { id: MTU, title: 'MTU Aero Engines — LEAP-1A/-1B technical data', url: 'https://www.mtu.de/2025-dubai-air-show/shared/engines/commercial-aircraft-engines/narrowbody-and-regional-jets/leap-1a/-1b', accessed: '2026-11-30' },
    { id: BOE, title: 'Boeing — 737 MAX technical specifications', url: 'https://www.boeing.com/commercial/737-10', accessed: '2026-11-30' },
    { id: AIR, title: 'Airbus — A320 Family Facts and Figures (July 2024)', url: 'https://www.airbus.com/sites/g/files/jlcbta136/files/2024-07/Airbus-A320%20Family-Facts-and-Figures-July-2024.pdf', accessed: '2026-11-30' },
    { id: AIRW, title: 'Airbus — A320neo', url: 'https://www.aircraft.airbus.com/en/aircraft/a320-family/a320neo', accessed: '2026-11-30' },
    { id: SKY, title: 'SKYbrary — B38M (737 MAX 8)', url: 'https://skybrary.aero/index.php/B38M', accessed: '2026-11-30' },
    { id: LEE, title: 'Leeham News — Fundamentals of airliner performance, Part 6: the engine', url: 'https://leehamnews.com/?p=13890', accessed: '2026-11-30' },
  ],
  params: [{ id: 'thrust', name: L('מנוף דחף', 'Thrust lever'), min: 0, max: 100, step: 1, value: 85, unit: '%' }],
  flows: [
    { id: 'bypass', name: L('אוויר עוקף', 'Bypass air'), color: '#60a5fa' },
    { id: 'core', name: L('אוויר בליבה', 'Core air'), color: '#93c5fd' },
    { id: 'hot', name: L('גזים חמים', 'Hot gas'), color: '#fb923c' },
    { id: 'fuel', name: L('דלק', 'Fuel'), color: '#fde047' },
  ],
  quiz: [
    { q: L('מאיפה מגיע רוב הדחף במנוע LEAP?', 'Where does most of a LEAP’s thrust come from?'), options: [L('מהגזים החמים שיוצאים מהליבה', 'The hot core exhaust'), L('מהאוויר שהמניפה דוחפת דרך תעלת העקיפה', 'Fan air pushed through the bypass duct'), L('מתא השריפה ישירות', 'The combustor directly')], correct: 1, explain: L('ביחס עקיפה של 8.6–11, רוב מסת האוויר עוקפת את הליבה. המניפה נותנת את רוב הדחף, והליבה בעיקר מניעה אותה.', 'With bypass ratios of 8.6–11 most of the air bypasses the core; the fan gives most thrust and the core mainly drives it.') },
    { q: L('למה למנוע של ה-737 MAX יש מניפה קטנה יותר מזו של ה-A320neo?', 'Why does the 737 MAX engine have a smaller fan than the A320neo’s?'), options: [L('כי בואינג רצתה מנוע זול יותר', 'Boeing wanted a cheaper engine'), L('כי ה-737 נמוך לקרקע ואין מקום למניפה גדולה מתחת לכנף', 'The 737 sits low; a bigger fan won’t fit under the wing'), L('כי ה-737 טס לאט יותר', 'The 737 flies slower')], correct: 1, explain: L('כני הנסע הקצרים של ה-737 הם מורשת משנות ה-60. ה-LEAP-1B תוכנן עם מניפה של 69 אינץ׳ כדי להיכנס מתחת לכנף.', 'The 737’s short gear is a 1960s legacy; the LEAP-1B was designed with a 69-inch fan to fit.') },
    { q: L('מה מסובב את המניפה?', 'What drives the fan?'), options: [L('מנוע חשמלי', 'An electric motor'), L('טורבינת הלחץ הנמוך, דרך ציר ארוך', 'The low-pressure turbine through a long shaft'), L('הרוח בלבד', 'Only the wind')], correct: 1, explain: L('הגזים החמים מסובבים את הטורבינה בלחץ נמוך, והיא מחוברת למניפה דרך ציר N1 שעובר בתוך המנוע.', 'Hot gas spins the LP turbine, connected to the fan by the N1 shaft running through the engine.') },
    { q: L('בשביל מה פותחים מדפים בהמראה?', 'Why extend flaps for take-off?'), options: [L('כדי להאט את המטוס', 'To slow down'), L('כדי לקבל מספיק עילוי במהירות נמוכה', 'To get enough lift at low speed'), L('כדי לקרר את המנוע', 'To cool the engine')], correct: 1, explain: L('מדפים ו-slats מגדילים את מקדם העילוי המרבי, כך שהמטוס יכול לעוף במהירות נמוכה יותר ולהמריא ממסלול קצר יותר.', 'Flaps and slats raise maximum lift coefficient so the aircraft can fly slower and use less runway.') },
    { q: L('מה ההבדל העיקרי בין מערכות השליטה של ה-A320 וה-737?', 'Main difference between A320 and 737 flight controls?'), options: [L('ב-A320 יש Fly-by-wire: מחשב בין המקל להגאים', 'The A320 is fly-by-wire: a computer between stick and surfaces'), L('ב-737 אין הגה כיוון', 'The 737 has no rudder'), L('אין הבדל', 'None')], correct: 0, explain: L('ב-A320 הסיידסטיק שולח פקודות למחשבים, והם מזיזים את ההגאים בתוך גבולות הגנה. ב-737 ההגה מחובר בכבלים למערכות הידראוליות.', 'The A320 sidestick commands computers that move surfaces within protections; the 737 yoke uses cables to hydraulic actuators.') },
  ],
  camera: { pos: [6.5, 3.5, 6.5], target: [0, 1.4, -2.5] },
  Scene: JetScene,
  Hud: JetHud,
  caveat: L('הגיאומטריה סכמטית. מספר השלבים, הקטרים ויחסי העקיפה לפי היצרנים. הדחף המוצג משוער מתוך N1. הסיבובים מואטים להמחשה.', 'Geometry is schematic; stage counts, diameters and bypass ratios per the makers; displayed thrust is estimated from N1; rotations slowed for visibility.'),
}
void est
