import { create } from 'zustand'

export type LabMode = 'explode' | 'flow' | 'cycle' | 'whatif'

interface LabState {
  mode: LabMode
  selected: string | null
  explode: number // 0..1
  t: number // cycle time 0..1
  playing: boolean
  speed: number
  whatIf: string | null
  variant: string
  params: Record<string, number>
  focusDim: boolean
  set: (p: Partial<LabState>) => void
  setParam: (id: string, v: number) => void
}

export const useLab = create<LabState>((set) => ({
  mode: 'cycle',
  selected: null,
  explode: 0,
  t: 0,
  playing: true,
  speed: 1,
  whatIf: null,
  variant: '',
  params: {},
  focusDim: true,
  set: (p) => set(p),
  setParam: (id, v) => set((s) => ({ params: { ...s.params, [id]: v } })),
}))

/** index of the active step for cycle time t */
export function stepIndex(steps: { at: number }[], t: number): number {
  let k = 0
  for (let i = 0; i < steps.length; i++) if (t >= steps[i].at) k = i
  return k
}
