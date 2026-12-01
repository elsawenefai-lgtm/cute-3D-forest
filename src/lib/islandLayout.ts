/** 小島上的風車屋、小河、木棧道的位置（獨立模組，terrain 也會用到，所以不能 import 其他元件） */

/** 小島半徑（terrain 的 ISLAND_RADIUS 也用這個） */
export const ISLAND_R = 9.5

/** 風車屋：在小島左前方，正面朝向鏡頭方向（+x +z） */
export const WINDMILL = { x: -2.9, z: 7.3, rot: Math.PI / 4, r: 1.15 }

/** 麵包店：在粉紅小屋的左邊，正面朝向小島中央與鏡頭 */
export const BAKERY = { x: -5.4, z: 2.3, rot: 1.0, r: 1.65 }

/** 小河的中心線：從泉水流到小島邊緣，在木棧道旁邊變成瀑布 */
export const RIVER: [number, number][] = [
  [4.6, 2.6],
  [5.4, 3.3],
  [6.2, 4.0],
  [7.0, 4.6],
  [7.75, 5.15],
  [8.25, 5.5],
]
export const RIVER_HALF = 0.34

/** 木棧道：沿著 PIER.angle 方向，從 r0 伸出小島邊緣到 r1 */
export const PIER = { angle: 0.42, r0: ISLAND_R - 1.6, r1: ISLAND_R + 1.9, half: 0.52, deckY: 0.15 }
export const PIER_DIR = { x: Math.cos(PIER.angle), z: Math.sin(PIER.angle) }

/** 點 (x, z) 換成木棧道座標：u = 沿著棧道的距離（從小島中心算起），v = 橫向偏移 */
export function pierLocal(x: number, z: number) {
  return { u: x * PIER_DIR.x + z * PIER_DIR.z, v: -x * PIER_DIR.z + z * PIER_DIR.x }
}
export function pierPoint(u: number, v = 0): [number, number] {
  return [PIER_DIR.x * u - PIER_DIR.z * v, PIER_DIR.z * u + PIER_DIR.x * v]
}
/** 是否站在木棧道的可走範圍內 */
export function onPier(x: number, z: number, margin = 0) {
  const { u, v } = pierLocal(x, z)
  return u > PIER.r0 + 0.25 - margin && u < PIER.r1 - 0.3 + margin && Math.abs(v) < PIER.half - 0.14 + margin
}

/** 點到小河中心線的距離 */
export function riverDistance(x: number, z: number) {
  let best = Infinity
  for (let i = 0; i < RIVER.length - 1; i++) {
    const [ax, az] = RIVER[i]
    const [bx, bz] = RIVER[i + 1]
    const dx = bx - ax
    const dz = bz - az
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)))
    best = Math.min(best, Math.hypot(x - ax - dx * t, z - az - dz * t))
  }
  // 源頭的小泉水池
  return Math.min(best, Math.hypot(x - RIVER[0][0], z - RIVER[0][1]) - 0.2)
}

/** 這個位置有沒有被風車屋、小河、木棧道佔用（給花草、石頭避開用） */
export function occupied(x: number, z: number, pad = 0) {
  if (Math.hypot(x - WINDMILL.x, z - WINDMILL.z) < WINDMILL.r + pad) return true
  if (Math.hypot(x - BAKERY.x, z - BAKERY.z) < BAKERY.r + 0.2 + pad) return true
  if (riverDistance(x, z) < RIVER_HALF + 0.25 + pad) return true
  const { u, v } = pierLocal(x, z)
  return u > PIER.r0 - 0.4 - pad && Math.abs(v) < PIER.half + 0.3 + pad
}
