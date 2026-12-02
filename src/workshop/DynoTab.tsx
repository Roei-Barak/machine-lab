import { useEffect, useMemo, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import { ENGINE_BY_ID, type Engine } from './data'
import { GEO, cylinders, stepEngine, newLive, engineIds, DYNO_SOURCES, type Live } from './dyno'
import { EngineRig } from './EngineRig'
import { EngineSound, type AudioEngineDef } from './engineAudio'
import { Stage } from './Scenes'
import { ProvChip } from '../ui/DataSheet'
import type { Sourced } from '../machines/types'
import { SOURCES } from './data'

type Lang = 'he' | 'en'
const ALL_SRC = [...SOURCES, ...DYNO_SOURCES]
const sel = 'rounded-lg border border-ink-600 bg-ink-800 px-2 py-1.5 text-sm text-white'

/** shared mutable state read by the 3D rigs, the sound and the gauges */
const RIG = { A: { current: newLive() }, B: { current: newLive() } }
type Pt = { rpm: number; nm: number }

function audioDef(e: Engine): AudioEngineDef {
  const v8 = GEO[e.id].crank.v === 'v8-cross', turbo = !!GEO[e.id].turbo
  return { cyl: cylinders(e.id).map((c) => ({ fireAt: c.fireAt, bank: c.bank })), pipeHz: v8 ? [86, 97] : [118, 118], decay: v8 ? 0.011 : 0.006, lpK: turbo ? 0.13 : v8 ? 0.2 : 0.26, turbo, panL: 1, panR: 1 }
}

function Controller({ ea, eb, throttle, slow, sweep, onSweepDone, sound, listen }: { ea: Engine; eb: Engine; throttle: number; slow: number; sweep: { current: { on: boolean; rpm: number; a: Pt[]; b: Pt[] } }; onSweepDone: () => void; sound: EngineSound; listen: 'A' | 'B' | 'both' }) {
  const lastAudio = useRef(0)
  useFrame((_, dtRaw) => {
    const dt = Math.min(0.05, dtRaw)
    const sw = sweep.current
    if (sw.on) { sw.rpm += 600 * dt }
    const steps = 10
    for (const [key, e] of [['A', ea], ['B', eb]] as const) {
      let s = RIG[key].current
      const target = sw.on ? Math.min(sw.rpm, e.redline.v) : undefined
      for (let k = 0; k < steps; k++) s = stepEngine(s, e, sw.on ? 1 : throttle, dt / steps, sw.on ? 'sweep' : 'free', target)
      s.theta = (RIG[key].current.theta + s.rpm * 6 * dt * slow) % 720
      RIG[key].current = s
      if (sw.on && target !== undefined && target < e.redline.v) (key === 'A' ? sw.a : sw.b).push({ rpm: s.rpm, nm: s.torque })
    }
    if (sw.on && sw.rpm > Math.max(ea.redline.v, eb.redline.v)) { sw.on = false; onSweepDone() }
    lastAudio.current += dt
    if (lastAudio.current > 0.03) {
      lastAudio.current = 0
      const st = (k: 'A' | 'B', e: Engine) => { const l = RIG[k].current; return { rpm: l.rpm, load: Math.min(1, l.torque / e.peakTorque.v.nm), boost: l.boost, gain: listen === 'both' || listen === k ? 1 : 0 } }
      sound.update([st('A', ea), st('B', eb)])
    }
  })
  return null
}

function Chart({ a, b, ea, eb, lang }: { a: Pt[]; b: Pt[]; ea: Engine; eb: Engine; lang: Lang }) {
  const W = 380, H = 150, maxR = Math.max(ea.redline.v, eb.redline.v) + 200, maxT = Math.max(ea.peakTorque.v.nm, eb.peakTorque.v.nm) * 1.15
  const line = (pts: Pt[]) => pts.filter((_, i) => i % 3 === 0).map((p) => `${30 + (p.rpm / maxR) * (W - 30)},${H - (p.nm / maxT) * (H - 8)}`).join(' ')
  return (
    <svg viewBox={`0 0 ${W} ${H + 16}`} className="w-full" style={{ direction: 'ltr' }}>
      {[0, 0.5, 1].map((k) => <g key={k}><line x1={30} x2={W} y1={H - k * (H - 8)} y2={H - k * (H - 8)} stroke="#1f2937" /><text x={26} y={H - k * (H - 8) + 3} fontSize="9" fill="#64748b" textAnchor="end">{Math.round(k * maxT)}</text></g>)}
      {[2000, 4000, 6000].map((r) => <text key={r} x={30 + (r / maxR) * (W - 30)} y={H + 12} fontSize="9" fill="#64748b" textAnchor="middle">{r}</text>)}
      <polyline points={line(a)} fill="none" stroke="#38bdf8" strokeWidth={2} />
      <polyline points={line(b)} fill="none" stroke="#f59e0b" strokeWidth={2} />
      <text x={W} y={10} fontSize="9" fill="#64748b" textAnchor="end">{lang === 'he' ? 'מומנט (נ״מ) לפי סל״ד, נמדד בדינו' : 'Torque (N·m) vs rpm, measured on the dyno'}</text>
    </svg>
  )
}

function Gauge({ label, live, e, color, lang }: { label: string; live: Live; e: Engine; color: string; lang: Lang }) {
  const g = GEO[e.id], ncyl = cylinders(e.id).length
  const fireHz = (live.rpm / 60) * (ncyl / 2)
  const pistonSpeed = (2 * g.stroke.v * live.rpm) / 60
  const pct = Math.min(1, live.rpm / (e.redline.v + 500))
  return (
    <div className="rounded-lg border border-ink-700 bg-ink-950/70 p-2" dir="ltr">
      <div className="flex items-baseline justify-between"><span className="text-[11px] font-bold" style={{ color }}>{label} · {e.code}</span><span className="font-mono text-[18px] text-white">{live.rpm.toFixed(0)}<span className="text-[10px] text-slate-400"> rpm</span></span></div>
      <div className="mt-1 h-2 overflow-hidden rounded bg-ink-800"><div className="h-full" style={{ width: `${pct * 100}%`, background: live.limiter ? '#ef4444' : color }} /></div>
      <div className="mt-1 grid grid-cols-3 gap-1 font-mono text-[11px] text-slate-300">
        <span>{live.torque.toFixed(0)} N·m</span><span>{live.kw.toFixed(0)} kW</span><span>{(live.kw * 1.341).toFixed(0)} hp</span>
        <span title={lang === 'he' ? 'הצתות בשנייה' : 'firings per second'}>{fireHz.toFixed(0)} Hz</span><span title={lang === 'he' ? 'מהירות בוכנה ממוצעת' : 'mean piston speed'}>{pistonSpeed.toFixed(1)} m/s</span>
        <span>{g.turbo ? `boost ${(live.boost * 100).toFixed(0)}%` : 'NA'}</span>
      </div>
      {live.limiter && <div className="text-[10.5px] text-red-300">{lang === 'he' ? 'מגביל סל״ד: ההצתה נחתכת' : 'Rev limiter: ignition cut'}</div>}
    </div>
  )
}

export function DynoTab({ lang }: { lang: Lang }) {
  const he = lang === 'he'
  const ids = engineIds()
  const [a, setA] = useState('k15b'), [b, setB] = useState('coyote')
  const ea = ENGINE_BY_ID[a], eb = ENGINE_BY_ID[b]
  const [throttle, setThrottle] = useState(0)
  const [slow, setSlow] = useState(1 / 60)
  const [listen, setListen] = useState<'A' | 'B' | 'both'>('both')
  const [audioOn, setAudioOn] = useState(false)
  const sound = useMemo(() => new EngineSound(), [])
  const sweep = useRef({ on: false, rpm: 1000, a: [] as Pt[], b: [] as Pt[] })
  const [, tick] = useState(0)
  useEffect(() => { const id = setInterval(() => tick((x) => x + 1), 120); return () => clearInterval(id) }, [])
  useEffect(() => { if (audioOn) sound.start([audioDef(ea), audioDef(eb)]) }, [audioOn, ea, eb, sound])
  useEffect(() => () => sound.stop(), [sound])
  useEffect(() => { RIG.A.current = newLive(); RIG.B.current = newLive() }, [a, b])
  const startSweep = () => { sweep.current = { on: true, rpm: 1000, a: [], b: [] } }
  const facts = (e: Engine) => {
    const g = GEO[e.id], n = cylinders(e.id).length
    const rows: [string, string, Sourced<unknown>][] = [
      [he ? 'קוטר × מהלך' : 'Bore × stroke', `${(g.bore.v * 1000).toFixed(1)} × ${(g.stroke.v * 1000).toFixed(1)} mm`, g.bore],
      [he ? 'סדר הצתה' : 'Firing order', g.firing.v.join('-'), g.firing],
      [he ? 'גל ארכובה' : 'Crank', g.crank.v === 'i4' ? (he ? 'שטוח, 180°' : 'flat, 180°') : (he ? 'צולב, 90°' : 'cross-plane, 90°'), g.crank],
      [he ? 'מרווח הצתות' : 'Firing interval', `${720 / n}°`, g.firing],
      [he ? 'טלטל' : 'Rod', `${(g.rod.v * 1000).toFixed(1)} mm`, g.rod],
    ]
    return rows
  }
  const src = (f: Sourced<unknown>) => { const s = f.src ? ALL_SRC.find((x) => x.id === f.src) : undefined; return s ? <a href={s.url} target="_blank" rel="noreferrer" title={s.title} className="ms-0.5 text-[9.5px] text-sky-400 hover:underline">[↗]</a> : null }
  const A = RIG.A.current, B = RIG.B.current
  return (
    <div className="grid h-full gap-3 lg:grid-cols-[1fr_420px]">
      <div className="relative min-h-[360px] overflow-hidden rounded-xl border border-ink-700">
        <Stage cam={[0.25, 0.75, 1.75]} target={[0, 0.22, 0]}>
          <EngineRig key={'A' + a} engine={ea} live={RIG.A} position={[0.45, 0.2, 0]} />
          <EngineRig key={'B' + b} engine={eb} live={RIG.B} position={[-0.45, 0.2, 0]} />
          <Controller ea={ea} eb={eb} throttle={throttle / 100} slow={slow} sweep={sweep} onSweepDone={() => tick((x) => x + 1)} sound={sound} listen={listen} />
        </Stage>
        <div className="pointer-events-none absolute inset-x-2 top-2 flex justify-between text-[12px] font-bold"><span className="rounded bg-ink-900/85 px-2 py-0.5 text-sky-300">A · {ea.name[lang]}</span><span className="rounded bg-ink-900/85 px-2 py-0.5 text-amber-300">B · {eb.name[lang]}</span></div>
        <div className="pointer-events-none absolute bottom-2 start-2 flex flex-wrap gap-2 rounded bg-ink-900/85 px-2 py-1 text-[10.5px]">
          <span className="text-orange-400">■ {he ? 'הצתה ובעירה' : 'combustion'}</span><span className="text-stone-400">■ {he ? 'פליטה' : 'exhaust'}</span><span className="text-blue-400">■ {he ? 'יניקה' : 'intake'}</span><span className="text-violet-400">■ {he ? 'דחיסה' : 'compression'}</span><span className="text-white">● {he ? 'ניצוץ' : 'spark'}</span>
        </div>
      </div>
      <aside className="overflow-y-auto rounded-xl border border-ink-700 bg-ink-900/80 p-3 text-sm">
        <div className="grid grid-cols-2 gap-2">
          <select className={sel} value={a} onChange={(e) => setA(e.target.value)}>{ids.map((i) => <option key={i} value={i}>A · {ENGINE_BY_ID[i].name[lang]}</option>)}</select>
          <select className={sel} value={b} onChange={(e) => setB(e.target.value)}>{ids.map((i) => <option key={i} value={i}>B · {ENGINE_BY_ID[i].name[lang]}</option>)}</select>
        </div>
        <label className="mt-3 block text-[12px] text-slate-300">{he ? 'מצערת (שתי המנועים)' : 'Throttle (both engines)'}: <b>{throttle}%</b>
          <input type="range" min={0} max={100} value={throttle} onChange={(e) => setThrottle(+e.target.value)} className="w-full accent-amber-400" /></label>
        <div className="mt-1 flex flex-wrap gap-1.5">
          <button className="btn" onClick={() => setThrottle(100)}>{he ? 'גז עד הסוף' : 'Floor it'}</button>
          <button className="btn" onClick={() => setThrottle(0)}>{he ? 'שחרור' : 'Lift off'}</button>
          <button className="btn" onClick={startSweep}>{he ? '📈 מדידת דינו' : '📈 Dyno sweep'}</button>
          <button className={`btn ${audioOn ? 'btn-on' : ''}`} onClick={() => { if (audioOn) { sound.stop(); setAudioOn(false) } else setAudioOn(true) }}>{audioOn ? (he ? '🔊 צליל פועל' : '🔊 Sound on') : (he ? '🔈 הפעל צליל' : '🔈 Sound')}</button>
          {audioOn && <select className={sel} value={listen} onChange={(e) => setListen(e.target.value as 'A' | 'B' | 'both')}><option value="both">{he ? 'שניהם' : 'Both'}</option><option value="A">A</option><option value="B">B</option></select>}
        </div>
        <label className="mt-2 block text-[12px] text-slate-300">{he ? 'הילוך איטי לתנועה' : 'Visual slow motion'}: <b>1/{Math.round(1 / slow)}</b>
          <input type="range" min={10} max={200} value={Math.round(1 / slow)} onChange={(e) => setSlow(1 / +e.target.value)} className="w-full accent-sky-400" /></label>
        <p className="text-[11px] text-slate-500">{he ? 'הצליל והמספרים בסל״ד האמיתי; רק התנועה בתלת-ממד מואטת כדי שהעין תראה אותה.' : 'Sound and numbers run at real rpm; only the 3D motion is slowed so the eye can follow it.'}</p>
        <div className="mt-3 grid gap-2"><Gauge label="A" live={A} e={ea} color="#38bdf8" lang={lang} /><Gauge label="B" live={B} e={eb} color="#f59e0b" lang={lang} /></div>
        <div className="mt-3"><Chart a={sweep.current.a} b={sweep.current.b} ea={ea} eb={eb} lang={lang} /></div>
        <div className="mt-3 grid grid-cols-2 gap-2 text-[11.5px]">
          {[ea, eb].map((e, k) => (
            <div key={k} className="rounded-lg border border-ink-700 p-1.5">
              <div className={`mb-1 font-bold ${k ? 'text-amber-300' : 'text-sky-300'}`}>{e.code}</div>
              {facts(e).map(([l, v, f]) => <div key={l} className="flex flex-wrap items-center gap-1 py-0.5"><span className="text-slate-400">{l}:</span><span dir="ltr" className="font-mono text-white">{v}</span>{src(f)}<ProvChip p={f.p} lang={lang} /></div>)}
            </div>
          ))}
        </div>
        <div className="mt-3 rounded-lg border border-ink-700 bg-ink-950/60 p-2 text-[12px] leading-relaxed text-slate-300">
          <b className="text-white">{he ? 'מה לחפש:' : 'What to look for:'}</b>
          <ul className="mt-1 list-disc space-y-0.5 ps-4">
            <li>{he ? 'ב-4 בטור יש הצתה כל 180° של גל הארכובה; ב-V8 כל 90°. לכן באותו סל״ד ה-V8 מצית פי שניים, וזה נשמע רציף יותר.' : 'An inline-4 fires every 180° of crank; a V8 every 90°, so at the same rpm the V8 fires twice as often and sounds smoother.'}</li>
            <li>{he ? 'בגל צולב, כל גדה של ה-V8 מקבלת הצתות במרווחים לא שווים. זה מה שנותן את ה"בעבוע" המוכר; בצליל כל גדה יוצאת בערוץ אחר.' : 'With a cross-plane crank each V8 bank fires at uneven intervals: that is the familiar burble. In the sound each bank is its own channel.'}</li>
            <li>{he ? 'במנוע טורבו לחץ הטורבו מגיע באיחור אחרי שלוחצים על הגז, והמומנט עולה רק כשהלחץ נבנה.' : 'On a turbo engine boost arrives late after you press the throttle; torque rises only as boost builds.'}</li>
          </ul>
        </div>
        <p className="mt-2 text-[11px] text-slate-500">{he ? 'הגיאומטריה (קוטר, מהלך, סדר הצתה) אמיתית ככל שמסומן; הצליל מסונתז מהסל״ד וסדר ההצתה ואינו הקלטה; האינרציה, החיכוך והשהיית הטורבו משוערים.' : 'Geometry (bore, stroke, firing order) is real where marked; the sound is synthesised from rpm and firing order, not a recording; inertia, friction and turbo lag are estimated.'}</p>
      </aside>
    </div>
  )
}
