import { useShallow } from 'zustand/react/shallow'
import { useStore, kin, setPedalHold, setSteerSelfCenter } from '../state/store'
import { t } from '../content/i18n'
import { radToRpm, thermostatOpening, oilPressure, VEHICLE, FORWARD_GEARS, TURBO, boostBar, IS_4X4, TRANSFER, type Gear, type TransferMode } from '../sim/drivetrain'

const GEARS_MANUAL: { g: Gear; label: string }[] = [{ g: -1, label: 'R' }, { g: 0, label: 'N' }, ...FORWARD_GEARS.map((g) => ({ g, label: String(g) }))]

function Hold({ label, onDown, onUp, className }: { label: string; onDown: () => void; onUp: () => void; className: string }) {
  return (
    <button className={`btn select-none touch-none ${className}`}
      onPointerDown={(e) => { (e.target as Element).setPointerCapture?.(e.pointerId); onDown() }}
      onPointerUp={onUp} onPointerCancel={onUp} onLostPointerCapture={onUp}>{label}</button>
  )
}

function Tach({ rpm, kmh }: { rpm: number; kmh: number }) {
  const a0 = -220, a1 = 40
  const ang = a0 + (Math.min(rpm, 7000) / 7000) * (a1 - a0)
  const pt = (deg: number, r: number) => [50 + r * Math.cos((deg * Math.PI) / 180), 50 + r * Math.sin((deg * Math.PI) / 180)]
  const red = pt(a0 + (VEHICLE.redline / 7000) * (a1 - a0), 40)
  const end = pt(a1, 40)
  const [nx, ny] = pt(ang, 34)
  return (
    <svg viewBox="0 0 100 78" className="h-24 w-28 shrink-0" aria-label="tachometer">
      <path d={`M ${pt(a0, 40).join(' ')} A 40 40 0 1 1 ${end.join(' ')}`} fill="none" stroke="#1e2a3c" strokeWidth="6" />
      <path d={`M ${red.join(' ')} A 40 40 0 0 1 ${end.join(' ')}`} fill="none" stroke="#ef4444" strokeWidth="6" />
      {[0, 1, 2, 3, 4, 5, 6, 7].map((k) => {
        const [x, y] = pt(a0 + (k / 7) * (a1 - a0), 30)
        return <text key={k} x={x} y={y + 2} fontSize="6" fill="#94a3b8" textAnchor="middle">{k}</text>
      })}
      <line x1="50" y1="50" x2={nx} y2={ny} stroke="#facc15" strokeWidth="2" strokeLinecap="round" />
      <circle cx="50" cy="50" r="3" fill="#facc15" />
      <text x="50" y="66" fontSize="12" fill="#fff" textAnchor="middle" fontFamily="monospace">{kmh.toFixed(0)}</text>
      <text x="50" y="75" fontSize="5.5" fill="#94a3b8" textAnchor="middle">km/h · ×1000 rpm</text>
    </svg>
  )
}

export function DriveControls() {
  const s = useStore(useShallow((st) => ({
    lang: st.lang, running: st.drive.running, gear: st.gear, transmission: st.transmission, clutchAssist: st.clutchAssist,
    clutchPedal: st.clutchPedal, throttle: st.throttle, brake: st.brake, steer: st.steer, followCar: st.followCar,
    set: st.set, toggleEngine: st.toggleEngine, shift: st.shift,
  })))
  const L = s.lang
  const gears = s.transmission === 'auto' ? [{ g: -1 as Gear, label: 'R' }, { g: 0 as Gear, label: 'N' }, { g: 1 as Gear, label: 'D' }] : GEARS_MANUAL
  const isOn = (g: Gear) => (s.transmission === 'auto' && g === 1 ? s.gear > 0 : s.gear === g)
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
      <button className={`btn ${s.running ? 'btn-danger' : 'btn-primary'} min-w-16`} onClick={s.toggleEngine}>{s.running ? '■ ' + t('stop', L) : '▶ ' + t('start', L)}</button>

      <div className="flex items-center gap-1.5">
        <span className="text-xs text-slate-400">{t('gear', L)}</span>
        <div className="flex overflow-hidden rounded-md border border-ink-600" dir="ltr">
          {gears.map(({ g, label }) => (
            <button key={label} className={`min-w-8 px-2 py-1.5 font-mono text-xs ${isOn(g) ? 'bg-accent/25 text-accent' : 'bg-ink-800 text-slate-300 hover:text-white'}`} onClick={() => s.shift(g)}>{label}</button>
          ))}
        </div>
        <div className="flex overflow-hidden rounded-md border border-ink-600">
          {(['manual', 'auto'] as const).map((m) => (
            <button key={m} className={`px-2 py-1.5 text-[11px] ${s.transmission === m ? 'bg-cyan/20 text-cyan' : 'bg-ink-800 text-slate-400 hover:text-white'}`}
              onClick={() => s.set({ transmission: m, gear: m === 'auto' && s.gear > 1 ? 1 : s.gear })} title={m === 'auto' ? t('autoNote', L) : undefined}>{t(m, L)}</button>
          ))}
        </div>
      </div>

      {IS_4X4 && <TransferSelector />}

      <div className="flex items-center gap-1.5">
        <Hold label={t('clutch', L)} className={s.clutchPedal > 0.5 ? 'btn-on' : ''} onDown={() => s.set({ clutchPedal: 1 })} onUp={() => s.set({ clutchPedal: 0 })} />
        <label className="flex items-center gap-1 text-[11px] text-slate-400">
          <input type="checkbox" checked={s.clutchAssist} onChange={(e) => s.set({ clutchAssist: e.target.checked })} className="accent-yellow-400" />{t('clutchAssist', L)}
        </label>
      </div>

      <div className="flex min-w-52 flex-1 items-center gap-2" dir="ltr">
        <Hold label={t('brake', L)} className="btn-danger" onDown={() => { setPedalHold('brake', true); s.set({ brake: 1, throttle: 0 }) }} onUp={() => setPedalHold('brake', false)} />
        <input type="range" min={0} max={1} step={0.05} value={s.brake} aria-label={t('brake', L)} className="w-16 accent-rose-500"
          onPointerDown={() => setPedalHold('brake', true)} onPointerUp={() => setPedalHold('brake', false)} onChange={(e) => s.set({ brake: Number(e.target.value) })} />
        <input type="range" min={0} max={1} step={0.05} value={s.throttle} aria-label={t('throttle', L)} className="flex-1"
          onPointerDown={() => setPedalHold('throttle', true)} onPointerUp={() => setPedalHold('throttle', false)} onChange={(e) => s.set({ throttle: Number(e.target.value) })} />
        <Hold label={t('throttle', L)} className="btn-primary" onDown={() => { setPedalHold('throttle', true); s.set({ throttle: 1, brake: 0 }) }} onUp={() => setPedalHold('throttle', false)} />
      </div>

      <div className="flex items-center gap-1.5" dir="ltr">
        <span className="text-xs text-slate-400">{t('steering', L)}</span>
        {/* slider: left side = left turn */}
        <input type="range" min={-1} max={1} step={0.05} value={-s.steer} aria-label={t('steering', L)} className="w-28"
          onPointerDown={() => setSteerSelfCenter(false)} onPointerUp={() => setSteerSelfCenter(true)}
          onChange={(e) => s.set({ steer: -Number(e.target.value) })} />
        <button className="btn" onClick={() => s.set({ steer: 0 })}>⟲</button>
      </div>

      <label className="flex items-center gap-1 text-[11px] text-slate-400">
        <input type="checkbox" checked={s.followCar} onChange={(e) => s.set({ followCar: e.target.checked })} className="accent-yellow-400" />{t('follow', L)}
      </label>
    </div>
  )
}

export function DriveReadouts() {
  const lang = useStore((st) => st.lang)
  const d = useStore((st) => st.drive)
  const gear = useStore((st) => st.gear)
  const steer = useStore((st) => st.steer)
  const T = useStore((st) => st.coolantT)
  const rpm = radToRpm(d.engineW)
  const kmh = Math.abs(d.v) * 3.6
  const clutch = gear === 0 || kin.clutchPedal > 0.98 ? 'open' : d.clutchLocked ? 'locked' : 'slipping'
  const toRpm = (w: number) => radToRpm(w).toFixed(0)
  const kw = (d.engineTorque * d.engineW) / 1000
  const ack = steer * VEHICLE.maxSteer * (180 / Math.PI)
  const Row = ({ k, v, u, hi }: { k: string; v: string; u?: string; hi?: boolean }) => (
    <div className="flex items-baseline justify-between gap-3 text-[11.5px]">
      <span className="text-slate-400">{k}</span>
      <span className={`font-mono ${hi ? 'text-accent' : 'text-slate-100'}`} dir="ltr">{v} {u && <span className="text-slate-500">{u}</span>}</span>
    </div>
  )
  return (
    <div className="flex flex-wrap gap-3">
      <div className="flex items-center gap-2 rounded-lg border border-ink-700 bg-ink-850 p-2">
        <Tach rpm={rpm} kmh={kmh} />
        <div className="w-40">
          <div className="text-center font-mono text-3xl font-bold text-white" dir="ltr">{gear === -1 ? 'R' : gear === 0 ? 'N' : gear}</div>
          <Row k={t('rpm', lang)} v={rpm.toFixed(0)} />
          <Row k={t('clutchState', lang)} v={t(clutch, lang)} hi={clutch === 'slipping'} />
          <Row k={t('steering', lang)} v={ack.toFixed(1)} u="°" />
        </div>
      </div>
      <div className="min-w-52 rounded-lg border border-ink-700 bg-ink-850 p-2">
        <div className="mb-1"><span className="badge-calc">{t('calculated', lang)}</span></div>
        <Row k={t('engineTorque', lang)} v={d.engineTorque.toFixed(0)} u="N·m" />
        <Row k={t('wheelTorque', lang)} v={d.wheelTorque.toFixed(0)} u="N·m" />
        <Row k={t('power', lang)} v={kw.toFixed(1)} u="kW" />
        <Row k={t('speed', lang)} v={kmh.toFixed(1)} u={t('kmh', lang)} />
        {TURBO && <BoostBar b={d.boost} rpm={rpm} lang={lang} />}
      </div>
      <div className="min-w-56 rounded-lg border border-ink-700 bg-ink-850 p-2">
        <div className="mb-1 flex items-center justify-between"><span className="badge-calc">{t('calculated', lang)}</span><span className="text-[10px] text-slate-500">{t('wheelRpm', lang)}</span></div>
        <div className="grid grid-cols-2 gap-x-3" dir="ltr">
          <Row k="FL" v={toRpm(kin.wheelW.fl)} /><Row k="FR" v={toRpm(kin.wheelW.fr)} />
          <Row k="RL" v={toRpm(kin.wheelW.rl)} /><Row k="RR" v={toRpm(kin.wheelW.rr)} />
        </div>
        <Row k={t('diffCase', lang)} v={toRpm(kin.carrierW)} u="rpm" />
        <Row k={t('spiders', lang)} v={toRpm(kin.spiderW)} u="rpm" hi={Math.abs(kin.spiderW) > 0.5} />
      </div>
      <div className="min-w-48 rounded-lg border border-ink-700 bg-ink-850 p-2">
        <div className="mb-1"><span className="badge-ill">{t('illustrative', lang)}</span></div>
        <Row k={t('coolantT', lang)} v={T.toFixed(0)} u="°C" hi={T > 105} />
        <Row k={t('thermostatOpen', lang)} v={(thermostatOpening(T) * 100).toFixed(0)} u="%" />
        <Row k={t('oilP', lang)} v={oilPressure(rpm, d.running).toFixed(1)} u="bar" />
        <div className="mt-1 max-w-56 text-[10px] leading-tight text-slate-500">{t('illustrativeModel', lang)}</div>
      </div>
    </div>
  )
}

function BoostBar({ b, rpm, lang }: { b: number; rpm: number; lang: string }) {
  const bar = boostBar(b, rpm)
  const max = TURBO?.maxBoostBar ?? 1
  return (
    <div className="mt-1 text-[11.5px]">
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-slate-400">{lang === 'he' ? 'לחץ טורבו' : 'Turbo boost'} <span className="badge-ill">{lang === 'he' ? 'להמחשה' : 'illustrative'}</span></span>
        <span className="font-mono text-sky-300" dir="ltr">+{bar.toFixed(2)} <span className="text-slate-500">bar</span></span>
      </div>
      <div className="mt-0.5 h-1.5 overflow-hidden rounded bg-ink-700" dir="ltr"><div className="h-full bg-sky-400 transition-[width] duration-100" style={{ width: `${Math.min(100, (bar / max) * 100)}%` }} /></div>
    </div>
  )
}

function TransferSelector() {
  const lang = useStore((st) => st.lang)
  const mode = useStore((st) => st.transfer)
  const setTransfer = useStore((st) => st.setTransfer)
  const he = lang === 'he'
  const opts: { m: TransferMode; he: string; en: string }[] = [
    { m: '2H', he: 'אחורי בלבד, רגיל', en: 'rear only, high' },
    { m: '4H', he: '4×4, רגיל', en: '4×4, high' },
    { m: '4L', he: `4×4, הילוך כוח ×${TRANSFER?.low ?? ''}`, en: `4×4, low ×${TRANSFER?.low ?? ''}` },
  ]
  return (
    <div className="flex items-center gap-1.5">
      <span className="text-xs text-slate-400">{he ? 'תיבת העברה' : 'Transfer'}</span>
      <div className="flex overflow-hidden rounded-md border border-ink-600" dir="ltr">
        {opts.map((o) => (
          <button key={o.m} title={o[lang as 'he' | 'en']} onClick={() => setTransfer(o.m)}
            className={`min-w-9 px-2 py-1.5 font-mono text-xs ${mode === o.m ? (o.m === '2H' ? 'bg-accent/25 text-accent' : 'bg-emerald-500/25 text-emerald-300') : 'bg-ink-800 text-slate-300 hover:text-white'}`}>{o.m}</button>
        ))}
      </div>
      <WindupWarning />
    </div>
  )
}

function WindupWarning() {
  const lang = useStore((st) => st.lang)
  const w = useStore((st) => (kin.windup > 0.03 ? Math.round(kin.windup * 100) : 0))
  void useStore((st) => st.drive.v)
  if (!w) return null
  return (
    <span className="rounded bg-amber-500/15 px-2 py-1 text-[11px] text-amber-200" role="status">
      {lang === 'he' ? `מתח בהנעה: הסרן הקדמי "רוצה" להסתובב ${w}% מהר יותר. הנעה כפולה חלקית (part-time) מיועדת לשטח, לא לאספלט יבש.` : `Driveline wind-up: the front axle "wants" ${w}% more speed. Part-time 4WD is for loose surfaces, not dry tarmac.`}
    </span>
  )
}
