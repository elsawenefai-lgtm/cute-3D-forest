import { useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame, type ThreeEvent } from '@react-three/fiber'
import { RoundedBox } from '@react-three/drei'
import * as THREE from 'three'
import { flatMat, glowMat, groundHeight } from '../lib/terrain'
import { isTap, useGlow, useHover, useJelly } from '../lib/interaction'
import { sceneState } from '../lib/state'
import { emitParticles } from './Particles'
import { doors } from '../lib/player'
import { enterCabin } from './Outdoor'
import { CABIN, D, cabinPoint } from '../lib/cabinLayout'
import { HoverLabel } from './HoverLabel'

export { CABIN, D, cabinPoint }

/* ---------------- 尺寸：上寬下窄、高高的童話小屋 ---------------- */

const BASE = 0.2 // 地基高度
const H = 1.75 // 牆高
const WT = 2.15 // 牆頂寬（x）
const DT = 1.75 // 牆頂深（z）
const TAPER = 0.77 // 牆底 / 牆頂 的比例
const WB = WT * TAPER // 牆底寬
const DB = DT * TAPER // 牆底深
const WALL_TOP = BASE + H
const LEAN_FRONT = Math.atan((DT - DB) / 2 / H) // 前後牆往外傾的角度
const LEAN_SIDE = Math.atan((WT - WB) / 2 / H) // 左右牆往外傾的角度

const ROOF_SPAN = WT / 2 + 0.38 // 屋脊到屋簷的水平距離
const RIDGE_Y = WALL_TOP + 1.35
const ROOF_DROP = 1.47
const ROOF_D = DT + 0.45 // 屋頂前後的長度（含出簷）
const ROOF_T = 0.12 // 屋頂厚度

/** 屋頂剖面曲線（右半邊）：靠屋脊陡、到屋簷往外翹平，像童話繪本裡的屋頂 */
const roofCurve = new THREE.QuadraticBezierCurve(
  new THREE.Vector2(0, RIDGE_Y),
  new THREE.Vector2(ROOF_SPAN * 0.32, RIDGE_Y - ROOF_DROP * 0.92),
  new THREE.Vector2(ROOF_SPAN, RIDGE_Y - ROOF_DROP),
)
const ROOF_LEN = roofCurve.getLength()

/** 沿曲線第 s 公尺處的位置、往屋簷的切線、朝外的法線（side = ±1） */
function roofFrame(s: number, side: number) {
  const u = THREE.MathUtils.clamp(s / ROOF_LEN, 0, 1)
  const p = roofCurve.getPointAt(u)
  const t = roofCurve.getTangentAt(u)
  const pos = new THREE.Vector3(side * p.x, p.y, 0)
  const tan = new THREE.Vector3(side * t.x, t.y, 0).normalize()
  const nrm = side > 0 ? new THREE.Vector3(-tan.y, tan.x, 0) : new THREE.Vector3(tan.y, -tan.x, 0)
  return { pos, tan, nrm }
}

/** 在 x 處的屋頂高度（給山牆、煙囪用） */
function roofYAt(x: number) {
  const pts = roofCurve.getSpacedPoints(80)
  for (let i = 1; i < pts.length; i++) {
    if (pts[i].x >= x) {
      const a = pts[i - 1]
      const b = pts[i]
      return THREE.MathUtils.lerp(a.y, b.y, (x - a.x) / (b.x - a.x))
    }
  }
  return pts[pts.length - 1].y
}

const CHIMNEY_X = 0.62
const CHIMNEY_BOTTOM = roofYAt(CHIMNEY_X) - 0.25
const CHIMNEY = new THREE.Vector3(CHIMNEY_X, RIDGE_Y - 0.02, -0.42)

/* ---------------- 煙囪的煙 ---------------- */

const SMOKE_COUNT = 9
const smokeGeo = new THREE.IcosahedronGeometry(1, 2)

function Smoke() {
  const refs = useRef<THREE.Mesh[]>([])
  const mats = useMemo(
    () =>
      Array.from(
        { length: SMOKE_COUNT },
        () => new THREE.MeshStandardMaterial({ color: '#fff7fb', transparent: true, opacity: 0, roughness: 1, depthWrite: false, emissive: new THREE.Color('#ffe6f2'), emissiveIntensity: 0.3 }),
      ),
    [],
  )
  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    for (let i = 0; i < SMOKE_COUNT; i++) {
      const m = refs.current[i]
      if (!m) continue
      const k = (t * 0.15 + i / SMOKE_COUNT) % 1
      m.position.set(CHIMNEY.x + Math.sin(k * 5 + i) * 0.14 + k * 0.4, CHIMNEY.y + 0.12 + k * 2.2, CHIMNEY.z + Math.cos(k * 4 + i) * 0.12)
      m.scale.setScalar(0.1 + k * 0.3)
      mats[i].opacity = Math.min(1, k / 0.12) * Math.pow(1 - k, 1.4) * 0.9
    }
  })
  return (
    <>
      {mats.map((m, i) => (
        <mesh
          key={i}
          ref={(mesh) => {
            if (mesh) refs.current[i] = mesh
          }}
          geometry={smokeGeo}
          material={m}
        />
      ))}
    </>
  )
}

/* ---------------- 幾何 ---------------- */

/** 上寬下窄的牆身（四角錐台），每一面保持平整 */
function wallGeometry() {
  let g: THREE.BufferGeometry = new THREE.CylinderGeometry(1, TAPER, H, 4, 1)
  g.rotateY(Math.PI / 4)
  g.scale(WT / Math.SQRT2, 1, DT / Math.SQRT2)
  g.translate(0, BASE + H / 2, 0)
  g = g.toNonIndexed()
  g.computeVertexNormals()
  return g
}

/** 前後山牆：牆頂到屋頂曲線之間的面 */
function gableGeometry() {
  const pts: THREE.Vector2[] = []
  const curvePts = roofCurve.getSpacedPoints(40).filter((p) => p.x < WT / 2)
  const edgeY = Math.max(WALL_TOP, roofYAt(WT / 2) - 0.08)
  const s = new THREE.Shape()
  s.moveTo(-WT / 2, WALL_TOP - 0.02)
  s.lineTo(WT / 2, WALL_TOP - 0.02)
  s.lineTo(WT / 2, edgeY)
  for (let i = curvePts.length - 1; i >= 0; i--) pts.push(new THREE.Vector2(curvePts[i].x, Math.max(WALL_TOP, curvePts[i].y - 0.08)))
  for (let i = 1; i < curvePts.length; i++) pts.push(new THREE.Vector2(-curvePts[i].x, Math.max(WALL_TOP, curvePts[i].y - 0.08)))
  pts.forEach((p) => s.lineTo(p.x, p.y))
  s.lineTo(-WT / 2, edgeY)
  s.closePath()
  const g = new THREE.ExtrudeGeometry(s, { depth: DT, bevelEnabled: false })
  g.translate(0, 0, -DT / 2)
  return g
}

/** 一面彎彎的屋頂板 */
function roofSlabGeometry(side: number) {
  const n = 40
  const s = new THREE.Shape()
  const top: THREE.Vector3[] = []
  const bottom: THREE.Vector3[] = []
  for (let i = 0; i <= n; i++) {
    const f = roofFrame((i / n) * ROOF_LEN, side)
    top.push(f.pos)
    bottom.push(f.pos.clone().addScaledVector(f.nrm, -ROOF_T))
  }
  s.moveTo(top[0].x, top[0].y)
  top.forEach((p) => s.lineTo(p.x, p.y))
  for (let i = bottom.length - 1; i >= 0; i--) s.lineTo(bottom[i].x, bottom[i].y)
  s.closePath()
  const g = new THREE.ExtrudeGeometry(s, { depth: ROOF_D, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 2, curveSegments: 4 })
  g.translate(0, 0, -ROOF_D / 2)
  return g
}

/** 沿屋頂邊緣的圓管飾邊 */
function trimGeometry(z: number) {
  const pts: THREE.Vector3[] = []
  for (const side of [-1, 1]) {
    const n = 20
    for (let i = 0; i <= n; i++) {
      const k = side < 0 ? n - i : i
      if (side > 0 && i === 0) continue
      const f = roofFrame((k / n) * ROOF_LEN, side)
      pts.push(f.pos.clone().addScaledVector(f.nrm, -ROOF_T / 2).setZ(z))
    }
  }
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 80, 0.075, 10, false)
}

/** 半橢圓拱形（門、門框、門洞） */
function ovalArchGeometry(w: number, h: number, depth: number) {
  const r = w / 2
  const ry = r * 1.15
  const s = new THREE.Shape()
  s.moveTo(-r, 0)
  s.lineTo(r, 0)
  s.lineTo(r, h - ry)
  s.absellipse(0, h - ry, r, ry, 0, Math.PI, false, 0)
  s.lineTo(-r, 0)
  const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelSize: 0.015, bevelThickness: 0.015, bevelSegments: 2, curveSegments: 20 })
  g.translate(0, 0, -depth / 2)
  return g
}

function heartGeometry(size: number, depth: number) {
  const s = new THREE.Shape()
  s.moveTo(0, -0.9)
  s.bezierCurveTo(-0.2, -0.65, -1, -0.2, -1, 0.3)
  s.bezierCurveTo(-1, 0.85, -0.35, 1.05, 0, 0.6)
  s.bezierCurveTo(0.35, 1.05, 1, 0.85, 1, 0.3)
  s.bezierCurveTo(1, -0.2, 0.2, -0.65, 0, -0.9)
  const g = new THREE.ExtrudeGeometry(s, { depth: depth / size, bevelEnabled: false, curveSegments: 12 })
  g.scale(size, size, size)
  g.translate(0, 0, -depth / 2)
  return g
}

/* ---------------- 長條圓頭瓦片 ---------------- */

const TAB_W = ROOF_D / 6
const TAB_L = 0.46
const TAB_STEP = 0.3

/** 長條形、下緣半圓的大瓦片 */
const tabGeo = (() => {
  const w = TAB_W * 0.47
  const s = new THREE.Shape()
  s.moveTo(-w, 0.04)
  s.lineTo(w, 0.04)
  s.lineTo(w, -(TAB_L - w))
  s.absarc(0, -(TAB_L - w), w, 0, -Math.PI, true)
  s.lineTo(-w, 0.04)
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.035, bevelEnabled: true, bevelSize: 0.025, bevelThickness: 0.025, bevelSegments: 3, curveSegments: 14 })
  return g
})()

const ROWS = Math.floor((ROOF_LEN - 0.1) / TAB_STEP)

function ShingleRows({ side, mats }: { side: number; mats: THREE.Material[] }) {
  const pink = useRef<THREE.InstancedMesh>(null!)
  const lilac = useRef<THREE.InstancedMesh>(null!)
  const counts = useMemo(() => {
    const c = [0, 0]
    for (let r = 0; r < ROWS; r++) c[r % 2] += r % 2 ? 7 : 6
    return c
  }, [])
  useLayoutEffect(() => {
    const m = new THREE.Matrix4()
    const basis = new THREE.Matrix4()
    const q = new THREE.Quaternion()
    const uAxis = new THREE.Vector3(0, 0, -side)
    const idx = [0, 0]
    for (let r = 0; r < ROWS; r++) {
      const f = roofFrame(0.06 + r * TAB_STEP, side)
      // 越靠屋脊的那排疊在越上面
      const lift = 0.02 + (ROWS - r) * 0.018
      basis.makeBasis(uAxis, f.tan.clone().negate(), f.nrm)
      q.setFromRotationMatrix(basis)
      const n = r % 2 ? 7 : 6
      for (let c = 0; c < n; c++) {
        let z = -ROOF_D / 2 + TAB_W * (c + (r % 2 ? 0 : 0.5))
        z = THREE.MathUtils.clamp(z, -ROOF_D / 2 + TAB_W * 0.4, ROOF_D / 2 - TAB_W * 0.4)
        const pos = f.pos.clone().addScaledVector(f.nrm, lift).setZ(z)
        m.compose(pos, q, new THREE.Vector3(1, 1, 1))
        ;(r % 2 ? lilac : pink).current.setMatrixAt(idx[r % 2]++, m)
      }
    }
    pink.current.instanceMatrix.needsUpdate = true
    lilac.current.instanceMatrix.needsUpdate = true
  }, [side])
  return (
    <>
      <instancedMesh ref={pink} args={[tabGeo, mats[0], counts[0]]} />
      <instancedMesh ref={lilac} args={[tabGeo, mats[1], counts[1]]} />
    </>
  )
}

/* ---------------- 小屋 ---------------- */

const bulbGeo = new THREE.IcosahedronGeometry(1, 2)
const stoneGeo = new THREE.IcosahedronGeometry(1, 2)
const ringGeo = new THREE.TorusGeometry(1, 0.17, 10, 32)
const discGeo = new THREE.CylinderGeometry(1, 1, 1, 32)
discGeo.rotateX(Math.PI / 2)

/** 圓形窗戶：白框 + 發光玻璃 + 十字窗格 */
function RoundWindow({ r, glass, box = true }: { r: number; glass: THREE.Material; box?: boolean }) {
  const frame = flatMat('#fff6ee')
  return (
    <group>
      <mesh geometry={discGeo} material={glass} scale={[r * 0.9, r * 0.9, 0.04]} />
      <mesh geometry={ringGeo} material={frame} position={[0, 0, 0.03]} scale={[r, r, r]} />
      <mesh material={frame} position={[0, 0, 0.035]}>
        <boxGeometry args={[0.03, r * 1.8, 0.03]} />
      </mesh>
      <mesh material={frame} position={[0, 0, 0.035]}>
        <boxGeometry args={[r * 1.8, 0.03, 0.03]} />
      </mesh>
      {box && (
        <>
          <RoundedBox args={[r * 2.2, 0.12, 0.16]} radius={0.04} smoothness={2} material={flatMat('#f3b4c6')} position={[0, -r - 0.07, 0.08]} />
          {[-0.6, -0.2, 0.2, 0.6].map((fx, i) => (
            <mesh key={fx} geometry={bulbGeo} material={flatMat(['#ff9ec0', '#d9c6ff', '#fff6ee', '#ffc2d6'][i])} position={[fx * r * 1.6, -r + 0.02, 0.1]} scale={0.055} />
          ))}
        </>
      )}
    </group>
  )
}

/** 奶油色童話小屋：上寬下窄、彎彎屋頂、長條瓦片、橢圓拱門、圓窗、串燈 */
export function Cabin() {
  const { hovered, handlers } = useHover()
  const { ref, trigger } = useJelly(hovered, 0.12, 1.04)
  const light = useRef<THREE.PointLight>(null!)
  const door = useRef<THREE.Group>(null!)
  const doorway = useMemo(() => new THREE.MeshStandardMaterial({ color: '#6b4a5a', emissive: new THREE.Color('#ffc98a'), emissiveIntensity: 0.4 }), [])
  const flicker = useRef(100)
  const heartTimer = useRef(0)
  const glowGlass = useMemo(() => new THREE.MeshStandardMaterial({ color: '#fff0c4', emissive: new THREE.Color('#ffc96b'), emissiveIntensity: 0.2 }), [])
  const bulbMat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#fff6d8', emissive: new THREE.Color('#ffd98a'), emissiveIntensity: 0.6, toneMapped: false }), [])
  const wallMat = useMemo(() => glowMat('#fbe9d4', 0.9), [])
  const roofMat = useMemo(() => glowMat('#f3a6c6', 0.7), [])
  const trimMat = useMemo(() => glowMat('#ef94b9', 0.6), [])
  const tileMats = useMemo(() => [glowMat('#f7b3cf', 0.55), glowMat('#c8b4f0', 0.55)], [])
  useGlow([wallMat, roofMat, trimMat, ...tileMats], hovered, 0.18)

  const geo = useMemo(
    () => ({
      wall: wallGeometry(),
      gable: gableGeometry(),
      slabs: [roofSlabGeometry(-1), roofSlabGeometry(1)],
      trims: [trimGeometry(ROOF_D / 2 + 0.02), trimGeometry(-ROOF_D / 2 - 0.02)],
      door: ovalArchGeometry(0.56, 1.0, 0.06),
      frame: ovalArchGeometry(0.74, 1.12, 0.04),
      hole: ovalArchGeometry(0.56, 1.0, 0.02),
      heart: heartGeometry(0.1, 0.03),
    }),
    [],
  )
  const y = groundHeight(CABIN.x, CABIN.z) - 0.08

  // 四條傾斜的牆角圓邊，讓牆身更像黏土
  const edges = useMemo(
    () =>
      [
        [-1, -1],
        [1, -1],
        [-1, 1],
        [1, 1],
      ].map(([sx, sz]) => {
        const a = new THREE.Vector3((sx * WB) / 2, BASE, (sz * DB) / 2)
        const b = new THREE.Vector3((sx * WT) / 2, WALL_TOP, (sz * DT) / 2)
        const dir = b.clone().sub(a)
        const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize())
        return { mid: a.add(b).multiplyScalar(0.5), q, len: dir.length() }
      }),
    [],
  )

  // 串燈：沿著前後屋簷飾邊下方
  const bulbs = useMemo(() => {
    const list: [number, number, number][] = []
    for (const z of [ROOF_D / 2 + 0.02, -ROOF_D / 2 - 0.02]) {
      for (const side of [-1, 1]) {
        const n = 9
        for (let i = 0; i < n; i++) {
          const f = roofFrame(((i + 0.5) / n) * ROOF_LEN, side)
          const p = f.pos.clone().addScaledVector(f.nrm, -ROOF_T - 0.07 - (i % 2) * 0.03)
          list.push([p.x, p.y, z])
        }
      }
    }
    return list
  }, [])

  useFrame(({ clock }, dt) => {
    doors.outdoor.value = THREE.MathUtils.damp(doors.outdoor.value, doors.outdoor.target, 6, dt)
    door.current.rotation.y = -doors.outdoor.value * 1.5
    doorway.emissiveIntensity = 0.3 + sceneState.nums.glow * 0.8
    flicker.current += dt
    const f = flicker.current
    const pulse = f < 1.2 ? 1 + 2.4 * Math.exp(-f * 3.5) * (0.5 + 0.5 * Math.sin(f * 38)) : 1
    const t = clock.elapsedTime
    const breathe = 1 + Math.sin(t * 2.3) * 0.04 + Math.sin(t * 7.1) * 0.02
    const g = sceneState.nums.glow
    glowGlass.emissiveIntensity = (0.35 + g * 1.6) * pulse * breathe
    bulbMat.emissiveIntensity = (0.7 + g * 1.6) * (1 + Math.sin(t * 3) * 0.12) * pulse
    light.current.intensity = (g * 4.5 + (pulse - 1) * 5) * breathe

    heartTimer.current -= dt
    if (heartTimer.current <= 0) {
      heartTimer.current = 2.2 + Math.random() * 1.5
      const top = ref.current.localToWorld(CHIMNEY.clone().add(new THREE.Vector3(0, 0.25, 0)))
      emitParticles({ kind: 'heart', position: top, count: 1, colors: ['#ffb3cb', '#ff9ec0', '#e8c8ff'], speed: 0.15, upward: 0.9, drag: 0.6, life: 3, size: 0.22, spread: 0.05 })
    }
  })

  const onClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation()
    if (!isTap(e)) return
    trigger()
    flicker.current = 0
    const top = ref.current.localToWorld(CHIMNEY.clone().add(new THREE.Vector3(0, 0.15, 0)))
    for (let i = 0; i < 12; i++) {
      const heart = i % 2 === 0
      emitParticles({
        kind: heart ? 'heart' : 'star',
        position: top,
        count: 1,
        colors: heart ? ['#ff6f9c', '#ff94b8', '#ffb3cb'] : ['#ffe066', '#fff1a8', '#ffc94d'],
        speed: 0.45,
        upward: 2.2,
        drag: 0.9,
        life: 2.2,
        size: heart ? 0.26 : 0.3,
        spread: 0.08,
        delay: i * 0.09,
      })
    }
    enterCabin()
  }

  const brick = flatMat('#f0d2bb')
  const plankLines = [-0.18, -0.09, 0, 0.09, 0.18]

  return (
    <group position={[CABIN.x, y, CABIN.z]} rotation={[0, CABIN.rot, 0]}>
      <group ref={ref} onClick={onClick} {...handlers}>
        <HoverLabel show={hovered} icon="🏠" text="溫馨小木屋" y={4.1} />
        {/* 地基 */}
        <RoundedBox args={[WB + 0.24, BASE, DB + 0.24]} radius={0.07} smoothness={3} material={flatMat('#e8d6e8')} position={[0, BASE / 2, 0]} />
        {/* 上寬下窄的牆身 + 圓圓的牆角 */}
        <mesh geometry={geo.wall} material={wallMat} />
        {edges.map((e, i) => (
          <mesh key={i} material={wallMat} position={e.mid} quaternion={e.q}>
            <capsuleGeometry args={[0.055, e.len, 4, 10]} />
          </mesh>
        ))}
        <mesh geometry={geo.gable} material={wallMat} />

        {/* 彎彎的屋頂 + 長條圓頭瓦片 */}
        {[-1, 1].map((side, i) => (
          <group key={side}>
            <mesh geometry={geo.slabs[i]} material={roofMat} />
            <ShingleRows side={side} mats={tileMats} />
          </group>
        ))}
        {geo.trims.map((g, i) => (
          <mesh key={i} geometry={g} material={trimMat} />
        ))}
        <mesh material={trimMat} position={[0, RIDGE_Y + 0.05, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <capsuleGeometry args={[0.12, ROOF_D, 4, 12]} />
        </mesh>

        {/* 串燈 */}
        {bulbs.map((p, i) => (
          <mesh key={i} geometry={bulbGeo} material={bulbMat} position={p} scale={0.036} />
        ))}

        {/* 石頭煙囪（微微歪一邊） */}
        <group position={[CHIMNEY.x, CHIMNEY_BOTTOM, CHIMNEY.z]} rotation={[0, 0, -0.07]}>
          <RoundedBox args={[0.38, CHIMNEY.y - CHIMNEY_BOTTOM, 0.38]} radius={0.06} smoothness={2} material={flatMat('#d6cbc8')} position={[0, (CHIMNEY.y - CHIMNEY_BOTTOM) / 2, 0]} />
          {[
            [0.1, 0.9, 0.2, 0],
            [-0.08, 0.68, 0.2, 0],
            [0.08, 0.46, 0.2, 0],
            [0.2, 0.78, -0.04, 1],
            [0.2, 0.55, 0.08, 1],
          ].map(([sx, sy, sz, rot], i) => (
            <RoundedBox
              key={i}
              args={[0.17, 0.1, 0.04]}
              radius={0.02}
              smoothness={2}
              material={flatMat(i % 2 ? '#e8dfdc' : '#c4b8b5')}
              position={[sx, sy, sz]}
              rotation={[0, rot ? Math.PI / 2 : 0, 0]}
            />
          ))}
          <RoundedBox args={[0.48, 0.13, 0.48]} radius={0.05} smoothness={2} material={flatMat('#e3dad7')} position={[0, CHIMNEY.y - CHIMNEY_BOTTOM, 0]} />
        </group>

        {/* 前牆（跟著牆面往外傾） */}
        <group position={[0, BASE, DB / 2]} rotation={[LEAN_FRONT, 0, 0]}>
          {/* 橢圓拱門：蜜桃色門框 + 粉藍門板 + 大愛心窗 */}
          <mesh geometry={geo.frame} material={flatMat('#f2b9a3')} position={[0, -0.02, 0.01]} />
          <mesh geometry={geo.hole} material={doorway} position={[0, 0, 0.035]} />
          <group ref={door} position={[-0.28, 0, 0.075]}>
            <mesh geometry={geo.door} material={flatMat('#b4c3f2', 0.6)} position={[0.28, 0, 0]} />
            {/* 直線木紋 */}
            {plankLines.map((lx) => {
              const r = 0.28
              const ry = r * 1.15
              const top = 1.0 - ry + ry * Math.sqrt(1 - (lx / r) ** 2) - 0.07
              return (
                <mesh key={lx} material={flatMat('#9fb0e4')} position={[0.28 + lx, top / 2 + 0.03, 0.05]}>
                  <boxGeometry args={[0.014, top - 0.06, 0.012]} />
                </mesh>
              )
            })}
            <mesh geometry={geo.heart} material={glowGlass} position={[0.28, 0.72, 0.055]} />
            <mesh material={flatMat('#f2b9a3', 0.4)} position={[0.47, 0.45, 0.07]}>
              <sphereGeometry args={[0.04, 14, 10]} />
            </mesh>
          </group>
          {/* 圓窗 */}
          {[-0.66, 0.66].map((wx) => (
            <group key={wx} position={[wx, 1.15, 0.02]}>
              <RoundWindow r={0.22} glass={glowGlass} />
            </group>
          ))}
          {/* 小石磚 */}
          {[
            [-0.62, 0.3, 0.15],
            [-0.45, 0.18, 0.11],
            [0.58, 0.32, 0.13],
            [-0.85, 1.55, 0.13],
            [0.86, 1.6, 0.12],
          ].map(([bx, by, bw], i) => (
            <RoundedBox key={i} args={[bw, 0.08, 0.04]} radius={0.02} smoothness={2} material={brick} position={[bx, by, 0.005]} />
          ))}
        </group>

        {/* 後牆的小石磚 */}
        <group position={[0, BASE, -DB / 2]} rotation={[0, Math.PI, 0]}>
          <group rotation={[LEAN_FRONT, 0, 0]}>
            {[
              [0.45, 0.5, 0.14],
              [-0.5, 1.2, 0.15],
              [0.1, 1.5, 0.12],
            ].map(([bx, by, bw], i) => (
              <RoundedBox key={i} args={[bw, 0.08, 0.04]} radius={0.02} smoothness={2} material={brick} position={[bx, by, 0.005]} />
            ))}
          </group>
        </group>

        {/* 左右兩側的大圓窗 */}
        {[-1, 1].map((side) => (
          <group key={side} position={[(side * WB) / 2, BASE, 0]} rotation={[0, (side * Math.PI) / 2, 0]}>
            <group rotation={[LEAN_SIDE, 0, 0]}>
              <group position={[0, 1.05, 0.02]}>
                <RoundWindow r={0.27} glass={glowGlass} />
              </group>
            </group>
          </group>
        ))}

        {/* 山牆圓窗 */}
        <group position={[0, WALL_TOP + 0.5, DT / 2 + 0.01]}>
          <RoundWindow r={0.24} glass={glowGlass} />
        </group>

        {/* 門前台階 */}
        <RoundedBox args={[0.82, 0.1, 0.34]} radius={0.04} smoothness={2} material={flatMat('#efe2ee')} position={[0, 0.06, DB / 2 + 0.3]} />
        {[
          [-0.5, 0.06],
          [0.52, 0.05],
        ].map(([sx, sy], i) => (
          <mesh key={i} geometry={stoneGeo} material={flatMat(i ? '#d9c6ff' : '#f6c9d9')} position={[sx, sy, DB / 2 + 0.2]} scale={[0.09, 0.07, 0.08]} />
        ))}
      </group>
      <pointLight ref={light} position={[0, 1.0, DB / 2 + 0.9]} color="#ffc98a" distance={7} decay={2} />
      <Smoke />
    </group>
  )
}
