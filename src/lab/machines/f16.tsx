/**
 * F-16C Fighting Falcon, no weapons systems: the F110-GE-129 (or F100-PW-229) afterburning turbofan
 * as a half-cutaway at real scale (metres), the airframe at ~1:5 behind it, and the fly-by-wire controls.
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { LPart, FlowLine, lathe, mat, Html } from '../kit'
import { useLab, stepIndex } from '../store'
import { pub, der, est } from '../../machines/types'
import type { MachineDef, LabStep } from '../types'

const USAF = 'usaf-f16', GE = 'ge-f110', GEDS = 'ge-f110-datasheet', MTU = 'mtu-f110', W110 = 'wiki-f110', PUR = 'purdue-f100', PWF = 'pw-f100-229', SMI = 'smithsonian-f100', NAS = 'nasa-yf16-fbw', N84 = 'nasa-fbw-1984', SAE = 'sae-f16-fcs', GRC = 'nasa-grc-afterburner', SMA = 'smithsonianmag-afterburner'

const IN = 0.0254, LBF = 0.0044482, LB = 0.45359
const L = (he: string, en: string) => ({ he, en })

type V = { id: 'f110' | 'f100'; hpc: number; hpt: number; len: number; color: string }
const VAR: Record<string, V> = {
  f110: { id: 'f110', hpc: 9, hpt: 1, len: 182.3 * IN, color: '#6b7684' },
  f100: { id: 'f100', hpc: 10, hpt: 2, len: 191 * IN, color: '#6b7684' },
}
const useVar = () => VAR[useLab((s) => s.variant) || 'f110'] ?? VAR.f110

/* throttle model: 0..80 dry range (idle to military), 80..100 afterburner */
const thr = () => useLab.getState().params.throttle ?? 70
const noAB = () => useLab.getState().whatIf === 'noab'
const stuck = () => useLab.getState().whatIf === 'nozzlestuck'
const dryFrac = () => Math.min(thr(), 80) / 80
const abLevel = () => (noAB() ? 0 : Math.max(0, (thr() - 80) / 20))
const n1 = () => 0.55 + 0.45 * dryFrac()

const STEPS: LabStep[] = [
  { id: 'intake', at: 0, name: L('יניקה', 'Intake'), focus: ['intake', 'fan'],
    basic: L('האוויר נכנס דרך פתח היניקה שמתחת לגוף המטוס ומתכוונן בתעלה קצרה אל המנוע.', 'Air enters through the inlet under the fuselage and flows down a short duct to the engine.'),
    eng: L('יניקה בגיאומטריה קבועה (ללא קונוס נע) מאטה את האוויר תת-קולית לפני המדחס. מהירות האוויר לפני המניפה חייבת להיות נמוכה מ-Mach 1 גם בטיסה על-קולית, והזרימה צריכה להיות אחידה כדי למנוע עצירת מדחס.', 'A fixed-geometry inlet (no moving ramp) decelerates the air to subsonic speed before the fan. The fan face must see subsonic, uniform flow even in supersonic flight, or the compressor can stall.') },
  { id: 'fan', at: 0.08, name: L('מניפה', 'Fan'), focus: ['fan', 'bypassDuct', 'lpShaft'],
    basic: L('3 שורות להבים דוחסות את האוויר ראשונה. חלק קטן ממנו עוקף את הליבה, והשאר נכנס פנימה.', 'Three rows of blades compress the air first. A small part bypasses the core; the rest goes in.'),
    eng: L('המניפה בת 3 שלבים. יחס עקיפה נמוך (0.76 ב-F110-GE-129): מנוע "טורבו-מניפה דליל" שמתנהג קרוב לטורבו-סילון, כי במטוס קרב רוצים מהירות פליטה גבוהה ולא יעילות הנעה של מטוס נוסעים.', 'A 3-stage fan. Low bypass ratio (0.76 on the F110-GE-129): a lean turbofan that behaves close to a turbojet, since a fighter wants high exhaust speed rather than airliner propulsive efficiency.') },
  { id: 'compress', at: 0.17, name: L('דחיסה', 'Compression'), focus: ['hpc', 'hpSpool'],
    basic: L('מדחס של 9 שלבים (10 ב-F100) מכווץ את האוויר עוד ועוד, והוא מתחמם.', 'A 9-stage compressor (10 on the F100) squeezes the air further and it heats up.'),
    eng: L('יחס לחץ כולל 30.7:1 ב-F110-GE-129. ככל ש-OPR גבוה, יעילות תרמית עולה, אבל מרווח העצירה (stall margin) קטן יותר. לכן יש להבי סטטור משתנים שמכווננים את הזרימה לפי הסיבובים.', 'Overall pressure ratio is 30.7:1 on the F110-GE-129. Higher OPR raises thermal efficiency but shrinks stall margin, so variable stator vanes retune the flow with spool speed.') },
  { id: 'burn', at: 0.27, name: L('שריפה', 'Combustion'), focus: ['combustor'],
    basic: L('דלק מרוסס לאוויר הלחוץ ונשרף. הגזים נעשים חמים מאוד ומתפשטים בכוח.', 'Fuel is sprayed into the compressed air and burned; the gas gets very hot and expands forcefully.'),
    eng: L('מחזור ברייטון: חום מתווסף בלחץ כמעט קבוע. תא השריפה הטבעתי שורף רק חלק מהאוויר, והשאר מקרר את הקירות ומדלל את הגזים לפני הטורבינה.', 'Brayton cycle: heat is added at near-constant pressure. The annular combustor burns only part of the air; the rest cools the liners and dilutes the gas before the turbine.') },
  { id: 'turbines', at: 0.37, name: L('טורבינות', 'Turbines'), focus: ['hpt', 'lpt', 'hpSpool', 'lpShaft'],
    basic: L('הגזים מסובבים טורבינה קטנה שמניעה את המדחס, ואחריה טורבינה שנייה שמניעה את המניפה. את השאר משאירים לדחף.', 'The gas spins a small turbine driving the compressor, then a second turbine driving the fan. What is left becomes thrust.'),
    eng: L('F110: טורבינת לחץ גבוה אחת וטורבינת לחץ נמוך בת 2 שלבים; F100: 2 ו-2. שני צירים קואקסיאליים (N2 סביב N1) מסתובבים במהירויות שונות. הטורבינה מוציאה בדיוק את ההספק שהמדחס והמניפה צורכים.', 'F110: one HP turbine and a 2-stage LP turbine; F100: 2 and 2. Two coaxial shafts (N2 around N1) spin at different speeds. Each turbine extracts exactly the power its compressor or fan absorbs.') },
  { id: 'afterburner', at: 0.47, name: L('מבער לאחור', 'Afterburner'), focus: ['afterburner', 'nozzle'],
    basic: L('במצב מבער לאחור מרססים דלק נוסף לתוך הגזים החמים שעדיין מכילים חמצן, והוא נשרף שוב. זה מוסיף הרבה דחף, אבל צורך כמות דלק עצומה.', 'In afterburner extra fuel is sprayed into the hot gas, which still contains oxygen, and burns again. It adds a lot of thrust but uses huge amounts of fuel.'),
    eng: L('הדלק מוזרק במוטות ריסוס, והלהבה מתייצבת מאחורי "מחזיקי להבה" (V-gutters), גופים שיוצרים אזור מהירות נמוכה. בלי לשנות את הטורבינה, תוספת הדחף במנועי קרב מודרניים היא כ-40–70%. ב-F110-GE-129, 17,155 lbf יבש מול 29,500 lbf עם מבער (כ-72%).', 'Fuel goes through spray bars and the flame is anchored behind V-gutter flameholders that create a low-velocity zone. Modern fighter engines gain roughly 40–70% thrust. F110-GE-129: 17,155 lbf dry vs 29,500 lbf with afterburner (about +72%).') },
  { id: 'nozzle', at: 0.58, name: L('נחיר משתנה', 'Variable nozzle'), focus: ['nozzle', 'afterburner'],
    basic: L('בסוף המנוע יש נחיר שמתרחב ומצטמצם. כשהמבער פועל הוא נפתח, כדי שהגזים הנוספים ימצאו מקום לצאת.', 'A nozzle at the back widens and narrows. With afterburner on it opens so the extra gas has room to leave.'),
    eng: L('נחיר מתכנס-מתפשט (convergent/divergent). כשהמבער פועל, הטמפרטורה גבוהה בהרבה, ולכן שטח הגרון צריך לגדול כדי לשמור על לחץ לפני הטורבינה ועל נקודת העבודה של המדחס. נחיר שנתקע סגור בזמן מבער יגרום לעליית לחץ אחורה ולעצירת מדחס.', 'A convergent/divergent nozzle. With afterburner the temperature is far higher, so throat area must grow to hold turbine back-pressure and the compressor operating point. A nozzle stuck closed in afterburner raises back-pressure and can stall the compressor.') },
  { id: 'pitch', at: 0.68, name: L('בקרת גובה: מייצבים', 'Pitch: stabilators'), focus: ['stabilators', 'fcc'],
    basic: L('הזנב האופקי כולו נוטה למעלה ולמטה ומרים או מוריד את האף. המחשב מזיז אותו כל הזמן כדי לשמור את המטוס יציב.', 'The whole horizontal tail tilts up and down, raising or lowering the nose. A computer adjusts it constantly to keep the aircraft stable.'),
    eng: L('ה-F-16 תוכנן עם יציבות סטטית מרחבית רפויה (RSS): מרכז הכובד קרוב לפוקוס האווירודינמי או אפילו מאחוריו, כך שהמטוס לא רוצה להחזיר את עצמו לעמדה. זה מגדיל יכולת תמרון ומקטין גרר איזון, אבל דורש בקרת fly-by-wire פעילה.', 'The F-16 was designed with relaxed static stability (RSS): the CG sits near or behind the aerodynamic neutral point, so the aircraft will not return itself to trim. This boosts manoeuvrability and trims drag, but needs active fly-by-wire control.') },
  { id: 'roll', at: 0.78, name: L('גלגול: פלפרונים', 'Roll: flaperons'), focus: ['flaperons', 'stabilators', 'wing'],
    basic: L('בכל כנף יש משטח אחורי שמשמש גם כמאזנת וגם כמדף. בגלגול הם זזים בכיוונים הפוכים והמטוס מתהפך על צדו.', 'Each wing has a rear surface that works as both aileron and flap. In a roll they move opposite ways and the aircraft rolls onto its side.'),
    eng: L('הפלפרון משלב מאזנה ומדף. בגלגול הוא פועל עם הטיית הזנב האופקי הדיפרנציאלית. המחשב מחלק את הפקודה בין המשטחים.', 'A flaperon combines aileron and flap. Roll control is supported by differential tail deflection; the computer splits the command between surfaces.') },
  { id: 'yaw', at: 0.88, name: L('סבסוב: הגה כיוון', 'Yaw: rudder'), focus: ['fin', 'rudder'],
    basic: L('הגה הכיוון על הסנפיר האנכי מזיז את האף ימינה או שמאלה, ומתאם את הפנייה.', 'The rudder on the vertical fin swings the nose left or right and coordinates the turn.'),
    eng: L('בטיסה במהירות גבוהה ובזווית התקפה גבוהה, מחשב הבקרה משתמש בהגה כיוון כדי לבטל החלקה צידית (sideslip) ולשמור על שליטה.', 'At speed and high angle of attack the flight control computer uses the rudder to cancel sideslip and keep control.') },
]

/* ---------------- engine ---------------- */
function Engine() {
  const v = useVar()
  const R = 0.59, Ln = v.len
  const x0 = Ln / 2, x1 = -Ln / 2
  const fan = useRef<THREE.Group>(null), lp = useRef<THREE.Group>(null), hp = useRef<THREE.Group>(null)
  const flaps = useRef<THREE.Group[]>([])
  const flame = useRef<THREE.Mesh>(null), flame2 = useRef<THREE.Mesh>(null)
  const m = useMemo(() => ({
    casing: (() => { const x = mat.paint('#d4d9e0'); x.side = THREE.DoubleSide; return x })(),
    core: (() => { const x = mat.metal('#8c96a3'); x.side = THREE.DoubleSide; return x })(),
    ab: (() => { const x = mat.metal('#6f625a', 0.45, 0.4); x.side = THREE.DoubleSide; return x })(),
    fan: mat.metal('#5b6b80', 0.3, 0.5), hpc: mat.metal('#c7cdd6'), hpt: mat.metal('#a46a3c'), lpt: mat.metal('#8a7a68'),
    comb: mat.hot(), lpShaft: mat.paint('#3aa0ff'), hpShaft: mat.paint('#ff8a3a'), fuel: mat.paint('#facc15'),
    flap: mat.metal('#9b9188', 0.4, 0.5), gutter: mat.metal('#4b4b52', 0.5, 0.5), spray: mat.paint('#facc15'),
    flame: new THREE.MeshBasicMaterial({ color: '#ffb347', transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }),
    flame2: new THREE.MeshBasicMaterial({ color: '#fff3c4', transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false }),
  }), [])
  const xFan = [x0 - 0.15, x0 - 0.3, x0 - 0.45]
  const xHpc = Array.from({ length: v.hpc }, (_, i) => x0 - 0.78 - i * 0.075)
  const xComb = xHpc[xHpc.length - 1] - 0.22
  const xHpt = Array.from({ length: v.hpt }, (_, i) => xComb - 0.22 - i * 0.1)
  const xLpt = [xHpt[xHpt.length - 1] - 0.18, xHpt[xHpt.length - 1] - 0.34]
  const xAb0 = xLpt[1] - 0.2, xAb1 = x1 + 0.45
  const rNozzleClosed = R * 0.5, rNozzleOpen = R * 0.72

  const geo = useMemo(() => ({
    casing: lathe([[R * 1.0, x0], [R * 1.0, xAb0], [R * 0.98, xAb1]], 64, Math.PI * 0.25, Math.PI * 1.3),
    inner: lathe([[R * 0.46, x0 - 0.55], [R * 0.5, x0 - 1.2], [R * 0.48, xComb + 0.3], [R * 0.42, xLpt[1] - 0.1]], 48, Math.PI * 0.25, Math.PI * 1.3),
    abLiner: lathe([[R * 0.9, xAb0], [R * 0.9, xAb1]], 48, Math.PI * 0.25, Math.PI * 1.3),
    spinner: lathe([[0.001, x0 + 0.25], [R * 0.16, x0 + 0.12], [R * 0.24, x0 - 0.02]], 32),
    comb: new THREE.TorusGeometry(R * 0.3, R * 0.075, 12, 40, Math.PI * 1.7),
    cone: new THREE.ConeGeometry(1, 1, 24, 1, true),
  }), [R, x0, xAb0, xAb1, xComb, xLpt])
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
  const NF = 14
  useFrame((_, dt) => {
    const s = useLab.getState()
    const k = (s.playing ? s.speed : 0) * dt
    const w1 = 6 * n1() * k, w2 = 14 * (0.55 + 0.45 * dryFrac()) * k
    if (fan.current) fan.current.rotation.x += w1
    if (lp.current) lp.current.rotation.x += w1
    if (hp.current) hp.current.rotation.x += w2
    m.comb.emissiveIntensity = 0.4 + 1.4 * dryFrac()
    // nozzle throat: opens with afterburner, stuck closed in the what-if
    const target = stuck() ? rNozzleClosed : THREE.MathUtils.lerp(rNozzleClosed * 1.05, rNozzleOpen, abLevel())
    flaps.current.forEach((g) => g && (g.position.y = THREE.MathUtils.lerp(g.position.y, target, 0.1)))
    const a = stuck() ? 0.15 : abLevel()
    const flick = 0.85 + 0.15 * Math.sin(performance.now() / 45)
    for (const [mesh, sc, len] of [[flame.current, 0.55, 3.0], [flame2.current, 0.32, 1.6]] as const) {
      if (!mesh) continue
      mesh.visible = a > 0.02
      mesh.scale.set(R * sc * (0.7 + 0.5 * a), len * a * flick, R * sc * (0.7 + 0.5 * a))
      mesh.position.x = x1 - (len * a * flick) / 2 + 0.25
    }
  })
  return (
    <group position={[0, R * 1.25 + 0.2, 0]}>
      <LPart id="casing" explode={[0, 0, -1.2]}><mesh geometry={geo.casing} material={m.casing} /></LPart>
      <LPart id="bypassDuct" explode={[0, 0, -0.6]}><mesh geometry={geo.inner} material={m.core} /></LPart>
      <group ref={fan}>
        <LPart id="fan" explode={[0.9, 0, 0]}>
          <mesh geometry={geo.spinner} material={m.fan} />
          {xFan.map((x, i) => <group key={x}>{disc(R * 0.2, R * (0.97 - i * 0.04), 26 - i * 2, m.fan, x, 0.03, 0.9)}</group>)}
        </LPart>
      </group>
      <group ref={lp}>
        <LPart id="lpt" explode={[-0.7, 0.7, 0]}>{xLpt.map((x, i) => <group key={x}>{disc(R * 0.3, R * (0.46 + i * 0.03), 34, m.lpt, x, 0.025, 0.6)}</group>)}</LPart>
        <LPart id="lpShaft" explode={[0, -0.8, 0]}><mesh position={[(xFan[0] + xLpt[1]) / 2, 0, 0]} rotation={[0, 0, Math.PI / 2]} material={m.lpShaft}><cylinderGeometry args={[R * 0.045, R * 0.045, xFan[0] - xLpt[1], 12]} /></mesh></LPart>
      </group>
      <group ref={hp}>
        <LPart id="hpc" explode={[0, 1.0, 0]}>{xHpc.map((x, i) => <group key={x}>{disc(R * 0.2, R * (0.4 - i * (v.id === 'f110' ? 0.017 : 0.015)), 38, m.hpc, x, 0.016)}</group>)}</LPart>
        <LPart id="hpt" explode={[0, 1.0, 0]}>{xHpt.map((x) => <group key={x}>{disc(R * 0.2, R * 0.35, 42, m.hpt, x, 0.025, 0.7)}</group>)}</LPart>
        <LPart id="hpSpool" explode={[0, -0.5, 0]}><mesh position={[(xHpc[0] + xHpt[xHpt.length - 1]) / 2, 0, 0]} rotation={[0, 0, Math.PI / 2]} material={m.hpShaft}><cylinderGeometry args={[R * 0.09, R * 0.09, xHpc[0] - xHpt[xHpt.length - 1], 16, 1, true]} /></mesh></LPart>
      </group>
      <LPart id="combustor" explode={[0, 1.3, 0]}><mesh geometry={geo.comb} position={[xComb, 0, 0]} rotation={[0, Math.PI / 2, Math.PI * 0.15]} material={m.comb} /></LPart>
      <LPart id="afterburner" explode={[-0.5, 1.2, 0]}>
        <mesh geometry={geo.abLiner} material={m.ab} />
        {[0, 1, 2].map((i) => (
          <mesh key={`sp${i}`} position={[xAb0 - 0.1 - i * 0.18, 0, 0]} rotation={[0, Math.PI / 2, 0]} material={m.spray}><torusGeometry args={[R * (0.28 + i * 0.2), 0.012, 8, 40]} /></mesh>
        ))}
        {[0, 1].map((i) => (
          <mesh key={`fh${i}`} position={[xAb0 - 0.9 - i * 0.05, 0, 0]} rotation={[0, Math.PI / 2, 0]} material={m.gutter}><torusGeometry args={[R * (0.35 + i * 0.28), 0.03, 6, 40]} /></mesh>
        ))}
      </LPart>
      <LPart id="nozzle" explode={[-1.0, 0, 0]}>
        <group position={[x1 + 0.25, 0, 0]}>
          {Array.from({ length: NF }, (_, k) => (
            <group key={k} rotation={[(k / NF) * Math.PI * 2, 0, 0]}>
              <group ref={(el) => { if (el) flaps.current[k] = el }} position={[0, rNozzleClosed, 0]}>
                <mesh rotation={[0, 0, 0.12]} material={m.flap}><boxGeometry args={[0.45, 0.02, 0.17]} /></mesh>
              </group>
            </group>
          ))}
        </group>
      </LPart>
      <mesh ref={flame} geometry={geo.cone} material={m.flame} rotation={[0, 0, Math.PI / 2]} userData={{ noHL: true }} />
      <mesh ref={flame2} geometry={geo.cone} material={m.flame2} rotation={[0, 0, Math.PI / 2]} userData={{ noHL: true }} />
      <EngineFlows R={R} x0={x0} x1={x1} xComb={xComb} xAb0={xAb0} />
    </group>
  )
}

function EngineFlows({ R, x0, x1, xComb, xAb0 }: { R: number; x0: number; x1: number; xComb: number; xAb0: number }) {
  const z = R * 0.2
  const intake: [number, number, number][] = [[x0 + 1.4, R * 0.4, z], [x0 + 0.2, R * 0.4, z], [x0 - 0.6, R * 0.38, z], [xComb + 0.2, R * 0.3, z]]
  const bypass: [number, number, number][] = [[x0 + 1.4, R * 0.75, z], [x0 - 0.5, R * 0.72, z], [xAb0, R * 0.7, z], [x1 + 0.3, R * 0.6, z], [x1 - 1.2, R * 0.5, z]]
  const hot: [number, number, number][] = [[xComb, R * 0.28, z], [xComb - 0.5, R * 0.3, z], [xAb0, R * 0.35, z], [x1 + 0.3, R * 0.4, z], [x1 - 1.6, R * 0.3, z]]
  const abFuel: [number, number, number][] = [[xAb0 + 0.2, R * 0.95, z], [xAb0 - 0.1, R * 0.7, z], [xAb0 - 0.4, R * 0.45, z]]
  const fuel: [number, number, number][] = [[xComb + 0.3, R * 0.9, z], [xComb + 0.1, R * 0.5, z], [xComb + 0.04, R * 0.3, z]]
  return (
    <>
      <FlowLine points={intake} color="#93c5fd" count={26} size={0.024} rate={() => n1()} />
      <FlowLine points={bypass} color="#60a5fa" count={18} size={0.022} rate={() => n1()} />
      <FlowLine points={hot} color="#fb923c" count={30} size={0.026} rate={() => 0.3 + dryFrac()} speed={1.8} />
      <FlowLine points={fuel} color="#fde047" count={10} size={0.018} rate={() => dryFrac()} />
      <FlowLine points={abFuel} color="#fde047" count={14} size={0.02} rate={() => (stuck() ? 0.5 : abLevel())} />
    </>
  )
}

function F16Hud() {
  const variant = useLab((st) => st.variant) || 'f110'
  const [, tick] = useState(0)
  useEffect(() => { const id = setInterval(() => tick((x) => x + 1), 250); return () => clearInterval(id) }, [])
  const en = document.documentElement.lang === 'en'
  const dry = variant === 'f110' ? 17155 : 17800
  const wet = variant === 'f110' ? 29500 : 29160
  const d = dryFrac(), a = abLevel()
  const lbf = stuck() && thr() > 80 ? dry * 0.9 : (0.04 + 0.96 * d * d) * dry + a * (wet - dry)
  const n = (n1() * 100).toFixed(0)
  return (
    <div dir="ltr" className="inline-flex flex-wrap gap-3 rounded-lg border border-ink-700 bg-ink-900/85 px-2.5 py-1.5 font-mono text-[11px] text-sky-200">
      <span>N1 {n}%</span>
      <span>{en ? 'thrust' : 'דחף'} ≈ {(lbf * LBF).toFixed(0)} kN <span className="text-amber-300/80">({en ? 'est.' : 'משוער'})</span></span>
      <span className={a > 0 || (stuck() && thr() > 80) ? 'text-orange-300' : 'text-slate-400'}>{stuck() && thr() > 80 ? (en ? 'AB / nozzle closed: back-pressure ↑' : 'מבער / נחיר סגור: לחץ אחורי ↑') : a > 0 ? 'AB ' + (a * 100).toFixed(0) + '%' : 'DRY'}</span>
    </div>
  )
}

/* ---------------- aircraft ---------------- */
function Aircraft() {
  const S = 0.2
  const half = 4.5
  const m = useMemo(() => ({
    body: mat.paint('#b4bcc8'), wing: mat.paint('#a4adba'), surf: mat.paint('#f59e0b'), dark: mat.dark(),
    glass: mat.glass('#8fc2ee', 0.55), intake: mat.dark(), fcc: mat.paint('#22c55e'),
  }), [])
  const flapRef = useRef<THREE.Group[]>([]), stabRef = useRef<THREE.Group[]>([]), rudRef = useRef<THREE.Group>(null), whole = useRef<THREE.Group>(null), fccRef = useRef<THREE.Mesh>(null)
  const tStart = useRef(0)
  useFrame(() => {
    const s = useLab.getState()
    const id = STEPS[stepIndex(STEPS, s.t)].id
    const fbwFail = s.whatIf === 'fbwfail'
    const lerp = THREE.MathUtils.lerp
    const pitch = id === 'pitch' ? 0.35 * Math.sin(performance.now() / 500) : 0
    const roll = id === 'roll' ? 0.35 : 0
    flapRef.current.forEach((g, i) => g && (g.rotation.z = lerp(g.rotation.z, i === 0 ? roll : -roll, 0.1)))
    stabRef.current.forEach((g, i) => g && (g.rotation.z = lerp(g.rotation.z, pitch + (i === 0 ? roll * 0.6 : -roll * 0.6), 0.1)))
    if (rudRef.current) rudRef.current.rotation.y = lerp(rudRef.current.rotation.y, id === 'yaw' ? 0.35 * Math.sin(performance.now() / 600) : 0, 0.1)
    if (whole.current) {
      if (fbwFail) {
        if (!tStart.current) tStart.current = performance.now()
        const tau = ((performance.now() - tStart.current) / 1000) % 5
        whole.current.rotation.z = Math.min(1.1, 0.04 * Math.exp(0.9 * tau))
      } else {
        tStart.current = 0
        whole.current.rotation.z = lerp(whole.current.rotation.z, id === 'pitch' ? pitch * 0.25 : 0, 0.05)
      }
      whole.current.rotation.x = lerp(whole.current.rotation.x, id === 'roll' ? 0.5 : 0, 0.05)
      whole.current.rotation.y = lerp(whole.current.rotation.y, id === 'yaw' ? 0.12 : 0, 0.05)
    }
    if (fccRef.current) (fccRef.current.material as THREE.MeshStandardMaterial).color.set(fbwFail ? '#ef4444' : '#22c55e')
  })
  // wing planform: 40° leading-edge sweep
  const wingGeo = (side: 1 | -1) => {
    const sh = new THREE.Shape()
    const sw = Math.tan((40 * Math.PI) / 180)
    sh.moveTo(2.2, 0); sh.lineTo(-2.9, 0); sh.lineTo(-2.7, side * half); sh.lineTo(2.2 - half * sw, side * half); sh.closePath()
    const g = new THREE.ExtrudeGeometry(sh, { depth: 0.16, bevelEnabled: false }); g.rotateX(Math.PI / 2); return g
  }
  const wings = useMemo(() => [wingGeo(1), wingGeo(-1)], []) // eslint-disable-line react-hooks/exhaustive-deps
  const fuse = useMemo(() => lathe([[0.001, 7.5], [0.2, 6.8], [0.5, 5.4], [0.64, 3.6], [0.66, 0], [0.62, -3.5], [0.5, -6], [0.42, -7.5]], 40), [])
  const tailGeo = (side: 1 | -1) => {
    const sh = new THREE.Shape()
    sh.moveTo(1.0, 0); sh.lineTo(-1.1, 0); sh.lineTo(-0.9, side * 2.6); sh.lineTo(0.3, side * 2.6); sh.closePath()
    const g = new THREE.ExtrudeGeometry(sh, { depth: 0.1, bevelEnabled: false }); g.rotateX(Math.PI / 2); return g
  }
  const tails = useMemo(() => [tailGeo(1), tailGeo(-1)], []) // eslint-disable-line react-hooks/exhaustive-deps
  const yw = -0.15
  return (
    <group position={[1.2, 3.3, -4.2]} scale={S}>
      <group ref={whole}>
        <LPart id="fuselage" explode={[0, 6, 0]}>
          <mesh geometry={fuse} material={m.body} />
          <mesh position={[3.4, 0.62, 0]} scale={[2.2, 0.55, 0.5]} material={m.glass}><sphereGeometry args={[1, 24, 16]} /></mesh>
        </LPart>
        <LPart id="intake" explode={[3, -4, 0]}>
          <mesh position={[3.6, -0.95, 0]} rotation={[0, 0, Math.PI / 2]} material={m.intake}><cylinderGeometry args={[0.55, 0.55, 2.6, 20]} /></mesh>
          <mesh position={[3.6, -0.5, 0]} material={m.body}><boxGeometry args={[2.6, 0.5, 0.9]} /></mesh>
        </LPart>
        <LPart id="fcc" explode={[0, 8, 0]}>
          <mesh ref={fccRef} position={[1.4, 0.25, 0]} material={m.fcc}><boxGeometry args={[0.8, 0.35, 0.5]} /></mesh>
        </LPart>
        <LPart id="wing" explode={[0, 5, 0]}>
          {wings.map((g, i) => <mesh key={i} geometry={g} position={[0, yw + 0.08, 0]} material={m.wing} />)}
        </LPart>
        <LPart id="flaperons" explode={[-3, 6, 0]}>
          {[1, -1].map((s, i) => (
            <group key={s} position={[-2.85, yw, s * (half * 0.55)]}>
              <group ref={(el) => { if (el) flapRef.current[i] = el }}><mesh position={[-0.4, 0, 0]} material={m.surf}><boxGeometry args={[0.8, 0.08, half * 0.7]} /></mesh></group>
            </group>
          ))}
        </LPart>
        <LPart id="stabilators" explode={[-6, 3, 0]}>
          {[1, -1].map((s, i) => (
            <group key={s} position={[-6.2, 0, s * 0.45]}>
              <group ref={(el) => { if (el) stabRef.current[i] = el }}>
                <mesh geometry={tails[i]} material={m.surf} />
              </group>
            </group>
          ))}
        </LPart>
        <LPart id="fin" explode={[-6, 7, 0]}>
          <mesh position={[-4.2, 1.9, 0]} rotation={[0, 0, 0.35]} material={m.wing}><boxGeometry args={[2.6, 3.4, 0.14]} /></mesh>
        </LPart>
        <group ref={rudRef} position={[-5.9, 2.1, 0]}>
          <LPart id="rudder" explode={[-2, 7, 0]}><mesh position={[-0.35, 0.05, 0]} rotation={[0, 0, 0.35]} material={m.surf}><boxGeometry args={[0.8, 2.6, 0.12]} /></mesh></LPart>
        </group>
        <mesh position={[-7.4, 0, 0]} rotation={[0, 0, Math.PI / 2]} material={m.dark}><cylinderGeometry args={[0.38, 0.32, 0.6, 20]} /></mesh>
      </group>
      <Html position={[0, 5, 0]} center><div className="whitespace-nowrap rounded bg-ink-900/80 px-1.5 py-0.5 text-[10.5px] text-slate-400">{document.documentElement.lang === 'en' ? 'airframe (scaled, schematic)' : 'גוף המטוס (מוקטן, סכמטי)'}</div></Html>
    </group>
  )
}

function F16Scene() {
  return (
    <>
      <Engine />
      <Aircraft />
    </>
  )
}

const f110rows = [
  { label: L('מחלקת דחף', 'Thrust class'), f: pub('29,000 lb', GE) },
  { label: L('דחף ב-kN', 'Thrust in kN'), f: der((29000 * LBF).toFixed(0), L('1 lbf = 4.448 N', '1 lbf = 4.448 N'), GE), unit: 'kN' },
  { label: L('דחף יבש (Intermediate)', 'Dry (intermediate) thrust'), f: pub('17,155 lbf', W110, L('מקור משני (ויקיפדיה). לא הוגדר בגיליון GE', 'Secondary source (Wikipedia); not on the GE sheet')) },
  { label: L('דחף עם מבער', 'Afterburner thrust'), f: pub('29,500 lbf', W110, L('מקור משני. GE מציינת מחלקת 29,000', 'Secondary source; GE lists the 29,000 class')) },
  { label: L('תוספת המבער', 'Afterburner gain'), f: der('+72%', L('29,500 / 17,155 − 1', '29,500 / 17,155 − 1'), W110) },
  { label: L('אורך', 'Length'), f: pub('182.3 in (4.63 m)', GE) },
  { label: L('קוטר מרבי', 'Max diameter'), f: pub('46.5 in (1.18 m)', GE) },
  { label: L('ספיקת אוויר', 'Airflow'), f: pub('270 lb/s', GE) },
  { label: L('ספיקה בק"ג/ש׳', 'Airflow in kg/s'), f: der((270 * LB).toFixed(1), L('270 lb/s × 0.4536', '270 lb/s × 0.4536'), GE), unit: 'kg/s' },
  { label: L('יחס עקיפה', 'Bypass ratio'), f: pub('0.76:1', GE) },
  { label: L('יחס לחץ כולל', 'Overall pressure ratio'), f: pub('30.7:1', MTU) },
  { label: L('משקל יבש', 'Dry weight'), f: pub('3,980 lb', MTU) },
  { label: L('שלבים: מניפה / מדחס / ט.ל.ג. / ט.ל.נ.', 'Stages: fan / HPC / HPT / LPT'), f: pub('3 / 9 / 1 / 2', W110, L('לפי תיאור F110-GE-100/400; אותה ארכיטקטורה במשפחה', 'As described for the F110-GE-100/400; same family architecture')) },
  { label: L('נחיר', 'Nozzle'), f: pub('convergent / divergent', MTU) },
]
const f100rows = [
  { label: L('דחף מרבי (עם מבער)', 'Max thrust (augmented)'), f: pub('29,100 lb', PWF) },
  { label: L('דחף ללא מבער', 'Intermediate (non-augmented)'), f: pub('17,800 lb', PWF) },
  { label: L('אורך', 'Length'), f: pub('191 in (4.85 m)', PUR) },
  { label: L('קוטר מרבי', 'Max diameter'), f: pub('46.5 in (1.18 m)', PUR) },
  { label: L('קוטר כניסה', 'Inlet diameter'), f: pub('34.8 in', PUR) },
  { label: L('יחס עקיפה', 'Bypass ratio'), f: pub('0.35:1', PUR) },
  { label: L('יחס לחץ', 'Pressure ratio'), f: pub('32:1', PUR) },
  { label: L('משקל (מפרט מרבי)', 'Weight (spec maximum)'), f: pub('3,740 lb', PWF) },
  { label: L('שלבים: מניפה / מדחס / ט.ל.ג. / ט.ל.נ.', 'Stages: fan / HPC / HPT / LPT'), f: pub('3 / 10 / 2 / 2', SMI, L('לפי תיאור F100-PW-100; אותה ארכיטקטורה במשפחה', 'As described for the F100-PW-100; same family architecture')) },
]
const airframe = {
  title: L('מטוס', 'Aircraft'), rows: [
    { label: L('מוטת כנפיים', 'Wingspan'), f: pub('32 ft 8 in (9.8 m)', USAF, L('עם טילי קצה. ללא: כ-9.45 מ׳', 'With wingtip missile rails; about 9.45 m without')) },
    { label: L('אורך', 'Length'), f: der('15.06 m', L('49 ft 5 in = 15.06 m. גיליון USAF כותב 14.8 מ׳, וזו אי-התאמה בהמרה', '49 ft 5 in = 15.06 m. The USAF sheet prints 14.8 m, a conversion mismatch'), USAF), unit: '' },
    { label: L('גובה', 'Height'), f: pub('16 ft (4.8 m)', USAF) },
    { label: L('משקל ריק (בלי דלק)', 'Weight without fuel'), f: pub('19,700 lb (8,936 kg)', USAF) },
    { label: L('משקל המראה מרבי', 'Max take-off weight'), f: pub('37,500 lb (16,875 kg)', USAF) },
    { label: L('מהירות', 'Speed'), f: pub('Mach 2 at altitude', USAF) },
    { label: L('תקרת טיסה', 'Ceiling'), f: pub('above 50,000 ft', USAF) },
    { label: L('טווח העברה', 'Ferry range'), f: pub('1,740 nmi', USAF) },
    { label: L('סחיפת קצה קדמי של הכנף', 'Wing leading-edge sweep'), f: est('40°', L('מהספרות הפתוחה, לא ממקור ראשוני. משמש לגיאומטריה בלבד', 'From open literature, not a primary source; used for geometry only')) },
  ],
}

export const F16: MachineDef = {
  id: 'f16-fighter',
  category: 'air',
  icon: 'plane',
  name: L('מטוס קרב F-16', 'F-16 fighter'),
  tagline: L('F-16C ומנוע המבער לאחור שלו (F110 או F100), ובקרת fly-by-wire. בלי מערכות נשק', 'The F-16C and its afterburning engine (F110 or F100), plus fly-by-wire. No weapons systems'),
  systems: [
    { id: 'engine', name: L('מנוע', 'Engine'), color: '#60a5fa' },
    { id: 'hot', name: L('ליבה חמה ומבער', 'Hot section & afterburner'), color: '#fb923c' },
    { id: 'airframe', name: L('גוף המטוס', 'Airframe'), color: '#cbd5e1' },
    { id: 'controls', name: L('בקרה', 'Flight controls'), color: '#f59e0b' },
  ],
  parts: [
    { id: 'casing', system: 'engine', name: L('מעטפת המנוע', 'Engine casing'), basic: L('הצינור החיצוני שמחזיק את כל החלקים.', 'The outer tube holding everything together.') },
    { id: 'bypassDuct', system: 'engine', name: L('תעלת עקיפה', 'Bypass duct'), basic: L('טבעת צרה שבה חלק קטן מהאוויר עוקף את הליבה ומקרר אותה.', 'A narrow ring where a small share of air bypasses and cools the core.'), eng: L('יחס עקיפה 0.76 ב-F110. האוויר העוקף מתערבב עם הגזים החמים במבער.', 'Bypass ratio 0.76 on the F110. The bypass air mixes with hot gas in the afterburner.') },
    { id: 'fan', system: 'engine', name: L('מניפה (3 שלבים)', 'Fan (3 stages)'), basic: L('שלושה דיסקים של להבים שדוחסים את האוויר ראשונים.', 'Three bladed discs that compress the air first.'), eng: L('מניפה עם להבים משולבים בדיסק (blisk) ב-F110-GE-129 לפי GE.', 'A three-stage blisk fan on the F110-GE-129 according to GE.') },
    { id: 'hpc', system: 'engine', name: L('מדחס לחץ גבוה', 'High-pressure compressor'), basic: L('9 שלבים ב-F110 (10 ב-F100) שדוחסים את האוויר שוב.', '9 stages on the F110 (10 on the F100), compressing the air again.'), eng: L('יחס לחץ כולל 30.7:1 ב-F110-GE-129 וכ-32:1 ב-F100-PW-229.', 'Overall pressure ratio 30.7:1 on the F110-GE-129 and ~32:1 on the F100-PW-229.') },
    { id: 'combustor', system: 'hot', name: L('תא שריפה', 'Combustor'), basic: L('טבעת שבה הדלק נשרף ברציפות.', 'A ring where fuel burns continuously.') },
    { id: 'hpt', system: 'hot', name: L('טורבינת לחץ גבוה', 'High-pressure turbine'), basic: L('מקבלת את הגזים החמים ביותר ומסובבת את המדחס.', 'Takes the hottest gas and drives the compressor.'), eng: L('שלב אחד ב-F110 ושניים ב-F100.', 'One stage on the F110, two on the F100.') },
    { id: 'lpt', system: 'hot', name: L('טורבינת לחץ נמוך (2 שלבים)', 'Low-pressure turbine (2 stages)'), basic: L('מסובבת את המניפה דרך הציר הארוך.', 'Drives the fan through the long shaft.') },
    { id: 'lpShaft', system: 'engine', name: L('ציר לחץ נמוך (N1)', 'LP shaft (N1)'), basic: L('ציר כחול שמחבר את טורבינת הלחץ הנמוך למניפה.', 'Blue shaft joining the LP turbine to the fan.') },
    { id: 'hpSpool', system: 'engine', name: L('ציר לחץ גבוה (N2)', 'HP spool (N2)'), basic: L('צינור כתום שמחבר טורבינה גבוהה למדחס. מסתובב מהר מ-N1.', 'Orange tube from HP turbine to compressor; faster than N1.') },
    { id: 'afterburner', system: 'hot', name: L('מבער לאחור (Afterburner)', 'Afterburner'), basic: L('צינור ארוך מאחורי הטורבינה עם מוטות ריסוס ו"מחזיקי להבה".', 'A long duct behind the turbine with spray bars and flameholders.'), eng: L('מוטות ריסוס מוסיפים דלק לגזים. מחזיקי הלהבה יוצרים אזור מהירות נמוכה שמונע מהלהבה להישאף החוצה. ללא הפעלה, המבער רק מעביר את הגזים.', 'Spray bars add fuel to the gas; flameholders create a low-speed zone that keeps the flame from blowing out. Unlit, the duct just passes gas through.') },
    { id: 'nozzle', system: 'hot', name: L('נחיר מתכנס-מתפשט', 'Convergent/divergent nozzle'), basic: L('טבעת של לוחות מתכת שפותחים וסוגרים את הפתח האחורי.', 'A ring of metal petals that open and close the rear exit.'), eng: L('הגרון נפתח כשהמבער פועל.', 'The throat opens with afterburner.') },
    { id: 'fuselage', system: 'airframe', name: L('גוף וחופה', 'Fuselage & canopy'), basic: L('הגוף הצר וחופת הבועה, שנותנת לטייס ראות לכל הכיוונים.', 'The slim body and bubble canopy giving the pilot all-round view.') },
    { id: 'intake', system: 'airframe', name: L('פתח יניקה', 'Air intake'), basic: L('מתחת לגוף. מספק אוויר למנוע בלי חלקים נעים.', 'Under the fuselage; feeds the engine with no moving parts.'), eng: L('יניקה בגיאומטריה קבועה.', 'A fixed-geometry inlet.') },
    { id: 'wing', system: 'airframe', name: L('כנף', 'Wing'), basic: L('כנף נסחפת לאחור בכ-40° שמחוברת לגוף בצורה חלקה.', 'A wing swept back ~40°, blended into the fuselage.') },
    { id: 'fin', system: 'airframe', name: L('סנפיר אנכי', 'Vertical fin'), basic: L('שומר שהמטוס לא יסטה ימינה ושמאלה.', 'Keeps the aircraft from yawing.') },
    { id: 'flaperons', system: 'controls', name: L('פלפרונים', 'Flaperons'), basic: L('מאזנה ומדף בו-זמנית, בקצה האחורי של הכנף.', 'Aileron and flap in one, on the wing trailing edge.') },
    { id: 'stabilators', system: 'controls', name: L('מייצבים (Stabilators)', 'Stabilators'), basic: L('זנב אופקי שנע כולו. שולט בגובה ומסייע בגלגול.', 'All-moving horizontal tail: controls pitch and helps roll.') },
    { id: 'rudder', system: 'controls', name: L('הגה כיוון', 'Rudder'), basic: L('מזיז את האף ימינה ושמאלה.', 'Swings the nose left and right.') },
    { id: 'fcc', system: 'controls', name: L('מחשב בקרת טיסה (סכמטי)', 'Flight control computer (schematic)'), basic: L('מחשב שמתרגם את פקודות הטייס לתנועות ההגאים, ומייצב את המטוס. המיקום המוצג כאן סכמטי.', 'A computer translating pilot commands into surface motion and stabilising the aircraft. Its position here is schematic.'), eng: L('מערכת fly-by-wire ארבע-ערוצית (quadruplex) ללא גיבוי מכני. מתוכננת להמשיך לפעול אחרי שתי תקלות אלקטרוניות דומות.', 'A quadruplex fly-by-wire system with no mechanical back-up, required to keep working after two like electronic failures.') },
  ],
  steps: STEPS,
  cycleSeconds: 44,
  whatIfs: [
    { id: 'noab', name: L('מבער לאחור לא נדלק', 'Afterburner fails to light'), focus: ['afterburner', 'nozzle'],
      basic: L('המנוע ממשיך לעבוד אבל בלי הדחף הנוסף. מושכים את המצערת עד הסוף, והדחף נשאר ברמה היבשה (כ-60% מהמרבי).', 'The engine keeps running but without the extra thrust. Even at full throttle thrust stays at the dry level (about 60% of max).'),
      eng: L('בלי הזרקת דלק במבער, דחף המנוע חוזר לערך ה-intermediate: 17,155 lbf ב-F110-GE-129 לעומת 29,500 עם מבער. זה משפיע במיוחד בהמראה, בתאוצה על-קולית ובמפגש בקרב.', 'Without afterburner fuel, thrust falls to intermediate: 17,155 lbf vs 29,500 on the F110-GE-129. It matters most on take-off, supersonic acceleration and manoeuvring.') },
    { id: 'nozzlestuck', name: L('נחיר תקוע סגור במבער', 'Nozzle stuck closed in afterburner'), focus: ['nozzle', 'afterburner', 'fan'],
      basic: L('המבער מדליק, אבל הפתח האחורי לא נפתח. הגזים הנוספים לא מוצאים מקום לצאת והלחץ עולה אחורה עד שהמנוע "נחנק".', 'The afterburner lights but the rear exit does not open. The extra gas has nowhere to go; pressure backs up until the engine "chokes".'),
      eng: L('שטח הגרון קובע את נקודת העבודה של הטורבינה והמדחס. נחיר סגור מדי בעת מבער מעלה את הלחץ מאחורי הטורבינה ומקטין את מרווח העצירה, ועלול לגרום לעצירת מדחס (stall). הבקר הדיגיטלי מתוכנן לתאם בין הדלק במבער לבין שטח הגרון.', 'Throat area sets the turbine and compressor operating point. A nozzle too closed in afterburner raises turbine back-pressure and eats stall margin, risking compressor stall. The digital control is built to schedule afterburner fuel against throat area.') },
    { id: 'fbwfail', name: L('כשל במחשב בקרת הטיסה', 'Flight control computer failure'), focus: ['fcc', 'stabilators'],
      basic: L('המטוס תוכנן להיות "לא יציב" בכוונה, ובלי מחשב שמתקן אותו כל הזמן, האף מתרומם יותר ויותר ללא שליטה.', 'The aircraft is deliberately designed to be unstable; with no computer correcting it many times a second, the nose pitches up more and more.'),
      eng: L('ביציבות סטטית רפויה סטייה קטנה גדלה אקספוננציאלית. לכן המערכת ארבע-ערוצית, ללא גיבוי מכני, ונדרשת לשרוד שתי תקלות דומות. בתצוגה האנימציה היא דוגמה להתבדרות, לא לדינמיקה אמיתית.', 'With relaxed static stability a small disturbance grows exponentially. That is why the system is quadruplex with no mechanical back-up, and must survive two like failures. The animation illustrates divergence, not real flight dynamics.') },
  ],
  variants: [
    { id: 'f110', name: L('F-16C עם F110-GE-129', 'F-16C with F110-GE-129'), real: true, specs: [airframe, { title: L('מנוע: GE F110-GE-129', 'Engine: GE F110-GE-129'), rows: f110rows }] },
    { id: 'f100', name: L('F-16C עם F100-PW-229', 'F-16C with F100-PW-229'), real: true, specs: [airframe, { title: L('מנוע: Pratt & Whitney F100-PW-229', 'Engine: Pratt & Whitney F100-PW-229'), rows: f100rows }] },
  ],
  sources: [
    { id: USAF, title: 'U.S. Air Force — F-16 Fighting Falcon fact sheet', url: 'https://www.af.mil/About-Us/Fact-Sheets/Display/Article/104505/', accessed: '2026-11-30' },
    { id: GE, title: 'GE Aerospace — F110 engine specifications', url: 'https://www.geaerospace.com/military/engines/f110', accessed: '2026-11-30' },
    { id: GEDS, title: 'GE — F110-GE-129 datasheet (29,000 lb class)', url: 'https://www.geaerospace.com/sites/default/files/datasheet-F110-GE-129.pdf', accessed: '2026-11-30' },
    { id: MTU, title: 'MTU Aero Engines — F110 technical data', url: 'https://www.mtu.de/engines/military-aircraft-engines/fighter-aircraft/f110/', accessed: '2026-11-30' },
    { id: W110, title: 'Wikipedia — General Electric F110 (secondary)', url: 'https://en.wikipedia.org/wiki/General_Electric_F110', accessed: '2026-11-30' },
    { id: PUR, title: 'Purdue AAE — The F100 family of fighter engines', url: 'https://engineering.purdue.edu/AAE/research/propulsion/Info/jets/tfans/f100', accessed: '2026-11-30' },
    { id: PWF, title: 'Pratt & Whitney F100-PW-229 characteristics (FIU)', url: 'https://web.eng.fiu.edu/allstar/P&WEngines03.html', accessed: '2026-11-30' },
    { id: SMI, title: 'Smithsonian NASM — Pratt & Whitney F100-PW-100', url: 'https://si.edu/object/pratt-whitney-f100-pw-100-turbofan-engine%3Anasm_A19900276000', accessed: '2026-11-30' },
    { id: NAS, title: 'NASA NTRS — Development of an active fly-by-wire flight control system (YF-16)', url: 'https://ntrs.nasa.gov/citations/19760024050', accessed: '2026-11-30' },
    { id: N84, title: 'NASA NTRS — Flight-critical fly-by-wire review (F-16: quad analog FBW, no mechanical back-up)', url: 'https://ntrs.nasa.gov/api/citations/19840014515/downloads/19840014515.pdf', accessed: '2026-11-30' },
    { id: SAE, title: 'SAE — F-16 Flight Control System Redundancy Concepts', url: 'https://saemobilus.sae.org/papers/f-16-flight-control-system-redundancy-concepts-sm_cont_1978-2711', accessed: '2026-11-30' },
    { id: GRC, title: 'NASA Glenn — Afterburners', url: 'https://www.grc.nasa.gov/WWW/K-12/BGP/aturba.html', accessed: '2026-11-30' },
    { id: SMA, title: 'Smithsonian Magazine — How things work: afterburners', url: 'https://www.smithsonianmag.com/flight-today/how-things-work-afterburners-18481403/', accessed: '2026-11-30' },
  ],
  params: [{ id: 'throttle', name: L('מצערת (מעל 80% = מבער)', 'Throttle (above 80% = afterburner)'), min: 0, max: 100, step: 1, value: 70, unit: '%' }],
  flows: [
    { id: 'intake', name: L('אוויר נכנס', 'Intake air'), color: '#93c5fd' },
    { id: 'bypass', name: L('אוויר עוקף', 'Bypass air'), color: '#60a5fa' },
    { id: 'hot', name: L('גזים חמים', 'Hot gas'), color: '#fb923c' },
    { id: 'fuel', name: L('דלק', 'Fuel'), color: '#fde047' },
  ],
  quiz: [
    { q: L('מה מוסיף המבער לאחור לדחף?', 'What does an afterburner add to thrust?'), options: [L('הוא שורף דלק נוסף בגזים החמים שעדיין מכילים חמצן', 'It burns extra fuel in hot gas that still contains oxygen'), L('הוא מסובב את המניפה מהר יותר', 'It spins the fan faster'), L('הוא מקרר את הטורבינה', 'It cools the turbine')], correct: 0, explain: L('הגזים אחרי הטורבינה עדיין מכילים הרבה חמצן. הזרקת דלק נוסף מעלה את הטמפרטורה ואת מהירות הפליטה, ועם נחיר פתוח יותר מתקבל דחף גדול בהרבה, בעלות דלק גבוהה.', 'Gas leaving the turbine still carries plenty of oxygen; extra fuel raises temperature and exhaust speed, and with a wider nozzle gives far more thrust at a large fuel cost.') },
    { q: L('למה הנחיר נפתח כשהמבער פועל?', 'Why does the nozzle open with the afterburner lit?'), options: [L('כדי להקטין את הרעש', 'To reduce noise'), L('כדי שהגזים החמים יותר ימצאו מקום לצאת בלי להעלות את הלחץ בטורבינה', 'So the hotter gas can leave without raising turbine back-pressure'), L('כדי לשאוב יותר אוויר מהיניקה', 'To draw more air from the inlet')], correct: 1, explain: L('הגז החם נפח גדול יותר. בלי גרון גדול יותר הלחץ מאחורי הטורבינה עולה והמנוע עלול לעצור את המדחס.', 'Hotter gas has more volume; without a larger throat back-pressure rises and the compressor can stall.') },
    { q: L('מה "יציבות סטטית רפויה" אומרת?', 'What does "relaxed static stability" mean?'), options: [L('המטוס יציב מאוד ולא צריך טייס', 'The aircraft is very stable and needs no pilot'), L('המטוס יציב פחות בכוונה כדי לתמרן טוב יותר, ומחשב מייצב אותו', 'It is deliberately less stable for agility, and a computer stabilises it'), L('המטוס תמיד מחזיר את האף למטה', 'The aircraft always pitches nose-down')], correct: 1, explain: L('ה-F-16 היה מהמטוסים הראשונים עם יציבות אורכית רפויה, ומערכת fly-by-wire פעילה סוגרת את הלולאה.', 'The F-16 was among the first with relaxed longitudinal stability; an active fly-by-wire system closes the loop.') },
    { q: L('יש ל-F-16 גיבוי מכני לבקרת הטיסה?', 'Does the F-16 have a mechanical back-up for flight control?'), options: [L('כן, כבלים ישירים', 'Yes, direct cables'), L('לא. המערכת ארבע-ערוצית ועמידה בשתי תקלות דומות', 'No: it is quadruplex and tolerates two like failures')], correct: 1, explain: L('לפי NASA ו-SAE, הבקרה היא fly-by-wire ארבע-ערוצית ללא גיבוי מכני.', 'Per NASA and SAE, the control is quad fly-by-wire with no mechanical back-up.') },
    { q: L('מה ההבדל העיקרי בין ה-F110 ל-F100 מבחינת מבנה?', 'Main structural difference between F110 and F100?'), options: [L('ל-F110 יש טורבינת לחץ גבוה אחת ו-9 שלבי מדחס, ול-F100 שתיים ו-10', 'F110 has one HP turbine stage and a 9-stage HPC; F100 has two and 10'), L('ל-F110 אין מבער לאחור', 'The F110 has no afterburner'), L('F100 הוא טורבו-סילון', 'The F100 is a turbojet')], correct: 0, explain: L('שניהם טורבו-מניפה עם מבער, עם מניפה בת 3 שלבים. ההבדל במספר שלבי המדחס והטורבינה.', 'Both are afterburning turbofans with a 3-stage fan; they differ in compressor and turbine stage counts.') },
  ],
  camera: { pos: [5.6, 3.0, 5.6], target: [0, 1.9, -1.6] },
  Scene: F16Scene,
  Hud: F16Hud,
  caveat: L('הגיאומטריה סכמטית. מספרי שלבים, ממדי המנוע ויחסי העקיפה לפי היצרנים. הדחף המוצג משוער. מבנה הכנף משוער מהספרות הפתוחה. מחשב הבקרה מוצג במיקום סכמטי. אין מערכות נשק.', 'Geometry is schematic. Stage counts, engine dimensions and bypass ratios per the makers; displayed thrust is estimated; wing shape from open literature; the flight computer is placed schematically. No weapons systems.'),
}
