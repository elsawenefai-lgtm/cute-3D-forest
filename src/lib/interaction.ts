import { useRef, useState } from 'react'
import { useCursor } from '@react-three/drei'
import { useFrame, type ThreeEvent } from '@react-three/fiber'
import * as THREE from 'three'

/** 區分「點擊」與「拖曳鏡頭」：拖曳超過幾個像素就不算點擊 */
export function isTap(e: ThreeEvent<MouseEvent>) {
  return e.delta <= 6
}

/** 懸停狀態 + 手指游標 */
export function useHover() {
  const [hovered, setHovered] = useState(false)
  useCursor(hovered)
  const handlers = {
    onPointerOver: (e: ThreeEvent<PointerEvent>) => {
      e.stopPropagation()
      setHovered(true)
    },
    onPointerOut: () => setHovered(false),
  }
  return { hovered, handlers }
}

/** 果凍彈跳 + 懸停放大 */
export function useJelly(hovered: boolean, amp = 0.3, hoverScale = 1.06) {
  const ref = useRef<THREE.Group>(null!)
  const t = useRef(100)
  const hs = useRef(1)
  useFrame((_, dt) => {
    t.current += dt
    hs.current = THREE.MathUtils.damp(hs.current, hovered ? hoverScale : 1, 10, dt)
    const k = t.current
    const a = amp * Math.exp(-3.2 * k) * Math.sin(17 * k)
    ref.current?.scale.set(hs.current * (1 - a * 0.5), hs.current * (1 + a), hs.current * (1 - a * 0.5))
  })
  return {
    ref,
    trigger: () => {
      t.current = 0
    },
  }
}

/** 懸停時讓一組材質微微發亮 */
export function useGlow(materials: THREE.MeshStandardMaterial[], hovered: boolean, strength = 0.22) {
  const v = useRef(0)
  useFrame((_, dt) => {
    v.current = THREE.MathUtils.damp(v.current, hovered ? strength : 0, 10, dt)
    for (const m of materials) m.emissiveIntensity = v.current
  })
}

/** 擋住射線（讓草地、岩石遮住後面的可互動物件） */
export const blockPointer = {
  onClick: (e: ThreeEvent<MouseEvent>) => e.stopPropagation(),
  onPointerOver: (e: ThreeEvent<PointerEvent>) => e.stopPropagation(),
}
