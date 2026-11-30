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
  // 白天：薰衣草紫漸層到粉紅的夢幻天空
  {
    skyTop: '#b9a6ee', skyBottom: '#ffd3e6', sun: '#fff1ea', sunIntensity: 2.2,
    hemiSky: '#f3e6ff', hemiGround: '#c8e6b8', hemiIntensity: 1.35, ambient: 0.55,
    orb: '#fff4c9', cloud: '#fff6fb', glow: 0.3, firefly: 0.5, stars: 0.45,
  },
  // 黃昏：粉紫晚霞
  {
    skyTop: '#9c86dc', skyBottom: '#ffbcd4', sun: '#ffc2b0', sunIntensity: 1.6,
    hemiSky: '#ffc8e0', hemiGround: '#a98cc4', hemiIntensity: 1.0, ambient: 0.4,
    orb: '#fff0c0', cloud: '#ffe2ee', glow: 0.75, firefly: 0.8, stars: 0.7,
  },
  // 夜晚：柔和的紫色星空
  {
    skyTop: '#3d3277', skyBottom: '#9b7cc6', sun: '#c3c4ff', sunIntensity: 0.6,
    hemiSky: '#8a7bd0', hemiGround: '#3a3160', hemiIntensity: 0.65, ambient: 0.26,
    orb: '#fff6cf', cloud: '#c2b2e6', glow: 1.25, firefly: 1, stars: 1,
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
