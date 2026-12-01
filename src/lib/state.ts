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
  // 白天：淡藍色天空漸層到淡黃色地平線
  {
    skyTop: '#7fcdf3', skyBottom: '#fff3c8', sun: '#fff6e4', sunIntensity: 2.2,
    hemiSky: '#e8f6ff', hemiGround: '#cfe8b4', hemiIntensity: 1.35, ambient: 0.58,
    orb: '#fff4c9', cloud: '#ffffff', glow: 0.3, firefly: 0.4, stars: 0.12,
  },
  // 黃昏：藍紫天空接暖橘色晚霞
  {
    skyTop: '#8aa4e0', skyBottom: '#ffd0a6', sun: '#ffc9a0', sunIntensity: 1.6,
    hemiSky: '#ffdcc4', hemiGround: '#a99cc4', hemiIntensity: 1.0, ambient: 0.42,
    orb: '#fff0c0', cloud: '#fff0e4', glow: 0.75, firefly: 0.8, stars: 0.55,
  },
  // 夜晚：深藍色星空
  {
    skyTop: '#1f2d63', skyBottom: '#6f82bd', sun: '#c3d0ff', sunIntensity: 0.6,
    hemiSky: '#7f93d6', hemiGround: '#323a63', hemiIntensity: 0.65, ambient: 0.26,
    orb: '#fff6cf', cloud: '#b8c4e8', glow: 1.25, firefly: 1, stars: 1,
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
