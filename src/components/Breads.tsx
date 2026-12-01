import { useMemo, type JSX } from 'react'
import { RoundedBox } from '@react-three/drei'
import * as THREE from 'three'
import { flatMat, seeded } from '../lib/terrain'
import type { BreadId } from '../lib/store'

/* 麵包店用的小麵包模型：大約 0.24 寬，底部貼地（y = 0） */

const ball = new THREE.SphereGeometry(1, 24, 16)
const dome = new THREE.SphereGeometry(1, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2)
const ring = new THREE.TorusGeometry(1, 0.42, 14, 32)
const cone = new THREE.ConeGeometry(1, 1, 14)

/** 波蘿麵包的格紋外皮 */
let melonTex: THREE.CanvasTexture | null = null
function melonMap() {
  if (melonTex) return melonTex
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const ctx = c.getContext('2d')!
  ctx.fillStyle = '#f6cd77'
  ctx.fillRect(0, 0, 128, 128)
  ctx.strokeStyle = '#d99a45'
  ctx.lineWidth = 3
  for (let i = -128; i < 256; i += 18) {
    ctx.beginPath()
    ctx.moveTo(i, 0)
    ctx.lineTo(i + 128, 128)
    ctx.stroke()
    ctx.beginPath()
    ctx.moveTo(i + 128, 0)
    ctx.lineTo(i, 128)
    ctx.stroke()
  }
  melonTex = new THREE.CanvasTexture(c)
  melonTex.colorSpace = THREE.SRGBColorSpace
  melonTex.wrapS = melonTex.wrapT = THREE.RepeatWrapping
  melonTex.repeat.set(3, 1.5)
  return melonTex
}

function Sprinkles({ n, r, y, colors, seed, size = 0.012 }: { n: number; r: number; y: number; colors: string[]; seed: number; size?: number }) {
  const list = useMemo(() => {
    const rnd = seeded(seed)
    return Array.from({ length: n }, () => {
      const a = rnd() * Math.PI * 2
      const d = Math.sqrt(rnd()) * r
      return { x: Math.cos(a) * d, z: Math.sin(a) * d, c: colors[Math.floor(rnd() * colors.length)], rot: rnd() * 3 }
    })
  }, [n, r, colors, seed])
  return (
    <>
      {list.map((s, i) => (
        <mesh key={i} geometry={ball} material={flatMat(s.c, 0.6)} position={[s.x, y, s.z]} rotation={[0, s.rot, 0]} scale={[size * 1.8, size, size]} />
      ))}
    </>
  )
}

function Melon() {
  const mat = useMemo(() => new THREE.MeshStandardMaterial({ map: melonMap(), roughness: 0.75 }), [])
  return <mesh geometry={dome} material={mat} scale={[0.12, 0.085, 0.12]} />
}

function Hazelnut() {
  return (
    <group>
      <mesh geometry={ball} material={flatMat('#9a6440', 0.7)} position={[0, 0.06, 0]} scale={[0.14, 0.07, 0.09]} />
      {[-0.07, -0.025, 0.02, 0.065].map((x) => (
        <mesh key={x} geometry={ball} material={flatMat('#5a3524', 0.4)} position={[x, 0.122, 0]} rotation={[0, 0.5, 0]} scale={[0.012, 0.01, 0.075]} />
      ))}
      {[-0.05, 0, 0.05].map((x, i) => (
        <mesh key={x} geometry={ball} material={flatMat('#d49a5c', 0.6)} position={[x, 0.13, (i - 1) * 0.02]} scale={0.02} />
      ))}
    </group>
  )
}

function Crumble() {
  return (
    <group>
      <mesh geometry={dome} material={flatMat('#e8ac58', 0.7)} scale={[0.12, 0.08, 0.12]} />
      <Sprinkles n={22} r={0.085} y={0.07} colors={['#fff2cc', '#ffe7a6', '#fff9e6']} seed={3} size={0.014} />
    </group>
  )
}

function Matcha() {
  return (
    <group>
      <mesh geometry={dome} material={flatMat('#aed58c', 0.75)} scale={[0.12, 0.085, 0.12]} />
      <mesh geometry={ring} material={flatMat('#86b864', 0.7)} position={[0, 0.07, 0]} rotation={[Math.PI / 2, 0, 0]} scale={[0.055, 0.055, 0.03]} />
      <mesh geometry={ball} material={flatMat('#8c4a52', 0.6)} position={[0, 0.085, 0]} scale={[0.025, 0.012, 0.025]} />
    </group>
  )
}

function Peanut() {
  return (
    <group>
      <mesh geometry={dome} material={flatMat('#e7b071', 0.75)} scale={[0.12, 0.08, 0.12]} />
      {[0.07, 0.04].map((r, i) => (
        <mesh key={r} geometry={ring} material={flatMat('#c4823f', 0.6)} position={[0, 0.06 + i * 0.015, 0]} rotation={[Math.PI / 2, 0, 0]} scale={[r, r, 0.022]} />
      ))}
      <Sprinkles n={8} r={0.06} y={0.085} colors={['#f6dcae', '#e9c48c']} seed={9} size={0.012} />
    </group>
  )
}

function Donut() {
  return (
    <group>
      <mesh geometry={ring} material={flatMat('#e4a560', 0.7)} position={[0, 0.035, 0]} rotation={[Math.PI / 2, 0, 0]} scale={[0.085, 0.085, 0.08]} />
      <mesh geometry={ring} material={flatMat('#ff9ec0', 0.45)} position={[0, 0.05, 0]} rotation={[Math.PI / 2, 0, 0]} scale={[0.088, 0.088, 0.06]} />
      {useMemo(() => {
        const rnd = seeded(5)
        return Array.from({ length: 14 }, (_, i) => {
          const a = (i / 14) * Math.PI * 2 + rnd() * 0.3
          const d = 0.072 + (rnd() - 0.5) * 0.03
          const c = ['#ffffff', '#ffe066', '#9fd8f5', '#b6e3a8'][i % 4]
          return <mesh key={i} geometry={ball} material={flatMat(c, 0.5)} position={[Math.cos(a) * d, 0.075, Math.sin(a) * d]} rotation={[0, a, 0]} scale={[0.012, 0.006, 0.005]} />
        })
      }, [])}
    </group>
  )
}

function CatToast() {
  const crust = flatMat('#c98a4a', 0.7)
  const face = flatMat('#f8dca8', 0.85)
  const dark = flatMat('#5a3d33', 0.4)
  return (
    <group position={[0, 0.1, 0]}>
      <RoundedBox args={[0.2, 0.18, 0.07]} radius={0.04} smoothness={3} material={crust} />
      <RoundedBox args={[0.17, 0.15, 0.072]} radius={0.035} smoothness={3} material={face} position={[0, -0.005, 0.002]} />
      {[-1, 1].map((s) => (
        <mesh key={s} geometry={cone} material={crust} position={[s * 0.065, 0.105, 0]} rotation={[0, 0, -s * 0.25]} scale={[0.04, 0.07, 0.03]} />
      ))}
      {[-1, 1].map((s) => (
        <mesh key={s} geometry={ball} material={dark} position={[s * 0.04, 0.005, 0.04]} scale={[0.012, 0.016, 0.006]} />
      ))}
      <mesh geometry={ball} material={flatMat('#ff9fb5', 0.6)} position={[0, -0.025, 0.04]} scale={[0.012, 0.008, 0.006]} />
      {[-1, 1].map((s) => (
        <mesh key={s} geometry={ball} material={flatMat('#ffb3c0', 0.8)} position={[s * 0.06, -0.03, 0.037]} scale={[0.016, 0.01, 0.004]} />
      ))}
    </group>
  )
}

const MODELS: Record<BreadId, () => JSX.Element> = {
  melon: Melon,
  hazelnut: Hazelnut,
  crumble: Crumble,
  matcha: Matcha,
  peanut: Peanut,
  donut: Donut,
  catToast: CatToast,
}

export function BreadModel({ id }: { id: BreadId }) {
  const M = MODELS[id]
  return <M />
}

/** 一般的小圓麵包（窗台、裝飾用） */
export function Bun({ color = '#e8a95a' }: { color?: string }) {
  return (
    <group>
      <mesh geometry={ball} material={flatMat(color, 0.7)} position={[0, 0.05, 0]} scale={[0.12, 0.07, 0.08]} />
      {[-0.04, 0.02].map((x) => (
        <mesh key={x} geometry={ball} material={flatMat('#f7d59a', 0.7)} position={[x, 0.112, 0]} rotation={[0, 0, 0.5]} scale={[0.008, 0.02, 0.05]} />
      ))}
    </group>
  )
}
