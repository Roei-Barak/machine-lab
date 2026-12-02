import { describe, it, expect } from 'vitest'
import { cylinders, pinDistance, cyclePhase, GEO, stepEngine, newLive } from './dyno'
import { ENGINE_BY_ID } from './data'

describe('engine geometry', () => {
  it('every engine has geometry and a curve', () => { for (const id of Object.keys(GEO)) expect(ENGINE_BY_ID[id]).toBeTruthy() })
  it('each cylinder is at TDC when it fires', () => {
    for (const id of Object.keys(GEO)) for (const c of cylinders(id)) {
      const gamma = c.pinBase + c.fireAt - (c.beta * 180) / Math.PI
      expect(((gamma % 360) + 360) % 360).toBeCloseTo(0, 6)
    }
  })
  it('V8 cylinders pair on 4 shared pins at 90° (cross-plane)', () => {
    const pins = new Set(cylinders('coyote').map((c) => ((c.pinBase % 360) + 360) % 360))
    expect([...pins].sort((a, b) => a - b)).toEqual([45, 135, 225, 315])
  })
  it('I4 pins are 0/180/180/0 and fire every 180°', () => {
    const cs = cylinders('k15b')
    expect(cs.map((c) => ((c.pinBase % 360) + 360) % 360)).toEqual([0, 180, 180, 0])
    expect(cs.map((c) => c.fireAt).sort((a, b) => a - b)).toEqual([0, 180, 360, 540])
  })
  it('piston travel equals the stroke', () => {
    const g = GEO.coyote, r = g.stroke.v / 2
    expect(pinDistance(0, r, g.rod.v) - pinDistance(180, r, g.rod.v)).toBeCloseTo(g.stroke.v, 9)
  })
  it('cycle phase wraps 0..720', () => { expect(cyclePhase(-10, 0)).toBe(710); expect(cyclePhase(900, 180)).toBe(0) })
})

describe('free rev and dyno', () => {
  it('wide-open throttle revs up to the limiter, closed throttle settles near idle', () => {
    const e = ENGINE_BY_ID.k15b
    let s = newLive()
    for (let i = 0; i < 4000; i++) s = stepEngine(s, e, 1, 0.002, 'free')
    expect(s.rpm).toBeGreaterThan(e.redline.v - 400)
    for (let i = 0; i < 6000; i++) s = stepEngine(s, e, 0, 0.002, 'free')
    expect(s.rpm).toBeLessThan(1300)
  })
  it('turbo boost lags behind the throttle', () => {
    const e = ENGINE_BY_ID.ea888
    let s = { ...newLive(), rpm: 3000 }
    s = stepEngine(s, e, 1, 0.1, 'sweep', 3000)
    expect(s.boost).toBeLessThan(0.3)
    for (let i = 0; i < 40; i++) s = stepEngine(s, e, 1, 0.1, 'sweep', 3000)
    expect(s.boost).toBeGreaterThan(0.95)
  })
})
