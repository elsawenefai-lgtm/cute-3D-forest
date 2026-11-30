import { useMemo, useRef } from 'react'
import { type ThreeEvent } from '@react-three/fiber'
import * as THREE from 'three'
import { flatMat, groundHeight, seeded } from '../lib/terrain'
import { isTap, useGlow, useHover, useJelly } from '../lib/interaction'
import { emitParticles } from './Particles'

/** 棉花糖樹的外型：圓蓬蓬 / 疊三層的高塔 / 兩球的雙蓬 */
export type TreeShape = 'puff' | 'tall' | 'twin'
export type TreeColor = 'pink' | 'lavender' | 'mint' | 'peach' | 'sky' | 'butter'

export const TREES: { shape: TreeShape; color: TreeColor; x: number; z: number; s: number }[] = [
  { shape: 'puff', color: 'pink', x: -4.2, z: -1.0, s: 1.0 },
  { shape: 'twin', color: 'lavender', x: 1.5, z: -3.9, s: 1.05 },
  { shape: 'tall', color: 'mint', x: -2.0, z: -4.3, s: 1.0 },
  { shape: 'tall', color: 'peach', x: 4.3, z: -1.4, s: 0.9 },
  { shape: 'puff', color: 'sky', x: -3.8, z: 2.6, s: 0.9 },
  { shape: 'puff', color: 'butter', x: 4.5, z: 2.0, s: 0.85 },
  { shape: 'tall', color: 'pink', x: 0.3, z: -4.9, s: 0.8 },
  { shape: 'twin', color: 'mint', x: -5.1, z: 0.9, s: 0.75 },
  { shape: 'puff', color: 'lavender', x: 1.2, z: 5.0, s: 0.7 },
  { shape: 'puff', color: 'peach', x: -1.6, z: 4.9, s: 0.75 },
  // 小島變大後外圈新增的樹
  { shape: 'puff', color: 'sky', x: 6.5, z: 1.6, s: 0.9 },
  { shape: 'puff', color: 'pink', x: 5.4, z: 4.4, s: 0.75 },
  { shape: 'twin', color: 'mint', x: 2.4, z: 6.5, s: 0.75 },
  { shape: 'puff', color: 'butter', x: -1.2, z: 6.8, s: 0.8 },
  { shape: 'tall', color: 'lavender', x: -4.6, z: 5.2, s: 0.95 },
  { shape: 'puff', color: 'peach', x: -6.6, z: 2.6, s: 1.0 },
  { shape: 'twin', color: 'pink', x: -6.8, z: -1.6, s: 1.0 },
  { shape: 'puff', color: 'mint', x: -5.4, z: -4.6, s: 1.05 },
  { shape: 'tall', color: 'sky', x: -2.6, z: -6.6, s: 1.0 },
  { shape: 'puff', color: 'lavender', x: 0.6, z: -6.8, s: 0.9 },
  { shape: 'tall', color: 'butter', x: 7.0, z: -0.4, s: 0.9 },
]

/** 每種顏色三個層次：主色 / 亮部 / 暗部 */
const PALETTES: Record<TreeColor, [string, string, string]> = {
  pink: ['#ffbcd3', '#ffd8e6', '#ff9fbf'],
  lavender: ['#d6c4ff', '#e9deff', '#bfa8f5'],
  mint: ['#b5ecd6', '#d4f7e9', '#94dcc0'],
  peach: ['#ffcfb3', '#ffe4d4', '#ffb592'],
  sky: ['#bfe1ff', '#dcefff', '#9fcdf5'],
  butter: ['#fff0b0', '#fff8d6', '#ffe082'],
}

// 平滑的高細分球體，讓樹冠看起來軟綿綿
const puffGeo = new THREE.IcosahedronGeometry(1, 3)
const trunkGeo = new THREE.CylinderGeometry(0.55, 1, 1, 8)

function puffMat(color: string) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.95, emissive: new THREE.Color(color), emissiveIntensity: 0 })
}

type Puff = { p: [number, number, number]; r: number; m: 0 | 1 | 2 }

/** 一團雲朵狀的球群：中心大球 + 外圍一圈小球，上方偏亮、下方偏暗 */
function cloud(rnd: () => number, cx: number, cy: number, size: number): Puff[] {
  const list: Puff[] = [{ p: [cx, cy, 0], r: size * 0.82, m: 0 }]
  const n = 7
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + rnd() * 0.5
    const up = (rnd() - 0.35) * 0.9
    const d = size * (0.62 + rnd() * 0.12)
    list.push({
      p: [cx + Math.cos(a) * d, cy + up * size * 0.55, Math.sin(a) * d],
      r: size * (0.42 + rnd() * 0.14),
      m: up > 0.2 ? 1 : up < -0.1 ? 2 : 0,
    })
  }
  // 頂端兩顆小球，讓輪廓更蓬
  for (let i = 0; i < 2; i++) {
    const a = rnd() * Math.PI * 2
    list.push({ p: [cx + Math.cos(a) * size * 0.25, cy + size * 0.62, Math.sin(a) * size * 0.25], r: size * 0.4, m: 1 })
  }
  return list
}

function buildCanopy(shape: TreeShape, seed: number): { puffs: Puff[]; top: number } {
  const rnd = seeded(seed)
  if (shape === 'tall') {
    return {
      puffs: [...cloud(rnd, 0, 0.55, 0.72), ...cloud(rnd, 0, 1.2, 0.56), ...cloud(rnd, 0, 1.75, 0.4)],
      top: 2.1,
    }
  }
  if (shape === 'twin') {
    return {
      puffs: [...cloud(rnd, -0.32, 0.65, 0.68), ...cloud(rnd, 0.42, 1.0, 0.55)],
      top: 1.5,
    }
  }
  return { puffs: cloud(rnd, 0, 0.8, 0.9), top: 1.5 }
}

function Tree({ shape, color, x, z, s, seed }: { shape: TreeShape; color: TreeColor; x: number; z: number; s: number; seed: number }) {
  const root = useRef<THREE.Group>(null!)
  const { hovered, handlers } = useHover()
  const { ref: canopy, trigger } = useJelly(hovered, 0.34, 1.07)
  const mats = useMemo(() => PALETTES[color].map(puffMat), [color])
  useGlow(mats, hovered)
  const { puffs, top } = useMemo(() => buildCanopy(shape, seed), [shape, seed])
  const y = groundHeight(x, z)
  const rotY = useMemo(() => (x * 7.31 + z * 3.17) % (Math.PI * 2), [x, z])
  const trunkH = shape === 'tall' ? 0.7 : 1.0

  const onClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation()
    if (!isTap(e)) return
    trigger()
    const p = new THREE.Vector3()
    canopy.current.getWorldPosition(p)
    p.y += top * 0.6 * s
    const pal = PALETTES[color]
    emitParticles({
      kind: 'leaf',
      position: p,
      count: 12,
      colors: [...pal, '#ffffff'],
      speed: 1.5,
      upward: 1.2,
      gravity: 1.3,
      drag: 1.6,
      life: 2.6,
      size: 0.22,
      spread: 0.7 * s,
      sway: 1.2,
    })
    emitParticles({
      kind: seed % 2 ? 'heart' : 'star',
      position: p,
      count: 4,
      colors: seed % 2 ? ['#ff6f9c', '#ff9ec0', '#ffc2d6'] : ['#ffe066', '#fff4b8', '#ffffff'],
      speed: 0.5,
      upward: 1.5,
      life: 1.7,
      size: 0.24,
      spread: 0.5,
    })
  }

  return (
    <group ref={root} position={[x, y - 0.05, z]} rotation={[0, rotY, 0]} scale={s} onClick={onClick} {...handlers}>
      {/* 細細的樹幹，底部微微外擴 */}
      <mesh geometry={trunkGeo} material={flatMat('#d9a48a')} position={[0, trunkH / 2, 0]} scale={[0.13, trunkH, 0.13]} />
      {shape === 'twin' && (
        <mesh geometry={trunkGeo} material={flatMat('#d9a48a')} position={[0.22, trunkH + 0.12, 0]} rotation={[0, 0, -0.6]} scale={[0.06, 0.5, 0.06]} />
      )}
      <group ref={canopy} position={[0, trunkH * 0.85, 0]}>
        {puffs.map((pf, i) => (
          <mesh key={i} geometry={puffGeo} material={mats[pf.m]} position={pf.p} scale={pf.r} />
        ))}
      </group>
    </group>
  )
}

export function Trees() {
  return (
    <>
      {TREES.map((t, i) => (
        <Tree key={i} {...t} seed={i * 17 + 3} />
      ))}
    </>
  )
}
