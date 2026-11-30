import { der, est, pub, torqueFromPower, tyreStaticRadius, type VehicleProfile } from './types'

/**
 * Suzuki Jimny 1.5 (JB74, 2018–), 5-speed manual, part-time 4WD with low-range transfer.
 * Ladder frame, longitudinal engine, 3-link rigid axles front and rear.
 */
const NZ = 'suzuki-nz-jimny'
const JP = 'suzuki-jp-jimny-spec'
const ZA = 'suzuki-za-jimny-2018'
const TYRE = '195/80R15'
const R_STATIC = tyreStaticRadius(TYRE)
const T_AT_PEAK_POWER = torqueFromPower(75, 6000) // ≈ 119.4 N·m
const WB = 2.25, TRACK = (1.395 + 1.405) / 2, RMIN = 4.9
const STEER_DEG = (Math.atan(WB / (Math.sqrt(RMIN ** 2 - WB ** 2) - TRACK / 2)) * 180) / Math.PI
const NOTE_EST = { he: 'לא פורסם על ידי היצרן; ערך טיפוסי', en: 'Not published by the maker; typical value' }

export const SUZUKI_JIMNY_K15B: VehicleProfile = {
  id: 'suzuki-jimny-15-5mt-4wd',
  kind: 'vehicle',
  layout: 'longitudinal-4x4-ladder',
  name: { he: 'סוזוקי ג׳ימני 1.5 · ידני 5 · 4×4 עם הילוך כוח (2018)', en: 'Suzuki Jimny 1.5 · 5MT · part-time 4WD (2018)' },
  short: { he: 'סוזוקי ג׳ימני 4×4', en: 'Suzuki Jimny 4×4' },
  real: true,
  sources: [
    { id: NZ, title: 'Suzuki NZ — Jimny 3-door specifications', url: 'https://www.suzuki.co.nz/Specifications/Jimny', accessed: '2026-11-29' },
    { id: JP, title: 'Suzuki Japan — Jimny Sierra main specifications (PDF)', url: 'https://www.suzuki.co.jp/suzuki_digital_library/pdf/1_auto/jimnysmall/195.pdf', accessed: '2026-11-29' },
    { id: ZA, title: 'Suzuki Auto South Africa — Jimny brochure (Oct 2018)', url: 'https://www.scribd.com/document/522187835/Jimny-Brochure-2016', accessed: '2026-11-29' },
  ],
  engine: {
    code: pub('K15B', ZA),
    cylinders: 4,
    bore: pub(0.074, NZ),
    stroke: pub(0.085, NZ),
    rodLength: est(0.145, { he: 'לא פורסם; נבחר יחס l/r ≈ 3.4', en: 'Not published; l/r ≈ 3.4 chosen' }),
    cylinderPitch: est(0.083, NOTE_EST),
    compressionRatio: pub(10.0, NZ),
    peakPower: pub({ kw: 75, rpm: 6000 }, NZ),
    peakTorque: pub({ nm: 130, rpm: 4000 }, NZ),
    torqueCurve: est(
      [[0, 0], [700, 90], [1500, 108], [2500, 118], [3200, 125], [4000, 130], [5000, 126], [6000, Math.round(T_AT_PEAK_POWER * 10) / 10], [6300, 108], [6500, 0]],
      { he: 'צורה משוערת. עוברת דרך 130 נ״מ ב-4,000 (מפורסם) ו-119 נ״מ ב-6,000 (נגזר מ-75 קו״ט)', en: 'Shape estimated; passes 130 N·m @ 4,000 (published) and 119 N·m @ 6,000 (derived from 75 kW)' },
    ),
    idleRpm: est(800, NOTE_EST),
    redline: est(6400, NOTE_EST),
    aspiration: 'na',
    fuelSystem: pub({ he: 'הזרקה רב-נקודתית', en: 'Multipoint injection' }, ZA),
  },
  transmission: {
    gears: pub([4.425, 2.304, 1.674, 1.19, 1.0], JP, { he: 'הילוך 5 הוא ישיר (1.000): ציר הכניסה נעול לציר היציאה', en: '5th is direct (1.000): input locked straight to output' }),
    reverse: pub(5.151, JP),
    finalDrive: pub(4.09, JP),
    transfer: { high: pub(1.0, JP), low: pub(2.002, JP) },
  },
  chassis: {
    mass: der(1095 + 75, { he: 'משקל עצמי 1,095 ק״ג (מפורסם, מינימום) + נהג 75 ק״ג', en: 'Kerb 1,095 kg (published, min.) + 75 kg driver' }, NZ),
    tyre: pub(TYRE, NZ),
    wheelRadius: der(Math.round(R_STATIC * 0.97 * 1000) / 1000, { he: `רדיוס סטטי ${(R_STATIC * 1000).toFixed(1)} מ״מ מהמידה ${TYRE}, כפול 0.97`, en: `Static ${(R_STATIC * 1000).toFixed(1)} mm from ${TYRE}, ×0.97` }, NZ),
    wheelbase: pub(WB, NZ),
    track: der(TRACK, { he: 'ממוצע מפשק קדמי 1,395 ואחורי 1,405 מ״מ', en: 'Mean of 1,395 front / 1,405 rear mm' }, NZ),
    minTurningRadius: pub(RMIN, NZ),
    maxSteerDeg: der(Math.round(STEER_DEG * 10) / 10, { he: 'מרדיוס סיבוב מינימלי 4.9 מ׳ (מודל אופניים)', en: 'From 4.9 m min turning radius (bicycle model)' }, NZ),
    steeringRatio: est(17, { he: 'הגה כדורי (מפורסם); היחס עצמו לא פורסם', en: 'Recirculating-ball steering (published); the ratio itself is not' }),
    cdA: est(1.15, { he: 'Cd לא פורסם; מרכב קופסתי, Cd≈0.44 × שטח חזית ≈2.6 מ״ר', en: 'Cd not published; boxy body, Cd≈0.44 × frontal area ≈2.6 m²' }),
    crr: est(0.013, { he: 'צמיגי שטח, מעט יותר מרכב כביש', en: 'All-terrain tyres, a bit higher than a road car' }),
    maxBrakeForce: est(8200, { he: 'כ-0.72g במסה הזו', en: '≈0.72 g at this mass' }),
    driveEfficiency: est(0.88, { he: 'נמוך מהנעה קדמית: תיבת העברה ושני גלי הינע', en: 'Lower than FWD: transfer case and propshafts' }),
    engineInertia: est(0.12, NOTE_EST),
    clutchCapacity: est(210, { he: 'כ-1.6 × מומנט שיא', en: '≈1.6 × peak torque' }),
    offroad: {
      groundClearance: pub(0.21, NZ),
      approachDeg: pub(37, NZ, { he: '36° בגרסת Sierra', en: '36° on Sierra trim' }),
      breakoverDeg: pub(28, NZ, { he: '27° בגרסת Sierra', en: '27° on Sierra trim' }),
      departureDeg: pub(49, NZ),
    },
  },
  body: {
    style: 'boxy',
    length: pub(3.48, NZ, { he: 'גרסת JX ידנית לפי הדף של סוזוקי ניו-זילנד', en: 'JX manual per Suzuki NZ' }),
    width: pub(1.645, NZ), height: pub(1.72, NZ), groundClearance: pub(0.21, NZ),
    frontOverhang: est(0.62, { he: 'שלוחה קדמית לא פורסמה; הוערכה מתוך תמונות צד ביחס לבסיס הגלגלים', en: 'Front overhang not published; estimated from side photos relative to the wheelbase' }),
    paint: '#4d6b3c',
  },
}
