import { Texture, Graphics } from 'pixi.js'
import { WORLD } from '../data/config'
import { getStageMeta, type ChapterId } from '../data/stagesRegistry'

const TEX_SCALE = 0.5 // 1090x770 离屏高精度贴图缓存，低显存 + 零战斗重绘开销

interface WeatherParticle {
  x: number
  y: number
  vx: number
  vy: number
  size: number
  phase: number
  layer: 0 | 1
}

export class StageRenderer {
  private cache = new Map<ChapterId, Texture>()
  private particles: WeatherParticle[] = []
  private ripples: Array<{ x: number; y: number; life: number; maxLife: number }> = []
  private rippleCd = 0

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

  getTexture(sceneId: ChapterId): Texture {
    const existing = this.cache.get(sceneId)
    if (existing) return existing
    const tex = this.bakeSceneTexture(sceneId)
    this.cache.set(sceneId, tex)
    return tex
  }

  prewarmNext(sceneId: ChapterId): void {
    if (this.cache.has(sceneId)) return
    const run = () => {
      if (!this.cache.has(sceneId)) {
        this.cache.set(sceneId, this.bakeSceneTexture(sceneId))
      }
    }
    if (typeof window.requestIdleCallback === 'function') {
      window.requestIdleCallback(run)
    } else {
      globalThis.setTimeout(run, 120)
    }
  }

  /**
   * 离屏预渲染 10 大异次元章节专属低饱和、高弹幕可读性战斗地面
   */
  private bakeSceneTexture(sceneId: ChapterId): Texture {
    const meta = getStageMeta(sceneId)
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(WORLD.WORLD_W * TEX_SCALE)
    canvas.height = Math.round(WORLD.WORLD_H * TEX_SCALE)
    const ctx = canvas.getContext('2d')!
    ctx.scale(TEX_SCALE, TEX_SCALE)

    const { WORLD_W, WORLD_H, PLAY_MIN_X, PLAY_MIN_Y, PLAY_MAX_X, PLAY_MAX_Y, PLAY_W, PLAY_H, CENTER_X, CENTER_Y } = WORLD

    // 第 10 章终焉苍白星渊保留透明外围露出双层视差虚空
    if (sceneId === 'stage_10_pale_singularity') {
      ctx.clearRect(0, 0, WORLD_W, WORLD_H)
      ctx.save()
      ctx.beginPath()
      ctx.moveTo(PLAY_MIN_X + 46, PLAY_MIN_Y)
      ctx.lineTo(PLAY_MAX_X - 46, PLAY_MIN_Y)
      ctx.lineTo(PLAY_MAX_X, PLAY_MIN_Y + 46)
      ctx.lineTo(PLAY_MAX_X, PLAY_MAX_Y - 46)
      ctx.lineTo(PLAY_MAX_X - 46, PLAY_MAX_Y)
      ctx.lineTo(PLAY_MIN_X + 46, PLAY_MAX_Y)
      ctx.lineTo(PLAY_MIN_X, PLAY_MAX_Y - 46)
      ctx.lineTo(PLAY_MIN_X, PLAY_MIN_Y + 46)
      ctx.closePath()
      ctx.fillStyle = meta.floorInner
      ctx.fill()
      ctx.lineWidth = 4.5
      ctx.strokeStyle = meta.accentColor
      ctx.stroke()
      ctx.restore()
    } else {
      ctx.fillStyle = meta.floorOuter
      ctx.fillRect(0, 0, WORLD_W, WORLD_H)
      ctx.fillStyle = meta.floorInner
      ctx.fillRect(PLAY_MIN_X, PLAY_MIN_Y, PLAY_W, PLAY_H)
    }

    // 低饱和细网格底纹（保障敌方亮红弹幕与技能特效极高对比度）
    ctx.strokeStyle = meta.gridColor
    ctx.lineWidth = 1.5
    const step = sceneId === 'stage_04_neon_datascape' ? 76 : 96
    for (let x = PLAY_MIN_X; x <= PLAY_MAX_X; x += step) {
      ctx.beginPath(); ctx.moveTo(x, PLAY_MIN_Y); ctx.lineTo(x, PLAY_MAX_Y); ctx.stroke()
    }
    for (let y = PLAY_MIN_Y; y <= PLAY_MAX_Y; y += step) {
      ctx.beginPath(); ctx.moveTo(PLAY_MIN_X, y); ctx.lineTo(PLAY_MAX_X, y); ctx.stroke()
    }

    // 中央仪式/星盘/齿轮等章节标志性淡色地纹（自然承接中央裂隙秘宝商铺降落）
    ctx.save()
    ctx.translate(CENTER_X, CENTER_Y)
    const centerGrad = ctx.createRadialGradient(0, 0, 12, 0, 0, 310)
    centerGrad.addColorStop(0, `${meta.accentColor}1f`)
    centerGrad.addColorStop(0.65, `${meta.accentColor}08`)
    centerGrad.addColorStop(1, `${meta.accentColor}00`)
    ctx.fillStyle = centerGrad
    ctx.beginPath(); ctx.arc(0, 0, 310, 0, Math.PI * 2); ctx.fill()

    ctx.strokeStyle = `${meta.accentColor}44`
    ctx.lineWidth = 2.5
    ctx.beginPath(); ctx.arc(0, 0, 230, 0, Math.PI * 2); ctx.stroke()
    ctx.lineWidth = 1.4
    ctx.beginPath(); ctx.arc(0, 0, 118, 0, Math.PI * 2); ctx.stroke()

    const spokes = sceneId === 'stage_06_crimson_clocktower' ? 12 : sceneId === 'stage_09_shattered_mirrors' ? 8 : 16
    for (let i = 0; i < spokes; i++) {
      const a = (Math.PI * 2 * i) / spokes
      ctx.beginPath()
      ctx.moveTo(Math.cos(a) * 118, Math.sin(a) * 118)
      ctx.lineTo(Math.cos(a) * 230, Math.sin(a) * 230)
      ctx.stroke()
    }
    ctx.restore()

    // 四角柔和氛围光晕
    const corners = [
      [PLAY_MIN_X + 70, PLAY_MIN_Y + 70],
      [PLAY_MAX_X - 70, PLAY_MIN_Y + 70],
      [PLAY_MIN_X + 70, PLAY_MAX_Y - 70],
      [PLAY_MAX_X - 70, PLAY_MAX_Y - 70]
    ]
    for (const [lx, ly] of corners) {
      const lg = ctx.createRadialGradient(lx, ly, 8, lx, ly, 260)
      lg.addColorStop(0, `${meta.accentColor}22`)
      lg.addColorStop(1, `${meta.accentColor}00`)
      ctx.fillStyle = lg
      ctx.beginPath(); ctx.arc(lx, ly, 260, 0, Math.PI * 2); ctx.fill()
    }

    // 清晰高对比舞台边界框（与场外刷怪红叉区域一目了然）
    if (sceneId !== 'stage_10_pale_singularity') {
      ctx.save()
      ctx.strokeStyle = meta.accentColor
      ctx.globalAlpha = 0.72
      ctx.lineWidth = 3.5
      ctx.strokeRect(PLAY_MIN_X, PLAY_MIN_Y, PLAY_W, PLAY_H)
      ctx.globalAlpha = 0.25
      ctx.lineWidth = 1.5
      ctx.setLineDash([14, 10])
      ctx.strokeRect(PLAY_MIN_X - 9, PLAY_MIN_Y - 9, PLAY_W + 18, PLAY_H + 18)
      ctx.restore()
    }

    return Texture.from(canvas)
  }

  /**
   * 每帧绘制 10 章节专属轻量 WebGL 动态天气粒子与终焉视差虚空
   */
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
    playerSpeed: number
  ): void {
    voidGfx.clear()
    dynGfx.clear()
    const meta = getStageMeta(sceneId)

    // 第 10 章双层视差虚空
    if (sceneId === 'stage_10_pale_singularity') {
      voidGfx.rect(camX - 40, camY - 40, visW + 80, visH + 80).fill({ color: 0x05050b })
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

    // 脚底微涟漪（深渊水母海 / 霓虹数据城）
    if (meta.weatherType === 'abyss_bubbles' || meta.weatherType === 'neon_rain') {
      this.rippleCd -= dt
      if (playerSpeed > 35 && this.rippleCd <= 0) {
        this.ripples.push({ x: playerX, y: playerY + 14, life: 0.55, maxLife: 0.55 })
        this.rippleCd = 0.22
      }
      for (let i = this.ripples.length - 1; i >= 0; i--) {
        const rp = this.ripples[i]
        rp.life -= dt
        if (rp.life <= 0) { this.ripples.splice(i, 1); continue }
        const f = 1 - rp.life / rp.maxLife
        dynGfx.ellipse(rp.x, rp.y, 6 + f * 26, 3 + f * 11).stroke({ color: meta.accentNum, width: 1.4, alpha: (1 - f) * 0.42 })
      }
    }

    // 10 种章节专属轻量前景天气粒子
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
}
