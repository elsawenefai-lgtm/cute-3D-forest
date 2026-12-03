import { useSyncExternalStore } from 'react'
import { DEFAULT_LOOKS, type Gender, type Look } from './look'
import type { Catch, FishId, FishPhase, RodId } from './fishing'

export type SceneId = 'outdoor' | 'indoor' | 'cafe' | 'bakery' | 'church'
export type Activity = 'idle' | 'walk' | 'sleep' | 'eat' | 'type' | 'read' | 'dress' | 'drink' | 'pray' | 'relax' | 'rest'
/** 咖啡店的飲料 */
export type DrinkId = 'latte' | 'cappuccino' | 'cocoa' | 'matcha'
/** 麵包店的麵包 */
export type BreadId = 'melon' | 'hazelnut' | 'crumble' | 'matcha' | 'peanut' | 'donut' | 'catToast'

export interface AppState {
  scene: SceneId
  /** 這次進入場景的方式，決定小人物出現在哪裡 */
  entry: 'start' | 'fromIndoor' | 'fromOutdoor' | 'fromCafe' | 'fromBakery' | 'fromChurch'
  fading: boolean
  gender: Gender
  looks: Record<Gender, Look>
  panel: 'none' | 'wardrobe' | 'cafeMenu' | 'bakeryShop' | 'fishingGear'
  /** 手上拿著的飲料 */
  holding: DrinkId | null
  /** 提著的麵包紙袋裡有幾個麵包（0 = 沒有提袋子） */
  bag: number
  /** 釣魚：目前階段、使用的釣竿、剛釣到的魚、釣魚圖鑑、提示文字 */
  fishPhase: FishPhase
  rod: RodId | null
  lastCatch: Catch | null
  fishLog: Partial<Record<FishId, number>>
  fishHint: string | null
  /** 滑鼠移到房子上時顯示的名稱 */
  hoverTag: { text: string; icon: string } | null
  activity: Activity
  toast: string | null
}

const SAVE_KEY = 'cute-forest-character-v1'

function load(): Pick<AppState, 'gender' | 'looks'> {
  try {
    const raw = localStorage.getItem(SAVE_KEY)
    if (raw) {
      const saved = JSON.parse(raw) as Partial<AppState>
      if (saved.gender && saved.looks?.boy && saved.looks?.girl) {
        return {
          gender: saved.gender,
          looks: { boy: { ...DEFAULT_LOOKS.boy, ...saved.looks.boy }, girl: { ...DEFAULT_LOOKS.girl, ...saved.looks.girl } },
        }
      }
    }
  } catch {
    /* 無法讀取就用預設值 */
  }
  return { gender: 'girl', looks: DEFAULT_LOOKS }
}

let state: AppState = {
  scene: 'outdoor',
  entry: 'start',
  fading: false,
  activity: 'idle',
  panel: 'none',
  holding: null,
  bag: 0,
  fishPhase: 'off',
  rod: null,
  lastCatch: null,
  fishLog: {},
  fishHint: null,
  hoverTag: null,
  toast: null,
  ...load(),
}

const listeners = new Set<() => void>()

export const appStore = {
  get: () => state,
  set(patch: Partial<AppState>) {
    state = { ...state, ...patch }
    listeners.forEach((l) => l())
    if ('gender' in patch || 'looks' in patch) {
      try {
        localStorage.setItem(SAVE_KEY, JSON.stringify({ gender: state.gender, looks: state.looks }))
      } catch {
        /* 無法儲存也沒關係 */
      }
    }
  },
  subscribe(l: () => void) {
    listeners.add(l)
    return () => {
      listeners.delete(l)
    }
  },
}

export function useApp<T>(selector: (s: AppState) => T): T {
  return useSyncExternalStore(appStore.subscribe, () => selector(appStore.get()))
}

export function updateLook(patch: Partial<Look>) {
  const { gender, looks } = appStore.get()
  appStore.set({ looks: { ...looks, [gender]: { ...looks[gender], ...patch } } })
}

let toastTimer = 0
export function showToast(text: string, ms = 2400) {
  appStore.set({ toast: text })
  window.clearTimeout(toastTimer)
  toastTimer = window.setTimeout(() => appStore.set({ toast: null }), ms)
}

/** 淡出 → 換場景 → 淡入 */
export function goToScene(scene: SceneId) {
  if (state.fading || state.scene === scene) return
  appStore.set({ fading: true, panel: 'none' })
  window.setTimeout(() => {
    const entry = scene !== 'outdoor' ? 'fromOutdoor' : state.scene === 'cafe' ? 'fromCafe' : state.scene === 'bakery' ? 'fromBakery' : state.scene === 'church' ? 'fromChurch' : 'fromIndoor'
    appStore.set({ scene, entry })
    window.setTimeout(() => appStore.set({ fading: false }), 150)
  }, 480)
}
