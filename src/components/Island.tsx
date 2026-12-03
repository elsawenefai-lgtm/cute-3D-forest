import { useLayoutEffect, useMemo, useRef, type ReactNode } from 'react'
import { type ThreeEvent } from '@react-three/fiber'
import * as THREE from 'three'
import { groundHeight, hash } from '../lib/terrain'
import { blockPointer } from '../lib/interaction'
import { islandR, tierHeight } from '../lib/islandLayout'

/** 小島的根節點（小島現在穩穩地坐在海上，不再漂浮） */
export function IslandRoot({ children }: { children: ReactNode }) {
  return <group>{children}</group>
}

/** 將所有子物件設為投射 / 接收陰影 */
export function Shadowed({ children }: { children: ReactNode }) {
  const ref = useRef<THREE.Group>(null!)
  useLayoutEffect(() => {
    ref.current.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) {
        o.castShadow = true
        o.receiveShadow = true
      }
    })
  })
  return <group ref={ref}>{children}</group>
}

const GRASS = ['#bfe6ac', '#b6e2a3', '#c7eab5', '#b0dd9d']
const CLIFF = new THREE.Color('#dcc196')

const NA = 320
const NR = 96

/** 不規則形狀的草地：以極座標網格鋪滿小島輪廓，上層高台的陡坡會變成土色 */
function Ground({ onClick }: { onClick?: (e: ThreeEvent<MouseEvent>) => void }) {
  const geometry = useMemo(() => {
    const pos: number[] = [0, groundHeight(0, 0), 0]
    for (let j = 1; j <= NR; j++) {
      for (let i = 0; i < NA; i++) {
        const a = (i / NA) * Math.PI * 2
        // 越靠外圈越密，邊緣比較平滑
        const k = j / NR
        const r = islandR(a) * Math.pow(k, 0.85)
        const x = Math.cos(a) * r
        const z = Math.sin(a) * r
        pos.push(x, groundHeight(x, z), z)
      }
    }
    const idx: number[] = []
    for (let i = 0; i < NA; i++) idx.push(0, 1 + ((i + 1) % NA), 1 + i)
    for (let j = 1; j < NR; j++) {
      for (let i = 0; i < NA; i++) {
        const a = 1 + (j - 1) * NA + i
        const b = 1 + (j - 1) * NA + ((i + 1) % NA)
        const c = 1 + j * NA + i
        const d = 1 + j * NA + ((i + 1) % NA)
        idx.push(a, b, c, b, d, c)
      }
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    g.setIndex(idx)
    g.computeVertexNormals()
    // 顏色：草地帶一點雜色；高台陡坡露出土色
    const colors = new Float32Array((pos.length / 3) * 3)
    const c = new THREE.Color()
    const n = g.attributes.normal as THREE.BufferAttribute
    for (let v = 0; v < pos.length / 3; v++) {
      const x = pos[v * 3]
      const y = pos[v * 3 + 1]
      const z = pos[v * 3 + 2]
      const h = hash(Math.round(x * 3), Math.round(z * 3), 3)
      c.set(GRASS[Math.floor(h * GRASS.length)]).offsetHSL(0, 0, (y - tierHeight(x, z)) * 0.1)
      const steep = THREE.MathUtils.smoothstep(1 - n.getY(v), 0.12, 0.35)
      c.lerp(CLIFF, steep)
      c.toArray(colors, v * 3)
    }
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3))
    return g
  }, [])

  return (
    <mesh geometry={geometry} receiveShadow {...blockPointer} onClick={onClick ?? blockPointer.onClick}>
      <meshStandardMaterial vertexColors roughness={0.95} />
    </mesh>
  )
}

/**
 * 沿著小島輪廓「拉」出一圈：profile 的每個點是（離邊緣多遠, 高度）。
 * rough 讓岩壁有一點凹凸。
 */
function edgeLoft(profile: [number, number][], rough = 0, colorAt?: (y: number, a: number) => THREE.Color) {
  const pos: number[] = []
  const col: number[] = []
  const idx: number[] = []
  const P = profile.length
  for (let i = 0; i < NA; i++) {
    const a = (i / NA) * Math.PI * 2
    const R = islandR(a)
    // 台地剛好碰到小島邊緣時，岩壁頂端跟著抬高
    const eh = tierHeight(Math.cos(a) * (R - 0.05), Math.sin(a) * (R - 0.05))
    for (let p = 0; p < P; p++) {
      const [dr, y] = profile[p]
      const bump = rough ? rough * (Math.sin(a * 23 + y * 3.1) * 0.5 + Math.sin(a * 57 + y * 7.3) * 0.3 + Math.sin(a * 9 - y * 2) * 0.4) : 0
      const r = R + dr + (p > 0 && p < P - 1 ? bump : bump * 0.4)
      const yy = y + eh * Math.max(0, 1 + y / 3.4)
      pos.push(Math.cos(a) * r, yy, Math.sin(a) * r)
      if (colorAt) colorAt(yy, a).toArray(col, col.length)
    }
  }
  for (let i = 0; i < NA; i++) {
    for (let p = 0; p < P - 1; p++) {
      const a = i * P + p
      const b = ((i + 1) % NA) * P + p
      idx.push(a, a + 1, b, b, a + 1, b + 1)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  if (colorAt) g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

const STRATA = ['#e3c79c', '#d6b585', '#c9a877', '#d9bb8c', '#bf9c6c'].map((c) => new THREE.Color(c))

/** 草地外緣的圓潤草皮 + 下面的岩壁（一路延伸到海裡） */
function Cliff() {
  const { rim, cliff } = useMemo(
    () => ({
      rim: edgeLoft([
        [-0.02, 0.0],
        [0.14, -0.07],
        [0.24, -0.22],
        [0.22, -0.36],
        [0.12, -0.46],
      ]),
      cliff: edgeLoft(
        [
          [0.1, -0.38],
          [0.22, -0.7],
          [0.3, -1.05],
          [0.38, -1.45],
          [0.55, -2.2],
          [0.9, -3.4],
        ],
        0.07,
        (y, a) => {
          const band = Math.floor((-y + Math.sin(a * 5) * 0.12) * 3.2)
          return STRATA[((band % STRATA.length) + STRATA.length) % STRATA.length].clone().offsetHSL(0, 0, Math.sin(a * 31) * 0.015)
        },
      ),
    }),
    [],
  )
  return (
    <group>
      <mesh geometry={rim} receiveShadow castShadow {...blockPointer}>
        <meshStandardMaterial color="#b5e0a3" roughness={0.9} side={THREE.DoubleSide} />
      </mesh>
      <mesh geometry={cliff} receiveShadow castShadow {...blockPointer}>
        <meshStandardMaterial vertexColors roughness={0.95} side={THREE.DoubleSide} />
      </mesh>
    </group>
  )
}

export function Island({ onGroundClick }: { onGroundClick?: (e: ThreeEvent<MouseEvent>) => void }) {
  return (
    <>
      <Ground onClick={onGroundClick} />
      <Cliff />
    </>
  )
}
