import { useState } from 'react'
import { useStore } from '../state/store'
import { t, type Level } from '../content/i18n'

export function TopBar({ onTogglePanel }: { onTogglePanel: (p: 'systems' | 'info') => void }) {
  const lang = useStore((s) => s.lang)
  const level = useStore((s) => s.level)
  const set = useStore((s) => s.set)
  const startTour = useStore((s) => s.startTour)
  const [open, setOpen] = useState(false)
  const showFlow = useStore((s) => s.showFlow)
  const showLegend = useStore((s) => s.showLegend)
  const labels = useStore((s) => s.labels)

  return (
    <header className="panel relative z-30 flex flex-wrap items-center gap-2 border-b px-3 py-2">
      <div className="flex items-center gap-2">
        <span className="grid h-7 w-7 place-items-center rounded-md bg-accent/15 text-accent" aria-hidden>⚙</span>
        <h1 className="text-sm font-bold tracking-tight text-white sm:text-base">{t('appTitle', lang)}</h1>
      </div>

      <button className="btn lg:hidden" onClick={() => onTogglePanel('systems')}>☰ {t('systems', lang)}</button>
      <button className="btn lg:hidden" onClick={() => onTogglePanel('info')}>ⓘ {t('info', lang)}</button>

      <label className="ms-auto hidden items-center gap-1.5 text-xs text-slate-400 md:flex">
        <span className="hidden sm:inline">{t('vehicle', lang)}</span>
        <select className="rounded-md border border-ink-600 bg-ink-800 px-2 py-1.5 text-xs text-slate-200" defaultValue="ice" aria-label={t('vehicle', lang)}>
          <option value="ice">{t('vehicleIce', lang)}</option>
          <option value="ev" disabled>{t('vehicleEv', lang)}</option>
        </select>
      </label>

      <div className="ms-auto flex overflow-hidden rounded-md border border-ink-600 md:ms-0" role="radiogroup" aria-label={t('level', lang)}>
        {(['beginner', 'intermediate', 'engineer'] as Level[]).map((l) => (
          <button key={l} role="radio" aria-checked={level === l}
            className={`px-2.5 py-1.5 text-xs ${level === l ? 'bg-accent/20 text-accent' : 'bg-ink-800 text-slate-300 hover:text-white'}`}
            onClick={() => set({ level: l })}>{t(l, lang)}</button>
        ))}
      </div>

      <button className="btn" onClick={() => {
        const next = lang === 'he' ? 'en' : 'he'
        document.documentElement.lang = next
        document.documentElement.dir = next === 'he' ? 'rtl' : 'ltr'
        set({ lang: next })
      }} aria-label="language">{lang === 'he' ? 'EN' : 'עב'}</button>

      <button className="btn btn-primary" onClick={startTour}>{t('tour', lang)}</button>

      <div className="relative">
        <button className={`btn ${open ? 'btn-on' : ''}`} onClick={() => setOpen((o) => !o)} aria-expanded={open}>⚙ {t('settings', lang)}</button>
        {open && (
          <div className="panel absolute end-0 top-full mt-2 w-72 rounded-lg border p-3 text-xs shadow-2xl">
            <Toggle label={t('labels', lang)} value={labels} onChange={(v) => set({ labels: v })} />
            <Toggle label={t('showFlow', lang)} value={showFlow} onChange={(v) => set({ showFlow: v })} />
            <Toggle label={t('showLegend', lang)} value={showLegend} onChange={(v) => set({ showLegend: v })} />
            <div className="mt-3 border-t border-ink-700 pt-2 text-slate-400">
              <div className="mb-1 font-semibold text-slate-300">{t('shortcuts', lang)}</div>
              <div>{t('scSpace', lang)}</div>
              <div>{t('scArrows', lang)}</div>
              <div>{t('scKeys', lang)}</div>
            </div>
          </div>
        )}
      </div>
    </header>
  )
}

function Toggle({ label, value, onChange }: { label: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-center justify-between py-1.5">
      <span className="text-slate-200">{label}</span>
      <input type="checkbox" checked={value} onChange={(e) => onChange(e.target.checked)} className="h-4 w-4 accent-yellow-400" />
    </label>
  )
}
