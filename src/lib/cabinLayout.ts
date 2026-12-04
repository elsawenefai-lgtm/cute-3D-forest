import * as THREE from 'three'
import { CABIN } from './islandLayout'

/** 小木屋在小島上的位置與朝向（定義在 islandLayout，這裡轉出去） */
export { CABIN }
/** 小屋深度（z） */
export const D = 1.6

/** 小屋本地座標 → 小島座標 */
export function cabinPoint(lx: number, lz: number) {
  const c = Math.cos(CABIN.rot)
  const s = Math.sin(CABIN.rot)
  return new THREE.Vector3(CABIN.x + lx * c + lz * s, 0, CABIN.z - lx * s + lz * c)
}
