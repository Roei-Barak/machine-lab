/**
 * Academy content, adapted from AutoMech 3D.
 * Changes from the original: track/EV-specific steps removed, timing belt → chain (the lab engine has a chain),
 * gear numbers taken from the active machine profile, overstated claims softened.
 */
import { SPEC } from '../machines/spec'
import { GEAR_RATIOS, FINAL_DRIVE, VEHICLE, IS_4X4, N_GEARS } from '../sim/drivetrain'
import type { L } from './catalog'

const f2 = (x: number) => x.toFixed(2).replace(/\.?0+$/, '')
const g1 = SPEC.gear(1), g4 = SPEC.gear(4), fd = SPEC.finalDrive
const tot1 = f2(GEAR_RATIOS[1] * FINAL_DRIVE), tot4 = f2(GEAR_RATIOS[4] * FINAL_DRIVE)
const rpm90 = String(Math.round(((90 / 3.6) / VEHICLE.wheelRadius) * GEAR_RATIOS[4] * FINAL_DRIVE * 60 / (2 * Math.PI) / 50) * 50)
const V: Record<string, string> = { g1, g4, fd, tot1, tot4, rpm90 }
const fill = (x: L): L => ({ he: x.he.replace(/\$\{(\w+)\}/g, (_, k) => V[k]), en: x.en.replace(/\$\{(\w+)\}/g, (_, k) => V[k]) })
function deep<T>(o: T): T {
  if (Array.isArray(o)) return o.map(deep) as T
  if (o && typeof o === 'object') {
    const r = o as Record<string, unknown>
    if (typeof r.he === 'string' && typeof r.en === 'string') return fill(r as unknown as L) as T
    return Object.fromEntries(Object.entries(r).map(([k, v]) => [k, deep(v)])) as T
  }
  return o
}

export interface GlossaryItem { term: L; definition: L; part?: string | null }
export interface QuizItem { id: string; level: string; question: L; options: L[]; correct: number; explanation: L; part?: string | null }
export interface StartStep { id: string; n: number; title: L; tag: L; what: L; detail: L; metrics: L; part?: string | null }
export interface MaintenanceItem { id: string; km: L; time: L; title: L; why: L; skip: L; note: L; part?: string | null }
export interface WarningLight { id: string; code: string; color: 'red' | 'amber' | 'green'; name: L; meaning: L; action: L; part?: string | null }

void SPEC
export const GLOSSARY: GlossaryItem[] = deep([
 {
  "term": {
   "he": "נמ\"ע / נמ\"ת (TDC / BDC)",
   "en": "TDC / BDC (Top / Bottom Dead Center)"
  },
  "definition": {
   "he": "טעינת AC ביתית (לרוב 7–11 קו״ט) עוברת דרך מטען שנמצא ברכב ומתאימה ללילה. טעינת DC ציבורית (50–350 קו״ט, לפי הרכב והעמדה) עוקפת אותו ומזינה ישירות את הסוללה. זמן טעינה מ-10% ל-80% משתנה מאוד בין רכבים.",
   "en": "Home AC charging (typically 7–11 kW) goes through the on-board charger and suits overnight use. Public DC charging (50–350 kW, depending on car and charger) bypasses it and feeds the battery directly. 10→80% times vary widely between cars."
  },
  "part": "piston"
 },
 {
  "term": {
   "he": "סדר הצתה (1-3-4-2)",
   "en": "Firing Order (1-3-4-2)"
  },
  "definition": {
   "he": "הרצף שבו מצתים הצילינדרים במנוע 4 צילינדרים בטור כדי לשמור על איזון ותנועה חלקה.",
   "en": "The timed ignition sequence of an inline-4 engine ensuring even power pulses every 180° and smooth balance."
  },
  "part": "sparkPlug"
 },
 {
  "term": {
   "he": "מומנט (Torque - Nm)",
   "en": "Torque (Nm)"
  },
  "definition": {
   "he": "כוח סיבובי (ניוטון-מטר). ככל שהמומנט בגלגלים גבוה יותר, הרכב מאיץ חזק יותר ומתגבר על עליות.",
   "en": "Rotational twisting force measured in Newton-meters; higher wheel torque yields stronger acceleration."
  },
  "part": "gearbox"
 },
 {
  "term": {
   "he": "הספק (Power - kW / כ\"ס)",
   "en": "Power (kW / HP)"
  },
  "definition": {
   "he": "קצב ביצוע העבודה: מכפלת המומנט במהירות הסיבוב (P = τ · ω).",
   "en": "The rate of doing mechanical work, equal to torque multiplied by angular velocity (P = τ · ω)."
  },
  "part": "crankshaft"
 },
 {
  "term": {
   "he": "יחס העברה (Gear Ratio)",
   "en": "Gear Ratio"
  },
  "definition": {
   "he": "היחס בין מספר סיבובי ציר הכניסה לסיבוב אחד של ציר היציאה. יחס גבוה מכפיל מומנט; יחס נמוך מגדיל מהירות.",
   "en": "Ratio of input rotations to output rotations; higher ratios multiply torque while lower ratios raise road speed."
  },
  "part": "gearbox"
 },
 {
  "term": {
   "he": "ABS (מניעת נעילת גלגלים)",
   "en": "ABS (Anti-lock Braking System)"
  },
  "definition": {
   "he": "מערכת המפמפמת את לחץ הבלמים במהירות בבלימת חירום כדי שהגלגלים ימשיכו להסתובב והנהג יוכל להיגוי.",
   "en": "Modulates brake hydraulic pressure rapidly during hard stops to prevent wheel lockup and retain steering control."
  },
  "part": "brakeDisc"
 },
 {
  "term": {
   "he": "בלימה רגנרטיבית",
   "en": "Regenerative Braking"
  },
  "definition": {
   "he": "הפיכת המנוע החשמלי לגנרטור בזמן האטה, להמרת אנרגיית התנועה בחזרה לחשמל הטוען את הסוללה.",
   "en": "Operating an EV traction motor as a generator during deceleration to convert kinetic energy back into battery charge."
  },
  "part": null
 },
 {
  "term": {
   "he": "מצב הגנה (Limp Mode)",
   "en": "ECU Limp Mode"
  },
  "definition": {
   "he": "מנגנון הגנה במחשב הרכב המגביל סל\"ד והספק בעת זיהוי תקלה קריטית כגון התחממות יתר.",
   "en": "Protective ECU operating mode that caps engine RPM and torque when critical faults like overheating occur."
  },
  "part": "battery"
 },
 {
  "term": {
   "he": "מגדש טורבו (Turbocharger)",
   "en": "Turbocharger"
  },
  "definition": {
   "he": "טורבינה המונעת מגזי הפליטה ודוחסת יותר אוויר לתוך הצילינדרים — מאפשרת הפקת יותר כוח ממנוע קטן וחסכוני.",
   "en": "Exhaust-driven turbine compressor that forces pressurized air into cylinders for higher power from smaller displacement."
  },
  "part": "intakeManifold"
 },
 {
  "term": {
   "he": "ממיר קטליטי (Catalytic Converter)",
   "en": "Catalytic Converter"
  },
  "definition": {
   "he": "רכיב במערכת הפליטה המכיל מתכות יקרות הממירות גזים רעילים (CO, NOx, HC) למים, חנקן ו-CO₂.",
   "en": "Exhaust after-treatment unit using precious-metal catalysts to convert toxic CO, NOx, and HC into water, nitrogen, and CO₂."
  },
  "part": "intakeManifold"
 },
 {
  "term": {
   "he": "רצועת תזמון מול שרשרת תזמון",
   "en": "Timing Belt vs. Timing Chain"
  },
  "definition": {
   "he": "רצועת גומי שקטה דורשת החלפה יזומה כל 90–120 אלף ק\"מ (אחרת עלולה להיקרע); שרשרת מתכת טבולה בשמן ומחזיקה לרוב אורך חיי מנוע אך רגישה לשמן ישן.",
   "en": "Rubber timing belts run quietly but require scheduled replacement every 90–120k km; metal timing chains bathe in oil and last much longer if oil changes are kept."
  },
  "part": "timingChain"
 },
 {
  "term": {
   "he": "צמיגות שמן מנוע (למשל 5W-30)",
   "en": "Motor Oil Viscosity (e.g. 5W-30)"
  },
  "definition": {
   "he": "המספר לפני ה-W מציין זרימה בהתנעה קרה (ככל שנמוך יותר — מגן מהר יותר בבוקר), והמספר השני מציין צמיגות בטמפרטורת עבודה של 100°C.",
   "en": "The number before W rates cold-start flowability (lower = faster cold lubrication); the second rates film thickness at 100°C operating temperature."
  },
  "part": "oilPump"
 },
 {
  "term": {
   "he": "נוזל בלמים (DOT4)",
   "en": "Brake Fluid (DOT4)"
  },
  "definition": {
   "he": "נוזל הידראולי בלתי-דחיס המעביר את כוח הדוושה לקליפרים. סופח מים עם הזמן ולכן מומלץ להחליפו כל שנתיים למניעת רתיחה.",
   "en": "Incompressible hydraulic fluid transmitting pedal force to calipers; hygroscopic, so it should be flushed every 2 years to prevent boiling."
  },
  "part": "brakeDisc"
 },
 {
  "term": {
   "he": "כיוון פרונט ואיזון גלגלים",
   "en": "Wheel Alignment & Balancing"
  },
  "definition": {
   "he": "כיוון פרונט מכוון זוויות גלגלים (קאמבר, קסטר, התכנסות) למניעת משיכה ושחיקה; איזון מוסיף משקולות קטנות למניעת רעידות בהגה במהירות גבוהה.",
   "en": "Alignment sets camber, caster, and toe angles for straight tracking; balancing adds small rim weights to eliminate high-speed steering wheel shake."
  },
  "part": "steeringRack"
 },
 {
  "term": {
   "he": "תרמוסטט (Thermostat)",
   "en": "Coolant Thermostat"
  },
  "definition": {
   "he": "שסתום תרמי הנשאר סגור בהנעה קרה כדי שהמנוע יתחמם מהר לטמפרטורת עבודה (~90°C), ואז נפתח ומזרים נוזל לרדיאטור.",
   "en": "Thermal wax valve that stays closed during cold warmup (~90°C target), then opens to circulate coolant through the radiator."
  },
  "part": "radiator"
 },
 {
  "term": {
   "he": "מצמד (קלאץ') / ממיר מומנט",
   "en": "Clutch / Torque Converter"
  },
  "definition": {
   "he": "החוליה המחברת בין המנוע לגיר: ברכב ידני דיסקית חיכוך נשלטת מדוושה; באוטומט טורבינת שמן המאפשרת עצירה בהילוך D.",
   "en": "Couples engine to transmission: a pedal-actuated friction disc in manuals, or a hydraulic fluid coupling in automatics."
  },
  "part": "clutch"
 },
 {
  "term": {
   "he": "טעינת AC מול טעינה מהירה DC (EV)",
   "en": "AC vs. DC Fast Charging (EV)"
  },
  "definition": {
   "he": "טעינת AC ביתית (לרוב 7–11 קו״ט) עוברת דרך מטען שנמצא ברכב ומתאימה ללילה. טעינת DC ציבורית (50–350 קו״ט, לפי הרכב והעמדה) עוקפת אותו ומזינה ישירות את הסוללה. זמן טעינה מ-10% ל-80% משתנה מאוד בין רכבים.",
   "en": "Home AC charging (typically 7–11 kW) goes through the on-board charger and suits overnight use. Public DC charging (50–350 kW, depending on car and charger) bypasses it and feeds the battery directly. 10→80% times vary widely between cars."
  },
  "part": null
 },
 {
  "term": {
   "he": "סריקת OBD-II וקודי תקלה",
   "en": "OBD-II Diagnostics & Fault Codes"
  },
  "definition": {
   "he": "שקע אבחון תקני מתחת להגה המאפשר לקרוא ממחשב הרכב (ECU) קודי תקלה מדויקים (כגון P0302 לכשל הצתה בצילינדר 2).",
   "en": "Standardized diagnostic port under the dashboard used to read ECU trouble codes (e.g., P0302 for Cylinder 2 misfire) and live sensor data."
  },
  "part": "battery"
 }
])

export const QUIZ: QuizItem[] = deep([
 {
  "id": "q1",
  "level": "beginner",
  "question": {
   "he": "כמה סיבובים מלאים משלים גל הארכובה במהלך מחזור אחד שלם של 4 פעימות?",
   "en": "How many full revolutions does the crankshaft complete during one full 4-stroke cycle?"
  },
  "options": [
   {
    "he": "סיבוב אחד (360°)",
    "en": "One revolution (360°)"
   },
   {
    "he": "שני סיבובים (720°)",
    "en": "Two revolutions (720°)"
   },
   {
    "he": "ארבעה סיבובים (1,440°)",
    "en": "Four revolutions (1,440°)"
   }
  ],
  "correct": 1,
  "explanation": {
   "he": "כל פעימה אורכת 180° (חצי סיבוב), לכן 4 פעימות (יניקה, דחיסה, עבודה, פליטה) דורשות בדיוק 720° — שני סיבובים מלאים.",
   "en": "Each stroke takes 180° (half a turn), so 4 strokes require exactly 720° — two full crankshaft revolutions."
  },
  "part": "crankshaft"
 },
 {
  "id": "q2",
  "level": "beginner",
  "question": {
   "he": "מדוע רכב זקוק לדיפרנציאל בין הגלגלים המניעים?",
   "en": "Why does a car need a differential between its driven wheels?"
  },
  "options": [
   {
    "he": "כדי להגדיל את מהירות המנוע בסרק",
    "en": "To raise engine idle RPM"
   },
   {
    "he": "כדי לאפשר לגלגל החיצוני להסתובב מהר יותר מהפנימי בפנייה",
    "en": "To let the outer wheel spin faster than the inner wheel during a turn"
   },
   {
    "he": "כדי לקרר את בלמי הדיסק",
    "en": "To cool the brake discs"
   }
  ],
  "correct": 1,
  "explanation": {
   "he": "בפנייה הגלגל החיצוני עובר מרחק גדול יותר מהגלגל הפנימי. הדיפרנציאל מפצל את המהירות ומונע החלקת צמיגים.",
   "en": "In a turn, the outer wheel covers a longer arc than the inner wheel. The differential allows unequal wheel speeds without tire scrub."
  },
  "part": "differential"
 },
 {
  "id": "q3",
  "level": "intermediate",
  "question": {
   "he": "מהו היחס המדויק בין מהירות גל הזיזים (Camshaft) למהירות גל הארכובה?",
   "en": "What is the exact speed ratio between the camshaft and crankshaft in a 4-stroke engine?"
  },
  "options": [
   {
    "he": "גל הזיזים מסתובב בחצי מהמהירות של גל הארכובה (1:2)",
    "en": "Camshaft spins at half crankshaft speed (1:2)"
   },
   {
    "he": "הם מסתובבים באותה מהירות בדיוק (1:1)",
    "en": "They spin at the exact same speed (1:1)"
   },
   {
    "he": "גל הזיזים מסתובב פי שניים מהר יותר (2:1)",
    "en": "Camshaft spins twice as fast (2:1)"
   }
  ],
  "correct": 0,
  "explanation": {
   "he": "כל שסתום נפתח פעם אחת בלבד בכל שני סיבובי ארכובה (720°), ולכן גלגלת גל הזיזים כפולה בקוטרה והוא מסתובב בחצי המהירות.",
   "en": "Each valve opens only once per 720° (2 crank turns), so the camshaft rotates at exactly half crankshaft RPM."
  },
  "part": "camshaft"
 },
 {
  "id": "q4",
  "level": "intermediate",
  "question": {
   "he": "למה בהילוך 1 (יחס ${g1}:1) הרכב מזנק חזק יותר מאשר בהילוך 4 (יחס ${g4}:1)?",
   "en": "Why does the car pull harder in 1st (${g1}:1) than in 4th (${g4}:1)?"
  },
  "options": [
   {
    "he": "המנוע מזריק פי ${g1} יותר דלק בהילוך 1",
    "en": "The engine injects ${g1}× more fuel in 1st"
   },
   {
    "he": "יחס ההעברה הגבוה מכפיל את המומנט שמגיע לגלגלים על חשבון מהירות הסיבוב",
    "en": "The higher gear ratio multiplies torque delivered to the wheels by trading rotational speed"
   },
   {
    "he": "הדיפרנציאל מתנתק בהילוך 4",
    "en": "The differential disengages in 4th gear"
   }
  ],
  "correct": 1,
  "explanation": {
   "he": "תיבת ההילוכים מכפילה מומנט על חשבון מהירות סיבוב. בהילוך 1 המומנט בגלגלים הוא בערך מומנט המנוע × ${g1} × ${fd} (יחס סופי) ≈ פי ${tot1}, ובהילוך 4 רק פי ${tot4} (לפני הפסדים).",
   "en": "The gearbox trades speed for torque. In 1st, wheel torque ≈ engine torque × ${g1} × ${fd} (final drive) ≈ ${tot1}×; in 4th only ${tot4}× (before losses)."
  },
  "part": "gearbox"
 },
 {
  "id": "q5",
  "level": "engineer",
  "question": {
   "he": "מדוע רכב חשמלי (EV) בדרך כלל מסתפק בתיבת הפחתה חד-הילוכית (כגון 8.2:1) ללא גיר 5 הילוכים?",
   "en": "Why does an EV typically need only a single-speed reduction gear (~8.2:1) instead of a 5-speed transmission?"
  },
  "options": [
   {
    "he": "כי למנוע חשמלי יש מומנט מרבי כבר מ-0 סל\"ד ותחום סל\"ד רחב מאוד (עד ~12,000 RPM)",
    "en": "Electric motors produce peak torque from 0 RPM across a wide speed range (up to ~12,000 RPM)"
   },
   {
    "he": "כי מנוע חשמלי אינו יכול להסתובב מהר",
    "en": "Because electric motors cannot spin rapidly"
   },
   {
    "he": "כי סוללות לא יכולות להזין תיבת הילוכים",
    "en": "Because batteries cannot power multi-speed gears"
   }
  ],
  "correct": 0,
  "explanation": {
   "he": "מנוע חשמלי מספק מומנט מלא כבר מ-0 סל״ד (אין צורך במצמד) ותחום הסל״ד שלו רחב מאוד (לרוב מעל 10,000), כך שיחס הפחתה קבוע אחד מכסה את כל טווח המהירויות.",
   "en": "An electric motor gives full torque from 0 rpm (no clutch needed) and revs very high (often above 10,000 rpm), so one fixed reduction covers the whole speed range."
  },
  "part": null
 }
])

export const START_SEQUENCE: StartStep[] = deep([
 {
  "id": "ice_step_1_off",
  "n": 1,
  "title": {
   "he": "מפתח במצב OFF — מערכת במנוחה",
   "en": "Key OFF — Systems at Rest"
  },
  "tag": {
   "he": "שלב 1 · מצב מנוחה",
   "en": "Step 1 · Rest"
  },
  "what": {
   "he": "הרכב כבוי. מצבר ה-12V שומר על מתח מנוחה של 12.4V, אך אין זרם למחשב המנוע, למשאבת הדלק או למצתים.",
   "en": "Vehicle is off. The 12V battery holds 12.4V resting voltage with no current to ECU, fuel pump, or ignition."
  },
  "detail": {
   "he": "הבוכנות, גל הארכובה, גלי הזיזים והשמן נחים במקומם. לחץ השמן ולחץ הדלק הם 0 בר.",
   "en": "Pistons, crankshaft, camshafts, and oil sit stationary; oil and fuel rail pressures read 0 bar."
  },
  "metrics": {
   "he": "0 RPM · 12.4V · לחץ דלק 0 bar",
   "en": "0 RPM · 12.4V · Fuel 0 bar"
  },
  "part": "battery"
 },
 {
  "id": "ice_step_2_on",
  "n": 2,
  "title": {
   "he": "סיבוב מפתח ל-ON — התעוררות מחשב ECU ובניית לחץ דלק",
   "en": "Key ON — ECU Wakeup & Fuel Prime"
  },
  "tag": {
   "he": "שלב 2 · הצתה פתוחה",
   "en": "Step 2 · Ignition ON"
  },
  "what": {
   "he": "מחשב המנוע (ECU) מקבל מתח, מבצע בדיקת חיישנים עצמית ומפעיל את משאבת הדלק ל-2 שניות כדי לבנות לחץ של 3.5 בר במסילת המזרקים.",
   "en": "The ECU powers up, runs sensor self-checks, and primes the fuel pump to pressurize the fuel rail to 3.5 bar."
  },
  "detail": {
   "he": "כל נוריות האזהרה בלוח המחוונים נדלקות לבדיקה; המנוע עדיין לא מסתובב אך מוכן להזרקה מיידית.",
   "en": "Dashboard warning indicators test-illuminate; engine stays stationary while injectors await crank signal."
  },
  "metrics": {
   "he": "0 RPM · 12.2V · לחץ דלק 3.5 bar",
   "en": "0 RPM · 12.2V · Fuel 3.5 bar"
  },
  "part": "battery"
 },
 {
  "id": "ice_step_3_crank",
  "n": 3,
  "title": {
   "he": "הפעלת סטרטר (Cranking) — סיבוב גלגל התנופה",
   "en": "Starter Cranking — Turning the Flywheel"
  },
  "tag": {
   "he": "שלב 3 · סטרטר בפעולה",
   "en": "Step 3 · Cranking"
  },
  "what": {
   "he": "זרם כבד (~180A) זורם מהמצבר לסולנואיד הסטרטר (המתח צונח ל-10.8V!). צפה בקלוז-אפ איך גלגל השיניים הקטן (Bendix) נשלף קדימה, משתלב בשיני גלגל התנופה ומסובב את המנוע ב-~260 סל\"ד!",
   "en": "High current (~180A) energizes the starter solenoid (voltage dips to 10.8V!). Watch close-up as the small Bendix pinion slides forward to mesh with the flywheel teeth and crank the engine at ~260 RPM!"
  },
  "detail": {
   "he": "הבוכנות יונקות אוויר ודוחסות אותו; שרשרת התזמון מסובבת את גלי הזיזים בתיאום 2:1 וחיישן הארכובה מדווח ל-ECU היכן כל צילינדר.",
   "en": "Pistons draw and compress air while the timing chain syncs camshafts 2:1 and the crank sensor tells the ECU cylinder phase."
  },
  "metrics": {
   "he": "~260 RPM · 10.8V (עומס סטרטר) · גלגל Bendix משולב",
   "en": "~260 RPM · 10.8V (Starter Load) · Bendix Meshed"
  },
  "part": "clutch"
 },
 {
  "id": "ice_step_4_ignition",
  "n": 4,
  "title": {
   "he": "הזרקה והצתה ראשונה — המנוע ניצת ומגיע לסרק",
   "en": "Fuel Injection & First Spark — Combustion Catch"
  },
  "tag": {
   "he": "שלב 4 · התנעה ובעירה",
   "en": "Step 4 · Combustion"
  },
  "what": {
   "he": "המזרקים מרססים דלק, המצתים יורים ניצוץ מדויק והפיצוצים המבוקרים דוחפים את הבוכנות. גלגל הסטרטר נסוג לאחור מיד והמנוע מתייצב בסרק (850 סל\"ד).",
   "en": "Injectors mist fuel and spark plugs fire. Expanding gases drive the pistons, the starter pinion retracts immediately, and idle settles at 850 RPM."
  },
  "detail": {
   "he": "כעת המנוע עצמאי: האלטרנטור מעלה מתח ל-14.2V לטעינת המצבר, לחץ השמן מתייצב מעל 2.2 בר והקירור מתחיל לפעול.",
   "en": "Engine is self-sustaining: alternator raises bus voltage to 14.2V, oil pressure stabilizes above 2.2 bar, and coolant circulates."
  },
  "metrics": {
   "he": "850 RPM · 14.2V טעינה · לחץ שמן ~2.3 bar",
   "en": "850 RPM · 14.2V Charging · Oil ~2.3 bar"
  },
  "part": "piston"
 },
 {
  "id": "ice_step_5_launch",
  "n": 5,
  "title": {
   "he": "שילוב הילוך 1 בידית ההילוכים ולחיצה על הגז — זינוק",
   "en": "Engage 1st Gear via Shifter & Throttle — Launch on Track"
  },
  "tag": {
   "he": "שלב 5 · שילוב וזינוק",
   "en": "Step 5 · Gear 1 Launch"
  },
  "what": {
   "he": "ידית ההילוכים מזיזה את שרוול הסינכרון בתוך התיבה ונועלת את הילוך 1 (יחס ${g1}:1). לחיצה על הגז פותחת את המצערת והמזרקים מרססים יותר דלק. בהילוך 1 המומנט מוכפל פי ~${tot1} עד הגלגלים (יחס הילוך × יחס סופי, לפני הפסדים).",
   "en": "The lever moves the synchro sleeve and locks 1st gear (${g1}:1). Throttle opens and the injectors add fuel. In 1st, torque reaches the wheels multiplied ~${tot1}× (gear × final drive, before losses)."
  },
  "detail": {
   "he": "העלו להילוך 2 ו-3 וראו איך הסל״ד צונח בכל העלאה, בזמן שהמהירות ממשיכה לטפס.",
   "en": "Shift to 2nd and 3rd and watch RPM drop at each upshift while road speed keeps climbing."
  },
  "metrics": {
   "he": "הילוך 1 (${g1}:1) · יחס כולל ${tot1}:1",
   "en": "1st (${g1}:1) · overall ${tot1}:1"
  },
  "part": "gearbox"
 },
 {
  "id": "ice_step_6_cruise",
  "n": 6,
  "title": {
   "he": "העלאת הילוכים ושיוט (הילוך 4)",
   "en": "Upshifts and cruising (4th gear)"
  },
  "tag": {
   "he": "שלב 6 · שיוט במסלול",
   "en": "Step 6 · Track Cruise"
  },
  "what": {
   "he": "בהילוך 4 (יחס ${g4}:1) גל היציאה מסתובב כמעט באותה מהירות כמו המנוע. בתיבה דו-צירית של הנעה קדמית אין הילוך \"ישיר\" אמיתי: הכוח תמיד עובר דרך זוג גלגלי שיניים אחד, ואז דרך היחס הסופי (${fd}:1).",
   "en": "In 4th (${g4}:1) the output shaft turns at almost engine speed. A two-shaft FWD transaxle has no true direct gear: power always passes through one gear pair, then the final drive (${fd}:1)."
  },
  "detail": {
   "he": "נסו להפעיל תקלה כמו \"תרמוסטט תקוע סגור\" או \"החטאת הצתה\" בפאנל התקלות, וראו איך הרכב מגיב.",
   "en": "Try a fault such as “thermostat stuck closed” or “misfire” in the faults panel and watch how the car responds."
  },
  "metrics": {
   "he": "הילוך 4 (${g4}:1) · ב-90 קמ״ש ≈ ${rpm90} סל״ד",
   "en": "4th (${g4}:1) · at 90 km/h ≈ ${rpm90} rpm"
  },
  "part": "halfShaft"
 },
 {
  "id": "ice_step_7_brake",
  "n": 7,
  "title": {
   "he": "בלימה מבוקרת ועצירה עם ABS",
   "en": "Controlled Braking & ABS Stop"
  },
  "tag": {
   "he": "שלב 7 · בלימה ועצירה",
   "en": "Step 7 · Braking & ABS"
  },
  "what": {
   "he": "לחיצה חזקה על דוושת הבלם בונה לחץ הידראולי (עד 120 בר) בצנרת אל הקליפרים. הרפידות מהדקות את הדיסקים (שמתחממים בכתום) ו-ABS מונע נעילת גלגלים.",
   "en": "Hard brake input pressurizes hydraulic lines up to 120 bar, clamping pads onto glowing rotors while ABS pulses pressure to stop lockup."
  },
  "detail": {
   "he": "האנרגיה הקינטית של הרכב הופכת לחום בדיסקי הבלם עד לעצירה בטוחה בסוף התהליך. (ABS אינו ממודל בסימולציה.)",
   "en": "Vehicle kinetic energy converts safely into thermal energy in the rotors to bring the car to a controlled stop. (ABS is not modelled in the simulation.)"
  },
  "metrics": {
   "he": "לחץ בלם ~105 bar · ABS פעיל · האטה",
   "en": "Brake ~105 bar · ABS Active · Decelerating"
  },
  "part": "brakeDisc"
 }
])

export const MAINTENANCE: MaintenanceItem[] = deep([
 {
  "id": "maint_oil",
  "km": {
   "he": "כל 10,000–15,000 ק\"מ",
   "en": "Every 10,000–15,000 km"
  },
  "time": {
   "he": "או אחת לשנה",
   "en": "Or every 12 months"
  },
  "title": {
   "he": "טיפול קטן: שמן מנוע, פילטר שמן ופילטר אוויר",
   "en": "Minor Service: Engine Oil, Oil Filter & Air Filter"
  },
  "why": {
   "he": "שמן מנוע (כגון 5W-30 סינתטי) מאבד צמיגות וסופח פיח וחומצות. החלפה שוטפת מגנה על מסבי גל הארכובה, הבוכנות והטורבו (אם יש).",
   "en": "Engine oil (e.g. 5W-30 synthetic) breaks down thermally and collects soot. Timely changes protect bearings, pistons, and cams."
  },
  "skip": {
   "he": "היווצרות בוצה (Sludge), סתימת מעברי שמן, נפילת לחץ שמן, התחממות מוגברת ושחיקה מואצת של המנוע.",
   "en": "Oil sludge clogs galleries, drops oil pressure, elevates operating temperature, and accelerates bearing wear."
  },
  "part": "oilPump",
  "note": {
   "he": "מרווחים טיפוסיים. המרווח המחייב הוא זה שבספר הרכב.",
   "en": "Typical intervals. The binding interval is the one in the owner’s manual."
  }
 },
 {
  "id": "maint_brakes",
  "km": {
   "he": "כל 30,000 ק\"מ / שנתיים",
   "en": "Every 30,000 km / 2 years"
  },
  "time": {
   "he": "בדיקת רפידות בכל טיפול",
   "en": "Inspect pads every service"
  },
  "title": {
   "he": "בדיקת רפידות וצלחות בלם + החלפת נוזל בלמים (DOT4)",
   "en": "Brake Pads, Rotors & Brake Fluid Flush (DOT4)"
  },
  "why": {
   "he": "נוזל בלמים סופח לחות מהאוויר (היגרוסקופי), מה שמוריד את נקודת הרתיחה שלו ועלול ליצור בועות אוויר בבלימה ממושכת.",
   "en": "Brake fluid absorbs moisture over time, lowering its boiling point and risking spongy vapor-lock under hard braking."
  },
  "skip": {
   "he": "שחיקת רפידות עד המתכת הורסת את צלחות הבלם; צנרת יבשה עלולה לדלוף ולגרום לאובדן לחץ בלימה.",
   "en": "Worn pads score rotors; aged hoses or boiling fluid sharply degrade hydraulic braking pressure."
  },
  "part": "brakeDisc",
  "note": {
   "he": "מרווחים טיפוסיים. המרווח המחייב הוא זה שבספר הרכב.",
   "en": "Typical intervals. The binding interval is the one in the owner’s manual."
  }
 },
 {
  "id": "maint_spark_coolant",
  "km": {
   "he": "כל 60,000 ק\"מ",
   "en": "Every 60,000 km"
  },
  "time": {
   "he": "או כל 4 שנים",
   "en": "Or every 4 years"
  },
  "title": {
   "he": "מצתים (פלאגים), נוזל קירור ושמן תיבת הילוכים",
   "en": "Spark Plugs, Coolant Flush & Transmission Fluid"
  },
  "why": {
   "he": "מצתים שחוקים מגדילים מרווח אלקטרודה ויוצרים הצתה חלשה; נוזל קירור טרי מונע קורוזיה ואבנית ברדיאטור ובתרמוסטט.",
   "en": "Worn spark plug electrodes weaken ignition; fresh coolant prevents internal corrosion and thermostat sticking."
  },
  "skip": {
   "he": "כשלי הצתה (Misfire), רעידות, עלייה בצריכת הדלק, סתימת רדיאטור והתחממות יתר של המנוע.",
   "en": "Causes cylinder misfires, rough idle, poor fuel economy, radiator scaling, and engine overheating."
  },
  "part": "sparkPlug",
  "note": {
   "he": "מרווחים טיפוסיים. המרווח המחייב הוא זה שבספר הרכב.",
   "en": "Typical intervals. The binding interval is the one in the owner’s manual."
  }
 },
 {
  "id": "maint_timing",
  "km": {
   "he": "רצועה: לרוב 90–160 אלף ק״מ · שרשרת: ללא מרווח קבוע ברוב הדגמים",
   "en": "Belt: typically 90–160k km · Chain: no fixed interval on most models"
  },
  "time": {
   "he": "לפי ספר הרכב",
   "en": "Per the owner’s manual"
  },
  "title": {
   "he": "מערכת תזמון: רצועה או שרשרת",
   "en": "Timing drive: belt or chain"
  },
  "why": {
   "he": "רצועת תזמון עשויה גומי מחוזק שמתייבש עם הזמן, ולכן מוחלפת במרווח קבוע (לרוב יחד עם מותחנים ומשאבת מים). שרשרת מתכת טבולה בשמן ובדרך כלל מחזיקה זמן רב, אבל רגישה לשמן ישן ולמותחן שחוק. מנוע הרכב במעבדה משתמש בשרשרת.",
   "en": "A rubber timing belt ages and is replaced at a fixed interval (often with tensioners and water pump). A steel chain runs in oil and usually lasts much longer but suffers from old oil and worn tensioners. The lab engine uses a chain."
  },
  "skip": {
   "he": "קריעת רצועה או קפיצת שרשרת מכבה את המנוע, ובמנועי \"התנגשות\" עלולה לגרום לפגיעת בוכנות בשסתומים.",
   "en": "A snapped belt or jumped chain stops the engine; on interference engines pistons can hit the valves."
  },
  "part": "timingChain",
  "note": {
   "he": "מרווחים טיפוסיים. המרווח המחייב הוא זה שבספר הרכב.",
   "en": "Typical intervals. The binding interval is the one in the owner’s manual."
  }
 },
 {
  "id": "maint_tires_alignment",
  "km": {
   "he": "כל 15,000–20,000 ק\"מ",
   "en": "Every 15,000–20,000 km"
  },
  "time": {
   "he": "בדיקת לחץ אוויר אחת לחודש",
   "en": "Check tire pressure monthly"
  },
  "title": {
   "he": "הצלבת צמיגים, איזון גלגלים וכיוון פרונט (היגוי)",
   "en": "Tire Rotation, Balancing & Wheel Alignment"
  },
  "why": {
   "he": "שומר על שחיקה אחידה של הצמיגים, מונע משיכת הגה, מקצר מרחק בלימה וחוסך דלק/סוללה.",
   "en": "Ensures even tread wear, eliminates steering pull, shortens stopping distances, and improves efficiency."
  },
  "skip": {
   "he": "שחיקה לא אחידה של כתפי הצמיג, רעידות בהגה במהירות גבוהה ושחיקת תפוחי הגה ובולמי זעזועים.",
   "en": "Rapid shoulder wear, highway steering vibration, and accelerated tie-rod and damper wear."
  },
  "part": "steeringRack",
  "note": {
   "he": "מרווחים טיפוסיים. המרווח המחייב הוא זה שבספר הרכב.",
   "en": "Typical intervals. The binding interval is the one in the owner’s manual."
  }
 }
])

export const WARNING_LIGHTS: WarningLight[] = deep([
 {
  "id": "wl_oil",
  "code": "OIL",
  "color": "red",
  "name": {
   "he": "לחץ שמן נמוך (אדום)",
   "en": "Low Oil Pressure (Red)"
  },
  "meaning": {
   "he": "משאבת השמן אינה בונה לחץ מספק — סכנת חיכוך מיידית למסבי המנוע.",
   "en": "Insufficient oil pressure — immediate risk of metal-to-metal bearing damage."
  },
  "action": {
   "he": "עצור מיד בבטחה וכבה מנוע!",
   "en": "Pull over safely and shut off engine immediately!"
  },
  "part": "oilPump"
 },
 {
  "id": "wl_temp",
  "code": "TEMP",
  "color": "red",
  "name": {
   "he": "התחממות יתר של המנוע (אדום)",
   "en": "Engine / Battery Overheating (Red)"
  },
  "meaning": {
   "he": "טמפרטורת נוזל הקירור חצתה את הסף הבטוח (>115°C).",
   "en": "Coolant temperature exceeded safe operating threshold (>115°C)."
  },
  "action": {
   "he": "האט, עצור בצד וכבה מנוע. אל תפתח מכסה רדיאטור חם!",
   "en": "Stop safely and shut down. Never open a hot pressurized radiator cap!"
  },
  "part": "radiator"
 },
 {
  "id": "wl_batt",
  "code": "BATT",
  "color": "red",
  "name": {
   "he": "כשל טעינה / אלטרנטור (אדום)",
   "en": "Charging / Alternator Fault (Red)"
  },
  "meaning": {
   "he": "האלטרנטור אינו טוען את המצבר והרכב פועל על שארית המצבר בלבד.",
   "en": "Alternator is not charging; vehicle is draining the 12V battery reserve."
  },
  "action": {
   "he": "כבה צרכנים כבדים (מזגן/אורות מיותרים) וגש מיד לבדיקה.",
   "en": "Switch off non-essential electrical loads and seek service immediately."
  },
  "part": "battery"
 },
 {
  "id": "wl_brake",
  "code": "BRAKE",
  "color": "red",
  "name": {
   "he": "תקלת מערכת בלמים (אדום)",
   "en": "Brake Hydraulic System Fault (Red)"
  },
  "meaning": {
   "he": "מפלס נוזל בלמים נמוך או אובדן לחץ הידראולי באחד מקווי הבלם.",
   "en": "Low brake fluid level or hydraulic pressure loss in a brake circuit."
  },
  "action": {
   "he": "אל תמשיך בנסיעה מהירה — בדוק לחץ דוושה וגרור למוסך.",
   "en": "Do not drive at speed — test pedal cautiously and arrange towing."
  },
  "part": "brakeDisc"
 },
 {
  "id": "wl_mil",
  "code": "CHECK",
  "color": "amber",
  "name": {
   "he": "Check Engine — תקלת הצתה / פליטה (כתום)",
   "en": "Check Engine — Misfire / Emissions (Amber)"
  },
  "meaning": {
   "he": "מחשב ה-ECU זיהה תקלה בחיישן, הזרקה או כשל הצתה (Misfire). נורית מהבהבת = Misfire חמור!",
   "en": "ECU logged a fuel, sensor, or ignition misfire code. Flashing light indicates active severe misfire!"
  },
  "action": {
   "he": "הורד עומס מהמנוע ובצע סריקת OBD-II במוסך.",
   "en": "Reduce engine load and perform an OBD-II diagnostic scan."
  },
  "part": "sparkPlug"
 },
 {
  "id": "wl_abs",
  "code": "ABS",
  "color": "amber",
  "name": {
   "he": "מערכת ABS פעילה / תקלת חיישן (כתום)",
   "en": "ABS Active / Wheel Sensor Warning (Amber)"
  },
  "meaning": {
   "he": "מערכת מניעת נעילת הגלגלים מנטרת החלקה; אם הנורית נשארת דלוקה קבוע — הבלמים עובדים אך ללא ABS.",
   "en": "Anti-lock system monitors wheel slip; if lit steadily, base brakes work without anti-lock assist."
  },
  "action": {
   "he": "שמור מרחק בלימה מוגדל ובדוק חיישני מהירות גלגל.",
   "en": "Increase following distance and inspect wheel-speed sensors."
  },
  "part": "brakeDisc"
 }
] as WarningLight[])

/* 4x4 (longitudinal gearbox): the "no direct gear" remark is FWD-specific */
if (IS_4X4) {
  const s6 = START_SEQUENCE.find((s) => s.id === 'ice_step_6_cruise')
  if (s6) s6.what = {
    he: `בהילוך 4 (יחס ${g4}:1). בתיבה האורכית של הרכב הזה הילוך ${N_GEARS} הוא ישיר (1.000): ציר הכניסה נעול לציר היציאה. אחריו באים תיבת ההעברה (2H/4H/4L) והיחס הסופי בסרן (${fd}:1).`,
    en: `In 4th (${g4}:1). In this longitudinal gearbox ${N_GEARS}th is direct (1.000): input locked to output. Then come the transfer case (2H/4H/4L) and the axle final drive (${fd}:1).`,
  }
}
