import { useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame, type ThreeEvent } from '@react-three/fiber'
import { RoundedBox } from '@react-three/drei'
import * as THREE from 'three'
import { flatMat, groundHeight, jitter, seeded } from '../lib/terrain'
import { isTap, useHover, useJelly } from '../lib/interaction'
import { showToast } from '../lib/store'
import { sceneState } from '../lib/state'
import { emitParticles } from './Particles'
import { CABIN, cabinPoint } from '../lib/cabinLayout'
import { CABIN_POND } from '../lib/islandLayout'
import { TREES } from './Trees'

/* 小屋周圍的庭院：信箱、圍籬、花叢、小水池、落葉 */

const FENCE_R = 1.85
/** 小池塘（小島座標） */
export const POND = { x: CABIN_POND.x, z: CABIN_POND.z, r: 0.58 }
/** 小屋 + 圍籬一起當成角色要繞開的範圍 */
export const YARD_R = 1.55

const ground = (p: THREE.Vector3) => groundHeight(p.x, p.z)

/* ---------------- 信箱 ---------------- */

const LETTERS = ['💌 收到一封信：今天也要開心喔！', '💌 小兔子說：謝謝你的胡蘿蔔～', '💌 森林通知：今晚會有好多螢火蟲 ✨', '💌 狐狸寫著：一起去野餐吧！', '💌 是一張粉紅色的明信片 🌸']
// 半圓柱（凸面朝上、軸向前後），當作信箱圓頂
const archGeo = new THREE.CylinderGeometry(1, 1, 1, 12, 1, false, -Math.PI / 2, Math.PI)

function Mailbox() {
  const p = useMemo(() => cabinPoint(0.88, 1.42), [])
  const { hovered, handlers } = useHover()
  const { ref, trigger } = useJelly(hovered, 0.35, 1.1)
  const flag = useRef<THREE.Group>(null!)
  const flagUp = useRef(0)
  const count = useRef(0)

  useFrame((_, dt) => {
    flagUp.current = Math.max(0, flagUp.current - dt * 0.25)
    const target = flagUp.current > 0 ? -Math.PI / 2 : 0
    flag.current.rotation.z = THREE.MathUtils.damp(flag.current.rotation.z, target, 8, dt)
  })

  const onClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation()
    if (!isTap(e)) return
    trigger()
    flagUp.current = 1
    const top = new THREE.Vector3()
    ref.current.getWorldPosition(top)
    top.y += 0.7
    emitParticles({ kind: 'heart', position: top, count: 6, colors: ['#ff6f9c', '#ff9ec0', '#ffc2d6'], speed: 0.6, upward: 1.6, drag: 1, life: 1.8, size: 0.2, spread: 0.12 })
    showToast(LETTERS[count.current++ % LETTERS.length], 2800)
  }

  return (
    <group position={[p.x, ground(p) - 0.02, p.z]} rotation={[0, CABIN.rot + 0.25, 0]}>
      <group ref={ref} onClick={onClick} {...handlers}>
        {/* 柱子 */}
        <mesh material={flatMat('#fff6f8')} position={[0, 0.25, 0]}>
          <boxGeometry args={[0.06, 0.5, 0.06]} />
        </mesh>
        {/* 信箱本體 + 圓頂 */}
        <mesh material={flatMat('#a9e2d2', 0.6)} position={[0, 0.56, 0]}>
          <boxGeometry args={[0.2, 0.14, 0.3]} />
        </mesh>
        <mesh geometry={archGeo} material={flatMat('#a9e2d2', 0.6)} position={[0, 0.63, 0]} rotation={[-Math.PI / 2, 0, 0]} scale={[0.1, 0.3, 0.1]} />
        {/* 正面小門 + 愛心 */}
        <mesh material={flatMat('#fff6f8')} position={[0, 0.6, 0.152]}>
          <boxGeometry args={[0.15, 0.17, 0.01]} />
        </mesh>
        <mesh material={flatMat('#ff7aa2', 0.5)} position={[0, 0.6, 0.162]} rotation={[0, 0, Math.PI / 4]}>
          <boxGeometry args={[0.045, 0.045, 0.01]} />
        </mesh>
        {/* 旗子：收到信時會舉起來 */}
        <group ref={flag} position={[0.105, 0.56, -0.08]}>
          <mesh material={flatMat('#ff6f8f', 0.5)} position={[0, 0.1, 0]}>
            <boxGeometry args={[0.015, 0.2, 0.02]} />
          </mesh>
          <mesh material={flatMat('#ff6f8f', 0.5)} position={[0, 0.18, 0.05]}>
            <boxGeometry args={[0.015, 0.07, 0.09]} />
          </mesh>
        </group>
      </group>
    </group>
  )
}

/* ---------------- 粉白小圍籬 ---------------- */

const tipGeo = new THREE.ConeGeometry(0.04, 0.07, 12)

/** 前院兩側的小段圍籬（本地座標的起點、終點） */
const FENCE_SEGMENTS: [number, number, number, number][] = [
  [0.62, 2.0, 1.75, 1.62],
  [-0.62, 2.0, -1.55, 1.85],
]

/** 讓角色繞開圍籬與信箱的小圓圈（小島座標） */
export const YARD_OBSTACLES = (() => {
  const list: { x: number; z: number; r: number }[] = []
  FENCE_SEGMENTS.forEach(([x0, z0, x1, z1]) => {
    for (let k = 0; k <= 2; k++) {
      const p = cabinPoint(x0 + ((x1 - x0) * k) / 2, z0 + ((z1 - z0) * k) / 2)
      list.push({ x: p.x, z: p.z, r: 0.32 })
    }
  })
  const m = cabinPoint(0.88, 1.42)
  list.push({ x: m.x, z: m.z, r: 0.22 })
  return list
})()

function Fence() {
  const { pickets, rails } = useMemo(() => {
    const pickets: { x: number; y: number; z: number; ry: number }[] = []
    const rails: { x: number; y: number; z: number; len: number; ry: number }[] = []
    FENCE_SEGMENTS.forEach(([x0, z0, x1, z1]) => {
      const a = cabinPoint(x0, z0)
      const b = cabinPoint(x1, z1)
      const len = Math.hypot(b.x - a.x, b.z - a.z)
      const ry = Math.atan2(-(b.z - a.z), b.x - a.x)
      const n = Math.max(2, Math.round(len / 0.17))
      for (let i = 0; i <= n; i++) {
        const x = a.x + ((b.x - a.x) * i) / n
        const z = a.z + ((b.z - a.z) * i) / n
        pickets.push({ x, y: groundHeight(x, z), z, ry })
      }
      const mx = (a.x + b.x) / 2
      const mz = (a.z + b.z) / 2
      rails.push({ x: mx, y: Math.min(groundHeight(a.x, a.z), groundHeight(b.x, b.z), groundHeight(mx, mz)), z: mz, len: len + 0.06, ry })
    })
    return { pickets, rails }
  }, [])
  return (
    <>
      {pickets.map((p, i) => (
        <group key={i} position={[p.x, p.y, p.z]} rotation={[0, p.ry, 0]}>
          <RoundedBox args={[0.085, 0.36, 0.045]} radius={0.02} smoothness={2} material={flatMat(i % 3 === 1 ? '#fbe3ec' : '#fff6fa', 0.7)} position={[0, 0.16, 0]} />
          <mesh geometry={tipGeo} material={flatMat(i % 3 === 1 ? '#fbe3ec' : '#fff6fa', 0.7)} position={[0, 0.36, 0]} scale={[1.1, 1, 0.55]} />
        </group>
      ))}
      {rails.map((r, i) =>
        [0.1, 0.24].map((h) => (
          <RoundedBox key={`${i}-${h}`} args={[r.len, 0.045, 0.03]} radius={0.015} smoothness={2} material={flatMat('#f6d3e1', 0.7)} position={[r.x, r.y + h, r.z]} rotation={[0, r.ry, 0]} />
        )),
      )}
    </>
  )
}

/* ---------------- 開花小樹叢 ---------------- */

const bushGeo = new THREE.IcosahedronGeometry(1, 2)
const blossomGeo = new THREE.IcosahedronGeometry(1, 0)
const BUSHES: { lx: number; lz: number; s: number; leaf: string; flower: string }[] = [
  { lx: -1.32, lz: 0.72, s: 0.3, leaf: '#9fdcaa', flower: '#ff8fb1' },
  { lx: 1.3, lz: 0.7, s: 0.28, leaf: '#a8e2b4', flower: '#ffffff' },
  { lx: -1.38, lz: -0.55, s: 0.26, leaf: '#9fdcaa', flower: '#d6c4ff' },
  { lx: 1.36, lz: -0.6, s: 0.27, leaf: '#a8e2b4', flower: '#ffb38a' },
  { lx: 0.2, lz: -1.32, s: 0.3, leaf: '#9fdcaa', flower: '#ff8fb1' },
]

function Bush({ lx, lz, s, leaf, flower, seed }: (typeof BUSHES)[number] & { seed: number }) {
  const p = useMemo(() => cabinPoint(lx, lz), [lx, lz])
  const { hovered, handlers } = useHover()
  const { ref, trigger } = useJelly(hovered, 0.4, 1.1)
  const dots = useMemo(() => {
    const rnd = seeded(seed)
    return Array.from({ length: 9 }, () => {
      const a = rnd() * Math.PI * 2
      const up = 0.15 + rnd() * 0.8
      const v = new THREE.Vector3(Math.cos(a), up, Math.sin(a)).normalize().multiplyScalar(0.98)
      return [v.x, v.y * 0.8 + 0.55, v.z] as [number, number, number]
    })
  }, [seed])
  const onClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation()
    if (!isTap(e)) return
    trigger()
    const w = new THREE.Vector3()
    ref.current.getWorldPosition(w)
    w.y += s * 1.3
    emitParticles({ kind: 'leaf', position: w, count: 8, colors: [flower, '#ffffff', leaf], speed: 1, upward: 1.3, gravity: 1.2, drag: 1.5, life: 2, size: 0.16, spread: 0.3, sway: 1 })
  }
  return (
    <group position={[p.x, ground(p) - 0.04, p.z]} scale={s}>
    <group ref={ref} onClick={onClick} {...handlers}>
      <mesh geometry={bushGeo} material={flatMat(leaf)} position={[0, 0.55, 0]} scale={[1, 0.8, 1]} />
      <mesh geometry={bushGeo} material={flatMat(leaf)} position={[0.55, 0.35, 0.2]} scale={0.6} />
      <mesh geometry={bushGeo} material={flatMat(leaf)} position={[-0.5, 0.35, -0.15]} scale={0.6} />
      {dots.map((d, i) => (
        <mesh key={i} geometry={blossomGeo} material={flatMat(flower, 0.6)} position={d} scale={0.15} />
      ))}
    </group>
    </group>
  )
}

/* ---------------- 小水池 ---------------- */

const pondStoneGeo = jitter(new THREE.DodecahedronGeometry(1, 0), 0.25, 21)
const padGeo = new THREE.CylinderGeometry(1, 1, 0.1, 14, 1, false, 0.35, Math.PI * 2 - 0.7)
const STONE_COLORS = ['#e9dbe6', '#d9cbe0', '#f2e1e6', '#dfd2ea']
const PADS: { a: number; d: number; s: number; flower?: string }[] = [
  { a: 0.6, d: 0.26, s: 0.13, flower: '#ff9ec0' },
  { a: 2.6, d: 0.3, s: 0.1 },
  { a: 4.3, d: 0.18, s: 0.11, flower: '#ffffff' },
]

function Pond() {
  const { hovered, handlers } = useHover()
  const pads = useRef<THREE.Group>(null!)
  const ripples = useRef<THREE.Mesh[]>([])
  const rippleT = useRef([10, 10, 10])
  const rippleMats = useMemo(
    () => [0, 1, 2].map(() => new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0, depthWrite: false })),
    [],
  )
  const water = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#a6e3f7',
        roughness: 0.15,
        metalness: 0.05,
        transparent: true,
        opacity: 0.88,
        emissive: new THREE.Color('#c4f0ff'),
        emissiveIntensity: 0.1,
      }),
    [],
  )
  const { stones, waterY, baseY } = useMemo(() => {
    const rnd = seeded(5)
    const n = 13
    const stones: { x: number; y: number; z: number; s: number; c: string; r: number }[] = []
    let maxY = -Infinity
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + rnd() * 0.2
      const x = POND.x + Math.cos(a) * POND.r
      const z = POND.z + Math.sin(a) * POND.r
      const y = groundHeight(x, z)
      maxY = Math.max(maxY, y)
      stones.push({ x, y, z, s: 0.1 + rnd() * 0.06, c: STONE_COLORS[i % STONE_COLORS.length], r: rnd() * 3 })
    }
    return { stones, waterY: maxY + 0.025, baseY: groundHeight(POND.x, POND.z) }
  }, [])

  useFrame(({ clock }, dt) => {
    const t = clock.elapsedTime
    water.emissiveIntensity = (hovered ? 0.3 : 0.1) + sceneState.nums.glow * 0.25
    pads.current.children.forEach((c, i) => {
      c.position.y = waterY + 0.008 + Math.sin(t * 1.6 + i * 2) * 0.006
      c.rotation.y = Math.sin(t * 0.4 + i) * 0.2
    })
    for (let i = 0; i < 3; i++) {
      rippleT.current[i] += dt
      const k = rippleT.current[i] / 1.2
      const m = ripples.current[i]
      if (!m) continue
      m.visible = k < 1
      m.scale.setScalar(0.05 + k * 0.5)
      rippleMats[i].opacity = (1 - k) * 0.8
    }
  })

  const onClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation()
    if (!isTap(e)) return
    rippleT.current = [0, -0.25, -0.5]
    const w = e.point.clone()
    emitParticles({ kind: 'ball', position: w, count: 7, colors: ['#bfeaff', '#e6f8ff', '#9fd8f5'], speed: 0.8, upward: 2.2, gravity: 7, drag: 0.4, life: 1, size: 0.08, spread: 0.08, floor: w.y })
  }

  return (
    <group>
      {/* 池底 */}
      <mesh material={flatMat('#8fd0e8')} position={[POND.x, (baseY + waterY) / 2 - 0.02, POND.z]}>
        <cylinderGeometry args={[POND.r + 0.02, POND.r - 0.05, Math.max(0.04, waterY - baseY + 0.02), 20]} />
      </mesh>
      <mesh material={water} position={[POND.x, waterY, POND.z]} rotation={[-Math.PI / 2, 0, 0]} onClick={onClick} {...handlers}>
        <circleGeometry args={[POND.r + 0.02, 24]} />
      </mesh>
      {[0, 1, 2].map((i) => (
        <mesh
          key={i}
          ref={(m) => {
            if (m) ripples.current[i] = m
          }}
          material={rippleMats[i]}
          position={[POND.x, waterY + 0.012, POND.z]}
          rotation={[-Math.PI / 2, 0, 0]}
          visible={false}
        >
          <ringGeometry args={[0.85, 1, 24]} />
        </mesh>
      ))}
      <group ref={pads}>
        {PADS.map((p, i) => (
          <group key={i} position={[POND.x + Math.cos(p.a) * p.d, waterY, POND.z + Math.sin(p.a) * p.d]}>
            <mesh geometry={padGeo} material={flatMat('#8fd69a')} scale={[p.s, 0.25, p.s]} />
            {p.flower &&
              [0, 1, 2, 3, 4].map((j) => (
                <mesh key={j} geometry={blossomGeo} material={flatMat(p.flower!, 0.6)} position={[Math.cos(j * 1.256) * 0.03, 0.035, Math.sin(j * 1.256) * 0.03]} scale={[0.03, 0.022, 0.03]} />
              ))}
            {p.flower && <mesh geometry={blossomGeo} material={flatMat('#ffe08a', 0.5)} position={[0, 0.05, 0]} scale={0.015} />}
          </group>
        ))}
      </group>
      {stones.map((s, i) => (
        <mesh key={i} geometry={pondStoneGeo} material={flatMat(s.c, 0.9)} position={[s.x, s.y + s.s * 0.3, s.z]} rotation={[s.r, s.r * 2, 0]} scale={[s.s * 1.2, s.s * 0.7, s.s]} />
      ))}
    </group>
  )
}

/* ---------------- 落葉 ---------------- */

const leafGeo = new THREE.OctahedronGeometry(1, 0)
leafGeo.scale(1, 0.12, 0.55)
const LEAF_COLORS = ['#ffb3c8', '#ffcfb3', '#fff0b0', '#b5ecd6', '#d6c4ff', '#ff9fbf']

function FallenLeaves() {
  const mesh = useRef<THREE.InstancedMesh>(null!)
  const leaves = useMemo(() => {
    const rnd = seeded(31)
    const list: { x: number; z: number; r: number; s: number; c: string }[] = []
    const tryAdd = (x: number, z: number) => {
      if (Math.hypot(x - POND.x, z - POND.z) < POND.r + 0.15) return
      if (Math.hypot(x - CABIN.x, z - CABIN.z) < 1.25) return
      if (Math.hypot(x, z) > 5.8) return
      list.push({ x, z, r: rnd() * Math.PI * 2, s: 0.06 + rnd() * 0.04, c: LEAF_COLORS[Math.floor(rnd() * LEAF_COLORS.length)] })
    }
    // 小屋四周
    for (let i = 0; i < 26; i++) {
      const a = rnd() * Math.PI * 2
      const d = 1.35 + rnd() * 1.4
      tryAdd(CABIN.x + Math.cos(a) * d, CABIN.z + Math.sin(a) * d)
    }
    // 每棵樹下
    TREES.forEach((t) => {
      for (let i = 0; i < 5; i++) {
        const a = rnd() * Math.PI * 2
        const d = 0.25 + rnd() * 0.75 * t.s
        tryAdd(t.x + Math.cos(a) * d, t.z + Math.sin(a) * d)
      }
    })
    return list
  }, [])

  useLayoutEffect(() => {
    const m = new THREE.Matrix4()
    const q = new THREE.Quaternion()
    const e = new THREE.Euler()
    const c = new THREE.Color()
    leaves.forEach((l, i) => {
      e.set((Math.sin(l.r * 3) * 0.2), l.r, Math.cos(l.r * 5) * 0.2)
      q.setFromEuler(e)
      m.compose(new THREE.Vector3(l.x, groundHeight(l.x, l.z) + 0.012, l.z), q, new THREE.Vector3(l.s, l.s, l.s))
      mesh.current.setMatrixAt(i, m)
      mesh.current.setColorAt(i, c.set(l.c))
    })
    mesh.current.instanceMatrix.needsUpdate = true
    if (mesh.current.instanceColor) mesh.current.instanceColor.needsUpdate = true
  }, [leaves])

  return <instancedMesh ref={mesh} args={[leafGeo, flatMat('#ffffff'), leaves.length]} receiveShadow />
}

/* ---------------- 小屋邊的花 ---------------- */

const tulipGeo = new THREE.CylinderGeometry(1, 0.6, 1, 5)
const stemGeo = new THREE.CylinderGeometry(0.012, 0.015, 1, 4)
const TULIP_COLORS = ['#ff8fb1', '#ffffff', '#d6c4ff', '#ffb38a', '#ffe08a', '#ffc2d6']

function YardFlowers() {
  const flowers = useMemo(() => {
    const rnd = seeded(77)
    const list: { x: number; z: number; h: number; c: string }[] = []
    // 沿著圍籬內側種一排、門前兩側各一叢
    for (let i = 0; i < 22; i++) {
      const a = THREE.MathUtils.degToRad(80 + rnd() * 200)
      const d = FENCE_R - 0.18 - rnd() * 0.12
      const p = cabinPoint(Math.sin(a) * d, Math.cos(a) * d)
      list.push({ x: p.x, z: p.z, h: 0.12 + rnd() * 0.1, c: TULIP_COLORS[Math.floor(rnd() * TULIP_COLORS.length)] })
    }
    ;[
      [-0.6, 1.25],
      [0.45, 1.6],
      [-1.4, 1.55],
    ].forEach(([lx, lz]) => {
      for (let i = 0; i < 5; i++) {
        const p = cabinPoint(lx + (rnd() - 0.5) * 0.35, lz + (rnd() - 0.5) * 0.3)
        list.push({ x: p.x, z: p.z, h: 0.12 + rnd() * 0.1, c: TULIP_COLORS[Math.floor(rnd() * TULIP_COLORS.length)] })
      }
    })
    return list
  }, [])
  return (
    <>
      {flowers.map((f, i) => (
        <group key={i} position={[f.x, groundHeight(f.x, f.z), f.z]}>
          <mesh geometry={stemGeo} material={flatMat('#7fcf7a')} position={[0, f.h / 2, 0]} scale={[1, f.h, 1]} />
          <mesh geometry={tulipGeo} material={flatMat(f.c, 0.6)} position={[0, f.h + 0.025, 0]} scale={[0.035, 0.06, 0.035]} />
        </group>
      ))}
    </>
  )
}

export function CabinYard() {
  return (
    <>
      <Mailbox />
      <Fence />
      {BUSHES.map((b, i) => (
        <Bush key={i} {...b} seed={i * 13 + 1} />
      ))}
      <Pond />
      <YardFlowers />
      <FallenLeaves />
    </>
  )
}
