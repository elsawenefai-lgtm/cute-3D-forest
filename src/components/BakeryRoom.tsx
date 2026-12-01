import { useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber'
import { RoundedBox } from '@react-three/drei'
import * as THREE from 'three'
import { appStore, goToScene, showToast, useApp, type BreadId } from '../lib/store'
import { sceneState } from '../lib/state'
import { softMat } from '../lib/terrain'
import { doors, later, planPath, player, showMarker, teleport, walkTo, type Circle } from '../lib/player'
import { isTap } from '../lib/interaction'
import { BREADS, bakeryFx, breadById } from '../lib/bakeryLayout'
import { canvasTexture, roundRect } from '../lib/textTexture'
import { Character, WalkMarker } from './Character'
import { Clickable } from './Clickable'
import { Shadowed } from './Island'
import { emitParticles } from './Particles'
import { BearFigure } from './Animals'
import { FairyLights, Plant, ROOM } from './Furniture'
import { RoomDoor, Wall, WallPanel, Window, useSkyMaterial } from './Room'
import { BreadModel, Bun } from './Breads'

const { halfW, halfD } = ROOM
const flat = () => 0
const v = (x: number, z: number, y = 0) => new THREE.Vector3(x, y, z)

/* ---------------- 店內配置 ---------------- */

/** 麵包櫃（靠後牆） */
const CASE = { x: -0.9, z: -2.05, w: 3.6, d: 0.85, h: 1.36 }
/** 結帳櫃台 */
const REGISTER = { x: 2.15, z: -2.1, w: 1.1, d: 0.75, h: 0.95 }
const DOOR_Z = 1.5

const SPOTS = {
  case: v(CASE.x, -1.15),
  register: v(REGISTER.x, -1.25),
  door: v(3.1, DOOR_Z),
  doorway: v(3.9, DOOR_Z),
  entry: v(2.7, DOOR_Z),
}

const OBSTACLES: Circle[] = [
  ...[-2.3, -1.4, -0.4, 0.5].map((x) => ({ x, z: CASE.z, r: 0.6 })),
  { x: REGISTER.x, z: REGISTER.z, r: 0.65 },
  { x: -3.3, z: 0.6, r: 0.75 },
  { x: -1.6, z: 1.6, r: 0.6 },
  { x: 3.4, z: 2.5, r: 0.4 },
  { x: -3.4, z: 2.4, r: 0.4 },
]
const clampRoom = ([x, z]: [number, number]): [number, number] => [
  THREE.MathUtils.clamp(x, -halfW + 0.4, halfW - 0.4),
  THREE.MathUtils.clamp(z, -halfD + 0.4, halfD - 0.35),
]
const go = (to: THREE.Vector3, then?: () => void, facing: number | null = null) => walkTo(planPath(player.pos, to, OBSTACLES, clampRoom), then, facing)

/* ---------------- 互動 ---------------- */

function openShop() {
  go(
    SPOTS.case,
    () => {
      appStore.set({ panel: 'bakeryShop' })
      showToast('🐻 今天的麵包都剛出爐喔！')
    },
    Math.PI,
  )
}

/** 在麵包櫃選好麵包後結帳：走到收銀台，店長熊幫忙裝袋 */
export function checkout(cart: Partial<Record<BreadId, number>>) {
  const items = Object.entries(cart).filter(([, n]) => (n ?? 0) > 0) as [BreadId, number][]
  if (!items.length) return
  const count = items.reduce((a, [, n]) => a + n, 0)
  const total = items.reduce((a, [id, n]) => a + breadById(id).price * n, 0)
  appStore.set({ panel: 'none' })
  showToast('🐻 好的～這邊結帳！')
  go(
    SPOTS.register,
    () => {
      bakeryFx.sold = performance.now()
      player.cheer = 0
      appStore.set({ bag: count })
      emitParticles({ kind: 'heart', position: v(REGISTER.x, REGISTER.z + 0.3, 1.6), count: 7, colors: ['#ff8fb1', '#ffd27a', '#ffb3cb'], speed: 0.6, upward: 1.5, life: 1.6, size: 0.2, spread: 0.3 })
      showToast(`🧾 結帳完成！${count} 個麵包，共 $${total}。謝謝光臨～`, 3400)
    },
    Math.PI,
  )
}

export function exitBakery() {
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
  return canvasTexture(360, 230, (ctx, font) => {
    ctx.fillStyle = '#6b4a3a'
    roundRect(ctx, 0, 0, 360, 230, 18)
    ctx.fill()
    ctx.strokeStyle = '#e8b878'
    ctx.lineWidth = 6
    roundRect(ctx, 4, 4, 352, 222, 15)
    ctx.stroke()
    ctx.fillStyle = '#ffe08a'
    ctx.font = `900 26px ${font}`
    ctx.textAlign = 'center'
    ctx.fillText('🥐 BREAD MENU 🍞', 180, 38)
    ctx.font = `700 16px ${font}`
    BREADS.forEach((b, i) => {
      const y = 70 + i * 23
      ctx.textAlign = 'left'
      ctx.fillStyle = '#fff6ea'
      ctx.fillText(`${b.emoji} ${b.name}`, 30, y)
      ctx.textAlign = 'right'
      ctx.fillStyle = '#ffd27a'
      ctx.fillText(`$${b.price}`, 330, y)
    })
  })
}

function tagTexture(text: string, price: number) {
  return canvasTexture(120, 54, (ctx, font) => {
    ctx.fillStyle = '#fffaf0'
    roundRect(ctx, 0, 0, 120, 54, 10)
    ctx.fill()
    ctx.fillStyle = '#9a5a32'
    ctx.font = `800 15px ${font}`
    ctx.textAlign = 'center'
    ctx.fillText(text, 60, 22)
    ctx.fillStyle = '#e46f98'
    ctx.font = `900 17px ${font}`
    ctx.fillText(`$${price}`, 60, 44)
  })
}

/* ---------------- 家具 ---------------- */

const ball = new THREE.SphereGeometry(1, 24, 16)
const glassMat = new THREE.MeshStandardMaterial({ color: '#e8f7ff', transparent: true, opacity: 0.22, roughness: 0.05, metalness: 0.1, depthWrite: false })

/** 麵包櫃：木頭櫃子 + 透明玻璃，兩層擺滿七種麵包 */
function BreadCase() {
  const wood = softMat('#d9a06a', 0.75)
  const cream = softMat('#fff3dc', 0.7)
  const tags = useMemo(() => BREADS.map((b) => tagTexture(b.name.length > 5 ? b.name.slice(0, 5) : b.name, b.price)), [])
  const baseH = 0.5
  const shelfY = [baseH + 0.02, baseH + 0.44]
  const rows: BreadId[][] = [
    ['melon', 'hazelnut', 'crumble', 'matcha'],
    ['peanut', 'donut', 'catToast'],
  ]
  let k = 0
  return (
    <group>
      <RoundedBox args={[CASE.w, baseH, CASE.d]} radius={0.05} smoothness={3} material={wood} position={[0, baseH / 2, 0]} />
      {/* 正面木頭飾板 */}
      {[-1.2, 0, 1.2].map((x) => (
        <RoundedBox key={x} args={[1.0, 0.3, 0.02]} radius={0.01} smoothness={2} material={softMat('#e8b67f', 0.7)} position={[x, 0.25, CASE.d / 2 + 0.005]} />
      ))}
      {/* 層板 */}
      {shelfY.map((y) => (
        <mesh key={y} material={cream} position={[0, y, 0]}>
          <boxGeometry args={[CASE.w - 0.06, 0.03, CASE.d - 0.06]} />
        </mesh>
      ))}
      {/* 麵包 */}
      {rows.map((row, ri) =>
        row.map((id, i) => {
          const n = row.length
          const x = (i - (n - 1) / 2) * (CASE.w / n)
          const tagIndex = BREADS.findIndex((b) => b.id === id)
          k++
          return (
            <group key={id} position={[x, shelfY[ri] + 0.015, 0]}>
              {/* 小托盤 */}
              <mesh material={softMat('#fff8ec', 0.5)} position={[0, 0.01, 0.02]}>
                <cylinderGeometry args={[0.38, 0.36, 0.02, 24]} />
              </mesh>
              {[-0.17, 0.17].map((dx, j) => (
                <group key={dx} position={[dx, 0.02, (j ? 0.06 : -0.04) + 0.02]} rotation={[0, (k + j) * 0.7, 0]} scale={1.55}>
                  <BreadModel id={id} />
                </group>
              ))}
              <mesh position={[0, 0.06, CASE.d / 2 - 0.12]} rotation={[-0.35, 0, 0]}>
                <planeGeometry args={[0.3, 0.135]} />
                <meshStandardMaterial map={tags[tagIndex]} transparent roughness={0.6} />
              </mesh>
            </group>
          )
        }),
      )}
      {/* 玻璃罩 */}
      <mesh material={glassMat} position={[0, baseH + 0.43, CASE.d / 2 - 0.01]} renderOrder={2}>
        <boxGeometry args={[CASE.w - 0.02, 0.86, 0.02]} />
      </mesh>
      <mesh material={glassMat} position={[0, CASE.h, 0]} renderOrder={2}>
        <boxGeometry args={[CASE.w - 0.02, 0.02, CASE.d - 0.02]} />
      </mesh>
      {[-1, 1].map((s) => (
        <mesh key={s} material={glassMat} position={[s * (CASE.w / 2 - 0.01), baseH + 0.43, 0]} renderOrder={2}>
          <boxGeometry args={[0.02, 0.86, CASE.d - 0.02]} />
        </mesh>
      ))}
      {/* 木頭邊框 */}
      {[-1, 1].map((s) => (
        <mesh key={s} material={wood} position={[s * (CASE.w / 2 - 0.02), baseH + 0.43, CASE.d / 2 - 0.02]}>
          <boxGeometry args={[0.05, 0.88, 0.05]} />
        </mesh>
      ))}
      <mesh material={wood} position={[0, CASE.h, CASE.d / 2 - 0.02]}>
        <boxGeometry args={[CASE.w, 0.05, 0.05]} />
      </mesh>
    </group>
  )
}

/** 結帳櫃台：收銀機、牛皮紙袋 */
function Register() {
  const wood = softMat('#d9a06a', 0.75)
  return (
    <group>
      <RoundedBox args={[REGISTER.w, REGISTER.h - 0.06, REGISTER.d]} radius={0.05} smoothness={3} material={softMat('#fbe6a6', 0.8)} position={[0, (REGISTER.h - 0.06) / 2, 0]} />
      <RoundedBox args={[REGISTER.w + 0.1, 0.06, REGISTER.d + 0.1]} radius={0.03} smoothness={2} material={wood} position={[0, REGISTER.h - 0.03, 0]} />
      {/* 正面的小麵包圖案 */}
      <group position={[0, 0.45, REGISTER.d / 2 + 0.01]} rotation={[Math.PI / 2, 0, 0]} scale={1.4}>
        <Bun />
      </group>
      <group position={[0.18, REGISTER.h, 0.02]}>
        <RoundedBox args={[0.36, 0.16, 0.28]} radius={0.04} smoothness={2} material={softMat('#ffd1e0', 0.5)} position={[0, 0.08, 0]} />
        <RoundedBox args={[0.28, 0.16, 0.04]} radius={0.02} smoothness={2} material={softMat('#9fd8f5', 0.3)} position={[0, 0.22, -0.07]} rotation={[-0.3, 0, 0]} />
        {[-0.08, 0, 0.08].map((x) => (
          <mesh key={x} geometry={ball} material={softMat('#fff6f0', 0.5)} position={[x, 0.165, 0.08]} scale={[0.025, 0.012, 0.025]} />
        ))}
      </group>
      {/* 一疊紙袋 */}
      {[0, 1, 2].map((i) => (
        <mesh key={i} material={softMat(i % 2 ? '#e8c49a' : '#dcb486', 0.9)} position={[-0.3, REGISTER.h + 0.015 + i * 0.03, 0.05]} rotation={[0, i * 0.15, 0]}>
          <boxGeometry args={[0.3, 0.025, 0.22]} />
        </mesh>
      ))}
      <PaperBag position={[-0.3, REGISTER.h + 0.09, -0.18]} />
    </group>
  )
}

function PaperBag({ position }: { position: [number, number, number] }) {
  return (
    <group position={position}>
      <mesh material={softMat('#e2b98a', 0.9)} position={[0, 0.13, 0]}>
        <boxGeometry args={[0.2, 0.26, 0.13]} />
      </mesh>
      <mesh material={softMat('#cfa271', 0.9)} position={[0, 0.27, 0]}>
        <boxGeometry args={[0.2, 0.03, 0.13]} />
      </mesh>
      <group position={[0.03, 0.26, 0]} rotation={[0, 0, -0.6]} scale={0.7}>
        <Bun />
      </group>
    </group>
  )
}

/** 店長熊：戴著廚師帽站在收銀台後面，結帳時跳一下 */
function Baker() {
  const ref = useRef<THREE.Group>(null!)
  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    const since = (performance.now() - bakeryFx.sold) / 1000
    const hop = since < 0.8 ? Math.sin((since / 0.8) * Math.PI) * 0.35 : 0
    ref.current.position.y = 0.3 + hop + Math.sin(t * 2) * 0.015
    ref.current.rotation.y = Math.sin(t * 0.6) * 0.25
  })
  const white = softMat('#ffffff', 0.7)
  return (
    <group position={[REGISTER.x, 0, REGISTER.z - 0.68]}>
      <mesh position={[0, 0.15, 0]} material={softMat('#e3cdb9', 0.8)}>
        <cylinderGeometry args={[0.42, 0.44, 0.3, 24]} />
      </mesh>
      <group ref={ref} scale={1.75}>
        <BearFigure />
        {/* 廚師帽 */}
        <group position={[0, 0.72, 0.02]}>
          <mesh material={white} position={[0, 0.03, 0]}>
            <cylinderGeometry args={[0.13, 0.14, 0.08, 20]} />
          </mesh>
          {[
            [0, 0.12, 0, 0.12],
            [-0.08, 0.1, 0, 0.09],
            [0.08, 0.1, 0, 0.09],
            [0, 0.1, 0.07, 0.09],
          ].map(([x, y, z, s], i) => (
            <mesh key={i} geometry={ball} material={white} position={[x, y, z]} scale={s} />
          ))}
        </group>
        {/* 圍裙 */}
        <mesh geometry={ball} material={softMat('#ffe7a8', 0.8)} position={[0, 0.2, 0.15]} scale={[0.15, 0.14, 0.06]} />
      </group>
    </group>
  )
}

/** 磚造烤爐，爐口透出火光 */
function Oven({ fire }: { fire: THREE.MeshStandardMaterial }) {
  const brick = softMat('#e39b7b', 0.9)
  return (
    <group>
      <RoundedBox args={[1.2, 0.5, 1.3]} radius={0.06} smoothness={2} material={softMat('#d9c2a8', 0.9)} position={[0, 0.25, 0]} />
      <mesh material={brick} position={[0, 0.5, 0]}>
        <sphereGeometry args={[0.62, 28, 16, 0, Math.PI * 2, 0, Math.PI / 2]} />
      </mesh>
      {Array.from({ length: 10 }, (_, i) => {
        const a = (i / 10) * Math.PI * 2
        return <mesh key={i} geometry={ball} material={softMat('#cf8463', 0.9)} position={[Math.cos(a) * 0.5, 0.72 + (i % 2) * 0.08, Math.sin(a) * 0.5]} scale={[0.1, 0.04, 0.06]} rotation={[0, -a, 0]} />
      })}
      {/* 爐口（朝房間） */}
      <mesh material={fire} position={[0.59, 0.66, 0]} rotation={[0, Math.PI / 2, 0]}>
        <circleGeometry args={[0.2, 24, 0, Math.PI]} />
      </mesh>
      <mesh material={softMat('#6b4a3a', 0.9)} position={[0.58, 0.66, 0]} rotation={[0, Math.PI / 2, 0]}>
        <ringGeometry args={[0.2, 0.26, 24, 1, 0, Math.PI]} />
      </mesh>
      {/* 煙囪 */}
      <mesh material={brick} position={[-0.1, 1.45, 0]}>
        <cylinderGeometry args={[0.13, 0.15, 1.2, 16]} />
      </mesh>
      {/* 麵包鏟 */}
      <group position={[0.75, 0.6, 0.55]} rotation={[0, 0, 0.25]}>
        <mesh material={softMat('#d9a06a', 0.8)}>
          <cylinderGeometry args={[0.02, 0.02, 1.1, 8]} />
        </mesh>
        <mesh material={softMat('#e8b67f', 0.8)} position={[0, -0.6, 0]}>
          <boxGeometry args={[0.22, 0.2, 0.02]} />
        </mesh>
      </group>
    </group>
  )
}

/** 後牆上的麵包籃層架 */
function WallShelf() {
  return (
    <group>
      {[0, 1].map((r) => (
        <group key={r} position={[0, r * 0.45, 0]}>
          <mesh material={softMat('#d9a06a', 0.8)} position={[0, 0, 0.13]}>
            <boxGeometry args={[1.5, 0.04, 0.28]} />
          </mesh>
          {[-0.45, 0.05, 0.5].map((x, i) => (
            <group key={x} position={[x, 0.02, 0.15]}>
              <mesh material={softMat('#e0b27a', 0.9)} position={[0, 0.06, 0]}>
                <cylinderGeometry args={[0.18, 0.13, 0.12, 18, 1, true]} />
              </mesh>
              {[-0.06, 0.06].map((dx) => (
                <group key={dx} position={[dx, 0.08, 0]} rotation={[0, (i + r) * 0.8 + dx, 0.3]} scale={0.8}>
                  <Bun color={['#e8a95a', '#d98f45', '#f0bd6e'][(i + r) % 3]} />
                </group>
              ))}
            </group>
          ))}
        </group>
      ))}
    </group>
  )
}

/** 窗邊的小圓桌（裝飾） */
function CafeCorner() {
  return (
    <group>
      <mesh position={[0, 0.7, 0]} material={softMat('#fff3dc', 0.6)}>
        <cylinderGeometry args={[0.45, 0.45, 0.05, 28]} />
      </mesh>
      <mesh position={[0, 0.35, 0]} material={softMat('#d9a06a', 0.7)}>
        <cylinderGeometry args={[0.05, 0.05, 0.7, 12]} />
      </mesh>
      <mesh position={[0, 0.03, 0]} material={softMat('#d9a06a', 0.7)}>
        <cylinderGeometry args={[0.22, 0.25, 0.05, 20]} />
      </mesh>
      <mesh position={[0, 0.74, 0]} material={softMat('#ffffff', 0.4)}>
        <cylinderGeometry args={[0.2, 0.17, 0.02, 24]} />
      </mesh>
      <group position={[-0.06, 0.75, 0]} scale={1.1}>
        <BreadModel id="donut" />
      </group>
      <group position={[0.1, 0.75, 0.05]} scale={1.1}>
        <BreadModel id="melon" />
      </group>
      {[-1, 1].map((s) => (
        <group key={s} position={[s * 0.7, 0, 0]}>
          <mesh position={[0, 0.45, 0]} material={softMat('#f5bf3c', 0.8)}>
            <cylinderGeometry args={[0.2, 0.2, 0.08, 20]} />
          </mesh>
          <mesh position={[0, 0.22, 0]} material={softMat('#d9a06a', 0.7)}>
            <cylinderGeometry args={[0.035, 0.05, 0.44, 10]} />
          </mesh>
        </group>
      ))}
    </group>
  )
}

/* ---------------- 燈光 ---------------- */

function BakeryLights({ bulb, fire }: { bulb: THREE.MeshStandardMaterial; fire: THREE.MeshStandardMaterial }) {
  const sun = useRef<THREE.DirectionalLight>(null!)
  const hemi = useRef<THREE.HemisphereLight>(null!)
  const amb = useRef<THREE.AmbientLight>(null!)
  const lamp = useRef<THREE.PointLight>(null!)
  const ovenLight = useRef<THREE.PointLight>(null!)
  const scene = useThree((s) => s.scene)
  const bg = useMemo(() => new THREE.Color(), [])
  const tone = useMemo(() => new THREE.Color('#f6e2c0'), [])
  useLayoutEffect(() => {
    scene.background = bg
    return () => {
      scene.background = null
    }
  }, [scene, bg])
  useFrame(({ clock }) => {
    const { nums, colors } = sceneState
    sun.current.color.copy(colors.sun)
    sun.current.intensity = nums.sunIntensity * 0.7
    hemi.current.intensity = 0.6 + nums.hemiIntensity * 0.35
    amb.current.intensity = 0.4 + nums.ambient * 0.4
    lamp.current.intensity = 3 + nums.glow * 7
    bulb.emissiveIntensity = 0.8 + nums.glow * 1.8
    const flicker = 1 + Math.sin(clock.elapsedTime * 9) * 0.06 + Math.sin(clock.elapsedTime * 23) * 0.04
    fire.emissiveIntensity = 1.6 * flicker
    ovenLight.current.intensity = (1.5 + nums.glow * 2) * flicker
    bg.copy(colors.skyBottom).lerp(tone, 0.45).multiplyScalar(0.95)
  })
  return (
    <>
      <ambientLight ref={amb} color="#fff3e4" />
      <hemisphereLight ref={hemi} color="#fff6e8" groundColor="#d9b38c" />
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
      <pointLight ref={lamp} position={[-0.5, 2.4, 0.4]} color="#ffd9a8" distance={14} decay={1.4} />
      <pointLight ref={ovenLight} position={[-2.4, 0.8, 0.6]} color="#ff9a52" distance={4} decay={1.8} />
    </>
  )
}

function Pendant({ x, z, mat }: { x: number; z: number; mat: THREE.Material }) {
  return (
    <group position={[x, 0, z]}>
      <mesh position={[0, 2.65, 0]} material={softMat('#8a7680', 0.6)}>
        <cylinderGeometry args={[0.008, 0.008, 0.7, 6]} />
      </mesh>
      <mesh position={[0, 2.25, 0]} material={softMat('#f5bf3c', 0.6)}>
        <sphereGeometry args={[0.2, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2]} />
      </mesh>
      <mesh position={[0, 2.22, 0]} material={mat}>
        <sphereGeometry args={[0.08, 16, 12]} />
      </mesh>
    </group>
  )
}

/* ---------------- 整個麵包店場景 ---------------- */

export function BakeryRoom() {
  const entry = useApp((s) => s.entry)
  const sky = useSkyMaterial()
  const menuTex = useMemo(menuTexture, [])
  const bulb = useMemo(() => new THREE.MeshStandardMaterial({ color: '#fff6d8', emissive: new THREE.Color('#ffd98a'), emissiveIntensity: 1, toneMapped: false }), [])
  const fire = useMemo(() => new THREE.MeshStandardMaterial({ color: '#ffb35c', emissive: new THREE.Color('#ff8a3d'), emissiveIntensity: 1.6, toneMapped: false }), [])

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

  const wallColor = '#fff6e2'
  const wains = '#f8d9a6'

  return (
    <group>
      <BakeryLights bulb={bulb} fire={fire} />

      {/* 奶油色與蜂蜜色的格子地板 */}
      <mesh position={[0, -0.1, 0]} receiveShadow onClick={onFloor} onPointerOver={(e) => e.stopPropagation()} material={softMat('#f8ead0', 0.9)}>
        <boxGeometry args={[halfW * 2, 0.2, halfD * 2]} />
      </mesh>
      {Array.from({ length: 8 * 6 }, (_, i) => {
        const cx = i % 8
        const cz = Math.floor(i / 8)
        if ((cx + cz) % 2) return null
        return (
          <mesh key={i} position={[-halfW + 0.5 + cx, 0.002, -halfD + 0.5 + cz]} material={softMat('#f1d3a0', 0.9)} receiveShadow>
            <boxGeometry args={[1, 0.004, 1]} />
          </mesh>
        )
      })}

      {/* 四面牆 */}
      <Wall position={[0, 0, -halfD]} rotationY={0} normal={[0, 0, 1]}>
        <WallPanel w={halfW * 2} wallColor={wallColor} wainsColor={wains} />
        <mesh position={[CASE.x - 0.9, 2.1, 0.04]}>
          <planeGeometry args={[1.9, 1.2]} />
          <meshStandardMaterial map={menuTex} roughness={0.8} />
        </mesh>
        <group position={[CASE.x + 1.2, 1.55, 0]}>
          <WallShelf />
        </group>
        <FairyLights from={[-3.8, 2.85, 0.1]} to={[3.8, 2.85, 0.1]} count={22} sag={0.2} />
      </Wall>
      <Wall position={[-halfW, 0, 0]} rotationY={Math.PI / 2} normal={[1, 0, 0]}>
        <WallPanel w={halfD * 2} wallColor={wallColor} wainsColor={wains} />
        <group position={[1.7, 1.65, 0.02]}>
          <Window w={1.4} h={1.2} sky={sky} curtain="#f5bf3c" />
        </group>
      </Wall>
      <Wall position={[halfW, 0, 0]} rotationY={-Math.PI / 2} normal={[-1, 0, 0]}>
        <WallPanel w={halfD * 2} wallColor={wallColor} wainsColor={wains} door={{ at: DOOR_Z, width: 1.0, height: 2.08 }} />
        <group position={[DOOR_Z, 0, 0]}>
          <RoomDoor sky={sky} onExit={exitBakery} color="#d9a06a" />
        </group>
        <group position={[-1.1, 1.7, 0.02]}>
          <Window w={1.3} h={1.1} sky={sky} curtain="#f5bf3c" />
        </group>
      </Wall>
      <Wall position={[0, 0, halfD]} rotationY={Math.PI} normal={[0, 0, -1]}>
        <WallPanel w={halfW * 2} wallColor={wallColor} wainsColor={wains} />
        <group position={[0, 1.65, 0.02]}>
          <Window w={2.6} h={1.4} sky={sky} curtain="#f5bf3c" />
        </group>
      </Wall>

      <Shadowed>
        <Clickable position={[CASE.x, 0, CASE.z]} onSelect={openShop} amp={0.04}>
          <BreadCase />
        </Clickable>
        <Clickable position={[REGISTER.x, 0, REGISTER.z]} onSelect={openShop} amp={0.05}>
          <Register />
        </Clickable>
        <Clickable position={[0, 0, 0]} onSelect={openShop} amp={0.08}>
          <Baker />
        </Clickable>
        <group position={[-3.3, 0, 0.6]}>
          <Oven fire={fire} />
        </group>
        {/* 麵粉袋 */}
        {[
          [-3.45, -1.0, 0],
          [-3.1, -1.25, 0.6],
          [-3.4, -1.45, 1.2],
        ].map(([x, z, r], i) => (
          <group key={i} position={[x, 0, z]} rotation={[0, r, 0]}>
            <mesh geometry={ball} material={softMat('#f6efe2', 0.95)} position={[0, 0.22, 0]} scale={[0.22, 0.24, 0.16]} />
            <mesh material={softMat('#e3d3b8', 0.95)} position={[0, 0.45, 0]}>
              <cylinderGeometry args={[0.06, 0.1, 0.08, 12]} />
            </mesh>
          </group>
        ))}
        <group position={[-1.6, 0, 1.6]}>
          <CafeCorner />
        </group>
        <Pendant x={CASE.x - 0.9} z={0.1} mat={bulb} />
        <Pendant x={CASE.x + 0.9} z={0.1} mat={bulb} />
        <Pendant x={-1.6} z={1.6} mat={bulb} />
        <group position={[3.4, 0, 2.5]}>
          <Plant />
        </group>
        <group position={[-3.4, 0, 2.4]}>
          <Plant />
        </group>
      </Shadowed>

      <Character scale={1} speed={2.4} heightAt={flat} />
      <WalkMarker heightAt={flat} />
    </group>
  )
}
