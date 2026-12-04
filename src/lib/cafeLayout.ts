import * as THREE from 'three'
import type { DrinkId } from './store'
import { CAFE } from './islandLayout'

/** 貓咪咖啡店在小島上的位置與朝向（定義在 islandLayout，這裡轉出去） */
export { CAFE }
export const CAFE_W = 2.6
export const CAFE_D = 2.0

/** 咖啡店本地座標 → 小島座標 */
export function cafePoint(lx: number, lz: number) {
  const c = Math.cos(CAFE.rot)
  const s = Math.sin(CAFE.rot)
  return new THREE.Vector3(CAFE.x + lx * c + lz * s, 0, CAFE.z - lx * s + lz * c)
}

/** 菜單上的飲料 */
export const DRINKS: { id: DrinkId; name: string; emoji: string; price: number; color: string; desc: string }[] = [
  { id: 'latte', name: '貓咪拿鐵', emoji: '☕', price: 60, color: '#d9a679', desc: '奶泡上有貓咪拉花' },
  { id: 'cappuccino', name: '卡布奇諾', emoji: '🥛', price: 65, color: '#b98157', desc: '綿密奶泡＋肉桂粉' },
  { id: 'cocoa', name: '貓掌熱可可', emoji: '🍫', price: 55, color: '#8a5a48', desc: '漂著貓掌棉花糖' },
  { id: 'matcha', name: '抹茶拿鐵', emoji: '🍵', price: 70, color: '#a8d89a', desc: '微苦回甘的抹茶' },
]

export const drinkById = (id: DrinkId) => DRINKS.find((d) => d.id === id)!

/** 咖啡店的小特效時間點（店長貓賣出飲料時跳一下） */
export const cafeFx = { bought: -1e9 }
