import { useState } from 'react'
import { useStore } from '../state/store'
import { GLOSSARY, QUIZ, START_SEQUENCE, MAINTENANCE, WARNING_LIGHTS } from '../content/academy'
import { defaultInstance, COMPONENT_BY_TYPE } from '../content/catalog'

type Lang = 'he' | 'en'
type Tab = 'glossary' | 'quiz' | 'start' | 'maint' | 'lights'
const TABS: { id: Tab; he: string; en: string }[] = [
  { id: 'start', he: 'רצף התנעה', en: 'Start-up' },
  { id: 'quiz', he: 'חידון', en: 'Quiz' },
  { id: 'glossary', he: 'מילון', en: 'Glossary' },
  { id: 'lights', he: 'נוריות', en: 'Warning lights' },
  { id: 'maint', he: 'טיפולים', en: 'Maintenance' },
]

function ShowPart({ part, lang }: { part?: string | null; lang: Lang }) {
  const select = useStore((s) => s.select)
  const requestCamera = useStore((s) => s.requestCamera)
  if (!part || !COMPONENT_BY_TYPE[part]) return null
  return (
    <button className="mt-1.5 text-[11.5px] font-medium text-sky-400 hover:underline"
      onClick={() => { select(defaultInstance(part)); requestCamera('focus') }}>
      {lang === 'he' ? `הצג בתלת-ממד: ${COMPONENT_BY_TYPE[part].name.he} ←` : `Show in 3D: ${COMPONENT_BY_TYPE[part].name.en} →`}
    </button>
  )
}

function Quiz({ lang }: { lang: Lang }) {
  const [ans, setAns] = useState<Record<string, number>>({})
  const done = Object.keys(ans).length
  const score = QUIZ.filter((q) => ans[q.id] === q.correct).length
  return (
    <div className="space-y-3">
      <div className="text-[12px] text-slate-400">{lang === 'he' ? `ענית על ${done} מתוך ${QUIZ.length} · ${score} נכונות` : `${done}/${QUIZ.length} answered · ${score} correct`}</div>
      {QUIZ.map((q, i) => {
        const a = ans[q.id]
        return (
          <div key={q.id} className="rounded-lg border border-ink-700 p-3">
            <div className="text-[13px] font-semibold text-white">{i + 1}. {q.question[lang]}</div>
            <div className="mt-2 space-y-1.5">
              {q.options.map((o, k) => {
                const picked = a === k, right = k === q.correct
                const cls = a === undefined ? 'border-ink-600 hover:border-accent' : right ? 'border-emerald-500 bg-emerald-500/10 text-emerald-200' : picked ? 'border-rose-500 bg-rose-500/10 text-rose-200' : 'border-ink-700 opacity-60'
                return (
                  <button key={k} disabled={a !== undefined} onClick={() => setAns((s) => ({ ...s, [q.id]: k }))}
                    className={`block w-full rounded-md border px-2.5 py-1.5 text-start text-[12.5px] text-slate-200 ${cls}`}>{o[lang]}</button>
                )
              })}
            </div>
            {a !== undefined && (
              <p className="mt-2 text-[12px] leading-relaxed text-slate-300">
                <b className={a === q.correct ? 'text-emerald-300' : 'text-rose-300'}>{a === q.correct ? (lang === 'he' ? 'נכון. ' : 'Correct. ') : (lang === 'he' ? 'לא בדיוק. ' : 'Not quite. ')}</b>
                {q.explanation[lang]}
              </p>
            )}
            {a !== undefined && <ShowPart part={q.part} lang={lang} />}
          </div>
        )
      })}
      {done > 0 && <button className="btn" onClick={() => setAns({})}>{lang === 'he' ? 'התחל מחדש' : 'Restart'}</button>}
    </div>
  )
}

function StartSeq({ lang }: { lang: Lang }) {
  const [i, setI] = useState(0)
  const s = START_SEQUENCE[i]
  return (
    <div>
      <div className="mb-2 flex gap-1" role="tablist">
        {START_SEQUENCE.map((x, k) => (
          <button key={x.id} aria-label={x.title[lang]} onClick={() => setI(k)}
            className={`h-1.5 flex-1 rounded ${k === i ? 'bg-accent' : k < i ? 'bg-accent/40' : 'bg-ink-600'}`} />
        ))}
      </div>
      <div className="text-[11px] font-semibold text-accent">{lang === 'he' ? `שלב ${s.n} מתוך ${START_SEQUENCE.length}` : `Step ${s.n} of ${START_SEQUENCE.length}`} · {s.tag[lang]}</div>
      <h3 className="mt-1 text-[14px] font-bold text-white">{s.title[lang]}</h3>
      <p className="mt-2 text-[13px] leading-relaxed text-slate-200">{s.what[lang]}</p>
      <p className="mt-2 text-[12.5px] leading-relaxed text-slate-400">{s.detail[lang]}</p>
      <div className="mt-2 rounded-md border border-ink-700 bg-ink-850 px-2.5 py-1.5 font-mono text-[11.5px] text-sky-200">{s.metrics[lang]}</div>
      <ShowPart part={s.part} lang={lang} />
      <div className="mt-3 flex gap-2">
        <button className="btn" disabled={i === 0} onClick={() => setI(i - 1)}>{lang === 'he' ? 'הקודם' : 'Previous'}</button>
        <button className="btn btn-on" disabled={i === START_SEQUENCE.length - 1} onClick={() => setI(i + 1)}>{lang === 'he' ? 'הבא' : 'Next'}</button>
      </div>
      <p className="mt-3 text-[10.5px] text-slate-500">{lang === 'he' ? 'ערכי מתח, לחץ וזרם טיפוסיים ולהמחשה.' : 'Voltage, pressure and current values are typical and illustrative.'}</p>
    </div>
  )
}

export function AcademyPanel() {
  const lang = useStore((s) => s.lang) as Lang
  const [tab, setTab] = useState<Tab>('start')
  const [q, setQ] = useState('')
  return (
    <div className="flex h-full flex-col">
      <div className="flex flex-wrap gap-1 border-b border-ink-700 p-2">
        {TABS.map((t) => (
          <button key={t.id} onClick={() => setTab(t.id)}
            className={`rounded-md px-2.5 py-1.5 text-[12px] font-medium ${tab === t.id ? 'bg-accent text-ink-950' : 'text-slate-300 hover:bg-ink-800'}`}>{t[lang]}</button>
        ))}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-4">
        {tab === 'start' && <StartSeq lang={lang} />}
        {tab === 'quiz' && <Quiz lang={lang} />}
        {tab === 'glossary' && (
          <div>
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={lang === 'he' ? 'חיפוש מונח' : 'Search a term'}
              className="mb-3 w-full rounded-md border border-ink-600 bg-ink-800 px-2.5 py-1.5 text-sm text-white placeholder:text-slate-500" />
            <dl className="space-y-3">
              {GLOSSARY.filter((g) => !q || (g.term[lang] + g.definition[lang]).toLowerCase().includes(q.toLowerCase())).map((g) => (
                <div key={g.term.en}>
                  <dt className="text-[13px] font-semibold text-white">{g.term[lang]}</dt>
                  <dd className="mt-0.5 text-[12.5px] leading-relaxed text-slate-300">{g.definition[lang]}</dd>
                  <ShowPart part={g.part} lang={lang} />
                </div>
              ))}
            </dl>
          </div>
        )}
        {tab === 'lights' && (
          <div className="space-y-2.5">
            {WARNING_LIGHTS.map((w) => (
              <div key={w.id} className={`rounded-lg border p-3 ${w.color === 'red' ? 'border-rose-500/40 bg-rose-500/5' : 'border-amber-500/40 bg-amber-500/5'}`}>
                <div className={`text-[13px] font-semibold ${w.color === 'red' ? 'text-rose-300' : 'text-amber-300'}`}>{w.name[lang]}</div>
                <p className="mt-1 text-[12.5px] leading-relaxed text-slate-300">{w.meaning[lang]}</p>
                <p className="mt-1 text-[12.5px] font-medium text-white">{w.action[lang]}</p>
                <ShowPart part={w.part} lang={lang} />
              </div>
            ))}
          </div>
        )}
        {tab === 'maint' && (
          <div className="space-y-2.5">
            <p className="text-[11.5px] text-slate-400">{MAINTENANCE[0]?.note[lang]}</p>
            {MAINTENANCE.map((m) => (
              <div key={m.id} className="rounded-lg border border-ink-700 p-3">
                <div className="text-[13px] font-semibold text-white">{m.title[lang]}</div>
                <div className="mt-0.5 text-[11.5px] text-accent">{m.km[lang]} · {m.time[lang]}</div>
                <p className="mt-1.5 text-[12.5px] leading-relaxed text-slate-300">{m.why[lang]}</p>
                <p className="mt-1 text-[12px] leading-relaxed text-rose-200/80"><b>{lang === 'he' ? 'אם מדלגים: ' : 'If skipped: '}</b>{m.skip[lang]}</p>
                <ShowPart part={m.part} lang={lang} />
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
