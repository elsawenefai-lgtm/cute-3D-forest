import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { seeded } from './terrain'

/**
 * 松樹（冷杉）：一層一層往下垂的羽毛狀枝葉，越往上越小，
 * 枝葉裡面是深綠色、尖端是亮綠色。合併成一個幾何體，用頂點顏色上色。
 */
const DARK = new THREE.Color('#1f5a2f')
const MID = new THREE.Color('#2f7a3c')
const LIGHT = new THREE.Color('#8cc463')

const frondBase = new THREE.SphereGeometry(1, 10, 6)
const coreBase = new THREE.ConeGeometry(1, 1, 12, 1, true)

function paint(g: THREE.BufferGeometry, colorAt: (x: number, y: number, z: number) => THREE.Color) {
  const pos = g.attributes.position as THREE.BufferAttribute
  const col = new Float32Array(pos.count * 3)
  for (let i = 0; i < pos.count; i++) colorAt(pos.getX(i), pos.getY(i), pos.getZ(i)).toArray(col, i * 3)
  g.setAttribute('color', new THREE.BufferAttribute(col, 3))
  return g
}

export function pineGeometry(seed: number) {
  const rnd = seeded(seed)
  const parts: THREE.BufferGeometry[] = []
  const m = new THREE.Matrix4()
  const q = new THREE.Quaternion()
  const e = new THREE.Euler()
  const c = new THREE.Color()
  const TIERS = 8
  const BOTTOM = 0.15
  const TOP = 2.65
  for (let t = 0; t < TIERS; t++) {
    const k = t / (TIERS - 1)
    const y = BOTTOM + k * (TOP - BOTTOM - 0.3)
    const r = 0.98 * Math.pow(1 - k, 0.85) + 0.16
    // 每一層中間的深綠色樹芯
    const core = coreBase.clone()
    core.applyMatrix4(m.compose(new THREE.Vector3(0, y + 0.18, 0), q.identity(), new THREE.Vector3(r * 0.62, 0.55, r * 0.62)))
    parts.push(paint(core, (_x, yy) => c.lerpColors(DARK, MID, THREE.MathUtils.clamp((yy - y) / 0.5 + 0.3, 0, 1))))
    // 一圈往外、往下垂的羽毛枝葉
    const n = Math.round(6 + 7 * (1 - k))
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + t * 0.45 + (rnd() - 0.5) * 0.25
      const len = r * (0.52 + rnd() * 0.1)
      const droop = 0.42 + rnd() * 0.12
      const g = frondBase.clone()
      // 先在本地做成「x 方向長、扁扁的一片」，根部深、尖端亮
      paint(g, (x, yy) => {
        const tip = THREE.MathUtils.smoothstep(x, -0.2, 0.95)
        c.lerpColors(DARK, MID, Math.min(1, tip * 1.6))
        c.lerp(LIGHT, THREE.MathUtils.smoothstep(tip, 0.55, 1.0) * (yy > -0.2 ? 1 : 0.6))
        return c
      })
      g.applyMatrix4(new THREE.Matrix4().makeScale(len, 0.075 + r * 0.03, 0.15 + r * 0.06))
      g.applyMatrix4(new THREE.Matrix4().makeTranslation(len * 0.85, 0, 0))
      e.set(0, -a, -droop)
      q.setFromEuler(e)
      g.applyMatrix4(m.compose(new THREE.Vector3(0, y + 0.1, 0), q, new THREE.Vector3(1, 1, 1)))
      parts.push(g)
    }
  }
  // 頂端的小尖芽
  const tip = new THREE.ConeGeometry(0.09, 0.42, 10)
  tip.translate(0, TOP + 0.05, 0)
  parts.push(paint(tip, (_x, yy) => c.lerpColors(MID, LIGHT, THREE.MathUtils.clamp((yy - TOP + 0.15) / 0.4, 0, 1))))
  // 把所有部件統一成只有 position / normal / color
  const clean = parts.map((p) => {
    const g = p.index ? p.toNonIndexed() : p
    for (const key of Object.keys(g.attributes)) if (key !== 'position' && key !== 'normal' && key !== 'color') g.deleteAttribute(key)
    return g
  })
  const merged = mergeGeometries(clean)!
  merged.computeBoundingSphere()
  return merged
}

/** 三種略有不同的松樹，給所有樹共用 */
let cached: THREE.BufferGeometry[] | null = null
export function pineVariants() {
  if (!cached) cached = [pineGeometry(11), pineGeometry(23), pineGeometry(37)]
  return cached
}
