import type { ReactNode } from 'react'
import type { ThreeEvent } from '@react-three/fiber'
import { isTap, useHover, useJelly } from '../lib/interaction'

interface ClickableProps {
  position?: [number, number, number]
  rotation?: [number, number, number]
  onSelect: () => void
  children: ReactNode
  amp?: number
  hoverScale?: number
}

/** 可懸停放大、點擊果凍彈跳的家具外殼 */
export function Clickable({ position, rotation, onSelect, children, amp = 0.08, hoverScale = 1.03 }: ClickableProps) {
  const { hovered, handlers } = useHover()
  const { ref, trigger } = useJelly(hovered, amp, hoverScale)
  const onClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation()
    if (!isTap(e)) return
    trigger()
    onSelect()
  }
  return (
    <group position={position} rotation={rotation}>
      <group ref={ref} onClick={onClick} {...handlers}>
        {children}
      </group>
    </group>
  )
}
