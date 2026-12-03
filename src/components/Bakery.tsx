import { useMemo, useRef } from 'react'
import { useFrame, type ThreeEvent } from '@react-three/fiber'
import { RoundedBox } from '@react-three/drei'
import * as THREE from 'three'
import { flatMat, glowMat, groundHeight, seeded } from '../lib/terrain'
import { isTap, useGlow, useHover, useJelly } from '../lib/interaction'
import { sceneState } from '../lib/state'
import { doors } from '../lib/player'
import { showToast } from '../lib/store'
import { BAKERY, BAKERY_D, BAKERY_W } from '../lib/bakeryLayout'
import { canvasTexture, roundRect } from '../lib/textTexture'
import { emitParticles } from './Particles'
import { BreadModel, Bun } from './Breads'
import { enterBakery } from './Outdoor'
import { HoverLabel } from './HoverLabel'

const BASE = 0.14
const WALL_H = 1.32
const WALL_TOP = BASE + WALL_H
const CHEESE_H = 0.5
const CHEESE_TOP = WALL_TOP + CHEESE_H
const FRONT = BAKERY_D / 2

const WOOD = '#c98b56'
const WOOD_DARK = '#a8693c'
const CHEESE = '#ffe58f'
const CHEESE_HOLE = '#f2c95c'

const ball = new THREE.SphereGeometry(1, 28, 18)
const halfBall = new THREE.SphereGeometry(1, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2)

/* ---------------- 半圓拱形 ---------------- */

function archPath(target: THREE.Shape | THREE.Path, w: number, h: number, y0 = 0, cw = false) {
  const r = w / 2
  if (!cw) {
    target.moveTo(-r, y0)
    target.lineTo(r, y0)
    target.lineTo(r, y0 + h - r)
    target.absarc(0, y0 + h - r, r, 0, Math.PI, false)
    target.lineTo(-r, y0)
  } else {
    target.moveTo(-r, y0)
    target.lineTo(-r, y0 + h - r)
    target.absarc(0, y0 + h - r, r, Math.PI, 0, true)
    target.lineTo(r, y0)
    target.lineTo(-r, y0)
  }
}
function archShape(w: number, h: number) {
  const s = new THREE.Shape()
  archPath(s, w, h)
  return s
}
/** 拱形外框：外圈比開口大一圈 t，中間挖空 */
function archFrame(w: number, h: number, t: number, depth: number) {
  const s = new THREE.Shape()
  archPath(s, w + t * 2, h + t * 2, -t)
  const hole = new THREE.Path()
  archPath(hole, w, h, 0, true)
  s.holes.push(hole)
  return new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 2, curveSegments: 20 })
}

/* ---------------- 招牌貼圖 ---------------- */

function signTexture() {
  return canvasTexture(300, 80, (ctx, font) => {
    ctx.fillStyle = '#fff4dc'
    roundRect(ctx, 0, 0, 300, 80, 26)
    ctx.fill()
    ctx.strokeStyle = '#d99a5b'
    ctx.lineWidth = 5
    roundRect(ctx, 6, 6, 288, 68, 21)
    ctx.stroke()
    ctx.fillStyle = '#9a5a32'
    ctx.font = `900 42px ${font}`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText('BAKERY', 150, 43)
    ctx.font = `28px ${font}`
    ctx.fillText('🥐', 36, 42)
    ctx.fillText('🍞', 264, 42)
  })
}

/* ---------------- 窗戶：半圓拱形透明玻璃，裡面擺著麵包 ---------------- */

const WIN_W = 0.54
const WIN_H = 0.66

function ArchWindow({ glass, side }: { glass: THREE.Material; side: number }) {
  const geo = useMemo(
    () => ({
      frame: archFrame(WIN_W, WIN_H, 0.07, 0.12),
      back: new THREE.ShapeGeometry(archShape(WIN_W, WIN_H), 20),
    }),
    [],
  )
  const items = side < 0 ? (['melon', 'crumble', 'donut'] as const) : (['catToast', 'hazelnut', 'matcha'] as const)
  return (
    <group>
      {/* 窗內的暖色背景與小層架 */}
      <mesh geometry={geo.back} material={flatMat('#ffe7b8', 0.9)} position={[0, 0, 0.005]} />
      {[0.12, 0.38].map((y) => (
        <mesh key={y} material={flatMat(WOOD, 0.8)} position={[0, y, 0.04]}>
          <boxGeometry args={[WIN_W - 0.02, 0.025, 0.07]} />
        </mesh>
      ))}
      {items.map((id, i) => (
        <group key={id} position={[(i - 1) * 0.16, i === 1 ? 0.39 : 0.13, 0.05]} scale={0.75}>
          <BreadModel id={id} />
        </group>
      ))}
      <group position={[0, 0.39, 0.05]}>
        {[-0.16, 0.16].map((x) => (
          <group key={x} position={[x, 0, 0]} scale={0.7}>
            <Bun />
          </group>
        ))}
      </group>
      {/* 透明玻璃 */}
      <mesh geometry={geo.back} material={glass} position={[0, 0, 0.1]} renderOrder={2} />
      <mesh geometry={geo.frame} material={flatMat(WOOD, 0.7)} />
      {/* 白色窗台 */}
      <RoundedBox args={[WIN_W + 0.3, 0.07, 0.2]} radius={0.03} smoothness={2} material={flatMat('#fff8ea', 0.6)} position={[0, -0.07, 0.1]} />
    </group>
  )
}

/* ---------------- 黃白條紋小遮雨棚 ---------------- */

function Awning({ w = 0.86 }: { w?: number }) {
  const n = 5
  return (
    <group rotation={[0.55, 0, 0]}>
      {Array.from({ length: n }, (_, i) => (
        <mesh key={i} material={flatMat(i % 2 ? '#fffaf0' : '#f5bf3c', 0.6)} position={[-w / 2 + (i + 0.5) * (w / n), 0, 0.17]}>
          <boxGeometry args={[w / n, 0.03, 0.34]} />
        </mesh>
      ))}
      {Array.from({ length: n }, (_, i) => (
        <mesh key={'s' + i} geometry={halfBall} material={flatMat(i % 2 ? '#fffaf0' : '#f5bf3c', 0.6)} position={[-w / 2 + (i + 0.5) * (w / n), 0, 0.34]} rotation={[Math.PI / 2, 0, 0]} scale={[w / n / 2, 0.07, 0.07]} />
      ))}
    </group>
  )
}

/* ---------------- 店門：半圓拱形玻璃門 ---------------- */

const DOOR_W = 0.6
const DOOR_H = 1.0

function BakeryDoor({ glass }: { glass: THREE.Material }) {
  const panel = useRef<THREE.Group>(null!)
  const geo = useMemo(
    () => ({
      frame: archFrame(DOOR_W, DOOR_H, 0.08, 0.1),
      hole: new THREE.ShapeGeometry(archShape(DOOR_W, DOOR_H), 20),
      leafFrame: archFrame(DOOR_W - 0.12, DOOR_H - 0.08, 0.05, 0.04),
      leafGlass: new THREE.ShapeGeometry(archShape(DOOR_W - 0.12, DOOR_H - 0.08), 20),
    }),
    [],
  )
  useFrame((_, dt) => {
    doors.bakery.value = THREE.MathUtils.damp(doors.bakery.value, doors.bakery.target, 6, dt)
    panel.current.rotation.y = -doors.bakery.value * 1.5
  })
  return (
    <group position={[0, BASE, FRONT]}>
      {/* 門洞裡看得到的店內暖光 */}
      <mesh geometry={geo.hole} material={flatMat('#ffdca0', 0.9)} position={[0, 0, 0.005]} />
      <mesh material={flatMat(WOOD, 0.8)} position={[0, 0.55, 0.02]}>
        <boxGeometry args={[DOOR_W - 0.04, 0.03, 0.04]} />
      </mesh>
      {[-0.15, 0, 0.15].map((x) => (
        <group key={x} position={[x, 0.565, 0.03]} scale={0.6}>
          <Bun color={x === 0 ? '#d98f45' : '#e8a95a'} />
        </group>
      ))}
      <mesh geometry={geo.frame} material={flatMat(WOOD, 0.7)} />
      {/* 可以打開的門扇（鉸鏈在左邊） */}
      <group ref={panel} position={[-DOOR_W / 2, 0, 0.06]}>
        <group position={[DOOR_W / 2, 0.02, 0]}>
          <mesh geometry={geo.leafGlass} material={glass} position={[0, 0, 0.02]} renderOrder={2} />
          <mesh geometry={geo.leafFrame} material={flatMat(WOOD_DARK, 0.7)} />
          <mesh material={flatMat(WOOD_DARK, 0.7)} position={[0, 0.42, 0.02]}>
            <boxGeometry args={[DOOR_W - 0.12, 0.04, 0.04]} />
          </mesh>
          <mesh geometry={ball} material={flatMat('#f2c14e', 0.35)} position={[0.2, 0.45, 0.07]} scale={0.035} />
        </group>
      </group>
    </group>
  )
}

/* ---------------- 起司層上的洞 ---------------- */

function CheeseHoles() {
  const holes = useMemo(() => {
    const rnd = seeded(12)
    const list: { pos: [number, number, number]; rot: number; r: number }[] = []
    const add = (n: number, face: 'front' | 'left' | 'right') => {
      for (let i = 0; i < n; i++) {
        const r = 0.035 + rnd() * 0.06
        const y = WALL_TOP + 0.1 + rnd() * (CHEESE_H - 0.2)
        if (face === 'front') list.push({ pos: [(rnd() - 0.5) * (BAKERY_W - 0.2), y, FRONT + 0.081], rot: 0, r })
        else {
          const s = face === 'left' ? -1 : 1
          list.push({ pos: [s * (BAKERY_W / 2 + 0.081), y, (rnd() - 0.5) * (BAKERY_D - 0.2)], rot: (s * Math.PI) / 2, r })
        }
      }
    }
    add(9, 'front')
    add(5, 'left')
    add(5, 'right')
    return list
  }, [])
  return (
    <>
      {holes.map((h, i) => (
        <mesh key={i} geometry={ball} material={flatMat(CHEESE_HOLE, 0.8)} position={h.pos} rotation={[0, h.rot, 0]} scale={[h.r, h.r, 0.012]} />
      ))}
    </>
  )
}

/* ---------------- 屋頂上的大麵包 ---------------- */

function BigBread({ crust }: { crust: THREE.MeshStandardMaterial }) {
  const lobes = [-0.82, 0, 0.82]
  const flour = useMemo(() => {
    const rnd = seeded(31)
    return Array.from({ length: 46 }, () => {
      const li = Math.floor(rnd() * 3)
      const a = rnd() * Math.PI * 2
      const d = Math.sqrt(rnd()) * 0.85
      const x = lobes[li] + Math.cos(a) * d * 0.5
      const z = Math.sin(a) * d * (BAKERY_D / 2)
      // 貼在麵包表面上
      const nx = (x - lobes[li]) / 0.6
      const nz = z / (BAKERY_D / 2 + 0.2)
      const y = 0.44 * Math.sqrt(Math.max(0, 1 - nx * nx - nz * nz))
      return { x, y, z, s: 0.012 + rnd() * 0.016 }
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  return (
    <group position={[0, CHEESE_TOP, 0]}>
      {/* 麵包底部，往外凸出蓋住起司層 */}
      <RoundedBox args={[BAKERY_W + 0.42, 0.3, BAKERY_D + 0.4]} radius={0.14} smoothness={3} material={crust} position={[0, 0.1, 0]} />
      {/* 三段鼓起來的麵包 */}
      {lobes.map((x, i) => (
        <group key={x} position={[x, 0.18, 0]}>
          <mesh geometry={halfBall} material={crust} scale={[0.62, 0.46, BAKERY_D / 2 + 0.2]} rotation={[0, 0, (i - 1) * -0.06]} />
          {/* 頂部烤得比較淺的割紋 */}
          <mesh geometry={ball} material={flatMat('#f7cf86', 0.75)} position={[0, 0.38, 0]} scale={[0.1, 0.06, BAKERY_D / 2 - 0.05]} />
        </group>
      ))}
      {/* 麵包上的氣孔 */}
      {[
        [-1.05, 0.33, 0.62],
        [-0.55, 0.4, 0.55],
        [0.15, 0.48, 0.5],
        [0.6, 0.32, 0.72],
        [1.1, 0.36, 0.5],
      ].map(([x, y, z], i) => (
        <mesh key={i} geometry={ball} material={flatMat('#c9833d', 0.8)} position={[x, y, z]} rotation={[-0.7, 0, 0]} scale={[0.05, 0.05, 0.012]} />
      ))}
      {/* 撒上的糖粉 */}
      {flour.map((f, i) => (
        <mesh key={i} geometry={ball} material={flatMat('#fffaf2', 0.9)} position={[f.x, 0.18 + f.y, f.z]} scale={f.s} />
      ))}
    </group>
  )
}

/* ---------------- 麵包店本體 ---------------- */

export function Bakery() {
  const { hovered, handlers } = useHover()
  const { ref, trigger } = useJelly(hovered, 0.1, 1.03)
  const wallMat = useMemo(() => glowMat('#fff0bf', 0.9), [])
  const crust = useMemo(() => glowMat('#e9a04e', 0.75), [])
  const cheese = useMemo(() => glowMat(CHEESE, 0.8), [])
  useGlow([wallMat, crust, cheese], hovered, 0.16)
  const glass = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#e6f6ff',
        transparent: true,
        opacity: 0.28,
        roughness: 0.05,
        metalness: 0.1,
        emissive: new THREE.Color('#ffd9a0'),
        emissiveIntensity: 0.05,
        depthWrite: false,
      }),
    [],
  )
  const signTex = useMemo(signTexture, [])
  const light = useRef<THREE.PointLight>(null!)
  const y = groundHeight(BAKERY.x, BAKERY.z) - 0.06

  useFrame(() => {
    const g = sceneState.nums.glow
    glass.emissiveIntensity = 0.05 + g * 0.5
    light.current.intensity = g * 4
  })

  const onClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation()
    if (!isTap(e)) return
    trigger()
    const p = new THREE.Vector3()
    ref.current.getWorldPosition(p)
    p.y += CHEESE_TOP + 0.7
    emitParticles({ kind: 'star', position: p, count: 8, colors: ['#ffe066', '#f5bf3c', '#ffffff'], speed: 0.8, upward: 1.8, drag: 0.9, life: 1.8, size: 0.24, spread: 0.4 })
    showToast('🥐 剛出爐的麵包好香～歡迎光臨！')
    enterBakery()
  }

  return (
    <group position={[BAKERY.x, y, BAKERY.z]} rotation={[0, BAKERY.rot, 0]}>
      <group ref={ref} onClick={onClick} {...handlers}>
        <HoverLabel show={hovered} icon="🥐" text="麵包店" y={3.1} />
        {/* 咖啡色底座 + 奶油黃牆 */}
        <RoundedBox args={[BAKERY_W + 0.24, BASE, BAKERY_D + 0.24]} radius={0.05} smoothness={2} material={flatMat(WOOD, 0.8)} position={[0, BASE / 2, 0]} />
        <RoundedBox args={[BAKERY_W, WALL_H, BAKERY_D]} radius={0.08} smoothness={3} material={wallMat} position={[0, BASE + WALL_H / 2, 0]} />
        {/* 起司層：比牆稍寬，下緣有起司融化的波浪 */}
        <RoundedBox args={[BAKERY_W + 0.16, CHEESE_H, BAKERY_D + 0.16]} radius={0.1} smoothness={3} material={cheese} position={[0, WALL_TOP + CHEESE_H / 2, 0]} />
        {Array.from({ length: 9 }, (_, i) => (
          <mesh key={i} geometry={halfBall} material={cheese} position={[-(BAKERY_W - 0.1) / 2 + (i + 0.5) * ((BAKERY_W - 0.1) / 9), WALL_TOP + 0.02, FRONT + 0.05]} rotation={[Math.PI, 0, 0]} scale={[0.12, 0.05 + (i % 3) * 0.035, 0.04]} />
        ))}
        <CheeseHoles />
        <BigBread crust={crust} />

        {/* 招牌 */}
        <RoundedBox args={[0.98, 0.3, 0.06]} radius={0.06} smoothness={2} material={flatMat(WOOD, 0.7)} position={[0, BASE + DOOR_H + 0.22, FRONT + 0.04]} />
        <mesh position={[0, BASE + DOOR_H + 0.22, FRONT + 0.075]}>
          <planeGeometry args={[0.9, 0.24]} />
          <meshStandardMaterial map={signTex} transparent roughness={0.6} emissive={new THREE.Color('#ffffff')} emissiveMap={signTex} emissiveIntensity={0.12} />
        </mesh>
        <BakeryDoor glass={glass} />

        {/* 正面兩扇拱窗，上方各有一個小遮雨棚 */}
        {[-1, 1].map((s) => (
          <group key={s} position={[s * 0.82, BASE + 0.34, FRONT]}>
            <ArchWindow glass={glass} side={s} />
            <group position={[0, WIN_H + 0.12, 0.02]}>
              <Awning />
            </group>
          </group>
        ))}
        {/* 側面拱窗 */}
        {[-1, 1].map((s) => (
          <group key={s} position={[s * (BAKERY_W / 2), BASE + 0.34, 0]} rotation={[0, (s * Math.PI) / 2, 0]}>
            <ArchWindow glass={glass} side={-s} />
          </group>
        ))}

        {/* 門前兩階台階 */}
        <RoundedBox args={[0.9, 0.1, 0.42]} radius={0.04} smoothness={2} material={flatMat('#fff3dc', 0.7)} position={[0, 0.05, FRONT + 0.28]} />
        <RoundedBox args={[0.74, 0.1, 0.22]} radius={0.04} smoothness={2} material={flatMat('#fff3dc', 0.7)} position={[0, 0.13, FRONT + 0.16]} />
      </group>
      <pointLight ref={light} position={[0, 0.9, FRONT + 0.9]} color="#ffc98a" distance={6} decay={2} />
    </group>
  )
}
