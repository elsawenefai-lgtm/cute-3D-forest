import * as THREE from 'three'

/** 小木屋在小島上的位置與朝向（獨立成模組，避免元件之間循環載入） */
export const CABIN = { x: -1.6, z: -1.4, rot: Math.PI / 4 }
/** 小屋深度（z） */
export const D = 1.6

/** 小屋本地座標 → 小島座標 */
export function cabinPoint(lx: number, lz: number) {
  const c = Math.cos(CABIN.rot)
  const s = Math.sin(CABIN.rot)
  return new THREE.Vector3(CABIN.x + lx * c + lz * s, 0, CABIN.z - lx * s + lz * c)
}
