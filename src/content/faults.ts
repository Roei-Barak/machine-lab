import { IS_4X4 } from '../sim/drivetrain'
import type { L } from './catalog'
import type { FlowKey, ViewLevel } from '../state/store'

/**
 * Educational fault scenarios. Effects are SIMPLIFIED and time-accelerated; real outcomes depend on the
 * specific vehicle, severity and how long the driver keeps going. The UI labels them "illustrative".
 */
export type FaultId =
  | 'oilLeak' | 'coolantLeak' | 'thermostatStuckClosed' | 'thermostatStuckOpen' | 'waterPumpFail'
  | 'brakeFluidLeak' | 'clutchWorn' | 'gearOilLeak' | 'misfire3' | 'batteryDead' | 'fuelPumpWeak'
  | 'exhaustLeak' | 'refrigerantLeak' | 'cvBootTorn'

export type Fluid = 'oil' | 'coolant' | 'brakeFluid' | 'gearOil' | 'refrigerant'

export interface FaultDef {
  id: FaultId
  parts: string[] // component types where this fault is offered
  focus: string // part id to frame in the demo
  name: L
  cause: L
  symptoms: L
  risk: L // what can happen if ignored (worded carefully)
  action: L // what a driver should do
  leak?: { fluid: Fluid; at: [number, number, number]; color: string; ratePerMin: number }
  flows: FlowKey[]
  view: ViewLevel
  drive?: boolean // demo in drive mode
}

export const FLUID_NAME: Record<Fluid, L> = {
  oil: { he: 'שמן מנוע', en: 'Engine oil' },
  coolant: { he: 'נוזל קירור', en: 'Coolant' },
  brakeFluid: { he: 'נוזל בלמים', en: 'Brake fluid' },
  gearOil: { he: 'שמן תיבה', en: 'Gear oil' },
  refrigerant: { he: 'גז מזגן', en: 'Refrigerant' },
}

export const FAULTS: FaultDef[] = [
  {
    id: 'oilLeak', parts: ['oilPan', 'oilPump', 'engineBlock', 'valveCover'], focus: 'oilPan:0', view: 'vehicle', flows: ['oil'],
    leak: { fluid: 'oil', at: [1.5, 0.24, 0.05], color: '#a16207', ratePerMin: 1.5 },
    name: { he: 'דליפת שמן מנוע (אטם קרטר)', en: 'Engine oil leak (sump gasket)' },
    cause: { he: 'אטם קרטר שהתייבש, בורג ריקון רופף או פגיעה מלמטה.', en: 'A dried-out sump gasket, loose drain plug or an impact from below.' },
    symptoms: { he: 'טיפות שמן כהות מתחת לרכב, מפלס יורד, ובהמשך לחץ השמן צונח ונורית השמן נדלקת.', en: 'Dark drops under the car, falling level, then oil pressure drops and the oil light comes on.' },
    risk: { he: 'נסיעה עם לחץ שמן נמוך עלולה לגרום נזק מהיר למסבים ולגלי הזיזים.', en: 'Driving with low oil pressure can quickly damage bearings and camshafts.' },
    action: { he: 'לעצור במקום בטוח ולכבות מנוע כשנורית השמן נדלקת. לבדוק מפלס.', en: 'Stop safely and switch off when the oil light comes on. Check the level.' },
  },
  {
    id: 'coolantLeak', parts: ['radiator', 'waterPump', 'thermostat', 'engineBlock'], focus: 'radiator:0', view: 'vehicle', flows: ['coolant'],
    leak: { fluid: 'coolant', at: [1.97, 0.34, 0.3], color: '#22c55e', ratePerMin: 2 },
    name: { he: 'דליפת נוזל קירור (רדיאטור)', en: 'Coolant leak (radiator)' },
    cause: { he: 'רדיאטור מחורר, צינור סדוק או חבק רופף.', en: 'A holed radiator, cracked hose or loose clamp.' },
    symptoms: { he: 'שלולית ירקרקה/ורודה, מפלס יורד, המחוג עולה, ולבסוף אדים מתא המנוע.', en: 'A green/pink puddle, falling level, rising gauge, eventually steam from the bay.' },
    risk: { he: 'התחממות-יתר עלולה לעוות את ראש המנוע ולפגוע באטם הראש.', en: 'Overheating can warp the head and damage the head gasket.' },
    action: { he: 'לעצור ולכבות. לא לפתוח מכסה רדיאטור חם – סכנת כוויה.', en: 'Stop and switch off. Never open a hot radiator cap – scald risk.' },
  },
  {
    id: 'waterPumpFail', parts: ['waterPump'], focus: 'waterPump:0', view: 'engine', flows: ['coolant'],
    leak: { fluid: 'coolant', at: [1.57, 0.36, 0.24], color: '#22c55e', ratePerMin: 0.6 },
    name: { he: 'משאבת מים כושלת', en: 'Failing water pump' },
    cause: { he: 'אטם שחוק או מדחף שבור.', en: 'A worn seal or broken impeller.' },
    symptoms: { he: 'טפטוף מחור הניקוז של המשאבה, זרימה חלשה, טמפרטורה עולה בעומס.', en: 'Drip from the weep hole, weak flow, temperature climbs under load.' },
    risk: { he: 'התחממות-יתר.', en: 'Overheating.' },
    action: { he: 'להחליף משאבה (לרוב יחד עם רצועה/שרשרת אם מונעת מהן).', en: 'Replace the pump (often with the belt/chain driving it).' },
  },
  {
    id: 'thermostatStuckClosed', parts: ['thermostat'], focus: 'thermostat:0', view: 'vehicle', flows: ['coolant'],
    name: { he: 'תרמוסטט תקוע סגור', en: 'Thermostat stuck closed' },
    cause: { he: 'כמוסת השעווה נכשלה.', en: 'The wax element has failed.' },
    symptoms: { he: 'הנוזל לא מגיע לרדיאטור – הטמפרטורה ממשיכה לעלות למרות שיש נוזל.', en: 'Coolant never reaches the radiator – temperature keeps rising although the level is fine.' },
    risk: { he: 'התחממות-יתר מהירה.', en: 'Rapid overheating.' },
    action: { he: 'לעצור ולהחליף תרמוסטט.', en: 'Stop and replace the thermostat.' },
  },
  {
    id: 'thermostatStuckOpen', parts: ['thermostat'], focus: 'thermostat:0', view: 'vehicle', flows: ['coolant'],
    name: { he: 'תרמוסטט תקוע פתוח', en: 'Thermostat stuck open' },
    cause: { he: 'הקפיץ או הכמוסה נכשלו במצב פתוח.', en: 'Spring or element failed in the open position.' },
    symptoms: { he: 'המנוע לא מגיע לטמפרטורת עבודה, חימום חלש בתא, צריכת דלק גבוהה.', en: 'Engine never reaches operating temperature, weak cabin heat, higher fuel use.' },
    risk: { he: 'בלאי מוגבר ופליטות גבוהות לאורך זמן – לא מסוכן מיידית.', en: 'More wear and emissions over time – not immediately dangerous.' },
    action: { he: 'להחליף תרמוסטט בהזדמנות.', en: 'Replace the thermostat soon.' },
  },
  {
    id: 'brakeFluidLeak', parts: ['brakeLines', 'masterCylinder', 'brakeCaliper', 'brakeDisc'], focus: 'brakeCaliper:fl', view: 'vehicle', flows: [], drive: true,
    leak: { fluid: 'brakeFluid', at: [1.2, 0.2, -0.72], color: '#d6b25e', ratePerMin: 2.5 },
    name: { he: 'דליפת נוזל בלמים', en: 'Brake fluid leak' },
    cause: { he: 'צינור בלמים חלוד/סדוק או אטם קליפר.', en: 'A corroded/cracked brake line or caliper seal.' },
    symptoms: { he: 'דוושה ששוקעת עמוק יותר, בלימה חלשה, נורית בלמים.', en: 'Pedal sinks further, weak braking, brake warning light.' },
    risk: { he: 'אובדן בלימה. מצב מסוכן מאוד.', en: 'Loss of braking. Very dangerous.' },
    action: { he: 'לא לנסוע. לגרור למוסך.', en: 'Do not drive. Tow to a garage.' },
  },
  {
    id: 'clutchWorn', parts: ['clutch', 'flywheel'], focus: 'clutch:0', view: 'drivetrain', flows: ['power'], drive: true,
    name: { he: 'מצמד שחוק (מחליק)', en: 'Worn clutch (slipping)' },
    cause: { he: 'רפידות הדיסקה נשחקו; פחות חיכוך.', en: 'The disc linings are worn; less friction.' },
    symptoms: { he: 'בגז חזק הסל״ד קופץ אבל הרכב כמעט לא מאיץ. ריח שרוף.', en: 'Under hard throttle rpm flares but the car barely accelerates. Burning smell.' },
    risk: { he: 'התחממות המצמד ובסוף אובדן הנעה.', en: 'Clutch overheating and eventually loss of drive.' },
    action: { he: 'להחליף ערכת מצמד.', en: 'Replace the clutch kit.' },
  },
  {
    id: 'gearOilLeak', parts: ['gearbox', 'gearSet', 'differential', 'halfShaft'], focus: 'gearbox:0', view: 'drivetrain', flows: ['gearOil'], drive: true,
    leak: { fluid: 'gearOil', at: [1.33, 0.2, -0.5], color: '#b45309', ratePerMin: 1 },
    name: { he: 'דליפת שמן תיבה (אטם חצי סרן)', en: 'Gear-oil leak (drive-shaft seal)' },
    cause: { he: 'אטם שפתיים שחוק ביציאת חצי הסרן.', en: 'A worn lip seal at the drive-shaft exit.' },
    symptoms: { he: 'כתם שמן סמיך מתחת לתיבה, בהמשך יללה וקושי בהחלפה.', en: 'Thick oil spot under the gearbox, later whine and harder shifts.' },
    risk: { he: 'שחיקת גלגלי שיניים ומסבים.', en: 'Gear and bearing wear.' },
    action: { he: 'להחליף אטם ולהשלים שמן תיבה.', en: 'Replace the seal and top up gear oil.' },
  },
  {
    id: 'cvBootTorn', parts: ['halfShaft', 'wheel'], focus: 'halfShaft:l', view: 'drivetrain', flows: [], drive: true,
    leak: { fluid: 'gearOil', at: [1.3, 0.25, -0.64], color: '#111827', ratePerMin: 0 },
    name: { he: 'גומיית מפרק CV קרועה', en: 'Torn CV-joint boot' },
    cause: { he: 'גומי סדוק מגיל או מפגיעה.', en: 'Rubber cracked from age or impact.' },
    symptoms: { he: 'גריז מתיז על החישוק מבפנים; בהמשך נקישות בפנייה חדה.', en: 'Grease flung inside the rim; later clicking in tight turns.' },
    risk: { he: 'שחיקת המפרק עד לכשל.', en: 'Joint wear until failure.' },
    action: { he: 'להחליף גומייה מוקדם – זול בהרבה מהחלפת מפרק.', en: 'Replace the boot early – far cheaper than the joint.' },
  },
  {
    id: 'misfire3', parts: ['sparkPlug', 'fuelInjector', 'piston'], focus: 'sparkPlug:3', view: 'engine', flows: [],
    name: { he: 'החטאת הצתה בצילינדר 3', en: 'Misfire in cylinder 3' },
    cause: { he: 'מצת שחוק או סליל הצתה פגום.', en: 'A worn plug or failed ignition coil.' },
    symptoms: { he: 'אין בעירה בצילינדר 3: רעידות, אובדן ~25% מהמומנט, נורית מנוע מהבהבת.', en: 'No combustion in cylinder 3: shaking, ~25% torque loss, flashing engine light.' },
    risk: { he: 'דלק לא שרוף עלול לחמם-יתר את הממיר הקטליטי.', en: 'Unburnt fuel can overheat the catalytic converter.' },
    action: { he: 'להפחית עומס ולבדוק מצת/סליל.', en: 'Reduce load and check plug/coil.' },
  },
  {
    id: 'batteryDead', parts: ['battery'], focus: 'battery:0', view: 'vehicle', flows: [],
    name: { he: 'מצבר ריק', en: 'Flat battery' },
    cause: { he: 'אורות שנשארו דלוקים, מצבר ישן או אלטרנטור שלא טוען.', en: 'Lights left on, an old battery, or an alternator not charging.' },
    symptoms: { he: 'המתנע לא מסתובב או מסתובב לאט – המנוע לא מותנע.', en: 'The starter doesn’t turn, or turns slowly – the engine won’t start.' },
    risk: { he: 'אין סכנה מיידית.', en: 'No immediate danger.' },
    action: { he: 'התנעה בעזרת כבלים/בוסטר, ובדיקת מצבר ואלטרנטור.', en: 'Jump-start, then test battery and alternator.' },
  },
  {
    id: 'fuelPumpWeak', parts: ['fuelTank', 'fuelInjector'], focus: 'fuelTank:0', view: 'vehicle', flows: ['fuel'], drive: true,
    name: { he: 'משאבת דלק חלשה', en: 'Weak fuel pump' },
    cause: { he: 'משאבה שחוקה או מסנן סתום.', en: 'A worn pump or clogged filter.' },
    symptoms: { he: 'בגז מלא המנוע "נחנק" – ההספק מוגבל.', en: 'At full throttle the engine stumbles – power is capped.' },
    risk: { he: 'תערובת דלה בעומס.', en: 'Lean mixture under load.' },
    action: { he: 'לבדוק לחץ דלק ומסנן.', en: 'Check fuel pressure and filter.' },
  },
  {
    id: 'exhaustLeak', parts: ['exhaustManifold', 'exhaustSystem'], focus: 'exhaustManifold:0', view: 'vehicle', flows: ['exhaust'],
    name: { he: 'דליפת פליטה (סעפת סדוקה)', en: 'Exhaust leak (cracked manifold)' },
    cause: { he: 'סדק מחום או אטם שנשרף.', en: 'A heat crack or burnt gasket.' },
    symptoms: { he: 'רעש נקישות בסרק, גזים יוצאים בתא המנוע.', en: 'Ticking noise at idle, gas escaping in the engine bay.' },
    risk: { he: 'גזי פליטה (CO) עלולים לחדור לתא הנוסעים.', en: 'Exhaust gas (CO) may enter the cabin.' },
    action: { he: 'לתקן בהקדם.', en: 'Repair soon.' },
  },
  {
    id: 'refrigerantLeak', parts: ['acCompressor', 'acCondenser', 'acEvaporator', 'acLines'], focus: 'acCondenser:0', view: 'vehicle', flows: ['ac'],
    leak: { fluid: 'refrigerant', at: [2.03, 0.5, -0.3], color: '#e0f2fe', ratePerMin: 1.5 },
    name: { he: 'דליפת גז מזגן', en: 'Refrigerant leak' },
    cause: { he: 'קונדנסר מחורר מאבנים או אטם O-ring.', en: 'A condenser holed by stones, or an O-ring.' },
    symptoms: { he: 'המזגן נושב חמים יותר ויותר; בלחץ נמוך המדחס מפסיק להיכנס.', en: 'AC blows warmer and warmer; at low pressure the compressor stops engaging.' },
    risk: { he: 'אין סכנה לנסיעה; פליטת גז לאטמוספרה.', en: 'No driving risk; refrigerant released to the atmosphere.' },
    action: { he: 'איתור דליפה ומילוי במוסך מוסמך.', en: 'Leak test and recharge at a certified shop.' },
  },
]

/* 4x4 layout: drop faults of parts it does not have, and move leak points to where its parts are */
if (IS_4X4) {
  const drop = ['gearOilLeak', 'cvBootTorn', 'refrigerantLeak']
  const at: Partial<Record<string, [number, number, number]>> = { oilLeak: [0.95, 0.6, 0.05], coolantLeak: [1.47, 0.76, 0.2], waterPumpFail: [1.18, 0.85, 0.12], brakeFluidLeak: [1.05, 0.3, -0.6] }
  const keep = FAULTS.filter((f) => !drop.includes(f.id)).map((f) => (f.leak && at[f.id] ? { ...f, leak: { ...f.leak, at: at[f.id]! } } : f))
  FAULTS.splice(0, FAULTS.length, ...keep)
}

export const faultsFor = (type: string) => FAULTS.filter((f) => f.parts.includes(type))
export const FAULT_BY_ID: Record<FaultId, FaultDef> = Object.fromEntries(FAULTS.map((f) => [f.id, f])) as Record<FaultId, FaultDef>
