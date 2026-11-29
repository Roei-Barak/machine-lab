import { Component, Suspense, lazy, useEffect, useState, type ReactNode } from 'react'
import { useShallow } from 'zustand/react/shallow'
import { useStore, keysHeld, FLOW_KEYS } from './state/store'
import { DEMOS, genericDemo } from './content/demos'
import { N_GEARS, type Gear } from './sim/drivetrain'
import { t } from './content/i18n'
import { COMPONENT_BY_TYPE, typeOf, instanceLabel } from './content/catalog'
import type { StrKey } from './content/i18n'
import { TopBar, type Drawer } from './ui/TopBar'
import { DataSheet } from './ui/DataSheet'
import { AcademyPanel } from './ui/AcademyPanel'
import { X, ChevronDown, ChevronUp } from 'lucide-react'
import { SystemsPanel } from './ui/SystemsPanel'
import { InfoPanel } from './ui/InfoPanel'
import { BottomBar } from './ui/BottomBar'
import { StatusPanel } from './ui/StatusPanel'

const Scene = lazy(() => import('./scene/Scene').then((m) => ({ default: m.Scene })))

class WebGLBoundary extends Component<{ children: ReactNode; message: string }, { err: boolean }> {
  state = { err: false }
  static getDerivedStateFromError() { return { err: true } }
  render() {
    return this.state.err ? <div className="grid h-full place-items-center p-6 text-center text-rose-300">{this.props.message}</div> : this.props.children
  }
}

function hasWebGL() {
  try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')) } catch { return false }
}

function ViewToolbar() {
  const s = useStore(useShallow((st) => ({
    lang: st.lang, viewLevel: st.viewLevel, xray: st.xray, exploded: st.exploded, labels: st.labels, shells: st.shells, mode: st.mode, flows: st.flows,
    bodyOpacity: st.bodyOpacity, blockOpacity: st.blockOpacity, set: st.set, setViewLevel: st.setViewLevel, requestCamera: st.requestCamera, setMode: st.setMode, toggleFlow: st.toggleFlow,
  })))
  const L = s.lang
  const [flowsOpen, setFlowsOpen] = useState(false)
  const anyFlow = FLOW_KEYS.some((k) => s.flows[k])
  const seg = (on: boolean) => `px-2.5 py-1.5 text-xs ${on ? 'bg-accent/20 text-accent' : 'bg-ink-800 text-slate-300 hover:text-white'}`
  return (
    <div className="pointer-events-auto flex max-w-full flex-wrap items-center gap-1.5 rounded-xl border border-ink-700 bg-ink-900/85 p-1.5 backdrop-blur">
      <div className="flex overflow-hidden rounded-md border border-cyan/50">
        {(['bench', 'drive'] as const).map((m) => (
          <button key={m} className={`px-2.5 py-1.5 text-xs font-semibold ${s.mode === m ? 'bg-cyan/20 text-cyan' : 'bg-ink-800 text-slate-300 hover:text-white'}`} onClick={() => s.setMode(m)}>
            {m === 'bench' ? '🔧 ' + t('modeBench', L) : '🚗 ' + t('modeDrive', L)}
          </button>
        ))}
      </div>
      <div className="flex overflow-hidden rounded-md border border-ink-600">
        {(['vehicle', 'engine', 'drivetrain'] as const).map((v) => (
          <button key={v} className={seg(s.viewLevel === v)} onClick={() => s.setViewLevel(v)}>
            {v === 'vehicle' ? t('viewVehicle', L) : v === 'engine' ? t('viewEngine', L) : t('viewDrivetrain', L)}
          </button>
        ))}
      </div>
      <button className={`btn ${s.xray ? 'btn-on' : ''}`} onClick={() => s.set({ xray: !s.xray })} title="X">{t('xray', L)}</button>
      <button className={`btn ${!s.shells ? 'btn-on' : ''}`} onClick={() => s.set({ shells: !s.shells })}>{t('noShells', L)}</button>
      <button className={`btn ${s.exploded ? 'btn-on' : ''}`} onClick={() => s.set({ exploded: !s.exploded })} title="E" disabled={s.mode === 'drive'}>{t('explode', L)}</button>
      <button className={`btn ${s.labels ? 'btn-on' : ''}`} onClick={() => s.set({ labels: !s.labels })} title="L">{t('labels', L)}</button>
      <div className="relative">
        <button className={`btn ${anyFlow ? 'btn-on' : ''}`} onClick={() => setFlowsOpen((o) => !o)} aria-expanded={flowsOpen}>〰 {t('flowsTitle', L)}</button>
        {flowsOpen && (
          <div className="panel absolute start-0 top-full z-40 mt-1 w-64 rounded-lg border p-2 text-xs shadow-2xl">
            {FLOW_KEYS.map((k) => (
              <label key={k} className="flex cursor-pointer items-center gap-2 py-1">
                <input type="checkbox" checked={s.flows[k]} onChange={() => s.toggleFlow(k)} className="accent-yellow-400" />
                <i className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: FLOW_DOT[k] }} />
                <span className="text-slate-200">{t(`flow_${k}` as StrKey, L)}</span>
              </label>
            ))}
            <div className="mt-1 border-t border-ink-700 pt-1 text-[10px] text-slate-500">{t('illustrative', L)} · {L === 'he' ? 'מהירות החלקיקים אינה בקנה מידה' : 'particle speed not to scale'}</div>
          </div>
        )}
      </div>
      <label className="flex items-center gap-1 px-1 text-[11px] text-slate-400">
        {t('bodyOpacity', L)}
        <input type="range" min={0} max={1} step={0.05} value={s.bodyOpacity} onChange={(e) => s.set({ bodyOpacity: Number(e.target.value), xray: false })} className="w-16" />
      </label>
      <label className="flex items-center gap-1 px-1 text-[11px] text-slate-400">
        {t('blockOpacity', L)}
        <input type="range" min={0.05} max={1} step={0.05} value={s.blockOpacity} onChange={(e) => s.set({ blockOpacity: Number(e.target.value) })} className="w-16" />
      </label>
      <button className="btn" onClick={() => s.requestCamera('reset')} title="Home">⟲ {t('reset', L)}</button>
    </div>
  )
}

const FLOW_DOT: Record<string, string> = { power: '#facc15', intake: '#60a5fa', exhaust: '#a8a29e', oil: '#f59e0b', coolant: '#22d3ee', fuel: '#fde047', gearOil: '#b45309', ac: '#93c5fd' }

function DemoBar() {
  const lang = useStore((s) => s.lang)
  const demo = useStore((s) => s.demo)
  const stop = useStore((s) => s.stopDemo)
  if (!demo) return null
  const d = DEMOS[demo.type] ?? genericDemo(demo.type)
  const step = d.steps[demo.step]
  if (!step) return null
  const info = COMPONENT_BY_TYPE[demo.type]
  return (
    <div className="pointer-events-auto mx-auto w-full max-w-2xl rounded-xl border border-accent/50 bg-ink-900/92 p-3 shadow-2xl backdrop-blur">
      <div className="mb-1 flex items-center justify-between gap-2 text-[11px] text-slate-400">
        <span className="font-semibold text-accent">{info?.name[lang]} · {demo.step + 1}/{d.steps.length}</span>
        <button className="btn" onClick={stop}>{t('stopDemo', lang)}</button>
      </div>
      <p className="text-sm leading-relaxed text-white">{step.caption[lang]}</p>
      <div className="mt-2 h-1 overflow-hidden rounded bg-ink-700">
        <div className="h-full bg-accent transition-[width] duration-200" style={{ width: `${Math.min(100, (demo.t / step.dur) * 100)}%` }} />
      </div>
    </div>
  )
}

function Legend() {
  const lang = useStore((s) => s.lang)
  const show = useStore((s) => s.showLegend)
  if (!show) return null
  const items: [string, string][] = [
    ['#3b82f6', t('lgAir', lang)], ['#ff6a00', t('lgHot', lang)], ['#a8a29e', t('lgExh', lang)], ['#fde047', t('lgFuel', lang)],
    ['#7dff9a', t('lgElec', lang)], ['#f59e0b', t('flow_oil', lang)], ['#22d3ee', t('flow_coolant', lang)],
  ]
  return (
    <div className="pointer-events-auto flex max-w-[34rem] flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border border-ink-700 bg-ink-900/85 px-2.5 py-1.5 text-[11px] text-slate-300 backdrop-blur">
      {items.map(([c, l]) => (<span key={l} className="flex items-center gap-1.5"><i className="inline-block h-2.5 w-2.5 rounded-sm" style={{ background: c }} />{l}</span>))}
    </div>
  )
}

function HoverName() {
  const lang = useStore((s) => s.lang)
  const id = useStore((s) => s.hoveredId)
  if (!id) return null
  const info = COMPONENT_BY_TYPE[typeOf(id)]
  if (!info) return null
  const inst = instanceLabel(id, lang)
  return <div className="rounded-md bg-ink-900/90 px-2 py-1 text-xs text-accent">{info.name[lang]}{inst ? ` · ${inst}` : ''}</div>
}

function useKeyboard() {
  useEffect(() => {
    const drive = () => useStore.getState().mode === 'drive'
    const setKey = (e: KeyboardEvent, v: boolean) => {
      const k = e.key.toLowerCase()
      if (k === 'w' || e.key === 'ArrowUp') keysHeld.up = v
      else if (k === 's' || e.key === 'ArrowDown') keysHeld.down = v
      else if (k === 'a' || e.key === 'ArrowLeft') keysHeld.left = v
      else if (k === 'd' || e.key === 'ArrowRight') keysHeld.right = v
      else if (k === 'c') keysHeld.clutch = v
      else return false
      return true
    }
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return
      const s = useStore.getState()
      if (drive()) {
        if (setKey(e, true)) { e.preventDefault(); return }
        if (/^[1-9]$/.test(e.key) && Number(e.key) <= N_GEARS) { s.shift(Number(e.key) as Gear); return }
        if (e.key === 'n' || e.key === 'N') { s.shift(0); return }
        if (e.key === 'r' || e.key === 'R') { s.shift(-1); return }
      }
      switch (e.key) {
        case ' ': e.preventDefault(); s.set({ paused: !s.paused }); break
        case 'ArrowRight': e.preventDefault(); s.stepCrank(e.shiftKey ? 1 : 5); break
        case 'ArrowLeft': e.preventDefault(); s.stepCrank(e.shiftKey ? -1 : -5); break
        case 'x': case 'X': s.set({ xray: !s.xray }); break
        case 'e': case 'E': s.set({ exploded: !s.exploded }); break
        case 'l': case 'L': s.set({ labels: !s.labels }); break
        case 'r': case 'R': case 'Home': s.requestCamera('reset'); break
        case 'Escape': s.select(null); s.setIsolate(null); s.stopDemo(); break
      }
    }
    const onUp = (e: KeyboardEvent) => { if (drive()) setKey(e, false) }
    const onBlur = () => { keysHeld.up = keysHeld.down = keysHeld.left = keysHeld.right = keysHeld.clutch = false }
    window.addEventListener('keydown', onKey)
    window.addEventListener('keyup', onUp)
    window.addEventListener('blur', onBlur)
    return () => { window.removeEventListener('keydown', onKey); window.removeEventListener('keyup', onUp); window.removeEventListener('blur', onBlur) }
  }, [])
}

export default function App() {
  const lang = useStore((s) => s.lang)
  const selectedId = useStore((s) => s.selectedId)
  const [drawer, setDrawer] = useState<Drawer | null>(null)
  const [dock, setDock] = useState(true)
  const [webgl] = useState(hasWebGL)
  useKeyboard()

  // selecting a part opens its explanation
  useEffect(() => { if (selectedId) setDrawer((d) => (d === 'systems' && window.innerWidth >= 1280 ? d : 'info')) }, [selectedId])
  const toggle = (p: Drawer) => setDrawer((d) => (d === p ? null : p))
  const he = lang === 'he'
  const side = drawer === 'systems' ? 'start' : 'end'
  const title: Record<Drawer, string> = {
    systems: he ? 'מערכות ושכבות' : 'Systems & layers', info: he ? 'רכיב והסבר' : 'Component',
    data: he ? 'נתונים טכניים' : 'Spec sheet', academy: he ? 'אקדמיה' : 'Academy',
  }

  return (
    <div dir={he ? 'rtl' : 'ltr'} lang={lang} className="flex h-full flex-col overflow-hidden bg-ink-950">
      <TopBar drawer={drawer} onDrawer={toggle} />
      <div className="relative min-h-0 flex-1">
        <main className="absolute inset-0" aria-label="3D viewport">
          {webgl ? (
            <WebGLBoundary message={t('webglError', lang)}>
              <Suspense fallback={<div className="grid h-full place-items-center text-sm text-slate-400"><div className="flex items-center gap-2"><span className="h-4 w-4 animate-spin rounded-full border-2 border-accent border-t-transparent" />{t('loading', lang)}</div></div>}>
                <Scene />
              </Suspense>
            </WebGLBoundary>
          ) : (
            <div className="grid h-full place-items-center p-6 text-center text-rose-300">{t('webglError', lang)}</div>
          )}
        </main>

        <div className="pointer-events-none absolute inset-x-3 top-3 z-30 flex flex-col items-start gap-2">
          <ViewToolbar />
          <HoverName />
        </div>
        <div className="pointer-events-none absolute end-3 top-[4.75rem] z-30 hidden sm:block"><StatusPanel /></div>
        <div className="pointer-events-none absolute bottom-3 end-3 z-20 hidden lg:block"><Legend /></div>
        <div className="pointer-events-none absolute inset-x-3 bottom-3 z-30 flex justify-center"><DemoBar /></div>
        <div className="pointer-events-none absolute bottom-2 start-3 z-20 rounded bg-ink-900/70 px-2 py-0.5 text-[10px] text-slate-500">{t('placeholder', lang)}</div>

        {drawer && (
          <aside className={`panel absolute inset-y-3 ${side === 'start' ? 'start-3' : 'end-3'} z-40 flex w-[min(380px,calc(100vw-1.5rem))] flex-col overflow-hidden rounded-xl border shadow-2xl`}>
            <div className="flex items-center justify-between border-b border-ink-700 px-3 py-2">
              <span className="text-[13px] font-bold text-white">{title[drawer]}</span>
              <button className="rounded p-1 text-slate-400 hover:bg-ink-800 hover:text-white" onClick={() => setDrawer(null)} aria-label={he ? 'סגור' : 'Close'}><X size={16} /></button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto">
              {drawer === 'systems' && <SystemsPanel onPick={() => setDrawer('info')} />}
              {drawer === 'info' && <InfoPanel />}
              {drawer === 'data' && <DataSheet />}
              {drawer === 'academy' && <AcademyPanel />}
            </div>
          </aside>
        )}
      </div>
      <div className="relative z-30">
        <button onClick={() => setDock((d) => !d)} aria-expanded={dock}
          className="absolute -top-7 left-1/2 flex -translate-x-1/2 items-center gap-1 rounded-t-lg border border-b-0 border-ink-700 bg-ink-900 px-3 py-1 text-[11px] text-slate-300 hover:text-white">
          {dock ? <ChevronDown size={13} /> : <ChevronUp size={13} />}{dock ? (he ? 'הסתר בקרה' : 'Hide controls') : (he ? 'הצג בקרה' : 'Show controls')}
        </button>
        {dock && <BottomBar />}
      </div>
    </div>
  )
}
