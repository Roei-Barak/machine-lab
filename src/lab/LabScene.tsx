import { Suspense, useEffect, useRef } from 'react'
import { Canvas, useThree } from '@react-three/fiber'
import { CameraControls, Environment, Lightformer, Grid } from '@react-three/drei'
import type CameraControlsImpl from 'camera-controls'
import { MachineCtx } from './context'
import { CycleClock } from './kit'
import { useLab } from './store'
import type { MachineDef } from './types'

function Rig({ def }: { def: MachineDef }) {
  const cc = useRef<CameraControlsImpl>(null)
  const { camera } = useThree()
  useEffect(() => {
    const [x, y, z] = def.camera.pos, [a, b, c] = def.camera.target
    camera.position.set(x, y, z)
    cc.current?.setLookAt(x, y, z, a, b, c, false)
  }, [def, camera])
  useEffect(() => {
    const h = () => { const [x, y, z] = def.camera.pos, [a, b, c] = def.camera.target; cc.current?.setLookAt(x, y, z, a, b, c, true) }
    window.addEventListener('lab:reset-camera', h)
    return () => window.removeEventListener('lab:reset-camera', h)
  }, [def])
  return <CameraControls ref={cc} makeDefault dollySpeed={0.6} />
}

export function LabScene({ def }: { def: MachineDef }) {
  const S = def.Scene
  return (
    <Canvas shadows dpr={[1, 2]} camera={{ fov: 40, near: 0.05, far: 500 }} onPointerMissed={() => useLab.getState().set({ selected: null })}>
      <color attach="background" args={['#0b1018']} />
      <ambientLight intensity={0.35} />
      <directionalLight position={[6, 10, 6]} intensity={1.6} castShadow />
      <Suspense fallback={null}>
        <Environment resolution={128} frames={1}>
          <Lightformer intensity={2} position={[0, 6, -6]} scale={[12, 4, 1]} />
          <Lightformer intensity={1} position={[-6, 3, 4]} scale={[6, 3, 1]} />
        </Environment>
      </Suspense>
      <Grid position={[0, -0.001, 0]} args={[60, 60]} cellColor="#1c2533" sectionColor="#273246" fadeDistance={60} infiniteGrid />
      <MachineCtx.Provider value={def}>
        <CycleClock seconds={def.cycleSeconds} />
        <S />
      </MachineCtx.Provider>
      <Rig def={def} />
    </Canvas>
  )
}
