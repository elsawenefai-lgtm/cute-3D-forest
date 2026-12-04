/** 小島的形狀、三層階梯地形、沙灘、木棧道、各建築的位置（獨立模組，terrain 也會用到，所以不能 import 其他元件） */

/** 小島的平均半徑（實際形狀見 islandR） */
export const ISLAND_R = 13.5
/** 每一層的高度（第 3 層草地 y ≈ 0，離海面也是這個高度） */
export const TIER_H = 1.1
/** 海平面高度 */
export const SEA_Y = -TIER_H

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

/* ================================================================== */
/*  三層地形                                                           */
/*  第 1 層（最高）：風車　第 2 層：教堂與森林　第 3 層（最低）：小屋、店家 */
/* ================================================================== */

type Circle3 = [number, number, number]

/** 第 2 層：沿著小島後方到左側的一長條台地（由幾個圓組成） */
export const TIER2: Circle3[] = [
  [1.0, -8.6, 2.4],
  [-2.2, -7.6, 3.0],
  [-5.6, -5.4, 3.0],
  [-7.6, -1.4, 2.8],
  [-7.4, 2.6, 3.2],
]
/** 第 1 層：疊在第 2 層左端上面的小台地（風車） */
export const TIER1: Circle3 = [-7.4, 2.6, 2.3]

/** 一段石階：T = 上端（在高的那層裡），B = 下端；level = 上端是第幾層高度（1 或 2） */
export interface TierStair {
  id: 'upper' | 'church'
  T: [number, number]
  B: [number, number]
  hw: number
  level: number
  steps: number
}
export const TIER_STAIRS: TierStair[] = [
  // 第 1 層（風車）→ 第 2 層
  { id: 'upper', T: [-7.4, 0.95], B: [-7.4, -0.95], hw: 0.55, level: 2, steps: 6 },
  // 第 2 層（教堂前）→ 第 3 層
  { id: 'church', T: [-0.6, -5.95], B: [0.85, -4.5], hw: 0.6, level: 1, steps: 6 },
]

const CLIFF_W = 0.5

function circlesSd(x: number, z: number, list: Circle3[]) {
  let best = Infinity
  for (const [cx, cz, r] of list) {
    const dx = x - cx
    const dz = z - cz
    const a = Math.atan2(dz, dx)
    // 邊緣稍微有點起伏，看起來比較自然
    const rr = r * (1 + 0.05 * Math.sin(3 * a + cx) + 0.03 * Math.sin(5 * a + cz))
    best = Math.min(best, Math.hypot(dx, dz) - rr)
  }
  return best
}

/** 石階的斜坡：上端 = 1、下端 = 0；不在石階範圍內 = 0 */
function stairRamp(x: number, z: number, s: TierStair) {
  const dx = s.B[0] - s.T[0]
  const dz = s.B[1] - s.T[1]
  const len2 = dx * dx + dz * dz
  const k = ((x - s.T[0]) * dx + (z - s.T[1]) * dz) / len2
  if (k < -0.4 || k > 1.2) return 0
  const lat = Math.abs((x - s.T[0]) * dz - (z - s.T[1]) * dx) / Math.sqrt(len2)
  return Math.max(0, Math.min(1, 1 - k)) * smooth(s.hw + 0.2, s.hw - 0.05, lat)
}

/** 第 2 層與第 1 層的高度比例（0 ~ 1） */
export function tierLevels(x: number, z: number) {
  const l2 = Math.max(smooth(CLIFF_W / 2, -CLIFF_W / 2, circlesSd(x, z, TIER2)), stairRamp(x, z, TIER_STAIRS[1]))
  const l1 = Math.max(smooth(CLIFF_W / 2, -CLIFF_W / 2, circlesSd(x, z, [TIER1])), stairRamp(x, z, TIER_STAIRS[0]))
  return { l2, l1 }
}
/** 地形的階梯高度（不含草地的小起伏） */
export function tierHeight(x: number, z: number) {
  const { l2, l1 } = tierLevels(x, z)
  return TIER_H * (l2 + l1)
}
/** 這個位置在第幾層高度：0 = 第 3 層、1 = 第 2 層、2 = 第 1 層 */
export function tierLevel(x: number, z: number) {
  const { l2, l1 } = tierLevels(x, z)
  return (l2 > 0.5 ? 1 : 0) + (l1 > 0.5 ? 1 : 0)
}

/** 在石階上的哪一階（給小人物站的高度用）；不在石階上回傳 null */
export function stairStep(x: number, z: number): { stair: TierStair; k: number } | null {
  for (const s of TIER_STAIRS) {
    const dx = s.B[0] - s.T[0]
    const dz = s.B[1] - s.T[1]
    const len2 = dx * dx + dz * dz
    const k = ((x - s.T[0]) * dx + (z - s.T[1]) * dz) / len2
    if (k < 0 || k > 1) continue
    const lat = Math.abs((x - s.T[0]) * dz - (z - s.T[1]) * dx) / Math.sqrt(len2)
    if (lat < s.hw - 0.05) return { stair: s, k }
  }
  return null
}
/** 石階外的上下兩個集合點（稍微離開石階一點） */
export function stairEnds(s: TierStair) {
  const dx = s.B[0] - s.T[0]
  const dz = s.B[1] - s.T[1]
  const len = Math.hypot(dx, dz)
  return {
    top: [s.T[0] - (dx / len) * 0.35, s.T[1] - (dz / len) * 0.35] as [number, number],
    bottom: [s.B[0] + (dx / len) * 0.35, s.B[1] + (dz / len) * 0.35] as [number, number],
  }
}

/** 第 2 層上走路的路線（沿著台地，從風車石階走到教堂再到右後方） */
export const TIER2_ROUTE: [number, number][] = [
  [-7.4, -1.4],
  [-6.9, -3.1],
  [-5.4, -4.6],
  [-3.6, -5.4],
  [-1.5, -5.75],
  [0.3, -6.9],
  [1.2, -8.2],
]
/** 第 1 層（風車）上的路線 */
export const TIER1_ROUTE: [number, number][] = [
  [-7.35, 1.2],
  [-6.75, 2.1],
  [-6.6, 3.3],
]

/* ---------------- 各建築的位置 ---------------- */

/** 風車屋：在小島左側、最高的第 1 層 */
export const WINDMILL = { x: -7.75, z: 3.0, rot: Math.PI / 4, r: 1.15 }
/** 風車旁的小木椅 */
export const WINDMILL_BENCH = { x: -5.95, z: 2.2, rot: Math.PI / 2 + 0.5 }

/** 教堂：在第 2 層，咖啡店的左後方，正面朝向鏡頭 */
export const CHURCH = { x: -2.8, z: -7.9, rot: Math.PI / 4, w: 2.2, d: 3.0, r: 2.0 }

/* 第 3 層的三棟建築彼此拉開距離：小屋在左後、咖啡店在右側、麵包店在左前 */

/** 小木屋 */
export const CABIN = { x: -2.6, z: -0.6, rot: Math.PI / 4 }
/** 小屋旁的小池塘（小屋本地座標 -2.15, 1.3） */
export const CABIN_POND = {
  x: CABIN.x - 2.15 * Math.cos(CABIN.rot) + 1.3 * Math.sin(CABIN.rot),
  z: CABIN.z + 2.15 * Math.sin(CABIN.rot) + 1.3 * Math.cos(CABIN.rot),
}
/** 貓咪咖啡店（正面朝本地 +z） */
export const CAFE = { x: 7.4, z: -2.4, rot: 0.35 }

/** 麵包店：第 3 層左前方 */
export const BAKERY = { x: -4.4, z: 7.6, rot: Math.PI / 4, r: 1.65 }

/** 景觀噴水池：小島中間 */
export const FOUNTAIN = { x: 1.6, z: 2.2, r: 1.15 }
/** 噴水池旁的小椅子 */
export const FOUNTAIN_BENCH = { x: FOUNTAIN.x + 1.15, z: FOUNTAIN.z + 1.25, rot: Math.PI + Math.PI / 4 + 0.15 }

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
export const BEACH = { angle: SHORE_ANGLE, u: SHORE_R + 2.4, ar: 3.9, at: 6.4 }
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

/**
 * 木階梯：從小島第 3 層走下沙灘。
 * land ~ u0 是草地上的平台（一路蓋到岩壁外緣），u0 ~ u1 才是往下的踏板，
 * 第一階從岩壁外面開始，不會埋進草地裡看起來斷掉。
 */
export const STAIRS = { land: SHORE_R - 0.85, u0: SHORE_R + 0.28, u1: SHORE_R + 2.2, half: 0.55, steps: 8 }
/** 木棧道：從沙灘延伸到海上 */
export const PIER = { angle: SHORE_ANGLE, r0: SHORE_R + 3.3, r1: SHORE_R + 9.6, half: 0.55, deckY: SEA_Y + 0.48 }
/** 海灘傘旁的躺椅（沿方向 u、橫向 v） */
export const LOUNGER = { u: SHORE_R + 2.1, v: 2.7, len: 1.15 }

/** 是否站在木棧道的可走範圍內 */
export function onPier(x: number, z: number, margin = 0) {
  const { u, v } = shoreLocal(x, z)
  return u > PIER.r0 + 0.15 - margin && u < PIER.r1 - 0.3 + margin && Math.abs(v) < PIER.half - 0.14 + margin
}
/** 是否在木階梯上 */
export function onStairs(x: number, z: number, margin = 0) {
  const { u, v } = shoreLocal(x, z)
  return u > STAIRS.land - margin && u < STAIRS.u1 + margin && Math.abs(v) < STAIRS.half - 0.1 + margin
}
/** 是否在可以走的沙灘上 */
export function onBeach(x: number, z: number) {
  return beachE(x, z) < 0.7 && !insideIsland(x, z, -0.45)
}

/** 這個位置有沒有被建築、斷崖、石階、海邊佔用（給花草、石頭、小動物避開用） */
export function occupied(x: number, z: number, pad = 0) {
  if (Math.hypot(x - WINDMILL.x, z - WINDMILL.z) < WINDMILL.r + pad) return true
  if (Math.hypot(x - BAKERY.x, z - BAKERY.z) < BAKERY.r + 0.2 + pad) return true
  if (Math.hypot(x - CHURCH.x, z - CHURCH.z) < CHURCH.r + 0.3 + pad) return true
  if (Math.hypot(x - FOUNTAIN.x, z - FOUNTAIN.z) < FOUNTAIN.r + 0.35 + pad) return true
  if (Math.hypot(x - FOUNTAIN_BENCH.x, z - FOUNTAIN_BENCH.z) < 0.5 + pad) return true
  if (Math.hypot(x - WINDMILL_BENCH.x, z - WINDMILL_BENCH.z) < 0.5 + pad) return true
  if (Math.hypot(x - CABIN.x, z - CABIN.z) < 2.0 + pad) return true
  if (Math.hypot(x - CABIN_POND.x, z - CABIN_POND.z) < 0.85 + pad) return true
  if (Math.hypot(x - CAFE.x, z - CAFE.z) < 1.9 + pad) return true
  // 斷崖、石階
  const { l2, l1 } = tierLevels(x, z)
  if ((l2 > 0.03 && l2 < 0.97) || (l1 > 0.03 && l1 < 0.97)) return true
  for (const s of TIER_STAIRS) {
    const dx = s.B[0] - s.T[0]
    const dz = s.B[1] - s.T[1]
    const len2 = dx * dx + dz * dz
    const k = ((x - s.T[0]) * dx + (z - s.T[1]) * dz) / len2
    const lat = Math.abs((x - s.T[0]) * dz - (z - s.T[1]) * dx) / Math.sqrt(len2)
    if (k > -0.3 && k < 1.3 && lat < s.hw + 0.4 + pad) return true
  }
  const { u, v } = shoreLocal(x, z)
  return u > STAIRS.land - 0.4 - pad && Math.abs(v) < STAIRS.half + 0.4 + pad
}
