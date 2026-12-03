import * as THREE from 'three'
import { appStore, type Activity } from './store'

export type Pose = 'stand' | 'sit' | 'lie'

/** 小人物的即時狀態（每幀更新，不經過 React） */
export const player = {
  /** 站立時的位置（所在場景的本地座標） */
  pos: new THREE.Vector3(),
  facing: 0,
  targetFacing: 0,
  path: [] as THREE.Vector3[],
  finalFacing: null as number | null,
  onArrive: null as null | (() => void),
  activity: 'idle' as Activity,
  activityT: 0,
  pose: 'stand' as Pose,
  /** 坐下 / 躺下時身體（腳底原點）要去的位置 */
  anchor: new THREE.Vector3(),
  /** 每次下新指令就 +1，用來取消舊的延遲動作 */
  token: 0,
  cheer: 100,
  twirl: 100,
}

export function setActivity(a: Activity) {
  player.activity = a
  player.activityT = 0
  if (appStore.get().activity !== a) appStore.set({ activity: a })
}

/** 下新的走路指令時會呼叫（例如：正在釣魚就先收竿） */
export const walkHooks = { onWalk: null as null | (() => void) }

/** 沿著路徑走過去，抵達後執行 onArrive */
export function walkTo(points: THREE.Vector3[], onArrive?: () => void, finalFacing: number | null = null) {
  player.token++
  walkHooks.onWalk?.()
  player.pose = 'stand'
  player.path = points.map((p) => p.clone())
  player.onArrive = onArrive ?? null
  player.finalFacing = finalFacing
  if (appStore.get().panel !== 'none') appStore.set({ panel: 'none' })
  if (points.length) setActivity('walk')
  else {
    setActivity('idle')
    onArrive?.()
  }
}

/** 延遲執行，但如果玩家已經下了新指令就取消 */
export function later(fn: () => void, ms: number) {
  const tok = player.token
  window.setTimeout(() => {
    if (player.token === tok) fn()
  }, ms)
}

export function teleport(p: THREE.Vector3, facing: number) {
  player.token++
  player.path = []
  player.onArrive = null
  player.pose = 'stand'
  player.pos.copy(p)
  player.facing = facing
  player.targetFacing = facing
  setActivity('idle')
}

export function sitAt(anchor: THREE.Vector3, facing: number, pose: 'sit' | 'lie', activity: Activity) {
  player.pose = pose
  player.anchor.copy(anchor)
  player.targetFacing = facing
  setActivity(activity)
}

export function standUp() {
  player.token++
  player.pose = 'stand'
  setActivity('idle')
}

/** 門的開關狀態（0 關、1 開） */
export const doors = {
  outdoor: { target: 0, value: 0 },
  indoor: { target: 0, value: 0 },
  cafe: { target: 0, value: 0 },
  bakery: { target: 0, value: 0 },
  church: { target: 0, value: 0 },
}

/* ---------------- 簡易繞路 ---------------- */

export interface Circle {
  x: number
  z: number
  r: number
}

type P2 = [number, number]

function route(a: P2, b: P2, obs: Circle[], depth: number): P2[] {
  if (depth > 3) return [b]
  const dx = b[0] - a[0]
  const dz = b[1] - a[1]
  const len2 = dx * dx + dz * dz
  if (len2 < 1e-6) return [b]
  let hit: { o: Circle; cx: number; cz: number } | null = null
  let bestT = Infinity
  for (const o of obs) {
    // 起點已經在障礙物裡（例如剛從床邊起身）就忽略它
    if (Math.hypot(a[0] - o.x, a[1] - o.z) < o.r) continue
    const t = ((o.x - a[0]) * dx + (o.z - a[1]) * dz) / len2
    if (t <= 0 || t >= 1) continue
    const cx = a[0] + dx * t
    const cz = a[1] + dz * t
    if (Math.hypot(o.x - cx, o.z - cz) < o.r && t < bestT) {
      bestT = t
      hit = { o, cx, cz }
    }
  }
  if (!hit) return [b]
  let nx = hit.cx - hit.o.x
  let nz = hit.cz - hit.o.z
  let n = Math.hypot(nx, nz)
  if (n < 1e-3) {
    nx = -dz
    nz = dx
    n = Math.hypot(nx, nz)
  }
  const k = (hit.o.r + 0.3) / n
  const w: P2 = [hit.o.x + nx * k, hit.o.z + nz * k]
  return [...route(a, w, obs, depth + 1), ...route(w, b, obs, depth + 1)]
}

/** 規劃一條避開圓形障礙物的路徑；clamp 用來把點限制在可走範圍 */
export function planPath(from: THREE.Vector3, to: THREE.Vector3, obstacles: Circle[], clamp: (p: P2) => P2): THREE.Vector3[] {
  let target: P2 = clamp([to.x, to.z])
  for (const o of obstacles) {
    const dx = target[0] - o.x
    const dz = target[1] - o.z
    const d = Math.hypot(dx, dz)
    if (d < o.r) {
      const k = (o.r + 0.05) / Math.max(d, 1e-3)
      target = d < 1e-3 ? [o.x + o.r + 0.05, o.z] : [o.x + dx * k, o.z + dz * k]
    }
  }
  return route([from.x, from.z], target, obstacles, 0).map(([x, z]) => {
    const [cx, cz] = clamp([x, z])
    return new THREE.Vector3(cx, 0, cz)
  })
}

/* ---------------- 點擊地面的落點標記 ---------------- */

export const marker = { pos: new THREE.Vector3(), t: 100 }
export function showMarker(p: THREE.Vector3) {
  marker.pos.copy(p)
  marker.t = 0
}
