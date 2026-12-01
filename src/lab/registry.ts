import type { MachineDef } from './types'
import { JET } from './machines/jet'
import { F16 } from './machines/f16'
import { AC } from './machines/ac'
import { FRIDGE } from './machines/fridge'
import { GONDOLA } from './machines/gondola'
import { DRILL } from './machines/drill'
import { DIESEL } from './machines/diesel'
import { STEAM } from './machines/steam'
import { WELDER } from './machines/welder'

export const LAB_MACHINES: MachineDef[] = [JET, F16, AC, FRIDGE, GONDOLA, DRILL, DIESEL, STEAM, WELDER]
export const LAB_BY_ID: Record<string, MachineDef> = Object.fromEntries(LAB_MACHINES.map((m) => [m.id, m]))
