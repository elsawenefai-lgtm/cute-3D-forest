import * as THREE from 'three'

const FONT = '"Arial Rounded MT Bold", "Microsoft JhengHei", "PingFang TC", "Noto Sans TC", sans-serif'

/**
 * 用 2D canvas 畫出招牌、菜單的文字貼圖（不需要下載字型檔）。
 * draw 收到的 ctx 已經縮放成 w × h 的座標。
 */
export function canvasTexture(w: number, h: number, draw: (ctx: CanvasRenderingContext2D, font: string) => void, scale = 4) {
  const c = document.createElement('canvas')
  c.width = w * scale
  c.height = h * scale
  const ctx = c.getContext('2d')!
  ctx.scale(scale, scale)
  draw(ctx, FONT)
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  return tex
}

export function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
}

/** 小貓掌（一個大肉球＋四個小肉球） */
export function drawPaw(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, color: string) {
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.ellipse(x, y + s * 0.25, s * 0.42, s * 0.34, 0, 0, Math.PI * 2)
  ctx.fill()
  ;[
    [-0.42, -0.2],
    [-0.15, -0.42],
    [0.15, -0.42],
    [0.42, -0.2],
  ].forEach(([dx, dy]) => {
    ctx.beginPath()
    ctx.ellipse(x + dx * s, y + dy * s, s * 0.14, s * 0.17, 0, 0, Math.PI * 2)
    ctx.fill()
  })
}
