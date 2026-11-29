import { useStore } from '../state/store'
import { COMPONENT_BY_TYPE, SYSTEMS, typeOf, instanceLabel, defaultInstance } from '../content/catalog'
import { t, STROKE_NAME, STROKE_TEXT, STROKE_COLOR, type StrKey } from '../content/i18n'
import { cylinderPhase, strokeAt } from '../sim/engine'
import { linksFor } from '../content/videos'
import { faultsFor } from '../content/faults'

export function InfoPanel() {
  const lang = useStore((s) => s.lang)
  const level = useStore((s) => s.level)
  const selectedId = useStore((s) => s.selectedId)
  const isolate = useStore((s) => s.isolate)
  const select = useStore((s) => s.select)
  const setIsolate = useStore((s) => s.setIsolate)
  const requestCamera = useStore((s) => s.requestCamera)
  const demo = useStore((s) => s.demo)
  const startDemo = useStore((s) => s.startDemo)
  const stopDemo = useStore((s) => s.stopDemo)
  const info = selectedId ? COMPONENT_BY_TYPE[typeOf(selectedId)] : null
  const sys = info ? SYSTEMS.find((s) => s.id === info.system) : null

  const sections: { k: StrKey; text: string }[] = info
    ? [
        { k: 'what', text: info.what[lang] },
        { k: 'purpose', text: info.purpose[lang] },
        { k: 'how', text: (level === 'beginner' ? info.howSimple : info.how)[lang] },
        ...(level !== 'beginner' ? [{ k: 'behavior' as StrKey, text: info.behavior[lang] }, { k: 'failure' as StrKey, text: info.failure[lang] }] : []),
        { k: 'location', text: info.location[lang] },
        ...(level === 'engineer' && info.engineering ? [{ k: 'engineering' as StrKey, text: info.engineering[lang] }] : []),
      ]
    : []

  const isIso = isolate?.kind === 'part' && isolate.id === selectedId

  return (
    <aside className="flex h-full flex-col" aria-live="polite">
      <div className="flex-1 overflow-y-auto p-4">
        {!info && <p className="mt-6 text-center text-sm text-slate-400">{t('noSelection', lang)}</p>}
        {info && (
          <>
            <div className="mb-1 flex items-center gap-2 text-[11px] text-slate-400">
              <span className="h-2 w-2 rounded-full" style={{ background: sys?.color }} />
              {sys?.name[lang]}
              <span className={info.status === 'animated' ? 'badge-calc' : 'badge-ill'}>{info.status === 'animated' ? t('animated', lang) : t('staticPart', lang)}</span>
            </div>
            <h2 className="text-lg font-bold text-white">
              {info.name[lang]}
              {instanceLabel(selectedId!, lang) && <span className="ms-2 text-sm font-medium text-accent">· {instanceLabel(selectedId!, lang)}</span>}
            </h2>
            <div className="mt-3 flex flex-wrap gap-2">
              {demo?.type === info.type
                ? <button className="btn btn-on" onClick={stopDemo}>{t('stopDemo', lang)}</button>
                : <button className="btn btn-primary" onClick={() => startDemo(info.type)}>{t('demo', lang)}</button>}
              <button className="btn" onClick={() => requestCamera('focus', true)}>◎ {t('focus', lang)}</button>
              <button className={`btn ${isIso ? 'btn-on' : ''}`} onClick={() => setIsolate(isIso ? null : { kind: 'part', id: selectedId! })}>
                ◐ {isIso ? t('exitIsolate', lang) : t('isolate', lang)}
              </button>
            </div>
            <dl className="mt-4 space-y-3">
              {sections.map((s) => (
                <div key={s.k}>
                  <dt className="text-[11px] font-semibold uppercase tracking-wide text-cyan">{t(s.k, lang)}</dt>
                  <dd className={`mt-0.5 text-[13.5px] leading-relaxed text-slate-200 ${s.k === 'engineering' ? 'rounded-md border border-ink-700 bg-ink-850 p-2 font-mono text-[12px]' : ''}`} dir={s.k === 'engineering' ? 'auto' : undefined}>{s.text}</dd>
                </div>
              ))}
              <div>
                <dt className="text-[11px] font-semibold uppercase tracking-wide text-cyan">{t('connects', lang)}</dt>
                <dd className="mt-1 flex flex-wrap gap-1.5">
                  {info.connects.map((c) => (
                    <button key={c} className="chip" onClick={() => { select(defaultInstance(c)); setTimeout(() => requestCamera('focus'), 30) }}>
                      {COMPONENT_BY_TYPE[c]?.name[lang] ?? c}
                    </button>
                  ))}
                </dd>
              </div>
            </dl>
            <FaultList type={info.type} />
            {linksFor(info.type).length > 0 && (
              <section className="mt-4">
                <h3 className="text-[11px] font-semibold uppercase tracking-wide text-cyan">{t('links', lang)}</h3>
                <ul className="mt-1 space-y-1.5">
                  {linksFor(info.type).map((l) => (
                    <li key={l.url}>
                      <a href={l.url} target="_blank" rel="noopener noreferrer" className="group flex items-start gap-2 rounded-md border border-ink-700 bg-ink-850 p-2 hover:border-accent">
                        <span className="mt-0.5 text-base">{l.kind === 'video' ? '🎬' : l.kind === 'animation' ? '🎞' : '📄'}</span>
                        <span className="flex-1">
                          <span className="block text-[12.5px] text-slate-100 group-hover:text-accent">{l.title[lang]}</span>
                          <span className="text-[10.5px] text-slate-500">{l.source} · {t(l.kind === 'video' ? 'linkVideo' : l.kind === 'animation' ? 'linkAnim' : 'linkArticle', lang)}</span>
                        </span>
                      </a>
                    </li>
                  ))}
                </ul>
                <p className="mt-1 text-[10px] text-slate-500">{t('linksNote', lang)}</p>
              </section>
            )}
          </>
        )}
        <CylinderStatus />
      </div>
    </aside>
  )
}

/** Live stroke card for the focused cylinder (journey 1). */
function CylinderStatus() {
  const lang = useStore((s) => s.lang)
  const level = useStore((s) => s.level)
  const cyl = useStore((s) => s.selectedCylinder)
  const crank = useStore((s) => s.crankDeg)
  const set = useStore((s) => s.set)
  if (cyl == null) return null
  const ph = cylinderPhase(crank, cyl)
  const st = strokeAt(ph)
  return (
    <section className="mt-5 rounded-lg border p-3" style={{ borderColor: STROKE_COLOR[st] + '88', background: STROKE_COLOR[st] + '14' }}>
      <div className="flex items-center justify-between text-[11px] text-slate-400">
        <span>{t('cylinder', lang)} {cyl} · {t('strokeNow', lang)}</span>
        <button className="text-slate-400 hover:text-white" onClick={() => set({ selectedCylinder: null })} aria-label={t('close', lang)}>✕</button>
      </div>
      <div className="mt-1 flex items-baseline justify-between">
        <h3 className="text-base font-bold" style={{ color: STROKE_COLOR[st] }}>{STROKE_NAME[st][lang]}</h3>
        <span className="font-mono text-xs text-slate-300" dir="ltr">{ph.toFixed(0)}° / 720°</span>
      </div>
      <p className="mt-1 text-[13px] leading-relaxed text-slate-200">{STROKE_TEXT[st][level][lang]}</p>
    </section>
  )
}

function FaultList({ type }: { type: string }) {
  const lang = useStore((s) => s.lang)
  const faults = useStore((s) => s.faults)
  const start = useStore((s) => s.startFaultDemo)
  const toggle = useStore((s) => s.toggleFault)
  const list = faultsFor(type)
  if (!list.length) return null
  return (
    <section className="mt-4">
      <h3 className="text-[11px] font-semibold uppercase tracking-wide text-amber-300">⚠ {t('faultsTitle', lang)}</h3>
      <ul className="mt-1 space-y-1.5">
        {list.map((f) => {
          const on = !!faults[f.id]
          return (
            <li key={f.id} className={`rounded-md border p-2 ${on ? 'border-amber-400/70 bg-amber-500/10' : 'border-ink-700 bg-ink-850'}`}>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[12.5px] font-semibold text-slate-100">{f.name[lang]}</span>
                {on
                  ? <button className="btn px-2 py-0.5 text-[11px]" onClick={() => toggle(f.id)}>{t('faultOff', lang)}</button>
                  : <button className="btn btn-danger px-2 py-0.5 text-[11px]" onClick={() => start(f.id)}>{t('faultSim', lang)}</button>}
              </div>
              <details className="mt-1 text-[12px] text-slate-300" open={on}>
                <summary className="cursor-pointer text-[11px] text-slate-500">{t('symptoms', lang)}…</summary>
                <p className="mt-1"><b className="text-slate-400">{t('cause', lang)}: </b>{f.cause[lang]}</p>
                <p className="mt-1"><b className="text-slate-400">{t('symptoms', lang)}: </b>{f.symptoms[lang]}</p>
                <p className="mt-1"><b className="text-rose-300">{t('riskLbl', lang)}: </b>{f.risk[lang]}</p>
                <p className="mt-1"><b className="text-emerald-300">{t('actionLbl', lang)}: </b>{f.action[lang]}</p>
              </details>
            </li>
          )
        })}
      </ul>
      <p className="mt-1 text-[10px] text-slate-500">{t('faultNote', lang)}</p>
    </section>
  )
}
