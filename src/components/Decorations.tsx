import { useMemo, useRef } from 'react'
import { type ThreeEvent } from '@react-three/fiber'
import * as THREE from 'three'
import { flatMat, groundHeight, jitter, seeded } from '../lib/terrain'
import { isTap, useHover, useJelly } from '../lib/interaction'
import { emitParticles } from './Particles'
import { CABIN } from '../lib/cabinLayout'
import { POND } from './CabinYard'
import { FOUNTAIN, islandR, occupied } from '../lib/islandLayout'

type V2 = [number, number]

/* ---------------- 石板小徑 ---------------- */

export const PATH_START: V2 = [
  CABIN.x + Math.sin(CABIN.rot) * 1.35,
  CABIN.z + Math.cos(CABIN.rot) * 1.35,
]
export const PATH_END: V2 = [FOUNTAIN.x - 1.75, FOUNTAIN.z - 1.0]

const pebbleGeo = new THREE.SphereGeometry(1, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2)
const PEBBLES = ['#f9c6d8', '#dccbf6', '#fbe9d4', '#c9e1f7', '#f6d3e6', '#e6dcf7']

/** 粉彩色的圓石子小徑（兩三顆並排） */
function StonePath() {
  const stones = useMemo(() => {
    const rnd = seeded(42)
    const n = 15
    const dx = PATH_END[0] - PATH_START[0]
    const dz = PATH_END[1] - PATH_START[1]
    const len = Math.hypot(dx, dz)
    const px = -dz / len
    const pz = dx / len
    const list: { x: number; z: number; s: number; r: number; c: string }[] = []
    for (let i = 0; i < n; i++) {
      const k = i / (n - 1)
      const wiggle = Math.sin(k * Math.PI * 1.6) * 0.45
      const cx = PATH_START[0] + dx * k + px * wiggle
      const cz = PATH_START[1] + dz * k + pz * wiggle
      const cols = i % 2 ? [-0.13, 0.13] : [-0.24, 0, 0.24]
      cols.forEach((o) => {
        const j = (rnd() - 0.5) * 0.05
        if (Math.hypot(cx + px * o - FOUNTAIN.x, cz + pz * o - FOUNTAIN.z) < FOUNTAIN.r + 0.15) return
        list.push({
          x: cx + px * (o + j),
          z: cz + pz * (o + j),
          s: 0.085 + rnd() * 0.03,
          r: rnd() * Math.PI,
          c: PEBBLES[Math.floor(rnd() * PEBBLES.length)],
        })
      })
    }
    return list
  }, [])
  return (
    <>
      {stones.map((st, i) => (
        <mesh
          key={i}
          geometry={pebbleGeo}
          material={flatMat(st.c, 0.6)}
          position={[st.x, groundHeight(st.x, st.z) - 0.005, st.z]}
          rotation={[0, st.r, 0]}
          scale={[st.s * 1.25, st.s * 0.45, st.s]}
        />
      ))}
    </>
  )
}

/* ---------------- 圓潤石頭 ---------------- */

const rockGeo = jitter(new THREE.DodecahedronGeometry(1, 0), 0.22, 9)
const ROCKS: [number, number, number, string][] = [
  [5.3, -0.6, 0.38, '#d8cbd6'],
  [5.0, -0.1, 0.22, '#c9bcc9'],
  [-0.8, 5.4, 0.34, '#d8cbd6'],
  [6.1, -3.9, 0.3, '#cdbfcf'],
  [-5.4, -1.9, 0.42, '#d3c5d1'],
  [-5.0, -2.5, 0.2, '#c4b6c4'],
  [2.2, -1.2, 0.16, '#d8cbd6'],
  [-2.5, 4.4, 0.26, '#cdbfcf'],
]

function Rocks() {
  return (
    <>
      {ROCKS.filter(([x, z]) => !occupied(x, z)).map(([x, z, s, c], i) => (
        <mesh key={i} geometry={rockGeo} material={flatMat(c, 0.9)} position={[x, groundHeight(x, z) + s * 0.35, z]} rotation={[i, i * 2.1, 0]} scale={[s, s * 0.75, s]} />
      ))}
    </>
  )
}

/* ---------------- 小蘑菇（可點擊） ---------------- */

const capGeo = new THREE.SphereGeometry(1, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2)
const stemGeo = new THREE.CylinderGeometry(0.75, 1, 1, 14)
const dotGeo = new THREE.IcosahedronGeometry(1, 2)
const DOTS = [
  [0, 1],
  [0.55, 0.62],
  [-0.6, 0.55],
  [0.1, 0.5],
  [0.62, -0.45],
  [-0.45, -0.55],
].map(([a, b]) => {
  const v = new THREE.Vector3(a, 0.75, b).normalize()
  return [v.x * 1.0, v.y * 1.0, v.z * 1.0] as [number, number, number]
})

const CAPS = ['#ffc2d8', '#f6eef8', '#dccbf6']

function Mushroom({ x, z, s, tilt, cap }: { x: number; z: number; s: number; tilt: number; cap: string }) {
  return (
    <group position={[x, 0, z]} scale={s} rotation={[tilt, 0, tilt * 0.6]}>
      <mesh geometry={stemGeo} material={flatMat('#fff4e8')} position={[0, 0.5, 0]} scale={[0.32, 1, 0.32]} />
      <group position={[0, 0.92, 0]} scale={[0.75, 0.62, 0.75]}>
        <mesh geometry={capGeo} material={flatMat(cap, 0.6)} />
        {DOTS.map((p, i) => (
          <mesh key={i} geometry={dotGeo} material={flatMat(cap === '#f6eef8' ? '#ffc2d8' : '#ffffff')} position={p} scale={[0.12, 0.1, 0.12]} />
        ))}
      </group>
    </group>
  )
}

const MUSHROOM_GROUPS: { x: number; z: number; items: [number, number, number][] }[] = [
  { x: -2.95, z: 1.75, items: [[0, 0, 0.32], [0.3, 0.15, 0.22], [-0.15, 0.3, 0.18]] },
  { x: -3.5, z: -0.4, items: [[0, 0, 0.26], [0.24, 0.16, 0.17], [-0.2, -0.12, 0.14]] },
  { x: -0.8, z: -3.9, items: [[0, 0, 0.24], [-0.22, 0.12, 0.16]] },
  { x: 3.4, z: -2.5, items: [[0, 0, 0.28], [-0.25, 0.2, 0.2]] },
  { x: -4.5, z: -2.3, items: [[0, 0, 0.26], [0.22, -0.2, 0.18]] },
  { x: 0.8, z: 3.1, items: [[0, 0, 0.22], [0.22, 0.12, 0.15]] },
]

function MushroomCluster({ x, z, items }: { x: number; z: number; items: [number, number, number][] }) {
  const { hovered, handlers } = useHover()
  const { ref, trigger } = useJelly(hovered, 0.4, 1.15)
  const y = groundHeight(x, z) - 0.02
  const onClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation()
    if (!isTap(e)) return
    trigger()
    const p = new THREE.Vector3()
    ref.current.getWorldPosition(p)
    p.y += 0.45
    emitParticles({ kind: 'star', position: p, count: 6, colors: ['#ffe066', '#fff4b8', '#ff9ec0'], speed: 0.9, upward: 1.8, drag: 1.2, life: 1.4, size: 0.16, spread: 0.2 })
  }
  return (
    <group ref={ref} position={[x, y, z]} onClick={onClick} {...handlers}>
      {items.map(([dx, dz, s], i) => (
        <Mushroom key={i} x={dx} z={dz} s={s} tilt={(i - 1) * 0.12} cap={CAPS[(i + Math.round(x * 3)) % CAPS.length]} />
      ))}
    </group>
  )
}

/* ---------------- 野花叢 ---------------- */

const FLOWER_PATCHES: V2[] = [
  [-3.15, 0.0], [1.9, 0.9], [0.2, 1.9], [3.4, -0.4], [-0.4, -3.0], [3.0, -2.0],
  [-3.0, -2.8], [-4.6, 1.8], [0.0, 3.7], [3.6, 3.6], [-2.4, 4.0], [5.0, 0.6], [1.6, -4.0],
  [7.6, 3.2], [4.6, 7.6], [-1.4, 8.8], [-8.4, 2.2], [8.8, -4.6], [0.2, -8.6], [-6.8, -6.0], [-1.0, 6.4], [9.4, 1.6],
]
const PETALS = ['#ffb3cc', '#ffd1e0', '#ffffff', '#d4c2ff', '#fff0b3', '#c9e1f7']
const flowerHeadGeo = new THREE.IcosahedronGeometry(1, 2)
const flowerStemGeo = new THREE.CylinderGeometry(0.012, 0.016, 1, 4)

function Flowers() {
  const flowers = useMemo(() => {
    const rnd = seeded(7)
    const list: { x: number; z: number; h: number; c: string; s: number }[] = []
    FLOWER_PATCHES.forEach(([px, pz]) => {
      if (occupied(px, pz, 0.3)) return
      const n = 4 + Math.floor(rnd() * 3)
      const color = PETALS[Math.floor(rnd() * PETALS.length)]
      for (let i = 0; i < n; i++) {
        const a = rnd() * Math.PI * 2
        const r = rnd() * 0.38
        list.push({
          x: px + Math.cos(a) * r,
          z: pz + Math.sin(a) * r,
          h: 0.14 + rnd() * 0.14,
          c: rnd() > 0.75 ? PETALS[Math.floor(rnd() * PETALS.length)] : color,
          s: 0.055 + rnd() * 0.03,
        })
      }
    })
    return list
  }, [])
  return (
    <>
      {flowers.map((f, i) => {
        const y = groundHeight(f.x, f.z)
        return (
          <group key={i} position={[f.x, y, f.z]}>
            <mesh geometry={flowerStemGeo} material={flatMat('#6cbf6a')} position={[0, f.h / 2, 0]} scale={[1, f.h, 1]} />
            <mesh geometry={flowerHeadGeo} material={flatMat(f.c, 0.7)} position={[0, f.h, 0]} scale={[f.s, f.s * 0.6, f.s]} />
            <mesh geometry={flowerHeadGeo} material={flatMat('#ffcf4a', 0.6)} position={[0, f.h + f.s * 0.4, 0]} scale={f.s * 0.4} />
          </group>
        )
      })}
    </>
  )
}

/* ---------------- 小草叢 ---------------- */

const bladeGeo = new THREE.ConeGeometry(0.05, 0.26, 8)

function GrassTufts() {
  const tufts = useMemo(() => {
    const rnd = seeded(99)
    const list: { x: number; z: number; r: number }[] = []
    while (list.length < 70) {
      const a = rnd() * Math.PI * 2
      const r = Math.sqrt(rnd()) * (islandR(a) - 0.6)
      const x = Math.cos(a) * r
      const z = Math.sin(a) * r
      if (Math.hypot(x - CABIN.x, z - CABIN.z) < 2.05) continue
      if (Math.hypot(x - POND.x, z - POND.z) < POND.r + 0.2) continue
      if (occupied(x, z)) continue
      list.push({ x, z, r: rnd() * Math.PI })
    }
    return list
  }, [])
  return (
    <>
      {tufts.map((t, i) => (
        <group key={i} position={[t.x, groundHeight(t.x, t.z), t.z]} rotation={[0, t.r, 0]}>
          {[
            [0, 0, 0],
            [0.07, 0.3, 0.03],
            [-0.06, -0.3, -0.04],
          ].map(([dx, tilt, dz], j) => (
            <mesh key={j} geometry={bladeGeo} material={flatMat(j === 0 ? '#9fd99a' : '#b2e3a8')} position={[dx, 0.12, dz]} rotation={[0, 0, tilt]} />
          ))}
        </group>
      ))}
    </>
  )
}

/* ---------------- 小木牌 ---------------- */

function Signpost() {
  const ref = useRef<THREE.Group>(null!)
  const [x, z] = [PATH_END[0] + 0.55, PATH_END[1] - 0.25]
  return (
    <group ref={ref} position={[x, groundHeight(x, z), z]} rotation={[0, 0.6, 0]}>
      <mesh material={flatMat('#b9784a')} position={[0, 0.3, 0]}>
        <cylinderGeometry args={[0.035, 0.04, 0.6, 6]} />
      </mesh>
      <mesh material={flatMat('#e7ad74')} position={[0, 0.52, 0.03]}>
        <boxGeometry args={[0.46, 0.2, 0.05]} />
      </mesh>
      <mesh material={flatMat('#ff7aa2')} position={[0, 0.52, 0.065]}>
        <octahedronGeometry args={[0.05, 0]} />
      </mesh>
    </group>
  )
}

export function Decorations() {
  return (
    <>
      <StonePath />
      <Rocks />
      {MUSHROOM_GROUPS.filter((g) => !occupied(g.x, g.z)).map((g, i) => (
        <MushroomCluster key={i} {...g} />
      ))}
      <Flowers />
      <GrassTufts />
      <Signpost />
    </>
  )
}
