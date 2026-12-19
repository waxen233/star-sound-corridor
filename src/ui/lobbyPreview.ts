import type { CharId } from '../data/characters'
import { isHeroPlayableNow, type HeroMeta } from '../data/heroesRegistry'
import { isChapterPlayableNow, type StageMeta } from '../data/stagesRegistry'

interface SheetFrameDef {
  frame: { x: number; y: number; w: number; h: number }
}

interface HeroesSheetJson {
  frames: Record<string, SheetFrameDef>
  animations: Record<string, string[]>
}

/**
 * 大厅独立像素试演台 & 16:9 章节前景天气叠加层渲染器（v5）
 * - 自动同步 DPR 内部分辨率，彻底消除拉伸变形
 * - 右栏 176×176 固定正方形像素试演台严格按 336×352 原画比例绘制，imageSmoothingEnabled = false
 * - 左栏透明前景 Canvas 仅渲染 10 种异次元精致天气粒子，叠在 16:9 JPG 海报上方
 */
export class LobbyPreviewRenderer {
  private heroImg: HTMLImageElement | null = null
  private heroJson: HeroesSheetJson | null = null
  private ready = false
  private rafId: number | null = null
  private active = false
  private elapsed = 0

  private currentHero: HeroMeta | null = null
  private currentStage: StageMeta | null = null
  private attackDemoTimer = 0
  private lastTs = 0

  private miniDrops = Array.from({ length: 34 }, (_, i) => ({
    x: (i * 47) % 600,
    y: (i * 61) % 340,
    s: 1 + (i % 3) * 0.55,
    p: i * 0.73
  }))

  async init(): Promise<void> {
    try {
      const [jsonRes, img] = await Promise.all([
        fetch('./assets/sprites/heroes_sheet.json').then((r) => r.json() as Promise<HeroesSheetJson>),
        new Promise<HTMLImageElement>((resolve, reject) => {
          const im = new Image()
          im.onload = () => resolve(im)
          im.onerror = reject
          im.src = './assets/sprites/heroes_sheet.png'
        })
      ])
      this.heroJson = jsonRes
      this.heroImg = img
      this.ready = true
    } catch (err) {
      console.warn('[LobbyPreview] 英雄精灵表预载失败', err)
    }
  }

  /** 将指定角色的清晰像素头部绘制到微型头像 Canvas 上（强制顶部居中绝不裁切脸部） */
  drawPixelHeadPortrait(canvas: HTMLCanvasElement, charId: CharId): void {
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    if (!this.ready || !this.heroImg || !this.heroJson) return

    const frame = this.heroJson.frames[`${charId}_idle_0`]?.frame
    if (!frame) return
    ctx.imageSmoothingEnabled = false
    const sx = frame.x + 84
    const sy = frame.y + 22
    const sw = 168
    const sh = 168
    ctx.drawImage(this.heroImg, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height)
  }

  /** 将指定角色的高清像素攻击帧绘制到番剧大招 Cut-in 画布上（作为 2D 海报缺省回退） */
  drawPixelAttackFrame(canvas: HTMLCanvasElement, charId: CharId): void {
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    if (!this.ready || !this.heroImg || !this.heroJson) return

    const frame = (this.heroJson.frames[`${charId}_attack_1`] || this.heroJson.frames[`${charId}_attack_0`])?.frame
    if (!frame) return
    ctx.imageSmoothingEnabled = false
    const scale = Math.min((canvas.width * 0.9) / frame.w, (canvas.height * 0.9) / frame.h)
    const drawW = Math.round(frame.w * scale)
    const drawH = Math.round(frame.h * scale)
    ctx.drawImage(
      this.heroImg,
      frame.x,
      frame.y,
      frame.w,
      frame.h,
      Math.round((canvas.width - drawW) * 0.5),
      Math.round((canvas.height - drawH) * 0.5),
      drawW,
      drawH
    )
  }

  setSelection(hero: HeroMeta, stage: StageMeta, playAttackDemo = false): void {
    this.currentHero = hero
    this.currentStage = stage
    if (playAttackDemo && isHeroPlayableNow(hero.id)) {
      this.attackDemoTimer = 0.78
    }
  }

  triggerAttackDemo(): void {
    if (this.currentHero && isHeroPlayableNow(this.currentHero.id)) {
      this.attackDemoTimer = 0.78
    }
  }

  start(stageCanvas: HTMLCanvasElement, heroCanvas: HTMLCanvasElement): void {
    if (this.active) return
    this.active = true
    this.lastTs = performance.now()
    const loop = (now: number) => {
      if (!this.active) return
      const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTs) / 1000))
      this.lastTs = now
      this.elapsed += dt
      if (this.attackDemoTimer > 0) this.attackDemoTimer = Math.max(0, this.attackDemoTimer - dt)

      this.drawStageWeatherOverlay(stageCanvas, dt)
      this.drawHeroAudition(heroCanvas)
      this.rafId = window.requestAnimationFrame(loop)
    }
    this.rafId = window.requestAnimationFrame(loop)
  }

  stop(): void {
    this.active = false
    if (this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId)
      this.rafId = null
    }
  }

  private syncCanvasDpr(canvas: HTMLCanvasElement): { w: number; h: number; dpr: number } | null {
    const rect = canvas.getBoundingClientRect()
    if (rect.width < 4 || rect.height < 4) return null
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    const tw = Math.round(rect.width * dpr)
    const th = Math.round(rect.height * dpr)
    if (canvas.width !== tw || canvas.height !== th) {
      canvas.width = tw
      canvas.height = th
    }
    return { w: tw, h: th, dpr }
  }

  /** 左栏透明前景天气粒子（叠在 16:9 场景海报之上） */
  private drawStageWeatherOverlay(canvas: HTMLCanvasElement, dt: number): void {
    const size = this.syncCanvasDpr(canvas)
    if (!size || !this.currentStage) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const { w, h, dpr } = size
    const st = this.currentStage
    ctx.clearRect(0, 0, w, h)

    if (!isChapterPlayableNow(st.id)) {
      ctx.fillStyle = 'rgba(10, 9, 16, 0.52)'
      ctx.fillRect(0, 0, w, h)
      return
    }

    const wt = st.weatherType
    for (const d of this.miniDrops) {
      if (wt === 'neon_rain') {
        d.x -= 130 * dt * dpr
        d.y += 380 * dt * dpr
        if (d.y > h) { d.y = -18 * dpr; d.x = Math.random() * (w + 90 * dpr) }
        ctx.strokeStyle = 'rgba(244, 63, 94, 0.45)'
        ctx.lineWidth = 1.4 * dpr
        ctx.beginPath()
        ctx.moveTo(d.x, d.y)
        ctx.lineTo(d.x - 6 * dpr, d.y + 18 * dpr)
        ctx.stroke()
      } else if (wt === 'abyss_bubbles') {
        d.y -= 32 * d.s * dt * dpr
        if (d.y < -12 * dpr) { d.y = h + 12 * dpr; d.x = Math.random() * w }
        const bx = d.x + Math.sin(this.elapsed * 1.8 + d.p) * 8 * dpr
        ctx.strokeStyle = 'rgba(103, 232, 249, 0.55)'
        ctx.lineWidth = 1.2 * dpr
        ctx.beginPath()
        ctx.arc(bx, d.y, (2.2 + d.s * 1.6) * dpr, 0, Math.PI * 2)
        ctx.stroke()
      } else if (wt === 'emerald_spores') {
        d.y -= 18 * d.s * dt * dpr
        if (d.y < -10 * dpr) { d.y = h + 10 * dpr; d.x = Math.random() * w }
        const sx = d.x + Math.sin(this.elapsed * 1.4 + d.p) * 14 * dpr
        ctx.fillStyle = 'rgba(52, 211, 153, 0.65)'
        ctx.beginPath()
        ctx.arc(sx, d.y, 2.2 * d.s * dpr, 0, Math.PI * 2)
        ctx.fill()
      } else if (wt === 'frost_snow') {
        d.y += 46 * d.s * dt * dpr
        d.x += Math.sin(this.elapsed * 1.3 + d.p) * 20 * dt * dpr
        if (d.y > h + 8 * dpr) { d.y = -8 * dpr; d.x = Math.random() * w }
        ctx.fillStyle = 'rgba(224, 242, 254, 0.72)'
        ctx.fillRect(d.x, d.y, 2.6 * d.s * dpr, 2.6 * d.s * dpr)
      } else if (wt === 'golden_embers') {
        d.y -= 55 * d.s * dt * dpr
        if (d.y < -10 * dpr) { d.y = h + 10 * dpr; d.x = Math.random() * w }
        const ex = d.x + Math.sin(this.elapsed * 2.5 + d.p) * 10 * dpr
        ctx.fillStyle = 'rgba(251, 191, 36, 0.75)'
        ctx.fillRect(ex, d.y, 2.4 * d.s * dpr, 2.4 * d.s * dpr)
      } else if (wt === 'floating_pages') {
        d.y -= 20 * d.s * dt * dpr
        if (d.y < -14 * dpr) { d.y = h + 14 * dpr; d.x = Math.random() * w }
        ctx.save()
        ctx.translate(d.x + Math.sin(this.elapsed + d.p) * 12 * dpr, d.y)
        ctx.rotate(Math.sin(this.elapsed * 1.6 + d.p) * 0.45)
        ctx.fillStyle = 'rgba(221, 214, 254, 0.52)'
        ctx.fillRect(-4 * dpr, -2.5 * dpr, 8 * dpr, 5 * dpr)
        ctx.restore()
      } else if (wt === 'eclipse_sand') {
        d.x += 180 * d.s * dt * dpr
        d.y += 18 * dt * dpr
        if (d.x > w + 12 * dpr) { d.x = -12 * dpr; d.y = Math.random() * h }
        ctx.fillStyle = 'rgba(251, 146, 60, 0.5)'
        ctx.fillRect(d.x, d.y, 9 * d.s * dpr, 1.5 * dpr)
      } else if (wt === 'mirror_shards') {
        d.y += 30 * d.s * dt * dpr
        if (d.y > h + 14 * dpr) { d.y = -14 * dpr; d.x = Math.random() * w }
        ctx.save()
        ctx.translate(d.x, d.y)
        ctx.rotate(this.elapsed * 1.5 + d.p)
        ctx.fillStyle = 'rgba(240, 171, 252, 0.55)'
        ctx.beginPath()
        ctx.moveTo(0, -4 * d.s * dpr)
        ctx.lineTo(3 * d.s * dpr, 2 * d.s * dpr)
        ctx.lineTo(-3 * d.s * dpr, 3 * d.s * dpr)
        ctx.closePath()
        ctx.fill()
        ctx.restore()
      } else if (wt === 'void_stars') {
        d.y += 65 * d.s * dt * dpr
        d.x -= 22 * dt * dpr
        if (d.y > h + 12 * dpr) { d.y = -12 * dpr; d.x = Math.random() * (w + 60 * dpr) }
        ctx.fillStyle = 'rgba(221, 214, 254, 0.72)'
        ctx.fillRect(d.x, d.y, 2.2 * d.s * dpr, 2.2 * d.s * dpr)
      } else {
        // stardust
        d.y += 26 * d.s * dt * dpr
        if (d.y > h + 8 * dpr) { d.y = -8 * dpr; d.x = Math.random() * w }
        const sx = (d.x + Math.sin(this.elapsed * 1.1 + d.p) * 10 * dpr + w) % w
        ctx.fillStyle = 'rgba(191, 219, 254, 0.68)'
        ctx.fillRect(sx, d.y, 2.4 * d.s * dpr, 2.4 * d.s * dpr)
      }
    }
  }

  /** 右栏无框 144×144 悬浮透明像素试演台（DPR 同步 + 严格按 336×352 等比不拉伸） */
  private drawHeroAudition(canvas: HTMLCanvasElement): void {
    const size = this.syncCanvasDpr(canvas)
    if (!size || !this.currentHero) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const { w: cw, h: ch, dpr } = size
    const hero = this.currentHero
    const unlocked = isHeroPlayableNow(hero.id)
    ctx.clearRect(0, 0, cw, ch)

    // 底部柔和主题色聚光灯椭圆（按画布尺寸自适应，兼顾桌面 144×144 与移动端横屏 84×84）
    const footY = Math.round(ch * 0.89)
    const ellRy = Math.max(4 * dpr, Math.round(ch * 0.068))
    const radial = ctx.createRadialGradient(cw * 0.5, footY, 2 * dpr, cw * 0.5, footY, cw * 0.42)
    radial.addColorStop(0, `${hero.accentColor}45`)
    radial.addColorStop(0.55, `${hero.accentColor}16`)
    radial.addColorStop(1, 'rgba(0,0,0,0)')
    ctx.fillStyle = radial
    ctx.beginPath()
    ctx.ellipse(cw * 0.5, footY, cw * 0.42, ellRy * 1.25, 0, 0, Math.PI * 2)
    ctx.fill()

    ctx.strokeStyle = `${hero.accentColor}88`
    ctx.lineWidth = Math.max(1.1 * dpr, 1.4 * dpr)
    ctx.beginPath()
    ctx.ellipse(cw * 0.5, footY, cw * 0.34, ellRy * 0.88, 0, 0, Math.PI * 2)
    ctx.stroke()

    if (!this.ready || !this.heroImg || !this.heroJson) return

    // 决定展示帧：已解锁播放待机/奔跑/点击攻击演示；未解锁展示暗色像素剪影预览
    let animName = `${hero.spriteAnimKey}_idle`
    let frameIdx = 0
    if (unlocked && this.attackDemoTimer > 0) {
      animName = `${hero.spriteAnimKey}_attack`
      const ratio = 1 - this.attackDemoTimer / 0.78
      frameIdx = Math.min(2, Math.floor(ratio * 3))
    } else if (unlocked) {
      const cycle = this.elapsed % 4.2
      if (cycle > 1.8) {
        animName = `${hero.spriteAnimKey}_run`
        frameIdx = Math.floor((cycle - 1.8) * 7.5) % 4
      }
    }

    const keys = this.heroJson.animations[animName]
    if (!keys || keys.length === 0) return
    const fDef = this.heroJson.frames[keys[frameIdx % keys.length]]?.frame
    if (!fDef) return

    ctx.save()
    ctx.imageSmoothingEnabled = false
    if (!unlocked) {
      ctx.filter = 'brightness(0.18) contrast(1.4)'
    }
    const scale = Math.min((cw * 0.8) / 336, (ch * 0.8) / 352)
    const drawW = Math.round(fDef.w * scale)
    const drawH = Math.round(fDef.h * scale)
    const breath = animName.endsWith('_idle') && unlocked ? Math.sin(this.elapsed * 4) * 2 * dpr : 0
    const dx = Math.round(cw * 0.5 - drawW * 0.5)
    const dy = Math.round(footY - drawH * 0.9716 + breath)
    ctx.drawImage(this.heroImg, fDef.x, fDef.y, fDef.w, fDef.h, dx, dy, drawW, drawH)
    ctx.restore()
  }
}
