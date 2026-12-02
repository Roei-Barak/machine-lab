/**
 * Synthesised engine sound. Each cylinder emits an exhaust pulse when its exhaust valve opens
 * (cycle phase 180°), at the real rpm and in the real firing order. V8 banks feed separate pipes
 * (left/right channel) with slightly different resonance, so the uneven per-bank spacing of a
 * cross-plane crank is audible. Pulse shape and pipe resonance are illustrative, not recorded.
 */
const WORKLET = `
class EngineProc extends AudioWorkletProcessor {
  constructor() {
    super()
    this.eng = [] // {rpm, load, boost, cyl:[{fireAt, bank}], theta, voices:[], lp:[0,0], bp:[{y1:0,y2:0},{y1:0,y2:0}], gain}
    this.port.onmessage = (m) => {
      const d = m.data
      if (d.type === 'setup') this.eng = d.engines.map((e) => ({ ...e, theta: 0, voices: [], lp: [0, 0], z: [[0, 0], [0, 0]], rpm: 800, load: 0, boost: 0, gain: 0 }))
      if (d.type === 'state') d.engines.forEach((s, i) => { const e = this.eng[i]; if (e) { e.rpm = s.rpm; e.load = s.load; e.boost = s.boost; e.gain = s.gain } })
    }
  }
  process(_in, outputs) {
    const out = outputs[0], L = out[0], R = out[1] || out[0], n = L.length, sr = sampleRate
    for (let i = 0; i < n; i++) { L[i] = 0; R[i] = 0 }
    for (const e of this.eng) {
      if (!e.gain) continue
      const dTheta = (e.rpm * 6) / sr
      for (let i = 0; i < n; i++) {
        const prev = e.theta
        e.theta = (e.theta + dTheta) % 720
        for (const c of e.cyl) {
          const open = (c.fireAt + 180) % 720
          const crossed = prev <= e.theta ? prev < open && e.theta >= open : prev < open || e.theta >= open
          if (crossed) e.voices.push({ t: 0, bank: c.bank, a: (0.35 + 0.65 * e.load) * (0.92 + 0.16 * Math.random()), f: e.pipeHz[c.bank === -1 ? 0 : 1] * (0.97 + 0.06 * Math.random()) })
        }
        let sl = 0, sr2 = 0
        for (let v = e.voices.length - 1; v >= 0; v--) {
          const vo = e.voices[v], t = vo.t / sr
          const s = vo.a * Math.exp(-t / e.decay) * (Math.sin(2 * Math.PI * vo.f * t) + 0.6 * (Math.random() * 2 - 1) * Math.exp(-t / 0.0015))
          if (vo.bank === -1) sl += s; else if (vo.bank === 1) sr2 += s; else { sl += s; sr2 += s }
          vo.t++
          if (t > e.decay * 6) e.voices.splice(v, 1)
        }
        // one-pole low-pass per pipe (muffler)
        const k = e.lpK
        e.lp[0] += k * (sl - e.lp[0]); e.lp[1] += k * (sr2 - e.lp[1])
        let l = e.lp[0], r = e.lp[1]
        if (e.turbo) { const w = Math.sin(e.theta * 0.9 * (1 + e.boost * 40)) * 0.015 * e.boost; l += w; r += w }
        L[i] += l * e.gain * e.panL; R[i] += r * e.gain * e.panR
      }
    }
    for (let i = 0; i < n; i++) { L[i] = Math.tanh(L[i]); R[i] = Math.tanh(R[i]) }
    return true
  }
}
registerProcessor('engine-proc', EngineProc)
`

export interface AudioEngineDef { cyl: { fireAt: number; bank: number }[]; pipeHz: [number, number]; decay: number; lpK: number; turbo: boolean; panL: number; panR: number }

export class EngineSound {
  ctx: AudioContext | null = null
  node: AudioWorkletNode | null = null
  async start(defs: AudioEngineDef[]) {
    if (!this.ctx) {
      this.ctx = new AudioContext()
      const url = URL.createObjectURL(new Blob([WORKLET], { type: 'application/javascript' }))
      await this.ctx.audioWorklet.addModule(url)
      this.node = new AudioWorkletNode(this.ctx, 'engine-proc', { outputChannelCount: [2] })
      const master = this.ctx.createGain(); master.gain.value = 0.35
      this.node.connect(master).connect(this.ctx.destination)
    }
    await this.ctx.resume()
    this.node!.port.postMessage({ type: 'setup', engines: defs })
  }
  update(states: { rpm: number; load: number; boost: number; gain: number }[]) { this.node?.port.postMessage({ type: 'state', engines: states }) }
  stop() { this.ctx?.suspend() }
}
