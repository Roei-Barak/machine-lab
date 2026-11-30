import { createContext, useContext } from 'react'
import type { MachineDef } from './types'
export const MachineCtx = createContext<MachineDef | null>(null)
export const useMachine = () => {
  const d = useContext(MachineCtx)
  if (!d) throw new Error('no machine')
  return d
}
