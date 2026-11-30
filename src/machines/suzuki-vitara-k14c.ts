import { der, est, pub, torqueFromPower, tyreStaticRadius, type VehicleProfile } from './types'

/**
 * Suzuki Vitara 1.4 BoosterJet turbo, 6-speed manual, 2WD (LY, South-African-market brochure, May 2020).
 * Transverse turbo I4, FWD, 6MT: the same lab layout as the Swift, with a turbocharger.
 */
const ZA = 'suzuki-za-vitara-2020'
const TYRE = '215/55R17'
const R_STATIC = tyreStaticRadius(TYRE)
const T_AT_PEAK_POWER = torqueFromPower(103, 5500) // ≈ 178.8 N·m
const WB = 2.5, TRACK = (1.535 + 1.505) / 2, RMIN = 5.2
const STEER_DEG = (Math.atan(WB / (Math.sqrt(RMIN ** 2 - WB ** 2) - TRACK / 2)) * 180) / Math.PI
const NOTE_EST = { he: 'לא פורסם על ידי היצרן; ערך טיפוסי לרכב בגודל הזה', en: 'Not published by the maker; typical value for this class' }

export const SUZUKI_VITARA_K14C: VehicleProfile = {
  id: 'suzuki-vitara-14t-6mt',
  kind: 'vehicle',
  layout: 'fwd-transverse-i4-manual',
  name: { he: 'סוזוקי ויטרה 1.4 טורבו BoosterJet · ידני 6 (2020)', en: 'Suzuki Vitara 1.4 BoosterJet turbo · 6MT (2020)' },
  short: { he: 'סוזוקי ויטרה 1.4 טורבו', en: 'Suzuki Vitara 1.4 turbo' },
  real: true,
  sources: [
    { id: ZA, title: 'Suzuki Vitara brochure (Suzuki Auto South Africa, May 2020)', url: 'https://content.suzukiauto.co.za/hubfs/Suzuki%20Brochures%20-%20Latest%20May%202020/Suzuki_Vitara_Brochure.pdf', accessed: '2026-11-29' },
  ],
  engine: {
    code: pub('1.4 BoosterJet (K14C)', ZA, { he: 'הברושור כותב "1.4 BOOSTERJET"; הקוד K14C הוא שם המנוע המקובל', en: 'Brochure says "1.4 BOOSTERJET"; K14C is the common engine code' }),
    cylinders: 4,
    bore: pub(0.073, ZA),
    stroke: pub(0.082, ZA),
    rodLength: est(0.139, { he: 'לא פורסם; נבחר יחס l/r ≈ 3.4', en: 'Not published; l/r ≈ 3.4 chosen' }),
    cylinderPitch: est(0.081, NOTE_EST),
    compressionRatio: pub(9.9, ZA),
    peakPower: pub({ kw: 103, rpm: 5500 }, ZA),
    peakTorque: pub({ nm: 220, rpm: 1500 }, ZA, { he: '220 נ״מ בכל התחום 1,500–4,000 סל״ד (מפורסם)', en: '220 N·m across 1,500–4,000 rpm (published)' }),
    torqueCurve: est(
      [[0, 0], [700, 95], [1100, 135], [1500, 220], [4000, 220], [5500, Math.round(T_AT_PEAK_POWER * 10) / 10], [6000, 152], [6300, 0]],
      { he: 'המישור 220 נ״מ בין 1,500 ל-4,000 מפורסם, ו-179 נ״מ ב-5,500 נגזר מ-103 קו״ט. שאר הצורה משוערת', en: '220 N·m plateau 1,500–4,000 published; 179 N·m @ 5,500 derived from 103 kW; rest of the shape estimated' },
    ),
    idleRpm: est(800, NOTE_EST),
    redline: est(6200, NOTE_EST),
    aspiration: 'turbo',
    turbo: {
      maxBoostBar: est(1.0, { he: 'לחץ טורבו לא פורסם; ערך טיפוסי למנוע טורבו קטן', en: 'Boost not published; typical for a small turbo engine' }),
      spoolStartRpm: est(1100, NOTE_EST),
      fullBoostRpm: der(1500, { he: 'תחילת מישור המומנט המפורסם', en: 'Start of the published torque plateau' }, ZA),
      lagSeconds: est(0.6, { he: 'קבוע זמן להמחשה של "השהיית טורבו"', en: 'Illustrative time constant for turbo lag' }),
    },
    fuelSystem: pub({ he: 'הזרקה ישירה', en: 'Direct injection' }, ZA),
  },
  transmission: {
    gears: pub([3.615, 1.954, 1.275, 0.942, 0.794, 0.674], ZA),
    reverse: pub(3.481, ZA),
    finalDrive: pub(4.312, ZA),
  },
  chassis: {
    mass: der(1140 + 75, { he: 'משקל עצמי 1,140 ק״ג (מפורסם) + נהג 75 ק״ג', en: 'Kerb 1,140 kg (published) + 75 kg driver' }, ZA),
    tyre: pub(TYRE, ZA),
    wheelRadius: der(Math.round(R_STATIC * 0.97 * 1000) / 1000, { he: `רדיוס סטטי ${(R_STATIC * 1000).toFixed(1)} מ״מ מהמידה ${TYRE}, כפול 0.97`, en: `Static ${(R_STATIC * 1000).toFixed(1)} mm from ${TYRE}, ×0.97` }, ZA),
    wheelbase: pub(WB, ZA),
    track: der(TRACK, { he: 'ממוצע מפשק קדמי 1,535 ואחורי 1,505 מ״מ', en: 'Mean of 1,535 front / 1,505 rear mm' }, ZA),
    minTurningRadius: pub(RMIN, ZA),
    maxSteerDeg: der(Math.round(STEER_DEG * 10) / 10, { he: 'מרדיוס סיבוב מינימלי 5.2 מ׳ (מודל אופניים)', en: 'From 5.2 m min turning radius (bicycle model)' }, ZA),
    steeringRatio: est(15, NOTE_EST),
    cdA: est(0.8, { he: 'Cd לא פורסם; Cd≈0.33 × שטח חזית ≈2.4 מ״ר', en: 'Cd not published; Cd≈0.33 × frontal area ≈2.4 m²' }),
    crr: est(0.011, NOTE_EST),
    maxBrakeForce: est(8600, { he: 'כ-0.72g במסה הזו', en: '≈0.72 g at this mass' }),
    driveEfficiency: est(0.93, NOTE_EST),
    engineInertia: est(0.12, NOTE_EST),
    clutchCapacity: est(350, { he: 'כ-1.6 × מומנט שיא', en: '≈1.6 × peak torque' }),
  },
  body: {
    style: 'suv',
    length: pub(4.175, ZA), width: pub(1.775, ZA), height: pub(1.61, ZA), groundClearance: pub(0.185, ZA),
    frontOverhang: est(0.88, { he: 'שלוחה קדמית לא פורסמה; הוערכה מתוך תמונות צד ביחס לבסיס הגלגלים', en: 'Front overhang not published; estimated from side photos relative to the wheelbase' }),
    paint: '#d8dde3',
  },
}
