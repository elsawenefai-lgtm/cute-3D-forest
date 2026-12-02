import { useMemo, useRef } from 'react'
import { type ThreeEvent } from '@react-three/fiber'
import * as THREE from 'three'
import { flatMat, groundHeight, seeded } from '../lib/terrain'
import { isTap, useGlow, useHover, useJelly } from '../lib/interaction'
import { emitParticles } from './Particles'

/** 棉花糖樹分成兩種：樹幹長、樹冠大的高樹，以及矮矮圓圓的小樹 */
export type TreeShape = 'tall' | 'short'
export type TreeColor = 'pink' | 'lavender' | 'mint' | 'peach' | 'sky' | 'butter'

export const TREES: { shape: TreeShape; color: TreeColor; x: number; z: number; s: number }[] = [
  // 高樹：放在小島後方與兩側，不擋住前面的景色
  { shape: 'tall', color: 'mint', x: -5.2, z: -7.9, s: 1.0 },
  { shape: 'tall', color: 'pink', x: -0.5, z: -6.6, s: 1.0 },
  { shape: 'tall', color: 'sky', x: 6.3, z: -1.6, s: 0.95 },
  { shape: 'tall', color: 'peach', x: -7.6, z: -4.6, s: 0.95 },
  { shape: 'tall', color: 'lavender', x: 1.3, z: -6.5, s: 0.9 },
  // 矮樹
  { shape: 'short', color: 'butter', x: -4.2, z: -1.1, s: 0.85 },
  { shape: 'short', color: 'pink', x: 6.2, z: 0.9, s: 0.8 },
  { shape: 'short', color: 'mint', x: 0.9, z: 5.7, s: 0.8 },
  { shape: 'short', color: 'peach', x: -0.9, z: 6.6, s: 0.72 },
  { shape: 'short', color: 'lavender', x: 4.0, z: 5.0, s: 0.78 },
  { shape: 'short', color: 'sky', x: -6.4, z: -0.9, s: 0.8 },
  { shape: 'short', color: 'butter', x: 1.7, z: -3.9, s: 0.75 },
  // 小島變大後外圈補上的樹
  { shape: 'tall', color: 'butter', x: -9.0, z: -1.6, s: 0.95 },
  { shape: 'short', color: 'pink', x: 1.2, z: -8.3, s: 0.8 },
  { shape: 'short', color: 'mint', x: -7.4, z: 4.8, s: 0.8 },
  { shape: 'short', color: 'peach', x: 8.0, z: -3.2, s: 0.78 },
  { shape: 'short', color: 'lavender', x: 6.6, z: 6.2, s: 0.8 },
  { shape: 'short', color: 'butter', x: 2.6, z: 9.0, s: 0.78 },
  { shape: 'short', color: 'sky', x: -3.0, z: 7.4, s: 0.8 },
  { shape: 'short', color: 'pink', x: -5.6, z: 7.0, s: 0.75 },
  { shape: 'tall', color: 'mint', x: 6.4, z: -7.2, s: 0.95 },
  { shape: 'tall', color: 'peach', x: 10.3, z: -0.8, s: 0.9 },
  { shape: 'short', color: 'butter', x: -10.3, z: -5.0, s: 0.8 },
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
    // 大大的圓樹冠：底下一團大的，上面再疊一團
    return { puffs: [...cloud(rnd, 0, 0.75, 1.05), ...cloud(rnd, 0.15, 1.55, 0.68)], top: 2.3 }
  }
  return { puffs: cloud(rnd, 0, 0.5, 0.72), top: 1.1 }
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
  const trunkH = shape === 'tall' ? 1.45 : 0.32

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
      <mesh geometry={trunkGeo} material={flatMat('#d9a48a')} position={[0, trunkH / 2, 0]} scale={shape === 'tall' ? [0.19, trunkH, 0.19] : [0.13, trunkH, 0.13]} />
      {shape === 'tall' && (
        <>
          <mesh geometry={trunkGeo} material={flatMat('#d9a48a')} position={[0.2, trunkH * 0.72, 0]} rotation={[0, 0, -0.75]} scale={[0.07, 0.5, 0.07]} />
          <mesh geometry={trunkGeo} material={flatMat('#d9a48a')} position={[-0.17, trunkH * 0.8, 0.05]} rotation={[0.2, 0, 0.7]} scale={[0.06, 0.42, 0.06]} />
        </>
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
