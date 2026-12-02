import { useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { Billboard } from '@react-three/drei'
import { sceneState, updateSceneState } from '../lib/state'

/** 每幀推進白天 / 黃昏 / 夜晚的過渡（室內外都需要） */
export function SceneClock() {
  useFrame((_, dt) => updateSceneState(Math.min(dt, 0.1)))
  return null
}
import { createGlowPointsMaterial } from './Particles'

/** 漸層天空球 */
function SkyDome() {
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        uniforms: {
          uTop: { value: new THREE.Color() },
          uBottom: { value: new THREE.Color() },
        },
        vertexShader: /* glsl */ `
          varying vec3 vPos;
          void main() {
            vPos = position;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: /* glsl */ `
          uniform vec3 uTop;
          uniform vec3 uBottom;
          varying vec3 vPos;
          void main() {
            float h = normalize(vPos).y;
            float k = smoothstep(-0.42, 0.12, h);
            gl_FragColor = vec4(mix(uBottom, uTop, k), 1.0);
            #include <colorspace_fragment>
          }
        `,
      }),
    [],
  )
  useFrame(() => {
    material.uniforms.uTop.value.copy(sceneState.colors.skyTop)
    material.uniforms.uBottom.value.copy(sceneState.colors.skyBottom)
  })
  return (
    <mesh material={material} renderOrder={-10}>
      <sphereGeometry args={[900, 32, 16]} />
    </mesh>
  )
}

/** 夜晚天空的星星 */
function Stars({ count = 260 }) {
  const geometry = useMemo(() => {
    const g = new THREE.BufferGeometry()
    const pos = new Float32Array(count * 3)
    const phase = new Float32Array(count)
    const size = new Float32Array(count)
    for (let i = 0; i < count; i++) {
      const u = Math.random() * Math.PI * 2
      const v = 0.25 + Math.random() * 0.73
      const r = 600
      pos[i * 3] = Math.cos(u) * Math.sqrt(1 - v * v) * r
      pos[i * 3 + 1] = v * r
      pos[i * 3 + 2] = Math.sin(u) * Math.sqrt(1 - v * v) * r
      phase[i] = Math.random()
      size[i] = (2 + Math.random() * 4) * 8
    }
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    g.setAttribute('aPhase', new THREE.BufferAttribute(phase, 1))
    g.setAttribute('aSize', new THREE.BufferAttribute(size, 1))
    return g
  }, [count])
  const material = useMemo(() => createGlowPointsMaterial('#fff7fb'), [])
  useFrame(({ clock }) => {
    material.uniforms.uTime.value = clock.elapsedTime
    material.uniforms.uOpacity.value = sceneState.nums.stars
  })
  return <points geometry={geometry} material={material} frustumCulled={false} />
}

/** 新月形狀：大圓扣掉一個偏移的圓 */
const moonGeo = (() => {
  const s = new THREE.Shape()
  s.absarc(0, 0, 3, Math.PI * 0.32, Math.PI * 1.68 + Math.PI * 2 * 0, false)
  s.absarc(1.35, 0.55, 2.55, Math.PI * 1.45, Math.PI * 0.62, true)
  return new THREE.ShapeGeometry(s, 32)
})()

/** 天空、光照、雲、星星：依照 sceneState 平滑過渡 */
export function Atmosphere() {
  const scene = useThree((s) => s.scene)
  const sun = useRef<THREE.DirectionalLight>(null!)
  const hemi = useRef<THREE.HemisphereLight>(null!)
  const ambient = useRef<THREE.AmbientLight>(null!)
  const orb = useRef<THREE.MeshBasicMaterial>(null!)
  const fog = useMemo(() => new THREE.Fog('#ffffff', 70, 300), [])
  useLayoutEffect(() => {
    scene.fog = fog
    return () => {
      scene.fog = null
    }
  }, [scene, fog])

  useFrame(() => {
    const { colors, nums } = sceneState
    sun.current.color.copy(colors.sun)
    sun.current.intensity = nums.sunIntensity
    hemi.current.color.copy(colors.hemiSky)
    hemi.current.groundColor.copy(colors.hemiGround)
    hemi.current.intensity = nums.hemiIntensity
    ambient.current.intensity = nums.ambient
    orb.current.color.copy(colors.orb)
    fog.color.copy(colors.skyBottom).lerp(colors.skyTop, 0.35)
  })

  return (
    <>
      <SkyDome />
      <Stars />
      {/* 彎彎的月亮 */}
      <Billboard position={[-240, 210, -300]} scale={8}>
        <mesh geometry={moonGeo}>
          <meshBasicMaterial ref={orb} toneMapped={false} fog={false} />
        </mesh>
      </Billboard>
      <ambientLight ref={ambient} />
      <hemisphereLight ref={hemi} />
      <directionalLight
        ref={sun}
        position={[14, 24, 12]}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-25}
        shadow-camera-right={25}
        shadow-camera-top={25}
        shadow-camera-bottom={-25}
        shadow-camera-near={1}
        shadow-camera-far={70}
        shadow-bias={-0.0006}
        shadow-normalBias={0.03}
      />
    </>
  )
}
