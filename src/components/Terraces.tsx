import { useMemo, useRef } from 'react'
import { useFrame, type ThreeEvent } from '@react-three/fiber'
import * as THREE from 'three'
import { flatMat, groundHeight, seeded } from '../lib/terrain'
import { isTap, useHover, useJelly } from '../lib/interaction'
import { showToast } from '../lib/store'
import { FOUNTAIN, STAIRS, shorePoint, TIER1_ROUTE, TIER2_ROUTE, TIER_STAIRS, stairEnds, stairStep, tierLevels, type TierStair } from '../lib/islandLayout'
import { BAKERY_D, bakeryPoint } from '../lib/bakeryLayout'
import { CAFE_D, cafePoint } from '../lib/cafeLayout'
import { emitParticles } from './Particles'

const ball = new THREE.SphereGeometry(1, 18, 12)
const pebbleGeo = new THREE.SphereGeometry(1, 14, 7, 0, Math.PI * 2, 0, Math.PI / 2)
const STONES = ['#f1e8ee', '#e6dcea', '#f6ece4', '#e9e1f1']

/* ---------------- 台地之間的石階 ---------------- */

/** 石階每一階的頂端高度（小人物也用這個高度站在台階上） */
export function stairStepHeight(s: TierStair, k: number) {
  const i = Math.min(s.steps - 1, Math.max(0, Math.floor(k * s.steps)))
  const kk = i / s.steps
  return groundHeight(s.T[0] + (s.B[0] - s.T[0]) * kk, s.T[1] + (s.B[1] - s.T[1]) * kk)
}

function StoneStair({ s }: { s: TierStair }) {
  const steps = useMemo(() => {
    const dx = s.B[0] - s.T[0]
    const dz = s.B[1] - s.T[1]
    const len = Math.hypot(dx, dz)
    const rotY = -Math.atan2(dz, dx)
    return Array.from({ length: s.steps }, (_, i) => {
      const k0 = i / s.steps
      const k1 = (i + 1) / s.steps
      const top = stairStepHeight(s, k0 + 0.001)
      const low = groundHeight(s.T[0] + dx * k1, s.T[1] + dz * k1)
      const h = top - low + 0.22
      const kc = (k0 + k1) / 2
      return { x: s.T[0] + dx * kc, z: s.T[1] + dz * kc, y: top - h / 2 + 0.03, h, depth: len / s.steps + 0.03, rotY, i }
    })
  }, [s])
  return (
    <group>
      {steps.map((st) => (
        <group key={st.i} position={[st.x, st.y, st.z]} rotation={[0, st.rotY, 0]}>
          <mesh material={flatMat(STONES[st.i % STONES.length], 0.9)}>
            <boxGeometry args={[st.depth, st.h, s.hw * 2 - 0.08]} />
          </mesh>
          {/* 兩側矮矮的石欄 */}
          {[-1, 1].map((sd) => (
            <mesh key={sd} material={flatMat('#d9cbd6', 0.9)} position={[0, 0.08, sd * (s.hw - 0.02)]}>
              <boxGeometry args={[st.depth + 0.01, st.h + 0.16, 0.12]} />
            </mesh>
          ))}
        </group>
      ))}
      {/* 階梯兩端的小石柱 + 圓球 */}
      {[s.T, s.B].map(([x, z], j) => {
        const dx = s.B[0] - s.T[0]
        const dz = s.B[1] - s.T[1]
        const len = Math.hypot(dx, dz)
        const px = -dz / len
        const pz = dx / len
        return [-1, 1].map((sd) => {
          const cx = x + px * sd * (s.hw + 0.05) - (j ? -dx / len : dx / len) * 0.1
          const cz = z + pz * sd * (s.hw + 0.05) - (j ? -dz / len : dz / len) * 0.1
          const y = j ? groundHeight(cx, cz) : stairStepHeight(s, 0.001)
          return (
            <group key={`${j}${sd}`} position={[cx, y, cz]}>
              <mesh material={flatMat('#e3d6e0', 0.9)} position={[0, 0.18, 0]}>
                <cylinderGeometry args={[0.09, 0.11, 0.36, 10]} />
              </mesh>
              <mesh geometry={ball} material={flatMat('#f7c9da', 0.7)} position={[0, 0.41, 0]} scale={0.08} />
            </group>
          )
        })
      })}
    </group>
  )
}

export function TierStairs() {
  return (
    <>
      {TIER_STAIRS.map((s) => (
        <StoneStair key={s.id} s={s} />
      ))}
    </>
  )
}

/* ---------------- 小石子路徑 ---------------- */

const PEBBLES = ['#f9c6d8', '#dccbf6', '#fbe9d4', '#c9e1f7', '#f6d3e6', '#e6dcf7']

/** 各層的小路（依照折線點鋪石子） */
const PATHS: [number, number][][] = (() => {
  const church = stairEnds(TIER_STAIRS[1])
  const upper = stairEnds(TIER_STAIRS[0])
  const bakeryFront = bakeryPoint(0, BAKERY_D / 2 + 0.75)
  const cafeFront = cafePoint(0, CAFE_D / 2 + 0.75)
  return [
    // 第 1 層：石階上來 → 風車門口
    [upper.top, ...TIER1_ROUTE.slice(1)],
    // 第 2 層：風車石階下來 → 沿著台地 → 教堂門口 → 往下的石階
    [upper.bottom, ...TIER2_ROUTE.slice(1, 5), church.top],
    // 第 3 層：教堂石階下來 → 噴水池
    [church.bottom, [1.5, -1.8], [FOUNTAIN.x + 0.3, FOUNTAIN.z - 1.3]],
    // 噴水池 → 麵包店
    [[FOUNTAIN.x - 1.2, FOUNTAIN.z + 0.9], [-1.0, 5.6], [bakeryFront.x, bakeryFront.z]],
    // 噴水池 → 咖啡店
    [[FOUNTAIN.x + 1.3, FOUNTAIN.z - 0.4], [4.8, 0.9], [cafeFront.x, cafeFront.z]],
    // 噴水池 → 海邊的木階梯
    [[FOUNTAIN.x + 1.35, FOUNTAIN.z + 0.5], [6.4, 3.9], [9.6, 4.9], shorePoint(STAIRS.land - 0.3)],
  ]
})()

export function Paths() {
  const stones = useMemo(() => {
    const rnd = seeded(77)
    const list: { x: number; y: number; z: number; s: number; r: number; c: string }[] = []
    PATHS.forEach((pts) => {
      for (let p = 0; p < pts.length - 1; p++) {
        const [ax, az] = pts[p]
        const [bx, bz] = pts[p + 1]
        const dx = bx - ax
        const dz = bz - az
        const len = Math.hypot(dx, dz)
        const px = -dz / len
        const pz = dx / len
        const n = Math.max(2, Math.round(len / 0.36))
        for (let i = 0; i < n; i++) {
          const k = i / n
          const wiggle = Math.sin((p + k) * 2.3) * 0.12
          const cx = ax + dx * k + px * wiggle
          const cz = az + dz * k + pz * wiggle
          const cols = i % 2 ? [-0.12, 0.12] : [-0.22, 0, 0.22]
          cols.forEach((o) => {
            const x = cx + px * (o + (rnd() - 0.5) * 0.05)
            const z = cz + pz * (o + (rnd() - 0.5) * 0.05)
            // 不要鋪在噴水池裡、石階上、斷崖邊
            if (Math.hypot(x - FOUNTAIN.x, z - FOUNTAIN.z) < FOUNTAIN.r + 0.15) return
            if (stairStep(x, z)) return
            const { l2, l1 } = tierLevels(x, z)
            if ((l2 > 0.05 && l2 < 0.95) || (l1 > 0.05 && l1 < 0.95)) return
            list.push({ x, y: groundHeight(x, z), z, s: 0.08 + rnd() * 0.03, r: rnd() * Math.PI, c: PEBBLES[Math.floor(rnd() * PEBBLES.length)] })
          })
        }
      }
    })
    return list
  }, [])
  return (
    <>
      {stones.map((st, i) => (
        <mesh key={i} geometry={pebbleGeo} material={flatMat(st.c, 0.6)} position={[st.x, st.y - 0.005, st.z]} rotation={[0, st.r, 0]} scale={[st.s * 1.25, st.s * 0.45, st.s]} />
      ))}
    </>
  )
}

/* ---------------- 景觀噴水池 ---------------- */

const basinGeo = new THREE.LatheGeometry(
  [
    [0.0, 0.04],
    [0.94, 0.04],
    [0.94, 0.34],
    [1.0, 0.4],
    [1.1, 0.4],
    [1.17, 0.33],
    [1.17, 0.08],
    [1.12, 0.0],
  ].map(([r, y]) => new THREE.Vector2(r, y)),
  48,
)
const bowlGeo = new THREE.LatheGeometry(
  [
    [0.0, -0.12],
    [0.16, -0.1],
    [0.4, 0.0],
    [0.46, 0.06],
    [0.42, 0.07],
    [0.18, 0.0],
    [0.0, 0.0],
  ].map(([r, y]) => new THREE.Vector2(r, y)),
  36,
)

export function Fountain() {
  const { hovered, handlers } = useHover()
  const { ref, trigger } = useJelly(hovered, 0.08, 1.03)
  const y = groundHeight(FOUNTAIN.x, FOUNTAIN.z)
  const water = useMemo(() => new THREE.MeshStandardMaterial({ color: '#9fdcf5', roughness: 0.15, emissive: new THREE.Color('#bfeaff'), emissiveIntensity: 0.25 }), [])
  const curtain = useMemo(() => new THREE.MeshStandardMaterial({ color: '#d6f4ff', transparent: true, opacity: 0.45, roughness: 0.1, depthWrite: false, side: THREE.DoubleSide }), [])
  const ripples = useRef<THREE.Mesh[]>([])
  const timer = useRef(0)
  const boost = useRef(0)
  const top = useMemo(() => new THREE.Vector3(FOUNTAIN.x, y + 1.22, FOUNTAIN.z), [y])

  useFrame(({ clock }, rawDt) => {
    const dt = Math.min(rawDt, 0.05)
    const t = clock.elapsedTime
    boost.current = Math.max(0, boost.current - dt)
    timer.current -= dt
    if (timer.current <= 0) {
      timer.current = 0.07
      const big = boost.current > 0
      // 頂端往上噴、四散落下的水珠
      emitParticles({ kind: 'ball', position: top, count: big ? 5 : 2, colors: ['#ffffff', '#d6f4ff', '#a8e4ff'], speed: big ? 0.9 : 0.55, upward: big ? 3.4 : 2.3, gravity: 5, drag: 0.2, life: 1.0, size: 0.05, spread: 0.03 })
      // 中間的水盤邊緣滴下來的水
      const a = t * 7
      emitParticles({ kind: 'ball', position: new THREE.Vector3(FOUNTAIN.x + Math.cos(a) * 0.46, y + 0.72, FOUNTAIN.z + Math.sin(a) * 0.46), count: 1, colors: ['#e6f8ff', '#bfeaff'], speed: 0.15, upward: 0.1, gravity: 4, life: 0.45, size: 0.035, spread: 0.02 })
    }
    curtain.opacity = 0.35 + Math.sin(t * 6) * 0.08
    ripples.current.forEach((m, i) => {
      const k = ((t * 0.6 + i / 3) % 1)
      const s = 0.25 + k * 0.65
      m.scale.set(s, s, 1)
      ;(m.material as THREE.MeshBasicMaterial).opacity = 0.55 * (1 - k)
    })
  })

  const onClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation()
    if (!isTap(e)) return
    trigger()
    boost.current = 1.6
    emitParticles({ kind: 'star', position: top.clone().add(new THREE.Vector3(0, 0.4, 0)), count: 8, colors: ['#ffe066', '#bfeaff', '#ffffff'], speed: 0.9, upward: 1.6, life: 1.6, size: 0.18, spread: 0.3 })
    showToast('⛲ 噴水池好涼快～許個願吧！')
  }

  return (
    <group position={[FOUNTAIN.x, y - 0.02, FOUNTAIN.z]} onClick={onClick} {...handlers}>
      <group ref={ref}>
        {/* 水池周圍的石板地 */}
        <mesh material={flatMat('#efe4dc', 0.95)} position={[0, 0.01, 0]}>
          <cylinderGeometry args={[1.55, 1.6, 0.04, 40]} />
        </mesh>
        <mesh geometry={basinGeo} material={flatMat('#f1e6ee', 0.8)} />
        <mesh material={flatMat('#f7c9da', 0.7)} position={[0, 0.4, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[1.05, 0.045, 8, 48]} />
        </mesh>
        <mesh material={water} position={[0, 0.3, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[0.94, 40]} />
        </mesh>
        {[0, 1, 2].map((i) => (
          <mesh
            key={i}
            ref={(m) => {
              if (m) ripples.current[i] = m
            }}
            position={[0, 0.31, 0]}
            rotation={[-Math.PI / 2, 0, 0]}
          >
            <ringGeometry args={[0.85, 0.9, 40]} />
            <meshBasicMaterial color="#ffffff" transparent opacity={0.5} depthWrite={false} />
          </mesh>
        ))}
        {/* 中央的柱子與兩層水盤 */}
        <mesh material={flatMat('#efe4ec', 0.8)} position={[0, 0.5, 0]}>
          <cylinderGeometry args={[0.1, 0.15, 0.5, 16]} />
        </mesh>
        <mesh geometry={bowlGeo} material={flatMat('#f1e6ee', 0.8)} position={[0, 0.78, 0]} />
        <mesh material={water} position={[0, 0.82, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[0.4, 28]} />
        </mesh>
        <mesh material={flatMat('#efe4ec', 0.8)} position={[0, 0.98, 0]}>
          <cylinderGeometry args={[0.05, 0.08, 0.32, 12]} />
        </mesh>
        <mesh geometry={bowlGeo} material={flatMat('#f1e6ee', 0.8)} position={[0, 1.12, 0]} scale={0.5} />
        <mesh geometry={ball} material={flatMat('#f7c9da', 0.6)} position={[0, 1.18, 0]} scale={0.05} />
        {/* 從水盤邊緣流下的薄薄水簾 */}
        <mesh material={curtain} position={[0, 0.58, 0]}>
          <cylinderGeometry args={[0.47, 0.62, 0.26, 32, 1, true]} />
        </mesh>
        <mesh material={curtain} position={[0, 0.98, 0]}>
          <cylinderGeometry args={[0.24, 0.36, 0.16, 24, 1, true]} />
        </mesh>
      </group>
    </group>
  )
}

/* ---------------- 小木椅（可以坐） ---------------- */

export function Bench({ x, z, rot, onSit }: { x: number; z: number; rot: number; onSit: () => void }) {
  const { hovered, handlers } = useHover()
  const { ref, trigger } = useJelly(hovered, 0.15, 1.05)
  const y = groundHeight(x, z)
  const wood = flatMat('#e2ae78', 0.8)
  const dark = flatMat('#b9834f', 0.8)
  const onClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation()
    if (!isTap(e)) return
    trigger()
    onSit()
  }
  return (
    <group position={[x, y, z]} rotation={[0, rot, 0]} onClick={onClick} {...handlers}>
      <group ref={ref}>
        {/* 椅面三片木條 */}
        {[-0.1, 0, 0.1].map((dz) => (
          <mesh key={dz} material={wood} position={[0, 0.32, dz]}>
            <boxGeometry args={[0.95, 0.04, 0.085]} />
          </mesh>
        ))}
        {/* 椅背 */}
        {[0.44, 0.56].map((yy) => (
          <mesh key={yy} material={wood} position={[0, yy, -0.16]} rotation={[-0.15, 0, 0]}>
            <boxGeometry args={[0.95, 0.07, 0.04]} />
          </mesh>
        ))}
        {/* 椅腳與扶手 */}
        {[-1, 1].map((s) => (
          <group key={s} position={[s * 0.42, 0, 0]}>
            <mesh material={dark} position={[0, 0.16, 0.1]}>
              <boxGeometry args={[0.05, 0.32, 0.05]} />
            </mesh>
            <mesh material={dark} position={[0, 0.3, -0.14]}>
              <boxGeometry args={[0.05, 0.6, 0.05]} />
            </mesh>
            <mesh material={dark} position={[0, 0.42, -0.02]}>
              <boxGeometry args={[0.05, 0.04, 0.28]} />
            </mesh>
          </group>
        ))}
        {/* 椅子旁的小花盆 */}
        <group position={[0.68, 0, 0.02]}>
          <mesh material={flatMat('#f7b9c9', 0.8)} position={[0, 0.08, 0]}>
            <cylinderGeometry args={[0.08, 0.06, 0.16, 12]} />
          </mesh>
          <mesh geometry={ball} material={flatMat('#a8e2b4', 0.9)} position={[0, 0.22, 0]} scale={0.1} />
          <mesh geometry={ball} material={flatMat('#ff9ec0', 0.7)} position={[0.04, 0.29, 0.03]} scale={0.035} />
        </group>
      </group>
    </group>
  )
}

/** 坐下的位置：椅子正前方站好，坐到椅面上（小人物戶外縮放 0.55） */
export function benchSeat(x: number, z: number, rot: number, scale = 0.55) {
  const y = groundHeight(x, z)
  const fx = Math.sin(rot)
  const fz = Math.cos(rot)
  return {
    stand: new THREE.Vector3(x + fx * 0.5, 0, z + fz * 0.5),
    anchor: new THREE.Vector3(x + fx * 0.02, y + 0.34 - 0.47 * scale, z + fz * 0.02),
    facing: rot,
  }
}

