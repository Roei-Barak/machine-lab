/**
 * Workshop data: engines that can be swapped, cars (chassis) they go into, and maintenance procedures.
 * Every number carries provenance (published / derived / estimated) with a source id.
 */
import { pub, est, der, type Sourced, type L10n, type SourceRef } from '../machines/types'
import { SUZUKI_SWIFT_K12C } from '../machines/suzuki-swift-k12c'
import { SUZUKI_VITARA_K14C } from '../machines/suzuki-vitara-k14c'
import { SUZUKI_JIMNY_K15B } from '../machines/suzuki-jimny-k15b'
import type { VehicleProfile } from '../machines/types'

export const SOURCES: SourceRef[] = [
  { id: 'wiki-dynamic-force', title: 'Wikipedia — Toyota Dynamic Force engine (M20A-FKS: 125 kW @ 6,600, 202 N·m @ 4,800; secondary)', url: 'https://en.wikipedia.org/wiki/Toyota_Dynamic_Force_engine', accessed: '2026-12-02' },
  { id: 'carexpert-corolla', title: 'CarExpert — Corolla SX 2.0 (M20A-FKS, bore 80.5, stroke 97.6 mm)', url: 'https://www.carexpert.com.au/toyota/corolla/2020/sx/powertrain-and-performance', accessed: '2026-12-02' },
  { id: 'vw-gti-mk8', title: 'Volkswagen Newsroom — Golf GTI Mk8 engine (EA888 evo4: 180 kW @ 5,000–6,500, 370 N·m @ 1,600–4,300)', url: 'https://volkswagen-newsroom.com/en/the-new-golf-gti-international-media-drive-6282/engine-of-the-new-golf-gti-6285', accessed: '2026-12-02' },
  { id: 'carexpert-c200', title: 'CarExpert — Mercedes C 200 (W206): 150 kW @ 5,800, 300 N·m @ 1,800', url: 'https://www.carexpert.com.au/mercedes-benz/c-class/2025/base/powertrain-and-performance', accessed: '2026-12-02' },
  { id: 'autodata-c200', title: 'auto-data.net — C 200 (W206) M 254.915, 300 N·m @ 1,800–4,000, 5,800–6,100 rpm', url: 'https://www.auto-data.net/en/compare&carId1=42344&carId2=&carId3=', accessed: '2026-12-02' },
  { id: 'thedrive-mustang', title: 'The Drive — 2024 Mustang GT: 486 hp @ 7,250, 418 lb-ft @ 4,900 (5.0 Coyote V8)', url: 'https://www.thedrive.com/car-reviews/2024-ford-mustang-gt-first-drive-review-specs-price-options-impressions', accessed: '2026-12-02' },
  { id: 'jimny-manual-oil', title: 'Suzuki Jimny owner’s manual (manualslib) — changing engine oil and filter, drain plug 35 N·m', url: 'https://www.manualslib.com/manual/1659456/Suzuki-Jimny.html?page=345', accessed: '2026-12-02' },
  { id: 'swift-manual-filter', title: 'Suzuki Swift owner’s manual (manualslib) — oil filter 3/4 turn or 14 N·m', url: 'https://www.manualslib.com/manual/2191333/Suzuki-Swift.html?page=141', accessed: '2026-12-02' },
  { id: 'suzuki-manual-run', title: 'Suzuki owner’s manual (manualsonline) — run 5 min, check leaks, wait 5 min, recheck level', url: 'https://cellphone.manualsonline.com/manuals/mfg/suzuki/9901166j2203e.html?p=219', accessed: '2026-12-02' },
  { id: 'cararac-jimny', title: 'Cararac — Jimny A6G 1.5 (incl. Israel market): 3.6 L service fill, filter 0.2 L, 10,000 km / 6 months', url: 'https://cararac.com/engine_oil/suzuki/jimny.html', accessed: '2026-12-02' },
  { id: 'jimny-owner-blog', title: 'Jimny owner’s service schedule (blog, secondary): 3.6 L with filter, 0W-16/0W-20/5W-30, coolant 5.0 L MT', url: 'https://jimny.joker.art.pl/en/service-schedule', accessed: '2026-12-02' },
  { id: 'suzuki-service-diff', title: 'Suzuki service manual excerpt (Scribd) — fill differential to bottom of filler hole, 23 N·m plug, sealant', url: 'https://www.scribd.com/document/582150162/Oils', accessed: '2026-12-02' },
  { id: 'mymotorlist', title: 'mymotorlist — engine weights M20A 98.1 kg, M254 135 kg (secondary, unverified)', url: 'https://mymotorlist.com/engines/toyota/m20a-fks/', accessed: '2026-12-02' },
]

export type Layout = 'transverse' | 'longitudinal'
export interface Engine {
  id: string
  name: L10n
  code: string
  maker: string
  config: 'I4' | 'V8'
  aspiration: 'na' | 'turbo'
  litres: number
  layouts: Layout[]
  peakPower: Sourced<{ kw: number; rpm: number }>
  peakTorque: Sourced<{ nm: number; rpm: number }>
  curve: Sourced<[number, number][]>
  redline: Sourced<number>
  mass: Sourced<number>
  from: L10n
}

const tAt = (kw: number, rpm: number) => Math.round(((kw * 1000) / ((rpm * 2 * Math.PI) / 60)) * 10) / 10
const SHAPE = (pts: string): L10n => ({ he: `צורת העקומה משוערת; עוברת דרך הנקודות המפורסמות (${pts})`, en: `Curve shape estimated; passes the published points (${pts})` })

function fromProfile(p: VehicleProfile, id: string, maker: string, layouts: Layout[], mass: number): Engine {
  const e = p.engine
  return {
    id, name: { he: `${maker} ${e.code.v}`, en: `${maker} ${e.code.v}` }, code: e.code.v, maker, config: 'I4', aspiration: e.aspiration,
    litres: Math.round(((Math.PI / 4) * e.bore.v ** 2 * e.stroke.v * 4 * 1000) * 10) / 10, layouts,
    peakPower: e.peakPower, peakTorque: e.peakTorque, curve: e.torqueCurve, redline: e.redline,
    mass: est(mass, { he: 'משקל מנוע לא פורסם; הערכה', en: 'Engine mass not published; estimate' }), from: p.short,
  }
}

export const ENGINES: Engine[] = [
  fromProfile(SUZUKI_SWIFT_K12C, 'k12c', 'Suzuki', ['transverse'], 75),
  fromProfile(SUZUKI_JIMNY_K15B, 'k15b', 'Suzuki', ['transverse', 'longitudinal'], 85),
  fromProfile(SUZUKI_VITARA_K14C, 'k14c', 'Suzuki', ['transverse'], 95),
  {
    id: 'm20a', name: { he: 'טויוטה M20A-FKS (קורולה 2.0)', en: 'Toyota M20A-FKS (Corolla 2.0)' }, code: 'M20A-FKS', maker: 'Toyota', config: 'I4', aspiration: 'na', litres: 2.0, layouts: ['transverse'],
    peakPower: pub({ kw: 125, rpm: 6600 }, 'wiki-dynamic-force'), peakTorque: pub({ nm: 202, rpm: 4800 }, 'wiki-dynamic-force'),
    curve: est([[0, 0], [800, 140], [2000, 172], [3500, 192], [4800, 202], [6000, 190], [6600, tAt(125, 6600)], [6900, 160], [7100, 0]], SHAPE('202 @ 4,800; 125 kW @ 6,600')),
    redline: est(6900), mass: est(98, { he: 'מקור משני לא מאומת (98.1 ק״ג)', en: 'Unverified secondary source (98.1 kg)' }), from: { he: 'טויוטה קורולה', en: 'Toyota Corolla' },
  },
  {
    id: 'm254', name: { he: 'מרצדס M254 1.5 טורבו (C 200)', en: 'Mercedes M254 1.5 turbo (C 200)' }, code: 'M 254.915', maker: 'Mercedes-Benz', config: 'I4', aspiration: 'turbo', litres: 1.5, layouts: ['longitudinal'],
    peakPower: pub({ kw: 150, rpm: 5800 }, 'carexpert-c200'), peakTorque: pub({ nm: 300, rpm: 1800 }, 'autodata-c200', { he: '300 נ״מ ב-1,800–4,000', en: '300 N·m across 1,800–4,000' }),
    curve: est([[0, 0], [800, 170], [1800, 300], [4000, 300], [5800, tAt(150, 5800)], [6100, tAt(150, 6100)], [6400, 200], [6600, 0]], SHAPE('300 @ 1,800–4,000; 150 kW @ 5,800–6,100; בלי תוספת המנוע החשמלי 48V')),
    redline: est(6400), mass: est(135, { he: 'מקור משני לא מאומת', en: 'Unverified secondary source' }), from: { he: 'מרצדס C 200 (W206)', en: 'Mercedes C 200 (W206)' },
  },
  {
    id: 'ea888', name: { he: 'פולקסווגן EA888 evo4 2.0 TSI (גולף GTI)', en: 'VW EA888 evo4 2.0 TSI (Golf GTI)' }, code: 'EA888 evo4', maker: 'Volkswagen', config: 'I4', aspiration: 'turbo', litres: 2.0, layouts: ['transverse'],
    peakPower: pub({ kw: 180, rpm: 5000 }, 'vw-gti-mk8', { he: '180 קו״ט ב-5,000–6,500', en: '180 kW across 5,000–6,500' }), peakTorque: pub({ nm: 370, rpm: 1600 }, 'vw-gti-mk8', { he: '370 נ״מ ב-1,600–4,300', en: '370 N·m across 1,600–4,300' }),
    curve: est([[0, 0], [800, 200], [1600, 370], [4300, 370], [5000, tAt(180, 5000)], [6500, tAt(180, 6500)], [6700, 230], [6900, 0]], SHAPE('370 @ 1,600–4,300; 180 kW @ 5,000–6,500')),
    redline: est(6700), mass: est(140), from: { he: 'פולקסווגן גולף GTI', en: 'VW Golf GTI' },
  },
  {
    id: 'coyote', name: { he: 'פורד Coyote 5.0 V8 (מוסטנג GT)', en: 'Ford Coyote 5.0 V8 (Mustang GT)' }, code: 'Coyote Gen 4', maker: 'Ford', config: 'V8', aspiration: 'na', litres: 5.0, layouts: ['longitudinal'],
    peakPower: pub({ kw: 362, rpm: 7250 }, 'thedrive-mustang', { he: '486 כ״ס עם מפלט אקטיבי', en: '486 hp with active exhaust' }), peakTorque: pub({ nm: 567, rpm: 4900 }, 'thedrive-mustang', { he: '418 ליברה-רגל', en: '418 lb-ft' }),
    curve: est([[0, 0], [800, 380], [2500, 490], [4900, 567], [6000, 540], [7250, tAt(362, 7250)], [7500, 440], [7700, 0]], SHAPE('567 @ 4,900; 362 kW @ 7,250')),
    redline: est(7500), mass: est(200, { he: 'משקל לא פורסם במקור שנבדק; הערכה', en: 'Mass not in the checked source; estimate' }), from: { he: 'פורד מוסטנג GT 2024', en: '2024 Ford Mustang GT' },
  },
]
export const ENGINE_BY_ID = Object.fromEntries(ENGINES.map((e) => [e.id, e]))

export interface Car {
  id: string
  name: L10n
  profile: VehicleProfile
  stockEngine: string
  layout: Layout
  drive: 'fwd' | 'rwd'
  /** share of static weight on the driven axle */
  drivenAxleShare: Sourced<number>
  gearboxRating: Sourced<number>
  photos: string
}

export const CARS: Car[] = [
  { id: 'swift', name: SUZUKI_SWIFT_K12C.short, profile: SUZUKI_SWIFT_K12C, stockEngine: 'k12c', layout: 'transverse', drive: 'fwd',
    drivenAxleShare: est(0.61, { he: 'חלוקת משקל לא פורסמה; טיפוסי להנעה קדמית', en: 'Weight split not published; typical FWD' }),
    gearboxRating: der(190, { he: 'הוערך לפי יכולת המצמד (כ-1.6 × מומנט שיא)', en: 'From estimated clutch capacity (≈1.6 × peak torque)' }), photos: SUZUKI_SWIFT_K12C.id },
  { id: 'vitara', name: SUZUKI_VITARA_K14C.short, profile: SUZUKI_VITARA_K14C, stockEngine: 'k14c', layout: 'transverse', drive: 'fwd',
    drivenAxleShare: est(0.6, { he: 'חלוקת משקל לא פורסמה; טיפוסי להנעה קדמית', en: 'Weight split not published; typical FWD' }),
    gearboxRating: der(350, { he: 'הוערך לפי יכולת המצמד', en: 'From estimated clutch capacity' }), photos: SUZUKI_VITARA_K14C.id },
  { id: 'jimny', name: SUZUKI_JIMNY_K15B.short, profile: SUZUKI_JIMNY_K15B, stockEngine: 'k15b', layout: 'longitudinal', drive: 'rwd',
    drivenAxleShare: est(0.45, { he: 'במצב 2H הנעה אחורית; חלוקת משקל לא פורסמה', en: '2H is rear drive; weight split not published' }),
    gearboxRating: der(210, { he: 'הוערך לפי יכולת המצמד', en: 'From estimated clutch capacity' }), photos: SUZUKI_JIMNY_K15B.id },
]
export const CAR_BY_ID = Object.fromEntries(CARS.map((c) => [c.id, c]))

/* ---------------- maintenance ---------------- */

export type PartId = 'sump' | 'plug' | 'filter' | 'filler' | 'dipstick' | 'gearbox' | 'gearplug' | 'radiator' | 'coolcap' | 'airbox' | 'brake' | 'plugs'
export interface ProcStep { title: L10n; body: L10n; focus: PartId[]; anim?: 'drain' | 'filterOff' | 'filterOn' | 'plugIn' | 'fill' | 'dipstick' | 'gearDrain' | 'gearFill' | 'coolant' | 'airbox' | 'pads' | 'spark'; value?: { label: L10n; f: Sourced<string> } }
export interface Procedure { id: string; name: L10n; interval?: { label: L10n; f: Sourced<string> }; tools: L10n; steps: ProcStep[]; caveat?: L10n }

const L = (he: string, en: string): L10n => ({ he, en })

export const PROCEDURES: Record<string, Procedure[]> = {
  jimny: [
    {
      id: 'oil', name: L('החלפת שמן מנוע ומסנן', 'Engine oil and filter change'),
      interval: { label: L('מרווח (כולל שוק ישראלי)', 'Interval (incl. Israel market)'), f: pub('10,000 km / 6 months', 'cararac-jimny') },
      tools: L('מפתח לבורג הניקוז, מפתח מסנן, מגש ניקוז, משפך, אטם חדש לבורג, מסנן חדש, מפתח מומנט', 'Drain-plug spanner, filter wrench, drain pan, funnel, new plug washer, new filter, torque wrench'),
      steps: [
        { title: L('מחממים ופותחים את מכסה המילוי', 'Warm up and open the filler cap'), focus: ['filler'], body: L('לפי ספר הרכב, מנקזים כשהמנוע עדיין חם, אבל מחכים שבורג הניקוז יתקרר מספיק כדי לגעת בו. פותחים את מכסה מילוי השמן כדי שהשמן יזרום חופשי.', 'Per the owner’s manual, drain while the engine is still warm, but wait until the drain plug is cool enough to touch. Remove the oil filler cap so the oil flows freely.') },
        { title: L('מגש ופתיחת בורג הניקוז', 'Pan and drain plug out'), focus: ['sump', 'plug'], anim: 'drain', body: L('מניחים מגש ניקוז מתחת לבורג, פותחים אותו במפתח ומנקזים את השמן הישן.', 'Place a drain pan under the plug, remove it with a spanner and let the old oil drain.') },
        { title: L('פירוק המסנן הישן', 'Remove the old filter'), focus: ['filter'], anim: 'filterOff', body: L('משחררים את המסנן במפתח מסנן. מעט שמן יטפטף.', 'Loosen the filter with a filter wrench. Some oil will drip.') },
        { title: L('התקנת מסנן חדש', 'Fit the new filter'), focus: ['filter'], anim: 'filterOn', body: L('מורחים שמן נקי על אטם הגומי, מבריגים ביד עד המגע, ואז מהדקים בעוד שלושה רבעי סיבוב.', 'Smear clean oil on the rubber gasket, screw on by hand to contact, then tighten a further three-quarter turn.'), value: { label: L('הידוק המסנן', 'Filter tightening'), f: der('3/4 turn or 14 N·m', { he: 'הערך מספר הרכב של סוויפט; לבדוק בספר של הג׳ימני', en: 'Value from the Swift manual; verify in the Jimny manual' }, 'swift-manual-filter') } },
        { title: L('החזרת בורג הניקוז', 'Refit the drain plug'), focus: ['plug'], anim: 'plugIn', body: L('מנגבים את הבורג, מחליפים אטם, ומהדקים במפתח מומנט.', 'Wipe the plug, fit a new washer and tighten with a torque wrench.'), value: { label: L('מומנט בורג ניקוז', 'Drain plug torque'), f: pub('35 N·m', 'jimny-manual-oil') } },
        { title: L('מילוי שמן חדש', 'Fill with new oil'), focus: ['filler'], anim: 'fill', body: L('ממלאים דרך המשפך. סוג השמן לפי ספר הרכב.', 'Fill through a funnel. Oil grade per the owner’s manual.'), value: { label: L('כמות עם מסנן / צמיגות', 'Capacity with filter / viscosity'), f: pub('3.6 L · 0W-16 / 0W-20 / 5W-30', 'cararac-jimny', { he: 'הצמיגויות ממקור משני (בלוג בעלים)', en: 'Viscosities from a secondary owner blog' }) } },
        { title: L('הנעה, בדיקת דליפות ומדיד', 'Run, leak check and dipstick'), focus: ['dipstick', 'plug', 'filter'], anim: 'dipstick', body: L('מניעים ובודקים דליפות סביב המסנן והבורג לפחות 5 דקות, מכבים, מחכים כ-5 דקות ובודקים במדיד שהמפלס בין MIN ל-MAX.', 'Run the engine and check for leaks at the filter and plug for at least 5 minutes, stop, wait about 5 minutes and check the dipstick is between MIN and MAX.') },
      ],
    },
    {
      id: 'gear', name: L('שמן גיר ידני / דיפרנציאל', 'Manual gearbox / differential oil'),
      tools: L('מפתח, מגש, משאבת מילוי ידנית, חומר איטום להברגות', 'Spanner, pan, hand pump, thread sealant'),
      steps: [
        { title: L('קודם פותחים את פקק המילוי', 'Open the filler plug first'), focus: ['gearbox', 'gearplug'], body: L('בגיר ובדיפרנציאל אין מדיד. פותחים קודם את פקק המילוי, כדי לוודא שאפשר למלא אחרי שמרוקנים.', 'There is no dipstick. Open the filler plug first so you know you can refill after draining.') },
        { title: L('ניקוז', 'Drain'), focus: ['gearplug'], anim: 'gearDrain', body: L('פותחים את פקק הניקוז ומרוקנים.', 'Remove the drain plug and drain.') },
        { title: L('איטום והידוק', 'Seal and tighten'), focus: ['gearplug'], body: L('במדריך השירות של סוזוקי מורחים חומר איטום על הברגת הפקק ומהדקים למומנט.', 'Suzuki’s service manual applies sealant to the plug thread and tightens to torque.'), value: { label: L('מומנט פקק ניקוז דיפרנציאל', 'Differential drain plug torque'), f: der('23 N·m', { he: 'מקטע ממדריך שירות סוזוקי; הדגם לא מזוהה בוודאות', en: 'Suzuki service-manual excerpt; model not identified with certainty' }, 'suzuki-service-diff') } },
        { title: L('מילוי עד תחתית פתח המילוי', 'Fill to the bottom of the filler hole'), focus: ['gearplug'], anim: 'gearFill', body: L('שואבים שמן חדש עד שהוא מגיע לתחתית פתח המילוי ומתחיל לגלוש, וסוגרים.', 'Pump in new oil until it reaches the bottom of the filler hole and starts to spill, then close.'), value: { label: L('כמות שמן גיר', 'Gear oil quantity'), f: est('—', { he: 'לא נמצא מקור לג׳ימני JB74', en: 'No source found for the JB74' }) } },
      ],
    },
    {
      id: 'coolant', name: L('נוזל קירור', 'Coolant'),
      tools: L('מגש, משפך, נוזל קירור לפי היצרן', 'Pan, funnel, coolant per maker spec'),
      steps: [
        { title: L('רק במנוע קר', 'Engine cold only'), focus: ['coolcap', 'radiator'], body: L('לעולם לא פותחים מכסה רדיאטור חם: המערכת בלחץ והנוזל רותח.', 'Never open a hot radiator cap: the system is pressurised and the coolant is boiling hot.') },
        { title: L('ניקוז ומילוי', 'Drain and refill'), focus: ['radiator'], anim: 'coolant', body: L('מנקזים מברז הרדיאטור, ממלאים עד המפלס, ומוציאים אוויר לפי ספר השירות.', 'Drain from the radiator tap, refill to level and bleed air per the service manual.'), value: { label: L('נפח המערכת (ידני)', 'System capacity (manual)'), f: der('5.0 L', { he: 'מקור משני: בלוג בעלים', en: 'Secondary source: owner blog' }, 'jimny-owner-blog') } },
      ],
    },
    {
      id: 'air', name: L('מסנן אוויר', 'Air filter'), tools: L('מברג, מסנן חדש', 'Screwdriver, new filter'),
      steps: [
        { title: L('פתיחת בית המסנן', 'Open the airbox'), focus: ['airbox'], anim: 'airbox', body: L('משחררים את התפסים, מוציאים את המסנן ובודקים אותו מול האור.', 'Release the clips, lift out the element and check it against the light.') },
        { title: L('החלפה וסגירה', 'Replace and close'), focus: ['airbox'], body: L('מכניסים מסנן חדש באותו כיוון וסוגרים את התפסים עד הסוף, כדי שלא ייכנס אוויר לא מסונן.', 'Fit the new element the same way round and close all clips so no unfiltered air gets in.') },
      ],
      caveat: L('מרווח ההחלפה לא אומת במקור.', 'Replacement interval not verified in a source.'),
    },
    {
      id: 'brakes', name: L('רפידות בלם קדמיות', 'Front brake pads'), tools: L('מגבה, חמור, מפתח גלגלים, מפתחות, לוחץ בוכנה', 'Jack, axle stand, wheel brace, spanners, piston press'),
      steps: [
        { title: L('הרמה ופירוק גלגל', 'Lift and remove the wheel'), focus: ['brake'], body: L('מרימים ומניחים על חמור, לעולם לא עובדים מתחת לרכב שעומד רק על מגבה.', 'Lift and support on a stand; never work under a car held only by a jack.') },
        { title: L('פירוק קליפר והחלפת רפידות', 'Caliper off, pads out'), focus: ['brake'], anim: 'pads', body: L('משחררים את הקליפר, לוחצים את הבוכנה אחורה, מחליפים רפידות ובודקים את עובי הדיסק.', 'Unbolt the caliper, push the piston back, swap the pads and check disc thickness.') },
        { title: L('הרכבה ובדיקה', 'Refit and test'), focus: ['brake'], body: L('מרכיבים, לוחצים על הדוושה כמה פעמים עד שהיא קשה, לפני שנוסעים.', 'Refit and pump the pedal until firm before driving.') },
      ],
      caveat: L('מומנטי הקליפר והגלגל לא נמצאו במקור לג׳ימני. השלבים כלליים.', 'Caliper and wheel torques not found in a source for the Jimny. Steps are generic.'),
    },
  ],
}

import { setEngineMassLookup } from './sim'
setEngineMassLookup((id) => ENGINE_BY_ID[id]?.mass.v ?? 0)
