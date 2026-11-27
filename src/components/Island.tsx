import { useLayoutEffect, useMemo, useRef, type ReactNode } from 'react'
import { useFrame, type ThreeEvent } from '@react-three/fiber'
import * as THREE from 'three'
import { ISLAND_RADIUS, flatMat, groundHeight, hash, jitter } from '../lib/terrain'
import { blockPointer } from '../lib/interaction'

/** 讓整座島緩慢上下漂浮 */
export function IslandRoot({ children }: { children: ReactNode }) {
  const ref = useRef<THREE.Group>(null!)
  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    ref.current.position.y = Math.sin(t * 0.6) * 0.12
    ref.current.rotation.z = Math.sin(t * 0.4) * 0.008
    ref.current.rotation.x = Math.cos(t * 0.35) * 0.008
  })
  return <group ref={ref}>{children}</group>
}

/** 將所有子物件設為投射 / 接收陰影 */
export function Shadowed({ children }: { children: ReactNode }) {
  const ref = useRef<THREE.Group>(null!)
  useLayoutEffect(() => {
    ref.current.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) {
        o.castShadow = true
        o.receiveShadow = true
      }
    })
  })
  return <group ref={ref}>{children}</group>
}

const GRASS = ['#9fe08c', '#93d982', '#a9e698', '#8ed37e', '#b3ea9f']

/** 起伏的低多邊形草地 */
function Ground({ onClick }: { onClick?: (e: ThreeEvent<MouseEvent>) => void }) {
  const geometry = useMemo(() => {
    let g: THREE.BufferGeometry = new THREE.RingGeometry(0.001, ISLAND_RADIUS, 44, 11)
    g.rotateX(-Math.PI / 2)
    const pos = g.attributes.position as THREE.BufferAttribute
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i)
      const z = pos.getZ(i)
      // 稍微打亂內部頂點，讓三角面更自然
      const r = Math.hypot(x, z)
      if (r > 0.2 && r < ISLAND_RADIUS - 0.05) {
        const jx = (hash(Math.round(x * 50), Math.round(z * 50), 1) - 0.5) * 0.25
        const jz = (hash(Math.round(x * 50), Math.round(z * 50), 2) - 0.5) * 0.25
        pos.setX(i, x + jx)
        pos.setZ(i, z + jz)
      }
      pos.setY(i, groundHeight(pos.getX(i), pos.getZ(i)))
    }
    g = g.toNonIndexed()
    const p = g.attributes.position as THREE.BufferAttribute
    const colors = new Float32Array(p.count * 3)
    const c = new THREE.Color()
    for (let i = 0; i < p.count; i += 3) {
      const cx = (p.getX(i) + p.getX(i + 1) + p.getX(i + 2)) / 3
      const cz = (p.getZ(i) + p.getZ(i + 1) + p.getZ(i + 2)) / 3
      const cy = (p.getY(i) + p.getY(i + 1) + p.getY(i + 2)) / 3
      c.set(GRASS[Math.floor(hash(cx * 10, cz * 10, 3) * GRASS.length)])
      c.offsetHSL(0, 0, cy * 0.12)
      for (let k = 0; k < 3; k++) c.toArray(colors, (i + k) * 3)
    }
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3))
    g.computeVertexNormals()
    return g
  }, [])

  return (
    <group>
      <mesh geometry={geometry} receiveShadow {...blockPointer} onClick={onClick ?? blockPointer.onClick}>
        <meshStandardMaterial vertexColors flatShading roughness={0.95} />
      </mesh>
      {/* 草地側邊 */}
      <mesh position={[0, -0.24, 0]} receiveShadow {...blockPointer}>
        <cylinderGeometry args={[ISLAND_RADIUS, ISLAND_RADIUS * 0.985, 0.48, 44, 1, true]} />
        <meshStandardMaterial color="#86c977" flatShading roughness={0.95} />
      </mesh>
    </group>
  )
}

const ROCK_LAYERS = [
  { top: 9.75, bottom: 7.6, h: 0.95, y: -0.35, seg: 22, color: '#d9a08a', amt: 0.25 },
  { top: 7.6, bottom: 5.1, h: 1.35, y: -1.3, seg: 16, color: '#c58673', amt: 0.4 },
  { top: 5.1, bottom: 2.6, h: 1.5, y: -2.65, seg: 13, color: '#ad6f62', amt: 0.45 },
  { top: 2.6, bottom: 0.2, h: 2.1, y: -4.15, seg: 10, color: '#925a53', amt: 0.45 },
]

/** 倒錐形、階梯狀的暖棕色岩石底座 */
function RockBase() {
  const layers = useMemo(
    () =>
      ROCK_LAYERS.map((l, i) => {
        const g = new THREE.CylinderGeometry(l.top, l.bottom, l.h, l.seg, 2)
        g.translate(0, -l.h / 2 + (i > 0 ? 0.18 : 0), 0)
        if (i > 0) jitter(g, l.amt, i * 11)
        else {
          // 第一層頂面保持平整，只擾動側面與底部
          const pos = g.attributes.position as THREE.BufferAttribute
          for (let v = 0; v < pos.count; v++) {
            const y = pos.getY(v)
            if (y < -0.01) {
              const x = pos.getX(v)
              const z = pos.getZ(v)
              const n = hash(Math.round(x * 100), Math.round(y * 100), Math.round(z * 100), 5) - 0.5
              pos.setXYZ(v, x + n * l.amt, y + n * l.amt * 0.5, z - n * l.amt)
            }
          }
          g.computeVertexNormals()
        }
        return { g, l }
      }),
    [],
  )
  return (
    <group>
      {layers.map(({ g, l }, i) => (
        <mesh key={i} geometry={g} position={[0, l.y, 0]} rotation={[0, i * 0.4, 0]} material={flatMat(l.color, 0.95)} receiveShadow castShadow {...blockPointer} />
      ))}
      {/* 外圈水池的沙岸 */}
      <mesh position={[0, -0.3, 0]} rotation={[Math.PI / 2, 0, 0]} receiveShadow {...blockPointer}>
        <torusGeometry args={[9.6, 0.2, 5, 64]} />
        <meshStandardMaterial color="#f6d2c2" flatShading roughness={0.9} />
      </mesh>
    </group>
  )
}

const rockletGeo = jitter(new THREE.DodecahedronGeometry(1, 0), 0.25, 3)

/** 小島下方漂浮的小碎石 */
function FloatingRocks() {
  const items = useMemo(
    () => [
      { r: 6.2, a: 0.6, y: -3.6, s: 0.45, c: '#c58673' },
      { r: 7.0, a: 2.4, y: -2.8, s: 0.32, c: '#ad6f62' },
      { r: 5.4, a: 4.0, y: -4.6, s: 0.38, c: '#d9a08a' },
      { r: 6.6, a: 5.3, y: -3.9, s: 0.26, c: '#925a53' },
    ],
    [],
  )
  const refs = useRef<THREE.Mesh[]>([])
  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    items.forEach((it, i) => {
      const m = refs.current[i]
      if (!m) return
      const a = it.a + t * 0.05
      m.position.set(Math.cos(a) * it.r, it.y + Math.sin(t * 0.9 + i * 2) * 0.25, Math.sin(a) * it.r)
      m.rotation.set(t * 0.2 + i, t * 0.3, 0)
    })
  })
  return (
    <>
      {items.map((it, i) => (
        <mesh
          key={i}
          ref={(m) => {
            if (m) refs.current[i] = m
          }}
          geometry={rockletGeo}
          material={flatMat(it.c, 0.95)}
          scale={it.s}
          castShadow
        />
      ))}
    </>
  )
}

export function Island({ onGroundClick }: { onGroundClick?: (e: ThreeEvent<MouseEvent>) => void }) {
  return (
    <>
      <Ground onClick={onGroundClick} />
      <RockBase />
      <FloatingRocks />
    </>
  )
}
