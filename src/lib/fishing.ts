import * as THREE from 'three'
import { appStore } from './store'
import { player, walkHooks } from './player'

/* ================================================================== */
/*  釣竿與魚的資料                                                      */
/* ================================================================== */

export type RodId = 'bamboo' | 'sakura' | 'star'
export type FishId = 'snapper' | 'seabass' | 'karei' | 'mackerel' | 'flounder' | 'seahorse' | 'squid' | 'oarfish'
export type FishShape = 'fish' | 'slim' | 'flat' | 'seahorse' | 'squid' | 'long'

export interface Rod {
  id: RodId
  name: string
  desc: string
  /** 竿身顏色 */
  color: string
  /** 出現水花後可以拉起的秒數 */
  window: number
  /** 稀有魚的機率倍數 */
  rare: number
}

export const RODS: Rod[] = [
  { id: 'bamboo', name: '竹子釣竿', desc: '輕巧好上手的入門釣竿', color: '#c9b46a', window: 0.95, rare: 1 },
  { id: 'sakura', name: '櫻花釣竿', desc: '反應時間比較長，比較好拉起來', color: '#ff9ec0', window: 1.35, rare: 1 },
  { id: 'star', name: '星星釣竿', desc: '比較容易釣到稀有的魚，但要眼明手快', color: '#b9a3f5', window: 0.8, rare: 2.6 },
]
export const rodById = (id: RodId) => RODS.find((r) => r.id === id)!

export interface Fish {
  id: FishId
  name: string
  emoji: string
  color: string
  /** 第二個顏色（肚子、斑點、鰭） */
  accent: string
  shape: FishShape
  /** 出現機率的權重 */
  weight: number
  rarity: number
  size: [number, number]
}

export const FISH: Fish[] = [
  { id: 'snapper', name: '鯛魚', emoji: '🐟', color: '#ff8f9a', accent: '#ffd6db', shape: 'fish', weight: 18, rarity: 2, size: [25, 45] },
  { id: 'seabass', name: '鱸魚', emoji: '🐟', color: '#9fb4cc', accent: '#eef3f8', shape: 'fish', weight: 20, rarity: 1, size: [30, 60] },
  { id: 'karei', name: '鰈魚', emoji: '🐟', color: '#c8a27a', accent: '#f3e3cf', shape: 'flat', weight: 16, rarity: 2, size: [20, 40] },
  { id: 'mackerel', name: '竹筴魚', emoji: '🐟', color: '#7fb8e0', accent: '#e8f4fb', shape: 'slim', weight: 24, rarity: 1, size: [15, 30] },
  { id: 'flounder', name: '比目魚', emoji: '🐟', color: '#d8bf96', accent: '#a9865f', shape: 'flat', weight: 12, rarity: 2, size: [25, 55] },
  { id: 'seahorse', name: '海馬', emoji: '🐠', color: '#ffb347', accent: '#ffe0a3', shape: 'seahorse', weight: 6, rarity: 3, size: [8, 15] },
  { id: 'squid', name: '魷魚', emoji: '🦑', color: '#ffc4cf', accent: '#ff8fa6', shape: 'squid', weight: 10, rarity: 2, size: [20, 40] },
  { id: 'oarfish', name: '皇帶魚', emoji: '🎏', color: '#e4eaf2', accent: '#ff6b7f', shape: 'long', weight: 2.5, rarity: 4, size: [300, 500] },
]
export const fishById = (id: FishId) => FISH.find((f) => f.id === id)!

const BRAGS = ['我的釣魚技術不錯吧！', '今天運氣真好！', '好大一隻～太開心了！', '要記進釣魚圖鑑囉！', '再來一隻也沒問題！']

function pickFish(rod: Rod): Fish {
  const weights = FISH.map((f) => f.weight * (f.rarity >= 3 ? rod.rare : 1))
  let r = Math.random() * weights.reduce((a, b) => a + b, 0)
  for (let i = 0; i < FISH.length; i++) {
    r -= weights[i]
    if (r <= 0) return FISH[i]
  }
  return FISH[0]
}

/* ================================================================== */
/*  釣魚狀態                                                            */
/* ================================================================== */

export type FishPhase = 'off' | 'ready' | 'casting' | 'waiting' | 'nibble' | 'bite' | 'reeling' | 'caught' | 'escaped'

export interface Catch {
  id: FishId
  size: number
  line: string
}

/** 每幀用到的釣魚數值（不經過 React） */
export const fishFx = {
  phase: 'off' as FishPhase,
  /** 進入這個階段多久了 */
  t: 0,
  /** 這個階段要持續多久 */
  dur: 0,
  /** 浮標落水的位置 */
  target: new THREE.Vector3(),
  /** 竿尖的世界座標（由小人物每幀更新） */
  tip: new THREE.Vector3(),
  /** 拉起來的手的位置（由小人物每幀更新） */
  hand: new THREE.Vector3(),
  /** 這次上鉤的魚 */
  fish: null as Fish | null,
  /** 拋竿的方向（朝海面） */
  facing: 0,
}

function setPhase(phase: FishPhase, dur = 0) {
  fishFx.phase = phase
  fishFx.t = 0
  fishFx.dur = dur
  if (appStore.get().fishPhase !== phase) appStore.set({ fishPhase: phase })
}

/** 選好釣竿，準備開始釣魚 */
export function chooseRod(id: RodId) {
  appStore.set({ rod: id, panel: 'none', lastCatch: null })
  player.targetFacing = fishFx.facing
  setPhase('ready')
}

export function openGear() {
  appStore.set({ panel: 'fishingGear' })
}

/** 收起釣竿 */
export function stopFishing() {
  if (fishFx.phase === 'off' && appStore.get().panel !== 'fishingGear') return
  setPhase('off')
  if (appStore.get().panel === 'fishingGear') appStore.set({ panel: 'none' })
  appStore.set({ lastCatch: null })
}

/** 主要按鈕（也可以按空白鍵）：依照階段拋竿或拉起 */
export function fishAction() {
  const { rod } = appStore.get()
  if (!rod) return
  const ph = fishFx.phase
  if (ph === 'ready' || ph === 'caught') {
    // 拋竿：浮標落在面前的海面上
    appStore.set({ lastCatch: null, fishHint: null })
    player.targetFacing = fishFx.facing
    const dir = new THREE.Vector3(Math.sin(fishFx.facing), 0, Math.cos(fishFx.facing))
    const side = new THREE.Vector3(dir.z, 0, -dir.x)
    fishFx.target.copy(player.pos).addScaledVector(dir, 1.9 + Math.random() * 0.6).addScaledVector(side, (Math.random() - 0.5) * 0.9)
    setPhase('casting', 0.75)
  } else if (ph === 'waiting') {
    appStore.set({ fishHint: '還沒有魚上鉤喔～耐心等一下' })
    setPhase('ready')
  } else if (ph === 'nibble') {
    appStore.set({ fishHint: '太早拉了！魚被嚇跑了…' })
    setPhase('escaped', 1.8)
  } else if (ph === 'bite') {
    setPhase('reeling', 0.85)
  }
}

/** 由 3D 場景每幀呼叫，推進釣魚的計時 */
export function updateFishing(dt: number) {
  const fx = fishFx
  if (fx.phase === 'off') return
  fx.t += dt
  const rod = appStore.get().rod ? rodById(appStore.get().rod!) : RODS[0]
  switch (fx.phase) {
    case 'casting':
      if (fx.t >= fx.dur) setPhase('waiting', 2 + Math.random() * 4)
      break
    case 'waiting':
      if (fx.t >= fx.dur) {
        fx.fish = pickFish(rod)
        setPhase('nibble', 1.1 + Math.random() * 1.6)
      }
      break
    case 'nibble':
      if (fx.t >= fx.dur) setPhase('bite', rod.window)
      break
    case 'bite':
      if (fx.t >= fx.dur) {
        appStore.set({ fishHint: '啊…魚跑掉了！再試一次吧' })
        setPhase('escaped', 1.8)
      }
      break
    case 'reeling':
      if (fx.t >= fx.dur && fx.fish) {
        const f = fx.fish
        const size = Math.round(f.size[0] + Math.random() * (f.size[1] - f.size[0]))
        const line = `釣到${f.name}了！${BRAGS[Math.floor(Math.random() * BRAGS.length)]}`
        const log = { ...appStore.get().fishLog }
        log[f.id] = (log[f.id] ?? 0) + 1
        appStore.set({ lastCatch: { id: f.id, size, line }, fishLog: log })
        player.cheer = 100
        setPhase('caught')
      }
      break
    case 'escaped':
      if (fx.t >= fx.dur) {
        appStore.set({ fishHint: null })
        setPhase('ready')
      }
      break
  }
}

/** 離開木棧道或下新指令時自動收竿 */
export function isFishing() {
  return fishFx.phase !== 'off'
}

walkHooks.onWalk = () => {
  if (fishFx.phase !== 'off') stopFishing()
}

/** 看完釣到的魚，繼續釣下一隻 */
export function continueFishing() {
  appStore.set({ lastCatch: null, fishHint: null })
  setPhase('ready')
}
