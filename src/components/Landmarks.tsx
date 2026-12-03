import { useMemo, useRef } from 'react'
import { useFrame, type ThreeEvent } from '@react-three/fiber'
import * as THREE from 'three'
import { flatMat, glowMat, groundHeight, seeded } from '../lib/terrain'
import { isTap, useGlow, useHover, useJelly } from '../lib/interaction'
import { sceneState } from '../lib/state'
import { showToast } from '../lib/store'
import { WINDMILL } from '../lib/islandLayout'
import { emitParticles } from './Particles'
import { HoverLabel } from './HoverLabel'

export const WOOD = '#d9a06a'
export const WOOD_DARK = '#b97d4b'
export const WOOD_LIGHT = '#e6b582'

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
      <HoverLabel show={hovered} icon="🌬️" text="風車屋" y={4.9} />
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
/*  小燈（木棧道、木階梯用）                                                     */
/* ================================================================== */

export function Lantern({ height = 0.75, lightOn = false }: { height?: number; lightOn?: boolean }) {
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
