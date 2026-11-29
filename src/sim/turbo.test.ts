import { describe, it, expect, vi } from 'vitest'

describe('turbo lag model (Vitara profile)', () => {
  it('steady state reproduces the published curve; zero boost gives less torque; boost builds with lag', async () => {
    vi.resetModules()
    ;(globalThis as unknown as { location: unknown }).location = { hash: '#suzuki-vitara-14t-6mt', search: '' }
    const D = await import('./drivetrain')
    expect(D.TURBO).not.toBeNull()
    expect(D.N_GEARS).toBe(6)
    const full = D.engineTorque(2500, 1, true, 1)
    const none = D.engineTorque(2500, 1, true, 0)
    expect(full).toBeCloseTo(220, 0)
    expect(none).toBeLessThan(full * 0.6)
    let b = 0
    for (let t = 0; t < 0.6; t += 0.01) b = D.stepBoost(b, 1, 0.01)
    expect(b).toBeGreaterThan(0.55)
    expect(b).toBeLessThan(0.7)
    delete (globalThis as unknown as { location?: unknown }).location
    vi.resetModules()
  })
})
