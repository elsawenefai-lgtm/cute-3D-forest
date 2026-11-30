import { useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber'
import { RoundedBox } from '@react-three/drei'
import * as THREE from 'three'
import { appStore, goToScene, showToast, useApp } from '../lib/store'
import { sceneState } from '../lib/state'
import { softMat } from '../lib/terrain'
import { doors, later, planPath, player, setActivity, showMarker, sitAt, teleport, walkTo, type Circle } from '../lib/player'
import { isTap } from '../lib/interaction'
import { DRINKS, cafeFx, drinkById } from '../lib/cafeLayout'
import { canvasTexture, drawPaw, roundRect } from '../lib/textTexture'
import { Character, WalkMarker } from './Character'
import { Clickable } from './Clickable'
import { Shadowed } from './Island'
import { emitParticles } from './Particles'
import { CatFigure } from './Animals'
import { FairyLights, Plant, ROOM } from './Furniture'
import { RoomDoor, Wall, WallPanel, Window, useSkyMaterial } from './Room'

const { halfW, halfD } = ROOM
const flat = () => 0
const v = (x: number, z: number, y = 0) => new THREE.Vector3(x, y, z)

/* ---------------- 店內配置 ---------------- */

const COUNTER = { x: -0.6, z: -2.25, w: 3.0, d: 0.7, h: 1.0 }
const TABLES = [
  { x: -2.3, z: 0.5, top: '#ffd1e0' },
  { x: 0.5, z: 0.4, top: '#d9c6ff' },
  { x: -0.9, z: 2.1, top: '#c9e8f7' },
]
const DOOR_Z = 1.5
const SEAT_Y = 0.5
const CHAIR_DX = 0.72

/** 每張桌子左右各一張椅子 */
const SEATS = TABLES.flatMap((t, ti) =>
  [-1, 1].map((side) => {
    const cx = t.x + side * CHAIR_DX
    return {
      table: ti,
      chair: v(cx, t.z),
      facing: side < 0 ? Math.PI / 2 : -Math.PI / 2,
      stand: v(cx, t.z + 0.62),
      anchor: v(cx, t.z, SEAT_Y + 0.03 - 0.47),
    }
  }),
)

const SPOTS = {
  counter: v(COUNTER.x, -1.45),
  door: v(3.1, DOOR_Z),
  doorway: v(3.9, DOOR_Z),
  entry: v(2.7, DOOR_Z),
}

const OBSTACLES: Circle[] = [
  ...[-2.0, -1.2, -0.4, 0.4].map((x) => ({ x, z: COUNTER.z, r: 0.55 })),
  ...TABLES.map((t) => ({ x: t.x, z: t.z, r: 0.5 })),
  ...SEATS.map((s) => ({ x: s.chair.x, z: s.chair.z, r: 0.28 })),
  { x: 3.3, z: -2.4, r: 0.6 },
  { x: -3.35, z: 2.4, r: 0.5 },
  { x: 3.4, z: 2.5, r: 0.4 },
  { x: 2.2, z: -2.6, r: 0.4 },
]
const clampRoom = ([x, z]: [number, number]): [number, number] => [
  THREE.MathUtils.clamp(x, -halfW + 0.4, halfW - 0.4),
  THREE.MathUtils.clamp(z, -halfD + 0.4, halfD - 0.35),
]
const go = (to: THREE.Vector3, then?: () => void, facing: number | null = null) => walkTo(planPath(player.pos, to, OBSTACLES, clampRoom), then, facing)

/* ---------------- 互動 ---------------- */

function orderDrink() {
  go(
    SPOTS.counter,
    () => {
      appStore.set({ panel: 'cafeMenu' })
      showToast('喵～ 想喝點什麼呢？')
    },
    Math.PI,
  )
}

/** 在菜單上選好飲料：拿到手上 */
export function buyDrink(id: (typeof DRINKS)[number]['id']) {
  const d = drinkById(id)
  appStore.set({ panel: 'none', holding: id })
  cafeFx.bought = performance.now()
  player.cheer = 0
  showToast(`${d.emoji} 買到一杯${d.name}！找個位子坐下來喝吧`, 2800)
}

function sitDown(seatIndex: number) {
  const seat = SEATS[seatIndex]
  go(seat.stand, () => {
    const drink = appStore.get().holding
    sitAt(seat.anchor, seat.facing, 'sit', drink ? 'drink' : 'idle')
    if (!drink) {
      showToast('先到櫃台跟店長貓點一杯飲料吧 ☕')
      return
    }
    // 慢慢喝完一杯（中途起身就保留剩下的飲料）
    later(() => {
      const d = drinkById(drink)
      appStore.set({ holding: null })
      setActivity('idle')
      emitParticles({ kind: 'heart', position: v(seat.anchor.x, seat.anchor.z, 1.5), count: 6, colors: ['#ff5c8d', '#ff8fb1', '#ffb3cb'], speed: 0.5, upward: 1.4, life: 1.6, size: 0.2, spread: 0.2 })
      showToast(`好好喝～ ${d.name}最棒了 💕`)
    }, 8800)
  })
}

export function exitCafe() {
  if (appStore.get().fading) return
  go(
    SPOTS.door,
    () => {
      doors.indoor.target = 1
      later(() => {
        walkTo([SPOTS.doorway])
        later(() => goToScene('outdoor'), 280)
      }, 420)
    },
    Math.PI / 2,
  )
}

/* ---------------- 貼圖 ---------------- */

function menuTexture() {
  return canvasTexture(360, 170, (ctx, font) => {
    ctx.fillStyle = '#5b4a52'
    roundRect(ctx, 0, 0, 360, 170, 18)
    ctx.fill()
    ctx.strokeStyle = '#e9c8a8'
    ctx.lineWidth = 6
    roundRect(ctx, 4, 4, 352, 162, 15)
    ctx.stroke()
    ctx.fillStyle = '#ffd1e0'
    ctx.font = `900 26px ${font}`
    ctx.textAlign = 'center'
    ctx.fillText('MENU', 180, 36)
    drawPaw(ctx, 120, 27, 14, '#ffb3c8')
    drawPaw(ctx, 240, 27, 14, '#ffb3c8')
    ctx.font = `700 17px ${font}`
    DRINKS.forEach((d, i) => {
      const y = 66 + i * 26
      ctx.textAlign = 'left'
      ctx.fillStyle = '#fff6f0'
      ctx.fillText(`${d.emoji} ${d.name}`, 34, y)
      ctx.textAlign = 'right'
      ctx.fillStyle = '#ffe08a'
      ctx.fillText(`$${d.price}`, 326, y)
    })
  })
}

/* ---------------- 家具 ---------------- */

const ball = new THREE.SphereGeometry(1, 24, 16)

function Counter() {
  const body = softMat('#bfe6d8', 0.8)
  const top = softMat('#f3d7bd', 0.6)
  const pink = softMat('#ffb3c8', 0.7)
  return (
    <group>
      <RoundedBox args={[COUNTER.w, COUNTER.h - 0.08, COUNTER.d]} radius={0.06} smoothness={3} material={body} position={[0, (COUNTER.h - 0.08) / 2, 0]} />
      <RoundedBox args={[COUNTER.w + 0.12, 0.08, COUNTER.d + 0.12]} radius={0.03} smoothness={2} material={top} position={[0, COUNTER.h - 0.04, 0]} />
      {/* 櫃台正面的貓掌 */}
      {[-1.1, -0.35, 0.4, 1.15].map((x) => (
        <group key={x} position={[x, 0.5, COUNTER.d / 2 + 0.005]}>
          <mesh geometry={ball} material={pink} position={[0, -0.04, 0]} scale={[0.1, 0.08, 0.015]} />
          {[-0.08, -0.03, 0.03, 0.08].map((tx, i) => (
            <mesh key={tx} geometry={ball} material={pink} position={[tx, 0.06 + (i === 1 || i === 2 ? 0.03 : 0), 0]} scale={[0.03, 0.035, 0.015]} />
          ))}
        </group>
      ))}
      {/* 咖啡機 */}
      <group position={[1.0, COUNTER.h, -0.08]}>
        <RoundedBox args={[0.55, 0.5, 0.4]} radius={0.06} smoothness={2} material={softMat('#f6b8cc', 0.4)} position={[0, 0.25, 0]} />
        <RoundedBox args={[0.42, 0.08, 0.3]} radius={0.03} smoothness={2} material={softMat('#e5dfe3', 0.3)} position={[0, 0.06, 0.1]} />
        {[-0.1, 0.1].map((x) => (
          <mesh key={x} position={[x, 0.3, 0.22]} material={softMat('#c9c1c6', 0.3)}>
            <cylinderGeometry args={[0.03, 0.03, 0.1, 10]} />
          </mesh>
        ))}
        <mesh position={[-0.18, 0.42, 0.21]} material={softMat('#9fe0c8', 0.4)}>
          <sphereGeometry args={[0.035, 12, 10]} />
        </mesh>
      </group>
      {/* 蛋糕玻璃罩 */}
      <group position={[-1.05, COUNTER.h, 0]}>
        <mesh position={[0, 0.02, 0]} material={softMat('#ffffff', 0.4)}>
          <cylinderGeometry args={[0.24, 0.2, 0.04, 24]} />
        </mesh>
        <mesh position={[0, 0.12, 0]} material={softMat('#ffe0ea', 0.8)}>
          <cylinderGeometry args={[0.13, 0.13, 0.16, 24]} />
        </mesh>
        <mesh position={[0, 0.21, 0]} material={softMat('#ff8fb1', 0.6)}>
          <sphereGeometry args={[0.03, 12, 10]} />
        </mesh>
        <mesh position={[0, 0.04, 0]}>
          <sphereGeometry args={[0.22, 24, 16, 0, Math.PI * 2, 0, Math.PI / 2]} />
          <meshStandardMaterial color="#e8f6ff" transparent opacity={0.3} roughness={0.05} depthWrite={false} />
        </mesh>
      </group>
      {/* 一疊杯子與收銀機 */}
      {[0, 1, 2].map((i) => (
        <mesh key={i} position={[-0.45 + i * 0.13, COUNTER.h + 0.06, 0.12]} material={softMat(['#fff3f6', '#ffd1e0', '#d9c6ff'][i], 0.5)}>
          <cylinderGeometry args={[0.05, 0.04, 0.11, 16]} />
        </mesh>
      ))}
      <group position={[0.3, COUNTER.h, 0.05]}>
        <RoundedBox args={[0.32, 0.14, 0.26]} radius={0.04} smoothness={2} material={softMat('#fff6f0', 0.5)} position={[0, 0.07, 0]} />
        <RoundedBox args={[0.24, 0.14, 0.04]} radius={0.02} smoothness={2} material={softMat('#9fd8f5', 0.3)} position={[0, 0.2, -0.06]} rotation={[-0.3, 0, 0]} />
      </group>
    </group>
  )
}

/** 店長貓：站在櫃台後面，賣出飲料時跳一下 */
function Barista() {
  const ref = useRef<THREE.Group>(null!)
  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    const since = (performance.now() - cafeFx.bought) / 1000
    const hop = since < 0.8 ? Math.sin((since / 0.8) * Math.PI) * 0.35 : 0
    ref.current.position.y = 0.32 + hop + Math.sin(t * 2) * 0.015
    ref.current.rotation.y = Math.sin(t * 0.7) * 0.25
  })
  return (
    <group position={[COUNTER.x - 0.1, 0, COUNTER.z - 0.6]}>
      {/* 站的小台子 */}
      <mesh position={[0, 0.16, 0]} material={softMat('#e3cdb9', 0.8)}>
        <cylinderGeometry args={[0.4, 0.42, 0.32, 24]} />
      </mesh>
      <group ref={ref} scale={1.7}>
        <CatFigure />
        {/* 粉紅色領結 */}
        {[-1, 1].map((s) => (
          <mesh key={s} position={[s * 0.045, 0.31, 0.12]} rotation={[0, 0, s * 0.5]} material={softMat('#ff8fb1', 0.6)} scale={[0.045, 0.03, 0.02]} geometry={ball} />
        ))}
      </group>
    </group>
  )
}

function CafeTable({ top }: { top: string }) {
  return (
    <group>
      <mesh position={[0, 0.72, 0]} material={softMat(top, 0.6)} castShadow>
        <cylinderGeometry args={[0.48, 0.48, 0.06, 32]} />
      </mesh>
      <mesh position={[0, 0.36, 0]} material={softMat('#fff6f0', 0.5)}>
        <cylinderGeometry args={[0.05, 0.05, 0.7, 12]} />
      </mesh>
      <mesh position={[0, 0.03, 0]} material={softMat('#fff6f0', 0.5)}>
        <cylinderGeometry args={[0.24, 0.27, 0.05, 24]} />
      </mesh>
      {/* 小花瓶 */}
      <mesh position={[0, 0.8, 0]} material={softMat('#ffffff', 0.3)}>
        <cylinderGeometry args={[0.04, 0.05, 0.1, 12]} />
      </mesh>
      <mesh geometry={ball} position={[0, 0.88, 0]} material={softMat('#ff9ec0', 0.6)} scale={0.04} />
    </group>
  )
}

function CafeChair({ color }: { color: string }) {
  const wood = softMat('#f3d7bd', 0.7)
  return (
    <group>
      <mesh position={[0, SEAT_Y - 0.03, 0]} material={softMat(color, 0.8)}>
        <cylinderGeometry args={[0.24, 0.24, 0.08, 24]} />
      </mesh>
      {/* 貓耳朵造型椅背 */}
      <RoundedBox args={[0.44, 0.36, 0.06]} radius={0.05} smoothness={2} material={softMat(color, 0.8)} position={[0, SEAT_Y + 0.28, -0.22]} />
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * 0.15, SEAT_Y + 0.5, -0.22]} rotation={[0, 0, -s * 0.3]} material={softMat(color, 0.8)}>
          <coneGeometry args={[0.07, 0.14, 12]} />
        </mesh>
      ))}
      {[
        [-1, -1],
        [1, -1],
        [-1, 1],
        [1, 1],
      ].map(([sx, sz], i) => (
        <mesh key={i} position={[sx * 0.15, (SEAT_Y - 0.06) / 2, sz * 0.15]} material={wood}>
          <cylinderGeometry args={[0.025, 0.025, SEAT_Y - 0.06, 8]} />
        </mesh>
      ))}
    </group>
  )
}

/** 吊燈（夜晚會更亮） */
function Pendant({ x, z, mat }: { x: number; z: number; mat: THREE.Material }) {
  return (
    <group position={[x, 0, z]}>
      <mesh position={[0, 2.65, 0]} material={softMat('#8a7680', 0.6)}>
        <cylinderGeometry args={[0.008, 0.008, 0.7, 6]} />
      </mesh>
      <mesh position={[0, 2.25, 0]} material={softMat('#ffd1e0', 0.6)}>
        <sphereGeometry args={[0.2, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2]} />
      </mesh>
      <mesh position={[0, 2.22, 0]} material={mat}>
        <sphereGeometry args={[0.08, 16, 12]} />
      </mesh>
    </group>
  )
}

/** 貓跳台，上面睡著一隻小貓 */
function CatTower() {
  const post = softMat('#e9d3bd', 0.9)
  const pad = softMat('#d9c6ff', 0.9)
  return (
    <group>
      {[0.5, 1.15].map((h) => (
        <mesh key={h} position={[0, h / 2, 0]} material={post}>
          <cylinderGeometry args={[0.08, 0.08, h, 12]} />
        </mesh>
      ))}
      <mesh position={[0, 0.04, 0]} material={pad}>
        <cylinderGeometry args={[0.5, 0.5, 0.08, 24]} />
      </mesh>
      <mesh position={[0.15, 0.55, 0.05]} material={pad}>
        <cylinderGeometry args={[0.32, 0.32, 0.07, 24]} />
      </mesh>
      <mesh position={[-0.1, 1.18, -0.05]} material={pad}>
        <cylinderGeometry args={[0.36, 0.36, 0.08, 24]} />
      </mesh>
      <group position={[-0.1, 1.22, -0.05]} rotation={[0, 0.8, 0]} scale={0.9}>
        <CatFigure />
      </group>
      {/* 逗貓棒的小球 */}
      <mesh position={[0.4, 0.4, 0.05]} material={softMat('#ff9ec0', 0.6)}>
        <sphereGeometry args={[0.06, 14, 10]} />
      </mesh>
    </group>
  )
}

/** 貓掌造形地毯 */
function PawRug() {
  const m = softMat('#ffd9e4', 1)
  return (
    <group position={[0, 0.006, 0]}>
      <mesh material={m} position={[0, 0, 0.12]} scale={[0.85, 1, 0.7]}>
        <cylinderGeometry args={[1, 1, 0.012, 40]} />
      </mesh>
      {[
        [-0.8, -0.55],
        [-0.3, -0.92],
        [0.3, -0.92],
        [0.8, -0.55],
      ].map(([x, z], i) => (
        <mesh key={i} material={m} position={[x, 0, z]} scale={[0.26, 1, 0.3]}>
          <cylinderGeometry args={[1, 1, 0.012, 24]} />
        </mesh>
      ))}
    </group>
  )
}

/* ---------------- 燈光 ---------------- */

function CafeLights({ bulb }: { bulb: THREE.MeshStandardMaterial }) {
  const sun = useRef<THREE.DirectionalLight>(null!)
  const hemi = useRef<THREE.HemisphereLight>(null!)
  const amb = useRef<THREE.AmbientLight>(null!)
  const lamp = useRef<THREE.PointLight>(null!)
  const scene = useThree((s) => s.scene)
  const bg = useMemo(() => new THREE.Color(), [])
  const tone = useMemo(() => new THREE.Color('#f6dccf'), [])
  useLayoutEffect(() => {
    scene.background = bg
    return () => {
      scene.background = null
    }
  }, [scene, bg])
  useFrame(() => {
    const { nums, colors } = sceneState
    sun.current.color.copy(colors.sun)
    sun.current.intensity = nums.sunIntensity * 0.7
    hemi.current.intensity = 0.6 + nums.hemiIntensity * 0.35
    amb.current.intensity = 0.38 + nums.ambient * 0.4
    lamp.current.intensity = 3 + nums.glow * 7
    bulb.emissiveIntensity = 0.8 + nums.glow * 1.8
    bg.copy(colors.skyBottom).lerp(tone, 0.4).multiplyScalar(0.95)
  })
  return (
    <>
      <ambientLight ref={amb} color="#fff1ea" />
      <hemisphereLight ref={hemi} color="#fff0f5" groundColor="#d9b38c" />
      <directionalLight
        ref={sun}
        position={[-7, 8, 3]}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-7}
        shadow-camera-right={7}
        shadow-camera-top={7}
        shadow-camera-bottom={-7}
        shadow-bias={-0.0005}
        shadow-normalBias={0.03}
      />
      <pointLight ref={lamp} position={[-0.5, 2.4, 0.8]} color="#ffd9a8" distance={14} decay={1.4} />
    </>
  )
}

/* ---------------- 喝咖啡時冒出的熱氣 ---------------- */

function Steam() {
  const timer = useRef(0)
  useFrame((_, dt) => {
    if (player.activity !== 'drink') return
    timer.current -= dt
    if (timer.current > 0) return
    timer.current = 0.45
    const f = player.facing
    const p = v(player.anchor.x + Math.sin(f) * 0.32 - Math.cos(f) * 0.15, player.anchor.z + Math.cos(f) * 0.32 + Math.sin(f) * 0.15, player.anchor.y + 1.05)
    emitParticles({ kind: 'ball', position: p, count: 1, colors: ['#ffffff', '#fff3f6'], speed: 0.08, upward: 0.5, drag: 0.8, life: 1.4, size: 0.06, spread: 0.03 })
  })
  return null
}

/* ---------------- 整個咖啡店場景 ---------------- */

export function CafeRoom() {
  const entry = useApp((s) => s.entry)
  const sky = useSkyMaterial()
  const menuTex = useMemo(menuTexture, [])
  const bulb = useMemo(() => new THREE.MeshStandardMaterial({ color: '#fff6d8', emissive: new THREE.Color('#ffd98a'), emissiveIntensity: 1, toneMapped: false }), [])

  useLayoutEffect(() => {
    if (entry === 'fromOutdoor') {
      teleport(SPOTS.doorway, -Math.PI / 2)
      doors.indoor.value = doors.indoor.target = 1
      walkTo([SPOTS.entry], () => {
        later(() => (doors.indoor.target = 0), 200)
      })
    } else {
      teleport(SPOTS.entry, -Math.PI / 2)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const onFloor = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation()
    if (!isTap(e)) return
    const p = e.point.clone()
    showMarker(v(p.x, p.z))
    go(v(p.x, p.z))
  }

  const wallColor = '#fff0e4'
  const wains = '#ffd6e0'

  return (
    <group>
      <CafeLights bulb={bulb} />
      <Steam />

      {/* 粉色與奶油色的格子地板 */}
      <mesh position={[0, -0.1, 0]} receiveShadow onClick={onFloor} onPointerOver={(e) => e.stopPropagation()} material={softMat('#fbe6dc', 0.9)}>
        <boxGeometry args={[halfW * 2, 0.2, halfD * 2]} />
      </mesh>
      {Array.from({ length: 8 * 6 }, (_, i) => {
        const cx = i % 8
        const cz = Math.floor(i / 8)
        if ((cx + cz) % 2) return null
        return (
          <mesh key={i} position={[-halfW + 0.5 + cx, 0.002, -halfD + 0.5 + cz]} material={softMat('#f6cfd9', 0.9)} receiveShadow>
            <boxGeometry args={[1, 0.004, 1]} />
          </mesh>
        )
      })}

      {/* 四面牆 */}
      <Wall position={[0, 0, -halfD]} rotationY={0} normal={[0, 0, 1]}>
        <WallPanel w={halfW * 2} wallColor={wallColor} wainsColor={wains} />
        {/* 菜單黑板 */}
        <mesh position={[COUNTER.x, 2.15, 0.04]}>
          <planeGeometry args={[2.2, 1.04]} />
          <meshStandardMaterial map={menuTex} roughness={0.8} />
        </mesh>
        <group position={[2.6, 1.8, 0.02]}>
          <Window w={1.2} h={1.0} sky={sky} curtain="#bfe6d8" />
        </group>
        <FairyLights from={[-3.8, 2.8, 0.1]} to={[3.8, 2.8, 0.1]} count={22} sag={0.25} />
      </Wall>
      <Wall position={[-halfW, 0, 0]} rotationY={Math.PI / 2} normal={[1, 0, 0]}>
        <WallPanel w={halfD * 2} wallColor={wallColor} wainsColor={wains} />
        {/* 左牆兩扇大玻璃窗 */}
        {[-1.3, 1.3].map((z) => (
          <group key={z} position={[z, 1.65, 0.02]}>
            <Window w={1.7} h={1.4} sky={sky} curtain="#bfe6d8" />
          </group>
        ))}
      </Wall>
      <Wall position={[halfW, 0, 0]} rotationY={-Math.PI / 2} normal={[-1, 0, 0]}>
        <WallPanel w={halfD * 2} wallColor={wallColor} wainsColor={wains} door={{ at: DOOR_Z, width: 1.0, height: 2.08 }} />
        <group position={[DOOR_Z, 0, 0]}>
          <RoomDoor sky={sky} onExit={exitCafe} color="#f4a3bf" />
        </group>
        <group position={[-1.2, 1.7, 0.02]}>
          <Window w={1.5} h={1.2} sky={sky} curtain="#bfe6d8" />
        </group>
      </Wall>
      <Wall position={[0, 0, halfD]} rotationY={Math.PI} normal={[0, 0, -1]}>
        <WallPanel w={halfW * 2} wallColor={wallColor} wainsColor={wains} />
        <group position={[0, 1.65, 0.02]}>
          <Window w={2.6} h={1.4} sky={sky} curtain="#bfe6d8" />
        </group>
      </Wall>

      <Shadowed>
        <Clickable position={[COUNTER.x, 0, COUNTER.z]} onSelect={orderDrink} amp={0.04}>
          <Counter />
        </Clickable>
        <Clickable position={[0, 0, 0]} onSelect={orderDrink} amp={0.08}>
          <Barista />
        </Clickable>
        {TABLES.map((t, ti) => (
          <group key={ti}>
            <Clickable position={[t.x, 0, t.z]} onSelect={() => sitDown(ti * 2)} amp={0.08}>
              <CafeTable top={t.top} />
            </Clickable>
            {[0, 1].map((k) => {
              const s = SEATS[ti * 2 + k]
              return (
                <Clickable key={k} position={[s.chair.x, 0, s.chair.z]} rotation={[0, s.facing, 0]} onSelect={() => sitDown(ti * 2 + k)} amp={0.15}>
                  <CafeChair color={['#ffb3c8', '#c9b6ff', '#a8dcc8'][(ti + k) % 3]} />
                </Clickable>
              )
            })}
            <Pendant x={t.x} z={t.z} mat={bulb} />
          </group>
        ))}
        <group position={[TABLES[2].x, 0, TABLES[2].z]}>
          <PawRug />
        </group>
        <group position={[3.3, 0, -2.4]}>
          <CatTower />
        </group>
        {/* 窗邊坐墊上的小貓 */}
        <group position={[-3.35, 0, 2.4]}>
          <mesh position={[0, 0.06, 0]} material={softMat('#ffd1e0', 1)}>
            <cylinderGeometry args={[0.4, 0.42, 0.12, 24]} />
          </mesh>
          <group position={[0, 0.12, 0]} rotation={[0, 0.9, 0]}>
            <CatFigure />
          </group>
        </group>
        <group position={[3.4, 0, 2.5]}>
          <Plant />
        </group>
        <group position={[2.2, 0, -2.6]}>
          <Plant />
        </group>
      </Shadowed>

      <Character scale={1} speed={2.4} heightAt={flat} />
      <WalkMarker heightAt={flat} />
    </group>
  )
}
