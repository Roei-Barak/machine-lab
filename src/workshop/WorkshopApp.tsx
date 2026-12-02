import { useEffect, useMemo, useRef, useState } from 'react'
import { useStore } from '../state/store'
import { CARS, CAR_BY_ID, ENGINES, ENGINE_BY_ID, SOURCES, PROCEDURES, type Car, type Engine } from './data'
import { simulate, torqueAt, type Result } from './sim'
import { Stage, CarModel, EngineBay, DragRace, GarageScene } from './Scenes'
import { ProvChip } from '../ui/DataSheet'
import { PHOTOS, commonsThumb, commonsPage } from '../content/photos'
import type { Sourced, L10n } from '../machines/types'
import { DynoTab } from './DynoTab'

type Lang = 'he' | 'en'
type Tab = 'dyno' | 'swap' | 'compare' | 'garage'
const SRC = Object.fromEntries(SOURCES.map((s, i) => [s.id, { ...s, n: i + 1 }]))

function Cite({ f }: { f: Sourced<unknown> }) {
  const s = f.src ? SRC[f.src] : undefined
  return s ? <a href={s.url} target="_blank" rel="noreferrer" title={s.title} className="ms-0.5 align-super text-[9.5px] text-sky-400 hover:underline">[{s.n}]</a> : null
}
const sel = 'rounded-lg border border-ink-600 bg-ink-800 px-2 py-1.5 text-sm text-white'
const fmt = (x: number | null, d = 1) => (x === null ? '—' : x.toFixed(d))

function CarPick({ v, on, lang }: { v: string; on: (id: string) => void; lang: Lang }) {
  return <select className={sel} value={v} onChange={(e) => on(e.target.value)}>{CARS.map((c) => <option key={c.id} value={c.id}>{c.name[lang]}</option>)}</select>
}
function EnginePick({ v, on, lang }: { v: string; on: (id: string) => void; lang: Lang }) {
  return <select className={sel} value={v} onChange={(e) => on(e.target.value)}>{ENGINES.map((e) => <option key={e.id} value={e.id}>{e.name[lang]}</option>)}</select>
}

function TorqueChart({ engines, lang }: { engines: Engine[]; lang: Lang }) {
  const W = 360, H = 170, maxR = Math.max(...engines.map((e) => e.redline.v)) + 300, maxT = Math.max(...engines.map((e) => e.peakTorque.v.nm)) * 1.1
  const col = ['#38bdf8', '#f59e0b', '#a78bfa']
  return (
    <svg viewBox={`0 0 ${W} ${H + 24}`} className="w-full" style={{ direction: "ltr" }}>
      {[0, 0.25, 0.5, 0.75, 1].map((k) => <g key={k}><line x1={34} x2={W} y1={H - k * (H - 10)} y2={H - k * (H - 10)} stroke="#1f2937" /><text x={30} y={H - k * (H - 10) + 3} fontSize="9" fill="#64748b" textAnchor="end">{Math.round(k * maxT)}</text></g>)}
      {[0, 2000, 4000, 6000].filter((r) => r < maxR).map((r) => <text key={r} x={34 + (r / maxR) * (W - 34)} y={H + 12} fontSize="9" fill="#64748b" textAnchor="middle">{r}</text>)}
      {engines.map((e, i) => {
        const pts: string[] = []
        for (let r = 800; r <= e.redline.v; r += 100) pts.push(`${34 + (r / maxR) * (W - 34)},${H - (torqueAt(e, r) / maxT) * (H - 10)}`)
        return <polyline key={e.id + i} points={pts.join(' ')} fill="none" stroke={col[i]} strokeWidth={2} />
      })}
      <text x={W} y={H + 22} fontSize="9" fill="#64748b" textAnchor="end">rpm · N·m ({lang === 'he' ? 'צורה משוערת' : 'shape estimated'})</text>
    </svg>
  )
}

function Stat({ label, a, b, better }: { label: string; a: string; b?: string; better?: 'lo' | 'hi' }) {
  const na = parseFloat(a), nb = b !== undefined ? parseFloat(b) : NaN
  const win = (x: number, y: number) => !!better && !isNaN(x) && !isNaN(y) && x !== y && (better === 'lo' ? x < y : x > y)
  return (
    <div className="flex items-center gap-2 border-b border-ink-700 px-2 py-1.5 text-[12.5px]">
      <span className="flex-1 text-slate-400">{label}</span>
      <span dir="ltr" className={`w-24 text-end font-mono ${win(na, nb) ? 'text-emerald-300' : 'text-white'}`}>{a}</span>
      {b !== undefined && <span dir="ltr" className={`w-24 text-end font-mono ${win(nb, na) ? 'text-emerald-300' : 'text-white'}`}>{b}</span>}
    </div>
  )
}

function Warnings({ car, engine, r, lang }: { car: Car; engine: Engine; r: Result; lang: Lang }) {
  const he = lang === 'he'
  const w: string[] = []
  if (!r.fits) w.push(he ? `המנוע בנוי להתקנה ${engine.layouts.includes('longitudinal') ? 'אורכית' : 'רוחבית'}, והרכב בנוי להתקנה ${car.layout === 'longitudinal' ? 'אורכית' : 'רוחבית'}. בפועל צריך הסבה מלאה: תושבות, תיבה, גלי הנעה.` : `The engine is built for ${engine.layouts.join('/')} mounting; this car is ${car.layout}. A real swap needs mounts, gearbox and driveshafts.`)
  if (r.gearboxOverload) w.push(he ? `מומנט השיא ${engine.peakTorque.v.nm} נ״מ גבוה מהדירוג המשוער של התיבה והמצמד (${car.gearboxRating.v} נ״מ).` : `Peak torque ${engine.peakTorque.v.nm} N·m exceeds the estimated gearbox/clutch rating (${car.gearboxRating.v} N·m).`)
  if (r.tractionLimited) w.push(he ? 'הצמיגים מחליקים בהאצה: הכוח עולה על האחיזה בסרן המונע, והזמן מוגבל באחיזה ולא במנוע.' : 'Wheelspin at launch: force exceeds grip on the driven axle, so times are grip-limited, not engine-limited.')
  if (!w.length) return null
  return <ul className="mt-2 space-y-1">{w.map((x) => <li key={x} className="rounded border border-amber-500/30 bg-amber-500/10 px-2 py-1 text-[12px] text-amber-200">⚠ {x}</li>)}</ul>
}

function Photos({ car, lang }: { car: Car; lang: Lang }) {
  const ps = PHOTOS[car.photos] ?? []
  if (!ps.length) return <p className="text-[11.5px] text-slate-500">{lang === 'he' ? 'עוד אין תמונות לרכב הזה.' : 'No photos for this car yet.'}</p>
  return (
    <div className="grid grid-cols-2 gap-1.5">
      {ps.map((p) => (
        <a key={p.file} href={commonsPage(p.file)} target="_blank" rel="noreferrer" className="overflow-hidden rounded border border-ink-700">
          <img src={commonsThumb(p.file, 400)} alt={p[lang]} loading="lazy" className="aspect-[4/3] w-full object-cover" />
          <div className="px-1 py-0.5 text-[10px] text-slate-400">{p[lang]} · {p.author}</div>
        </a>
      ))}
    </div>
  )
}

/* ---------------- swap ---------------- */
function Swap({ lang }: { lang: Lang }) {
  const he = lang === 'he'
  const [carId, setCar] = useState('jimny'), [engId, setEng] = useState('coyote')
  const car = CAR_BY_ID[carId], eng = ENGINE_BY_ID[engId], stockE = ENGINE_BY_ID[car.stockEngine]
  const rs = useMemo(() => simulate({ car, engine: stockE }), [car, stockE])
  const rn = useMemo(() => simulate({ car, engine: eng }), [car, eng])
  const camX = car.profile.body!.length.v / 2
  return (
    <div className="grid h-full gap-3 lg:grid-cols-[1fr_400px]">
      <div className="relative min-h-[320px] overflow-hidden rounded-xl border border-ink-700">
        <Stage cam={[camX + 3.2, 2.6, 4.4]} target={[camX - 1.2, 0.7, 0]}>
          <CarModel car={car} opacity={0.32} />
          <EngineBay car={car} engine={eng} />
        </Stage>
        <div className={`pointer-events-none absolute start-2 top-2 rounded px-2 py-1 text-[12px] ${rn.fits ? 'bg-ink-900/85 text-slate-200' : 'bg-red-900/90 text-red-100'}`}>{eng.code} · {eng.config} · {eng.litres} L{eng.aspiration === 'turbo' ? ' turbo' : ''}{rn.fits ? '' : he ? ' · לא מתאים לתא המנוע (מסומן באדום)' : ' · does not fit this bay (red)'}</div>
      </div>
      <aside className="overflow-y-auto rounded-xl border border-ink-700 bg-ink-900/80 p-3 text-sm">
        <div className="grid grid-cols-2 gap-2"><label className="text-[11px] text-slate-400">{he ? 'רכב' : 'Car'}<CarPick v={carId} on={setCar} lang={lang} /></label><label className="text-[11px] text-slate-400">{he ? 'מנוע' : 'Engine'}<EnginePick v={engId} on={setEng} lang={lang} /></label></div>
        <div className="mt-3 flex gap-2 text-[11px] text-slate-400"><span className="flex-1" /><span className="w-24 text-end">{he ? 'מקורי' : 'Stock'} · {stockE.code}</span><span className="w-24 text-end">{he ? 'אחרי החלפה' : 'Swapped'} · {eng.code}</span></div>
        <div className="rounded-lg border border-ink-700">
          <Stat label={he ? 'הספק שיא (קו״ט)' : 'Peak power (kW)'} a={`${stockE.peakPower.v.kw}`} b={`${eng.peakPower.v.kw}`} better="hi" />
          <Stat label={he ? 'מומנט שיא (נ״מ)' : 'Peak torque (N·m)'} a={`${stockE.peakTorque.v.nm}`} b={`${eng.peakTorque.v.nm}`} better="hi" />
          <Stat label={he ? 'משקל רכב (ק״ג)' : 'Car mass (kg)'} a={rs.massKg.toFixed(0)} b={rn.massKg.toFixed(0)} better="lo" />
          <Stat label={he ? 'קו״ט לטון' : 'kW per tonne'} a={rs.kwPerTonne.toFixed(0)} b={rn.kwPerTonne.toFixed(0)} better="hi" />
          <Stat label={he ? '0–100 קמ״ש (שנ׳)' : '0–100 km/h (s)'} a={fmt(rs.t100)} b={fmt(rn.t100)} better="lo" />
          <Stat label={he ? '400 מ׳ (שנ׳)' : '400 m (s)'} a={fmt(rs.t400)} b={fmt(rn.t400)} better="lo" />
          <Stat label={he ? 'מהירות מרבית (קמ״ש)' : 'Top speed (km/h)'} a={rs.vmax.toFixed(0)} b={rn.vmax.toFixed(0)} better="hi" />
        </div>
        <Warnings car={car} engine={eng} r={rn} lang={lang} />
        <h3 className="mt-3 text-[12px] font-bold text-accent">{he ? 'עקומות מומנט' : 'Torque curves'}</h3>
        <TorqueChart engines={[stockE, eng]} lang={lang} />
        <div className="flex gap-3 text-[11px]"><span className="text-sky-400">— {stockE.code}</span><span className="text-amber-400">— {eng.code}</span></div>
        <h3 className="mt-3 text-[12px] font-bold text-accent">{he ? 'נתוני המנוע' : 'Engine data'}</h3>
        <div className="space-y-1 text-[12px]">
          {([[he ? 'הספק' : 'Power', `${eng.peakPower.v.kw} kW @ ${eng.peakPower.v.rpm}`, eng.peakPower], [he ? 'מומנט' : 'Torque', `${eng.peakTorque.v.nm} N·m @ ${eng.peakTorque.v.rpm}`, eng.peakTorque], [he ? 'משקל מנוע' : 'Engine mass', `${eng.mass.v} kg`, eng.mass], [he ? 'עקומה' : 'Curve', he ? 'צורה' : 'shape', eng.curve]] as [string, string, Sourced<unknown>][]).map(([l, v, f]) => (
            <div key={l} className="flex items-center gap-2"><span className="flex-1 text-slate-400">{l}</span><span dir="ltr" className="font-mono text-white">{v}<Cite f={f} /></span><ProvChip p={f.p} lang={lang} /></div>
          ))}
        </div>
        <p className="mt-3 text-[11px] leading-relaxed text-slate-500">{he ? 'הזמנים והמהירויות נגזרים מסימולציה: עקומת מומנט, יחסי העברה, מסה, גרר אווירודינמי משוער, אחיזה (μ≈0.9) והחלפת הילוך של 0.5 שנ׳. הם להשוואה, לא נתון יצרן. התיבה נשארת של הרכב המקורי.' : 'Times and speeds are derived from a simulation: torque curve, gearing, mass, estimated drag, grip (μ≈0.9) and a 0.5 s shift. For comparison, not maker figures. The car keeps its own gearbox.'}</p>
      </aside>
    </div>
  )
}

/* ---------------- compare ---------------- */
function Compare({ lang }: { lang: Lang }) {
  const he = lang === 'he'
  const [ca, setCa] = useState('swift'), [ea, setEa] = useState('k12c'), [cb, setCb] = useState('jimny'), [eb, setEb] = useState('k15b')
  const A = CAR_BY_ID[ca], B = CAR_BY_ID[cb], EA = ENGINE_BY_ID[ea], EB = ENGINE_BY_ID[eb]
  const ra = useMemo(() => simulate({ car: A, engine: EA }), [A, EA]), rb = useMemo(() => simulate({ car: B, engine: EB }), [B, EB])
  const clock = useRef(0), [run, setRun] = useState(0)
  const [t, setT] = useState(0)
  useEffect(() => { clock.current = 0; let raf = 0, last = performance.now(); const tick = (n: number) => { clock.current += (n - last) / 1000; last = n; setT(clock.current); if (clock.current < 25) raf = requestAnimationFrame(tick) }; raf = requestAnimationFrame(tick); return () => cancelAnimationFrame(raf) }, [run, ca, cb, ea, eb])
  const sp = (r: Result) => { const tr = r.trace; let i = 0; while (i < tr.length - 1 && tr[i + 1].t < t) i++; return tr[i] ?? { v: 0, gear: 1, rpm: 0, x: 0 } }
  const pa = sp(ra), pb = sp(rb)
  const pa_ = A.profile, pb_ = B.profile
  const rows: [string, string, string, 'lo' | 'hi' | undefined][] = [
    [he ? 'מנוע' : 'Engine', EA.code, EB.code, undefined],
    [he ? 'הספק (קו״ט)' : 'Power (kW)', `${EA.peakPower.v.kw}`, `${EB.peakPower.v.kw}`, 'hi'],
    [he ? 'מומנט (נ״מ)' : 'Torque (N·m)', `${EA.peakTorque.v.nm}`, `${EB.peakTorque.v.nm}`, 'hi'],
    [he ? 'משקל (ק״ג)' : 'Mass (kg)', ra.massKg.toFixed(0), rb.massKg.toFixed(0), 'lo'],
    [he ? 'אורך (מ׳)' : 'Length (m)', `${pa_.body!.length.v}`, `${pb_.body!.length.v}`, undefined],
    [he ? 'רוחב (מ׳)' : 'Width (m)', `${pa_.body!.width.v}`, `${pb_.body!.width.v}`, undefined],
    [he ? 'גובה (מ׳)' : 'Height (m)', `${pa_.body!.height.v}`, `${pb_.body!.height.v}`, undefined],
    [he ? 'בסיס גלגלים (מ׳)' : 'Wheelbase (m)', `${pa_.chassis.wheelbase.v}`, `${pb_.chassis.wheelbase.v}`, undefined],
    [he ? 'מרווח גחון (מ״מ)' : 'Ground clearance (mm)', `${pa_.body!.groundClearance.v * 1000}`, `${pb_.body!.groundClearance.v * 1000}`, 'hi'],
    [he ? 'צמיג' : 'Tyre', pa_.chassis.tyre.v, pb_.chassis.tyre.v, undefined],
    [he ? 'הילוכים' : 'Gears', `${pa_.transmission.gears.v.length}`, `${pb_.transmission.gears.v.length}`, undefined],
    [he ? 'יחס סופי' : 'Final drive', `${pa_.transmission.finalDrive.v}`, `${pb_.transmission.finalDrive.v}`, undefined],
    [he ? 'הנעה' : 'Drive', A.drive.toUpperCase() + (pa_.transmission.transfer ? ' / 4×4' : ''), B.drive.toUpperCase() + (pb_.transmission.transfer ? ' / 4×4' : ''), undefined],
    [he ? 'קו״ט לטון' : 'kW/tonne', ra.kwPerTonne.toFixed(0), rb.kwPerTonne.toFixed(0), 'hi'],
    [he ? '0–100 (שנ׳, נגזר)' : '0–100 (s, derived)', fmt(ra.t100), fmt(rb.t100), 'lo'],
    [he ? '400 מ׳ (שנ׳, נגזר)' : '400 m (s, derived)', fmt(ra.t400), fmt(rb.t400), 'lo'],
    [he ? 'מהירות מרבית (נגזר)' : 'Top speed (derived)', ra.vmax.toFixed(0), rb.vmax.toFixed(0), 'hi'],
  ]
  return (
    <div className="grid h-full gap-3 lg:grid-cols-[1fr_440px]">
      <div className="relative min-h-[320px] overflow-hidden rounded-xl border border-ink-700">
        <Stage cam={[-9, 3.6, 0]} target={[6, 0.6, 0]}><DragRace a={A} b={B} ra={ra} rb={rb} clock={clock} /></Stage>
        <div dir="ltr" className="pointer-events-none absolute inset-x-2 top-2 flex justify-between gap-2 font-mono text-[11px]">
          <div className="rounded bg-ink-900/85 px-2 py-1 text-sky-200">A · {pa.v.toFixed(0)} km/h · G{pa.gear} · {pa.rpm.toFixed(0)} rpm</div>
          <div className="rounded bg-ink-900/85 px-2 py-1 text-amber-200">B · {pb.v.toFixed(0)} km/h · G{pb.gear} · {pb.rpm.toFixed(0)} rpm</div>
        </div>
        <button className="btn absolute bottom-2 start-2" onClick={() => setRun((x) => x + 1)}>{he ? '↻ מרוץ מחדש' : '↻ Restart race'}</button>
      </div>
      <aside className="overflow-y-auto rounded-xl border border-ink-700 bg-ink-900/80 p-3 text-sm">
        <div className="grid grid-cols-2 gap-2">
          <div className="space-y-1"><div className="text-[11px] font-bold text-sky-300">A {he ? '(נתיב שמאלי)' : '(left lane)'}</div><CarPick v={ca} on={setCa} lang={lang} /><EnginePick v={ea} on={setEa} lang={lang} /></div>
          <div className="space-y-1"><div className="text-[11px] font-bold text-amber-300">B {he ? '(נתיב ימני)' : '(right lane)'}</div><CarPick v={cb} on={setCb} lang={lang} /><EnginePick v={eb} on={setEb} lang={lang} /></div>
        </div>
        <div className="mt-3 rounded-lg border border-ink-700">
          {rows.map(([l, a, b, bt]) => <Stat key={l} label={l} a={a} b={b} better={bt} />)}
        </div>
        <TorqueChart engines={[EA, EB]} lang={lang} />
        <div className="mt-3 grid grid-cols-2 gap-2"><Photos car={A} lang={lang} /><Photos car={B} lang={lang} /></div>
        <p className="mt-2 text-[11px] text-slate-500">{he ? 'ירוק = עדיף. מידות, משקל וגירים מנתוני היצרן; הביצועים נגזרים מסימולציה.' : 'Green = better. Dimensions, mass and gearing from maker data; performance derived from simulation.'}</p>
      </aside>
    </div>
  )
}

/* ---------------- garage ---------------- */
function Garage({ lang }: { lang: Lang }) {
  const he = lang === 'he'
  const [carId, setCar] = useState('jimny')
  const procs = PROCEDURES[carId] ?? []
  const [pid, setPid] = useState(procs[0]?.id ?? '')
  const proc = procs.find((p) => p.id === pid) ?? procs[0]
  const [si, setSi] = useState(0)
  useEffect(() => setSi(0), [pid, carId])
  const step = proc?.steps[si] ?? null
  const clock = useRef(0)
  useEffect(() => { clock.current = 0 }, [si, pid])
  const V = ({ f, label }: { f: Sourced<string>; label: L10n }) => (
    <div className="mt-2 flex items-center gap-2 rounded-lg border border-ink-700 bg-ink-800 px-2 py-1.5 text-[12.5px]"><span className="flex-1 text-slate-400">{label[lang]}</span><span dir="ltr" className="font-mono text-white">{f.v}<Cite f={f} /></span><ProvChip p={f.p} lang={lang} /></div>
  )
  return (
    <div className="grid h-full gap-3 lg:grid-cols-[1fr_420px]">
      <div className="relative min-h-[320px] overflow-hidden rounded-xl border border-ink-700">
        <Stage cam={[2.4, 2.0, 3.2]} target={[0, 0.7, 0]}><GarageScene step={step} focus={step?.focus ?? []} clock={clock} /></Stage>
        <div className="pointer-events-none absolute start-2 top-2 rounded bg-ink-900/85 px-2 py-1 text-[11px] text-slate-400">{he ? 'סכמטי, לא בקנה מידה · כתום = החלק בשלב הזה' : 'Schematic, not to scale · orange = part in this step'}</div>
      </div>
      <aside className="overflow-y-auto rounded-xl border border-ink-700 bg-ink-900/80 p-3 text-sm">
        <div className="grid grid-cols-2 gap-2"><CarPick v={carId} on={setCar} lang={lang} />
          {procs.length > 0 && <select className={sel} value={proc.id} onChange={(e) => setPid(e.target.value)}>{procs.map((p) => <option key={p.id} value={p.id}>{p.name[lang]}</option>)}</select>}</div>
        {!procs.length && <p className="mt-3 text-[12.5px] text-amber-200">{he ? 'לרכב הזה עוד לא נאספו נתוני טיפול ממקורות (ספר רכב). כרגע יש נתונים לג׳ימני.' : 'Maintenance data for this car has not been sourced yet (owner’s manual). The Jimny has data now.'}</p>}
        {proc && <>
          <h2 className="mt-3 text-[15px] font-bold text-white">{proc.name[lang]}</h2>
          {proc.interval && <V f={proc.interval.f} label={proc.interval.label} />}
          <p className="mt-2 text-[12px] text-slate-400"><b className="text-slate-300">{he ? 'כלים:' : 'Tools:'}</b> {proc.tools[lang]}</p>
          <ol className="mt-3 space-y-1">
            {proc.steps.map((s, i) => (
              <li key={i}><button onClick={() => setSi(i)} className={`w-full rounded-lg border px-2 py-1.5 text-start text-[12.5px] ${i === si ? 'border-accent bg-accent/10 text-white' : 'border-ink-700 text-slate-300 hover:bg-ink-800'}`}>{i + 1}. {s.title[lang]}</button></li>
            ))}
          </ol>
          {step && <div className="mt-3 rounded-lg border border-ink-700 bg-ink-950/60 p-2.5">
            <div className="text-[11px] font-semibold text-accent">{he ? `שלב ${si + 1} מתוך ${proc.steps.length}` : `Step ${si + 1} of ${proc.steps.length}`}</div>
            <p className="mt-1 text-[13px] leading-relaxed text-slate-200">{step.body[lang]}</p>
            {step.value && <V f={step.value.f} label={step.value.label} />}
            <div className="mt-2 flex gap-2"><button className="btn" disabled={si === 0} onClick={() => setSi(si - 1)}>{he ? 'הקודם' : 'Back'}</button><button className="btn" disabled={si === proc.steps.length - 1} onClick={() => setSi(si + 1)}>{he ? 'הבא' : 'Next'}</button></div>
          </div>}
          {proc.caveat && <p className="mt-2 text-[11.5px] text-amber-200/80">{proc.caveat[lang]}</p>}
        </>}
        <p className="mt-3 text-[11px] text-slate-500">{he ? 'מידע ללימוד בלבד. לפני עבודה אמיתית, בדוק בספר הרכב ובספר השירות של הרכב שלך.' : 'For learning only. Before real work, check your car’s owner’s and service manuals.'}</p>
      </aside>
    </div>
  )
}

export function WorkshopApp() {
  const lang = useStore((s) => s.lang) as Lang
  const set = useStore((s) => s.set)
  const he = lang === 'he'
  const [tab, setTab] = useState<Tab>(() => (['dyno', 'swap', 'compare', 'garage'].includes(sessionStorage.getItem('ws-tab') ?? '') ? sessionStorage.getItem('ws-tab') as Tab : 'dyno'))
  useEffect(() => { try { sessionStorage.setItem('ws-tab', tab) } catch { /* ignore */ } }, [tab])
  const tabs: [Tab, string][] = [['dyno', he ? '⚙️ מנועים בפעולה' : '⚙️ Engines running'], ['swap', he ? '🔧 החלפת מנוע' : '🔧 Engine swap'], ['compare', he ? '⚖️ השוואה צד לצד' : '⚖️ Side by side'], ['garage', he ? '🛠️ מוסך: טיפולים' : '🛠️ Garage: maintenance']]
  return (
    <div dir={he ? 'rtl' : 'ltr'} className="flex h-full flex-col bg-ink-950 text-slate-200">
      <header className="flex flex-wrap items-center gap-2 border-b border-ink-800 px-3 py-2">
        <a href="#home" className="text-[15px] font-extrabold text-white">{he ? 'מעבדת המכונות' : 'Machine Lab'} <span className="rounded bg-accent px-1.5 text-[11px] text-ink-950">3D</span></a>
        <span className="text-slate-500">/</span><span className="font-bold text-white">{he ? 'מעבדת רכב' : 'Car workshop'}</span>
        <nav className="ms-3 flex gap-1">{tabs.map(([id, l]) => <button key={id} onClick={() => setTab(id)} className={`rounded-lg px-2.5 py-1.5 text-[12.5px] font-semibold ${tab === id ? 'bg-accent text-ink-950' : 'bg-ink-800 text-slate-300 hover:text-white'}`}>{l}</button>)}</nav>
        <span className="flex-1" />
        <button className="btn" onClick={() => { const n = he ? 'en' : 'he'; document.documentElement.lang = n; document.documentElement.dir = n === 'he' ? 'rtl' : 'ltr'; set({ lang: n }) }}>{he ? 'EN' : 'עברית'}</button>
      </header>
      <main className="min-h-0 flex-1 p-3">{tab === 'dyno' ? <DynoTab lang={lang} /> : tab === 'swap' ? <Swap lang={lang} /> : tab === 'compare' ? <Compare lang={lang} /> : <Garage lang={lang} />}</main>
    </div>
  )
}
