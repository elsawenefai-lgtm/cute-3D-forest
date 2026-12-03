import { useMemo, useRef } from 'react'
import { useFrame, type ThreeEvent } from '@react-three/fiber'
import { RoundedBox } from '@react-three/drei'
import * as THREE from 'three'
import { flatMat, glowMat, groundHeight } from '../lib/terrain'
import { isTap, useGlow, useHover, useJelly } from '../lib/interaction'
import { sceneState } from '../lib/state'
import { doors } from '../lib/player'
import { showToast } from '../lib/store'
import { CHURCH } from '../lib/islandLayout'
import { emitParticles } from './Particles'
import { enterChurch } from './Outdoor'
import { HoverLabel } from './HoverLabel'

const { w: W, d: D } = CHURCH
const BASE = 0.12
const WALL_H = 1.55
const WALL_TOP = BASE + WALL_H
const ROOF_H = 0.95
const TOWER = 0.95
const TOWER_H = 2.75
const TOWER_Z = D / 2 + 0.22
const FRONT = TOWER_Z + TOWER / 2

const WALL = '#fffaf4'
const ROOF = '#9fc4ef'
const ROOF_DARK = '#86b2e4'
const TRIM = '#f7c9da'

const ball = new THREE.SphereGeometry(1, 20, 14)

/** 半圓拱形 */
function archShape(w: number, h: number, y0 = 0) {
  const s = new THREE.Shape()
  const r = w / 2
  s.moveTo(-r, y0)
  s.lineTo(r, y0)
  s.lineTo(r, y0 + h - r)
  s.absarc(0, y0 + h - r, r, 0, Math.PI, false)
  s.lineTo(-r, y0)
  return s
}

/** 彩繪玻璃貼圖：一格一格的粉彩色玻璃 + 深色鉛條 */
function stainedTexture(seed: number) {
  const c = document.createElement('canvas')
  c.width = 64
  c.height = 128
  const ctx = c.getContext('2d')!
  const colors = ['#ffb3c8', '#c9b6ff', '#9fd8f5', '#fff0a8', '#b5ecd6', '#ffcfa8']
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 4; x++) {
      ctx.fillStyle = colors[(x * 3 + y * 2 + seed) % colors.length]
      ctx.fillRect(x * 16, y * 16, 16, 16)
    }
  }
  // 中間一朵花
  ctx.fillStyle = '#ffffff'
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2
    ctx.beginPath()
    ctx.arc(32 + Math.cos(a) * 9, 48 + Math.sin(a) * 9, 6, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.fillStyle = '#ffd23d'
  ctx.beginPath()
  ctx.arc(32, 48, 6, 0, Math.PI * 2)
  ctx.fill()
  ctx.strokeStyle = '#6b5a70'
  ctx.lineWidth = 2
  for (let x = 0; x <= 64; x += 16) {
    ctx.beginPath()
    ctx.moveTo(x, 0)
    ctx.lineTo(x, 128)
    ctx.stroke()
  }
  for (let y = 0; y <= 128; y += 16) {
    ctx.beginPath()
    ctx.moveTo(0, y)
    ctx.lineTo(64, y)
    ctx.stroke()
  }
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

/** 玫瑰花窗：圓形的花瓣彩繪玻璃 */
function roseTexture() {
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const ctx = c.getContext('2d')!
  const colors = ['#ffb3c8', '#c9b6ff', '#9fd8f5', '#fff0a8', '#b5ecd6', '#ffcfa8', '#ff9ec0', '#a9c8ff']
  ctx.fillStyle = '#6b5a70'
  ctx.beginPath()
  ctx.arc(64, 64, 64, 0, Math.PI * 2)
  ctx.fill()
  for (let i = 0; i < 8; i++) {
    const a0 = (i / 8) * Math.PI * 2
    ctx.fillStyle = colors[i]
    ctx.beginPath()
    ctx.moveTo(64, 64)
    ctx.arc(64, 64, 58, a0 + 0.03, a0 + Math.PI / 4 - 0.03)
    ctx.closePath()
    ctx.fill()
  }
  ctx.fillStyle = '#ffffff'
  ctx.beginPath()
  ctx.arc(64, 64, 18, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#ffd23d'
  ctx.beginPath()
  ctx.arc(64, 64, 10, 0, Math.PI * 2)
  ctx.fill()
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

function StainedWindow({ w, h, map, glow }: { w: number; h: number; map: THREE.Texture; glow: THREE.MeshStandardMaterial }) {
  const geo = useMemo(() => {
    const g = new THREE.ShapeGeometry(archShape(w, h), 16)
    // 讓貼圖對齊拱形
    const pos = g.attributes.position as THREE.BufferAttribute
    const uv = new Float32Array(pos.count * 2)
    for (let i = 0; i < pos.count; i++) {
      uv[i * 2] = pos.getX(i) / w + 0.5
      uv[i * 2 + 1] = pos.getY(i) / h
    }
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
    return g
  }, [w, h])
  const frame = useMemo(() => {
    const s = archShape(w + 0.12, h + 0.06, -0.06)
    const hole = new THREE.Path()
    const r = w / 2
    hole.moveTo(-r, 0)
    hole.lineTo(-r, h - r)
    hole.absarc(0, h - r, r, Math.PI, 0, true)
    hole.lineTo(r, 0)
    hole.lineTo(-r, 0)
    s.holes.push(hole)
    return new THREE.ExtrudeGeometry(s, { depth: 0.04, bevelEnabled: false, curveSegments: 16 })
  }, [w, h])
  const mat = useMemo(() => {
    const m = glow.clone()
    m.map = map
    m.emissiveMap = map
    return m
  }, [glow, map])
  return (
    <group>
      <mesh geometry={frame} material={flatMat(TRIM, 0.7)} />
      <mesh geometry={geo} material={mat} position={[0, 0, 0.01]} />
    </group>
  )
}

function ChurchDoor() {
  const leaf = useRef<THREE.Group>(null!)
  const geo = useMemo(
    () => ({
      frame: new THREE.ExtrudeGeometry(
        (() => {
          const s = archShape(0.72, 1.08, -0.06)
          const hole = new THREE.Path()
          hole.moveTo(-0.29, 0)
          hole.lineTo(-0.29, 0.98 - 0.29)
          hole.absarc(0, 0.98 - 0.29, 0.29, Math.PI, 0, true)
          hole.lineTo(0.29, 0)
          hole.lineTo(-0.29, 0)
          s.holes.push(hole)
          return s
        })(),
        { depth: 0.06, bevelEnabled: true, bevelSize: 0.015, bevelThickness: 0.015, bevelSegments: 2, curveSegments: 16 },
      ),
      hole: new THREE.ShapeGeometry(archShape(0.58, 0.98), 16),
      leaf: new THREE.ExtrudeGeometry(archShape(0.56, 0.96), { depth: 0.04, bevelEnabled: false, curveSegments: 16 }),
    }),
    [],
  )
  useFrame((_, dt) => {
    doors.church.value = THREE.MathUtils.damp(doors.church.value, doors.church.target, 6, dt)
    leaf.current.rotation.y = -doors.church.value * 1.5
  })
  return (
    <group position={[0, BASE, FRONT]}>
      <mesh geometry={geo.hole} material={flatMat('#ffe7b8', 0.9)} position={[0, 0, 0.005]} />
      <mesh geometry={geo.frame} material={flatMat(TRIM, 0.7)} />
      <group ref={leaf} position={[-0.28, 0.01, 0.04]}>
        <group position={[0.28, 0, 0]}>
          <mesh geometry={geo.leaf} material={flatMat('#c98b56', 0.8)} />
          {[-0.12, 0, 0.12].map((x) => (
            <mesh key={x} material={flatMat('#a8693c', 0.8)} position={[x, 0.42, 0.045]}>
              <boxGeometry args={[0.012, 0.78, 0.01]} />
            </mesh>
          ))}
          <mesh geometry={ball} material={flatMat('#f2c14e', 0.35)} position={[0.18, 0.45, 0.06]} scale={0.03} />
          {/* 門上的小愛心 */}
          {[-1, 1].map((s) => (
            <mesh key={s} geometry={ball} material={flatMat('#ff9ec0', 0.6)} position={[s * 0.025, 0.74, 0.05]} rotation={[0, 0, s * 0.6]} scale={[0.03, 0.045, 0.01]} />
          ))}
        </group>
      </group>
    </group>
  )
}

/** 鐘樓裡會擺動的鐘 */
function Bell({ swing }: { swing: React.MutableRefObject<number> }) {
  const ref = useRef<THREE.Group>(null!)
  const geo = useMemo(
    () =>
      new THREE.LatheGeometry(
        [
          [0.0, 0.0],
          [0.05, 0.0],
          [0.07, -0.05],
          [0.1, -0.15],
          [0.16, -0.26],
          [0.17, -0.3],
          [0.0, -0.3],
        ].map(([r, y]) => new THREE.Vector2(r, y)),
        24,
      ),
    [],
  )
  useFrame(({ clock }, dt) => {
    swing.current = Math.max(0, swing.current - dt * 0.6)
    ref.current.rotation.x = Math.sin(clock.elapsedTime * 7) * 0.5 * swing.current + Math.sin(clock.elapsedTime * 1.2) * 0.03
  })
  return (
    <group ref={ref}>
      <mesh geometry={geo} material={flatMat('#ffd76a', 0.35)} />
      <mesh geometry={ball} material={flatMat('#e0b040', 0.4)} position={[0, -0.3, 0]} scale={0.04} />
    </group>
  )
}

export function Church() {
  const { hovered, handlers } = useHover()
  const { ref, trigger } = useJelly(hovered, 0.08, 1.02)
  const wallMat = useMemo(() => glowMat(WALL, 0.9), [])
  const roofMat = useMemo(() => glowMat(ROOF, 0.6), [])
  useGlow([wallMat, roofMat], hovered, 0.15)
  const glassGlow = useMemo(() => new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: new THREE.Color('#ffffff'), emissiveIntensity: 0.25, roughness: 0.3 }), [])
  const maps = useMemo(() => [stainedTexture(0), stainedTexture(2), stainedTexture(4)], [])
  const rose = useMemo(roseTexture, [])
  const swing = useRef(0)
  const light = useRef<THREE.PointLight>(null!)
  const y = groundHeight(CHURCH.x, CHURCH.z) - 0.05

  const roof = useMemo(() => {
    const half = W / 2 + 0.22
    const len = Math.hypot(half, ROOF_H)
    const ang = Math.atan2(ROOF_H, half)
    const gable = new THREE.Shape()
    gable.moveTo(-W / 2, 0)
    gable.lineTo(W / 2, 0)
    gable.lineTo(0, ROOF_H - 0.05)
    gable.lineTo(-W / 2, 0)
    return { len, ang, half, gable: new THREE.ExtrudeGeometry(gable, { depth: 0.05, bevelEnabled: false }) }
  }, [])

  useFrame(({ clock }) => {
    const g = sceneState.nums.glow
    glassGlow.emissiveIntensity = 0.25 + g * 0.9 + Math.sin(clock.elapsedTime * 1.5) * 0.03
    light.current.intensity = g * 3.5
  })

  const onClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation()
    if (!isTap(e)) return
    trigger()
    swing.current = 1
    const p = new THREE.Vector3()
    ref.current.getWorldPosition(p)
    p.y += TOWER_H + 0.6
    emitParticles({ kind: 'star', position: p, count: 10, colors: ['#ffe066', '#fff4b8', '#c9b6ff', '#ffffff'], speed: 1.0, upward: 1.6, drag: 0.9, life: 1.8, size: 0.22, spread: 0.3 })
    showToast('🔔 噹～噹～ 歡迎來到森之教堂')
    enterChurch()
  }

  return (
    <group position={[CHURCH.x, y, CHURCH.z]} rotation={[0, CHURCH.rot, 0]}>
      <group ref={ref} onClick={onClick} {...handlers}>
        <HoverLabel show={hovered} icon="⛪" text="森之教堂" y={4.6} />
        {/* 石頭地基 + 白色牆身 */}
        <RoundedBox args={[W + 0.24, BASE, D + 0.24]} radius={0.05} smoothness={2} material={flatMat('#e9dfe6', 0.9)} position={[0, BASE / 2, 0]} />
        <RoundedBox args={[W, WALL_H, D]} radius={0.06} smoothness={3} material={wallMat} position={[0, BASE + WALL_H / 2, 0]} />
        <RoundedBox args={[W + 0.04, 0.12, D + 0.04]} radius={0.05} smoothness={2} material={flatMat(TRIM, 0.7)} position={[0, BASE + 0.22, 0]} />
        {/* 斜屋頂 + 屋脊 + 前後山牆 */}
        {[-1, 1].map((s) => (
          <mesh key={s} material={roofMat} position={[(s * roof.half) / 2, WALL_TOP + ROOF_H / 2, 0]} rotation={[0, 0, -s * roof.ang]}>
            <boxGeometry args={[roof.len + 0.06, 0.1, D + 0.36]} />
          </mesh>
        ))}
        <mesh material={flatMat(ROOF_DARK, 0.6)} position={[0, WALL_TOP + ROOF_H + 0.02, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.07, 0.07, D + 0.4, 12]} />
        </mesh>
        <mesh geometry={roof.gable} material={wallMat} position={[0, WALL_TOP, -D / 2 - 0.02]} />
        <mesh geometry={roof.gable} material={wallMat} position={[0, WALL_TOP, D / 2 - 0.03]} />
        {/* 兩側的彩繪玻璃拱窗 */}
        {[-1, 1].map((s) =>
          [-0.95, 0, 0.95].map((z, i) => (
            <group key={`${s}${z}`} position={[s * (W / 2 + 0.005), BASE + 0.5, z]} rotation={[0, (s * Math.PI) / 2, 0]}>
              <StainedWindow w={0.38} h={0.82} map={maps[(i + (s > 0 ? 1 : 0)) % maps.length]} glow={glassGlow} />
            </group>
          )),
        )}

        {/* 正面的鐘樓 */}
        <RoundedBox args={[TOWER, TOWER_H, TOWER]} radius={0.05} smoothness={2} material={wallMat} position={[0, TOWER_H / 2 + 0.02, TOWER_Z]} />
        <RoundedBox args={[TOWER + 0.08, 0.1, TOWER + 0.08]} radius={0.04} smoothness={2} material={flatMat(TRIM, 0.7)} position={[0, TOWER_H - 0.62, TOWER_Z]} />
        {/* 鐘樓的拱形開口（四面）與鐘 */}
        {[0, 1, 2, 3].map((i) => {
          const a = (i * Math.PI) / 2
          return (
            <group key={i} position={[Math.sin(a) * (TOWER / 2 + 0.005), TOWER_H - 0.55, TOWER_Z + Math.cos(a) * (TOWER / 2 + 0.005)]} rotation={[0, a, 0]}>
              <mesh material={flatMat('#5f5470', 0.9)}>
                <shapeGeometry args={[archShape(0.42, 0.48), 12]} />
              </mesh>
            </group>
          )
        })}
        <group position={[0, TOWER_H - 0.1, TOWER_Z + TOWER / 2 + 0.02]}>
          <Bell swing={swing} />
        </group>
        {/* 尖塔 + 金色十字 */}
        <mesh material={roofMat} position={[0, TOWER_H + 0.62, TOWER_Z]} rotation={[0, Math.PI / 4, 0]}>
          <coneGeometry args={[0.76, 1.25, 4]} />
        </mesh>
        <group position={[0, TOWER_H + 1.38, TOWER_Z]}>
          <mesh material={flatMat('#ffd76a', 0.35)}>
            <boxGeometry args={[0.05, 0.34, 0.05]} />
          </mesh>
          <mesh material={flatMat('#ffd76a', 0.35)} position={[0, 0.06, 0]}>
            <boxGeometry args={[0.2, 0.05, 0.05]} />
          </mesh>
        </group>
        {/* 鐘樓正面的玫瑰花窗 */}
        <mesh position={[0, TOWER_H - 1.25, FRONT + 0.01]}>
          <circleGeometry args={[0.24, 32]} />
          <meshStandardMaterial map={rose} emissive={new THREE.Color('#ffffff')} emissiveMap={rose} emissiveIntensity={0.3} roughness={0.3} />
        </mesh>
        <mesh material={flatMat(TRIM, 0.7)} position={[0, TOWER_H - 1.25, FRONT + 0.005]}>
          <torusGeometry args={[0.25, 0.035, 8, 32]} />
        </mesh>
        <ChurchDoor />
        {/* 門前台階與兩旁的花叢 */}
        <RoundedBox args={[1.0, 0.1, 0.4]} radius={0.04} smoothness={2} material={flatMat('#f1e6ee', 0.8)} position={[0, 0.05, FRONT + 0.22]} />
        {[-1, 1].map((s) => (
          <group key={s} position={[s * 0.75, 0, FRONT + 0.1]}>
            <mesh geometry={ball} material={flatMat('#a8e2b4', 0.9)} position={[0, 0.16, 0]} scale={[0.22, 0.18, 0.2]} />
            {[0, 2.1, 4.2].map((a) => (
              <mesh key={a} geometry={ball} material={flatMat(s > 0 ? '#ffffff' : '#ffb3c8', 0.7)} position={[Math.cos(a) * 0.12, 0.28, Math.sin(a) * 0.1]} scale={0.045} />
            ))}
          </group>
        ))}
      </group>
      <pointLight ref={light} position={[0, 1.0, FRONT + 0.8]} color="#ffd9a8" distance={5} decay={2} />
    </group>
  )
}

/** 教堂門口外面的位置（本地 z 往前） */
export function churchPoint(lz: number, lx = 0) {
  const c = Math.cos(CHURCH.rot)
  const s = Math.sin(CHURCH.rot)
  return new THREE.Vector3(CHURCH.x + lx * c + lz * s, 0, CHURCH.z - lx * s + lz * c)
}
export const CHURCH_FRONT = FRONT
