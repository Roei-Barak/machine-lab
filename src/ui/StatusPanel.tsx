import { useShallow } from 'zustand/react/shallow'
import { useStore, acCompressorOn } from '../state/store'
import { t } from '../content/i18n'
import { FAULT_BY_ID, FLUID_NAME, type Fluid, type FaultId } from '../content/faults'
import { oilPressure, radToRpm } from '../sim/drivetrain'

/** Dashboard warning lights, A/C switch, fluid levels and illustrative risk meters (viewport overlay). */
export function StatusPanel() {
  const s = useStore(useShallow((st) => {
    const rpm = st.mode === 'drive' ? radToRpm(st.drive.engineW) : st.rpm * st.speedFactor
    const running = st.mode === 'drive' ? st.drive.running : st.running
    return {
      lang: st.lang, faults: st.faults, levels: st.levels, risk: st.risk, acOn: st.acOn, T: Math.round(st.coolantT), running,
      oilP: Math.round(oilPressure(rpm, running, st.levels.oil) * 10) / 10, acRun: acCompressorOn(st) && running,
      set: st.set, repairAll: st.repairAll, toggleFault: st.toggleFault,
    }
  }))
  const L = s.lang
  const active = (Object.keys(s.faults) as FaultId[]).filter((k) => s.faults[k])
  const lights = [
    { k: 'warnOil', on: s.running && s.oilP < 0.5, icon: '🛢' },
    { k: 'warnTemp', on: s.T > 112, icon: '🌡' },
    { k: 'warnBrake', on: s.levels.brakeFluid < 0.5, icon: '⊘' },
    { k: 'warnBatt', on: !!s.faults.batteryDead, icon: '🔋' },
    { k: 'warnEngine', on: !!s.faults.misfire3 || !!s.faults.fuelPumpWeak || !!s.faults.exhaustLeak, icon: '⚙' },
  ] as const
  // vent temperature: illustrative function of refrigerant charge
  const vent = s.acRun ? Math.round(6 + (1 - Math.min(1, s.levels.refrigerant / 0.8)) * 24) : 30
  const lowFluids = (Object.keys(s.levels) as Fluid[]).filter((f) => s.levels[f] < 0.999)
  const showDetail = active.length > 0 || lowFluids.length > 0

  return (
    <div className="pointer-events-auto w-60 rounded-lg border border-ink-700 bg-ink-900/88 p-2 text-[11px] backdrop-blur">
      <div className="flex items-center gap-1">
        {lights.map((l) => (
          <span key={l.k} title={t(l.k, L)} className={`grid h-6 w-6 place-items-center rounded text-[13px] ${l.on ? 'animate-pulse bg-amber-500/30 text-amber-300 ring-1 ring-amber-400' : 'bg-ink-800 text-slate-600'}`}>{l.icon}</span>
        ))}
        <button className={`btn ms-auto px-2 py-1 ${s.acOn ? 'btn-on' : ''}`} onClick={() => s.set({ acOn: !s.acOn })}>❄ {t('ac', L)}</button>
      </div>
      <div className="mt-1 flex justify-between text-slate-400">
        <span>{t('coolantT', L)} <b className={`font-mono ${s.T > 112 ? 'text-rose-400' : 'text-slate-100'}`} dir="ltr">{s.T}°</b></span>
        <span>{t('acOut', L)} <b className="font-mono text-slate-100" dir="ltr">{s.acOn ? `${vent}°` : '—'}</b></span>
      </div>
      {showDetail && (
        <div className="mt-2 border-t border-ink-700 pt-1.5">
          <div className="mb-1 flex items-center justify-between">
            <span className="font-semibold text-amber-300">{t('activeFaults', L)}</span>
            <button className="btn px-2 py-0.5" onClick={s.repairAll}>{t('repairAll', L)}</button>
          </div>
          {active.map((id) => (
            <div key={id} className="flex items-center justify-between gap-1 py-0.5">
              <span className="text-slate-200">{FAULT_BY_ID[id].name[L]}</span>
              <button className="text-slate-500 hover:text-white" onClick={() => s.toggleFault(id)} aria-label={t('faultOff', L)}>✕</button>
            </div>
          ))}
          {lowFluids.map((f) => (
            <div key={f} className="mt-1">
              <div className="flex justify-between text-slate-400"><span>{FLUID_NAME[f][L]}</span><span className="font-mono" dir="ltr">{Math.round(s.levels[f] * 100)}%</span></div>
              <div className="h-1.5 overflow-hidden rounded bg-ink-700"><div className={`h-full ${s.levels[f] < 0.35 ? 'bg-rose-500' : 'bg-cyan'}`} style={{ width: `${s.levels[f] * 100}%` }} /></div>
            </div>
          ))}
          {(s.risk.oil > 0 || s.risk.heat > 0) && (
            <div className="mt-1.5">
              {s.risk.oil > 0 && <Meter label={t('riskOil', L)} v={s.risk.oil} />}
              {s.risk.heat > 0 && <Meter label={t('riskHeat', L)} v={s.risk.heat} />}
              <div className="mt-0.5 text-[9.5px] text-slate-500">{t('faultNote', L)}</div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

function Meter({ label, v }: { label: string; v: number }) {
  return (
    <div className="mt-0.5">
      <div className="flex justify-between text-rose-300"><span>{label}</span><span className="font-mono" dir="ltr">{Math.round(v * 100)}%</span></div>
      <div className="h-1.5 overflow-hidden rounded bg-ink-700"><div className="h-full bg-rose-500" style={{ width: `${v * 100}%` }} /></div>
    </div>
  )
}
