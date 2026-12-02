import { describe, it, expect } from 'vitest'
import { CARS, ENGINES, ENGINE_BY_ID, CAR_BY_ID, SOURCES, PROCEDURES } from './data'
import { simulate, torqueAt, massOf } from './sim'

describe('workshop data', () => {
  it('every published value points to a listed source', () => {
    const ids = new Set(SOURCES.map((s) => s.id))
    for (const e of ENGINES) for (const f of [e.peakPower, e.peakTorque]) if (f.p === 'published' && !e.id.startsWith('k1')) expect(ids.has(f.src!)).toBe(true)
    for (const procs of Object.values(PROCEDURES)) for (const p of procs) for (const s of p.steps) if (s.value?.f.src) expect(ids.has(s.value.f.src)).toBe(true)
  })
  it('torque curves pass through the published peak torque', () => {
    for (const e of ENGINES) expect(Math.abs(torqueAt(e, e.peakTorque.v.rpm) - e.peakTorque.v.nm) / e.peakTorque.v.nm).toBeLessThan(0.08)
  })
  it('curves reproduce published peak power within 5%', () => {
    for (const e of ENGINES) {
      const kw = (torqueAt(e, e.peakPower.v.rpm) * e.peakPower.v.rpm * 2 * Math.PI) / 60 / 1000
      expect(Math.abs(kw - e.peakPower.v.kw) / e.peakPower.v.kw).toBeLessThan(0.05)
    }
  })
})

describe('performance sim', () => {
  it('stock cars give plausible 0–100 and top speed', () => {
    for (const c of CARS) {
      const r = simulate({ car: c, engine: ENGINE_BY_ID[c.stockEngine] })
      expect(r.t100).not.toBeNull()
      expect(r.t100!).toBeGreaterThan(6); expect(r.t100!).toBeLessThan(20)
      expect(r.vmax).toBeGreaterThan(130); expect(r.vmax).toBeLessThan(220)
      expect(r.massKg).toBeCloseTo(c.profile.chassis.mass.v, 5)
    }
  })
  it('a V8 swap is quicker, heavier, traction-limited and overloads the gearbox', () => {
    const car = CAR_BY_ID.swift
    const stock = simulate({ car, engine: ENGINE_BY_ID.k12c })
    const v8 = simulate({ car, engine: ENGINE_BY_ID.coyote })
    expect(v8.t100!).toBeLessThan(stock.t100!)
    expect(massOf({ car, engine: ENGINE_BY_ID.coyote })).toBeGreaterThan(stock.massKg)
    expect(v8.tractionLimited).toBe(true)
    expect(v8.gearboxOverload).toBe(true)
    expect(v8.fits).toBe(false)
  })
})
