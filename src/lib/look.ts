export type Gender = 'boy' | 'girl'
export type HairStyle = 'short' | 'spiky' | 'bowl' | 'twintails' | 'long' | 'bun' | 'bob'
export type TopStyle = 'tee' | 'longsleeve' | 'hoodie' | 'dress'
export type BottomStyle = 'pants' | 'shorts' | 'skirt'

export interface Look {
  hair: HairStyle
  hairColor: string
  top: TopStyle
  topColor: string
  bottom: BottomStyle
  bottomColor: string
  shoeColor: string
  skin: string
}

export interface Option<T> {
  id: T
  label: string
}

export const HAIR_OPTIONS: Record<Gender, Option<HairStyle>[]> = {
  boy: [
    { id: 'short', label: '清爽短髮' },
    { id: 'spiky', label: '刺刺頭' },
    { id: 'bowl', label: '西瓜頭' },
  ],
  girl: [
    { id: 'twintails', label: '雙馬尾' },
    { id: 'long', label: '長直髮' },
    { id: 'bun', label: '丸子頭' },
    { id: 'bob', label: '鮑伯頭' },
  ],
}

export const TOP_OPTIONS: Record<Gender, Option<TopStyle>[]> = {
  boy: [
    { id: 'tee', label: 'T 恤' },
    { id: 'longsleeve', label: '長袖衫' },
    { id: 'hoodie', label: '連帽衫' },
  ],
  girl: [
    { id: 'tee', label: 'T 恤' },
    { id: 'longsleeve', label: '長袖衫' },
    { id: 'hoodie', label: '連帽衫' },
    { id: 'dress', label: '洋裝' },
  ],
}

export const BOTTOM_OPTIONS: Record<Gender, Option<BottomStyle>[]> = {
  boy: [
    { id: 'pants', label: '長褲' },
    { id: 'shorts', label: '短褲' },
  ],
  girl: [
    { id: 'skirt', label: '裙子' },
    { id: 'pants', label: '長褲' },
    { id: 'shorts', label: '短褲' },
  ],
}

export const HAIR_COLORS = ['#3b2a26', '#6b4430', '#a8673e', '#e8c07a', '#ff9ec4', '#b79cff', '#7cc6ff', '#f4ece6']
export const TOP_COLORS = ['#ffb3c8', '#ff7aa2', '#9fd8ff', '#a8e6b0', '#ffe08a', '#c9b6ff', '#ffffff', '#5a6b8c']
export const BOTTOM_COLORS = ['#3f4f7a', '#7fa8d9', '#c9a27a', '#ff9ec0', '#b79cff', '#4a4a55', '#f6f0e8', '#9bd3b0']
export const SHOE_COLORS = ['#ffffff', '#ff6f91', '#7a5040', '#3a3a48', '#ffd166', '#7cc6ff']
export const SKIN_COLORS = ['#ffe3d1', '#f9d0b4', '#e8b48f', '#c98e66', '#8d5a3e']

export const DEFAULT_LOOKS: Record<Gender, Look> = {
  boy: {
    hair: 'short',
    hairColor: '#6b4430',
    top: 'tee',
    topColor: '#9fd8ff',
    bottom: 'pants',
    bottomColor: '#3f4f7a',
    shoeColor: '#ffffff',
    skin: '#f9d0b4',
  },
  girl: {
    hair: 'twintails',
    hairColor: '#a8673e',
    top: 'tee',
    topColor: '#ffb3c8',
    bottom: 'skirt',
    bottomColor: '#b79cff',
    shoeColor: '#ff6f91',
    skin: '#ffe3d1',
  },
}

const pick = <T,>(arr: T[]) => arr[Math.floor(Math.random() * arr.length)]

export function randomLook(gender: Gender): Look {
  return {
    hair: pick(HAIR_OPTIONS[gender]).id,
    hairColor: pick(HAIR_COLORS),
    top: pick(TOP_OPTIONS[gender]).id,
    topColor: pick(TOP_COLORS),
    bottom: pick(BOTTOM_OPTIONS[gender]).id,
    bottomColor: pick(BOTTOM_COLORS),
    shoeColor: pick(SHOE_COLORS),
    skin: pick(SKIN_COLORS),
  }
}
