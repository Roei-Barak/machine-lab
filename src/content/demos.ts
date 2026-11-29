import type { L } from './catalog'
import { SPEC } from '../machines/spec'
import { COMPONENT_BY_TYPE, defaultInstance } from './catalog'
import type { AppState } from '../state/store'

export interface DemoStep {
  caption: L
  dur: number // seconds (real time)
  mode?: 'bench' | 'drive'
  patch?: Partial<AppState>
  hold?: { throttle?: boolean; brake?: boolean; steer?: boolean }
  focus?: string // part id to frame
  tight?: boolean
}
export interface Demo { steps: DemoStep[]; keep?: string[]; loop?: boolean; loopFrom?: number }

const ENGINE_MOVING = ['piston', 'connectingRod', 'crankshaft', 'flywheel', 'camshaft', 'intakeValve', 'exhaustValve', 'timingChain', 'sparkPlug', 'fuelInjector']
const DRIVELINE = ['clutch', 'gearSet', 'synchronizer', 'finalDrive', 'differential', 'halfShaft', 'wheel', 'flywheel', 'crankshaft']
const flowsOnly = (k: Partial<AppState['flows']>): AppState['flows'] => ({ intake: false, exhaust: false, oil: false, coolant: false, fuel: false, power: false, gearOil: false, ac: false, ...k } as AppState['flows'])

const benchRun = (rpm = 800, timeScale = 0.02): Partial<AppState> => ({
  viewLevel: 'engine', running: true, rpm, timeScale, blockOpacity: 0.12, shells: true, exploded: false, showFlow: true,
})
const driveSetup = (extra: Partial<AppState> = {}): Partial<AppState> => ({
  viewLevel: 'drivetrain', shells: false, transmission: 'manual', clutchAssist: true, timeScale: 1, followCar: true, ...extra,
})

const engineCycleDemo = (focus: string, keep: string[]): Demo => ({
  keep,
  steps: [
    { mode: 'bench', patch: { ...benchRun(), selectedCylinder: 1, flows: flowsOnly({ intake: true, exhaust: true }) }, focus, dur: 6,
      caption: { he: 'המנוע בסרק (800 סל״ד) בהילוך איטי פי 50. עקבו אחרי צילינדר 1.', en: 'Engine idling (800 rpm) slowed 50×. Follow cylinder 1.' } },
    { patch: { timeScale: 0.005 }, dur: 9,
      caption: { he: 'פי 200 לאט יותר: יניקה (כחול) ← דחיסה (סגול) ← ניצוץ (ירוק) ← עבודה (כתום) ← פליטה (אפור).', en: '200× slower: intake (blue) → compression (purple) → spark (green) → power (orange) → exhaust (grey).' } },
    { patch: { timeScale: 0.02, selectedCylinder: null }, dur: 6,
      caption: { he: 'כל ארבעת הצילינדרים: בכל רגע יש בדיוק צילינדר אחד במהלך עבודה – סדר הצתה 1-3-4-2.', en: 'All four cylinders: at any moment exactly one is on its power stroke – firing order 1-3-4-2.' } },
    { patch: { rpm: 6000, timeScale: 0.005 }, dur: 6,
      caption: { he: '6,000 סל״ד – אותו מחזור, פי 7.5 יותר פעמים בשנייה (מוצג פי 200 לאט).', en: '6,000 rpm – same cycle, 7.5× more often per second (shown 200× slower).' } },
  ],
  loop: true,
})

export const DEMOS: Record<string, Demo> = {
  piston: engineCycleDemo('piston:1', ENGINE_MOVING),
  connectingRod: engineCycleDemo('connectingRod:1', ENGINE_MOVING),
  crankshaft: engineCycleDemo('crankshaft:0', ENGINE_MOVING),
  sparkPlug: engineCycleDemo('sparkPlug:1', ENGINE_MOVING),
  fuelInjector: engineCycleDemo('fuelInjector:1', [...ENGINE_MOVING, 'intakeManifold']),

  camshaft: {
    keep: ['camshaft', 'intakeValve', 'exhaustValve', 'timingChain', 'crankshaft', 'piston', 'connectingRod'],
    steps: [
      { mode: 'bench', patch: { ...benchRun(800, 0.02), flows: flowsOnly({}) }, focus: 'camshaft:intake', dur: 7,
        caption: { he: 'הזיזים דוחפים את השסתומים. גל הזיזים מסתובב בחצי ממהירות גל הארכובה.', en: 'Lobes push the valves open. The camshaft turns at half crankshaft speed.' } },
      { focus: 'timingChain:0', dur: 7, caption: { he: 'שרשרת התזמון: גלגל השיניים העליון גדול פי 2 – לכן יחס 2:1.', en: 'Timing chain: the upper sprocket is twice as large – hence 2:1.' } },
      { focus: 'intakeValve:1a', patch: { timeScale: 0.005 }, dur: 9, caption: { he: 'שסתום יניקה נפתח בסוף הפליטה ונסגר אחרי BDC; הקפיץ סוגר אותו.', en: 'The intake valve opens near the end of exhaust and closes after BDC; the spring closes it.' } },
    ],
    loop: true,
  },
  intakeValve: { keep: ['intakeValve', 'exhaustValve', 'camshaft', 'piston'], steps: [], loop: true },
  exhaustValve: { keep: ['intakeValve', 'exhaustValve', 'camshaft', 'piston'], steps: [], loop: true },
  timingChain: { keep: ['timingChain', 'camshaft', 'crankshaft'], steps: [], loop: true },

  clutch: {
    keep: ['clutch', 'flywheel', 'gearSet', 'crankshaft'],
    steps: [
      { mode: 'drive', patch: driveSetup({ gear: 0, clutchPedal: 0, throttle: 0.15, flows: flowsOnly({ power: true }) }), hold: { throttle: true }, focus: 'clutch:0', dur: 6,
        caption: { he: 'מצמד משוחרר: לוחית הלחץ מהדקת את דיסקת המצמד לגלגל התנופה – הם מסתובבים יחד.', en: 'Clutch released: the pressure plate clamps the disc to the flywheel – they turn together.' } },
      { patch: { clutchPedal: 1 }, hold: { throttle: true }, dur: 6,
        caption: { he: 'לוחצים על הדוושה: הלוחית מתרחקת, הדיסקה משתחררת ומאטה – המנוע מנותק מתיבת ההילוכים.', en: 'Pedal pressed: the plate backs off, the disc is freed and slows – the engine is disconnected from the gearbox.' } },
      { patch: { gear: 1, clutchPedal: 0, throttle: 0.35 }, hold: { throttle: true }, dur: 7,
        caption: { he: 'הילוך 1 ושחרור הדרגתי: הדיסקה מחליקה, ואז ננעלת – הכוח עובר לגלגלים (צהוב).', en: 'First gear, gradual release: the disc slips, then locks – power flows to the wheels (yellow).' } },
      { patch: { throttle: 0, brake: 0.6, gear: 0 }, hold: { brake: true }, dur: 4, caption: { he: 'עצירה.', en: 'Stopping.' } },
    ],
    loop: true,
  },

  gearSet: {
    keep: DRIVELINE,
    steps: [
      { mode: 'drive', patch: driveSetup({ gear: 1, throttle: 0.55, steer: 0, flows: flowsOnly({ power: true }) }), hold: { throttle: true }, focus: 'gearSet:0', dur: 5,
        caption: { he: `הילוך 1 (${SPEC.gear(1)}:1): גלגל שיניים קטן מסובב גדול – הרבה מומנט, מהירות נמוכה.`, en: `1st (${SPEC.gear(1)}:1): a small gear drives a big one – lots of torque, low speed.` } },
      { patch: { gear: 2 }, hold: { throttle: true }, dur: 4, caption: { he: `הילוך 2 (${SPEC.gear(2)}:1): השרוול זז אל גלגל השיניים הבא. הסל״ד יורד.`, en: `2nd (${SPEC.gear(2)}:1): the sleeve slides to the next gear. RPM drops.` } },
      { patch: { gear: 3 }, hold: { throttle: true }, dur: 4, caption: { he: `הילוך 3 (${SPEC.gear(3)}:1). שימו לב: כל זוגות גלגלי השיניים תמיד משולבים ומסתובבים – רק אחד "נעול" לגל.`, en: `3rd (${SPEC.gear(3)}:1). Note: every gear pair is always meshed and spinning – only one is locked to the shaft.` } },
      { patch: { gear: 4 }, hold: { throttle: true }, dur: 4, caption: { he: `הילוך 4 (${SPEC.gear(4)}:1): קרוב ל-1:1.`, en: `4th (${SPEC.gear(4)}:1): close to 1:1.` } },
      { patch: { gear: 5, throttle: 0.4 }, hold: { throttle: true }, dur: 5, caption: { he: `הילוך 5 (${SPEC.gear(5)}:1, "אוברדרייב"): גל היציאה מהיר מגל הכניסה.`, en: `5th (${SPEC.gear(5)}:1, overdrive): the output shaft turns faster than the input.` } },
      { patch: { throttle: 0, brake: 0.8, gear: 0 }, hold: { brake: true }, dur: 5, caption: { he: 'בלימה וסרק.', en: 'Braking, neutral.' } },
    ],
    loop: true,
  },

  differential: {
    keep: ['differential', 'finalDrive', 'halfShaft', 'gearSet', 'synchronizer'],
    steps: [
      { mode: 'drive', patch: driveSetup({ gear: 2, throttle: 0.22, steer: 0, flows: flowsOnly({ power: true }) }), hold: { throttle: true, steer: true }, focus: 'differential:0', dur: 6,
        caption: { he: 'נסיעה ישרה: שני הגלגלים באותה מהירות. גלגלי הלוויין ("עכביש") מסתובבים עם הבית אבל לא סביב הציר שלהם.', en: 'Straight: both wheels at the same speed. Spider gears ride with the case but don’t spin on their pin.' } },
      { patch: { steer: 0.6, throttle: 0.16 }, hold: { throttle: true, steer: true }, dur: 8,
        caption: { he: 'פנייה שמאלה: הגלגל החיצוני (ימין) עובר מסלול ארוך יותר ומהיר יותר. גלגלי הלוויין מתחילים להסתובב ומפצים.', en: 'Left turn: the outer (right) wheel travels farther and faster. The spider gears start to spin and compensate.' } },
      { patch: { steer: -0.6 }, hold: { throttle: true, steer: true }, dur: 8,
        caption: { he: 'פנייה ימינה: עכשיו הגלגל השמאלי מהיר. תמיד: מהירות הבית = ממוצע שני הגלגלים.', en: 'Right turn: now the left wheel is faster. Always: case speed = average of the two wheels.' } },
      { patch: { steer: 0 }, hold: { throttle: true, steer: true }, dur: 4, caption: { he: 'חזרה לישר – גלגלי הלוויין נעצרים.', en: 'Back to straight – the spiders stop spinning.' } },
    ],
    loop: true,
  },

  brakeDisc: {
    keep: ['brakeDisc', 'brakeCaliper', 'masterCylinder', 'brakeLines', 'wheel'],
    steps: [
      { mode: 'drive', patch: driveSetup({ shells: true, viewLevel: 'vehicle', xray: true, gear: 3, throttle: 0.6, flows: flowsOnly({}) }), hold: { throttle: true }, focus: 'brakeCaliper:fr', tight: false, dur: 7,
        caption: { he: 'מאיצים לכ-60 קמ״ש.', en: 'Accelerating to about 60 km/h.' } },
      { patch: { throttle: 0, brake: 0.8, gear: 0 }, hold: { brake: true }, dur: 6,
        caption: { he: 'לחיצה על הבלם: המשאבה הראשית דוחפת נוזל (אדום) בצינורות, הקליפרים לוחצים על הדיסקים, והאנרגיה הקינטית הופכת לחום.', en: 'Brake applied: the master cylinder pushes fluid (red) through the lines, calipers clamp the discs, kinetic energy becomes heat.' } },
      { patch: { brake: 0 }, dur: 2, caption: { he: 'שחרור.', en: 'Release.' } },
    ],
    loop: true,
  },

  steeringRack: {
    keep: ['steeringRack', 'steeringWheel', 'wheel', 'strut'],
    steps: [
      { mode: 'drive', patch: driveSetup({ shells: true, xray: true, viewLevel: 'vehicle', gear: 1, throttle: 0.12, steer: 0.9 }), hold: { throttle: true, steer: true }, focus: 'steeringRack:0', tight: false, dur: 6,
        caption: { he: 'ההגה מסובב גלגל שיניים שמזיז את המסרק הצידה; מוטות ההגה מסובבים את הגלגלים.', en: 'The steering wheel turns a pinion that slides the rack; tie rods turn the wheels.' } },
      { patch: { steer: -0.9 }, hold: { throttle: true, steer: true }, dur: 6,
        caption: { he: 'שימו לב (אקרמן): הגלגל הפנימי פונה בזווית חדה יותר מהחיצוני.', en: 'Notice (Ackermann): the inner wheel turns more sharply than the outer one.' } },
    ],
    loop: true,
  },

  oilPump: {
    keep: ['oilPump', 'oilPan', 'crankshaft', 'camshaft', 'connectingRod'],
    steps: [
      { mode: 'bench', patch: { ...benchRun(800, 0.1), flows: flowsOnly({ oil: true }) }, focus: 'oilPan:0', tight: false, dur: 7,
        caption: { he: 'המשאבה שואבת שמן מהקרטר, דוחפת דרך המסנן לתעלה הראשית, ומשם למסבים, לבוכנות ולגלי הזיזים.', en: 'The pump draws oil from the sump, through the filter into the main gallery, then to bearings, pistons and cams.' } },
      { patch: { rpm: 4000 }, dur: 6, caption: { he: '4,000 סל״ד: המשאבה מונעת מהמנוע, לכן הספיקה והלחץ עולים.', en: '4,000 rpm: the pump is engine-driven, so flow and pressure rise.' } },
      { patch: { rpm: 800 }, dur: 4, caption: { he: 'השמן חוזר לקרטר בכוח הכובד.', en: 'Oil drains back to the sump by gravity.' } },
    ],
    loop: true,
  },

  thermostat: {
    keep: ['thermostat', 'waterPump', 'radiator', 'engineBlock', 'cylinderHead'],
    steps: [
      { mode: 'bench', patch: { ...benchRun(1500, 0.1), viewLevel: 'vehicle', xray: true, coolantT: 30, flows: flowsOnly({ coolant: true }) }, focus: 'thermostat:0', tight: false, dur: 8,
        caption: { he: 'מנוע קר: התרמוסטט סגור, הנוזל מסתובב רק בתוך המנוע (מעקף) כדי להתחמם מהר.', en: 'Cold engine: thermostat closed, coolant circulates only inside the engine (bypass) to warm up fast.' } },
      { patch: { coolantT: 95 }, dur: 9,
        caption: { he: 'מנוע חם (~90°C): התרמוסטט נפתח, נוזל חם יוצא לרדיאטור, מתקרר ברוח וחוזר דרך המשאבה.', en: 'Hot engine (~90 °C): thermostat opens, hot coolant goes to the radiator, cools in the airflow and returns via the pump.' } },
    ],
    loop: true,
  },

  exhaustSystem: {
    keep: ['exhaustManifold', 'exhaustSystem', 'exhaustValve'],
    steps: [
      { mode: 'drive', patch: driveSetup({ shells: true, xray: true, viewLevel: 'vehicle', gear: 0, throttle: 0, flows: flowsOnly({ exhaust: true, intake: true }) }), focus: 'exhaustSystem:0', tight: false, dur: 6,
        caption: { he: 'סרק: גזי הפליטה יוצאים מהסעפת, עוברים בממיר הקטליטי ובעמעם, ויוצאים מאחור.', en: 'Idle: exhaust leaves the manifold, passes the catalytic converter and muffler, exits at the rear.' } },
      { patch: { throttle: 0.7 }, hold: { throttle: true }, dur: 5, caption: { he: 'גז: יותר אוויר נכנס ויותר גזים יוצאים – הזרימה מואצת.', en: 'Throttle: more air in, more gas out – the flow speeds up.' } },
      { patch: { throttle: 0 }, dur: 3, caption: { he: 'חזרה לסרק.', en: 'Back to idle.' } },
    ],
    loop: true,
  },

  fuelTank: {
    keep: ['fuelTank', 'fuelInjector', 'intakeManifold'],
    steps: [
      { mode: 'drive', patch: driveSetup({ shells: true, xray: true, viewLevel: 'vehicle', gear: 0, flows: flowsOnly({ fuel: true }) }), focus: 'fuelTank:0', tight: false, dur: 7,
        caption: { he: 'משאבת הדלק דוחפת דלק מהמכל לאורך הרכב אל מסילת המזרקים.', en: 'The fuel pump pushes fuel from the tank along the car to the injector rail.' } },
      { patch: { throttle: 0.8 }, hold: { throttle: true }, dur: 5, caption: { he: 'בעומס – יותר דלק בכל הזרקה.', en: 'Under load – more fuel per injection.' } },
    ],
    loop: true,
  },

  intakeManifold: {
    keep: ['intakeManifold', 'throttleBody', 'intakeValve', 'fuelInjector'],
    steps: [
      { mode: 'drive', patch: driveSetup({ shells: true, viewLevel: 'vehicle', xray: true, gear: 0, flows: flowsOnly({ intake: true }) }), focus: 'intakeManifold:0', tight: false, dur: 6,
        caption: { he: 'אוויר נכנס מקדמת הרכב, עובר בגוף המצערת ומתחלק בסעפת לארבעת הצילינדרים.', en: 'Air enters at the front, passes the throttle body and is shared by the manifold among four cylinders.' } },
      { patch: { throttle: 0.9 }, hold: { throttle: true }, dur: 5, caption: { he: 'פתיחת מצערת: יותר אוויר → ה-ECU מוסיף דלק → יותר הספק.', en: 'Throttle open: more air → ECU adds fuel → more power.' } },
      { patch: { throttle: 0 }, dur: 3, caption: { he: 'סגירה.', en: 'Close.' } },
    ],
    loop: true,
  },

  wheel: {
    keep: DRIVELINE,
    steps: [
      { mode: 'drive', patch: driveSetup({ shells: true, viewLevel: 'vehicle', gear: 2, throttle: 0.4, steer: 0.6, flows: flowsOnly({ power: true }) }), hold: { throttle: true, steer: true }, focus: 'wheel:fr', tight: false, dur: 8,
        caption: { he: 'בפנייה כל גלגל נוסע במסלול באורך שונה – ולכן במהירות שונה (מוצג בלוח הנתונים).', en: 'In a turn each wheel follows a path of different length – so it turns at a different speed (see readouts).' } },
    ],
    loop: true,
  },
}

DEMOS.acCompressor = {
  keep: ['acCompressor', 'acCondenser', 'acEvaporator', 'acLines', 'radiator'],
  steps: [
    { mode: 'bench', patch: { ...benchRun(1200, 0.1), viewLevel: 'vehicle', xray: true, acOn: false, flows: flowsOnly({ ac: true }) }, focus: 'acCompressor:0', tight: false, dur: 5,
      caption: { he: 'מזגן כבוי: המדחס לא משולב – הגלגלת מסתובבת עם הרצועה אבל הגז לא זורם.', en: 'A/C off: the compressor clutch is open – the pulley spins with the belt but nothing flows.' } },
    { patch: { acOn: true }, dur: 8,
      caption: { he: 'מזגן פועל: המדחס דוחס גז (כתום, חם) לקונדנסר שבחזית, שם החום נפלט החוצה והגז הופך לנוזל.', en: 'A/C on: the compressor pumps hot gas (orange) to the condenser at the front, where heat is dumped and it condenses.' } },
    { focus: 'acEvaporator:0', dur: 8,
      caption: { he: 'בשסתום ההתפשטות הלחץ צונח; במאייד שמאחורי הלוח הנוזל רותח בטמפ׳ נמוכה (כחול) וסופג חום מאוויר התא.', en: 'At the expansion valve pressure drops; in the evaporator behind the dash the liquid boils cold (blue), absorbing heat from cabin air.' } },
  ],
  loop: true,
}
DEMOS.pedals = {
  keep: ['pedals', 'masterCylinder', 'brakeLines', 'brakeCaliper', 'clutch', 'throttleBody'],
  steps: [
    { mode: 'drive', patch: driveSetup({ shells: true, xray: true, viewLevel: 'vehicle', gear: 0, clutchPedal: 0, throttle: 0.7, brake: 0, flows: flowsOnly({ intake: true }) }), hold: { throttle: true }, focus: 'pedals:0', tight: false, dur: 5,
      caption: { he: 'דוושת הגז (ימין): שולחת אות ל-ECU שפותח את גוף המצערת – יותר אוויר נכנס.', en: 'Throttle (right): signals the ECU, which opens the throttle body – more air flows in.' } },
    { patch: { throttle: 0, clutchPedal: 1 }, dur: 4, caption: { he: 'מצמד (שמאל): מנתק את המנוע מתיבת ההילוכים.', en: 'Clutch (left): disconnects the engine from the gearbox.' } },
    { patch: { clutchPedal: 0, brake: 0.9 }, hold: { brake: true }, dur: 5, caption: { he: 'בלם (אמצע): דוחף נוזל מהמשאבה הראשית לקליפרים (אדום).', en: 'Brake (centre): pushes fluid from the master cylinder to the calipers (red).' } },
    { patch: { brake: 0 }, dur: 2, caption: { he: 'שחרור.', en: 'Release.' } },
  ],
  loop: true,
}
DEMOS.acCondenser = DEMOS.acCompressor
DEMOS.acEvaporator = DEMOS.acCompressor
DEMOS.acLines = DEMOS.acCompressor

// share demos between closely related parts
DEMOS.synchronizer = DEMOS.gearSet
DEMOS.gearbox = DEMOS.gearSet
DEMOS.flywheel = DEMOS.clutch
DEMOS.finalDrive = DEMOS.differential
DEMOS.halfShaft = DEMOS.differential
DEMOS.brakeCaliper = DEMOS.brakeDisc
DEMOS.masterCylinder = DEMOS.brakeDisc
DEMOS.brakeLines = DEMOS.brakeDisc
DEMOS.steeringWheel = DEMOS.steeringRack
DEMOS.strut = DEMOS.steeringRack
DEMOS.oilPan = DEMOS.oilPump
DEMOS.waterPump = DEMOS.thermostat
DEMOS.radiator = DEMOS.thermostat
DEMOS.exhaustManifold = DEMOS.exhaustSystem
DEMOS.throttleBody = DEMOS.intakeManifold
DEMOS.intakeValve = { ...DEMOS.camshaft, steps: [{ ...DEMOS.camshaft.steps[0], focus: 'intakeValve:1a', patch: { ...DEMOS.camshaft.steps[0].patch, timeScale: 0.005 }, caption: DEMOS.camshaft.steps[2].caption }, DEMOS.camshaft.steps[0]] }
DEMOS.exhaustValve = DEMOS.intakeValve
DEMOS.timingChain = { ...DEMOS.camshaft, steps: [{ ...DEMOS.camshaft.steps[0], focus: 'timingChain:0', caption: DEMOS.camshaft.steps[1].caption }, DEMOS.camshaft.steps[0]] }

const ENGINE_STATIC = new Set(['engineBlock', 'cylinderHead', 'valveCover'])

/** Fallback: zoom in, ghost everything else, read the three key explanations. */
export function genericDemo(type: string): Demo {
  const info = COMPONENT_BY_TYPE[type]
  const inEngine = info && (info.system === 'engineCore' || info.system === 'valvetrain' || ENGINE_STATIC.has(type))
  const base: Partial<AppState> = inEngine ? { ...benchRun(800, 0.02) } : { viewLevel: 'vehicle' }
  const focus = defaultInstance(type)
  if (!info) return { steps: [{ caption: { he: '', en: '' }, dur: 1 }] }
  return {
    keep: [type, ...info.connects],
    steps: [
      { mode: inEngine ? 'bench' : undefined, patch: base, focus, dur: 6, caption: info.what },
      { dur: 6, caption: info.purpose },
      { dur: 8, caption: info.howSimple },
    ],
    loop: true,
  }
}
