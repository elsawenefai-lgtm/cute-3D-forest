import { useMemo, useRef } from 'react'
import { useFrame, type ThreeEvent } from '@react-three/fiber'
import * as THREE from 'three'
import { ISLAND_RADIUS, flatMat, glowMat, groundHeight, seeded } from '../lib/terrain'
import { isTap, useGlow, useHover, useJelly } from '../lib/interaction'
import { sceneState } from '../lib/state'
import { showToast } from '../lib/store'
import { PIER, RIVER, RIVER_HALF, WINDMILL, pierPoint } from '../lib/islandLayout'
import { emitParticles } from './Particles'

const WOOD = '#d9a06a'
const WOOD_DARK = '#b97d4b'
const WOOD_LIGHT = '#e6b582'

/* ================================================================== */
/*  風車屋                                                             */
/* ================================================================== */

const TOWER_H = 2.3
/** 塔身半徑：底部寬、往上收，中間微微鼓起 */
const towerR = (y: number) => 0.95 - 0.27 * (y / TOWER_H) + 0.04 * Math.sin((y / TOWER_H) * Math.PI)

const towerGeo = new THREE.LatheGeometry(
  Array.from({ length: 13 }, (_, i) => {
    const y = (i / 12) * TOWER_H
    return new THREE.Vector2(towerR(y), y)
  }),
  48,
)
/** 圓圓的粉紅色尖頂 */
const capGeo = new THREE.LatheGeometry(
  [
    [0.001, 1.05],
    [0.14, 1.0],
    [0.36, 0.84],
    [0.58, 0.58],
    [0.76, 0.3],
    [0.86, 0.1],
    [0.88, 0.0],
    [0.8, -0.04],
    [0.001, -0.04],
  ].map(([r, y]) => new THREE.Vector2(r, y)),
  48,
)
const stoneGeo = new THREE.SphereGeometry(1, 14, 8)
const ballGeo = new THREE.SphereGeometry(1, 16, 10)

/** 拱形門 / 窗的外框形狀 */
function archShape(w: number, h: number) {
  const s = new THREE.Shape()
  const r = w / 2
  s.moveTo(-r, 0)
  s.lineTo(-r, h - r)
  s.absarc(0, h - r, r, Math.PI, 0, true)
  s.lineTo(r, 0)
  s.lineTo(-r, 0)
  return s
}
const doorGeo = new THREE.ExtrudeGeometry(archShape(0.46, 0.74), { depth: 0.05, bevelEnabled: true, bevelSize: 0.015, bevelThickness: 0.015, bevelSegments: 2, curveSegments: 16 })
const doorFrameGeo = new THREE.ExtrudeGeometry(archShape(0.58, 0.84), { depth: 0.04, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 2, curveSegments: 16 })
const winGeo = new THREE.ExtrudeGeometry(archShape(0.24, 0.32), { depth: 0.03, bevelEnabled: false, curveSegments: 12 })
const winFrameGeo = new THREE.ExtrudeGeometry(archShape(0.32, 0.4), { depth: 0.03, bevelEnabled: true, bevelSize: 0.015, bevelThickness: 0.015, bevelSegments: 2, curveSegments: 12 })

/** 一片風車葉：木頭長桿 + 格子窗一樣的米白色帆面 */
function Sail() {
  const len = 1.6
  const w = 0.52
  const start = 0.32
  const bars = [0, 1, 2, 3]
  return (
    <group>
      <mesh material={flatMat(WOOD_DARK)} position={[0, len / 2 + 0.05, 0]}>
        <boxGeometry args={[0.07, len + 0.1, 0.06]} />
      </mesh>
      {/* 帆面 */}
      <mesh material={flatMat('#fbf1dc', 0.9)} position={[w / 2 + 0.02, start + (len - start) / 2, -0.012]}>
        <boxGeometry args={[w, len - start, 0.02]} />
      </mesh>
      {/* 外框 */}
      <mesh material={flatMat(WOOD)} position={[w + 0.03, start + (len - start) / 2, 0.01]}>
        <boxGeometry args={[0.05, len - start + 0.04, 0.045]} />
      </mesh>
      <mesh material={flatMat(WOOD)} position={[w / 2 + 0.02, (start + len) / 2, 0.01]}>
        <boxGeometry args={[0.035, len - start, 0.035]} />
      </mesh>
      {bars.map((i) => (
        <mesh key={i} material={flatMat(WOOD)} position={[w / 2 + 0.02, start + ((len - start) * i) / 3, 0.01]}>
          <boxGeometry args={[w + 0.06, 0.045, 0.045]} />
        </mesh>
      ))}
    </group>
  )
}

export function Windmill() {
  const ref = useRef<THREE.Group>(null!)
  const sails = useRef<THREE.Group>(null!)
  const spin = useRef({ speed: 0.55, boost: 0 })
  const { hovered, handlers } = useHover()
  const { ref: jelly, trigger } = useJelly(hovered, 0.12, 1.03)
  const wallMat = useMemo(() => glowMat('#f8eedf', 0.9), [])
  const roofMat = useMemo(() => glowMat('#f4a3bb', 0.7), [])
  const winMat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#ffe7a8', emissive: new THREE.Color('#ffc86b'), emissiveIntensity: 0.3, roughness: 0.4 }), [])
  useGlow([wallMat, roofMat], hovered, 0.15)
  const y = groundHeight(WINDMILL.x, WINDMILL.z)

  // 塔身上一顆顆的石頭紋路
  const stones = useMemo(() => {
    const rnd = seeded(77)
    const list: { a: number; y: number; s: number; c: string }[] = []
    for (let i = 0; i < 22; i++) {
      const a = rnd() * Math.PI * 2
      const yy = 0.15 + rnd() * (TOWER_H - 0.35)
      // 避開門和窗
      const front = Math.abs(Math.atan2(Math.sin(a), Math.cos(a)))
      if (front < 0.45 && yy < 1.0) continue
      if (front < 0.32 && yy > 1.25 && yy < 1.85) continue
      list.push({ a, y: yy, s: 0.07 + rnd() * 0.06, c: rnd() > 0.5 ? '#ecdcc6' : '#e4d0b8' })
    }
    return list
  }, [])

  useFrame((_, dt) => {
    const st = spin.current
    st.boost = THREE.MathUtils.damp(st.boost, 0, 0.9, dt)
    sails.current.rotation.z -= (st.speed + st.boost) * dt
    winMat.emissiveIntensity = 0.25 + sceneState.nums.glow * 1.3
  })

  const onClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation()
    if (!isTap(e)) return
    trigger()
    spin.current.boost = 7
    const p = new THREE.Vector3()
    sails.current.getWorldPosition(p)
    emitParticles({ kind: 'leaf', position: p, count: 14, colors: ['#fbf1dc', '#ffd6e4', '#c8ecb0', '#ffffff'], speed: 2.2, upward: 1.2, gravity: 1, drag: 1.4, life: 2.6, size: 0.2, spread: 1.2, sway: 1.4 })
    showToast('🌾 風車呼呼地轉起來了～')
  }

  return (
    <group ref={ref} position={[WINDMILL.x, y - 0.05, WINDMILL.z]} rotation={[0, WINDMILL.rot, 0]} onClick={onClick} {...handlers}>
      <group ref={jelly}>
        {/* 石頭底座 */}
        <mesh material={flatMat('#dccab4', 0.95)} position={[0, 0.08, 0]}>
          <cylinderGeometry args={[1.02, 1.08, 0.2, 40]} />
        </mesh>
        <mesh geometry={towerGeo} material={wallMat} />
        {stones.map((s, i) => {
          const r = towerR(s.y) + 0.005
          return (
            <mesh key={i} geometry={stoneGeo} material={flatMat(s.c, 0.95)} position={[Math.sin(s.a) * r, s.y, Math.cos(s.a) * r]} rotation={[0, s.a, 0]} scale={[s.s * 1.5, s.s, s.s * 0.35]} />
          )
        })}
        {/* 拱形木門 */}
        <group position={[0, 0.12, towerR(0.4) - 0.04]}>
          <mesh geometry={doorFrameGeo} material={flatMat('#e8d6bf')} position={[0, -0.02, -0.02]} />
          <mesh geometry={doorGeo} material={flatMat(WOOD)} position={[0, 0, 0.02]} />
          {[-0.11, 0, 0.11].map((x) => (
            <mesh key={x} material={flatMat(WOOD_DARK)} position={[x, 0.33, 0.09]}>
              <boxGeometry args={[0.012, 0.6, 0.01]} />
            </mesh>
          ))}
          <mesh geometry={ballGeo} material={flatMat('#f2c14e', 0.4)} position={[0.14, 0.33, 0.1]} scale={0.03} />
        </group>
        {/* 窗戶：正面一扇、兩側各一扇 */}
        {[
          { a: 0, y: 1.42 },
          { a: 1.4, y: 1.0 },
          { a: -1.5, y: 1.55 },
        ].map((w, i) => {
          const r = towerR(w.y + 0.15) - 0.03
          return (
            <group key={i} position={[Math.sin(w.a) * r, w.y, Math.cos(w.a) * r]} rotation={[0, w.a, 0]}>
              <mesh geometry={winFrameGeo} material={flatMat(WOOD)} position={[0, -0.04, 0]} />
              <mesh geometry={winGeo} material={winMat} position={[0, 0, 0.03]} />
              <mesh material={flatMat(WOOD)} position={[0, 0.15, 0.065]}>
                <boxGeometry args={[0.02, 0.3, 0.01]} />
              </mesh>
            </group>
          )
        })}
        {/* 粉紅尖頂 */}
        <group position={[0, TOWER_H, 0]}>
          <mesh geometry={capGeo} material={roofMat} />
          <mesh material={flatMat('#ec8eaa', 0.7)} position={[0, 0.0, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.86, 0.05, 10, 48]} />
          </mesh>
          <mesh geometry={ballGeo} material={flatMat('#ffd76a', 0.5)} position={[0, 1.08, 0]} scale={0.09} />
        </group>
        {/* 轉軸 + 四片風車葉 */}
        <group position={[0, TOWER_H + 0.42, 0.62]}>
          <mesh material={flatMat(WOOD_DARK)} rotation={[Math.PI / 2, 0, 0]} position={[0, 0, 0.12]}>
            <cylinderGeometry args={[0.06, 0.07, 0.36, 12]} />
          </mesh>
          <group ref={sails} position={[0, 0, 0.32]}>
            <mesh geometry={ballGeo} material={flatMat(WOOD)} scale={[0.13, 0.13, 0.1]} />
            {[0, 1, 2, 3].map((i) => (
              <group key={i} rotation={[0, 0, (i * Math.PI) / 2 + 0.3]}>
                <Sail />
              </group>
            ))}
          </group>
        </group>
      </group>
    </group>
  )
}

/* ================================================================== */
/*  小河 + 瀑布                                                       */
/* ================================================================== */

/** 流動的水紋貼圖：淡藍底 + 一條條白色水波 */
function flowTexture(seed: number) {
  const c = document.createElement('canvas')
  c.width = 128
  c.height = 256
  const ctx = c.getContext('2d')!
  const grad = ctx.createLinearGradient(0, 0, 128, 0)
  grad.addColorStop(0, '#d6f4ff')
  grad.addColorStop(0.18, '#8fd6f2')
  grad.addColorStop(0.5, '#7fcdef')
  grad.addColorStop(0.82, '#8fd6f2')
  grad.addColorStop(1, '#d6f4ff')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, 128, 256)
  const rnd = seeded(seed)
  for (let i = 0; i < 26; i++) {
    const x = 10 + rnd() * 108
    const y = rnd() * 256
    const w = 3 + rnd() * 4
    const h = 18 + rnd() * 46
    ctx.fillStyle = `rgba(255,255,255,${0.35 + rnd() * 0.5})`
    for (const dy of [-256, 0, 256]) {
      ctx.beginPath()
      ctx.roundRect(x - w / 2, y + dy, w, h, w / 2)
      ctx.fill()
    }
  }
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.anisotropy = 4
  return t
}

/** 沿著一條 3D 中心線做出帶狀網格；side 是每個點的橫向方向，v 依長度遞增讓貼圖順著流 */
function ribbon(points: THREE.Vector3[], sides: THREE.Vector3[], widths: number[], vScale: number) {
  const pos: number[] = []
  const uv: number[] = []
  const idx: number[] = []
  let v = 0
  points.forEach((p, i) => {
    if (i > 0) v += p.distanceTo(points[i - 1]) / vScale
    const s = sides[i]
    const w = widths[i]
    pos.push(p.x - s.x * w, p.y - s.y * w, p.z - s.z * w, p.x + s.x * w, p.y + s.y * w, p.z + s.z * w)
    uv.push(0, v, 1, v)
    if (i > 0) {
      const a = (i - 1) * 2
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2)
    }
  })
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

const WATER_LIFT = 0.085

export function River() {
  const { riverGeo, fallGeo, foam, pool, stones, steps, mist } = useMemo(() => {
    const curve = new THREE.CatmullRomCurve3(RIVER.map(([x, z]) => new THREE.Vector3(x, 0, z)))
    const pts: THREE.Vector3[] = []
    const sides: THREE.Vector3[] = []
    const widths: number[] = []
    const N = 90
    let last = new THREE.Vector3()
    let lastDir = new THREE.Vector3(0, 0, 1)
    for (let i = 0; i <= N; i++) {
      const t = i / N
      const p = curve.getPointAt(t)
      if (Math.hypot(p.x, p.z) > ISLAND_RADIUS - 0.08) break
      const tan = curve.getTangentAt(t)
      tan.y = 0
      tan.normalize()
      p.y = groundHeight(p.x, p.z) + WATER_LIFT
      pts.push(p)
      sides.push(new THREE.Vector3(-tan.z, 0, tan.x))
      widths.push(RIVER_HALF * (0.62 + 0.38 * Math.min(1, t * 3)) * 0.92)
      last = p
      lastDir = tan
    }
    const riverGeo = ribbon(pts, sides, widths, 1.1)

    // 瀑布：從河道盡頭往外流過草地邊緣，再直直落進雲海
    const radial = new THREE.Vector3(last.x, 0, last.z).normalize()
    const out = lastDir.clone().add(radial).normalize()
    const side = new THREE.Vector3(-out.z, 0, out.x)
    const w0 = widths[widths.length - 1]
    const fall: [number, number, number][] = [
      [0, 0, w0],
      [0.22, -0.01, w0 * 1.02],
      [0.42, -0.07, w0 * 1.05],
      [0.58, -0.22, w0 * 1.08],
      [0.68, -0.5, w0 * 1.12],
      [0.74, -0.95, w0 * 1.16],
      [0.78, -1.7, w0 * 1.22],
      [0.8, -2.8, w0 * 1.3],
      [0.81, -4.4, w0 * 1.4],
    ]
    const fPts = fall.map(([d, dy]) => last.clone().addScaledVector(out, d).add(new THREE.Vector3(0, dy, 0)))
    const fallGeo = ribbon(
      fPts,
      fPts.map(() => side),
      fall.map((f) => f[2]),
      1.1,
    )
    const lip = last.clone().addScaledVector(out, 0.5).add(new THREE.Vector3(0, -0.12, 0))
    const foam = [-0.2, 0, 0.2].map((o) => lip.clone().addScaledVector(side, o))
    const bottom = last.clone().addScaledVector(out, 0.85).add(new THREE.Vector3(0, -3.9, 0))
    const mist = [
      { p: bottom.clone().addScaledVector(side, -0.35), s: 0.55 },
      { p: bottom.clone().addScaledVector(side, 0.4).add(new THREE.Vector3(0, 0.1, 0)), s: 0.5 },
      { p: bottom.clone().addScaledVector(out, 0.35).add(new THREE.Vector3(0, -0.2, 0)), s: 0.7 },
      { p: bottom.clone().addScaledVector(out, -0.2).add(new THREE.Vector3(0, -0.35, 0)), s: 0.6 },
    ]

    // 源頭的小泉水池與一圈石頭
    const [sx, sz] = RIVER[0]
    const pool = new THREE.Vector3(sx, groundHeight(sx, sz) + WATER_LIFT, sz)
    const down = Math.atan2(RIVER[1][1] - sz, RIVER[1][0] - sx)
    const rnd = seeded(41)
    const stones: { x: number; y: number; z: number; s: number; c: string; r: number }[] = []
    for (let i = 0; i < 9; i++) {
      const a = down + 0.75 + (i / 8) * (Math.PI * 2 - 1.5)
      const r = 0.46 + rnd() * 0.06
      const x = sx + Math.cos(a) * r
      const z = sz + Math.sin(a) * r
      stones.push({ x, y: groundHeight(x, z), z, s: 0.1 + rnd() * 0.07, c: ['#e6dde8', '#d9cfe0', '#efe6e2'][i % 3], r: rnd() * 3 })
    }
    // 過河的踏腳石
    const mid = curve.getPointAt(0.45)
    const mt = curve.getTangentAt(0.45)
    const mn = new THREE.Vector3(-mt.z, 0, mt.x).normalize()
    const steps = [-0.42, -0.14, 0.14, 0.42].map((o, i) => {
      const x = mid.x + mn.x * o + mt.x * (i % 2 ? 0.06 : -0.05)
      const z = mid.z + mn.z * o + mt.z * (i % 2 ? 0.06 : -0.05)
      return { x, z, y: Math.max(groundHeight(x, z), groundHeight(mid.x, mid.z) + WATER_LIFT) + 0.01, r: i * 1.3 }
    })
    return { riverGeo, fallGeo, foam, pool, stones, steps, mist }
  }, [])

  const { riverMat, fallMat } = useMemo(() => {
    const make = (seed: number) =>
      new THREE.MeshStandardMaterial({
        map: flowTexture(seed),
        roughness: 0.25,
        metalness: 0,
        emissive: new THREE.Color('#9fdcff'),
        emissiveIntensity: 0.18,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.95,
      })
    return { riverMat: make(5), fallMat: make(9) }
  }, [])
  const mistRefs = useRef<THREE.Mesh[]>([])
  const foamRefs = useRef<THREE.Mesh[]>([])

  useFrame(({ clock }, dt) => {
    riverMat.map!.offset.y -= dt * 0.45
    fallMat.map!.offset.y -= dt * 1.5
    const t = clock.elapsedTime
    mistRefs.current.forEach((m, i) => {
      const k = 1 + Math.sin(t * 2 + i * 1.7) * 0.08
      m.scale.setScalar(mist[i].s * k)
    })
    foamRefs.current.forEach((m, i) => {
      m.scale.setScalar(0.07 + Math.abs(Math.sin(t * 5 + i * 2)) * 0.05)
    })
  })

  const { hovered, handlers } = useHover()
  useGlow([riverMat, fallMat], hovered, 0.4)
  const onClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation()
    if (!isTap(e)) return
    emitParticles({ kind: 'ball', position: e.point.clone(), count: 10, colors: ['#bfeaff', '#ffffff', '#8fd6f2'], speed: 0.9, upward: 2, gravity: 6, life: 0.9, size: 0.09, spread: 0.15 })
    showToast('💧 小河的水好清涼～')
  }

  return (
    <group>
      <mesh geometry={riverGeo} material={riverMat} receiveShadow onClick={onClick} {...handlers} />
      <mesh geometry={fallGeo} material={fallMat} onClick={onClick} {...handlers} />
      {/* 泉水池 */}
      <mesh material={riverMat} position={pool} rotation={[-Math.PI / 2, 0, 0]} onClick={onClick} {...handlers}>
        <circleGeometry args={[0.4, 28]} />
      </mesh>
      {stones.map((s, i) => (
        <mesh key={i} geometry={stoneGeo} material={flatMat(s.c, 0.9)} position={[s.x, s.y + s.s * 0.3, s.z]} rotation={[0, s.r, 0]} scale={[s.s * 1.3, s.s * 0.8, s.s]} castShadow />
      ))}
      {steps.map((s, i) => (
        <mesh key={i} geometry={stoneGeo} material={flatMat('#e9e1ea', 0.9)} position={[s.x, s.y, s.z]} rotation={[0, s.r, 0]} scale={[0.15, 0.05, 0.12]} castShadow receiveShadow />
      ))}
      {/* 瀑布邊緣的白色水花與底下的水霧 */}
      {foam.map((f, i) => (
        <mesh
          key={i}
          ref={(m) => {
            if (m) foamRefs.current[i] = m
          }}
          geometry={ballGeo}
          material={flatMat('#ffffff', 0.6)}
          position={f}
        />
      ))}
      {mist.map((m, i) => (
        <mesh
          key={i}
          ref={(r) => {
            if (r) mistRefs.current[i] = r
          }}
          geometry={ballGeo}
          material={flatMat('#ffffff', 1)}
          position={m.p}
          scale={m.s}
        />
      ))}
    </group>
  )
}

/* ================================================================== */
/*  木棧道 + 小燈                                                     */
/* ================================================================== */

function Lantern({ height = 0.75, lightOn = false }: { height?: number; lightOn?: boolean }) {
  const glass = useMemo(() => new THREE.MeshStandardMaterial({ color: '#fff1c2', emissive: new THREE.Color('#ffcc66'), emissiveIntensity: 0.5, roughness: 0.3 }), [])
  const light = useRef<THREE.PointLight>(null)
  const { ref: jelly, trigger } = useJelly(false, 0.3, 1)
  useFrame(({ clock }) => {
    const g = sceneState.nums.glow
    const flicker = 1 + Math.sin(clock.elapsedTime * 7.3) * 0.04
    glass.emissiveIntensity = (0.45 + g * 1.5) * flicker
    if (light.current) light.current.intensity = Math.max(0, g - 0.25) * 2.2 * flicker
  })
  const onClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation()
    if (!isTap(e)) return
    trigger()
    const p = new THREE.Vector3()
    jelly.current.getWorldPosition(p)
    p.y += height * 0.9
    emitParticles({ kind: 'star', position: p, count: 7, colors: ['#ffe066', '#fff4b8', '#ffffff'], speed: 0.7, upward: 1.4, life: 1.6, size: 0.18, spread: 0.2 })
  }
  return (
    <group ref={jelly} onClick={onClick}>
      <mesh material={flatMat(WOOD_DARK)} position={[0, height / 2, 0]}>
        <boxGeometry args={[0.09, height, 0.09]} />
      </mesh>
      <group position={[0, height + 0.02, 0]}>
        <mesh material={flatMat('#8d6a55')} position={[0, 0.01, 0]}>
          <boxGeometry args={[0.2, 0.03, 0.2]} />
        </mesh>
        <mesh material={glass} position={[0, 0.13, 0]}>
          <boxGeometry args={[0.15, 0.2, 0.15]} />
        </mesh>
        {[
          [-1, -1],
          [1, -1],
          [-1, 1],
          [1, 1],
        ].map(([x, z], i) => (
          <mesh key={i} material={flatMat('#8d6a55')} position={[x * 0.08, 0.13, z * 0.08]}>
            <boxGeometry args={[0.025, 0.22, 0.025]} />
          </mesh>
        ))}
        <mesh material={flatMat('#8d6a55')} position={[0, 0.3, 0]} rotation={[0, Math.PI / 4, 0]}>
          <coneGeometry args={[0.17, 0.14, 4]} />
        </mesh>
        <mesh geometry={ballGeo} material={flatMat('#8d6a55')} position={[0, 0.39, 0]} scale={0.03} />
        {lightOn && <pointLight ref={light} color="#ffcf7a" intensity={0} distance={3.2} decay={1.6} position={[0, 0.13, 0]} />}
      </group>
    </group>
  )
}

const PLANK_COLORS = [WOOD, WOOD_LIGHT, '#d39a63']

export function Pier({ onDeckClick }: { onDeckClick?: (x: number, z: number) => void }) {
  const root = useRef<THREE.Group>(null!)
  const { r0, r1, half, deckY } = PIER
  const planks = useMemo(() => {
    const rnd = seeded(23)
    const list: { u: number; c: string; ry: number; dy: number; w: number }[] = []
    for (let u = r0 + 0.12; u < r1 - 0.05; u += 0.25) {
      list.push({ u, c: PLANK_COLORS[Math.floor(rnd() * PLANK_COLORS.length)], ry: (rnd() - 0.5) * 0.05, dy: (rnd() - 0.5) * 0.012, w: half * 2 + (rnd() - 0.5) * 0.08 })
    }
    return list
  }, [r0, r1, half])
  const railStart = ISLAND_RADIUS - 0.4
  const railPosts = useMemo(() => {
    const list: number[] = []
    for (let u = railStart; u < r1 - 0.1; u += 0.75) list.push(u)
    list.push(r1 - 0.08)
    return list
  }, [r1])

  const onClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation()
    if (!isTap(e)) return
    const p = root.current.worldToLocal(e.point.clone())
    onDeckClick?.(p.x, p.z)
  }
  const { handlers } = useHover()

  return (
    <group ref={root}>
      <group position={[0, 0, 0]} rotation={[0, -PIER.angle, 0]}>
        {/* 木板 */}
        <group onClick={onClick} {...handlers}>
          {planks.map((p, i) => (
            <mesh key={i} material={flatMat(p.c)} position={[p.u, deckY - 0.035 + p.dy, 0]} rotation={[0, p.ry, 0]}>
              <boxGeometry args={[0.22, 0.07, p.w]} />
            </mesh>
          ))}
        </group>
        {/* 下方的橫樑 */}
        {[-1, 1].map((sd) => (
          <mesh key={sd} material={flatMat(WOOD_DARK)} position={[(r0 + r1) / 2 + 0.3, deckY - 0.11, sd * (half - 0.12)]}>
            <boxGeometry args={[r1 - r0 - 0.5, 0.09, 0.1]} />
          </mesh>
        ))}
        {/* 伸出邊緣的木樁（往下垂到半空中） */}
        {[ISLAND_RADIUS + 0.55, PIER.r1 - 0.15].map((u) =>
          [-1, 1].map((sd) => (
            <mesh key={`${u}${sd}`} material={flatMat(WOOD_DARK)} position={[u, deckY - 0.75, sd * (half - 0.04)]}>
              <boxGeometry args={[0.15, 1.5, 0.15]} />
            </mesh>
          )),
        )}
        {[ISLAND_RADIUS + 0.55, PIER.r1 - 0.15].map((u) => (
          <mesh key={u} material={flatMat(WOOD)} position={[u, deckY - 0.85, 0]} rotation={[0.85, 0, 0]}>
            <boxGeometry args={[0.07, 1.25, 0.07]} />
          </mesh>
        ))}
        {/* 欄杆 */}
        {[-1, 1].map((sd) => (
          <group key={sd}>
            {railPosts.map((u) => (
              <mesh key={u} material={flatMat(WOOD_DARK)} position={[u, deckY + 0.2, sd * (half - 0.03)]}>
                <boxGeometry args={[0.09, 0.42, 0.09]} />
              </mesh>
            ))}
            <mesh material={flatMat(WOOD_LIGHT)} position={[(railStart + r1) / 2 - 0.04, deckY + 0.4, sd * (half - 0.03)]}>
              <boxGeometry args={[r1 - railStart + 0.05, 0.06, 0.08]} />
            </mesh>
            <mesh material={flatMat(WOOD)} position={[(railStart + r1) / 2 - 0.04, deckY + 0.22, sd * (half - 0.03)]}>
              <boxGeometry args={[r1 - railStart, 0.04, 0.05]} />
            </mesh>
          </group>
        ))}
        <mesh material={flatMat(WOOD_LIGHT)} position={[r1 - 0.08, deckY + 0.4, 0]}>
          <boxGeometry args={[0.08, 0.06, half * 2 - 0.02]} />
        </mesh>
        {/* 小燈：入口一盞、尾端兩盞 */}
        <group position={[r0 + 0.15, groundHeight(...pierPoint(r0 + 0.15, half + 0.18)), half + 0.18]}>
          <Lantern height={0.7} />
        </group>
        <group position={[r1 - 0.08, deckY + 0.02, half - 0.03]}>
          <Lantern height={0.6} lightOn />
        </group>
        <group position={[r1 - 0.08, deckY + 0.02, -(half - 0.03)]}>
          <Lantern height={0.6} />
        </group>
      </group>
    </group>
  )
}
