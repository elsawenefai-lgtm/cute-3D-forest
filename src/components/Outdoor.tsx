import { useLayoutEffect } from 'react'
import type { ThreeEvent } from '@react-three/fiber'
import * as THREE from 'three'
import { appStore, goToScene, useApp } from '../lib/store'
import { doors, later, planPath, player, showMarker, teleport, walkTo, type Circle } from '../lib/player'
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

const WALK_RADIUS = 7.2

let cachedObstacles: Circle[] | null = null
/** 延遲建立，避免模組循環載入時讀到未初始化的常數 */
function obstacles() {
  if (!cachedObstacles) {
    const sign = cafePoint(PAW_SIGN.lx, PAW_SIGN.lz)
    cachedObstacles = [{ x: CABIN.x, z: CABIN.z, r: YARD_R }, { x: CAFE.x, z: CAFE.z, r: 1.75 }, { x: sign.x, z: sign.z, r: 0.3 }, { x: POND.x, z: POND.z, r: POND.r + 0.15 }, ...YARD_OBSTACLES, ...TREES.map((t) => ({ x: t.x, z: t.z, r: 0.5 * t.s + 0.1 }))]
  }
  return cachedObstacles
}

const clampIsland = ([x, z]: [number, number]): [number, number] => {
  const r = Math.hypot(x, z)
  return r > WALK_RADIUS ? [(x / r) * WALK_RADIUS, (z / r) * WALK_RADIUS] : [x, z]
}

/** 走到小木屋門口 → 開門 → 走進去 → 換到室內 */
export function enterCabin() {
  if (appStore.get().fading) return
  const front = cabinPoint(0, D / 2 + 0.85)
  const inside = cabinPoint(0, D / 2 - 0.3)
  const path = planPath(player.pos, front, obstacles(), clampIsland)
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

/** 角色在圍籬內（小屋門前）時，先從前院開口走出去再繞路 */
function planFrom(from: THREE.Vector3, to: THREE.Vector3) {
  if (Math.hypot(from.x - CABIN.x, from.z - CABIN.z) < YARD_R) {
    const gate = cabinPoint(0, YARD_R + 0.12)
    return [gate, ...planPath(gate, to, obstacles(), clampIsland)]
  }
  return planPath(from, to, obstacles(), clampIsland)
}

function onGroundClick(e: ThreeEvent<MouseEvent>) {
  e.stopPropagation()
  if (!isTap(e)) return
  const p = e.object.worldToLocal(e.point.clone())
  const [x, z] = clampIsland([p.x, p.z])
  showMarker(new THREE.Vector3(x, 0, z))
  walkTo(planFrom(player.pos, new THREE.Vector3(x, 0, z)))
}

/** 戶外的漂浮森林小島 */
export function Outdoor() {
  const entry = useApp((s) => s.entry)

  useLayoutEffect(() => {
    doors.cafe.value = doors.cafe.target = 0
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
      teleport(new THREE.Vector3(1.5, 0, 2.1), Math.PI / 4)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <>
      <Atmosphere />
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
          <Animals />
        </Shadowed>
        <Character scale={0.55} speed={1.6} heightAt={groundHeight} />
        <WalkMarker heightAt={groundHeight} />
        <Fireflies />
        {/* 小島周圍閃閃發亮的光點 */}
        <Sparkles count={100} scale={[19, 6, 19]} position={[0, 2.6, 0]} size={3.2} speed={0.25} opacity={0.9} color="#fff6d6" />
      </IslandRoot>
    </>
  )
}
