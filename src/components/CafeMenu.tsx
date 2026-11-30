import { X } from 'lucide-react'
import { appStore, useApp } from '../lib/store'
import { DRINKS } from '../lib/cafeLayout'
import { buyDrink } from './CafeRoom'

/** 咖啡店的點餐菜單 */
export function CafeMenu() {
  const open = useApp((s) => s.panel === 'cafeMenu')
  const holding = useApp((s) => s.holding)
  if (!open) return null
  return (
    <aside className="wardrobe cafe-menu glass" aria-label="咖啡店菜單">
      <header className="wardrobe__head">
        <div>
          <h2>☕ 貓咪咖啡店菜單</h2>
          <p>店長貓親手沖泡，點一杯帶去座位喝吧！</p>
        </div>
        <button className="icon-btn" onClick={() => appStore.set({ panel: 'none' })} aria-label="關閉菜單">
          <X size={18} />
        </button>
      </header>
      <div className="wardrobe__body">
        {DRINKS.map((d) => (
          <div key={d.id} className="menu-item">
            <span className="menu-item__cup" style={{ background: d.color }}>
              {d.emoji}
            </span>
            <div className="menu-item__text">
              <strong>{d.name}</strong>
              <small>{d.desc}</small>
            </div>
            <div className="menu-item__buy">
              <span className="menu-item__price">${d.price}</span>
              <button className="primary-btn primary-btn--small" onClick={() => buyDrink(d.id)}>
                {holding === d.id ? '再來一杯' : '購買'}
              </button>
            </div>
          </div>
        ))}
        {holding && <p className="note">手上已經有一杯了，再買會換成新的那杯喔</p>}
      </div>
    </aside>
  )
}
