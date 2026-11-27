import { useMemo, useRef } from 'react'
import { useFrame, type ThreeEvent } from '@react-three/fiber'
import * as THREE from 'three'
import { WATER_LEVEL } from '../lib/terrain'
import { sceneState } from '../lib/state'
import { isTap, useHover } from '../lib/interaction'
import { emitParticles } from './Particles'

const RIPPLE_POOL = 12
const rippleGeo = new THREE.RingGeometry(0.86, 1, 48)
rippleGeo.rotateX(-Math.PI / 2)

interface Ripple {
  active: boolean
  age: number
  delay: number
  x: number
  z: number
  max: number
}

/** 環繞小島的半透明水面 + 點擊水波紋 */
export function Water() {
  const group = useRef<THREE.Group>(null!)
  const { hovered, handlers } = useHover()

  const geometry = useMemo(() => {
    const g = new THREE.RingGeometry(6.0, 9.55, 80, 6)
    g.rotateX(-Math.PI / 2)
    return g
  }, [])
  const base = useMemo(() => Float32Array.from(geometry.attributes.position.array), [geometry])
  const material = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#a8e6fa',
        transparent: true,
        opacity: 0.7,
        roughness: 0.15,
        metalness: 0.05,
        flatShading: true,
        side: THREE.DoubleSide,
        emissive: new THREE.Color('#bfeaff'),
        emissiveIntensity: 0.05,
      }),
    [],
  )

  const ripples = useRef<Ripple[]>(
    Array.from({ length: RIPPLE_POOL }, () => ({ active: false, age: 0, delay: 0, x: 0, z: 0, max: 1 })),
  )
  const rippleMeshes = useRef<THREE.Mesh[]>([])
  const rippleMats = useMemo(
    () =>
      Array.from(
        { length: RIPPLE_POOL },
        () => new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0, depthWrite: false }),
      ),
    [],
  )
  const cursor = useRef(0)

  useFrame(({ clock }, dt) => {
    const t = clock.elapsedTime
    const pos = geometry.attributes.position as THREE.BufferAttribute
    for (let i = 0; i < pos.count; i++) {
      const x = base[i * 3]
      const z = base[i * 3 + 2]
      const y = 0.045 * Math.sin(x * 1.1 + t * 1.4) + 0.035 * Math.cos(z * 1.3 + t * 1.15) + 0.015 * Math.sin((x + z) * 2.2 + t * 2)
      pos.setY(i, y)
    }
    pos.needsUpdate = true
    const dayFactor = 1 - sceneState.nums.stars * 0.75
    material.emissiveIntensity = THREE.MathUtils.damp(material.emissiveIntensity, (hovered ? 0.35 : 0.16) * dayFactor, 8, dt)

    ripples.current.forEach((r, i) => {
      const m = rippleMeshes.current[i]
      if (!m) return
      if (!r.active) {
        m.visible = false
        return
      }
      r.age += dt
      const k = (r.age - r.delay) / 1.8
      if (k < 0) {
        m.visible = false
        return
      }
      if (k >= 1) {
        r.active = false
        m.visible = false
        return
      }
      m.visible = true
      const s = 0.15 + (1 - Math.pow(1 - k, 2.2)) * r.max
      m.scale.setScalar(s)
      m.position.set(r.x, WATER_LEVEL + 0.09, r.z)
      rippleMats[i].opacity = (1 - k) * 0.85
    })
  })

  const onClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation()
    if (!isTap(e)) return
    const local = group.current.worldToLocal(e.point.clone())
    for (let j = 0; j < 3; j++) {
      const r = ripples.current[cursor.current]
      cursor.current = (cursor.current + 1) % RIPPLE_POOL
      Object.assign(r, { active: true, age: 0, delay: j * 0.28, x: local.x, z: local.z, max: 1.6 - j * 0.3 })
    }
    emitParticles({
      kind: 'ball',
      position: e.point,
      count: 7,
      colors: ['#c9f0ff', '#ffffff', '#a8e0f5'],
      speed: 1.2,
      upward: 2.6,
      gravity: 8,
      drag: 0.4,
      life: 0.9,
      size: 0.09,
      spread: 0.05,
    })
  }

  return (
    <group ref={group}>
      <mesh geometry={geometry} material={material} position={[0, WATER_LEVEL, 0]} receiveShadow onClick={onClick} {...handlers} />
      {/* 淺藍色池底，讓半透明水面透出清澈的顏色 */}
      <mesh position={[0, WATER_LEVEL - 0.1, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <ringGeometry args={[5.9, 9.6, 64, 1]} />
        <meshStandardMaterial color="#8fd8ee" emissive="#6cc8e6" emissiveIntensity={0.15} roughness={0.9} />
      </mesh>
      {rippleMats.map((m, i) => (
        <mesh
          key={i}
          ref={(mesh) => {
            if (mesh) rippleMeshes.current[i] = mesh
          }}
          geometry={rippleGeo}
          material={m}
          visible={false}
          renderOrder={2}
        />
      ))}
    </group>
  )
}
