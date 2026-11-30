import * as THREE from 'three'
import { IS_4X4 } from '../sim/drivetrain'
import { PROFILE } from '../machines/registry'
import { Brush, Evaluator, SUBTRACTION } from 'three-bvh-csg'
import { VALVE_TIMING } from '../sim/engine'

/* ---------------- materials (cloned per Part) ---------------- */
export const M = {
  steel: () => new THREE.MeshStandardMaterial({ color: '#b8bec6', metalness: 0.9, roughness: 0.28, emissive: '#000' }),
  darkSteel: () => new THREE.MeshStandardMaterial({ color: '#5b6470', metalness: 0.85, roughness: 0.35, emissive: '#000' }),
  alu: () => new THREE.MeshStandardMaterial({ color: '#c9ced6', metalness: 0.75, roughness: 0.42, emissive: '#000' }),
  castAlu: () => new THREE.MeshStandardMaterial({ color: '#9aa3ad', metalness: 0.6, roughness: 0.6, emissive: '#000' }),
  iron: () => new THREE.MeshStandardMaterial({ color: '#4b5058', metalness: 0.7, roughness: 0.55, emissive: '#000' }),
  black: () => new THREE.MeshStandardMaterial({ color: '#1d2127', metalness: 0.3, roughness: 0.6, emissive: '#000' }),
  rubber: () => new THREE.MeshStandardMaterial({ color: '#16181b', metalness: 0, roughness: 0.9, emissive: '#000' }),
  copper: () => new THREE.MeshStandardMaterial({ color: '#b87333', metalness: 0.9, roughness: 0.35, emissive: '#000' }),
  red: () => new THREE.MeshStandardMaterial({ color: '#b91c1c', metalness: 0.4, roughness: 0.4, emissive: '#000' }),
  blue: () => new THREE.MeshStandardMaterial({ color: '#1e40af', metalness: 0.3, roughness: 0.5, emissive: '#000' }),
  ceramic: () => new THREE.MeshStandardMaterial({ color: '#efeae0', metalness: 0, roughness: 0.4, emissive: '#000' }),
  hotPipe: () => new THREE.MeshStandardMaterial({ color: '#6b4a3a', metalness: 0.8, roughness: 0.45, emissive: '#000' }),
  paint: () => new THREE.MeshPhysicalMaterial({ color: '#27466e', metalness: 0.55, roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.08, emissive: '#000' }),
  glass: () => new THREE.MeshPhysicalMaterial({ color: '#9fc3e6', metalness: 0.1, roughness: 0.05, transparent: true, opacity: 0.32, emissive: '#000', side: THREE.DoubleSide }),
  block: () => new THREE.MeshStandardMaterial({ color: '#8c96a3', metalness: 0.55, roughness: 0.55, transparent: true, opacity: 1, emissive: '#000', side: THREE.DoubleSide }),
  interior: () => new THREE.MeshStandardMaterial({ color: '#2b2f36', metalness: 0.1, roughness: 0.85, emissive: '#000' }),
}

/* ---------------- cam lobe ---------------- */
/**
 * Radial cam profile consistent with the valve-lift law:
 * r(φ) = base + lift(u), where u maps the lobe's angular window
 * (cycle duration / 2, because the cam turns at half speed).
 * Nose points to −Y; axis is X.
 */
export function camLobeGeometry(base = 0.015, width = 0.016) {
  const durationCam = (VALVE_TIMING.intakeClose - VALVE_TIMING.intakeOpen) / 2 // cam degrees
  const half = (durationCam / 2) * (Math.PI / 180)
  const shape = new THREE.Shape()
  const N = 96
  for (let i = 0; i <= N; i++) {
    const phi = (i / N) * Math.PI * 2 - Math.PI // −π..π, 0 = nose
    let lift = 0
    if (Math.abs(phi) < half) {
      const u = (phi + half) / (2 * half)
      lift = VALVE_TIMING.maxLift * Math.sin(Math.PI * u) ** 2
    }
    const r = base + lift
    // nose (phi=0) at −v
    const u2 = r * Math.sin(phi)
    const v2 = -r * Math.cos(phi)
    if (i === 0) shape.moveTo(u2, v2)
    else shape.lineTo(u2, v2)
  }
  const g = new THREE.ExtrudeGeometry(shape, { depth: width, bevelEnabled: false, curveSegments: 4 })
  g.translate(0, 0, -width / 2)
  g.rotateY(Math.PI / 2) // extrusion axis → X
  return g
}

/* ---------------- toothed sprocket ---------------- */
export function sprocketGeometry(radius: number, teeth: number, width: number) {
  const shape = new THREE.Shape()
  const tooth = radius * 0.12
  const steps = teeth * 4
  for (let i = 0; i <= steps; i++) {
    const a = (i / steps) * Math.PI * 2
    const r = i % 4 === 1 || i % 4 === 2 ? radius + tooth : radius
    const x = r * Math.cos(a), y = r * Math.sin(a)
    if (i === 0) shape.moveTo(x, y)
    else shape.lineTo(x, y)
  }
  const hole = new THREE.Path()
  hole.absarc(0, 0, radius * 0.35, 0, Math.PI * 2, true)
  shape.holes.push(hole)
  const g = new THREE.ExtrudeGeometry(shape, { depth: width, bevelEnabled: false })
  g.translate(0, 0, -width / 2)
  g.rotateY(Math.PI / 2)
  return g
}

/* ---------------- tyre (lathe) ---------------- */
export function tyreGeometry(R = 0.32, w = 0.215, rimR = 0.215) {
  const pts: THREE.Vector2[] = []
  const hw = w / 2
  const sidewall = R - rimR
  const prof: [number, number][] = [
    [rimR, -hw * 0.9], [rimR + sidewall * 0.35, -hw], [R - 0.03, -hw * 0.98], [R - 0.008, -hw * 0.85],
    [R, -hw * 0.6], [R, hw * 0.6], [R - 0.008, hw * 0.85], [R - 0.03, hw * 0.98], [rimR + sidewall * 0.35, hw], [rimR, hw * 0.9],
  ]
  prof.forEach(([r, y]) => pts.push(new THREE.Vector2(r, y)))
  const g = new THREE.LatheGeometry(pts, 64)
  g.rotateX(Math.PI / 2) // axis Y → Z
  return g
}

/* ---------------- coil spring ---------------- */
export function coilGeometry(radius: number, height: number, turns: number, wire: number) {
  const pts: THREE.Vector3[] = []
  const N = turns * 24
  for (let i = 0; i <= N; i++) {
    const tt = i / N, a = tt * turns * Math.PI * 2
    pts.push(new THREE.Vector3(radius * Math.cos(a), tt * height, radius * Math.sin(a)))
  }
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), N, wire, 6, false)
}

/* ---------------- car body (procedural placeholder) ---------------- */
const BODY = PROFILE.body
const STATIC_R = PROFILE.chassis.wheelRadius.v / 0.97
const WB = PROFILE.chassis.wheelbase.v
const LEN = BODY?.length.v ?? 4.45
const FOH = BODY?.frontOverhang.v ?? 0.94
/** Car frame: x forward, front axle fixed at x = 1.3 so the engine bay layout keeps its anchor. */
export const CAR = {
  length: LEN, width: BODY?.width.v ?? 1.8, height: BODY?.height.v ?? 1.46,
  wheelbase: WB, frontAxleX: 1.3, rearAxleX: 1.3 - WB,
  frontX: 1.3 + FOH, rearX: 1.3 + FOH - LEN,
  wheelR: BODY ? STATIC_R : 0.32, tyreW: BODY ? Number(/^(\d+)\//.exec(PROFILE.chassis.tyre.v)?.[1] ?? 215) / 1000 : 0.215,
  rimR: BODY ? (Number(/R(\d+)/.exec(PROFILE.chassis.tyre.v)?.[1] ?? 16) * 0.0254) / 2 + 0.012 : 0.215,
  trackHalf: BODY ? PROFILE.chassis.track.v / 2 : 0.78, rideY: BODY ? STATIC_R : 0.32,
  style: BODY?.style ?? 'sedan', paint: BODY?.paint ?? '#27466e',
}
/** Shift for parts laid out against the original 4.45 m teaching body (front bumper 2.24, rear −2.22). */
export const FX = Math.max(CAR.frontX - 2.24, -0.12) // front stack can't move into the engine
export const RX = CAR.rearX + 2.22
/** Sill (body bottom) and cowl (base of the windscreen). */
export const SILL_Y = BODY ? Math.max(CAR.rideY + 0.02, (BODY.groundClearance.v ?? 0.12) + 0.15) : 0.34
const H = CAR.height
const shapeK = CAR.style === 'suv' ? { bump: 0.45, hood0: 0.53, cowl: 0.63, belt: 0.64, rake: 0.72, hatch: 0.22, cowlBack: 0.6 }
  : { bump: 0.43, hood0: 0.52, cowl: 0.64, belt: 0.65, rake: 0.92, hatch: 0.4, cowlBack: 0.62 }
export const COWL_X = CAR.frontAxleX - shapeK.cowlBack
export const COWL_Y = shapeK.cowl * H
export const HOOD_Y = (x: number) => { // hood height above a car-frame x (front bay)
  const x0 = CAR.frontX - 0.2, y0 = shapeK.hood0 * H + 0.02
  const t = THREE.MathUtils.clamp((x0 - x) / (x0 - COWL_X), 0, 1)
  return y0 + (COWL_Y - y0) * Math.sqrt(t)
}

function lowerProfile(): THREE.Shape {
  const s = new THREE.Shape()
  if (!BODY) {
    s.moveTo(-2.18, 0.34)
    s.lineTo(2.12, 0.34)
    s.quadraticCurveTo(2.24, 0.36, 2.24, 0.5)
    s.quadraticCurveTo(2.25, 0.7, 2.06, 0.8)
    s.quadraticCurveTo(1.5, 0.9, 0.78, 0.97)
    s.lineTo(-1.82, 1.0)
    s.quadraticCurveTo(-2.1, 1.0, -2.2, 0.92)
    s.quadraticCurveTo(-2.26, 0.6, -2.18, 0.34)
    return s
  }
  const xf = CAR.frontX, xr = CAR.rearX, yb = SILL_Y, k = shapeK
  const yB = k.bump * H, yH = k.hood0 * H, yBelt = k.belt * H
  s.moveTo(xr + 0.08, yb)
  s.lineTo(xf - 0.16, yb)
  s.quadraticCurveTo(xf - 0.02, yb + 0.01, xf, yb + 0.14)
  s.quadraticCurveTo(xf + 0.015, yB - 0.04, xf - 0.02, yB)
  s.quadraticCurveTo(xf - 0.05, yH, xf - 0.22, yH + 0.02)
  s.quadraticCurveTo((xf + COWL_X) / 2, COWL_Y - 0.03, COWL_X, COWL_Y)
  s.lineTo(xr + 0.22, yBelt)
  s.quadraticCurveTo(xr + 0.03, yBelt, xr + 0.01, yBelt - 0.12)
  s.quadraticCurveTo(xr - 0.03, (yb + yBelt) / 2, xr + 0.08, yb)
  return s
}

function greenhouseProfile(): THREE.Shape {
  const s = new THREE.Shape()
  if (!BODY) {
    s.moveTo(0.8, 0.965)
    s.quadraticCurveTo(0.35, 1.28, 0.05, 1.41)
    s.quadraticCurveTo(-0.5, 1.46, -1.05, 1.41)
    s.quadraticCurveTo(-1.5, 1.28, -1.86, 0.995)
    s.lineTo(0.8, 0.965)
    return s
  }
  const k = shapeK, xr = CAR.rearX, top = H - 0.015, yBelt = k.belt * H
  const xW = COWL_X - k.rake // top of windscreen
  const xH = xr + 0.12 + k.hatch // top of tailgate
  s.moveTo(COWL_X + 0.02, COWL_Y - 0.01)
  s.quadraticCurveTo(COWL_X - k.rake * 0.55, COWL_Y + (top - COWL_Y) * 0.75, xW, top - 0.01)
  s.quadraticCurveTo((xW + xH) / 2, top + 0.015, xH, top - 0.02)
  s.quadraticCurveTo(xr + 0.12 + k.hatch * 0.15, top - 0.08, xr + 0.12, yBelt + 0.01)
  s.lineTo(COWL_X + 0.02, COWL_Y - 0.01)
  return s
}

export function bodyGeometry(): THREE.BufferGeometry {
  const bevel = 0.07
  const depth = CAR.width - 2 * bevel
  const g = new THREE.ExtrudeGeometry(lowerProfile(), {
    depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: 0.05, bevelSegments: 4, curveSegments: 24,
  })
  g.translate(0, 0, -depth / 2)
  // carve wheel wells with CSG
  const ev = new Evaluator()
  ev.attributes = ['position', 'normal']
  const mat = new THREE.MeshStandardMaterial()
  g.deleteAttribute('uv')
  let result = new Brush(g, mat)
  for (const x of [CAR.frontAxleX, CAR.rearAxleX]) {
    for (const side of [-1, 1]) {
      const cyl = new THREE.CylinderGeometry(CAR.wheelR + 0.075, CAR.wheelR + 0.075, 0.42, 40)
      cyl.deleteAttribute('uv')
      cyl.rotateX(Math.PI / 2)
      const b = new Brush(cyl, mat)
      b.position.set(x, CAR.rideY, side * (CAR.width / 2 - 0.12))
      b.updateMatrixWorld()
      result = ev.evaluate(result, b, SUBTRACTION)
    }
  }
  const out = result.geometry
  out.computeVertexNormals()
  return out
}

export function greenhouseGeometry(): THREE.BufferGeometry {
  const w = CAR.width - 0.38
  const g = new THREE.ExtrudeGeometry(greenhouseProfile(), {
    depth: w, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.04, bevelSegments: 3, curveSegments: 20,
  })
  g.translate(0, 0, -w / 2)
  return g
}

/** Engine placement in the car frame. Transverse FWD: crank along Z. 4x4: longitudinal, timing end forward. */
export const ENGINE_POS: [number, number, number] = IS_4X4 ? [0.95, 0.8, 0] : [1.5, 0.4, 0]
export const ENGINE_ROT: [number, number, number] = IS_4X4 ? [0, Math.PI, 0] : [0, Math.PI / 2, 0]
/** Engine-local point → car frame. */
export const engineToCar = (x: number, y: number, z: number): [number, number, number] => IS_4X4
  ? [ENGINE_POS[0] - x, ENGINE_POS[1] + y, ENGINE_POS[2] - z]
  : [ENGINE_POS[0] + z, ENGINE_POS[1] + y, ENGINE_POS[2] - x]

/* ---------------- misc ---------------- */
export function tube(points: [number, number, number][], radius: number, segments = 48) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)))
  return new THREE.TubeGeometry(curve, segments, radius, 12, false)
}
