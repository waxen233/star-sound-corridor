import { Assets, Graphics, Spritesheet, Texture } from 'pixi.js'
import { WORLD } from '../data/config'
import { STAGES_REGISTRY, getStageMeta, type ChapterId, type StageMeta } from '../data/stagesRegistry'

/** 写实地面纹理按 0.5 倍平铺：512px 原图变成 256 世界像素，石砖比例与像素角色协调。 */
export const STAGE_FLOOR_TILE_SCALE = 0.5
export const STAGE_LANDMARK_ANCHOR = { x: 0.5, y: 0.88 } as const
/** 每章地标按底座宽度逐张校准，既保持地标体量差异，也让底座落点尽量贴合椭圆碰撞体。 */
const LANDMARK_SCALES = [0.42, 0.42, 0.42, 0.46, 0.38, 0.52, 0.48, 0.36, 0.43, 0.48]

interface WeatherParticle {
  x: number
  y: number
  vx: number
  vy: number
  size: number
  phase: number
  layer: 0 | 1
}

type FootKind = 'ripple' | 'ice' | 'dust' | 'star' | 'spore' | 'paper' | 'ember' | 'glint'

interface FootMark {
  kind: FootKind
  x: number
  y: number
  vx: number
  vy: number
  life: number
  maxLife: number
  size: number
  rot: number
  color: number
  seed: number
}

interface DepthPalette {
  face: number
  deep: number
  lip: number
  rim: number
  seam: number
}

const DEPTH_PALETTES: DepthPalette[] = [
  { face: 0x202a3d, deep: 0x090d17, lip: 0x91a4c4, rim: 0x34415a, seam: 0x101827 }, // 1 蓝灰大理石
  { face: 0x103842, deep: 0x05151c, lip: 0x72bcc7, rim: 0x18515c, seam: 0x08242e }, // 2 海底湿石
  { face: 0x253b2e, deep: 0x0a1711, lip: 0x9ebba0, rim: 0x30503b, seam: 0x10251a }, // 3 苔藓古石
  { face: 0x232532, deep: 0x0a0b13, lip: 0xa6acc8, rim: 0x3a3e58, seam: 0x151726 }, // 4 赛博铆接钢
  { face: 0x294868, deep: 0x0c2034, lip: 0xbfe3ff, rim: 0x3f6c96, seam: 0x17344f }, // 5 冰蓝断崖
  { face: 0x49301f, deep: 0x190d08, lip: 0xd4a568, rim: 0x66442b, seam: 0x2b1910 }, // 6 黄铜与红丝绒
  { face: 0x2c2443, deep: 0x110b1e, lip: 0xb8a5df, rim: 0x46355f, seam: 0x1c1530 }, // 7 青铜胡桃木
  { face: 0x33261f, deep: 0x130d0a, lip: 0xd2aa7d, rim: 0x543a29, seam: 0x211610 }, // 8 黑曜岩与金沙
  { face: 0x2c2035, deep: 0x120c19, lip: 0xd6b8e6, rim: 0x4e3659, seam: 0x21162b }, // 9 金框碎镜石
  { face: 0x25243b, deep: 0x0c0c1a, lip: 0xd7c7a2, rim: 0x454162, seam: 0x171629 } // 10 金缮黑曜石
]

function octagonPoints(inset: number, offsetY = 0): number[] {
  const { PLAY_MIN_X: x0, PLAY_MIN_Y: y0, PLAY_MAX_X: x1, PLAY_MAX_Y: y1 } = WORLD
  const c = inset
  return [
    x0 + c, y0 + offsetY, x1 - c, y0 + offsetY, x1, y0 + c + offsetY, x1, y1 - c + offsetY,
    x1 - c, y1 + offsetY, x0 + c, y1 + offsetY, x0, y1 - c + offsetY, x0, y0 + c + offsetY
  ]
}

/**
 * V3「10 大异次元战场实景美化」视觉层：
 * - 章节写实无缝地面与海报深渊资产加载
 * - 静态地面几何印记、立体平台断面与内沿阴影
 * - 低开销章节氛围与脚底微互动粒子
 * 不持有碰撞或数值逻辑；碰撞椭圆仍由 GameController 负责。
 */
export class StageRealism {
  private readonly floors = new Map<ChapterId, Texture>()
  private readonly posters = new Map<ChapterId, Texture>()
  private readonly landmarks = new Map<ChapterId, Texture>()
  private readonly particles: WeatherParticle[] = []
  private readonly marks: FootMark[] = []
  private footCd = 0
  private iceCd = 0
  private prevDirX = 0
  private prevDirY = 0

  constructor() {
    for (let i = 0; i < 64; i++) {
      this.particles.push({
        x: Math.random() * WORLD.WORLD_W,
        y: Math.random() * WORLD.WORLD_H,
        vx: (Math.random() - 0.5) * 32,
        vy: 18 + Math.random() * 48,
        size: 2 + Math.random() * 4,
        phase: Math.random() * Math.PI * 2,
        layer: i % 2 === 0 ? 0 : 1
      })
    }
  }

  /** 预先加载全部章节资产；单张失败只降级该章节，不阻塞游戏启动。 */
  async loadAssets(): Promise<void> {
    const loadTexture = async (url: string, label: string): Promise<Texture | null> => {
      try {
        return await Assets.load<Texture>(url)
      } catch (err) {
        console.warn(`[StageRealism] 资源加载失败: ${label} (${url})`, err)
        return null
      }
    }
    await Promise.all([
      ...STAGES_REGISTRY.flatMap((st) => [
        loadTexture(`./assets/floors/${st.id}.webp`, `floor ${st.index}`).then((tex) => {
          if (tex) this.floors.set(st.id, tex)
        }),
        loadTexture(st.posterUrl, `poster ${st.index}`).then((tex) => {
          if (tex) this.posters.set(st.id, tex)
        })
      ]),
      (async () => {
        try {
          const sheet = await Assets.load<Spritesheet>('./assets/sprites/stage_landmarks_sheet.json')
          for (const st of STAGES_REGISTRY) {
            const tex = sheet.textures[`landmark_${st.id}`]
            if (tex) this.landmarks.set(st.id, tex)
          }
        } catch (err) {
          console.warn('[StageRealism] 地标图集加载失败: stage_landmarks_sheet.json', err)
        }
      })()
    ])
  }

  hasFloorTextures(): boolean {
    return this.floors.size > 0
  }

  getFloorTexture(sceneId: ChapterId): Texture | null {
    return this.floors.get(sceneId) ?? null
  }

  getPosterTexture(sceneId: ChapterId): Texture | null {
    return this.posters.get(sceneId) ?? null
  }

  getLandmarkTexture(sceneId: ChapterId): Texture | null {
    return this.landmarks.get(sceneId) ?? null
  }

  getLandmarkScale(sceneId: ChapterId): number {
    return LANDMARK_SCALES[Math.max(0, Math.min(9, getStageMeta(sceneId).index - 1))]
  }

  private safeArc(g: Graphics, cx: number, cy: number, r: number, startAng: number, endAng: number): Graphics {
    return g.moveTo(cx + Math.cos(startAng) * r, cy + Math.sin(startAng) * r).arc(cx, cy, r, startAng, endAng)
  }

  /** 场景切换时一次性重绘：无旧网格，只有写实地纹配合极淡的中心几何印记。 */
  drawStaticLayers(
    sceneId: ChapterId,
    maskGfx: Graphics,
    emblemGfx: Graphics,
    surfaceShadeGfx: Graphics,
    structureGfx: Graphics
  ): void {
    const meta = getStageMeta(sceneId)
    const palette = DEPTH_PALETTES[Math.max(0, Math.min(9, meta.index - 1))]
    const { PLAY_MIN_X: x0, PLAY_MIN_Y: y0, PLAY_MAX_X: x1, PLAY_MAX_Y: y1, PLAY_W: w, PLAY_H: h } = WORLD
    const isPale = sceneId === 'stage_10_pale_singularity'

    // 1) TilingSprite 遮罩：普通章节为矩形，第 10 章保留斜切八边形悬浮平台
    maskGfx.clear()
    if (isPale) maskGfx.poly(octagonPoints(46)).fill({ color: 0xffffff })
    else maskGfx.rect(x0, y0, w, h).fill({ color: 0xffffff })

    // 2) 极淡章节几何印记（整体 alpha 0.12，远低于弹幕/预警优先级）
    emblemGfx.clear()
    emblemGfx.alpha = 0.12
    this.drawCenterEmblem(emblemGfx, meta)

    // 3) 纹理上方的极轻压暗柔焦层
    surfaceShadeGfx.clear()
    const shadePoints = isPale ? octagonPoints(46) : [x0, y0, x1, y0, x1, y1, x0, y1]
    surfaceShadeGfx.poly(shadePoints).fill({ color: sceneId === 'stage_04_neon_datascape' ? 0x07040d : 0x050811, alpha: 0.13 })

    // 4) 立体平台断面、暗色内沿与投影
    structureGfx.clear()
    this.drawPlatformStructure(structureGfx, meta, palette, isPale)
  }

  private drawCenterEmblem(g: Graphics, meta: StageMeta): void {
    const cx = WORLD.CENTER_X
    const cy = WORLD.CENTER_Y
    const c = meta.accentNum
    const idx = meta.index
    g.circle(cx, cy, 238).stroke({ color: c, width: 2.4, alpha: 0.9 })
    g.circle(cx, cy, 164).stroke({ color: c, width: 1.3, alpha: 0.7 })
    g.circle(cx, cy, 72).stroke({ color: c, width: 1.3, alpha: 0.65 })
    const spokes = idx === 6 ? 12 : idx === 9 ? 8 : idx === 5 ? 6 : 16
    const inner = idx === 4 ? 96 : 128
    for (let i = 0; i < spokes; i++) {
      const a = (Math.PI * 2 * i) / spokes + (idx % 2 === 0 ? Math.PI / spokes : 0)
      const rEnd = idx === 8 || idx === 10 ? 164 : 210
      g.moveTo(cx + Math.cos(a) * inner, cy + Math.sin(a) * inner).lineTo(cx + Math.cos(a) * rEnd, cy + Math.sin(a) * rEnd).stroke({ color: c, width: 1.2, alpha: 0.7 })
    }

    if (idx === 1) {
      for (let i = 0; i < 8; i++) {
        const a = (Math.PI * 2 * i) / 8 + Math.PI / 8
        const r = i % 2 === 0 ? 228 : 208
        g.moveTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r).lineTo(cx + Math.cos(a + 0.05) * 190, cy + Math.sin(a + 0.05) * 190).stroke({ color: c, width: 1.3, alpha: 0.85 })
      }
    } else if (idx === 2) {
      for (let i = 0; i < 7; i++) {
        const a = i * 1.71
        g.circle(cx + Math.cos(a) * (92 + i * 17), cy + Math.sin(a) * (92 + i * 17), 14 + i * 2).stroke({ color: c, width: 1.1, alpha: 0.65 })
      }
    } else if (idx === 3) {
      for (let i = 0; i < 8; i++) {
        const a = (Math.PI * 2 * i) / 8
        const r = 128
        const px = cx + Math.cos(a) * r
        const py = cy + Math.sin(a) * r
        const tx = cx + Math.cos(a + 0.16) * 202
        const ty = cy + Math.sin(a + 0.16) * 202
        const bx = cx + Math.cos(a - 0.16) * 202
        const by = cy + Math.sin(a - 0.16) * 202
        g.poly([px, py, tx, ty, bx, by]).stroke({ color: c, width: 1.2, alpha: 0.7 })
      }
    } else if (idx === 4) {
      g.poly([cx, cy - 190, cx + 190, cy, cx, cy + 190, cx - 190, cy]).stroke({ color: c, width: 1.4, alpha: 0.75 })
      g.rect(cx - 12, cy - 12, 24, 24).stroke({ color: c, width: 1.4, alpha: 0.85 })
      for (let i = 0; i < 4; i++) {
        const dx = [1, 0, -1, 0][i]
        const dy = [0, 1, 0, -1][i]
        g.moveTo(cx + dx * 186, cy + dy * 186).lineTo(cx + dx * 228 + dy * 18, cy + dy * 228 + dx * 18).stroke({ color: 0xff8ab5, width: 1.2, alpha: 0.62 })
      }
    } else if (idx === 5) {
      for (let i = 0; i < 6; i++) {
        const a = (Math.PI * 2 * i) / 6 + Math.PI / 2
        const ex = cx + Math.cos(a) * 226
        const ey = cy + Math.sin(a) * 226
        g.moveTo(cx + Math.cos(a) * 96, cy + Math.sin(a) * 96).lineTo(ex, ey).stroke({ color: c, width: 1.6, alpha: 0.72 })
        for (const side of [-1, 1]) {
          g.moveTo(cx + Math.cos(a) * 168, cy + Math.sin(a) * 168).lineTo(cx + Math.cos(a + side * 0.34) * 206, cy + Math.sin(a + side * 0.34) * 206).stroke({ color: c, width: 1.2, alpha: 0.7 })
        }
      }
    } else if (idx === 6) {
      for (let i = 0; i < 24; i++) {
        const a = (Math.PI * 2 * i) / 24
        g.circle(cx + Math.cos(a) * 188, cy + Math.sin(a) * 188, i % 3 === 0 ? 4 : 2.2).fill({ color: c, alpha: 0.7 })
      }
      const a = -Math.PI / 2 + Math.sin(0.68) * 0.9
      g.moveTo(cx, cy).lineTo(cx + Math.cos(a) * 228, cy + Math.sin(a) * 228).stroke({ color: c, width: 3.2, alpha: 0.8 })
    } else if (idx === 7) {
      for (let i = 0; i < 8; i++) {
        const a = (Math.PI * 2 * i) / 8 - Math.PI / 2
        const b = a + Math.PI / 8
        g.poly([
          cx + Math.cos(a) * 232, cy + Math.sin(a) * 232, cx + Math.cos(b) * 186, cy + Math.sin(b) * 186,
          cx + Math.cos(a + Math.PI / 4) * 232, cy + Math.sin(a + Math.PI / 4) * 232, cx + Math.cos(b + Math.PI / 2) * 136, cy + Math.sin(b + Math.PI / 2) * 136
        ]).stroke({ color: c, width: 1.1, alpha: 0.6 })
      }
    } else if (idx === 8) {
      for (let i = 0; i < 9; i++) {
        const a = i * 0.9 + 0.2
        const r1 = 108 + (i % 3) * 27
        const r2 = r1 + 36 + (i % 2) * 18
        const a2 = a + 0.19
        g.poly([
          cx + Math.cos(a) * r1, cy + Math.sin(a) * r1, cx + Math.cos(a2) * r2, cy + Math.sin(a2) * r2,
          cx + Math.cos(a2 + 0.13) * (r1 + 12), cy + Math.sin(a2 + 0.13) * (r1 + 12)
        ]).stroke({ color: i % 2 === 0 ? c : 0xf5d0fe, width: 1.1, alpha: 0.62 })
      }
    } else if (idx === 9) {
      for (let i = 0; i < 3; i++) {
        this.safeArc(g, cx, cy, 100 + i * 46, 0.3 + i * 0.5, 4.6 + i * 0.55).stroke({ color: c, width: 1.5, alpha: 0.76 })
      }
      for (let i = 0; i < 6; i++) {
        const a = i * 1.047
        g.poly([
          cx + Math.cos(a) * 238, cy + Math.sin(a) * 238, cx + Math.cos(a + 0.12) * 250, cy + Math.sin(a + 0.12) * 250,
          cx + Math.cos(a + 0.04) * 208, cy + Math.sin(a + 0.04) * 208
        ]).fill({ color: c, alpha: 0.72 })
      }
    } else if (idx === 10) {
      for (let i = 0; i < 10; i++) {
        const a = i * 1.26
        g.poly([
          cx + Math.cos(a) * 92, cy + Math.sin(a) * 92, cx + Math.cos(a + 0.13) * 236, cy + Math.sin(a + 0.13) * 236,
          cx + Math.cos(a + 0.3) * 98, cy + Math.sin(a + 0.3) * 98
        ]).stroke({ color: i % 2 === 0 ? c : 0xe9d5ff, width: 1.1, alpha: 0.62 })
      }
    }
  }

  private drawPlatformStructure(g: Graphics, meta: StageMeta, pal: DepthPalette, isPale: boolean): void {
    const { PLAY_MIN_X: x0, PLAY_MIN_Y: y0, PLAY_MAX_X: x1, PLAY_MAX_Y: y1, PLAY_W: w, PLAY_H: h } = WORLD
    const seamCount = 12
    if (!isPale) {
      // 平台下方的柔暗投影 + 34px 立体断面
      g.rect(x0 - 14, y1 + 12, w + 28, 46).fill({ color: 0x02030a, alpha: 0.42 })
      g.rect(x0 + 6, y1 + 40, w - 12, 18).fill({ color: 0x000000, alpha: 0.32 })
      g.rect(x0, y1 - 1, w, 34).fill({ color: pal.face })
      g.rect(x0, y1 + 24, w, 9).fill({ color: pal.deep, alpha: 0.92 })
      g.rect(x0, y1, w, 4).fill({ color: pal.lip, alpha: 0.34 })
      for (let i = 0; i < seamCount; i++) {
        const sx = x0 + ((i + 0.41) / seamCount) * w
        g.rect(sx, y1 + 3, 2, 24).fill({ color: pal.deep, alpha: 0.52 })
        if (meta.index === 6) g.circle(sx + 10, y1 + 16, 2.5).fill({ color: pal.lip, alpha: 0.46 })
        if (meta.index === 4 && i % 2 === 0) g.rect(sx + 16, y1 + 11, 26, 2).fill({ color: meta.accentNum, alpha: 0.26 })
      }
      if (meta.index === 5) {
        // 冰崖断口：底沿垂下参差冰凌
        for (let i = 0; i < 20; i++) {
          const ix = x0 + (i / 20) * w + (i % 3) * 7
          const len = 7 + (i % 5) * 3
          g.poly([ix, y1 + 31, ix + 12, y1 + 31, ix + 6, y1 + 31 + len]).fill({ color: pal.lip, alpha: 0.26 })
        }
      }
    } else {
      // 第 10 章：沿八边形下沿的金缮黑石悬浮断面
      const face = [x0 + 46, y1, x1 - 46, y1, x1 - 58, y1 + 34, x0 + 58, y1 + 34]
      g.rect(x0 + 30, y1 + 14, w - 60, 40).fill({ color: 0x02030a, alpha: 0.44 })
      g.poly(face).fill({ color: pal.face })
      g.rect(x0 + 64, y1 + 26, w - 128, 8).fill({ color: pal.deep, alpha: 0.94 })
      g.moveTo(x0 + 46, y1 + 1).lineTo(x1 - 46, y1 + 1).stroke({ color: pal.lip, width: 3, alpha: 0.34 })
      for (let i = 0; i < 9; i++) {
        const sx = x0 + 104 + ((i + 0.37) / 9) * (w - 208)
        g.moveTo(sx, y1 + 5).lineTo(sx + (i % 2 === 0 ? 4 : -3), y1 + 27).stroke({ color: 0xd9b978, width: 1.3, alpha: 0.34 })
      }
    }

    // 四周内沿：宽暗影 + 暗色实体镶边 + 极低亮度材质细线（绝非刺眼荧光框）
    const boundary = isPale ? octagonPoints(46) : [x0, y0, x1, y0, x1, y1, x0, y1]
    g.poly(boundary).stroke({ color: pal.deep, width: 20, alpha: 0.42 })
    g.poly(boundary).stroke({ color: pal.deep, width: 9, alpha: 0.72 })
    g.poly(boundary).stroke({ color: pal.rim, width: 5.2, alpha: 0.96 })
    g.poly(boundary).stroke({ color: pal.lip, width: 1.35, alpha: 0.36 })
    // 紧贴边界的一圈向内柔影，强化“实体平台”而非画线框的层次
    if (!isPale) {
      g.rect(x0, y0, w, 10).fill({ color: pal.deep, alpha: 0.26 })
      g.rect(x0, y0, 10, h).fill({ color: pal.deep, alpha: 0.24 })
      g.rect(x0, y1 - 10, w, 10).fill({ color: pal.deep, alpha: 0.22 })
      g.rect(x1 - 10, y0, 10, h).fill({ color: pal.deep, alpha: 0.2 })
    }
  }

  /** 每帧动态层：深渊微粒、章节氛围、脚底微互动、原有轻量天气。 */
  drawDynamicEffects(
    sceneId: ChapterId,
    voidGfx: Graphics,
    dynGfx: Graphics,
    dt: number,
    elapsed: number,
    camX: number,
    camY: number,
    visW: number,
    visH: number,
    playerX: number,
    playerY: number,
    playerSpeed: number,
    playerVx = 0,
    playerVy = 0,
    playerDashTimer = 0
  ): void {
    voidGfx.clear()
    dynGfx.clear()
    const meta = getStageMeta(sceneId)

    // 第 10 章悬浮深渊：星屑保留在压暗海报之上；海报本体由引擎的 Parallax Sprite 绘制
    if (sceneId === 'stage_10_pale_singularity') {
      for (const p of this.particles) {
        p.y += p.vy * 0.45 * dt
        if (p.y > WORLD.WORLD_H + 60) p.y = -60
        const pf = p.layer === 0 ? 0.35 : 0.62
        const px = p.x + camX * (1 - pf) * 0.28
        const py = p.y + camY * (1 - pf) * 0.28
        if (px < camX - 60 || px > camX + visW + 60 || py < camY - 60 || py > camY + visH + 60) continue
        voidGfx.circle(px, py, p.size * 2.2).stroke({ color: 0x4c1d95, width: 2, alpha: p.layer === 0 ? 0.35 : 0.55 })
      }
    }

    this.drawGroundAtmosphere(meta, dynGfx, elapsed, camX, camY, visW, visH)
    this.updateFootMarks(meta, dynGfx, dt, playerX, playerY, playerSpeed, playerVx, playerVy, playerDashTimer)

    // 10 种章节专属轻量天气粒子（保留原有低开销氛围）
    for (const p of this.particles) {
      if (meta.weatherType === 'neon_rain') {
        p.x -= 110 * dt
        p.y += 480 * dt
      } else if (meta.weatherType === 'abyss_bubbles' || meta.weatherType === 'golden_embers') {
        p.x += Math.sin(elapsed * 2 + p.phase) * 16 * dt
        p.y -= (p.vy + 22) * dt
      } else if (meta.weatherType === 'eclipse_sand') {
        p.x += 170 * dt
        p.y += Math.sin(elapsed * 3 + p.phase) * 24 * dt
      } else {
        p.x += Math.sin(elapsed * 1.1 + p.phase) * 18 * dt
        p.y += p.vy * 0.65 * dt
      }
      if (p.y > WORLD.WORLD_H) p.y = 0
      if (p.y < 0) p.y = WORLD.WORLD_H
      if (p.x > WORLD.WORLD_W) p.x = 0
      if (p.x < 0) p.x = WORLD.WORLD_W
      if (p.x < camX - 30 || p.x > camX + visW + 30 || p.y < camY - 30 || p.y > camY + visH + 30) continue
      const a = 0.22 + 0.16 * Math.sin(elapsed * 2.5 + p.phase)
      if (meta.weatherType === 'neon_rain') {
        dynGfx.moveTo(p.x, p.y).lineTo(p.x - 4, p.y + 16).stroke({ color: meta.accentNum, width: 1.3, alpha: 0.28 })
      } else if (meta.weatherType === 'abyss_bubbles') {
        dynGfx.circle(p.x, p.y, p.size * 1.1).stroke({ color: meta.accentNum, width: 1.3, alpha: a })
      } else if (meta.weatherType === 'floating_pages' || meta.weatherType === 'mirror_shards') {
        dynGfx.rect(p.x - p.size, p.y - p.size * 0.6, p.size * 2, p.size * 1.2).fill({ color: meta.accentNum, alpha: a })
      } else {
        dynGfx.circle(p.x, p.y, p.size * 0.65).fill({ color: meta.accentNum, alpha: a })
      }
    }
  }

  private drawGroundAtmosphere(meta: StageMeta, g: Graphics, elapsed: number, camX: number, camY: number, visW: number, visH: number): void {
    const { PLAY_MIN_X: x0, PLAY_MIN_Y: y0, PLAY_W: w, PLAY_H: h, CENTER_X: cx, CENTER_Y: cy } = WORLD
    const idx = meta.index
    const visible = (x: number, y: number, pad = 180): boolean => x > camX - pad && x < camX + visW + pad && y > camY - pad && y < camY + visH + pad
    // 1 浮空回廊：缓慢漂移的星光辉斑
    if (idx === 1) {
      for (let i = 0; i < 5; i++) {
        const x = x0 + (((i * 0.23 + elapsed * 0.006 * (i % 2 === 0 ? 1 : -1)) % 1 + 1) % 1) * w
        const y = y0 + (0.16 + i * 0.17) * h + Math.sin(elapsed * 0.4 + i) * 18
        if (!visible(x, y)) continue
        const a = 0.035 + 0.018 * Math.sin(elapsed * 0.9 + i * 1.4)
        g.circle(x, y, 32 + i * 5).fill({ color: 0xbfdbfe, alpha: a })
        g.circle(x, y, 10 + i).fill({ color: 0xeff6ff, alpha: a * 0.72 })
      }
    } else if (idx === 2) {
      // 2 水母海：慢速流动的淡青水波光斑
      for (let i = 0; i < 6; i++) {
        const x = x0 + (((i * 0.19 + elapsed * 0.008 + 1) % 1)) * w
        const y = y0 + (0.14 + i * 0.145) * h + Math.sin(elapsed * 0.55 + i * 1.3) * 16
        if (!visible(x, y)) continue
        const breathe = 0.55 + 0.45 * Math.sin(elapsed * 0.8 + i)
        g.ellipse(x, y, 74 + i * 6, 20 + i * 2).stroke({ color: 0x67e8f9, width: 2, alpha: 0.065 * breathe + 0.02 })
        g.ellipse(x + 18, y + 6, 46, 12).stroke({ color: 0xa5f3fc, width: 1.4, alpha: 0.045 * breathe + 0.015 })
      }
    } else if (idx === 3) {
      // 3 翡翠遗迹：树冠滤下的淡绿浮光与轻雾
      for (let i = 0; i < 5; i++) {
        const x = x0 + (0.15 + i * 0.18) * w + Math.sin(elapsed * 0.16 + i * 1.9) * 36
        const y = y0 + (0.27 + (i % 3) * 0.22) * h + Math.cos(elapsed * 0.21 + i) * 20
        if (!visible(x, y)) continue
        const a = 0.032 + 0.014 * Math.sin(elapsed * 0.55 + i * 1.7)
        g.circle(x, y, 46 + (i % 3) * 14).fill({ color: i % 2 === 0 ? 0x86efac : 0x6ee7b7, alpha: a })
      }
    } else if (idx === 4) {
      // 4 霓虹数据城：湿地面霓虹倒影
      const cols = [0x22d3ee, 0xf472b6, 0xf59e0b, 0xa78bfa, 0x38bdf8]
      for (let i = 0; i < 5; i++) {
        const x = x0 + (0.11 + i * 0.19) * w + Math.sin(elapsed * 0.35 + i) * 10
        const y = y0 + (0.72 + (i % 3) * 0.085) * h
        if (!visible(x, y)) continue
        const flicker = 0.62 + 0.38 * Math.sin(elapsed * 1.7 + i * 2.1)
        g.ellipse(x, y, 54 - i * 4, 5.5).fill({ color: cols[i], alpha: 0.065 * flicker })
        g.ellipse(x + 8, y - 5, 22, 2.2).fill({ color: 0xffffff, alpha: 0.032 * flicker })
      }
    } else if (idx === 5) {
      // 5 镜面冰原：缓慢扫过的淡极光与冰面反光
      const sweep = x0 + (((elapsed * 28) % (w + 520)) - 260)
      if (visible(sweep, cy, 540)) {
        g.poly([sweep, y0, sweep + 128, y0, sweep - 130, y0 + h, sweep - 258, y0 + h]).fill({ color: 0x93c5fd, alpha: 0.038 })
        g.poly([sweep + 148, y0, sweep + 220, y0, sweep - 38, y0 + h, sweep - 110, y0 + h]).fill({ color: 0xc4b5fd, alpha: 0.028 })
        g.poly([sweep + 226, y0, sweep + 254, y0, sweep - 4, y0 + h, sweep - 32, y0 + h]).fill({ color: 0x99f6e4, alpha: 0.022 })
      }
      const glint = 0.04 + 0.025 * Math.sin(elapsed * 0.7)
      g.poly([cx - 520, cy + 318, cx - 260, cy + 318, cx - 470, cy - 290, cx - 650, cy - 290]).fill({ color: 0xe0f2fe, alpha: Math.max(0, glint) })
    } else if (idx === 6) {
      // 6 钟楼塔：缓慢左右扫过的巨大暗影钟摆
      const pivotX = cx
      const pivotY = y0 + 42
      const ang = Math.PI / 2 + Math.sin(elapsed * 0.24) * 0.92
      const len = 660
      const bx = pivotX + Math.cos(ang) * len
      const by = pivotY + Math.sin(ang) * len
      if (visible(bx, by, 380)) {
        g.moveTo(pivotX, pivotY).lineTo(bx, by).stroke({ color: 0x03030a, width: 54, alpha: 0.065 })
        g.circle(bx, by, 38).fill({ color: 0x020208, alpha: 0.085 })
        g.circle(bx, by, 24).stroke({ color: meta.accentNum, width: 2, alpha: 0.07 })
      }
      g.circle(cx, cy, 282).stroke({ color: meta.accentNum, width: 1.4, alpha: 0.04 })
    } else if (idx === 7) {
      // 7 书海殿：低饱和彩色琉璃窗影缓慢晃动
      const cols = [0x8b5cf6, 0x22d3ee, 0xf472b6, 0xfbbf24, 0x60a5fa]
      const sway = Math.sin(elapsed * 0.17) * 16
      for (let i = 0; i < 5; i++) {
        const wx = cx - 430 + i * 205 + sway + i * 4
        const topY = y0 + 110 + (i % 2) * 42
        const botY = topY + 390
        if (!visible(wx + 70, topY + 195)) continue
        const breathe = 0.032 + 0.014 * Math.sin(elapsed * 0.5 + i * 1.6)
        g.poly([wx + 22, topY, wx + 104, topY + 24, wx + 132, botY, wx + 14, botY - 28]).fill({ color: cols[i], alpha: breathe })
        g.moveTo(wx + 60, topY + 12).lineTo(wx + 72, botY - 14).stroke({ color: 0x0b0718, width: 5, alpha: 0.065 })
        g.moveTo(wx + 20, topY + 160).lineTo(wx + 126, topY + 190).stroke({ color: 0x0b0718, width: 4, alpha: 0.052 })
      }
    } else if (idx === 8) {
      // 8 沙海：贴地横向流沙细丝
      for (let i = 0; i < 8; i++) {
        const speed = 32 + (i % 4) * 9
        const x = x0 + (((i * 197 + elapsed * speed) % (w + 280)) - 140)
        const y = y0 + 170 + i * 108 + Math.sin(elapsed * 0.8 + i * 1.7) * 12
        if (!visible(x + 100, y)) continue
        const d = Math.sin(elapsed * 0.65 + i * 1.4) * 11
        const a = 0.055 + 0.022 * Math.sin(elapsed * 1.1 + i)
        g.moveTo(x, y).lineTo(x + 96, y + d).lineTo(x + 188 + (i % 3) * 22, y + d + Math.sin(elapsed + i) * 4).stroke({ color: 0xfdba74, width: i % 3 === 0 ? 1.7 : 1.2, alpha: a + 0.03 })
        g.moveTo(x + 36, y + 8).lineTo(x + 152, y + 8 + d * 0.6).stroke({ color: 0xfde68a, width: 1, alpha: Math.max(0.008, a * 0.6) })
      }
    } else if (idx === 9) {
      // 9 碎镜回廊：零星镜面反光斜掠
      for (let i = 0; i < 7; i++) {
        const x = x0 + (0.08 + i * 0.135) * w + Math.sin(elapsed * 0.27 + i * 2.2) * 24
        const y = y0 + (0.16 + (i * 0.211 % 0.7)) * h
        const shimmer = Math.pow(Math.max(0, Math.sin(elapsed * 0.62 + i * 1.87)), 5)
        if (shimmer < 0.03 || !visible(x, y)) continue
        g.moveTo(x - 28, y + 9).lineTo(x + 24, y - 11).stroke({ color: 0xf5d0fe, width: 2.3, alpha: shimmer * 0.22 })
        g.poly([x + 6, y - 14, x + 14, y - 3, x + 6, y + 8, x - 2, y - 3]).fill({ color: 0xffffff, alpha: shimmer * 0.18 })
      }
    } else if (idx === 10) {
      // 10 苍白星渊：缓慢向中心汇流的碎星微粒
      const cols = [0xe9d5ff, 0xc4b5fd, 0xa5b4fc]
      const period = 11
      for (let i = 0; i < 16; i++) {
        const cyc = (elapsed / period + i * 0.173 + (i % 3) * 0.07) % 1
        const rad = 560 * (1 - cyc) + 24
        const ang = i * 2.399 + elapsed * 0.025 * (i % 2 === 0 ? 1 : -1)
        const x = cx + Math.cos(ang) * rad * 1.22
        const y = cy + Math.sin(ang) * rad * 0.73
        if (x < x0 + 18 || x > x0 + w - 18 || y < y0 + 18 || y > y0 + h - 18 || !visible(x, y, 80)) continue
        const alpha = Math.sin(Math.min(1, cyc) * Math.PI) * 0.24 * (0.7 + 0.3 * Math.sin(elapsed * 2.8 + i))
        if (alpha <= 0.01) continue
        g.circle(x, y, 1.3 + (i % 4) * 0.48).fill({ color: cols[i % 3], alpha })
        const tx = cx + Math.cos(ang - 0.018) * (rad + 13) * 1.22
        const ty = cy + Math.sin(ang - 0.018) * (rad + 13) * 0.73
        g.moveTo(x, y).lineTo(tx, ty).stroke({ color: cols[i % 3], width: 1, alpha: alpha * 0.45 })
      }
    }
  }

  private updateFootMarks(
    meta: StageMeta,
    g: Graphics,
    dt: number,
    playerX: number,
    playerY: number,
    playerSpeed: number,
    playerVx: number,
    playerVy: number,
    playerDashTimer: number
  ): void {
    const idx = meta.index
    const speed = Math.max(playerSpeed, Math.hypot(playerVx, playerVy))
    const moving = speed > 35
    let nx = this.prevDirX
    let ny = this.prevDirY
    let turned = false
    if (moving) {
      nx = playerVx / Math.max(1, speed)
      ny = playerVy / Math.max(1, speed)
      if (this.prevDirX !== 0 || this.prevDirY !== 0) turned = nx * this.prevDirX + ny * this.prevDirY < 0.55
    }
    this.iceCd = Math.max(0, this.iceCd - dt)
    this.footCd -= dt

    if (moving && this.footCd <= 0) {
      this.footCd = 0.18
      const dirX = nx || 1
      const dirY = ny || 0
      const kind: FootKind = idx === 2 || idx === 4 ? 'ripple' : idx === 3 ? 'spore' : idx === 6 ? 'ember' : idx === 7 ? 'paper' : idx === 8 ? 'dust' : idx === 9 ? 'glint' : 'star'
      const color = idx === 1 ? 0xfde68a : idx === 10 ? 0xd8b4fe : meta.accentNum
      this.pushMark({ kind, x: playerX - dirX * 6, y: playerY + 11, vx: -dirX * (kind === 'ripple' ? 0 : 12), vy: kind === 'ripple' || kind === 'glint' ? 0 : -9, life: 0.18 + (idx % 3) * 0.07, maxLife: 0, size: kind === 'ripple' ? 6 : 2.2 + (this.marks.length % 3) * 0.45, rot: Math.atan2(dirY, dirX), color, seed: this.marks.length * 1.37 + idx })
      const m = this.marks[this.marks.length - 1]
      m.maxLife = idx === 2 || idx === 4 ? 0.56 : kind === 'paper' ? 0.68 : 0.52
    } else if (!moving) {
      this.footCd = 0
    }

    // 第 5 章冰原：转弯或闪避时留下一闪即逝的淡白冰痕（与常驻星尘微互动独立）
    if (idx === 5 && moving && this.iceCd <= 0 && (turned || playerDashTimer > 0)) {
      this.iceCd = playerDashTimer > 0 ? 0.055 : 0.12
      const ang = Math.atan2(ny, nx)
      const dash = playerDashTimer > 0
      this.pushMark({ kind: 'ice', x: playerX - nx * 8, y: playerY + 12 - ny * 4, vx: 0, vy: 0, life: dash ? 0.44 : 0.34, maxLife: dash ? 0.44 : 0.34, size: dash ? 34 : 22, rot: ang + (turned && !dash ? 0.19 * Math.sign(nx * ny || 1) : 0), color: 0xe0f2fe, seed: this.marks.length * 0.73 })
    }
    this.prevDirX = moving ? nx : 0
    this.prevDirY = moving ? ny : 0

    for (let i = this.marks.length - 1; i >= 0; i--) {
      const m = this.marks[i]
      m.life -= dt
      if (m.life <= 0) {
        this.marks.splice(i, 1)
        continue
      }
      m.x += m.vx * dt
      m.y += m.vy * dt
      this.drawFootMark(g, m)
    }
  }

  private pushMark(mark: FootMark): void {
    if (this.marks.length >= 72) this.marks.shift()
    this.marks.push(mark)
  }

  private drawFootMark(g: Graphics, m: FootMark): void {
    const t = 1 - m.life / Math.max(0.01, m.maxLife)
    const fade = 1 - t
    if (m.kind === 'ripple') {
      g.ellipse(m.x, m.y, 6 + t * 26, 3 + t * 11).stroke({ color: m.color, width: 1.35, alpha: fade * 0.32 })
      g.ellipse(m.x, m.y + 1, 3 + t * 15, 1.5 + t * 6).stroke({ color: 0xffffff, width: 0.9, alpha: fade * 0.13 })
    } else if (m.kind === 'ice') {
      const cos = Math.cos(m.rot)
      const sin = Math.sin(m.rot)
      g.moveTo(m.x, m.y).lineTo(m.x - cos * m.size, m.y - sin * m.size).stroke({ color: m.color, width: 2.2, alpha: fade * 0.34 })
      const ox = -sin * 4
      const oy = cos * 4
      g.moveTo(m.x + ox, m.y + oy).lineTo(m.x - cos * m.size * 0.72 + ox * 0.5, m.y - sin * m.size * 0.72 + oy * 0.5).stroke({ color: 0xffffff, width: 1.1, alpha: fade * 0.25 })
    } else if (m.kind === 'dust') {
      for (let k = 0; k < 3; k++) {
        const s = Math.sin(m.seed + k * 2.1)
        const px = m.x + s * (4 + t * 9) + k * 2.4
        const py = m.y - t * (5 + k * 3) + Math.cos(m.seed + k) * 2
        g.circle(px, py, m.size * (0.7 + k * 0.16) + t * 1.2).fill({ color: k === 0 ? m.color : 0xf5d9b8, alpha: fade * 0.2 })
      }
    } else if (m.kind === 'spore') {
      for (let k = 0; k < 2; k++) {
        const px = m.x + Math.sin(m.seed + k * 2.4) * (3 + t * 8)
        const py = m.y - t * (9 + k * 4)
        g.circle(px, py, m.size * (1.15 - k * 0.22)).fill({ color: k === 0 ? 0xbbf7d0 : 0xfef08a, alpha: fade * 0.28 })
      }
    } else if (m.kind === 'paper') {
      const ang = m.rot + m.seed + t * 3.1
      const c = Math.cos(ang)
      const s = Math.sin(ang)
      const sz = 3.1 + (m.seed % 1.5)
      const wx = m.x + Math.sin(m.seed + t * 5) * 5
      const wy = m.y - t * 10
      g.poly([
        wx + c * sz, wy + s * sz, wx - s * sz * 0.72, wy + c * sz * 0.72,
        wx - c * sz, wy - s * sz, wx + s * sz * 0.72, wy - c * sz * 0.72
      ]).fill({ color: m.color, alpha: fade * 0.21 })
    } else if (m.kind === 'ember') {
      g.circle(m.x + Math.sin(m.seed + t * 4) * 3, m.y - t * 12, m.size * (0.8 - t * 0.3)).fill({ color: 0xfbbf24, alpha: fade * 0.27 })
    } else if (m.kind === 'glint') {
      const wx = m.x + m.rot * 5 + t * 4
      const wy = m.y - t * 5
      const len = m.size * (1.2 + t * 0.7)
      g.moveTo(wx - len, wy + len * 0.35).lineTo(wx + len, wy - len * 0.35).stroke({ color: 0xf5d0fe, width: 1.2, alpha: fade * 0.27 })
    } else {
      // star：浮空回廊 / 星渊扬起极淡星屑；第 10 章带一点下沉汇流方向
      const wx = m.x + Math.sin(m.seed + t * 3) * 4
      const wy = m.y - t * 10
      g.circle(wx, wy, m.size * (0.9 - t * 0.25)).fill({ color: m.color, alpha: fade * 0.24 })
      if (m.seed % 1 > 0.45) g.circle(wx + 4, wy + 2, m.size * 0.45).fill({ color: 0xffffff, alpha: fade * 0.16 })
    }
  }
}
