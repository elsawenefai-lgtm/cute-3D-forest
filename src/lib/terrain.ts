import * as THREE from 'three'
import { ISLAND_R, RIVER_HALF, riverDistance } from './islandLayout'

export const ISLAND_RADIUS = ISLAND_R
export const WATER_LEVEL = -0.22

/** 草地高度：柔和起伏，越靠近邊緣越平 */
export function groundHeight(x: number, z: number) {
  const r = Math.sqrt(x * x + z * z) / ISLAND_RADIUS
  const fall = Math.max(0, 1 - Math.pow(r, 4))
  const h =
    0.16 * Math.sin(x * 0.8 + 0.5) * Math.cos(z * 0.7 - 0.3) +
    0.1 * Math.sin((x - z) * 1.1) +
    0.07 * Math.cos(x * 1.7 + z * 0.4)
  // 小河的河道：中間凹下去，靠近邊緣時漸漸變淺，讓水能流過草地邊緣
  const d = riverDistance(x, z)
  const carve = d < RIVER_HALF + 0.3 ? 0.17 * smooth(RIVER_HALF + 0.3, RIVER_HALF * 0.4, d) * (1 - smooth(ISLAND_RADIUS - 0.7, ISLAND_RADIUS, r * ISLAND_RADIUS)) : 0
  return (h + 0.14) * fall - carve
}

function smooth(e0: number, e1: number, x: number) {
  const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)))
  return t * t * (3 - 2 * t)
}

/** 決定性雜湊（相同座標 → 相同結果，讓共用頂點一起移動） */
export function hash(a: number, b: number, c: number, seed = 0) {
  const s = Math.sin(a * 12.9898 + b * 78.233 + c * 37.719 + seed * 4.581) * 43758.5453
  return s - Math.floor(s)
}

/** 隨機擾動頂點，製造手作感的 Low-Poly 岩石 */
export function jitter(geo: THREE.BufferGeometry, amount: number, seed = 1) {
  const pos = geo.attributes.position as THREE.BufferAttribute
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i)
    const y = pos.getY(i)
    const z = pos.getZ(i)
    const ix = Math.round(x * 100)
    const iy = Math.round(y * 100)
    const iz = Math.round(z * 100)
    pos.setXYZ(
      i,
      x + (hash(ix, iy, iz, seed) - 0.5) * amount,
      y + (hash(ix, iy, iz, seed + 7) - 0.5) * amount * 0.6,
      z + (hash(ix, iy, iz, seed + 13) - 0.5) * amount,
    )
  }
  geo.computeVertexNormals()
  return geo
}

/** 可重現的亂數 */
export function seeded(seed: number) {
  let s = seed >>> 0
  return () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = s
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const matCache = new Map<string, THREE.MeshStandardMaterial>()
/** 共用的扁平著色材質 */
export function flatMat(color: string, roughness = 0.85) {
  const key = color + roughness
  let m = matCache.get(key)
  if (!m) {
    // 柔和的黏土質感：平滑著色
    m = new THREE.MeshStandardMaterial({ color, roughness })
    matCache.set(key, m)
  }
  return m
}

const softCache = new Map<string, THREE.MeshStandardMaterial>()
/** 共用的平滑著色材質（圓角家具、布料） */
export function softMat(color: string, roughness = 0.8) {
  const key = color + roughness
  let m = softCache.get(key)
  if (!m) {
    m = new THREE.MeshStandardMaterial({ color, roughness })
    softCache.set(key, m)
  }
  return m
}

/** 可發光（hover 用）的獨立材質 */
export function glowMat(color: string, roughness = 0.85) {
  return new THREE.MeshStandardMaterial({
    color,
    roughness,
    emissive: new THREE.Color(color),
    emissiveIntensity: 0,
  })
}
