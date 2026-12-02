import * as THREE from 'three'
import { flatMat } from '../lib/terrain'
import { fishById, type FishId } from '../lib/fishing'

/* 可愛的小魚模型：頭朝 +x，大約 0.5 長（皇帶魚比較長），中心在原點 */

const ball = new THREE.SphereGeometry(1, 20, 14)
const cone = new THREE.ConeGeometry(1, 1, 16)
const halfDisc = new THREE.CircleGeometry(1, 16, 0, Math.PI)

const eyeWhite = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.3 })
const eyeBlack = new THREE.MeshStandardMaterial({ color: '#2b2230', roughness: 0.2 })
const blush = new THREE.MeshStandardMaterial({ color: '#ff9fb5', roughness: 0.7 })

function Eye({ x, y, z, r = 0.035 }: { x: number; y: number; z: number; r?: number }) {
  return (
    <group position={[x, y, z]}>
      <mesh geometry={ball} material={eyeWhite} scale={[r, r, r * 0.6]} />
      <mesh geometry={ball} material={eyeBlack} position={[0.006, 0, Math.sign(z) * r * 0.45]} scale={[r * 0.6, r * 0.65, r * 0.35]} />
    </group>
  )
}

/** 一般的魚：圓胖身體、淺色肚子、三角尾巴、背鰭 */
function RoundFish({ color, accent, slim = false }: { color: string; accent: string; slim?: boolean }) {
  const body = flatMat(color, 0.55)
  const belly = flatMat(accent, 0.6)
  const h = slim ? 0.085 : 0.12
  return (
    <group>
      <mesh geometry={ball} material={body} scale={[0.25, h, slim ? 0.055 : 0.07]} />
      <mesh geometry={ball} material={belly} position={[0.02, -h * 0.35, 0]} scale={[0.2, h * 0.6, slim ? 0.05 : 0.065]} />
      {slim && <mesh geometry={ball} material={flatMat('#3f78a8', 0.5)} position={[0, 0.01, 0]} scale={[0.22, 0.012, 0.058]} />}
      <mesh geometry={cone} material={body} position={[-0.29, 0, 0]} rotation={[0, 0, Math.PI / 2]} scale={[0.11, 0.12, 0.02]} />
      <mesh geometry={halfDisc} material={body} position={[0, h * 0.85, 0]} scale={[0.1, 0.07, 1]} />
      <mesh geometry={halfDisc} material={body} position={[0, h * 0.85, 0]} rotation={[0, Math.PI, 0]} scale={[0.1, 0.07, 1]} />
      {[-1, 1].map((s) => (
        <group key={s}>
          <Eye x={0.15} y={0.03} z={s * (slim ? 0.045 : 0.058)} />
          <mesh geometry={ball} material={blush} position={[0.12, -0.03, s * (slim ? 0.045 : 0.06)]} scale={[0.02, 0.012, 0.006]} />
        </group>
      ))}
    </group>
  )
}

/** 鰈魚、比目魚：扁扁的圓盤身體，兩隻眼睛在同一邊 */
function FlatFish({ color, accent }: { color: string; accent: string }) {
  const body = flatMat(color, 0.6)
  return (
    <group>
      <mesh geometry={ball} material={flatMat(accent, 0.6)} scale={[0.25, 0.17, 0.025]} />
      <mesh geometry={ball} material={body} scale={[0.22, 0.15, 0.035]} />
      {[
        [-0.06, 0.05],
        [0.03, -0.06],
        [-0.12, -0.03],
        [0.08, 0.06],
      ].map(([x, y], i) => (
        <mesh key={i} geometry={ball} material={flatMat(accent, 0.6)} position={[x, y, 0.03]} scale={[0.02, 0.02, 0.008]} />
      ))}
      <mesh geometry={cone} material={body} position={[-0.27, 0, 0]} rotation={[0, 0, Math.PI / 2]} scale={[0.09, 0.08, 0.02]} />
      <Eye x={0.12} y={0.06} z={0.03} r={0.028} />
      <Eye x={0.16} y={0.0} z={0.03} r={0.028} />
    </group>
  )
}

/** 海馬：捲捲的尾巴、長長的嘴 */
function Seahorse({ color, accent }: { color: string; accent: string }) {
  const body = flatMat(color, 0.55)
  const light = flatMat(accent, 0.6)
  return (
    <group rotation={[0, 0, -Math.PI / 2]} scale={1.1}>
      {/* 頭 + 嘴 */}
      <mesh geometry={ball} material={body} position={[0.02, 0.14, 0]} scale={[0.065, 0.06, 0.05]} />
      <mesh material={body} position={[0.09, 0.12, 0]} rotation={[0, 0, Math.PI / 2 + 0.3]}>
        <cylinderGeometry args={[0.014, 0.02, 0.08, 10]} />
      </mesh>
      <mesh geometry={cone} material={light} position={[-0.01, 0.2, 0]} scale={[0.02, 0.04, 0.02]} />
      {/* 身體一節一節往下 */}
      {[
        [0, 0.07, 0.07],
        [0.01, 0.0, 0.065],
        [0.0, -0.06, 0.055],
        [-0.02, -0.11, 0.045],
      ].map(([x, y, r], i) => (
        <mesh key={i} geometry={ball} material={i % 2 ? light : body} position={[x, y, 0]} scale={[r, r * 0.8, r * 0.8]} />
      ))}
      {/* 捲尾巴 */}
      <mesh material={body} position={[0.0, -0.17, 0]}>
        <torusGeometry args={[0.035, 0.014, 8, 20, Math.PI * 1.5]} />
      </mesh>
      <mesh geometry={halfDisc} material={light} position={[-0.06, 0.02, 0]} rotation={[0, 0, Math.PI / 2]} scale={[0.04, 0.035, 1]} />
      {[-1, 1].map((s) => (
        <Eye key={s} x={0.035} y={0.15} z={s * 0.04} r={0.018} />
      ))}
    </group>
  )
}

/** 魷魚：三角鰭的身體、圓眼睛、一把觸手 */
function Squid({ color, accent }: { color: string; accent: string }) {
  const body = flatMat(color, 0.5)
  const spot = flatMat(accent, 0.55)
  return (
    <group rotation={[0, 0, Math.PI]}>
      <mesh geometry={ball} material={body} position={[0.06, 0, 0]} scale={[0.2, 0.075, 0.075]} />
      <mesh geometry={cone} material={body} position={[0.27, 0, 0]} rotation={[0, 0, -Math.PI / 2]} scale={[0.12, 0.1, 0.02]} />
      {[0.0, 0.1, 0.17].map((x) => (
        <mesh key={x} geometry={ball} material={spot} position={[x, 0.05, 0.055]} scale={[0.015, 0.015, 0.006]} />
      ))}
      <mesh geometry={ball} material={body} position={[-0.15, 0, 0]} scale={[0.05, 0.06, 0.06]} />
      {[-1, 1].map((s) => (
        <Eye key={s} x={-0.15} y={0.02} z={s * 0.05} r={0.022} />
      ))}
      {Array.from({ length: 6 }, (_, i) => {
        const a = ((i - 2.5) / 2.5) * 0.5
        return (
          <mesh key={i} geometry={ball} material={i % 2 ? body : spot} position={[-0.26, Math.sin(a) * 0.05, Math.cos(i) * 0.03]} rotation={[0, 0, a]} scale={[0.09, 0.012, 0.012]} />
        )
      })}
    </group>
  )
}

/** 皇帶魚：長長的銀色身體、整排紅色背鰭和頭冠 */
function Oarfish({ color, accent }: { color: string; accent: string }) {
  const body = flatMat(color, 0.35)
  const fin = flatMat(accent, 0.6)
  const seg = 9
  return (
    <group>
      {Array.from({ length: seg }, (_, i) => {
        const x = 0.55 - i * 0.14
        const y = Math.sin(i * 0.9) * 0.03
        const r = 0.065 - i * 0.004
        return (
          <group key={i}>
            <mesh geometry={ball} material={body} position={[x, y, 0]} scale={[0.09, r, r * 0.55]} />
            <mesh geometry={halfDisc} material={fin} position={[x, y + r * 0.85, 0]} scale={[0.07, 0.05, 1]} />
            <mesh geometry={halfDisc} material={fin} position={[x, y + r * 0.85, 0]} rotation={[0, Math.PI, 0]} scale={[0.07, 0.05, 1]} />
          </group>
        )
      })}
      {/* 頭頂的紅色冠羽 */}
      {[0, 0.4, -0.4].map((a) => (
        <mesh key={a} geometry={ball} material={fin} position={[0.6, 0.1, 0]} rotation={[0, 0, 0.9 + a]} scale={[0.09, 0.015, 0.012]} />
      ))}
      {[-1, 1].map((s) => (
        <Eye key={s} x={0.6} y={0.02} z={s * 0.035} r={0.022} />
      ))}
    </group>
  )
}

export function FishModel({ id }: { id: FishId }) {
  const f = fishById(id)
  switch (f.shape) {
    case 'flat':
      return <FlatFish color={f.color} accent={f.accent} />
    case 'seahorse':
      return <Seahorse color={f.color} accent={f.accent} />
    case 'squid':
      return <Squid color={f.color} accent={f.accent} />
    case 'long':
      return <Oarfish color={f.color} accent={f.accent} />
    case 'slim':
      return <RoundFish color={f.color} accent={f.accent} slim />
    default:
      return <RoundFish color={f.color} accent={f.accent} />
  }
}
