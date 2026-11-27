import { useMemo, useRef } from 'react'
import { type ThreeEvent } from '@react-three/fiber'
import * as THREE from 'three'
import { flatMat, glowMat, groundHeight } from '../lib/terrain'
import { isTap, useGlow, useHover, useJelly } from '../lib/interaction'
import { emitParticles } from './Particles'

export type TreeKind = 'round' | 'blossom' | 'pine'

export const TREES: { kind: TreeKind; x: number; z: number; s: number }[] = [
  { kind: 'round', x: -4.2, z: -1.0, s: 1.0 },
  { kind: 'blossom', x: 2.6, z: -3.4, s: 1.1 },
  { kind: 'pine', x: -2.0, z: -4.3, s: 1.0 },
  { kind: 'pine', x: 4.3, z: -1.4, s: 0.9 },
  { kind: 'round', x: -3.8, z: 2.6, s: 0.9 },
  { kind: 'blossom', x: 4.5, z: 2.0, s: 0.85 },
  { kind: 'pine', x: 0.3, z: -4.9, s: 0.8 },
  { kind: 'pine', x: -5.1, z: 0.9, s: 0.75 },
  { kind: 'round', x: 1.2, z: 5.0, s: 0.7 },
  { kind: 'blossom', x: -1.6, z: 4.9, s: 0.75 },
]

const PALETTES: Record<TreeKind, string[]> = {
  round: ['#7fcf6f', '#94db7c', '#6cc067'],
  blossom: ['#ffb3c8', '#ff9fbd', '#ffc7d6'],
  pine: ['#5fb878', '#6fc486', '#80d094'],
}

const sphereGeo = new THREE.IcosahedronGeometry(1, 1)
const coneGeo = new THREE.ConeGeometry(1, 1, 7)
const trunkGeo = new THREE.CylinderGeometry(0.7, 1, 1, 6)
const APPLE_DIRS: [number, number, number][] = [
  [0.7, 0.1, 0.7],
  [-0.8, 0.35, 0.5],
  [0.25, -0.1, -0.95],
  [-0.2, 0.6, 0.8],
].map(([x, y, z]) => {
  const v = new THREE.Vector3(x, y, z).normalize().multiplyScalar(0.92)
  return [v.x, v.y + 0.8, v.z] as [number, number, number]
})

function Tree({ kind, x, z, s }: { kind: TreeKind; x: number; z: number; s: number }) {
  const root = useRef<THREE.Group>(null!)
  const { hovered, handlers } = useHover()
  const { ref: canopy, trigger } = useJelly(hovered, 0.34, 1.07)
  const mats = useMemo(() => PALETTES[kind].map((c) => glowMat(c, 0.8)), [kind])
  useGlow(mats, hovered)
  const y = groundHeight(x, z)
  const rotY = useMemo(() => (x * 7.31 + z * 3.17) % (Math.PI * 2), [x, z])
  const trunkH = kind === 'pine' ? 0.6 : 1.0

  const onClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation()
    if (!isTap(e)) return
    trigger()
    const top = new THREE.Vector3()
    canopy.current.getWorldPosition(top)
    const base = new THREE.Vector3()
    root.current.getWorldPosition(base)
    top.y += (kind === 'pine' ? 1.0 : 0.8) * s
    const leafColors = kind === 'blossom' ? ['#ffb3c8', '#ff8fb1', '#ffe0ea', '#ffffff'] : PALETTES[kind]
    emitParticles({
      kind: 'leaf',
      position: top,
      count: kind === 'blossom' ? 14 : 10,
      colors: leafColors,
      speed: 1.6,
      upward: 1.2,
      gravity: 1.4,
      drag: 1.6,
      life: 2.6,
      size: 0.22,
      spread: 0.7 * s,
      sway: 1.2,
    })
    if (kind === 'round') {
      emitParticles({
        kind: 'ball',
        position: top,
        count: 3,
        colors: ['#ff5d73', '#ff7a5c', '#ffb347'],
        speed: 1.1,
        upward: 1.5,
        gravity: 9,
        drag: 0.3,
        life: 2.4,
        size: 0.2,
        spread: 0.5,
        floor: base.y + 0.1,
      })
    } else if (kind === 'blossom') {
      emitParticles({ kind: 'heart', position: top, count: 3, colors: ['#ff6f9c', '#ff9ec0'], speed: 0.5, upward: 1.4, life: 1.6, size: 0.24, spread: 0.4 })
    } else {
      emitParticles({
        kind: 'ball',
        position: top,
        count: 2,
        colors: ['#a86b4a', '#8d5a3c'],
        speed: 0.9,
        upward: 1.2,
        gravity: 9,
        drag: 0.3,
        life: 2.2,
        size: 0.17,
        spread: 0.4,
        floor: base.y + 0.08,
      })
    }
  }

  return (
    <group ref={root} position={[x, y - 0.05, z]} rotation={[0, rotY, 0]} scale={s} onClick={onClick} {...handlers}>
      <mesh geometry={trunkGeo} material={flatMat('#a9714f')} position={[0, trunkH / 2, 0]} scale={[0.16, trunkH, 0.16]} />
      <group ref={canopy} position={[0, trunkH * 0.85, 0]}>
        {kind === 'pine' ? (
          <>
            <mesh geometry={coneGeo} material={mats[0]} position={[0, 0.55, 0]} scale={[1.0, 1.1, 1.0]} />
            <mesh geometry={coneGeo} material={mats[1]} position={[0, 1.2, 0]} scale={[0.78, 0.95, 0.78]} />
            <mesh geometry={coneGeo} material={mats[2]} position={[0, 1.8, 0]} scale={[0.54, 0.8, 0.54]} />
          </>
        ) : (
          <>
            <mesh geometry={sphereGeo} material={mats[0]} position={[0, 0.8, 0]} scale={0.9} />
            <mesh geometry={sphereGeo} material={mats[1]} position={[0.5, 0.5, 0.2]} scale={0.62} />
            <mesh geometry={sphereGeo} material={mats[2]} position={[-0.45, 0.6, -0.25]} scale={0.58} />
            <mesh geometry={sphereGeo} material={mats[1]} position={[0.05, 1.35, -0.1]} scale={0.5} />
            {kind === 'round' &&
              APPLE_DIRS.map((p, i) => (
                <mesh key={i} geometry={sphereGeo} material={flatMat('#ff6b7d', 0.5)} position={p} scale={0.09} />
              ))}
          </>
        )}
      </group>
    </group>
  )
}

export function Trees() {
  return (
    <>
      {TREES.map((t, i) => (
        <Tree key={i} {...t} />
      ))}
    </>
  )
}
