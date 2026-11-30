# 粉粉森林小島 · Cute 3D Forest

🌸 **線上試玩：https://elsawenefai-lgtm.github.io/cute-3D-forest/**

溫暖粉色系的 Low-Poly 3D 互動森林小島，全部用程式碼生成幾何體，不需要任何 3D 模型檔。

技術：Vite + React + TypeScript + three.js + @react-three/fiber + @react-three/drei

## 功能

- 漂浮在雲海上的黏土風小島：薰衣草粉紅天空、彎月、閃閃光點、棉花糖樹、蘑菇、花叢、粉彩石子小徑
- 童話小屋：粉紫魚鱗瓦屋頂、串燈、拱形愛心門、石頭煙囪飄愛心、圍籬、開花樹叢、小水池（點了有漣漪）、信箱（點了會收到信）
- 白天 / 黃昏 / 夜晚平滑切換，夜晚窗戶與螢火蟲會發光
- 點擊樹木、小動物、小木屋、水面都有可愛的互動效果
- 可選男生 / 女生的小人物，點草地就會走過去
- 點小木屋可進門，室內有書櫃、小床、衣櫃、茶几、電腦桌
  - 衣櫃換裝：髮型、髮色、衣服、褲子 / 裙子、鞋子、膚色
  - 小床睡覺、茶几吃點心、電腦桌打電腦、書櫃看書
  - 房門可自由進出

## 開始使用

```bash
npm install
npm run dev     # 本機預覽 http://localhost:5173
npm run build   # 型別檢查 + 產生 dist/
```

產生單一 HTML 檔（方便分享）：

```bash
npm run build
node scripts/make-single-html.mjs share/forest-island.html
```
