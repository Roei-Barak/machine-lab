import { describe, it, expect } from 'vitest'
import {
  VEHICLE, FINAL_DRIVE, GEAR_RATIOS, gearRatio, totalRatio, ackermann, turnRadius, wheelSpeedRatios, differential,
  stepDrive, initialDrive, rpmToRad, radToRpm, autoShift, assistClutch, fullLoadTorque, thermostatOpening, wheelSpeeds, type Gear,
} from './drivetrain'

const close = (a: number, b: number, eps = 1e-9) => expect(Math.abs(a - b)).toBeLessThan(eps)

describe('gear ratios', () => {
  it('forward ratios decrease from 1st to 5th; reverse is negative', () => {
    for (let g = 1; g < 5; g++) expect(GEAR_RATIOS[g]).toBeGreaterThan(GEAR_RATIOS[g + 1])
    expect(gearRatio(-1)).toBeLessThan(0)
    expect(gearRatio(0)).toBe(0)
  })
  it('vehicle speed from engine speed: v = ω_e · r / (i_g · i_f)', () => {
    const rpm = 3000
    const v = (rpmToRad(rpm) * VEHICLE.wheelRadius) / totalRatio(3)
    close(v * 3.6, (rpmToRad(3000) * 0.32 / (1.29 * FINAL_DRIVE)) * 3.6)
    expect(v * 3.6).toBeGreaterThan(60)
    expect(v * 3.6).toBeLessThan(70)
  })
  it('torque multiplies and speed divides by the same ratio (power conserved × efficiency)', () => {
    const Te = 150, we = rpmToRad(2500)
    for (const g of [1, 2, 3, 4, 5] as Gear[]) {
      const i = totalRatio(g)
      const Tw = Te * i * VEHICLE.driveEfficiency
      const ww = we / i
      close(Tw * ww, Te * we * VEHICLE.driveEfficiency, 1e-6)
    }
  })
})

describe('steering & differential', () => {
  it('straight: no turning radius, equal wheel speeds, spider gears still', () => {
    expect(turnRadius(0)).toBe(Infinity)
    const r = wheelSpeedRatios(0)
    expect([r.fl, r.fr, r.rl, r.rr]).toEqual([1, 1, 1, 1])
    expect(differential(10, 10).spider).toBe(0)
  })
  it('left turn: inner (left) wheels slower, outer faster; inner front steers more (Ackermann)', () => {
    const d = 0.3
    const r = wheelSpeedRatios(d)
    expect(r.fl).toBeLessThan(r.fr)
    expect(r.rl).toBeLessThan(r.rr)
    const a = ackermann(d)
    expect(a.left).toBeGreaterThan(a.right)
    expect(a.left).toBeGreaterThan(d)
    expect(a.right).toBeLessThan(d)
  })
  it('right turn mirrors left turn', () => {
    const l = wheelSpeedRatios(0.25), r = wheelSpeedRatios(-0.25)
    close(l.fl, r.fr); close(l.rr, r.rl)
  })
  it('open diff: carrier is the mean of side gears; spiders spin only when sides differ', () => {
    const d = differential(8, 12)
    close(d.carrier, 10)
    expect(d.spider).toBeGreaterThan(0)
    close(differential(12, 8).spider, -d.spider)
  })
  it('rear wheels in a turn: speed ratio = path radius / centre radius', () => {
    const R = turnRadius(0.2)
    const r = wheelSpeedRatios(0.2)
    close(r.rl, (R - VEHICLE.track / 2) / R)
    close(r.rr, (R + VEHICLE.track / 2) / R)
  })
  it('wheel speeds scale with vehicle speed', () => {
    const w = wheelSpeeds(10, 0)
    close(w.fl, 10 / VEHICLE.wheelRadius)
  })
})

describe('vehicle dynamics', () => {
  const run = (gear: Gear, throttle: number, seconds: number, start = initialDrive(), extra = {}) => {
    let s = { ...start, running: true, engineW: rpmToRad(900) }
    for (let t = 0; t < seconds; t += 0.01) s = stepDrive(s, { throttle, brake: 0, steer: 0, clutchPedal: assistClutch(s, throttle, gear), gear, ...extra }, 0.01)
    return s
  }
  it('neutral: car does not move, engine revs with throttle', () => {
    const s = run(0, 0.3, 2)
    expect(s.v).toBe(0)
    expect(radToRpm(s.engineW)).toBeGreaterThan(2000)
  })
  it('first gear full throttle accelerates the car and eventually locks the clutch', () => {
    const s = run(1, 1, 3)
    expect(s.v).toBeGreaterThan(5)
    expect(s.clutchLocked).toBe(true)
    // locked → engine speed = wheel speed × total ratio
    close(radToRpm(s.engineW), radToRpm((s.v / VEHICLE.wheelRadius) * totalRatio(1)), 1e-6)
  })
  it('reverse drives backwards', () => {
    expect(run(-1, 0.6, 2).v).toBeLessThan(-1)
  })
  it('stalls if locked in gear and slowed below stall speed with brakes', () => {
    let s = run(1, 0.5, 2)
    for (let t = 0; t < 4; t += 0.01) s = stepDrive(s, { throttle: 0, brake: 1, steer: 0, clutchPedal: 0, gear: 1 }, 0.01)
    expect(s.running).toBe(false)
  })
  it('brakes stop the car without reversing it', () => {
    let s = { ...initialDrive(), v: 20 }
    for (let t = 0; t < 6; t += 0.01) s = stepDrive(s, { throttle: 0, brake: 1, steer: 0, clutchPedal: 1, gear: 0 }, 0.01)
    expect(s.v).toBe(0)
  })
  it('steering left turns the heading left (positive yaw)', () => {
    let s = { ...initialDrive(), v: 10 }
    for (let t = 0; t < 1; t += 0.01) s = stepDrive(s, { throttle: 0, brake: 0, steer: 0.5, clutchPedal: 1, gear: 0 }, 0.01)
    expect(s.yaw).toBeGreaterThan(0)
  })
})

describe('auto shift & thermal', () => {
  it('upshifts at high rpm, downshifts at low rpm', () => {
    expect(autoShift(2, 5000, 0.5, 10)).toBe(3)
    expect(autoShift(3, 1000, 0.2, 10)).toBe(2)
    expect(autoShift(5, 6500, 1, 50)).toBe(5)
  })
  it('torque curve peaks mid-range and is zero at 0 rpm', () => {
    expect(fullLoadTorque(0)).toBe(0)
    expect(fullLoadTorque(4500)).toBeGreaterThan(fullLoadTorque(1000))
  })
  it('thermostat closed when cold, fully open when hot', () => {
    expect(thermostatOpening(40)).toBe(0)
    expect(thermostatOpening(110)).toBe(1)
  })
})
