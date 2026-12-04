import { useMemo, useRef, type RefObject } from 'react'
import { useFrame, type ThreeEvent } from '@react-three/fiber'
import * as THREE from 'three'
import { flatMat, groundHeight } from '../lib/terrain'
import {
  BAKERY,
  BEACH,
  CABIN,
  CABIN_POND,
  CAFE,
  CHURCH,
  FOUNTAIN,
  FOUNTAIN_BENCH,
  STAIRS,
  TIER2,
  WINDMILL,
  beachE,
  insideIsland,
  islandR,
  occupied,
  onStairs,
  sandHeight,
  shoreLocal,
  shorePoint,
  tierHeight,
} from '../lib/islandLayout'
import { isTap, useHover } from '../lib/interaction'
import { planPath, type Circle } from '../lib/player'
import { emitParticles } from './Particles'
import { beachStairWalkHeight } from './Seaside'
import { TREES } from './Trees'

type AnimalKind = 'bunny' | 'fox' | 'sheep' | 'squirrel' | 'bear' | 'cat' | 'kitten' | 'tabby'

interface ModelRefs {
  head: RefObject<THREE.Group>
  tail: RefObject<THREE.Group>
}

// 平滑的高細分幾何，讓小動物像絨毛娃娃
const ball = new THREE.SphereGeometry(1, 24, 18)
const capsule = new THREE.CapsuleGeometry(1, 1, 6, 14)
const cone = new THREE.ConeGeometry(1, 1, 16)

const eyeMat = flatMat('#3a2b3f', 0.25)
const shine = flatMat('#ffffff', 0.2)
const blush = flatMat('#ffa3bd', 0.8)
const noseMat = flatMat('#5a3d48', 0.4)

/** 水汪汪的大眼睛（兩個反光點） */
function Eyes({ x, y, z, r = 0.05 }: { x: number; y: number; z: number; r?: number }) {
  return (
    <>
      {[-1, 1].map((s) => (
        <group key={s} position={[s * x, y, z]} rotation={[0, s * 0.25, 0]}>
          <mesh geometry={ball} material={eyeMat} scale={[r, r * 1.18, r * 0.6]} />
          <mesh geometry={ball} material={shine} position={[r * 0.35, r * 0.45, r * 0.45]} scale={r * 0.36} />
          <mesh geometry={ball} material={shine} position={[-r * 0.3, -r * 0.4, r * 0.45]} scale={r * 0.16} />
        </group>
      ))}
    </>
  )
}

function Cheeks({ x, y, z, r = 0.05 }: { x: number; y: number; z: number; r?: number }) {
  return (
    <>
      {[-1, 1].map((s) => (
        <mesh key={s} geometry={ball} material={blush} position={[s * x, y, z]} scale={[r, r * 0.65, r * 0.4]} />
      ))}
    </>
  )
}

/** 小小的腳掌（前兩隻 + 後兩隻） */
function Paws({ mat, x, z, r = 0.06, back = -0.08 }: { mat: THREE.Material; x: number; z: number; r?: number; back?: number }) {
  return (
    <>
      {[-1, 1].map((s) => (
        <mesh key={s} geometry={ball} material={mat} position={[s * x, r * 0.7, z]} scale={[r, r * 0.75, r * 1.2]} />
      ))}
      {[-1, 1].map((s) => (
        <mesh key={'b' + s} geometry={ball} material={mat} position={[s * x * 1.15, r * 0.7, back]} scale={[r * 1.05, r * 0.8, r * 1.25]} />
      ))}
    </>
  )
}

/* ---------------- 小白兔 ---------------- */
function Bunny({ head, tail }: ModelRefs) {
  const fur = flatMat('#fff6f8', 0.95)
  const inner = flatMat('#ffc4d6', 0.8)
  return (
    <>
      <mesh geometry={ball} material={fur} position={[0, 0.2, -0.02]} scale={[0.2, 0.19, 0.22]} />
      <Paws mat={fur} x={0.09} z={0.13} r={0.055} back={-0.12} />
      <group ref={tail} position={[0, 0.2, -0.23]}>
        <mesh geometry={ball} material={fur} scale={0.08} />
      </group>
      <group ref={head} position={[0, 0.46, 0.05]}>
        <mesh geometry={ball} material={fur} scale={[0.25, 0.22, 0.22]} />
        {[-1, 1].map((s) => (
          <group key={s} position={[s * 0.09, 0.17, -0.02]} rotation={[-0.12, 0, -s * (s > 0 ? 0.45 : 0.12)]}>
            <mesh geometry={capsule} material={fur} position={[0, 0.14, 0]} scale={[0.065, 0.12, 0.05]} />
            <mesh geometry={capsule} material={inner} position={[0, 0.14, 0.03]} scale={[0.035, 0.09, 0.02]} />
          </group>
        ))}
        <Eyes x={0.095} y={0.02} z={0.18} r={0.042} />
        <Cheeks x={0.15} y={-0.06} z={0.15} />
        <mesh geometry={ball} material={inner} position={[0, -0.04, 0.215]} scale={[0.025, 0.018, 0.015]} />
      </group>
    </>
  )
}

/* ---------------- 小狐狸 ---------------- */
function Fox({ head, tail }: ModelRefs) {
  const orange = flatMat('#f7a46e', 0.9)
  const cream = flatMat('#fff3e6', 0.95)
  const dark = flatMat('#8a5a4c', 0.85)
  return (
    <>
      <mesh geometry={ball} material={orange} position={[0, 0.22, -0.04]} scale={[0.2, 0.19, 0.25]} />
      <mesh geometry={ball} material={cream} position={[0, 0.22, 0.12]} scale={[0.13, 0.14, 0.09]} />
      <Paws mat={dark} x={0.1} z={0.14} r={0.055} back={-0.17} />
      {/* 蓬鬆的大尾巴 */}
      <group ref={tail} position={[0, 0.24, -0.27]} rotation={[-0.5, 0, 0]}>
        <mesh geometry={ball} material={orange} position={[0, 0.02, -0.12]} scale={[0.14, 0.13, 0.17]} />
        <mesh geometry={ball} material={orange} position={[0, 0.1, -0.27]} scale={[0.13, 0.13, 0.14]} />
        <mesh geometry={ball} material={cream} position={[0, 0.2, -0.38]} scale={[0.1, 0.1, 0.1]} />
      </group>
      <group ref={head} position={[0, 0.46, 0.12]}>
        <mesh geometry={ball} material={orange} scale={[0.25, 0.21, 0.21]} />
        <mesh geometry={ball} material={cream} position={[0, -0.07, 0.1]} scale={[0.17, 0.11, 0.13]} />
        <mesh geometry={ball} material={noseMat} position={[0, -0.04, 0.22]} scale={[0.028, 0.022, 0.02]} />
        {[-1, 1].map((s) => (
          <group key={s} position={[s * 0.13, 0.16, -0.02]} rotation={[0, 0, -s * 0.3]}>
            <mesh geometry={cone} material={orange} scale={[0.085, 0.17, 0.06]} position={[0, 0.06, 0]} />
            <mesh geometry={cone} material={cream} scale={[0.05, 0.1, 0.03]} position={[0, 0.04, 0.03]} />
          </group>
        ))}
        <Eyes x={0.095} y={0.03} z={0.17} r={0.04} />
        <Cheeks x={0.16} y={-0.05} z={0.12} />
      </group>
    </>
  )
}

/* ---------------- 小綿羊 ---------------- */
const WOOL: [number, number, number, number][] = [
  [0, 0.28, -0.04, 0.2],
  [0.14, 0.27, 0.05, 0.14],
  [-0.14, 0.27, 0.05, 0.14],
  [0.13, 0.28, -0.14, 0.14],
  [-0.13, 0.28, -0.14, 0.14],
  [0, 0.4, 0.0, 0.14],
  [0, 0.37, -0.15, 0.13],
]
function Sheep({ head, tail }: ModelRefs) {
  const wool = flatMat('#fffafc', 1)
  const face = flatMat('#f8dcd2', 0.9)
  const hoof = flatMat('#d9b7c3', 0.8)
  return (
    <>
      {WOOL.map(([x, y, z, r], i) => (
        <mesh key={i} geometry={ball} material={wool} position={[x, y, z]} scale={r} />
      ))}
      <Paws mat={hoof} x={0.1} z={0.1} r={0.05} back={-0.15} />
      <group ref={tail} position={[0, 0.32, -0.27]}>
        <mesh geometry={ball} material={wool} scale={0.07} />
      </group>
      <group ref={head} position={[0, 0.44, 0.17]}>
        <mesh geometry={ball} material={face} scale={[0.19, 0.17, 0.17]} />
        {/* 頭頂的捲毛 */}
        {[
          [0, 0.13, -0.02, 0.09],
          [0.08, 0.11, 0.0, 0.07],
          [-0.08, 0.11, 0.0, 0.07],
          [0.04, 0.15, -0.07, 0.07],
        ].map(([x, y, z, r], i) => (
          <mesh key={i} geometry={ball} material={wool} position={[x, y, z]} scale={r} />
        ))}
        {[-1, 1].map((s) => (
          <mesh key={s} geometry={ball} material={face} position={[s * 0.19, 0.02, -0.03]} rotation={[0, 0, s * 0.6]} scale={[0.09, 0.04, 0.05]} />
        ))}
        <Eyes x={0.075} y={0.0} z={0.14} r={0.035} />
        <Cheeks x={0.12} y={-0.06} z={0.12} r={0.04} />
      </group>
    </>
  )
}

/* ---------------- 小松鼠 ---------------- */
function Squirrel({ head, tail }: ModelRefs) {
  const fur = flatMat('#e0975e', 0.9)
  const belly = flatMat('#fff0dc', 0.95)
  const nut = flatMat('#b9774f', 0.7)
  const cap = flatMat('#8a5a3c', 0.9)
  return (
    <>
      <mesh geometry={ball} material={fur} position={[0, 0.2, -0.02]} scale={[0.15, 0.18, 0.15]} />
      <mesh geometry={ball} material={belly} position={[0, 0.2, 0.08]} scale={[0.1, 0.13, 0.08]} />
      <Paws mat={fur} x={0.08} z={0.08} r={0.045} back={-0.08} />
      {/* 捧著一顆橡果 */}
      <group position={[0, 0.25, 0.15]}>
        <mesh geometry={ball} material={nut} scale={[0.05, 0.06, 0.05]} />
        <mesh geometry={ball} material={cap} position={[0, 0.04, 0]} scale={[0.055, 0.03, 0.055]} />
      </group>
      {[-1, 1].map((s) => (
        <mesh key={s} geometry={ball} material={fur} position={[s * 0.06, 0.25, 0.14]} scale={[0.035, 0.035, 0.04]} />
      ))}
      {/* 往上捲的大尾巴 */}
      <group ref={tail} position={[0, 0.15, -0.14]}>
        {[
          [0, 0.02, -0.06, 0.1],
          [0, 0.14, -0.13, 0.12],
          [0, 0.3, -0.13, 0.13],
          [0, 0.44, -0.06, 0.12],
          [0, 0.5, 0.04, 0.09],
        ].map(([x, y, z, r], i) => (
          <mesh key={i} geometry={ball} material={i === 4 ? belly : fur} position={[x, y, z]} scale={r} />
        ))}
      </group>
      <group ref={head} position={[0, 0.42, 0.04]}>
        <mesh geometry={ball} material={fur} scale={[0.19, 0.17, 0.17]} />
        <mesh geometry={ball} material={belly} position={[0, -0.05, 0.09]} scale={[0.12, 0.08, 0.09]} />
        <mesh geometry={ball} material={noseMat} position={[0, -0.02, 0.17]} scale={[0.02, 0.016, 0.015]} />
        {[-1, 1].map((s) => (
          <group key={s} position={[s * 0.1, 0.14, -0.02]} rotation={[0, 0, -s * 0.2]}>
            <mesh geometry={cone} material={fur} scale={[0.05, 0.1, 0.04]} position={[0, 0.03, 0]} />
            <mesh geometry={ball} material={belly} scale={[0.02, 0.035, 0.015]} position={[0, 0.02, 0.025]} />
          </group>
        ))}
        <Eyes x={0.075} y={0.02} z={0.14} r={0.035} />
        <Cheeks x={0.12} y={-0.04} z={0.11} r={0.035} />
      </group>
    </>
  )
}

/* ---------------- 小熊 ---------------- */
function Bear({ head, tail }: ModelRefs) {
  const fur = flatMat('#f2ac6c', 0.95)
  const paw = flatMat('#a8687a', 0.85)
  const muzzle = flatMat('#ffe2c4', 0.95)
  return (
    <>
      <mesh geometry={ball} material={fur} position={[0, 0.23, 0]} scale={[0.22, 0.22, 0.2]} />
      <mesh geometry={ball} material={muzzle} position={[0, 0.2, 0.11]} scale={[0.13, 0.13, 0.1]} />
      <Paws mat={paw} x={0.11} z={0.1} r={0.065} back={-0.06} />
      {/* 小手 */}
      {[-1, 1].map((s) => (
        <mesh key={s} geometry={capsule} material={fur} position={[s * 0.2, 0.26, 0.06]} rotation={[0.4, 0, s * 0.5]} scale={[0.055, 0.06, 0.055]} />
      ))}
      {[-1, 1].map((s) => (
        <mesh key={'p' + s} geometry={ball} material={paw} position={[s * 0.23, 0.19, 0.11]} scale={0.045} />
      ))}
      <group ref={tail} position={[0, 0.18, -0.2]}>
        <mesh geometry={ball} material={fur} scale={0.06} />
      </group>
      <group ref={head} position={[0, 0.52, 0.03]}>
        <mesh geometry={ball} material={fur} scale={[0.25, 0.22, 0.22]} />
        <mesh geometry={ball} material={muzzle} position={[0, -0.06, 0.16]} scale={[0.1, 0.075, 0.07]} />
        <mesh geometry={ball} material={noseMat} position={[0, -0.03, 0.225]} scale={[0.035, 0.025, 0.02]} />
        {[-1, 1].map((s) => (
          <group key={s} position={[s * 0.17, 0.16, -0.02]}>
            <mesh geometry={ball} material={fur} scale={[0.075, 0.075, 0.05]} />
            <mesh geometry={ball} material={paw} position={[0, 0, 0.025]} scale={[0.045, 0.045, 0.03]} />
          </group>
        ))}
        <Eyes x={0.095} y={0.03} z={0.18} r={0.038} />
        <Cheeks x={0.16} y={-0.05} z={0.14} />
      </group>
    </>
  )
}

/* ---------------- 小貓 ---------------- */
const CAT_TAIL: [number, number, number][] = [
  [0, 0.04, -0.04],
  [0, 0.12, -0.08],
  [0, 0.21, -0.09],
  [0, 0.29, -0.06],
]
interface CatColors {
  fur: string
  patch: string
  gray: string
  /** 小貓脖子上的蝴蝶結項圈（沒有就不戴） */
  collar?: string
}

/** 依照毛色做出一種小貓 */
function makeCat({ fur: furC, patch: patchC, gray: grayC, collar }: CatColors) {
  return function CatModel(refs: ModelRefs) {
    return <Cat {...refs} colors={{ fur: furC, patch: patchC, gray: grayC, collar }} />
  }
}

/** 蝴蝶結項圈 + 小鈴鐺 */
function Collar({ color }: { color: string }) {
  const m = flatMat(color, 0.6)
  return (
    <group position={[0, 0.33, 0.1]} rotation={[0.35, 0, 0]}>
      <mesh material={m} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.12, 0.022, 8, 24]} />
      </mesh>
      {[-1, 1].map((s) => (
        <mesh key={s} geometry={ball} material={m} position={[s * 0.05, 0.0, 0.13]} rotation={[0, 0, s * 0.3]} scale={[0.05, 0.035, 0.02]} />
      ))}
      <mesh geometry={ball} material={flatMat('#ffd54a', 0.35)} position={[0, -0.04, 0.13]} scale={0.026} />
    </group>
  )
}

const CAT_DEFAULT: CatColors = { fur: '#fff7f2', patch: '#f8c79e', gray: '#cfc4dc' }

function Cat({ head, tail, colors = CAT_DEFAULT }: ModelRefs & { colors?: CatColors }) {
  const fur = flatMat(colors.fur, 0.95)
  const patch = flatMat(colors.patch, 0.9)
  const gray = flatMat(colors.gray, 0.9)
  const inner = flatMat('#ffc4d6', 0.8)
  const whisker = flatMat('#d8c8cf', 0.6)
  return (
    <>
      {colors.collar && <Collar color={colors.collar} />}
      <mesh geometry={ball} material={fur} position={[0, 0.2, -0.04]} scale={[0.17, 0.17, 0.22]} />
      <mesh geometry={ball} material={patch} position={[0.07, 0.29, -0.1]} scale={[0.11, 0.07, 0.12]} />
      <Paws mat={fur} x={0.09} z={0.11} r={0.05} back={-0.17} />
      {/* 翹起來的尾巴 */}
      <group ref={tail} position={[0, 0.2, -0.24]}>
        {CAT_TAIL.map((p, i) => (
          <mesh key={i} geometry={ball} material={i === 3 ? gray : patch} position={p} scale={0.045} />
        ))}
      </group>
      <group ref={head} position={[0, 0.44, 0.1]}>
        <mesh geometry={ball} material={fur} scale={[0.24, 0.2, 0.2]} />
        <mesh geometry={ball} material={patch} position={[-0.09, 0.08, 0.06]} scale={[0.11, 0.1, 0.13]} />
        <mesh geometry={ball} material={gray} position={[0.1, 0.1, 0.02]} scale={[0.09, 0.08, 0.12]} />
        {[-1, 1].map((s) => (
          <group key={s} position={[s * 0.13, 0.15, -0.01]} rotation={[0, 0, -s * 0.28]}>
            <mesh geometry={cone} material={s < 0 ? patch : gray} scale={[0.075, 0.13, 0.06]} position={[0, 0.04, 0]} />
            <mesh geometry={cone} material={inner} scale={[0.04, 0.08, 0.03]} position={[0, 0.03, 0.025]} />
          </group>
        ))}
        <mesh geometry={ball} material={inner} position={[0, -0.04, 0.2]} scale={[0.022, 0.016, 0.014]} />
        {/* 鬍鬚 */}
        {[-1, 1].map((s) => (
          <group key={s}>
            <mesh material={whisker} position={[s * 0.19, -0.03, 0.14]} rotation={[0, 0, s * 0.12]}>
              <boxGeometry args={[0.1, 0.006, 0.006]} />
            </mesh>
            <mesh material={whisker} position={[s * 0.19, -0.07, 0.14]} rotation={[0, 0, -s * 0.15]}>
              <boxGeometry args={[0.1, 0.006, 0.006]} />
            </mesh>
          </group>
        ))}
        <Eyes x={0.09} y={0.01} z={0.17} r={0.042} />
        <Cheeks x={0.14} y={-0.06} z={0.14} r={0.045} />
      </group>
    </>
  )
}

/** 不會走動的小貓（咖啡店裡用） */
export function CatFigure() {
  const head = useRef<THREE.Group>(null!)
  const tail = useRef<THREE.Group>(null!)
  return <Cat head={head} tail={tail} />
}

/** 不會走動的綿羊（教堂的牧師） */
export function SheepFigure() {
  const head = useRef<THREE.Group>(null!)
  const tail = useRef<THREE.Group>(null!)
  return <Sheep head={head} tail={tail} />
}

/** 不會走動的小熊（麵包店的店長） */
export function BearFigure() {
  const head = useRef<THREE.Group>(null!)
  const tail = useRef<THREE.Group>(null!)
  return <Bear head={head} tail={tail} />
}

/** 新來的兩隻小貓：灰白色的小貓（戴粉紅蝴蝶結）、橘白色的虎斑貓（會跑去沙灘睡覺，戴水藍蝴蝶結） */
const Kitten = makeCat({ fur: '#eeeaf3', patch: '#b8b0c9', gray: '#ffffff', collar: '#ff8fb1' })
const Tabby = makeCat({ fur: '#fff3e2', patch: '#ffb36b', gray: '#f39a4f', collar: '#7fd0f0' })

const MODELS = { bunny: Bunny, fox: Fox, sheep: Sheep, squirrel: Squirrel, bear: Bear, cat: Cat, kitten: Kitten, tabby: Tabby }

type Mode = 'idle' | 'hop' | 'walk' | 'look' | 'happy'

function angleDamp(a: number, b: number, lambda: number, dt: number) {
  let d = b - a
  d = Math.atan2(Math.sin(d), Math.cos(d))
  return a + d * (1 - Math.exp(-lambda * dt))
}

function Animal({ kind, home, seed, size }: { kind: AnimalKind; home: [number, number]; seed: number; size: number }) {
  const root = useRef<THREE.Group>(null!)
  const body = useRef<THREE.Group>(null!)
  const head = useRef<THREE.Group>(null!)
  const tail = useRef<THREE.Group>(null!)
  const { hovered, handlers } = useHover()
  const Model = MODELS[kind]

  const st = useRef({
    mode: 'idle' as Mode,
    timer: 0.8 + seed * 0.9,
    t: 0,
    from: new THREE.Vector2(...home),
    to: new THREE.Vector2(...home),
    pos: new THREE.Vector2(...home),
    facing: seed * 2.1,
    targetFacing: seed * 2.1,
    hops: 0,
    hoverScale: 1,
  })
  const hopHeight = { bunny: 0.36, fox: 0.28, sheep: 0.2, squirrel: 0.34, bear: 0.16, cat: 0.26, kitten: 0.26, tabby: 0.26 }[kind]
  const hopTime = 0.5
  /** 只有兔子用跳的，其他小動物都是走路 */
  const hopper = kind === 'bunny'
  const walkSpeed = { bunny: 0, fox: 0.55, sheep: 0.32, squirrel: 0.6, bear: 0.3, cat: 0.48, kitten: 0.5, tabby: 0.5 }[kind]
  const stepFreq = { bunny: 0, fox: 11, sheep: 8, squirrel: 13, bear: 7, cat: 10, kitten: 12, tabby: 12 }[kind]

  const pickTarget = useMemo(
    () => (s: typeof st.current) => {
      for (let i = 0; i < 8; i++) {
        const a = Math.random() * Math.PI * 2
        const r = 0.35 + Math.random() * 0.9
        const x = home[0] + Math.cos(a) * r
        const z = home[1] + Math.sin(a) * r
        if (insideIsland(x, z, 1.2) && tierHeight(x, z) < 0.02 && !occupied(x, z)) {
          s.to.set(x, z)
          return
        }
      }
      s.to.set(home[0], home[1])
    },
    [home],
  )

  useFrame(({ clock }, rawDt) => {
    const dt = Math.min(rawDt, 0.05)
    const s = st.current
    const time = clock.elapsedTime
    s.timer -= dt
    let yOff = 0
    let squash = 0
    let spin = 0
    let headYaw = 0
    let headPitch = 0
    let tilt = 0

    switch (s.mode) {
      case 'idle': {
        squash = Math.sin(time * 3 + seed) * 0.025
        headPitch = Math.sin(time * 1.3 + seed) * 0.06
        if (s.timer <= 0) {
          if (Math.random() < 0.6) {
            s.mode = hopper ? 'hop' : 'walk'
            s.hops = 1 + Math.floor(Math.random() * (hopper ? 3 : 2))
            s.t = 0
            s.from.copy(s.pos)
            pickTarget(s)
            s.targetFacing = Math.atan2(s.to.x - s.from.x, s.to.y - s.from.y)
          } else {
            s.mode = 'look'
            s.t = 0
          }
        }
        break
      }
      case 'hop': {
        s.t += dt / hopTime
        const k = Math.min(1, s.t)
        // 起跳前先蹲一下
        const prep = 0.18
        if (k < prep) {
          squash = -0.18 * Math.sin((k / prep) * Math.PI)
        } else {
          const h = (k - prep) / (1 - prep)
          s.pos.lerpVectors(s.from, s.to, h)
          yOff = Math.sin(h * Math.PI) * hopHeight
          squash = Math.sin(h * Math.PI) * 0.12
        }
        if (k >= 1) {
          s.hops -= 1
          if (s.hops > 0) {
            s.t = 0
            s.from.copy(s.pos)
            pickTarget(s)
            s.targetFacing = Math.atan2(s.to.x - s.from.x, s.to.y - s.from.y)
          } else {
            s.mode = 'idle'
            s.timer = 1.2 + Math.random() * 2.6
          }
        }
        break
      }
      case 'walk': {
        // 一步一步走過去，身體左右搖擺
        const dist = Math.max(0.05, s.from.distanceTo(s.to))
        s.t += (dt * walkSpeed) / dist
        const k = Math.min(1, s.t)
        s.pos.lerpVectors(s.from, s.to, k)
        const ph = time * stepFreq + seed
        yOff = Math.abs(Math.sin(ph)) * 0.03
        tilt = Math.sin(ph) * 0.09
        squash = Math.abs(Math.sin(ph)) * 0.03
        headPitch = Math.sin(ph * 2) * 0.03
        if (k >= 1) {
          s.hops -= 1
          if (s.hops > 0) {
            s.t = 0
            s.from.copy(s.pos)
            pickTarget(s)
            s.targetFacing = Math.atan2(s.to.x - s.from.x, s.to.y - s.from.y)
          } else {
            s.mode = 'idle'
            s.timer = 1.2 + Math.random() * 2.6
          }
        }
        break
      }
      case 'look': {
        s.t += dt
        const k = s.t / 2.2
        headYaw = Math.sin(k * Math.PI * 2) * 0.75 * Math.sin(Math.min(1, k) * Math.PI)
        headPitch = Math.sin(k * Math.PI * 3) * 0.08
        if (k >= 1) {
          s.mode = 'idle'
          s.timer = 0.8 + Math.random() * 2
        }
        break
      }
      case 'happy': {
        s.t += dt / 1.25
        const k = Math.min(1, s.t)
        const prep = 0.12
        if (k < prep) {
          squash = -0.25 * Math.sin((k / prep) * Math.PI)
        } else {
          const h = (k - prep) / (1 - prep)
          yOff = Math.sin(h * Math.PI) * 1.35
          spin = (1 - Math.pow(1 - h, 3)) * Math.PI * 2
          squash = Math.sin(h * Math.PI) * 0.15 - (h > 0.92 ? 0.2 * Math.sin(((h - 0.92) / 0.08) * Math.PI) : 0)
          headPitch = -0.3 * Math.sin(h * Math.PI)
        }
        if (k >= 1) {
          s.mode = 'idle'
          s.timer = 1 + Math.random() * 1.5
        }
        break
      }
    }

    s.facing = angleDamp(s.facing, s.targetFacing, 6, dt)
    s.hoverScale = THREE.MathUtils.damp(s.hoverScale, hovered ? 1.15 : 1, 10, dt)

    root.current.position.set(s.pos.x, groundHeight(s.pos.x, s.pos.y) + yOff, s.pos.y)
    root.current.rotation.y = s.facing + spin
    root.current.scale.setScalar(s.hoverScale * size)
    body.current.scale.set(1 - squash * 0.5, 1 + squash, 1 - squash * 0.5)
    body.current.rotation.z = THREE.MathUtils.damp(body.current.rotation.z, tilt, 12, dt)
    if (head.current) {
      head.current.rotation.y = THREE.MathUtils.damp(head.current.rotation.y, headYaw, 8, dt)
      head.current.rotation.x = THREE.MathUtils.damp(head.current.rotation.x, headPitch, 8, dt)
    }
    if (tail.current) {
      const wag = kind === 'fox' || kind === 'cat' || kind === 'kitten' || kind === 'squirrel' ? Math.sin(time * 6 + seed) * 0.35 : Math.sin(time * 9 + seed) * 0.15
      tail.current.rotation.y = s.mode === 'happy' ? wag * 2 : wag
    }
  })

  const onClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation()
    if (!isTap(e)) return
    const s = st.current
    s.mode = 'happy'
    s.t = 0
    const p = new THREE.Vector3()
    head.current.getWorldPosition(p)
    p.y += 0.35
    emitParticles({ kind: 'heart', position: p, count: 6, colors: ['#ff5c8d', '#ff8fb1', '#ffb3cb'], speed: 0.7, upward: 1.6, drag: 0.8, life: 1.8, size: 0.22, spread: 0.2 })
    emitParticles({ kind: 'heart', position: p.clone().add(new THREE.Vector3(0, 0.8, 0)), count: 4, colors: ['#ff5c8d', '#ff8fb1'], speed: 0.6, upward: 1.3, drag: 0.8, life: 1.6, size: 0.2, spread: 0.3, delay: 0.45 })
  }

  return (
    <group ref={root} onClick={onClick} {...handlers}>
      <group ref={body}>
        <Model head={head} tail={tail} />
      </group>
    </group>
  )
}

export const ANIMALS: { kind: AnimalKind; home: [number, number]; size: number }[] = [
  { kind: 'bunny', home: [2.2, -0.2], size: 0.85 },
  { kind: 'fox', home: [-0.9, 3.2], size: 1.1 },
  { kind: 'sheep', home: [1.4, -2.2], size: 1.15 },
  { kind: 'squirrel', home: [3.5, -0.9], size: 0.9 },
  { kind: 'bear', home: [4.2, 1.2], size: 1.2 },
  { kind: 'cat', home: [-2.6, 3.4], size: 1.0 },
  { kind: 'kitten', home: [-0.6, 0.4], size: 0.78 },
]

export function Animals() {
  return (
    <>
      {ANIMALS.map((a, i) => (
        <Animal key={a.kind} kind={a.kind} home={a.home} seed={i * 1.37} size={a.size} />
      ))}
      <RoamingCat />
    </>
  )
}

/* ---------------- 到處亂逛的橘白小貓：有時會走下木階梯，到沙灘上趴著睡午覺 ---------------- */

type CatMode = 'idle' | 'walk' | 'lie' | 'happy'

let catObstacles: Circle[] | null = null
/** 小貓在第 3 層草地上要繞開的東西（延遲建立，避免模組循環載入） */
function roamObstacles() {
  if (!catObstacles) {
    catObstacles = [
      { x: CABIN.x, z: CABIN.z, r: 2.0 },
      { x: CABIN_POND.x, z: CABIN_POND.z, r: 0.8 },
      { x: CAFE.x, z: CAFE.z, r: 1.9 },
      { x: BAKERY.x, z: BAKERY.z, r: BAKERY.r + 0.15 },
      { x: FOUNTAIN.x, z: FOUNTAIN.z, r: FOUNTAIN.r + 0.3 },
      { x: FOUNTAIN_BENCH.x, z: FOUNTAIN_BENCH.z, r: 0.5 },
      { x: CHURCH.x, z: CHURCH.z, r: CHURCH.r },
      { x: WINDMILL.x, z: WINDMILL.z, r: WINDMILL.r },
      ...TIER2.map(([x, z, r]) => ({ x, z, r: r + 0.4 })),
      ...TREES.filter((t) => tierHeight(t.x, t.z) < 0.5).map((t) => ({ x: t.x, z: t.z, r: 0.5 * t.s + 0.12 })),
    ]
  }
  return catObstacles
}

const catOnShore = (x: number, z: number) => onStairs(x, z, 0.1) || (beachE(x, z) < 0.75 && !insideIsland(x, z, -0.45))
/** 小貓只在草地、木階梯、乾沙灘上走，不會走到海裡 */
const catClamp = ([x, z]: [number, number]): [number, number] => {
  if (catOnShore(x, z)) return [x, z]
  const a = Math.atan2(z, x)
  const r = Math.hypot(x, z)
  const max = islandR(a) - 0.9
  return r > max ? [(x / r) * max, (z / r) * max] : [x, z]
}

/** 小貓腳下的高度：木階梯、沙灘、草地 */
function catGround(x: number, z: number) {
  if (onStairs(x, z, 0.05)) return beachStairWalkHeight(shoreLocal(x, z).u)
  if (beachE(x, z) < 0.95 && !insideIsland(x, z, -0.3)) return sandHeight(x, z)
  return groundHeight(x, z)
}

const STAIR_TOP_P = () => new THREE.Vector2(...shorePoint(STAIRS.land - 0.45))
const STAIR_BOTTOM_P = () => new THREE.Vector2(...shorePoint(STAIRS.u1 + 0.35))

/** 草地上隨便一個可以去的地方 */
function randomLawnSpot(near: THREE.Vector2) {
  for (let i = 0; i < 30; i++) {
    const a = Math.random() * Math.PI * 2
    const r = 1.5 + Math.random() * 5
    const x = near.x + Math.cos(a) * r
    const z = near.y + Math.sin(a) * r
    if (insideIsland(x, z, 1.3) && tierHeight(x, z) < 0.02 && !occupied(x, z, 0.3) && !roamObstacles().some((o) => Math.hypot(x - o.x, z - o.z) < o.r)) return new THREE.Vector2(x, z)
  }
  return new THREE.Vector2(3.2, 4.6)
}

/** 沙灘上可以趴著的地方：乾沙子上，避開躺椅、海灘傘和木棧道 */
function randomNapSpot() {
  for (let i = 0; i < 40; i++) {
    const u = BEACH.u - 0.9 + Math.random() * 1.5
    const v = -1.3 - Math.random() * 3.0
    const [x, z] = shorePoint(u, v)
    if (beachE(x, z) < 0.55 && !insideIsland(x, z, -0.7)) return new THREE.Vector2(x, z)
  }
  return new THREE.Vector2(...shorePoint(BEACH.u - 0.2, -2.2))
}

function planCat(from: THREE.Vector2, to: THREE.Vector2) {
  return planPath(new THREE.Vector3(from.x, 0, from.y), new THREE.Vector3(to.x, 0, to.y), roamObstacles(), catClamp).map((p) => new THREE.Vector2(p.x, p.z))
}

export function RoamingCat() {
  const root = useRef<THREE.Group>(null!)
  const body = useRef<THREE.Group>(null!)
  const head = useRef<THREE.Group>(null!)
  const tail = useRef<THREE.Group>(null!)
  const { hovered, handlers } = useHover()
  const size = 0.82
  const speed = 0.62
  const st = useRef({
    mode: 'idle' as CatMode,
    timer: 2.5,
    t: 0,
    pos: new THREE.Vector2(4.6, 5.6),
    path: [] as THREE.Vector2[],
    /** 走到終點後要做什麼 */
    after: 'idle' as 'idle' | 'nap',
    atBeach: false,
    trips: 0,
    facing: 0.8,
    targetFacing: 0.8,
    lie: 0,
    hoverScale: 1,
    zTimer: 0,
  })

  /** 想一想下一步要去哪裡 */
  const decide = () => {
    const s = st.current
    if (s.atBeach) {
      // 睡飽了：走回木階梯，爬上小島，再到草地上逛逛
      const lawn = randomLawnSpot(STAIR_TOP_P())
      s.path = [STAIR_BOTTOM_P(), STAIR_TOP_P(), ...planCat(STAIR_TOP_P(), lawn)]
      s.atBeach = false
      s.after = 'idle'
    } else if (s.trips >= 2 && Math.random() < 0.6) {
      // 逛了幾圈之後就去海邊：草地 → 木階梯 → 沙灘
      s.path = [...planCat(s.pos, STAIR_TOP_P()), STAIR_TOP_P(), STAIR_BOTTOM_P(), randomNapSpot()]
      s.after = 'nap'
      s.trips = 0
    } else {
      s.path = planCat(s.pos, randomLawnSpot(s.pos))
      s.after = 'idle'
      s.trips++
    }
    s.mode = 'walk'
  }

  useFrame(({ clock }, rawDt) => {
    const dt = Math.min(rawDt, 0.05)
    const s = st.current
    const time = clock.elapsedTime
    s.timer -= dt
    let yOff = 0
    let squash = 0
    let spin = 0
    let headYaw = 0
    let headPitch = 0
    let tilt = 0
    let tailSpeed = 6

    switch (s.mode) {
      case 'idle': {
        squash = Math.sin(time * 3) * 0.025
        headYaw = Math.sin(time * 0.7) * 0.4
        if (s.timer <= 0) decide()
        break
      }
      case 'walk': {
        const target = s.path[0]
        if (!target) {
          if (s.after === 'nap') {
            s.mode = 'lie'
            s.atBeach = true
            s.timer = 12 + Math.random() * 8
            // 趴著面向大海
            s.targetFacing = Math.atan2(Math.cos(0.42), Math.sin(0.42)) + (Math.random() - 0.5) * 1.2
          } else {
            s.mode = 'idle'
            s.timer = 1.5 + Math.random() * 3
          }
          break
        }
        const dx = target.x - s.pos.x
        const dz = target.y - s.pos.y
        const d = Math.hypot(dx, dz)
        const step = speed * dt
        if (d <= step) {
          s.pos.copy(target)
          s.path.shift()
        } else {
          s.pos.x += (dx / d) * step
          s.pos.y += (dz / d) * step
          s.targetFacing = Math.atan2(dx, dz)
        }
        const ph = time * 12
        yOff = Math.abs(Math.sin(ph)) * 0.03
        tilt = Math.sin(ph) * 0.09
        squash = Math.abs(Math.sin(ph)) * 0.03
        headPitch = Math.sin(ph * 2) * 0.03
        break
      }
      case 'lie': {
        // 趴在沙灘上睡午覺：慢慢呼吸、尾巴輕輕甩、偶爾冒出 Z
        tailSpeed = 1.6
        squash = Math.sin(time * 1.8) * 0.02
        headPitch = 0.35
        headYaw = Math.sin(time * 0.35) * 0.12
        s.zTimer -= dt
        if (s.zTimer <= 0) {
          s.zTimer = 1.6
          const p = new THREE.Vector3()
          head.current.getWorldPosition(p)
          p.y += 0.2
          emitParticles({ kind: 'z', position: p, count: 1, colors: ['#9fa8ff', '#c9b6ff', '#ffffff'], speed: 0.2, upward: 0.6, drag: 0.4, life: 2.4, size: 0.16, spread: 0.04 })
        }
        if (s.timer <= 0) {
          s.mode = 'idle'
          s.timer = 1.2
        }
        break
      }
      case 'happy': {
        s.t += dt / 1.25
        const k = Math.min(1, s.t)
        const prep = 0.12
        if (k < prep) {
          squash = -0.25 * Math.sin((k / prep) * Math.PI)
        } else {
          const h = (k - prep) / (1 - prep)
          yOff = Math.sin(h * Math.PI) * 1.2
          spin = (1 - Math.pow(1 - h, 3)) * Math.PI * 2
          squash = Math.sin(h * Math.PI) * 0.15
          headPitch = -0.3 * Math.sin(h * Math.PI)
        }
        if (k >= 1) {
          // 被叫醒的話，繼續趴回去睡一下
          if (s.atBeach) {
            s.mode = 'lie'
            s.timer = Math.max(s.timer, 5)
          } else if (s.path.length) s.mode = 'walk'
          else {
            s.mode = 'idle'
            s.timer = 1 + Math.random() * 1.5
          }
        }
        break
      }
    }

    s.lie = THREE.MathUtils.damp(s.lie, s.mode === 'lie' ? 1 : 0, 4, dt)
    s.facing = angleDamp(s.facing, s.targetFacing, 6, dt)
    s.hoverScale = THREE.MathUtils.damp(s.hoverScale, hovered ? 1.15 : 1, 10, dt)

    root.current.position.set(s.pos.x, catGround(s.pos.x, s.pos.y) + yOff - s.lie * 0.07 * size, s.pos.y)
    root.current.rotation.y = s.facing + spin
    root.current.scale.setScalar(s.hoverScale * size)
    // 趴下時身體壓扁、拉長
    body.current.scale.set((1 - squash * 0.5) * (1 + s.lie * 0.12), (1 + squash) * (1 - s.lie * 0.3), (1 - squash * 0.5) * (1 + s.lie * 0.1))
    body.current.rotation.z = THREE.MathUtils.damp(body.current.rotation.z, tilt, 12, dt)
    head.current.rotation.y = THREE.MathUtils.damp(head.current.rotation.y, headYaw, 8, dt)
    head.current.rotation.x = THREE.MathUtils.damp(head.current.rotation.x, headPitch, 4, dt)
    tail.current.rotation.y = Math.sin(time * tailSpeed) * 0.35 * (s.mode === 'happy' ? 2 : 1)
  })

  const onClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation()
    if (!isTap(e)) return
    const s = st.current
    s.mode = 'happy'
    s.t = 0
    const p = new THREE.Vector3()
    head.current.getWorldPosition(p)
    p.y += 0.35
    emitParticles({ kind: 'heart', position: p, count: 6, colors: ['#ff5c8d', '#ff8fb1', '#ffb3cb'], speed: 0.7, upward: 1.6, drag: 0.8, life: 1.8, size: 0.22, spread: 0.2 })
  }

  return (
    <group ref={root} onClick={onClick} {...handlers}>
      <group ref={body}>
        <Tabby head={head} tail={tail} />
      </group>
    </group>
  )
}
