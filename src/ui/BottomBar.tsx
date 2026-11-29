import { useRef, useState } from 'react'
import { SPEC } from '../machines/spec'
import { useStore, RPM_MIN, RPM_MAX, RPM_IDLE, RPM_HIGH, TIME_SCALES, effectiveRpm } from '../state/store'
import { t, STROKE_COLOR, STROKE_NAME } from '../content/i18n'
import { DriveControls, DriveReadouts } from './DrivePanel'
import {
  CYCLE_OFFSET, STROKES, SPARK_ADVANCE, cylinderPhase, strokeAt, intakeValveLift, exhaustValveLift, VALVE_TIMING,
  meanPistonSpeed, firingsPerSecond, displayedRevPerSecond, ALIASING_LIMIT_REV_S,
} from '../sim/engine'

export function BottomBar() {
  const lang = useStore((s) => s.lang)
  const running = useStore((s) => s.running)
  const paused = useStore((s) => s.paused)
  const rpm = useStore((s) => s.rpm)
  const timeScale = useStore((s) => s.timeScale)
  const selCyl = useStore((s) => s.selectedCylinder)
  const set = useStore((s) => s.set)
  const toggleEngine = useStore((s) => s.toggleEngine)
  const stepCrank = useStore((s) => s.stepCrank)

  const [more, setMore] = useState(() => typeof window === 'undefined' || window.innerWidth >= 1024)
  const mode = useStore((s) => s.mode)
  const viewLevel = useStore((s) => s.viewLevel)
  const message = useStore((s) => s.message.text)
  const driveRpm = useStore((s) => Math.round(s.drive.engineW * 9.549 / 50) * 50)
  const shown = displayedRevPerSecond(mode === 'drive' ? driveRpm : rpm, timeScale)
  const aliasing = (mode === 'drive' ? driveRpm > 0 : running) && !paused && shown > ALIASING_LIMIT_REV_S

  if (mode === 'drive') {
    return (
      <footer className="panel z-20 max-h-[46vh] overflow-y-auto border-t px-3 py-2">
        <DriveControls />
        <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px]">
          <span className="text-slate-500">{t('driveKeys', lang)}</span>
          <button className="btn lg:hidden" onClick={() => setMore((m) => !m)} aria-expanded={more}>{more ? '▾' : '▴'}</button>
          <span className="flex items-center gap-1.5">
            <span className="text-slate-400">{t('slowmo', lang)}</span>
            {TIME_SCALES.map((s) => (
              <button key={s} className={`rounded px-1.5 py-0.5 font-mono ${timeScale === s ? 'bg-accent/20 text-accent' : 'text-slate-400 hover:text-white'}`} onClick={() => set({ timeScale: s })}>{s === 1 ? '1×' : `1/${Math.round(1 / s)}`}</button>
            ))}
            <button className={`rounded px-1.5 py-0.5 ${paused ? 'bg-accent/20 text-accent' : 'text-slate-400 hover:text-white'}`} onClick={() => set({ paused: !paused })}>{paused ? '▶' : '❚❚'}</button>
          </span>
        </div>
        {message && <div className={`mt-1 rounded px-2 py-1 text-xs ${message === 'started' ? 'bg-emerald-500/15 text-emerald-300' : 'bg-amber-500/15 text-amber-200'}`}>{t(message, lang)}</div>}
        {more && <div className="mt-2"><DriveReadouts /></div>}
        {aliasing && viewLevel === 'engine' && <div className="mt-1 text-[11px] text-amber-300">⚠ {t('aliasing', lang)}</div>}
      </footer>
    )
  }

  return (
    <footer className="panel z-20 border-t px-3 py-2">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        {/* transport */}
        <div className="flex items-center gap-1.5">
          <button className={`btn ${running ? 'btn-danger' : 'btn-primary'} min-w-16`} onClick={toggleEngine}>{running ? '■ ' + t('stop', lang) : '▶ ' + t('start', lang)}</button>
          <button className={`btn ${paused ? 'btn-on' : ''}`} onClick={() => set({ paused: !paused })}>{paused ? '▶ ' + t('resume', lang) : '❚❚ ' + t('pause', lang)}</button>
          <div className="flex" dir="ltr">
            <button className="btn rounded-e-none" onClick={() => stepCrank(-10)} aria-label="-10°">−10°</button>
            <button className="btn rounded-none border-x-0" onClick={() => stepCrank(-1)} aria-label="-1°">−1°</button>
            <button className="btn rounded-none border-e-0" onClick={() => stepCrank(1)} aria-label="+1°">+1°</button>
            <button className="btn rounded-s-none" onClick={() => stepCrank(10)} aria-label="+10°">+10°</button>
          </div>
        </div>

        {/* rpm */}
        <div className="flex min-w-56 flex-1 items-center gap-2">
          <label className="text-xs text-slate-400" htmlFor="rpm">{t('rpm', lang)}</label>
          <input id="rpm" type="range" min={RPM_MIN} max={RPM_MAX} step={50} value={rpm} onChange={(e) => set({ rpm: Number(e.target.value) })} className="flex-1" />
          <span className="w-12 text-end font-mono text-sm text-white" dir="ltr">{rpm}</span>
          <button className={`btn ${rpm === RPM_IDLE ? 'btn-on' : ''}`} onClick={() => set({ rpm: RPM_IDLE })}>{t('idle', lang)}</button>
          <button className={`btn ${rpm === RPM_HIGH ? 'btn-on' : ''}`} onClick={() => set({ rpm: RPM_HIGH })}>{t('high', lang)}</button>
        </div>

        <button className="btn lg:hidden" onClick={() => setMore((m) => !m)} aria-expanded={more}>{more ? '▾' : '▴'} {t('timeline', lang)}</button>

        {/* slow motion */}
        <div className={`${more ? 'flex' : 'hidden lg:flex'} items-center gap-1.5`}>
          <span className="text-xs text-slate-400">{t('slowmo', lang)}</span>
          <div className="flex overflow-hidden rounded-md border border-ink-600" dir="ltr">
            {TIME_SCALES.map((s) => (
              <button key={s} className={`px-2 py-1.5 font-mono text-[11px] ${timeScale === s ? 'bg-accent/20 text-accent' : 'bg-ink-800 text-slate-300 hover:text-white'}`} onClick={() => set({ timeScale: s })}>
                {s === 1 ? '1×' : `1/${Math.round(1 / s)}`}
              </button>
            ))}
          </div>
        </div>

        {/* cylinder focus */}
        <div className={`${more ? 'flex' : 'hidden lg:flex'} items-center gap-1.5`}>
          <span className="text-xs text-slate-400">{t('cylinder', lang)}</span>
          <div className="flex overflow-hidden rounded-md border border-ink-600" dir="ltr">
            {[null, 1, 2, 3, 4].map((c) => (
              <button key={String(c)} className={`px-2 py-1.5 text-[11px] ${selCyl === c ? 'bg-accent/20 text-accent' : 'bg-ink-800 text-slate-300 hover:text-white'}`} onClick={() => set({ selectedCylinder: c })}>
                {c ?? t('allCyl', lang)}
              </button>
            ))}
          </div>
        </div>
      </div>

      {more && (
        <div className="mt-2 grid gap-3 lg:grid-cols-[1fr_auto]">
          <CycleTimeline />
          <Readouts />
        </div>
      )}
      {aliasing && <div className="mt-1 text-[11px] text-amber-300">⚠ {t('aliasing', lang)}</div>}
    </footer>
  )
}

function Readouts() {
  const lang = useStore((s) => s.lang)
  const rpm = useStore((s) => s.rpm)
  const timeScale = useStore((s) => s.timeScale)
  // effective rpm changes during spin-up — subscribe at low cost
  const eff = useStore((s) => Math.round(effectiveRpm(s) / 10) * 10)
  const Row = ({ k, v, u }: { k: string; v: string; u: string }) => (
    <div className="flex items-baseline justify-between gap-3 text-xs">
      <span className="text-slate-400">{k}</span>
      <span className="font-mono text-slate-100" dir="ltr">{v} <span className="text-slate-500">{u}</span></span>
    </div>
  )
  return (
    <div className="min-w-60 rounded-lg border border-ink-700 bg-ink-850 p-2">
      <div className="mb-1 flex items-center justify-between">
        <span className="badge-calc">{t('calculated', lang)}</span>
        <span className="text-[10px] text-slate-500">{SPEC.litres}L I4 · {SPEC.boreMm}×{SPEC.strokeMm} mm</span>
      </div>
      <Row k={t('rpm', lang)} v={String(eff)} u="rpm" />
      <Row k={t('camRpm', lang)} v={String(eff / 2)} u="rpm" />
      <Row k={t('firings', lang)} v={firingsPerSecond(eff).toFixed(1)} u="/s" />
      <Row k={t('pistonSpeed', lang)} v={meanPistonSpeed(eff).toFixed(1)} u="m/s" />
      <Row k={t('displayed', lang)} v={displayedRevPerSecond(rpm, timeScale).toFixed(2)} u="rev/s" />
      <div className="mt-1 text-[10px] text-slate-500">{t('neutral', lang)}</div>
    </div>
  )
}

/** 720° chart: stroke bands per cylinder, spark marks, valve lift for focused cylinder. Always LTR. */
function CycleTimeline() {
  const lang = useStore((s) => s.lang)
  const crank = useStore((s) => s.crankDeg)
  const selCyl = useStore((s) => s.selectedCylinder) ?? 1
  const set = useStore((s) => s.set)
  const svg = useRef<SVGSVGElement>(null)
  const W = 720, ROW = 15, TOP = 4, LIFT_H = 26
  const H = TOP + ROW * 4 + 8 + LIFT_H + 14

  const scrub = (clientX: number) => {
    const r = svg.current!.getBoundingClientRect()
    const x = ((clientX - r.left) / r.width) * W
    const lx = 26
    const deg = Math.max(0, Math.min(719.9, ((x - lx) / (W - lx)) * 720))
    set({ crankDeg: deg, paused: true })
  }

  const lx = 26
  const X = (deg: number) => lx + (deg / 720) * (W - lx)
  const liftPath = (fn: (p: number) => number) => {
    let d = ''
    for (let a = 0; a <= 720; a += 4) {
      const ph = cylinderPhase(a, selCyl)
      const y = TOP + ROW * 4 + 8 + LIFT_H - (fn(ph) / VALVE_TIMING.maxLift) * LIFT_H
      d += `${a === 0 ? 'M' : 'L'}${X(a).toFixed(1)},${y.toFixed(1)}`
    }
    return d
  }

  return (
    <div dir="ltr" className="rounded-lg border border-ink-700 bg-ink-850 p-1.5">
      <div className="mb-0.5 flex items-center justify-between px-1 text-[10px] text-slate-400" dir={lang === 'he' ? 'rtl' : 'ltr'}>
        <span>{t('timeline', lang)} · {t('crank', lang)}: <span className="font-mono text-white" dir="ltr">{crank.toFixed(1)}°</span></span>
        <span className="flex gap-2">
          {STROKES.map((s) => <span key={s} className="flex items-center gap-1"><i className="inline-block h-2 w-2 rounded-sm" style={{ background: STROKE_COLOR[s] }} />{STROKE_NAME[s][lang]}</span>)}
          <span className="flex items-center gap-1"><i className="inline-block h-2 w-2 rounded-full bg-[#7dff9a]" />{t('spark', lang)}</span>
          <span className="badge-ill">{t('illustrative', lang)}: {lang === 'he' ? 'תזמון שסתומים/הצתה' : 'valve/spark timing'}</span>
        </span>
      </div>
      <svg ref={svg} viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full cursor-ew-resize touch-none select-none" role="slider" aria-label={t('crank', lang)} aria-valuemin={0} aria-valuemax={720} aria-valuenow={Math.round(crank)}
        onPointerDown={(e) => { (e.target as Element).setPointerCapture?.(e.pointerId); scrub(e.clientX) }}
        onPointerMove={(e) => { if (e.buttons) scrub(e.clientX) }}>
        {[1, 2, 3, 4].map((c, row) => {
          const y = TOP + row * ROW
          const cur = strokeAt(cylinderPhase(crank, c))
          return (
            <g key={c} opacity={selCyl === c ? 1 : 0.55}>
              <text x={4} y={y + 11} fontSize={10} fill="#cbd5e1" fontFamily="monospace">#{c}</text>
              {STROKES.map((s, k) => {
                const start = (CYCLE_OFFSET[c - 1] + k * 180) % 720
                const segs = start + 180 <= 720 ? [[start, 180]] : [[start, 720 - start], [0, start + 180 - 720]]
                return segs.map(([a, len], j) => (
                  <rect key={`${s}${j}`} x={X(a)} y={y + 1} width={X(a + len) - X(a)} height={ROW - 3} fill={STROKE_COLOR[s]} opacity={cur === s ? 0.95 : 0.45} rx={2} />
                ))
              })}
              <circle cx={X((CYCLE_OFFSET[c - 1] + 360 - SPARK_ADVANCE) % 720)} cy={y + ROW / 2 - 1} r={3.2} fill="#7dff9a" />
            </g>
          )
        })}
        {[0, 180, 360, 540, 720].map((d) => (
          <g key={d}>
            <line x1={X(d)} x2={X(d)} y1={TOP} y2={H - 12} stroke="#334155" strokeDasharray="2 3" />
            <text x={X(d)} y={H - 2} fontSize={9} fill="#64748b" textAnchor="middle">{d}°</text>
          </g>
        ))}
        <path d={liftPath(intakeValveLift)} fill="none" stroke="#60a5fa" strokeWidth={1.6} />
        <path d={liftPath(exhaustValveLift)} fill="none" stroke="#a8a29e" strokeWidth={1.6} />
        <text x={4} y={TOP + ROW * 4 + 8 + LIFT_H - 4} fontSize={8} fill="#94a3b8">lift #{selCyl}</text>
        <line x1={X(crank)} x2={X(crank)} y1={0} y2={H - 12} stroke="#facc15" strokeWidth={2} />
      </svg>
    </div>
  )
}
