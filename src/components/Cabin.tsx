import { useMemo, useRef } from 'react'
import { useFrame, type ThreeEvent } from '@react-three/fiber'
import * as THREE from 'three'
import { flatMat, glowMat, groundHeight } from '../lib/terrain'
import { isTap, useGlow, useHover, useJelly } from '../lib/interaction'
import { sceneState } from '../lib/state'
import { emitParticles } from './Particles'
import { doors } from '../lib/player'
import { enterCabin } from './Outdoor'

export const CABIN = { x: -1.6, z: -1.4, rot: Math.PI / 4 }

/** 小木屋本地座標 → 小島座標 */
export function cabinPoint(lx: number, lz: number) {
  const c = Math.cos(CABIN.rot)
  const s = Math.sin(CABIN.rot)
  return new THREE.Vector3(CABIN.x + lx * c + lz * s, 0, CABIN.z - lx * s + lz * c)
}

const W = 2.0 // 寬（x）
export const D = 1.6 // 深（z）
const BASE = 0.22 // 地基高度
const H = 1.3 // 牆高
const ROOF_H = 0.95
const CHIMNEY = new THREE.Vector3(0.52, 2.95, -0.35)

const SMOKE_COUNT = 11
const smokeGeo = new THREE.IcosahedronGeometry(1, 1)

/** 煙囪持續冒出的緩慢上升、淡出煙霧 */
function Smoke() {
  const refs = useRef<THREE.Mesh[]>([])
  const mats = useMemo(
    () =>
      Array.from(
        { length: SMOKE_COUNT },
        () => new THREE.MeshStandardMaterial({ color: '#ffffff', transparent: true, opacity: 0, flatShading: true, roughness: 1, depthWrite: false }),
      ),
    [],
  )
  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    for (let i = 0; i < SMOKE_COUNT; i++) {
      const m = refs.current[i]
      if (!m) continue
      const k = (t * 0.17 + i / SMOKE_COUNT) % 1
      m.position.set(
        CHIMNEY.x + Math.sin(k * 5 + i) * 0.18 + k * 0.5,
        CHIMNEY.y + k * 2.6,
        CHIMNEY.z + Math.cos(k * 4 + i) * 0.15,
      )
      m.scale.setScalar(0.12 + k * 0.38)
      m.rotation.set(k * 2, i, k)
      mats[i].opacity = Math.min(1, k / 0.12) * Math.pow(1 - k, 1.4) * 0.85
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

function gableGeometry() {
  const s = new THREE.Shape()
  s.moveTo(-W / 2, 0)
  s.lineTo(W / 2, 0)
  s.lineTo(0, ROOF_H)
  s.closePath()
  const g = new THREE.ExtrudeGeometry(s, { depth: D, bevelEnabled: false })
  g.translate(0, BASE + H, -D / 2)
  return g
}

/** 溫馨小木屋 */
export function Cabin() {
  const { hovered, handlers } = useHover()
  const { ref, trigger } = useJelly(hovered, 0.12, 1.04)
  const light = useRef<THREE.PointLight>(null!)
  const door = useRef<THREE.Group>(null!)
  const doorway = useMemo(() => new THREE.MeshStandardMaterial({ color: '#5a3a30', emissive: new THREE.Color('#ffb766'), emissiveIntensity: 0.4 }), [])
  const flicker = useRef(100)
  const glowGlass = useMemo(
    () => new THREE.MeshStandardMaterial({ color: '#ffe9b0', emissive: new THREE.Color('#ffc35c'), emissiveIntensity: 0.2, flatShading: true }),
    [],
  )
  const wallMat = useMemo(() => glowMat('#e7ad74'), [])
  const roofMat = useMemo(() => glowMat('#ff8fab', 0.7), [])
  useGlow([wallMat, roofMat], hovered, 0.18)
  const gable = useMemo(gableGeometry, [])
  const y = groundHeight(CABIN.x, CABIN.z) - 0.08

  const slope = Math.atan2(ROOF_H, W / 2)
  const slabLen = Math.hypot(ROOF_H, W / 2) + 0.32

  useFrame(({ clock }, dt) => {
    doors.outdoor.value = THREE.MathUtils.damp(doors.outdoor.value, doors.outdoor.target, 6, dt)
    door.current.rotation.y = -doors.outdoor.value * 1.5
    doorway.emissiveIntensity = 0.3 + sceneState.nums.glow * 0.8
    flicker.current += dt
    const f = flicker.current
    const pulse = f < 1.2 ? 1 + 2.4 * Math.exp(-f * 3.5) * (0.5 + 0.5 * Math.sin(f * 38)) : 1
    const breathe = 1 + Math.sin(clock.elapsedTime * 2.3) * 0.04 + Math.sin(clock.elapsedTime * 7.1) * 0.02
    const g = sceneState.nums.glow
    glowGlass.emissiveIntensity = (0.25 + g * 1.7) * pulse * breathe
    light.current.intensity = (g * 4.5 + (pulse - 1) * 5) * breathe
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

  const bands = [0.45, 0.78, 1.11, 1.42]

  return (
    <group position={[CABIN.x, y, CABIN.z]} rotation={[0, CABIN.rot, 0]}>
      <group ref={ref} onClick={onClick} {...handlers}>
        {/* 石頭地基 */}
        <mesh material={flatMat('#d8c3bf')} position={[0, BASE / 2, 0]}>
          <boxGeometry args={[W + 0.24, BASE, D + 0.24]} />
        </mesh>
        {/* 牆面 */}
        <mesh material={wallMat} position={[0, BASE + H / 2, 0]}>
          <boxGeometry args={[W, H, D]} />
        </mesh>
        {/* 原木紋路 */}
        {bands.map((by) => (
          <mesh key={by} material={flatMat('#c98d5a')} position={[0, by, 0]}>
            <boxGeometry args={[W + 0.04, 0.05, D + 0.04]} />
          </mesh>
        ))}
        {/* 轉角柱 */}
        {[
          [-1, -1],
          [1, -1],
          [-1, 1],
          [1, 1],
        ].map(([sx, sz], i) => (
          <mesh key={i} material={flatMat('#b9784a')} position={[(sx * W) / 2, BASE + H / 2, (sz * D) / 2]}>
            <cylinderGeometry args={[0.08, 0.08, H, 6]} />
          </mesh>
        ))}
        {/* 山牆 */}
        <mesh geometry={gable} material={wallMat} />
        {/* 屋頂 */}
        {[-1, 1].map((side) => {
          // 沿法線外推一點厚度，並把多出的長度全部放在屋簷那一側
          const nx = Math.sin(slope) * 0.08
          const ny = Math.cos(slope) * 0.08
          const ox = Math.cos(slope) * 0.16
          const oy = Math.sin(slope) * 0.16
          const cx = side * (W / 4 + nx + ox)
          const cy = BASE + H + ROOF_H / 2 + ny - oy
          return (
            <mesh key={side} material={roofMat} position={[cx, cy, 0]} rotation={[0, 0, -side * slope]}>
              <boxGeometry args={[slabLen, 0.14, D + 0.4]} />
            </mesh>
          )
        })}
        <mesh material={flatMat('#ff7096')} position={[0, BASE + H + ROOF_H + 0.06, 0]}>
          <boxGeometry args={[0.2, 0.14, D + 0.44]} />
        </mesh>
        {/* 煙囪 */}
        <mesh material={flatMat('#d98c7a')} position={[CHIMNEY.x, CHIMNEY.y - 0.5, CHIMNEY.z]}>
          <boxGeometry args={[0.34, 1.0, 0.34]} />
        </mesh>
        <mesh material={flatMat('#c27463')} position={[CHIMNEY.x, CHIMNEY.y, CHIMNEY.z]}>
          <boxGeometry args={[0.44, 0.12, 0.44]} />
        </mesh>
        {/* 門 */}
        {/* 門洞（開門時看到溫暖的室內） */}
        <mesh material={doorway} position={[0, BASE + 0.42, D / 2 + 0.005]}>
          <boxGeometry args={[0.5, 0.84, 0.02]} />
        </mesh>
        {/* 門板：鉸鏈在左側，向外打開 */}
        <group ref={door} position={[-0.25, BASE, D / 2 + 0.035]}>
          <mesh material={flatMat('#9c6644')} position={[0.25, 0.42, 0]}>
            <boxGeometry args={[0.5, 0.84, 0.06]} />
          </mesh>
          <mesh material={flatMat('#ffd27a', 0.3)} position={[0.4, 0.42, 0.05]}>
            <sphereGeometry args={[0.04, 8, 6]} />
          </mesh>
        </group>
        <mesh material={flatMat('#9c6644')} position={[0, BASE + 0.84, D / 2 + 0.03]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.25, 0.25, 0.06, 12, 1, false, Math.PI / 2, Math.PI]} />
        </mesh>
        {/* 前窗 */}
        {[-0.68, 0.68].map((wx) => (
          <group key={wx} position={[wx, BASE + 0.78, D / 2 + 0.02]}>
            <mesh material={flatMat('#fff3ea')}>
              <boxGeometry args={[0.44, 0.44, 0.05]} />
            </mesh>
            <mesh material={glowGlass} position={[0, 0, 0.02]}>
              <boxGeometry args={[0.34, 0.34, 0.04]} />
            </mesh>
            <mesh material={flatMat('#fff3ea')} position={[0, 0, 0.045]}>
              <boxGeometry args={[0.04, 0.34, 0.02]} />
            </mesh>
            <mesh material={flatMat('#fff3ea')} position={[0, 0, 0.045]}>
              <boxGeometry args={[0.34, 0.04, 0.02]} />
            </mesh>
            {/* 花盆 */}
            <mesh material={flatMat('#c27a55')} position={[0, -0.3, 0.06]}>
              <boxGeometry args={[0.46, 0.1, 0.14]} />
            </mesh>
            {[-0.15, 0, 0.15].map((fx, i) => (
              <mesh key={fx} material={flatMat(['#ff7aa2', '#fff0f5', '#ffd166'][i])} position={[fx, -0.21, 0.07]}>
                <icosahedronGeometry args={[0.055, 0]} />
              </mesh>
            ))}
          </group>
        ))}
        {/* 側窗 */}
        {[-1, 1].map((side) => (
          <group key={side} position={[side * (W / 2 + 0.02), BASE + 0.8, 0]} rotation={[0, side * (Math.PI / 2), 0]}>
            <mesh material={flatMat('#fff3ea')}>
              <boxGeometry args={[0.48, 0.42, 0.05]} />
            </mesh>
            <mesh material={glowGlass} position={[0, 0, 0.02]}>
              <boxGeometry args={[0.38, 0.32, 0.04]} />
            </mesh>
          </group>
        ))}
        {/* 山牆圓窗 */}
        <mesh material={flatMat('#fff3ea')} position={[0, BASE + H + 0.36, D / 2 + 0.01]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.2, 0.2, 0.05, 12]} />
        </mesh>
        <mesh material={glowGlass} position={[0, BASE + H + 0.36, D / 2 + 0.03]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.14, 0.14, 0.05, 12]} />
        </mesh>
        {/* 門前台階 */}
        <mesh material={flatMat('#e4d4cf')} position={[0, 0.06, D / 2 + 0.32]}>
          <boxGeometry args={[0.7, 0.12, 0.34]} />
        </mesh>
        {/* 門燈 */}
        <mesh material={glowGlass} position={[0.42, BASE + 0.95, D / 2 + 0.1]}>
          <octahedronGeometry args={[0.07, 0]} />
        </mesh>
      </group>
      <pointLight ref={light} position={[0, 1.0, D / 2 + 0.9]} color="#ffb766" distance={7} decay={2} />
      <group>
        <Smoke />
      </group>
    </group>
  )
}
