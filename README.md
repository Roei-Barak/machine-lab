# Machine Lab 3D · מעבדת המכונות

Interactive 3D pages for learning how real machines work: explode/assemble, colour-coded flows, step-by-step cycles, "what if" scenarios, a basic/engineering toggle, a spec sheet where every number is marked published / derived / estimated with its source, and a quiz.

**Now:** Suzuki Swift 1.2 (manual), Suzuki Vitara 1.4 BoosterJet (turbo), Suzuki Jimny 1.5 (part-time 4×4), and a jet airliner (Boeing 737 MAX 8 vs Airbus A320neo with the CFM LEAP turbofan).
**Next:** F-16, inverter split A/C, household fridge, detachable gondola, 25 kV electric train, brushless drill/driver, inverter welder.

Stack: Vite · React 19 · React Three Fiber/drei · TypeScript · zustand · Tailwind · Vitest.

```bash
npm ci
npm run dev     # local
npm test        # data & physics checks
npm run build   # static site in dist/
```

Geometry is schematic. Manufacturer data is cited per value in each profile under `src/machines` and `src/lab/machines`.
