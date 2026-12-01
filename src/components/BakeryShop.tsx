import { useEffect, useState } from 'react'
import { Minus, Plus, ShoppingBag, X } from 'lucide-react'
import { appStore, useApp, type BreadId } from '../lib/store'
import { BREADS } from '../lib/bakeryLayout'
import { checkout } from './BakeryRoom'

type Cart = Partial<Record<BreadId, number>>

/** 麵包店的麵包櫃：挑選麵包放進購物籃，再一起結帳 */
export function BakeryShop() {
  const open = useApp((s) => s.panel === 'bakeryShop')
  const [cart, setCart] = useState<Cart>({})
  useEffect(() => {
    if (open) setCart({})
  }, [open])
  if (!open) return null

  const add = (id: BreadId, d: number) => setCart((c) => ({ ...c, [id]: Math.max(0, Math.min(9, (c[id] ?? 0) + d)) }))
  const count = BREADS.reduce((a, b) => a + (cart[b.id] ?? 0), 0)
  const total = BREADS.reduce((a, b) => a + (cart[b.id] ?? 0) * b.price, 0)

  return (
    <aside className="wardrobe cafe-menu bakery-shop glass" aria-label="麵包櫃">
      <header className="wardrobe__head">
        <div>
          <h2>🥐 今日麵包櫃</h2>
          <p>店長熊每天早上現烤，挑好就到收銀台結帳吧！</p>
        </div>
        <button className="icon-btn" onClick={() => appStore.set({ panel: 'none' })} aria-label="關閉麵包櫃">
          <X size={18} />
        </button>
      </header>
      <div className="wardrobe__body">
        {BREADS.map((b) => {
          const n = cart[b.id] ?? 0
          return (
            <div key={b.id} className={`menu-item ${n ? 'is-picked' : ''}`}>
              <span className="menu-item__cup" style={{ background: b.color }}>
                {b.emoji}
              </span>
              <div className="menu-item__text">
                <strong>{b.name}</strong>
                <small>{b.desc}</small>
                <span className="menu-item__price">${b.price}</span>
              </div>
              <div className="qty" role="group" aria-label={`${b.name} 數量`}>
                <button className="qty__btn" onClick={() => add(b.id, -1)} disabled={!n} aria-label={`少一個${b.name}`}>
                  <Minus size={14} strokeWidth={2.6} />
                </button>
                <span className="qty__n" aria-live="polite">
                  {n}
                </span>
                <button className="qty__btn" onClick={() => add(b.id, 1)} aria-label={`多一個${b.name}`}>
                  <Plus size={14} strokeWidth={2.6} />
                </button>
              </div>
            </div>
          )
        })}
      </div>
      <footer className="checkout">
        <div className="checkout__sum">
          <span>
            <ShoppingBag size={15} /> 購物籃 {count} 個
          </span>
          <strong>共 ${total}</strong>
        </div>
        <button className="primary-btn" disabled={!count} onClick={() => checkout(cart)}>
          結帳
        </button>
      </footer>
    </aside>
  )
}
