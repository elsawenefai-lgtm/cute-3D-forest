import { useMemo, useRef } from 'react'
import { type ThreeEvent } from '@react-three/fiber'
import * as THREE from 'three'
import { flatMat, groundHeight, seeded } from '../lib/terrain'
import { isTap, useGlow, useHover, useJelly } from '../lib/interaction'
import { emitParticles } from './Particles'
import { pineVariants } from '../lib/pine'

/** 樹的種類：樹幹長、樹冠大的高樹，矮矮圓圓的小樹，以及一層層的松樹 */
export type TreeShape = 'tall' | 'short' | 'pine'
export type TreeColor = 'pink' | 'lavender' | 'mint' | 'peach' | 'sky' | 'butter' | 'pine' | 'pineDeep'

type TreeDef = { shape: TreeShape; color: TreeColor; x: number; z: number; s: number }
const pine = (x: number, z: number, s = 1, deep = false): TreeDef => ({ shape: 'pine', color: deep ? 'pineDeep' : 'pine', x, z, s })

export const TREES: TreeDef[] = [
  // 第 3 層：棉花糖樹（咖啡店前面不放樹，改放在咖啡店後方）
  { shape: 'short', color: 'butter', x: -2.2, z: 4.6, s: 0.85 },
  { shape: 'short', color: 'mint', x: 0.9, z: 5.7, s: 0.8 },
  { shape: 'short', color: 'peach', x: -0.9, z: 6.6, s: 0.72 },
  { shape: 'short', color: 'lavender', x: 4.0, z: 5.0, s: 0.78 },
  // 教堂石階旁邊（不擋住石階入口）
  { shape: 'short', color: 'butter', x: 3.1, z: -4.7, s: 0.75 },
  { shape: 'short', color: 'lavender', x: 6.6, z: 6.2, s: 0.8 },
  { shape: 'short', color: 'butter', x: 2.6, z: 9.0, s: 0.78 },
  { shape: 'short', color: 'sky', x: -1.4, z: 9.2, s: 0.8 },
  { shape: 'short', color: 'pink', x: -6.4, z: 9.0, s: 0.75 },
  // 咖啡店後方
  { shape: 'tall', color: 'sky', x: 5.9, z: -4.8, s: 0.95 },
  { shape: 'short', color: 'peach', x: 7.7, z: -5.4, s: 0.8 },
  { shape: 'tall', color: 'mint', x: 6.4, z: -7.0, s: 0.95 },
  // 第 2 層：右後方的粉彩樹
  { shape: 'tall', color: 'lavender', x: 1.6, z: -8.0, s: 0.9 },
  { shape: 'short', color: 'pink', x: 2.6, z: -7.5, s: 0.8 },
  { shape: 'short', color: 'sky', x: -6.4, z: -0.9, s: 0.8 },
  // 第 2 層：教堂後方的松樹森林
  pine(-6.44, -8.05, 1.15, true),
  pine(-7.31, -7.03, 1.0),
  pine(-5.86, -6.79, 0.9, true),
  pine(-8.04, -5.55, 1.1),
  pine(-6.78, -5.12, 0.85, true),
  pine(-4.95, -5.89, 0.8),
  pine(-0.85, -9.51, 1.0, true),
  pine(-8.09, -3.9, 0.95),
  pine(-9.08, -2.64, 1.05, true),
  pine(-3.0, -10.2, 0.95),
  pine(-0.2, -8.6, 0.85),
  // 第 1 層：風車旁的松樹
  pine(-8.7, 1.6, 1.0),
  // 第 3 層各處的松樹
  pine(8.6, 1.8, 0.9),
  pine(-1.0, 8.6, 0.85, true),
  pine(5.4, 6.8, 0.95),
  pine(-7.0, 6.6, 0.9, true),
  pine(10.6, -3.4, 1.0, true),
  pine(9.2, -5.6, 0.9),
  // 小島變大後，外圍多種幾棵
  pine(11.6, 0.6, 0.95, true),
  { shape: 'short', color: 'mint', x: 3.6, z: 10.2, s: 0.8 },
  { shape: 'short', color: 'peach', x: 7.6, z: 8.2, s: 0.78 },
  pine(4.4, -9.6, 0.95, true),
]

/** 每種顏色三個層次：主色 / 亮部 / 暗部 */
const PALETTES: Record<TreeColor, [string, string, string]> = {
  pink: ['#ffbcd3', '#ffd8e6', '#ff9fbf'],
  lavender: ['#d6c4ff', '#e9deff', '#bfa8f5'],
  mint: ['#b5ecd6', '#d4f7e9', '#94dcc0'],
  peach: ['#ffcfb3', '#ffe4d4', '#ffb592'],
  sky: ['#bfe1ff', '#dcefff', '#9fcdf5'],
  butter: ['#fff0b0', '#fff8d6', '#ffe082'],
  pine: ['#3f8f4a', '#8cc463', '#2f7a3c'],
  pineDeep: ['#2f7a3c', '#7fb85a', '#1f5a2f'],
}

// 平滑的高細分球體，讓樹冠看起來軟綿綿
const puffGeo = new THREE.IcosahedronGeometry(1, 3)
const trunkGeo = new THREE.CylinderGeometry(0.55, 1, 1, 8)

/** 松樹用頂點顏色上色；hover 時微微發亮 */
function pineMat() {
  return new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, emissive: new THREE.Color('#4f9a55'), emissiveIntensity: 0, side: THREE.DoubleSide })
}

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
  if (shape === 'pine') return { puffs: [], top: 2.6 }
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
  const mats = useMemo(() => (shape === 'pine' ? [pineMat()] : PALETTES[color].map(puffMat)), [color, shape])
  useGlow(mats, hovered)
  const { puffs, top } = useMemo(() => buildCanopy(shape, seed), [shape, seed])
  const y = groundHeight(x, z)
  const rotY = useMemo(() => (x * 7.31 + z * 3.17) % (Math.PI * 2), [x, z])
  const trunkH = shape === 'tall' ? 1.45 : shape === 'pine' ? 0.5 : 0.32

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
      <mesh geometry={trunkGeo} material={flatMat(shape === 'pine' ? '#8a5034' : '#d9a48a')} position={[0, trunkH / 2, 0]} scale={shape === 'tall' ? [0.19, trunkH, 0.19] : shape === 'pine' ? [0.16, trunkH, 0.16] : [0.13, trunkH, 0.13]} />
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
        {shape === 'pine' && <mesh geometry={pineVariants()[seed % 3]} material={mats[0]} position={[0, -0.22, 0]} scale={0.85} />}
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
