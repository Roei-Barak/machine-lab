import { describe, it, expect, vi } from 'vitest'

describe('part-time 4WD (Jimny profile)', () => {
  it('transfer ratios, wind-up and rear-axle drive', async () => {
    vi.resetModules()
    ;(globalThis as unknown as { location: unknown }).location = { hash: '#suzuki-jimny-15-5mt-4wd', search: '' }
    const D = await import('./drivetrain')
    expect(D.IS_4X4).toBe(true)
    expect(D.totalRatio(1, '4L') / D.totalRatio(1, '4H')).toBeCloseTo(2.002, 3)
    expect(D.totalRatio(1, '2H')).toBeCloseTo(4.425 * 4.09, 3)
    // 5th is direct drive
    expect(D.gearRatio(5)).toBe(1)
    // no wind-up in 2H, wind-up in a turn with 4WD engaged, none going straight
    expect(D.windup(0.8, '2H')).toBe(0)
    expect(D.windup(0.8, '4H')).toBeGreaterThan(0.02)
    expect(D.windup(0, '4H')).toBeCloseTo(0, 6)
    // launch in 1st-4L for 3 s: slower than 1st-2H (same rpm limits, double reduction)
    const run = (m: 'H' | 'L') => {
      let s = { ...D.initialDrive(), running: true, engineW: D.rpmToRad(1500) }
      for (let t = 0; t < 3; t += 0.002) s = D.stepDrive(s, { throttle: 1, brake: 0, steer: 0, clutchPedal: t < 0.6 ? 1 - t / 0.6 : 0, gear: 1, transfer: m === 'L' ? '4L' : '2H' }, 0.002)
      return s
    }
    const hi = run('H'), lo = run('L')
    expect(lo.v).toBeLessThan(hi.v)
    // at the same engine speed the road speed in 4L is half of 2H (ratio 2.002)
    const rpm = 3000
    const vAt = (m: '2H' | '4L') => (D.rpmToRad(rpm) / D.totalRatio(1, m)) * D.VEHICLE.wheelRadius
    expect(vAt('2H') / vAt('4L')).toBeCloseTo(2.002, 3)
    delete (globalThis as unknown as { location?: unknown }).location
    vi.resetModules()
  })
})
