import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { seeded } from './terrain'

const ball = new THREE.IcosahedronGeometry(1, 4)

/**
 * 蓬鬆的積雲：很多顆圓球疊成「底部平、上面一顆顆鼓起來」的棉花糖雲。
 * 合併成一個幾何體，並用頂點顏色做出上白下微藍的柔和陰影。
 */
export function cumulusGeometry(seed: number, width = 3, shade = '#dbe5f6') {
  const rnd = seeded(seed)
  const parts: THREE.BufferGeometry[] = []
  const m = new THREE.Matrix4()
  const add = (x: number, y: number, z: number, r: number) => {
    const g = ball.clone()
    g.applyMatrix4(m.makeScale(r, r * 0.92, r).setPosition(x, y, z))
    parts.push(g)
  }
  // 底排：一排大小不一的圓球
  const n = Math.max(3, Math.round(width * 1.6))
  for (let i = 0; i < n; i++) {
    const k = n === 1 ? 0.5 : i / (n - 1)
    const x = (k - 0.5) * width
    const edge = 1 - Math.abs(k - 0.5) * 2
    add(x, 0.05 + edge * 0.15, (rnd() - 0.5) * 0.5, 0.42 + edge * 0.22 + rnd() * 0.12)
  }
  // 中排：中間鼓起來的大球
  const m2 = Math.max(2, Math.round(width * 0.9))
  for (let i = 0; i < m2; i++) {
    const k = m2 === 1 ? 0.5 : i / (m2 - 1)
    const x = (k - 0.5) * width * 0.6 + (rnd() - 0.5) * 0.3
    add(x, 0.5 + rnd() * 0.15, (rnd() - 0.5) * 0.4, 0.55 + rnd() * 0.2)
  }
  // 頂端一兩顆
  add((rnd() - 0.5) * width * 0.25, 0.95 + rnd() * 0.1, 0, 0.5 + rnd() * 0.12)
  if (width > 2.4) add((rnd() - 0.3) * width * 0.3, 0.8, (rnd() - 0.5) * 0.3, 0.42)

  const g = mergeGeometries(parts)!
  parts.forEach((p) => p.dispose())
  const pos = g.attributes.position as THREE.BufferAttribute
  const nor = g.attributes.normal as THREE.BufferAttribute
  // 底部壓平
  const flat = -0.18
  let top = -Infinity
  for (let i = 0; i < pos.count; i++) {
    if (pos.getY(i) < flat) {
      pos.setY(i, flat - (pos.getY(i) - flat) * 0.08)
      nor.setXYZ(i, nor.getX(i) * 0.3, -1, nor.getZ(i) * 0.3)
    }
    top = Math.max(top, pos.getY(i))
  }
  // 上白下藍的漸層
  const colors = new Float32Array(pos.count * 3)
  const white = new THREE.Color('#ffffff')
  const low = new THREE.Color(shade)
  const c = new THREE.Color()
  for (let i = 0; i < pos.count; i++) {
    const t = THREE.MathUtils.smoothstep(pos.getY(i), flat - 0.05, top * 0.75)
    c.lerpColors(low, white, t).toArray(colors, i * 3)
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  g.deleteAttribute('uv')
  g.computeBoundingSphere()
  return g
}
