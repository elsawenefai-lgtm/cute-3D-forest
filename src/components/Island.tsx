import { useLayoutEffect, useMemo, useRef, type ReactNode } from 'react'
import { useFrame, type ThreeEvent } from '@react-three/fiber'
import * as THREE from 'three'
import { ISLAND_RADIUS, flatMat, groundHeight, hash, jitter } from '../lib/terrain'
import { sceneState } from '../lib/state'
import { blockPointer } from '../lib/interaction'
import { cumulusGeometry } from '../lib/cumulus'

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

const GRASS = ['#bfe6ac', '#b6e2a3', '#c7eab5', '#b0dd9d']

/** 柔和起伏的黏土草地（平滑著色） */
function Ground({ onClick }: { onClick?: (e: ThreeEvent<MouseEvent>) => void }) {
  const geometry = useMemo(() => {



    const r = new THREE.RingGeometry(0.001, ISLAND_RADIUS, 200, 56)
    r.rotateX(-Math.PI / 2)
    const pos = r.attributes.position as THREE.BufferAttribute
    const colors = new Float32Array(pos.count * 3)
    const c = new THREE.Color()
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i)
      const z = pos.getZ(i)
      const y = groundHeight(x, z)
      pos.setY(i, y)
      const n = hash(Math.round(x * 3), Math.round(z * 3), 3)
      c.set(GRASS[Math.floor(n * GRASS.length)]).offsetHSL(0, 0, y * 0.1)
      c.toArray(colors, i * 3)
    }
    r.setAttribute('color', new THREE.BufferAttribute(colors, 3))
    r.computeVertexNormals()
    return r
  }, [])

  return (
    <mesh geometry={geometry} receiveShadow {...blockPointer} onClick={onClick ?? blockPointer.onClick}>
      <meshStandardMaterial vertexColors roughness={0.95} />
    </mesh>
  )
}

/** 用旋轉剖面做出圓潤的黏土外型；drip 讓下緣像糖霜一樣波浪垂下 */
function latheGeo(profile: [number, number][], drip = 0) {
  const g = new THREE.LatheGeometry(
    profile.map(([r, y]) => new THREE.Vector2(r, y)),
    120,
  )
  if (drip) {
    const pos = g.attributes.position as THREE.BufferAttribute
    const minY = Math.min(...profile.map((p) => p[1]))
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i)
      if (y > minY + 0.01) continue
      const a = Math.atan2(pos.getZ(i), pos.getX(i))
      const w = Math.max(0, Math.sin(a * 9) * 0.7 + Math.sin(a * 23 + 1) * 0.3)
      pos.setY(i, y - w * drip)
    }
    g.computeVertexNormals()
  }
  return g
}

/** 小島的草地外緣（像糖霜）＋ 底下實心的卡其色泥土底座 */
function ClayBase() {
  const { rim, base, under } = useMemo(
    () => ({
      rim: latheGeo(
        [
          [ISLAND_RADIUS - 0.02, 0.0],
          [ISLAND_RADIUS + 0.16, -0.08],
          [ISLAND_RADIUS + 0.26, -0.25],
          [ISLAND_RADIUS + 0.24, -0.42],
          [ISLAND_RADIUS + 0.16, -0.55],
        ],
        0.32,
      ),
      base: latheGeo([
        [ISLAND_RADIUS + 0.12, -0.45],
        [ISLAND_RADIUS + 0.22, -0.85],
        [ISLAND_RADIUS + 0.05, -1.35],
        [ISLAND_RADIUS - 0.6, -1.85],
        [ISLAND_RADIUS - 1.8, -2.25],
        [ISLAND_RADIUS - 3.4, -2.5],
        [0.01, -2.62],
      ]),
      under: latheGeo([
        [ISLAND_RADIUS - 2.4, -2.3],
        [ISLAND_RADIUS - 3.0, -3.0],
        [ISLAND_RADIUS - 4.3, -3.5],
        [0.01, -3.7],
      ]),
    }),
    [],
  )
  return (
    <group>
      <mesh geometry={rim} receiveShadow castShadow {...blockPointer}>
        <meshStandardMaterial color="#b5e0a3" roughness={0.9} side={THREE.DoubleSide} />
      </mesh>
      <mesh geometry={base} receiveShadow {...blockPointer}>
        <meshStandardMaterial color="#c9a877" roughness={0.95} side={THREE.DoubleSide} />
      </mesh>
      <mesh geometry={under} {...blockPointer}>
        <meshStandardMaterial color="#b49266" roughness={0.95} side={THREE.DoubleSide} />
      </mesh>
    </group>
  )
}

const R = ISLAND_RADIUS
const SEA_TINTS = ['#ffffff', '#fffaf0', '#f4f8ff', '#fffdf6']
const SEA_SHAPES = 6

/** 小島四周和下方軟綿綿的積雲雲海 */
function CloudSea() {
  const geos = useMemo(() => Array.from({ length: SEA_SHAPES }, (_, i) => cumulusGeometry(101 + i * 13, 2.4 + (i % 3) * 0.6, '#d9e3f5')), [])
  const puffs = useMemo(() => {
    const list: { x: number; y: number; z: number; s: number; c: number; g: number; ry: number; ph: number }[] = []
    let k = 0
    const ring = (n: number, r0: number, r1: number, y0: number, y1: number, s0: number, s1: number) => {
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + hash(i, n, 1) * 0.5
        const r = r0 + hash(i, n, 2) * (r1 - r0)
        list.push({
          x: Math.cos(a) * r,
          y: y0 + hash(i, n, 3) * (y1 - y0),
          z: Math.sin(a) * r,
          s: s0 + hash(i, n, 4) * (s1 - s0),
          c: k % SEA_TINTS.length,
          g: k++ % SEA_SHAPES,
          // 雲的長邊沿著圓周排列
          ry: -a - Math.PI / 2 + (hash(i, n, 6) - 0.5) * 0.6,
          ph: hash(i, n, 5) * 6,
        })
      }
    }
    ring(19, R + 1.8, R + 3.2, -2.6, -1.8, 1.15, 1.6)
    ring(16, R + 5, R + 8, -3.8, -2.8, 1.6, 2.3)
    ring(12, R + 9.5, R + 13, -4.6, -3.6, 2.1, 2.8)
    ring(8, 3.5, R - 1, -5.4, -4.6, 1.8, 2.4)
    return list
  }, [])
  const mats = useMemo(
    () => SEA_TINTS.map((c) => new THREE.MeshStandardMaterial({ color: c, vertexColors: true, roughness: 1, emissive: new THREE.Color(c), emissiveIntensity: 0.22 })),
    [],
  )
  const refs = useRef<THREE.Mesh[]>([])
  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    puffs.forEach((p, i) => {
      const m = refs.current[i]
      if (m) m.position.y = p.y + Math.sin(t * 0.5 + p.ph) * 0.12
    })
    const night = sceneState.nums.stars
    mats.forEach((m, i) => {
      m.color.set(SEA_TINTS[i]).multiply(sceneState.colors.cloud)
      m.emissiveIntensity = 0.22 - night * 0.16
    })
  })
  return (
    <>
      {puffs.map((p, i) => (
        <mesh
          key={i}
          ref={(m) => {
            if (m) refs.current[i] = m
          }}
          geometry={geos[p.g]}
          material={mats[p.c]}
          position={[p.x, p.y, p.z]}
          rotation={[0, p.ry, 0]}
          scale={p.s}
          {...blockPointer}
        />
      ))}
    </>
  )
}

const rockletGeo = jitter(new THREE.DodecahedronGeometry(1, 1), 0.18, 3)
const capGeo = new THREE.SphereGeometry(1, 20, 8, 0, Math.PI * 2, 0, Math.PI / 2)

/** 小島外圍漂浮的迷你小島（上面有一撮草） */
function FloatingRocks() {
  const items = useMemo(
    () => [
      { r: R + 2.6, a: 0.6, y: -1.2, s: 0.42 },
      { r: R + 4.0, a: 2.3, y: 0.4, s: 0.55 },
      { r: R + 2.2, a: 3.3, y: -2.2, s: 0.32 },
      { r: R + 3.4, a: 4.4, y: -0.6, s: 0.5 },
      { r: R + 4.6, a: 5.4, y: 1.2, s: 0.38 },
      { r: R + 1.8, a: 1.5, y: -3.0, s: 0.3 },
    ],
    [],
  )
  const refs = useRef<THREE.Group[]>([])
  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    items.forEach((it, i) => {
      const m = refs.current[i]
      if (!m) return
      const a = it.a + t * 0.03
      m.position.set(Math.cos(a) * it.r, it.y + Math.sin(t * 0.9 + i * 2) * 0.25, Math.sin(a) * it.r)
      m.rotation.set(Math.sin(t * 0.5 + i) * 0.06, t * 0.1 + i, Math.cos(t * 0.4 + i) * 0.06)
    })
  })
  return (
    <>
      {items.map((it, i) => (
        <group
          key={i}
          ref={(m) => {
            if (m) refs.current[i] = m
          }}
          scale={it.s}
        >
          <mesh geometry={rockletGeo} material={flatMat(i % 2 ? '#d8b98f' : '#e3c7a2', 0.95)} position={[0, -0.55, 0]} scale={[1, 1.1, 1]} castShadow />
          <mesh geometry={capGeo} material={flatMat('#a9db8e', 0.9)} position={[0, -0.12, 0]} scale={[1.12, 0.32, 1.12]} castShadow />
        </group>
      ))}
    </>
  )
}


export function Island({ onGroundClick }: { onGroundClick?: (e: ThreeEvent<MouseEvent>) => void }) {
  return (
    <>
      <Ground onClick={onGroundClick} />
      <ClayBase />
      <CloudSea />
      <FloatingRocks />
    </>
  )
}
