/**
 * Inline-4, four-stroke, DOHC engine — kinematic model.
 *
 * WHAT IS CALCULATED (exact for the stated geometry):
 *   - slider-crank piston position, velocity sign, rod angle
 *   - 720° cycle phase per cylinder for firing order 1-3-4-2
 *   - camshaft angle (exactly half crank angle)
 *   - displacement, mean piston speed, firing frequency
 *
 * GEOMETRY comes from the active machine profile (published / derived / estimated per field).
 *
 * WHAT IS ILLUSTRATIVE (typical textbook values, not a specific production engine):
 *   - valve-event angles (IVO/IVC/EVO/EVC), lift profile shape, spark advance,
 *     combustion-glow duration. They are labelled as such in the UI.
 *
 * Angles in degrees. Phase 0° of a cylinder = piston at TDC at the start of its intake stroke.
 */

import { PROFILE } from '../machines/registry'

/** Geometry of the active machine profile (see src/machines). */
export const GEOMETRY = {
  bore: PROFILE.engine.bore.v, // m
  stroke: PROFILE.engine.stroke.v, // m
  rodLength: PROFILE.engine.rodLength.v, // m, centre-to-centre
  compressionRatio: PROFILE.engine.compressionRatio.v, // nominal, used for annotation only
  cylinders: 4,
  cylinderPitch: PROFILE.engine.cylinderPitch.v, // m, bore spacing
} as const

export const CRANK_RADIUS = GEOMETRY.stroke / 2

export type Stroke = 'intake' | 'compression' | 'power' | 'exhaust'
export const STROKES: Stroke[] = ['intake', 'compression', 'power', 'exhaust']

/** Firing order of a common inline-4 with a flat-plane (180°) crankshaft. */
export const FIRING_ORDER = [1, 3, 4, 2] as const

/**
 * Crank-angle offset of each cylinder's cycle (index = cylinder-1).
 * Cylinder k reaches phase 0 (TDC, start of intake) at crank angle = offset[k].
 * Derived from firing order: successive cylinders in the order are 180° apart.
 */
export const CYCLE_OFFSET: readonly number[] = (() => {
  const off = [0, 0, 0, 0]
  FIRING_ORDER.forEach((cyl, i) => (off[cyl - 1] = i * 180))
  return off
})()

/** Crank-throw angle of each cylinder (flat-plane: 1&4 together, 2&3 opposite). */
export const THROW_ANGLE: readonly number[] = CYCLE_OFFSET.map((o) => o % 360)

/** Illustrative valve timing (degrees of the 720° cycle). */
export const VALVE_TIMING = {
  intakeOpen: -10, // 10° BTDC (before start of intake stroke)
  intakeClose: 220, // 40° ABDC
  exhaustOpen: 500, // 40° BBDC (power stroke ends at 540)
  exhaustClose: 730, // 10° ATDC (i.e. 10° into next cycle)
  maxLift: 0.009, // m
} as const

/** Illustrative ignition timing: spark 10° before compression TDC (phase 360). */
export const SPARK_ADVANCE = 10

export const mod = (a: number, n: number) => ((a % n) + n) % n

/** Phase of cylinder (1-based) within its own 720° cycle. */
export function cylinderPhase(crankDeg: number, cylinder: number): number {
  return mod(crankDeg - CYCLE_OFFSET[cylinder - 1], 720)
}

export function strokeAt(phase: number): Stroke {
  return STROKES[Math.floor(mod(phase, 720) / 180)]
}

/** Progress 0..1 inside the current stroke. */
export function strokeProgress(phase: number): number {
  return (mod(phase, 720) % 180) / 180
}

const rad = (d: number) => (d * Math.PI) / 180

/**
 * Slider-crank: distance from crank axis to piston (wrist) pin.
 * x = r·cosα + √(l² − r²·sin²α)
 */
export function pistonPinHeight(alphaDeg: number, r = CRANK_RADIUS, l = GEOMETRY.rodLength): number {
  const a = rad(alphaDeg)
  return r * Math.cos(a) + Math.sqrt(l * l - r * r * Math.sin(a) ** 2)
}

/** Piston travel below TDC (0 at TDC, = stroke at BDC). */
export function pistonDisplacementFromTDC(alphaDeg: number): number {
  return CRANK_RADIUS + GEOMETRY.rodLength - pistonPinHeight(alphaDeg)
}

/** Crank-pin position in the plane perpendicular to the crank axis: {z, y}. */
export function crankPin(alphaDeg: number, r = CRANK_RADIUS) {
  const a = rad(alphaDeg)
  return { z: r * Math.sin(a), y: r * Math.cos(a) }
}

/** Rod tilt about the crank axis (radians) for a rod modelled along +Y. */
export function rodAngle(alphaDeg: number): number {
  const pin = crankPin(alphaDeg)
  const x = pistonPinHeight(alphaDeg)
  return Math.atan2(-pin.z, x - pin.y)
}

/** Camshaft rotates once per two crank revolutions. */
export function camAngle(crankDeg: number): number {
  return crankDeg / 2
}

function liftProfile(phase: number, open: number, close: number): number {
  const dur = close - open
  // map phase into window [open, open+720)
  const p = mod(phase - open, 720)
  if (p > dur) return 0
  const u = p / dur
  return VALVE_TIMING.maxLift * Math.sin(Math.PI * u) ** 2
}

export function intakeValveLift(phase: number): number {
  return liftProfile(phase, VALVE_TIMING.intakeOpen, VALVE_TIMING.intakeClose)
}

export function exhaustValveLift(phase: number): number {
  return liftProfile(phase, VALVE_TIMING.exhaustOpen, VALVE_TIMING.exhaustClose)
}

/** Phase (within cycle) at which each cam lobe gives peak lift — used to orient lobes. */
export const INTAKE_PEAK_PHASE = (VALVE_TIMING.intakeOpen + VALVE_TIMING.intakeClose) / 2
export const EXHAUST_PEAK_PHASE = (VALVE_TIMING.exhaustOpen + VALVE_TIMING.exhaustClose) / 2

/** Illustrative combustion intensity 0..1 (spark → early power stroke). */
export function combustionIntensity(phase: number): number {
  const p = mod(phase, 720)
  const spark = 360 - SPARK_ADVANCE
  if (p >= spark && p < 360) return 0.35
  if (p >= 360 && p < 470) return 1 - (p - 360) / 110
  return 0
}

export function isSparking(phase: number): boolean {
  const p = mod(phase, 720)
  return p >= 360 - SPARK_ADVANCE && p < 360 - SPARK_ADVANCE + 6
}

/** Port fuel injection — illustrative window during the intake stroke. */
export function isInjecting(phase: number): boolean {
  const p = mod(phase, 720)
  return p >= 20 && p < 140
}

/* ---------- derived, calculated quantities ---------- */

export function displacementLitres(): number {
  const area = (Math.PI / 4) * GEOMETRY.bore ** 2
  return (area * GEOMETRY.stroke * GEOMETRY.cylinders) * 1000
}

/** Mean piston speed (m/s) = 2·stroke·rpm/60 */
export function meanPistonSpeed(rpm: number): number {
  return (2 * GEOMETRY.stroke * rpm) / 60
}

/** Power strokes per second for the whole 4-cylinder four-stroke engine. */
export function firingsPerSecond(rpm: number): number {
  return (rpm / 60 / 2) * GEOMETRY.cylinders
}

/** Degrees of crank rotation per real second at a given rpm. */
export function crankDegPerSecond(rpm: number): number {
  return (rpm / 60) * 360
}

/**
 * On-screen rotation rate (rev/s) after slow-motion. Above ~5 rev/s a 60 fps
 * display can no longer show the motion faithfully (stroboscopic aliasing).
 */
export function displayedRevPerSecond(rpm: number, timeScale: number): number {
  return (rpm / 60) * timeScale
}
export const ALIASING_LIMIT_REV_S = 5
