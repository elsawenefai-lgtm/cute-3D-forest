import * as THREE from 'three'

export type TimeMode = 'day' | 'dusk' | 'night'

export const MODE_INDEX: Record<TimeMode, number> = { day: 0, dusk: 1, night: 2 }

interface PresetDef {
  skyTop: string
  skyBottom: string
  sun: string
  sunIntensity: number
  hemiSky: string
  hemiGround: string
  hemiIntensity: number
  ambient: number
  orb: string
  cloud: string
  glow: number
  firefly: number
  stars: number
}

const PRESET_DEFS: PresetDef[] = [
  // 白天：粉嫩晴空
  {
    skyTop: '#ffb8d2', skyBottom: '#fff0e8', sun: '#fff1e0', sunIntensity: 2.6,
    hemiSky: '#ffe6f1', hemiGround: '#bfe3a8', hemiIntensity: 1.25, ambient: 0.45,
    orb: '#fff6d8', cloud: '#ffffff', glow: 0.12, firefly: 0.35, stars: 0,
  },
  // 黃昏：蜜桃橘粉
  {
    skyTop: '#f37ea6', skyBottom: '#ffc996', sun: '#ffab7a', sunIntensity: 1.7,
    hemiSky: '#ffb3c6', hemiGround: '#9a7bb0', hemiIntensity: 0.9, ambient: 0.35,
    orb: '#ffcf9e', cloud: '#ffd9e3', glow: 0.65, firefly: 0.75, stars: 0.2,
  },
  // 夜晚：薰衣草星空
  {
    skyTop: '#221c47', skyBottom: '#6d4f92', sun: '#aeb9ff', sunIntensity: 0.55,
    hemiSky: '#6c5fb0', hemiGround: '#2c2648', hemiIntensity: 0.55, ambient: 0.22,
    orb: '#f4efff', cloud: '#9a8cc4', glow: 1.25, firefly: 1, stars: 1,
  },
]

type ColorKeys = 'skyTop' | 'skyBottom' | 'sun' | 'hemiSky' | 'hemiGround' | 'orb' | 'cloud'
type NumKeys = 'sunIntensity' | 'hemiIntensity' | 'ambient' | 'glow' | 'firefly' | 'stars'
const COLOR_KEYS: ColorKeys[] = ['skyTop', 'skyBottom', 'sun', 'hemiSky', 'hemiGround', 'orb', 'cloud']
const NUM_KEYS: NumKeys[] = ['sunIntensity', 'hemiIntensity', 'ambient', 'glow', 'firefly', 'stars']

const PRESETS = PRESET_DEFS.map((d) => {
  const colors = {} as Record<ColorKeys, THREE.Color>
  COLOR_KEYS.forEach((k) => (colors[k] = new THREE.Color(d[k])))
  return { colors, nums: d }
})

/** 全場景共享、每一幀更新的氛圍數值（不經過 React，避免重新渲染） */
export const sceneState = {
  target: 0,
  t: 0,
  colors: Object.fromEntries(COLOR_KEYS.map((k) => [k, new THREE.Color()])) as Record<ColorKeys, THREE.Color>,
  nums: { sunIntensity: 0, hemiIntensity: 0, ambient: 0, glow: 0, firefly: 0, stars: 0 } as Record<NumKeys, number>,
}

/** 依照 t ∈ [0, 2]（白天→黃昏→夜晚）插值所有氛圍數值 */
export function updateSceneState(dt: number) {
  sceneState.t = THREE.MathUtils.damp(sceneState.t, sceneState.target, 2.2, dt)
  if (Math.abs(sceneState.t - sceneState.target) < 0.0005) sceneState.t = sceneState.target
  const t = THREE.MathUtils.clamp(sceneState.t, 0, 2)
  const i = Math.min(1, Math.floor(t))
  const f = t - i
  const a = PRESETS[i]
  const b = PRESETS[i + 1]
  COLOR_KEYS.forEach((k) => sceneState.colors[k].lerpColors(a.colors[k], b.colors[k], f))
  NUM_KEYS.forEach((k) => (sceneState.nums[k] = THREE.MathUtils.lerp(a.nums[k], b.nums[k], f)))
}
updateSceneState(0)
