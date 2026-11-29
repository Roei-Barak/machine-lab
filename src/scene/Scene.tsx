import { useEffect, useRef } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { CameraControls, Environment, Lightformer, Grid } from '@react-three/drei'
import * as THREE from 'three'
import { useStore } from '../state/store'
import { Car, ENGINE_FOCUS as EF_FWD, DRIVETRAIN_FOCUS as DF_FWD } from './Car'
import { Car4x4 } from './Car4x4'
import { FOCUS_4X4 } from './layout4x4'
import { IS_4X4 } from '../sim/drivetrain'

const ENGINE_FOCUS = IS_4X4 ? FOCUS_4X4.engine : EF_FWD
const DRIVETRAIN_FOCUS = IS_4X4 ? FOCUS_4X4.drivetrain : DF_FWD
import { Effects } from './Effects'
import { explodeState, partObjects } from './Part'

function SimClock() {
  useFrame((_, dt) => {
    const d = Math.min(dt, 0.1)
    useStore.getState().tick(d)
    const target = useStore.getState().exploded ? 1 : 0
    const e = explodeState.value
    if (Math.abs(target - e) > 1e-4) explodeState.value = e + (target - e) * Math.min(1, d * 3.5)
    else explodeState.value = target
  })
  return null
}

/** The car rig group: the topmost ancestor below the scene. */
function findCarRoot(o: THREE.Object3D) {
  let n = o
  while (n.parent && n.parent.type !== 'Scene') n = n.parent
  return n
}

const VEHICLE_CAM = { pos: new THREE.Vector3(4.4, 2.3, 4.9), target: new THREE.Vector3(0, 0.55, 0) }
const ENGINE_CAM = { pos: ENGINE_FOCUS.clone().add(IS_4X4 ? new THREE.Vector3(0.9, 0.55, 1.0) : new THREE.Vector3(0.95, 0.42, 0.85)), target: ENGINE_FOCUS.clone() }
const DRIVETRAIN_CAM = { pos: DRIVETRAIN_FOCUS.clone().add(IS_4X4 ? new THREE.Vector3(1.2, 1.5, -2.2) : new THREE.Vector3(0.75, 0.95, -0.55)), target: DRIVETRAIN_FOCUS.clone() }

/** Car-frame point → world, using the simulated pose. */
function carToWorld(v: THREE.Vector3) {
  const d = useStore.getState().drive
  return v.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), d.yaw).add(new THREE.Vector3(d.x, 0, d.z))
}

function CameraRig() {
  const ref = useRef<CameraControls>(null)
  const req = useStore((s) => s.cameraRequest)
  const aspect = useThree((s) => s.size.width / Math.max(1, s.size.height))
  useEffect(() => {
    const c = ref.current
    if (!c) return
    const st = useStore.getState()
    if (req.kind === 'point' && req.point) {
      // car-frame point → world; look from the side, low, so the ground under the car is in view
      const pt = carToWorld(new THREE.Vector3(req.point[0], req.point[1] * 0.5, req.point[2]))
      const side = req.point[2] >= 0 ? 1 : -1
      const off = new THREE.Vector3(1.7, 0.6, side * 1.25).applyAxisAngle(new THREE.Vector3(0, 1, 0), st.drive.yaw)
      c.setLookAt(pt.x + off.x, pt.y + off.y, pt.z + off.z, pt.x, pt.y, pt.z, st.mode !== 'drive')
      rel.current = null
      return
    }
    if (req.kind === 'focus' && st.selectedId) {
      const obj = partObjects.get(st.selectedId)
      if (obj) {
        const box = new THREE.Box3().setFromObject(obj)
        if (!box.isEmpty()) {
          // frame from an oblique, car-relative direction (front-right-above), distance from the part's size
          const size = box.getSize(new THREE.Vector3()).length()
          const center = box.getCenter(new THREE.Vector3())
          const dist = req.tight ? Math.max(0.3, size * 1.7) : Math.max(1.1, size * 2.2) * (aspect < 1.2 ? 1.5 : 1)
          const dir = new THREE.Vector3(0.55, 0.65, center.z < -0.2 ? -0.52 : 0.48).normalize().applyAxisAngle(new THREE.Vector3(0, 1, 0), st.drive.yaw)
          const pos = center.clone().add(dir.multiplyScalar(dist))
          // in drive mode the car moves during a smooth transition → jump instead
          c.setLookAt(pos.x, pos.y, pos.z, center.x, center.y, center.z, st.mode !== 'drive')
          return
        }
      }
    }
    const v = st.viewLevel === 'engine' ? ENGINE_CAM : st.viewLevel === 'drivetrain' ? DRIVETRAIN_CAM : VEHICLE_CAM
    // portrait screens need more distance to fit the car horizontally
    const k = aspect < 1.2 ? Math.min(2.2, 1.35 / aspect) : 1
    const p = carToWorld(v.pos.clone().sub(v.target).multiplyScalar(k).add(v.target))
    const t = carToWorld(v.target)
    c.setLookAt(p.x, p.y, p.z, t.x, t.y, t.z, req.n > 0 && st.mode !== 'drive')
    rel.current = null
  }, [req, aspect < 1.2])

  // chase: keep the camera's offset relative to the tracked point (focused part or car), including the car's yaw.
  // The tracked point is stored in the car frame and mapped with the *current* simulated pose → no lag.
  const rel = useRef<{ key: string; cam: THREE.Vector3; tgt: THREE.Vector3 } | null>(null)
  const userMoved = useRef(false)
  useEffect(() => {
    const c = ref.current
    if (!c) return
    const on = () => { userMoved.current = true }
    c.addEventListener('control', on)
    c.addEventListener('transitionstart', on)
    return () => { c.removeEventListener('control', on); c.removeEventListener('transitionstart', on) }
  }, [])
  const local = useRef<{ key: string; v: THREE.Vector3 } | null>(null)
  const tmpP = useRef(new THREE.Vector3())
  const tmpT = useRef(new THREE.Vector3())
  const Y = useRef(new THREE.Vector3(0, 1, 0))
  useFrame(() => {
    const c = ref.current
    const st = useStore.getState()
    const focusId = st.cameraRequest.kind === 'focus' ? st.selectedId : null
    const key = `${focusId ?? 'car'}:${st.cameraRequest.n}`
    if (!local.current || local.current.key !== key) {
      const v = new THREE.Vector3(0, 0.5, 0)
      const obj = focusId ? partObjects.get(focusId) : undefined
      if (obj) {
        const box = new THREE.Box3().setFromObject(obj)
        const carObj = obj.parent && findCarRoot(obj)
        if (!box.isEmpty() && carObj) carObj.worldToLocal(box.getCenter(v))
      }
      local.current = { key, v }
    }
    const p = local.current.v.clone().applyAxisAngle(Y.current, st.drive.yaw).add(new THREE.Vector3(st.drive.x, 0, st.drive.z))
    if (!c) return
    const yaw = st.drive.yaw
    const toLocal = (w: THREE.Vector3) => w.sub(p).applyAxisAngle(Y.current, -yaw)
    const toWorld = (l: THREE.Vector3) => l.clone().applyAxisAngle(Y.current, yaw).add(p)
    // while the user drags or a camera transition runs, learn the offset; otherwise hold it relative to the car
    if (!st.followCar || st.mode !== 'drive' || userMoved.current || !rel.current || rel.current.key !== key) {
      userMoved.current = false
      c.getPosition(tmpP.current, false); c.getTarget(tmpT.current, false)
      rel.current = { key, cam: toLocal(tmpP.current.clone()), tgt: toLocal(tmpT.current.clone()) }
      return
    }
    const np = toWorld(rel.current.cam), nt = toWorld(rel.current.tgt)
    c.setLookAt(np.x, np.y, np.z, nt.x, nt.y, nt.z, false)
    c.update(0) // apply now, otherwise the camera renders one frame behind the car
  })
  return <CameraControls ref={ref} makeDefault minDistance={0.04} maxDistance={16} dollySpeed={0.6} smoothTime={0.3} />
}

function Markers() {
  const N = 13, SP = 6
  const ref = useRef<THREE.InstancedMesh>(null)
  const dummy = new THREE.Object3D()
  const mat = new THREE.MeshStandardMaterial({ color: '#f97316', emissive: '#7c2d12', roughness: 0.6 })
  useFrame(() => {
    const d = useStore.getState().drive
    const m = ref.current
    if (!m) return
    const cx = Math.round(d.x / SP) * SP, cz = Math.round(d.z / SP) * SP
    let i = 0
    for (let a = 0; a < N; a++) for (let b = 0; b < N; b++) {
      const x = cx + (a - (N - 1) / 2) * SP, z = cz + (b - (N - 1) / 2) * SP
      // keep markers off the car's immediate footprint
      const far = Math.hypot(x - d.x, z - d.z) > 3
      dummy.position.set(x, 0.12, z); dummy.scale.setScalar(far ? 1 : 0); dummy.updateMatrix()
      m.setMatrixAt(i++, dummy.matrix)
    }
    m.instanceMatrix.needsUpdate = true
  })
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, N * N]} material={mat} raycast={() => {}} frustumCulled={false} castShadow>
      <coneGeometry args={[0.1, 0.25, 12]} />
    </instancedMesh>
  )
}

function FollowLight() {
  const light = useRef<THREE.DirectionalLight>(null)
  const plane = useRef<THREE.Mesh>(null)
  useFrame(() => {
    const d = useStore.getState().drive
    if (light.current) { light.current.position.set(d.x + 4, 7, d.z + 3); light.current.target.position.set(d.x, 0, d.z); light.current.target.updateMatrixWorld() }
    if (plane.current) plane.current.position.set(d.x, -0.001, d.z)
  })
  return (
    <>
      <directionalLight ref={light} position={[4, 7, 3]} intensity={1.6} castShadow shadow-mapSize={[2048, 2048]} shadow-camera-left={-4} shadow-camera-right={4} shadow-camera-top={4} shadow-camera-bottom={-4} shadow-bias={-0.0004} />
      <mesh ref={plane} rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.001, 0]} receiveShadow raycast={() => {}}>
        <planeGeometry args={[40, 40]} />
        <shadowMaterial transparent opacity={0.45} />
      </mesh>
    </>
  )
}

function Studio() {
  const drive = useStore((s) => s.mode === 'drive')
  return (
    <>
      <color attach="background" args={['#0a0e15']} />
      <fog attach="fog" args={['#0a0e15', 18, 45]} />
      <ambientLight intensity={0.25} />
      <FollowLight />
      <directionalLight position={[-5, 3, -4]} intensity={0.5} color="#9ec5ff" />
      <Environment resolution={256} frames={1}>
        <Lightformer form="rect" intensity={3} position={[0, 5, 0]} rotation-x={Math.PI / 2} scale={[10, 4, 1]} />
        <Lightformer form="rect" intensity={1.5} position={[-6, 1.5, 0]} rotation-y={Math.PI / 2} scale={[8, 2, 1]} color="#bcd4ff" />
        <Lightformer form="rect" intensity={1.5} position={[6, 1.5, 0]} rotation-y={-Math.PI / 2} scale={[8, 2, 1]} />
        <Lightformer form="ring" intensity={2} position={[0, 2, 6]} scale={3} />
      </Environment>
      {drive && <Markers />}
      <Grid position={[0, 0, 0]} followCamera args={[40, 40]} cellSize={0.25} cellThickness={0.6} cellColor="#1c2533" sectionSize={1} sectionThickness={1} sectionColor="#2a3a52" fadeDistance={22} fadeStrength={1.5} infiniteGrid />
    </>
  )
}

export function Scene() {
  const down = useRef<{ x: number; y: number } | null>(null)
  return (
    <div className="absolute inset-0" onPointerDown={(e) => (down.current = { x: e.clientX, y: e.clientY })}>
      <Canvas
        shadows
        dpr={[1, 2]}
        camera={{ fov: 38, near: 0.005, far: 120, position: [4.4, 2.3, 4.9] }}
        gl={{ antialias: true, powerPreference: 'high-performance' }}
        onPointerMissed={(e) => {
          const d = down.current
          if (d && Math.hypot(e.clientX - d.x, e.clientY - d.y) > 5) return
          useStore.getState().select(null)
        }}
      >
        <SimClock />
        <Studio />
        {IS_4X4 ? <Car4x4 /> : <Car />}
        <Effects />
        <CameraRig />
      </Canvas>
    </div>
  )
}
