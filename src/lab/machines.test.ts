import { describe, it, expect } from 'vitest'
import { LAB_MACHINES } from './registry'

describe.each(LAB_MACHINES.map((m) => [m.id, m] as const))('lab machine %s', (_, m) => {
  const ids = new Set(m.parts.map((p) => p.id))
  it('steps are ordered within [0,1)', () => {
    m.steps.forEach((s, i) => { expect(s.at).toBeGreaterThanOrEqual(0); expect(s.at).toBeLessThan(1); if (i) expect(s.at).toBeGreaterThan(m.steps[i - 1].at) })
  })
  it('focus lists reference real parts', () => {
    for (const s of [...m.steps, ...m.whatIfs]) for (const f of s.focus ?? []) expect(ids, `${s.id} → ${f}`).toContain(f)
  })
  it('every spec row cites a known source', () => {
    const src = new Set(m.sources.map((s) => s.id))
    for (const v of m.variants) for (const g of v.specs) for (const r of g.rows) if (r.f.src) expect(src, r.f.src).toContain(r.f.src)
  })
  it('quiz answers are in range', () => {
    for (const q of m.quiz) expect(q.correct).toBeLessThan(q.options.length)
  })
})
