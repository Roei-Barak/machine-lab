import type { MachineDef } from './types'
import { JET } from './machines/jet'
import { F16 } from './machines/f16'
import { AC } from './machines/ac'

export const LAB_MACHINES: MachineDef[] = [JET, F16, AC]
export const LAB_BY_ID: Record<string, MachineDef> = Object.fromEntries(LAB_MACHINES.map((m) => [m.id, m]))
