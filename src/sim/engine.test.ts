import { describe, it, expect } from 'vitest'
import {
  CYCLE_OFFSET, THROW_ANGLE, FIRING_ORDER, GEOMETRY, CRANK_RADIUS,
  cylinderPhase, strokeAt, pistonPinHeight, pistonDisplacementFromTDC, crankPin, rodAngle,
  camAngle, intakeValveLift, exhaustValveLift, combustionIntensity, displacementLitres,
  meanPistonSpeed, firingsPerSecond, INTAKE_PEAK_PHASE, EXHAUST_PEAK_PHASE, VALVE_TIMING,
} from './engine'

const close = (a: number, b: number, eps = 1e-9) => expect(Math.abs(a - b)).toBeLessThan(eps)

describe('cycle timing (720°)', () => {
  it('fires in order 1-3-4-2, 180° apart', () => {
    // a cylinder "fires" when its phase reaches 360 (compression TDC)
    const fireAngle = (cyl: number) => (CYCLE_OFFSET[cyl - 1] + 360) % 720
    const sorted = [1, 2, 3, 4].sort((a, b) => fireAngle(a) - fireAngle(b))
    // rotate to start at cylinder 1
    const i = sorted.indexOf(1)
    expect([...sorted.slice(i), ...sorted.slice(0, i)]).toEqual([...FIRING_ORDER])
    const angles = FIRING_ORDER.map(fireAngle)
    for (let k = 1; k < 4; k++) expect((angles[k] - angles[k - 1] + 720) % 720).toBe(180)
  })

  it('at every crank angle, the four cylinders are in four different strokes', () => {
    for (let a = 0.5; a < 720; a += 1) {
      const strokes = new Set([1, 2, 3, 4].map((c) => strokeAt(cylinderPhase(a, c))))
      expect(strokes.size).toBe(4)
    }
  })

  it('exactly one power stroke is active at any time (even firing)', () => {
    for (let a = 0.5; a < 720; a += 1) {
      const n = [1, 2, 3, 4].filter((c) => strokeAt(cylinderPhase(a, c)) === 'power').length
      expect(n).toBe(1)
    }
  })

  it('flat-plane crank: cylinders 1&4 share a throw, 2&3 are opposite', () => {
    expect(THROW_ANGLE[0]).toBe(THROW_ANGLE[3])
    expect(THROW_ANGLE[1]).toBe(THROW_ANGLE[2])
    expect(Math.abs(THROW_ANGLE[0] - THROW_ANGLE[1])).toBe(180)
  })

  it('pistons sharing a throw are at the same height but 360° apart in the cycle', () => {
    for (let a = 0; a < 720; a += 7) {
      const p1 = cylinderPhase(a, 1), p4 = cylinderPhase(a, 4)
      close(pistonPinHeight(p1), pistonPinHeight(p4))
      expect((p4 - p1 + 720) % 720).toBe(360)
    }
  })
})

describe('slider-crank kinematics', () => {
  it('TDC and BDC are at r+l and l-r', () => {
    close(pistonPinHeight(0), CRANK_RADIUS + GEOMETRY.rodLength)
    close(pistonPinHeight(180), GEOMETRY.rodLength - CRANK_RADIUS)
    close(pistonDisplacementFromTDC(180), GEOMETRY.stroke)
  })

  it('rod length is preserved at every angle', () => {
    for (let a = 0; a < 360; a += 3) {
      const pin = crankPin(a)
      const x = pistonPinHeight(a)
      close(Math.hypot(pin.z, x - pin.y), GEOMETRY.rodLength)
      // rod angle reproduces the vector
      const b = rodAngle(a)
      close(Math.cos(b) * GEOMETRY.rodLength, x - pin.y, 1e-12)
      close(Math.sin(b) * GEOMETRY.rodLength, -pin.z, 1e-12)
    }
  })

  it('piston is below mid-stroke at 90° (finite rod-length effect)', () => {
    expect(pistonDisplacementFromTDC(90)).toBeGreaterThan(GEOMETRY.stroke / 2)
  })
})

describe('valvetrain', () => {
  it('camshaft turns at half crank speed', () => {
    expect(camAngle(720)).toBe(360)
    expect(camAngle(90)).toBe(45)
  })

  it('valves are closed during compression and most of power', () => {
    for (let p = 225; p < 495; p++) {
      expect(intakeValveLift(p)).toBe(0)
      expect(exhaustValveLift(p)).toBe(0)
    }
  })

  it('peak lift occurs at the lobe centre', () => {
    close(intakeValveLift(INTAKE_PEAK_PHASE), VALVE_TIMING.maxLift, 1e-12)
    close(exhaustValveLift(EXHAUST_PEAK_PHASE % 720), VALVE_TIMING.maxLift, 1e-12)
  })

  it('valve overlap only around exhaust→intake TDC', () => {
    for (let p = 0; p < 720; p++) {
      if (intakeValveLift(p) > 0 && exhaustValveLift(p) > 0) {
        expect(p < 15 || p > 705).toBe(true)
      }
    }
  })
})

describe('derived quantities', () => {
  it('displacement ≈ 2.0 L', () => close(displacementLitres(), 1.998, 0.002))
  it('mean piston speed at 6000 rpm', () => close(meanPistonSpeed(6000), 17.2, 1e-9))
  it('firing frequency: 4-cyl at 3000 rpm = 100 power strokes/s', () => close(firingsPerSecond(3000), 100))
  it('combustion visual only in spark/early power window', () => {
    expect(combustionIntensity(100)).toBe(0)
    expect(combustionIntensity(360)).toBe(1)
    expect(combustionIntensity(600)).toBe(0)
  })
})
