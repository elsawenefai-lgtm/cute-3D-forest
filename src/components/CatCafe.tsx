import { useMemo, useRef } from 'react'
import { useFrame, type ThreeEvent } from '@react-three/fiber'
import { RoundedBox } from '@react-three/drei'
import * as THREE from 'three'
import { flatMat, glowMat, groundHeight, seeded } from '../lib/terrain'
import { isTap, useGlow, useHover, useJelly } from '../lib/interaction'
import { sceneState } from '../lib/state'
import { doors } from '../lib/player'
import { showToast } from '../lib/store'
import { CAFE, CAFE_D, CAFE_W, cafePoint } from '../lib/cafeLayout'
import { canvasTexture, drawPaw, roundRect } from '../lib/textTexture'
import { emitParticles } from './Particles'
import { enterCafe } from './Outdoor'
import { HoverLabel } from './HoverLabel'

const BASE = 0.18
const WALL_H = 1.8
const WALL_TOP = BASE + WALL_H
const FRONT = CAFE_D / 2

const ball = new THREE.SphereGeometry(1, 28, 20)
const cone = new THREE.ConeGeometry(1, 1, 20)
const halfBall = new THREE.SphereGeometry(1, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2)

/* ---------------- 招牌貼圖 ---------------- */

function signTexture() {
  return canvasTexture(300, 76, (ctx, font) => {
    ctx.fillStyle = '#fff6f0'
    roundRect(ctx, 0, 0, 300, 76, 30)
    ctx.fill()
    ctx.strokeStyle = '#f08fb0'
    ctx.lineWidth = 6
    roundRect(ctx, 5, 5, 290, 66, 26)
    ctx.stroke()
    ctx.fillStyle = '#e46f98'
    ctx.font = `900 40px ${font}`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText('CAT CAFE', 150, 41)
    drawPaw(ctx, 28, 40, 22, '#ffb3c8')
    drawPaw(ctx, 272, 40, 22, '#ffb3c8')
  })
}

function openTexture() {
  return canvasTexture(128, 128, (ctx, font) => {
    ctx.fillStyle = '#ffffff'
    ctx.font = `900 30px ${font}`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText('OPEN', 64, 58)
    ctx.font = `700 16px ${font}`
    ctx.fillText('☕ 歡迎光臨', 64, 88)
  })
}

/* ---------------- 屋頂上的大貓頭 ---------------- */

function CatHead() {
  const head = useRef<THREE.Group>(null!)
  const earL = useRef<THREE.Group>(null!)
  const fur = flatMat('#fff4ea', 0.95)
  const patch = flatMat('#f8b98a', 0.9)
  const inner = flatMat('#ffb3c8', 0.8)
  const dark = flatMat('#3a2b3f', 0.25)
  const shine = flatMat('#ffffff', 0.2)
  const blush = flatMat('#ffa3bd', 0.8)
  const whisker = flatMat('#c9b3bd', 0.6)
  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    head.current.rotation.z = Math.sin(t * 0.8) * 0.06
    head.current.rotation.x = Math.sin(t * 0.6) * 0.03
    // 偶爾抖一下耳朵
    const k = (t % 4.5) / 4.5
    earL.current.rotation.x = k > 0.92 ? Math.sin((k - 0.92) * 80) * 0.25 : 0
  })
  return (
    <group position={[0, WALL_TOP + 0.2, -0.1]}>
      <group ref={head} position={[0, 0.72, 0]}>
        <mesh geometry={ball} material={fur} scale={[1.0, 0.82, 0.8]} />
        {/* 頭頂的橘色花紋 */}
        <mesh geometry={ball} material={patch} position={[-0.38, 0.38, 0.15]} scale={[0.42, 0.32, 0.5]} />
        {/* 耳朵 */}
        {[-1, 1].map((s) => (
          <group key={s} ref={s < 0 ? earL : undefined} position={[s * 0.58, 0.58, -0.05]} rotation={[0, 0, -s * 0.38]}>
            <mesh geometry={cone} material={s < 0 ? patch : fur} position={[0, 0.2, 0]} scale={[0.3, 0.5, 0.2]} />
            <mesh geometry={cone} material={inner} position={[0, 0.17, 0.08]} scale={[0.17, 0.32, 0.08]} />
          </group>
        ))}
        {/* 大眼睛 */}
        {[-1, 1].map((s) => (
          <group key={s} position={[s * 0.34, 0.05, 0.68]} rotation={[0, s * 0.3, 0]}>
            <mesh geometry={ball} material={dark} scale={[0.13, 0.16, 0.07]} />
            <mesh geometry={ball} material={shine} position={[0.045, 0.06, 0.05]} scale={0.045} />
            <mesh geometry={ball} material={shine} position={[-0.035, -0.05, 0.05]} scale={0.02} />
          </group>
        ))}
        {/* 鼻子、嘴巴（ω）、腮紅、鬍鬚 */}
        <mesh geometry={ball} material={inner} position={[0, -0.12, 0.78]} scale={[0.06, 0.045, 0.04]} />
        {[-1, 1].map((s) => (
          <mesh key={s} position={[s * 0.06, -0.21, 0.76]} rotation={[0, 0, Math.PI]} material={dark}>
            <torusGeometry args={[0.06, 0.012, 6, 16, Math.PI]} />
          </mesh>
        ))}
        {[-1, 1].map((s) => (
          <mesh key={s} geometry={ball} material={blush} position={[s * 0.52, -0.15, 0.56]} scale={[0.13, 0.08, 0.05]} />
        ))}
        {[-1, 1].map((s) =>
          [0.04, -0.06].map((wy, j) => (
            <mesh key={`${s}${j}`} material={whisker} position={[s * 0.82, -0.1 + wy, 0.5]} rotation={[0, -s * 0.4, s * (j ? -0.12 : 0.1)]}>
              <boxGeometry args={[0.42, 0.015, 0.015]} />
            </mesh>
          )),
        )}
      </group>
      {/* 搭在屋簷上的兩隻貓掌 */}
      {[-1, 1].map((s) => (
        <group key={s} position={[s * 0.5, 0.05, FRONT + 0.12]}>
          <mesh geometry={ball} material={s < 0 ? fur : patch} scale={[0.2, 0.13, 0.26]} />
          {[-1, 0, 1].map((t) => (
            <mesh key={t} geometry={ball} material={inner} position={[t * 0.075, -0.02, 0.24]} scale={[0.035, 0.035, 0.02]} />
          ))}
        </group>
      ))}
    </group>
  )
}

/* ---------------- 店門：玻璃門 ---------------- */

function CafeDoor({ glass }: { glass: THREE.Material }) {
  const panel = useRef<THREE.Group>(null!)
  useFrame((_, dt) => {
    doors.cafe.value = THREE.MathUtils.damp(doors.cafe.value, doors.cafe.target, 6, dt)
    panel.current.rotation.y = -doors.cafe.value * 1.5
  })
  const frame = flatMat('#f08fb0', 0.6)
  return (
    <group position={[0, BASE, FRONT]}>
      {/* 門框與門洞 */}
      <RoundedBox args={[0.74, 1.1, 0.06]} radius={0.03} smoothness={2} material={frame} position={[0, 0.55, 0.01]} />
      <mesh position={[0, 0.5, 0.045]} material={flatMat('#7a5a66')}>
        <boxGeometry args={[0.6, 1.0, 0.01]} />
      </mesh>
      <group ref={panel} position={[-0.3, 0, 0.07]}>
        <RoundedBox args={[0.6, 1.0, 0.05]} radius={0.02} smoothness={2} material={flatMat('#fff6f0', 0.6)} position={[0.3, 0.5, 0]} />
        <mesh material={glass} position={[0.3, 0.58, 0.03]}>
          <boxGeometry args={[0.44, 0.66, 0.02]} />
        </mesh>
        {/* 門上的小貓掌 */}
        <group position={[0.3, 0.55, 0.045]}>
          <mesh geometry={ball} material={flatMat('#ffb3c8')} position={[0, -0.03, 0]} scale={[0.07, 0.055, 0.01]} />
          {[-0.06, -0.02, 0.02, 0.06].map((x, i) => (
            <mesh key={x} geometry={ball} material={flatMat('#ffb3c8')} position={[x, 0.04 + (i === 1 || i === 2 ? 0.025 : 0), 0]} scale={[0.022, 0.026, 0.01]} />
          ))}
        </group>
        <mesh material={flatMat('#f08fb0', 0.4)} position={[0.52, 0.48, 0.05]}>
          <sphereGeometry args={[0.035, 12, 10]} />
        </mesh>
      </group>
    </group>
  )
}

/* ---------------- 大片玻璃窗 ---------------- */

function BigWindow({ w, h, glass }: { w: number; h: number; glass: THREE.Material }) {
  const frame = flatMat('#fff6f0', 0.7)
  return (
    <group>
      <RoundedBox args={[w + 0.1, h + 0.1, 0.06]} radius={0.04} smoothness={2} material={frame} />
      <mesh material={glass} position={[0, 0, 0.035]}>
        <boxGeometry args={[w - 0.04, h - 0.04, 0.02]} />
      </mesh>
      <mesh material={frame} position={[0, 0, 0.05]}>
        <boxGeometry args={[0.04, h, 0.03]} />
      </mesh>
      <mesh material={frame} position={[0, h * 0.18, 0.05]}>
        <boxGeometry args={[w, 0.035, 0.03]} />
      </mesh>
      {/* 窗台花箱 */}
      <RoundedBox args={[w + 0.12, 0.1, 0.16]} radius={0.04} smoothness={2} material={flatMat('#f7b9c9')} position={[0, -h / 2 - 0.05, 0.08]} />
      {Array.from({ length: 5 }, (_, i) => (
        <mesh key={i} geometry={ball} material={flatMat(['#ff9ec0', '#fff6ee', '#d9c6ff', '#ffc2d6', '#ffe08a'][i])} position={[(i - 2) * (w / 5), -h / 2 + 0.03, 0.1]} scale={0.05} />
      ))}
    </group>
  )
}

/* ---------------- 遮雨棚 ---------------- */

function Awning() {
  const n = 6
  const w = 1.0
  return (
    <group position={[0, BASE + 1.15, FRONT + 0.02]} rotation={[0.5, 0, 0]}>
      {Array.from({ length: n }, (_, i) => (
        <mesh key={i} material={flatMat(i % 2 ? '#fff6f0' : '#f7a1bf', 0.7)} position={[-w / 2 + (i + 0.5) * (w / n), 0, 0.22]}>
          <boxGeometry args={[w / n, 0.03, 0.44]} />
        </mesh>
      ))}
      {/* 波浪下緣 */}
      {Array.from({ length: n }, (_, i) => (
        <mesh key={'s' + i} geometry={halfBall} material={flatMat(i % 2 ? '#fff6f0' : '#f7a1bf', 0.7)} position={[-w / 2 + (i + 0.5) * (w / n), 0, 0.44]} rotation={[Math.PI / 2, 0, 0]} scale={[w / n / 2, 0.06, 0.06]} />
      ))}
    </group>
  )
}

/* ---------------- 咖啡店本體 ---------------- */

export function CatCafe() {
  const { hovered, handlers } = useHover()
  const { ref, trigger } = useJelly(hovered, 0.1, 1.03)
  const wallMat = useMemo(() => glowMat('#ffe7d6', 0.9), [])
  const roofMat = useMemo(() => glowMat('#f4a3bf', 0.7), [])
  useGlow([wallMat, roofMat], hovered, 0.18)
  const glass = useMemo(
    () => new THREE.MeshStandardMaterial({ color: '#d8f0ff', emissive: new THREE.Color('#ffd9a0'), emissiveIntensity: 0.15, roughness: 0.1, metalness: 0.1 }),
    [],
  )
  const signTex = useMemo(signTexture, [])
  const light = useRef<THREE.PointLight>(null!)
  const y = groundHeight(CAFE.x, CAFE.z) - 0.06

  useFrame(({ clock }) => {
    const g = sceneState.nums.glow
    glass.emissiveIntensity = 0.15 + g * 0.9 + Math.sin(clock.elapsedTime * 2) * 0.03
    light.current.intensity = g * 4
  })

  const onClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation()
    if (!isTap(e)) return
    trigger()
    const p = new THREE.Vector3()
    ref.current.getWorldPosition(p)
    p.y += WALL_TOP + 1.6
    emitParticles({ kind: 'heart', position: p, count: 8, colors: ['#ff6f9c', '#ffb3cb', '#fff1a8'], speed: 0.8, upward: 1.8, drag: 0.9, life: 1.8, size: 0.24, spread: 0.3 })
    showToast('喵～ 歡迎光臨貓咪咖啡店 ☕')
    enterCafe()
  }

  return (
    <group position={[CAFE.x, y, CAFE.z]} rotation={[0, CAFE.rot, 0]}>
      <group ref={ref} onClick={onClick} {...handlers}>
        <HoverLabel show={hovered} icon="☕" text="貓咪咖啡店" y={4.0} />
        {/* 地基、牆、粉色腰帶 */}
        <RoundedBox args={[CAFE_W + 0.22, BASE, CAFE_D + 0.22]} radius={0.07} smoothness={2} material={flatMat('#efdde0')} position={[0, BASE / 2, 0]} />
        <RoundedBox args={[CAFE_W, WALL_H, CAFE_D]} radius={0.12} smoothness={3} material={wallMat} position={[0, BASE + WALL_H / 2, 0]} />
        <RoundedBox args={[CAFE_W + 0.04, 0.32, CAFE_D + 0.04]} radius={0.1} smoothness={3} material={flatMat('#f7c4d2')} position={[0, BASE + 0.16, 0]} />
        {/* 屋頂 + 波浪屋簷 */}
        <RoundedBox args={[CAFE_W + 0.4, 0.24, CAFE_D + 0.4]} radius={0.1} smoothness={3} material={roofMat} position={[0, WALL_TOP + 0.1, 0]} />
        {Array.from({ length: 11 }, (_, i) => (
          <mesh key={i} geometry={halfBall} material={flatMat(i % 2 ? '#fff6f0' : '#f4a3bf', 0.7)} position={[-(CAFE_W + 0.3) / 2 + (i + 0.5) * ((CAFE_W + 0.3) / 11), WALL_TOP - 0.02, FRONT + 0.2]} rotation={[Math.PI, 0, 0]} scale={[0.13, 0.12, 0.06]} />
        ))}
        <CatHead />

        {/* 招牌 + 小遮雨棚 */}
        <RoundedBox args={[1.58, 0.44, 0.06]} radius={0.05} smoothness={2} material={flatMat('#f08fb0', 0.6)} position={[0, BASE + 1.52, FRONT + 0.26]} />
        <mesh position={[0, BASE + 1.52, FRONT + 0.295]}>
          <planeGeometry args={[1.5, 0.38]} />
          <meshStandardMaterial map={signTex} transparent roughness={0.6} emissive={new THREE.Color('#ffffff')} emissiveMap={signTex} emissiveIntensity={0.15} />
        </mesh>
        <Awning />
        <CafeDoor glass={glass} />

        {/* 正面兩側的大玻璃窗 */}
        {[-1, 1].map((s) => (
          <group key={s} position={[s * 0.86, BASE + 0.82, FRONT + 0.01]}>
            <BigWindow w={0.7} h={0.92} glass={glass} />
          </group>
        ))}
        {/* 側面的大玻璃窗 */}
        {[-1, 1].map((s) => (
          <group key={s} position={[s * (CAFE_W / 2 + 0.01), BASE + 0.98, 0]} rotation={[0, (s * Math.PI) / 2, 0]}>
            <BigWindow w={1.3} h={0.95} glass={glass} />
          </group>
        ))}

        {/* 門前台階與兩盆小樹 */}
        <RoundedBox args={[0.9, 0.1, 0.36]} radius={0.04} smoothness={2} material={flatMat('#efe2ee')} position={[0, 0.05, FRONT + 0.32]} />
        {[-1, 1].map((s) => (
          <group key={s} position={[s * 0.56, 0, FRONT + 0.3]}>
            <mesh material={flatMat('#f7b9c9')} position={[0, 0.12, 0]}>
              <cylinderGeometry args={[0.12, 0.09, 0.24, 16]} />
            </mesh>
            <mesh geometry={ball} material={flatMat('#a8e2b4')} position={[0, 0.38, 0]} scale={0.17} />
            <mesh geometry={ball} material={flatMat('#ff9ec0')} position={[0.08, 0.46, 0.1]} scale={0.04} />
          </group>
        ))}
      </group>
      <pointLight ref={light} position={[0, 1.0, FRONT + 0.9]} color="#ffc98a" distance={6} decay={2} />
    </group>
  )
}

/* ---------------- 門口的貓掌立牌 ---------------- */

export const PAW_SIGN = { lx: 1.75, lz: FRONT + 0.75 }

export function PawSign() {
  const p = useMemo(() => cafePoint(PAW_SIGN.lx, PAW_SIGN.lz), [])
  const { hovered, handlers } = useHover()
  const { ref, trigger } = useJelly(hovered, 0.35, 1.1)
  const tex = useMemo(openTexture, [])
  const pink = flatMat('#ff9fbe', 0.6)
  const light = flatMat('#ffd1e0', 0.7)
  const onClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation()
    if (!isTap(e)) return
    trigger()
    const w = new THREE.Vector3()
    ref.current.getWorldPosition(w)
    w.y += 1.1
    emitParticles({ kind: 'star', position: w, count: 6, colors: ['#ffe066', '#ffb3cb', '#ffffff'], speed: 0.7, upward: 1.4, drag: 1, life: 1.4, size: 0.18, spread: 0.2 })
    showToast('🐾 今日推薦：貓咪拿鐵！')
  }
  return (
    <group position={[p.x, groundHeight(p.x, p.z), p.z]} rotation={[0, CAFE.rot - 0.35, 0]}>
      <group ref={ref} onClick={onClick} {...handlers}>
        <mesh material={flatMat('#fff6f0')} position={[0, 0.3, 0]}>
          <cylinderGeometry args={[0.035, 0.045, 0.6, 12]} />
        </mesh>
        <group position={[0, 0.82, 0]}>
          {/* 大肉球 */}
          <mesh geometry={ball} material={pink} position={[0, -0.06, 0]} scale={[0.3, 0.25, 0.07]} />
          <mesh position={[0, -0.06, 0.071]}>
            <planeGeometry args={[0.42, 0.42]} />
            <meshStandardMaterial map={tex} transparent roughness={0.6} />
          </mesh>
          {/* 四顆小肉球 */}
          {[
            [-0.3, 0.2],
            [-0.11, 0.33],
            [0.11, 0.33],
            [0.3, 0.2],
          ].map(([x, yy], i) => (
            <group key={i} position={[x, yy, 0]}>
              <mesh geometry={ball} material={pink} scale={[0.1, 0.12, 0.06]} />
              <mesh geometry={ball} material={light} position={[0, 0, 0.045]} scale={[0.06, 0.075, 0.02]} />
            </group>
          ))}
        </group>
      </group>
    </group>
  )
}

/* ---------------- 貓掌造形石頭造景 ---------------- */

const pebble = new THREE.SphereGeometry(1, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2)
const PAW_COLORS = ['#f6c9d9', '#e2d4f5', '#fbe9d4', '#d6e8f5']

function PawStone({ x, z, rot, s, c }: { x: number; z: number; rot: number; s: number; c: string }) {
  const y = groundHeight(x, z) - 0.01
  const m = flatMat(c, 0.6)
  return (
    <group position={[x, y, z]} rotation={[0, rot, 0]} scale={s}>
      <mesh geometry={pebble} material={m} position={[0, 0, 0.05]} scale={[0.22, 0.08, 0.18]} />
      {[
        [-0.2, -0.13],
        [-0.075, -0.24],
        [0.075, -0.24],
        [0.2, -0.13],
      ].map(([tx, tz], i) => (
        <mesh key={i} geometry={pebble} material={m} position={[tx, 0, tz]} scale={[0.065, 0.06, 0.075]} />
      ))}
    </group>
  )
}

/** 咖啡店四周和門前小徑的貓掌石 */
export const PAW_STONES = (() => {
  const rnd = seeded(123)
  const list: { x: number; z: number; rot: number; s: number; c: string }[] = []
  // 圍繞店面的一圈（避開正門）
  for (let i = 0; i < 10; i++) {
    const a = Math.PI * 0.42 + (i / 9) * Math.PI * 1.16
    const r = 1.95 + rnd() * 0.2
    const lp = cafePoint(Math.sin(a) * r * 1.05, Math.cos(a) * r * 0.92)
    list.push({ x: lp.x, z: lp.z, rot: CAFE.rot + a + Math.PI, s: 0.8 + rnd() * 0.4, c: PAW_COLORS[i % PAW_COLORS.length] })
  }
  // 門前一路走出來的腳印
  for (let i = 0; i < 6; i++) {
    const lz = FRONT + 0.75 + i * 0.42
    const lx = (i % 2 ? 0.16 : -0.16) - i * 0.12
    const lp = cafePoint(lx, lz)
    list.push({ x: lp.x, z: lp.z, rot: CAFE.rot - 0.12, s: 0.75, c: PAW_COLORS[(i + 1) % PAW_COLORS.length] })
  }
  return list
})()

export function PawStones() {
  return (
    <>
      {PAW_STONES.map((p, i) => (
        <PawStone key={i} {...p} />
      ))}
    </>
  )
}
