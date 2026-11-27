import { useMemo, useRef, type RefObject } from 'react'
import { useFrame, type ThreeEvent } from '@react-three/fiber'
import * as THREE from 'three'
import { ISLAND_RADIUS, flatMat, groundHeight } from '../lib/terrain'
import { isTap, useHover } from '../lib/interaction'
import { emitParticles } from './Particles'

type AnimalKind = 'bunny' | 'fox' | 'sheep'

interface ModelRefs {
  head: RefObject<THREE.Group>
  tail: RefObject<THREE.Group>
}

const ball = new THREE.SphereGeometry(1, 12, 9)
const lowBall = new THREE.IcosahedronGeometry(1, 1)
const capsule = new THREE.CapsuleGeometry(1, 1, 4, 8)
const cone = new THREE.ConeGeometry(1, 1, 6)
const leg = new THREE.CylinderGeometry(1, 1, 1, 6)

const black = flatMat('#3b2a35', 0.4)
const whiteShine = flatMat('#ffffff', 0.3)
const blush = flatMat('#ff9fb8', 0.7)

function Eyes({ x, y, z, r = 0.035 }: { x: number; y: number; z: number; r?: number }) {
  return (
    <>
      {[-1, 1].map((s) => (
        <group key={s} position={[s * x, y, z]}>
          <mesh geometry={ball} material={black} scale={[r, r * 1.15, r]} />
          <mesh geometry={ball} material={whiteShine} position={[r * 0.35, r * 0.4, r * 0.75]} scale={r * 0.35} />
        </group>
      ))}
    </>
  )
}

function Cheeks({ x, y, z, r = 0.04 }: { x: number; y: number; z: number; r?: number }) {
  return (
    <>
      {[-1, 1].map((s) => (
        <mesh key={s} geometry={ball} material={blush} position={[s * x, y, z]} scale={[r, r * 0.7, r * 0.5]} />
      ))}
    </>
  )
}

/* ---------------- 小白兔 ---------------- */
function Bunny({ head, tail }: ModelRefs) {
  const fur = flatMat('#fffafc', 0.9)
  const inner = flatMat('#ffc2d4', 0.8)
  return (
    <>
      <mesh geometry={ball} material={fur} position={[0, 0.28, 0]} scale={[0.3, 0.27, 0.34]} />
      {[-1, 1].map((s) => (
        <mesh key={s} geometry={ball} material={fur} position={[s * 0.13, 0.06, 0.18]} scale={[0.08, 0.06, 0.12]} />
      ))}
      <group ref={tail} position={[0, 0.3, -0.32]}>
        <mesh geometry={lowBall} material={fur} scale={0.1} />
      </group>
      <group ref={head} position={[0, 0.56, 0.14]}>
        <mesh geometry={ball} material={fur} scale={[0.25, 0.22, 0.23]} />
        {[-1, 1].map((s) => (
          <group key={s} position={[s * 0.09, 0.2, -0.02]} rotation={[-0.15, 0, -s * 0.18]}>
            <mesh geometry={capsule} material={fur} position={[0, 0.17, 0]} scale={[0.06, 0.13, 0.045]} />
            <mesh geometry={capsule} material={inner} position={[0, 0.17, 0.03]} scale={[0.032, 0.1, 0.02]} />
          </group>
        ))}
        <Eyes x={0.095} y={0.03} z={0.19} />
        <Cheeks x={0.15} y={-0.05} z={0.16} />
        <mesh geometry={ball} material={inner} position={[0, -0.03, 0.225]} scale={[0.028, 0.02, 0.02]} />
      </group>
    </>
  )
}

/* ---------------- 小狐狸 ---------------- */
function Fox({ head, tail }: ModelRefs) {
  const orange = flatMat('#ff9a5c', 0.85)
  const cream = flatMat('#fff4ea', 0.9)
  const dark = flatMat('#6b4a3a', 0.8)
  return (
    <>
      <mesh geometry={capsule} material={orange} position={[0, 0.33, 0]} rotation={[Math.PI / 2, 0, 0]} scale={[0.19, 0.2, 0.18]} />
      <mesh geometry={ball} material={cream} position={[0, 0.3, 0.2]} scale={[0.13, 0.14, 0.1]} />
      {[
        [-1, 1],
        [1, 1],
        [-1, -1],
        [1, -1],
      ].map(([sx, sz], i) => (
        <mesh key={i} geometry={leg} material={dark} position={[sx * 0.1, 0.1, sz * 0.17]} scale={[0.045, 0.2, 0.045]} />
      ))}
      <group ref={tail} position={[0, 0.38, -0.3]} rotation={[-0.9, 0, 0]}>
        <mesh geometry={capsule} material={orange} position={[0, -0.2, 0]} scale={[0.12, 0.17, 0.12]} />
        <mesh geometry={lowBall} material={cream} position={[0, -0.42, 0]} scale={0.11} />
      </group>
      <group ref={head} position={[0, 0.58, 0.3]}>
        <mesh geometry={ball} material={orange} scale={[0.22, 0.19, 0.2]} />
        <mesh geometry={ball} material={cream} position={[0, -0.06, 0.08]} scale={[0.15, 0.1, 0.14]} />
        <mesh geometry={cone} material={cream} position={[0, -0.05, 0.22]} rotation={[Math.PI / 2, 0, 0]} scale={[0.08, 0.16, 0.07]} />
        <mesh geometry={ball} material={black} position={[0, -0.04, 0.31]} scale={0.03} />
        {[-1, 1].map((s) => (
          <group key={s} position={[s * 0.12, 0.17, -0.02]} rotation={[0, 0, -s * 0.25]}>
            <mesh geometry={cone} material={orange} scale={[0.075, 0.18, 0.05]} position={[0, 0.06, 0]} />
            <mesh geometry={cone} material={dark} scale={[0.04, 0.08, 0.03]} position={[0, 0.12, 0.012]} />
          </group>
        ))}
        <Eyes x={0.085} y={0.04} z={0.17} r={0.03} />
        <Cheeks x={0.15} y={-0.04} z={0.12} r={0.035} />
      </group>
    </>
  )
}

/* ---------------- 小綿羊 ---------------- */
const WOOL: [number, number, number, number][] = [
  [0, 0.42, 0, 0.25],
  [0.17, 0.4, 0.1, 0.18],
  [-0.17, 0.4, 0.1, 0.18],
  [0.15, 0.42, -0.14, 0.18],
  [-0.15, 0.42, -0.14, 0.18],
  [0, 0.56, 0.05, 0.18],
  [0, 0.52, -0.16, 0.17],
  [0, 0.36, 0.2, 0.16],
]
function Sheep({ head, tail }: ModelRefs) {
  const wool = flatMat('#fff5f8', 0.95)
  const face = flatMat('#7a6274', 0.8)
  return (
    <>
      {WOOL.map(([x, y, z, r], i) => (
        <mesh key={i} geometry={lowBall} material={wool} position={[x, y, z]} scale={r} />
      ))}
      {[
        [-1, 1],
        [1, 1],
        [-1, -1],
        [1, -1],
      ].map(([sx, sz], i) => (
        <mesh key={i} geometry={leg} material={face} position={[sx * 0.11, 0.12, sz * 0.13]} scale={[0.045, 0.24, 0.045]} />
      ))}
      <group ref={tail} position={[0, 0.45, -0.3]}>
        <mesh geometry={lowBall} material={wool} scale={0.08} />
      </group>
      <group ref={head} position={[0, 0.55, 0.3]}>
        <mesh geometry={ball} material={face} scale={[0.15, 0.17, 0.16]} />
        <mesh geometry={lowBall} material={wool} position={[0, 0.14, -0.02]} scale={0.1} />
        <mesh geometry={lowBall} material={wool} position={[0.07, 0.12, 0.02]} scale={0.07} />
        <mesh geometry={lowBall} material={wool} position={[-0.07, 0.12, 0.02]} scale={0.07} />
        {[-1, 1].map((s) => (
          <mesh key={s} geometry={ball} material={face} position={[s * 0.17, 0.04, -0.02]} rotation={[0, 0, s * 0.5]} scale={[0.08, 0.035, 0.05]} />
        ))}
        {[-1, 1].map((s) => (
          <group key={s} position={[s * 0.07, 0.03, 0.12]}>
            <mesh geometry={ball} material={whiteShine} scale={0.04} />
            <mesh geometry={ball} material={black} position={[0, 0, 0.025]} scale={0.024} />
          </group>
        ))}
        <Cheeks x={0.1} y={-0.05} z={0.12} r={0.03} />
      </group>
    </>
  )
}

const MODELS = { bunny: Bunny, fox: Fox, sheep: Sheep }

type Mode = 'idle' | 'hop' | 'look' | 'happy'

function angleDamp(a: number, b: number, lambda: number, dt: number) {
  let d = b - a
  d = Math.atan2(Math.sin(d), Math.cos(d))
  return a + d * (1 - Math.exp(-lambda * dt))
}

function Animal({ kind, home, seed }: { kind: AnimalKind; home: [number, number]; seed: number }) {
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
  const hopHeight = kind === 'bunny' ? 0.42 : kind === 'fox' ? 0.3 : 0.22
  const hopTime = kind === 'sheep' ? 0.62 : 0.5

  const pickTarget = useMemo(
    () => (s: typeof st.current) => {
      for (let i = 0; i < 8; i++) {
        const a = Math.random() * Math.PI * 2
        const r = 0.35 + Math.random() * 0.9
        const x = home[0] + Math.cos(a) * r
        const z = home[1] + Math.sin(a) * r
        if (Math.hypot(x, z) < ISLAND_RADIUS - 0.9) {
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

    switch (s.mode) {
      case 'idle': {
        squash = Math.sin(time * 3 + seed) * 0.025
        headPitch = Math.sin(time * 1.3 + seed) * 0.06
        if (s.timer <= 0) {
          if (Math.random() < 0.6) {
            s.mode = 'hop'
            s.hops = 1 + Math.floor(Math.random() * 3)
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
    root.current.scale.setScalar(s.hoverScale)
    body.current.scale.set(1 - squash * 0.5, 1 + squash, 1 - squash * 0.5)
    if (head.current) {
      head.current.rotation.y = THREE.MathUtils.damp(head.current.rotation.y, headYaw, 8, dt)
      head.current.rotation.x = THREE.MathUtils.damp(head.current.rotation.x, headPitch, 8, dt)
    }
    if (tail.current) {
      const wag = kind === 'fox' ? Math.sin(time * 6 + seed) * 0.35 : Math.sin(time * 9 + seed) * 0.15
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

export const ANIMALS: { kind: AnimalKind; home: [number, number] }[] = [
  { kind: 'bunny', home: [2.6, 0.6] },
  { kind: 'fox', home: [-1.3, 2.4] },
  { kind: 'sheep', home: [0.9, -2.2] },
]

export function Animals() {
  return (
    <>
      {ANIMALS.map((a, i) => (
        <Animal key={a.kind} kind={a.kind} home={a.home} seed={i * 1.37} />
      ))}
    </>
  )
}
