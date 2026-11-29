import type { SystemId } from '../content/catalog'

export type IsolateTarget = { kind: 'part'; id: string } | { kind: 'system'; id: SystemId } | null

export interface VisibilityInput {
  partId: string
  system: SystemId
  hiddenSystems: Partial<Record<SystemId, boolean>>
  isolate: IsolateTarget
  viewLevel: 'vehicle' | 'engine' | 'drivetrain'
  /** Parts belonging to the engine assembly are shown in engine view. */
  inEngine: boolean
}

/** Pure, testable visibility rule for every selectable part. */
export function isPartVisible(v: VisibilityInput): boolean {
  if (v.hiddenSystems[v.system]) return false
  if (v.viewLevel === 'engine' && !v.inEngine) return false
  if (v.viewLevel === 'drivetrain' && v.system === 'body') return false
  if (v.isolate) {
    if (v.isolate.kind === 'system') return v.system === v.isolate.id
    // isolating an instance also keeps sibling instances of the same cylinder group hidden
    return v.partId === v.isolate.id
  }
  return true
}

/** Opacity multiplier when a single cylinder is being studied. */
export function cylinderFocusFactor(partId: string, selectedCylinder: number | null): number {
  if (selectedCylinder == null) return 1
  const inst = partId.split(':')[1] ?? ''
  const m = inst.match(/^([1-4])/)
  if (!m) return 1
  return Number(m[1]) === selectedCylinder ? 1 : 0.18
}
