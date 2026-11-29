/** Geometry constants of the 4x4 layout (shared by the scene and the flow streams). */
import * as THREE from 'three'
import { ENGINE_POS } from './geom'
import { GEAR_RATIOS, FORWARD_GEARS, type TransferMode } from '../sim/drivetrain'

type V3 = [number, number, number]

export const J = {
  frontAxleX: 1.05, rearAxleX: -1.2, axleY: 0.35, trackHalf: 0.7, wheelR: 0.35,
  frameY: 0.56, frameZ: 0.43,
  crankY: ENGINE_POS[1], clutchX: 0.69,
  gbFront: 0.66, gbRear: 0.28, counterDy: -0.075,
  tcFront: 0.25, tcRear: 0.03, tcY: 0.72, frontOutZ: -0.11, frontOutY: 0.56,
  rearDiffZ: 0, frontDiffZ: -0.11,
}
export const FOCUS_4X4 = { engine: new THREE.Vector3(0.95, 0.85, 0), drivetrain: new THREE.Vector3(0.2, 0.6, -0.05) }

export const A_C = -J.counterDy // input ↔ countershaft centre distance
export const HEAD = 1.7 // constant-mesh head-set ratio (input → countershaft), schematic
export const fwdPairs = FORWARD_GEARS.map((g) => ({ g, ratio: GEAR_RATIOS[g] })).filter((p) => Math.abs(p.ratio - 1) > 1e-6)
export const DIRECT = FORWARD_GEARS.find((g) => Math.abs(GEAR_RATIOS[g] - 1) < 1e-6)

export const REAR_PROP: [V3, V3] = [[J.tcRear - 0.02, J.tcY - 0.1, 0], [J.rearAxleX + 0.14, J.axleY, J.rearDiffZ]]
export const FRONT_PROP: [V3, V3] = [[J.tcRear + 0.05, J.frontOutY, J.frontOutZ], [J.frontAxleX - 0.14, J.axleY, J.frontDiffZ]]

export const EXHAUST_TAIL_4X4: V3[] = [[0.95, 0.72, -0.215], [0.85, 0.55, -0.28], [0.3, 0.5, -0.3], [-0.9, 0.5, -0.36], [-1.55, 0.5, -0.4], [-2.0, 0.55, -0.42]]

/** Power path through the 4x4 driveline for gear + transfer mode (car frame), for the power-flow stream. */
export function powerPath4x4(gear: number, transfer: TransferMode): V3[][] {
  const y = J.crankY
  const start: V3[] = [[ENGINE_POS[0], y, 0], [J.clutchX, y, 0], [J.gbFront - 0.02, y, 0]]
  if (gear === 0) return [start]
  const p = fwdPairs.findIndex((q) => q.g === gear)
  const xg = p >= 0 ? J.gbFront - 0.1 - p * 0.07 : J.gbFront - 0.075
  const gb: V3[] = p >= 0 || gear === -1
    ? [[J.gbFront - 0.04, y + J.counterDy, 0], [xg, y + J.counterDy, 0], [xg, y, 0]]
    : [[xg, y, 0]]
  const tc: V3[] = transfer === '4L'
    ? [[J.tcFront - 0.04, y, 0], [J.tcFront - 0.04, J.tcY - 0.1, 0]]
    : [[J.tcFront - 0.04, y, 0], [J.tcFront - 0.05, J.tcY - 0.1, 0]]
  const shared: V3[] = [...start, ...gb, [J.gbRear, y, 0], ...tc, [J.tcRear + 0.05, J.tcY - 0.1, 0]]
  const rear: V3[] = [...shared, REAR_PROP[0], REAR_PROP[1], [J.rearAxleX, J.axleY, 0]]
  const paths: V3[][] = [
    [...rear, [J.rearAxleX, J.axleY, -J.trackHalf]],
    [...rear, [J.rearAxleX, J.axleY, J.trackHalf]],
  ]
  if (transfer !== '2H') {
    const front: V3[] = [...shared, [J.tcRear + 0.05, J.frontOutY, J.frontOutZ], FRONT_PROP[1], [J.frontAxleX, J.axleY, J.frontDiffZ]]
    paths.push([...front, [J.frontAxleX, J.axleY, -J.trackHalf]], [...front, [J.frontAxleX, J.axleY, J.trackHalf]])
  }
  return paths
}
