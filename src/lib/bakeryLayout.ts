import * as THREE from 'three'
import type { BreadId } from './store'
import { BAKERY } from './islandLayout'

export { BAKERY }
export const BAKERY_W = 2.4
export const BAKERY_D = 1.9

/** 麵包店本地座標 → 小島座標（正面朝本地 +z） */
export function bakeryPoint(lx: number, lz: number) {
  const c = Math.cos(BAKERY.rot)
  const s = Math.sin(BAKERY.rot)
  return new THREE.Vector3(BAKERY.x + lx * c + lz * s, 0, BAKERY.z - lx * s + lz * c)
}

export interface Bread {
  id: BreadId
  name: string
  emoji: string
  price: number
  desc: string
  /** 圖示底色 */
  color: string
}

/** 麵包櫃裡的麵包 */
export const BREADS: Bread[] = [
  { id: 'melon', name: '波蘿麵包', emoji: '🍍', price: 35, desc: '酥脆格紋外皮，香甜又鬆軟', color: '#ffe0a3' },
  { id: 'hazelnut', name: '榛果巧克力麵包', emoji: '🌰', price: 45, desc: '濃郁巧克力內餡＋烤榛果', color: '#d9b08c' },
  { id: 'crumble', name: '奶酥麵包', emoji: '🧈', price: 35, desc: '滿滿奶油酥粒，一咬就掉屑', color: '#fff1c2' },
  { id: 'matcha', name: '抹茶麵包', emoji: '🍵', price: 40, desc: '微苦抹茶捲著紅豆內餡', color: '#cdebb8' },
  { id: 'peanut', name: '花生麵包', emoji: '🥜', price: 35, desc: '香濃花生醬螺旋捲', color: '#f2d2a6' },
  { id: 'donut', name: '甜甜圈', emoji: '🍩', price: 30, desc: '粉紅草莓糖霜＋彩色糖珠', color: '#ffd1e0' },
  { id: 'catToast', name: '貓頭吐司', emoji: '🐱', price: 55, desc: '貓咪造型的厚片吐司，限量！', color: '#ffe7c2' },
]

export const breadById = (id: BreadId) => BREADS.find((b) => b.id === id)!

/** 麵包店的小特效時間點（店長熊結帳時跳一下） */
export const bakeryFx = { sold: -1e9 }
