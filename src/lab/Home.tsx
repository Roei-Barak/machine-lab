import { Plane, Car, Snowflake, Refrigerator, CableCar, TrainFront, Drill, Zap, Truck } from 'lucide-react'
import { useStore } from '../state/store'
import { PROFILES } from '../machines/registry'
import { LAB_MACHINES } from './registry'

type Lang = 'he' | 'en'
const ICONS: Record<string, typeof Car> = { plane: Plane, car: Car, snow: Snowflake, fridge: Refrigerator, cable: CableCar, train: TrainFront, drill: Drill, weld: Zap, truck: Truck }

/** Everything the lab can show: vehicles (profiles) + lab machines. */
export function allEntries(lang: Lang) {
  return [
    ...PROFILES.map((p) => ({ id: p.id, name: p.name[lang], short: p.short[lang], group: lang === 'he' ? 'רכבים' : 'Vehicles', icon: p.layout === 'longitudinal-4x4-ladder' ? 'truck' : 'car', real: p.real })),
    ...LAB_MACHINES.map((m) => ({ id: m.id, name: m.name[lang], short: m.tagline[lang], group: { air: lang === 'he' ? 'תעופה' : 'Aviation', home: lang === 'he' ? 'בית' : 'Home', transport: lang === 'he' ? 'תחבורה' : 'Transport', tools: lang === 'he' ? 'כלי עבודה' : 'Tools' }[m.category], icon: m.icon, real: true })),
  ]
}

export function MachinePicker({ current, lang }: { current: string; lang: Lang }) {
  const items = allEntries(lang)
  const groups = [...new Set(items.map((i) => i.group))]
  return (
    <select aria-label={lang === 'he' ? 'בחירת מכונה' : 'Choose machine'} value={current} onChange={(e) => { location.hash = e.target.value }}
      className="max-w-[16rem] rounded-lg border border-ink-700 bg-ink-900 px-2 py-1.5 text-xs font-medium text-white">
      {groups.map((g) => <optgroup key={g} label={g}>{items.filter((i) => i.group === g).map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}</optgroup>)}
    </select>
  )
}

const PLANNED: { icon: string; he: string; en: string }[] = [
]

export function Home() {
  const lang = useStore((s) => s.lang) as Lang
  const set = useStore((s) => s.set)
  const he = lang === 'he'
  const items = allEntries(lang)
  const built = new Set(items.map((i) => i.icon + i.name))
  const planned = PLANNED.filter((p) => !LAB_MACHINES.some((m) => m.name.he === p.he) && !built.has(p.icon + p[lang]))
  const groups = [...new Set(items.map((i) => i.group))]
  return (
    <div dir={he ? 'rtl' : 'ltr'} className="h-full overflow-y-auto bg-ink-950 text-slate-200">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-5 pb-2 pt-8">
        <div>
          <h1 className="text-[34px] font-extrabold leading-tight text-white">{he ? 'מעבדת המכונות' : 'Machine Lab'} <span className="rounded bg-accent px-2 align-middle text-[14px] text-ink-950">3D</span></h1>
          <p className="mt-1 max-w-2xl text-[15px] text-slate-400">{he ? 'מפרקים, מפעילים ושוברים מכונות אמיתיות בתלת-ממד, כדי להבין איך הן עובדות. כל מספר מסומן: מפורסם, נגזר או משוער.' : 'Take apart, run and break real machines in 3D to understand how they work. Every number is marked published, derived or estimated.'}</p>
        </div>
        <button className="btn" onClick={() => { const n = he ? 'en' : 'he'; document.documentElement.lang = n; document.documentElement.dir = n === 'he' ? 'rtl' : 'ltr'; set({ lang: n }) }}>{he ? 'EN' : 'עברית'}</button>
      </header>
      <main className="mx-auto max-w-6xl px-5 pb-12">
        <a href="#workshop" className="mt-4 block rounded-xl border border-accent/60 bg-gradient-to-l from-accent/15 to-transparent p-4 hover:border-accent">
          <div className="text-[17px] font-extrabold text-white">{he ? '🔧 מעבדת רכב: החלפת מנוע, השוואה צד לצד ומוסך' : '🔧 Car workshop: engine swap, side by side, garage'}</div>
          <div className="mt-1 text-[13px] text-slate-400">{he ? 'מכניסים V8, טורבו או מנוע קורולה לסוזוקי ורואים מה משתנה; משווים שני רכבים במרוץ; עוברים טיפול שמן צעד אחר צעד עם מומנטים מספר הרכב.' : 'Drop a V8, a turbo or a Corolla engine into a Suzuki and see what changes; race two cars; walk an oil change step by step with manual torques.'}</div>
        </a>
        {groups.map((g) => (
          <section key={g} className="mt-6">
            <h2 className="mb-2 text-[13px] font-bold uppercase tracking-wide text-accent">{g}</h2>
            <div className="grid grid-cols-[repeat(auto-fill,minmax(230px,1fr))] gap-3">
              {items.filter((i) => i.group === g).map((i) => {
                const Icon = ICONS[i.icon] ?? Car
                return (
                  <a key={i.id} href={`#${i.id}`} className="group rounded-xl border border-ink-700 bg-ink-900 p-4 transition hover:border-accent">
                    <Icon size={26} className="text-accent" aria-hidden />
                    <div className="mt-2 text-[14.5px] font-bold text-white group-hover:text-accent">{i.name}</div>
                    <div className="mt-0.5 text-[12px] text-slate-400">{i.short}</div>
                    {!i.real && <div className="mt-1.5 text-[10.5px] text-slate-500">{he ? 'ערכים לימודיים' : 'Teaching values'}</div>}
                  </a>
                )
              })}
            </div>
          </section>
        ))}
        {planned.length > 0 && (
          <section className="mt-8">
            <h2 className="mb-2 text-[13px] font-bold uppercase tracking-wide text-slate-500">{he ? 'בבנייה' : 'Coming next'}</h2>
            <div className="grid grid-cols-[repeat(auto-fill,minmax(230px,1fr))] gap-3">
              {planned.map((p) => { const Icon = ICONS[p.icon] ?? Car; return (
                <div key={p.en} className="rounded-xl border border-dashed border-ink-700 p-4 opacity-60"><Icon size={22} className="text-slate-500" /><div className="mt-2 text-[13.5px] font-semibold text-slate-300">{p[lang]}</div></div>
              ) })}
            </div>
          </section>
        )}
      </main>
    </div>
  )
}
