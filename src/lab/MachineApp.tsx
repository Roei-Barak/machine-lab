import { useEffect, useState } from 'react'
import { Pause, Play, RotateCcw, Layers, Database, GraduationCap, Home as HomeIcon, Globe, X } from 'lucide-react'
import { useStore } from '../state/store'
import { useLab, stepIndex, type LabMode } from './store'
import { LabScene } from './LabScene'
import type { MachineDef, L10n, LabVariant } from './types'
import { ProvChip } from '../ui/DataSheet'
import { MachinePicker } from './Home'

type Lang = 'he' | 'en'
const tr = (x: L10n, l: Lang) => x[l]

const MODES: { id: LabMode; he: string; en: string }[] = [
  { id: 'cycle', he: 'שלב אחר שלב', en: 'Step by step' },
  { id: 'flow', he: 'זרימה', en: 'Flow' },
  { id: 'explode', he: 'פירוק', en: 'Explode' },
  { id: 'whatif', he: 'מה אם?', en: 'What if?' },
]

export function MachineApp({ def }: { def: MachineDef }) {
  const lang = useStore((s) => s.lang) as Lang
  const level = useStore((s) => s.level)
  const setMain = useStore((s) => s.set)
  const lab = useLab()
  const [drawer, setDrawer] = useState<'parts' | 'data' | 'quiz' | null>(null)
  const he = lang === 'he'
  const eng = level === 'engineer'

  useEffect(() => {
    const params: Record<string, number> = {}
    def.params.forEach((p) => { params[p.id] = p.value })
    useLab.getState().set({ variant: def.variants[0]?.id ?? '', params, t: 0, selected: null, whatIf: null })
    document.title = `${def.name[lang]} — ${he ? 'מעבדת המכונות' : 'Machine Lab'}`
  }, [def]) // eslint-disable-line react-hooks/exhaustive-deps

  const step = def.steps[stepIndex(def.steps, lab.t)]
  const part = def.parts.find((p) => p.id === lab.selected)
  const wi = def.whatIfs.find((w) => w.id === lab.whatIf)
  const variant = def.variants.find((v) => v.id === lab.variant) ?? def.variants[0]

  return (
    <div dir={he ? 'rtl' : 'ltr'} className="flex h-full flex-col overflow-hidden bg-ink-950 text-slate-200">
      <header className="z-40 flex flex-wrap items-center gap-2 border-b border-ink-700 bg-ink-950/95 px-3 py-2">
        <a href="#home" className="flex items-center gap-2 text-white"><HomeIcon size={15} /><span className="text-[15px] font-extrabold">{he ? 'מעבדת המכונות' : 'Machine Lab'}</span><span className="rounded bg-accent px-1.5 text-[10px] font-bold text-ink-950">3D</span></a>
        <MachinePicker current={def.id} lang={lang} />
        <nav className="mx-auto flex gap-0.5">
          {([['parts', Layers, 'חלקים', 'Parts'], ['data', Database, 'נתונים טכניים', 'Spec sheet'], ['quiz', GraduationCap, 'חידון', 'Quiz']] as const).map(([id, Icon, h, e]) => (
            <button key={id} onClick={() => setDrawer((d) => (d === id ? null : id))} className={`flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-[12.5px] font-medium ${drawer === id ? 'bg-accent/15 text-accent' : 'text-slate-300 hover:bg-ink-800'}`}><Icon size={15} />{he ? h : e}</button>
          ))}
        </nav>
        <div className="flex items-center gap-1.5">
          <div className="flex overflow-hidden rounded-md border border-ink-600">
            {(['beginner', 'engineer'] as const).map((l) => (
              <button key={l} onClick={() => setMain({ level: l })} className={`px-2.5 py-1.5 text-xs font-medium ${(l === 'engineer') === eng ? 'bg-slate-100 text-ink-950' : 'bg-ink-900 text-slate-300'}`}>{l === 'beginner' ? (he ? 'בסיסי' : 'Basic') : (he ? 'הנדסי' : 'Engineering')}</button>
            ))}
          </div>
          <button className="btn" onClick={() => { const n = he ? 'en' : 'he'; document.documentElement.lang = n; document.documentElement.dir = n === 'he' ? 'rtl' : 'ltr'; setMain({ lang: n }) }}><Globe size={14} />{he ? 'EN' : 'עב'}</button>
        </div>
      </header>

      <div className="relative min-h-0 flex-1">
        <main className="absolute inset-0"><LabScene def={def} /></main>

        <div className="pointer-events-none absolute start-3 top-3 z-20 max-w-sm">
          <div className="pointer-events-auto rounded-lg border border-ink-700 bg-ink-900/85 px-3 py-2 backdrop-blur">
            <div className="text-[14px] font-bold text-white">{tr(def.name, lang)}</div>
            <div className="text-[11.5px] text-slate-400">{tr(def.tagline, lang)}</div>
            {def.variants.length > 1 && (
              <div className="mt-1.5 flex flex-wrap gap-1">
                {def.variants.map((v) => (
                  <button key={v.id} onClick={() => lab.set({ variant: v.id })} className={`rounded px-2 py-1 text-[11.5px] font-semibold ${lab.variant === v.id ? 'bg-accent text-ink-950' : 'bg-ink-800 text-slate-300'}`}>{tr(v.name, lang)}</button>
                ))}
              </div>
            )}
          </div>
          {def.Hud && <div className="pointer-events-auto mt-2"><def.Hud /></div>}
          {lab.mode === 'flow' && def.flows.length > 0 && (
            <div className="pointer-events-auto mt-2 flex flex-wrap gap-x-3 gap-y-1 rounded-lg border border-ink-700 bg-ink-900/85 px-2.5 py-1.5 text-[11px]">
              {def.flows.map((f) => <span key={f.id} className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-sm" style={{ background: f.color }} />{tr(f.name, lang)}</span>)}
            </div>
          )}
        </div>

        {/* info card: selected part > what-if > current step */}
        <aside className="panel absolute end-3 top-3 z-30 w-[min(360px,calc(100vw-1.5rem))] rounded-xl border p-3.5 shadow-2xl" aria-live="polite">
          {part ? (
            <>
              <div className="flex items-start justify-between gap-2">
                <div><div className="text-[11px] font-semibold text-accent">{tr(def.systems.find((s) => s.id === part.system)?.name ?? { he: '', en: '' }, lang)}</div><h2 className="text-[15px] font-bold text-white">{tr(part.name, lang)}</h2></div>
                <button onClick={() => lab.set({ selected: null })} className="rounded p-1 text-slate-400 hover:text-white" aria-label="close"><X size={15} /></button>
              </div>
              <p className="mt-2 text-[13px] leading-relaxed">{tr(part.basic, lang)}</p>
              {eng && part.eng && <p className="mt-2 rounded-md border border-sky-500/30 bg-sky-500/5 p-2 text-[12.5px] leading-relaxed text-sky-100">{tr(part.eng, lang)}</p>}
            </>
          ) : lab.mode === 'whatif' ? (
            wi ? (
              <>
                <div className="text-[11px] font-semibold text-rose-300">{he ? 'מה אם…' : 'What if…'}</div>
                <h2 className="text-[15px] font-bold text-white">{tr(wi.name, lang)}</h2>
                <p className="mt-2 text-[13px] leading-relaxed">{tr(wi.basic, lang)}</p>
                {eng && <p className="mt-2 rounded-md border border-sky-500/30 bg-sky-500/5 p-2 text-[12.5px] leading-relaxed text-sky-100">{tr(wi.eng, lang)}</p>}
              </>
            ) : <p className="text-[13px] text-slate-300">{he ? 'בחרו תרחיש למטה וראו מה נשבר ולמה.' : 'Pick a scenario below to see what breaks and why.'}</p>
          ) : (
            <>
              <div className="text-[11px] font-semibold text-accent">{he ? `שלב ${def.steps.indexOf(step) + 1} מתוך ${def.steps.length}` : `Step ${def.steps.indexOf(step) + 1} of ${def.steps.length}`}</div>
              <h2 className="text-[15px] font-bold text-white">{tr(step.name, lang)}</h2>
              <p className="mt-2 text-[13px] leading-relaxed">{tr(step.basic, lang)}</p>
              {eng && <p className="mt-2 rounded-md border border-sky-500/30 bg-sky-500/5 p-2 text-[12.5px] leading-relaxed text-sky-100">{tr(step.eng, lang)}</p>}
              <p className="mt-2 text-[11px] text-slate-500">{he ? 'לחצו על חלק בתלת-ממד להסבר עליו.' : 'Click any part in 3D for its explanation.'}</p>
            </>
          )}
        </aside>

        {drawer && (
          <aside className="panel absolute inset-y-3 start-3 z-40 flex w-[min(380px,calc(100vw-1.5rem))] flex-col overflow-hidden rounded-xl border shadow-2xl">
            <div className="flex items-center justify-between border-b border-ink-700 px-3 py-2">
              <span className="text-[13px] font-bold text-white">{drawer === 'parts' ? (he ? 'חלקים ומערכות' : 'Parts & systems') : drawer === 'data' ? (he ? 'נתונים טכניים' : 'Spec sheet') : (he ? 'חידון' : 'Quiz')}</span>
              <button onClick={() => setDrawer(null)} className="rounded p-1 text-slate-400 hover:text-white" aria-label="close"><X size={16} /></button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto p-3">
              {drawer === 'parts' && <PartsList def={def} lang={lang} />}
              {drawer === 'data' && <Specs def={def} variant={variant} lang={lang} />}
              {drawer === 'quiz' && <Quiz def={def} lang={lang} />}
            </div>
          </aside>
        )}
      </div>

      <footer className="z-30 flex flex-wrap items-center gap-2 border-t border-ink-700 bg-ink-950 px-3 py-2 text-xs">
        <div className="flex gap-0.5 rounded-lg border border-ink-700 bg-ink-900 p-0.5">
          {MODES.map((m) => (
            <button key={m.id} onClick={() => lab.set({ mode: m.id, whatIf: m.id === 'whatif' ? lab.whatIf : null, explode: m.id === 'explode' ? Math.max(lab.explode, 0.6) : 0 })}
              className={`rounded-md px-3 py-1.5 font-medium ${lab.mode === m.id ? 'bg-accent text-ink-950' : 'text-slate-300 hover:bg-ink-800'}`}>{he ? m.he : m.en}</button>
          ))}
        </div>

        {lab.mode === 'explode' && (
          <label className="flex items-center gap-2 text-slate-400">{he ? 'פיזור' : 'Spread'}
            <input type="range" min={0} max={1} step={0.01} value={lab.explode} onChange={(e) => lab.set({ explode: Number(e.target.value) })} className="w-40" /></label>
        )}

        {(lab.mode === 'cycle' || lab.mode === 'flow') && (
          <div className="flex items-center gap-1.5">
            <button className="btn" onClick={() => lab.set({ playing: !lab.playing })} aria-label={lab.playing ? 'pause' : 'play'}>{lab.playing ? <Pause size={14} /> : <Play size={14} />}</button>
            {[0.25, 0.5, 1, 2].map((s) => <button key={s} onClick={() => lab.set({ speed: s })} className={`rounded px-2 py-1 font-mono ${lab.speed === s ? 'bg-ink-700 text-white' : 'text-slate-400'}`}>×{s}</button>)}
          </div>
        )}
        {lab.mode === 'cycle' && (
          <div className="flex flex-wrap items-center gap-1">
            {def.steps.map((s, i) => (
              <button key={s.id} onClick={() => lab.set({ t: s.at + 0.001, playing: false })}
                className={`rounded-md border px-2 py-1 ${step === s ? 'border-accent bg-accent/15 text-accent' : 'border-ink-700 text-slate-300 hover:border-ink-500'}`}>{i + 1}. {tr(s.name, lang)}</button>
            ))}
          </div>
        )}
        {lab.mode === 'whatif' && (
          <div className="flex flex-wrap items-center gap-1">
            {def.whatIfs.map((w) => (
              <button key={w.id} onClick={() => lab.set({ whatIf: lab.whatIf === w.id ? null : w.id, selected: null })}
                className={`rounded-md border px-2 py-1 ${lab.whatIf === w.id ? 'border-rose-400 bg-rose-500/15 text-rose-200' : 'border-ink-700 text-slate-300 hover:border-ink-500'}`}>{tr(w.name, lang)}</button>
            ))}
          </div>
        )}

        {def.params.length > 0 && (
          <div className="flex flex-wrap items-center gap-3">
            {def.params.map((p) => (
              <label key={p.id} className="flex items-center gap-2 text-slate-400">{tr(p.name, lang)}
                <input type="range" min={p.min} max={p.max} step={p.step} value={lab.params[p.id] ?? p.value} onChange={(e) => lab.setParam(p.id, Number(e.target.value))} className="w-28" />
                <span className="w-16 font-mono text-slate-200" dir="ltr">{(lab.params[p.id] ?? p.value).toFixed(p.step < 1 ? 2 : 0)} {p.unit}</span>
              </label>
            ))}
          </div>
        )}
        <button className="btn ms-auto" onClick={() => window.dispatchEvent(new Event('lab:reset-camera'))}><RotateCcw size={13} />{he ? 'איפוס מצלמה' : 'Reset view'}</button>
      </footer>
      <div className="bg-ink-950 px-3 pb-1.5 text-[10.5px] text-slate-500">{tr(def.caveat, lang)}</div>
    </div>
  )
}

function PartsList({ def, lang }: { def: MachineDef; lang: Lang }) {
  const sel = useLab((s) => s.selected)
  return (
    <div className="space-y-3">
      {def.systems.map((s) => (
        <section key={s.id}>
          <h3 className="mb-1 flex items-center gap-2 text-[12px] font-bold text-white"><i className="h-2.5 w-2.5 rounded-full" style={{ background: s.color }} />{tr(s.name, lang)}</h3>
          <ul className="space-y-0.5">
            {def.parts.filter((p) => p.system === s.id).map((p) => (
              <li key={p.id}><button onClick={() => useLab.getState().set({ selected: p.id })} className={`w-full rounded px-2 py-1 text-start text-[12.5px] ${sel === p.id ? 'bg-accent/15 text-accent' : 'text-slate-300 hover:bg-ink-800'}`}>{tr(p.name, lang)}</button></li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  )
}

function Specs({ def, variant, lang }: { def: MachineDef; variant: LabVariant; lang: Lang }) {
  const src = Object.fromEntries(def.sources.map((s, i) => [s.id, { ...s, n: i + 1 }]))
  return (
    <div className="text-sm">
      {def.variants.length > 1 && <p className="mb-2 text-[12px] text-slate-400">{lang === 'he' ? 'מוצג: ' : 'Showing: '}<b className="text-white">{tr(variant.name, lang)}</b></p>}
      {variant.specs.map((g) => (
        <section key={g.title.en} className="mb-3">
          <h3 className="mb-1 text-[12px] font-bold text-accent">{tr(g.title, lang)}</h3>
          <dl className="divide-y divide-ink-700 rounded-lg border border-ink-700">
            {g.rows.map((r) => {
              const s = r.f.src ? src[r.f.src] : undefined
              return (
                <div key={r.label.en} className="px-2.5 py-1.5">
                  <div className="flex items-center gap-2">
                    <dt className="flex-1 text-[12px] text-slate-400">{tr(r.label, lang)}</dt>
                    <dd className="font-mono text-[12.5px] text-white" dir="ltr">{String(r.f.v)}{r.unit ? ` ${r.unit}` : ''}{s && <a href={s.url} target="_blank" rel="noreferrer" title={s.title} className="ms-0.5 align-super text-[9.5px] text-sky-400">[{s.n}]</a>}</dd>
                    <ProvChip p={r.f.p} lang={lang} />
                  </div>
                  {r.f.note && <p className="mt-0.5 text-[10.5px] text-slate-500">{tr(r.f.note, lang)}</p>}
                </div>
              )
            })}
          </dl>
        </section>
      ))}
      <h3 className="mb-1 mt-4 text-[12px] font-bold text-accent">{lang === 'he' ? 'מקורות' : 'Sources'}</h3>
      <ul className="space-y-1 text-[11.5px]">
        {def.sources.map((s, i) => <li key={s.id}><span className="text-slate-500">[{i + 1}] </span><a href={s.url} target="_blank" rel="noreferrer" className="text-sky-400 hover:underline" dir="ltr">{s.title}</a></li>)}
      </ul>
    </div>
  )
}

function Quiz({ def, lang }: { def: MachineDef; lang: Lang }) {
  const [ans, setAns] = useState<Record<number, number>>({})
  return (
    <div className="space-y-3">
      {def.quiz.map((q, i) => {
        const a = ans[i]
        return (
          <div key={i} className="rounded-lg border border-ink-700 p-3">
            <div className="text-[13px] font-semibold text-white">{i + 1}. {tr(q.q, lang)}</div>
            <div className="mt-2 space-y-1.5">
              {q.options.map((o, k) => (
                <button key={k} disabled={a !== undefined} onClick={() => setAns((s) => ({ ...s, [i]: k }))}
                  className={`block w-full rounded-md border px-2.5 py-1.5 text-start text-[12.5px] ${a === undefined ? 'border-ink-600 hover:border-accent' : k === q.correct ? 'border-emerald-500 bg-emerald-500/10' : a === k ? 'border-rose-500 bg-rose-500/10' : 'border-ink-700 opacity-60'}`}>{tr(o, lang)}</button>
              ))}
            </div>
            {a !== undefined && <p className="mt-2 text-[12px] leading-relaxed text-slate-300"><b className={a === q.correct ? 'text-emerald-300' : 'text-rose-300'}>{a === q.correct ? (lang === 'he' ? 'נכון. ' : 'Correct. ') : (lang === 'he' ? 'לא בדיוק. ' : 'Not quite. ')}</b>{tr(q.explain, lang)}</p>}
          </div>
        )
      })}
    </div>
  )
}
