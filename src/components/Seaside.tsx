import { useMemo, useRef } from 'react'
import { type ThreeEvent } from '@react-three/fiber'
import * as THREE from 'three'
import { flatMat, groundHeight, seeded } from '../lib/terrain'
import { isTap, useHover } from '../lib/interaction'
import { showToast } from '../lib/store'
import { BEACH, LOUNGER, PIER, SEA_Y, SHORE_DIR, STAIRS, sandHeight, shorePoint } from '../lib/islandLayout'
import { emitParticles } from './Particles'
import { Lantern, WOOD, WOOD_DARK, WOOD_LIGHT } from './Landmarks'

/** 海邊這一區都沿著同一個方向：本地 x = 往外（u），本地 z = 橫向（v） */
const SHORE_ROT = -Math.atan2(SHORE_DIR.z, SHORE_DIR.x)
const ball = new THREE.SphereGeometry(1, 18, 12)
const halfBall = new THREE.SphereGeometry(1, 18, 9, 0, Math.PI * 2, 0, Math.PI / 2)

/** 木階梯上下兩端的高度：上端是草地上的平台（比草地高一點點），下端是沙子 */
export const STAIR_Y0 = Math.max(groundHeight(...shorePoint(STAIRS.land)), groundHeight(...shorePoint(STAIRS.land, 0.4)), groundHeight(...shorePoint(STAIRS.land, -0.4))) + 0.03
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
      umbrella: at(LOUNGER.u - BEACH.u - 0.2, LOUNGER.v + 0.85),
      stars: [at(1.0, -2.3), at(2.0, 1.0), at(-0.4, -4.2)],
      shells: [at(0.4, -4.3), at(-0.6, -3.0), at(1.6, 2.0), at(0.6, 1.1)],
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

/** 木階梯每一階踏板的頂端高度（小人物也站在這個高度） */
export function beachStairHeight(u: number) {
  const { u0, u1, steps } = STAIRS
  if (u <= u0) return STAIR_Y0
  if (u >= u1) return STAIR_Y1
  const i = Math.min(steps - 1, Math.floor(((u - u0) / (u1 - u0)) * steps))
  return STAIR_Y0 - ((i + 1) * (STAIR_Y0 - STAIR_Y1)) / (steps + 1)
}

/**
 * 小人物在木階梯上的高度：沿著每一階踏板中心連成的斜線平滑地往下走，
 * 不會一階一階突然掉下去（腳底跟踏板最多差半階）。
 */
export function beachStairWalkHeight(u: number) {
  const { u0, u1, steps } = STAIRS
  const du = (u1 - u0) / steps
  const first = u0 + du / 2
  const last = u1 - du / 2
  if (u <= first) {
    // 平台 → 第一階：在平台邊緣前後慢慢降下去
    const k = THREE.MathUtils.smoothstep(u, u0 - du / 2, first)
    return THREE.MathUtils.lerp(STAIR_Y0, beachStairHeight(first), k)
  }
  if (u >= last) {
    const k = THREE.MathUtils.smoothstep(u, last, u1 + du / 2)
    return THREE.MathUtils.lerp(beachStairHeight(last), STAIR_Y1, k)
  }
  return THREE.MathUtils.lerp(beachStairHeight(first), beachStairHeight(last), (u - first) / (last - first))
}

export function Stairs({ onStairClick }: { onStairClick?: (x: number, z: number) => void }) {
  const root = useRef<THREE.Group>(null!)
  const { land, u0, u1, half, steps } = STAIRS
  const du = (u1 - u0) / steps
  const { handlers } = useHover()
  const onClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation()
    if (!isTap(e)) return
    const p = root.current.worldToLocal(e.point.clone())
    onStairClick?.(p.x, p.z)
  }
  // 每一階都是實心的木箱，一階接一階往下，不會有縫
  const treads = useMemo(
    () =>
      Array.from({ length: steps }, (_, i) => {
        const top = beachStairHeight(u0 + (i + 0.5) * du)
        const bottom = SEA_Y - 0.25
        return { u: u0 + (i + 0.5) * du, top, h: top - bottom, i }
      }),
    [u0, du, steps],
  )
  const railTop = (u: number) => beachStairHeight(u) + 0.6
  return (
    <group ref={root}>
      <group rotation={[0, SHORE_ROT, 0]}>
        {/* 最上面的平台：從草地一路蓋到岩壁外緣，下面用木箱撐住，跟第一階接在一起 */}
        <group onClick={onClick} {...handlers}>
          <mesh material={flatMat(WOOD_LIGHT)} position={[(land + u0) / 2, STAIR_Y0 - 0.04, 0]}>
            <boxGeometry args={[u0 - land + 0.03, 0.08, half * 2]} />
          </mesh>
          <mesh material={flatMat(WOOD_DARK)} position={[(land + u0) / 2 + 0.05, (STAIR_Y0 - 0.08 + SEA_Y - 0.25) / 2, 0]}>
            <boxGeometry args={[u0 - land - 0.1, STAIR_Y0 - 0.08 - (SEA_Y - 0.25), half * 2 - 0.1]} />
          </mesh>
          {[-1, 1].map((s) => (
            <mesh key={s} material={flatMat(WOOD)} position={[(land + u0) / 2, (STAIR_Y0 + 0.04 + SEA_Y - 0.25) / 2, s * (half + 0.03)]}>
              <boxGeometry args={[u0 - land + 0.03, STAIR_Y0 + 0.04 - (SEA_Y - 0.25), 0.06]} />
            </mesh>
          ))}
        </group>
        <group onClick={onClick} {...handlers}>
          {treads.map((t) => (
            <group key={t.i}>
              {/* 踏板 */}
              <mesh material={flatMat(t.i % 2 ? WOOD : WOOD_LIGHT)} position={[t.u, t.top - 0.04, 0]}>
                <boxGeometry args={[du + 0.03, 0.08, half * 2]} />
              </mesh>
              {/* 踏板下面的立板，一路接到沙子裡 */}
              <mesh material={flatMat(WOOD_DARK)} position={[t.u + du * 0.1, t.top - 0.08 - (t.h - 0.08) / 2, 0]}>
                <boxGeometry args={[du * 0.8, t.h - 0.08, half * 2 - 0.1]} />
              </mesh>
            </group>
          ))}
        </group>
        {/* 兩側的木板牆、扶手 */}
        {[-1, 1].map((s) => (
          <group key={s}>
            {treads.map((t) => (
              <mesh key={t.i} material={flatMat(WOOD)} position={[t.u, t.top + 0.04 - (t.h + 0.1) / 2, s * (half + 0.03)]}>
                <boxGeometry args={[du + 0.03, t.h + 0.1, 0.06]} />
              </mesh>
            ))}
            {[land + 0.1, u0, u0 + (u1 - u0) / 2, u1 - 0.05].map((u) => (
              <mesh key={u} material={flatMat(WOOD_DARK)} position={[u, railTop(u) - 0.28, s * (half + 0.03)]}>
                <boxGeometry args={[0.08, 0.6, 0.08]} />
              </mesh>
            ))}
            {/* 平台上的水平扶手 */}
            <mesh material={flatMat(WOOD_LIGHT)} position={[(land + 0.1 + u0) / 2, STAIR_Y0 + 0.6, s * (half + 0.03)]}>
              <boxGeometry args={[u0 - land - 0.1 + 0.04, 0.06, 0.08]} />
            </mesh>
            {treads.slice(0, -1).map((t, i) => {
              const a = treads[i]
              const b = treads[i + 1]
              const len = Math.hypot(du, a.top - b.top)
              return (
                <mesh key={t.i} material={flatMat(WOOD_LIGHT)} position={[(a.u + b.u) / 2, (railTop(a.u) + railTop(b.u)) / 2, s * (half + 0.03)]} rotation={[0, 0, -Math.atan2(a.top - b.top, du)]}>
                  <boxGeometry args={[len + 0.02, 0.06, 0.08]} />
                </mesh>
              )
            })}
          </group>
        ))}
        {/* 階梯頂端的小燈 */}
        <group position={[land - 0.15, groundHeight(...shorePoint(land - 0.15, half + 0.3)) - 0.02, half + 0.3]}>
          <Lantern height={0.75} lightOn />
        </group>
      </group>
    </group>
  )
}

/* ---------------- 海灘躺椅（可以躺） ---------------- */

export function Lounger({ onLie }: { onLie?: () => void }) {
  const { hovered, handlers } = useHover()
  const [x, z] = shorePoint(LOUNGER.u, LOUNGER.v)
  const y = sandHeight(x, z)
  const L = LOUNGER.len
  const white = flatMat('#ffffff', 0.6)
  const onClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation()
    if (!isTap(e)) return
    onLie?.()
  }
  return (
    <group position={[x, y, z]} rotation={[0, SHORE_ROT, 0]} onClick={onClick} {...handlers} scale={hovered ? 1.04 : 1}>
      {/* 椅腳 */}
      {[-1, 1].map((sx) =>
        [-1, 1].map((sz) => (
          <mesh key={`${sx}${sz}`} material={white} position={[sx * (L / 2 - 0.08), 0.1, sz * 0.24]}>
            <cylinderGeometry args={[0.025, 0.025, 0.22, 8]} />
          </mesh>
        )),
      )}
      {/* 椅面：粉白條紋墊子 */}
      {Array.from({ length: 6 }, (_, i) => (
        <mesh key={i} material={flatMat(i % 2 ? '#ffffff' : '#ffa3c0', 0.8)} position={[-L / 2 + 0.25 + (i + 0.5) * ((L - 0.25) / 6), 0.24, 0]}>
          <boxGeometry args={[(L - 0.25) / 6 + 0.002, 0.06, 0.56]} />
        </mesh>
      ))}
      {/* 微微立起的椅背 + 小枕頭 */}
      <group position={[-L / 2 + 0.25, 0.24, 0]} rotation={[0, 0, 0.35]}>
        <mesh material={flatMat('#ffa3c0', 0.8)} position={[-0.17, 0, 0]}>
          <boxGeometry args={[0.36, 0.06, 0.56]} />
        </mesh>
        <mesh material={flatMat('#fff6d8', 0.8)} position={[-0.17, 0.06, 0]} scale={[0.13, 0.05, 0.22]}>
          <sphereGeometry args={[1, 16, 10]} />
        </mesh>
      </group>
      <mesh material={white} position={[0, 0.21, 0]}>
        <boxGeometry args={[L - 0.1, 0.03, 0.6]} />
      </mesh>
    </group>
  )
}

/** 躺到躺椅上：站在旁邊、躺上去（頭朝小島、腳朝大海） */
export function loungerPose() {
  const [x, z] = shorePoint(LOUNGER.u, LOUNGER.v)
  const y = sandHeight(x, z)
  const [sx, sz] = shorePoint(LOUNGER.u, LOUNGER.v - 0.6)
  const [ax, az] = shorePoint(LOUNGER.u + LOUNGER.len / 2 - 0.12, LOUNGER.v)
  return {
    stand: new THREE.Vector3(sx, 0, sz),
    anchor: new THREE.Vector3(ax, y + 0.3, az),
    facing: Math.atan2(SHORE_DIR.x, SHORE_DIR.z),
  }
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
