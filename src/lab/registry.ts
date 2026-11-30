import type { MachineDef } from './types'
import { JET } from './machines/jet'

export const LAB_MACHINES: MachineDef[] = [JET]
export const LAB_BY_ID: Record<string, MachineDef> = Object.fromEntries(LAB_MACHINES.map((m) => [m.id, m]))
