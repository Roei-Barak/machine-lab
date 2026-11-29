import { GENERIC_I4 } from './generic-i4'
import { SUZUKI_SWIFT_K12C } from './suzuki-swift-k12c'
import { SUZUKI_VITARA_K14C } from './suzuki-vitara-k14c'
import { SUZUKI_JIMNY_K15B } from './suzuki-jimny-k15b'
import type { MachineProfile } from './types'

export const PROFILES: MachineProfile[] = [GENERIC_I4, SUZUKI_SWIFT_K12C, SUZUKI_VITARA_K14C, SUZUKI_JIMNY_K15B]
export const PROFILE_BY_ID: Record<string, MachineProfile> = Object.fromEntries(PROFILES.map((p) => [p.id, p]))

const KEY = 'machine-lab:profile'

/** Resolve the active profile once, at load: #<id> → ?m=<id> → saved choice → generic. */
function resolve(): MachineProfile {
  try {
    const h = (globalThis.location?.hash ?? '').replace(/^#/, '')
    if (h && PROFILE_BY_ID[h]) return PROFILE_BY_ID[h]
    const q = new URLSearchParams(globalThis.location?.search ?? '').get('m')
    if (q && PROFILE_BY_ID[q]) return PROFILE_BY_ID[q]
    const saved = globalThis.localStorage?.getItem(KEY)
    if (saved && PROFILE_BY_ID[saved]) return PROFILE_BY_ID[saved]
  } catch { /* storage may be blocked */ }
  return GENERIC_I4
}

export const PROFILE: MachineProfile = resolve()

/**
 * Switching profiles rebuilds every geometry and constant, so the page reloads with the new id.
 * (All sim modules read PROFILE once at import; a reload keeps them consistent.)
 */
export function switchProfile(id: string) {
  if (!PROFILE_BY_ID[id] || id === PROFILE.id) return
  try { globalThis.localStorage?.setItem(KEY, id) } catch { /* ignore */ }
  // a plain #id survives inside sandboxed viewers where query strings do not
  globalThis.location.hash = id
  globalThis.location.reload()
}
