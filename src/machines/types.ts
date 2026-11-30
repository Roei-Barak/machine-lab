/**
 * Machine profiles — the single place where real-world numbers enter the simulation.
 *
 * Every number carries its provenance so the UI can say exactly how much to trust it:
 *   published  – copied from a manufacturer/official spec sheet (src = source id)
 *   derived    – computed from published numbers (note says how)
 *   estimated  – not published; a typical value chosen for the simulation
 */
export type Provenance = 'published' | 'derived' | 'estimated'
export interface L10n { he: string; en: string }
export interface Sourced<T> { v: T; p: Provenance; src?: string; note?: L10n }

export interface SourceRef { id: string; title: string; url: string; accessed: string }

/** Scenes the lab can draw. */
export type Layout = 'fwd-transverse-i4-manual' | 'longitudinal-4x4-ladder'

export interface VehicleProfile {
  id: string
  kind: 'vehicle'
  /** Must match a scene the lab can draw. Only one layout exists so far. */
  layout: Layout
  name: L10n
  short: L10n
  /** false = generic teaching values, not a real product. */
  real: boolean
  sources: SourceRef[]
  engine: {
    code: Sourced<string>
    cylinders: 4
    bore: Sourced<number> // m
    stroke: Sourced<number> // m
    rodLength: Sourced<number> // m, centre-to-centre
    cylinderPitch: Sourced<number> // m, bore spacing
    compressionRatio: Sourced<number>
    peakPower: Sourced<{ kw: number; rpm: number }>
    peakTorque: Sourced<{ nm: number; rpm: number }>
    /** full-load torque curve (rpm, N·m) */
    torqueCurve: Sourced<[number, number][]>
    idleRpm: Sourced<number>
    redline: Sourced<number>
    fuelSystem: Sourced<L10n>
    aspiration: 'na' | 'turbo'
    /** turbocharged engines only */
    turbo?: {
      maxBoostBar: Sourced<number> // gauge pressure at full boost
      spoolStartRpm: Sourced<number> // boost starts building
      fullBoostRpm: Sourced<number> // full boost available (start of torque plateau)
      lagSeconds: Sourced<number> // first-order time constant of boost build-up
    }
  }
  transmission: {
    /** forward ratios, 1st..5th or 1st..6th */
    gears: Sourced<number[]>
    reverse: Sourced<number>
    finalDrive: Sourced<number>
    /** part-time 4WD transfer case (4x4 layouts only) */
    transfer?: { high: Sourced<number>; low: Sourced<number> }
  }
  chassis: {
    mass: Sourced<number> // kg (kerb + ~75 kg driver where stated)
    tyre: Sourced<string>
    wheelRadius: Sourced<number> // m, dynamic rolling radius
    wheelbase: Sourced<number> // m
    track: Sourced<number> // m
    minTurningRadius?: Sourced<number> // m
    maxSteerDeg: Sourced<number> // equivalent bicycle-model road-wheel angle
    steeringRatio: Sourced<number>
    cdA: Sourced<number> // m²
    crr: Sourced<number>
    maxBrakeForce: Sourced<number> // N
    driveEfficiency: Sourced<number>
    engineInertia: Sourced<number> // kg·m²
    clutchCapacity: Sourced<number> // N·m
    /** off-road geometry (4x4 layouts) */
    offroad?: { groundClearance: Sourced<number>; approachDeg: Sourced<number>; breakoverDeg: Sourced<number>; departureDeg: Sourced<number> }
  }
  /** exterior dimensions, used to shape the 3D body (metres) */
  body?: {
    style: 'hatch' | 'suv' | 'boxy'
    length: Sourced<number>
    width: Sourced<number>
    height: Sourced<number>
    groundClearance: Sourced<number>
    /** bumper to front-axle centre; rarely published */
    frontOverhang: Sourced<number>
    paint: string
  }
}

export type MachineProfile = VehicleProfile

export const est = <T,>(v: T, note?: L10n): Sourced<T> => ({ v, p: 'estimated', note })
export const pub = <T,>(v: T, src: string, note?: L10n): Sourced<T> => ({ v, p: 'published', src, note })
export const der = <T,>(v: T, note: L10n, src?: string): Sourced<T> => ({ v, p: 'derived', note, src })

/** Torque (N·m) from power (kW) at rpm: T = P / ω */
export const torqueFromPower = (kw: number, rpm: number) => (kw * 1000) / ((rpm * 2 * Math.PI) / 60)

/** Static tyre radius (m) from an ISO metric size like "175/65R15". */
export function tyreStaticRadius(size: string): number {
  const m = size.match(/(\d+)\/(\d+)\s*R\s*(\d+)/i)
  if (!m) throw new Error(`bad tyre size ${size}`)
  const w = Number(m[1]) / 1000, ar = Number(m[2]) / 100, rim = (Number(m[3]) * 25.4) / 1000
  return rim / 2 + w * ar
}
