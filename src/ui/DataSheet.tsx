import { PROFILE, PROFILES, switchProfile } from '../machines/registry'
import type { Provenance, Sourced, L10n } from '../machines/types'
import { SPEC } from '../machines/spec'
import { interpCurve } from '../sim/drivetrain'
import { useStore } from '../state/store'
import { PHOTOS, commonsThumb, commonsPage } from '../content/photos'

type Lang = 'he' | 'en'

const PROV: Record<Provenance, { he: string; en: string; cls: string }> = {
  published: { he: 'מפורסם', en: 'Published', cls: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30' },
  derived: { he: 'נגזר', en: 'Derived', cls: 'bg-sky-500/15 text-sky-300 border-sky-500/30' },
  estimated: { he: 'משוער', en: 'Estimated', cls: 'bg-amber-500/15 text-amber-300 border-amber-500/30' },
}

export function ProvChip({ p, lang }: { p: Provenance; lang: Lang }) {
  const x = PROV[p]
  return <span className={`inline-flex shrink-0 items-center rounded border px-1.5 py-px text-[10px] font-semibold ${x.cls}`}>{x[lang]}</span>
}

type Row = { label: L10n; f: Sourced<unknown>; fmt: (v: never) => string }

const n = (d: number) => (v: number) => v.toFixed(d).replace(/\.?0+$/, '')
const mm = (v: number) => `${(v * 1000).toFixed(1).replace(/\.0$/, '')} mm`

function rows(): { title: L10n; rows: Row[] }[] {
  const E = PROFILE.engine, T = PROFILE.transmission, C = PROFILE.chassis
  return [
    {
      title: { he: 'מנוע', en: 'Engine' },
      rows: [
        { label: { he: 'קוד מנוע', en: 'Engine code' }, f: E.code, fmt: (v: string) => v },
        { label: { he: 'קדח', en: 'Bore' }, f: E.bore, fmt: mm },
        { label: { he: 'מהלך', en: 'Stroke' }, f: E.stroke, fmt: mm },
        { label: { he: 'אורך טלטל', en: 'Rod length' }, f: E.rodLength, fmt: mm },
        { label: { he: 'יחס דחיסה', en: 'Compression ratio' }, f: E.compressionRatio, fmt: (v: number) => `${n(1)(v)}:1` },
        { label: { he: 'הספק מרבי', en: 'Peak power' }, f: E.peakPower, fmt: (v: { kw: number; rpm: number }) => `${v.kw} kW @ ${v.rpm.toLocaleString('en-US')}` },
        { label: { he: 'מומנט מרבי', en: 'Peak torque' }, f: E.peakTorque, fmt: (v: { nm: number; rpm: number }) => `${v.nm} N·m @ ${v.rpm.toLocaleString('en-US')}` },
        { label: { he: 'עקומת מומנט', en: 'Torque curve' }, f: E.torqueCurve, fmt: () => '↓' },
        { label: { he: 'סל״ד סרק', en: 'Idle rpm' }, f: E.idleRpm, fmt: (v: number) => String(v) },
        { label: { he: 'סל״ד מרבי', en: 'Redline' }, f: E.redline, fmt: (v: number) => v.toLocaleString('en-US') },
        { label: { he: 'הזנת דלק', en: 'Fuel system' }, f: E.fuelSystem, fmt: () => '' },
        ...(E.turbo ? [
          { label: { he: 'לחץ טורבו מרבי', en: 'Max boost' }, f: E.turbo.maxBoostBar, fmt: (v: number) => `${v} bar` } as Row,
          { label: { he: 'בוסט מלא החל מ-', en: 'Full boost from' }, f: E.turbo.fullBoostRpm, fmt: (v: number) => `${v.toLocaleString('en-US')} rpm` } as Row,
          { label: { he: 'השהיית טורבו (קבוע זמן)', en: 'Turbo lag (time constant)' }, f: E.turbo.lagSeconds, fmt: (v: number) => `${v} s` } as Row,
        ] : []),
      ],
    },
    {
      title: { he: 'תמסורת', en: 'Transmission' },
      rows: [
        { label: { he: `יחסי הילוכים 1–${T.gears.v.length}`, en: `Gear ratios 1–${T.gears.v.length}` }, f: T.gears, fmt: (v: number[]) => v.map(n(3)).join(' · ') },
        { label: { he: 'אחורי', en: 'Reverse' }, f: T.reverse, fmt: n(3) },
        { label: { he: 'יחס סופי', en: 'Final drive' }, f: T.finalDrive, fmt: n(3) },
        ...(T.transfer ? [
          { label: { he: 'תיבת העברה: רגיל (H)', en: 'Transfer: high' }, f: T.transfer.high, fmt: n(3) } as Row,
          { label: { he: 'תיבת העברה: כוח (L)', en: 'Transfer: low' }, f: T.transfer.low, fmt: n(3) } as Row,
        ] : []),
      ],
    },
    {
      title: { he: 'שלדה ורכב', en: 'Chassis & vehicle' },
      rows: [
        { label: { he: 'מסה בסימולציה', en: 'Simulated mass' }, f: C.mass, fmt: (v: number) => `${v} kg` },
        { label: { he: 'צמיג', en: 'Tyre' }, f: C.tyre, fmt: (v: string) => v },
        { label: { he: 'רדיוס גלגול', en: 'Rolling radius' }, f: C.wheelRadius, fmt: mm },
        { label: { he: 'בסיס גלגלים', en: 'Wheelbase' }, f: C.wheelbase, fmt: (v: number) => `${n(3)(v)} m` },
        { label: { he: 'מפשק', en: 'Track' }, f: C.track, fmt: (v: number) => `${n(3)(v)} m` },
        ...(C.minTurningRadius ? [{ label: { he: 'רדיוס סיבוב מינימלי', en: 'Min turning radius' }, f: C.minTurningRadius, fmt: (v: number) => `${v} m` } as Row] : []),
        { label: { he: 'זווית היגוי מרבית', en: 'Max steer angle' }, f: C.maxSteerDeg, fmt: (v: number) => `${v}°` },
        { label: { he: 'Cd·A (גרר)', en: 'Cd·A (drag)' }, f: C.cdA, fmt: (v: number) => `${v} m²` },
        { label: { he: 'התנגדות גלגול', en: 'Rolling resistance' }, f: C.crr, fmt: n(3) },
        { label: { he: 'כוח בלימה מרבי', en: 'Max brake force' }, f: C.maxBrakeForce, fmt: (v: number) => `${v.toLocaleString('en-US')} N` },
        { label: { he: 'קיבולת מצמד', en: 'Clutch capacity' }, f: C.clutchCapacity, fmt: (v: number) => `${v} N·m` },
        { label: { he: 'אינרציית מנוע', en: 'Engine inertia' }, f: C.engineInertia, fmt: (v: number) => `${v} kg·m²` },
        ...(C.offroad ? [
          { label: { he: 'מרווח גחון', en: 'Ground clearance' }, f: C.offroad.groundClearance, fmt: mm } as Row,
          { label: { he: 'זווית גישה', en: 'Approach angle' }, f: C.offroad.approachDeg, fmt: (v: number) => `${v}°` } as Row,
          { label: { he: 'זווית מעבר (בטן)', en: 'Breakover angle' }, f: C.offroad.breakoverDeg, fmt: (v: number) => `${v}°` } as Row,
          { label: { he: 'זווית נטישה', en: 'Departure angle' }, f: C.offroad.departureDeg, fmt: (v: number) => `${v}°` } as Row,
        ] : []),
      ],
    },
  ]
}

function TorqueChart({ lang }: { lang: Lang }) {
  const pts = PROFILE.engine.torqueCurve.v
  const maxR = pts[pts.length - 1][0], maxT = Math.max(...pts.map((p) => p[1]))
  const W = 300, H = 120, pl = 30, pb = 18, pt = 8, pr = 8
  const X = (r: number) => pl + (r / maxR) * (W - pl - pr)
  const Y = (t: number) => H - pb - (t / (maxT * 1.15)) * (H - pb - pt)
  const Yp = (kw: number, maxKw: number) => H - pb - (kw / (maxKw * 1.15)) * (H - pb - pt)
  const samples = Array.from({ length: 61 }, (_, i) => (i / 60) * maxR)
  const kw = samples.map((r) => (interpCurve(pts, r) * r * 2 * Math.PI) / 60 / 1000)
  const maxKw = Math.max(...kw)
  const tq = samples.map((r) => `${X(r).toFixed(1)},${Y(interpCurve(pts, r)).toFixed(1)}`).join(' ')
  const pw = samples.map((r, i) => `${X(r).toFixed(1)},${Yp(kw[i], maxKw).toFixed(1)}`).join(' ')
  const pk = PROFILE.engine.peakTorque.v, pp = PROFILE.engine.peakPower.v
  const real = PROFILE.real
  return (
    <figure className="mt-2" dir="ltr">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="torque and power curves">
        {[0, 2000, 4000, 6000].filter((r) => r <= maxR).map((r) => (
          <g key={r}><line x1={X(r)} x2={X(r)} y1={pt} y2={H - pb} stroke="#1e2a3c" /><text x={X(r)} y={H - 4} fontSize="8" fill="#64748b" textAnchor="middle">{r}</text></g>
        ))}
        <polyline points={pw} fill="none" stroke="#38bdf8" strokeWidth="1.5" strokeDasharray="3 2" />
        <polyline points={tq} fill="none" stroke="#f59e0b" strokeWidth="2" />
        {real && <circle cx={X(pk.rpm)} cy={Y(pk.nm)} r="3.5" fill="#10b981" />}
        {real && <circle cx={X(pp.rpm)} cy={Yp(pp.kw, maxKw)} r="3.5" fill="#10b981" />}
        <text x={pl} y={pt + 6} fontSize="8" fill="#f59e0b">N·m</text>
        <text x={W - pr} y={pt + 6} fontSize="8" fill="#38bdf8" textAnchor="end">kW</text>
      </svg>
      <figcaption className="text-[10.5px] leading-snug text-slate-400" dir={lang === 'he' ? 'rtl' : 'ltr'}>
        {lang === 'he'
          ? <>כתום: מומנט · כחול מקווקו: הספק (מחושב מהמומנט){real ? <> · <span className="text-emerald-300">נקודות ירוקות: נתוני יצרן</span></> : ''}</>
          : <>Orange: torque · dashed blue: power (computed){real ? <> · <span className="text-emerald-300">green dots: maker data</span></> : ''}</>}
      </figcaption>
    </figure>
  )
}

export function DataSheet() {
  const lang = useStore((s) => s.lang) as Lang
  const groups = rows()
  const all = groups.flatMap((g) => g.rows)
  const count = (p: Provenance) => all.filter((r) => r.f.p === p).length
  const srcById = Object.fromEntries(PROFILE.sources.map((s) => [s.id, s]))
  return (
    <div className="flex h-full flex-col overflow-y-auto p-4 text-sm">
      <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">{lang === 'he' ? 'פרופיל מכונה' : 'Machine profile'}</div>
      <label className="mt-1 block">
        <span className="sr-only">{lang === 'he' ? 'בחירת רכב' : 'Choose vehicle'}</span>
        <select className="w-full rounded-lg border border-ink-600 bg-ink-800 px-3 py-2 text-sm text-white" value={PROFILE.id} onChange={(e) => switchProfile(e.target.value)}>
          {PROFILES.map((p) => <option key={p.id} value={p.id}>{p.name[lang]}{p.real ? '' : lang === 'he' ? ' (לימודי)' : ' (teaching)'}</option>)}
        </select>
      </label>
      <p className="mt-2 text-[12.5px] leading-relaxed text-slate-300">
        {PROFILE.real
          ? (lang === 'he'
            ? `${SPEC.cc} סמ״ק. ${count('published')} נתונים מפורסמים, ${count('derived')} נגזרים ו-${count('estimated')} משוערים. המרכב בתלת-ממד סכמטי ואינו מייצג את צורת הרכב.`
            : `${SPEC.cc} cc. ${count('published')} published, ${count('derived')} derived, ${count('estimated')} estimated values. The 3D body is schematic, not this car's shape.`)
          : (lang === 'he' ? 'רכב לימודי: כל הערכים טיפוסיים ואינם של דגם מסוים.' : 'Teaching car: all values are typical, not of a specific model.')}
      </p>
      <div className="mt-2 flex flex-wrap gap-1.5 text-[10.5px] text-slate-400">
        {(['published', 'derived', 'estimated'] as Provenance[]).map((p) => <ProvChip key={p} p={p} lang={lang} />)}
      </div>

      {(PHOTOS[PROFILE.id] ?? []).length > 0 && (
        <section className="mt-4">
          <h3 className="mb-1 text-[12px] font-bold text-accent">{lang === 'he' ? 'תמונות אמיתיות' : 'Real photographs'}</h3>
          <div className="grid grid-cols-2 gap-2">
            {PHOTOS[PROFILE.id].map((p) => (
              <figure key={p.file} className="overflow-hidden rounded-lg border border-ink-700 bg-ink-800">
                <a href={commonsPage(p.file)} target="_blank" rel="noreferrer"><img src={commonsThumb(p.file, 480)} alt={p[lang]} loading="lazy" className="aspect-[4/3] w-full object-cover" /></a>
                <figcaption className="px-1.5 py-1 text-[10.5px] leading-tight text-slate-400">{p[lang]} · <span dir="ltr">{p.author}</span> · <a className="text-sky-400 hover:underline" href={commonsPage(p.file)} target="_blank" rel="noreferrer">{lang === 'he' ? 'רישיון' : 'licence'}</a></figcaption>
              </figure>
            ))}
          </div>
        </section>
      )}

      {groups.map((g) => (
        <section key={g.title.en} className="mt-4">
          <h3 className="mb-1 text-[12px] font-bold text-accent">{g.title[lang]}</h3>
          <dl className="divide-y divide-ink-700 rounded-lg border border-ink-700">
            {g.rows.map((r) => {
              const v = r.label.en === 'Fuel system' ? (r.f.v as L10n)[lang] : (r.fmt as (v: unknown) => string)(r.f.v)
              const src = r.f.src ? srcById[r.f.src] : undefined
              return (
                <div key={r.label.en} className="px-2.5 py-1.5">
                  <div className="flex items-center gap-2">
                    <dt className="flex-1 text-[12px] text-slate-400">{r.label[lang]}</dt>
                    <dd className="font-mono text-[12.5px] text-white" dir="ltr">
                      {v}{src && <a href={src.url} target="_blank" rel="noreferrer" title={src.title} className="ms-0.5 align-super text-[9.5px] text-sky-400 hover:underline">[{PROFILE.sources.indexOf(src) + 1}]</a>}
                    </dd>
                    <ProvChip p={r.f.p} lang={lang} />
                  </div>
                  {r.label.en === 'Torque curve' && <TorqueChart lang={lang} />}
                  {r.f.note && <p className="mt-0.5 text-[10.5px] leading-snug text-slate-500">{r.f.note[lang]}</p>}
                </div>
              )
            })}
          </dl>
        </section>
      ))}

      {PROFILE.sources.length > 0 && (
        <section className="mt-4">
          <h3 className="mb-1 text-[12px] font-bold text-accent">{lang === 'he' ? 'מקורות' : 'Sources'}</h3>
          <ul className="space-y-1 text-[11.5px]">
            {PROFILE.sources.map((s) => (
              <li key={s.id}><span className="text-slate-500">[{PROFILE.sources.indexOf(s) + 1}] </span><a href={s.url} target="_blank" rel="noreferrer" className="text-sky-400 hover:underline" dir="ltr">{s.title}</a> <span className="text-slate-500">({lang === 'he' ? 'נבדק' : 'accessed'} {s.accessed})</span></li>
            ))}
          </ul>
        </section>
      )}
      <p className="mt-4 text-[10.5px] leading-snug text-slate-500">
        {lang === 'he'
          ? 'מודלי התרמיקה, לחץ השמן, המצמד והתקלות להמחשה בכל פרופיל. רכב חדש נוסף כקובץ אחד ב-src/machines.'
          : 'Thermal, oil-pressure, clutch and fault models are illustrative for every profile. A new vehicle is one file in src/machines.'}
      </p>
    </div>
  )
}
