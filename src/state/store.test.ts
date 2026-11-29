import { describe, it, expect, beforeEach } from 'vitest'
import { useStore, RPM_IDLE, setPedalHold } from './store'
import { isPartVisible, cylinderFocusFactor } from './visibility'
import { COMPONENTS, COMPONENT_BY_TYPE, SYSTEMS, defaultInstance, typeOf } from '../content/catalog'

const initial = useStore.getState()
beforeEach(() => useStore.setState(initial, true))

describe('simulation clock', () => {
  it('does not advance while stopped', () => {
    useStore.getState().tick(1)
    expect(useStore.getState().crankDeg).toBe(0)
  })

  it('advances at rpm × timeScale once spun up', () => {
    useStore.setState({ running: true, speedFactor: 1, rpm: 600, timeScale: 0.1 })
    useStore.getState().tick(1) // 600 rpm = 10 rev/s → ×0.1 = 1 rev/s = 360°
    expect(useStore.getState().crankDeg).toBeCloseTo(360, 6)
    useStore.getState().tick(1)
    expect(useStore.getState().crankDeg).toBeCloseTo(0, 6) // wraps at 720
  })

  it('spins up gradually after start, spins down after stop', () => {
    useStore.getState().toggleEngine()
    useStore.getState().tick(0.4)
    const f = useStore.getState().speedFactor
    expect(f).toBeGreaterThan(0)
    expect(f).toBeLessThan(1)
    useStore.getState().toggleEngine()
    for (let i = 0; i < 40; i++) useStore.getState().tick(0.1)
    expect(useStore.getState().speedFactor).toBe(0)
  })

  it('pause freezes crank; stepping wraps within 0..720 and pauses', () => {
    useStore.setState({ running: true, speedFactor: 1, paused: true })
    useStore.getState().tick(1)
    expect(useStore.getState().crankDeg).toBe(0)
    useStore.getState().stepCrank(-5)
    expect(useStore.getState().crankDeg).toBe(715)
    expect(useStore.getState().paused).toBe(true)
  })

  it('tour preset sets up journey 1', () => {
    useStore.getState().startTour()
    const s = useStore.getState()
    expect(s.viewLevel).toBe('engine')
    expect(s.running).toBe(true)
    expect(s.rpm).toBe(RPM_IDLE)
    expect(s.selectedCylinder).toBe(1)
    expect(s.blockOpacity).toBeLessThan(0.3)
  })

  it('selecting a cylinder-specific part focuses that cylinder', () => {
    useStore.getState().select('exhaustValve:3b')
    expect(useStore.getState().selectedCylinder).toBe(3)
  })
})

describe('drive mode', () => {
  it('switching to drive keeps engine state and sets real-time', () => {
    useStore.setState({ running: true, speedFactor: 1, rpm: 900 })
    useStore.getState().setMode('drive')
    const s = useStore.getState()
    expect(s.mode).toBe('drive')
    expect(s.drive.running).toBe(true)
    expect(s.timeScale).toBe(1)
  })
  it('first gear + throttle moves the car; crank follows engine speed', () => {
    useStore.getState().setMode('drive')
    useStore.getState().toggleEngine()
    useStore.getState().shift(1)
    useStore.setState({ throttle: 0.6 })
    setPedalHold('throttle', true)
    for (let i = 0; i < 300; i++) useStore.getState().tick(1 / 60)
    setPedalHold('throttle', false)
    const s = useStore.getState()
    expect(s.drive.v).toBeGreaterThan(1)
    expect(s.crankDeg).not.toBe(0)
  })
  it('without clutch assist, shifting with the clutch released is refused', () => {
    useStore.getState().setMode('drive')
    useStore.getState().toggleEngine()
    useStore.setState({ clutchAssist: false, clutchPedal: 0 })
    useStore.getState().shift(1)
    expect(useStore.getState().gear).toBe(0)
    expect(useStore.getState().message.text).toBe('needClutch')
    useStore.setState({ clutchPedal: 1 })
    useStore.getState().shift(1)
    expect(useStore.getState().gear).toBe(1)
  })
  it('demo script advances steps and applies their patches', () => {
    useStore.getState().startDemo('differential')
    expect(useStore.getState().mode).toBe('drive')
    expect(useStore.getState().ghostKeep).toContain('differential')
    for (let i = 0; i < 7 * 60; i++) useStore.getState().tick(1 / 60)
    expect(useStore.getState().demo?.step).toBe(1)
    expect(useStore.getState().steer).toBeGreaterThan(0.5)
    useStore.getState().stopDemo()
    expect(useStore.getState().demo).toBeNull()
  })
})

describe('faults', () => {
  it('oil leak drains the level and drops oil pressure', async () => {
    const { oilPressure } = await import('../sim/drivetrain')
    useStore.setState({ running: true, speedFactor: 1, rpm: 2000 })
    useStore.getState().toggleFault('oilLeak')
    for (let i = 0; i < 60 * 180; i++) useStore.getState().tick(1 / 60)
    const s = useStore.getState()
    expect(s.levels.oil).toBeLessThan(0.1)
    expect(oilPressure(2000, true, s.levels.oil)).toBeLessThan(0.5)
    expect(s.risk.oil).toBeGreaterThan(0)
    s.repairAll()
    expect(useStore.getState().levels.oil).toBe(1)
  })
  it('thermostat stuck closed overheats; stuck open stays cool', () => {
    useStore.setState({ running: true, speedFactor: 1, rpm: 3000, timeScale: 1, coolantT: 85, faults: { thermostatStuckClosed: true } })
    for (let i = 0; i < 60 * 60; i++) useStore.getState().tick(1 / 60)
    expect(useStore.getState().coolantT).toBeGreaterThan(110)
    useStore.setState({ coolantT: 40, faults: { thermostatStuckOpen: true }, rpm: 900 })
    for (let i = 0; i < 60 * 60; i++) useStore.getState().tick(1 / 60)
    expect(useStore.getState().coolantT).toBeLessThan(80)
  })
  it('flat battery prevents starting', () => {
    useStore.setState({ faults: { batteryDead: true } })
    useStore.getState().toggleEngine()
    expect(useStore.getState().running).toBe(false)
    expect(useStore.getState().message.text).toBe('batteryDead')
  })
  it('modifiers: worn clutch, misfire, brake-fluid loss, A/C load', async () => {
    const { driveMods } = await import('./store')
    const m = driveMods({ faults: { clutchWorn: true, misfire3: true }, levels: { oil: 1, coolant: 1, brakeFluid: 0.2, gearOil: 1, refrigerant: 1 }, acOn: true })
    expect(m.clutchScale).toBeLessThan(0.5)
    expect(m.torqueScale).toBe(0.75)
    expect(m.brakeScale).toBeCloseTo(0.5)
    expect(m.accessoryTorque).toBeGreaterThan(0)
  })
})

describe('visibility rules', () => {
  const base = { partId: 'piston:1', system: 'engineCore' as const, hiddenSystems: {}, isolate: null, viewLevel: 'vehicle' as const, inEngine: true }
  it('hidden system hides part', () => expect(isPartVisible({ ...base, hiddenSystems: { engineCore: true } })).toBe(false))
  it('engine view hides non-engine parts', () => {
    expect(isPartVisible({ ...base, viewLevel: 'engine', inEngine: false })).toBe(false)
    expect(isPartVisible({ ...base, viewLevel: 'engine' })).toBe(true)
  })
  it('part isolate shows only that part', () => {
    expect(isPartVisible({ ...base, isolate: { kind: 'part', id: 'piston:1' } })).toBe(true)
    expect(isPartVisible({ ...base, partId: 'piston:2', isolate: { kind: 'part', id: 'piston:1' } })).toBe(false)
  })
  it('system isolate', () => {
    expect(isPartVisible({ ...base, isolate: { kind: 'system', id: 'valvetrain' } })).toBe(false)
    expect(isPartVisible({ ...base, isolate: { kind: 'system', id: 'engineCore' } })).toBe(true)
  })
  it('cylinder focus dims other cylinders only', () => {
    expect(cylinderFocusFactor('piston:2', 1)).toBeLessThan(1)
    expect(cylinderFocusFactor('piston:1', 1)).toBe(1)
    expect(cylinderFocusFactor('crankshaft:0', 1)).toBe(1)
  })
})

describe('content integrity', () => {
  it('every connection points to a known component', () => {
    for (const c of COMPONENTS) for (const k of c.connects) expect(COMPONENT_BY_TYPE[k], `${c.type}→${k}`).toBeDefined()
  })
  it('every component belongs to a known system and has both languages', () => {
    const ids = new Set(SYSTEMS.map((s) => s.id))
    for (const c of COMPONENTS) {
      expect(ids.has(c.system)).toBe(true)
      for (const f of ['name', 'what', 'purpose', 'howSimple', 'how', 'failure', 'behavior', 'location'] as const) {
        expect(c[f].he.length, `${c.type}.${f}.he`).toBeGreaterThan(0)
        expect(c[f].en.length, `${c.type}.${f}.en`).toBeGreaterThan(0)
      }
    }
  })
  it('default instances resolve to their type', () => {
    for (const c of COMPONENTS) expect(typeOf(defaultInstance(c.type))).toBe(c.type)
  })
})
