import { der, est, pub, torqueFromPower, tyreStaticRadius, type VehicleProfile } from './types'

/**
 * Suzuki Swift GL 1.2 Dualjet 5MT (AZ, 2017–2023, Australian-market spec).
 * Chosen because its layout matches the lab scene exactly: transverse I4, FWD, 5-speed manual.
 * Everything Suzuki publishes is used as published; everything else is marked.
 */
const AU = 'suzuki-au-2017'
const NZ = 'suzuki-nz-swift'

const TYRE = '175/65R15'
const R_STATIC = tyreStaticRadius(TYRE) // 0.3043 m
const T_AT_PEAK_POWER = torqueFromPower(66, 6000) // ≈ 105.0 N·m

// Min turning radius (Japanese convention: outer front wheel centre) → equivalent bicycle angle.
const WB = 2.45, TRACK = 1.53, RMIN = 4.8
const STEER_DEG = (Math.atan(WB / (Math.sqrt(RMIN ** 2 - WB ** 2) - TRACK / 2)) * 180) / Math.PI // ≈ 36.1°

const NOTE_EST = { he: 'לא פורסם על ידי היצרן; ערך טיפוסי לרכב בגודל הזה', en: 'Not published by the maker; typical value for this class' }

export const SUZUKI_SWIFT_K12C: VehicleProfile = {
  id: 'suzuki-swift-12-5mt',
  kind: 'vehicle',
  layout: 'fwd-transverse-i4-manual',
  name: { he: 'סוזוקי סוויפט 1.2 Dualjet · ידני 5 (2017)', en: 'Suzuki Swift 1.2 Dualjet · 5MT (2017)' },
  short: { he: 'סוזוקי סוויפט 1.2', en: 'Suzuki Swift 1.2' },
  real: true,
  sources: [
    { id: AU, title: 'Suzuki Swift Mk7 Specifications (Suzuki Australia, Jul 2017)', url: 'https://australiancar.reviews/_pdfs/Suzuki_Swift_Mk7_Specifications_201707.pdf', accessed: '2026-11-29' },
    { id: NZ, title: 'Suzuki NZ — Swift specifications', url: 'https://suzuki.co.nz/Small-Cars/Specifications/Swift-3rd-gen', accessed: '2026-11-29' },
  ],
  engine: {
    code: pub('K12C Dualjet', AU),
    cylinders: 4,
    bore: pub(0.073, AU),
    stroke: pub(0.0742, AU),
    rodLength: est(0.126, { he: 'לא פורסם; נבחר יחס l/r ≈ 3.4, טיפוסי למנועים קטנים', en: 'Not published; l/r ≈ 3.4 chosen, typical of small engines' }),
    cylinderPitch: est(0.081, NOTE_EST),
    compressionRatio: pub(12.5, AU),
    peakPower: pub({ kw: 66, rpm: 6000 }, AU),
    peakTorque: pub({ nm: 120, rpm: 4400 }, AU),
    torqueCurve: est(
      [[0, 0], [700, 82], [1500, 98], [2500, 107], [3500, 115], [4400, 120], [5200, 115], [6000, Math.round(T_AT_PEAK_POWER * 10) / 10], [6500, 96], [6800, 0]],
      { he: 'צורת העקומה משוערת. היא עוברת דרך שתי נקודות מפורסמות: 120 נ״מ ב-4,400, ו-105 נ״מ ב-6,000 (נגזר מ-66 קו״ט)', en: 'Curve shape estimated; passes through two published points: 120 N·m @ 4,400 and 105 N·m @ 6,000 (derived from 66 kW)' },
    ),
    idleRpm: est(800, NOTE_EST),
    redline: est(6500, NOTE_EST),
    aspiration: 'na',
    fuelSystem: pub({ he: 'הזרקה רב-נקודתית (Dualjet: 2 מזרקים לצילינדר)', en: 'Multipoint injection (Dualjet: 2 injectors per cylinder)' }, AU),
  },
  transmission: {
    gears: pub([3.545, 1.904, 1.24, 0.914, 0.717], AU),
    reverse: pub(3.272, AU),
    finalDrive: pub(4.294, AU, { he: 'משתנה לפי שוק (למשל 4.388 בחלק מהשווקים)', en: 'Varies by market (e.g. 4.388 in some markets)' }),
  },
  chassis: {
    mass: der(870 + 75, { he: 'משקל עצמי 870 ק״ג (מפורסם) + נהג 75 ק״ג', en: 'Kerb 870 kg (published) + 75 kg driver' }, AU),
    tyre: pub(TYRE, AU),
    wheelRadius: der(Math.round(R_STATIC * 0.97 * 1000) / 1000, { he: `רדיוס סטטי ${(R_STATIC * 1000).toFixed(1)} מ״מ מהמידה ${TYRE}, כפול 0.97 לרדיוס גלגול`, en: `Static ${(R_STATIC * 1000).toFixed(1)} mm from ${TYRE}, ×0.97 for rolling radius` }, AU),
    wheelbase: pub(WB, AU),
    track: pub(TRACK, AU),
    minTurningRadius: pub(RMIN, AU),
    maxSteerDeg: der(Math.round(STEER_DEG * 10) / 10, { he: 'מרדיוס סיבוב מינימלי 4.8 מ׳, בסיס גלגלים ומפשק (מודל אופניים)', en: 'From 4.8 m min turning radius, wheelbase and track (bicycle model)' }, AU),
    steeringRatio: est(15, NOTE_EST),
    cdA: est(0.7, { he: 'Cd לא פורסם; Cd≈0.32 × שטח חזית ≈2.2 מ״ר', en: 'Cd not published; Cd≈0.32 × frontal area ≈2.2 m²' }),
    crr: est(0.011, NOTE_EST),
    maxBrakeForce: est(6700, { he: 'כ-0.72g במסה הזו', en: '≈0.72 g at this mass' }),
    driveEfficiency: est(0.93, NOTE_EST),
    engineInertia: est(0.1, NOTE_EST),
    clutchCapacity: est(190, { he: 'כ-1.6 × מומנט שיא, טיפוסי', en: '≈1.6 × peak torque, typical' }),
  },
  body: {
    style: 'hatch',
    length: pub(3.84, AU), width: pub(1.735, AU), height: pub(1.495, AU), groundClearance: pub(0.12, AU),
    frontOverhang: est(0.74, { he: 'שלוחה קדמית לא פורסמה; הוערכה מתוך תמונות צד ביחס לבסיס הגלגלים', en: 'Front overhang not published; estimated from side photos relative to the wheelbase' }),
    paint: '#b3121f',
  },
}
