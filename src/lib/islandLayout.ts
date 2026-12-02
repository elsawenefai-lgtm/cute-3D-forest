/** 小島的形狀、上下兩層、沙灘、木階梯、木棧道的位置（獨立模組，terrain 也會用到，所以不能 import 其他元件） */

/** 小島的平均半徑（實際形狀見 islandR） */
export const ISLAND_R = 12
/** 海平面高度（小島下層的草地在 y ≈ 0） */
export const SEA_Y = -1.3

/** 不規則的小島輪廓：每個方向的半徑都不一樣 */
export function islandR(angle: number) {
  return ISLAND_R * (1 + 0.1 * Math.sin(2 * angle + 0.6) + 0.07 * Math.sin(3 * angle + 2.1) + 0.04 * Math.sin(5 * angle + 0.3))
}
/** 點 (x, z) 相對小島邊緣的位置：1 = 剛好在邊緣上 */
export function islandRn(x: number, z: number) {
  return Math.hypot(x, z) / islandR(Math.atan2(z, x))
}
/** 是否在小島上（離邊緣至少 margin） */
export function insideIsland(x: number, z: number, margin = 0) {
  return Math.hypot(x, z) < islandR(Math.atan2(z, x)) - margin
}

function smooth(e0: number, e1: number, x: number) {
  const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)))
  return t * t * (3 - 2 * t)
}

/* ---------------- 上層高台（風車） ---------------- */

/** 上層高台：在小島後方，往右前方有一條緩坡可以走上去 */
export const PLATEAU = { x: -6.4, z: -6.2, r: 3.3, h: 2.0, rampAngle: 0.35 }

function angleDiff(a: number, b: number) {
  return Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)))
}

/** 高台的高度比例（0 = 下層，1 = 上層） */
export function plateauFactor(x: number, z: number) {
  const dx = x - PLATEAU.x
  const dz = z - PLATEAU.z
  const d = Math.hypot(dx, dz)
  if (d > PLATEAU.r + 2) return 0
  const a = Math.atan2(dz, dx)
  const rad = PLATEAU.r * (1 + 0.07 * Math.sin(3 * a + 1) + 0.05 * Math.sin(5 * a + 2))
  const ramp = smooth(0.6, 0.22, angleDiff(a, PLATEAU.rampAngle))
  const w = 0.6 + ramp * 3.0
  return smooth(w / 2, -w / 2, d - rad)
}
export const onPlateau = (x: number, z: number) => plateauFactor(x, z) > 0.5

/** 緩坡的上下兩端 */
export const RAMP = {
  top: [PLATEAU.x + Math.cos(PLATEAU.rampAngle) * (PLATEAU.r - 1.4), PLATEAU.z + Math.sin(PLATEAU.rampAngle) * (PLATEAU.r - 1.4)] as [number, number],
  bottom: [PLATEAU.x + Math.cos(PLATEAU.rampAngle) * (PLATEAU.r + 2.0), PLATEAU.z + Math.sin(PLATEAU.rampAngle) * (PLATEAU.r + 2.0)] as [number, number],
}

/** 風車屋：在上層高台的中央 */
export const WINDMILL = { x: PLATEAU.x - 0.2, z: PLATEAU.z - 0.3, rot: Math.PI / 4, r: 1.15 }

/** 麵包店：在粉紅小屋的左邊，正面朝向小島中央與鏡頭 */
export const BAKERY = { x: -5.4, z: 2.3, rot: 1.0, r: 1.65 }

/* ---------------- 沙灘、木階梯、木棧道（都在同一個方向上） ---------------- */

const SHORE_ANGLE = 0.42
/** 這個方向的小島邊緣 */
export const SHORE_R = islandR(SHORE_ANGLE)
export const SHORE_DIR = { x: Math.cos(SHORE_ANGLE), z: Math.sin(SHORE_ANGLE) }

/** 點 (x, z) 換成海邊座標：u = 沿著方向的距離（從小島中心算起），v = 橫向偏移 */
export function shoreLocal(x: number, z: number) {
  return { u: x * SHORE_DIR.x + z * SHORE_DIR.z, v: -x * SHORE_DIR.z + z * SHORE_DIR.x }
}
export function shorePoint(u: number, v = 0): [number, number] {
  return [SHORE_DIR.x * u - SHORE_DIR.z * v, SHORE_DIR.z * u + SHORE_DIR.x * v]
}

/** 小沙灘：橢圓形，ar = 沿方向的半徑、at = 橫向半徑 */
export const BEACH = { angle: SHORE_ANGLE, u: SHORE_R + 1.5, ar: 2.3, at: 3.6 }
/** 沙灘的海岸線在橢圓的這個比例 */
export const BEACH_WATER_E = 0.79

/** 沙灘上的位置在橢圓裡的比例（0 = 中心，1 = 外緣） */
export function beachE(x: number, z: number) {
  const { u, v } = shoreLocal(x, z)
  return Math.hypot((u - BEACH.u) / BEACH.ar, v / BEACH.at)
}
/** 沙子的高度：中間微微隆起，往海裡慢慢變低 */
export function sandHeight(x: number, z: number) {
  const e = beachE(x, z)
  return SEA_Y + 0.25 - 0.4 * e * e
}

/** 木階梯：從小島下層走下沙灘 */
export const STAIRS = { u0: SHORE_R - 0.55, u1: SHORE_R + 1.25, half: 0.42, steps: 8 }
/** 木棧道：從沙灘延伸到海上 */
export const PIER = { angle: SHORE_ANGLE, r0: SHORE_R + 2.0, r1: SHORE_R + 7.2, half: 0.55, deckY: SEA_Y + 0.48 }

/** 是否站在木棧道的可走範圍內 */
export function onPier(x: number, z: number, margin = 0) {
  const { u, v } = shoreLocal(x, z)
  return u > PIER.r0 + 0.15 - margin && u < PIER.r1 - 0.3 + margin && Math.abs(v) < PIER.half - 0.14 + margin
}
/** 是否在木階梯上 */
export function onStairs(x: number, z: number, margin = 0) {
  const { u, v } = shoreLocal(x, z)
  return u > STAIRS.u0 - margin && u < STAIRS.u1 + margin && Math.abs(v) < STAIRS.half - 0.1 + margin
}
/** 是否在可以走的沙灘上 */
export function onBeach(x: number, z: number) {
  return beachE(x, z) < 0.68 && !insideIsland(x, z, -0.45)
}

/** 這個位置有沒有被風車屋、麵包店、高台斜坡、海邊佔用（給花草、石頭避開用） */
export function occupied(x: number, z: number, pad = 0) {
  if (Math.hypot(x - WINDMILL.x, z - WINDMILL.z) < WINDMILL.r + pad) return true
  if (Math.hypot(x - BAKERY.x, z - BAKERY.z) < BAKERY.r + 0.2 + pad) return true
  const p = plateauFactor(x, z)
  if (p > 0.03 && p < 0.97) return true
  const { u, v } = shoreLocal(x, z)
  return u > STAIRS.u0 - 0.6 - pad && Math.abs(v) < STAIRS.half + 0.4 + pad
}
