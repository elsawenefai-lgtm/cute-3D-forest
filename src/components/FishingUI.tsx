import { useEffect } from 'react'
import { Anchor, X } from 'lucide-react'
import { appStore, useApp } from '../lib/store'
import { FISH, RODS, continueFishing, fishAction, fishById, rodById, stopFishing, openGear, chooseRod, type FishPhase } from '../lib/fishing'

/** 釣竿的小圖示：竿身顏色 + 線 + 浮標 */
function RodIcon({ color }: { color: string }) {
  return (
    <svg viewBox="0 0 48 48" width="46" height="46" aria-hidden="true">
      <circle cx="24" cy="24" r="23" fill="#ffffff" opacity="0.8" />
      <line x1="10" y1="40" x2="36" y2="9" stroke={color} strokeWidth="4" strokeLinecap="round" />
      <line x1="10" y1="40" x2="16" y2="33" stroke="#8d6a55" strokeWidth="5" strokeLinecap="round" />
      <circle cx="15" cy="35" r="3" fill="#cfd6e0" />
      <path d="M36 9 Q 40 22 38 30" stroke="#9aa6b5" strokeWidth="1.2" fill="none" />
      <circle cx="38" cy="32" r="3.2" fill="#ff5c7a" />
      <path d="M34.8 32 a3.2 3.2 0 0 0 6.4 0 z" fill="#ffffff" />
    </svg>
  )
}

const stars = (n: number) => '★'.repeat(n) + '☆'.repeat(4 - n)

/** 出發釣魚前的道具框：選一支釣竿 */
function GearPanel() {
  const open = useApp((s) => s.panel === 'fishingGear')
  const rod = useApp((s) => s.rod)
  const log = useApp((s) => s.fishLog)
  if (!open) return null
  const found = FISH.filter((f) => log[f.id]).length
  return (
    <aside className="wardrobe cafe-menu fishing-gear glass" aria-label="釣魚道具">
      <header className="wardrobe__head">
        <div>
          <h2>🎣 釣魚道具</h2>
          <p>選一支釣竿，在木棧道上拋竿釣魚吧！</p>
        </div>
        <button className="icon-btn" onClick={() => (appStore.get().fishPhase === 'off' ? stopFishing() : appStore.set({ panel: 'none' }))} aria-label="關閉釣魚道具">
          <X size={18} />
        </button>
      </header>
      <div className="wardrobe__body">
        {RODS.map((r) => (
          <div key={r.id} className={`menu-item ${rod === r.id ? 'is-picked' : ''}`}>
            <span className="menu-item__cup rod-icon">
              <RodIcon color={r.color} />
            </span>
            <div className="menu-item__text">
              <strong>{r.name}</strong>
              <small>{r.desc}</small>
              <span className="rod-stats">
                拉竿時間 {r.window.toFixed(2)} 秒{r.rare > 1 ? ` · 稀有魚 ×${r.rare}` : ''}
              </span>
            </div>
            <button className="primary-btn primary-btn--small" onClick={() => chooseRod(r.id)}>
              {rod === r.id ? '就用這支' : '使用'}
            </button>
          </div>
        ))}
        <section className="fish-dex">
          <h3>
            釣魚圖鑑 <span>{found} / {FISH.length}</span>
          </h3>
          <div className="fish-dex__grid">
            {FISH.map((f) => (
              <span key={f.id} className={`fish-chip ${log[f.id] ? 'is-found' : ''}`} style={log[f.id] ? { background: f.color } : undefined} title={log[f.id] ? `${f.name} × ${log[f.id]}` : '還沒釣到'}>
                {log[f.id] ? f.emoji : '？'} {log[f.id] ? f.name : '？？？'}
              </span>
            ))}
          </div>
        </section>
      </div>
    </aside>
  )
}

const STATUS: Record<FishPhase, { text: string; button: string; ready: boolean; urgent?: boolean }> = {
  off: { text: '', button: '', ready: false },
  ready: { text: '按「拋竿」把浮標丟進海裡', button: '拋竿', ready: true },
  casting: { text: '咻～拋出去了！', button: '拋竿中…', ready: false },
  waiting: { text: '等待魚兒上鉤…（浮標在水面上漂呀漂）', button: '拉竿', ready: true },
  nibble: { text: '浮標在動！有魚在試探…等水花出現再拉！', button: '拉竿', ready: true },
  bite: { text: '水花！快拉起來！', button: '拉起！', ready: true, urgent: true },
  reeling: { text: '用力拉～！', button: '拉起來了', ready: false },
  caught: { text: '釣到了！', button: '再拋一次', ready: true },
  escaped: { text: '', button: '拋竿', ready: false },
}

/** 釣魚中的操作框（也可以按空白鍵） */
function FishingHud() {
  const phase = useApp((s) => s.fishPhase)
  const rod = useApp((s) => s.rod)
  const hint = useApp((s) => s.fishHint)
  const panel = useApp((s) => s.panel)
  const caught = useApp((s) => s.lastCatch)

  useEffect(() => {
    if (phase === 'off') return
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== 'Space' || e.repeat) return
      const el = e.target as HTMLElement | null
      if (el && (el.tagName === 'BUTTON' || el.tagName === 'INPUT')) return
      e.preventDefault()
      fishAction()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [phase])

  if (phase === 'off' || panel !== 'none' || !rod || (phase === 'caught' && caught)) return null
  const st = STATUS[phase]
  const text = hint && (phase === 'ready' || phase === 'escaped') ? hint : st.text
  return (
    <div className={`fishing-hud glass ${st.urgent ? 'is-urgent' : ''}`} role="status">
      <div className="fishing-hud__text">
        <span className="fishing-hud__rod">🎣 {rodById(rod).name}</span>
        <span aria-live="polite">{text}</span>
      </div>
      <div className="fishing-hud__btns">
        <button className={`primary-btn fishing-hud__main ${st.urgent ? 'is-urgent' : ''}`} disabled={!st.ready} onClick={() => fishAction()}>
          {st.button}
          <kbd>Space</kbd>
        </button>
        <button className="ghost-btn" onClick={() => openGear()} disabled={phase !== 'ready' && phase !== 'escaped'}>
          換釣竿
        </button>
        <button className="ghost-btn" onClick={() => stopFishing()}>
          <Anchor size={14} /> 收竿
        </button>
      </div>
    </div>
  )
}

/** 釣到魚時的文字框 */
function CatchDialog() {
  const caught = useApp((s) => s.lastCatch)
  const phase = useApp((s) => s.fishPhase)
  if (!caught || phase !== 'caught') return null
  const f = fishById(caught.id)
  const size = caught.size >= 100 ? `${(caught.size / 100).toFixed(1)} 公尺` : `${caught.size} 公分`
  return (
    <div className="catch glass" role="dialog" aria-label={`釣到${f.name}`}>
      <div className="catch__badge" style={{ background: f.color }}>
        <span>{f.emoji}</span>
      </div>
      <div className="catch__body">
        <p className="catch__bubble">{caught.line}</p>
        <div className="catch__meta">
          <strong>{f.name}</strong>
          <span className="catch__stars" aria-label={`稀有度 ${f.rarity}`}>
            {stars(f.rarity)}
          </span>
          <span>{size}</span>
        </div>
        <div className="catch__btns">
          <button className="primary-btn" onClick={() => continueFishing()} autoFocus>
            繼續釣魚
          </button>
          <button className="ghost-btn" onClick={() => stopFishing()}>
            收竿
          </button>
        </div>
      </div>
    </div>
  )
}

export function FishingUI() {
  // 離開戶外場景就關掉
  const scene = useApp((s) => s.scene)
  useEffect(() => {
    if (scene !== 'outdoor' && appStore.get().fishPhase !== 'off') stopFishing()
  }, [scene])
  return (
    <>
      <GearPanel />
      <FishingHud />
      <CatchDialog />
    </>
  )
}
