import { Check, Shuffle, X } from 'lucide-react'
import { appStore, updateLook, useApp } from '../lib/store'
import {
  BOTTOM_COLORS, BOTTOM_OPTIONS, HAIR_COLORS, HAIR_OPTIONS, SHOE_COLORS, SKIN_COLORS, TOP_COLORS, TOP_OPTIONS, randomLook,
  type Gender, type Look, type Option,
} from '../lib/look'

function Chips<T extends string>({ options, value, onPick, disabled }: { options: Option<T>[]; value: T; onPick: (v: T) => void; disabled?: boolean }) {
  return (
    <div className="chips" role="radiogroup">
      {options.map((o) => (
        <button
          key={o.id}
          role="radio"
          aria-checked={value === o.id}
          disabled={disabled}
          className={`chip ${value === o.id ? 'is-active' : ''}`}
          onClick={() => onPick(o.id)}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

function Swatches({ colors, value, onPick, label, disabled }: { colors: string[]; value: string; onPick: (c: string) => void; label: string; disabled?: boolean }) {
  return (
    <div className="swatches" role="radiogroup" aria-label={label}>
      {colors.map((c) => (
        <button
          key={c}
          role="radio"
          aria-checked={value === c}
          aria-label={`${label} ${c}`}
          disabled={disabled}
          className={`swatch ${value === c ? 'is-active' : ''}`}
          style={{ background: c }}
          onClick={() => onPick(c)}
        />
      ))}
    </div>
  )
}

export function GenderToggle() {
  const gender = useApp((s) => s.gender)
  const set = (g: Gender) => appStore.set({ gender: g })
  return (
    <div className="gender" role="radiogroup" aria-label="角色性別">
      {(
        [
          ['boy', '👦', '男生'],
          ['girl', '👧', '女生'],
        ] as const
      ).map(([id, emoji, label]) => (
        <button key={id} role="radio" aria-checked={gender === id} className={`gender-btn gender-btn--${id} ${gender === id ? 'is-active' : ''}`} onClick={() => set(id)}>
          <span className="gender-btn__emoji">{emoji}</span>
          {label}
        </button>
      ))}
    </div>
  )
}

/** 衣櫃換裝面板 */
export function WardrobePanel() {
  const open = useApp((s) => s.panel === 'wardrobe')
  const gender = useApp((s) => s.gender)
  const look = useApp((s) => s.looks[s.gender])
  if (!open) return null
  const set = (p: Partial<Look>) => updateLook(p)
  const dress = look.top === 'dress'
  const bottoms = BOTTOM_OPTIONS[gender]
  const bottomValue = bottoms.some((b) => b.id === look.bottom) ? look.bottom : bottoms[0].id

  return (
    <aside className="wardrobe glass" aria-label="衣櫃換裝">
      <header className="wardrobe__head">
        <div>
          <h2>👗 衣櫃換裝</h2>
          <p>點選後小人物會立刻換上</p>
        </div>
        <button className="icon-btn" onClick={() => appStore.set({ panel: 'none' })} aria-label="關閉衣櫃">
          <X size={18} />
        </button>
      </header>

      <div className="wardrobe__body">
        <section>
          <h3>角色</h3>
          <GenderToggle />
        </section>
        <section>
          <h3>髮型</h3>
          <Chips options={HAIR_OPTIONS[gender]} value={look.hair} onPick={(hair) => set({ hair })} />
        </section>
        <section>
          <h3>髮色</h3>
          <Swatches colors={HAIR_COLORS} value={look.hairColor} onPick={(hairColor) => set({ hairColor })} label="髮色" />
        </section>
        <section>
          <h3>衣服</h3>
          <Chips options={TOP_OPTIONS[gender]} value={look.top} onPick={(top) => set({ top })} />
          <Swatches colors={TOP_COLORS} value={look.topColor} onPick={(topColor) => set({ topColor })} label="衣服顏色" />
        </section>
        <section className={dress ? 'is-muted' : ''}>
          <h3>{gender === 'girl' ? '褲子 / 裙子' : '褲子'}</h3>
          {dress && <p className="note">穿洋裝時不需要搭配下身喔</p>}
          <Chips options={bottoms} value={bottomValue} onPick={(bottom) => set({ bottom })} disabled={dress} />
          <Swatches colors={BOTTOM_COLORS} value={look.bottomColor} onPick={(bottomColor) => set({ bottomColor })} label="下身顏色" disabled={dress} />
        </section>
        <section>
          <h3>鞋子</h3>
          <Swatches colors={SHOE_COLORS} value={look.shoeColor} onPick={(shoeColor) => set({ shoeColor })} label="鞋子顏色" />
        </section>
        <section>
          <h3>膚色</h3>
          <Swatches colors={SKIN_COLORS} value={look.skin} onPick={(skin) => set({ skin })} label="膚色" />
        </section>
      </div>

      <footer className="wardrobe__foot">
        <button className="ghost-btn" onClick={() => set(randomLook(gender))}>
          <Shuffle size={15} /> 隨機搭配
        </button>
        <button className="primary-btn" onClick={() => appStore.set({ panel: 'none' })}>
          <Check size={15} /> 完成
        </button>
      </footer>
    </aside>
  )
}
