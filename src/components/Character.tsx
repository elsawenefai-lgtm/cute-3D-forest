import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame, type ThreeEvent } from '@react-three/fiber'
import * as THREE from 'three'
import { useApp } from '../lib/store'
import { marker, player, setActivity } from '../lib/player'
import { isTap, useHover } from '../lib/interaction'
import type { HairStyle, Look } from '../lib/look'
import { emitParticles } from './Particles'
import { drinkById } from '../lib/cafeLayout'
import { fishFx, rodById, type RodId } from '../lib/fishing'
import { FishModel } from './FishModel'
import type { DrinkId } from '../lib/store'

/* 小人物的尺寸（腳底在 y = 0，總高約 1.5） */
const HIP_Y = 0.47
const SHOULDER_Y = 0.86
const HEAD_Y = 1.2

const ball = new THREE.SphereGeometry(1, 16, 12)
const cyl = new THREE.CylinderGeometry(1, 1, 1, 12)
const coneGeo = new THREE.ConeGeometry(1, 1, 6)
const capsuleGeo = new THREE.CapsuleGeometry(1, 1, 4, 10)
const smileGeo = new THREE.TorusGeometry(0.045, 0.012, 6, 12, Math.PI)
const hoodGeo = new THREE.TorusGeometry(0.15, 0.06, 8, 16)
const bookGeo = new THREE.BoxGeometry(0.26, 0.2, 0.05)
const cookieGeo = new THREE.CylinderGeometry(0.07, 0.07, 0.03, 12)

const geoCache = new Map<string, THREE.BufferGeometry>()
/** 頭頂的髮帽（整圈） */
function hairCap(r: number, theta: number) {
  const key = `cap${r}${theta}`
  let g = geoCache.get(key)
  if (!g) {
    g = new THREE.SphereGeometry(r, 20, 12, 0, Math.PI * 2, 0, Math.PI * theta)
    geoCache.set(key, g)
  }
  return g
}
/** 後腦與兩側的頭髮（臉的部分留空） */
function hairBack(r: number, theta: number) {
  const key = `back${r}${theta}`
  let g = geoCache.get(key)
  if (!g) {
    g = new THREE.SphereGeometry(r, 20, 14, (5 * Math.PI) / 6, (4 * Math.PI) / 3, 0, Math.PI * theta)
    geoCache.set(key, g)
  }
  return g
}

const black = new THREE.MeshStandardMaterial({ color: '#3b2a35', roughness: 0.35 })
const white = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.4 })
const blush = new THREE.MeshStandardMaterial({ color: '#ff9fb8', roughness: 0.8, transparent: true, opacity: 0.75 })
const ribbon = new THREE.MeshStandardMaterial({ color: '#ff6f9c', roughness: 0.6 })
const bookMat = new THREE.MeshStandardMaterial({ color: '#7ab8ff', roughness: 0.7 })
const cookieMat = new THREE.MeshStandardMaterial({ color: '#d99a5b', roughness: 0.8 })

/* 手上拿的咖啡杯 */
const cupGeo = new THREE.CylinderGeometry(0.075, 0.058, 0.13, 20)
const cupTopGeo = new THREE.CylinderGeometry(0.066, 0.066, 0.01, 20)
const handleGeo = new THREE.TorusGeometry(0.035, 0.011, 8, 16)
const cupMat = new THREE.MeshStandardMaterial({ color: '#fff3f6', roughness: 0.5 })
const sleeveMat = new THREE.MeshStandardMaterial({ color: '#ffb3c8', roughness: 0.7 })
const foamMat = new THREE.MeshStandardMaterial({ color: '#fffaf2', roughness: 0.6 })

function Cup({ drink }: { drink: DrinkId }) {
  const color = drinkById(drink).color
  return (
    <group>
      <mesh geometry={cupGeo} material={cupMat} />
      <mesh material={sleeveMat} position={[0, -0.005, 0]}>
        <cylinderGeometry args={[0.072, 0.064, 0.05, 20]} />
      </mesh>
      <mesh geometry={cupTopGeo} position={[0, 0.06, 0]}>
        <meshStandardMaterial color={color} roughness={0.5} />
      </mesh>
      {/* 奶泡愛心拉花 */}
      <mesh geometry={ball} material={foamMat} position={[0, 0.066, 0]} scale={[0.03, 0.006, 0.026]} />
      <mesh geometry={handleGeo} material={cupMat} position={[0.075, 0, 0]} />
    </group>
  )
}

/* 麵包店的牛皮紙袋 */
const bagMat = new THREE.MeshStandardMaterial({ color: '#e2b98a', roughness: 0.9 })
const bagFoldMat = new THREE.MeshStandardMaterial({ color: '#cfa271', roughness: 0.9 })
const bagBreadMat = new THREE.MeshStandardMaterial({ color: '#e9a04e', roughness: 0.7 })
const bagStickerMat = new THREE.MeshStandardMaterial({ color: '#ff9ec0', roughness: 0.6 })

function BreadBag() {
  return (
    <group>
      <mesh material={bagMat} position={[0, -0.1, 0]}>
        <boxGeometry args={[0.17, 0.2, 0.11]} />
      </mesh>
      <mesh material={bagFoldMat} position={[0, 0.005, 0]}>
        <boxGeometry args={[0.17, 0.025, 0.11]} />
      </mesh>
      {/* 從袋口露出來的麵包 */}
      <mesh geometry={ball} material={bagBreadMat} position={[0.035, 0.03, 0]} rotation={[0, 0, -0.5]} scale={[0.035, 0.07, 0.035]} />
      <mesh geometry={ball} material={bagStickerMat} position={[0, -0.09, 0.056]} scale={[0.035, 0.035, 0.005]} />
    </group>
  )
}

/* 釣竿：握把、捲線器、細長竿身（星星釣竿的竿尖有顆星星） */
const ROD_LEN = 1.7
const rodHandleMat = new THREE.MeshStandardMaterial({ color: '#8d6a55', roughness: 0.7 })
const rodReelMat = new THREE.MeshStandardMaterial({ color: '#d9dee6', roughness: 0.35, metalness: 0.3 })
const rodStarGeo = new THREE.OctahedronGeometry(1, 0)
const rodStarMat = new THREE.MeshStandardMaterial({ color: '#ffe066', emissive: new THREE.Color('#ffd23d'), emissiveIntensity: 0.4, roughness: 0.4 })

function FishingRod({ id }: { id: RodId }) {
  const color = rodById(id).color
  return (
    <group>
      <mesh material={rodHandleMat} position={[0, 0.08, 0]}>
        <cylinderGeometry args={[0.028, 0.032, 0.34, 10]} />
      </mesh>
      <mesh material={rodReelMat} position={[0, 0.16, 0.06]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.045, 0.045, 0.04, 14]} />
      </mesh>
      <mesh position={[0, 0.25 + (ROD_LEN - 0.25) / 2, 0]}>
        <cylinderGeometry args={[0.007, 0.018, ROD_LEN - 0.25, 8]} />
        <meshStandardMaterial color={color} roughness={0.5} />
      </mesh>
      {id === 'star' && <mesh material={rodStarMat} position={[0, ROD_LEN + 0.02, 0]} scale={0.05} geometry={rodStarGeo} />}
    </group>
  )
}

type Mats = Record<'skin' | 'hair' | 'top' | 'topDark' | 'bottom' | 'shoe', THREE.MeshStandardMaterial>

function Hair({ style, m }: { style: HairStyle; m: THREE.Material }) {
  switch (style) {
    case 'short':
      return (
        <>
          <mesh geometry={hairCap(0.325, 0.42)} material={m} />
          <mesh geometry={hairBack(0.33, 0.6)} material={m} />
        </>
      )
    case 'spiky': {
      const spikes: [number, number][] = [
        [0, 0.15], [0.7, 0.35], [-0.7, 0.35], [1.6, 0.4], [-1.6, 0.4], [2.6, 0.45], [-2.6, 0.45], [3.14, 0.35],
      ]
      return (
        <>
          <mesh geometry={hairCap(0.325, 0.42)} material={m} />
          <mesh geometry={hairBack(0.33, 0.58)} material={m} />
          {spikes.map(([az, tilt], i) => {
            const dir = new THREE.Vector3(Math.sin(az) * Math.sin(tilt), Math.cos(tilt), Math.cos(az) * Math.sin(tilt))
            const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir)
            const p = dir.clone().multiplyScalar(0.33)
            return <mesh key={i} geometry={coneGeo} material={m} position={p} quaternion={q} scale={[0.07, 0.16, 0.07]} />
          })}
        </>
      )
    }
    case 'bowl':
      return (
        <>
          <mesh geometry={hairCap(0.345, 0.46)} material={m} />
          <mesh geometry={hairBack(0.345, 0.62)} material={m} />
        </>
      )
    case 'twintails':
      return (
        <>
          <mesh geometry={hairCap(0.325, 0.42)} material={m} />
          <mesh geometry={hairBack(0.33, 0.62)} material={m} />
          {[-1, 1].map((s) => (
            <group key={s} position={[s * 0.3, 0.1, -0.06]} rotation={[0, 0, s * 0.35]}>
              <mesh geometry={ball} material={ribbon} scale={0.05} />
              <mesh geometry={capsuleGeo} material={m} position={[0, -0.2, 0]} scale={[0.085, 0.14, 0.085]} />
            </group>
          ))}
        </>
      )
    case 'long':
      return (
        <>
          <mesh geometry={hairCap(0.325, 0.42)} material={m} />
          <mesh geometry={hairBack(0.335, 0.66)} material={m} />
          <mesh geometry={capsuleGeo} material={m} position={[0, -0.3, -0.13]} scale={[0.27, 0.2, 0.12]} />
          {[-1, 1].map((s) => (
            <mesh key={s} geometry={capsuleGeo} material={m} position={[s * 0.26, -0.2, 0.06]} scale={[0.06, 0.16, 0.06]} />
          ))}
        </>
      )
    case 'bun':
      return (
        <>
          <mesh geometry={hairCap(0.325, 0.42)} material={m} />
          <mesh geometry={hairBack(0.33, 0.6)} material={m} />
          <mesh geometry={ball} material={m} position={[0, 0.32, -0.08]} scale={0.13} />
          <mesh geometry={ball} material={ribbon} position={[0, 0.22, -0.06]} scale={[0.09, 0.03, 0.09]} />
        </>
      )
    case 'bob':
      return (
        <>
          <mesh geometry={hairCap(0.34, 0.44)} material={m} />
          <mesh geometry={hairBack(0.35, 0.7)} material={m} />
        </>
      )
  }
}

function Leg({ look, m, side }: { look: Look; m: Mats; side: 1 | -1 }) {
  const bare = look.top === 'dress' || look.bottom === 'skirt'
  return (
    <>
      {look.bottom === 'pants' && !bare ? (
        <mesh geometry={cyl} material={m.bottom} position={[0, -0.2, 0]} scale={[0.075, 0.4, 0.075]} />
      ) : (
        <>
          <mesh geometry={cyl} material={m.skin} position={[0, -0.2, 0]} scale={[0.062, 0.4, 0.062]} />
          {look.bottom === 'shorts' && !bare && (
            <mesh geometry={cyl} material={m.bottom} position={[0, -0.08, 0]} scale={[0.082, 0.17, 0.082]} />
          )}
          <mesh geometry={cyl} material={white} position={[0, -0.36, 0]} scale={[0.066, 0.08, 0.066]} />
        </>
      )}
      <mesh geometry={ball} material={m.shoe} position={[side * 0.005, -0.42, 0.035]} scale={[0.085, 0.06, 0.13]} />
    </>
  )
}

function Arm({ look, m }: { look: Look; m: Mats }) {
  const longSleeve = look.top === 'longsleeve' || look.top === 'hoodie'
  return (
    <>
      <mesh geometry={ball} material={m.top} scale={0.075} />
      <mesh geometry={cyl} material={m.top} position={[0, -0.09, 0]} scale={[0.068, 0.18, 0.068]} />
      <mesh geometry={cyl} material={longSleeve ? m.top : m.skin} position={[0, -0.26, 0]} scale={[0.056, 0.2, 0.056]} />
      <mesh geometry={ball} material={m.skin} position={[0, -0.39, 0]} scale={0.066} />
    </>
  )
}

function angleDamp(a: number, b: number, lambda: number, dt: number) {
  const d = Math.atan2(Math.sin(b - a), Math.cos(b - a))
  return a + d * (1 - Math.exp(-lambda * dt))
}

interface CharacterProps {
  scale: number
  speed: number
  heightAt: (x: number, z: number) => number
}

/** 可換裝的小人物 */
export function Character({ scale, speed, heightAt }: CharacterProps) {
  const look = useApp((s) => s.looks[s.gender])
  const activity = useApp((s) => s.activity)
  const holding = useApp((s) => s.holding)
  const bag = useApp((s) => s.bag)
  const rod = useApp((s) => s.rod)
  const fishPhase = useApp((s) => s.fishPhase)
  const lastCatch = useApp((s) => s.lastCatch)
  const fishingOn = !!rod && fishPhase !== 'off'
  const rodG = useRef<THREE.Group>(null)
  const rodTip = useRef<THREE.Group>(null)
  const handA = useRef<THREE.Group>(null)
  const fishG = useRef<THREE.Group>(null)
  const cup = useRef<THREE.Group>(null)
  const { hovered, handlers } = useHover()

  const root = useRef<THREE.Group>(null!)
  const poseG = useRef<THREE.Group>(null!)
  const bodyG = useRef<THREE.Group>(null!)
  const legA = useRef<THREE.Group>(null!)
  const legB = useRef<THREE.Group>(null!)
  const armA = useRef<THREE.Group>(null!)
  const armB = useRef<THREE.Group>(null!)
  const head = useRef<THREE.Group>(null!)
  const eyes = useRef<THREE.Group>(null!)
  const st = useRef({ blend: 0, hover: 1, zTimer: 0 })
  const standPos = useMemo(() => new THREE.Vector3(), [])
  const tmp = useMemo(() => new THREE.Vector3(), [])

  const mats = useMemo<Mats>(
    () => ({
      skin: new THREE.MeshStandardMaterial({ roughness: 0.75 }),
      hair: new THREE.MeshStandardMaterial({ roughness: 0.6, side: THREE.DoubleSide }),
      top: new THREE.MeshStandardMaterial({ roughness: 0.85 }),
      topDark: new THREE.MeshStandardMaterial({ roughness: 0.85 }),
      bottom: new THREE.MeshStandardMaterial({ roughness: 0.85 }),
      shoe: new THREE.MeshStandardMaterial({ roughness: 0.5 }),
    }),
    [],
  )

  useLayoutEffect(() => {
    mats.skin.color.set(look.skin)
    mats.hair.color.set(look.hairColor)
    mats.top.color.set(look.topColor)
    mats.topDark.color.set(look.topColor).multiplyScalar(0.85)
    mats.bottom.color.set(look.bottomColor)
    mats.shoe.color.set(look.shoeColor)
  }, [look, mats])

  // 換裝時轉一圈並灑星星
  const lastLook = useRef<Look | null>(null)
  useEffect(() => {
    const prev = lastLook.current
    lastLook.current = look
    if (!prev || prev === look) return
    player.twirl = 0
    const p = new THREE.Vector3()
    root.current.getWorldPosition(p)
    p.y += 0.9 * scale
    emitParticles({ kind: 'star', position: p, count: 8, colors: ['#ffe066', '#ffb3cb', '#c9b6ff'], speed: 1.2 * scale, upward: 1.4 * scale, drag: 1.4, life: 1.2, size: 0.16 * scale, spread: 0.4 * scale })
  }, [look, scale])

  // 所有部件都投射陰影
  useLayoutEffect(() => {
    root.current.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) o.castShadow = true
    })
  })

  useFrame(({ clock }, rawDt) => {
    const dt = Math.min(rawDt, 0.05)
    const t = clock.elapsedTime
    const s = st.current
    player.activityT += dt
    player.cheer += dt
    player.twirl += dt

    // ---- 沿路徑移動 ----
    if (player.path.length && player.pose === 'stand') {
      const target = player.path[0]
      const dx = target.x - player.pos.x
      const dz = target.z - player.pos.z
      const d = Math.hypot(dx, dz)
      const step = speed * dt
      if (d <= step) {
        player.pos.x = target.x
        player.pos.z = target.z
        player.path.shift()
        if (!player.path.length) {
          if (player.activity === 'walk') setActivity('idle')
          if (player.finalFacing !== null) player.targetFacing = player.finalFacing
          const cb = player.onArrive
          player.onArrive = null
          cb?.()
        }
      } else {
        player.pos.x += (dx / d) * step
        player.pos.z += (dz / d) * step
        player.targetFacing = Math.atan2(dx, dz)
      }
    }
    const walking = player.path.length > 0 && player.pose === 'stand'
    player.facing = angleDamp(player.facing, player.targetFacing, 10, dt)

    // ---- 站立位置與坐 / 躺位置之間平滑過渡 ----
    s.blend = THREE.MathUtils.damp(s.blend, player.pose === 'stand' ? 0 : 1, 7, dt)
    standPos.set(player.pos.x, heightAt(player.pos.x, player.pos.z), player.pos.z)
    root.current.position.lerpVectors(standPos, player.anchor, s.blend)
    const jump = player.cheer < 0.7 ? Math.sin((player.cheer / 0.7) * Math.PI) * 0.45 * scale : 0
    root.current.position.y += jump
    const spin = player.twirl < 0.7 ? (1 - Math.pow(1 - player.twirl / 0.7, 3)) * Math.PI * 2 : 0
    root.current.rotation.y = player.facing + spin
    s.hover = THREE.MathUtils.damp(s.hover, hovered ? 1.08 : 1, 10, dt)
    root.current.scale.setScalar(scale * s.hover)
    poseG.current.rotation.x = THREE.MathUtils.damp(poseG.current.rotation.x, player.pose === 'lie' ? -Math.PI / 2 : 0, 6, dt)

    // ---- 關節姿勢 ----
    let lA = 0
    let lB = 0
    let aAx = 0
    let aBx = 0
    let aAz = 0.12
    let aBz = -0.12
    let bob = 0
    let headY = 0
    let headX = 0
    const act = player.activity
    if (walking) {
      const ph = t * 10
      lA = Math.sin(ph) * 0.65
      lB = -lA
      aAx = -lA * 0.8
      aBx = -lB * 0.8
      bob = Math.abs(Math.sin(ph)) * 0.035
    } else if (player.pose === 'sit') {
      lA = lB = -1.45
      if (act === 'type') {
        aAx = -1.15 + Math.sin(t * 18) * 0.08
        aBx = -1.15 + Math.sin(t * 18 + 1.6) * 0.08
        aAz = -0.15
        aBz = 0.15
        headX = 0.12
      } else if (act === 'eat') {
        const chew = 0.5 + 0.5 * Math.sin(t * 6)
        aBx = -2.3 + chew * 0.35
        aBz = 0.45
        aAx = -0.5
        headX = 0.05 + chew * 0.05
      } else if (act === 'drink') {
        // 慢慢把杯子舉到嘴邊啜一口
        const sip = Math.pow(0.5 + 0.5 * Math.sin(t * 1.5), 3)
        aBx = -1.0 - sip * 1.35
        aBz = 0.42
        aAx = -0.5
        headX = 0.04 - sip * 0.12
      } else if (act === 'pray') {
        // 雙手合十、微微低頭
        aAx = aBx = -1.25
        aAz = -0.42
        aBz = 0.42
        headX = 0.18 + Math.sin(t * 0.8) * 0.03
      } else {
        aAx = aBx = -0.5
        headY = Math.sin(t * 0.6) * 0.2
      }
    } else if (player.pose === 'lie') {
      bob = Math.sin(t * 1.6) * 0.01
      aAz = act === 'relax' ? 2.5 : 0.2
      aBz = act === 'relax' ? -2.5 : -0.2
      if (act === 'relax') lA = Math.sin(t * 1.2) * 0.12
    } else if (act === 'read') {
      aAx = aBx = -1.15
      aAz = -0.38
      aBz = 0.38
      headX = 0.25 + Math.sin(t * 0.8) * 0.04
      headY = Math.sin(t * 0.7) * 0.12
    } else {
      bob = Math.sin(t * 2.2) * 0.008
      headY = Math.sin(t * 0.5) * 0.18
    }
    // 手上拿著飲料時，右手一直端在胸前
    if (holding && player.pose === 'stand') {
      aBx = -0.85
      aBz = 0.2
    }
    // 提著麵包紙袋時，左手稍微往外張開
    if (bag > 0 && player.pose === 'stand') aAz = Math.max(aAz, 0.22)
    // ---- 釣魚的姿勢 ----
    let rodTilt = 0.7
    if (fishingOn && player.pose === 'stand' && !walking) {
      const fx = fishFx
      const k = fx.dur > 0 ? Math.min(1, fx.t / fx.dur) : 0
      // 兩手握著釣竿
      aBx = -0.95
      aBz = 0.1
      aAx = -0.75
      aAz = -0.38
      switch (fx.phase) {
        case 'casting':
          // 先往後舉，再用力往前甩
          rodTilt = k < 0.35 ? 0.7 - 1.5 * (k / 0.35) : -0.8 + 2.0 * ((k - 0.35) / 0.65)
          aBx = k < 0.35 ? -0.95 - 0.9 * (k / 0.35) : -1.85 + 1.0 * ((k - 0.35) / 0.65)
          break
        case 'waiting':
          rodTilt = 0.8 + Math.sin(t * 1.3) * 0.02
          break
        case 'nibble':
          rodTilt = 0.85 + Math.sin(t * 30) * 0.03
          headX = 0.06
          break
        case 'bite':
          rodTilt = 1.05 + Math.sin(t * 40) * 0.06
          headX = 0.1
          break
        case 'reeling':
          rodTilt = 1.0 - 1.4 * k
          aBx = -0.95 - 0.9 * k
          break
        case 'caught':
          // 一手把釣竿舉高、一手抱著魚，開心地彈跳
          rodTilt = 0.1
          aBx = -2.1
          aBz = 0.35
          aAx = -1.2
          aAz = -0.5
          bob = Math.abs(Math.sin(t * 6)) * 0.04
          headX = -0.1
          headY = Math.sin(t * 2.4) * 0.28
          break
      }
    }
    if (player.cheer < 1 && player.pose === 'stand') {
      aAz = 2.6 + Math.sin(t * 20) * 0.2
      aBz = -2.6 - Math.sin(t * 20) * 0.2
      aAx = aBx = 0
    }
    const k = 12
    legA.current.rotation.x = THREE.MathUtils.damp(legA.current.rotation.x, lA, k, dt)
    legB.current.rotation.x = THREE.MathUtils.damp(legB.current.rotation.x, lB, k, dt)
    armA.current.rotation.x = THREE.MathUtils.damp(armA.current.rotation.x, aAx, k, dt)
    armB.current.rotation.x = THREE.MathUtils.damp(armB.current.rotation.x, aBx, k, dt)
    armA.current.rotation.z = THREE.MathUtils.damp(armA.current.rotation.z, aAz, k, dt)
    armB.current.rotation.z = THREE.MathUtils.damp(armB.current.rotation.z, aBz, k, dt)
    head.current.rotation.y = THREE.MathUtils.damp(head.current.rotation.y, headY, 6, dt)
    head.current.rotation.x = THREE.MathUtils.damp(head.current.rotation.x, headX, 6, dt)
    bodyG.current.position.y = bob
    // 釣竿的角度、竿尖與手的位置（給浮標和魚線用）
    if (rodG.current) rodG.current.rotation.x = rodTilt - armB.current.rotation.x
    if (rodTip.current) rodTip.current.getWorldPosition(fishFx.tip)
    if (handA.current) handA.current.getWorldPosition(fishFx.hand)
    if (fishG.current) {
      fishG.current.rotation.x = -armA.current.rotation.x
      fishG.current.rotation.z = Math.sin(t * 9) * 0.15
    }
    // 杯子保持直立，啜飲時才微微傾斜
    if (cup.current) {
      const tilt = act === 'drink' ? Math.max(0, -armB.current.rotation.x - 1.9) * 0.9 : 0
      cup.current.rotation.x = -armB.current.rotation.x - tilt
    }

    // ---- 眨眼 / 閉眼 ----
    const sleeping = act === 'sleep'
    const blink = (t + 0.7) % 3.6 < 0.12
    eyes.current.scale.y = THREE.MathUtils.damp(eyes.current.scale.y, sleeping || blink ? 0.15 : 1, 25, dt)

    // ---- 睡覺時冒出 Zzz ----
    if (sleeping) {
      s.zTimer -= dt
      if (s.zTimer <= 0) {
        s.zTimer = 1.3
        head.current.getWorldPosition(tmp)
        tmp.y += 0.35 * scale
        emitParticles({ kind: 'z', position: tmp, count: 1, colors: ['#9fa8ff', '#c9b6ff', '#ffffff'], speed: 0.25, upward: 0.7, drag: 0.4, life: 2.6, size: 0.22 * scale, spread: 0.05 })
      }
    }
  })

  const onClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation()
    if (!isTap(e) || player.activity === 'sleep') return
    if (player.pose === 'stand' && !player.path.length) player.cheer = 0
    const p = new THREE.Vector3()
    head.current.getWorldPosition(p)
    p.y += 0.45 * scale
    emitParticles({ kind: 'heart', position: p, count: 5, colors: ['#ff5c8d', '#ff8fb1', '#ffb3cb'], speed: 0.6 * scale, upward: 1.5 * scale, drag: 0.8, life: 1.6, size: 0.24 * scale, spread: 0.15 * scale })
  }

  const isDress = look.top === 'dress'
  const skirt = !isDress && look.bottom === 'skirt'

  return (
    <group ref={root} onClick={onClick} {...handlers}>
      <group ref={poseG}>
        <group ref={bodyG}>
          {/* 腿 */}
          <group ref={legA} position={[0.09, HIP_Y, 0]}>
            <Leg look={look} m={mats} side={1} />
          </group>
          <group ref={legB} position={[-0.09, HIP_Y, 0]}>
            <Leg look={look} m={mats} side={-1} />
          </group>

          {/* 身體 */}
          <mesh geometry={cyl} material={mats.top} position={[0, 0.69, 0]} scale={[0.185, 0.42, 0.17]} />
          <mesh geometry={ball} material={mats.top} position={[0, 0.89, 0]} scale={[0.185, 0.06, 0.17]} />
          {!isDress && !skirt && (
            <mesh geometry={cyl} material={mats.bottom} position={[0, 0.5, 0]} scale={[0.195, 0.12, 0.18]} />
          )}
          {skirt && (
            <mesh position={[0, 0.47, 0]} material={mats.bottom}>
              <cylinderGeometry args={[0.19, 0.31, 0.26, 14]} />
            </mesh>
          )}
          {isDress && (
            <mesh position={[0, 0.44, 0]} material={mats.top}>
              <cylinderGeometry args={[0.19, 0.34, 0.4, 14]} />
            </mesh>
          )}
          {look.top === 'hoodie' && (
            <>
              <mesh geometry={hoodGeo} material={mats.topDark} position={[0, 0.94, -0.1]} rotation={[1.25, 0, 0]} />
              <mesh material={mats.topDark} position={[0, 0.6, 0.165]}>
                <boxGeometry args={[0.22, 0.09, 0.03]} />
              </mesh>
            </>
          )}
          {look.top === 'tee' && (
            <mesh geometry={ball} material={mats.topDark} position={[0, 0.92, 0.04]} scale={[0.09, 0.02, 0.09]} />
          )}

          {/* 手臂 */}
          <group ref={armA} position={[0.22, SHOULDER_Y, 0]}>
            <Arm look={look} m={mats} />
            <group ref={handA} position={[0, -0.47, 0.06]} />
            {fishingOn && fishPhase === 'caught' && lastCatch && (
              <group ref={fishG} position={[-0.05, -0.5, 0.12]}>
                <group rotation={[0, Math.PI, 0]} scale={lastCatch.id === 'oarfish' ? 0.75 : 1}>
                  <FishModel id={lastCatch.id} />
                </group>
              </group>
            )}
            {bag > 0 && (
              <group position={[0.02, -0.47, 0.02]}>
                <BreadBag />
              </group>
            )}
          </group>
          <group ref={armB} position={[-0.22, SHOULDER_Y, 0]}>
            <Arm look={look} m={mats} />
            {activity === 'eat' && <mesh geometry={cookieGeo} material={cookieMat} position={[0.02, -0.44, 0.05]} rotation={[0, 0, Math.PI / 2]} />}
            {fishingOn && (
              <group ref={rodG} position={[0, -0.45, 0.05]}>
                <FishingRod id={rod!} />
                <group ref={rodTip} position={[0, ROD_LEN + 0.03, 0]} />
              </group>
            )}
            {holding && !fishingOn && (
              <group position={[0, -0.47, 0.06]}>
                <group ref={cup}>
                  <Cup drink={holding} />
                </group>
              </group>
            )}
          </group>
          {activity === 'read' && (
            <mesh geometry={bookGeo} material={bookMat} position={[0, 0.66, 0.34]} rotation={[-0.5, 0, 0]} />
          )}

          {/* 脖子與頭 */}
          <mesh geometry={cyl} material={mats.skin} position={[0, 0.93, 0]} scale={[0.07, 0.08, 0.07]} />
          <group ref={head} position={[0, HEAD_Y, 0]}>
            <mesh geometry={ball} material={mats.skin} scale={[0.3, 0.285, 0.285]} />
            {[-1, 1].map((sd) => (
              <mesh key={sd} geometry={ball} material={mats.skin} position={[sd * 0.29, -0.01, 0]} scale={[0.05, 0.065, 0.045]} />
            ))}
            <group ref={eyes} position={[0, -0.01, 0]}>
              {[-1, 1].map((sd) => (
                <group key={sd} position={[sd * 0.105, 0, 0.255]}>
                  <mesh geometry={ball} material={black} scale={[0.036, 0.05, 0.03]} />
                  <mesh geometry={ball} material={white} position={[0.012, 0.018, 0.022]} scale={0.012} />
                </group>
              ))}
            </group>
            {[-1, 1].map((sd) => (
              <mesh key={sd} geometry={ball} material={blush} position={[sd * 0.17, -0.08, 0.225]} scale={[0.045, 0.03, 0.02]} />
            ))}
            <mesh geometry={smileGeo} material={black} position={[0, -0.1, 0.275]} rotation={[0, 0, Math.PI]} />
            <Hair style={look.hair} m={mats.hair} />
          </group>
        </group>
      </group>
    </group>
  )
}

const markerGeo = new THREE.RingGeometry(0.16, 0.22, 32)
markerGeo.rotateX(-Math.PI / 2)

/** 點擊地面時出現的粉色落點圓圈 */
export function WalkMarker({ heightAt }: { heightAt: (x: number, z: number) => number }) {
  const ref = useRef<THREE.Mesh>(null!)
  const mat = useMemo(() => new THREE.MeshBasicMaterial({ color: '#ff6f9c', transparent: true, depthWrite: false }), [])
  useFrame((_, dt) => {
    marker.t += dt
    const k = marker.t / 0.9
    ref.current.visible = k < 1
    if (k >= 1) return
    ref.current.position.set(marker.pos.x, heightAt(marker.pos.x, marker.pos.z) + 0.03, marker.pos.z)
    ref.current.scale.setScalar(0.6 + k * 1.2)
    mat.opacity = (1 - k) * 0.9
  })
  return <mesh ref={ref} geometry={markerGeo} material={mat} renderOrder={3} />
}
