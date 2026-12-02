import { useMemo, useRef } from 'react'
import { type ThreeEvent } from '@react-three/fiber'
import * as THREE from 'three'
import { flatMat, groundHeight, seeded } from '../lib/terrain'
import { isTap, useHover } from '../lib/interaction'
import { showToast } from '../lib/store'
import { BEACH, PIER, SEA_Y, SHORE_DIR, STAIRS, sandHeight, shorePoint } from '../lib/islandLayout'
import { emitParticles } from './Particles'
import { Lantern, WOOD, WOOD_DARK, WOOD_LIGHT } from './Landmarks'

/** 海邊這一區都沿著同一個方向：本地 x = 往外（u），本地 z = 橫向（v） */
const SHORE_ROT = -Math.atan2(SHORE_DIR.z, SHORE_DIR.x)
const ball = new THREE.SphereGeometry(1, 18, 12)
const halfBall = new THREE.SphereGeometry(1, 18, 9, 0, Math.PI * 2, 0, Math.PI / 2)

/** 木階梯上下兩端的高度 */
export const STAIR_Y0 = groundHeight(...shorePoint(STAIRS.u0))
export const STAIR_Y1 = sandHeight(...shorePoint(STAIRS.u1))

/* ---------------- 小沙灘 ---------------- */

function Starfish({ color }: { color: string }) {
  return (
    <group>
      {Array.from({ length: 5 }, (_, i) => {
        const a = (i / 5) * Math.PI * 2
        return <mesh key={i} geometry={ball} material={flatMat(color, 0.7)} position={[Math.cos(a) * 0.07, 0.015, Math.sin(a) * 0.07]} rotation={[0, -a, 0]} scale={[0.08, 0.025, 0.035]} />
      })}
      <mesh geometry={ball} material={flatMat(color, 0.7)} position={[0, 0.02, 0]} scale={[0.05, 0.03, 0.05]} />
    </group>
  )
}

function Shell({ color }: { color: string }) {
  return (
    <group rotation={[0, 0, 0]}>
      <mesh geometry={halfBall} material={flatMat(color, 0.5)} scale={[0.08, 0.05, 0.07]} />
      {[-0.04, 0, 0.04].map((x) => (
        <mesh key={x} geometry={ball} material={flatMat('#ffffff', 0.5)} position={[x, 0.035, 0]} rotation={[0, 0, x * 6]} scale={[0.006, 0.02, 0.06]} />
      ))}
    </group>
  )
}

/** 粉白條紋的海灘傘 + 浴巾 */
function Umbrella() {
  const n = 8
  return (
    <group>
      <mesh material={flatMat('#ffffff', 0.6)} position={[0, 0.6, 0]} rotation={[0, 0, 0.12]}>
        <cylinderGeometry args={[0.025, 0.025, 1.25, 8]} />
      </mesh>
      <group position={[0.07, 1.18, 0]} rotation={[0, 0, 0.12]}>
        {Array.from({ length: n }, (_, i) => (
          <mesh key={i} material={flatMat(i % 2 ? '#ffffff' : '#ff9ec0', 0.7)} rotation={[0, (i / n) * Math.PI * 2, 0]}>
            <coneGeometry args={[0.72, 0.3, 3, 1, true, 0, (Math.PI * 2) / n]} />
          </mesh>
        ))}
        <mesh geometry={ball} material={flatMat('#ff9ec0', 0.6)} position={[0, 0.17, 0]} scale={0.04} />
      </group>
      <mesh material={flatMat('#9fd8f5', 0.9)} position={[0.55, 0.012, 0.15]} rotation={[0, 0.3, 0]}>
        <boxGeometry args={[0.55, 0.02, 0.95]} />
      </mesh>
      {[-0.3, -0.1, 0.1, 0.3].map((z) => (
        <mesh key={z} material={flatMat('#ffffff', 0.9)} position={[0.55 + z * 0.3, 0.024, 0.15 + z]} rotation={[0, 0.3, 0]}>
          <boxGeometry args={[0.55, 0.006, 0.06]} />
        </mesh>
      ))}
    </group>
  )
}

export function Beach({ onSandClick }: { onSandClick?: (x: number, z: number) => void }) {
  const root = useRef<THREE.Group>(null!)
  const geometry = useMemo(() => {
    const g = new THREE.RingGeometry(0.001, 1, 72, 14)
    g.rotateX(-Math.PI / 2)
    const pos = g.attributes.position as THREE.BufferAttribute
    const colors = new Float32Array(pos.count * 3)
    const dry = new THREE.Color('#f8e6ba')
    const wet = new THREE.Color('#e3c28b')
    const c = new THREE.Color()
    for (let i = 0; i < pos.count; i++) {
      const lx = pos.getX(i)
      const lz = pos.getZ(i)
      const e = Math.hypot(lx, lz)
      pos.setXYZ(i, lx * BEACH.ar, SEA_Y + 0.25 - 0.4 * e * e, lz * BEACH.at)
      c.lerpColors(dry, wet, THREE.MathUtils.smoothstep(e, 0.55, 0.78))
      c.offsetHSL(0, 0, (Math.sin(lx * 40) * Math.sin(lz * 37)) * 0.012)
      c.toArray(colors, i * 3)
    }
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3))
    g.computeVertexNormals()
    return g
  }, [])
  const deco = useMemo(() => {
    const rnd = seeded(61)
    const at = (lx: number, lz: number) => {
      const [x, z] = shorePoint(BEACH.u + lx, lz)
      return { x, z, y: sandHeight(x, z), r: rnd() * Math.PI * 2 }
    }
    return {
      umbrella: at(-0.3, 1.9),
      stars: [at(0.7, -1.6), at(0.9, 1.0)],
      shells: [at(0.25, -2.4), at(-0.45, -2.0), at(1.05, 2.1), at(0.4, 0.75)],
    }
  }, [])
  const { handlers } = useHover()

  const onClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation()
    if (!isTap(e)) return
    const p = root.current.worldToLocal(e.point.clone())
    onSandClick?.(p.x, p.z)
  }
  const onShell = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation()
    if (!isTap(e)) return
    emitParticles({ kind: 'star', position: e.point.clone().add(new THREE.Vector3(0, 0.15, 0)), count: 6, colors: ['#ffe066', '#ff9ec0', '#ffffff'], speed: 0.6, upward: 1.2, life: 1.3, size: 0.16, spread: 0.1 })
    showToast('🐚 撿到一個漂亮的貝殼！')
  }

  return (
    <group ref={root}>
      <group position={[shorePoint(BEACH.u)[0], 0, shorePoint(BEACH.u)[1]]} rotation={[0, SHORE_ROT, 0]}>
        <mesh geometry={geometry} receiveShadow onClick={onClick} {...handlers}>
          <meshStandardMaterial vertexColors roughness={1} />
        </mesh>
      </group>
      <group position={[deco.umbrella.x, deco.umbrella.y, deco.umbrella.z]} rotation={[0, SHORE_ROT + 0.4, 0]}>
        <Umbrella />
      </group>
      {deco.stars.map((s, i) => (
        <group key={i} position={[s.x, s.y, s.z]} rotation={[0, s.r, 0]} onClick={onShell}>
          <Starfish color={i ? '#ffb38a' : '#ff8fb1'} />
        </group>
      ))}
      {deco.shells.map((s, i) => (
        <group key={i} position={[s.x, s.y, s.z]} rotation={[0, s.r, 0]} onClick={onShell}>
          <Shell color={['#fff3f6', '#ffd1e0', '#fbe6d4', '#e9dcff'][i]} />
        </group>
      ))}
    </group>
  )
}

/* ---------------- 木階梯：從小島走下沙灘 ---------------- */

export function Stairs({ onStairClick }: { onStairClick?: (x: number, z: number) => void }) {
  const root = useRef<THREE.Group>(null!)
  const { u0, u1, half, steps } = STAIRS
  const du = (u1 - u0) / steps
  const dy = (STAIR_Y0 - STAIR_Y1) / steps
  const len = Math.hypot(u1 - u0, STAIR_Y0 - STAIR_Y1)
  const slope = Math.atan2(STAIR_Y0 - STAIR_Y1, u1 - u0)
  const { handlers } = useHover()
  const onClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation()
    if (!isTap(e)) return
    const p = root.current.worldToLocal(e.point.clone())
    onStairClick?.(p.x, p.z)
  }
  const mid = (STAIR_Y0 + STAIR_Y1) / 2
  return (
    <group ref={root}>
      <group rotation={[0, SHORE_ROT, 0]}>
        {/* 最上面的平台 */}
        <mesh material={flatMat(WOOD_LIGHT)} position={[u0 - 0.2, STAIR_Y0 - 0.03, 0]} onClick={onClick} {...handlers}>
          <boxGeometry args={[0.5, 0.07, half * 2]} />
        </mesh>
        {/* 一階一階的踏板 */}
        <group onClick={onClick} {...handlers}>
          {Array.from({ length: steps }, (_, i) => (
            <mesh key={i} material={flatMat(i % 2 ? WOOD : WOOD_LIGHT)} position={[u0 + (i + 0.5) * du, STAIR_Y0 - (i + 1) * dy + 0.03, 0]}>
              <boxGeometry args={[du + 0.02, 0.07, half * 2 - 0.04]} />
            </mesh>
          ))}
        </group>
        {/* 兩側斜樑、扶手 */}
        {[-1, 1].map((s) => (
          <group key={s}>
            <mesh material={flatMat(WOOD_DARK)} position={[(u0 + u1) / 2, mid - 0.06, s * half]} rotation={[0, 0, -slope]}>
              <boxGeometry args={[len + 0.1, 0.16, 0.07]} />
            </mesh>
            {[0, 0.5, 1].map((k) => (
              <mesh key={k} material={flatMat(WOOD_DARK)} position={[u0 + k * (u1 - u0), STAIR_Y0 - k * (STAIR_Y0 - STAIR_Y1) + 0.25, s * half]}>
                <boxGeometry args={[0.08, 0.55, 0.08]} />
              </mesh>
            ))}
            <mesh material={flatMat(WOOD_LIGHT)} position={[(u0 + u1) / 2, mid + 0.52, s * half]} rotation={[0, 0, -slope]}>
              <boxGeometry args={[len + 0.12, 0.06, 0.08]} />
            </mesh>
          </group>
        ))}
        {/* 底下撐住的木柱 */}
        {[u0 + (u1 - u0) * 0.45, u1 - 0.15].map((u, i) => {
          const top = STAIR_Y0 - ((u - u0) / (u1 - u0)) * (STAIR_Y0 - STAIR_Y1)
          const h = top - (SEA_Y - 0.2)
          return [-1, 1].map((s) => (
            <mesh key={`${i}${s}`} material={flatMat(WOOD_DARK)} position={[u, top - h / 2 - 0.08, s * (half - 0.05)]}>
              <boxGeometry args={[0.1, h, 0.1]} />
            </mesh>
          ))
        })}
        {/* 階梯頂端的小燈 */}
        <group position={[u0 - 0.25, groundHeight(...shorePoint(u0 - 0.25, half + 0.25)) - 0.02, half + 0.25]}>
          <Lantern height={0.75} lightOn />
        </group>
      </group>
    </group>
  )
}

/* ---------------- 木棧道：從沙灘延伸到海上 ---------------- */

const PLANK_COLORS = [WOOD, WOOD_LIGHT, '#d39a63']

export function Pier({ onDeckClick }: { onDeckClick?: (x: number, z: number) => void }) {
  const root = useRef<THREE.Group>(null!)
  const { r0, r1, half, deckY } = PIER
  const planks = useMemo(() => {
    const rnd = seeded(23)
    const list: { u: number; c: string; ry: number; dy: number; w: number }[] = []
    for (let u = r0 + 0.12; u < r1 - 0.05; u += 0.25) {
      list.push({ u, c: PLANK_COLORS[Math.floor(rnd() * PLANK_COLORS.length)], ry: (rnd() - 0.5) * 0.05, dy: (rnd() - 0.5) * 0.012, w: half * 2 + (rnd() - 0.5) * 0.08 })
    }
    return list
  }, [r0, r1, half])
  const railStart = r0 + 0.9
  const railPosts = useMemo(() => {
    const list: number[] = []
    for (let u = railStart; u < r1 - 0.1; u += 0.8) list.push(u)
    list.push(r1 - 0.08)
    return list
  }, [railStart, r1])
  const piles = useMemo(() => {
    const list: number[] = []
    for (let u = r0 + 0.5; u < r1; u += 1.25) list.push(u)
    list.push(r1 - 0.15)
    return list
  }, [r0, r1])
  const entrySand = sandHeight(...shorePoint(r0 - 0.25))

  const onClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation()
    if (!isTap(e)) return
    const p = root.current.worldToLocal(e.point.clone())
    onDeckClick?.(p.x, p.z)
  }
  const { handlers } = useHover()

  return (
    <group ref={root}>
      <group rotation={[0, SHORE_ROT, 0]}>
        {/* 木板 */}
        <group onClick={onClick} {...handlers}>
          {planks.map((p, i) => (
            <mesh key={i} material={flatMat(p.c)} position={[p.u, deckY - 0.035 + p.dy, 0]} rotation={[0, p.ry, 0]}>
              <boxGeometry args={[0.22, 0.07, p.w]} />
            </mesh>
          ))}
          {/* 從沙灘踏上棧道的小踏板 */}
          <mesh material={flatMat(WOOD_LIGHT)} position={[r0 - 0.18, (entrySand + deckY) / 2 - 0.04, 0]}>
            <boxGeometry args={[0.3, 0.08, half * 1.6]} />
          </mesh>
        </group>
        {/* 下方的橫樑 */}
        {[-1, 1].map((sd) => (
          <mesh key={sd} material={flatMat(WOOD_DARK)} position={[(r0 + r1) / 2, deckY - 0.11, sd * (half - 0.12)]}>
            <boxGeometry args={[r1 - r0 - 0.1, 0.09, 0.1]} />
          </mesh>
        ))}
        {/* 插進沙子和海裡的木樁 */}
        {piles.map((u) =>
          [-1, 1].map((sd) => {
            const bottom = SEA_Y - 0.9
            const h = deckY - 0.05 - bottom
            return (
              <mesh key={`${u}${sd}`} material={flatMat(WOOD_DARK)} position={[u, bottom + h / 2, sd * (half - 0.04)]}>
                <cylinderGeometry args={[0.08, 0.09, h, 10]} />
              </mesh>
            )
          }),
        )}
        {/* 欄杆 */}
        {[-1, 1].map((sd) => (
          <group key={sd}>
            {railPosts.map((u) => (
              <mesh key={u} material={flatMat(WOOD_DARK)} position={[u, deckY + 0.2, sd * (half - 0.03)]}>
                <boxGeometry args={[0.09, 0.42, 0.09]} />
              </mesh>
            ))}
            <mesh material={flatMat(WOOD_LIGHT)} position={[(railStart + r1) / 2 - 0.04, deckY + 0.4, sd * (half - 0.03)]}>
              <boxGeometry args={[r1 - railStart + 0.05, 0.06, 0.08]} />
            </mesh>
            <mesh material={flatMat(WOOD)} position={[(railStart + r1) / 2 - 0.04, deckY + 0.22, sd * (half - 0.03)]}>
              <boxGeometry args={[r1 - railStart, 0.04, 0.05]} />
            </mesh>
          </group>
        ))}
        <mesh material={flatMat(WOOD_LIGHT)} position={[r1 - 0.08, deckY + 0.4, 0]}>
          <boxGeometry args={[0.08, 0.06, half * 2 - 0.02]} />
        </mesh>
        {/* 小燈：入口兩盞（在沙灘上）、尾端兩盞 */}
        {[-1, 1].map((sd) => (
          <group key={sd} position={[r0 + 0.05, sandHeight(...shorePoint(r0 + 0.05, sd * (half + 0.2))) - 0.02, sd * (half + 0.2)]}>
            <Lantern height={0.85} lightOn={sd > 0} />
          </group>
        ))}
        <group position={[r1 - 0.08, deckY + 0.02, half - 0.03]}>
          <Lantern height={0.6} lightOn />
        </group>
        <group position={[r1 - 0.08, deckY + 0.02, -(half - 0.03)]}>
          <Lantern height={0.6} />
        </group>
      </group>
    </group>
  )
}
