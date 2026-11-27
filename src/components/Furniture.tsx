import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { RoundedBox } from '@react-three/drei'
import * as THREE from 'three'
import { flatMat, seeded, softMat } from '../lib/terrain'
import { sceneState } from '../lib/state'

/* 房間尺寸：x ∈ [-4, 4]、z ∈ [-3, 3]、牆高 3 */
export const ROOM = { halfW: 4, halfD: 3, H: 3 }

export const LAYOUT = {
  bed: { x: -2.75, z: -1.65 },
  wardrobe: { x: -0.5, z: -2.55 },
  bookshelf: { x: 1.35, z: -2.72 },
  desk: { x: 3.05, z: -2.45 },
  chair: { x: 3.05, z: -1.62 },
  table: { x: -1.3, z: 0.9 },
  cushion: { x: -1.3, z: 1.85 },
  lamp: { x: -3.45, z: 2.45 },
  plant: { x: 3.4, z: 2.5 },
  door: { z: 1.5 },
}

/* ---------------- 小床 ---------------- */
export function Bed({ sleeping }: { sleeping: boolean }) {
  const blanket = useRef<THREE.Group>(null!)
  const folded = useRef<THREE.Group>(null!)
  useFrame((_, dt) => {
    const k = THREE.MathUtils.damp(blanket.current.scale.y, sleeping ? 1 : 0.001, 8, dt)
    blanket.current.scale.set(1, k, 1)
    blanket.current.visible = k > 0.01
    folded.current.visible = !sleeping
  })
  return (
    <group>
      <RoundedBox args={[1.5, 0.36, 2.4]} radius={0.08} position={[0, 0.24, 0]} material={softMat('#e9b98c')} />
      <RoundedBox args={[1.4, 0.2, 2.28]} radius={0.08} position={[0, 0.52, 0.02]} material={softMat('#fff6f8')} />
      <RoundedBox args={[1.62, 1.25, 0.16]} radius={0.07} position={[0, 0.66, -1.2]} material={softMat('#ffb3c8')} />
      <RoundedBox args={[1.62, 0.6, 0.14]} radius={0.06} position={[0, 0.36, 1.18]} material={softMat('#ffb3c8')} />
      <mesh position={[0, 1.08, -1.11]} material={softMat('#ff7aa2', 0.5)} rotation={[0, 0, Math.PI]} scale={0.16}>
        <HeartGeometry />
      </mesh>
      <RoundedBox args={[0.92, 0.17, 0.46]} radius={0.08} position={[0, 0.7, -0.84]} material={softMat('#ffffff', 0.9)} />
      <group ref={folded}>
        <RoundedBox args={[1.44, 0.1, 0.7]} radius={0.04} position={[0, 0.66, 0.74]} material={softMat('#ff9ec0', 0.9)} />
      </group>
      {/* 睡覺時蓋上的棉被：頂面蓋住身體，兩側垂到床墊邊 */}
      <group ref={blanket} position={[0, 0.98, 0.1]}>
        <RoundedBox args={[1.2, 0.08, 1.3]} radius={0.04} material={softMat('#ff9ec0', 0.9)} />
        {[-1, 1].map((s) => (
          <RoundedBox key={s} args={[0.08, 0.44, 1.3]} radius={0.035} position={[s * 0.68, -0.2, 0]} rotation={[0, 0, s * 0.35]} material={softMat('#ff9ec0', 0.9)} />
        ))}
        <RoundedBox args={[1.5, 0.09, 0.14]} radius={0.04} position={[0, 0.0, -0.62]} material={softMat('#ffffff', 0.9)} />
      </group>
    </group>
  )
}

function HeartGeometry() {
  const geo = useMemo(() => {
    const s = new THREE.Shape()
    s.moveTo(0, 0.3)
    s.bezierCurveTo(0, 0.6, -0.55, 0.6, -0.55, 0.15)
    s.bezierCurveTo(-0.55, -0.2, -0.15, -0.35, 0, -0.55)
    s.bezierCurveTo(0.15, -0.35, 0.55, -0.2, 0.55, 0.15)
    s.bezierCurveTo(0.55, 0.6, 0, 0.6, 0, 0.3)
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.2, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.05, bevelSegments: 2 })
    g.center()
    g.rotateZ(Math.PI)
    return g
  }, [])
  return <primitive object={geo} attach="geometry" />
}

/* ---------------- 衣櫃 ---------------- */
const HANGER_COLORS = ['#ff9ec0', '#9fd8ff', '#ffe08a', '#c9b6ff', '#a8e6b0']
export function Wardrobe({ open }: { open: boolean }) {
  const left = useRef<THREE.Group>(null!)
  const right = useRef<THREE.Group>(null!)
  useFrame((_, dt) => {
    left.current.rotation.y = THREE.MathUtils.damp(left.current.rotation.y, open ? -1.9 : 0, 6, dt)
    right.current.rotation.y = THREE.MathUtils.damp(right.current.rotation.y, open ? 1.9 : 0, 6, dt)
  })
  const door = softMat('#fff0f4')
  return (
    <group>
      <RoundedBox args={[1.5, 2.3, 0.7]} radius={0.06} position={[0, 1.2, 0]} material={softMat('#ffcfdc')} />
      <RoundedBox args={[1.6, 0.14, 0.78]} radius={0.05} position={[0, 2.38, 0]} material={softMat('#ffb3c8')} />
      {/* 內部（打開時看得到） */}
      <mesh position={[0, 1.2, 0.3]} material={flatMat('#c98fa5')}>
        <boxGeometry args={[1.36, 2.12, 0.02]} />
      </mesh>
      <mesh position={[0, 1.95, 0.04]} rotation={[0, 0, Math.PI / 2]} material={flatMat('#e7c27a', 0.4)}>
        <cylinderGeometry args={[0.02, 0.02, 1.3, 6]} />
      </mesh>
      {HANGER_COLORS.map((c, i) => (
        <RoundedBox key={c} args={[0.08, 0.7, 0.36]} radius={0.03} position={[-0.5 + i * 0.25, 1.55, 0.04]} material={softMat(c, 0.9)} />
      ))}
      {[-0.4, 0.05, 0.45].map((x, i) => (
        <RoundedBox key={x} args={[0.3, 0.16, 0.26]} radius={0.04} position={[x, 0.22, 0.2]} material={softMat(['#ff6f91', '#7a5040', '#ffffff'][i], 0.6)} />
      ))}
      {/* 門板（以外側為鉸鏈） */}
      <group ref={left} position={[-0.74, 1.2, 0.36]}>
        <RoundedBox args={[0.72, 2.12, 0.06]} radius={0.025} position={[0.37, 0, 0]} material={door} />
        <mesh position={[0.66, 0, 0.05]} material={softMat('#ff7aa2', 0.4)} scale={0.06}>
          <HeartGeometry />
        </mesh>
      </group>
      <group ref={right} position={[0.74, 1.2, 0.36]}>
        <RoundedBox args={[0.72, 2.12, 0.06]} radius={0.025} position={[-0.37, 0, 0]} material={door} />
        <mesh position={[-0.66, 0, 0.05]} material={softMat('#ff7aa2', 0.4)} scale={0.06}>
          <HeartGeometry />
        </mesh>
      </group>
      {[-0.65, 0.65].map((x) => (
        <mesh key={x} position={[x, 0.03, 0]} material={flatMat('#c98d5a')}>
          <cylinderGeometry args={[0.05, 0.04, 0.08, 6]} />
        </mesh>
      ))}
    </group>
  )
}

/* ---------------- 書櫃 ---------------- */
const BOOK_COLORS = ['#ff8fab', '#9fd8ff', '#ffe08a', '#a8e6b0', '#c9b6ff', '#ffb38a', '#f6f0e8', '#7ab8ff']
export function Bookshelf() {
  const books = useMemo(() => {
    const rnd = seeded(5)
    const list: { x: number; y: number; w: number; h: number; c: string; tilt: number }[] = []
    const shelves = [0.12, 0.62, 1.12, 1.62]
    shelves.forEach((sy) => {
      let x = -0.66
      while (x < 0.6) {
        const w = 0.07 + rnd() * 0.06
        const h = 0.28 + rnd() * 0.14
        if (rnd() < 0.12) {
          x += 0.12
          continue
        }
        list.push({ x: x + w / 2, y: sy + h / 2 + 0.03, w, h, c: BOOK_COLORS[Math.floor(rnd() * BOOK_COLORS.length)], tilt: rnd() < 0.1 ? 0.2 : 0 })
        x += w + 0.01
      }
    })
    return list
  }, [])
  const wood = softMat('#e9b98c')
  return (
    <group>
      <mesh position={[0, 1.05, -0.2]} material={softMat('#d9a273')}>
        <boxGeometry args={[1.5, 2.1, 0.04]} />
      </mesh>
      {[-0.73, 0.73].map((x) => (
        <mesh key={x} position={[x, 1.05, 0]} material={wood}>
          <boxGeometry args={[0.06, 2.1, 0.45]} />
        </mesh>
      ))}
      {[0.06, 0.6, 1.1, 1.6, 2.08].map((y) => (
        <mesh key={y} position={[0, y, 0]} material={wood}>
          <boxGeometry args={[1.5, 0.05, 0.45]} />
        </mesh>
      ))}
      {books.map((b, i) => (
        <mesh key={i} position={[b.x, b.y, 0.02]} rotation={[0, 0, b.tilt]} material={softMat(b.c, 0.85)}>
          <boxGeometry args={[b.w, b.h, 0.3]} />
        </mesh>
      ))}
      {/* 上方的小盆栽與地球儀 */}
      <mesh position={[-0.45, 2.2, 0]} material={flatMat('#ffb38a')}>
        <cylinderGeometry args={[0.1, 0.08, 0.16, 8]} />
      </mesh>
      <mesh position={[-0.45, 2.36, 0]} material={flatMat('#7fcf6f')}>
        <icosahedronGeometry args={[0.15, 0]} />
      </mesh>
      <mesh position={[0.4, 2.3, 0]} material={softMat('#7cc6ff', 0.5)}>
        <sphereGeometry args={[0.15, 16, 12]} />
      </mesh>
      <mesh position={[0.4, 2.13, 0]} material={flatMat('#e7c27a', 0.4)}>
        <cylinderGeometry args={[0.07, 0.09, 0.05, 8]} />
      </mesh>
    </group>
  )
}

/* ---------------- 電腦桌 ---------------- */
function useScreenTexture(active: boolean) {
  const { canvas, texture } = useMemo(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 256
    canvas.height = 160
    const texture = new THREE.CanvasTexture(canvas)
    texture.colorSpace = THREE.SRGBColorSpace
    return { canvas, texture }
  }, [])
  const lines = useRef<{ w: number; c: string; indent: number }[]>([])
  const timer = useRef(0)
  const draw = () => {
    const ctx = canvas.getContext('2d')!
    ctx.fillStyle = '#fff4f8'
    ctx.fillRect(0, 0, 256, 160)
    ctx.fillStyle = '#ffb3c8'
    ctx.fillRect(0, 0, 256, 18)
    ;['#ff6f91', '#ffd166', '#7ed9a0'].forEach((c, i) => {
      ctx.fillStyle = c
      ctx.beginPath()
      ctx.arc(12 + i * 14, 9, 4, 0, Math.PI * 2)
      ctx.fill()
    })
    lines.current.forEach((l, i) => {
      ctx.fillStyle = l.c
      ctx.fillRect(14 + l.indent * 14, 28 + i * 13, l.w, 7)
    })
    ctx.fillStyle = '#ff6f9c'
    if (active && Math.floor(performance.now() / 400) % 2 === 0) {
      const last = lines.current[lines.current.length - 1]
      const y = 28 + Math.max(0, lines.current.length - 1) * 13
      ctx.fillRect(14 + (last ? last.indent * 14 + last.w + 4 : 0), y, 3, 8)
    }
    texture.needsUpdate = true
  }
  useMemo(() => {
    lines.current = [
      { w: 60, c: '#c9b6ff', indent: 0 },
      { w: 110, c: '#ff9ec0', indent: 1 },
      { w: 80, c: '#7cc6ff', indent: 1 },
    ]
    draw()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  useFrame((_, dt) => {
    timer.current += dt
    if (!active || timer.current < 0.22) return
    timer.current = 0
    const last = lines.current[lines.current.length - 1]
    if (last && last.w < 150 && Math.random() < 0.7) last.w += 8 + Math.random() * 10
    else {
      if (lines.current.length >= 10) lines.current.shift()
      const colors = ['#c9b6ff', '#ff9ec0', '#7cc6ff', '#7ed9a0', '#ffb38a']
      lines.current.push({ w: 10, c: colors[Math.floor(Math.random() * colors.length)], indent: Math.floor(Math.random() * 3) })
    }
    draw()
  })
  return texture
}

export function Desk({ typing }: { typing: boolean }) {
  const screen = useScreenTexture(typing)
  const wood = softMat('#f2c9a0')
  return (
    <group>
      <RoundedBox args={[1.4, 0.07, 0.8]} radius={0.03} position={[0, 0.82, 0]} material={wood} />
      {[
        [-0.64, -0.34],
        [0.64, -0.34],
        [-0.64, 0.34],
        [0.64, 0.34],
      ].map(([x, z], i) => (
        <mesh key={i} position={[x, 0.4, z]} material={softMat('#d9a273')}>
          <cylinderGeometry args={[0.035, 0.035, 0.8, 8]} />
        </mesh>
      ))}
      <RoundedBox args={[0.42, 0.5, 0.7]} radius={0.03} position={[0.45, 0.52, 0]} material={softMat('#ffd6e0')} />
      {[0.4, 0.62].map((y) => (
        <mesh key={y} position={[0.45, y, 0.36]} material={softMat('#ff9ec0', 0.4)}>
          <boxGeometry args={[0.12, 0.03, 0.02]} />
        </mesh>
      ))}
      {/* 螢幕 */}
      <mesh position={[0, 0.92, -0.2]} material={softMat('#f6f0f2')}>
        <cylinderGeometry args={[0.12, 0.14, 0.04, 16]} />
      </mesh>
      <mesh position={[0, 1.02, -0.2]} material={softMat('#f6f0f2')}>
        <boxGeometry args={[0.06, 0.2, 0.04]} />
      </mesh>
      <RoundedBox args={[0.8, 0.52, 0.06]} radius={0.03} position={[0, 1.3, -0.2]} material={softMat('#ffffff')} />
      <mesh position={[0, 1.3, -0.165]}>
        <planeGeometry args={[0.72, 0.44]} />
        <meshBasicMaterial map={screen} toneMapped={false} />
      </mesh>
      <RoundedBox args={[0.6, 0.03, 0.2]} radius={0.01} position={[0, 0.87, 0.12]} material={softMat('#fff6f8')} />
      <RoundedBox args={[0.1, 0.03, 0.14]} radius={0.015} position={[0.42, 0.87, 0.14]} material={softMat('#ffb3c8')} />
      {/* 馬克杯 */}
      <mesh position={[-0.52, 0.93, 0.05]} material={softMat('#9fd8ff')}>
        <cylinderGeometry args={[0.06, 0.055, 0.14, 12]} />
      </mesh>
      {/* 小檯燈 */}
      <mesh position={[-0.52, 0.88, -0.25]} material={softMat('#ffe08a')}>
        <cylinderGeometry args={[0.08, 0.1, 0.03, 12]} />
      </mesh>
      <mesh position={[-0.52, 1.05, -0.25]} material={softMat('#ffe08a')}>
        <cylinderGeometry args={[0.012, 0.012, 0.34, 6]} />
      </mesh>
      <mesh position={[-0.52, 1.24, -0.22]} rotation={[0.4, 0, 0]}>
        <coneGeometry args={[0.12, 0.14, 12, 1, true]} />
        <meshStandardMaterial color="#ffe08a" emissive="#ffd27a" emissiveIntensity={0.6} side={THREE.DoubleSide} />
      </mesh>
    </group>
  )
}

export function Chair() {
  const pink = softMat('#ff9ec0')
  return (
    <group>
      <RoundedBox args={[0.56, 0.1, 0.52]} radius={0.04} position={[0, 0.48, 0]} material={pink} />
      <RoundedBox args={[0.56, 0.55, 0.08]} radius={0.04} position={[0, 0.82, 0.26]} material={pink} />
      <mesh position={[0, 0.24, 0]} material={softMat('#f6f0f2')}>
        <cylinderGeometry args={[0.035, 0.035, 0.42, 8]} />
      </mesh>
      {[0, 1, 2, 3, 4].map((i) => {
        const a = (i / 5) * Math.PI * 2
        return (
          <mesh key={i} position={[Math.cos(a) * 0.16, 0.04, Math.sin(a) * 0.16]} rotation={[0, -a, Math.PI / 2]} material={softMat('#f6f0f2')}>
            <cylinderGeometry args={[0.02, 0.02, 0.34, 6]} />
          </mesh>
        )
      })}
    </group>
  )
}

/* ---------------- 小茶几與點心 ---------------- */
export function TeaTable() {
  return (
    <group>
      <mesh position={[0, 0.4, 0]} material={softMat('#f7d9b8')}>
        <cylinderGeometry args={[0.68, 0.68, 0.07, 32]} />
      </mesh>
      <mesh position={[0, 0.44, 0]} material={softMat('#fff6f8')}>
        <cylinderGeometry args={[0.5, 0.5, 0.01, 32]} />
      </mesh>
      {[0, 1, 2, 3].map((i) => {
        const a = (i / 4) * Math.PI * 2 + Math.PI / 4
        return (
          <mesh key={i} position={[Math.cos(a) * 0.45, 0.19, Math.sin(a) * 0.45]} material={softMat('#e9b98c')}>
            <cylinderGeometry args={[0.04, 0.03, 0.38, 8]} />
          </mesh>
        )
      })}
      {/* 茶壺與茶杯 */}
      <group position={[-0.25, 0.44, -0.25]}>
        <mesh position={[0, 0.12, 0]} material={softMat('#ffffff', 0.4)} scale={[1, 0.85, 1]}>
          <sphereGeometry args={[0.14, 16, 12]} />
        </mesh>
        <mesh position={[0, 0.26, 0]} material={softMat('#ff9ec0', 0.4)}>
          <sphereGeometry args={[0.04, 8, 6]} />
        </mesh>
        <mesh position={[0.16, 0.13, 0]} rotation={[0, 0, -0.8]} material={softMat('#ffffff', 0.4)}>
          <cylinderGeometry args={[0.02, 0.03, 0.14, 6]} />
        </mesh>
      </group>
      <group position={[0.35, 0.44, -0.2]}>
        <mesh position={[0, 0.005, 0]} material={softMat('#ffffff', 0.4)}>
          <cylinderGeometry args={[0.09, 0.09, 0.01, 16]} />
        </mesh>
        <mesh position={[0, 0.05, 0]} material={softMat('#ffffff', 0.4)}>
          <cylinderGeometry args={[0.06, 0.045, 0.08, 12]} />
        </mesh>
        <mesh position={[0, 0.085, 0]} material={softMat('#d99a5b', 0.3)}>
          <cylinderGeometry args={[0.052, 0.052, 0.005, 12]} />
        </mesh>
      </group>
    </group>
  )
}

export type SnackKind = 'cupcake' | 'cookies' | 'cake'

export function SnackModel({ kind }: { kind: SnackKind }) {
  if (kind === 'cupcake')
    return (
      <group>
        <mesh position={[0, 0.06, 0]} material={softMat('#ffb3c8')}>
          <cylinderGeometry args={[0.09, 0.07, 0.12, 12]} />
        </mesh>
        <mesh position={[0, 0.15, 0]} material={softMat('#fff6f8', 0.6)} scale={[1, 0.8, 1]}>
          <sphereGeometry args={[0.1, 14, 10]} />
        </mesh>
        <mesh position={[0, 0.25, 0]} material={softMat('#ff4d6d', 0.4)}>
          <sphereGeometry args={[0.035, 10, 8]} />
        </mesh>
      </group>
    )
  if (kind === 'cookies')
    return (
      <group>
        <mesh position={[0, 0.01, 0]} material={softMat('#ffffff', 0.4)}>
          <cylinderGeometry args={[0.17, 0.15, 0.02, 20]} />
        </mesh>
        {[
          [0, 0.035, 0, 0],
          [0.07, 0.055, 0.04, 0.3],
          [-0.06, 0.06, -0.03, -0.25],
        ].map(([x, y, z, r], i) => (
          <group key={i} position={[x, y, z]} rotation={[r, 0, r]}>
            <mesh material={softMat('#d99a5b')}>
              <cylinderGeometry args={[0.07, 0.07, 0.025, 14]} />
            </mesh>
            {[-0.025, 0.02].map((cx) => (
              <mesh key={cx} position={[cx, 0.014, cx * 0.8]} material={softMat('#6b4430')}>
                <sphereGeometry args={[0.012, 6, 4]} />
              </mesh>
            ))}
          </group>
        ))}
      </group>
    )
  return (
    <group>
      <mesh position={[0, 0.01, 0]} material={softMat('#ffffff', 0.4)}>
        <cylinderGeometry args={[0.14, 0.13, 0.02, 20]} />
      </mesh>
      <mesh position={[0, 0.08, 0]} rotation={[0, Math.PI / 6, 0]} material={softMat('#fff1d6')}>
        <cylinderGeometry args={[0.11, 0.11, 0.12, 3]} />
      </mesh>
      <mesh position={[0, 0.145, 0]} rotation={[0, Math.PI / 6, 0]} material={softMat('#ffb3c8')}>
        <cylinderGeometry args={[0.112, 0.112, 0.02, 3]} />
      </mesh>
      <mesh position={[0.01, 0.18, 0]} material={softMat('#ff4d6d', 0.4)}>
        <coneGeometry args={[0.03, 0.06, 8]} />
      </mesh>
    </group>
  )
}

export function Cushion({ color }: { color: string }) {
  return <RoundedBox args={[0.62, 0.16, 0.62]} radius={0.07} position={[0, 0.08, 0]} material={softMat(color, 0.95)} />
}

export function Rug() {
  return (
    <group>
      <mesh position={[0, 0.006, 0]} material={softMat('#ffc4d6', 1)}>
        <cylinderGeometry args={[1.6, 1.6, 0.012, 48]} />
      </mesh>
      <mesh position={[0, 0.013, 0]} material={softMat('#fff0f4', 1)}>
        <cylinderGeometry args={[1.25, 1.25, 0.004, 48]} />
      </mesh>
    </group>
  )
}

/* ---------------- 小擺設 ---------------- */
export function FloorLamp() {
  const shade = useRef<THREE.MeshStandardMaterial>(null!)
  useFrame(() => {
    shade.current.emissiveIntensity = 0.4 + sceneState.nums.glow * 0.8
  })
  return (
    <group>
      <mesh position={[0, 0.03, 0]} material={softMat('#f6f0f2')}>
        <cylinderGeometry args={[0.22, 0.25, 0.06, 16]} />
      </mesh>
      <mesh position={[0, 0.85, 0]} material={softMat('#f6f0f2')}>
        <cylinderGeometry args={[0.025, 0.025, 1.6, 8]} />
      </mesh>
      <mesh position={[0, 1.72, 0]}>
        <cylinderGeometry args={[0.2, 0.32, 0.36, 16, 1, true]} />
        <meshStandardMaterial ref={shade} color="#fff1d6" emissive="#ffd27a" side={THREE.DoubleSide} />
      </mesh>
    </group>
  )
}

export function Plant() {
  return (
    <group>
      <mesh position={[0, 0.2, 0]} material={softMat('#ffb38a')}>
        <cylinderGeometry args={[0.24, 0.18, 0.4, 14]} />
      </mesh>
      {[
        [0, 0.65, 0, 0.3],
        [0.15, 0.85, 0.05, 0.22],
        [-0.14, 0.8, -0.05, 0.24],
        [0.02, 1.02, -0.02, 0.18],
      ].map(([x, y, z, s], i) => (
        <mesh key={i} position={[x, y, z]} material={flatMat(['#7fcf6f', '#94db7c', '#6cc067', '#a8e69a'][i])}>
          <icosahedronGeometry args={[s, 1]} />
        </mesh>
      ))}
    </group>
  )
}

/** 沿牆掛的小燈串 */
export function FairyLights({ from, to, count = 16, sag = 0.25 }: { from: [number, number, number]; to: [number, number, number]; count?: number; sag?: number }) {
  const mats = useMemo(
    () =>
      ['#ffd27a', '#ff9ec0', '#9fd8ff', '#c9b6ff'].map(
        (c) => new THREE.MeshStandardMaterial({ color: c, emissive: new THREE.Color(c), emissiveIntensity: 1, toneMapped: false }),
      ),
    [],
  )
  const points = useMemo(() => {
    const a = new THREE.Vector3(...from)
    const b = new THREE.Vector3(...to)
    return Array.from({ length: count }, (_, i) => {
      const k = i / (count - 1)
      const p = a.clone().lerp(b, k)
      p.y -= Math.sin(k * Math.PI) * sag
      return p
    })
  }, [from, to, count, sag])
  useFrame(({ clock }) => {
    const g = 0.5 + sceneState.nums.glow * 1.2
    mats.forEach((m, i) => (m.emissiveIntensity = g * (0.75 + 0.25 * Math.sin(clock.elapsedTime * 2 + i * 1.7))))
  })
  return (
    <group>
      {points.map((p, i) => (
        <mesh key={i} position={p} material={mats[i % mats.length]}>
          <sphereGeometry args={[0.045, 8, 6]} />
        </mesh>
      ))}
    </group>
  )
}
