import type { FC } from 'react'
import type { L10n, Sourced, SourceRef } from '../machines/types'
export type { L10n, Sourced, SourceRef }

export interface LabSystem { id: string; name: L10n; color: string }
export interface LabPart { id: string; system: string; name: L10n; basic: L10n; eng?: L10n }
/** One stage of the machine's cycle. `at` = start time in the 0..1 cycle. */
export interface LabStep { id: string; at: number; name: L10n; basic: L10n; eng: L10n; focus: string[] }
export interface LabWhatIf { id: string; name: L10n; basic: L10n; eng: L10n; focus?: string[] }
export interface LabQuiz { q: L10n; options: L10n[]; correct: number; explain: L10n }
export interface SpecRow { label: L10n; f: Sourced<string | number>; unit?: string }
export interface SpecGroup { title: L10n; rows: SpecRow[] }
/** A real product the machine page can show (e.g. 737 MAX 8 vs A320neo). */
export interface LabVariant { id: string; name: L10n; real: boolean; specs: SpecGroup[] }
export interface LabParam { id: string; name: L10n; min: number; max: number; step: number; value: number; unit: string }
export interface FlowKind { id: string; name: L10n; color: string }

export interface MachineDef {
  id: string
  category: 'air' | 'home' | 'transport' | 'tools'
  name: L10n
  tagline: L10n
  icon: string
  systems: LabSystem[]
  parts: LabPart[]
  steps: LabStep[]
  /** seconds for one full cycle at 1× */
  cycleSeconds: number
  whatIfs: LabWhatIf[]
  variants: LabVariant[]
  sources: SourceRef[]
  params: LabParam[]
  flows: FlowKind[]
  quiz: LabQuiz[]
  camera: { pos: [number, number, number]; target: [number, number, number] }
  Scene: FC
  /** optional live read-out shown under the title card (DOM, outside the canvas) */
  Hud?: FC
  /** short honest note on what is simplified */
  caveat: L10n
}
