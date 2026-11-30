import { useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame, type ThreeEvent } from '@react-three/fiber'
import { RoundedBox } from '@react-three/drei'
import * as THREE from 'three'
import { flatMat, glowMat, groundHeight } from '../lib/terrain'
import { isTap, useGlow, useHover, useJelly } from '../lib/interaction'
import { sceneState } from '../lib/state'
import { emitParticles } from './Particles'
import { doors } from '../lib/player'
import { enterCabin } from './Outdoor'
import { CABIN, D, cabinPoint } from '../lib/cabinLayout'

export { CABIN, D, cabinPoint }

const W = 2.0 // 寬（x）
const BASE = 0.2 // 地基高度
const H = 1.3 // 牆高
const ROOF_H = 1.15
const ROOF_D = D + 0.5 // 屋頂前後的長度（含出簷）
const CHIMNEY = new THREE.Vector3(0.55, 3.0, -0.35)

/* ---------------- 煙囪的煙 ---------------- */

const SMOKE_COUNT = 9
const smokeGeo = new THREE.IcosahedronGeometry(1, 2)

/** 煙囪持續冒出的緩慢上升、淡出的圓圓煙霧 */
function Smoke() {
  const refs = useRef<THREE.Mesh[]>([])
  const mats = useMemo(
    () =>
      Array.from(
        { length: SMOKE_COUNT },
        () => new THREE.MeshStandardMaterial({ color: '#fff7fb', transparent: true, opacity: 0, roughness: 1, depthWrite: false, emissive: new THREE.Color('#ffe6f2'), emissiveIntensity: 0.3 }),
      ),
    [],
  )
  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    for (let i = 0; i < SMOKE_COUNT; i++) {
      const m = refs.current[i]
      if (!m) continue
      const k = (t * 0.15 + i / SMOKE_COUNT) % 1
      m.position.set(CHIMNEY.x + Math.sin(k * 5 + i) * 0.14 + k * 0.4, CHIMNEY.y + 0.1 + k * 2.2, CHIMNEY.z + Math.cos(k * 4 + i) * 0.12)
      m.scale.setScalar(0.1 + k * 0.3)
      mats[i].opacity = Math.min(1, k / 0.12) * Math.pow(1 - k, 1.4) * 0.9
    }
  })
  return (
    <>
      {mats.map((m, i) => (
        <mesh
          key={i}
          ref={(mesh) => {
            if (mesh) refs.current[i] = mesh
          }}
          geometry={smokeGeo}
          material={m}
        />
      ))}
    </>
  )
}

/* ---------------- 幾何 ---------------- */

function gableGeometry() {
  const s = new THREE.Shape()
  s.moveTo(-W / 2, 0)
  s.lineTo(W / 2, 0)
  s.lineTo(0, ROOF_H)
  s.closePath()
  const g = new THREE.ExtrudeGeometry(s, { depth: D, bevelEnabled: false })
  g.translate(0, BASE + H, -D / 2)
  return g
}

/** 拱形（下方長方形 + 上方半圓），用在門、門框、門洞 */
function archGeometry(w: number, h: number, depth: number) {
  const r = w / 2
  const s = new THREE.Shape()
  s.moveTo(-r, 0)
  s.lineTo(r, 0)
  s.lineTo(r, h - r)
  s.absarc(0, h - r, r, 0, Math.PI, false)
  s.lineTo(-r, 0)
  const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelSize: 0.015, bevelThickness: 0.015, bevelSegments: 2, curveSegments: 16 })
  g.translate(0, 0, -depth / 2)
  return g
}

/** 小愛心 */
function heartGeometry(size: number, depth: number) {
  const s = new THREE.Shape()
  s.moveTo(0, -0.9)
  s.bezierCurveTo(-0.2, -0.65, -1, -0.2, -1, 0.3)
  s.bezierCurveTo(-1, 0.85, -0.35, 1.05, 0, 0.6)
  s.bezierCurveTo(0.35, 1.05, 1, 0.85, 1, 0.3)
  s.bezierCurveTo(1, -0.2, 0.2, -0.65, 0, -0.9)
  const g = new THREE.ExtrudeGeometry(s, { depth: depth / size, bevelEnabled: false, curveSegments: 10 })
  g.scale(size, size, size)
  g.translate(0, 0, -depth / 2)
  return g
}

// 半圓形的魚鱗瓦片（圓弧朝屋簷）
const shingleGeo = new THREE.CylinderGeometry(1, 1, 1, 14, 1, false, 0, Math.PI)
const bulbGeo = new THREE.IcosahedronGeometry(1, 2)
const stoneGeo = new THREE.IcosahedronGeometry(1, 2)

/* ---------------- 魚鱗瓦屋頂 ---------------- */

const ROWS = 11
const COLS = 10

/** 一面屋頂上的一排排半圓瓦片，粉紅與薰衣草紫交錯 */
function ShingleRows({ side, len, mats }: { side: number; len: number; mats: THREE.Material[] }) {
  const pink = useRef<THREE.InstancedMesh>(null!)
  const lilac = useRef<THREE.InstancedMesh>(null!)
  const counts = useMemo(() => {
    let p = 0
    let l = 0
    for (let r = 0; r < ROWS; r++) {
      const n = COLS + (r % 2)
      if (r % 2 === 0) p += n
      else l += n
    }
    return [p, l]
  }, [])
  useLayoutEffect(() => {
    const m = new THREE.Matrix4()
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, side > 0 ? 0 : Math.PI, 0))
    const idx = [0, 0]
    const step = (len - 0.08) / ROWS
    const colStep = ROOF_D / COLS
    for (let r = 0; r < ROWS; r++) {
      // r = 0 在屋脊，越往下越靠近屋簷；下面一排略微疊在上面一排之上
      const x = side * (-len / 2 + 0.04 + (r + 0.5) * step)
      const n = COLS + (r % 2)
      for (let c = 0; c < n; c++) {
        const z = -ROOF_D / 2 + colStep * (c + (r % 2 ? 0 : 0.5))
        m.compose(new THREE.Vector3(x, 0.085 + r * 0.006, Math.min(ROOF_D / 2 - 0.05, Math.max(-ROOF_D / 2 + 0.05, z))), q, new THREE.Vector3(colStep * 0.56, 0.05, colStep * 0.56))
        const target = r % 2 === 0 ? pink.current : lilac.current
        target.setMatrixAt(idx[r % 2]++, m)
      }
    }
    pink.current.instanceMatrix.needsUpdate = true
    lilac.current.instanceMatrix.needsUpdate = true
  }, [side, len])
  return (
    <>
      <instancedMesh ref={pink} args={[shingleGeo, mats[0], counts[0]]} />
      <instancedMesh ref={lilac} args={[shingleGeo, mats[1], counts[1]]} />
    </>
  )
}

/* ---------------- 小串燈 ---------------- */

/** 沿著屋頂邊緣垂掛的暖黃小燈泡 */
function useBulbs(slope: number, len: number) {
  return useMemo(() => {
    const list: [number, number, number][] = []
    // 前後兩面山牆的斜邊
    for (const zSide of [-1, 1]) {
      for (const side of [-1, 1]) {
        const n = 7
        for (let i = 0; i < n; i++) {
          const k = (i + 0.5) / n
          const sag = Math.sin(((i % 2) + 0.5) * Math.PI) * 0.035
          const along = k * (len - 0.2)
          const x = side * Math.cos(slope) * along
          const y = BASE + H + ROOF_H - Math.sin(slope) * along - 0.12 - sag
          list.push([x, y, zSide * (ROOF_D / 2 - 0.02)])
        }
      }
    }
    // 前面屋簷那一排（兩側）
    for (const side of [-1, 1]) {
      const ex = side * (W / 2 + 0.22)
      const ey = BASE + H - 0.22
      for (let i = 0; i < 9; i++) {
        const z = -ROOF_D / 2 + 0.12 + (i * (ROOF_D - 0.24)) / 8
        list.push([ex, ey - (i % 2) * 0.03, z])
      }
    }
    return list
  }, [slope, len])
}

/* ---------------- 小屋 ---------------- */

/** 奶油色童話小屋：魚鱗瓦屋頂、拱門、串燈 */
export function Cabin() {
  const { hovered, handlers } = useHover()
  const { ref, trigger } = useJelly(hovered, 0.12, 1.04)
  const light = useRef<THREE.PointLight>(null!)
  const door = useRef<THREE.Group>(null!)
  const doorway = useMemo(() => new THREE.MeshStandardMaterial({ color: '#6b4a5a', emissive: new THREE.Color('#ffc98a'), emissiveIntensity: 0.4 }), [])
  const flicker = useRef(100)
  const heartTimer = useRef(0)
  const glowGlass = useMemo(() => new THREE.MeshStandardMaterial({ color: '#fff0c4', emissive: new THREE.Color('#ffc96b'), emissiveIntensity: 0.2 }), [])
  const bulbMat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#fff6d8', emissive: new THREE.Color('#ffd98a'), emissiveIntensity: 0.6, toneMapped: false }), [])
  const wallMat = useMemo(() => glowMat('#fbe9d4', 0.9), [])
  const roofMat = useMemo(() => glowMat('#f3a6c6', 0.7), [])
  const trimMat = useMemo(() => glowMat('#ef94b9', 0.6), [])
  const tileMats = useMemo(() => [glowMat('#f7b3cf', 0.6), glowMat('#c8b4f0', 0.6)], [])
  useGlow([wallMat, roofMat, trimMat, ...tileMats], hovered, 0.18)
  const gable = useMemo(gableGeometry, [])
  const doorGeo = useMemo(() => archGeometry(0.5, 0.86, 0.06), [])
  const frameGeo = useMemo(() => archGeometry(0.66, 0.96, 0.04), [])
  const holeGeo = useMemo(() => archGeometry(0.5, 0.86, 0.02), [])
  const heartGeo = useMemo(() => heartGeometry(0.06, 0.03), [])
  const y = groundHeight(CABIN.x, CABIN.z) - 0.08

  const slope = Math.atan2(ROOF_H, W / 2)
  const slabLen = Math.hypot(ROOF_H, W / 2) + 0.36
  const bulbs = useBulbs(slope, slabLen)

  useFrame(({ clock }, dt) => {
    doors.outdoor.value = THREE.MathUtils.damp(doors.outdoor.value, doors.outdoor.target, 6, dt)
    door.current.rotation.y = -doors.outdoor.value * 1.5
    doorway.emissiveIntensity = 0.3 + sceneState.nums.glow * 0.8
    flicker.current += dt
    const f = flicker.current
    const pulse = f < 1.2 ? 1 + 2.4 * Math.exp(-f * 3.5) * (0.5 + 0.5 * Math.sin(f * 38)) : 1
    const t = clock.elapsedTime
    const breathe = 1 + Math.sin(t * 2.3) * 0.04 + Math.sin(t * 7.1) * 0.02
    const g = sceneState.nums.glow
    glowGlass.emissiveIntensity = (0.35 + g * 1.6) * pulse * breathe
    bulbMat.emissiveIntensity = (0.7 + g * 1.6) * (1 + Math.sin(t * 3) * 0.12) * pulse
    light.current.intensity = (g * 4.5 + (pulse - 1) * 5) * breathe

    // 煙囪不時飄出小愛心
    heartTimer.current -= dt
    if (heartTimer.current <= 0) {
      heartTimer.current = 2.2 + Math.random() * 1.5
      const top = ref.current.localToWorld(CHIMNEY.clone().add(new THREE.Vector3(0, 0.25, 0)))
      emitParticles({ kind: 'heart', position: top, count: 1, colors: ['#ffb3cb', '#ff9ec0', '#e8c8ff'], speed: 0.15, upward: 0.9, drag: 0.6, life: 3, size: 0.22, spread: 0.05 })
    }
  })

  const onClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation()
    if (!isTap(e)) return
    trigger()
    flicker.current = 0
    const top = ref.current.localToWorld(CHIMNEY.clone().add(new THREE.Vector3(0, 0.15, 0)))
    for (let i = 0; i < 12; i++) {
      const heart = i % 2 === 0
      emitParticles({
        kind: heart ? 'heart' : 'star',
        position: top,
        count: 1,
        colors: heart ? ['#ff6f9c', '#ff94b8', '#ffb3cb'] : ['#ffe066', '#fff1a8', '#ffc94d'],
        speed: 0.45,
        upward: 2.2,
        drag: 0.9,
        life: 2.2,
        size: heart ? 0.26 : 0.3,
        spread: 0.08,
        delay: i * 0.09,
      })
    }
    enterCabin()
  }

  // 牆上點綴的小石磚（本地座標：x, y, 哪一面）
  const bricks: [number, number, number, number][] = [
    [-0.82, 0.42, 0.16, 1],
    [-0.62, 0.3, 0.12, 1],
    [0.8, 1.22, 0.14, 1],
    [0.62, 0.32, 0.12, 1],
    [-0.85, 1.25, 0.12, 1],
    [0.45, 0.42, 0.13, -1],
    [-0.5, 1.1, 0.15, -1],
  ]

  return (
    <group position={[CABIN.x, y, CABIN.z]} rotation={[0, CABIN.rot, 0]}>
      <group ref={ref} onClick={onClick} {...handlers}>
        {/* 地基 */}
        <RoundedBox args={[W + 0.24, BASE, D + 0.24]} radius={0.07} smoothness={3} material={flatMat('#e8d6e8')} position={[0, BASE / 2, 0]} />
        {/* 牆面（圓角，像黏土） */}
        <RoundedBox args={[W, H + 0.1, D]} radius={0.08} smoothness={3} material={wallMat} position={[0, BASE + H / 2 - 0.02, 0]} />
        {/* 牆上的小石磚 */}
        {bricks.map(([bx, by, bw, face], i) => (
          <RoundedBox key={i} args={[bw, 0.08, 0.04]} radius={0.02} smoothness={2} material={flatMat('#f0d2bb')} position={[bx, BASE + by, face * (D / 2 + 0.005)]} />
        ))}
        {/* 山牆 */}
        <mesh geometry={gable} material={wallMat} />

        {/* 屋頂 */}
        {[-1, 1].map((side) => {
          const nx = Math.sin(slope) * 0.08
          const ny = Math.cos(slope) * 0.08
          const ox = Math.cos(slope) * 0.18
          const oy = Math.sin(slope) * 0.18
          const cx = side * (W / 4 + nx + ox)
          const cy = BASE + H + ROOF_H / 2 + ny - oy
          return (
            <group key={side} position={[cx, cy, 0]} rotation={[0, 0, -side * slope]}>
              <RoundedBox args={[slabLen, 0.12, ROOF_D]} radius={0.05} smoothness={2} material={roofMat} />
              <ShingleRows side={side} len={slabLen} mats={tileMats} />
              {/* 前後兩端粉紅色的屋簷飾邊 */}
              {[-1, 1].map((zs) => (
                <RoundedBox key={zs} args={[slabLen + 0.04, 0.2, 0.09]} radius={0.04} smoothness={2} material={trimMat} position={[0, 0.03, zs * (ROOF_D / 2 + 0.02)]} />
              ))}
              {/* 屋簷下緣圓滾滾的邊 */}
              <mesh material={trimMat} position={[side * (slabLen / 2 + 0.01), 0.02, 0]} rotation={[Math.PI / 2, 0, 0]}>
                <capsuleGeometry args={[0.07, ROOF_D - 0.02, 4, 10]} />
              </mesh>
            </group>
          )
        })}
        {/* 屋脊 */}
        <mesh material={trimMat} position={[0, BASE + H + ROOF_H + 0.1, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <capsuleGeometry args={[0.11, ROOF_D + 0.04, 4, 12]} />
        </mesh>

        {/* 串燈 */}
        {bulbs.map((p, i) => (
          <mesh key={i} geometry={bulbGeo} material={bulbMat} position={p} scale={0.035} />
        ))}

        {/* 石頭煙囪 */}
        <RoundedBox args={[0.36, 1.05, 0.36]} radius={0.05} smoothness={2} material={flatMat('#d6cbc8')} position={[CHIMNEY.x, CHIMNEY.y - 0.5, CHIMNEY.z]} />
        {[
          [0.12, -0.15, 0.19, 0],
          [-0.08, -0.4, 0.19, 0],
          [0.1, -0.62, 0.19, 0],
          [0.19, -0.3, -0.04, 1],
          [0.19, -0.55, 0.08, 1],
        ].map(([sx, sy, sz, rot], i) => (
          <RoundedBox
            key={i}
            args={[0.16, 0.1, 0.04]}
            radius={0.02}
            smoothness={2}
            material={flatMat(i % 2 ? '#e8dfdc' : '#c4b8b5')}
            position={[CHIMNEY.x + sx, CHIMNEY.y + sy, CHIMNEY.z + sz]}
            rotation={[0, rot ? Math.PI / 2 : 0, 0]}
          />
        ))}
        <RoundedBox args={[0.46, 0.13, 0.46]} radius={0.05} smoothness={2} material={flatMat('#e3dad7')} position={[CHIMNEY.x, CHIMNEY.y + 0.02, CHIMNEY.z]} />

        {/* 拱門：蜜桃色門框 + 粉藍色門板 + 愛心小窗 */}
        <mesh geometry={frameGeo} material={flatMat('#f2b9a3')} position={[0, BASE - 0.02, D / 2 + 0.01]} />
        <mesh geometry={holeGeo} material={doorway} position={[0, BASE, D / 2 + 0.03]} />
        <group ref={door} position={[-0.25, BASE, D / 2 + 0.06]}>
          <mesh geometry={doorGeo} material={flatMat('#b4c3f2', 0.6)} position={[0.25, 0, 0]} />
          {/* 木紋直線 */}
          {[-0.12, 0, 0.12].map((lx) => (
            <mesh key={lx} material={flatMat('#a2b2e6')} position={[0.25 + lx, 0.32, 0.036]}>
              <boxGeometry args={[0.012, 0.52, 0.01]} />
            </mesh>
          ))}
          <mesh geometry={heartGeo} material={glowGlass} position={[0.25, 0.64, 0.035]} />
          <mesh material={flatMat('#f2b9a3', 0.4)} position={[0.42, 0.4, 0.05]}>
            <sphereGeometry args={[0.035, 12, 10]} />
          </mesh>
        </group>

        {/* 前窗 */}
        {[-0.66, 0.66].map((wx) => (
          <group key={wx} position={[wx, BASE + 0.8, D / 2 + 0.02]}>
            <mesh geometry={frameGeo} material={flatMat('#fff6ee')} position={[0, -0.24, 0]} scale={[0.68, 0.5, 1]} />
            <mesh geometry={holeGeo} material={glowGlass} position={[0, -0.21, 0.02]} scale={[0.68, 0.47, 1]} />
            <mesh material={flatMat('#fff6ee')} position={[0, 0.0, 0.04]}>
              <boxGeometry args={[0.03, 0.42, 0.02]} />
            </mesh>
            <mesh material={flatMat('#fff6ee')} position={[0, -0.02, 0.04]}>
              <boxGeometry args={[0.34, 0.03, 0.02]} />
            </mesh>
            {/* 花箱 */}
            <RoundedBox args={[0.48, 0.12, 0.15]} radius={0.04} smoothness={2} material={flatMat('#f3b4c6')} position={[0, -0.3, 0.07]} />
            {[-0.16, -0.05, 0.06, 0.17].map((fx, i) => (
              <mesh key={fx} geometry={bulbGeo} material={flatMat(['#ff9ec0', '#d9c6ff', '#fff6ee', '#ffc2d6'][i])} position={[fx, -0.21, 0.08]} scale={0.055} />
            ))}
          </group>
        ))}
        {/* 側窗（圓拱） */}
        {[-1, 1].map((side) => (
          <group key={side} position={[side * (W / 2 + 0.02), BASE + 0.55, 0]} rotation={[0, side * (Math.PI / 2), 0]}>
            <mesh geometry={frameGeo} material={flatMat('#fff6ee')} scale={[0.72, 0.62, 1]} />
            <mesh geometry={holeGeo} material={glowGlass} position={[0, 0.03, 0.02]} scale={[0.72, 0.58, 1]} />
          </group>
        ))}
        {/* 山牆圓窗 + 小花箱 */}
        <mesh material={flatMat('#fff6ee')} position={[0, BASE + H + 0.42, D / 2 + 0.01]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.22, 0.22, 0.05, 24]} />
        </mesh>
        <mesh material={glowGlass} position={[0, BASE + H + 0.42, D / 2 + 0.03]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.16, 0.16, 0.05, 24]} />
        </mesh>
        <mesh material={flatMat('#fff6ee')} position={[0, BASE + H + 0.42, D / 2 + 0.06]}>
          <boxGeometry args={[0.025, 0.32, 0.02]} />
        </mesh>
        <mesh material={flatMat('#fff6ee')} position={[0, BASE + H + 0.42, D / 2 + 0.06]}>
          <boxGeometry args={[0.32, 0.025, 0.02]} />
        </mesh>
        <RoundedBox args={[0.42, 0.1, 0.13]} radius={0.04} smoothness={2} material={flatMat('#f3b4c6')} position={[0, BASE + H + 0.16, D / 2 + 0.07]} />
        {[-0.13, 0, 0.13].map((fx, i) => (
          <mesh key={fx} geometry={bulbGeo} material={flatMat(['#d9c6ff', '#ff9ec0', '#fff6ee'][i])} position={[fx, BASE + H + 0.23, D / 2 + 0.08]} scale={0.05} />
        ))}

        {/* 門前台階 */}
        <RoundedBox args={[0.78, 0.1, 0.34]} radius={0.04} smoothness={2} material={flatMat('#efe2ee')} position={[0, 0.06, D / 2 + 0.3]} />
        {/* 門邊的小石頭 */}
        {[
          [-0.46, 0.06],
          [0.48, 0.05],
        ].map(([sx, sy], i) => (
          <mesh key={i} geometry={stoneGeo} material={flatMat(i ? '#d9c6ff' : '#f6c9d9')} position={[sx, sy, D / 2 + 0.18]} scale={[0.09, 0.07, 0.08]} />
        ))}
      </group>
      <pointLight ref={light} position={[0, 1.0, D / 2 + 0.9]} color="#ffc98a" distance={7} decay={2} />
      <Smoke />
    </group>
  )
}
