import { describe, it, expect } from 'vitest'
import { PROFILES } from './registry'
import { SUZUKI_SWIFT_K12C as S } from './suzuki-swift-k12c'
import { tyreStaticRadius, torqueFromPower, type Sourced } from './types'
import { interpCurve } from '../sim/drivetrain'

function walk(o: unknown, out: Sourced<unknown>[] = []): Sourced<unknown>[] {
  if (o && typeof o === 'object') {
    const r = o as Record<string, unknown>
    if ('v' in r && 'p' in r) out.push(r as unknown as Sourced<unknown>)
    else Object.values(r).forEach((x) => walk(x, out))
  }
  return out
}

describe('machine profiles — provenance integrity', () => {
  for (const P of PROFILES) {
    it(`${P.id}: every published/derived value cites a listed source or explains itself`, () => {
      const ids = new Set(P.sources.map((s) => s.id))
      for (const f of walk({ e: P.engine, t: P.transmission, c: P.chassis })) {
        if (f.p === 'published') expect(f.src && ids.has(f.src), JSON.stringify(f)).toBe(true)
        if (f.p === 'derived') expect(f.note, JSON.stringify(f)).toBeTruthy()
      }
    })
    it(`${P.id}: a real profile has sources; a generic one has none published`, () => {
      const fields = walk({ e: P.engine, t: P.transmission, c: P.chassis })
      if (P.real) expect(P.sources.length).toBeGreaterThan(0)
      else expect(fields.some((f) => f.p === 'published')).toBe(false)
    })
    it(`${P.id}: torque curve is consistent with stated peak torque`, () => {
      const pk = P.engine.peakTorque.v
      expect(interpCurve(P.engine.torqueCurve.v, pk.rpm)).toBeCloseTo(pk.nm, 0)
      const max = Math.max(...P.engine.torqueCurve.v.map((p) => p[1]))
      expect(max).toBeCloseTo(pk.nm, 0)
    })
  }
})

describe('Suzuki Swift 1.2 — numbers reproduce the spec sheet', () => {
  it('displacement from bore × stroke = 1,242 cm³ (published)', () => {
    const cc = (Math.PI / 4) * S.engine.bore.v ** 2 * S.engine.stroke.v * 4 * 1e6
    expect(Math.round(cc)).toBe(1242)
  })
  it('curve gives 66 kW at 6,000 rpm (published peak power)', () => {
    const T = interpCurve(S.engine.torqueCurve.v, 6000)
    const kw = (T * 6000 * 2 * Math.PI) / 60 / 1000
    expect(kw).toBeCloseTo(66, 0)
    expect(torqueFromPower(66, 6000)).toBeCloseTo(105.0, 1)
  })
  it('175/65R15 static radius ≈ 304 mm', () => {
    expect(tyreStaticRadius('175/65R15') * 1000).toBeCloseTo(304.25, 1)
  })
  it('drag-limited top speed in 5th lands near the commonly quoted ~180 km/h', () => {
    const r = S.chassis.wheelRadius.v, i = S.transmission.gears.v[4] * S.transmission.finalDrive.v
    const m = S.chassis.mass.v, cdA = S.chassis.cdA.v, crr = S.chassis.crr.v, eta = S.chassis.driveEfficiency.v
    let vTop = 0
    for (let v = 10; v < 80; v += 0.1) {
      const rpm = (v / r) * i * 60 / (2 * Math.PI)
      const drive = (interpCurve(S.engine.torqueCurve.v, rpm) * i * eta) / r
      const resist = crr * m * 9.81 + 0.5 * 1.2 * cdA * v * v
      if (drive >= resist) vTop = v
    }
    const kmh = vTop * 3.6
    expect(kmh).toBeGreaterThan(165)
    expect(kmh).toBeLessThan(195)
  })
  it('derived steering angle from 4.8 m turning circle ≈ 36°', () => {
    expect(S.chassis.maxSteerDeg.v).toBeGreaterThan(34)
    expect(S.chassis.maxSteerDeg.v).toBeLessThan(38)
  })
})

describe('academy content', () => {
  it('has every ${placeholder} filled and no leftover track/EV-only wording', async () => {
    const A = await import('../content/academy')
    const text = JSON.stringify([A.GLOSSARY, A.QUIZ, A.START_SEQUENCE, A.MAINTENANCE, A.WARNING_LIGHTS])
    expect(text).not.toMatch(/\$\{/)
    expect(text).not.toMatch(/על המסלול|on the track/)
    expect(A.QUIZ.every((q) => q.correct >= 0 && q.correct < q.options.length)).toBe(true)
  })
})

import { SUZUKI_VITARA_K14C as V } from './suzuki-vitara-k14c'
describe('Suzuki Vitara 1.4 turbo — numbers reproduce the brochure', () => {
  it('bore × stroke → 1,373 cm³', () => {
    expect(Math.round((Math.PI / 4) * V.engine.bore.v ** 2 * V.engine.stroke.v * 4 * 1e6)).toBe(1373)
  })
  it('220 N·m plateau 1,500–4,000 and 103 kW at 5,500', () => {
    for (const r of [1500, 2500, 4000]) expect(interpCurve(V.engine.torqueCurve.v, r)).toBeCloseTo(220, 0)
    expect((interpCurve(V.engine.torqueCurve.v, 5500) * 5500 * 2 * Math.PI) / 60 / 1000).toBeCloseTo(103, 0)
  })
  it('six forward gears, turbo declared', () => {
    expect(V.transmission.gears.v).toHaveLength(6)
    expect(V.engine.aspiration).toBe('turbo')
    expect(V.engine.turbo).toBeDefined()
  })
  it('drag-limited top speed near the ~200 km/h commonly quoted', () => {
    const r = V.chassis.wheelRadius.v, fd = V.transmission.finalDrive.v
    let best = 0
    for (const g of V.transmission.gears.v) {
      const i = g * fd
      for (let v = 10; v < 80; v += 0.1) {
        const rpm = (v / r) * i * 60 / (2 * Math.PI)
        const drive = (interpCurve(V.engine.torqueCurve.v, rpm) * i * V.chassis.driveEfficiency.v) / r
        if (drive >= V.chassis.crr.v * V.chassis.mass.v * 9.81 + 0.6 * V.chassis.cdA.v * v * v) best = Math.max(best, v)
      }
    }
    expect(best * 3.6).toBeGreaterThan(185)
    expect(best * 3.6).toBeLessThan(215)
  })
})

describe('body dimensions', () => {
  it('real profiles carry published exterior dimensions that fit the wheelbase', async () => {
    const { PROFILES } = await import('./registry')
    for (const p of PROFILES.filter((x) => x.body)) {
      const b = p.body!
      expect(b.length.p).toBe('published')
      const rearOverhang = b.length.v - p.chassis.wheelbase.v - b.frontOverhang.v
      expect(rearOverhang, p.id).toBeGreaterThan(0.4)
      expect(rearOverhang, p.id).toBeLessThan(1.1)
      expect(b.width.v).toBeGreaterThan(p.chassis.track.v)
    }
  })
})
