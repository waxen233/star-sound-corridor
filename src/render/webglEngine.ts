import { AnimatedSprite, Application, Container, Graphics, Sprite, Text, Texture, TilingSprite } from 'pixi.js'
import { WORLD, LIMITS } from '../data/config'
import { CHARS, type CharId } from '../data/characters'
import { type SceneId, type PillarRect, type EnemyType } from '../data/stages'
import { getStageMeta } from '../data/stagesRegistry'
import { weaponSizeScale, type OffensiveSpriteKey } from '../data/weapons'
import { StageRenderer } from './stageRenderer'
import { STAGE_FLOOR_TILE_SCALE, StageRealism } from './stageRealism'
import {
  loadPixelArtAssets,
  mapEnemyToAtlas,
  getHeroAnimFrames,
  type HeroAnimState,
  type PixelArtAssets
} from '../graphics/pixelArtAtlas'

/** 烘焙一张椭圆暗角贴图：只压暗四周深渊，让悬浮平台与深渊海报分离，不遮中央战场。 */
function makeAbyssVignetteTexture(): Texture {
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 320
  const ctx = canvas.getContext('2d')
  if (!ctx) return Texture.WHITE
  const g = ctx.createRadialGradient(256, 160, 58, 256, 160, 312)
  g.addColorStop(0, 'rgba(3,6,16,0)')
  g.addColorStop(0.56, 'rgba(3,6,16,0.04)')
  g.addColorStop(0.82, 'rgba(2,4,12,0.33)')
  g.addColorStop(1, 'rgba(1,2,8,0.82)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 512, 320)
  return Texture.from(canvas)
}

export interface RenderableEnemy {
  id: number
  type: EnemyType
  x: number
  y: number
  r: number
  hp: number
  maxHp: number
  flash: number
  squash: number
  hitTilt: number
  facingLeft: boolean
  isElite: boolean
  isDummy?: boolean
  shielded: boolean
  armBreakTimer?: number
  slowTimer: number
  stunTimer: number
  state: string
  aimAng: number
  fuse: number
  phase2?: boolean
  phase2DrTimer: number
}

export interface RenderableProjectile {
  fromPlayer: boolean
  kind: string
  x: number
  y: number
  vx: number
  vy: number
  r: number
  color: number
  trail: Array<{ x: number; y: number }>
  spriteKey?: OffensiveSpriteKey
  heroVfxKey?: string
  heroVfxScale?: number
  weaponLv?: number
  visualScale?: number
  spinAng?: number
}

export interface RenderableOrbitSword {
  x: number
  y: number
  ang: number
  lv: number
  scale: number
  piercing: boolean
  trail: Array<{ x: number; y: number }>
}

export interface RenderableVoidClone {
  charId: CharId
  x: number
  y: number
  facing: number
  life: number
  maxLife: number
}

export interface RenderableBlackHole {
  x: number
  y: number
  r: number
  life: number
  maxLife: number
}

export interface RenderableSlash {
  x: number
  y: number
  ang: number
  reach: number
  arcHalf: number
  combo: number
  color: number
  life: number
  maxLife: number
  heroId?: CharId
}

export interface RenderableBlast {
  x: number
  y: number
  r: number
  color: number
  life: number
  maxLife: number
  rune?: boolean
  vfxKey?: string
}

export interface RenderableBolt {
  pts: Array<{ x: number; y: number }>
  color: number
  width: number
  life: number
  maxLife: number
}

export interface RenderableFloatText {
  x: number
  y: number
  vx: number
  vy: number
  text: string
  color: number
  scale: number
  life: number
  maxLife: number
}

export interface RenderSnapshot {
  sceneId: SceneId
  elapsed: number
  dt: number
  shake: number
  camKickX: number
  camKickY: number
  hurtVignette: number
  comboStreak: number
  feverTimer: number
  stagePhase: 'combat' | 'clearing' | 'intermission'
  blinkDrops: boolean
  camX: number
  camY: number
  camScale: number
  visW: number
  visH: number
  isCoarsePointer: boolean
  showHudCanvas: boolean
  pillars: PillarRect[]
  player: {
    charId: CharId
    x: number
    y: number
    vx: number
    vy: number
    facing: number
    walkPhase: number
    aim: number
    invuln: number
    hurtTimer: number
    shield: number
    energy: number
    animState: HeroAnimState
    dashTimer: number
    weaponTimer: number
    weaponDur: number
    weaponFrom: number
    weaponTo: number
    weaponTrail: Array<{ x: number; y: number; ang: number; scale: number; life: number; maxLife: number }>
    bowDraw: number
    bowRecoil: number
    bowAura: number
    staffLift: number
    pianoOrbitAng: number
    ultSpinTimer: number
    anonOverclockTimer: number
    mutsumiUltBowTimer: number
    sakikoUltTimer: number
  } | null
  lockedTarget: RenderableEnemy | null
  relicLevels: Record<string, number>
  reachMul: number
  weaponSizeMul: number
  extraSummons: number
  enemies: RenderableEnemy[]
  spawnRifts: Array<{ x: number; y: number; timer: number; maxTimer: number }>
  hazards: Array<{ x: number; y: number; r: number; timer: number; maxTimer: number }>
  pianoZones: Array<{ x: number; y: number; r: number; timer: number; maxTimer: number }>
  soundPillars: Array<{ x: number; y: number; r: number; life: number; maxLife: number }>
  spotlights: Array<{ x: number; y: number; r: number; evolved: boolean }>
  laserBeams: Array<{ x: number; y: number; r: number; charge: number; maxCharge: number; fired: boolean; life: number; maxLife: number; evolved: boolean }>
  critScars: Array<{ x: number; y: number; r: number; ang: number; life: number; maxLife: number }>
  clearWave: { x: number; y: number; r: number; life: number; maxLife: number } | null
  shopEntity: { x: number; y: number; dropY: number; landed: boolean; bounceScaleY: number; beamLife: number; isPact?: boolean } | null
  speakers: Array<{ x: number; y: number; r: number; hp: number; maxHp: number; flash: number }>
  feverZone: { x: number; y: number; r: number; progress: number; active: boolean } | null
  gimmickZones: Array<{ x: number; y: number; r: number; color: number; kind: string; life: number; maxLife: number }>
  projectiles: RenderableProjectile[]
  orbitSwords: RenderableOrbitSword[]
  voidClones: RenderableVoidClone[]
  blackHoles: RenderableBlackHole[]
  slashes: RenderableSlash[]
  blasts: RenderableBlast[]
  bolts: RenderableBolt[]
  decals: Array<{ x: number; y: number; r: number; color: number; kind: 'scorch' | 'laser' | 'slam' | 'ring'; life: number; maxLife: number }>
  xpGems: Array<{ x: number; y: number; big: boolean }>
  goldCoins: Array<{ x: number; y: number }>
  pickups: Array<{ type: 'magnet' | 'heart' | 'crystal'; x: number; y: number; life?: number; maxLife?: number }>
  particles: Array<{ x: number; y: number; z: number; r: number; color: number; life: number; maxLife: number }>
  sparks: Array<{ x: number; y: number; vx: number; vy: number; color: number; life: number; maxLife: number }>
  ghosts: Array<{ charId: CharId; x: number; y: number; facing: number; life: number; maxLife: number }>
  floatTexts: RenderableFloatText[]
}

interface PooledEnemyVisual {
  sprite: AnimatedSprite
  shadow: Sprite
  crown: Sprite
  glow: Sprite
  type: EnemyType
}

export class WebGLEngine {
  readonly app = new Application()
  readonly stageRenderer = new StageRenderer()
  private readonly stageRealism = new StageRealism()
  private assets: PixelArtAssets | null = null

  private worldContainer = new Container()
  private voidParallaxGfx = new Graphics()
  private abyssPosterSprite = new Sprite(Texture.WHITE)
  private abyssVignetteSprite = new Sprite(Texture.WHITE)
  private stageSprite = new Sprite()
  private stageFloor = new TilingSprite({ texture: Texture.WHITE, width: WORLD.PLAY_W, height: WORLD.PLAY_H })
  private stageFloorMaskGfx = new Graphics()
  private stageEmblemGfx = new Graphics()
  private stageSurfaceShadeGfx = new Graphics()
  private stageStructureGfx = new Graphics()
  private stageDynamicGfx = new Graphics()
  private floorVfxGfx = new Graphics()
  private shadowLayer = new Container()
  private entityGfx = new Graphics()
  private spriteLayer = new Container()
  private additiveSpriteLayer = new Container()
  private additiveGfx = new Graphics()
  private ambientShadeGfx = new Graphics()
  private dynamicLightLayer = new Container()
  private floatTextContainer = new Container()
  private screenOverlayGfx = new Graphics()

  // 精灵池与绑定表
  private heroSprite: AnimatedSprite | null = null
  private heroShadow: Sprite | null = null
  private heroGlow: Sprite | null = null
  private heroCurKey = ''
  private ghostSprites: Sprite[] = []
  private enemyVisualMap = new Map<number, PooledEnemyVisual>()
  private enemyVisualFree: PooledEnemyVisual[] = []
  private pickStarSprites: Sprite[] = []
  private vinylSprites: Sprite[] = []
  private ampSprites: Sprite[] = []
  private offensiveProjSprites: Sprite[] = []
  private offensiveGlowSprites: Sprite[] = []
  private orbitSwordSprites: Sprite[] = []
  private voidCloneSprites: Sprite[] = []
  private heroVfxSprites: Sprite[] = []
  private heroVfxGlowSprites: Sprite[] = []
  private dynamicLightSprites: Sprite[] = []
  private landmarkSprites: Sprite[] = []
  private landmarkCastShadows: Sprite[] = []
  private landmarkContactShadows: Sprite[] = []
  private landmarkGlowSprites: Sprite[] = []
  private textPool: Text[] = []
  private currentSceneId: SceneId | null = null

  async init(mountEl: HTMLElement): Promise<void> {
    await this.app.init({
      preference: 'webgl',
      antialias: true,
      backgroundColor: 0x0b0b12,
      resolution: Math.min(window.devicePixelRatio || 1, 2),
      autoDensity: true,
      resizeTo: mountEl
    })
    const view = this.app.canvas as HTMLCanvasElement
    view.className = 'sc-canvas'
    view.setAttribute('aria-label', '星音回廊舞台画布')
    mountEl.prepend(view)

    this.stageSprite.width = WORLD.WORLD_W
    this.stageSprite.height = WORLD.WORLD_H
    this.stageFloor.position.set(WORLD.PLAY_MIN_X, WORLD.PLAY_MIN_Y)
    this.stageFloor.tileScale.set(STAGE_FLOOR_TILE_SCALE)
    this.stageFloor.visible = false
    this.stageFloor.mask = this.stageFloorMaskGfx
    this.abyssPosterSprite.anchor.set(0.5)
    this.abyssPosterSprite.position.set(WORLD.CENTER_X, WORLD.CENTER_Y)
    this.abyssPosterSprite.visible = false
    this.abyssVignetteSprite.anchor.set(0.5)
    this.abyssVignetteSprite.texture = makeAbyssVignetteTexture()
    this.abyssVignetteSprite.width = WORLD.WORLD_W + 260
    this.abyssVignetteSprite.height = WORLD.WORLD_H + 180
    this.abyssVignetteSprite.position.set(WORLD.CENTER_X, WORLD.CENTER_Y)
    this.abyssVignetteSprite.alpha = 0.9
    this.spriteLayer.sortableChildren = true
    this.additiveGfx.blendMode = 'add'
    this.additiveSpriteLayer.blendMode = 'add'
    this.dynamicLightLayer.blendMode = 'add'

    this.worldContainer.addChild(
      this.voidParallaxGfx,
      this.abyssPosterSprite,
      this.abyssVignetteSprite,
      this.stageSprite,
      this.stageFloor,
      this.stageFloorMaskGfx,
      this.stageEmblemGfx,
      this.stageSurfaceShadeGfx,
      this.stageStructureGfx,
      this.stageDynamicGfx,
      this.floorVfxGfx,
      this.ambientShadeGfx,
      this.dynamicLightLayer,
      this.shadowLayer,
      this.entityGfx,
      this.spriteLayer,
      this.additiveSpriteLayer,
      this.additiveGfx,
      this.floatTextContainer
    )
    this.app.stage.addChild(this.worldContainer, this.screenOverlayGfx)

    // 预处理像素精灵表与章节写实资产并行加载；单张写实素材失败只降级该章节，不阻塞开玩
    const [assets] = await Promise.all([loadPixelArtAssets(), this.stageRealism.loadAssets()])
    this.assets = assets
    if (this.stageRealism.hasFloorTextures()) this.stageSprite.visible = false
    this.initStaticSpritePools()
    this.initLandmarkPools()

    // 预创建对象池化飘字（零 GC）
    for (let i = 0; i < LIMITS.MAX_FLOAT_TEXTS; i++) {
      const t = new Text({
        text: '',
        style: {
          fontFamily: 'system-ui, -apple-system, sans-serif',
          fontSize: 15,
          fontWeight: '900',
          fill: 0xffffff,
          stroke: { color: 0x111111, width: 3 }
        }
      })
      t.anchor.set(0.5)
      t.visible = false
      this.textPool.push(t)
      this.floatTextContainer.addChild(t)
    }
  }

  private initStaticSpritePools(): void {
    const a = this.assets
    if (!a) return

    const initFrames = getHeroAnimFrames(a, 'anon', 'idle') || [Texture.WHITE]
    this.heroSprite = new AnimatedSprite(initFrames)
    this.heroSprite.anchor.set(0.5, 0.96)
    this.heroSprite.visible = false
    this.spriteLayer.addChild(this.heroSprite)

    this.heroShadow = new Sprite(a.shadowTex)
    this.heroShadow.anchor.set(0.5)
    this.heroShadow.visible = false
    this.shadowLayer.addChild(this.heroShadow)

    this.heroGlow = new Sprite(a.glowTex)
    this.heroGlow.anchor.set(0.5)
    this.heroGlow.visible = false
    this.additiveSpriteLayer.addChild(this.heroGlow)

    // 3~6 个闪避像素残影池
    for (let i = 0; i < 8; i++) {
      const gs = new Sprite(initFrames[0])
      gs.anchor.set(0.5, 0.96)
      gs.visible = false
      this.spriteLayer.addChild(gs)
      this.ghostSprites.push(gs)
    }

    // 8 枚异次元结晶星屑飞刃精灵池（pick_star 去乐队化）
    for (let i = 0; i < 8; i++) {
      const ps = new Sprite(a.pickStarTex[0])
      ps.anchor.set(0.5)
      ps.visible = false
      this.spriteLayer.addChild(ps)
      this.pickStarSprites.push(ps)
    }

    // 5 座异次元发光星轨星盘环精灵池（haruhikage_score 去乐队化）
    for (let i = 0; i < 5; i++) {
      const vs = new Sprite(a.vinylTex[0])
      vs.anchor.set(0.5)
      vs.visible = false
      this.spriteLayer.addChild(vs)
      this.vinylSprites.push(vs)
    }

    // 5 台异次元悬浮棱镜星核浮游炮池（amp_turret 去乐队化）
    for (let i = 0; i < 5; i++) {
      const as = new Sprite(a.ampDroneTex[0])
      as.anchor.set(0.5)
      as.visible = false
      this.spriteLayer.addChild(as)
      this.ampSprites.push(as)
    }

    // 手绘像素进攻武备弹道精灵池（astral_orb / thrown_blade / prism_ricochet，中心锚点 {0.5, 0.5}）
    for (let i = 0; i < 96; i++) {
      const sp = new Sprite(Texture.WHITE)
      sp.anchor.set(0.5, 0.5)
      sp.visible = false
      this.spriteLayer.addChild(sp)
      this.offensiveProjSprites.push(sp)

      const gl = new Sprite(a.glowTex)
      gl.anchor.set(0.5, 0.5)
      gl.visible = false
      this.additiveSpriteLayer.addChild(gl)
      this.offensiveGlowSprites.push(gl)
    }

    // 浮游星刃手绘精灵池（orbit_swords，中心锚点 {0.5, 0.5}）
    for (let i = 0; i < 12; i++) {
      const os = new Sprite(Texture.WHITE)
      os.anchor.set(0.5, 0.5)
      os.visible = false
      this.spriteLayer.addChild(os)
      this.orbitSwordSprites.push(os)
    }

    // 虚空 4/4 星影分身精灵池（最多 2 个）
    for (let i = 0; i < 2; i++) {
      const vc = new Sprite(initFrames[0])
      vc.anchor.set(0.5, 0.96)
      vc.visible = false
      this.spriteLayer.addChild(vc)
      this.voidCloneSprites.push(vc)
    }

    // 全 10 位角色手绘主武器攻击特效精灵池（hero_attack_vfx_sheet.json，中心锚点 {0.5, 0.5}）
    for (let i = 0; i < 96; i++) {
      const hv = new Sprite(Texture.WHITE)
      hv.anchor.set(0.5, 0.5)
      hv.visible = false
      this.spriteLayer.addChild(hv)
      this.heroVfxSprites.push(hv)
    }
    for (let i = 0; i < 48; i++) {
      const hg = new Sprite(a.glowTex)
      hg.anchor.set(0.5, 0.5)
      hg.visible = false
      this.additiveSpriteLayer.addChild(hg)
      this.heroVfxGlowSprites.push(hg)
    }

    // WebGL 轻量动态光照径向光源池（柔和照亮地面与怪群，确保红弹与地面预警绝对清晰）
    for (let i = 0; i < 36; i++) {
      const dl = new Sprite(a.glowTex)
      dl.anchor.set(0.5, 0.5)
      dl.visible = false
      this.dynamicLightLayer.addChild(dl)
      this.dynamicLightSprites.push(dl)
    }
  }

  /** 写实地标对象池：每章最多 4 座，共 4 槽；实体/投影/柔光全部复用，不在每帧建对象。 */
  private initLandmarkPools(): void {
    const a = this.assets
    if (!a) return
    for (let i = 0; i < 4; i++) {
      const cast = new Sprite(a.shadowTex)
      cast.anchor.set(0.5)
      cast.rotation = Math.PI * 0.25
      cast.visible = false
      this.shadowLayer.addChild(cast)
      this.landmarkCastShadows.push(cast)

      const contact = new Sprite(a.shadowTex)
      contact.anchor.set(0.5)
      contact.visible = false
      this.shadowLayer.addChild(contact)
      this.landmarkContactShadows.push(contact)

      const glow = new Sprite(a.glowTex)
      glow.anchor.set(0.5)
      glow.visible = false
      this.dynamicLightLayer.addChild(glow)
      this.landmarkGlowSprites.push(glow)

      const lm = new Sprite(Texture.WHITE)
      lm.anchor.set(0.5, 0.88)
      lm.visible = false
      this.spriteLayer.addChild(lm)
      this.landmarkSprites.push(lm)
    }
  }

  private applySceneVisuals(sceneId: SceneId): void {
    const floor = this.stageRealism.getFloorTexture(sceneId)
    if (floor) {
      this.stageFloor.texture = floor
      this.stageFloor.visible = true
      this.stageSprite.visible = false
    } else {
      this.stageFloor.visible = false
      this.stageSprite.visible = true
      this.stageSprite.texture = this.stageRenderer.getTexture(sceneId)
    }

    // 全部章节：复用原章节海报作为“场外深渊背景”沉在平台之下，压暗后随镜头慢速视差
    const poster = this.stageRealism.getPosterTexture(sceneId)
    if (poster) {
      this.abyssPosterSprite.texture = poster
      this.abyssPosterSprite.width = WORLD.WORLD_W + 420
      this.abyssPosterSprite.height = (WORLD.WORLD_W + 420) * (poster.height / Math.max(1, poster.width))
      this.abyssPosterSprite.tint = 0x5b6282
      this.abyssPosterSprite.alpha = 0.74
      this.abyssPosterSprite.visible = true
    } else {
      this.abyssPosterSprite.visible = false
    }

    this.stageRealism.drawStaticLayers(
      sceneId,
      this.stageFloorMaskGfx,
      this.stageEmblemGfx,
      this.stageSurfaceShadeGfx,
      this.stageStructureGfx
    )
  }

  attachDebugOverlay(container: Container): void {
    this.worldContainer.addChild(container)
  }

  get viewW(): number { return Math.max(320, this.app.screen.width) }
  get viewH(): number { return Math.max(240, this.app.screen.height) }

  renderFrame(snap: RenderSnapshot): void {
    if (this.currentSceneId !== snap.sceneId) {
      this.currentSceneId = snap.sceneId
      this.applySceneVisuals(snap.sceneId)
    }

    const sx = (snap.shake > 0 ? (Math.random() - 0.5) * snap.shake : 0) + (snap.camKickX || 0)
    const sy = (snap.shake > 0 ? (Math.random() - 0.5) * snap.shake : 0) + (snap.camKickY || 0)

    this.worldContainer.scale.set(snap.camScale)
    this.worldContainer.position.set(-snap.camX * snap.camScale + sx, -snap.camY * snap.camScale + sy)
    if (this.abyssPosterSprite.visible) {
      // 视差 0.82：镜头移动 100px 时海报只跟 82px，慢速浮动形成深渊纵深；暗角跟随同一视差层
      const refCamX = WORLD.CENTER_X - snap.visW * 0.5
      const refCamY = WORLD.CENTER_Y - snap.visH * 0.5
      const driftX = (snap.camX - refCamX) * 0.82
      const driftY = (snap.camY - refCamY) * 0.82
      this.abyssPosterSprite.position.set(WORLD.CENTER_X + driftX, WORLD.CENTER_Y + driftY + Math.sin(snap.elapsed * 0.42) * 5)
      this.abyssVignetteSprite.position.set(WORLD.CENTER_X + driftX, WORLD.CENTER_Y + driftY)
    } else {
      this.abyssVignetteSprite.position.set(WORLD.CENTER_X, WORLD.CENTER_Y)
    }

    const pSpd = snap.player ? Math.hypot(snap.player.vx, snap.player.vy) : 0
    this.stageRealism.drawDynamicEffects(
      snap.sceneId,
      this.voidParallaxGfx,
      this.stageDynamicGfx,
      snap.dt,
      snap.elapsed,
      snap.camX,
      snap.camY,
      snap.visW,
      snap.visH,
      snap.player ? snap.player.x : WORLD.CENTER_X,
      snap.player ? snap.player.y : WORLD.CENTER_Y,
      pSpd,
      snap.player ? snap.player.vx : 0,
      snap.player ? snap.player.vy : 0,
      snap.player ? snap.player.dashTimer : 0
    )

    this.drawFloorAndZones(snap)
    this.drawEntitiesAndSyncSprites(snap)
    this.drawAdditiveVfx(snap)
    this.syncFloatTexts(snap.floatTexts)
    this.drawScreenOverlays(snap)
  }

  private safeArc(g: Graphics, cx: number, cy: number, r: number, startAng: number, endAng: number): Graphics {
    return g.moveTo(cx + Math.cos(startAng) * r, cy + Math.sin(startAng) * r).arc(cx, cy, r, startAng, endAng)
  }

  private drawFloorAndZones(snap: RenderSnapshot): void {
    const g = this.floorVfxGfx
    g.clear()

    // 地面战痕（对象池上限 24，3~5s 平滑淡出：落雷焦痕、激光灼印、首领裂纹）
    for (const d of snap.decals) {
      const a = Math.max(0, d.life / d.maxLife)
      if (d.kind === 'scorch') {
        g.circle(d.x, d.y, d.r * 0.85).fill({ color: 0x09070f, alpha: a * 0.42 })
        g.circle(d.x, d.y, d.r * 0.96).stroke({ color: d.color, width: 2.2, alpha: a * 0.55 })
        for (let k = 0; k < 6; k++) {
          const ang = (Math.PI * 2 * k) / 6 + (d.x % 3)
          g.moveTo(d.x + Math.cos(ang) * d.r * 0.3, d.y + Math.sin(ang) * d.r * 0.3)
            .lineTo(d.x + Math.cos(ang) * d.r * 0.95, d.y + Math.sin(ang) * d.r * 0.95)
            .stroke({ color: d.color, width: 1.8, alpha: a * 0.5 })
        }
      } else if (d.kind === 'laser') {
        g.circle(d.x, d.y, d.r * 0.72).fill({ color: 0x260815, alpha: a * 0.45 })
        g.circle(d.x, d.y, d.r).stroke({ color: d.color, width: 2.6, alpha: a * 0.65 })
        g.circle(d.x, d.y, d.r * 0.48).stroke({ color: 0xffffff, width: 1.5, alpha: a * 0.45 })
      } else if (d.kind === 'slam') {
        g.circle(d.x, d.y, d.r * 0.9).stroke({ color: 0x140d1f, width: 4, alpha: a * 0.65 })
        for (let k = 0; k < 8; k++) {
          const ang = (Math.PI * 2 * k) / 8
          g.moveTo(d.x + Math.cos(ang) * 14, d.y + Math.sin(ang) * 14)
            .lineTo(d.x + Math.cos(ang) * d.r, d.y + Math.sin(ang) * d.r)
            .stroke({ color: d.color, width: 2.4, alpha: a * 0.6 })
        }
      } else {
        g.circle(d.x, d.y, d.r).stroke({ color: d.color, width: 2, alpha: a * 0.36 })
      }
    }

    // 舞台追光区（站立 3 秒触发狂热状态）
    if (snap.feverZone && snap.feverZone.active) {
      const fz = snap.feverZone
      const pulse = 1 + Math.sin(snap.elapsed * 6) * 0.04
      g.circle(fz.x, fz.y, fz.r * pulse).fill({ color: 0xf59e0b, alpha: 0.16 + fz.progress * 0.22 })
      g.circle(fz.x, fz.y, fz.r).stroke({ color: 0xfbbf24, width: 3, alpha: 0.88 })
      if (fz.progress > 0.02) {
        this.safeArc(g, fz.x, fz.y, fz.r - 6, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * fz.progress)
          .stroke({ color: 0xffffff, width: 5, alpha: 0.95 })
      }
    }

    // 章节专属轻量场地机制区（星光圈 / 超频跳板 / 脆冰裂隙 / 秘纹阵 / 引力奇点）
    for (const gz of snap.gimmickZones) {
      const pulse = 1 + Math.sin(snap.elapsed * 5) * 0.04
      const alpha = Math.min(1, gz.life / Math.max(0.2, Math.min(1, gz.maxLife)))
      g.circle(gz.x, gz.y, gz.r * pulse).fill({ color: gz.color, alpha: 0.14 * alpha })
      g.circle(gz.x, gz.y, gz.r).stroke({ color: gz.color, width: 2.6, alpha: 0.85 * alpha })
      g.circle(gz.x, gz.y, gz.r * 0.62).stroke({ color: 0xffffff, width: 1.2, alpha: 0.45 * alpha })
    }

    // 混响音浪力场：同心声波刻度 + 律动均衡器条纹舞台光环（乘法叠乘体积上限 2.2×）
    const revLv = snap.relicLevels.reverb_pedal || 0
    if (revLv > 0 && snap.player && snap.stagePhase === 'combat') {
      const revR = 96 * weaponSizeScale(revLv, snap.weaponSizeMul) * snap.reachMul
      const px = snap.player.x
      const py = snap.player.y
      const ringCol = revLv >= 8 ? 0xfde047 : revLv >= 4 ? 0xf0abfc : 0xa855f7
      g.circle(px, py, revR).fill({ color: 0x581c87, alpha: revLv >= 8 ? 0.16 : revLv >= 4 ? 0.13 : 0.09 })
      g.circle(px, py, revR).stroke({ color: ringCol, width: revLv >= 8 ? 3.8 : revLv >= 4 ? 3.0 : 2.2, alpha: 0.78 })
      g.circle(px, py, revR * 0.72).stroke({ color: 0xc084fc, width: 1.5, alpha: 0.45 })
      const bars = revLv >= 8 ? 28 : revLv >= 4 ? 22 : 16
      for (let i = 0; i < bars; i++) {
        const a = (Math.PI * 2 * i) / bars + snap.elapsed * 0.75
        const eq = 6 + Math.abs(Math.sin(snap.elapsed * 8 + i * 1.1)) * (revLv >= 4 ? 16 : 11)
        const rIn = revR - eq
        g.moveTo(px + Math.cos(a) * rIn, py + Math.sin(a) * rIn)
          .lineTo(px + Math.cos(a) * (revR + 2), py + Math.sin(a) * (revR + 2))
          .stroke({ color: i % 2 === 0 ? 0xf5d0fe : ringCol, width: 2.6, alpha: 0.75 })
      }
    }

    // 奇点坍缩微型黑洞（裂隙 + 脉冲 双流派涌现）
    for (const bh of snap.blackHoles) {
      const ratio = Math.max(0, bh.life / bh.maxLife)
      const pulse = 1 + Math.sin(snap.elapsed * 16) * 0.08
      g.circle(bh.x, bh.y, bh.r * pulse).fill({ color: 0x312e81, alpha: 0.24 * ratio })
      g.circle(bh.x, bh.y, bh.r * 0.65).stroke({ color: 0x818cf8, width: 3.2, alpha: 0.85 * ratio })
      g.circle(bh.x, bh.y, bh.r * 0.28).fill({ color: 0x050510, alpha: 0.92 * ratio }).stroke({ color: 0xe879f9, width: 2.4, alpha: ratio })
    }

    // 舞台聚光灯阵（限制叠加透明度，防止高体积加成遮挡红弹与怪群）
    for (const sl of snap.spotlights) {
      g.circle(sl.x, sl.y, sl.r).fill({ color: sl.evolved ? 0xfbbf24 : 0xff4d8d, alpha: 0.12 })
      g.circle(sl.x, sl.y, sl.r).stroke({ color: sl.evolved ? 0xfef08a : 0xff4d8d, width: 2.6, alpha: 0.62 })
      g.circle(sl.x, sl.y, sl.r * 0.82).stroke({ color: 0xffffff, width: 1.2, alpha: 0.42 })
    }

    // 祥子像素黑白琴键法阵预警
    for (const pz of snap.pianoZones) {
      const ratio = 1 - pz.timer / pz.maxTimer
      g.circle(pz.x, pz.y, pz.r).fill({ color: 0x38bdf8, alpha: 0.14 + ratio * 0.24 })
      g.circle(pz.x, pz.y, pz.r).stroke({ color: 0x7dd3fc, width: 2.5, alpha: 0.85 })
      g.circle(pz.x, pz.y, pz.r * ratio).stroke({ color: 0xffffff, width: 2.8, alpha: 0.92 })
      for (let k = 0; k < 12; k++) {
        const a = (Math.PI * 2 * k) / 12 + snap.elapsed * 2.4
        const kx = pz.x + Math.cos(a) * (pz.r - 8)
        const ky = pz.y + Math.sin(a) * (pz.r - 8)
        g.rect(kx - 4, ky - 6, 8, 12).fill({ color: k % 2 === 0 ? 0xffffff : 0x140d1f }).stroke({ color: 0x38bdf8, width: 1.2 })
      }
    }

    // 敌方地面攻击预警
    for (const hz of snap.hazards) {
      const r = 1 - hz.timer / hz.maxTimer
      g.circle(hz.x, hz.y, hz.r).fill({ color: 0xff1755, alpha: 0.16 + r * 0.28 })
      g.circle(hz.x, hz.y, hz.r).stroke({ color: 0xff2a85, width: 4, alpha: 0.9 })
      g.circle(hz.x, hz.y, hz.r * r).stroke({ color: 0xffffff, width: 2, alpha: 0.95 })
    }

    // 1.0 秒场外刷怪红叉预警
    for (const rf of snap.spawnRifts) {
      const r = 1 - rf.timer / rf.maxTimer
      const rad = 24 - r * 10
      const xs = 9 + r * 4
      g.circle(rf.x, rf.y, rad).stroke({ color: 0xff1755, width: 3.2, alpha: 0.55 + r * 0.45 })
      g.moveTo(rf.x - xs, rf.y - xs).lineTo(rf.x + xs, rf.y + xs)
        .moveTo(rf.x + xs, rf.y - xs).lineTo(rf.x - xs, rf.y + xs)
        .stroke({ color: 0xff2a85, width: 3.4, alpha: 0.9 })
      g.moveTo(rf.x - xs * 0.6, rf.y - xs * 0.6).lineTo(rf.x + xs * 0.6, rf.y + xs * 0.6)
        .moveTo(rf.x + xs * 0.6, rf.y - xs * 0.6).lineTo(rf.x - xs * 0.6, rf.y + xs * 0.6)
        .stroke({ color: 0xffffff, width: 1.5, alpha: 0.95 })
    }

    // 中央幕间商店交互光圈（异界代价商铺呈现暗红金光环）
    if (snap.shopEntity) {
      const se = snap.shopEntity
      const pulse = 78 + Math.sin(snap.elapsed * 5) * 4
      const fillCol = se.isPact ? 0xdc2626 : 0xf59e0b
      const ringCol = se.isPact ? 0xf87171 : 0xfbbf24
      g.circle(se.x, se.y, pulse + 10).fill({ color: fillCol, alpha: 0.20 })
      g.circle(se.x, se.y, pulse).stroke({ color: ringCol, width: 4, alpha: 0.95 })
      g.circle(se.x, se.y, pulse - 10).stroke({ color: 0xfde047, width: 1.8, alpha: 0.72 })
    }
  }

  private acquireEnemyVisual(type: EnemyType): PooledEnemyVisual {
    const a = this.assets!
    const map = mapEnemyToAtlas(type)
    const frames =
      map.voidSeraphBoss && a.voidSeraphBossSheet?.animations['void_seraph_idle']
        ? a.voidSeraphBossSheet.animations['void_seraph_idle']
        : map.paleEclipseBoss && a.paleEclipseBossSheet?.animations['pale_eclipse_idle']
          ? a.paleEclipseBossSheet.animations['pale_eclipse_idle']
          : map.otherworldBatch2Id && a.otherworldMonstersBatch2Sheet?.animations[map.otherworldBatch2Id]
            ? a.otherworldMonstersBatch2Sheet.animations[map.otherworldBatch2Id]
            : map.otherworldId && a.otherworldMonstersSheet?.animations[map.otherworldId]
              ? a.otherworldMonstersSheet.animations[map.otherworldId]
              : map.atlasId && a.monstersSheet?.animations[`${map.atlasId}_anim`]
                ? a.monstersSheet.animations[`${map.atlasId}_anim`]
                : map.bakedId
                  ? a.bakedMobs[map.bakedId]
                  : [Texture.WHITE]

    let v = this.enemyVisualFree.pop()
    if (!v) {
      const sprite = new AnimatedSprite(frames)
      sprite.anchor.set(0.5, 0.94)
      const shadow = new Sprite(a.shadowTex)
      shadow.anchor.set(0.5)
      const crown = new Sprite(a.crownTex)
      crown.anchor.set(0.5, 1)
      const glow = new Sprite(a.glowTex)
      glow.anchor.set(0.5)
      this.shadowLayer.addChild(shadow)
      this.spriteLayer.addChild(sprite, crown)
      this.additiveSpriteLayer.addChild(glow)
      v = { sprite, shadow, crown, glow, type }
    } else {
      v.type = type
      v.sprite.textures = frames
      v.sprite.gotoAndPlay(0)
    }

    v.sprite.animationSpeed = map.animSpeed
    v.sprite.play()
    v.sprite.visible = true
    v.shadow.visible = true
    v.crown.visible = false
    v.glow.visible = false
    return v
  }

  private releaseEnemyVisual(v: PooledEnemyVisual): void {
    v.sprite.visible = false
    v.shadow.visible = false
    v.crown.visible = false
    v.glow.visible = false
    v.sprite.stop()
    this.enemyVisualFree.push(v)
  }

  private drawEntitiesAndSyncSprites(snap: RenderSnapshot): void {
    const g = this.entityGfx
    g.clear()

    // 旧几何菱形石柱已替换为写实章节地标精灵：由 syncLandmarkSprites 负责实体、双向投影与柔光
    this.syncLandmarkSprites(snap)

    // 场地可破坏星能共振晶柱（去乐队化替代旧音箱）
    for (const sp of snap.speakers) {
      const hw = sp.flash > 0
      const pulse = 0.72 + Math.sin(snap.elapsed * 7 + sp.x * 0.02) * 0.28
      g.ellipse(sp.x, sp.y + 22, 24, 9).fill({ color: 0x050508, alpha: 0.5 })
      g.poly([sp.x, sp.y - 26, sp.x + 17, sp.y - 4, sp.x + 12, sp.y + 20, sp.x - 12, sp.y + 20, sp.x - 17, sp.y - 4])
        .fill({ color: hw ? 0xffffff : 0x1e1b4b })
        .stroke({ color: 0xf59e0b, width: 2.6 })
      g.poly([sp.x, sp.y - 16, sp.x + 9, sp.y - 2, sp.x, sp.y + 12, sp.x - 9, sp.y - 2])
        .fill({ color: hw ? 0xffffff : 0x38bdf8, alpha: 0.9 * pulse })
      g.circle(sp.x, sp.y - 2, 4).fill({ color: 0xffffff, alpha: 0.95 })
      const pct = Math.max(0, sp.hp / sp.maxHp)
      g.rect(sp.x - 18, sp.y - 34, 36, 5).fill({ color: 0x111111 })
      g.rect(sp.x - 18, sp.y - 34, 36 * pct, 5).fill({ color: 0xf59e0b })
    }

    // 掉落物（最后 5 秒闪烁）
    const dropAlpha = snap.blinkDrops ? 0.35 + 0.65 * Math.abs(Math.sin(snap.elapsed * 14)) : 1
    for (const gm of snap.xpGems) {
      if (gm.x < snap.camX - 24 || gm.x > snap.camX + snap.visW + 24 || gm.y < snap.camY - 24 || gm.y > snap.camY + snap.visH + 24) continue
      const s = gm.big ? 8 : 5.5
      g.poly([gm.x, gm.y - s, gm.x + s, gm.y, gm.x, gm.y + s, gm.x - s, gm.y])
        .fill({ color: gm.big ? 0xfde047 : 0x38bdf8, alpha: dropAlpha })
        .stroke({ color: 0x140d1f, width: 1.6, alpha: dropAlpha })
    }
    for (const cn of snap.goldCoins) {
      if (cn.x < snap.camX - 24 || cn.x > snap.camX + snap.visW + 24 || cn.y < snap.camY - 24 || cn.y > snap.camY + snap.visH + 24) continue
      g.circle(cn.x, cn.y, 6.2).fill({ color: 0xf59e0b, alpha: dropAlpha }).stroke({ color: 0xfef3c7, width: 1.6, alpha: dropAlpha })
    }

    // 磁铁、血包与局外「星辉结晶」
    for (const pk of snap.pickups) {
      const bob = Math.sin(snap.elapsed * 5 + pk.x * 0.05) * 3
      const py = pk.y + bob
      g.ellipse(pk.x, pk.y + 15, 13, 5).fill({ color: 0x050508, alpha: 0.45 })
      if (pk.type === 'magnet') {
        const magUrgent = pk.life !== undefined && pk.life <= 3.0
        if (magUrgent && Math.floor(snap.elapsed * 12) % 2 === 0) continue
        const magAlpha = magUrgent ? 0.72 : 1.0
        g.circle(pk.x, py, 16).fill({ color: 0x38bdf8, alpha: 0.24 * magAlpha }).stroke({ color: magUrgent ? 0xfde047 : 0x38bdf8, width: 2.2, alpha: magAlpha })
        if (pk.life !== undefined && pk.maxLife && pk.maxLife > 0) {
          const frac = Math.max(0, Math.min(1, pk.life / pk.maxLife))
          this.safeArc(g, pk.x, py, 19, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * frac)
            .stroke({ color: magUrgent ? 0xf43f5e : 0x7dd3fc, width: 2.2, alpha: 0.85 * magAlpha })
        }
        this.safeArc(g, pk.x, py + 1, 7, Math.PI, Math.PI * 2).stroke({ color: 0xff4d8d, width: 4.5, alpha: magAlpha })
        g.rect(pk.x - 9, py + 1, 4, 6).fill({ color: 0xffffff, alpha: magAlpha })
        g.rect(pk.x + 5, py + 1, 4, 6).fill({ color: 0xffffff, alpha: magAlpha })
      } else if (pk.type === 'crystal') {
        // 冰蓝/星金双色棱钻（星辉结晶）
        const pulse = 0.72 + Math.sin(snap.elapsed * 9 + pk.y * 0.03) * 0.28
        g.circle(pk.x, py, 17).fill({ color: 0x38bdf8, alpha: 0.24 * pulse }).stroke({ color: 0xfde047, width: 1.6, alpha: 0.75 * pulse })
        g.poly([pk.x, py - 12, pk.x + 9, py, pk.x, py + 12, pk.x - 9, py])
          .fill({ color: 0x38bdf8, alpha: 0.96 })
          .stroke({ color: 0xfef08a, width: 2.2 })
        g.poly([pk.x, py - 7, pk.x + 4.5, py, pk.x, py + 7, pk.x - 4.5, py]).fill({ color: 0xffffff, alpha: 0.92 })
      } else {
        g.circle(pk.x, py, 13).fill({ color: 0x22c55e, alpha: 0.28 }).stroke({ color: 0x4ade80, width: 2.2 })
        g.rect(pk.x - 3, py - 8, 6, 16).fill({ color: 0xffffff })
        g.rect(pk.x - 8, py - 3, 16, 6).fill({ color: 0xffffff })
      }
    }

    // 中央幕间裂隙秘宝祭坛 / 暗红金代价祭坛（去乐队化）
    if (snap.shopEntity) {
      const se = snap.shopEntity
      const sy = se.y + se.dropY
      const scaleY = se.bounceScaleY
      const scaleX = 2 - scaleY
      const isPact = Boolean(se.isPact)
      const rimCol = isPact ? 0xef4444 : 0xf59e0b
      const coreCol = isPact ? 0xfde047 : 0x38bdf8
      g.ellipse(se.x, se.y + 22, 46, 14).fill({ color: 0x050508, alpha: 0.55 })
      g.ellipse(se.x, sy + 14, 42 * scaleX, 13 * scaleY).fill({ color: isPact ? 0x2a0a10 : 0x14172b }).stroke({ color: rimCol, width: 2.8 })
      g.poly([
        se.x, sy - 38 * scaleY,
        se.x + 26 * scaleX, sy - 6 * scaleY,
        se.x, sy + 12 * scaleY,
        se.x - 26 * scaleX, sy - 6 * scaleY
      ])
        .fill({ color: isPact ? 0x450a0a : 0x1e1b4b })
        .stroke({ color: rimCol, width: 2.8 })
      g.poly([
        se.x, sy - 24 * scaleY,
        se.x + 12 * scaleX, sy - 6 * scaleY,
        se.x, sy + 4 * scaleY,
        se.x - 12 * scaleX, sy - 6 * scaleY
      ]).fill({ color: coreCol, alpha: 0.92 })
      g.circle(se.x, sy - 8 * scaleY, 4.5).fill({ color: 0xffffff })
    }

    // 同步怪物与首领动画精灵 + 阴影 + 精英王冠 + 血条
    this.syncEnemySprites(snap, g)

    // 锁定目标标
    if (snap.lockedTarget && snap.stagePhase === 'combat') {
      const lt = snap.lockedTarget
      const ch = snap.player ? CHARS[snap.player.charId] : CHARS.anon
      g.circle(lt.x, lt.y, lt.r + 10).stroke({ color: ch.accentNum, width: 2, alpha: 0.72 })
    }

    // 同步主角精灵、闪避像素残影与自主武装精灵
    this.syncHeroAndWeaponSprites(snap, g)

    // 敌方高对比红弹（亮红/品红 + 纯白内芯）
    for (const pr of snap.projectiles) {
      if (pr.fromPlayer) continue
      const ang = Math.atan2(pr.vy, pr.vx)
      const cos = Math.cos(ang), sin = Math.sin(ang)
      g.circle(pr.x, pr.y, pr.r + 4.5).fill({ color: 0xff1755, alpha: 0.32 })
      g.poly([
        pr.x + cos * 13, pr.y + sin * 13,
        pr.x - sin * 7.5, pr.y + cos * 7.5,
        pr.x - cos * 10, pr.y - sin * 10,
        pr.x + sin * 7.5, pr.y - cos * 7.5
      ]).fill({ color: 0xff1755 }).stroke({ color: 0xff72b0, width: 2 })
      g.circle(pr.x + cos * 2, pr.y + sin * 2, 3.2).fill({ color: 0xffffff })
    }
  }

  private syncEnemySprites(snap: RenderSnapshot, g: Graphics): void {
    const aliveIds = new Set<number>()

    for (const e of snap.enemies) {
      aliveIds.add(e.id)
      const inView =
        e.x >= snap.camX - 110 &&
        e.x <= snap.camX + snap.visW + 110 &&
        e.y >= snap.camY - 110 &&
        e.y <= snap.camY + snap.visH + 110

      let vis = this.enemyVisualMap.get(e.id)
      if (!vis && this.assets) {
        vis = this.acquireEnemyVisual(e.type)
        this.enemyVisualMap.set(e.id, vis)
      }
      if (!vis) continue

      if (!inView || e.isDummy) {
        vis.sprite.visible = false
        vis.shadow.visible = false
        vis.crown.visible = false
        vis.glow.visible = false
        continue
      }

      const map = mapEnemyToAtlas(e.type)
      const eliteMul = e.isElite ? 1.35 : 1.0
      const baseScale = map.scale * eliteMul
      const sqX = 1 + e.squash * 0.24
      const sqY = 1 - e.squash * 0.2
      const flip = e.facingLeft ? -1 : 1

      // 苍白日蚀裁决者 & 星盘虚空炽天使 4 帧动作状态机（待机 / 蓄力施法 / 突袭斩击 / 受击硬直）
      if (e.type === 'pale_eclipse' && this.assets?.paleEclipseBossSheet) {
        const bs = this.assets.paleEclipseBossSheet
        const wantAnim =
          e.flash > 0
            ? 'pale_eclipse_hit'
            : e.state === 'telegraph'
              ? 'pale_eclipse_cast'
              : e.state === 'charge'
                ? 'pale_eclipse_attack'
                : 'pale_eclipse_idle'
        const targetFrames = bs.animations[wantAnim]
        if (targetFrames && vis.sprite.textures !== targetFrames) {
          vis.sprite.textures = targetFrames
          vis.sprite.gotoAndPlay(0)
        }
      } else if (e.type === 'void_seraph' && this.assets?.voidSeraphBossSheet) {
        const bs = this.assets.voidSeraphBossSheet
        const wantAnim =
          e.flash > 0
            ? 'void_seraph_hit'
            : e.state === 'telegraph'
              ? 'void_seraph_cast'
              : e.state === 'charge'
                ? 'void_seraph_attack'
                : 'void_seraph_idle'
        const targetFrames = bs.animations[wantAnim]
        if (targetFrames && vis.sprite.textures !== targetFrames) {
          vis.sprite.textures = targetFrames
          vis.sprite.gotoAndPlay(0)
        }
      }

      vis.sprite.visible = true
      vis.sprite.position.set(e.x, e.y + e.r * 0.78)
      vis.sprite.zIndex = Math.round(e.y)
      vis.sprite.scale.set(baseScale * sqX * flip, baseScale * sqY)
      vis.sprite.rotation = e.hitTilt

      // 受击 2 帧纯白轮廓闪光 / 减速偏青 / 正常色调
      if (e.flash > 0) {
        vis.sprite.tint = 0xffffff
        vis.sprite.alpha = 1
      } else if (e.slowTimer > 0) {
        vis.sprite.tint = 0x7dd3fc
        vis.sprite.alpha = 1
      } else {
        vis.sprite.tint = map.tint
        vis.sprite.alpha = 1
      }

      // 统一脚底椭圆投影
      vis.shadow.visible = true
      vis.shadow.position.set(e.x, e.y + e.r * 0.78)
      vis.shadow.scale.set((e.r * 0.055) * eliteMul, (e.r * 0.045) * eliteMul)

      // 精英怪 / 首领 / 受击纯白高光加光层
      const isBoss = e.type === 'boss' || e.type === 'midboss' || e.type === 'pale_eclipse' || e.type === 'void_seraph'
      if (e.flash > 0) {
        vis.glow.visible = true
        vis.glow.position.set(e.x, e.y)
        vis.glow.tint = 0xffffff
        vis.glow.alpha = 0.78
        vis.glow.scale.set(e.r * 0.032)
      } else if (e.isElite || isBoss) {
        vis.glow.visible = true
        vis.glow.position.set(e.x, e.y + e.r * 0.35)
        vis.glow.tint = isBoss && e.phase2 ? 0xff1755 : e.isElite ? 0xd946ef : 0xa855f7
        vis.glow.alpha = 0.42 + Math.sin(snap.elapsed * 6 + e.id) * 0.1
        vis.glow.scale.set((isBoss ? 1.8 : 1.15) * eliteMul)
      } else {
        vis.glow.visible = false
      }

      // 狂热精英怪头顶悬浮像素王冠 + 脚底紫红像素光环
      if (e.isElite) {
        vis.crown.visible = true
        vis.crown.position.set(e.x, e.y - e.r * 1.45 - Math.sin(snap.elapsed * 6 + e.id) * 3)
        vis.crown.zIndex = Math.round(e.y) + 2
        vis.crown.scale.set(0.92)
        g.ellipse(e.x, e.y + e.r * 0.76, e.r * 1.35, e.r * 0.52).stroke({ color: 0xe879f9, width: 2.8, alpha: 0.85 })
      } else {
        vis.crown.visible = false
      }

      // 冲刺红线预警
      if (e.state === 'telegraph') {
        g.moveTo(e.x, e.y).lineTo(e.x + Math.cos(e.aimAng) * 240, e.y + Math.sin(e.aimAng) * 240)
          .stroke({ color: 0xff1755, width: 6, alpha: 0.45 })
        g.moveTo(e.x, e.y).lineTo(e.x + Math.cos(e.aimAng) * 240, e.y + Math.sin(e.aimAng) * 240)
          .stroke({ color: 0xffffff, width: 2, alpha: 0.92 })
      }

      // 骑士举盾正面格挡弧光
      if (e.shielded) {
        const sAng = e.aimAng
        this.safeArc(g, e.x, e.y, e.r + 7, sAng - 1.05, sAng + 1.05)
          .stroke({ color: 0xfbbf24, width: 5, alpha: 0.9, cap: 'round' })
        this.safeArc(g, e.x, e.y, e.r + 7, sAng - 0.9, sAng + 0.9)
          .stroke({ color: 0xffffff, width: 1.8, alpha: 0.95, cap: 'round' })
      }

      // 首领转阶段减伤护罩
      if (e.phase2DrTimer > 0) {
        g.circle(e.x, e.y, e.r + 16).stroke({ color: 0xff1755, width: 4.5, alpha: 0.9 })
        g.circle(e.x, e.y, e.r + 22).stroke({ color: 0xfbbf24, width: 2, alpha: 0.7 })
      }

      // 眩晕星环 / 破甲易伤标记 / 减速冰环
      if (e.stunTimer > 0) {
        g.circle(e.x, e.y - e.r - 12, 8).stroke({ color: 0xfde047, width: 2.2 })
      } else if (e.armBreakTimer && e.armBreakTimer > 0) {
        g.circle(e.x, e.y - e.r - 10, 7).stroke({ color: 0x2dd4bf, width: 2.2 })
      } else if (e.slowTimer > 0) {
        g.ellipse(e.x, e.y + e.r * 0.72, e.r * 1.1, e.r * 0.42).stroke({ color: 0x38bdf8, width: 2, alpha: 0.75 })
      }

      // 普通怪与精英怪血条
      if (!isBoss && (e.hp < e.maxHp || e.isElite)) {
        const bw = e.isElite ? 40 : 28
        const by = e.y - e.r * (e.isElite ? 1.38 : 1.15) - 10
        g.rect(e.x - bw * 0.5, by, bw, 4).fill({ color: 0x111111, alpha: 0.8 })
        g.rect(e.x - bw * 0.5, by, bw * Math.max(0, e.hp / e.maxHp), 4).fill({ color: e.isElite ? 0xe879f9 : 0xff4d8d })
      }
    }

    // 回收已死亡或离场怪物的精灵
    for (const [id, vis] of this.enemyVisualMap) {
      if (!aliveIds.has(id)) {
        this.releaseEnemyVisual(vis)
        this.enemyVisualMap.delete(id)
      }
    }
  }

  private syncHeroAndWeaponSprites(snap: RenderSnapshot, g: Graphics): void {
    const a = this.assets
    const p = snap.player
    if (!p || !a || !this.heroSprite || !this.heroShadow || !this.heroGlow) {
      if (this.heroSprite) this.heroSprite.visible = false
      if (this.heroShadow) this.heroShadow.visible = false
      if (this.heroGlow) this.heroGlow.visible = false
      for (const gs of this.ghostSprites) gs.visible = false
      for (const ps of this.pickStarSprites) ps.visible = false
      for (const vs of this.vinylSprites) vs.visible = false
      for (const as of this.ampSprites) as.visible = false
      for (const sp of this.offensiveProjSprites) sp.visible = false
      for (const gl of this.offensiveGlowSprites) gl.visible = false
      for (const os of this.orbitSwordSprites) os.visible = false
      for (const vc of this.voidCloneSprites) vc.visible = false
      for (const hv of this.heroVfxSprites) hv.visible = false
      for (const hg of this.heroVfxGlowSprites) hg.visible = false
      for (const dl of this.dynamicLightSprites) dl.visible = false
      this.ambientShadeGfx.clear()
      return
    }

    const ch = CHARS[p.charId]

    // 主角动画状态切换
    const key = `${p.charId}_${p.animState}`
    if (this.heroCurKey !== key) {
      this.heroCurKey = key
      const frames = getHeroAnimFrames(a, p.charId, p.animState)
      if (frames) {
        this.heroSprite.textures = frames
        this.heroSprite.loop = p.animState !== 'attack'
        this.heroSprite.animationSpeed = p.animState === 'run' ? 0.18 : p.animState === 'attack' ? 0.24 : 0.12
        this.heroSprite.gotoAndPlay(0)
      }
    }

    const baseScale = 0.245
    const breath = p.animState === 'idle' ? 1 + Math.sin(snap.elapsed * 4.2) * 0.024 : 1
    const facingLeft = p.facing < 0
    const blinkInv = p.invuln > 0 && Math.floor(snap.elapsed * 22) % 2 === 0

    this.heroSprite.visible = true
    this.heroSprite.position.set(p.x, p.y + 18)
    this.heroSprite.zIndex = Math.round(p.y) + 1
    this.heroSprite.scale.set((facingLeft ? -baseScale : baseScale), baseScale * breath)
    this.heroSprite.alpha = blinkInv ? 0.48 : 1
    this.heroSprite.tint = p.hurtTimer > 0 ? 0xffa4c0 : 0xffffff

    this.heroShadow.visible = true
    this.heroShadow.position.set(p.x, p.y + 17)
    this.heroShadow.scale.set(0.86, 0.72)

    // 主角光环（星海超频 / 狂热 / 大招就绪 / 护盾）
    const isOverclock = p.anonOverclockTimer > 0
    this.heroGlow.visible = isOverclock || snap.feverTimer > 0 || p.energy >= 100 || p.shield > 0
    this.heroGlow.position.set(p.x, p.y - 6)
    this.heroGlow.tint = isOverclock ? 0xff4d8d : snap.feverTimer > 0 ? 0xfbbf24 : p.energy >= 100 ? ch.accentNum : 0x38bdf8
    this.heroGlow.alpha = isOverclock ? 0.56 : snap.feverTimer > 0 ? 0.45 : 0.26
    this.heroGlow.scale.set(isOverclock ? 1.75 : snap.feverTimer > 0 ? 1.45 : 1.1)

    if (isOverclock) {
      const r1 = 38 + Math.sin(snap.elapsed * 18) * 4
      g.circle(p.x, p.y - 2, r1).stroke({ color: 0xff4d8d, width: 3.8, alpha: 0.92 })
      g.circle(p.x, p.y - 2, r1 + 10).stroke({ color: 0xfde047, width: 1.8, alpha: 0.65 })
    }
    if (snap.feverTimer > 0) {
      g.circle(p.x, p.y, 34 + Math.sin(snap.elapsed * 12) * 3).stroke({ color: 0xfbbf24, width: 3.5, alpha: 0.9 })
    }
    if (p.shield > 0) {
      g.circle(p.x, p.y - 4, 29).stroke({ color: 0x38bdf8, width: 2.5, alpha: 0.82 })
    }

    // 虚空 4/4 星影分身渲染
    for (let i = 0; i < this.voidCloneSprites.length; i++) {
      const vc = this.voidCloneSprites[i]
      const src = snap.voidClones[i]
      if (!src) {
        vc.visible = false
        continue
      }
      const cFrames = getHeroAnimFrames(a, src.charId, 'attack') || getHeroAnimFrames(a, src.charId, 'idle')
      vc.visible = true
      vc.texture = cFrames ? cFrames[0] : this.heroSprite.texture
      vc.position.set(src.x, src.y + 18)
      vc.zIndex = Math.round(src.y)
      vc.scale.set(src.facing < 0 ? -baseScale : baseScale, baseScale)
      vc.tint = 0x2dd4bf
      vc.alpha = 0.42 + 0.35 * Math.min(1, src.life / Math.max(0.2, src.maxLife))
      g.circle(src.x, src.y + 4, 22).stroke({ color: 0x2dd4bf, width: 1.8, alpha: 0.65 })
    }

    // 闪避主题色像素残影（使用对应角色的 dash 帧）
    const dashFrames = getHeroAnimFrames(a, p.charId, 'dash')
    const dashTex = dashFrames ? dashFrames[0] : this.heroSprite.texture
    for (let i = 0; i < this.ghostSprites.length; i++) {
      const gs = this.ghostSprites[i]
      const src = snap.ghosts[i]
      if (!src) {
        gs.visible = false
        continue
      }
      gs.visible = true
      gs.texture = dashTex
      gs.position.set(src.x, src.y + 18)
      gs.zIndex = Math.round(src.y) - 1
      gs.scale.set(src.facing < 0 ? -baseScale : baseScale, baseScale)
      gs.tint = ch.accentNum
      gs.alpha = (src.life / src.maxLife) * 0.52
    }

    // 1. 异次元结晶星屑飞刃（pick_star 去乐队化：使用 1px 描边锐利像素星刃精灵）
    const pickLv = snap.relicLevels.pick_star || 0
    const pCount = pickLv >= 8 ? 7 : pickLv >= 6 ? 6 : pickLv >= 4 ? 5 : pickLv > 0 ? 1 + pickLv : 0
    if (pCount > 0) {
      const pScale = weaponSizeScale(pickLv, snap.weaponSizeMul)
      const pRad = (56 + pickLv * 7) * Math.min(1.45, 0.88 + pScale * 0.14)
      const pSpd = 3.6 + pickLv * 0.36
      if (pickLv >= 4) {
        g.circle(p.x, p.y, pRad).stroke({ color: pickLv >= 8 ? 0xff4d8d : 0xfbbf24, width: pickLv >= 8 ? 4.5 : 2.6, alpha: 0.32 })
      }
      const tex = a.pickStarTex[pickLv >= 8 ? 1 : 0]
      for (let i = 0; i < this.pickStarSprites.length; i++) {
        const ps = this.pickStarSprites[i]
        if (i >= pCount) {
          ps.visible = false
          continue
        }
        const ang = snap.elapsed * pSpd + (Math.PI * 2 * i) / pCount
        const ox = p.x + Math.cos(ang) * pRad
        const oy = p.y + Math.sin(ang) * pRad
        ps.visible = true
        ps.texture = tex
        ps.position.set(ox, oy)
        ps.zIndex = Math.round(oy) + 4
        ps.scale.set(0.62 * pScale)
        ps.rotation = snap.elapsed * 9.5 + i
      }
    } else {
      for (const ps of this.pickStarSprites) ps.visible = false
    }

    // 2. 残影星盘（Lv.1-3 经典 → Lv.4-7 耀金 → Lv.8 霓虹电弧巨盘！）
    const vinLv = snap.relicLevels.haruhikage_score || 0
    const vCount = vinLv >= 8 ? 4 : vinLv >= 4 ? 3 : vinLv >= 2 ? 2 : vinLv > 0 ? 1 : 0
    if (vCount > 0) {
      const vScale = weaponSizeScale(vinLv, snap.weaponSizeMul)
      const vRad = 104 + vinLv * 8
      const vSpd = -(2.45 + vinLv * 0.25)
      const tierIdx = vinLv >= 8 ? 2 : vinLv >= 4 ? 1 : 0
      const trailCol = vinLv >= 8 ? 0x38bdf8 : vinLv >= 4 ? 0xfde047 : 0xf59e0b
      g.circle(p.x, p.y, vRad).stroke({ color: trailCol, width: vinLv >= 8 ? 5.5 : 2.6, alpha: 0.24 })

      for (let i = 0; i < this.vinylSprites.length; i++) {
        const vs = this.vinylSprites[i]
        if (i >= vCount) {
          vs.visible = false
          continue
        }
        const vang = snap.elapsed * vSpd + (Math.PI * 2 * i) / vCount
        const vx = p.x + Math.cos(vang) * vRad
        const vy = p.y + Math.sin(vang) * vRad
        this.safeArc(g, p.x, p.y, vRad, vang, vang + 0.45).stroke({ color: trailCol, width: 11 * vScale, alpha: 0.35 })
        vs.visible = true
        vs.texture = a.vinylTex[tierIdx]
        vs.position.set(vx, vy)
        vs.zIndex = Math.round(vy) + 3
        vs.scale.set(0.62 * vScale)
        vs.rotation = snap.elapsed * (vinLv >= 8 ? 11 : 6.5) + i
        if (vinLv >= 8) {
          const arcA = snap.elapsed * 16 + i * 1.7
          const vSz = 19 * vScale
          g.moveTo(vx + Math.cos(arcA) * vSz, vy + Math.sin(arcA) * vSz)
            .lineTo(vx + Math.cos(arcA + 0.9) * (vSz + 10), vy + Math.sin(arcA + 0.9) * (vSz + 10))
            .stroke({ color: 0x7dd3fc, width: 2.6 })
        }
      }
    } else {
      for (const vs of this.vinylSprites) vs.visible = false
    }

    // 3. 浮游星核炮（含虚空 2/4 额外浮游单位 + Lv.8）
    const ampLv = snap.relicLevels.amp_turret || 0
    const baseDrones = ampLv >= 8 ? 4 : ampLv >= 6 ? 3 : ampLv >= 3 ? 2 : ampLv > 0 ? 1 : 0
    const drones = baseDrones > 0 ? Math.min(this.ampSprites.length, baseDrones + snap.extraSummons) : 0
    const ampPulse = Math.floor(snap.elapsed * 8) % 2
    for (let i = 0; i < this.ampSprites.length; i++) {
      const as = this.ampSprites[i]
      if (i >= drones) {
        as.visible = false
        continue
      }
      const aScale = weaponSizeScale(ampLv, snap.weaponSizeMul) * 0.54
      const aOff = snap.elapsed * 2.2 + (Math.PI * 2 * i) / drones
      const ax = p.x + Math.cos(aOff) * 52
      const ay = p.y + Math.sin(aOff) * 52 - 10
      as.visible = true
      as.texture = a.ampDroneTex[ampPulse]
      as.position.set(ax, ay)
      as.zIndex = Math.round(ay) + 3
      as.scale.set(aScale)
    }

    // 4. 手绘像素进攻武备精灵渲染（强制使用 weapons_offensive_sheet.json，禁用几何占位替代本体）
    const sheet = a.weaponsOffensiveSheet
    const bloodSheet = a.weaponsBloodSheet
    const getOffensiveTex = (key: OffensiveSpriteKey, lv: number): Texture | null => {
      const activeSheet = key === 'vital_thorns' || key === 'crimson_core' ? bloodSheet : sheet
      if (!activeSheet) return null
      const frameIdx = lv >= 8 ? (Math.floor(snap.elapsed * 8) % 2 === 0 ? 2 : 3) : lv >= 4 ? 1 : 0
      return activeSheet.textures[`${key}_${frameIdx}`] || activeSheet.textures[`${key}_0`] || null
    }

    // 4a. 追踪星能球 / 投掷星剑 / 弹射棱镜 投射物精灵同步
    let projSpriteIdx = 0
    for (const pr of snap.projectiles) {
      if (!pr.fromPlayer || !pr.spriteKey) continue
      if (projSpriteIdx >= this.offensiveProjSprites.length) break
      const tex = getOffensiveTex(pr.spriteKey, pr.weaponLv || 1)
      if (!tex) continue
      const sp = this.offensiveProjSprites[projSpriteIdx]
      const gl = this.offensiveGlowSprites[projSpriteIdx]
      projSpriteIdx++

      const vScale = pr.visualScale || 1
      // 256×256 原图按 0.165 基准缩放，随 Lv.1~8 与祝福叠乘放大（上限 2.2×）
      const sprScale = 0.165 * vScale
      sp.visible = true
      sp.texture = tex
      sp.position.set(pr.x, pr.y)
      sp.zIndex = Math.round(pr.y) + 6
      sp.scale.set(sprScale)
      if (pr.spriteKey === 'thrown_blade') {
        sp.rotation = (pr.weaponLv || 1) >= 4 ? snap.elapsed * 14 : Math.atan2(pr.vy, pr.vx)
      } else if (pr.spriteKey === 'prism_ricochet') {
        sp.rotation = pr.spinAng !== undefined ? pr.spinAng : snap.elapsed * 9
      } else {
        sp.rotation = snap.elapsed * 2.8
      }

      gl.visible = true
      gl.position.set(pr.x, pr.y)
      gl.tint = pr.color
      gl.alpha = (pr.weaponLv || 1) >= 8 ? 0.34 : (pr.weaponLv || 1) >= 4 ? 0.24 : 0.16
      gl.scale.set(0.42 * vScale)
    }
    for (let i = projSpriteIdx; i < this.offensiveProjSprites.length; i++) {
      this.offensiveProjSprites[i].visible = false
      this.offensiveGlowSprites[i].visible = false
    }

    // 4b. 浮游星刃 (orbit_swords) 手绘精灵同步
    for (let i = 0; i < this.orbitSwordSprites.length; i++) {
      const os = this.orbitSwordSprites[i]
      const src = snap.orbitSwords[i]
      if (!src) {
        os.visible = false
        continue
      }
      const tex = getOffensiveTex('orbit_swords', src.lv)
      if (!tex) {
        os.visible = false
        continue
      }
      os.visible = true
      os.texture = tex
      os.position.set(src.x, src.y)
      os.zIndex = Math.round(src.y) + 6
      os.scale.set(0.185 * src.scale)
      os.rotation = src.ang
    }

    // 5. 全 10 位角色主武器手绘像素攻击特效精灵同步（hero_attack_vfx_sheet.json）
    this.syncHeroAttackVfxSprites(snap)

    // 6. WebGL 轻量动态光照遮罩与径向光源同步（柔和照亮地面，绝不遮暗敌方红弹）
    this.syncDynamicLighting(snap)
  }

  /** 写实章节地标：实体精灵 + 斜向长投影 + 贴地接触暗影 + 低亮章节柔光，全部池化复用。 */
  private syncLandmarkSprites(snap: RenderSnapshot): void {
    const tex = this.stageRealism.getLandmarkTexture(snap.sceneId)
    const scale = this.stageRealism.getLandmarkScale(snap.sceneId)
    const accent = getStageMeta(snap.sceneId).accentNum
    for (let i = 0; i < 4; i++) {
      const lm = this.landmarkSprites[i]
      const cast = this.landmarkCastShadows[i]
      const contact = this.landmarkContactShadows[i]
      const glow = this.landmarkGlowSprites[i]
      const p = snap.pillars[i]
      if (!lm || !cast || !contact || !glow || !p || !tex) {
        if (lm) lm.visible = false
        if (cast) cast.visible = false
        if (contact) contact.visible = false
        if (glow) glow.visible = false
        continue
      }
      const k = p.w / 56
      const baseX = p.x + p.w * 0.5
      const baseY = p.y + p.h * 0.88
      lm.texture = tex
      lm.visible = true
      lm.position.set(baseX, baseY)
      lm.scale.set(scale)
      lm.zIndex = Math.round(baseY)
      lm.alpha = 1

      // 斜向长投影朝右下延伸，模拟统一斜上方光照；接触暗影压住底座下沿
      cast.visible = true
      cast.position.set(baseX + 18 * k, baseY + 10 * k)
      cast.scale.set(2.45 * k, 1.28 * k)
      cast.alpha = 0.9
      contact.visible = true
      contact.position.set(baseX + 1.5, baseY + 2)
      contact.scale.set(1.42 * k, 0.82 * k)
      contact.alpha = 1

      glow.visible = true
      glow.position.set(baseX, baseY - 12 * k)
      glow.tint = accent
      glow.scale.set(2.45 * k)
      glow.alpha = 0.13 + 0.025 * Math.sin(snap.elapsed * 1.45 + i * 1.6)
    }
  }

  private syncDynamicLighting(snap: RenderSnapshot): void {
    const shade = this.ambientShadeGfx
    shade.clear()
    if (!snap.player) {
      for (const dl of this.dynamicLightSprites) dl.visible = false
      return
    }
    // 轻薄暗色氛围光罩（alpha 仅 0.15，狂热期降至 0.08，确保红弹与预警圈清晰锐利）
    const darkness = snap.feverTimer > 0 ? 0.08 : 0.15
    shade.rect(WORLD.PLAY_MIN_X - 180, WORLD.PLAY_MIN_Y - 180, WORLD.PLAY_W + 360, WORLD.PLAY_H + 360)
      .fill({ color: 0x050610, alpha: darkness })

    let lIdx = 0
    const addLight = (x: number, y: number, color: number, scale: number, alpha: number): void => {
      if (lIdx >= this.dynamicLightSprites.length) return
      const dl = this.dynamicLightSprites[lIdx++]
      dl.visible = true
      dl.position.set(x, y)
      dl.tint = color
      dl.scale.set(scale)
      dl.alpha = alpha
    }

    const p = snap.player
    const ch = CHARS[p.charId]
    // 主角主体照明 + 爱音挥砍大剑强光
    addLight(p.x, p.y, ch.accentNum, snap.feverTimer > 0 ? 4.4 : 3.2, snap.feverTimer > 0 ? 0.34 : 0.24)
    if (p.charId === 'anon' && p.weaponTimer > 0) {
      addLight(p.x + Math.cos(p.aim) * 58, p.y + Math.sin(p.aim) * 58, 0xff4d8d, 3.1, 0.36)
    }
    // 祥子月光音柱
    for (const sp of snap.soundPillars) {
      addLight(sp.x, sp.y, 0x38bdf8, 3.0, 0.34 * (sp.life / Math.max(0.05, sp.maxLife)))
    }
    // 章节星光增幅圈 / 场地机制区
    for (const z of snap.gimmickZones) {
      addLight(z.x, z.y, z.color, (z.r / 44) * 1.4, 0.24)
    }
    // 追踪星能球光源
    let orbLights = 0
    for (const pr of snap.projectiles) {
      if (pr.fromPlayer && pr.spriteKey === 'astral_orb' && orbLights < 6) {
        orbLights++
        addLight(pr.x, pr.y, 0x38bdf8, 1.9, 0.28)
      }
    }
    // 精英怪与首领紫红/星金光源
    let eliteLights = 0
    for (const e of snap.enemies) {
      const isBoss = e.type === 'boss' || e.type === 'midboss' || e.type === 'pale_eclipse' || e.type === 'void_seraph'
      if ((e.isElite || isBoss) && eliteLights < 10) {
        eliteLights++
        addLight(e.x, e.y, isBoss ? 0xf59e0b : 0xe879f9, isBoss ? 3.8 : 2.2, isBoss ? 0.32 : 0.22)
      }
    }
    for (let i = lIdx; i < this.dynamicLightSprites.length; i++) {
      this.dynamicLightSprites[i].visible = false
    }
  }

  private syncHeroAttackVfxSprites(snap: RenderSnapshot): void {
    const sheet = this.assets?.heroAttackVfxSheet
    let vIdx = 0
    let gIdx = 0
    const emit = (
      key: string,
      x: number,
      y: number,
      scaleX: number,
      scaleY: number,
      rot: number,
      alpha: number,
      zOrder: number,
      glowColor?: number,
      glowScale = 0.55
    ): void => {
      if (!sheet || vIdx >= this.heroVfxSprites.length) return
      const tex = sheet.textures[key]
      if (!tex) return
      const sp = this.heroVfxSprites[vIdx++]
      sp.visible = true
      sp.texture = tex
      sp.position.set(x, y)
      sp.scale.set(scaleX, scaleY)
      sp.rotation = rot
      sp.alpha = alpha
      sp.zIndex = zOrder
      if (glowColor !== undefined && gIdx < this.heroVfxGlowSprites.length) {
        const gl = this.heroVfxGlowSprites[gIdx++]
        gl.visible = true
        gl.position.set(x, y)
        gl.tint = glowColor
        gl.alpha = Math.min(0.42, alpha * 0.42)
        gl.scale.set(glowScale)
      }
    }

    const p = snap.player
    // 5a. 千早爱音挥砍巨型星光大剑（anon_vfx_0 跟手旋转摆动）+ 宽幅重斩弧光（anon_vfx_1）
    if (p && p.charId === 'anon' && p.weaponTimer > 0 && p.weaponDur > 0) {
      const prog = 1 - p.weaponTimer / p.weaponDur
      const swingAng = p.weaponFrom + (p.weaponTo - p.weaponFrom) * Math.min(1, prog * 1.15)
      const sc = 0.44 * snap.reachMul
      const dist = 54 * snap.reachMul
      const sx = p.x + Math.cos(swingAng) * dist
      const sy = p.y + Math.sin(swingAng) * dist
      // anon_vfx_0 原图大剑剑尖指向右上(-45°)，+Math.PI*0.25 将剑尖对齐 swingAng
      emit('anon_vfx_0', sx, sy, sc, sc, swingAng + Math.PI * 0.25, Math.min(1, (1 - prog) * 1.6), Math.round(p.y) + 12, 0xff4d8d, 0.72 * snap.reachMul)
    }

    // 5b. 近战挥砍手绘刀光精灵（爱音 anon_vfx_1 / 立希 taki_vfx_0..1 / 乐奈 raana_vfx_0..2）
    for (const s of snap.slashes) {
      if (s.x === 0 && s.y === 0) continue
      const sa = Math.max(0, Math.min(1, s.life / Math.max(0.01, s.maxLife)))
      const hid = s.heroId || p?.charId || 'anon'
      if (hid === 'anon') {
        const sc = (s.combo === 2 ? 0.64 : 0.54) * (s.reach / 138)
        const flipY = s.combo === 1 ? -1 : 1
        const ox = s.x + Math.cos(s.ang) * (s.reach * 0.46)
        const oy = s.y + Math.sin(s.ang) * (s.reach * 0.46)
        emit('anon_vfx_1', ox, oy, sc, sc * flipY, s.ang, sa, Math.round(s.y) + 11, 0xff4d8d, 0.65)
      } else if (hid === 'taki') {
        const key = s.combo === 1 ? 'taki_vfx_1' : 'taki_vfx_0'
        const sc = (s.combo === 2 ? 0.58 : 0.48) * (s.reach / 134)
        const ox = s.x + Math.cos(s.ang) * (s.reach * 0.48)
        const oy = s.y + Math.sin(s.ang) * (s.reach * 0.48)
        emit(key, ox, oy, sc, sc, s.ang, sa, Math.round(s.y) + 11, 0xa855f7, 0.6)
      } else if (hid === 'raana') {
        const key = s.combo === 2 ? 'raana_vfx_2' : s.combo === 1 ? 'raana_vfx_1' : 'raana_vfx_0'
        const sc = (s.combo === 2 ? 0.56 : 0.46) * (s.reach / 128)
        const ox = s.x + Math.cos(s.ang) * (s.reach * 0.48)
        const oy = s.y + Math.sin(s.ang) * (s.reach * 0.48)
        emit(key, ox, oy, sc, sc, s.ang, sa, Math.round(s.y) + 11, 0x4ade80, 0.58)
      }
    }

    // 5c. 玩家主武器手绘弹道精灵（全 10 角色投射物）
    for (const pr of snap.projectiles) {
      if (!pr.fromPlayer || !pr.heroVfxKey) continue
      const ang = Math.atan2(pr.vy, pr.vx)
      const baseSc = pr.heroVfxScale || 0.24
      const rot = pr.heroVfxKey === 'tomori_vfx_0' || pr.heroVfxKey === 'nyamu_vfx_1' ? snap.elapsed * 7 : ang
      emit(pr.heroVfxKey, pr.x, pr.y, baseSc, baseSc, rot, 0.96, Math.round(pr.y) + 8, pr.color, baseSc * 2.1)
    }

    // 5d. 丰川祥子地面月光法阵（sakiko_vfx_0）与垂直月光音柱（sakiko_vfx_1 / 2 + 冰晶爆散 sakiko_vfx_3）
    for (const pz of snap.pianoZones) {
      const sc = (pz.r * 2.2) / 256
      const pulse = 0.65 + 0.35 * (1 - pz.timer / Math.max(0.05, pz.maxTimer))
      emit('sakiko_vfx_0', pz.x, pz.y, sc, sc * 0.72, 0, pulse, Math.round(pz.y) - 4, 0x38bdf8, sc * 1.4)
    }
    for (const sp of snap.soundPillars) {
      const prog = 1 - sp.life / Math.max(0.05, sp.maxLife)
      const key = prog < 0.45 ? 'sakiko_vfx_1' : 'sakiko_vfx_2'
      const sc = (sp.r * 2.55) / 256
      const alpha = Math.min(1, (1 - prog) * 1.65)
      emit(key, sp.x, sp.y - sp.r * 0.55, sc, sc * 1.45, 0, alpha, Math.round(sp.y) + 12, 0x60a5fa, sc * 1.8)
      if (prog > 0.25) {
        emit('sakiko_vfx_3', sp.x, sp.y, sc * (0.7 + prog * 0.45), sc * (0.7 + prog * 0.45), prog * 1.2, alpha * 0.85, Math.round(sp.y) + 13)
      }
    }

    // 5e. 若叶睦暴击「断弦」十字绿光闪（mutsumi_vfx_3）
    for (const cs of snap.critScars) {
      const ca = Math.max(0, Math.min(1, cs.life / Math.max(0.01, cs.maxLife)))
      const sc = ((cs.r * 2.2) / 256) * (0.85 + (1 - ca) * 0.35)
      emit('mutsumi_vfx_3', cs.x, cs.y, sc, sc, cs.ang, ca, Math.round(cs.y) + 12, 0x22c55e, sc * 1.5)
    }

    // 5f. 命中/爆裂/破甲/星环手绘特效（vfxKey）
    for (const b of snap.blasts) {
      if (!b.vfxKey) continue
      const ba = Math.max(0, Math.min(1, b.life / Math.max(0.01, b.maxLife)))
      const sc = ((b.r * 2.15) / 256) * (0.72 + (1 - ba) * 0.42)
      emit(b.vfxKey, b.x, b.y, sc, sc, 0, ba, Math.round(b.y) + 10, b.color, sc * 1.4)
    }

    for (let i = vIdx; i < this.heroVfxSprites.length; i++) this.heroVfxSprites[i].visible = false
    for (let i = gIdx; i < this.heroVfxGlowSprites.length; i++) this.heroVfxGlowSprites[i].visible = false
  }

  private drawGreatsword(g: Graphics, x: number, y: number, ang: number, scale: number, alpha: number): void {
    const cos = Math.cos(ang), sin = Math.sin(ang)
    const tx = (lx: number, ly: number) => x + (lx * cos - ly * sin) * scale
    const ty = (lx: number, ly: number) => y + (lx * sin + ly * cos) * scale
    g.poly([tx(8, -11), tx(55, -13), tx(76, 0), tx(55, 13), tx(8, 11)]).fill({ color: 0xff4d8d, alpha: 0.45 * alpha })
    g.poly([tx(10, -7.5), tx(54, -9.5), tx(72, 0), tx(54, 9.5), tx(10, 7.5)]).fill({ color: 0xff4d8d, alpha: 0.92 * alpha })
    g.poly([tx(14, -3.5), tx(52, -4.5), tx(66, 0), tx(52, 4.5), tx(14, 3.5)]).fill({ color: 0xffffff, alpha })
    g.moveTo(tx(8, -15), ty(8, -15)).lineTo(tx(8, 15), ty(8, 15)).stroke({ color: 0xfbbf24, width: 6 * scale, alpha })
  }

  private drawAdditiveVfx(snap: RenderSnapshot): void {
    const g = this.additiveGfx
    g.clear()

    // 爱音大招 2.5 倍巨剑旋风实体特效（普通状态已由高质量像素精灵直接展现吉他大剑）
    if (snap.player && snap.player.charId === 'anon' && snap.player.ultSpinTimer > 0) {
      const p = snap.player
      for (const tr of p.weaponTrail) {
        this.drawGreatsword(g, tr.x, tr.y, tr.ang, tr.scale, (tr.life / tr.maxLife) * 0.45)
      }
      this.drawGreatsword(g, p.x, p.y, p.aim, 2.5, 1)
    }

    // 浮游星刃翡翠流光拖尾（带 (0,0) 与 >200px 断开防御）
    for (const os of snap.orbitSwords) {
      if (os.trail.length > 1) {
        for (let t = 1; t < os.trail.length; t++) {
          const p0 = os.trail[t - 1]
          const p1 = os.trail[t]
          if ((p0.x === 0 && p0.y === 0) || (p1.x === 0 && p1.y === 0)) continue
          if (Math.hypot(p1.x - p0.x, p1.y - p0.y) > 200) continue
          const f = t / os.trail.length
          g.moveTo(p0.x, p0.y).lineTo(p1.x, p1.y)
            .stroke({ color: os.lv >= 8 ? 0x4ade80 : 0x2dd4bf, width: (os.piercing ? 9 : 4.5) * f * os.scale, alpha: f * (os.piercing ? 0.72 : 0.42), cap: 'round' })
        }
      }
    }

    // 玩家弹道（手绘武备仅绘拖尾，本体严格交由 Sprite 渲染；其余普攻/大招弹道绘发光体）
    for (const pr of snap.projectiles) {
      if (!pr.fromPlayer) continue
      const ang = Math.atan2(pr.vy, pr.vx)
      const cos = Math.cos(ang), sin = Math.sin(ang)
      if (pr.trail.length > 1) {
        for (let t = 1; t < pr.trail.length; t++) {
          const p0 = pr.trail[t - 1]
          const p1 = pr.trail[t]
          if ((p0.x === 0 && p0.y === 0) || (p1.x === 0 && p1.y === 0)) continue
          if (Math.hypot(p1.x - p0.x, p1.y - p0.y) > 200) continue
          const f = t / pr.trail.length
          g.moveTo(p0.x, p0.y).lineTo(p1.x, p1.y)
            .stroke({ color: pr.color, width: Math.min(22, pr.r * f * 1.15), alpha: f * 0.62, cap: 'round' })
        }
      }
      // 手绘像素武备 & 10 角色主武器手绘特效本体严格由 Sprite 渲染，禁止几何图形覆盖本体
      if (pr.spriteKey || (pr.heroVfxKey && this.assets?.heroAttackVfxSheet)) continue
      if (pr.kind === 'crescent') {
        const cx = pr.x - cos * pr.r * 0.4
        const cy = pr.y - sin * pr.r * 0.4
        this.safeArc(g, cx, cy, pr.r, ang - 1.0, ang + 1.0)
          .stroke({ color: 0xff4d8d, width: 15, alpha: 0.72, cap: 'round' })
        const cx2 = pr.x - cos * pr.r * 0.38
        const cy2 = pr.y - sin * pr.r * 0.38
        this.safeArc(g, cx2, cy2, pr.r, ang - 0.85, ang + 0.85)
          .stroke({ color: 0xffffff, width: 4.5, alpha: 1, cap: 'round' })
      } else if (pr.kind === 'emeraldBeam') {
        g.poly([
          pr.x + cos * 44, pr.y + sin * 44,
          pr.x - cos * 38 - sin * 20, pr.y - sin * 38 + cos * 20,
          pr.x - cos * 38 + sin * 20, pr.y - sin * 38 - cos * 20
        ]).fill({ color: 0x22c55e, alpha: 0.85 })
        g.poly([
          pr.x + cos * 36, pr.y + sin * 36,
          pr.x - cos * 28 - sin * 8, pr.y - sin * 28 + cos * 8,
          pr.x - cos * 28 + sin * 8, pr.y - sin * 28 - cos * 8
        ]).fill({ color: 0xffffff })
      } else if (pr.kind === 'arrow') {
        g.poly([
          pr.x + cos * 22, pr.y + sin * 22,
          pr.x - cos * 10 - sin * 7.5, pr.y - sin * 10 + cos * 7.5,
          pr.x - cos * 10 + sin * 7.5, pr.y - sin * 10 - cos * 7.5
        ]).fill({ color: 0x22c55e, alpha: 0.92 })
        g.moveTo(pr.x - cos * 6, pr.y - sin * 6).lineTo(pr.x + cos * 18, pr.y + sin * 18)
          .stroke({ color: 0xffffff, width: 2.8 })
      } else {
        g.circle(pr.x, pr.y, pr.r + 4.5).fill({ color: pr.color, alpha: 0.35 })
        g.circle(pr.x, pr.y, pr.r).fill({ color: pr.color, alpha: 0.92 })
        g.circle(pr.x, pr.y, pr.r * 0.48).fill({ color: 0xffffff })
      }
    }

    // 挥砍刀光：已加载 hero_attack_vfx_sheet.json 时由手绘大剑/双斩/爪波精灵接管，避免单调几何线弧覆盖
    const hasHeroVfx = Boolean(this.assets?.heroAttackVfxSheet)
    if (!hasHeroVfx) {
      for (const s of snap.slashes) {
        if (s.x === 0 && s.y === 0) continue
        const sa = s.life / s.maxLife
        const rad = s.reach * (1.06 - sa * 0.12)
        this.safeArc(g, s.x, s.y, rad, s.ang - s.arcHalf, s.ang + s.arcHalf)
          .stroke({ color: s.color, width: (s.combo === 2 ? 36 : 26) * sa, alpha: sa * 0.55, cap: 'round' })
        this.safeArc(g, s.x, s.y, rad, s.ang - s.arcHalf, s.ang + s.arcHalf)
          .stroke({ color: 0xffa6ca, width: (s.combo === 2 ? 15 : 10) * sa, alpha: sa * 0.9, cap: 'round' })
        this.safeArc(g, s.x, s.y, rad + 2, s.ang - s.arcHalf * 0.9, s.ang + s.arcHalf * 0.9)
          .stroke({ color: 0xffffff, width: 4.5 * sa, alpha: sa, cap: 'round' })
      }
    }

    // 祥子垂直月光音柱（限制最大视觉宽度与透明度 <=0.62，杜绝高体积糊屏）
    for (const sp of snap.soundPillars) {
      const spa = sp.life / sp.maxLife
      const w = Math.min(54, sp.r * (hasHeroVfx ? 0.32 : 0.52)) * (0.65 + spa * 0.55)
      g.rect(sp.x - w, sp.y - 520, w * 2, 520).fill({ color: 0x38bdf8, alpha: spa * (hasHeroVfx ? 0.20 : 0.34) })
      if (!hasHeroVfx) {
        g.rect(sp.x - w * 0.52, sp.y - 520, w * 1.04, 520).fill({ color: 0xbae6fd, alpha: spa * 0.48 })
        g.rect(sp.x - w * 0.22, sp.y - 520, w * 0.44, 520).fill({ color: 0xffffff, alpha: spa * 0.62 })
      }
    }

    // 异界星契轨道光柱（柔和渐隐分层光柱，限制最大宽度与 alpha <=0.62，彻底消除“纯黄巨型矩形墙”）
    for (const bm of snap.laserBeams) {
      if (!bm.fired) {
        const cr = 1 - bm.charge / bm.maxCharge
        const col = bm.evolved ? 0xfbbf24 : 0xf472b6
        const r = bm.r * (1.12 - cr * 0.28)
        g.circle(bm.x, bm.y, r).stroke({ color: col, width: 2.4, alpha: 0.65 })
        g.poly([bm.x, bm.y - r * 0.68, bm.x + r * 0.68, bm.y, bm.x, bm.y + r * 0.68, bm.x - r * 0.68, bm.y])
          .stroke({ color: 0xfef08a, width: 1.6, alpha: 0.55 })
      } else {
        const ba = bm.life / bm.maxLife
        const bw = Math.min(62, bm.r * (bm.evolved ? 0.42 : 0.34)) * (0.45 + ba * 0.55)
        const outerCol = bm.evolved ? 0xf59e0b : 0xf472b6
        const midCol = bm.evolved ? 0xfef08a : 0xf9a8d4
        g.rect(bm.x - bw * 1.35, bm.y - 520, bw * 2.7, 520).fill({ color: outerCol, alpha: ba * 0.20 })
        g.rect(bm.x - bw * 0.82, bm.y - 520, bw * 1.64, 520).fill({ color: midCol, alpha: ba * 0.36 })
        g.rect(bm.x - bw * 0.30, bm.y - 520, bw * 0.60, 520).fill({ color: 0xffffff, alpha: ba * 0.60 })
        g.circle(bm.x, bm.y, bm.r * (1.06 - ba * 0.16)).stroke({ color: outerCol, width: 3.2 * ba, alpha: ba * 0.62 })
      }
    }

    // 暴击「断弦」十字痕（有手绘精灵时由 mutsumi_vfx_3 呈现）
    if (!hasHeroVfx) {
      for (const cs of snap.critScars) {
        const ca = cs.life / cs.maxLife
        const cos = Math.cos(cs.ang), sin = Math.sin(cs.ang)
        const dx1 = cs.r * cos - cs.r * 0.85 * sin, dy1 = cs.r * sin + cs.r * 0.85 * cos
        const dx2 = cs.r * cos + cs.r * 0.85 * sin, dy2 = cs.r * sin - cs.r * 0.85 * cos
        g.moveTo(cs.x - dx1, cs.y - dy1).lineTo(cs.x + dx1, cs.y + dy1)
          .moveTo(cs.x - dx2, cs.y - dy2).lineTo(cs.x + dx2, cs.y + dy2)
          .stroke({ color: 0x22c55e, width: 8 * ca, alpha: ca * 0.85, cap: 'round' })
        g.moveTo(cs.x - dx1, cs.y - dy1).lineTo(cs.x + dx1, cs.y + dy1)
          .moveTo(cs.x - dx2, cs.y - dy2).lineTo(cs.x + dx2, cs.y + dy2)
          .stroke({ color: 0xffffff, width: 2.8 * ca, alpha: ca, cap: 'round' })
      }
    }

    // 过关星光冲击波 & 爆炸环
    if (snap.clearWave) {
      const wa = snap.clearWave.life / snap.clearWave.maxLife
      g.circle(snap.clearWave.x, snap.clearWave.y, snap.clearWave.r).stroke({ color: 0xf59e0b, width: 22 * wa, alpha: wa * 0.8 })
      g.circle(snap.clearWave.x, snap.clearWave.y, snap.clearWave.r).stroke({ color: 0xffffff, width: 6 * wa, alpha: wa })
    }
    for (const b of snap.blasts) {
      const ba = b.life / b.maxLife
      const curR = b.r * (1.06 - ba * 0.32)
      g.circle(b.x, b.y, curR).fill({ color: b.color, alpha: ba * 0.16 }).stroke({ color: b.color, width: 5.5 * ba, alpha: ba * 0.88 })
      g.circle(b.x, b.y, curR * 0.88).stroke({ color: 0xffffff, width: 2 * ba, alpha: ba * 0.75 })
    }

    // 过载电弧闪电链：锯齿折线 + 分支电弧（带 (0,0) 与超距保护）
    for (const bm of snap.bolts) {
      if (bm.pts.length < 2) continue
      const ba = bm.life / bm.maxLife
      for (let i = 1; i < bm.pts.length; i++) {
        const p0 = bm.pts[i - 1]
        const p1 = bm.pts[i]
        if ((p0.x === 0 && p0.y === 0) || (p1.x === 0 && p1.y === 0)) continue
        const segLen = Math.hypot(p1.x - p0.x, p1.y - p0.y)
        if (segLen > 420 || segLen < 1) continue
        const mx = (p0.x + p1.x) * 0.5 + (Math.sin(snap.elapsed * 60 + i * 7) * 16)
        const my = (p0.y + p1.y) * 0.5 + (Math.cos(snap.elapsed * 55 + i * 5) * 16)
        g.moveTo(p0.x, p0.y).lineTo(mx, my).lineTo(p1.x, p1.y)
          .stroke({ color: bm.color, width: bm.width * 2.8 * ba, alpha: ba * 0.62, cap: 'round', join: 'miter' })
        g.moveTo(p0.x, p0.y).lineTo(mx, my).lineTo(p1.x, p1.y)
          .stroke({ color: 0xffffff, width: bm.width * 0.9 * ba, alpha: ba, cap: 'round', join: 'miter' })
        // 细小侧分支电火花
        g.moveTo(mx, my).lineTo(mx + (p1.y - p0.y) * 0.14, my - (p1.x - p0.x) * 0.14)
          .stroke({ color: bm.color, width: 1.8 * ba, alpha: ba * 0.75 })
      }
    }

    // 像素碎块（带重力微弹跳方块）与火花
    for (const spk of snap.sparks) {
      const a = spk.life / spk.maxLife
      g.moveTo(spk.x, spk.y).lineTo(spk.x - spk.vx * 0.04, spk.y - spk.vy * 0.04)
        .stroke({ color: spk.color, width: 2.6 * a, alpha: a, cap: 'round' })
    }
    for (const pt of snap.particles) {
      const a = Math.max(0, pt.life / pt.maxLife)
      const sz = pt.r * 1.9
      g.rect(pt.x - sz * 0.5, pt.y - pt.z - sz * 0.5, sz, sz).fill({ color: pt.color, alpha: a })
    }
  }

  private syncFloatTexts(items: RenderableFloatText[]): void {
    const n = Math.min(items.length, this.textPool.length)
    for (let i = 0; i < n; i++) {
      const src = items[i]
      const t = this.textPool[i]
      t.visible = true
      t.text = src.text
      t.x = src.x
      t.y = src.y
      t.alpha = Math.max(0, src.life / src.maxLife)
      t.scale.set(src.scale)
      t.style.fill = src.color
    }
    for (let i = n; i < this.textPool.length; i++) {
      this.textPool[i].visible = false
    }
  }

  private drawScreenOverlays(snap: RenderSnapshot): void {
    const g = this.screenOverlayGfx
    g.clear()
    const vw = this.viewW
    const vh = this.viewH

    // 8 秒星能狂热爆发（FEVER）：屏幕四边柔和角色主题色星辉流光边框
    if (snap.showHudCanvas && snap.feverTimer > 0 && snap.player) {
      const accent = CHARS[snap.player.charId].accentNum
      const pulse = 0.58 + Math.sin(snap.elapsed * 9) * 0.24
      const fade = Math.min(1, snap.feverTimer / 1.2)
      const aOuter = 0.30 * pulse * fade
      const aInner = 0.78 * pulse * fade
      const edgeW = 14
      g.rect(0, 0, vw, edgeW).fill({ color: accent, alpha: aOuter })
      g.rect(0, vh - edgeW, vw, edgeW).fill({ color: accent, alpha: aOuter })
      g.rect(0, 0, edgeW, vh).fill({ color: accent, alpha: aOuter })
      g.rect(vw - edgeW, 0, edgeW, vh).fill({ color: accent, alpha: aOuter })
      g.rect(2, 2, vw - 4, vh - 4).stroke({ color: accent, width: 3.5, alpha: aInner })
      g.rect(6, 6, vw - 12, vh - 12).stroke({ color: 0xfde047, width: 1.5, alpha: aInner * 0.65 })
    }

    if (snap.hurtVignette > 0) {
      const a = (snap.hurtVignette / 0.38) * 0.45
      g.rect(0, 0, vw, 18).fill({ color: 0xff1755, alpha: a })
      g.rect(0, vh - 18, vw, 18).fill({ color: 0xff1755, alpha: a })
      g.rect(0, 0, 18, vh).fill({ color: 0xff1755, alpha: a })
      g.rect(vw - 18, 0, 18, vh).fill({ color: 0xff1755, alpha: a })
    }

    // 50 / 100 连杀应援荧光棒
    if (snap.showHudCanvas && snap.comboStreak >= 50) {
      const high = snap.comboStreak >= 100
      const sticks = high ? 16 : 9
      const colors = [0xff4d8d, 0xf59e0b, 0x38bdf8, 0x22c55e]
      for (let i = 0; i < sticks; i++) {
        const bx = vw * 0.14 + (vw * 0.72 * i) / (sticks - 1)
        const by = vh - 4
        const sway = Math.sin(snap.elapsed * (high ? 9 : 6) + i * 0.9) * 0.42
        const len = high ? 34 : 24
        const tx = bx + Math.sin(sway) * len
        const ty = by - Math.cos(sway) * len
        const col = colors[i % colors.length]
        g.moveTo(bx, by).lineTo(tx, ty).stroke({ color: col, width: high ? 7 : 5, alpha: 0.45, cap: 'round' })
        g.moveTo(bx, by).lineTo(tx, ty).stroke({ color: 0xffffff, width: 2.2, alpha: 0.85, cap: 'round' })
      }
    }

    if (!snap.showHudCanvas || !snap.player) return

    const drawPointer = (wx: number, wy: number, col: number) => {
      const sx = (wx - snap.camX) * snap.camScale
      const sy = (wy - snap.camY) * snap.camScale
      if (sx >= 28 && sx <= vw - 28 && sy >= 28 && sy <= vh - 28) return
      const ang = Math.atan2(wy - snap.player!.y, wx - snap.player!.x)
      const ix = Math.max(44, Math.min(vw - 44, vw * 0.5 + Math.cos(ang) * vw * 0.42))
      const iy = Math.max(58, Math.min(vh - 68, vh * 0.5 + Math.sin(ang) * vh * 0.38))
      const cos = Math.cos(ang), sin = Math.sin(ang)
      g.poly([
        ix + cos * 14, iy + sin * 14,
        ix - cos * 7 - sin * 8, iy - sin * 7 + cos * 8,
        ix - cos * 7 + sin * 8, iy - sin * 7 - cos * 8
      ]).fill({ color: col }).stroke({ color: 0x111111, width: 2 })
    }
    if (snap.shopEntity) drawPointer(snap.shopEntity.x, snap.shopEntity.y, 0xfbbf24)
    for (const e of snap.enemies) {
      if (e.type === 'boss' || e.type === 'midboss' || e.type === 'pale_eclipse' || e.type === 'void_seraph') drawPointer(e.x, e.y, 0xff1755)
    }

    // 轻量半透明细线小地图（1px 半透明细边，降低抢眼感）
    const mw = vh < 500 ? 92 : 118
    const mh = vh < 500 ? 56 : 74
    const mx = 10
    const my = vh - mh - 10
    g.rect(mx, my, mw, mh).fill({ color: 0x0c0d14, alpha: 0.68 }).stroke({ color: 0xffffff, width: 1, alpha: 0.22 })
    const sx = mw / WORLD.WORLD_W
    const sy = mh / WORLD.WORLD_H
    g.rect(mx + WORLD.PLAY_MIN_X * sx, my + WORLD.PLAY_MIN_Y * sy, WORLD.PLAY_W * sx, WORLD.PLAY_H * sy)
      .stroke({ color: 0xffffff, width: 1, alpha: 0.16 })
    for (const e of snap.enemies) {
      const isBoss = e.type === 'boss' || e.type === 'midboss' || e.type === 'pale_eclipse' || e.type === 'void_seraph'
      g.circle(mx + e.x * sx, my + e.y * sy, isBoss ? 3.2 : e.isElite ? 2.4 : 1.4).fill({
        color: isBoss ? 0xfde047 : e.isElite ? 0xe879f9 : 0xff2a6d
      })
    }
    if (snap.shopEntity) {
      g.circle(mx + snap.shopEntity.x * sx, my + snap.shopEntity.y * sy, 3.6).fill({ color: 0xfbbf24 })
    }
    const ch = CHARS[snap.player.charId]
    g.circle(mx + snap.player.x * sx, my + snap.player.y * sy, 3.2).fill({ color: ch.accentNum })
    g.circle(mx + snap.player.x * sx, my + snap.player.y * sy, 1.4).fill({ color: 0xffffff })
  }
}
