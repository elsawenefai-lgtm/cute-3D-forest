import { useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber'
import { RoundedBox } from '@react-three/drei'
import * as THREE from 'three'
import { appStore, goToScene, showToast, useApp } from '../lib/store'
import { sceneState } from '../lib/state'
import { softMat } from '../lib/terrain'
import { doors, later, planPath, player, setActivity, showMarker, sitAt, teleport, walkTo, type Circle } from '../lib/player'
import { isTap } from '../lib/interaction'
import { Character, WalkMarker } from './Character'
import { Clickable } from './Clickable'
import { Shadowed } from './Island'
import { emitParticles } from './Particles'
import { SheepFigure } from './Animals'
import { Plant, ROOM } from './Furniture'
import { RoomDoor, Wall, WallPanel } from './Room'

const { halfW, halfD } = ROOM
const flat = () => 0
const v = (x: number, z: number, y = 0) => new THREE.Vector3(x, y, z)

/* ---------------- 教堂內配置：門在正面（+z），祭壇在後面（-z） ---------------- */

const SEAT_Y = 0.46
const ROWS = [-0.2, 1.05, 2.25]
const PEW_X = [-1.85, 1.85]
const PEW_W = 2.1

/** 每一排長椅坐兩個位置，面向祭壇 */
const SEATS = ROWS.flatMap((z, ri) =>
  PEW_X.flatMap((px) =>
    [-0.45, 0.45].map((o) => ({
      row: ri,
      x: px + o,
      z,
      stand: v(px + o, z - 0.6),
      anchor: v(px + o, z + 0.02, SEAT_Y + 0.03 - 0.47),
    })),
  ),
)

const SPOTS = {
  doorway: v(0, halfD + 0.9),
  entry: v(0, halfD - 0.7),
  door: v(0, halfD - 0.45),
}

const OBSTACLES: Circle[] = [
  ...ROWS.flatMap((z) => PEW_X.flatMap((x) => [-0.7, 0, 0.7].map((o) => ({ x: x + o, z: z + 0.12, r: 0.38 })))),
  { x: 0, z: -2.25, r: 1.0 },
  { x: -2.9, z: -2.2, r: 0.6 },
  { x: 3.3, z: -2.4, r: 0.5 },
  { x: -3.4, z: 2.4, r: 0.4 },
  { x: 3.4, z: 2.4, r: 0.4 },
]
const clampRoom = ([x, z]: [number, number]): [number, number] => [
  THREE.MathUtils.clamp(x, -halfW + 0.4, halfW - 0.4),
  THREE.MathUtils.clamp(z, -halfD + 0.4, halfD - 0.35),
]
const go = (to: THREE.Vector3, then?: () => void, facing: number | null = null) => walkTo(planPath(player.pos, to, OBSTACLES, clampRoom), then, facing)

/* ---------------- 禮拜 ---------------- */

/** 禮拜的流程（坐下後依序出現） */
const SERVICE: { at: number; text: string; fx?: 'bell' | 'song' | 'bless' }[] = [
  { at: 0.6, text: '🔔 噹～噹～ 禮拜開始囉！', fx: 'bell' },
  { at: 3.6, text: '🎵 大家一起唱詩歌～', fx: 'song' },
  { at: 7.6, text: '🐑 牧師羊：要彼此相愛，像愛自己一樣。' },
  { at: 11.8, text: '🙏 安靜地禱告一下…' },
  { at: 15.6, text: '✨ 願你今天平安喜樂～', fx: 'bless' },
]
export const churchFx = { service: -1e9, song: -1e9 }

function sitInPew(i: number) {
  const seat = SEATS[i]
  go(seat.stand, () => {
    sitAt(seat.anchor, Math.PI, 'sit', 'pray')
    churchFx.service = performance.now()
    const tok = player.token
    SERVICE.forEach((step) => {
      later(() => {
        if (player.token !== tok || player.activity !== 'pray') return
        showToast(step.text, 3600)
        if (step.fx === 'song') churchFx.song = performance.now()
        if (step.fx === 'bless') {
          emitParticles({ kind: 'heart', position: v(seat.anchor.x, seat.anchor.z, 1.5), count: 8, colors: ['#ff8fb1', '#ffd27a', '#ffffff'], speed: 0.6, upward: 1.4, life: 1.8, size: 0.2, spread: 0.3 })
          emitParticles({ kind: 'star', position: v(0, -2.2, 2.2), count: 14, colors: ['#ffe066', '#fff4b8', '#c9b6ff'], speed: 1.4, upward: 1.0, drag: 0.8, life: 2.2, size: 0.18, spread: 0.8 })
          later(() => {
            if (player.activity === 'pray') setActivity('idle')
          }, 2600)
        }
      }, step.at * 1000)
    })
  })
}

function goAltar() {
  go(v(0, -1.0), () => showToast('🐑 牧師羊：歡迎你！找個位子坐下來一起參加禮拜吧'), Math.PI)
}

export function exitChurch() {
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
    0,
  )
}

/* ---------------- 家具 ---------------- */

const ball = new THREE.SphereGeometry(1, 20, 14)

function Pew() {
  const wood = softMat('#d9a06a', 0.75)
  const dark = softMat('#b97d4b', 0.8)
  const cushion = softMat('#ffc9d8', 0.9)
  return (
    <group>
      <RoundedBox args={[PEW_W, 0.07, 0.48]} radius={0.03} smoothness={2} material={wood} position={[0, SEAT_Y - 0.04, 0]} />
      <RoundedBox args={[PEW_W - 0.12, 0.05, 0.4]} radius={0.025} smoothness={2} material={cushion} position={[0, SEAT_Y + 0.01, -0.01]} />
      {/* 椅背（在後面，靠門那一側） */}
      <RoundedBox args={[PEW_W, 0.5, 0.06]} radius={0.03} smoothness={2} material={wood} position={[0, SEAT_Y + 0.3, 0.24]} />
      <RoundedBox args={[PEW_W + 0.04, 0.05, 0.1]} radius={0.02} smoothness={2} material={dark} position={[0, SEAT_Y + 0.56, 0.24]} />
      {[-1, 1].map((s) => (
        <RoundedBox key={s} args={[0.07, SEAT_Y + 0.5, 0.56]} radius={0.03} smoothness={2} material={dark} position={[s * (PEW_W / 2 - 0.02), (SEAT_Y + 0.5) / 2, 0.02]} />
      ))}
      {/* 椅背後面放詩歌本的小架子 */}
      <mesh material={dark} position={[0, SEAT_Y + 0.2, 0.33]}>
        <boxGeometry args={[PEW_W - 0.2, 0.04, 0.12]} />
      </mesh>
      {[-0.5, 0.4].map((x, i) => (
        <mesh key={x} material={softMat(i ? '#9fc4ef' : '#ff9ec0', 0.8)} position={[x, SEAT_Y + 0.27, 0.33]}>
          <boxGeometry args={[0.18, 0.12, 0.05]} />
        </mesh>
      ))}
    </group>
  )
}

function Altar({ candle }: { candle: THREE.MeshStandardMaterial }) {
  const white = softMat('#fffaf4', 0.6)
  return (
    <group>
      {/* 高起來的講台 */}
      <RoundedBox args={[3.4, 0.16, 1.5]} radius={0.05} smoothness={2} material={softMat('#efe0d6', 0.85)} position={[0, 0.08, 0]} />
      <RoundedBox args={[3.0, 0.02, 1.2]} radius={0.01} smoothness={2} material={softMat('#ff9fbe', 0.9)} position={[0, 0.17, 0]} />
      {/* 祭壇桌 + 白桌巾 */}
      <RoundedBox args={[1.5, 0.8, 0.55]} radius={0.04} smoothness={2} material={softMat('#e0b07a', 0.75)} position={[0, 0.56, -0.25]} />
      <RoundedBox args={[1.6, 0.04, 0.62]} radius={0.02} smoothness={2} material={white} position={[0, 0.97, -0.25]} />
      <mesh material={softMat('#ffd76a', 0.5)} position={[0, 0.7, 0.03]}>
        <boxGeometry args={[0.6, 0.5, 0.02]} />
      </mesh>
      {/* 蠟燭 */}
      {[-0.55, -0.35, 0.35, 0.55].map((x) => (
        <group key={x} position={[x, 0.99, -0.25]}>
          <mesh material={softMat('#d9b25a', 0.4)}>
            <cylinderGeometry args={[0.05, 0.06, 0.04, 12]} />
          </mesh>
          <mesh material={softMat('#fff8ec', 0.6)} position={[0, 0.13, 0]}>
            <cylinderGeometry args={[0.025, 0.025, 0.24, 10]} />
          </mesh>
          <mesh geometry={ball} material={candle} position={[0, 0.28, 0]} scale={[0.022, 0.04, 0.022]} />
        </group>
      ))}
      {/* 花瓶 */}
      <group position={[0, 0.99, -0.3]}>
        <mesh material={softMat('#ffffff', 0.3)} position={[0, 0.09, 0]}>
          <cylinderGeometry args={[0.06, 0.08, 0.18, 14]} />
        </mesh>
        {[0, 1.2, 2.4, 3.6, 4.8].map((a, i) => (
          <mesh key={a} geometry={ball} material={softMat(['#ffb3c8', '#ffffff', '#c9b6ff', '#fff0a8', '#ffb3c8'][i], 0.7)} position={[Math.cos(a) * 0.08, 0.24 + (i % 2) * 0.04, Math.sin(a) * 0.06]} scale={0.055} />
        ))}
      </group>
    </group>
  )
}

/** 講台上的牧師羊（禮拜時會微微點頭） */
function Pastor() {
  const ref = useRef<THREE.Group>(null!)
  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    const since = (performance.now() - churchFx.service) / 1000
    const talking = since > 0 && since < 18
    ref.current.position.y = 0.34 + (talking ? Math.abs(Math.sin(t * 5)) * 0.03 : Math.sin(t * 1.6) * 0.01)
    ref.current.rotation.y = Math.sin(t * 0.5) * (talking ? 0.35 : 0.15)
  })
  return (
    <group position={[0.9, 0.17, -0.45]}>
      {/* 講桌 */}
      <RoundedBox args={[0.5, 0.75, 0.32]} radius={0.04} smoothness={2} material={softMat('#d9a06a', 0.75)} position={[0, 0.38, 0.42]} />
      <mesh material={softMat('#ff9fbe', 0.8)} position={[0, 0.78, 0.42]} rotation={[-0.35, 0, 0]}>
        <boxGeometry args={[0.52, 0.03, 0.36]} />
      </mesh>
      <group ref={ref} scale={1.7}>
        <SheepFigure />
        {/* 白色小領巾 */}
        <mesh geometry={ball} material={softMat('#9fc4ef', 0.7)} position={[0, 0.33, 0.13]} scale={[0.09, 0.05, 0.04]} />
      </group>
    </group>
  )
}

/** 角落的小管風琴（唱詩歌時會冒出音符般的光點） */
function Organ() {
  const pipes = [0.9, 1.15, 1.35, 1.5, 1.35, 1.15, 0.9]
  const ref = useRef<THREE.Group>(null!)
  useFrame(({ clock }) => {
    const since = (performance.now() - churchFx.song) / 1000
    if (since > 0 && since < 4 && Math.floor(clock.elapsedTime * 6) !== Math.floor((clock.elapsedTime - 0.017) * 6)) {
      const p = new THREE.Vector3()
      ref.current.getWorldPosition(p)
      p.y += 1.7
      emitParticles({ kind: Math.random() < 0.5 ? 'heart' : 'star', position: p, count: 1, colors: ['#ff9ec0', '#c9b6ff', '#9fd8f5', '#ffe066'], speed: 0.4, upward: 0.9, drag: 0.4, life: 2.2, size: 0.15, spread: 0.3 })
    }
  })
  return (
    <group ref={ref}>
      <RoundedBox args={[1.2, 0.85, 0.55]} radius={0.05} smoothness={2} material={softMat('#e0b07a', 0.75)} position={[0, 0.43, 0]} />
      <mesh material={softMat('#ffffff', 0.4)} position={[0, 0.87, 0.18]}>
        <boxGeometry args={[1.0, 0.03, 0.18]} />
      </mesh>
      {pipes.map((h, i) => (
        <mesh key={i} material={softMat('#e8d9b0', 0.35)} position={[-0.45 + i * 0.15, 0.85 + h / 2, -0.15]}>
          <cylinderGeometry args={[0.05, 0.05, h, 12]} />
        </mesh>
      ))}
    </group>
  )
}

/** 後牆的大玫瑰窗（陽光透進來） */
function roseTexture() {
  const c = document.createElement('canvas')
  c.width = c.height = 256
  const ctx = c.getContext('2d')!
  const colors = ['#ffb3c8', '#c9b6ff', '#9fd8f5', '#fff0a8', '#b5ecd6', '#ffcfa8', '#ff9ec0', '#a9c8ff', '#ffe0f0', '#d6f0ff', '#fff6c8', '#e6d8ff']
  ctx.fillStyle = '#6b5a70'
  ctx.beginPath()
  ctx.arc(128, 128, 128, 0, Math.PI * 2)
  ctx.fill()
  for (let ring = 0; ring < 2; ring++) {
    const n = ring ? 12 : 8
    const r0 = ring ? 70 : 30
    const r1 = ring ? 120 : 66
    for (let i = 0; i < n; i++) {
      const a0 = (i / n) * Math.PI * 2
      ctx.fillStyle = colors[(i + ring * 5) % colors.length]
      ctx.beginPath()
      ctx.arc(128, 128, r1, a0 + 0.04, a0 + (Math.PI * 2) / n - 0.04)
      ctx.arc(128, 128, r0, a0 + (Math.PI * 2) / n - 0.04, a0 + 0.04, true)
      ctx.closePath()
      ctx.fill()
    }
  }
  ctx.fillStyle = '#fff6c8'
  ctx.beginPath()
  ctx.arc(128, 128, 24, 0, Math.PI * 2)
  ctx.fill()
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

function stainedTexture(seed: number) {
  const c = document.createElement('canvas')
  c.width = 64
  c.height = 128
  const ctx = c.getContext('2d')!
  const colors = ['#ffb3c8', '#c9b6ff', '#9fd8f5', '#fff0a8', '#b5ecd6', '#ffcfa8']
  for (let y = 0; y < 8; y++) for (let x = 0; x < 4; x++) {
    ctx.fillStyle = colors[(x * 3 + y * 2 + seed) % colors.length]
    ctx.fillRect(x * 16, y * 16, 16, 16)
  }
  ctx.strokeStyle = '#6b5a70'
  ctx.lineWidth = 2
  for (let x = 0; x <= 64; x += 16) {
    ctx.beginPath()
    ctx.moveTo(x, 0)
    ctx.lineTo(x, 128)
    ctx.stroke()
  }
  for (let y = 0; y <= 128; y += 16) {
    ctx.beginPath()
    ctx.moveTo(0, y)
    ctx.lineTo(64, y)
    ctx.stroke()
  }
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

function archGeo(w: number, h: number) {
  const s = new THREE.Shape()
  const r = w / 2
  s.moveTo(-r, 0)
  s.lineTo(r, 0)
  s.lineTo(r, h - r)
  s.absarc(0, h - r, r, 0, Math.PI, false)
  s.lineTo(-r, 0)
  const g = new THREE.ShapeGeometry(s, 16)
  const pos = g.attributes.position as THREE.BufferAttribute
  const uv = new Float32Array(pos.count * 2)
  for (let i = 0; i < pos.count; i++) {
    uv[i * 2] = pos.getX(i) / w + 0.5
    uv[i * 2 + 1] = pos.getY(i) / h
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
  return g
}

function GlassWindow({ map, glow }: { map: THREE.Texture; glow: THREE.MeshStandardMaterial }) {
  const geo = useMemo(() => archGeo(0.7, 1.5), [])
  const mat = useMemo(() => {
    const m = glow.clone()
    m.map = map
    m.emissiveMap = map
    return m
  }, [glow, map])
  return (
    <group>
      <mesh geometry={geo} material={softMat('#f7c9da', 0.7)} position={[0, -0.05, -0.005]} scale={[1.16, 1.06, 1]} />
      <mesh geometry={geo} material={mat} />
    </group>
  )
}

/* ---------------- 燈光 ---------------- */

function ChurchLights({ glass, candle }: { glass: THREE.MeshStandardMaterial; candle: THREE.MeshStandardMaterial }) {
  const sun = useRef<THREE.DirectionalLight>(null!)
  const hemi = useRef<THREE.HemisphereLight>(null!)
  const amb = useRef<THREE.AmbientLight>(null!)
  const altar = useRef<THREE.PointLight>(null!)
  const scene = useThree((s) => s.scene)
  const bg = useMemo(() => new THREE.Color(), [])
  const tone = useMemo(() => new THREE.Color('#f0e6f4'), [])
  useLayoutEffect(() => {
    scene.background = bg
    return () => {
      scene.background = null
    }
  }, [scene, bg])
  useFrame(({ clock }) => {
    const { nums, colors } = sceneState
    sun.current.color.copy(colors.sun)
    sun.current.intensity = nums.sunIntensity * 0.65
    hemi.current.intensity = 0.6 + nums.hemiIntensity * 0.35
    amb.current.intensity = 0.4 + nums.ambient * 0.4
    const flicker = 1 + Math.sin(clock.elapsedTime * 11) * 0.05 + Math.sin(clock.elapsedTime * 23) * 0.03
    altar.current.intensity = (2 + nums.glow * 5) * flicker
    candle.emissiveIntensity = 1.6 * flicker
    glass.emissiveIntensity = 0.35 + (1 - nums.stars) * 0.4
    bg.copy(colors.skyBottom).lerp(tone, 0.5).multiplyScalar(0.95)
  })
  return (
    <>
      <ambientLight ref={amb} color="#fff6f0" />
      <hemisphereLight ref={hemi} color="#f6f0ff" groundColor="#d9c2b0" />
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
      <pointLight ref={altar} position={[0, 1.8, -1.6]} color="#ffd9a8" distance={9} decay={1.5} />
    </>
  )
}

/* ---------------- 整個教堂場景 ---------------- */

export function ChurchRoom() {
  const entry = useApp((s) => s.entry)
  const glass = useMemo(() => new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: new THREE.Color('#ffffff'), emissiveIntensity: 0.5, roughness: 0.3 }), [])
  const candle = useMemo(() => new THREE.MeshStandardMaterial({ color: '#ffe9a8', emissive: new THREE.Color('#ffb347'), emissiveIntensity: 1.6, toneMapped: false }), [])
  const maps = useMemo(() => [stainedTexture(0), stainedTexture(2), stainedTexture(4)], [])
  const rose = useMemo(roseTexture, [])
  const doorSky = useMemo(() => new THREE.MeshBasicMaterial({ color: '#cfe9ff' }), [])

  useLayoutEffect(() => {
    if (entry === 'fromOutdoor') {
      teleport(SPOTS.doorway, Math.PI)
      doors.indoor.value = doors.indoor.target = 1
      walkTo([SPOTS.entry], () => {
        later(() => (doors.indoor.target = 0), 200)
        showToast('⛪ 歡迎來到森之教堂～點長椅坐下來參加禮拜吧')
      })
    } else {
      teleport(SPOTS.entry, Math.PI)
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

  const wallColor = '#fbf6ff'
  const wains = '#e6dcf3'

  return (
    <group>
      <ChurchLights glass={glass} candle={candle} />

      {/* 淺色木地板 + 中間的粉紅地毯走道 */}
      <mesh position={[0, -0.1, 0]} receiveShadow onClick={onFloor} onPointerOver={(e) => e.stopPropagation()} material={softMat('#f3e3d0', 0.9)}>
        <boxGeometry args={[halfW * 2, 0.2, halfD * 2]} />
      </mesh>
      {Array.from({ length: 10 }, (_, i) => (
        <mesh key={i} position={[-halfW + 0.4 + i * 0.8, 0.002, 0]} material={softMat(i % 2 ? '#efdcc4' : '#f6e8d6', 0.9)} receiveShadow>
          <boxGeometry args={[0.78, 0.004, halfD * 2]} />
        </mesh>
      ))}
      <mesh position={[0, 0.008, 0.6]} material={softMat('#ffb3c8', 1)} receiveShadow>
        <boxGeometry args={[1.1, 0.012, halfD * 2 - 1.2]} />
      </mesh>
      <mesh position={[0, 0.012, 0.6]} material={softMat('#ffd9e4', 1)}>
        <boxGeometry args={[0.85, 0.012, halfD * 2 - 1.3]} />
      </mesh>

      {/* 四面牆 */}
      <Wall position={[0, 0, -halfD]} rotationY={0} normal={[0, 0, 1]}>
        <WallPanel w={halfW * 2} wallColor={wallColor} wainsColor={wains} />
        {/* 祭壇後方的大玫瑰窗 */}
        <mesh position={[0, 2.15, 0.03]}>
          <circleGeometry args={[0.62, 48]} />
          <meshStandardMaterial map={rose} emissive={new THREE.Color('#ffffff')} emissiveMap={rose} emissiveIntensity={0.55} roughness={0.3} />
        </mesh>
        <mesh position={[0, 2.15, 0.02]} material={softMat('#f7c9da', 0.7)}>
          <torusGeometry args={[0.65, 0.05, 8, 48]} />
        </mesh>
        {/* 金色十字 */}
        <group position={[0, 2.15, 0.05]}>
          <mesh material={softMat('#ffd76a', 0.35)}>
            <boxGeometry args={[0.06, 0.4, 0.03]} />
          </mesh>
          <mesh material={softMat('#ffd76a', 0.35)} position={[0, 0.06, 0]}>
            <boxGeometry args={[0.24, 0.06, 0.03]} />
          </mesh>
        </group>
      </Wall>
      <Wall position={[-halfW, 0, 0]} rotationY={Math.PI / 2} normal={[1, 0, 0]}>
        <WallPanel w={halfD * 2} wallColor={wallColor} wainsColor={wains} />
        {[-1.6, 0, 1.6].map((z, i) => (
          <group key={z} position={[z, 1.05, 0.02]}>
            <GlassWindow map={maps[i]} glow={glass} />
          </group>
        ))}
      </Wall>
      <Wall position={[halfW, 0, 0]} rotationY={-Math.PI / 2} normal={[-1, 0, 0]}>
        <WallPanel w={halfD * 2} wallColor={wallColor} wainsColor={wains} />
        {[-1.6, 0, 1.6].map((z, i) => (
          <group key={z} position={[z, 1.05, 0.02]}>
            <GlassWindow map={maps[(i + 1) % 3]} glow={glass} />
          </group>
        ))}
      </Wall>
      <Wall position={[0, 0, halfD]} rotationY={Math.PI} normal={[0, 0, -1]}>
        <WallPanel w={halfW * 2} wallColor={wallColor} wainsColor={wains} door={{ at: 0, width: 1.0, height: 2.08 }} />
        <group position={[0, 0, 0]}>
          <RoomDoor sky={doorSky} onExit={exitChurch} color="#c98b56" />
        </group>
        {[-2.4, 2.4].map((x, i) => (
          <group key={x} position={[x, 1.05, 0.02]}>
            <GlassWindow map={maps[(i + 2) % 3]} glow={glass} />
          </group>
        ))}
      </Wall>

      <Shadowed>
        <Clickable position={[0, 0, -2.25]} onSelect={goAltar} amp={0.03}>
          <Altar candle={candle} />
          <Pastor />
        </Clickable>
        {ROWS.map((z, ri) =>
          PEW_X.map((x, pi) => (
            <Clickable key={`${ri}${pi}`} position={[x, 0, z]} onSelect={() => sitInPew(ri * 4 + pi * 2 + (pi ? 0 : 1))} amp={0.05}>
              <Pew />
            </Clickable>
          )),
        )}
        <group position={[-2.9, 0, -2.25]} rotation={[0, 0.5, 0]}>
          <Organ />
        </group>
        <group position={[3.3, 0, -2.4]}>
          <Plant />
        </group>
        <group position={[-3.4, 0, 2.4]}>
          <Plant />
        </group>
        <group position={[3.4, 0, 2.4]}>
          <Plant />
        </group>
      </Shadowed>

      <Character scale={1} speed={2.4} heightAt={flat} />
      <WalkMarker heightAt={flat} />
    </group>
  )
}
