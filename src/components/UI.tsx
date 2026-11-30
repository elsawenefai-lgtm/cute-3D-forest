import { useState } from 'react'
import { DoorOpen, House, Moon, MousePointerClick, Pause, RotateCw, Sparkles, Sun, Sunset, User } from 'lucide-react'
import type { TimeMode } from '../lib/state'
import { useApp } from '../lib/store'
import { player, setActivity, standUp } from '../lib/player'
import { GenderToggle } from './WardrobePanel'
import { enterCabin } from './Outdoor'
import { exitRoom, wakeUp } from './Room'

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
  const wardrobeOpen = useApp((s) => s.panel === 'wardrobe')
  const [charOpen, setCharOpen] = useState(false)
  const indoor = scene === 'indoor'
  const chip = activity in ACTIVITY_CHIPS ? ACTIVITY_CHIPS[activity as keyof typeof ACTIVITY_CHIPS] : null

  return (
    <div className={`ui ui--${mode}`}>
      <header className="title glass">
        <span className="title__icon">{indoor ? '🏠' : '🌸'}</span>
        <div>
          <h1>{indoor ? '溫馨小木屋' : '粉粉森林小島'}</h1>
          <p>Cute 3D Interactive Forest Island</p>
        </div>
      </header>

      <nav className="controls glass" aria-label="場景控制">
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
        <button className="toggle-btn door-btn" disabled={fading} onClick={() => (indoor ? exitRoom() : enterCabin())}>
          {indoor ? <DoorOpen size={16} strokeWidth={2.4} /> : <House size={16} strokeWidth={2.4} />}
          <span>{indoor ? '出門去' : '進小屋'}</span>
        </button>
      </nav>

      {chip && !wardrobeOpen && (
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

      {!wardrobeOpen && (
        <div className="hint glass">
          <Sparkles size={16} className="hint__sparkle" />
          <span>{indoor ? '點衣櫃換裝、小床睡覺、茶几吃點心，點門就能出去！' : '點草地讓小人物走路，點小木屋就能進門！'}</span>
          <span className="hint__sub">
            <MousePointerClick size={13} /> {indoor ? '書櫃可以看書 · 電腦桌可以打電腦' : '也試試點小樹、小動物、信箱和小水池'}
          </span>
        </div>
      )}
    </div>
  )
}
