import { est, type VehicleProfile } from './types'

const ILL = { he: 'ערך לימודי טיפוסי, לא של רכב מסוים', en: 'Typical teaching value, not a specific car' }

/** The original lab car: generic 2.0 L NA I4, 5-speed manual, FWD. All values illustrative. */
export const GENERIC_I4: VehicleProfile = {
  id: 'generic-i4',
  kind: 'vehicle',
  layout: 'fwd-transverse-i4-manual',
  name: { he: 'רכב לימודי · 2.0 ל׳ 4 בטור · ידני 5', en: 'Teaching car · 2.0 L I4 · 5-speed manual' },
  short: { he: 'רכב לימודי 2.0', en: 'Teaching car 2.0' },
  real: false,
  sources: [],
  engine: {
    code: est('—'),
    cylinders: 4,
    bore: est(0.086, ILL),
    stroke: est(0.086, ILL),
    rodLength: est(0.143, ILL),
    cylinderPitch: est(0.095, ILL),
    compressionRatio: est(10.5, ILL),
    peakPower: est({ kw: 110, rpm: 6000 }, ILL),
    peakTorque: est({ nm: 200, rpm: 4500 }, ILL),
    torqueCurve: est([[0, 0], [600, 120], [1000, 150], [2000, 175], [3000, 190], [4500, 200], [5500, 192], [6500, 170], [7000, 0]], ILL),
    idleRpm: est(800, ILL),
    redline: est(6500, ILL),
    aspiration: 'na',
    fuelSystem: est({ he: 'הזרקה לסעפת', en: 'Port fuel injection' }, ILL),
  },
  transmission: {
    gears: est([3.45, 1.94, 1.29, 0.97, 0.78], ILL),
    reverse: est(3.17, ILL),
    finalDrive: est(4.06, ILL),
  },
  chassis: {
    mass: est(1350, ILL),
    tyre: est('205/55R16', ILL),
    wheelRadius: est(0.32, ILL),
    wheelbase: est(2.65, ILL),
    track: est(1.56, ILL),
    maxSteerDeg: est(35, ILL),
    steeringRatio: est(15, ILL),
    cdA: est(0.65, ILL),
    crr: est(0.012, ILL),
    maxBrakeForce: est(9500, ILL),
    driveEfficiency: est(0.93, ILL),
    engineInertia: est(0.16, ILL),
    clutchCapacity: est(320, ILL),
  },
}
