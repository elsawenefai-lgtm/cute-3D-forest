# 泡泡雲島 · Bubbly Cloud Island

🌸 **線上試玩：https://elsawenefai-lgtm.github.io/cute-3D-forest/**

溫暖粉色系的 Low-Poly 3D 互動森林小島，全部用程式碼生成幾何體，不需要任何 3D 模型檔。

技術：Vite + React + TypeScript + three.js + @react-three/fiber + @react-three/drei

## 功能

- 漂浮在雲海上的黏土風小島（實心卡其色泥土底座）：薰衣草粉紅天空、彎月、閃閃光點、棉花糖樹、蘑菇、花叢、粉彩石子小徑
- 童話小屋：上寬下窄的高身形、彎彎屋頂與粉紫長條瓦片、串燈、圓窗、橢圓拱形愛心門、石頭煙囪飄愛心、圍籬、開花樹叢、小水池（點了有漣漪）、信箱（點了會收到信）
- 白天 / 黃昏 / 夜晚平滑切換，夜晚窗戶與螢火蟲會發光
- 小兔、狐狸、綿羊、松鼠、小熊、小貓：絨毛娃娃風，點了會開心轉圈
- 點擊樹木、小動物、小木屋、水池都有可愛的互動效果
- 可選男生 / 女生的小人物，點草地就會走過去
- 點小木屋可進門，室內有書櫃、小床、衣櫃、茶几、電腦桌
  - 衣櫃換裝：髮型、髮色、衣服、褲子 / 裙子、鞋子、膚色
  - 小床睡覺、茶几吃點心、電腦桌打電腦、書櫃看書
  - 房門可自由進出
- 貓咪咖啡店：屋頂上有大貓頭、「CAT CAFE」招牌與條紋遮雨棚、大片玻璃窗、貓掌立牌和貓掌石造景
  - 點櫃台跟店長貓買飲料（貓咪拿鐵、卡布奇諾、貓掌熱可可、抹茶拿鐵）
  - 拿著飲料點桌椅就能坐下來慢慢喝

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
