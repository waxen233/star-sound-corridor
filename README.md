# 星音回廊 / Star Sound Corridor

基于《BanG Dream! It's MyGO!!!!!》与《BanG Dream! Ave Mujica》制作的免费非盈利同人二创游戏：异次元题材的 WebGL 动作肉鸽，在浏览器中直接游玩，支持桌面端与手机横屏。

正式站：[starcorridor.waxen233.top](https://starcorridor.waxen233.top/)

itch.io 发行页：[waxen233.itch.io/star-sound-corridor](https://waxen233.itch.io/star-sound-corridor)

## 游戏内容

- 10 位可操作角色，各有独立的武器、攻击手感与终极技能。
- 10 个异次元章节，包含普通关卡、精英遭遇、章节首领与异界硬核难度。
- 12 件手绘武装、多件通用防具与天赋树，支持流派搭配与终局构筑。
- 全自动索敌攻击，配合移动走位、闪避、终极技能与幕间整备。
- 像素化角色与敌人、手绘风格立绘，以及动态战斗特效。
- 星音在线排行榜、通关进度、角色解锁进度与本地战绩存档。

## 技术栈

| 部分 | 方案 |
| --- | --- |
| 语言 | TypeScript |
| 构建工具 | Vite 6 |
| 渲染 | PixiJS 8 / WebGL |
| 音乐与音效 | 浏览器 Web Audio API |
| 静态资源 | `public/assets/` 下的图集、立绘与音频 |
| 正式站托管 | Cloudflare Pages |
| 排行榜 | Halo 域名下的独立 Python 排名服务 |

## 本地运行

需要 Node.js 18 或更高版本。

```bash
npm install
npm run dev
```

其他常用命令：

```bash
npm run typecheck   # TypeScript 静态检查
npm run build       # 类型检查并生成 dist/
npm run preview     # 预览生产构建
```

游戏内的调试控制台仅在开发环境或 URL 带 `?debug=1` 时启用。调试操作会标记本局，不计入正常本地成绩，也不会提交到在线排行榜。

## 目录结构

```text
.
├── index.html              # 游戏外壳、HUD 与各类弹窗挂载点
├── package.json
├── src/
│   ├── main.ts             # 界面装配与游戏入口
│   ├── style.css           # 游戏界面与动效样式
│   ├── data/               # 角色、武器、章节、羁绊、敌人等配置
│   ├── debug/              # 局内调试控制台与覆盖层
│   ├── game/               # 对局主循环、战斗规则与进度逻辑
│   ├── graphics/           # 贴图、图集与渲染辅助
│   ├── render/             # 场景、角色与特效绘制
│   ├── systems/            # 音频、存档、排行榜、输入等系统
│   └── ui/                 # HUD 与界面组件
├── public/
│   └── assets/             # 立绘、章节海报、图集与音频等运行时资源
└── docs/
    └── archive/            # 开发过程中保留的设计说明与素材来源记录
```

`node_modules/`、`dist/`、部署缓存、压缩包、内部交接记录与临时协作文件不纳入版本控制。

## 版权与免责声明

本作是基于《BanG Dream! It's MyGO!!!!!》与《BanG Dream! Ave Mujica》制作的纯免费、非盈利同人二创游戏，无任何付费与广告内容。角色及相关 IP 版权归 Bushiroad 等官方所有。

Non-profit fan game inspired by BanG Dream! It's MyGO!!!!! and Ave Mujica. All original character copyrights belong to their respective owners.

仓库中的代码与素材暂未声明开源许可，除非另有说明，保留所有权利。第三方素材的来源记录见 `docs/archive/`。
