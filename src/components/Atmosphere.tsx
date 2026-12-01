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
import { cumulusGeometry } from '../lib/cumulus'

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
      <sphereGeometry args={[90, 32, 16]} />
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
      const v = 0.08 + Math.random() * 0.9
      const r = 70
      pos[i * 3] = Math.cos(u) * Math.sqrt(1 - v * v) * r
      pos[i * 3 + 1] = v * r
      pos[i * 3 + 2] = Math.sin(u) * Math.sqrt(1 - v * v) * r
      phase[i] = Math.random()
      size[i] = 2 + Math.random() * 4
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

/** 天空中慢慢飄動的蓬鬆積雲 */
const CLOUDS = [
  { r: 30, y: 9.5, a: 0.2, s: 2.2, w: 3.4, speed: 0.012 },
  { r: 34, y: 13.5, a: 1.1, s: 2.6, w: 3.0, speed: 0.009 },
  { r: 28, y: 5.5, a: 1.9, s: 1.8, w: 2.6, speed: 0.014 },
  { r: 35, y: 7.0, a: 2.7, s: 2.8, w: 3.6, speed: 0.008 },
  { r: 31, y: 12.0, a: 3.5, s: 2.3, w: 2.8, speed: 0.011 },
  { r: 29, y: 4.5, a: 4.2, s: 2.0, w: 3.2, speed: 0.013 },
  { r: 33, y: 10.5, a: 5.0, s: 2.5, w: 3.4, speed: 0.01 },
  { r: 37, y: 16.0, a: 5.7, s: 2.2, w: 2.4, speed: 0.008 },
  { r: 38, y: 3.0, a: 0.7, s: 3.0, w: 4.0, speed: 0.007 },
]

function Clouds() {
  const refs = useRef<THREE.Mesh[]>([])
  const geos = useMemo(() => CLOUDS.map((c, i) => cumulusGeometry(31 + i * 7, c.w)), [])
  // 每朵雲一個材質，靠近鏡頭時淡出，避免穿過畫面
  const mats = useMemo(
    () => CLOUDS.map(() => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, transparent: true, emissive: new THREE.Color('#ffffff'), emissiveIntensity: 0.18 })),
    [],
  )
  useFrame(({ clock, camera }) => {
    const t = clock.elapsedTime
    const night = sceneState.nums.stars
    CLOUDS.forEach((c, i) => {
      const g = refs.current[i]
      if (!g) return
      const a = c.a + t * c.speed
      g.position.set(Math.cos(a) * c.r, c.y + Math.sin(t * 0.4 + i) * 0.25, Math.sin(a) * c.r)
      g.rotation.y = -a - Math.PI / 2
      const d = g.position.distanceTo(camera.position)
      const fade = THREE.MathUtils.smoothstep(d, 2.5 * c.s, 5 * c.s)
      mats[i].color.copy(sceneState.colors.cloud)
      mats[i].emissiveIntensity = 0.18 - night * 0.14
      mats[i].opacity = fade
      mats[i].depthWrite = fade > 0.99
      g.visible = fade > 0.01
    })
  })
  return (
    <>
      {CLOUDS.map((c, i) => (
        <mesh
          key={i}
          ref={(g) => {
            if (g) refs.current[i] = g
          }}
          geometry={geos[i]}
          material={mats[i]}
          scale={c.s}
        />
      ))}
    </>
  )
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
  const fog = useMemo(() => new THREE.Fog('#ffffff', 32, 85), [])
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
      <Clouds />
      {/* 彎彎的月亮 */}
      <Billboard position={[-30, 26, -38]}>
        <mesh geometry={moonGeo}>
          <meshBasicMaterial ref={orb} toneMapped={false} fog={false} />
        </mesh>
      </Billboard>
      <ambientLight ref={ambient} />
      <hemisphereLight ref={hemi} />
      <directionalLight
        ref={sun}
        position={[8, 14, 7]}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-20}
        shadow-camera-right={20}
        shadow-camera-top={20}
        shadow-camera-bottom={-20}
        shadow-camera-near={1}
        shadow-camera-far={45}
        shadow-bias={-0.0006}
        shadow-normalBias={0.03}
      />
    </>
  )
}
