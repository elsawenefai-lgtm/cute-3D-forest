// 把 dist/ 的 JS 與 CSS 內嵌成單一 HTML 檔（給 artifact 分享用）
import fs from 'node:fs'
import path from 'node:path'

const dist = 'dist'
const assets = fs.readdirSync(path.join(dist, 'assets'))
const js = fs.readFileSync(path.join(dist, 'assets', assets.find((f) => f.endsWith('.js'))), 'utf8')
const css = fs.readFileSync(path.join(dist, 'assets', assets.find((f) => f.endsWith('.css'))), 'utf8')
const safeJs = js.replace(/<\/script/gi, '<\/script')

const html = `<title>泡泡雲島 Bubbly Cloud Island</title>
<style>${css}</style>
<div id="root"></div>
<script type="module">${safeJs}</script>
`
const out = process.argv[2] ?? 'forest-island.html'
fs.mkdirSync(path.dirname(out), { recursive: true })
fs.writeFileSync(out, html)
console.log(out, (html.length / 1024).toFixed(0) + ' KB')
