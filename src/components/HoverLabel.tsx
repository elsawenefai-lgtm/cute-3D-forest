import { useEffect, useState } from 'react'
import { appStore, useApp } from '../lib/store'

/** 放在房子元件裡：滑鼠移到房子上時，把房子名稱交給畫面上的名稱牌 */
export function HoverLabel({ show, text, icon }: { show: boolean; text: string; icon: string; y?: number }) {
  useEffect(() => {
    if (!show) return
    appStore.set({ hoverTag: { text, icon } })
    return () => {
      if (appStore.get().hoverTag?.text === text) appStore.set({ hoverTag: null })
    }
  }, [show, text, icon])
  return null
}

/** 跟著滑鼠的房子名稱牌 */
export function HoverTag() {
  const tag = useApp((s) => s.hoverTag)
  const [pos, setPos] = useState({ x: -999, y: -999 })
  useEffect(() => {
    const onMove = (e: PointerEvent) => setPos({ x: e.clientX, y: e.clientY })
    window.addEventListener('pointermove', onMove)
    return () => window.removeEventListener('pointermove', onMove)
  }, [])
  return (
    <div className={`hover-label ${tag ? 'is-on' : ''}`} style={{ left: pos.x, top: pos.y }} aria-hidden={!tag}>
      {tag && (
        <>
          <span className="hover-label__icon">{tag.icon}</span>
          {tag.text}
        </>
      )}
    </div>
  )
}
