import { useLayoutEffect, useMemo, useRef, type ReactNode } from 'react'
import { useFrame, type ThreeEvent } from '@react-three/fiber'
import * as THREE from 'three'
import { ISLAND_RADIUS, flatMat, groundHeight, hash, jitter } from '../lib/terrain'
import { sceneState } from '../lib/state'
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

const GRASS = ['#bfe6ac', '#b6e2a3', '#c7eab5', '#b0dd9d']

/** 柔和起伏的黏土草地（平滑著色） */
function Ground({ onClick }: { onClick?: (e: ThreeEvent<MouseEvent>) => void }) {
  const geometry = useMemo(() => {



    const r = new THREE.RingGeometry(0.001, ISLAND_RADIUS, 96, 24)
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

const seaGeo = new THREE.IcosahedronGeometry(1, 3)
const SEA_TINTS = ['#ffffff', '#ffe3f0', '#efe4ff', '#ffeef6']

/** 小島四周和下方軟綿綿的雲海 */
function CloudSea() {
  const puffs = useMemo(() => {
    const list: { x: number; y: number; z: number; s: number; c: string; ph: number }[] = []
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
          c: SEA_TINTS[k++ % SEA_TINTS.length],
          ph: hash(i, n, 5) * 6,
        })
      }
    }
    ring(22, 9.6, 11.4, -2.3, -1.5, 1.3, 2.1)
    ring(16, 12.5, 15.5, -3.6, -2.6, 1.6, 2.5)
    ring(10, 4.5, 8, -4.8, -4.0, 2, 2.8)
    return list
  }, [])
  const mats = useMemo(
    () => SEA_TINTS.map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 1, emissive: new THREE.Color(c), emissiveIntensity: 0.25 })),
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
    mats.forEach((m) => (m.emissiveIntensity = 0.25 - night * 0.15))
  })
  return (
    <>
      {puffs.map((p, i) => (
        <mesh
          key={i}
          ref={(m) => {
            if (m) refs.current[i] = m
          }}
          geometry={seaGeo}
          material={mats[SEA_TINTS.indexOf(p.c)]}
          position={[p.x, p.y, p.z]}
          scale={[p.s, p.s * 0.72, p.s]}
          {...blockPointer}
        />
      ))}
    </>
  )
}

const rockletGeo = jitter(new THREE.DodecahedronGeometry(1, 0), 0.25, 3)

/** 小島下方漂浮的小碎石 */
function FloatingRocks() {
  const items = useMemo(
    () => [
      { r: 8.2, a: 0.6, y: -3.6, s: 0.4, c: "#c9a877" },
      { r: 9.0, a: 2.4, y: -2.8, s: 0.3, c: '#d6c4ff' },
      { r: 7.2, a: 4.0, y: -4.6, s: 0.34, c: '#ffc2d6' },
      { r: 8.6, a: 5.3, y: -3.9, s: 0.24, c: "#b49266" },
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
      <ClayBase />
      <CloudSea />
      <FloatingRocks />
    </>
  )
}
