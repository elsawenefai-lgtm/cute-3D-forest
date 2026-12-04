import { useLayoutEffect } from 'react'
import type { ThreeEvent } from '@react-three/fiber'
import * as THREE from 'three'
import { appStore, goToScene, showToast, useApp } from '../lib/store'
import { doors, later, planPath, player, showMarker, sitAt, teleport, walkTo, type Circle } from '../lib/player'
import { groundHeight } from '../lib/terrain'
import { isTap } from '../lib/interaction'
import { Atmosphere } from './Atmosphere'
import { Island, IslandRoot, Shadowed } from './Island'
import { Sparkles } from '@react-three/drei'
import { TREES, Trees } from './Trees'
import { Cabin } from './Cabin'
import { CABIN, D, cabinPoint } from '../lib/cabinLayout'
import { Decorations } from './Decorations'
import { CabinYard, POND, YARD_OBSTACLES, YARD_R } from './CabinYard'
import { Animals } from './Animals'
import { Fireflies } from './Particles'
import { Character, WalkMarker } from './Character'
import { CatCafe, PAW_SIGN, PawSign, PawStones } from './CatCafe'
import { CAFE, CAFE_D, cafePoint } from '../lib/cafeLayout'
import {
  BEACH,
  CHURCH,
  FOUNTAIN,
  FOUNTAIN_BENCH,
  PIER,
  STAIRS,
  SHORE_DIR,
  TIER2,
  TIER2_ROUTE,
  TIER_STAIRS,
  WINDMILL,
  WINDMILL_BENCH,
  beachE,
  insideIsland,
  islandR,
  onBeach,
  onPier,
  onStairs,
  sandHeight,
  shoreLocal,
  shorePoint,
  stairEnds,
  stairStep,
  tierLevel,
} from '../lib/islandLayout'
import { Windmill } from './Landmarks'
import { Beach, Lounger, Pier, Stairs, beachStairWalkHeight, loungerPose } from './Seaside'
import { Church, CHURCH_FRONT, churchPoint } from './Church'
import { Bench, Fountain, Paths, TierStairs, benchSeat, stairStepHeight } from './Terraces'
import { Ocean, Seagulls, SmallIslands } from './Ocean'
import { Bakery } from './Bakery'
import { Fishing } from './Fishing'
import { fishFx, isFishing, openGear } from '../lib/fishing'
import { BAKERY, BAKERY_D, bakeryPoint } from '../lib/bakeryLayout'

/** 可以走的範圍：離小島邊緣至少這麼遠 */
const EDGE_MARGIN = 0.75

let cachedObstacles: { l0: Circle[]; any: Circle[] } | null = null
/** 延遲建立，避免模組循環載入時讀到未初始化的常數 */
function obstacles() {
  if (!cachedObstacles) {
    const sign = cafePoint(PAW_SIGN.lx, PAW_SIGN.lz)
    const base: Circle[] = [
      { x: CABIN.x, z: CABIN.z, r: YARD_R },
      { x: CAFE.x, z: CAFE.z, r: 1.75 },
      { x: sign.x, z: sign.z, r: 0.3 },
      { x: WINDMILL.x, z: WINDMILL.z, r: WINDMILL.r },
      { x: BAKERY.x, z: BAKERY.z, r: BAKERY.r },
      { x: CHURCH.x, z: CHURCH.z, r: CHURCH.r },
      { x: FOUNTAIN.x, z: FOUNTAIN.z, r: FOUNTAIN.r + 0.25 },
      { x: FOUNTAIN_BENCH.x, z: FOUNTAIN_BENCH.z, r: 0.45 },
      { x: WINDMILL_BENCH.x, z: WINDMILL_BENCH.z, r: 0.45 },
      { x: POND.x, z: POND.z, r: POND.r + 0.15 },
      ...YARD_OBSTACLES,
      ...TREES.map((t) => ({ x: t.x, z: t.z, r: 0.5 * t.s + 0.1 })),
    ]
    // 在第 3 層走路時，上面幾層的斷崖都當成障礙物（只能走石階上去）
    cachedObstacles = { l0: [...base, ...TIER2.map(([x, z, r]) => ({ x, z, r: r + 0.35 }))], any: base }
  }
  return cachedObstacles
}

/** 把點限制在小島的可走範圍內（不規則形狀） */
const clampIsland = ([x, z]: [number, number]): [number, number] => {
  if (onPier(x, z) || onStairs(x, z) || onBeach(x, z)) return [x, z]
  const a = Math.atan2(z, x)
  const max = islandR(a) - EDGE_MARGIN
  const r = Math.hypot(x, z)
  return r > max ? [(x / r) * max, (z / r) * max] : [x, z]
}

const v3 = ([x, z]: [number, number]) => new THREE.Vector3(x, 0, z)
/** 木階梯的上下兩端 */
const STAIR_TOP = () => v3(shorePoint(STAIRS.land - 0.35))
const STAIR_BOTTOM = () => v3(shorePoint(STAIRS.u1 + 0.25))

/** 海邊（沙灘、木階梯、木棧道）算一區，小島草地算另一區 */
const isShore = (x: number, z: number) => onPier(x, z, 0.1) || onStairs(x, z, 0.1) || onBeach(x, z)

/** 走到小木屋門口 → 開門 → 走進去 → 換到室內 */
export function enterCabin() {
  if (appStore.get().fading) return
  const front = cabinPoint(0, D / 2 + 0.85)
  const inside = cabinPoint(0, D / 2 - 0.3)
  const path = planFrom(player.pos, front)
  // 規劃的終點會被推到圍籬範圍外的正前方，最後再直直走到門前
  path.push(front)
  walkTo(
    path,
    () => {
      doors.outdoor.target = 1
      later(() => {
        walkTo([inside])
        later(() => goToScene('indoor'), 250)
      }, 450)
    },
    CABIN.rot + Math.PI,
  )
}

/** 走到咖啡店門口 → 開門 → 走進去 → 換到店內 */
export function enterCafe() {
  if (appStore.get().fading) return
  const front = cafePoint(0, CAFE_D / 2 + 0.8)
  const inside = cafePoint(0, CAFE_D / 2 - 0.3)
  const path = planFrom(player.pos, front)
  path.push(front)
  walkTo(
    path,
    () => {
      doors.cafe.target = 1
      later(() => {
        walkTo([inside])
        later(() => goToScene('cafe'), 250)
      }, 450)
    },
    CAFE.rot + Math.PI,
  )
}

/** 走到麵包店門口 → 開門 → 走進去 → 換到店內 */
export function enterBakery() {
  if (appStore.get().fading) return
  const front = bakeryPoint(0, BAKERY_D / 2 + 0.8)
  const inside = bakeryPoint(0, BAKERY_D / 2 - 0.3)
  const path = planFrom(player.pos, front)
  path.push(front)
  walkTo(
    path,
    () => {
      doors.bakery.target = 1
      later(() => {
        walkTo([inside])
        later(() => goToScene('bakery'), 250)
      }, 450)
    },
    BAKERY.rot + Math.PI,
  )
}

/** 走上第 2 層到教堂門口 → 開門 → 走進去 → 換到教堂裡 */
export function enterChurch() {
  if (appStore.get().fading) return
  const front = churchPoint(CHURCH_FRONT + 0.45)
  const inside = churchPoint(CHURCH_FRONT - 0.35)
  const path = planFrom(player.pos, front)
  path.push(front)
  walkTo(
    path,
    () => {
      doors.church.target = 1
      later(() => {
        walkTo([inside])
        later(() => goToScene('church'), 250)
      }, 450)
    },
    CHURCH.rot + Math.PI,
  )
}

/** 坐到小木椅上休息 */
function sitOnBench(b: { x: number; z: number; rot: number }) {
  const seat = benchSeat(b.x, b.z, b.rot)
  showMarker(seat.stand)
  walkTo(planFrom(player.pos, seat.stand), () => {
    sitAt(seat.anchor, seat.facing, 'sit', 'rest')
    showToast('🌿 坐在小椅子上吹吹風～')
  })
}

/** 躺到沙灘躺椅上 */
function lieOnLounger() {
  const pose = loungerPose()
  showMarker(pose.stand)
  walkTo(planFrom(player.pos, pose.stand), () => {
    sitAt(pose.anchor, pose.facing, 'lie', 'relax')
    showToast('🏖️ 躺在海灘椅上，聽海浪的聲音～')
  })
}

/** 規劃路線：海邊要走木階梯、上層要走緩坡 */
function planFrom(from: THREE.Vector3, to: THREE.Vector3): THREE.Vector3[] {
  const fromShore = isShore(from.x, from.z)
  const toShore = isShore(to.x, to.z)
  if (fromShore && toShore) {
    // 在木階梯上就先走到階梯底下
    if (onStairs(from.x, from.z, 0.1) && !onStairs(to.x, to.z)) return [STAIR_BOTTOM(), to.clone()]
    return [to.clone()]
  }
  if (fromShore) {
    const pre = onStairs(from.x, from.z, 0.1) ? [] : [STAIR_BOTTOM()]
    return [...pre, STAIR_TOP(), ...planGround(STAIR_TOP(), to)]
  }
  if (toShore) {
    const path = [...planGround(from, STAIR_TOP()), STAIR_BOTTOM()]
    if (!onStairs(to.x, to.z)) path.push(to.clone())
    else path.splice(path.length - 1, 1, to.clone())
    return path
  }
  return planGround(from, to)
}

/** 小島草地上的路線：三層之間都要走石階 */
function planGround(from: THREE.Vector3, to: THREE.Vector3): THREE.Vector3[] {
  const lf = tierLevel(from.x, from.z)
  const lt = tierLevel(to.x, to.z)
  const start: THREE.Vector3[] = []
  let origin = from
  // 角色在圍籬內（小屋門前）時，先從前院開口走出去
  if (lf === 0 && Math.hypot(from.x - CABIN.x, from.z - CABIN.z) < YARD_R) {
    origin = cabinPoint(0, YARD_R + 0.12)
    start.push(origin)
  }
  return [...start, ...routeLevels(origin, lf, to, lt)]
}

/** 從某一層走到另一層：一層一層經過石階 */
function routeLevels(from: THREE.Vector3, lf: number, to: THREE.Vector3, lt: number): THREE.Vector3[] {
  if (lf === lt) return sameLevel(from, to, lf)
  const up = lt > lf
  // 第 3 層 ↔ 第 2 層走教堂前的石階；第 2 層 ↔ 第 1 層走風車的石階
  const stair = (up ? lf : lf - 1) === 0 ? TIER_STAIRS[1] : TIER_STAIRS[0]
  const ends = stairEnds(stair)
  const near = v3(up ? ends.bottom : ends.top)
  const far = v3(up ? ends.top : ends.bottom)
  const next = up ? lf + 1 : lf - 1
  return [...sameLevel(from, near, lf), far, ...routeLevels(far, next, to, lt)]
}

function nearestRoute(p: THREE.Vector3) {
  let best = 0
  let bd = Infinity
  TIER2_ROUTE.forEach(([x, z], i) => {
    const d = Math.hypot(p.x - x, p.z - z)
    if (d < bd) {
      bd = d
      best = i
    }
  })
  return best
}

/** 同一層裡的路線 */
function sameLevel(from: THREE.Vector3, to: THREE.Vector3, level: number): THREE.Vector3[] {
  const { l0, any } = obstacles()
  if (level === 0) return planPath(from, to, l0, clampIsland)
  if (level === 2) return planPath(from, to, any, clampIsland)
  // 第 2 層是一長條台地：沿著台地上的路線走，才不會走出斷崖
  const i = nearestRoute(from)
  const j = nearestRoute(to)
  const mids: THREE.Vector3[] = []
  if (i < j) for (let k = i + 1; k < j; k++) mids.push(v3(TIER2_ROUTE[k]))
  else for (let k = i - 1; k > j; k--) mids.push(v3(TIER2_ROUTE[k]))
  const out: THREE.Vector3[] = []
  let cur = from
  for (const p of [...mids, to]) {
    out.push(...planPath(cur, p, any, clampIsland))
    cur = p
  }
  return out
}

/** 每個位置的地面高度：木棧道、木階梯、沙灘、石階、草地 */
const surfaceHeight = (x: number, z: number) => {
  if (onPier(x, z, 0.12)) return PIER.deckY
  if (onStairs(x, z, 0.05)) return beachStairWalkHeight(shoreLocal(x, z).u)
  if (beachE(x, z) < 0.95 && !insideIsland(x, z, -0.3)) return sandHeight(x, z)
  const st = stairStep(x, z)
  if (st) return stairStepHeight(st.stair, st.k)
  return groundHeight(x, z)
}

function walkToTarget(target: THREE.Vector3) {
  showMarker(target)
  walkTo(planFrom(player.pos, target))
}

/** 釣魚時面向海面（棧道側邊，朝鏡頭這一側） */
const FISH_FACING = Math.atan2(-SHORE_DIR.z, SHORE_DIR.x)
/** 木棧道上，底下已經是海水的地方 */
const FISH_FROM_U = PIER.r0 + 2.4

function readyToFish() {
  fishFx.facing = FISH_FACING
  player.targetFacing = FISH_FACING
  if (!isFishing()) openGear()
}

/** 走到木棧道靠海的那一段，跳出釣魚道具框 */
export function goFishing() {
  if (appStore.get().fading) return
  const spot = v3(shorePoint(PIER.r1 - 1.0, 0.2))
  showMarker(spot)
  walkTo(planFrom(player.pos, spot), readyToFish, FISH_FACING)
}

function onPierClick(x: number, z: number) {
  const { u, v } = shoreLocal(x, z)
  const cu = Math.min(Math.max(u, PIER.r0 + 0.4), PIER.r1 - 0.45)
  const cv = Math.max(-0.3, Math.min(0.3, v))
  const target = v3(shorePoint(cu, cv))
  showMarker(target)
  // 走到靠海的木棧道上，就問要不要釣魚
  if (cu >= FISH_FROM_U) walkTo(planFrom(player.pos, target), readyToFish, FISH_FACING)
  else walkTo(planFrom(player.pos, target))
}

function onSandClick(x: number, z: number) {
  // 太靠近海水的地方，拉回沙灘裡
  const { u, v } = shoreLocal(x, z)
  const du = u - BEACH.u
  const e = beachE(x, z)
  const k = e > 0.66 ? 0.66 / e : 1
  const p = shorePoint(BEACH.u + du * k, v * k)
  if (!onBeach(p[0], p[1])) {
    walkToTarget(STAIR_BOTTOM())
    return
  }
  walkToTarget(v3(p))
}

function onStairClick(x: number, z: number) {
  const { u } = shoreLocal(x, z)
  walkToTarget(v3(shorePoint(THREE.MathUtils.clamp(u, STAIRS.land + 0.1, STAIRS.u1 - 0.1))))
}

function onGroundClick(e: ThreeEvent<MouseEvent>) {
  e.stopPropagation()
  if (!isTap(e)) return
  const p = e.object.worldToLocal(e.point.clone())
  const [x, z] = clampIsland([p.x, p.z])
  walkToTarget(new THREE.Vector3(x, 0, z))
}

/** 戶外：大海上的小島 */
export function Outdoor() {
  const entry = useApp((s) => s.entry)

  useLayoutEffect(() => {
    doors.cafe.value = doors.cafe.target = 0
    doors.bakery.value = doors.bakery.target = 0
    doors.church.value = doors.church.target = 0
    if (entry === 'fromChurch') {
      const inside = churchPoint(CHURCH_FRONT - 0.35)
      const front = churchPoint(CHURCH_FRONT + 0.5)
      teleport(inside, CHURCH.rot)
      doors.outdoor.value = doors.outdoor.target = 0
      doors.church.value = doors.church.target = 1
      walkTo([front], () => later(() => (doors.church.target = 0), 200))
      return
    }
    if (entry === 'fromBakery') {
      const inside = bakeryPoint(0, BAKERY_D / 2 - 0.3)
      const front = bakeryPoint(0, BAKERY_D / 2 + 0.85)
      teleport(inside, BAKERY.rot)
      doors.outdoor.value = doors.outdoor.target = 0
      doors.bakery.value = doors.bakery.target = 1
      walkTo([front], () => later(() => (doors.bakery.target = 0), 200))
      return
    }
    if (entry === 'fromCafe') {
      const inside = cafePoint(0, CAFE_D / 2 - 0.3)
      const front = cafePoint(0, CAFE_D / 2 + 0.85)
      teleport(inside, CAFE.rot)
      doors.outdoor.value = doors.outdoor.target = 0
      doors.cafe.value = doors.cafe.target = 1
      walkTo([front], () => later(() => (doors.cafe.target = 0), 200))
      return
    }
    if (entry === 'fromIndoor') {
      const inside = cabinPoint(0, D / 2 - 0.3)
      const front = cabinPoint(0, D / 2 + 0.9)
      teleport(inside, CABIN.rot)
      doors.outdoor.value = doors.outdoor.target = 1
      walkTo([front], () => later(() => (doors.outdoor.target = 0), 200))
    } else {
      doors.outdoor.value = doors.outdoor.target = 0
      teleport(new THREE.Vector3(4.4, 0, 3.9), Math.PI / 4)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <>
      <Atmosphere />
      <Ocean />
      <SmallIslands />
      <Seagulls />
      <IslandRoot>
        <Island onGroundClick={onGroundClick} />
        <Shadowed>
          <Trees />
          <Cabin />
          <CabinYard />
          <CatCafe />
          <PawSign />
          <PawStones />
          <Decorations />
          <Windmill />
          <Bakery />
          <Church />
          <TierStairs />
          <Paths />
          <Fountain />
          <Bench {...FOUNTAIN_BENCH} onSit={() => sitOnBench(FOUNTAIN_BENCH)} />
          <Bench {...WINDMILL_BENCH} onSit={() => sitOnBench(WINDMILL_BENCH)} />
          <Lounger onLie={lieOnLounger} />
          <Stairs onStairClick={onStairClick} />
          <Pier onDeckClick={onPierClick} />
          <Beach onSandClick={onSandClick} />
          <Animals />
        </Shadowed>
        <Character scale={0.55} speed={1.6} heightAt={surfaceHeight} />
        <WalkMarker heightAt={surfaceHeight} />
        <Fishing />
        <Fireflies />
        {/* 小島周圍閃閃發亮的光點 */}
        <Sparkles count={130} scale={[26, 6, 26]} position={[0, 2.6, 0]} size={3.2} speed={0.25} opacity={0.9} color="#fff6d6" />
      </IslandRoot>
    </>
  )
}
