import { useLayoutEffect } from 'react'
import type { ThreeEvent } from '@react-three/fiber'
import * as THREE from 'three'
import { appStore, goToScene, useApp } from '../lib/store'
import { doors, later, planPath, player, showMarker, teleport, walkTo, type Circle } from '../lib/player'
import { groundHeight } from '../lib/terrain'
import { isTap } from '../lib/interaction'
import { Atmosphere } from './Atmosphere'
import { Island, IslandRoot, Shadowed } from './Island'
import { Water } from './Water'
import { TREES, Trees } from './Trees'
import { CABIN, Cabin, D, cabinPoint } from './Cabin'
import { Decorations } from './Decorations'
import { Animals } from './Animals'
import { Fireflies } from './Particles'
import { Character, WalkMarker } from './Character'

const WALK_RADIUS = 5.4

let cachedObstacles: Circle[] | null = null
/** 延遲建立，避免模組循環載入時讀到未初始化的常數 */
function obstacles() {
  if (!cachedObstacles) {
    cachedObstacles = [{ x: CABIN.x, z: CABIN.z, r: 1.5 }, ...TREES.map((t) => ({ x: t.x, z: t.z, r: 0.5 * t.s + 0.1 }))]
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
  // 最後一段直接走到門前（門前的點在小屋的障礙圓邊緣）
  path[path.length - 1] = front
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

function onGroundClick(e: ThreeEvent<MouseEvent>) {
  e.stopPropagation()
  if (!isTap(e)) return
  const p = e.object.worldToLocal(e.point.clone())
  const [x, z] = clampIsland([p.x, p.z])
  showMarker(new THREE.Vector3(x, 0, z))
  walkTo(planPath(player.pos, new THREE.Vector3(x, 0, z), obstacles(), clampIsland))
}

/** 戶外的漂浮森林小島 */
export function Outdoor() {
  const entry = useApp((s) => s.entry)

  useLayoutEffect(() => {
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
        <Water />
        <Shadowed>
          <Trees />
          <Cabin />
          <Decorations />
          <Animals />
        </Shadowed>
        <Character scale={0.55} speed={1.6} heightAt={groundHeight} />
        <WalkMarker heightAt={groundHeight} />
        <Fireflies />
      </IslandRoot>
    </>
  )
}
