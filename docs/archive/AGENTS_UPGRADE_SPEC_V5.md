# 《星音回廊》v5 升级规格书：异次元世界观重塑、10 场景×15 关解耦、全 10 人图集接入与大厅修复

> **适用工程**：`d:\antigravity one\star-sound-roguelike`（Vite + TypeScript + PixiJS v8）  
> **执行原则**：**本次暂不改动 v4 战斗基础数值公式与怪物血量曲线**（保留 F9 调试台体感调参节奏）。请按以下 4 个模块分步落地，完成后执行 `npm run build` 确保零 TypeScript / 打包报错。

---

## 模块一：大厅视觉 Bug 精准修复与「2D 海报 + 像素试演」双视觉布局（最高优先级）

### 1. 彻底修复 `src/ui/lobbyPreview.ts` 与 `src/style.css` 画布拉伸变形
- **右侧像素试演台锁死等比**：
  - 将右侧像素试演容器改为固定紧凑的正方形舞台小框（`width: 176px; height: 176px; flex-shrink: 0;`），禁止随父容器拉伸。
  - 在 `lobbyPreview.ts` 中通过 `ResizeObserver`（或绘制前读取 `canvas.getBoundingClientRect()`）同步画布内部分辨率：`canvas.width = Math.round(rect.width * dpr); canvas.height = Math.round(rect.height * dpr);`，并强制 `ctx.imageSmoothingEnabled = false`。
  - 绘制 `heroes_sheet.json` 单帧（`336×352`）时严格按等比系数 `scale = Math.min((cw * 0.80) / 336, (ch * 0.80) / 352)` 居中绘制，脚底精准落于底部聚光灯椭圆中心。
- **左侧章节海报框限高与 DPR 等比绘制**：
  - 左栏场景预览框限制高度（推荐 `aspect-ratio: 16 / 9` 或 `max-height: min(44vh, 360px)`），避免撑成超高竖框；前景天气粒子 Canvas 同样同步 `clientWidth/clientHeight * dpr`。

### 2. 右栏升级为「高清 2D 角色海报 + 176×176 像素试演台」双显
- 在 `src/data/heroesRegistry.ts` 的 `HeroMeta` 中新增：
  - `posterUrl?: string`（默认 `/assets/posters/heroes/${id}.png`）
  - `posterPosition?: string`（默认 `'50% 15%'` 防裁切头部）
- 重构 `index.html` 与 `src/style.css` 中 `.sc-lobby` 右栏角色展示卡为相对定位分层结构：
  1. **底层 · 2D 角色海报**：`<img class="sc-hero-poster">` 铺在右栏主卡背景偏右区（`object-fit: cover; object-position: var(--poster-pos, 50% 15%);`）；若图片 404 加载失败自动隐藏 `<img>` 优雅回退暗色角色主题斜纹底，绝不显示破图图标。
  2. **中层 · 暗色可读性遮罩**：覆盖方向渐变 `linear-gradient(95deg, #0d0b14 26%, rgba(13,11,20,0.78) 54%, rgba(13,11,20,0.16) 100%)` 与底部暗角渐变，保证左侧文字清晰锐利。
  3. **前景布局**：上半部角色情报靠左（`max-width: 62%`）；下半部左侧放固定 `176×176` 暗色切角「像素试演小框」（下方附「演示攻击」按钮），旁边紧挨「终极大招」简述框；底部保留 10 人横向像素头像条（全部使用无裁切顶部对齐像素头部特写）。
- **联动大招特写**：战斗内 `#sc-ult-cutin` 优先加载该角色的 `posterUrl` 作为番剧斜切立绘，缺失时自动回退到像素攻击帧。

### 3. 左栏接入 16:9 异次元场景海报 + 轻量天气叠加层
- 左栏预览框改为双层叠加：底层 `<img class="sc-stage-poster">` 铺满 `posterUrl`（`object-fit: cover`），底部叠加柔和暗色渐变承载章节名、关底首领与机制标签；顶层透明 Canvas 仅绘制对应 `weatherType` 的精致前景粒子（星尘、上升气泡、荧光孢子、霓虹斜雨、飘雪冰晶、金色火星、发光纸页、日蚀沙尘、碎镜光片、坠落碎星）。

### 4. 修复大厅左下角调试条遮挡底部操作提示
- 在 `src/debug/DebugConsole.ts` 与 `src/debug/debugConsole.css` 中：当大厅 `.sc-lobby` 显示（非战斗态）时自动隐藏左下角迷你遥测条；改在顶部导航栏右侧（仅调试模式下可见）放置紧凑 `调试面板 (F9)` 按钮。进入战斗后自动恢复左下角遥测条。

---

## 模块二：UI 文案全面「去乐队化」（保留暗色实体器物高质感红线）

保持既有美学红线（硬切斜角 `clip-path`、`2px` 边框 + 偏移硬阴影、`tabular-nums`、定制 SVG 图标、零大圆角毛玻璃、零系统 Emoji、全简体中文且仅保留 `A / S / SS / SSS` 评级印章），同时将大厅、HUD 与弹窗中的乐队/Livehouse 措辞统一替换为异次元风格：

| 原乐队化文案 | 新异次元统一文案 | 位置 |
| --- | --- | --- |
| 巡演选歌台 / 巡演舞台选择 | 异界星图 / 异界章节选择 | 大厅顶栏与左栏标题 |
| 乐队成员试演台 | 异界行者整备台 | 大厅右栏标题 |
| 标准演出 / 硬核巡演 / 安可无尽 | 标准模式 / 异界硬核 / 无尽裂隙 | 难度切换与通关后选择 |
| 开始演出 / 继续上次演出 | 踏入星域 / 继续上次探索 | 大厅底部主按钮 |
| 星音器材店 | 裂隙秘宝商铺 | 幕间中央商店 |
| 现场热度 | 星能共鸣 | 右上角进度槽 |
| 演出战报 / 圆满谢幕 | 异界探索战报 / 平安归来 | 单局结算页与第 15 关通关弹窗 |

---

## 模块三：`src/data/stagesRegistry.ts` 解耦为「10 异次元独立章节 × 15 关」

彻底取消原先“地图与波次区间死绑（1~5、6~10...）”的旧逻辑，改为 **10 个完全独立的异次元章节**。每张地图独立从 **第 1 关打到第 15 关**：
- **固定章节节奏**：第 5 关「前哨精英潮」、第 10 关「中场首领」、第 15 关「关底首领」。
- **通关分流**：击败第 15 关关底首领后弹出通关选择——「平安归来（结算本局并记录评级印章 `A/S/SS/SSS` 与 `15/15` 通关标记）」或「踏入无尽裂隙（从第 16 关继续挑战）」。
- **章节解锁链**：初始开放第 1 幕；通关当前幕第 15 关自动解锁下一幕，并同步解锁对应异界行者（见下表）。请在 F9 调试台新增「一键解锁全章节与全角色」快捷按钮方便随时实测。

### 10 大异次元章节完整注册表数据

| 序号 | ID | 章节名 | 海报路径 (`posterUrl`) | 主题色 (`accentColor`) | 天气粒子 (`weatherType`) | 轻量场地机制 (`gimmickType`) | 通关解锁 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | `stage_01_starlight_corridor` | 星屑浮空回廊 | `/assets/posters/stages/stage_01_starlight_corridor.jpg` | `#60a5fa` | `stardust` | `starlight_ring`（周期星光增幅圈，站入攻速 +20%） | 初始开放（爱音/睦/祥子） |
| 2 | `stage_02_abyss_jellyfish` | 深渊荧光水母海 | `/assets/posters/stages/stage_02_abyss_jellyfish.jpg` | `#22d3ee` | `abyss_bubbles` | `deep_current`（定时洋流轻推小怪与掉落物） | `tomori`（高松灯） |
| 3 | `stage_03_emerald_ruins` | 翡翠荆棘古遗迹 | `/assets/posters/stages/stage_03_emerald_ruins.jpg` | `#34d399` | `emerald_spores` | `healing_bloom`（边缘周期绽放治愈晶花，击破掉小血包） | `soyo`（长崎爽世） |
| 4 | `stage_04_neon_datascape` | 失重霓虹数据城 | `/assets/posters/stages/stage_04_neon_datascape.jpg` | `#f43f5e` | `neon_rain` | `overclock_pad`（随机超频跳板，踩中重置闪避冷却） | `taki`（椎名立希） |
| 5 | `stage_05_mirror_glacier` | 白昼镜面冰原 | `/assets/posters/stages/stage_05_mirror_glacier.jpg` | `#93c5fd` | `frost_snow` | `ice_fissure`（间歇脆冰裂隙，怪物踏入减速 35%） | `raana`（要乐奈） |
| 6 | `stage_06_crimson_clocktower` | 绯红齿轮钟楼塔 | `/assets/posters/stages/stage_06_crimson_clocktower.jpg` | `#f59e0b` | `golden_embers` | `clock_chime`（每 20 秒钟声缓速全场怪物 3 秒） | `uika`（三角初华） |
| 7 | `stage_07_inverted_library` | 琉璃倒悬书海殿 | `/assets/posters/stages/stage_07_inverted_library.jpg` | `#a78bfa` | `floating_pages` | `arcane_rune`（随机秘纹阵，阵内暴击率 +20%） | `umiri`（八幡海铃） |
| 8 | `stage_08_eclipse_desert` | 枯骨沙海与日蚀 | `/assets/posters/stages/stage_08_eclipse_desert.jpg` | `#fb923c` | `eclipse_sand` | `heat_storm`（周期热浪风暴，敌我伤害同时 +25%） | `nyamu`（祐天寺若麦） |
| 9 | `stage_09_shattered_mirrors` | 裂镜假面回廊 | `/assets/posters/stages/stage_09_shattered_mirrors.jpg` | `#e879f9` | `mirror_shards` | `mirror_beam`（边缘虚影之镜间歇折射预警光束） | 里程碑徽章 / 图鉴解禁 |
| 10 | `stage_10_pale_singularity` | 终焉苍白星渊 | `/assets/posters/stages/stage_10_pale_singularity.jpg` | `#c4b5fd` | `void_stars` | `gravity_pulse`（空间裂隙与周期引力牵引脉动） | 全章节无尽模式解禁 |

- **大厅左栏章节选择器**：改为支持全部 10 章的紧凑横向滚动带（或 2 行 × 5 列网格），每张缩略卡显示章节号、章节名、缩略海报底图、通关进度（如 `15/15` + 评级印章）及未解锁暗锁态。
- **战斗地面配色**：同步为这 10 个章节在 `webglEngine.ts` 中映射低饱和、干净可读的专属战斗地面色调与边缘氛围光，避免高饱和地板影响弹幕辨识度。

---

## 模块四：全 10 位角色像素精灵图集接入（`heroes_sheet.png / .json`）

本升级包已将全 10 位角色（90 帧）统一缩放、底边对齐打包为新版 `public/assets/sprites/heroes_sheet.png`（`3024×3520`）与 `public/assets/sprites/heroes_sheet.json`（单帧固定 `336×352`，锚点 `{ x: 0.5, y: 0.9716 }`）。

- **动画键名规范**（全 10 人完全一致）：
  - `${id}_idle`（1 帧）、`${id}_run`（4 帧）、`${id}_attack`（3 帧）、`${id}_dash`（1 帧）
  - 10 位角色 ID 顺序：`anon`、`mutsumi`、`sakiko`、`tomori`、`soyo`、`taki`、`raana`、`uika`、`umiri`、`nyamu`。
- **补齐 7 位新成员在 `heroesRegistry.ts` 与战斗系统中的可玩实现**（与现有 3 人共享同一套注册表与技能分发架构，避免在主循环堆砌硬编码）：

| ID | 名称 | 阵营 | 主题色 `--accent` | 武器名 | 普攻形态 | 终极大招名 & Cut-in 台词 |
| --- | --- | --- | --- | --- | --- | --- |
| `tomori` | 高松灯 | MyGO!!!!! | `#77bbdd` | 创可贴诗笺录 | 中距释放追踪青蓝星光诗句弹，第 3 击扩散星环小范围击退 | **诗超绊** · 「把迷茫的心声，化作星光！」 |
| `soyo` | 长崎爽世 | MyGO!!!!! | `#f5c26b` | 暖金律动贝斯 | 向前发射厚重金光低频震荡波（宽幅穿透 + 强击退） | **重力回响** · 「大家，一步都别想离开。」 |
| `taki` | 椎名立希 | MyGO!!!!! | `#a855f7` | 紫电双鼓棒 | 高频近中距交叉紫电连斩，第 3 击落地重劈紫雷裂波 | **极速双踩** · 「跟不上节拍的话，就退场吧！」 |
| `raana` | 要乐奈 | MyGO!!!!! | `#4ade80` | 抹茶流光吉他 | 灵动高速翠绿弧斩 + 随机暴击跳斩，闪避冷却更短 | **抹茶狂想** · 「有趣的猎物，全都切开。」 |
| `uika` | 三角初华 | Ave Mujica | `#fbbf24` | 古金星光权杖 | 中远距贯穿星辉光矛，第 3 击爆发十字星耀范围伤 | **黑夜星辰** · 「在无尽黑夜里，唯有星辉永恒。」 |
| `umiri` | 八幡海铃 | Ave Mujica | `#2dd4bf` | 苍蓝重音贝斯 | 精准高伤青色音波射线，命中叠加破甲易伤标记 | **绝对节拍** · 「误差为零，精准清算。」 |
| `nyamu` | 祐天寺若麦 | Ave Mujica | `#f472b6` | 绯粉星芒双棒 | 挥出弹跳绯红星光球（可弹射 2 次），连杀加速充能 | **全网爆红** · 「镜头对准我，全场高能！」 |

---

## 验收清单
1. 大厅右栏千早爱音及全 10 人像素试演均保持 `176×176` 等比锐利显示，无拉伸变形；点击「演示攻击」可正常播放 3 帧攻击动作。
2. 大厅左栏 10 张异次元 16:9 海报正常加载且叠加轻量前景天气粒子；未放入 2D 角色海报前右栏优雅显示主题斜纹底，无破图。
3. 大厅态左下角不再出现遮挡文字的遥测条，顶栏调试按钮可正常呼出 F9 控制台，且支持一键解锁全 10 章与全 10 人测试。
4. 任意章节独立从第 1 关打到第 15 关（5/10/15 关精英与首领节点正确触发），UI 文案全部完成去乐队化且 `npm run build` 零报错。
