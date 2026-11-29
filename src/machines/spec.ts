/** Human-readable numbers of the active profile, for content strings. */
import { PROFILE } from './registry'

const E = PROFILE.engine, T = PROFILE.transmission
const r2 = (x: number, d = 2) => x.toFixed(d).replace(/\.?0+$/, '')
const mm = (m: number) => r2(m * 1000, 1)
const nfmt = (x: number) => Math.round(x).toLocaleString('en-US')

export const SPEC = {
  name: PROFILE.name,
  short: PROFILE.short,
  real: PROFILE.real,
  boreMm: mm(E.bore.v),
  strokeMm: mm(E.stroke.v),
  crankRMm: mm(E.stroke.v / 2),
  rodMm: mm(E.rodLength.v),
  cc: nfmt((Math.PI / 4) * E.bore.v ** 2 * E.stroke.v * 4 * 1e6),
  litresPerCyl: r2((Math.PI / 4) * E.bore.v ** 2 * E.stroke.v * 1000, 2),
  litres: r2((Math.PI / 4) * E.bore.v ** 2 * E.stroke.v * 4 * 1000, 1),
  cr: r2(E.compressionRatio.v, 1),
  gear: (n: number) => r2(T.gears.v[n - 1], 3),
  gears: T.gears.v.length,
  turbo: E.aspiration === 'turbo',
  reverse: r2(T.reverse.v, 3),
  finalDrive: r2(T.finalDrive.v, 3),
  /** status word for gear-ratio data */
  ratiosNote: (T.gears.p === 'published'
    ? { he: 'מפורסם', en: 'published' }
    : { he: 'להמחשה', en: 'illustrative' }),
  redline: E.redline.v,
}
