import { useMemo, useState } from 'react'
import { useStore } from '../state/store'
import { SYSTEMS, COMPONENTS, defaultInstance, typeOf } from '../content/catalog'
import { t } from '../content/i18n'

const ENGINE_SYSTEMS = new Set(['engineCore', 'valvetrain'])

export function SystemsPanel({ onPick }: { onPick?: () => void }) {
  const lang = useStore((s) => s.lang)
  const hidden = useStore((s) => s.hiddenSystems)
  const isolate = useStore((s) => s.isolate)
  const selectedId = useStore((s) => s.selectedId)
  const toggleSystem = useStore((s) => s.toggleSystem)
  const setIsolate = useStore((s) => s.setIsolate)
  const select = useStore((s) => s.select)
  const requestCamera = useStore((s) => s.requestCamera)
  const viewLevel = useStore((s) => s.viewLevel)
  const set = useStore((s) => s.set)
  const [q, setQ] = useState('')
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({})

  const filtered = useMemo(() => {
    const n = q.trim().toLowerCase()
    if (!n) return COMPONENTS
    return COMPONENTS.filter((c) => c.name.he.includes(n) || c.name.en.toLowerCase().includes(n) || c.type.toLowerCase().includes(n))
  }, [q])

  const pick = (type: string) => {
    const id = defaultInstance(type)
    select(id)
    const c = COMPONENTS.find((x) => x.type === type)!
    // engine-internal parts are easiest to see in engine view
    if (c.system === 'drivetrain' && ['clutch', 'gearSet', 'synchronizer', 'finalDrive', 'differential'].includes(type)) set({ viewLevel: 'drivetrain', shells: false })
    else if (viewLevel !== 'engine' && (ENGINE_SYSTEMS.has(c.system) || ['sparkPlug', 'fuelInjector', 'intakeManifold', 'exhaustManifold', 'throttleBody', 'oilPan', 'oilPump', 'waterPump', 'thermostat'].includes(type))) {
      set({ viewLevel: 'engine' })
    }
    setTimeout(() => requestCamera('focus'), 30)
    onPick?.()
  }

  return (
    <nav className="flex h-full flex-col" aria-label={t('systems', lang)}>
      <div className="border-b border-ink-700 p-3">
        <div className="mb-2 flex items-center justify-between">
          <h2 className="text-sm font-bold text-white">{t('systems', lang)}</h2>
          {(isolate || Object.values(hidden).some(Boolean)) && (
            <button className="btn" onClick={() => set({ isolate: null, hiddenSystems: {} })}>{t('showAll', lang)}</button>
          )}
        </div>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('search', lang)} type="search"
          className="w-full rounded-md border border-ink-600 bg-ink-800 px-2.5 py-1.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-cyan focus:outline-none" />
      </div>
      <div className="flex-1 overflow-y-auto p-2">
        {SYSTEMS.map((sys) => {
          const items = filtered.filter((c) => c.system === sys.id)
          if (!items.length) return null
          const isIso = isolate?.kind === 'system' && isolate.id === sys.id
          const open = !collapsed[sys.id] || !!q
          return (
            <section key={sys.id} className="mb-1.5 rounded-lg border border-ink-700/70 bg-ink-850/60">
              <div className="flex items-center gap-2 px-2 py-1.5">
                <input type="checkbox" checked={!hidden[sys.id]} onChange={() => toggleSystem(sys.id)} aria-label={sys.name[lang]} className="h-3.5 w-3.5 accent-yellow-400" />
                <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: sys.color }} />
                <button className="flex-1 text-start text-[13px] font-semibold text-slate-100 hover:text-white" onClick={() => setCollapsed((c) => ({ ...c, [sys.id]: !c[sys.id] }))} aria-expanded={open}>
                  {sys.name[lang]} <span className="text-slate-500">({items.length})</span>
                </button>
                <button className={`rounded px-1.5 py-0.5 text-[10px] ${isIso ? 'bg-accent/20 text-accent' : 'text-slate-400 hover:text-white'}`}
                  onClick={() => setIsolate(isIso ? null : { kind: 'system', id: sys.id })}>
                  {isIso ? t('exitIsolate', lang) : t('isolate', lang)}
                </button>
              </div>
              {open && (
                <ul className="pb-1">
                  {items.map((c) => {
                    const active = selectedId && typeOf(selectedId) === c.type
                    return (
                      <li key={c.type}>
                        <button onClick={() => pick(c.type)}
                          className={`flex w-full items-center gap-2 px-3 py-1 text-start text-[13px] ${active ? 'bg-accent/10 text-accent' : 'text-slate-300 hover:bg-ink-800 hover:text-white'}`}>
                          <span className={`h-1.5 w-1.5 rounded-full ${c.status === 'animated' ? 'bg-emerald-400' : 'bg-slate-600'}`} title={c.status === 'animated' ? t('animated', lang) : t('staticPart', lang)} />
                          {c.name[lang]}
                        </button>
                      </li>
                    )
                  })}
                </ul>
              )}
            </section>
          )
        })}
      </div>
      <div className="flex items-center gap-3 border-t border-ink-700 px-3 py-2 text-[11px] text-slate-500">
        <span className="flex items-center gap-1"><span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />{t('animated', lang)}</span>
        <span className="flex items-center gap-1"><span className="h-1.5 w-1.5 rounded-full bg-slate-600" />{t('staticPart', lang)}</span>
      </div>
    </nav>
  )
}
