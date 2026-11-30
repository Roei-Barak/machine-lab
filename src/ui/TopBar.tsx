import { useState } from 'react'
import { Layers, Info, Database, GraduationCap, Settings, Play, Globe } from 'lucide-react'
import { useStore } from '../state/store'
import { t } from '../content/i18n'
import { PROFILE, PROFILES, switchProfile } from '../machines/registry'

export type Drawer = 'systems' | 'info' | 'data' | 'academy'

export function TopBar({ drawer, onDrawer }: { drawer: Drawer | null; onDrawer: (p: Drawer) => void }) {
  const lang = useStore((s) => s.lang)
  const level = useStore((s) => s.level)
  const set = useStore((s) => s.set)
  const startTour = useStore((s) => s.startTour)
  const [open, setOpen] = useState(false)
  const showFlow = useStore((s) => s.showFlow)
  const showLegend = useStore((s) => s.showLegend)
  const labels = useStore((s) => s.labels)
  const he = lang === 'he'

  const nav: { id: Drawer; icon: typeof Layers; he: string; en: string }[] = [
    { id: 'systems', icon: Layers, he: 'מערכות', en: 'Systems' },
    { id: 'info', icon: Info, he: 'רכיב והסבר', en: 'Component' },
    { id: 'data', icon: Database, he: 'נתונים טכניים', en: 'Spec sheet' },
    { id: 'academy', icon: GraduationCap, he: 'אקדמיה', en: 'Academy' },
  ]

  return (
    <header className="relative z-40 flex flex-wrap items-center gap-2 border-b border-ink-700 bg-ink-950/95 px-3 py-2 backdrop-blur">
      <a href="#home" className="flex items-center gap-2" title={he ? 'כל המכונות' : 'All machines'}>
        <span className="text-[15px] font-extrabold tracking-tight text-white">{he ? 'מעבדת המכונות' : 'Machine Lab'}</span>
        <span className="rounded bg-accent px-1.5 py-px text-[10px] font-bold text-ink-950">3D</span>
      </a>

      <label className="flex items-center gap-1.5 rounded-lg border border-ink-700 bg-ink-900 py-0.5 pe-1 ps-2">
        <span className="sr-only">{he ? 'בחירת רכב' : 'Vehicle'}</span>
        {PROFILE.real && <span className="rounded bg-emerald-500/15 px-1.5 py-px text-[10px] font-bold text-emerald-300">{he ? 'רכב אמיתי' : 'Real car'}</span>}
        <select className="max-w-[16rem] bg-transparent py-1 text-xs font-medium text-white outline-none" value={PROFILE.id} onChange={(e) => switchProfile(e.target.value)}>
          {PROFILES.map((p) => <option key={p.id} value={p.id} className="bg-ink-900">{p.name[lang]}</option>)}
        </select>
      </label>

      <nav className="mx-auto flex flex-wrap items-center gap-0.5" aria-label={he ? 'פאנלים' : 'Panels'}>
        {nav.map((n) => {
          const on = drawer === n.id
          const Icon = n.icon
          return (
            <button key={n.id} onClick={() => onDrawer(n.id)} aria-pressed={on}
              className={`flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-[12.5px] font-medium transition ${on ? 'bg-accent/15 text-accent' : 'text-slate-300 hover:bg-ink-800 hover:text-white'}`}>
              <Icon size={15} aria-hidden />{n[lang]}
            </button>
          )
        })}
      </nav>

      <div className="flex items-center gap-1.5">
        <div className="flex overflow-hidden rounded-md border border-ink-600" role="radiogroup" aria-label={t('level', lang)}>
          {(['beginner', 'engineer'] as const).map((l) => {
            const on = l === 'beginner' ? level !== 'engineer' : level === 'engineer'
            return (
              <button key={l} role="radio" aria-checked={on}
                className={`px-2.5 py-1.5 text-xs font-medium ${on ? 'bg-slate-100 text-ink-950' : 'bg-ink-900 text-slate-300 hover:text-white'}`}
                onClick={() => set({ level: l })}>{l === 'beginner' ? (he ? 'בסיסי' : 'Basic') : (he ? 'הנדסי' : 'Engineering')}</button>
            )
          })}
        </div>

        <button className="btn" onClick={() => {
          const next = he ? 'en' : 'he'
          document.documentElement.lang = next
          document.documentElement.dir = next === 'he' ? 'rtl' : 'ltr'
          set({ lang: next })
        }} aria-label="language"><Globe size={14} aria-hidden />{he ? 'EN' : 'עב'}</button>

        <button className="btn btn-primary" onClick={startTour}><Play size={13} aria-hidden />{t('tour', lang)}</button>

        <div className="relative">
          <button className={`btn ${open ? 'btn-on' : ''}`} onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-label={t('settings', lang)}><Settings size={14} aria-hidden /></button>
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
      </div>
    </header>
  )
}

function Toggle({ label, value, onChange }: { label: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-center justify-between py-1.5">
      <span className="text-slate-200">{label}</span>
      <input type="checkbox" checked={value} onChange={(e) => onChange(e.target.checked)} className="h-4 w-4 accent-amber-500" />
    </label>
  )
}
