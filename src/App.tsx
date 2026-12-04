import { useEffect, useLayoutEffect, useState } from 'react'
import { Canvas, useThree } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import * as THREE from 'three'
import { MODE_INDEX, sceneState, type TimeMode } from './lib/state'
import { useApp, type SceneId } from './lib/store'
import { SceneClock } from './components/Atmosphere'
import { Outdoor } from './components/Outdoor'
import { Room } from './components/Room'
import { CafeRoom } from './components/CafeRoom'
import { CafeMenu } from './components/CafeMenu'
import { BakeryRoom } from './components/BakeryRoom'
import { ChurchRoom } from './components/ChurchRoom'
import { BakeryShop } from './components/BakeryShop'
import { FishingUI } from './components/FishingUI'
import { HoverTag } from './components/HoverLabel'
import { Particles } from './components/Particles'
import { UI } from './components/UI'
import { WardrobePanel } from './components/WardrobePanel'

const CAMERA: Record<SceneId, { pos: [number, number, number]; target: [number, number, number]; min: number; max: number; minPolar: number; maxPolar: number }> = {
  outdoor: { pos: [30, 19.5, 30], target: [2, 0, 2], min: 8, max: 80, minPolar: Math.PI * 0.12, maxPolar: Math.PI * 0.56 },
  indoor: { pos: [-2.4, 6.4, 9.4], target: [0, 0.9, -0.3], min: 5, max: 14, minPolar: Math.PI * 0.12, maxPolar: Math.PI * 0.46 },
  cafe: { pos: [-2.4, 6.4, 9.4], target: [0, 0.9, -0.3], min: 5, max: 14, minPolar: Math.PI * 0.12, maxPolar: Math.PI * 0.46 },
  bakery: { pos: [-2.4, 6.4, 9.4], target: [0, 0.9, -0.3], min: 5, max: 14, minPolar: Math.PI * 0.12, maxPolar: Math.PI * 0.46 },
  church: { pos: [3.2, 6.2, 9.6], target: [0, 0.9, -0.6], min: 5, max: 14, minPolar: Math.PI * 0.12, maxPolar: Math.PI * 0.46 },
}

/**
 * 直式的窄螢幕（手機）看到的左右範圍比較小：鏡頭拉遠一點，讓室內 / 小島整個放得進畫面。
 * 寬螢幕維持 1。
 */
function viewScale(w: number, h: number) {
  const aspect = w / Math.max(1, h)
  if (aspect >= 1.25) return 1
  return Math.min(3, 1.3 / aspect)
}

function useViewScale() {
  const [k, setK] = useState(() => viewScale(window.innerWidth, window.innerHeight))
  useEffect(() => {
    const on = () => setK(viewScale(window.innerWidth, window.innerHeight))
    window.addEventListener('resize', on)
    return () => window.removeEventListener('resize', on)
  }, [])
  return k
}

/** 切換場景時把鏡頭移到該場景的預設位置（窄螢幕會沿著視線往後拉 k 倍） */
function CameraRig({ scene, k }: { scene: SceneId; k: number }) {
  const camera = useThree((s) => s.camera)
  const controls = useThree((s) => s.controls) as unknown as { target: THREE.Vector3; update: () => void } | null
  useLayoutEffect(() => {
    const c = CAMERA[scene]
    const t = new THREE.Vector3(...c.target)
    camera.position.set(...c.pos).sub(t).multiplyScalar(k).add(t)
    if (controls) {
      controls.target.set(...c.target)
      controls.update()
    } else camera.lookAt(...c.target)
  }, [scene, camera, controls, k])
  return null
}

export default function App() {
  const [mode, setMode] = useState<TimeMode>('day')
  const [autoRotate, setAutoRotate] = useState(false)
  const scene = useApp((s) => s.scene)
  const fading = useApp((s) => s.fading)
  const cam = CAMERA[scene]
  const k = useViewScale()

  useEffect(() => {
    sceneState.target = MODE_INDEX[mode]
  }, [mode])

  return (
    <div className={`app app--${mode}`}>
      <Canvas shadows flat dpr={[1, 2]} camera={{ position: cam.pos, fov: 40, near: 0.1, far: 2000 }} gl={{ antialias: true }}>
        <SceneClock />
        {scene === 'outdoor' ? <Outdoor /> : scene === 'cafe' ? <CafeRoom /> : scene === 'bakery' ? <BakeryRoom /> : scene === 'church' ? <ChurchRoom /> : <Room />}
        <Particles />
        <OrbitControls
          makeDefault
          enablePan={false}
          enableDamping
          dampingFactor={0.08}
          minDistance={cam.min}
          maxDistance={cam.max * k}
          minPolarAngle={cam.minPolar}
          maxPolarAngle={cam.maxPolar}
          autoRotate={autoRotate}
          autoRotateSpeed={0.7}
        />
        <CameraRig scene={scene} k={k} />
      </Canvas>
      <UI mode={mode} onModeChange={setMode} autoRotate={autoRotate} onAutoRotateChange={setAutoRotate} />
      <WardrobePanel />
      <CafeMenu />
      <BakeryShop />
      <FishingUI />
      <HoverTag />
      <div className={`fade ${fading ? 'is-on' : ''}`} aria-hidden={!fading}>
        <span>{scene === 'outdoor' ? '🚪 打開門…' : scene === 'cafe' ? '🔔 叮鈴～謝謝光臨' : scene === 'bakery' ? '🥐 謝謝光臨，歡迎再來～' : scene === 'church' ? '🕊️ 願你平安～' : '🌿 出門囉…'}</span>
      </div>
    </div>
  )
}
