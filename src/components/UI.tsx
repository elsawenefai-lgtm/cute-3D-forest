import { useEffect, useRef, useState } from 'react'
import { DoorOpen, Menu, Moon, MousePointerClick, Pause, RotateCw, Sparkles, Sun, Sunset, User, X } from 'lucide-react'
import type { TimeMode } from '../lib/state'
import { useApp } from '../lib/store'
import { player, setActivity, standUp } from '../lib/player'
import { GenderToggle } from './WardrobePanel'
import { exitChurch } from './ChurchRoom'
import { exitBakery } from './BakeryRoom'
import { exitCafe } from './CafeRoom'
import { exitRoom, wakeUp } from './Room'
import { WeatherBox } from './Weather'

interface UIProps {
  mode: TimeMode
  onModeChange: (m: TimeMode) => void
  autoRotate: boolean
  onAutoRotateChange: (v: boolean) => void
}

const MODES: { id: TimeMode; label: string; Icon: typeof Sun }[] = [
  { id: 'day', label: '白天', Icon: Sun },
  { id: 'dusk', label: '黃昏', Icon: Sunset },
  { id: 'night', label: '夜晚', Icon: Moon },
]

const ACTIVITY_CHIPS = {
  sleep: { text: '💤 呼呼大睡中…', action: '起床' },
  type: { text: '💻 認真打電腦中', action: '起身' },
  read: { text: '📖 專心看書中', action: '放回書' },
  eat: { text: '🍰 享用點心中', action: null },
  drink: { text: '☕ 慢慢品嚐飲料中…', action: '起身' },
  pray: { text: '🙏 參加禮拜中…', action: '起身' },
  relax: { text: '🏖️ 躺在海灘椅上曬太陽～', action: '起身' },
  rest: { text: '🌿 坐在椅子上休息～', action: '起身' },
} as const

function finishActivity() {
  if (player.activity === 'sleep') wakeUp()
  else if (player.pose !== 'stand') standUp()
  else setActivity('idle')
}

export function UI({ mode, onModeChange, autoRotate, onAutoRotateChange }: UIProps) {
  const scene = useApp((s) => s.scene)
  const activity = useApp((s) => s.activity)
  const toast = useApp((s) => s.toast)
  const fading = useApp((s) => s.fading)
  const gender = useApp((s) => s.gender)
  const panelOpen = useApp((s) => s.panel !== 'none')
  const fishing = useApp((s) => s.fishPhase !== 'off')
  const [charOpen, setCharOpen] = useState(false)
  /** 手機版：右上角漢堡選單是否展開 */
  const [menuOpen, setMenuOpen] = useState(false)
  const topRef = useRef<HTMLDivElement>(null)
  // 點選單外面（例如點畫面走路）就把選單收起來
  useEffect(() => {
    if (!menuOpen) return
    const close = (e: PointerEvent) => {
      if (!topRef.current?.contains(e.target as Node)) setMenuOpen(false)
    }
    document.addEventListener('pointerdown', close)
    return () => document.removeEventListener('pointerdown', close)
  }, [menuOpen])
  const indoor = scene === 'indoor'
  const cafe = scene === 'cafe'
  const bakery = scene === 'bakery'
  const church = scene === 'church'
  const inside = indoor || cafe || bakery || church
  const title = church ? { icon: '⛪', text: '森之教堂' } : bakery ? { icon: '🥐', text: '麵包店' } : cafe ? { icon: '☕', text: '貓咪咖啡店' } : indoor ? { icon: '🏠', text: '溫馨小木屋' } : { icon: '🌳', text: '森語島' }
  const hint = church
    ? { main: '點長椅坐下來參加禮拜，點祭壇跟牧師羊打招呼！', sub: '點正面的門就能回到小島' }
    : bakery
    ? { main: '點麵包櫃挑麵包，選好就按「結帳」！', sub: '點右邊的門就能回到小島' }
    : cafe
    ? { main: '點櫃台跟店長貓買飲料，再點桌椅坐下來喝！', sub: '點右邊的門就能回到小島' }
    : indoor
      ? { main: '點衣櫃換裝、小床睡覺、茶几吃點心，點門就能出去！', sub: '書櫃可以看書 · 電腦桌可以打電腦' }
      : { main: '點草地讓小人物走路，點小屋、咖啡店、麵包店或教堂就能進門！', sub: '走到海邊的木棧道上就可以釣魚 🎣' }
  const chip = activity in ACTIVITY_CHIPS ? ACTIVITY_CHIPS[activity as keyof typeof ACTIVITY_CHIPS] : null

  return (
    <div className={`ui ui--${mode}`}>
      <header className="title glass">
        <span className="title__icon">{title.icon}</span>
        <div>
          <h1>{title.text}</h1>
          <p>SYLVORA</p>
        </div>
      </header>

      <div className="topright" ref={topRef}>
      <button className={`menu-btn glass ${menuOpen ? 'is-open' : ''}`} onClick={() => setMenuOpen((v) => !v)} aria-expanded={menuOpen} aria-controls="scene-controls" aria-label={menuOpen ? '關閉選單' : '開啟選單'}>
        {menuOpen ? <X size={20} strokeWidth={2.6} /> : <Menu size={20} strokeWidth={2.6} />}
      </button>
      <nav id="scene-controls" className={`controls glass ${menuOpen ? 'is-open' : ''}`} aria-label="場景控制">
        <div className="segmented" role="radiogroup" aria-label="時間">
          {MODES.map(({ id, label, Icon }) => (
            <button
              key={id}
              role="radio"
              aria-checked={mode === id}
              className={`seg-btn ${mode === id ? 'is-active' : ''}`}
              onClick={() => onModeChange(id)}
              title={label}
            >
              <Icon size={16} strokeWidth={2.4} />
              <span>{label}</span>
            </button>
          ))}
        </div>
        <span className="divider" />
        <button
          className={`toggle-btn ${autoRotate ? 'is-active' : ''}`}
          onClick={() => onAutoRotateChange(!autoRotate)}
          aria-pressed={autoRotate}
          title="自動旋轉"
        >
          {autoRotate ? <Pause size={16} strokeWidth={2.4} /> : <RotateCw size={16} strokeWidth={2.4} />}
          <span>{autoRotate ? '停止旋轉' : '自動旋轉'}</span>
        </button>
        <span className="divider" />
        <div className="popover-wrap">
          <button className={`toggle-btn ${charOpen ? 'is-active' : ''}`} onClick={() => setCharOpen((v) => !v)} aria-expanded={charOpen} title="角色">
            <User size={16} strokeWidth={2.4} />
            <span>角色：{gender === 'boy' ? '男生' : '女生'}</span>
          </button>
          {charOpen && (
            <div className="popover glass">
              <p className="popover__title">選擇你的小人物</p>
              <GenderToggle />
              <p className="popover__note">{indoor ? '點擊衣櫃可以換髮型、衣服和鞋子喔！' : '進小屋打開衣櫃就能換裝喔！'}</p>
            </div>
          )}
        </div>
        {inside && (
          <button className="toggle-btn door-btn" disabled={fading} onClick={() => (church ? exitChurch() : bakery ? exitBakery() : cafe ? exitCafe() : exitRoom())}>
            <DoorOpen size={16} strokeWidth={2.4} />
            <span>出門去</span>
          </button>
        )}
      </nav>
      <WeatherBox />
      </div>

      {chip && !panelOpen && (
        <div className="activity glass" role="status">
          <span>{chip.text}</span>
          {chip.action && (
            <button className="primary-btn primary-btn--small" onClick={finishActivity}>
              {chip.action}
            </button>
          )}
        </div>
      )}

      {toast && <div className="toast glass">{toast}</div>}

      {!panelOpen && !fishing && (
        <div className="hint glass">
          <Sparkles size={16} className="hint__sparkle" />
          <span>{hint.main}</span>
          <span className="hint__sub">
            <MousePointerClick size={13} /> {hint.sub}
          </span>
        </div>
      )}
    </div>
  )
}
