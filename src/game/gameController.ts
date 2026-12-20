import { WORLD, LIMITS, STORAGE_KEYS } from '../data/config'
import { CHARS, type CharId } from '../data/characters'
import { getHeroMeta } from '../data/heroesRegistry'
import {
  WEAPONS,
  SYNERGIES,
  DUAL_EMERGENCES,
  findWeapon,
  isWeaponAvailableForRun,
  weaponSizeScale,
  type DualEmergenceId,
  type OffensiveSpriteKey,
  type SynergyTag
} from '../data/weapons'
import {
  ALL_BOONS,
  GEAR_CARDS,
  SUPPLY_CARDS,
  PACT_CARDS,
  THEME_PACKS,
  TIER_LABEL,
  RARITY_LABEL,
  buildRunBoonPool,
  findBoon,
  type BoonRarity,
  type ThemePackId
} from '../data/items'
import {
  ENEMY_STATS,
  SCENES,
  buildChapterStageTemplate,
  getSceneById,
  isRangedEnemy,
  type EnemyType,
  type PillarRect,
  type SceneDef,
  type SceneId,
  type StageTemplate
} from '../data/stages'
import { getStageMeta, getChapterRampProgress, getRunCrystalCap, type ChapterId } from '../data/stagesRegistry'
import { createEmptyTalentBonuses, type HeroTalentBonuses } from '../data/talents'
import { progression, type GradeStamp } from '../systems/progression'
import { debugState } from '../debug/debugState'
import { SpatialHashGrid } from '../systems/spatialHash'
import { ObjectPool } from '../systems/pool'
import { AudioManager } from '../systems/audio'
import { createNativeRng, createSeededRng, generateNormalRunSeed, type SeededRng } from '../systems/seededRng'
import { dailyStageSeed, formatDailyDate, generateDailyChallenge, makeDailyRunId, type DailyChallengeConfig, type DailyRuleId } from '../systems/dailyChallenge'
import { clearDailyCheckpoint, loadDailyCheckpoint, saveDailyCheckpoint, DAILY_CHECKPOINT_VERSION, DAILY_RNG_STREAMS, type DailyCheckpoint, type DailyRngStream } from '../systems/dailyResume'
import {
  BLOOD_MAX_REDUCTION,
  PICKUP_BONUS_CAP,
  SHOP_HARDCORE_EXTRA,
  vitalPowerBonus,
  titanScaleBonus,
  heavyFrameReduction,
  vitalThornDamage,
  crimsonCoreProfile,
  thornReboundDamage,
  overhealShield,
  eternalEmberGain,
  isAtGlobalCap,
  earlyStageGoldMul,
  hardcoreMonsterMul,
  riftExecutionDamage
} from '../systems/bloodEconomy'
import {
  createEmptyGearBonuses,
  saveRunPayload,
  loadRunPayload,
  clearRunPayload,
  type EquippedRelic,
  type GearBonusState,
  type SavePayloadV2,
  type ShopItemState
} from '../systems/save'
import type {
  RenderSnapshot,
  RenderableEnemy,
  RenderableProjectile,
  RenderableSlash,
  RenderableBlast,
  RenderableBolt,
  RenderableFloatText
} from '../render/webglEngine'

export type GameMode = 'normal' | 'hard' | 'endless'
export type GameState = 'title' | 'playing' | 'draft' | 'shop' | 'milestone' | 'paused' | 'gameover'

export interface DraftOption {
  kind: 'weapon' | 'boon'
  id: string
  icon?: string
  name: string
  rarity: BoonRarity | 'rare' | 'epic' | 'legendary'
  rarityLabel: string
  catLabel: string
  desc: string
  tags?: SynergyTag[]
  nextLv?: number
  hookBadge?: string
}

export interface ActiveSynergyInfo {
  tag: SynergyTag
  name: string
  colorHex: string
  count: number
  tier: 0 | 2 | 4
  desc: string
}

export interface ActiveEmergenceInfo {
  id: DualEmergenceId
  name: string
  colorHex: string
  desc: string
}

export interface EnemyEntity extends RenderableEnemy {
  id: number
  speed: number
  contactDmg: number
  score: number
  xp: number
  gold: number
  vx: number
  vy: number
  kbX: number
  kbY: number
  shootCd: number
  stateTimer: number
  chargeVx: number
  chargeVy: number
  burnTimer: number
  burnDps: number
  hitGrace: number
  orbitCd: number
  vinylCd: number
  reverbCd: number
  armBreakTimer: number
  hasEnteredArena: boolean
  isFlanker: boolean
  enrageTimer: number
  riftExecCd: number
  /** 每日法则「无尽前哨」空降的限时首领：击杀不触发过关结算 */
  isOutpostBoss?: boolean
}

export interface ProjectileEntity extends RenderableProjectile {
  dmg: number
  source: string
  life: number
  maxLife: number
  pierce: number
  bounces: number
  hitSet: Set<number>
  splitOnEnd: boolean
  homing: boolean
  explodeOnHit: boolean
  appliesArmBreak: boolean
  isCrit: boolean
  knockback: number
  boomerang: boolean
  boomerangReturned: boolean
  boomerangOriginX: number
  boomerangOriginY: number
  astralSplash: boolean
  astralSplitLv8: boolean
  prismChainLv8: boolean
  isStarbladeProj: boolean
  extraCritChance: number
}

interface XpGemEntity {
  x: number
  y: number
  val: number
  big: boolean
  magnetized: boolean
}

interface GoldCoinEntity {
  x: number
  y: number
  val: number
  magnetized: boolean
}

interface ParticleEntity {
  x: number
  y: number
  z: number
  vz: number
  vx: number
  vy: number
  r: number
  color: number
  life: number
  maxLife: number
}

interface SparkEntity {
  x: number
  y: number
  vx: number
  vy: number
  color: number
  life: number
  maxLife: number
}

interface PickupEntity {
  type: 'magnet' | 'heart' | 'crystal'
  x: number
  y: number
  val: number
  life?: number
  maxLife?: number
}

interface SpeakerEntity {
  id: number
  x: number
  y: number
  r: number
  hp: number
  maxHp: number
  flash: number
}

interface FeverZoneEntity {
  x: number
  y: number
  vx: number
  vy: number
  r: number
  progress: number
  active: boolean
  respawnCd: number
}

export interface HudState {
  state: GameState
  stagePhase: 'combat' | 'clearing' | 'intermission'
  charId: CharId
  chapterId: ChapterId
  chapterName: string
  stageNum: number
  stageName: string
  scene: SceneDef
  mode: GameMode
  hp: number
  maxHp: number
  shield: number
  energy: number
  ultCdRemain: number
  ultMaxCd: number
  level: number
  xp: number
  xpNeed: number
  gold: number
  crystalsRun: number
  crystalsRunCap: number
  crystalsCapReached: boolean
  crystalsTotal: number
  boonCount: number
  boonSlotCap: number
  score: number
  kills: number
  comboStreak: number
  maxComboStreak: number
  feverTimer: number
  feverGauge: number
  timerSec: number
  stageDuration: number
  isBossStage: boolean
  bossName: string
  bossHp: number
  bossMaxHp: number
  dashCd: number
  dashMaxCd: number
  relics: EquippedRelic[]
  boons: Record<string, number>
  pacts: string[]
  runThemeLabels: string[]
  isPactShop: boolean
  gearBadges: Array<{ id: string; icon: string; name: string; count: number }>
  synergies: ActiveSynergyInfo[]
  emergences: ActiveEmergenceInfo[]
  draftRerolls: number
  draftBanishes: number
  playerScreenX: number
  playerScreenY: number
  inShopRange: boolean
}

export interface GameHooks {
  onStateChange: (state: GameState) => void
  onHudUpdate: (hud: HudState) => void
  onBanner: (text: string, sub?: string, tone?: 'normal' | 'boss' | 'clear' | 'fever') => void
  onOpenDraft: (options: DraftOption[], rerolls: number, banishes: number) => void
  onOpenShop: (items: (ShopItemState | null)[], refreshCost: number, gold: number, isPactShop: boolean) => void
  onOpenMilestone: (stageNum: number, score: number, kills: number, chapterName: string, newlyUnlocked: string[]) => void
  onGameOver: (report: GameOverReport) => void
  onPrewarmScene: (sceneId: SceneDef['id']) => void
  onUltCutIn?: (charId: CharId, ultName: string, quote: string) => void
  onSpeechBubble?: (text: string, colorHex: string) => void
}

export interface GameOverReport {
  charId: CharId
  charName: string
  chapterId: ChapterId
  chapterName: string
  stageNum: number
  mode: GameMode
  score: number
  bestScore: number
  isNewBest: boolean
  kills: number
  maxComboStreak: number
  gold: number
  crystalsEarned: number
  crystalsTotal: number
  runElapsed: number
  grade: 'SSS' | 'SS' | 'S' | 'A'
  serial: string
  /** 本局种子：普通局为 SC-XXXXXXXX，每日挑战为当天 DAILY-YYYYMMDD */
  runSeed: string
  isDebugRun: boolean
  highlightLine: string
  newlyUnlocked: string[]
  damageBreakdown: Array<{ id: string; name: string; dmg: number; pct: number; colorHex: string }>
  relics: EquippedRelic[]
  synergies: ActiveSynergyInfo[]
  /** 双流派涌现名称（用于每日战绩分享） */
  emergences?: string[]
  /** 每日星音挑战专属结算（普通对局为 undefined） */
  daily?: {
    date: string
    seed: string
    ruleName: string
    attemptKind: 'official' | 'practice'
    featuredSynergies: string[]
    runId?: string
    onlineTicketId?: string
    voidedByDebug?: boolean
  }
}

export function expToNextLevel(lv: number): number {
  if (lv <= 1) return 32
  if (lv === 2) return 56
  if (lv === 3) return 85
  if (lv === 4) return 125
  if (lv === 5) return 170
  // V2.2 升级体验回调：Lv.6 起放缓经验需求涨幅，保持无上限结构
  return Math.round(48 + lv * 26 + Math.pow(lv, 1.62) * 7.5)
}

export function getShopPriceMul(stageNum: number): number {
  const s = Math.max(1, stageNum)
  const base = 1 + (s - 1) * 0.22 + Math.pow(Math.max(0, s - 1), 1.45) * 0.08
  // V3：第 16 关硬核起额外叠乘陡峭指数段，无上限。
  return s >= 16 ? base * Math.pow(SHOP_HARDCORE_EXTRA, s - 15) : base
}

export class GameController {
  readonly audio = new AudioManager()
  private hooks: GameHooks

  state: GameState = 'title'
  stagePhase: 'combat' | 'clearing' | 'intermission' = 'combat'
  selectedChar: CharId = 'anon'
  mode: GameMode = 'normal'

  chapterId: ChapterId = 'stage_01_starlight_corridor'
  stageNum = 1
  stageDef: StageTemplate = buildChapterStageTemplate('stage_01_starlight_corridor', 1)
  sceneDef: SceneDef = getSceneById('stage_01_starlight_corridor')
  gimmickZones: Array<{ x: number; y: number; r: number; color: number; kind: string; life: number; maxLife: number }> = []
  private gimmickCd = 4.0
  private heatStormTimer = 0
  private inStarlightRing = false
  private inArcaneRune = false
  stageTimer = 32
  vanguardTimer = 0
  bossSpawned = false
  bossEntity: EnemyEntity | null = null
  private pendingSecondBoss: 'pale_eclipse' | null = null
  pendingStageClear = false
  clearWaveTimer = 0
  clearWave: { x: number; y: number; r: number; life: number; maxLife: number } | null = null
  shopEntity: { x: number; y: number; dropY: number; landed: boolean; bounceScaleY: number; beamLife: number; isPact?: boolean } | null = null
  isPactShop = false
  runThemePacks: ThemePackId[] = []
  pacts = new Set<string>()
  private stageCoinFlipMode: 'none' | 'dmg' | 'cursed' = 'none'
  private stageOverclockTimer = 0
  private chTempoGuardKills = 0
  private runCrystalCap = 120
  private starBoxHpPenaltyAmt = 0
  private pendingStartDrafts: Array<'weapon' | 'boon'> = []
  private currentDraftFilter: 'any' | 'weapon' | 'boon' = 'any'
  private recycleTimer = 1.5
  private sepFrameToggle = 0
  private critEchoTimer = 0
  private sepGrid = new SpatialHashGrid<EnemyEntity>(56)
  private tideGroupIdx = 0
  private tideTimer = 12
  private bulletTimeTimer = 0
  private perfectDodgeCd = 0
  private dashAfterBuffTimer = 0
  private comboLingerTimer = 0
  private anonDeflectCounterCd = 0
  private starbladeSplitCd = 0
  private pulseHitCounter = 0
  private riftChainCounter = 0
  private myriadBladesCd = 3.0

  elapsed = 0
  runElapsed = 0
  score = 0
  bestScore = 0
  gold = 0
  kills = 0
  comboStreak = 0
  maxComboStreak = 0
  stageTookDamage = false
  clutchSpeechCd = 0
  feverTimer = 0
  shake = 0
  hurtVignette = 0
  hitstop = 0
  hitstopCd = 0
  feverGauge = 0
  camKickX = 0
  camKickY = 0

  camX = 0
  camY = 0
  camScale = 1
  visW = 1280
  visH = 720
  isCoarsePointer = false

  // 玩家状态
  player = {
    charId: 'anon' as CharId,
    x: WORLD.CENTER_X,
    y: WORLD.CENTER_Y,
    r: 15,
    vx: 0,
    vy: 0,
    facing: 1,
    walkPhase: 0,
    aim: 0,
    hp: 100,
    maxHp: 100,
    shield: 0,
    energy: 0,
    ultCdRemain: 150,
    ultMaxCd: 150,
    level: 1,
    xp: 0,
    invuln: 0,
    hurtTimer: 0,
    atkCd: 0,
    comboStep: 0,
    dashCd: 0,
    dashTimer: 0,
    dashVx: 0,
    dashVy: 0,
    attackAnimTimer: 0,
    animState: 'idle' as 'idle' | 'run' | 'attack' | 'dash',
    regenTimer: 10,
    weaponTimer: 0,
    weaponDur: 0.24,
    weaponFrom: 0,
    weaponTo: 0,
    weaponTrail: [] as Array<{ x: number; y: number; ang: number; scale: number; life: number; maxLife: number }>,
    bowDraw: 0,
    bowRecoil: 0,
    bowAura: 0,
    staffLift: 0,
    pianoOrbitAng: 0,
    ultSpinTimer: 0,
    ultSpinTick: 0,
    anonOverclockTimer: 0,
    anonDeflectBuffTimer: 0,
    nextPrimaryForceCrit: false,
    mutsumiUltBowTimer: 0,
    sakikoUltTimer: 0
  }

  // 输入
  keys = new Set<string>()
  joyVec = { x: 0, y: 0 }
  pointerAim = { active: false, screenX: 0, screenY: 0 }

  // 构筑与商店
  boons: Record<string, number> = {}
  relics: EquippedRelic[] = []
  relicLevels: Record<string, number> = {}
  gearBonuses: GearBonusState = createEmptyGearBonuses()
  talentBonuses: HeroTalentBonuses = createEmptyTalentBonuses()
  runCrystalsEarned = 0
  damageStats: Record<string, number> = {}
  shopItems: (ShopItemState | null)[] = []
  shopLockedMemory: (ShopItemState | null)[] = [null, null, null, null]
  shopRefreshCount = 0
  pendingLevelUps = 0
  draftOptions: DraftOption[] = []
  draftRerolls = 3
  draftBanishes = 3
  banishedIds = new Set<string>()
  gearBoughtMap = new Map<string, { id: string; icon: string; name: string; count: number }>()

  // 实体与对象池
  private enemyIdSeq = 1
  private speakerIdSeq = 1
  private enemyGrid = new SpatialHashGrid<EnemyEntity>(WORLD.CELL_SIZE)

  private enemyPool = new ObjectPool<EnemyEntity>(
    () => ({
      id: 0,
      type: 'slime',
      x: 0,
      y: 0,
      r: 15,
      hp: 50,
      maxHp: 50,
      speed: 100,
      contactDmg: 15,
      score: 30,
      xp: 8,
      gold: 2,
      vx: 0,
      vy: 0,
      kbX: 0,
      kbY: 0,
      flash: 0,
      squash: 0,
      hitTilt: 0,
      facingLeft: false,
      isElite: false,
      shielded: false,
      slowTimer: 0,
      stunTimer: 0,
      state: 'chase',
      stateTimer: 0,
      aimAng: 0,
      fuse: 0,
      phase2: false,
      phase2DrTimer: 0,
      shootCd: 1.5,
      chargeVx: 0,
      chargeVy: 0,
      burnTimer: 0,
      burnDps: 0,
      hitGrace: 0,
      orbitCd: 0,
      vinylCd: 0,
      reverbCd: 0,
      armBreakTimer: 0,
      hasEnteredArena: false,
      isFlanker: false,
      enrageTimer: 0,
      riftExecCd: 0
    }),
    96,
    420
  )

  private projPool = new ObjectPool<ProjectileEntity>(
    () => ({
      fromPlayer: true,
      kind: 'orb',
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      r: 8,
      color: 0xffffff,
      trail: [],
      dmg: 10,
      source: 'primary',
      life: 1,
      maxLife: 1,
      pierce: 0,
      bounces: 0,
      hitSet: new Set<number>(),
      splitOnEnd: false,
      homing: false,
      explodeOnHit: false,
      appliesArmBreak: false,
      isCrit: false,
      knockback: 0,
      boomerang: false,
      boomerangReturned: false,
      boomerangOriginX: 0,
      boomerangOriginY: 0,
      astralSplash: false,
      astralSplitLv8: false,
      prismChainLv8: false,
      isStarbladeProj: false,
      extraCritChance: 0,
      spriteKey: undefined,
      weaponLv: 1,
      visualScale: 1,
      spinAng: 0
    }),
    96,
    384
  )

  private gemPool = new ObjectPool<XpGemEntity>(() => ({ x: 0, y: 0, val: 8, big: false, magnetized: false }), 64, 420)
  private coinPool = new ObjectPool<GoldCoinEntity>(() => ({ x: 0, y: 0, val: 2, magnetized: false }), 48, 240)
  private particlePool = new ObjectPool<ParticleEntity>(
    () => ({ x: 0, y: 0, z: 0, vz: 0, vx: 0, vy: 0, r: 3, color: 0xffffff, life: 0, maxLife: 0.4 }),
    80,
    200
  )
  private sparkPool = new ObjectPool<SparkEntity>(
    () => ({ x: 0, y: 0, vx: 0, vy: 0, color: 0xffffff, life: 0, maxLife: 0.25 }),
    60,
    160
  )
  private floatTextPool = new ObjectPool<RenderableFloatText>(
    () => ({ x: 0, y: 0, vx: 0, vy: -45, text: '', color: 0xffffff, scale: 1, life: 0, maxLife: 0.7 }),
    40,
    80
  )

  enemies: EnemyEntity[] = []
  projectiles: ProjectileEntity[] = []
  orbitSwords: Array<{
    x: number
    y: number
    ang: number
    state: 'orbit' | 'pierce' | 'return'
    targetId: number
    vx: number
    vy: number
    timer: number
    hitCd: number
    hitSet: Set<number>
    trail: Array<{ x: number; y: number }>
  }> = []
  voidClones: Array<{ charId: CharId; x: number; y: number; facing: number; life: number; maxLife: number; atkCd: number }> = []
  blackHoles: Array<{ x: number; y: number; r: number; life: number; maxLife: number; tick: number }> = []
  spawnRifts: Array<{ x: number; y: number; timer: number; maxTimer: number; type: EnemyType; isBoss?: boolean; isElite?: boolean }> = []
  hazards: Array<{ x: number; y: number; r: number; timer: number; maxTimer: number; dmg: number }> = []
  pianoZones: Array<{ x: number; y: number; r: number; timer: number; maxTimer: number; dmg: number; isCrit: boolean }> = []
  soundPillars: Array<{ x: number; y: number; r: number; life: number; maxLife: number }> = []
  spotlights: Array<{ x: number; y: number; r: number; life: number; tick: number; dmg: number; evolved: boolean }> = []
  laserBeams: Array<{ x: number; y: number; r: number; charge: number; maxCharge: number; fired: boolean; life: number; maxLife: number; dmg: number; evolved: boolean }> = []
  critScars: Array<{ x: number; y: number; r: number; ang: number; life: number; maxLife: number }> = []
  slashes: RenderableSlash[] = []
  blasts: RenderableBlast[] = []
  bolts: RenderableBolt[] = []
  decals: Array<{ x: number; y: number; r: number; color: number; kind: 'scorch' | 'laser' | 'slam' | 'ring'; life: number; maxLife: number }> = []
  xpGems: XpGemEntity[] = []
  goldCoins: GoldCoinEntity[] = []
  pickups: PickupEntity[] = []
  particles: ParticleEntity[] = []
  sparks: SparkEntity[] = []
  ghosts: Array<{ charId: CharId; x: number; y: number; facing: number; life: number; maxLife: number }> = []
  floatTexts: RenderableFloatText[] = []
  speakers: SpeakerEntity[] = []
  feverZone: FeverZoneEntity | null = null
  pillars: PillarRect[] = []
  lockedTarget: EnemyEntity | null = null

  // 计时器
  private spawnCd = 0.6
  private hazardCd = 3.0
  private magnetPityDone = false
  private finaleClimaxSpawned = false
  private reverbTick = 0
  private spotlightCd = 2.4
  private arcCd = 1.6
  private ampCd = 1.1
  private sakikoKeysCd = 2.2
  private laserCd = 2.6
  private vinylWaveCd = 2.4
  private astralOrbCd = 1.0
  private thrownBladeCd = 0.9
  private prismRicochetCd = 1.2
  private orbitSwordPierceCd = 1.6
  private vitalThornCd = 0
  private crimsonCoreCd = 0
  private crimsonCoreNovaCharge = 0
  private thornReboundCd = 0
  private bloodOverchargeCd = 0
  private burnLifeTimer = 0
  private endlessBossTimer = 45
  private shakeBlockTimer = 0
  screenShakeEnabled = true
  private pendingBloodWaves: Array<{ x: number; y: number; delay: number; radius: number; dmg: number }> = []
  private hudThrottle = 0
  /** V3 每日星音挑战：规范种子 + 规则上下文（普通对局为 null） */
  daily: DailyChallengeConfig | null = null
  dailyAttemptKind: 'official' | 'practice' | null = null
  /** 本局种子标识（普通局随机生成，每日局使用当天规范种子） */
  runSeed = generateNormalRunSeed()
  private dailyRuleId: DailyRuleId | null = null
  private dailyStreams: Record<'stage' | 'draft' | 'shop' | 'spawn' | 'combat', SeededRng> | null = null
  /** 每日首战若中途碰了调试，保留首战已锁资格但立刻作废本局检查点与结算入账。 */
  dailyVoidedByDebug = false
  private dailyRunId = ''
  /** V5：正式首战的一次性在线榜票据；持久化进每日检查点，结算时提交。 */
  dailyOnlineTicketId: string | null = null

  constructor(hooks: GameHooks) {
    this.hooks = hooks
    try {
      this.bestScore = parseInt(localStorage.getItem(STORAGE_KEYS.BEST) || '0', 10) || 0
    } catch {
      this.bestScore = 0
    }
    this.isCoarsePointer = typeof window !== 'undefined' ? (window.matchMedia?.('(pointer: coarse)').matches ?? false) : false
    this.sceneDef = getSceneById(this.chapterId)
    debugState.onDebugRunMarked(() => {
      if (!this.daily) return
      if (this.dailyAttemptKind === 'official') this.dailyVoidedByDebug = true
      this.clearDailyCheckpoint()
    })
  }

  /** 取得指定随机流：每日用稳定种子流，普通局用动态 Math.random 适配器。 */
  private getRng(stream: 'stage' | 'draft' | 'shop' | 'spawn' | 'combat'): SeededRng {
    return this.dailyStreams?.[stream] ?? createNativeRng()
  }

  // ============ 公开控制接口 ============

  getSavedRun(): SavePayloadV2 | null {
    return loadRunPayload()
  }

  /** 生成零 DOM 的每日安全点快照：只抓可变运行态，不抓 Pixi/音频/输入连接。 */
  private buildDailyRuntimePayload(): Record<string, unknown> {
    const skip = new Set([
      'audio', 'hooks', 'bestScore', 'isCoarsePointer', 'visW', 'visH', 'keys',
      'sepGrid', 'enemyGrid', 'enemyPool', 'projPool', 'gemPool', 'coinPool',
      'particlePool', 'sparkPool', 'floatTextPool', 'dailyStreams'
    ])
    const payload: Record<string, unknown> = {}
    for (const [key, value] of Object.entries(this)) {
      if (skip.has(key) || typeof value === 'function' || value === undefined) continue
      try {
        if (value instanceof Set) payload[key] = { __scType: 'Set', values: [...value] }
        else if (value instanceof Map) payload[key] = { __scType: 'Map', entries: [...value.entries()] }
        else payload[key] = JSON.parse(JSON.stringify(value))
      } catch {
        // 某个纯表现缓存不可序列化时不能拖垮存档；其余核心字段照常落盘。
      }
    }
    return payload
  }

  private persistDailyCheckpoint(): void {
    if (!this.daily || debugState.isDebugRun || this.dailyVoidedByDebug) return
    if (this.state !== 'draft' && this.state !== 'shop' && this.state !== 'playing') return
    if (!this.dailyStreams) return
    const phase = this.state === 'draft' ? 'draft' : this.state === 'shop' ? 'shop' : this.stagePhase === 'intermission' ? 'intermission_walk' : 'runtime'
    const rng = {} as Record<DailyRngStream, number>
    for (const stream of DAILY_RNG_STREAMS) rng[stream] = this.dailyStreams[stream].snapshot()
    saveDailyCheckpoint({
      version: DAILY_CHECKPOINT_VERSION,
      savedAt: Date.now(),
      date: this.daily.date,
      seed: this.runSeed,
      runId: this.dailyRunId,
      attemptKind: this.dailyAttemptKind || 'practice',
      onlineTicketId: this.dailyOnlineTicketId,
      phase,
      payload: this.buildDailyRuntimePayload(),
      rng
    })
  }

  /** 公开给调试隔离监听器：作废每日检查点但保留正式首战已锁定的事实。 */
  public clearDailyCheckpoint(): void {
    clearDailyCheckpoint()
  }

  /** 从每日安全点恢复：仅当天、仅标题页，校验种子/规则与五条 RNG 流后原位还原。 */
  resumeDailyCheckpoint(): boolean {
    const cp: DailyCheckpoint | null = loadDailyCheckpoint()
    if (!cp || this.state !== 'title') return false
    if (cp.date !== formatDailyDate()) return false
    const cfg = generateDailyChallenge(cp.date)
    if (cp.seed !== cfg.seed) return false
    this.audio.unlock()
    this.daily = cfg
    this.dailyAttemptKind = cp.attemptKind
    this.runSeed = cfg.seed
    this.dailyRuleId = cfg.rule.id
    this.dailyVoidedByDebug = false
    this.dailyRunId = cp.runId
    this.dailyOnlineTicketId = cp.onlineTicketId || null
    this.dailyStreams = {
      stage: createSeededRng(`${cfg.seed}:stage`),
      draft: createSeededRng(`${cfg.seed}:draft`),
      shop: createSeededRng(`${cfg.seed}:shop`),
      spawn: createSeededRng(`${cfg.seed}:spawn`),
      combat: createSeededRng(`${cfg.seed}:combat`)
    }
    for (const stream of DAILY_RNG_STREAMS) this.dailyStreams[stream].restore(cp.rng[stream])
    for (const [key, value] of Object.entries(cp.payload)) {
      try {
        if (key === 'dailyStreams' || key === 'audio' || key === 'hooks') continue
        const holder = value as { __scType?: string; values?: unknown[]; entries?: Array<[unknown, unknown]> } | null
        if (holder && typeof holder === 'object' && holder.__scType === 'Set') {
          ;(this as unknown as Record<string, unknown>)[key] = new Set(holder.values || [])
        } else if (holder && typeof holder === 'object' && holder.__scType === 'Map') {
          ;(this as unknown as Record<string, unknown>)[key] = new Map(holder.entries || [])
        } else {
          ;(this as unknown as Record<string, unknown>)[key] = JSON.parse(JSON.stringify(value))
        }
      } catch {
        return false
      }
    }
    this.dailyStreams = {
      stage: createSeededRng(`${cfg.seed}:stage`),
      draft: createSeededRng(`${cfg.seed}:draft`),
      shop: createSeededRng(`${cfg.seed}:shop`),
      spawn: createSeededRng(`${cfg.seed}:spawn`),
      combat: createSeededRng(`${cfg.seed}:combat`)
    }
    for (const stream of DAILY_RNG_STREAMS) this.dailyStreams[stream].restore(cp.rng[stream])
    const restoredState = (this as unknown as { state: GameState }).state
    this.audio.setBgmScene(restoredState === 'shop' ? 'shop' : 'battle')
    this.hooks.onStateChange(restoredState)
    if (restoredState === 'draft') this.hooks.onOpenDraft(this.draftOptions, this.draftRerolls, this.draftBanishes)
    else if (restoredState === 'shop') this.hooks.onOpenShop(this.shopItems, this.getShopRefreshCost(), this.gold, this.isPactShop)
    else if (restoredState === 'playing') this.hooks.onPrewarmScene(this.chapterId)
    this.emitHud()
    return true
  }

  startNewRun(charId: CharId, mode: GameMode, startStage = 1, chapterId: ChapterId = 'stage_01_starlight_corridor'): void {
    this.clearDailyCheckpoint()
    this.daily = null
    this.dailyAttemptKind = null
    this.dailyVoidedByDebug = false
    this.dailyRunId = ''
    this.dailyOnlineTicketId = null
    this.runSeed = generateNormalRunSeed()
    this.dailyRuleId = null
    this.dailyStreams = null
    this.startNewRunInternal(charId, mode, startStage, chapterId)
  }

  /** 每日星音挑战专用启动：所有数值随机都走当天规范种子 */
  startDailyChallenge(config: DailyChallengeConfig, kind: 'official' | 'practice', onlineTicketId: string | null = null): void {
    this.clearDailyCheckpoint()
    this.daily = config
    this.dailyAttemptKind = kind
    this.runSeed = config.seed
    this.dailyRuleId = config.rule.id
    this.dailyVoidedByDebug = false
    this.dailyRunId = makeDailyRunId(config.date, kind === 'official')
    this.dailyOnlineTicketId = kind === 'official' ? onlineTicketId : null
    // 按用途拆分五条独立子流：选牌、商店、刷新、战斗互不消耗彼此的随机数
    this.dailyStreams = {
      stage: createSeededRng(`${config.seed}:stage`),
      draft: createSeededRng(`${config.seed}:draft`),
      shop: createSeededRng(`${config.seed}:shop`),
      spawn: createSeededRng(`${config.seed}:spawn`),
      combat: createSeededRng(`${config.seed}:combat`)
    }
    this.startNewRunInternal(config.charId, 'normal', 1, config.chapterId)
  }

  private withDailyRng<T>(fn: () => T, stream: 'stage' | 'draft' | 'shop' | 'spawn' | 'combat' = 'combat'): T {
    const rng = this.dailyStreams?.[stream]
    if (!this.daily || !rng) return fn()
    const original = Math.random
    Math.random = () => rng.next()
    try {
      return fn()
    } finally {
      Math.random = original
    }
  }

  private startNewRunInternal(charId: CharId, mode: GameMode, startStage = 1, chapterId: ChapterId = 'stage_01_starlight_corridor'): void {
    debugState.resetRunTelemetry()
    if (!debugState.isDebugRun) clearRunPayload()
    this.audio.unlock()
    this.selectedChar = charId
    this.chapterId = chapterId
    this.sceneDef = getSceneById(chapterId)
    this.mode = mode
    const initStage = Math.max(1, Math.round(startStage))
    this.stageNum = initStage
    this.score = 0
    this.talentBonuses = this.daily ? createEmptyTalentBonuses() : progression.getHeroTalentBonuses(charId)
    this.gold = this.talentBonuses.startGold
    if (this.dailyRuleId === 'red_market') this.gold += 80
    this.runCrystalsEarned = 0
    this.kills = 0
    this.comboStreak = 0
    this.maxComboStreak = 0
    this.stageTookDamage = false
    this.clutchSpeechCd = 0
    this.feverTimer = 0
    this.feverGauge = 0
    this.camKickX = 0
    this.camKickY = 0
    this.hitstop = 0
    this.hitstopCd = 0
    this.runElapsed = 0
    this.boons = {}
    this.pacts.clear()
    this.isPactShop = false
    this.stageCoinFlipMode = 'none'
    this.stageOverclockTimer = 0
    this.chTempoGuardKills = 0
    this.starBoxHpPenaltyAmt = 0
    this.critEchoTimer = 0
    this.recycleTimer = 1.5
    this.currentDraftFilter = 'any'
    const chMetaStart = getStageMeta(chapterId)
    this.runCrystalCap = getRunCrystalCap(chMetaStart.index, mode !== 'normal' || initStage >= 16)
    // 高章节开局破冰起步整备（仅第 1 关触发）：第 3~5 幕 1 武，第 6~8 幕 1 武+1 祝，第 9~10 幕 2 武+1 祝
    this.pendingStartDrafts = []
    if (initStage === 1) {
      if (chMetaStart.index >= 9) this.pendingStartDrafts = ['weapon', 'weapon', 'boon']
      else if (chMetaStart.index >= 6) this.pendingStartDrafts = ['weapon', 'boon']
      else if (chMetaStart.index >= 3) this.pendingStartDrafts = ['weapon']
    }
    this.bulletTimeTimer = 0
    this.perfectDodgeCd = 0
    this.dashAfterBuffTimer = 0
    this.comboLingerTimer = 0
    this.anonDeflectCounterCd = 0
    this.starbladeSplitCd = 0
    this.pulseHitCounter = 0
    this.riftChainCounter = 0
    this.myriadBladesCd = 3.0
    this.relics = []
    this.relicLevels = {}
    this.gearBonuses = createEmptyGearBonuses()
    this.gearBoughtMap.clear()
    this.damageStats = {}
    this.shopItems = []
    this.shopLockedMemory = [null, null, null, null]
    this.shopRefreshCount = 0
    this.pendingLevelUps = 0
    this.draftRerolls = 3 + this.talentBonuses.extraRerolls
    this.draftBanishes = 3
    this.banishedIds.clear()

    // 第三层单局随机异象池：从 3 大主题包中随机抽取 2 包投入本局
    if (this.daily) {
      this.runThemePacks = [...this.daily.themePacks] as ThemePackId[]
    } else {
      const allPacks: ThemePackId[] = ['terrain', 'gambler', 'combo']
      for (let i = allPacks.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1))
        const tmp = allPacks[i]
        allPacks[i] = allPacks[j]
        allPacks[j] = tmp
      }
      this.runThemePacks = [allPacks[0], allPacks[1]]
    }

    const ch = CHARS[charId]
    this.player.charId = charId
    let scaledMaxHp = Math.round(ch.hp * (1 + this.talentBonuses.maxHpPct))
    if (this.dailyRuleId === 'blood_trial') scaledMaxHp += 80
    this.player.maxHp = scaledMaxHp
    this.player.hp = scaledMaxHp
    this.player.shield = ch.shield + this.talentBonuses.shieldFlat
    this.clampShield()
    // 时间制大招：第 1 关开局从头倒数至就绪
    this.player.ultMaxCd = ch.ultCdSec
    this.player.ultCdRemain = ch.ultCdSec
    this.player.energy = 0
    this.player.anonOverclockTimer = 0
    this.player.anonDeflectBuffTimer = 0
    this.player.nextPrimaryForceCrit = false
    this.player.level = 1
    this.player.xp = 0
    this.player.regenTimer = 10

    this.enterStage(initStage)
    if (this.dailyRuleId === 'blood_trial') this.addOrUpgradeWeapon('vital_thorns')
    if (this.dailyRuleId === 'starblade') this.addOrUpgradeWeapon('thrown_blade')
    if (this.dailyRuleId === 'all_in') this.applyPactCard('pact_fate_dice')
    const p1 = THEME_PACKS[this.runThemePacks[0]].name
    const p2 = THEME_PACKS[this.runThemePacks[1]].name
    this.hooks.onBanner(`本局星域祝福池：${p1} + ${p2}`, `第 ${initStage} 关 · ${this.sceneDef.name}`, 'normal')
    if (this.pendingStartDrafts.length > 0) {
      this.openNextDraft()
    }
    this.persistDailyCheckpoint()
  }

  resumeSavedRun(): boolean {
    const save = loadRunPayload()
    if (!save) return false
    debugState.resetRunTelemetry()
    this.audio.unlock()
    this.daily = null
    this.dailyAttemptKind = null
    this.dailyRuleId = null
    this.dailyStreams = null
    this.dailyVoidedByDebug = false
    this.runSeed = /^SC-[0-9A-F]{8}$/.test(save.runSeed || '') ? (save.runSeed as string) : generateNormalRunSeed()
    this.selectedChar = save.charId
    this.talentBonuses = progression.getHeroTalentBonuses(save.charId)
    this.runCrystalsEarned = 0
    this.chapterId = (save.chapterId as ChapterId) || 'stage_01_starlight_corridor'
    this.mode = save.mode
    this.stageNum = save.stageNum
    this.runCrystalCap = getRunCrystalCap(getStageMeta(this.chapterId).index, this.mode !== 'normal' || this.stageNum >= 16)
    this.pendingStartDrafts = []
    this.currentDraftFilter = 'any'
    this.starBoxHpPenaltyAmt = 0
    this.score = save.score
    this.gold = save.gold
    this.kills = save.kills
    this.runElapsed = save.runElapsed
    this.boons = { ...save.boons }
    delete this.boons.lifesteal
    delete this.boons.vamp
    delete this.boons.charge
    if (this.boons.regen) this.boons.regen = Math.min(LIMITS.MAX_REGEN_STACKS, this.boons.regen)
    this.pacts = new Set<string>(save.pacts || [])
    this.isPactShop = Boolean(save.isPactShop)
    this.runThemePacks =
      save.runThemePacks && save.runThemePacks.length === 2
        ? (save.runThemePacks as ThemePackId[])
        : ['gambler', 'combo']
    this.relics = save.relics.map((r) => ({ ...r }))
    this.rebuildRelicLevels()
    this.gearBonuses = {
      ...createEmptyGearBonuses(),
      ...save.gearBonuses,
      chargeBonus: 0,
      lifestealBonus: 0,
      killHealBonus: 0,
      regenBonus: 0
    }
    this.damageStats = { ...save.damageStats }
    this.shopItems = (save.shopItems || []).map((it) => (it ? { ...it } : null))
    this.shopLockedMemory = (save.shopLockedMemory || [null, null, null, null]).map((it) => (it ? { ...it } : null))
    this.shopRefreshCount = save.shopRefreshCount || 0
    this.pendingLevelUps = 0

    const ch = CHARS[save.charId]
    this.player.charId = save.charId
    this.player.maxHp = save.maxHp
    this.player.hp = Math.max(1, Math.min(save.maxHp, save.hp))
    this.player.shield = save.shield || 0
    this.clampShield()
    this.player.ultMaxCd = save.ultMaxCd || ch.ultCdSec
    this.player.ultCdRemain = save.ultCdRemain !== undefined ? Math.max(0, Math.min(this.player.ultMaxCd, save.ultCdRemain)) : this.player.ultMaxCd
    this.player.energy = this.player.ultCdRemain <= 0 ? 100 : Math.floor((1 - this.player.ultCdRemain / Math.max(1, this.player.ultMaxCd)) * 100)
    this.player.anonOverclockTimer = 0
    this.player.anonDeflectBuffTimer = 0
    this.player.nextPrimaryForceCrit = false
    this.player.level = save.level || 1
    this.player.xp = save.xp || 0
    this.player.regenTimer = 10

    if (save.inShop) {
      this.prepareIntermissionFromSave()
    } else {
      this.enterStage(this.stageNum)
    }
    return true
  }

  private prepareIntermissionFromSave(): void {
    this.clearStageEntities()
    this.sceneDef = getSceneById(this.chapterId)
    this.stageDef = this.getStageTemplate(this.stageNum)
    this.pillars = this.stageDef.pillars
    this.player.x = WORLD.CENTER_X
    this.player.y = WORLD.CENTER_Y + 95
    this.stagePhase = 'intermission'
    this.shopEntity = { x: WORLD.CENTER_X, y: WORLD.CENTER_Y, dropY: 0, landed: true, bounceScaleY: 1, beamLife: 0, isPact: this.isPactShop }
    this.audio.setBgmScene('shop')
    this.setState('shop')
    if (this.shopItems.length === 0) this.rollShopItems(false)
    this.hooks.onOpenShop(this.shopItems, this.getShopRefreshCost(), this.gold, this.isPactShop)
    this.hooks.onPrewarmScene(this.chapterId)
    this.emitHud()
  }

  togglePause(): void {
    if (this.state === 'playing') {
      this.setState('paused')
    } else if (this.state === 'paused') {
      this.setState('playing')
    }
  }

  /** 供「构筑详情」悬浮面板短暂冻结战斗，不弹出暂停菜单。 */
  suspendForInspect(): boolean {
    if (this.state !== 'playing') return false
    this.state = 'paused'
    return true
  }

  resumeFromInspect(shouldResume: boolean): void {
    if (shouldResume && this.state === 'paused') this.state = 'playing'
  }

  returnToTitle(): void {
    this.clearStageEntities()
    this.audio.setBgmScene('lobby')
    this.setState('title')
  }

  /** V5：每日探索暂停时主动结算当前进度并回到战报；本地与在线提交仍由既有结算链路处理。 */
  abandonDailyRunForSettlement(): void {
    if (!this.daily || this.state === 'title' || this.state === 'gameover') return
    this.triggerGameOver(false)
  }

  triggerDash(): void {
    if (this.state !== 'playing') return
    if (this.player.dashCd > 0 || this.player.dashTimer > 0) return
    const mv = this.getMoveInput()
    let dx = mv.x
    let dy = mv.y
    if (dx === 0 && dy === 0) {
      dx = Math.cos(this.player.aim)
      dy = Math.sin(this.player.aim)
    } else {
      const len = Math.hypot(dx, dy) || 1
      dx /= len
      dy /= len
    }
    const maxCd = this.getDashMaxCd()
    this.player.dashCd = maxCd
    this.player.dashTimer = 0.16
    // 血祭圣约：闪避无敌帧缩短 30%（仍保留短暂保护，防贴脸瞬杀）
    this.player.invuln = Math.max(this.player.invuln, this.pacts.has('pact_blood_oath') ? 0.168 : 0.24)
    this.player.dashVx = dx * 760
    this.player.dashVy = dy * 760
    this.audio.dash()
    this.addParticles(this.player.x, this.player.y, CHARS[this.player.charId].accentNum, 8, 130)
    // 闪避起手瞬间立即检测极限擦弹/贴怪（确保向反方向瞬闪躲避也能稳定触发极限闪避）
    this.checkPerfectDodgeGraze()

    if (this.boons.ch_frost_step) {
      this.dashAfterBuffTimer = 2.0
    }
    if (this.boons.ch_step_spark) {
      this.fireChainLightning(this.player.x, this.player.y, 3 + this.boons.ch_step_spark, 38 * this.getDmgMul(), 'arc_pedal', 0x38bdf8, false)
    }
    // 虚空 4/4 质变：闪避原地留存 4s 星影分身复制主角普攻（最多 2 个）
    if (this.getSynergyTier('void') >= 4 && this.stagePhase === 'combat') {
      if (this.voidClones.length >= 2) this.voidClones.shift()
      this.voidClones.push({
        charId: this.player.charId,
        x: this.player.x,
        y: this.player.y,
        facing: this.player.facing,
        life: 4.0,
        maxLife: 4.0,
        atkCd: 0.2
      })
      this.addFloatText(this.player.x, this.player.y - 28, '星影分身！', 0x2dd4bf, 0.95)
    }
    // 地形杀祝福「边缘震荡」：贴近边界闪避向场内轰出强力击退冲击波
    if (this.boons.t_edge_shock && this.stagePhase === 'combat') {
      const nearEdge =
        this.player.x - WORLD.PLAY_MIN_X < 95 ||
        WORLD.PLAY_MAX_X - this.player.x < 95 ||
        this.player.y - WORLD.PLAY_MIN_Y < 95 ||
        WORLD.PLAY_MAX_Y - this.player.y < 95
      if (nearEdge) {
        const rad = 210
        this.blasts.push({ x: this.player.x, y: this.player.y, r: rad, color: 0x38bdf8, life: 0.35, maxLife: 0.35 })
        const dmg = 45 * this.getDmgMul() * (1 + (this.boons.t_edge_shock - 1) * 0.4)
        for (const e of this.enemyGrid.query(this.player.x, this.player.y, rad)) {
          if (e.hp > 0 && Math.hypot(e.x - this.player.x, e.y - this.player.y) <= rad + e.r) {
            this.damageEnemy(e, dmg, 'primary', false, 360)
          }
        }
        this.addFloatText(this.player.x, this.player.y - 30, '边缘震荡！', 0x38bdf8, 1.05)
      }
    }
  }

  triggerUlt(): void {
    if (this.state !== 'playing' || this.stagePhase !== 'combat') return
    if (this.player.ultCdRemain > 0 && !debugState.flags.infiniteUlt) return
    this.player.ultCdRemain = debugState.flags.infiniteUlt ? 0 : this.player.ultMaxCd
    this.player.energy = debugState.flags.infiniteUlt ? 100 : 0
    this.player.invuln = Math.max(this.player.invuln, 1.0)
    this.triggerScreenShake(8)
    this.audio.ult()

    const ch = CHARS[this.player.charId]
    const heroMeta = getHeroMeta(this.player.charId)
    this.hooks.onBanner(`${ch.ultName}！`, `${ch.name} 终极技能解放`, 'normal')
    this.hooks.onUltCutIn?.(this.player.charId, heroMeta.ultName, heroMeta.ultQuote)
    if (heroMeta.speechLines.ult) {
      this.hooks.onSpeechBubble?.(heroMeta.speechLines.ult, heroMeta.accentColor)
    }

    const cid = this.player.charId
    if (cid === 'anon') {
      // 千早爱音重做大招「星海超频」：5.0s 移速 +55%、全武装伤害 +60%、全武装触发频率 +45% + 5 秒星粉残影环
      this.player.anonOverclockTimer = 5.0
      this.player.ultSpinTimer = 0
      this.blasts.push({ x: this.player.x, y: this.player.y, r: 240, color: 0xff4d8d, life: 0.48, maxLife: 0.48 })
      this.deflectEnemyBullets(this.player.x, this.player.y, 280)
      this.addFloatText(this.player.x, this.player.y - 38, '星海超频 5秒！', 0xff4d8d, 1.35)
    } else if (cid === 'mutsumi') {
      this.player.mutsumiUltBowTimer = 4.0
      const baseDmg = 62 * this.getDmgMul()
      for (let i = 0; i < 16; i++) {
        const ang = this.player.aim + (Math.PI * 2 * i) / 16
        this.spawnPlayerProjectile({
          kind: 'emeraldBeam',
          x: this.player.x + Math.cos(ang) * 20,
          y: this.player.y + Math.sin(ang) * 20,
          vx: Math.cos(ang) * 740,
          vy: Math.sin(ang) * 740,
          r: 14,
          color: 0x22c55e,
          dmg: baseDmg,
          source: 'ult',
          life: 1.0,
          pierce: 6,
          isCrit: true,
          knockback: 180
        })
      }
      this.blasts.push({ x: this.player.x, y: this.player.y, r: 190, color: 0x22c55e, life: 0.4, maxLife: 0.4 })
    } else if (cid === 'sakiko') {
      this.player.sakikoUltTimer = 1.4
      this.setShieldAtLeast(55 + (this.boons.aegis || 0) * 18)
      const targets = [...this.enemies].sort((a, b) => b.maxHp - a.maxHp).slice(0, 8)
      const dmg = 115 * this.getDmgMul()
      const rad = 110 * this.getReachMul()
      if (targets.length === 0) {
        this.detonateSoundPillar(this.player.x, this.player.y, rad, dmg, true, 'ult')
      } else {
        for (const t of targets) {
          this.detonateSoundPillar(t.x, t.y, rad, dmg, true, 'ult')
        }
      }
      this.blasts.push({ x: this.player.x, y: this.player.y, r: 240, color: 0x38bdf8, life: 0.48, maxLife: 0.48, rune: true })
    } else if (cid === 'tomori') {
      const dmg = 78 * this.getDmgMul()
      const rad = 240 * this.getReachMul()
      this.blasts.push({ x: this.player.x, y: this.player.y, r: rad, color: 0x77bbdd, life: 0.5, maxLife: 0.5, rune: true })
      this.deflectEnemyBullets(this.player.x, this.player.y, rad)
      for (const e of this.enemyGrid.query(this.player.x, this.player.y, rad)) {
        if (e.hp > 0 && Math.hypot(e.x - this.player.x, e.y - this.player.y) <= rad + e.r) {
          this.damageEnemy(e, dmg * 0.9, 'ult', true, 320)
        }
      }
      for (let i = 0; i < 12; i++) {
        const ang = (Math.PI * 2 * i) / 12
        this.spawnPlayerProjectile({
          kind: 'star',
          x: this.player.x + Math.cos(ang) * 18,
          y: this.player.y + Math.sin(ang) * 18,
          vx: Math.cos(ang) * 540,
          vy: Math.sin(ang) * 540,
          r: 12,
          color: 0x77bbdd,
          dmg: dmg * 0.85,
          source: 'ult',
          life: 1.5,
          pierce: 1,
          homing: true,
          explodeOnHit: true,
          isCrit: true,
          knockback: 160
        })
      }
    } else if (cid === 'soyo') {
      const dmg = 110 * this.getDmgMul()
      const rad = 280 * this.getReachMul()
      this.setShieldAtLeast(65 + (this.boons.aegis || 0) * 18)
      this.blasts.push({ x: this.player.x, y: this.player.y, r: rad, color: 0xf5c26b, life: 0.55, maxLife: 0.55, rune: true })
      this.deflectEnemyBullets(this.player.x, this.player.y, rad)
      for (const e of this.enemyGrid.query(this.player.x, this.player.y, rad)) {
        if (e.hp > 0 && Math.hypot(e.x - this.player.x, e.y - this.player.y) <= rad + e.r) {
          e.slowTimer = Math.max(e.slowTimer, 3.0)
          this.damageEnemy(e, dmg, 'ult', true, 380)
        }
      }
    } else if (cid === 'taki') {
      const dmg = 85 * this.getDmgMul()
      this.blasts.push({ x: this.player.x, y: this.player.y, r: 220, color: 0xa855f7, life: 0.42, maxLife: 0.42 })
      this.deflectEnemyBullets(this.player.x, this.player.y, 240)
      for (let s = 0; s < 3; s++) {
        this.fireChainLightning(this.player.x, this.player.y, 8, dmg, 'ult', 0xa855f7, true)
      }
    } else if (cid === 'raana') {
      this.player.mutsumiUltBowTimer = 3.5
      const dmg = 74 * this.getDmgMul()
      for (let i = 0; i < 8; i++) {
        const ang = this.player.aim + (Math.PI * 2 * i) / 8
        this.spawnPlayerProjectile({
          kind: 'crescent',
          x: this.player.x + Math.cos(ang) * 24,
          y: this.player.y + Math.sin(ang) * 24,
          vx: Math.cos(ang) * 680,
          vy: Math.sin(ang) * 680,
          r: 32 * this.getReachMul(),
          color: 0x4ade80,
          dmg,
          source: 'ult',
          life: 0.85,
          pierce: 10,
          isCrit: true,
          knockback: 190
        })
      }
      this.blasts.push({ x: this.player.x, y: this.player.y, r: 210, color: 0x4ade80, life: 0.4, maxLife: 0.4 })
    } else if (cid === 'uika') {
      const dmg = 92 * this.getDmgMul()
      for (let i = 0; i < 12; i++) {
        const ang = (Math.PI * 2 * i) / 12
        this.spawnPlayerProjectile({
          kind: 'emeraldBeam',
          x: this.player.x + Math.cos(ang) * 20,
          y: this.player.y + Math.sin(ang) * 20,
          vx: Math.cos(ang) * 760,
          vy: Math.sin(ang) * 760,
          r: 14,
          color: 0xfbbf24,
          dmg: dmg * 0.8,
          source: 'ult',
          life: 1.0,
          pierce: 5,
          explodeOnHit: true,
          isCrit: true,
          knockback: 160
        })
      }
      const targets = [...this.enemies].sort((a, b) => b.maxHp - a.maxHp).slice(0, 5)
      for (const t of targets) {
        this.detonateSoundPillar(t.x, t.y, 95 * this.getReachMul(), dmg, true, 'ult')
      }
    } else if (cid === 'umiri') {
      const dmg = 105 * this.getDmgMul()
      for (const e of this.enemies) {
        if (e.hp > 0) e.armBreakTimer = Math.max(e.armBreakTimer, 6.0)
      }
      for (let k = -1; k <= 1; k++) {
        const ang = this.player.aim + k * 0.18
        this.spawnPlayerProjectile({
          kind: 'emeraldBeam',
          x: this.player.x + Math.cos(ang) * 22,
          y: this.player.y + Math.sin(ang) * 22,
          vx: Math.cos(ang) * 1020,
          vy: Math.sin(ang) * 1020,
          r: 18,
          color: 0x2dd4bf,
          dmg,
          source: 'ult',
          life: 1.1,
          pierce: 12,
          appliesArmBreak: true,
          isCrit: true,
          knockback: 210
        })
      }
      this.blasts.push({ x: this.player.x, y: this.player.y, r: 200, color: 0x2dd4bf, life: 0.42, maxLife: 0.42 })
    } else {
      // nyamu：全网爆红 10 颗 4 连弹射绯红星芒球 + 短时星能共鸣
      const dmg = 72 * this.getDmgMul()
      this.feverTimer = Math.max(this.feverTimer, 4.5)
      for (let i = 0; i < 10; i++) {
        const ang = (Math.PI * 2 * i) / 10
        this.spawnPlayerProjectile({
          kind: 'star',
          x: this.player.x + Math.cos(ang) * 22,
          y: this.player.y + Math.sin(ang) * 22,
          vx: Math.cos(ang) * 620,
          vy: Math.sin(ang) * 620,
          r: 16,
          color: 0xf472b6,
          dmg,
          source: 'ult',
          life: 1.6,
          pierce: 0,
          bounces: 4,
          isCrit: true,
          knockback: 140
        })
      }
      this.blasts.push({ x: this.player.x, y: this.player.y, r: 220, color: 0xf472b6, life: 0.45, maxLife: 0.45 })
    }
    this.emitHud()
  }

  // ============ 升级三选一（唱片抽卡） ============

  pickDraftOption(index: number): void {
    if (this.state !== 'draft') return
    const opt = this.draftOptions[index]
    if (!opt) return
    this.audio.boon()

    if (opt.kind === 'weapon') {
      this.addOrUpgradeWeapon(opt.id)
    } else {
      this.applyBoon(opt.id)
    }

    if (this.pendingStartDrafts.length > 0 && this.currentDraftFilter !== 'any') {
      // 刚消耗完一条高章节开局起步三选一
      this.currentDraftFilter = 'any'
    } else {
      this.pendingLevelUps = Math.max(0, this.pendingLevelUps - 1)
    }
    if (this.pendingStartDrafts.length > 0 || this.pendingLevelUps > 0) {
      this.openNextDraft()
    } else {
      this.setState('playing')
    }
    this.persistDailyCheckpoint()
    this.emitHud()
  }

  rerollDraftOptions(): boolean {
    if (this.state !== 'draft' || this.draftRerolls <= 0) return false
    this.draftRerolls--
    const prevIds = new Set(this.draftOptions.map((o) => o.id))
    const rolled = this.rollDraftOptions(prevIds, 3, this.currentDraftFilter)
    this.draftOptions = rolled.length > 0 ? rolled : this.rollDraftOptions(undefined, 3, this.currentDraftFilter)
    this.audio.vinylSlide()
    this.hooks.onOpenDraft(this.draftOptions, this.draftRerolls, this.draftBanishes)
    this.persistDailyCheckpoint()
    this.emitHud()
    return true
  }

  banishDraftOption(index: number): boolean {
    if (this.state !== 'draft' || this.draftBanishes <= 0) return false
    const target = this.draftOptions[index]
    if (!target) return false
    this.draftBanishes--
    this.banishedIds.add(target.id)
    const exclude = new Set(this.draftOptions.map((o) => o.id))
    const replacement = this.rollDraftOptions(exclude, 1, this.currentDraftFilter)[0]
    if (replacement) {
      this.draftOptions[index] = replacement
    } else {
      this.draftOptions.splice(index, 1)
    }
    this.audio.pedalClick()
    this.hooks.onOpenDraft(this.draftOptions, this.draftRerolls, this.draftBanishes)
    this.persistDailyCheckpoint()
    this.emitHud()
    return true
  }

  private openNextDraft(): void {
    const nextStart = this.pendingStartDrafts.shift()
    this.currentDraftFilter = nextStart || 'any'
    this.draftOptions = this.rollDraftOptions(undefined, 3, this.currentDraftFilter)
    if (this.draftOptions.length === 0 && this.currentDraftFilter !== 'any') {
      this.currentDraftFilter = 'any'
      this.draftOptions = this.rollDraftOptions(undefined, 3, 'any')
    }
    if (this.draftOptions.length === 0) {
      this.setState('playing')
      return
    }
    this.setState('draft')
    this.hooks.onOpenDraft(this.draftOptions, this.draftRerolls, this.draftBanishes)
    this.persistDailyCheckpoint()
  }

  private getSynergyCounts(): Record<SynergyTag, number> {
    const counts: Record<SynergyTag, number> = { starblade: 0, pulse: 0, void: 0, rift: 0, aegis: 0 }
    for (const r of this.relics) {
      const def = findWeapon(r.id)
      if (!def) continue
      for (const tag of def.tags) counts[tag]++
    }
    return counts
  }

  /** 三选一 / 商店赌徒钩子高亮：预判是否跨过 2/4、4/4、双流派涌现或 Lv.4/Lv.8 质变 */
  private computeWeaponHookBadge(w: (typeof WEAPONS)[number], curLv: number, synCounts: Record<SynergyTag, number>): string | undefined {
    const nextLv = curLv + 1
    if (nextLv === 8) return 'Lv.8 终极超武质变！'
    if (nextLv === 4) return 'Lv.4 中阶觉醒'
    if (curLv === 0) {
      const nextCounts: Record<SynergyTag, number> = { ...synCounts }
      for (const tag of w.tags) nextCounts[tag]++
      for (const em of DUAL_EMERGENCES) {
        const wasActive = synCounts[em.pair[0]] >= 2 && synCounts[em.pair[1]] >= 2
        const willActive = nextCounts[em.pair[0]] >= 2 && nextCounts[em.pair[1]] >= 2
        if (!wasActive && willActive) return `激活双涌现【${em.name}】`
      }
      for (const tag of w.tags) {
        if (synCounts[tag] === 3 && nextCounts[tag] >= 4) return `${SYNERGIES[tag].name} 3/4 → 4/4 即将质变`
      }
      for (const tag of w.tags) {
        if (synCounts[tag] === 1 && nextCounts[tag] >= 2) return `${SYNERGIES[tag].name} 1/4 → 2/4 激活流派`
      }
    }
    return undefined
  }

  private getWeaponRollWeight(w: (typeof WEAPONS)[number], curLv: number, synCounts: Record<SynergyTag, number>): number {
    let weight = 1.0
    if (this.stageNum <= 4) {
      if (w.rarity === 'legendary') weight *= 0.30
      else if (w.rarity === 'epic') weight *= 0.62

      if (curLv === 0) {
        // 前 4 关抑制过早凑出 3/4 与 4/4 双满协同
        let maxNextTag = 0
        for (const tag of w.tags) {
          maxNextTag = Math.max(maxNextTag, synCounts[tag] + 1)
        }
        if (maxNextTag >= 4) weight *= 0.16
        else if (maxNextTag === 3) weight *= 0.45

        if (this.relics.length >= 3) weight *= 0.55
      } else if (this.relics.length >= 3) {
        weight *= 1.15
      }
    }
    return Math.max(0.05, weight)
  }

  private pickWeighted<T>(items: Array<{ item: T; weight: number }>, rng: SeededRng): T | null {
    if (items.length === 0) return null
    let total = 0
    for (const entry of items) total += entry.weight
    if (total <= 0) return items[Math.floor(rng.next() * items.length)].item
    let r = rng.next() * total
    for (const entry of items) {
      r -= entry.weight
      if (r <= 0) return entry.item
    }
    return items[items.length - 1].item
  }

  private rollDraftOptions(excludeIds?: Set<string>, count = 3, filter: 'any' | 'weapon' | 'boon' = 'any'): DraftOption[] {
    // 每日显式走独立 draft 流；普通局用非确定性适配器。这里不再替换 Math.random。
    const rng = this.dailyStreams?.draft ?? createNativeRng()
    return this.rollDraftOptionsRaw(excludeIds, count, filter, rng)
  }

  /** 显式 RNG 抽牌：重投、排除后的补位与常规三选一全走同一传入流，绝不回退到原生随机。 */
  private rollDraftOptionsRaw(
    excludeIds: Set<string> | undefined,
    count: number,
    filter: 'any' | 'weapon' | 'boon',
    rng: SeededRng = this.dailyStreams?.draft ?? createNativeRng()
  ): DraftOption[] {
    const candidates: Array<{ item: DraftOption; weight: number }> = []
    const canAddNewWeapon = this.relics.length < this.getMaxWeaponSlots() && !this.pacts.has('pact_lone_star')
    const synCounts = this.getSynergyCounts()
    const ownedBoonCount = Object.values(this.boons).filter((v) => v > 0).length
    const canAddNewBoon = ownedBoonCount < this.getMaxBoonSlots()

    if (filter !== 'boon') {
      for (const w of WEAPONS) {
        if (!isWeaponAvailableForRun(w, Boolean(this.daily))) continue
        if (this.banishedIds.has(w.id)) continue
        const curLv = this.relicLevels[w.id] || 0
        if (curLv >= LIMITS.MAX_WEAPON_LV) continue
        if (curLv === 0 && !canAddNewWeapon) continue
        const nextLv = curLv + 1
        const hookBadge = this.computeWeaponHookBadge(w, curLv, synCounts)
        candidates.push({
          item: {
            kind: 'weapon',
            id: w.id,
            icon: w.id,
            name: w.name,
            rarity: w.rarity,
            rarityLabel: nextLv === 8 ? '终极超武' : nextLv === 4 ? '中阶觉醒' : curLv === 0 ? '新武装' : `${nextLv} 级`,
            catLabel: w.category,
            desc: curLv > 0
              ? `Lv.${curLv} → Lv.${nextLv} · ${w.lvDesc[nextLv - 1]}`
              : w.lvDesc[nextLv - 1],
            tags: w.tags,
            nextLv,
            hookBadge
          },
          weight: this.getWeaponRollWeight(w, curLv, synCounts)
        })
      }
    }

    // 三层动态祝福池（严格遵守 8 槽位上限与每项 Lv.10 等级上限，降权广域扩增/武装超频/暴击狂想）
    if (filter !== 'weapon') {
      const activeBoonPool = buildRunBoonPool(this.chapterId, this.runThemePacks)
      const capCtx = {
        // getPickupRange() 对外返回四舍五入后的整数；封顶判断要补回 ±0.5 的取整误差。
        // 这里保留真实比例、不先钳到 PICKUP_BONUS_CAP：isAtGlobalCap 用「封顶值 + epsilon」判断，
        // 先钳制会让它永远达不到阈值；同时 86×1.4=120.4 被显示为 120 时也能正确识别为已封顶。
        pickupPct: Math.max(0, ((this.getPickupRange() + 0.5) / 86) - 1),
        regenStacks: this.boons.regen || 0,
        sizeMul: this.getWeaponSizeMul(),
        weaponRate: this.getWeaponRateMul(),
        heavyReduction: heavyFrameReduction(this.boons.b_heavy_frame || 0)
      }
      for (const b of activeBoonPool) {
        if (this.banishedIds.has(b.id)) continue
        const curStacks = this.boons[b.id] || 0
        if (curStacks >= LIMITS.MAX_BOON_LV) continue
        if (curStacks === 0 && !canAddNewBoon) continue
        if (b.maxStacks && curStacks >= b.maxStacks) continue
        if (b.id === 'regen' && curStacks >= LIMITS.MAX_REGEN_STACKS) continue
        if (isAtGlobalCap(b.id, curStacks, capCtx)) continue
        let weight = b.id === 'regen' ? 0.32 : b.layer === 'theme' ? 1.08 : b.layer === 'chapter' ? 1.02 : 1.0
        if (b.id === 'weapon_size' || b.id === 'weapon_cd' || b.id === 'crit') {
          weight *= 0.42
        }
        if (this.stageNum <= 4 && b.rarity === 'legendary') weight *= 0.45
        else if (this.stageNum <= 4 && b.rarity === 'rare') weight *= 0.78
        const layerLabel = b.layer === 'theme' && b.themePack ? `异象·${THEME_PACKS[b.themePack].name}` : b.layer === 'chapter' ? '章节祝福' : '星域祝福'
        candidates.push({
          item: {
            kind: 'boon',
            id: b.id,
            icon: b.icon || b.id,
            name: b.name,
            rarity: b.rarity,
            rarityLabel: curStacks > 0 ? `Lv.${curStacks + 1}` : RARITY_LABEL[b.rarity],
            catLabel: layerLabel,
            desc: this.getBoonUpgradeDesc(b.id, curStacks, b.desc),
            nextLv: curStacks + 1,
            hookBadge: b.rarity === 'legendary' ? '稀有异象核心' : undefined
          },
          weight
        })
      }
    }

    const picked: DraftOption[] = []
    const usedIds = new Set<string>(excludeIds ? [...excludeIds] : [])
    const weaponPrefChance = this.stageNum <= 4 && this.relics.length >= 3 ? 0.55 : 0.72
    let tries = 0
    while (picked.length < count && tries < LIMITS.MAX_RETRY_GUARD && candidates.length > 0) {
      tries++
      const preferWeapon = count === 3 && picked.length === 0 && rng.next() < weaponPrefChance
      const pool = preferWeapon
        ? candidates.filter((c) => c.item.kind === 'weapon' && !usedIds.has(c.item.id))
        : candidates.filter((c) => !usedIds.has(c.item.id))
      const src = pool.length > 0 ? pool : candidates.filter((c) => !usedIds.has(c.item.id))
      if (src.length === 0) break
      const item = this.pickWeighted(src, rng)
      if (!item) break
      usedIds.add(item.id)
      picked.push(item)
    }
    return picked
  }

  // ============ 幕间商店（裂隙秘宝商铺 / 异界代价商铺） ============

  openIntermissionShopPanel(): void {
    if (this.stagePhase !== 'intermission') return
    if (this.shopItems.length === 0) this.rollShopItems(false)
    this.setState('shop')
    this.hooks.onOpenShop(this.shopItems, this.getShopRefreshCost(), this.gold, this.isPactShop)
    this.persistSave(true)
  }

  closeIntermissionShopPanel(): void {
    if (this.state !== 'shop') return
    this.setState('playing')
  }

  buyShopItem(index: number): boolean {
    if (this.state !== 'shop') return false
    const item = this.shopItems[index]
    if (!item || item.sold || this.gold < item.price) return false

    // 若是新武装且槽位已满或孤星独行锁槽
    if (item.kind === 'weapon') {
      const curLv = this.relicLevels[item.id] || 0
      if (curLv === 0 && (this.relics.length >= this.getMaxWeaponSlots() || this.pacts.has('pact_lone_star'))) return false
      if (curLv >= LIMITS.MAX_WEAPON_LV) return false
      this.addOrUpgradeWeapon(item.id)
    } else if (item.kind === 'gear') {
      this.applyGearCard(item)
    } else if (item.kind === 'supply') {
      this.applySupplyCard(item)
    } else if (item.kind === 'pact') {
      if (this.pacts.has(item.id)) return false
      this.applyPactCard(item.id)
    }

    this.gold -= item.price
    item.sold = true
    item.locked = false
    this.shopLockedMemory[index] = null
    this.audio.pedalClick()
    if (item.tier === 'gold' || item.kind === 'pact') {
      const heroMeta = getHeroMeta(this.player.charId)
      if (heroMeta.speechLines.legendaryBuy) {
        this.hooks.onSpeechBubble?.(heroMeta.speechLines.legendaryBuy, heroMeta.accentColor)
      }
    }
    this.persistSave(true)
    this.hooks.onOpenShop(this.shopItems, this.getShopRefreshCost(), this.gold, this.isPactShop)
    this.emitHud()
    return true
  }

  toggleShopLock(index: number): void {
    if (this.state !== 'shop') return
    const item = this.shopItems[index]
    if (!item || item.sold) return
    item.locked = !item.locked
    this.shopLockedMemory[index] = item.locked ? { ...item } : null
    this.audio.vinylSlide()
    this.persistSave(true)
    this.hooks.onOpenShop(this.shopItems, this.getShopRefreshCost(), this.gold, this.isPactShop)
  }

  refreshShop(): boolean {
    if (this.state !== 'shop') return false
    const cost = this.getShopRefreshCost()
    if (this.gold < cost) return false
    this.gold -= cost
    this.shopRefreshCount++
    this.rollShopItems(true)
    this.audio.pedalClick()
    this.persistSave(true)
    this.hooks.onOpenShop(this.shopItems, this.getShopRefreshCost(), this.gold, this.isPactShop)
    this.emitHud()
    return true
  }

  proceedNextStageFromShop(): void {
    if (this.stagePhase !== 'intermission') return
    this.stageNum++
    this.enterStage(this.stageNum)
  }

  proceedHardcoreFromMilestone(): void {
    if (this.state !== 'milestone') return
    this.mode = 'hard'
    this.runCrystalCap = getRunCrystalCap(getStageMeta(this.chapterId).index, true)
    this.enterIntermission()
  }

  proceedEndlessFromMilestone(): void {
    if (this.state !== 'milestone') return
    this.mode = 'endless'
    this.runCrystalCap = getRunCrystalCap(getStageMeta(this.chapterId).index, true)
    this.enterIntermission()
  }

  finishRunFromMilestone(): void {
    if (this.state !== 'milestone') return
    this.triggerGameOver(true)
  }

  getShopRefreshCost(): number {
    const stagePriceMul = getShopPriceMul(this.stageNum)
    const loneMul = this.pacts.has('pact_lone_star') ? 1.25 : 1
    if (this.dailyRuleId === 'all_in' && this.shopRefreshCount === 0) return 0
    if (debugState.flags.noShopRefreshScaling) return Math.round(15 * stagePriceMul * loneMul)
    return Math.round(15 * stagePriceMul * Math.pow(1.5, this.shopRefreshCount) * loneMul)
  }

  private rollShopItems(preserveLocked: boolean): void {
    // 每日生成、刷新、契约店都显式消费同一条 shop 流；不再依赖 withDailyRng 的海绵补丁。
    const rng = this.dailyStreams?.shop ?? createNativeRng()
    this.rollShopItemsRaw(preserveLocked, rng)
  }

  /** 显式 RNG 生成货架；保留锁定格时，仅未锁格消费随机流。 */
  private rollShopItemsRaw(preserveLocked: boolean, rng: SeededRng = this.dailyStreams?.shop ?? createNativeRng()): void {
    const next: (ShopItemState | null)[] = [null, null, null, null]
    const usedIds = new Set<string>()
    // 商店关卡高斜率物价系数 + 本间刷新双涨：1.18^n
    const stagePriceMul = getShopPriceMul(this.stageNum)
    const refreshPriceMul = debugState.flags.noShopRefreshScaling ? 1 : Math.pow(1.18, this.shopRefreshCount)
    const priceScale = stagePriceMul * refreshPriceMul
    const synCounts = this.getSynergyCounts()
    const canNewWeapon = this.relics.length < this.getMaxWeaponSlots() && !this.pacts.has('pact_lone_star')
    let hasHealSupply = false
    const shopSlots = this.pacts.has('pact_blind_fury') ? 3 : 4

    for (let i = 0; i < shopSlots; i++) {
      const mem = preserveLocked ? this.shopItems[i] : this.shopLockedMemory[i]
      if (mem && mem.locked && !mem.sold) {
        if (mem.kind === 'weapon') {
          const curLv = this.relicLevels[mem.id] || 0
          if (curLv >= LIMITS.MAX_WEAPON_LV || (curLv === 0 && !canNewWeapon)) continue
        }
        next[i] = { ...mem }
        usedIds.add(mem.id)
        if (mem.kind === 'supply' && (mem.supplyKind === 'heal' || mem.supplyKind === 'fullheal')) {
          hasHealSupply = true
        }
      }
    }

    // 若本次为「异界代价商铺」，至少刷出 2 张双刃剑契约/真赌狗卡
    if (this.isPactShop) {
      let pactCount = next.filter((it) => it && it.kind === 'pact').length
      const availPacts = PACT_CARDS.filter((pc) => !this.pacts.has(pc.id) && !usedIds.has(pc.id))
      for (let i = 0; i < shopSlots && pactCount < 2 && availPacts.length > 0; i++) {
        if (next[i]) continue
        const pickIdx = Math.floor(rng.next() * availPacts.length)
        const pc = availPacts.splice(pickIdx, 1)[0]
        next[i] = {
          kind: 'pact',
          id: pc.id,
          icon: pc.icon,
          tier: 'gold',
          catLabel: '异界契约',
          name: pc.name,
          desc: pc.desc,
          pactDownside: pc.downside,
          hookBadge: `代价：${pc.downside}`,
          price: Math.round(pc.price * priceScale),
          sold: false,
          locked: false
        }
        usedIds.add(pc.id)
        pactCount++
      }
    }

    for (let i = 0; i < shopSlots; i++) {
      if (next[i]) continue
      let item: ShopItemState | null = null
      let tries = 0
      while (!item && tries < LIMITS.MAX_RETRY_GUARD) {
        tries++
        const roll = rng.next()
        if (i === 0 || roll < 0.44) {
          // 武装卡：严格遵守 6 槽上限与孤星独行锁槽，按稀有度拉开基础价差 (蓝 45 / 紫 75 / 金 125)
          const avail = WEAPONS.filter((w) => {
            if (!isWeaponAvailableForRun(w, Boolean(this.daily))) return false
            const lv = this.relicLevels[w.id] || 0
            if (lv >= LIMITS.MAX_WEAPON_LV) return false
            if (lv === 0 && !canNewWeapon) return false
            return !usedIds.has(w.id)
          })
          if (avail.length > 0) {
            const weighted = avail.map((w) => ({
              item: w,
              weight: this.getWeaponRollWeight(w, this.relicLevels[w.id] || 0, synCounts)
            }))
            const w = this.pickWeighted(weighted, rng)
            if (w) {
              const lv = this.relicLevels[w.id] || 0
              const base = w.rarity === 'legendary' ? 125 : w.rarity === 'epic' ? 75 : 45
              item = {
                kind: 'weapon',
                id: w.id,
                icon: w.id,
                tier: w.rarity === 'legendary' ? 'gold' : w.rarity === 'epic' ? 'purple' : 'blue',
                catLabel: lv === 0 ? '新武装' : `升至 ${lv + 1} 级`,
                name: w.name,
                desc: w.lvDesc[lv],
                tags: [...w.tags],
                hookBadge: this.computeWeaponHookBadge(w, lv, synCounts),
                price: Math.round((base + lv * 14) * priceScale * (this.dailyRuleId === 'minimalist' && lv > 0 ? 0.70 : 1)),
                sold: false,
                locked: false
              }
            }
          }
        } else if (roll < 0.80) {
          // 器材卡
          const avail = GEAR_CARDS.filter((g) => !usedIds.has(g.id))
          if (avail.length > 0) {
            const g = avail[Math.floor(rng.next() * avail.length)]
            item = {
              kind: 'gear',
              id: g.id,
              icon: g.icon,
              tier: g.tier,
              catLabel: `秘宝·${TIER_LABEL[g.tier]}`,
              name: g.name,
              desc: g.desc,
              stat: g.stat,
              val: g.val,
              price: Math.round(g.basePrice * priceScale),
              sold: false,
              locked: false
            }
          }
        } else {
          // 补给卡（每间商店最多刷出 1 件一次性回血补给）
          const avail = SUPPLY_CARDS.filter((s) => {
            if (usedIds.has(s.id)) return false
            if (hasHealSupply && (s.kind === 'heal' || s.kind === 'fullheal')) return false
            return true
          })
          if (avail.length > 0) {
            const s = avail[Math.floor(rng.next() * avail.length)]
            if (s.kind === 'heal' || s.kind === 'fullheal') hasHealSupply = true
            item = {
              kind: 'supply',
              id: s.id,
              icon: s.icon,
              tier: s.tier,
              catLabel: '现场补给',
              name: s.name,
              desc: s.desc,
              supplyKind: s.kind,
              val: s.val,
              price: Math.round(s.basePrice * priceScale),
              sold: false,
              locked: false
            }
          }
        }
      }
      // 修复「槽位空置」Bug：若某格抽空，强制补足高价合法强化器材或非重复补给，确保 4 格满载
      if (!item) {
        const fallbackGear =
          GEAR_CARDS.find((g) => !usedIds.has(g.id)) ||
          GEAR_CARDS[Math.floor(rng.next() * GEAR_CARDS.length)]
        item = {
          kind: 'gear',
          id: fallbackGear.id,
          icon: fallbackGear.icon,
          tier: fallbackGear.tier,
          catLabel: `秘宝·${TIER_LABEL[fallbackGear.tier]}`,
          name: fallbackGear.name,
          desc: fallbackGear.desc,
          stat: fallbackGear.stat,
          val: fallbackGear.val,
          price: Math.round(fallbackGear.basePrice * priceScale),
          sold: false,
          locked: false
        }
      }
      usedIds.add(item.id)
      next[i] = item
    }
    this.shopItems = next
  }

  // ============ 关卡进入与流转 ============

  private getStageTemplate(stageNum: number): StageTemplate {
    return buildChapterStageTemplate(this.chapterId, stageNum)
  }

  private enterStage(stageNum: number): void {
    this.clearStageEntities()
    const rng = this.getRng('stage')
    this.stageNum = stageNum
    this.stageDef = this.getStageTemplate(stageNum)
    if (this.dailyRuleId === 'boss_hunt' && stageNum === 5 && !this.stageDef.bossType) {
      this.stageDef = {
        ...this.stageDef,
        name: `强化首领 · ${this.stageDef.name}`,
        isEliteWave: false,
        bossType: 'midboss',
        vanguardDuration: 10
      }
    }
    this.sceneDef = getSceneById(this.chapterId)
    this.pillars = this.stageDef.pillars
    this.gimmickZones.length = 0
    this.gimmickCd = 4.0
    this.heatStormTimer = 0
    this.inStarlightRing = false
    this.inArcaneRune = false
    this.stagePhase = 'combat'
    this.pendingStageClear = false
    this.bossSpawned = false
    this.bossEntity = null
    this.pendingSecondBoss = this.stageDef.secondBossType || null
    this.shopEntity = null
    this.clearWave = null
    this.magnetPityDone = false
    this.finaleClimaxSpawned = false
    this.comboStreak = 0
    this.stageTookDamage = false
    this.feverTimer = 0
    this.shopRefreshCount = 0
    this.isPactShop = false
    this.tideGroupIdx = Math.floor(rng.next() * 4)
    this.tideTimer = 10 + rng.next() * 4

    this.endlessBossTimer = this.dailyRuleId === 'endless_outpost' ? 60 : 45
    this.stageTimer = this.stageDef.bossType ? 0 : this.dailyRuleId === 'horde_pressure' ? 65 : this.stageDef.duration || 80
    this.vanguardTimer = this.stageDef.bossType ? this.stageDef.vanguardDuration || 12 : 0
    this.spawnCd = 0.5
    this.hazardCd = 3.2

    // 恢复上一关星界盲盒扣除的临时最大生命惩罚
    if (this.starBoxHpPenaltyAmt > 0) {
      this.player.maxHp += this.starBoxHpPenaltyAmt
      this.player.hp = Math.min(this.player.maxHp, this.player.hp + this.starBoxHpPenaltyAmt)
      this.starBoxHpPenaltyAmt = 0
    }

    // 双面硬币（代价商铺真赌狗）：50% 本关全伤 +50%；50% 本关承伤 +40% 且移速 -15%
    if (this.pacts.has('pact_two_coin')) {
      this.stageCoinFlipMode = rng.next() < 0.5 ? 'dmg' : 'cursed'
      this.addFloatText(
        WORLD.CENTER_X,
        WORLD.CENTER_Y - 44,
        this.stageCoinFlipMode === 'dmg' ? '双面硬币【正面】：本关全伤 +50%！' : '双面硬币【反面】：承伤 +40% · 移速 -15%！',
        this.stageCoinFlipMode === 'dmg' ? 0xfde047 : 0xf43f5e,
        1.15
      )
    } else {
      this.stageCoinFlipMode = 'none'
    }

    // 商店补给「星能超频试剂」生效
    if ((this.gearBonuses.nextOverclockSec || 0) > 0) {
      this.stageOverclockTimer = this.gearBonuses.nextOverclockSec || 0
      this.gearBonuses.nextOverclockSec = 0
    } else {
      this.stageOverclockTimer = 0
    }

    // 玩家归位 + 清空武器拖尾（杜绝切关残影连线）+ 护盾补充（跨关完整保留大招剩余冷却）
    this.player.x = WORLD.CENTER_X
    this.player.y = WORLD.CENTER_Y
    this.player.vx = 0
    this.player.vy = 0
    this.player.weaponTrail.length = 0
    this.player.weaponTimer = 0
    this.player.ultSpinTimer = 0
    this.player.anonOverclockTimer = 0
    this.player.anonDeflectBuffTimer = 0
    this.player.invuln = 1.0
    const aegisShield = (this.boons.aegis || 0) * 22
    const charBaseShield = CHARS[this.player.charId].shield + this.talentBonuses.shieldFlat
    this.setShieldAtLeast(charBaseShield + aegisShield)
    if (this.dailyRuleId === 'shield_bastion') {
      this.setShieldAtLeast(Math.round(this.player.maxHp * 0.40))
    }
    if (this.gearBonuses.nextTempShield > 0) {
      this.addShield(this.gearBonuses.nextTempShield)
      this.gearBonuses.nextTempShield = 0
    }
    this.clampShield()

    // 刷出 1~2 座可破坏过载监听音箱 + 舞台追光区
    this.spawnStageInteractables(rng)

    // 开场场外红叉预警一批怪（受全局同屏硬上限与潮汐方位约束）
    const initCount = Math.min(this.stageDef.initBatch, this.getMaxActiveEnemies())
    for (let i = 0; i < initCount; i++) {
      this.queueEnemyOutsideBoundary(false, false, rng)
    }

    // BGM 切换 + 预热当前章节贴图
    const isBossOrAbyss = Boolean(this.stageDef.bossType) || stageNum > 15
    this.audio.setBgmScene(isBossOrAbyss ? 'boss' : 'battle')
    this.hooks.onPrewarmScene(this.chapterId)

    this.setState('playing')
    this.persistSave(false)
    this.hooks.onBanner(
      `第 ${stageNum} 关 · ${this.stageDef.name}`,
      `${this.sceneDef.act} · ${this.sceneDef.name}`,
      this.stageDef.bossType ? 'boss' : 'normal'
    )
    this.emitHud()
  }

  private spawnStageInteractables(rng: SeededRng): void {
    this.speakers = []
    const count = this.stageNum >= 4 ? 2 : 1
    for (let i = 0; i < count; i++) {
      const pos = this.pickSafeArenaPoint(240, rng)
      const hp = Math.round(115 + this.stageNum * 32)
      this.speakers.push({
        id: this.speakerIdSeq++,
        x: pos.x,
        y: pos.y,
        r: 22,
        hp,
        maxHp: hp,
        flash: 0
      })
    }

    const fPos = this.pickSafeArenaPoint(220, rng)
    const ang = rng.next() * Math.PI * 2
    this.feverZone = {
      x: fPos.x,
      y: fPos.y,
      vx: Math.cos(ang) * 44,
      vy: Math.sin(ang) * 44,
      r: 78,
      progress: 0,
      active: true,
      respawnCd: 0
    }
  }

  private pickSafeArenaPoint(minPlayerDist: number, rng: SeededRng = this.getRng('combat')): { x: number; y: number } {
    for (let t = 0; t < LIMITS.MAX_RETRY_GUARD; t++) {
      const x = WORLD.PLAY_MIN_X + 140 + rng.next() * (WORLD.PLAY_W - 280)
      const y = WORLD.PLAY_MIN_Y + 120 + rng.next() * (WORLD.PLAY_H - 240)
      if (Math.hypot(x - this.player.x, y - this.player.y) < minPlayerDist) continue
      if (this.collidesPillar(x, y, 32)) continue
      return { x, y }
    }
    return { x: WORLD.CENTER_X + 260, y: WORLD.CENTER_Y }
  }

  // ============ 每帧更新（主循环核心，带延迟过关防御） ============

  step(rawDt: number, viewW: number, viewH: number): void {
    this.withDailyRng(() => this.stepInternal(rawDt, viewW, viewH))
  }

  private stepInternal(rawDt: number, viewW: number, viewH: number): void {
    const baseDt = Math.min(0.05, Math.max(0.001, rawDt))
    let dt = baseDt
    if (this.bulletTimeTimer > 0) {
      this.bulletTimeTimer = Math.max(0, this.bulletTimeTimer - baseDt)
      dt = baseDt * 0.35
    }
    this.elapsed += dt
    this.audio.updateFades(baseDt)

    if (this.state === 'title') {
      this.updateCamera(viewW, viewH)
      return
    }
    if (this.state !== 'playing') {
      this.updateCamera(viewW, viewH)
      return
    }

    if (this.hitstopCd > 0) this.hitstopCd = Math.max(0, this.hitstopCd - baseDt)
    this.camKickX *= Math.pow(0.0008, baseDt)
    this.camKickY *= Math.pow(0.0008, baseDt)
    if (Math.abs(this.camKickX) < 0.1) this.camKickX = 0
    if (Math.abs(this.camKickY) < 0.1) this.camKickY = 0

    if (this.hitstop > 0) {
      this.hitstop = Math.max(0, this.hitstop - baseDt)
      this.updateCamera(viewW, viewH)
      return
    }

    this.runElapsed += dt
    if (this.clutchSpeechCd > 0) this.clutchSpeechCd = Math.max(0, this.clutchSpeechCd - dt)
    if (this.shake > 0) this.shake = Math.max(0, this.shake - dt * 36)
    if (this.hurtVignette > 0) this.hurtVignette = Math.max(0, this.hurtVignette - dt * 1.9)
    if (this.feverTimer > 0) {
      this.feverTimer = Math.max(0, this.feverTimer - dt)
      if (this.feverTimer <= 0) {
        this.feverGauge = 0
        if (this.stagePhase === 'combat') {
          const isBossOrAbyss = Boolean(this.stageDef.bossType) || this.stageNum > 15
          this.audio.setBgmScene(isBossOrAbyss ? 'boss' : 'battle')
        }
      }
    }
    if (this.stageOverclockTimer > 0) this.stageOverclockTimer = Math.max(0, this.stageOverclockTimer - dt)
    if (this.perfectDodgeCd > 0) this.perfectDodgeCd = Math.max(0, this.perfectDodgeCd - baseDt)
    if (this.dashAfterBuffTimer > 0) this.dashAfterBuffTimer = Math.max(0, this.dashAfterBuffTimer - dt)
    if (this.critEchoTimer > 0) this.critEchoTimer = Math.max(0, this.critEchoTimer - dt)
    if (this.comboLingerTimer > 0) this.comboLingerTimer = Math.max(0, this.comboLingerTimer - dt)
    if (this.anonDeflectCounterCd > 0) this.anonDeflectCounterCd = Math.max(0, this.anonDeflectCounterCd - dt)
    if (this.starbladeSplitCd > 0) this.starbladeSplitCd = Math.max(0, this.starbladeSplitCd - dt)
    if (this.thornReboundCd > 0) this.thornReboundCd = Math.max(0, this.thornReboundCd - dt)
    if (this.shakeBlockTimer > 0) this.shakeBlockTimer = Math.max(0, this.shakeBlockTimer - dt)

    // 1. 重建空间哈希网格（O(N) 碰撞基石）
    this.enemyGrid.rebuild(this.enemies)

    if (debugState.flags.infiniteUlt) {
      this.player.ultCdRemain = 0
      this.player.energy = 100
    }

    // 2. 更新玩家移动、闪避与受击/回复
    this.updatePlayer(dt)

    if (this.stagePhase === 'combat') {
      this.withDailyRng(() => this.updateStageTimersAndSpawns(dt), 'spawn')
      this.updateChapterGimmick(dt)
      this.updateInteractables(dt)
      this.updatePlayerCombat(dt)
      this.updateAutonomousWeapons(dt)
      for (let i = this.pendingBloodWaves.length - 1; i >= 0; i--) {
        const w = this.pendingBloodWaves[i]
        w.delay -= dt
        if (w.delay <= 0) {
          this.blasts.push({ x: w.x, y: w.y, r: w.radius, color: 0xf43f5e, life: 0.36, maxLife: 0.36, rune: true })
          this.hitBloodWave(w.x, w.y, w.radius, w.dmg, 'crimson_core', false)
          this.pendingBloodWaves.splice(i, 1)
        }
      }
      if (this.pacts.has('pact_burn_life')) {
        this.burnLifeTimer += dt
        if (this.burnLifeTimer >= 8) {
          this.burnLifeTimer = 0
          const drain = Math.min(this.player.hp - 1, Math.floor(this.player.hp * 0.04))
          if (drain > 0) {
            this.player.hp -= drain
            this.addFloatText(this.player.x, this.player.y - 28, `折寿 -${drain}`, 0xf43f5e, 0.95)
          }
        }
      }
      if (this.stageNum >= 21 || this.dailyRuleId === 'endless_outpost') {
        this.endlessBossTimer -= dt
        if (this.endlessBossTimer <= 0) {
          this.endlessBossTimer = this.dailyRuleId === 'endless_outpost' ? 60 : 45
          this.gimmickZones.push({ x: WORLD.CENTER_X, y: WORLD.CENTER_Y, r: 190, color: 0xf43f5e, kind: 'endless_boss_warning', life: 2, maxLife: 2 })
          this.hooks.onBanner('高危异界首领正在降临！', '无尽裂隙 · 强化首领空降', 'boss')
          const boss = this.spawnEnemyAt('void_seraph', WORLD.CENTER_X, WORLD.CENTER_Y - 120, true, false, true)
          if (boss) {
            boss.hp = Math.round(boss.hp * 1.45)
            boss.maxHp = boss.hp
            if (this.dailyRuleId === 'endless_outpost') {
              // 每日空降首领只是限时增援：不能顶掉本关真正的首领，也不能击杀即过关
              boss.isOutpostBoss = true
            } else {
              this.bossEntity = boss
            }
          }
        }
      } else {
        this.endlessBossTimer = 45
      }
      this.updateSynergyTickers(dt)
      this.updateEnemies(dt)
      this.updateProjectiles(dt)
      this.updateZonesAndBeams(dt)
      this.updateDrops(dt)

      // 关键修复：所有遍历结束后再延迟结算过关，杜绝 Stage 5 同步清数组卡死！
      if (this.pendingStageClear) {
        this.pendingStageClear = false
        this.executeStageClear()
      }
    } else if (this.stagePhase === 'clearing') {
      this.updateClearingPhase(dt)
    } else if (this.stagePhase === 'intermission') {
      this.updateIntermissionPhase(dt)
    }

    this.updateVfx(dt)
    this.updateCamera(viewW, viewH)

    this.hudThrottle -= dt
    if (this.hudThrottle <= 0) {
      this.hudThrottle = 0.08
      this.emitHud()
    }
  }

  private updateClearingPhase(dt: number): void {
    this.clearWaveTimer -= dt
    if (this.clearWave) {
      this.clearWave.life = Math.max(0, this.clearWave.life - dt)
      this.clearWave.r += dt * 1300
    }
    if (this.clearWaveTimer <= 0) {
      const meta = getStageMeta(this.chapterId)
      const nextMeta = meta.nextChapterId ? getStageMeta(meta.nextChapterId) : undefined
      const nextChLabel = nextMeta ? `第 ${nextMeta.index} 幕 · ${nextMeta.name}` : undefined
      const unlockHeroName = meta.unlockHeroId ? CHARS[meta.unlockHeroId]?.name : undefined
      const allowChapterClearUnlock = this.mode === 'normal' && this.stageNum === 15 && !debugState.isDebugRun && !this.daily
      const newlyUnlocked = debugState.isDebugRun || this.daily
        ? []
        : progression.recordStageReached(
            this.chapterId,
            this.stageNum,
            allowChapterClearUnlock ? this.computeGrade(true) : undefined,
            meta.unlockHeroId,
            meta.nextChapterId,
            nextChLabel,
            unlockHeroName,
            allowChapterClearUnlock
          )
      if (this.stageNum === 15 && this.mode === 'normal' && !this.daily) {
        this.persistSave(true)
        this.setState('milestone')
        this.hooks.onOpenMilestone(15, this.score, this.kills, meta.name, newlyUnlocked)
      } else if (this.stageNum === 20 && this.mode === 'hard' && !this.daily) {
        this.persistSave(true)
        this.setState('milestone')
        this.hooks.onOpenMilestone(20, this.score, this.kills, meta.name, [])
      } else {
        this.enterIntermission()
      }
    }
  }

  private enterIntermission(forcePact?: boolean): void {
    // 从里程碑弹窗（第 15 / 20 关通关）步入幕间时，state 仍是 milestone；
    // 不切回 playing 会导致弹窗不关闭、step() 提前返回、商店光圈永远无法交互。
    if (this.state !== 'playing') this.setState('playing')
    this.stagePhase = 'intermission'
    this.clearWave = null

    // 星界盲盒（代价商铺真赌狗）：过关随机 1 件武装 +1 级，强制扣 35% 金币，25% 概率下关最大生命 -15%
    let starBoxNote = ''
    if (this.pacts.has('pact_star_box') && this.relics.length > 0) {
      const upgradable = this.relics.filter((r) => r.lv < LIMITS.MAX_WEAPON_LV)
      if (upgradable.length > 0) {
        const pick = upgradable[Math.floor(Math.random() * upgradable.length)]
        pick.lv = Math.min(LIMITS.MAX_WEAPON_LV, pick.lv + 1)
        this.rebuildRelicLevels()
        const costGold = Math.floor(this.gold * 0.35)
        this.gold = Math.max(0, this.gold - costGold)
        const wName = findWeapon(pick.id)?.name || pick.id
        let hpCurseText = ''
        if (Math.random() < 0.25) {
          const penalty = Math.max(10, Math.round(this.player.maxHp * 0.15))
          this.starBoxHpPenaltyAmt = penalty
          this.player.maxHp = Math.max(30, this.player.maxHp - penalty)
          this.player.hp = Math.min(this.player.hp, this.player.maxHp)
          this.clampShield()
          hpCurseText = `，厄运最大生命 -15%`
        }
        starBoxNote = ` | 星界盲盒：${wName}→Lv.${pick.lv} (-${costGold}金${hpCurseText})`
      }
    }

    // 异界代价商铺概率：常规 20%，第 5 / 10 关及无尽每 5 关 35%
    const pactChance = this.stageNum === 5 || this.stageNum === 10 || (this.stageNum > 15 && this.stageNum % 5 === 0) ? 0.35 : 0.20
    const hasUnboughtPact = PACT_CARDS.some((pc) => !this.pacts.has(pc.id))
    this.isPactShop = hasUnboughtPact && (forcePact !== undefined ? forcePact : this.dailyRuleId === 'red_market' ? true : Math.random() < pactChance)

    this.shopEntity = {
      x: WORLD.CENTER_X,
      y: WORLD.CENTER_Y,
      dropY: -360,
      landed: false,
      bounceScaleY: 1,
      beamLife: 0.7,
      isPact: this.isPactShop
    }
    // 进入新一关商店时重置单间阶梯刷新计数，并发放过关固定赏金 (10 + stageNum * 2)
    this.shopRefreshCount = 0
    const appearanceFee = Math.round((10 + this.stageNum * 2) * earlyStageGoldMul(this.stageNum, this.mode))
    this.gold += appearanceFee
    this.rollShopItems(false)
    this.audio.setBgmScene('shop')
    this.audio.shopDrop()
    this.persistSave(true)
    this.hooks.onBanner(
      this.isPactShop ? `异界代价商铺降临！赏金 +${appearanceFee} 金币` : `幕间整备 · 探索赏金 +${appearanceFee} 金币`,
      `${this.isPactShop ? '暗红金契约商铺已开启，高风险高回报' : '前往中央光圈访问裂隙秘宝商铺'}${starBoxNote}`,
      this.isPactShop ? 'boss' : 'clear'
    )
    this.emitHud()
  }

  private updateIntermissionPhase(dt: number): void {
    const se = this.shopEntity
    if (!se) return
    if (!se.landed) {
      se.dropY = Math.min(0, se.dropY + dt * 1350)
      if (se.dropY >= 0) {
        se.landed = true
        se.bounceScaleY = 0.72
        // 商店落地仅保留粒子反馈，不再触发震屏
        this.addParticles(se.x, se.y + 12, 0xf59e0b, 16, 170)
      }
    } else if (se.bounceScaleY < 1) {
      se.bounceScaleY = Math.min(1, se.bounceScaleY + dt * 2.4)
    }
    if (se.beamLife > 0) se.beamLife = Math.max(0, se.beamLife - dt)

    // 玩家踏入中央商店光圈自动弹出效果器商店
    const d = Math.hypot(this.player.x - se.x, this.player.y - se.y)
    if (se.landed && d < 78 && this.state === 'playing') {
      this.openIntermissionShopPanel()
    }
  }

  private executeStageClear(): void {
    this.stagePhase = 'clearing'
    this.clearWaveTimer = 1.15
    this.clearWave = { x: this.player.x, y: this.player.y, r: 40, life: 1.1, maxLife: 1.1 }
    // 过关清场不再地震；高价值反馈由通关横幅承担
    this.audio.stageClear()

    // 过关立即清空敌群、弹幕与未捡掉落物（硬核捡取机制）
    this.enemyPool.releaseAll(this.enemies)
    this.projPool.releaseAll(this.projectiles)
    this.gemPool.releaseAll(this.xpGems)
    this.coinPool.releaseAll(this.goldCoins)
    this.spawnRifts.length = 0
    this.hazards.length = 0
    this.pickups.length = 0
    this.bossEntity = null

    // 过关微幅整备回血（12% 最大生命）+ 过关星辉结晶奖励（严格受 isDebugRun 隔离）
    const emberGain = eternalEmberGain(this.boons.b_eternal_ember || 0)
    if (emberGain > 0) {
      this.player.maxHp += emberGain
      this.player.hp += emberGain
    }
    const healAmt = Math.max(8, Math.round(this.player.maxHp * 0.12))
    this.healPlayer(healAmt, true)
    const chMeta = getStageMeta(this.chapterId)
    const clearCrystalsRaw = Math.max(1, Math.round((this.stageNum >= 5 ? 2 : 1) * chMeta.crystalMul * (1 + this.talentBonuses.crystalBonusPct)))
    const clearCrystals = this.awardRunCrystals(clearCrystalsRaw)

    if (!this.stageTookDamage) {
      const heroMeta = getHeroMeta(this.player.charId)
      if (heroMeta.speechLines.noHitClear) {
        this.hooks.onSpeechBubble?.(heroMeta.speechLines.noHitClear, heroMeta.accentColor)
      }
    }

    const cryNote = clearCrystals > 0 ? ` · 星辉结晶 +${clearCrystals}` : ''
    this.hooks.onBanner(`第 ${this.stageNum} 关 通关！`, `星域净化完成 · 生命 +${healAmt}${cryNote}`, 'clear')
    this.emitHud()
  }

  // ============ 玩家更新与攻击 ============

  private getMoveInput(): { x: number; y: number } {
    let x = this.joyVec.x
    let y = this.joyVec.y
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) x -= 1
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) x += 1
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) y -= 1
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) y += 1
    const len = Math.hypot(x, y)
    if (len > 1) {
      x /= len
      y /= len
    }
    return { x, y }
  }

  private updatePlayer(dt: number): void {
    const p = this.player
    if (p.invuln > 0) p.invuln = Math.max(0, p.invuln - dt)
    if (p.hurtTimer > 0) p.hurtTimer = Math.max(0, p.hurtTimer - dt)
    if (p.dashCd > 0) p.dashCd = Math.max(0, p.dashCd - dt)
    if (p.attackAnimTimer > 0) p.attackAnimTimer = Math.max(0, p.attackAnimTimer - dt)
    if (p.weaponTimer > 0) p.weaponTimer = Math.max(0, p.weaponTimer - dt)
    if (p.bowRecoil > 0) p.bowRecoil = Math.max(0, p.bowRecoil - dt)
    if (p.bowAura > 0) p.bowAura = Math.max(0, p.bowAura - dt)
    if (p.staffLift > 0) p.staffLift = Math.max(0, p.staffLift - dt)
    if (p.anonOverclockTimer > 0) {
      p.anonOverclockTimer = Math.max(0, p.anonOverclockTimer - dt)
      if (this.ghosts.length < 7 && Math.random() < 0.45) {
        this.ghosts.push({ charId: p.charId, x: p.x, y: p.y, facing: p.facing, life: 0.24, maxLife: 0.24 })
      }
    }
    if (p.anonDeflectBuffTimer > 0) p.anonDeflectBuffTimer = Math.max(0, p.anonDeflectBuffTimer - dt)
    if (p.mutsumiUltBowTimer > 0) p.mutsumiUltBowTimer = Math.max(0, p.mutsumiUltBowTimer - dt)
    if (p.sakikoUltTimer > 0) p.sakikoUltTimer = Math.max(0, p.sakikoUltTimer - dt)
    p.pianoOrbitAng += dt * (p.sakikoUltTimer > 0 ? 7.5 : 2.1)

    // 纯时间制大招倒计时（仅战斗中倒数，进商店/暂停冻结，跨关完整继承）+ 稀缺低频回血（每 10 秒 3×层数，最高 2 层）
    if (this.stagePhase === 'combat') {
      if (p.ultCdRemain > 0) {
        const wasPositive = p.ultCdRemain > 0
        p.ultCdRemain = Math.max(0, p.ultCdRemain - dt)
        if (wasPositive && p.ultCdRemain <= 0) {
          this.audio.ultReady()
          this.addFloatText(p.x, p.y - 34, '大招就绪！', 0xfde047, 1.25)
        }
      }
      p.energy = p.ultCdRemain <= 0 ? 100 : Math.floor((1 - p.ultCdRemain / Math.max(1, p.ultMaxCd)) * 100)

      const regenStacks = Math.min(LIMITS.MAX_REGEN_STACKS, this.boons.regen || 0)
      if (regenStacks > 0) {
        p.regenTimer -= dt
        if (p.regenTimer <= 0) {
          p.regenTimer = 10.0
          this.healPlayer(regenStacks * 3, false)
        }
      }
    }

    // 极限闪避检测：闪避无敌帧擦弹或贴怪躲避（边缘 <= 28px，内置 2.5s CD）
    if (p.dashTimer > 0) {
      this.checkPerfectDodgeGraze()
    }

    // 移动 / 冲刺
    if (p.dashTimer > 0) {
      p.dashTimer = Math.max(0, p.dashTimer - dt)
      p.vx = p.dashVx
      p.vy = p.dashVy
      if (this.ghosts.length < 6) {
        this.ghosts.push({ charId: p.charId, x: p.x, y: p.y, facing: p.facing, life: 0.22, maxLife: 0.22 })
      }
    } else {
      const mv = this.getMoveInput()
      const spd = this.getMoveSpeed()
      p.vx = mv.x * spd
      p.vy = mv.y * spd
    }

    const nx = p.x + p.vx * dt
    const ny = p.y + p.vy * dt
    if (!this.collidesPillar(nx, p.y, p.r)) p.x = nx
    if (!this.collidesPillar(p.x, ny, p.r)) p.y = ny

    // 严格限制在实景舞台区域内
    p.x = Math.max(WORLD.PLAY_MIN_X + p.r, Math.min(WORLD.PLAY_MAX_X - p.r, p.x))
    p.y = Math.max(WORLD.PLAY_MIN_Y + p.r, Math.min(WORLD.PLAY_MAX_Y - p.r, p.y))

    const moveSpd = Math.hypot(p.vx, p.vy)
    if (moveSpd > 12) {
      p.walkPhase += dt * 12
      if (Math.abs(p.vx) > 8) p.facing = p.vx >= 0 ? 1 : -1
    }

    // 同步主角精灵动画状态机
    if (p.dashTimer > 0) {
      p.animState = 'dash'
    } else if (p.attackAnimTimer > 0 || p.ultSpinTimer > 0) {
      p.animState = 'attack'
    } else if (moveSpd > 14) {
      p.animState = 'run'
    } else {
      p.animState = 'idle'
    }

    // 爱音大剑拖尾衰减
    for (let i = p.weaponTrail.length - 1; i >= 0; i--) {
      p.weaponTrail[i].life -= dt
      if (p.weaponTrail[i].life <= 0) p.weaponTrail.splice(i, 1)
    }

    // 寻找锁定目标（优先离玩家最近的怪或可破坏音箱）
    this.lockedTarget = this.findNearestEnemy(p.x, p.y, CHARS[p.charId].autoRange + 140)
    if (this.lockedTarget) {
      p.aim = Math.atan2(this.lockedTarget.y - p.y, this.lockedTarget.x - p.x)
    } else if (Math.hypot(p.vx, p.vy) > 15) {
      p.aim = Math.atan2(p.vy, p.vx)
    }
  }

  private updatePlayerCombat(dt: number): void {
    const p = this.player

    // 爱音大招巨剑旋风持续伤害
    if (p.ultSpinTimer > 0) {
      p.ultSpinTimer = Math.max(0, p.ultSpinTimer - dt)
      p.aim += dt * 16
      p.weaponTrail.push({ x: p.x, y: p.y, ang: p.aim, scale: 2.5, life: 0.16, maxLife: 0.16 })
      p.ultSpinTick -= dt
      if (p.ultSpinTick <= 0) {
        p.ultSpinTick = 0.12
        const dmg = 42 * this.getDmgMul()
        const rad = 195 * this.getReachMul()
        this.deflectEnemyBullets(p.x, p.y, rad)
        const cands = this.enemyGrid.query(p.x, p.y, rad)
        for (const e of cands) {
          if (e.hp <= 0) continue
          if (Math.hypot(e.x - p.x, e.y - p.y) <= rad + e.r) {
            this.damageEnemy(e, dmg, 'ult', Math.random() < this.getCritChance(), 140)
          }
        }
        this.damageSpeakersInRadius(p.x, p.y, rad, dmg)
      }
      return
    }

    p.atkCd -= dt
    if (p.charId === 'mutsumi') {
      const interval = this.getPrimaryInterval()
      p.bowDraw = Math.max(0, Math.min(1, 1 - p.atkCd / Math.max(0.08, interval)))
    }

    if (p.atkCd > 0) return

    // 只有在范围内有敌怪或过载音箱时才自动释放普攻
    const range = CHARS[p.charId].autoRange * (p.charId === 'anon' ? this.getReachMul() : 1)
    const target = this.findNearestEnemy(p.x, p.y, range + 60)
    const targetSpeaker = !target ? this.findNearestSpeaker(p.x, p.y, range + 40) : null
    if (!target && !targetSpeaker) return

    const tx = target ? target.x : targetSpeaker!.x
    const ty = target ? target.y : targetSpeaker!.y
    p.aim = Math.atan2(ty - p.y, tx - p.x)
    p.facing = Math.cos(p.aim) >= 0 ? 1 : -1
    p.attackAnimTimer = 0.28
    p.atkCd = this.getPrimaryInterval()

    if (p.charId === 'anon') {
      this.performAnonAttack()
    } else if (p.charId === 'mutsumi') {
      this.performMutsumiAttack()
    } else if (p.charId === 'sakiko') {
      this.performSakikoAttack(tx, ty)
    } else {
      this.performOtherHeroAttack(tx, ty)
    }
  }

  private consumePrimaryCritRoll(): boolean {
    if (this.player.nextPrimaryForceCrit) {
      this.player.nextPrimaryForceCrit = false
      return true
    }
    return Math.random() < this.getCritChance()
  }

  private checkPerfectDodgeGraze(): void {
    const p = this.player
    if (this.stagePhase !== 'combat' || this.perfectDodgeCd > 0) return
    let grazed = false
    const nearEnemies = this.enemyGrid.query(p.x, p.y, p.r + 72)
    for (const e of nearEnemies) {
      if (e.hp <= 0 || e.isDummy) continue
      const edgeDist = Math.hypot(e.x - p.x, e.y - p.y) - (p.r + e.r)
      if (edgeDist <= 28) {
        grazed = true
        break
      }
    }
    if (!grazed) {
      for (const pr of this.projectiles) {
        if (pr.fromPlayer) continue
        const edgeDist = Math.hypot(pr.x - p.x, pr.y - p.y) - (p.r + pr.r)
        if (edgeDist <= 28) {
          grazed = true
          break
        }
      }
    }
    if (grazed) {
      this.triggerPerfectDodge()
    }
  }

  setScreenShakeEnabled(enabled: boolean): void {
    this.screenShakeEnabled = enabled
    if (!enabled) {
      this.shake = 0
      this.camKickX = 0
      this.camKickY = 0
    }
  }

  /** 高价值震动：0.4s 全局节流，最终屏幕偏移最多 ±4px（硬上限 5px 内），不打断命中顿帧。 */
  private triggerScreenShake(amplitude: number): boolean {
    if (!this.screenShakeEnabled || this.state !== 'playing' || this.shakeBlockTimer > 0) return false
    this.shakeBlockTimer = 0.4
    this.shake = Math.max(this.shake, Math.min(8, Math.max(0, amplitude)))
    return true
  }

  private triggerMicroImpact(tier: 'light' | 'heavy', _dirX = 0, _dirY = 0): void {
    if (this.state !== 'playing') return
    if (tier === 'heavy') {
      if (this.hitstopCd <= 0) {
        this.hitstop = Math.max(this.hitstop, 0.05)
        this.hitstopCd = 0.36
      }
    } else {
      if (this.hitstopCd <= 0) {
        this.hitstop = Math.max(this.hitstop, 0.03)
        this.hitstopCd = 0.22
      }
    }
  }

  private addFeverGauge(delta: number): void {
    if (delta <= 0 || this.state !== 'playing' || this.stagePhase !== 'combat' || this.feverTimer > 0) return
    // 星能共鸣积攒速度下调 40%，让狂热回归稀缺波峰
    this.feverGauge = Math.min(100, this.feverGauge + delta * 0.6)
    if (this.feverGauge >= 100) {
      this.triggerStarFever()
    }
  }

  private triggerStarFever(): void {
    this.feverGauge = 100
    this.feverTimer = 8.0
    this.audio.feverOn()
    this.audio.setBgmScene('boss')
    const accent = CHARS[this.player.charId].accentNum
    this.blasts.push({ x: this.player.x, y: this.player.y, r: 210, color: accent, life: 0.48, maxLife: 0.48, rune: true })
    this.addFloatText(this.player.x, this.player.y - 46, '星能共鸣 · 狂热爆发！', 0xfde047, 1.45)
    this.hooks.onBanner('星能共鸣 · 狂热爆发！', '8 秒移速 +20% · 普通武装频率 +25%', 'fever')
    this.emitHud()
  }

  private triggerPerfectDodge(): void {
    const p = this.player
    this.perfectDodgeCd = 2.5
    this.bulletTimeTimer = 0.45
    p.nextPrimaryForceCrit = true
    this.audio.deflect()
    this.triggerMicroImpact('light', p.dashVx, p.dashVy)
    this.addFeverGauge(12)
    this.blasts.push({ x: p.x, y: p.y, r: 95, color: 0x67e8f9, life: 0.3, maxLife: 0.3 })
    this.addFloatText(p.x, p.y - 34, '极限闪避！', 0x67e8f9, 1.35)
    if (this.boons.ch_mirage_dash) {
      this.gold += 5 * this.boons.ch_mirage_dash
    }
    this.triggerRandomWeaponBonusFire()
    if (this.getSynergyTier('aegis') >= 4) {
      this.triggerAegis4Shockwave()
    }
  }

  private triggerAegis4Shockwave(): void {
    const p = this.player
    const rad = 240 * this.getReachMul()
    this.deflectEnemyBullets(p.x, p.y, rad)
    this.blasts.push({ x: p.x, y: p.y, r: rad, color: 0xf59e0b, life: 0.36, maxLife: 0.36, rune: true })
    const dmg = 55 * this.getWeaponDmgMul('aegis')
    for (const e of this.enemyGrid.query(p.x, p.y, rad)) {
      if (e.hp > 0 && Math.hypot(e.x - p.x, e.y - p.y) <= rad + e.r) {
        this.damageEnemy(e, dmg, 'aegis_wave', true, 320 * this.getKnockbackMul())
      }
    }
    this.addFloatText(p.x, p.y - 44, '御守反震！', 0xf59e0b, 1.1)
  }

  private triggerShieldResonanceBlast(): void {
    if (!this.hasDualEmergence('shield_resonance') || this.stagePhase !== 'combat') return
    const p = this.player
    const rad = 210 * this.getReachMul()
    this.blasts.push({ x: p.x, y: p.y, r: rad, color: 0xf59e0b, life: 0.35, maxLife: 0.35, rune: true })
    const dmg = 64 * this.getWeaponDmgMul('pulse')
    for (const e of this.enemyGrid.query(p.x, p.y, rad)) {
      if (e.hp > 0 && Math.hypot(e.x - p.x, e.y - p.y) <= rad + e.r) {
        this.damageEnemy(e, dmg, 'shield_resonance', true, 340 * this.getKnockbackMul())
      }
    }
    this.addFloatText(p.x, p.y - 38, '爆盾震鸣！', 0xfbbf24, 1.15)
  }

  private performOtherHeroAttack(tx: number, ty: number): void {
    const p = this.player
    const cid = p.charId
    const step = p.comboStep % 3
    p.comboStep++
    const reachMul = this.getReachMul()
    const dmgMul = this.getPrimaryDmgMul()
    const isCrit = this.consumePrimaryCritRoll()

    if (cid === 'tomori') {
      this.audio.shoot(step)
      const count = step === 2 ? 2 : 1
      for (let i = 0; i < count; i++) {
        const ang = p.aim + (count === 2 ? (i === 0 ? -0.18 : 0.18) : 0)
        this.spawnPlayerProjectile({
          kind: 'star',
          heroVfxKey: step === 2 ? 'tomori_vfx_1' : 'tomori_vfx_0',
          heroVfxScale: step === 2 ? 0.28 : 0.22,
          x: p.x + Math.cos(ang) * 20,
          y: p.y + Math.sin(ang) * 20,
          vx: Math.cos(ang) * 520,
          vy: Math.sin(ang) * 520,
          r: step === 2 ? 12 : 9,
          color: 0x77bbdd,
          dmg: (step === 2 ? 40 : 32) * dmgMul,
          source: 'primary',
          life: 1.3,
          pierce: 0,
          homing: true,
          explodeOnHit: step === 2,
          isCrit,
          knockback: step === 2 ? 185 : 90
        })
      }
    } else if (cid === 'soyo') {
      this.audio.chord()
      const ang = p.aim
      const apexMul = this.talentBonuses.apexUnlocked ? 1.25 : 1.0
      this.spawnPlayerProjectile({
        kind: 'crescent',
        heroVfxKey: step === 2 ? 'soyo_vfx_2' : step === 1 ? 'soyo_vfx_1' : 'soyo_vfx_0',
        heroVfxScale: (step === 2 ? 0.42 : 0.34) * reachMul * apexMul,
        x: p.x + Math.cos(ang) * 24,
        y: p.y + Math.sin(ang) * 24,
        vx: Math.cos(ang) * 490,
        vy: Math.sin(ang) * 490,
        r: (step === 2 ? 34 : 26) * reachMul * apexMul,
        color: 0xf5c26b,
        dmg: (step === 2 ? 52 : 38) * dmgMul,
        source: 'primary',
        life: 0.78,
        pierce: 6,
        isCrit,
        knockback: (step === 2 ? 290 : 220) * apexMul
      })
    } else if (cid === 'taki') {
      const reach = (step === 2 ? 160 : 134) * reachMul
      const arcHalf = 1.28
      const baseDmg = (step === 2 ? 46 : 30) * dmgMul
      this.slashes.push({
        x: p.x,
        y: p.y,
        ang: p.aim,
        reach,
        arcHalf,
        combo: step,
        color: 0xa855f7,
        life: 0.18,
        maxLife: 0.18,
        heroId: 'taki'
      })
      this.audio.slash(step)
      if (step === 2) this.deflectEnemyBullets(p.x, p.y, reach)
      for (const e of this.enemyGrid.query(p.x, p.y, reach)) {
        if (e.hp <= 0) continue
        const dx = e.x - p.x
        const dy = e.y - p.y
        if (Math.hypot(dx, dy) <= reach + e.r && Math.abs(normalizeAngle(Math.atan2(dy, dx) - p.aim)) <= arcHalf + 0.2) {
          this.damageEnemy(e, baseDmg, 'primary', isCrit, step === 2 ? 200 : 110)
        }
      }
      this.damageSpeakersInRadius(p.x, p.y, reach, baseDmg)
      if (step === 2) {
        const apexR = this.talentBonuses.apexUnlocked ? 1.25 : 1.0
        this.spawnPlayerProjectile({
          kind: 'crescent',
          heroVfxKey: 'taki_vfx_2',
          heroVfxScale: 0.36 * reachMul * apexR,
          x: p.x + Math.cos(p.aim) * 24,
          y: p.y + Math.sin(p.aim) * 24,
          vx: Math.cos(p.aim) * 640,
          vy: Math.sin(p.aim) * 640,
          r: 26 * reachMul * apexR,
          color: 0xa855f7,
          dmg: baseDmg * 0.88,
          source: 'primary',
          life: 0.65,
          pierce: 6,
          isCrit,
          knockback: 160
        })
      }
    } else if (cid === 'raana') {
      const reach = (step === 2 ? 152 : 128) * reachMul
      const arcHalf = 1.35
      const forceCrit = isCrit || (step === 2 && Math.random() < 0.45)
      const baseDmg = (step === 2 ? 42 : 29) * dmgMul
      this.slashes.push({
        x: p.x,
        y: p.y,
        ang: p.aim,
        reach,
        arcHalf,
        combo: step,
        color: 0x4ade80,
        life: 0.16,
        maxLife: 0.16,
        heroId: 'raana'
      })
      this.audio.slash(step)
      for (const e of this.enemyGrid.query(p.x, p.y, reach)) {
        if (e.hp <= 0) continue
        const dx = e.x - p.x
        const dy = e.y - p.y
        if (Math.hypot(dx, dy) <= reach + e.r && Math.abs(normalizeAngle(Math.atan2(dy, dx) - p.aim)) <= arcHalf + 0.2) {
          this.damageEnemy(e, baseDmg, 'primary', forceCrit, 125)
        }
      }
      this.damageSpeakersInRadius(p.x, p.y, reach, baseDmg)
    } else if (cid === 'uika') {
      this.audio.shoot(step)
      const ang = Math.atan2(ty - p.y, tx - p.x)
      this.spawnPlayerProjectile({
        kind: 'emeraldBeam',
        heroVfxKey: step === 0 ? 'uika_vfx_0' : 'uika_vfx_1',
        heroVfxScale: step === 2 ? 0.34 : 0.28,
        x: p.x + Math.cos(ang) * 22,
        y: p.y + Math.sin(ang) * 22,
        vx: Math.cos(ang) * 760,
        vy: Math.sin(ang) * 760,
        r: step === 2 ? 13 : 10,
        color: 0xfbbf24,
        dmg: (step === 2 ? 48 : 34) * dmgMul,
        source: 'primary',
        life: 0.92,
        pierce: 4,
        explodeOnHit: step === 2,
        isCrit,
        knockback: 120
      })
    } else if (cid === 'umiri') {
      this.audio.shoot(2)
      const ang = Math.atan2(ty - p.y, tx - p.x)
      this.spawnPlayerProjectile({
        kind: 'emeraldBeam',
        heroVfxKey: step === 0 ? 'umiri_vfx_0' : 'umiri_vfx_1',
        heroVfxScale: 0.30,
        x: p.x + Math.cos(ang) * 22,
        y: p.y + Math.sin(ang) * 22,
        vx: Math.cos(ang) * 960,
        vy: Math.sin(ang) * 960,
        r: 11,
        color: 0x2dd4bf,
        dmg: (step === 2 ? 50 : 38) * dmgMul,
        source: 'primary',
        life: 0.85,
        pierce: 3,
        appliesArmBreak: true,
        isCrit,
        knockback: 110
      })
    } else {
      // nyamu：可弹射的绯红星光球
      this.audio.shoot(step)
      const ang = p.aim
      const apexBounce = this.talentBonuses.apexUnlocked ? 1 : 0
      this.spawnPlayerProjectile({
        kind: 'star',
        heroVfxKey: 'nyamu_vfx_1',
        heroVfxScale: 0.24,
        x: p.x + Math.cos(ang) * 20,
        y: p.y + Math.sin(ang) * 20,
        vx: Math.cos(ang) * 620,
        vy: Math.sin(ang) * 620,
        r: 11,
        color: 0xf472b6,
        dmg: (step === 2 ? 40 : 31) * dmgMul,
        source: 'primary',
        life: 1.25,
        pierce: 0,
        bounces: (step === 2 ? 3 : 2) + apexBounce,
        isCrit,
        knockback: 90
      })
    }
  }

  private performAnonAttack(): void {
    const p = this.player
    const step = p.comboStep % 3
    p.comboStep++
    const reach = (step === 2 ? 158 : 138) * this.getReachMul()
    const arcHalf = step === 2 ? 1.45 : 1.31
    const baseDmg = (step === 2 ? 48 : 34) * this.getPrimaryDmgMul()
    const isCrit = this.consumePrimaryCritRoll()

    p.weaponDur = 0.22
    p.weaponTimer = 0.22
    p.weaponFrom = step === 1 ? p.aim + arcHalf : p.aim - arcHalf
    p.weaponTo = step === 1 ? p.aim - arcHalf : p.aim + arcHalf
    p.weaponTrail.push({ x: p.x, y: p.y, ang: p.aim, scale: 1.15, life: 0.18, maxLife: 0.18 })

    this.slashes.push({
      x: p.x,
      y: p.y,
      ang: p.aim,
      reach,
      arcHalf,
      combo: step,
      color: step === 2 ? 0xff2a85 : 0xff4d8d,
      life: 0.2,
      maxLife: 0.2,
      heroId: 'anon'
    })
    this.audio.slash(step)

    // 劈碎挥砍扇面内的敌方子弹（触发爱音 2.0s 疾速小爆发并反击星光剑气，不碰大招冷却）
    this.deflectEnemyBullets(p.x, p.y, reach + 14)

    const cands = this.enemyGrid.query(p.x, p.y, reach)
    for (const e of cands) {
      if (e.hp <= 0) continue
      const dx = e.x - p.x
      const dy = e.y - p.y
      const d = Math.hypot(dx, dy)
      if (d > reach + e.r) continue
      const diff = Math.abs(normalizeAngle(Math.atan2(dy, dx) - p.aim))
      if (diff <= arcHalf + 0.22) {
        this.damageEnemy(e, baseDmg, 'primary', isCrit, step === 2 ? 220 : 145)
      }
    }
    this.damageSpeakersInRadius(p.x, p.y, reach, baseDmg)

    // 第 3 段发射穿透月牙剑气（手绘 anon_vfx_2）
    if (step === 2) {
      this.spawnPlayerProjectile({
        kind: 'crescent',
        heroVfxKey: 'anon_vfx_2',
        heroVfxScale: 0.38 * this.getReachMul(),
        x: p.x + Math.cos(p.aim) * 26,
        y: p.y + Math.sin(p.aim) * 26,
        vx: Math.cos(p.aim) * 560,
        vy: Math.sin(p.aim) * 560,
        r: 30 * this.getReachMul(),
        color: 0xff4d8d,
        dmg: baseDmg * 0.92,
        source: 'primary',
        life: 0.72,
        pierce: 8,
        isCrit,
        knockback: 180
      })
    }
  }

  private performMutsumiAttack(): void {
    const p = this.player
    const step = p.comboStep % 4
    p.comboStep++
    p.bowRecoil = 0.18
    p.bowDraw = 0
    if (step === 3) p.bowAura = 0.36
    this.audio.shoot(step)

    const reachBonus = (this.boons.weapon_size || 0) + (this.boons.ch_star_amplify || 0)
    const isFan = step === 3 || p.mutsumiUltBowTimer > 0
    const count = isFan ? 3 + (reachBonus >= 2 ? 2 : 0) : 1 + (reachBonus >= 3 ? 1 : 0)
    const spread = isFan ? 0.2 : 0.08
    const baseDmg = (step === 3 ? 38 : 31) * this.getPrimaryDmgMul()
    const pierce = 2 + reachBonus
    const forceCritFirst = this.consumePrimaryCritRoll()

    for (let i = 0; i < count; i++) {
      const off = (i - (count - 1) * 0.5) * spread
      const ang = p.aim + off
      const isCrit = forceCritFirst || Math.random() < this.getCritChance()
      const apexCritPierce = this.talentBonuses.apexUnlocked && isCrit ? 1 : 0
      this.spawnPlayerProjectile({
        kind: p.mutsumiUltBowTimer > 0 ? 'emeraldBeam' : 'arrow',
        heroVfxKey: step === 3 ? 'mutsumi_vfx_2' : p.mutsumiUltBowTimer > 0 ? 'mutsumi_vfx_1' : 'mutsumi_vfx_0',
        heroVfxScale: step === 3 ? 0.30 : 0.25,
        x: p.x + Math.cos(ang) * 22,
        y: p.y + Math.sin(ang) * 22,
        vx: Math.cos(ang) * 760,
        vy: Math.sin(ang) * 760,
        r: p.mutsumiUltBowTimer > 0 ? 12 : 9,
        color: 0x22c55e,
        dmg: baseDmg,
        source: 'primary',
        life: 0.9,
        pierce: pierce + apexCritPierce,
        isCrit,
        knockback: 75
      })
    }
  }

  private performSakikoAttack(tx: number, ty: number): void {
    const p = this.player
    const step = p.comboStep % 3
    p.comboStep++
    p.staffLift = 0.28
    this.audio.chord()

    const baseDmg = (step === 2 ? 52 : 42) * this.getPrimaryDmgMul()
    const apexMul = this.talentBonuses.apexUnlocked ? 1.28 : 1.0
    const rad = (step === 2 ? 84 : 74) * this.getReachMul() * apexMul
    const isCrit = this.consumePrimaryCritRoll()

    if (step === 2) {
      // 第 3 击三连和弦音柱
      for (let k = -1; k <= 1; k++) {
        const ang = p.aim + k * 0.45
        const dist = Math.min(340, Math.hypot(tx - p.x, ty - p.y))
        const px = Math.max(WORLD.PLAY_MIN_X + 40, Math.min(WORLD.PLAY_MAX_X - 40, p.x + Math.cos(ang) * dist + k * 48))
        const py = Math.max(WORLD.PLAY_MIN_Y + 40, Math.min(WORLD.PLAY_MAX_Y - 40, p.y + Math.sin(ang) * dist))
        this.pianoZones.push({ x: px, y: py, r: rad, timer: 0.25, maxTimer: 0.25, dmg: baseDmg, isCrit })
      }
    } else {
      this.pianoZones.push({ x: tx, y: ty, r: rad, timer: 0.25, maxTimer: 0.25, dmg: baseDmg, isCrit })
    }
  }

  private pushDecal(x: number, y: number, r: number, color: number, kind: 'scorch' | 'laser' | 'slam' | 'ring', life = 4.0): void {
    if (this.decals.length >= 24) this.decals.shift()
    this.decals.push({ x, y, r, color, kind, life, maxLife: life })
  }

  private detonateSoundPillar(x: number, y: number, r: number, dmg: number, isCrit: boolean, source: string, stunSec = 0): void {
    this.soundPillars.push({ x, y, r, life: 0.34, maxLife: 0.34 })
    this.blasts.push({ x, y, r, color: 0x38bdf8, life: 0.32, maxLife: 0.32, rune: true })
    this.pushDecal(x, y, r * 0.85, 0x38bdf8, 'scorch', 4.2)
    this.addParticles(x, y, 0x7dd3fc, 10, 140)
    const cands = this.enemyGrid.query(x, y, r)
    for (const e of cands) {
      if (e.hp <= 0) continue
      if (Math.hypot(e.x - x, e.y - y) <= r + e.r) {
        if (stunSec > 0) e.stunTimer = Math.max(e.stunTimer, stunSec)
        if (this.boons.t_gravity_pull) this.pullEnemyToward(e, x, y, 32)
        this.damageEnemy(e, dmg, source, isCrit, 120 * this.getKnockbackMul(), source !== 'primary')
      }
    }
    this.damageSpeakersInRadius(x, y, r, dmg)
  }

  private pullEnemyToward(e: EnemyEntity, cx: number, cy: number, strength: number): void {
    if (e.isDummy || e.type === 'boss' || e.type === 'pale_eclipse' || e.type === 'void_seraph') return
    const dx = cx - e.x
    const dy = cy - e.y
    const d = Math.hypot(dx, dy)
    if (d > 14) {
      const pull = Math.min(d - 10, strength)
      e.x += (dx / d) * pull
      e.y += (dy / d) * pull
    }
  }

  // ============ 12 件自主武装（Lv.1~8 双阶质变 + 冷却下限 0.25s + 体积上限 2.2×） ============

  private triggerRandomWeaponBonusFire(): void {
    if (this.relics.length === 0) return
    const pick = this.relics[Math.floor(Math.random() * this.relics.length)]
    const lv = pick.lv
    switch (pick.id) {
      case 'astral_orb':
        this.fireAstralOrbs(lv)
        break
      case 'thrown_blade':
        this.fireThrownBlades(lv)
        break
      case 'prism_ricochet':
        this.firePrismRicochet(lv)
        break
      case 'orbit_swords':
        this.triggerOrbitSwordPierce(lv)
        break
      case 'arc_pedal':
        this.fireArcPedal(lv)
        break
      case 'amp_turret':
        this.fireAmpTurrets(lv)
        break
      case 'sakiko_keys':
        this.fireSakikoKeys(lv)
        break
      case 'live_ticket':
        this.fireLaserBeams(lv)
        break
      case 'spotlight_rig':
        this.fireSpotlights(lv)
        break
      default:
        this.firePulseShockwave(this.player.x, this.player.y, 175 * this.getReachMul(), 50 * this.getWeaponDmgMul('pulse'), pick.id)
        break
    }
  }

  private firePulseShockwave(x: number, y: number, r: number, dmg: number, source: string): void {
    this.blasts.push({ x, y, r, color: 0xa855f7, life: 0.35, maxLife: 0.35, rune: true })
    const kbMul = this.getKnockbackMul()
    for (const e of this.enemyGrid.query(x, y, r)) {
      if (e.hp <= 0) continue
      if (Math.hypot(e.x - x, e.y - y) <= r + e.r) {
        if (this.boons.t_gravity_pull) this.pullEnemyToward(e, x, y, 28)
        this.damageEnemy(e, dmg, source, Math.random() < this.getCritChance(), 280 * kbMul, true)
      }
    }
  }

  private fireAstralOrbs(lv: number): void {
    const p = this.player
    const scale = weaponSizeScale(lv, this.getWeaponSizeMul())
    const count = lv >= 7 ? 4 : lv >= 5 ? 3 : lv >= 3 ? 2 : 1
    const dmg = (26 + lv * 10) * this.getWeaponDmgMul('void', 'pulse')
    const spd = (440 + lv * 24) * this.getProjectileSpeedMul()
    const r = 13 * scale
    for (let i = 0; i < count; i++) {
      const target = this.findNearestEnemy(p.x, p.y, 640)
      const baseAng = target ? Math.atan2(target.y - p.y, target.x - p.x) : p.aim
      const spread = count > 1 ? (i - (count - 1) * 0.5) * 0.36 : 0
      const ang = baseAng + spread
      this.spawnPlayerProjectile({
        kind: 'astral_orb',
        spriteKey: 'astral_orb',
        weaponLv: lv,
        visualScale: scale,
        x: p.x + Math.cos(ang) * 20,
        y: p.y + Math.sin(ang) * 20,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        r,
        color: 0x38bdf8,
        dmg,
        source: 'astral_orb',
        life: 2.0,
        pierce: 0,
        homing: true,
        astralSplash: lv >= 4,
        astralSplitLv8: lv >= 8,
        isCrit: Math.random() < this.getCritChance(),
        knockback: 90 * this.getKnockbackMul()
      })
    }
  }

  private fireThrownBlades(lv: number): void {
    const p = this.player
    const scale = weaponSizeScale(lv, this.getWeaponSizeMul())
    const count = lv >= 8 ? 5 : lv >= 7 ? 4 : lv >= 5 ? 3 : lv >= 3 ? 2 : 1
    const dmg = (30 + lv * 11) * this.getWeaponDmgMul('starblade', 'rift')
    const spd = (620 + lv * 22) * this.getProjectileSpeedMul()
    const basePierce = 2 + (lv >= 2 ? 1 : 0) + (lv >= 4 ? 2 : 0) + (lv >= 6 ? 1 : 0)
    const target = this.findNearestEnemy(p.x, p.y, 660)
    const baseAng = target ? Math.atan2(target.y - p.y, target.x - p.x) : p.aim
    const spreadStep = lv >= 8 ? 0.19 : 0.16
    for (let i = 0; i < count; i++) {
      const ang = baseAng + (i - (count - 1) * 0.5) * spreadStep
      this.spawnPlayerProjectile({
        kind: 'thrown_blade',
        spriteKey: 'thrown_blade',
        weaponLv: lv,
        visualScale: scale,
        x: p.x + Math.cos(ang) * 22,
        y: p.y + Math.sin(ang) * 22,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        r: 14 * scale,
        color: 0xff4d8d,
        dmg,
        source: 'thrown_blade',
        life: lv >= 8 ? 0.62 : 0.95,
        pierce: basePierce,
        boomerang: lv >= 8,
        boomerangOriginX: p.x,
        boomerangOriginY: p.y,
        isStarbladeProj: true,
        isCrit: Math.random() < this.getCritChance(),
        knockback: 105 * this.getKnockbackMul()
      })
    }
  }

  private firePrismRicochet(lv: number): void {
    const p = this.player
    const scale = weaponSizeScale(lv, this.getWeaponSizeMul())
    const count = lv >= 6 ? 3 : lv >= 3 ? 2 : 1
    const bounces = 3 + (lv >= 2 ? 1 : 0) + (lv >= 4 ? 2 : 0) + (lv >= 7 ? 2 : 0) + (this.getSynergyTier('rift') >= 2 ? 1 : 0) + (this.boons.ch_mirror_split || 0)
    const dmg = (28 + lv * 11) * this.getWeaponDmgMul('rift', 'starblade')
    const spd = (560 + lv * 20) * this.getProjectileSpeedMul()
    const extraCrit = lv >= 4 ? 0.18 : 0
    for (let i = 0; i < count; i++) {
      const target = this.findNearestEnemy(p.x, p.y, 620)
      const baseAng = target ? Math.atan2(target.y - p.y, target.x - p.x) : p.aim
      const ang = baseAng + (count > 1 ? (i - (count - 1) * 0.5) * 0.28 : 0)
      this.spawnPlayerProjectile({
        kind: 'prism_ricochet',
        spriteKey: 'prism_ricochet',
        weaponLv: lv,
        visualScale: scale,
        x: p.x + Math.cos(ang) * 20,
        y: p.y + Math.sin(ang) * 20,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        r: 13 * scale,
        color: 0xa855f7,
        dmg,
        source: 'prism_ricochet',
        life: 1.85,
        pierce: 0,
        bounces,
        prismChainLv8: lv >= 8,
        isStarbladeProj: true,
        extraCritChance: extraCrit,
        isCrit: Math.random() < Math.min(0.98, this.getCritChance() + extraCrit),
        knockback: 85 * this.getKnockbackMul()
      })
    }
  }

  private triggerOrbitSwordPierce(lv: number): void {
    if (lv < 4 || this.orbitSwords.length === 0) return
    const idle = this.orbitSwords.find((os) => os.state === 'orbit')
    if (!idle) return
    const target = this.findNearestEnemy(idle.x, idle.y, 480)
    if (!target) return
    const ang = Math.atan2(target.y - idle.y, target.x - idle.x)
    const spd = (lv >= 8 ? 820 : 680) * this.getProjectileSpeedMul()
    idle.state = 'pierce'
    idle.targetId = target.id
    idle.ang = ang
    idle.vx = Math.cos(ang) * spd
    idle.vy = Math.sin(ang) * spd
    idle.timer = 0.44
    idle.hitSet.clear()
  }

  private fireSpotlights(lv: number): void {
    const p = this.player
    const cnt = lv >= 8 ? 4 : lv >= 6 ? 3 : lv >= 3 ? 2 : 1
    const rad = 64 * Math.min(LIMITS.MAX_WEAPON_SCALE, weaponSizeScale(lv, this.getWeaponSizeMul()) * this.getReachMul())
    const dmg = (22 + lv * 10) * this.getWeaponDmgMul('pulse', 'rift')
    for (let k = 0; k < cnt; k++) {
      if (this.spotlights.length >= 5) this.spotlights.shift()
      const t = this.enemies[Math.floor(Math.random() * this.enemies.length)]
      const sx = t ? t.x : p.x + (Math.random() - 0.5) * 300
      const sy = t ? t.y : p.y + (Math.random() - 0.5) * 220
      this.spotlights.push({ x: sx, y: sy, r: rad, life: 3.2, tick: 0.1, dmg, evolved: lv >= 4 })
    }
  }

  private fireArcPedal(lv: number): void {
    const p = this.player
    const riftBonus = this.getSynergyTier('rift') >= 2 ? 1 : 0
    const chains = (lv >= 8 ? 10 : lv >= 6 ? 8 : lv >= 4 ? 7 : 3 + lv) + riftBonus
    const dmg = (36 + lv * 11) * this.getWeaponDmgMul('rift')
    const streams = lv >= 8 ? 3 : lv >= 4 ? 2 : 1
    for (let s = 0; s < streams; s++) {
      this.fireChainLightning(p.x, p.y, chains, dmg, 'arc_pedal', lv >= 8 ? 0xfbbf24 : 0x38bdf8, lv >= 5)
    }
  }

  private fireAmpTurrets(lv: number): void {
    const p = this.player
    const baseDrones = lv >= 8 ? 4 : lv >= 6 ? 3 : lv >= 3 ? 2 : 1
    const drones = Math.min(5, baseDrones + this.getExtraSummons())
    const bounces = (lv >= 8 ? 8 : lv >= 5 ? 6 : 2 + lv) + (this.getSynergyTier('rift') >= 2 ? 1 : 0)
    const dmg = (28 + lv * 10) * this.getWeaponDmgMul('void')
    const r = 8 * weaponSizeScale(lv, this.getWeaponSizeMul()) * 0.85
    const spd = 520 * this.getProjectileSpeedMul()
    for (let d = 0; d < drones; d++) {
      const aOff = this.elapsed * 2.2 + (Math.PI * 2 * d) / drones
      const ax = p.x + Math.cos(aOff) * 52
      const ay = p.y + Math.sin(aOff) * 52 - 10
      const target = this.findNearestEnemy(ax, ay, 520)
      if (!target) continue
      const ang = Math.atan2(target.y - ay, target.x - ax)
      this.spawnPlayerProjectile({
        kind: 'note',
        x: ax,
        y: ay,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        r,
        color: 0x2dd4bf,
        dmg,
        source: 'amp_turret',
        life: 1.4,
        pierce: 0,
        bounces,
        splitOnEnd: lv >= 4,
        explodeOnHit: lv >= 8,
        isCrit: Math.random() < this.getCritChance(),
        knockback: 70 * this.getKnockbackMul()
      })
    }
  }

  private fireSakikoKeys(lv: number): void {
    const strikes = lv >= 8 ? 6 : lv >= 6 ? 4 : lv >= 4 ? 3 : lv >= 2 ? 2 : 1
    const rad = 60 * Math.min(LIMITS.MAX_WEAPON_SCALE, weaponSizeScale(lv, this.getWeaponSizeMul()) * this.getReachMul())
    const dmg = (66 + lv * 14) * this.getWeaponDmgMul('rift', 'pulse')
    const pool = [...this.enemies].sort((a, b) => b.hp - a.hp)
    for (let i = 0; i < strikes; i++) {
      const t = pool[i % Math.max(1, pool.length)]
      if (!t) break
      this.detonateSoundPillar(
        t.x,
        t.y,
        rad,
        dmg,
        lv >= 8 || Math.random() < this.getCritChance(),
        'sakiko_keys',
        lv >= 8 ? 0.7 : lv >= 4 ? 0.45 : 0
      )
    }
  }

  private fireLaserBeams(lv: number): void {
    const cnt = lv >= 8 ? 4 : lv >= 5 ? 3 : lv >= 2 ? 2 : 1
    const rad = (lv >= 8 ? 72 : 58) * Math.min(LIMITS.MAX_WEAPON_SCALE, weaponSizeScale(lv, this.getWeaponSizeMul()) * this.getReachMul())
    // 重点削弱超模武装 live_ticket：基础伤害回调 ~-57%
    const dmg = (30 + lv * 6.5) * this.getWeaponDmgMul('aegis')
    for (let i = 0; i < cnt; i++) {
      const t = this.enemies[Math.floor(Math.random() * this.enemies.length)]
      if (!t) break
      this.laserBeams.push({
        x: t.x,
        y: t.y,
        r: rad,
        charge: lv >= 7 ? 0.34 : 0.42,
        maxCharge: lv >= 7 ? 0.34 : 0.42,
        fired: false,
        life: 0.35,
        maxLife: 0.35,
        dmg,
        evolved: lv >= 8
      })
    }
  }

  private updateAutonomousWeapons(dt: number): void {
    const p = this.player
    const rateMul = this.getWeaponRateMul()
    const reachMul = this.getReachMul()
    const sizeMul = this.getWeaponSizeMul()
    const kbMul = this.getKnockbackMul()

    // 1. 星屑飞刃 (pick_star)
    const pickLv = this.relicLevels.pick_star || 0
    if (pickLv > 0) {
      const pScale = weaponSizeScale(pickLv, sizeMul)
      const count = pickLv >= 8 ? 7 : pickLv >= 6 ? 6 : pickLv >= 4 ? 5 : 1 + pickLv
      const rad = (56 + pickLv * 7) * Math.min(1.45, 0.88 + pScale * 0.14)
      const spd = 3.6 + pickLv * 0.36
      const hitR = 14 * pScale
      const dmg = (22 + pickLv * 9) * this.getWeaponDmgMul('starblade')
      for (let i = 0; i < count; i++) {
        const ang = this.elapsed * spd + (Math.PI * 2 * i) / count
        const ox = p.x + Math.cos(ang) * rad
        const oy = p.y + Math.sin(ang) * rad
        this.deflectEnemyBullets(ox, oy, hitR + 8)
        const cands = this.enemyGrid.query(ox, oy, hitR + 14)
        for (const e of cands) {
          if (e.hp <= 0 || e.orbitCd > 0) continue
          if (Math.hypot(e.x - ox, e.y - oy) <= hitR + e.r) {
            e.orbitCd = 0.24
            const isCrit = Math.random() < this.getCritChance()
            this.damageEnemy(e, dmg, 'pick_star', isCrit, 105 * kbMul)
            if (pickLv >= 4 && Math.random() < (pickLv >= 8 ? 0.55 : 0.32)) {
              const fa = Math.atan2(e.y - p.y, e.x - p.x)
              const pSpd = 520 * this.getProjectileSpeedMul()
              this.spawnPlayerProjectile({
                kind: 'star',
                x: ox,
                y: oy,
                vx: Math.cos(fa) * pSpd,
                vy: Math.sin(fa) * pSpd,
                r: 9,
                color: 0xff4d8d,
                dmg: dmg * 0.72,
                source: 'pick_star',
                life: 0.65,
                pierce: pickLv >= 8 ? 4 : 2,
                homing: pickLv >= 4,
                isStarbladeProj: true,
                isCrit,
                knockback: 80 * kbMul
              })
            }
          }
        }
        this.damageSpeakersInRadius(ox, oy, hitR, dmg * dt * 4)
      }
    }

    // 2. 残影星盘 (haruhikage_score)
    const vinLv = this.relicLevels.haruhikage_score || 0
    if (vinLv > 0) {
      const vScale = weaponSizeScale(vinLv, sizeMul)
      const count = vinLv >= 8 ? 4 : vinLv >= 4 ? 3 : vinLv >= 2 ? 2 : 1
      const rad = 104 + vinLv * 8
      const spd = -(2.45 + vinLv * 0.25)
      const hitR = 20 * vScale
      const dmg = (32 + vinLv * 12) * this.getWeaponDmgMul('pulse', 'starblade')
      const kb = (440 + vinLv * 35) * kbMul
      for (let vi = 0; vi < count; vi++) {
        const vang = this.elapsed * spd + (Math.PI * 2 * vi) / count
        const vx = p.x + Math.cos(vang) * rad
        const vy = p.y + Math.sin(vang) * rad
        const cands = this.enemyGrid.query(vx, vy, hitR + 14)
        for (const e of cands) {
          if (e.hp <= 0 || e.vinylCd > 0) continue
          if (Math.hypot(e.x - vx, e.y - vy) <= hitR + e.r) {
            e.vinylCd = 0.28
            this.audio.vinylBounce()
            this.damageEnemy(e, dmg, 'haruhikage_score', Math.random() < this.getCritChance(), kb, true)
          }
        }
        this.damageSpeakersInRadius(vx, vy, hitR, dmg * dt * 4)
      }
      if (vinLv >= 4) {
        this.vinylWaveCd -= dt
        if (this.vinylWaveCd <= 0) {
          this.vinylWaveCd = this.clampWeaponCd((vinLv >= 8 ? 1.8 : 2.6) / rateMul)
          const waveR = (vinLv >= 8 ? 185 : 145) * reachMul
          this.firePulseShockwave(p.x, p.y, waveR, dmg * (vinLv >= 8 ? 0.95 : 0.7), 'haruhikage_score')
        }
      }
    }

    // 3. 共鸣力场 (reverb_pedal)
    const revLv = this.relicLevels.reverb_pedal || 0
    if (revLv > 0) {
      this.reverbTick -= dt
      if (this.reverbTick <= 0) {
        this.reverbTick = this.clampWeaponCd((0.64 - revLv * 0.04) / rateMul)
        const revR = 96 * Math.min(LIMITS.MAX_WEAPON_SCALE, weaponSizeScale(revLv, sizeMul) * reachMul)
        const dmg = (16 + revLv * 6) * this.getWeaponDmgMul('pulse', 'aegis')
        const cands = this.enemyGrid.query(p.x, p.y, revR)
        for (const e of cands) {
          if (e.hp <= 0) continue
          if (Math.hypot(e.x - p.x, e.y - p.y) <= revR + e.r) {
            e.slowTimer = Math.max(e.slowTimer, revLv >= 8 ? 2.2 : revLv >= 4 ? 1.5 : 1.0)
            if (revLv >= 8 && this.boons.t_gravity_pull) this.pullEnemyToward(e, p.x, p.y, 14)
            this.damageEnemy(e, dmg, 'reverb_pedal', Math.random() < this.getCritChance(), (revLv >= 4 ? 75 : 45) * kbMul, true)
          }
        }
        this.damageSpeakersInRadius(p.x, p.y, revR, dmg)
      }
    }

    // 4. 天穹审视光 (spotlight_rig)
    const spLv = this.relicLevels.spotlight_rig || 0
    if (spLv > 0) {
      this.spotlightCd -= dt
      if (this.spotlightCd <= 0) {
        this.spotlightCd = this.clampWeaponCd((3.8 - spLv * 0.24) / rateMul)
        this.fireSpotlights(spLv)
      }
    }

    // 5. 裂隙雷弧 (arc_pedal)
    const arcLv = this.relicLevels.arc_pedal || 0
    if (arcLv > 0) {
      this.arcCd -= dt
      if (this.arcCd <= 0) {
        this.arcCd = this.clampWeaponCd((1.48 - (arcLv - 1) * 0.12) / rateMul)
        this.fireArcPedal(arcLv)
      }
    }

    // 6. 浮游星核炮 (amp_turret)
    const ampLv = this.relicLevels.amp_turret || 0
    if (ampLv > 0) {
      this.ampCd -= dt
      if (this.ampCd <= 0) {
        this.ampCd = this.clampWeaponCd((1.08 - (ampLv - 1) * 0.08) / rateMul)
        this.fireAmpTurrets(ampLv)
      }
    }

    // 7. 月蚀圣裁 (sakiko_keys)
    const keyLv = this.relicLevels.sakiko_keys || 0
    if (keyLv > 0) {
      this.sakikoKeysCd -= dt
      if (this.sakikoKeysCd <= 0) {
        this.sakikoKeysCd = this.clampWeaponCd((2.8 - keyLv * 0.20) / rateMul)
        this.fireSakikoKeys(keyLv)
      }
    }

    // 8. 异界星契 (live_ticket)
    const lasLv = this.relicLevels.live_ticket || 0
    if (lasLv > 0) {
      this.laserCd -= dt
      if (this.laserCd <= 0) {
        this.laserCd = this.clampWeaponCd((3.1 - lasLv * 0.22) / rateMul)
        this.fireLaserBeams(lasLv)
      }
    }

    // 9. 追踪星能球 (astral_orb — 手绘像素精灵)
    const orbLv = this.relicLevels.astral_orb || 0
    if (orbLv > 0) {
      this.astralOrbCd -= dt
      if (this.astralOrbCd <= 0) {
        const voidFreq = 1 + (this.boons.syn_void || 0) * 0.12
        this.astralOrbCd = this.clampWeaponCd((1.32 - (orbLv - 1) * 0.10) / (rateMul * voidFreq))
        this.fireAstralOrbs(orbLv)
      }
    }

    // 10. 投掷星剑 (thrown_blade — 手绘像素精灵)
    const bladeLv = this.relicLevels.thrown_blade || 0
    if (bladeLv > 0) {
      this.thrownBladeCd -= dt
      if (this.thrownBladeCd <= 0) {
        this.thrownBladeCd = this.clampWeaponCd((1.15 - (bladeLv - 1) * 0.09) / rateMul)
        this.fireThrownBlades(bladeLv)
      }
    }

    // 11. 弹射棱镜 (prism_ricochet — 手绘像素精灵)
    const prismLv = this.relicLevels.prism_ricochet || 0
    if (prismLv > 0) {
      this.prismRicochetCd -= dt
      if (this.prismRicochetCd <= 0) {
        this.prismRicochetCd = this.clampWeaponCd((1.42 - (prismLv - 1) * 0.10) / rateMul)
        this.firePrismRicochet(prismLv)
      }
    }

    // 12. 浮游星刃 (orbit_swords — 手绘像素精灵)
    const osLv = this.relicLevels.orbit_swords || 0
    if (osLv > 0) {
      const baseCnt = osLv >= 7 ? 5 : osLv >= 5 ? 4 : osLv >= 2 ? 3 : 2
      const wantCnt = Math.min(10, baseCnt + this.getExtraSummons())
      while (this.orbitSwords.length < wantCnt) {
        this.orbitSwords.push({
          x: p.x,
          y: p.y,
          ang: 0,
          state: 'orbit',
          targetId: 0,
          vx: 0,
          vy: 0,
          timer: 0,
          hitCd: 0,
          hitSet: new Set<number>(),
          trail: []
        })
      }
      if (this.orbitSwords.length > wantCnt) {
        this.orbitSwords.length = wantCnt
      }

      const oScale = weaponSizeScale(osLv, sizeMul)
      const hitR = 16 * oScale
      const orbitR = 74 + osLv * 6
      const orbitSpd = 3.1 + osLv * 0.25
      const dmg = (26 + osLv * 10) * this.getWeaponDmgMul('starblade', 'void')

      if (osLv >= 4) {
        const voidFreq = 1 + (this.boons.syn_void || 0) * 0.12
        this.orbitSwordPierceCd -= dt
        if (this.orbitSwordPierceCd <= 0) {
          this.orbitSwordPierceCd = this.clampWeaponCd((osLv >= 8 ? 0.85 : 1.45 - (osLv - 4) * 0.12) / (rateMul * voidFreq))
          this.triggerOrbitSwordPierce(osLv)
        }
      }

      for (let i = 0; i < this.orbitSwords.length; i++) {
        const os = this.orbitSwords[i]
        if (os.hitCd > 0) os.hitCd = Math.max(0, os.hitCd - dt)

        if (os.x !== 0 || os.y !== 0) {
          os.trail.push({ x: os.x, y: os.y })
          const maxTr = osLv >= 8 ? 9 : os.state === 'pierce' ? 6 : 4
          while (os.trail.length > maxTr) os.trail.shift()
        }

        if (os.state === 'orbit') {
          const ang = this.elapsed * orbitSpd + (Math.PI * 2 * i) / this.orbitSwords.length
          os.x = p.x + Math.cos(ang) * orbitR
          os.y = p.y + Math.sin(ang) * orbitR
          os.ang = ang + Math.PI * 0.5
          if (os.hitCd <= 0) {
            for (const e of this.enemyGrid.query(os.x, os.y, hitR + 14)) {
              if (e.hp <= 0) continue
              if (Math.hypot(e.x - os.x, e.y - os.y) <= hitR + e.r) {
                os.hitCd = 0.22
                this.damageEnemy(e, dmg, 'orbit_swords', Math.random() < this.getCritChance(), 95 * kbMul)
                break
              }
            }
          }
        } else if (os.state === 'pierce') {
          os.x += os.vx * dt
          os.y += os.vy * dt
          os.timer -= dt
          let killedAny = false
          for (const e of this.enemyGrid.query(os.x, os.y, hitR + 18)) {
            if (e.hp <= 0 || os.hitSet.has(e.id)) continue
            if (Math.hypot(e.x - os.x, e.y - os.y) <= hitR + e.r) {
              os.hitSet.add(e.id)
              this.damageEnemy(e, dmg * 1.45, 'orbit_swords', Math.random() < this.getCritChance(), 130 * kbMul)
              if (e.hp <= 0) killedAny = true
            }
          }
          // Lv.8 苍翠星翼：击杀刷新瞬发穿刺索敌！
          if (killedAny && osLv >= 8) {
            const nextTgt = this.findNearestEnemy(os.x, os.y, 440, os.hitSet)
            if (nextTgt) {
              const na = Math.atan2(nextTgt.y - os.y, nextTgt.x - os.x)
              const spd = 840 * this.getProjectileSpeedMul()
              os.ang = na
              os.vx = Math.cos(na) * spd
              os.vy = Math.sin(na) * spd
              os.timer = 0.36
              this.addSparks(os.x, os.y, 0x4ade80, 5)
            }
          }
          if (os.timer <= 0) {
            os.state = 'return'
          }
        } else {
          const ang = Math.atan2(p.y - os.y, p.x - os.x)
          os.ang = ang
          const retSpd = 880
          os.x += Math.cos(ang) * retSpd * dt
          os.y += Math.sin(ang) * retSpd * dt
          if (Math.hypot(p.x - os.x, p.y - os.y) < orbitR + 24) {
            os.state = 'orbit'
            os.hitSet.clear()
          }
        }
      }
    } else if (this.orbitSwords.length > 0) {
      this.orbitSwords.length = 0
    }

    // V3 血牛流：血晶荆棘环 / 赤星生命核，面板最大生命越高越痛。
    const thornLv = this.relicLevels.vital_thorns || 0
    if (thornLv > 0) {
      this.vitalThornCd -= dt
      if (this.vitalThornCd <= 0) {
        const cycle = this.clampWeaponCd((0.82 - Math.min(0.36, thornLv * 0.045)) / rateMul)
        this.vitalThornCd = cycle
        const count = thornLv >= 7 ? 7 : thornLv >= 4 ? 5 : 3
        const dmg = vitalThornDamage(p.maxHp, thornLv, this.pacts.has('pact_blood_oath')) * this.getWeaponDmgMul('pulse', 'aegis')
        for (let i = 0; i < count; i++) {
          const ang = this.elapsed * (2.2 + thornLv * 0.12) + (Math.PI * 2 * i) / count
          this.spawnPlayerProjectile({
            kind: 'vital_thorns', x: p.x + Math.cos(ang) * 54 * sizeMul, y: p.y + Math.sin(ang) * 54 * sizeMul,
            vx: Math.cos(ang + 1.2) * 170, vy: Math.sin(ang + 1.2) * 170, r: (17 + thornLv) * Math.min(1.8, sizeMul),
            color: 0xe11d48, dmg, source: 'vital_thorns', life: 0.9, pierce: thornLv >= 4 ? 4 : 2,
            isCrit: false, knockback: (thornLv >= 4 ? 170 : 90) * kbMul, spriteKey: 'vital_thorns', weaponLv: thornLv,
            visualScale: Math.min(2.0, 0.78 + sizeMul * 0.28)
          })
        }
      }
    }
    const coreLv = this.relicLevels.crimson_core || 0
    if (coreLv > 0) {
      this.crimsonCoreCd -= dt
      if (this.crimsonCoreCd <= 0) {
        this.crimsonCoreCd = this.clampWeaponCd((2.25 - Math.min(1.0, coreLv * 0.12)) / rateMul)
        this.castCrimsonCore(coreLv, false)
      }
      if (coreLv >= 8 && this.crimsonCoreNovaCharge >= p.maxHp * 2.2) {
        this.crimsonCoreNovaCharge = 0
        this.castCrimsonCore(coreLv, true)
      }
    }
  }

  private castCrimsonCore(lv: number, nova: boolean): void {
    const p = this.player
    const profile = crimsonCoreProfile(p.maxHp, lv, this.getWeaponSizeMul(), this.pacts.has('pact_blood_oath'))
    const mul = this.getWeaponDmgMul('pulse', 'aegis') * (nova ? 2.15 : 1)
    const radius = Math.min(560, (nova ? 270 : 152) * profile.radiusMul)
    const color = nova ? 0xfbbf24 : 0xf43f5e
    this.blasts.push({ x: p.x, y: p.y, r: radius, color, life: 0.42, maxLife: 0.42, rune: true })
    this.hitBloodWave(p.x, p.y, radius, profile.damage * mul, 'crimson_core', nova)
    if (lv >= 4 && !nova) {
      this.pendingBloodWaves.push({ x: p.x, y: p.y, delay: 0.34, radius: radius * 1.28, dmg: profile.damage * mul * 0.65 })
    }
    for (let i = 0; i < (nova ? 8 : 4); i++) {
      const a = Math.PI * 2 * i / (nova ? 8 : 4)
      this.spawnPlayerProjectile({
        kind: 'crimson_core', x: p.x, y: p.y, vx: Math.cos(a) * 300, vy: Math.sin(a) * 300,
        r: 16 * Math.min(1.8, profile.radiusMul), color, dmg: profile.damage * mul * 0.35, source: 'crimson_core',
        life: 0.32, pierce: 99, isCrit: false, knockback: 160 * this.getKnockbackMul(), spriteKey: 'crimson_core',
        weaponLv: lv, visualScale: Math.min(1.9, 0.65 + profile.radiusMul * 0.35)
      })
    }
  }

  private hitBloodWave(x: number, y: number, radius: number, dmg: number, source: string, heavy: boolean): void {
    for (const e of this.enemyGrid.query(x, y, radius)) {
      if (e.hp <= 0) continue
      if (Math.hypot(e.x - x, e.y - y) <= radius + e.r) {
        this.damageEnemy(e, dmg, source, Math.random() < this.getCritChance(), (heavy ? 360 : 180) * this.getKnockbackMul(), true)
      }
    }
  }

  /** 受击/格挡时统一触发的血牛反制：厚甲荆棘、Lv.8 猩红荆棘冠、Lv.8 赤星核爆。 */
  private triggerBloodRebuild(_hitDamage: number): void {
    if (this.thornReboundCd > 0) return
    this.thornReboundCd = 1.2
    const p = this.player
    const oath = this.pacts.has('pact_blood_oath')
    const reboundLv = this.boons.b_thorn_rebound || 0
    const thornLv = this.relicLevels.vital_thorns || 0
    if (reboundLv > 0) {
      const r = 145 + Math.min(65, p.maxHp * 0.12)
      this.blasts.push({ x: p.x, y: p.y, r, color: 0xe11d48, life: 0.32, maxLife: 0.32 })
      this.hitBloodWave(p.x, p.y, r, thornReboundDamage(p.maxHp, reboundLv, oath), 'b_thorn_rebound', true)
    }
    if (thornLv > 0) {
      // 受击/格挡立即向四周爆射血晶刺；Lv.4 扩圈强击退，Lv.8 进化为猩红荆棘冠超新星。
      const count = thornLv >= 8 ? 18 : thornLv >= 4 ? 10 : 6
      const dmg = vitalThornDamage(p.maxHp, thornLv, oath) * this.getWeaponDmgMul('pulse', 'aegis') * (thornLv >= 8 ? 1.6 : thornLv >= 4 ? 0.8 : 0.55)
      for (let i = 0; i < count; i++) {
        const a = Math.PI * 2 * i / count
        this.spawnPlayerProjectile({
          kind: 'vital_thorns', x: p.x, y: p.y, vx: Math.cos(a) * 460, vy: Math.sin(a) * 460, r: 16,
          color: 0xe11d48, dmg, source: 'vital_thorns', life: 0.46, pierce: 3, isCrit: false,
          knockback: 130 * this.getKnockbackMul(), spriteKey: 'vital_thorns', weaponLv: thornLv, visualScale: 0.82
        })
      }
      this.blasts.push({ x: p.x, y: p.y, r: thornLv >= 8 ? 210 : 130, color: 0xff1744, life: 0.36, maxLife: 0.36 })
    }
  }

  private fireChainLightning(
    startX: number,
    startY: number,
    chains: number,
    dmg: number,
    source: string,
    color: number,
    explode: boolean,
    stunSec = 0
  ): void {
    const visited = new Set<number>()
    let cx = startX
    let cy = startY
    const pts: Array<{ x: number; y: number }> = [{ x: cx, y: cy }]
    let lastX = cx
    let lastY = cy

    for (let step = 0; step < chains; step++) {
      let best: EnemyEntity | null = null
      let bestD = 320
      const cands = this.enemyGrid.query(cx, cy, 320)
      for (const e of cands) {
        if (e.hp <= 0 || visited.has(e.id)) continue
        const d = Math.hypot(e.x - cx, e.y - cy)
        if (d < bestD) {
          bestD = d
          best = e
        }
      }
      if (!best) break
      visited.add(best.id)
      pts.push({ x: best.x, y: best.y })
      if (stunSec > 0) best.stunTimer = Math.max(best.stunTimer, stunSec)
      this.damageEnemy(best, dmg, source, Math.random() < this.getCritChance(), 55)
      if (explode) {
        this.blasts.push({ x: best.x, y: best.y, r: 54, color, life: 0.22, maxLife: 0.22 })
      }
      cx = best.x
      cy = best.y
      lastX = cx
      lastY = cy
      this.recordRiftChainHit(lastX, lastY)
    }

    if (pts.length > 1) {
      this.bolts.push({ pts, color, width: explode ? 5 : 3.2, life: 0.22, maxLife: 0.22 })
    }
  }

  private recordRiftChainHit(x: number, y: number): void {
    if (!this.hasDualEmergence('singularity_collapse')) return
    this.riftChainCounter++
    if (this.riftChainCounter >= 6) {
      this.riftChainCounter = 0
      if (this.blackHoles.length >= 3) this.blackHoles.shift()
      this.blackHoles.push({ x, y, r: 125 * this.getReachMul(), life: 1.5, maxLife: 1.5, tick: 0.1 })
      this.addFloatText(x, y - 24, '奇点坍缩！', 0x818cf8, 1.05)
    }
  }

  // ============ 5 大异界流派协同（2 件小成 / 4 件质变）+ 4 组双流派涌现 ============

  getActiveSynergies(): ActiveSynergyInfo[] {
    const counts = this.getSynergyCounts()
    return (['starblade', 'pulse', 'void', 'rift', 'aegis'] as SynergyTag[]).map((tag) => {
      const def = SYNERGIES[tag]
      const count = counts[tag]
      const tier: 0 | 2 | 4 = count >= 4 ? 4 : count >= 2 ? 2 : 0
      return {
        tag,
        name: def.name,
        colorHex: def.colorHex,
        count,
        tier,
        desc: tier === 4 ? def.tier4Desc : def.tier2Desc
      }
    })
  }

  getActiveEmergences(): ActiveEmergenceInfo[] {
    const counts = this.getSynergyCounts()
    return DUAL_EMERGENCES.filter((em) => counts[em.pair[0]] >= 2 && counts[em.pair[1]] >= 2).map((em) => ({
      id: em.id,
      name: em.name,
      colorHex: em.colorHex,
      desc: em.desc
    }))
  }

  private hasDualEmergence(id: DualEmergenceId): boolean {
    const def = DUAL_EMERGENCES.find((e) => e.id === id)
    if (!def) return false
    const counts = this.getSynergyCounts()
    return counts[def.pair[0]] >= 2 && counts[def.pair[1]] >= 2
  }

  private getSynergyTier(tag: SynergyTag): 0 | 2 | 4 {
    let count = 0
    for (const r of this.relics) {
      const def = findWeapon(r.id)
      if (def && def.tags.includes(tag)) count++
    }
    return count >= 4 ? 4 : count >= 2 ? 2 : 0
  }

  private updateSynergyTickers(dt: number): void {
    // 1. 虚空 4/4 星影分身自动复制主角普攻射击
    for (let i = this.voidClones.length - 1; i >= 0; i--) {
      const vc = this.voidClones[i]
      vc.life -= dt
      if (vc.life <= 0) {
        this.voidClones.splice(i, 1)
        continue
      }
      vc.atkCd -= dt
      if (vc.atkCd <= 0) {
        vc.atkCd = Math.max(0.28, this.getPrimaryInterval() * 1.15)
        const target = this.findNearestEnemy(vc.x, vc.y, 460)
        if (target) {
          const ang = Math.atan2(target.y - vc.y, target.x - vc.x)
          vc.facing = Math.cos(ang) >= 0 ? 1 : -1
          this.spawnPlayerProjectile({
            kind: 'star',
            x: vc.x + Math.cos(ang) * 16,
            y: vc.y + Math.sin(ang) * 16,
            vx: Math.cos(ang) * 600,
            vy: Math.sin(ang) * 600,
            r: 10,
            color: 0x2dd4bf,
            dmg: 32 * this.getPrimaryDmgMul(),
            source: 'primary',
            life: 0.9,
            pierce: 2,
            isCrit: Math.random() < this.getCritChance(),
            knockback: 90
          })
        }
      }
    }

    // 2. 双流派涌现「万刃齐射」（虚空 + 星刃）：每 3 秒所有浮游单位与分身同步齐射 1 道星刃
    if (this.hasDualEmergence('myriad_blades')) {
      this.myriadBladesCd -= dt
      if (this.myriadBladesCd <= 0) {
        this.myriadBladesCd = 3.0
        const origins: Array<{ x: number; y: number }> = []
        for (const vc of this.voidClones) origins.push({ x: vc.x, y: vc.y })
        for (const os of this.orbitSwords) origins.push({ x: os.x, y: os.y })
        const ampLv = this.relicLevels.amp_turret || 0
        if (ampLv > 0) {
          const drones = Math.min(5, (ampLv >= 8 ? 4 : ampLv >= 6 ? 3 : ampLv >= 3 ? 2 : 1) + this.getExtraSummons())
          for (let d = 0; d < drones; d++) {
            const aOff = this.elapsed * 2.2 + (Math.PI * 2 * d) / drones
            origins.push({ x: this.player.x + Math.cos(aOff) * 52, y: this.player.y + Math.sin(aOff) * 52 - 10 })
          }
        }
        if (origins.length === 0) origins.push({ x: this.player.x, y: this.player.y })
        const dmg = 42 * this.getWeaponDmgMul('starblade', 'void')
        const spd = 680 * this.getProjectileSpeedMul()
        for (const org of origins) {
          const tgt = this.findNearestEnemy(org.x, org.y, 580)
          const ang = tgt ? Math.atan2(tgt.y - org.y, tgt.x - org.x) : this.player.aim
          this.spawnPlayerProjectile({
            kind: 'thrown_blade',
            spriteKey: 'thrown_blade',
            weaponLv: Math.max(4, this.relicLevels.thrown_blade || 4),
            visualScale: 0.9,
            x: org.x,
            y: org.y,
            vx: Math.cos(ang) * spd,
            vy: Math.sin(ang) * spd,
            r: 12,
            color: 0x2dd4bf,
            dmg,
            source: 'myriad_blades',
            life: 0.85,
            pierce: 3,
            isStarbladeProj: true,
            isCrit: Math.random() < this.getCritChance(),
            knockback: 90
          })
        }
      }
    }

    // 3. 双流派涌现「奇点坍缩」微型黑洞持续聚怪与微伤
    for (let i = this.blackHoles.length - 1; i >= 0; i--) {
      const bh = this.blackHoles[i]
      bh.life -= dt
      if (bh.life <= 0) {
        this.blackHoles.splice(i, 1)
        continue
      }
      for (const e of this.enemyGrid.query(bh.x, bh.y, bh.r)) {
        if (e.hp <= 0) continue
        if (Math.hypot(e.x - bh.x, e.y - bh.y) <= bh.r + e.r) {
          this.pullEnemyToward(e, bh.x, bh.y, 130 * dt)
        }
      }
      bh.tick -= dt
      if (bh.tick <= 0) {
        bh.tick = 0.35
        const dmg = 26 * this.getWeaponDmgMul('rift', 'pulse')
        for (const e of this.enemyGrid.query(bh.x, bh.y, bh.r * 0.85)) {
          if (e.hp > 0 && Math.hypot(e.x - bh.x, e.y - bh.y) <= bh.r * 0.85 + e.r) {
            this.damageEnemy(e, dmg, 'singularity_collapse', Math.random() < this.getCritChance(), 0, true)
          }
        }
      }
    }
  }

  // ============ 10 大异次元章节专属轻量场地机制 ============

  private updateChapterGimmick(dt: number): void {
    const meta = getStageMeta(this.chapterId)
    const p = this.player
    this.inStarlightRing = false
    this.inArcaneRune = false
    if (this.heatStormTimer > 0) this.heatStormTimer = Math.max(0, this.heatStormTimer - dt)

    // 更新现有场地机制光圈
    for (let i = this.gimmickZones.length - 1; i >= 0; i--) {
      const z = this.gimmickZones[i]
      z.life -= dt
      if (z.life <= 0) {
        this.gimmickZones.splice(i, 1)
        continue
      }
      const dp = Math.hypot(p.x - z.x, p.y - z.y)
      if (z.kind === 'starlight_ring' && dp <= z.r) {
        this.inStarlightRing = true
        this.addFeverGauge(14 * dt)
      } else if (z.kind === 'arcane_rune' && dp <= z.r) {
        this.inArcaneRune = true
        this.addFeverGauge(14 * dt)
      } else if (z.kind === 'overclock_pad' && dp <= z.r) {
        p.dashCd = 0
        this.gimmickZones.splice(i, 1)
        this.addFeverGauge(14)
        this.addFloatText(p.x, p.y - 26, '超频！闪避重置', 0xf43f5e, 1.1)
        this.addParticles(z.x, z.y, 0xf43f5e, 10, 120)
      } else if (z.kind === 'healing_bloom') {
        const hitByProj = this.projectiles.some((pr) => pr.fromPlayer && Math.hypot(pr.x - z.x, pr.y - z.y) <= z.r + pr.r)
        if (dp <= z.r + 12 || hitByProj) {
          this.gimmickZones.splice(i, 1)
          this.addFeverGauge(12)
          if (this.dailyRuleId !== 'shield_bastion') {
            this.pickups.push({ type: 'heart', x: z.x, y: z.y, val: 18 })
          }
          this.addParticles(z.x, z.y, 0x34d399, 12, 130)
          this.addFloatText(z.x, z.y - 18, '治愈晶花绽放！', 0x34d399, 1.0)
        }
      } else if (z.kind === 'ice_fissure') {
        for (const e of this.enemyGrid.query(z.x, z.y, z.r)) {
          if (e.hp > 0 && Math.hypot(e.x - z.x, e.y - z.y) <= z.r + e.r) {
            e.slowTimer = Math.max(e.slowTimer, 0.5)
          }
        }
      } else if (z.kind === 'gravity_pulse') {
        if (dp > 16 && dp < z.r * 1.45) {
          const ang = Math.atan2(z.y - p.y, z.x - p.x)
          p.x = Math.max(WORLD.PLAY_MIN_X + p.r, Math.min(WORLD.PLAY_MAX_X - p.r, p.x + Math.cos(ang) * 42 * dt))
          p.y = Math.max(WORLD.PLAY_MIN_Y + p.r, Math.min(WORLD.PLAY_MAX_Y - p.r, p.y + Math.sin(ang) * 42 * dt))
        }
        for (const e of this.enemyGrid.query(z.x, z.y, z.r * 1.5)) {
          if (e.hp > 0 && !e.isDummy && e.type !== 'boss') {
            const ang = Math.atan2(z.y - e.y, z.x - e.x)
            e.x += Math.cos(ang) * 58 * dt
            e.y += Math.sin(ang) * 58 * dt
          }
        }
      }
    }

    this.gimmickCd -= dt
    if (this.gimmickCd > 0) return

    switch (meta.gimmickType) {
      case 'starlight_ring': {
        this.gimmickCd = 11.0
        const pt = this.pickSafeArenaPoint(120)
        this.gimmickZones.push({ x: pt.x, y: pt.y, r: 92, color: 0x60a5fa, kind: 'starlight_ring', life: 8.5, maxLife: 8.5 })
        break
      }
      case 'deep_current': {
        this.gimmickCd = 9.5
        const pushDir = Math.random() < 0.5 ? 1 : -1
        for (const e of this.enemies) {
          if (!e.isDummy && e.type !== 'boss') e.kbX += pushDir * 135
        }
        for (const gm of this.xpGems) gm.x += (p.x - gm.x) * 0.25
        for (const cn of this.goldCoins) cn.x += (p.x - cn.x) * 0.25
        this.addFloatText(p.x, p.y - 34, '深海暗流涌动', 0x22d3ee, 1.0)
        break
      }
      case 'healing_bloom': {
        this.gimmickCd = 13.5
        if (this.dailyRuleId !== 'shield_bastion' && this.gimmickZones.length < 2) {
          const pt = this.pickSafeArenaPoint(220)
          this.gimmickZones.push({ x: pt.x, y: pt.y, r: 30, color: 0x34d399, kind: 'healing_bloom', life: 12.0, maxLife: 12.0 })
        }
        break
      }
      case 'overclock_pad': {
        this.gimmickCd = 9.0
        if (this.gimmickZones.length < 2) {
          const pt = this.pickSafeArenaPoint(140)
          this.gimmickZones.push({ x: pt.x, y: pt.y, r: 44, color: 0xf43f5e, kind: 'overclock_pad', life: 8.0, maxLife: 8.0 })
        }
        break
      }
      case 'ice_fissure': {
        this.gimmickCd = 9.5
        for (let k = 0; k < 2; k++) {
          const pt = this.pickSafeArenaPoint(110)
          this.gimmickZones.push({ x: pt.x, y: pt.y, r: 86, color: 0x93c5fd, kind: 'ice_fissure', life: 7.5, maxLife: 7.5 })
        }
        break
      }
      case 'clock_chime': {
        this.gimmickCd = 20.0
        for (const e of this.enemies) {
          if (!e.isDummy) e.slowTimer = Math.max(e.slowTimer, 3.0)
        }
        this.blasts.push({ x: p.x, y: p.y, r: 320, color: 0xf59e0b, life: 0.45, maxLife: 0.45 })
        this.addFloatText(p.x, p.y - 36, '时停钟鸣 · 敌群缓速 3秒', 0xf59e0b, 1.15)
        break
      }
      case 'arcane_rune': {
        this.gimmickCd = 11.5
        const pt = this.pickSafeArenaPoint(130)
        this.gimmickZones.push({ x: pt.x, y: pt.y, r: 90, color: 0xa78bfa, kind: 'arcane_rune', life: 8.5, maxLife: 8.5 })
        break
      }
      case 'heat_storm': {
        this.gimmickCd = 18.0
        this.heatStormTimer = 6.0
        this.addFloatText(p.x, p.y - 36, '日蚀热浪 · 敌我伤害 +25%', 0xfb923c, 1.15)
        break
      }
      case 'mirror_beam': {
        this.gimmickCd = 9.0
        for (let k = 0; k < 2; k++) {
          const hx = Math.max(WORLD.PLAY_MIN_X + 80, Math.min(WORLD.PLAY_MAX_X - 80, p.x + (Math.random() - 0.5) * 320))
          const hy = Math.max(WORLD.PLAY_MIN_Y + 80, Math.min(WORLD.PLAY_MAX_Y - 80, p.y + (Math.random() - 0.5) * 240))
          this.hazards.push({ x: hx, y: hy, r: 54, timer: 1.25, maxTimer: 1.25, dmg: 16 + this.stageNum })
        }
        break
      }
      case 'gravity_pulse': {
        this.gimmickCd = 12.0
        const pt = this.pickSafeArenaPoint(150)
        this.gimmickZones.push({ x: pt.x, y: pt.y, r: 105, color: 0xc4b5fd, kind: 'gravity_pulse', life: 4.8, maxLife: 4.8 })
        break
      }
    }
  }

  // ============ 2 大地图战术交互物 ============

  private updateInteractables(dt: number): void {
    for (const sp of this.speakers) {
      if (sp.flash > 0) sp.flash = Math.max(0, sp.flash - dt)
    }

    const fz = this.feverZone
    if (!fz) return
    if (!fz.active) {
      fz.respawnCd -= dt
      if (fz.respawnCd <= 0) {
        const pt = this.pickSafeArenaPoint(180)
        fz.x = pt.x
        fz.y = pt.y
        fz.progress = 0
        fz.active = true
      }
      return
    }

    // 舞台追光缓慢漂移并在边界反弹
    fz.x += fz.vx * dt
    fz.y += fz.vy * dt
    if (fz.x < WORLD.PLAY_MIN_X + 120 || fz.x > WORLD.PLAY_MAX_X - 120) fz.vx *= -1
    if (fz.y < WORLD.PLAY_MIN_Y + 110 || fz.y > WORLD.PLAY_MAX_Y - 110) fz.vy *= -1

    const d = Math.hypot(this.player.x - fz.x, this.player.y - fz.y)
    if (d <= fz.r) {
      fz.progress = Math.min(1, fz.progress + dt / 2.6)
      this.addFeverGauge(30 * dt)
      if (fz.progress >= 1) {
        fz.active = false
        fz.progress = 0
        fz.respawnCd = 14.0
        this.triggerStarFever()
      }
    } else if (fz.progress > 0) {
      fz.progress = Math.max(0, fz.progress - dt * 0.25)
    }
  }

  private damageSpeakersInRadius(x: number, y: number, r: number, dmg: number): void {
    for (let i = this.speakers.length - 1; i >= 0; i--) {
      const sp = this.speakers[i]
      if (Math.hypot(sp.x - x, sp.y - y) <= r + sp.r) {
        this.damageSpeaker(i, dmg)
      }
    }
  }

  private damageSpeaker(index: number, dmg: number): void {
    const sp = this.speakers[index]
    if (!sp) return
    sp.hp -= dmg
    sp.flash = 0.08
    if (sp.hp <= 0) {
      this.speakers.splice(index, 1)
      this.audio.speakerBoom()
      // 常规喇叭怪爆炸不触发震屏
      const blastR = 265
      this.blasts.push({ x: sp.x, y: sp.y, r: blastR, color: 0xf59e0b, life: 0.45, maxLife: 0.45 })
      this.addParticles(sp.x, sp.y, 0xfbbf24, 20, 210)
      this.addFloatText(sp.x, sp.y - 24, '过载震爆！眩晕 2.2秒', 0xfbbf24, 1.25)

      const boomDmg = (95 + this.stageNum * 18) * this.getDmgMul()
      const cands = this.enemyGrid.query(sp.x, sp.y, blastR)
      for (const e of cands) {
        if (e.hp <= 0) continue
        if (Math.hypot(e.x - sp.x, e.y - sp.y) <= blastR + e.r) {
          e.stunTimer = Math.max(e.stunTimer, 2.2)
          this.damageEnemy(e, boomDmg, 'primary', true, 260)
        }
      }
      // 必掉 1 个急救小血包（每日法则「护盾壁垒」期间场上不掉落血包）
      if (this.dailyRuleId !== 'shield_bastion') {
        this.pickups.push({ type: 'heart', x: sp.x, y: sp.y, val: 18 })
      }
    }
  }

  // ============ 刷怪（严格场外边界外 1.0 秒红叉预警）与敌人 AI ============

  private updateStageTimersAndSpawns(dt: number): void {
    // 刷怪预警倒计时
    for (let i = this.spawnRifts.length - 1; i >= 0; i--) {
      const rf = this.spawnRifts[i]
      rf.timer -= dt
      if (rf.timer <= 0) {
        this.spawnRifts.splice(i, 1)
        this.spawnEnemyAt(rf.type, rf.x, rf.y, Boolean(rf.isBoss), rf.isElite)
      }
    }

    // 倒计时或 Boss 逻辑
    if (this.stageDef.bossType) {
      if (!this.bossSpawned) {
        this.vanguardTimer -= dt
        if (this.vanguardTimer <= 0) {
          this.bossSpawned = true
          const side = Math.random() < 0.5 ? WORLD.PLAY_MIN_X - 42 : WORLD.PLAY_MAX_X + 42
          this.spawnRifts.push({
            x: side,
            y: WORLD.CENTER_Y,
            timer: 1.0,
            maxTimer: 1.0,
            type: this.stageDef.bossType,
            isBoss: true
          })
          this.hooks.onBanner('警告 · 首领登场！', this.stageDef.name, 'boss')
        }
      }
    } else {
      this.stageTimer = Math.max(0, this.stageTimer - dt)
      // 单关三段呼吸收官（最后 20 秒）：小幅提密并补 1~2 只精英怪形成收官小高潮
      if (this.stageTimer <= 20 && !this.finaleClimaxSpawned && !debugState.flags.pauseAutoSpawn) {
        this.finaleClimaxSpawned = true
        const climaxElites = this.stageNum <= 4 ? 1 : 2
        for (let k = 0; k < climaxElites; k++) {
          this.queueEnemyOutsideBoundary(true, true)
        }
        this.addFloatText(this.player.x, this.player.y - 44, '最后 20 秒 · 终末浪潮！', 0xf59e0b, 1.2)
      }
      // 最后 15 秒保底刷 1 个磁铁（带 8~14s 随机消散倒计时）
      if (this.stageTimer <= 15 && !this.magnetPityDone) {
        this.magnetPityDone = true
        const hasMag = this.pickups.some((pk) => pk.type === 'magnet')
        if (!hasMag && (this.xpGems.length + this.goldCoins.length) >= 4) {
          const pt = this.pickSafeArenaPoint(160)
          const magLife = 8 + Math.random() * 6
          this.pickups.push({ type: 'magnet', x: pt.x, y: pt.y, val: 1, life: magLife, maxLife: magLife })
        }
      }
      if (this.stageTimer <= 0) {
        this.pendingStageClear = true
        return
      }
    }

    // 主攻方位潮汐轮换（每 10~14 秒切换一次：上+左 → 右+上 → 下+左 → 下+右）
    this.tideTimer -= dt
    if (this.tideTimer <= 0) {
      this.tideTimer = 10 + Math.random() * 4
      this.tideGroupIdx = (this.tideGroupIdx + 1) % 4
    }

    // 周期刷怪（PC 360 / 移动 220 上限 + 满上限动态回收包抄，绝不让地图其余方向变空）
    const inFinal20s = !this.stageDef.bossType && this.stageTimer <= 20
    if (!debugState.flags.pauseAutoSpawn) {
      this.spawnCd -= dt
      const hardCap = this.getMaxActiveEnemies()
      const pactDensityMul = this.pacts.has('pact_horde_fuse') ? 1.32 : 1.0
      const phaseDensityMul = inFinal20s ? 1.15 : 1.0
      const s = this.stageNum
      const channelRateMul =
        s >= 21 || this.mode === 'endless'
          ? 1.45 * Math.pow(1.15, 4) * Math.pow(1.08, Math.min(8, Math.max(0, s - 20)))
          : s >= 16 || this.mode === 'hard'
            ? 1.45 * Math.pow(1.15, Math.max(0, s - 16))
            : 1.0
      const dailyDensityMul = this.dailyRuleId === 'horde_pressure' ? 1.30 : 1.0
      const hardMul = channelRateMul * pactDensityMul * phaseDensityMul * dailyDensityMul
      const desiredMaxAlive = Math.round(this.stageDef.maxAlive * hardMul)
      const maxAlive = Math.min(hardCap, desiredMaxAlive)
      const currentLoad = this.enemies.length + this.spawnRifts.length
      if (this.spawnCd <= 0) {
        if (currentLoad < maxAlive && this.enemies.length < hardCap) {
          this.spawnCd = Math.max(0.16, (this.stageDef.spawnInterval / hardMul) * debugState.overrides.spawnIntervalMul)
          const room = Math.min(maxAlive - currentLoad, hardCap - this.enemies.length)
          const batchCap = this.stageDef.batchMax + (inFinal20s ? 2 : 0)
          const batch = Math.min(batchCap, room)
          const actual = Math.max(1, Math.ceil(batch * 0.78))
          for (let i = 0; i < actual; i++) {
            this.queueEnemyOutsideBoundary()
          }
        } else if (this.stageNum >= 2 || debugState.flags.forceElite) {
          this.spawnCd = Math.max(0.22, (this.stageDef.spawnInterval / hardMul) * debugState.overrides.spawnIntervalMul)
          const queuedElites = this.spawnRifts.filter((rf) => rf.isElite).length
          const overflowEliteBonus = desiredMaxAlive > hardCap ? Math.min(0.22, ((desiredMaxAlive / hardCap) - 1) * 0.2) : 0
          const deepEliteBonus = s >= 21 ? 0.20 : s >= 16 ? 0.15 : 0
          const eliteRoll = Math.min(
            0.48,
            (this.stageDef.isEliteWave
              ? 0.10
              : this.stageNum >= 11
                ? Math.min(0.095, 0.065 + (this.stageNum - 11) * 0.006)
                : Math.min(0.06, 0.028 + (this.stageNum - 1) * 0.003)) +
              overflowEliteBonus +
              deepEliteBonus
          )
          const dailyEliteRoll = this.dailyRuleId === 'double_elite' ? Math.min(0.9, eliteRoll * 2) : eliteRoll
          if (queuedElites < 4 && (debugState.flags.forceElite || Math.random() < dailyEliteRoll)) {
            this.queueEnemyOutsideBoundary(true)
          }
        }
      }

      // 动态回收包抄（Despawn & Recycle）：满上限时每隔 1.2~1.8s 回收最远健康普通怪到玩家移动方向前方侧翼
      if (this.enemies.length >= hardCap - 6) {
        this.recycleTimer -= dt
        if (this.recycleTimer <= 0) {
          this.recycleTimer = 1.2 + Math.random() * 0.6
          this.recycleFarthestEnemiesToFrontFlank(4)
        }
      }
    }

    // 环境地面预警（高关卡）
    if (this.stageDef.hazards > 0) {
      this.hazardCd -= dt
      if (this.hazardCd <= 0) {
        this.hazardCd = Math.max(2.6, 5.2 - this.stageNum * 0.14)
        for (let h = 0; h < this.stageDef.hazards; h++) {
          const hx = Math.max(WORLD.PLAY_MIN_X + 90, Math.min(WORLD.PLAY_MAX_X - 90, this.player.x + (Math.random() - 0.5) * 340))
          const hy = Math.max(WORLD.PLAY_MIN_Y + 90, Math.min(WORLD.PLAY_MAX_Y - 90, this.player.y + (Math.random() - 0.5) * 260))
          this.hazards.push({ x: hx, y: hy, r: 58, timer: 1.15, maxTimer: 1.15, dmg: 18 + this.stageNum })
        }
      }
    }
  }

  getMaxActiveEnemies(): number {
    const w = typeof window !== 'undefined' ? window.innerWidth : 1280
    const h = typeof window !== 'undefined' ? window.innerHeight : 720
    const isMobileViewport = this.isCoarsePointer || Math.min(w, h) <= 560 || w <= 768
    return isMobileViewport ? LIMITS.MAX_ACTIVE_ENEMIES_MOBILE : LIMITS.MAX_ACTIVE_ENEMIES_DESKTOP
  }

  private rollIsElite(type: EnemyType, isBoss: boolean, rng: SeededRng = this.getRng('spawn')): boolean {
    const canElite =
      !isBoss &&
      type !== 'boss' &&
      type !== 'midboss' &&
      type !== 'pale_eclipse' &&
      type !== 'void_seraph' &&
      type !== 'mini' &&
      (this.stageNum >= 2 || debugState.flags.forceElite)
    if (!canElite) return false
    const chMeta = getStageMeta(this.chapterId)
    const baseElite = this.stageDef.isEliteWave
      ? 0.085
      : this.stageNum >= 11
        ? Math.min(0.09, 0.06 + (this.stageNum - 11) * 0.006)
        : Math.min(0.055, 0.025 + (this.stageNum - 1) * 0.003)
    const deepEliteAdd = this.stageNum >= 21 ? 0.20 : this.stageNum >= 16 ? 0.15 : 0
    const doomAdd = this.pacts.has('pact_doom_wheel') ? 0.20 : 0
    const rawEliteChance = baseElite + chMeta.eliteRateAdd + deepEliteAdd + doomAdd
    const eliteChance = Math.min(0.68, this.dailyRuleId === 'double_elite' ? rawEliteChance * 2 : rawEliteChance)
    return debugState.flags.forceElite || rng.next() < eliteChance
  }

  private recycleFarthestEnemiesToFrontFlank(maxCount: number): void {
    const px = this.player.x
    const py = this.player.y
    const candidates: Array<{ idx: number; distSq: number; type: EnemyType }> = []
    for (let i = 0; i < this.enemies.length; i++) {
      const e = this.enemies[i]
      const isBossType = e.type === 'boss' || e.type === 'midboss' || e.type === 'pale_eclipse' || e.type === 'void_seraph'
      if (e.isElite || e.isDummy || isBossType) continue
      if (e.hp < e.maxHp * 0.65) continue
      const dx = e.x - px
      const dy = e.y - py
      const dSq = dx * dx + dy * dy
      if (dSq > 360 * 360) {
        candidates.push({ idx: i, distSq: dSq, type: e.type })
      }
    }
    if (candidates.length === 0) return
    candidates.sort((a, b) => b.distSq - a.distSq)
    const picked = candidates.slice(0, maxCount).sort((a, b) => b.idx - a.idx)
    const moveSpd = Math.hypot(this.player.vx, this.player.vy)
    const dirX = moveSpd > 20 ? this.player.vx / moveSpd : Math.cos(this.player.aim)
    const dirY = moveSpd > 20 ? this.player.vy / moveSpd : Math.sin(this.player.aim)

    for (const c of picked) {
      const [removed] = this.enemies.splice(c.idx, 1)
      if (this.lockedTarget === removed) this.lockedTarget = null
      this.enemyPool.release(removed)

      // 优先刷在玩家移动方向的前方侧翼边缘，保持前堵后追压迫感
      const jitterAng = (Math.random() - 0.5) * 1.15
      const ca = Math.cos(jitterAng)
      const sa = Math.sin(jitterAng)
      const fx = dirX * ca - dirY * sa
      const fy = dirX * sa + dirY * ca
      let sx = px + fx * (420 + Math.random() * 140)
      let sy = py + fy * (300 + Math.random() * 110)
      sx = Math.max(WORLD.PLAY_MIN_X - 36, Math.min(WORLD.PLAY_MAX_X + 36, sx))
      sy = Math.max(WORLD.PLAY_MIN_Y - 36, Math.min(WORLD.PLAY_MAX_Y + 36, sy))
      this.spawnRifts.push({ x: sx, y: sy, timer: 0.55, maxTimer: 0.55, type: c.type, isElite: false })
    }
  }

  private evictFarthestNormalEnemy(): boolean {
    let bestIdx = -1
    let bestDistSq = -1
    const px = this.player.x
    const py = this.player.y
    for (let i = 0; i < this.enemies.length; i++) {
      const e = this.enemies[i]
      const isBossType = e.type === 'boss' || e.type === 'midboss' || e.type === 'pale_eclipse' || e.type === 'void_seraph'
      if (e.isElite || e.isDummy || isBossType) continue
      const dx = e.x - px
      const dy = e.y - py
      const dSq = dx * dx + dy * dy
      if (dSq > bestDistSq) {
        bestDistSq = dSq
        bestIdx = i
      }
    }
    if (bestIdx === -1) return false
    const [removed] = this.enemies.splice(bestIdx, 1)
    if (this.lockedTarget === removed) this.lockedTarget = null
    this.enemyPool.release(removed)
    return true
  }

  private countActiveRangedEnemies(): number {
    let cnt = 0
    for (const e of this.enemies) {
      if (e.hp > 0 && isRangedEnemy(e.type)) cnt++
    }
    for (const rf of this.spawnRifts) {
      if (isRangedEnemy(rf.type)) cnt++
    }
    return cnt
  }

  private queueEnemyOutsideBoundary(forceElite = false, preferAdvanced = false, rng: SeededRng = this.getRng('spawn')): void {
    // 1. 远程池仅在第 6 关起解锁，总权重严格 <= 5%（4.5% 概率）且受单屏远程怪硬上限约束（3~4 只 / 高关 <= 6 只）
    const rangedPool = this.stageDef.rangedPool
    const canSpawnRanged =
      !forceElite &&
      rangedPool.length > 0 &&
      this.stageDef.maxRangedAlive > 0 &&
      this.countActiveRangedEnemies() < this.stageDef.maxRangedAlive
    const pickRanged = canSpawnRanged && rng.next() < 0.045

    let type: EnemyType
    if (pickRanged) {
      type = rangedPool[Math.floor(rng.next() * rangedPool.length)]
    } else {
      const basicPool = this.stageDef.basicPool.length > 0 ? this.stageDef.basicPool : this.stageDef.pool
      const advPool = this.stageDef.advancedPool
      if (advPool.length === 0) {
        // 第 1~3 关仅刷本章 basic 基础近战池
        type = basicPool[Math.floor(rng.next() * basicPool.length)]
      } else if (preferAdvanced) {
        type = advPool[Math.floor(rng.next() * advPool.length)]
      } else {
        // 单关三段呼吸：前 30 秒以 basic 为主（90%/10%），30~60 秒混入 advanced（65%/35%），最后 20 秒进阶占比升至 45%
        let advWeight = 0.35
        if (!this.stageDef.bossType && this.stageDef.duration) {
          const stageElapsed = this.stageDef.duration - this.stageTimer
          if (stageElapsed < 30) advWeight = 0.10
          else if (this.stageTimer > 20) advWeight = 0.35
          else advWeight = 0.45
        } else {
          advWeight = 0.40
        }
        const srcPool = rng.next() < advWeight ? advPool : basicPool
        type = srcPool[Math.floor(rng.next() * srcPool.length)]
      }
    }

    // 定向潮汐规律：78% 集中从当前主攻方位组（1~2 边）成簇涌出，22% 从侧翼零星骚扰防挂机
    const tideGroups: Array<[number, number]> = [
      [0, 2], // 上 + 左
      [3, 0], // 右 + 上
      [1, 2], // 下 + 左
      [1, 3]  // 下 + 右
    ]
    const mainEdges = tideGroups[this.tideGroupIdx % tideGroups.length]
    const isMainTide = rng.next() < 0.78
    let edge: number
    if (isMainTide) {
      edge = mainEdges[rng.next() < 0.5 ? 0 : 1]
    } else {
      const flankEdges = [0, 1, 2, 3].filter((ed) => ed !== mainEdges[0] && ed !== mainEdges[1])
      edge = flankEdges[Math.floor(rng.next() * flankEdges.length)]
    }

    const pad = 28 + rng.next() * 44
    // 主攻潮汐按 0.25~0.75 中段偏簇分布，形成清晰阵型推进
    const spanT = isMainTide ? 0.16 + rng.next() * 0.68 : rng.next()
    let x = WORLD.CENTER_X
    let y = WORLD.CENTER_Y
    if (edge === 0) {
      x = WORLD.PLAY_MIN_X + spanT * WORLD.PLAY_W
      y = WORLD.PLAY_MIN_Y - pad
    } else if (edge === 1) {
      x = WORLD.PLAY_MIN_X + spanT * WORLD.PLAY_W
      y = WORLD.PLAY_MAX_Y + pad
    } else if (edge === 2) {
      x = WORLD.PLAY_MIN_X - pad
      y = WORLD.PLAY_MIN_Y + spanT * WORLD.PLAY_H
    } else {
      x = WORLD.PLAY_MAX_X + pad
      y = WORLD.PLAY_MIN_Y + spanT * WORLD.PLAY_H
    }
    const isElite = forceElite ? true : this.rollIsElite(type, false, rng)
    this.spawnRifts.push({ x, y, timer: 1.0, maxTimer: 1.0, type, isElite })
  }

  getCurrentScales(): { hpScale: number; dmgScale: number; spdScale: number } {
    const s = this.stageNum
    const chMeta = getStageMeta(this.chapterId)
    // 高章节开局破冰：前 3 关平滑释放章节倍率（S1 30% / S2 65% / S3+ 100%）
    const ramp = getChapterRampProgress(s)
    const effChHp = 1 + (chMeta.hpMul - 1) * ramp
    const effChDmg = 1 + (chMeta.dmgMul - 1) * ramp

    let hpBase: number
    let dmgBase: number
    if (s <= 15) {
      hpBase =
        (s <= 4
          ? 1 + (s - 1) * 0.20
          : s <= 10
            ? 1.60 + (s - 4) * 0.38
            : 3.88 + (s - 10) * 0.52) * effChHp
      dmgBase =
        (s <= 4
          ? 1 + (s - 1) * 0.06
          : s <= 10
            ? 1.18 + (s - 4) * 0.095
            : 1.75 + (s - 10) * 0.11) * effChDmg
    } else if (s <= 20) {
      // 异界硬核通道（第 16~20 关）：底盘 hp ×1.60 / dmg ×1.35，随后每关指数 hp ×1.30 / dmg ×1.14
      const s15Hp = (3.88 + 5 * 0.52) * chMeta.hpMul
      const s15Dmg = (1.75 + 5 * 0.11) * chMeta.dmgMul
      const step = s - 16
      hpBase = s15Hp * 1.6 * Math.pow(1.3, step)
      dmgBase = s15Dmg * 1.35 * Math.pow(1.14, step)
    } else {
      // 无尽裂隙（第 21 关+）：在硬核第 20 关基线上继续无上限指数滚雪球（hp ×1.35 / dmg ×1.16）
      const s20Hp = (3.88 + 5 * 0.52) * chMeta.hpMul * 1.6 * Math.pow(1.3, 4)
      const s20Dmg = (1.75 + 5 * 0.11) * chMeta.dmgMul * 1.35 * Math.pow(1.14, 4)
      const step = s - 20
      hpBase = s20Hp * Math.pow(1.35, step)
      dmgBase = s20Dmg * Math.pow(1.16, step)
    }

    // 超出同屏渲染上限的刷怪配额自动折算为单怪血量加权补偿
    const hardCap = this.getMaxActiveEnemies()
    const overflowComp = this.stageDef.maxAlive > hardCap ? Math.min(1.6, 1 + ((this.stageDef.maxAlive / hardCap) - 1) * 0.35) : 1.0
    const pactHpMul = this.pacts.has('pact_horde_fuse') ? 1.32 : 1.0
    const hardMul = hardcoreMonsterMul(s, this.mode)
    const dailyHpMul = this.dailyRuleId === 'frenzy' ? 1.30 : 1.0
    const hpScale = hpBase * hardMul * overflowComp * pactHpMul * dailyHpMul * debugState.overrides.enemyHpMul
    const dmgScale = dmgBase * hardMul * debugState.overrides.enemyDmgMul
    const pactSpdMul = this.pacts.has('pact_greed_prism') ? 1.24 : 1.0
    const dailySpdMul = this.dailyRuleId === 'overdrive' ? 1.15 : 1.0
    const spdScale = (1 + Math.min(0.45, (s - 1) * 0.02)) * pactSpdMul * dailySpdMul
    return { hpScale, dmgScale, spdScale }
  }

  private spawnEnemyAt(type: EnemyType, x: number, y: number, isBoss = false, forcedElite?: boolean, bypassCap = false): EnemyEntity | null {
    const base = ENEMY_STATS[type]
    const { hpScale, dmgScale, spdScale } = this.getCurrentScales()
    const isBossUnit = isBoss || type === 'boss' || type === 'midboss' || type === 'pale_eclipse' || type === 'void_seraph'
    const isElite = isBossUnit ? false : forcedElite !== undefined ? forcedElite : this.rollIsElite(type, false)
    const hardCap = this.getMaxActiveEnemies()

    if (!bypassCap && this.enemies.length >= hardCap) {
      if (isBossUnit || isElite) {
        // 精英与首领不受同屏上限阻挡，清理最远普通小怪腾位
        this.evictFarthestNormalEnemy()
      } else {
        return null
      }
    }

    const dailyBossMul = this.dailyRuleId === 'boss_hunt' && isBossUnit ? 1.35 : 1
    const hp = Math.round(base.hp * hpScale * (isElite ? 2.8 : 1) * (isBossUnit && this.pacts.has('pact_doom_wheel') ? 1.35 : 1) * dailyBossMul)
    const e = this.enemyPool.acquire()
    e.id = this.enemyIdSeq++
    e.type = type
    e.x = x
    e.y = y
    e.r = Math.round(base.r * (isElite ? 1.28 : 1))
    e.hp = hp
    e.maxHp = hp
    e.speed = base.speed * spdScale * (isElite ? 1.06 : 1)
    e.contactDmg = Math.round(base.contactDmg * dmgScale * (isElite ? 1.35 : 1) * (this.dailyRuleId === 'blood_trial' ? 1.25 : 1))
    e.score = Math.round(base.score * (isElite ? 3 : 1))
    e.xp = Math.round(base.xp * (isElite ? 2.4 : 1))
    // 精英怪与首领保持明显高额金币掉落（贪婪棱镜契约使精英双倍掉金）
    const eliteGoldMul = this.pacts.has('pact_greed_prism') ? 2 : 1
    e.gold = isBossUnit
      ? base.gold * (this.dailyRuleId === 'boss_hunt' ? 2 : 1)
      : isElite ? Math.max(5, base.gold * 3) * eliteGoldMul : base.gold
    e.vx = 0
    e.vy = 0
    e.kbX = 0
    e.kbY = 0
    e.flash = 0
    e.squash = 0
    e.hitTilt = 0
    e.facingLeft = x > this.player.x
    e.isElite = isElite
    e.isDummy = false
    e.isOutpostBoss = false
    e.shielded = false
    e.slowTimer = 0
    e.stunTimer = 0
    e.state = 'chase'
    e.stateTimer = 0
    e.aimAng = 0
    e.fuse = 0
    e.phase2 = false
    e.phase2DrTimer = 0
    e.shootCd = 1.2 + Math.random() * 1.2
    e.chargeVx = 0
    e.chargeVy = 0
    e.burnTimer = 0
    e.burnDps = 0
    e.hitGrace = 0
    e.orbitCd = 0
    e.vinylCd = 0
    e.reverbCd = 0
    e.armBreakTimer = 0
    e.hasEnteredArena =
      x >= WORLD.PLAY_MIN_X + e.r &&
      x <= WORLD.PLAY_MAX_X - e.r &&
      y >= WORLD.PLAY_MIN_Y + e.r &&
      y <= WORLD.PLAY_MAX_Y - e.r
    e.isFlanker = !isBossUnit && !isRangedEnemy(type) && Math.random() < 0.30
    e.enrageTimer = 0

    this.enemies.push(e)
    if (isBoss) this.bossEntity = e
    return e
  }

  private updateEnemies(dt: number): void {
    const p = this.player
    const pMoveSpd = Math.hypot(p.vx, p.vy)
    const pDirX = pMoveSpd > 25 ? p.vx / pMoveSpd : 0
    const pDirY = pMoveSpd > 25 ? p.vy / pMoveSpd : 0
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i]
      if (!e || e.hp <= 0) continue

      if (e.isDummy) {
        if (e.flash > 0) e.flash = Math.max(0, e.flash - dt)
        if (e.squash > 0) e.squash = Math.max(0, e.squash - dt * 6.5)
        if (e.hp < e.maxHp * 0.5) e.hp = e.maxHp
        continue
      }

      if (e.flash > 0) e.flash = Math.max(0, e.flash - dt)
      if (e.squash > 0) e.squash = Math.max(0, e.squash - dt * 6.5)
      if (Math.abs(e.hitTilt) > 0.005) e.hitTilt *= Math.pow(0.002, dt)
      else e.hitTilt = 0
      if (e.phase2DrTimer > 0) e.phase2DrTimer = Math.max(0, e.phase2DrTimer - dt)
      if (e.slowTimer > 0) e.slowTimer = Math.max(0, e.slowTimer - dt)
      if (e.stunTimer > 0) e.stunTimer = Math.max(0, e.stunTimer - dt)
      if (e.orbitCd > 0) e.orbitCd = Math.max(0, e.orbitCd - dt)
      if (e.vinylCd > 0) e.vinylCd = Math.max(0, e.vinylCd - dt)
      if (e.reverbCd > 0) e.reverbCd = Math.max(0, e.reverbCd - dt)
      if (e.armBreakTimer > 0) e.armBreakTimer = Math.max(0, e.armBreakTimer - dt)
      if (e.enrageTimer > 0) e.enrageTimer = Math.max(0, e.enrageTimer - dt)
      if (e.riftExecCd > 0) e.riftExecCd = Math.max(0, e.riftExecCd - dt)

      const dx = p.x - e.x
      const dy = p.y - e.y
      const dist = Math.hypot(dx, dy) || 1
      const ang = Math.atan2(dy, dx)
      e.facingLeft = dx < 0

      if (e.stunTimer > 0) {
        e.vx = 0
        e.vy = 0
        e.shielded = false
      } else {
        const spdMul = (e.slowTimer > 0 ? 0.56 : 1.0) * (e.enrageTimer > 0 ? 1.15 : 1.0)
        const isRanged =
          e.type === 'skeleton' ||
          e.type === 'wisp' ||
          e.type === 'mage' ||
          e.type === 'turret' ||
          e.type === 'rift_prism_eye' ||
          e.type === 'eclipse_wraith' ||
          e.type === 'arcane_grimoire' ||
          e.type === 'mirror_harlequin'
        const isBoss = e.type === 'boss' || e.type === 'midboss' || e.type === 'pale_eclipse' || e.type === 'void_seraph'

        if (isBoss) {
          this.updateBossBehavior(e, dt, dx, dy, dist, ang, spdMul)
        } else if (e.type === 'knight' || e.type === 'clockwork_sentinel') {
          // v4 重甲音箱骑士：周期性举盾冲锋（正面减伤 40%）
          e.shootCd -= dt
          if (e.state === 'shieldCharge') {
            e.shielded = true
            e.aimAng = ang
            e.vx = (dx / dist) * e.speed * 1.45 * spdMul
            e.vy = (dy / dist) * e.speed * 1.45 * spdMul
            e.stateTimer -= dt
            if (e.stateTimer <= 0) {
              e.state = 'chase'
              e.shielded = false
              e.shootCd = 3.2
            }
          } else {
            e.shielded = false
            e.vx = (dx / dist) * e.speed * spdMul
            e.vy = (dy / dist) * e.speed * spdMul
            if (dist < 260 && e.shootCd <= 0) {
              e.state = 'shieldCharge'
              e.stateTimer = 1.6
              e.aimAng = ang
            }
          }
        } else if (e.type === 'stalker' || e.type === 'frost_wolf') {
          if (e.state === 'telegraph') {
            e.vx = 0
            e.vy = 0
            e.stateTimer -= dt
            if (e.stateTimer <= 0) {
              e.state = 'charge'
              e.stateTimer = 0.42
              e.chargeVx = Math.cos(e.aimAng) * 355
              e.chargeVy = Math.sin(e.aimAng) * 355
            }
          } else if (e.state === 'charge') {
            e.vx = e.chargeVx
            e.vy = e.chargeVy
            e.stateTimer -= dt
            if (e.stateTimer <= 0) {
              e.state = 'chase'
              e.shootCd = 2.2
            }
          } else {
            e.vx = (dx / dist) * e.speed * spdMul
            e.vy = (dy / dist) * e.speed * spdMul
            e.shootCd -= dt
            if (dist < 290 && e.shootCd <= 0) {
              e.state = 'telegraph'
              // v4 冲刺预警缩短至 0.38s
              e.stateTimer = 0.38
              e.aimAng = ang
            }
          }
        } else if (isRanged) {
          const prefDist = e.type === 'turret' ? 320 : 240
          if (dist > prefDist + 25) {
            e.vx = (dx / dist) * e.speed * spdMul
            e.vy = (dy / dist) * e.speed * spdMul
          } else if (dist < prefDist - 60 && e.type !== 'turret') {
            e.vx = -(dx / dist) * e.speed * 0.55 * spdMul
            e.vy = -(dy / dist) * e.speed * 0.55 * spdMul
          } else {
            e.vx *= 0.85
            e.vy *= 0.85
          }
          e.shootCd -= dt
          if (e.shootCd <= 0 && dist < 560) {
            // 模块 1.5：远程怪射击冷却拉长 +25%，消除满屏红弹干扰
            if (e.type === 'mirror_harlequin') {
              e.shootCd = 2.35 * 1.25
              const baseRot = this.elapsed * 0.9
              for (let s = 0; s < 4; s++) {
                const sa = baseRot + (Math.PI * 0.5 * s)
                this.spawnEnemyProjectile(e.x, e.y, Math.cos(sa) * 265, Math.sin(sa) * 265, 7, 14 + Math.floor(this.stageNum * 0.8))
              }
            } else {
              const baseShootCd =
                e.type === 'mage' || e.type === 'eclipse_wraith' || e.type === 'arcane_grimoire'
                  ? 2.4
                  : e.type === 'turret'
                    ? 2.0
                    : e.type === 'rift_prism_eye'
                      ? 1.9
                      : 2.2
              e.shootCd = baseShootCd * 1.25
              const shots =
                e.type === 'mage' || e.type === 'eclipse_wraith' || e.type === 'arcane_grimoire'
                  ? 3
                  : e.type === 'rift_prism_eye'
                    ? 2
                    : 1
              const bSpd = e.type === 'rift_prism_eye' ? 290 : 275
              for (let s = 0; s < shots; s++) {
                const sa = ang + (s - (shots - 1) * 0.5) * (shots === 2 ? 0.14 : 0.28)
                this.spawnEnemyProjectile(e.x, e.y, Math.cos(sa) * bSpd, Math.sin(sa) * bSpd, 7, 14 + Math.floor(this.stageNum * 0.8))
              }
            }
          }
        } else {
          // 30% 近战小怪启用前置拦截寻路（Flanking）：瞄准玩家移动方向前方 170px 拦截点，贴近后切回直追
          let tx = p.x
          let ty = p.y
          if (e.isFlanker && pMoveSpd > 25 && dist > 155) {
            tx = Math.max(WORLD.PLAY_MIN_X + 32, Math.min(WORLD.PLAY_MAX_X - 32, p.x + pDirX * 170))
            ty = Math.max(WORLD.PLAY_MIN_Y + 32, Math.min(WORLD.PLAY_MAX_Y - 32, p.y + pDirY * 170))
          }
          const tdx = tx - e.x
          const tdy = ty - e.y
          const tdist = Math.hypot(tdx, tdy) || 1
          e.vx = (tdx / tdist) * e.speed * spdMul
          e.vy = (tdy / tdist) * e.speed * spdMul
        }
      }

      // 叠加击退衰减 + 严格防击飞出场外（一旦入场，撞墙必反弹回场内并触发撞墙粉碎）
      const kbSpeed = Math.hypot(e.kbX, e.kbY)
      if (
        !e.hasEnteredArena &&
        e.x >= WORLD.PLAY_MIN_X + e.r &&
        e.x <= WORLD.PLAY_MAX_X - e.r &&
        e.y >= WORLD.PLAY_MIN_Y + e.r &&
        e.y <= WORLD.PLAY_MAX_Y - e.r
      ) {
        e.hasEnteredArena = true
      }

      e.x += (e.vx + e.kbX) * dt
      e.y += (e.vy + e.kbY) * dt
      e.kbX *= Math.pow(0.06, dt)
      e.kbY *= Math.pow(0.06, dt)

      if (e.hasEnteredArena) {
        let hitX = false
        let hitY = false
        if (e.x < WORLD.PLAY_MIN_X + e.r) {
          e.x = WORLD.PLAY_MIN_X + e.r
          hitX = true
        } else if (e.x > WORLD.PLAY_MAX_X - e.r) {
          e.x = WORLD.PLAY_MAX_X - e.r
          hitX = true
        }
        if (e.y < WORLD.PLAY_MIN_Y + e.r) {
          e.y = WORLD.PLAY_MIN_Y + e.r
          hitY = true
        } else if (e.y > WORLD.PLAY_MAX_Y - e.r) {
          e.y = WORLD.PLAY_MAX_Y - e.r
          hitY = true
        }
        if (hitX || hitY) {
          if (hitX) e.kbX = -e.kbX * 0.5
          if (hitY) e.kbY = -e.kbY * 0.5
          if (kbSpeed > 130 && (this.boons.t_wall_crush || this.boons.ch_wall_impact)) {
            const isBossUnit = e.type === 'boss' || e.type === 'midboss' || e.type === 'pale_eclipse' || e.type === 'void_seraph'
            const pct = (this.boons.t_wall_crush ? 0.18 : 0) + (this.boons.ch_wall_impact ? 0.12 : 0)
            const wallDmg = Math.max(25, Math.round(e.maxHp * Math.min(0.32, pct) * (isBossUnit ? 0.25 : 1)))
            if (this.boons.t_wall_crush) e.stunTimer = Math.max(e.stunTimer, 0.8)
            this.addFloatText(e.x, e.y - e.r - 10, `撞墙粉碎 -${wallDmg}`, 0x38bdf8, 1.15)
            this.damageEnemy(e, wallDmg, 'terrain_wall', false, 0)
            if (e.hp <= 0) continue
          }
        }
      } else {
        e.x = Math.max(WORLD.PLAY_MIN_X - 80, Math.min(WORLD.PLAY_MAX_X + 80, e.x))
        e.y = Math.max(WORLD.PLAY_MIN_Y - 80, Math.min(WORLD.PLAY_MAX_Y + 80, e.y))
      }

      // 接触伤害玩家
      if (Math.hypot(p.x - e.x, p.y - e.y) < p.r + e.r - 2) {
        this.hurtPlayer(e.contactDmg, e.x, e.y)
      }
    }

    // 硬位置分离（Hard Positional Separation，基于 56px 空间网格 O(N)，同屏 >160 时隔帧分批防掉帧）
    const totalEnemies = this.enemies.length
    if (totalEnemies > 1) {
      this.sepGrid.rebuild(this.enemies)
      const staggered = totalEnemies > 160
      this.sepFrameToggle = (this.sepFrameToggle + 1) & 1
      for (let i = staggered ? this.sepFrameToggle : 0; i < totalEnemies; i += staggered ? 2 : 1) {
        const a = this.enemies[i]
        if (!a || a.hp <= 0 || a.isDummy) continue
        const aBoss = a.type === 'boss' || a.type === 'midboss' || a.type === 'pale_eclipse' || a.type === 'void_seraph'
        const near = this.sepGrid.query(a.x, a.y, a.r * 2.2)
        for (let j = 0; j < near.length; j++) {
          const b = near[j]
          if (b === a || b.hp <= 0 || b.isDummy) continue
          if (!staggered && b.id <= a.id) continue
          const dx = a.x - b.x
          const dy = a.y - b.y
          const minDist = (a.r + b.r) * 0.85
          const dSq = dx * dx + dy * dy
          if (dSq >= minDist * minDist) continue
          const d = Math.sqrt(dSq)
          const nx = d > 0.01 ? dx / d : Math.cos((a.id * 1.7) % 6.28)
          const ny = d > 0.01 ? dy / d : Math.sin((a.id * 1.7) % 6.28)
          const overlap = minDist - d
          const push = Math.min(overlap * 0.5, 6)
          const bBoss = b.type === 'boss' || b.type === 'midboss' || b.type === 'pale_eclipse' || b.type === 'void_seraph'
          if (aBoss && !bBoss) {
            b.x -= nx * push * 1.6
            b.y -= ny * push * 1.6
          } else if (!aBoss && bBoss) {
            a.x += nx * push * 1.6
            a.y += ny * push * 1.6
          } else if (!aBoss && !bBoss) {
            a.x += nx * push
            a.y += ny * push
            b.x -= nx * push
            b.y -= ny * push
          }
        }
        if (a.hasEnteredArena) {
          a.x = Math.max(WORLD.PLAY_MIN_X + a.r, Math.min(WORLD.PLAY_MAX_X - a.r, a.x))
          a.y = Math.max(WORLD.PLAY_MIN_Y + a.r, Math.min(WORLD.PLAY_MAX_Y - a.r, a.y))
        }
      }
    }
  }

  private updateBossBehavior(
    e: EnemyEntity,
    dt: number,
    dx: number,
    dy: number,
    dist: number,
    ang: number,
    spdMul: number
  ): void {
    if ((e.type === 'boss' || e.type === 'pale_eclipse' || e.type === 'void_seraph') && !e.phase2 && e.hp <= e.maxHp * 0.5) {
      e.phase2 = true
      // v4 终幕首领转阶段：1.2s 高额减伤 + 重分级顿帧与方向镜头震动 + 星尘爆闪
      e.phase2DrTimer = 1.2
      this.triggerMicroImpact('heavy', this.player.x - e.x, this.player.y - e.y)
      this.triggerScreenShake(8)
      const col = e.type === 'void_seraph' ? 0x60a5fa : e.type === 'pale_eclipse' ? 0xc4b5fd : 0xff1755
      this.blasts.push({ x: e.x, y: e.y, r: 240, color: col, life: 0.5, maxLife: 0.5, rune: true })
      this.addParticles(e.x, e.y, 0xfde047, 22, 220)
      this.pushDecal(e.x, e.y, 130, col, 'slam', 5.0)
      const pushAng = Math.atan2(this.player.y - e.y, this.player.x - e.x)
      this.player.x = Math.max(WORLD.PLAY_MIN_X + 20, Math.min(WORLD.PLAY_MAX_X - 20, this.player.x + Math.cos(pushAng) * 140))
      this.player.y = Math.max(WORLD.PLAY_MIN_Y + 20, Math.min(WORLD.PLAY_MAX_Y - 20, this.player.y + Math.sin(pushAng) * 140))
      this.hooks.onBanner(
        e.type === 'void_seraph'
          ? '星盘虚空炽天使 · 星轨解放！'
          : e.type === 'pale_eclipse'
            ? '苍白日蚀裁决者 · 日蚀觉醒！'
            : '关底首领 · 二阶段暴走！',
        '高额护盾震退 · 密集环形弹幕',
        'boss'
      )
    }

    if (e.state === 'telegraph') {
      e.vx = 0
      e.vy = 0
      e.stateTimer -= dt
      if (e.stateTimer <= 0) {
        e.state = 'charge'
        e.stateTimer = 0.55
        e.chargeVx = Math.cos(e.aimAng) * (e.phase2 ? 520 : 440)
        e.chargeVy = Math.sin(e.aimAng) * (e.phase2 ? 520 : 440)
      }
      return
    }
    if (e.state === 'charge') {
      e.vx = e.chargeVx
      e.vy = e.chargeVy
      e.stateTimer -= dt
      if (e.stateTimer <= 0) {
        e.state = 'chase'
        e.shootCd = e.phase2 ? 1.4 : 2.1
      }
      return
    }

    e.vx = (dx / dist) * e.speed * spdMul
    e.vy = (dy / dist) * e.speed * spdMul
    e.shootCd -= dt
    if (e.shootCd <= 0) {
      const r = Math.random()
      if (r < 0.45) {
        e.state = 'telegraph'
        e.stateTimer = e.phase2 ? 0.55 : 0.72
        e.aimAng = ang
      } else {
        e.shootCd = e.phase2 ? 1.55 : 2.25
        const bullets = e.phase2 ? 12 : 8
        for (let b = 0; b < bullets; b++) {
          const ba = ang + (Math.PI * 2 * b) / bullets
          this.spawnEnemyProjectile(e.x, e.y, Math.cos(ba) * 245, Math.sin(ba) * 245, 8, 18 + Math.floor(this.stageNum * 0.7))
        }
      }
    }
  }

  // ============ 伤害、暴击微爽感、三层回血与延迟结算 ============

  private isEnemyInSpecialZone(e: EnemyEntity): boolean {
    for (const gz of this.gimmickZones) {
      if (Math.hypot(e.x - gz.x, e.y - gz.y) <= gz.r + e.r) return true
    }
    for (const sl of this.spotlights) {
      if (Math.hypot(e.x - sl.x, e.y - sl.y) <= sl.r + e.r) return true
    }
    for (const bh of this.blackHoles) {
      if (Math.hypot(e.x - bh.x, e.y - bh.y) <= bh.r + e.r) return true
    }
    const revLv = this.relicLevels.reverb_pedal || 0
    if (revLv > 0) {
      const revR = 96 * weaponSizeScale(revLv, this.getWeaponSizeMul()) * this.getReachMul()
      if (Math.hypot(e.x - this.player.x, e.y - this.player.y) <= revR + e.r) return true
    }
    return false
  }

  private damageEnemy(e: EnemyEntity, rawDmg: number, source: string, isCrit: boolean, knockback: number, isAoE = false): void {
    if (!e || e.hp <= 0) return

    // 代价商铺真赌狗「命运骰子」：暴击时 50% 打出 3.8× 超大金字，50% 暴击失效仅造成 0.25× 刮痧
    let critMul = this.getCritDmgMul()
    let megaCrit = false
    let fizzledCrit = false
    if (isCrit && this.pacts.has('pact_fate_dice')) {
      if (Math.random() < 0.5) {
        critMul = 3.8
        megaCrit = true
      } else {
        critMul = 0.25
        fizzledCrit = true
      }
    }

    const sourceOverrideMul =
      source === 'primary'
        ? debugState.overrides.primaryDmgMul
        : source === 'ult'
          ? 1.0
          : debugState.overrides.weaponDmgMul
    let effDmg = rawDmg * sourceOverrideMul * (isCrit ? critMul : 1)
    const isBossOrEliteTarget =
      e.isElite || e.type === 'boss' || e.type === 'midboss' || e.type === 'pale_eclipse' || e.type === 'void_seraph'
    if (this.boons.g_elite_bounty && isBossOrEliteTarget) {
      effDmg *= 1 + 0.2 * this.boons.g_elite_bounty
    }
    if (e.armBreakTimer > 0) effDmg *= 1.2
    if (this.heatStormTimer > 0) effDmg *= 1.25
    if (this.boons.ch_zone_execute && (e.slowTimer > 0 || e.stunTimer > 0)) {
      effDmg *= 1 + 0.25 * this.boons.ch_zone_execute
    }
    const inZone = this.boons.t_rift_exec ? this.isEnemyInSpecialZone(e) : false
    if (inZone) {
      effDmg *= 1.45
    }

    // 骑士举盾正面减伤 40% + 弹刀音效
    let blocked = false
    if (e.shielded) {
      const fromPlayerAng = Math.atan2(this.player.y - e.y, this.player.x - e.x)
      if (Math.abs(normalizeAngle(fromPlayerAng - e.aimAng)) < 1.15) {
        effDmg *= 0.6
        blocked = true
        this.audio.shieldClang()
      }
    }
    // 首领转阶段 1.2s 高额减伤
    if (e.phase2DrTimer > 0) {
      effDmg *= 0.25
    }

    const dmg = Math.max(1, Math.round(effDmg))
    const isBossUnit = e.type === 'boss' || e.type === 'midboss' || e.type === 'pale_eclipse' || e.type === 'void_seraph'
    if (e.isDummy) {
      e.hp = Math.max(1, e.hp - dmg)
      if (e.hp < e.maxHp * 0.5) e.hp = e.maxHp
    } else {
      e.hp -= dmg
      // V3：裂隙处决改为高额重创，不再是直接秒杀；每只怪 1.2s 内置冷却，首领仅吃 12%。
      if (inZone && e.hp > 0 && e.riftExecCd <= 0 && e.hp < e.maxHp * 0.4) {
        e.riftExecCd = 1.2
        const extra = Math.round(riftExecutionDamage(e.hp, isBossUnit))
        e.hp = Math.max(0, e.hp - extra)
        this.damageStats[source] = (this.damageStats[source] || 0) + extra
        this.addFloatText(e.x, e.y - e.r - 12, isBossUnit ? '裂隙重创！' : '裂隙崩裂！', 0xf43f5e, 1.25)
      }
    }
    // 受击 2 帧纯白轮廓闪光 + 后仰倾角 + 挤压回弹
    e.flash = 0.055
    e.squash = 1.0
    e.hitTilt = (e.x >= this.player.x ? 1 : -1) * 0.22
    this.damageStats[source] = (this.damageStats[source] || 0) + dmg
    debugState.recordDamage(dmg, source, isCrit, Boolean(e.isDummy))

    // 击退（精英怪 65% 抗性，Boss 与测试木桩免疫）
    if (knockback > 0 && e.type !== 'boss' && e.type !== 'pale_eclipse' && e.type !== 'void_seraph' && !e.isDummy) {
      let resist = e.type === 'midboss' ? 0.2 : e.type === 'golem' || e.type === 'clockwork_sentinel' ? 0.38 : 1.0
      if (e.isElite) resist *= 0.35
      const ang = Math.atan2(e.y - this.player.y, e.x - this.player.x)
      e.kbX += Math.cos(ang) * knockback * resist
      e.kbY += Math.sin(ang) * knockback * resist
    }

    // 脉冲 4/4 质变：范围武装每累计命中 10 次引爆全屏低频冲击波
    if (isAoE && source !== 'pulse4_shock' && this.getSynergyTier('pulse') >= 4) {
      this.pulseHitCounter++
      if (this.pulseHitCounter >= 10) {
        this.pulseHitCounter = 0
        const shockR = 380 * this.getReachMul()
        this.blasts.push({ x: this.player.x, y: this.player.y, r: shockR, color: 0xa855f7, life: 0.42, maxLife: 0.42, rune: true })
        // 高频雷弧/武装暴击不触发震屏
        const sDmg = 52 * this.getWeaponDmgMul('pulse')
        for (const o of this.enemyGrid.query(this.player.x, this.player.y, shockR)) {
          if (o.hp > 0 && Math.hypot(o.x - this.player.x, o.y - this.player.y) <= shockR + o.r) {
            this.damageEnemy(o, sDmg, 'pulse4_shock', false, 240 * this.getKnockbackMul(), false)
          }
        }
      }
    }

    // 分层材质打击音效 + 暴击微爽感 + 裂隙 4/4 质变
    if (isCrit) {
      if (this.boons.g_crit_echo) this.critEchoTimer = 2.0
      this.addFeverGauge(megaCrit ? 2.5 : 0.18)
      if (megaCrit) {
        this.triggerMicroImpact('light', e.x - this.player.x, e.y - this.player.y)
      }
      const dir = Math.random() < 0.5 ? -1 : 1
      this.addFloatText(
        e.x,
        e.y - e.r - 6,
        fizzledCrit ? `${dmg} 刮痧` : megaCrit ? `★${dmg}!!` : `${dmg}!`,
        fizzledCrit ? 0x94a3b8 : megaCrit ? 0xf59e0b : 0xfde047,
        fizzledCrit ? 0.85 : megaCrit ? 1.85 : 1.42,
        dir * (48 + Math.random() * 28),
        megaCrit ? -110 : -88
      )
      this.audio.crit(this.comboStreak)
      if (this.player.charId === 'mutsumi') {
        this.critScars.push({ x: e.x, y: e.y, r: e.r + 12, ang: Math.random() * Math.PI, life: 0.24, maxLife: 0.24 })
      }
      // 裂隙 4/4 质变：任意暴击在周围 3 敌间拉出空间裂弧并定身 0.4s
      if (this.getSynergyTier('rift') >= 4 && source !== 'rift4_arc') {
        this.fireChainLightning(e.x, e.y, 3, Math.max(18, dmg * 0.42), 'rift4_arc', 0x38bdf8, false, 0.4)
      }
      // 章节祝福「秘典暴裂」
      if (this.boons.ch_tome_crit && source !== 'tome_crit' && Math.random() < 0.3) {
        this.blasts.push({ x: e.x, y: e.y, r: 85, color: 0xe879f9, life: 0.24, maxLife: 0.24 })
        for (const o of this.enemyGrid.query(e.x, e.y, 85)) {
          if (o !== e && o.hp > 0 && Math.hypot(o.x - e.x, o.y - e.y) <= 85 + o.r) {
            this.damageEnemy(o, dmg * 0.45, 'tome_crit', false, 80, false)
          }
        }
      }
    } else {
      if (!blocked) {
        const mat =
          e.type === 'slime' || e.type === 'splitter' || e.type === 'mini' || e.type === 'abyss_jellyfish'
            ? 'soft'
            : e.type === 'knight' || e.type === 'golem' || e.type === 'turret' || e.type === 'clockwork_sentinel' || e.type === 'glitch_cube'
              ? 'armor'
              : 'normal'
        this.audio.hit(mat, this.comboStreak)
      }
      this.addFloatText(
        e.x + (Math.random() - 0.5) * 10,
        e.y - e.r - 4,
        blocked ? `${dmg} 格挡` : `${dmg}`,
        blocked ? 0xfbbf24 : 0xffffff,
        0.96,
        (Math.random() - 0.5) * 18,
        -50
      )
    }

    this.addSparks(e.x, e.y, isCrit ? 0xfde047 : blocked ? 0xfbbf24 : 0xffa6ca, isCrit ? 5 : 2)

    if (e.hp <= 0) {
      this.onEnemyKilled(e, source)
    }
  }

  private onEnemyKilled(e: EnemyEntity, killSource = ''): void {
    const idx = this.enemies.indexOf(e)
    if (idx !== -1) this.enemies.splice(idx, 1)

    this.kills++
    this.comboStreak++
    if (this.comboStreak > this.maxComboStreak) this.maxComboStreak = this.comboStreak
    const isBossKilled = e.type === 'boss' || e.type === 'midboss' || e.type === 'pale_eclipse' || e.type === 'void_seraph'
    this.addFeverGauge(isBossKilled ? 14 : e.isElite ? 2.8 : 0.32)
    if (e.isElite || isBossKilled) {
      this.triggerMicroImpact('heavy', e.x - this.player.x, e.y - this.player.y)
      this.blasts.push({ x: e.x, y: e.y, r: isBossKilled ? 210 : 120, color: 0xfde047, life: 0.36, maxLife: 0.36, rune: true })
    }

    // 章节祝福「齿轮护幕」：每击杀 40 敌补 10 盾
    if (this.boons.ch_tempo_guard) {
      this.chTempoGuardKills++
      if (this.chTempoGuardKills >= 40) {
        this.chTempoGuardKills = 0
        this.addShield(10 * this.boons.ch_tempo_guard)
      }
    }

    // 连击包「百连狂热」：每满 100 连触发全屏星尘震荡
    if (this.boons.c_hundred_fever && this.comboStreak > 0 && this.comboStreak % 100 === 0) {
      const r = 460
      this.blasts.push({ x: this.player.x, y: this.player.y, r, color: 0xfde047, life: 0.45, maxLife: 0.45, rune: true })
      this.addFloatText(this.player.x, this.player.y - 42, `${this.comboStreak} 连 · 星尘震荡！`, 0xfde047, 1.35)
      const bDmg = 72 * this.getDmgMul()
      for (const o of [...this.enemies]) {
        if (o.hp > 0 && Math.hypot(o.x - this.player.x, o.y - this.player.y) <= r) {
          this.damageEnemy(o, bDmg, 'hundred_fever', true, 260, false)
        }
      }
    }

    // 代价商铺真赌狗「天降奇观」：击杀 1% 概率召唤星陨清扫敌群，代价消耗 10% 护盾并激怒周边敌怪加速 3 秒
    if (this.pacts.has('pact_sky_miracle') && killSource !== 'sky_miracle' && Math.random() < 0.01) {
      this.detonateSoundPillar(e.x, e.y, 175, 110 * this.getDmgMul(), true, 'sky_miracle', 0.5)
      if (this.player.shield > 0) {
        this.player.shield = Math.max(0, Math.floor(this.player.shield * 0.9))
      }
      for (const o of this.enemyGrid.query(e.x, e.y, 320)) {
        if (o.hp > 0) o.enrageTimer = Math.max(o.enrageTimer, 3.0)
      }
      this.addFloatText(e.x, e.y - 26, '天降奇观！敌群激怒', 0xff4d8d, 1.25)
    }

    // 星刃 4/4 质变：投射物击杀自动分裂 2 道追踪碎刃（0.15s CD）
    if (
      this.getSynergyTier('starblade') >= 4 &&
      this.starbladeSplitCd <= 0 &&
      killSource !== 'starblade_shard' &&
      killSource !== 'reverb_pedal' &&
      killSource !== 'spotlight_rig'
    ) {
      this.starbladeSplitCd = 0.15
      const spd = 620 * this.getProjectileSpeedMul()
      const sDmg = 34 * this.getWeaponDmgMul('starblade')
      for (let k = 0; k < 2; k++) {
        const a = Math.random() * Math.PI * 2
        this.spawnPlayerProjectile({
          kind: 'thrown_blade',
          spriteKey: 'thrown_blade',
          weaponLv: 4,
          visualScale: 0.72,
          x: e.x,
          y: e.y,
          vx: Math.cos(a) * spd,
          vy: Math.sin(a) * spd,
          r: 10,
          color: 0xff4d8d,
          dmg: sDmg,
          source: 'starblade_shard',
          life: 0.72,
          pierce: 1,
          homing: true,
          isStarbladeProj: true,
          isCrit: Math.random() < this.getCritChance(),
          knockback: 30
        })
      }
    }

    if (this.player.hp <= this.player.maxHp * 0.3 && this.clutchSpeechCd <= 0) {
      this.clutchSpeechCd = 14
      const heroMeta = getHeroMeta(this.player.charId)
      if (heroMeta.speechLines.clutchKill) {
        this.hooks.onSpeechBubble?.(heroMeta.speechLines.clutchKill, heroMeta.accentColor)
      }
    }
    this.score += e.score
    // 取消打怪充能：大招严格采用纯时间倒计时，不因击杀增加能量或减 CD
    this.addParticles(e.x, e.y, ENEMY_STATS[e.type].stroke, e.type === 'boss' || e.type === 'pale_eclipse' || e.type === 'void_seraph' ? 26 : 8, 150)

    // 分裂体死亡裂变 2 只小怪（受全局同屏硬上限保护）
    if (e.type === 'splitter' && this.enemies.length + 2 <= this.getMaxActiveEnemies()) {
      this.spawnEnemyAt('mini', e.x - 16, e.y, false, false)
      this.spawnEnemyAt('mini', e.x + 16, e.y, false, false)
    }

    // 爆破怪 / 故障魔方死亡小范围脉冲爆炸预警
    if (e.type === 'bomber' || e.type === 'glitch_cube') {
      this.hazards.push({ x: e.x, y: e.y, r: e.type === 'glitch_cube' ? 68 : 62, timer: 0.65, maxTimer: 0.65, dmg: 18 })
    }

    // 掉落经验球（普通小怪基础掉率 28%，随关卡每关温和 +1.5 个百分点，最高 100%；精英/首领保持 100% 必掉）
    const isBossUnit = e.type === 'boss' || e.type === 'midboss' || e.type === 'pale_eclipse' || e.type === 'void_seraph'
    const normalXpDropChance = Math.min(1.0, 0.28 + Math.max(0, this.stageNum - 1) * 0.015)
    if (isBossUnit || e.isElite || Math.random() < normalXpDropChance) {
      if (this.xpGems.length >= 360) {
        const oldest = this.xpGems[0]
        oldest.val += e.xp
        oldest.big = true
      } else {
        const gem = this.gemPool.acquire()
        gem.x = e.x
        gem.y = e.y
        gem.val = e.xp
        gem.big = e.xp >= 12 || isBossUnit || e.isElite
        gem.magnetized = false
        this.xpGems.push(gem)
      }
    }

    // 掉落金币：普通怪掉率随关卡温和增长 min(24%, 10% + (s-1)*0.8%)，精英与首领保持必掉
    const normalCoinDropP = Math.min(0.24, 0.1 + Math.max(0, this.stageNum - 1) * 0.008)
    if (isBossUnit || e.isElite || Math.random() < normalCoinDropP) {
      const coin = this.coinPool.acquire()
      coin.x = e.x + (Math.random() - 0.5) * 16
      coin.y = e.y + (Math.random() - 0.5) * 16
      const eliteBountyMul = e.isElite && this.boons.g_elite_bounty ? 1 + 0.25 * this.boons.g_elite_bounty : 1
      const dailyGoldMul = this.dailyRuleId === 'double_elite' ? 1.35 : 1
      coin.val = Math.max(1, Math.round(e.gold * eliteBountyMul * earlyStageGoldMul(this.stageNum, this.mode) * dailyGoldMul))
      coin.magnetized = false
      this.goldCoins.push(coin)
    }

    // 血球、磁铁与局外「星辉结晶」掉落（达到单局结晶硬上限后停止掉落）
    const chMeta = getStageMeta(this.chapterId)
    const crystalCount = this.pickups.filter((pk) => pk.type === 'crystal').length
    const canDropCrystal = this.runCrystalsEarned < this.runCrystalCap
    if (canDropCrystal) {
      if (isBossUnit) {
        const bossCrystals = Math.max(10, Math.round((e.type === 'midboss' ? 14 : 26) * chMeta.crystalMul))
        this.pickups.push({ type: 'crystal', x: e.x, y: e.y - 12, val: bossCrystals })
      } else if (e.isElite) {
        const eliteCrystals = Math.max(2, Math.round((2 + Math.floor(Math.random() * 3)) * chMeta.crystalMul))
        this.pickups.push({ type: 'crystal', x: e.x + 10, y: e.y, val: eliteCrystals })
      } else if (crystalCount < 10) {
        const baseDropP = 0.012 + Math.min(0.008, (this.stageNum - 1) * 0.0006)
        if (Math.random() < Math.min(0.06, baseDropP * chMeta.crystalMul)) {
          const val = Math.max(1, Math.round(chMeta.crystalMul))
          this.pickups.push({ type: 'crystal', x: e.x, y: e.y, val })
        }
      }
    }

    const lowHp = this.player.hp < this.player.maxHp * 0.35
    const heartCount = this.pickups.filter((pk) => pk.type === 'heart').length
    const magCount = this.pickups.filter((pk) => pk.type === 'magnet').length
    const heartBonus = 1 + (this.boons.ch_bloom_ward || 0) * 0.35
    const healthDropsAllowed = this.dailyRuleId !== 'shield_bastion'
    if (healthDropsAllowed && e.isElite && heartCount < 3 && Math.random() < 0.20) {
      this.pickups.push({ type: 'heart', x: e.x, y: e.y, val: Math.round(18 * heartBonus) })
    } else if (healthDropsAllowed && heartCount < 2 && Math.random() < (lowHp ? 0.024 : 0.009)) {
      this.pickups.push({ type: 'heart', x: e.x, y: e.y, val: Math.round(15 * heartBonus) })
    } else if (magCount < 2 && Math.random() < 0.0066) {
      // 磁铁基础掉率下调 40%，落地启动 8~14s 随机消失倒计时
      const magLife = 8 + Math.random() * 6
      this.pickups.push({ type: 'magnet', x: e.x, y: e.y, val: 1, life: magLife, maxLife: magLife })
    }

    // 每日「无尽前哨」空降的限时增援只给击杀收益，不参与本关首领结算
    if (e.isOutpostBoss) {
      if (this.bossEntity === e) this.bossEntity = null
      this.enemyPool.release(e)
      return
    }

    // 若为 Boss / Midboss 被击杀：第 10 章支持 void_seraph -> pale_eclipse 双首领压轴衔接
    if (e === this.bossEntity || e.type === 'boss' || e.type === 'midboss' || e.type === 'pale_eclipse' || e.type === 'void_seraph') {
      this.bossEntity = null
      if (this.pendingSecondBoss) {
        const nextBoss = this.pendingSecondBoss
        this.pendingSecondBoss = null
        this.deflectEnemyBullets(this.player.x, this.player.y, 1400)
        this.stageDef = { ...this.stageDef, name: '终焉双首领 · 苍白日蚀裁决者' }
        const side = Math.random() < 0.5 ? WORLD.PLAY_MIN_X - 42 : WORLD.PLAY_MAX_X + 42
        this.spawnRifts.push({ x: side, y: WORLD.CENTER_Y, timer: 1.2, maxTimer: 1.2, type: nextBoss, isBoss: true })
        this.hooks.onBanner('终焉第二幕 · 苍白日蚀裁决者降临！', '双首领压轴决战', 'boss')
      } else {
        this.pendingStageClear = true
      }
    }

    this.enemyPool.release(e)
  }

  private getDamageTakenMul(): number {
    const heavy = Math.min(BLOOD_MAX_REDUCTION, heavyFrameReduction(this.boons.b_heavy_frame || 0))
    const glass = this.pacts.has('pact_glass_edge') ? 1.45 : 1.0
    return (1 - heavy) * glass
  }

  private hurtPlayer(dmg: number, srcX: number, srcY: number): void {
    const p = this.player
    if (p.invuln > 0 || debugState.flags.godMode) return

    // 连击包「连击余韵」宽限窗口 &「孤注连斩」断连保底
    if (this.comboStreak > 0) {
      if (this.boons.c_combo_linger && this.comboLingerTimer <= 0) {
        this.comboLingerTimer = 2.5
        this.addFloatText(p.x, p.y - 36, '连击宽限！', 0x38bdf8, 0.95)
      } else if (this.boons.c_last_stand) {
        this.comboStreak = Math.floor(this.comboStreak * 0.3)
        p.invuln = Math.max(p.invuln, 1.0)
        this.blasts.push({ x: p.x, y: p.y, r: 195, color: 0xff4d8d, life: 0.36, maxLife: 0.36 })
        for (const e of this.enemyGrid.query(p.x, p.y, 195)) {
          if (e.hp > 0) this.damageEnemy(e, 35 * this.getDmgMul(), 'last_stand', false, 340)
        }
        this.addFloatText(p.x, p.y - 38, '孤注连斩！保留 30% 连击', 0xff4d8d, 1.1)
      } else {
        this.comboStreak = 0
      }
    }

    this.stageTookDamage = true
    this.hurtVignette = 0.85
    this.triggerScreenShake(7)
    this.audio.hurt()
    p.invuln = Math.max(p.invuln, 0.65)
    p.hurtTimer = 0.25

    const coinCurseMul = this.stageCoinFlipMode === 'cursed' ? 1.4 : 1.0
    let rem = Math.max(1, Math.round(dmg * (this.heatStormTimer > 0 ? 1.25 : 1) * this.getDamageTakenMul() * coinCurseMul))
    this.crimsonCoreNovaCharge += rem
    this.triggerBloodRebuild(rem)
    const hadShield = p.shield > 0
    if (p.shield > 0) {
      const absorb = Math.min(p.shield, rem)
      p.shield -= absorb
      rem -= absorb
      if (absorb > 0) {
        if (this.boons.syn_aegis) {
          for (const e of this.enemyGrid.query(p.x, p.y, 150)) {
            if (e.hp > 0) this.damageEnemy(e, 24 * this.boons.syn_aegis, 'syn_aegis', false, 180)
          }
        }
        if (this.getSynergyTier('aegis') >= 4) {
          this.triggerAegis4Shockwave()
        }
        this.triggerShieldResonanceBlast()
      }
      if (hadShield && p.shield <= 0 && p.charId === 'sakiko') {
        // 祥子破盾自爆击退防暴毙！
        this.blasts.push({ x: p.x, y: p.y, r: 210, color: 0x38bdf8, life: 0.4, maxLife: 0.4, rune: true })
        this.deflectEnemyBullets(p.x, p.y, 220)
        const cands = this.enemyGrid.query(p.x, p.y, 210)
        for (const e of cands) {
          if (e.hp <= 0) continue
          if (Math.hypot(e.x - p.x, e.y - p.y) <= 210 + e.r) {
            this.damageEnemy(e, 48 * this.getDmgMul(), 'primary', true, 320)
          }
        }
        this.addFloatText(p.x, p.y - 28, '月盾震爆！', 0x7dd3fc, 1.2)
      }
    }

    if (rem > 0) {
      p.hp = Math.max(0, p.hp - rem)
      this.addFloatText(p.x, p.y - 24, `-${rem}`, 0xff1755, 1.18)
    }

    const pushAng = Math.atan2(p.y - srcY, p.x - srcX)
    p.x = Math.max(WORLD.PLAY_MIN_X + p.r, Math.min(WORLD.PLAY_MAX_X - p.r, p.x + Math.cos(pushAng) * 18))
    p.y = Math.max(WORLD.PLAY_MIN_Y + p.r, Math.min(WORLD.PLAY_MAX_Y - p.r, p.y + Math.sin(pushAng) * 18))

    if (p.hp <= 0) {
      this.triggerGameOver(false)
    }
    this.emitHud()
  }

  private healPlayer(amount: number, showText: boolean): void {
    const p = this.player
    if (amount <= 0) return
    const overflowLv = this.boons.b_overheal_shield || 0
    if (p.hp >= p.maxHp) {
      if (overflowLv > 0) this.addShield(overhealShield(amount, overflowLv))
      return
    }
    const actual = Math.min(p.maxHp - p.hp, Math.round(amount))
    if (actual <= 0) return
    p.hp += actual
    if (overflowLv > 0 && amount > actual) this.addShield(overhealShield(amount - actual, overflowLv))
    debugState.recordHeal(actual)
    if (showText) {
      this.audio.heal()
      this.addFloatText(p.x, p.y - 26, `+${actual}`, 0x4ade80, 1.05)
    }
  }

  // ============ 弹道、法阵与掉落物更新 ============

  private spawnPlayerProjectile(cfg: {
    kind: string
    x: number
    y: number
    vx: number
    vy: number
    r: number
    color: number
    dmg: number
    source: string
    life: number
    pierce: number
    bounces?: number
    splitOnEnd?: boolean
    homing?: boolean
    explodeOnHit?: boolean
    appliesArmBreak?: boolean
    isCrit: boolean
    knockback: number
    spriteKey?: OffensiveSpriteKey
    heroVfxKey?: string
    heroVfxScale?: number
    weaponLv?: number
    visualScale?: number
    boomerang?: boolean
    boomerangOriginX?: number
    boomerangOriginY?: number
    astralSplash?: boolean
    astralSplitLv8?: boolean
    prismChainLv8?: boolean
    isStarbladeProj?: boolean
    extraCritChance?: number
  }): void {
    const pr = this.projPool.acquire()
    const sb2Pierce = this.getSynergyTier('starblade') >= 2 ? 1 : 0
    const chMirrorBonus = this.boons.ch_mirror_split || 0
    pr.fromPlayer = true
    pr.kind = cfg.kind
    pr.x = cfg.x
    pr.y = cfg.y
    pr.vx = cfg.vx
    pr.vy = cfg.vy
    pr.r = cfg.r
    pr.color = cfg.color
    pr.dmg = cfg.dmg
    pr.source = cfg.source
    pr.life = cfg.life
    pr.maxLife = cfg.life
    pr.pierce = cfg.pierce + sb2Pierce + (cfg.bounces ? 0 : chMirrorBonus)
    pr.bounces = (cfg.bounces || 0) + (cfg.bounces ? chMirrorBonus : 0)
    pr.splitOnEnd = Boolean(cfg.splitOnEnd)
    pr.homing = Boolean(cfg.homing)
    pr.explodeOnHit = Boolean(cfg.explodeOnHit)
    pr.appliesArmBreak = Boolean(cfg.appliesArmBreak)
    pr.isCrit = cfg.isCrit
    pr.knockback = cfg.knockback
    pr.spriteKey = cfg.spriteKey
    pr.heroVfxKey = cfg.heroVfxKey
    pr.heroVfxScale = cfg.heroVfxScale
    pr.weaponLv = cfg.weaponLv || 1
    pr.visualScale = cfg.visualScale || 1
    pr.spinAng = Math.random() * Math.PI * 2
    pr.boomerang = Boolean(cfg.boomerang)
    pr.boomerangReturned = false
    pr.boomerangOriginX = cfg.boomerangOriginX || cfg.x
    pr.boomerangOriginY = cfg.boomerangOriginY || cfg.y
    pr.astralSplash = Boolean(cfg.astralSplash)
    pr.astralSplitLv8 = Boolean(cfg.astralSplitLv8)
    pr.prismChainLv8 = Boolean(cfg.prismChainLv8)
    pr.isStarbladeProj = Boolean(cfg.isStarbladeProj)
    pr.extraCritChance = cfg.extraCritChance || 0
    pr.hitSet.clear()
    pr.trail.length = 0
    this.projectiles.push(pr)
  }

  private spawnEnemyProjectile(x: number, y: number, vx: number, vy: number, r: number, dmg: number): void {
    const pr = this.projPool.acquire()
    pr.fromPlayer = false
    pr.kind = 'enemyBolt'
    pr.x = x
    pr.y = y
    pr.vx = vx
    pr.vy = vy
    pr.r = r
    pr.color = 0xff1755
    pr.dmg = dmg
    pr.source = 'enemy'
    pr.life = 3.2
    pr.maxLife = 3.2
    pr.pierce = 0
    pr.bounces = 0
    pr.splitOnEnd = false
    pr.homing = false
    pr.explodeOnHit = false
    pr.appliesArmBreak = false
    pr.isCrit = false
    pr.knockback = 0
    pr.spriteKey = undefined
    pr.heroVfxKey = undefined
    pr.heroVfxScale = undefined
    pr.weaponLv = 1
    pr.visualScale = 1
    pr.boomerang = false
    pr.boomerangReturned = false
    pr.astralSplash = false
    pr.astralSplitLv8 = false
    pr.prismChainLv8 = false
    pr.isStarbladeProj = false
    pr.extraCritChance = 0
    pr.hitSet.clear()
    pr.trail.length = 0
    this.projectiles.push(pr)
  }

  private deflectEnemyBullets(x: number, y: number, r: number): void {
    let deflected = 0
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const pr = this.projectiles[i]
      if (!pr || pr.fromPlayer) continue
      if (Math.hypot(pr.x - x, pr.y - y) <= r + pr.r) {
        this.projectiles.splice(i, 1)
        this.addSparks(pr.x, pr.y, 0xffffff, 5)
        this.audio.deflect()
        pr.trail.length = 0
        this.projPool.release(pr)
        deflected++
      }
    }
    // 爱音劈碎敌方红弹：触发 2.0s 移速 +15%、攻速 +20% 小爆发 + 反击穿透星光剑气（绝不碰大招冷却）
    if (deflected > 0 && this.player.charId === 'anon') {
      this.player.anonDeflectBuffTimer = 2.0
      this.triggerMicroImpact('light', Math.cos(this.player.aim), Math.sin(this.player.aim))
      this.addFeverGauge(4.5)
      this.blasts.push({ x, y, r: 58, color: 0xff4d8d, life: 0.22, maxLife: 0.22, vfxKey: 'anon_vfx_3' })
      if (this.anonDeflectCounterCd <= 0) {
        this.anonDeflectCounterCd = 0.28
        const p = this.player
        const tgt = this.findNearestEnemy(p.x, p.y, 520)
        const ang = tgt ? Math.atan2(tgt.y - p.y, tgt.x - p.x) : p.aim
        const apexBoost = this.talentBonuses.apexUnlocked ? 1.45 : 1.0
        this.spawnPlayerProjectile({
          kind: 'crescent',
          heroVfxKey: 'anon_vfx_2',
          heroVfxScale: 0.36 * this.getReachMul() * apexBoost,
          x: p.x + Math.cos(ang) * 24,
          y: p.y + Math.sin(ang) * 24,
          vx: Math.cos(ang) * 640,
          vy: Math.sin(ang) * 640,
          r: 26 * this.getReachMul() * apexBoost,
          color: 0xff4d8d,
          dmg: 44 * this.getPrimaryDmgMul() * apexBoost,
          source: 'primary',
          life: 0.72,
          pierce: 6,
          isCrit: true,
          knockback: 160
        })
        this.addFloatText(p.x, p.y - 30, '劈弹反击！', 0xff8bb3, 1.0)
      }
    }
  }

  private updateProjectiles(dt: number): void {
    const p = this.player
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const pr = this.projectiles[i]
      if (!pr) continue

      if (pr.x !== 0 || pr.y !== 0) {
        pr.trail.push({ x: pr.x, y: pr.y })
        if (pr.trail.length > 6) pr.trail.shift()
      }

      if (pr.fromPlayer && pr.homing) {
        const tgt = this.findNearestEnemy(pr.x, pr.y, 340, pr.hitSet)
        if (tgt) {
          const spd = Math.hypot(pr.vx, pr.vy) || 520
          const curA = Math.atan2(pr.vy, pr.vx)
          const wantA = Math.atan2(tgt.y - pr.y, tgt.x - pr.x)
          const nextA = curA + Math.max(-5.5 * dt, Math.min(5.5 * dt, normalizeAngle(wantA - curA)))
          pr.vx = Math.cos(nextA) * spd
          pr.vy = Math.sin(nextA) * spd
        }
      }

      pr.x += pr.vx * dt
      pr.y += pr.vy * dt
      pr.life -= dt
      if (pr.spinAng !== undefined) pr.spinAng += dt * 10

      // 投掷星剑 Lv.8《星陨剑雨》：终点高速回旋二段斩！
      if (pr.fromPlayer && pr.boomerang && !pr.boomerangReturned && pr.life <= 0) {
        pr.boomerangReturned = true
        pr.hitSet.clear()
        pr.life = 0.65
        pr.maxLife = 0.65
        const retAng = Math.atan2(p.y - pr.y, p.x - pr.x)
        const spd = Math.max(720, Math.hypot(pr.vx, pr.vy) * 1.15)
        pr.vx = Math.cos(retAng) * spd
        pr.vy = Math.sin(retAng) * spd
        pr.dmg *= 1.15
        this.blasts.push({ x: pr.x, y: pr.y, r: 42 * (pr.visualScale || 1), color: 0xff4d8d, life: 0.2, maxLife: 0.2 })
      }

      let remove = pr.life <= 0 || this.collidesPillar(pr.x, pr.y, pr.r * 0.5)
      if (!remove) {
        if (pr.fromPlayer) {
          // 检测音箱
          for (let si = this.speakers.length - 1; si >= 0; si--) {
            const sp = this.speakers[si]
            if (Math.hypot(sp.x - pr.x, sp.y - pr.y) <= sp.r + pr.r) {
              this.damageSpeaker(si, pr.dmg)
              if (pr.pierce <= 0 && pr.bounces <= 0) {
                remove = true
                break
              }
            }
          }

          if (!remove) {
            const cands = this.enemyGrid.query(pr.x, pr.y, pr.r + 22)
            for (const e of cands) {
              if (e.hp <= 0 || pr.hitSet.has(e.id)) continue
              if (Math.hypot(e.x - pr.x, e.y - pr.y) <= e.r + pr.r) {
                pr.hitSet.add(e.id)
                if (pr.appliesArmBreak) {
                  e.armBreakTimer = Math.max(e.armBreakTimer, 5.0)
                  if (pr.heroVfxKey?.startsWith('umiri_')) {
                    this.blasts.push({ x: e.x, y: e.y, r: e.r + 24, color: 0x2dd4bf, life: 0.24, maxLife: 0.24, vfxKey: 'umiri_vfx_2' })
                  }
                }
                const hitCrit = pr.isCrit || (pr.extraCritChance > 0 && Math.random() < this.getCritChance() + pr.extraCritChance)
                const umiriApexBonus = pr.source === 'primary' && this.player.charId === 'umiri' && this.talentBonuses.apexUnlocked && e.armBreakTimer > 0 ? 1.22 : 1.0
                this.damageEnemy(e, pr.dmg * umiriApexBonus, pr.source, hitCrit, pr.knockback, pr.astralSplash)

                // 双流派涌现「无限弹射星弧」（星刃 + 裂隙）：星剑与飞刃暴击后额外折射 3 次
                if (hitCrit && pr.isStarbladeProj && pr.bounces === 0 && this.hasDualEmergence('infinite_star_arc')) {
                  pr.bounces = 3
                }

                // 追踪星能球 Lv.4 脉冲溅射 / 角色第 3 击爆发手绘特效（灯 tomori_vfx_2 / 初华 uika_vfx_2）
                if (pr.explodeOnHit || pr.astralSplash) {
                  const apexExpMul =
                    pr.source === 'primary' && (this.player.charId === 'tomori' || this.player.charId === 'uika') && this.talentBonuses.apexUnlocked
                      ? 1.3
                      : 1.0
                  const blastR = (pr.astralSplash ? 68 * (pr.visualScale || 1) : 76) * this.getReachMul() * apexExpMul
                  const vfxKey = pr.heroVfxKey?.startsWith('tomori_')
                    ? 'tomori_vfx_2'
                    : pr.heroVfxKey?.startsWith('uika_')
                      ? 'uika_vfx_2'
                      : undefined
                  this.blasts.push({ x: e.x, y: e.y, r: blastR, color: pr.color, life: 0.28, maxLife: 0.28, vfxKey })
                  for (const o of this.enemyGrid.query(e.x, e.y, blastR)) {
                    if (o === e || o.hp <= 0) continue
                    if (Math.hypot(o.x - e.x, o.y - e.y) <= blastR + o.r) {
                      if (this.boons.t_gravity_pull) this.pullEnemyToward(o, e.x, e.y, 24)
                      this.damageEnemy(o, pr.dmg * 0.65, pr.source, hitCrit, 115, true)
                    }
                  }
                }

                // 追踪星能球 Lv.8《星核坍缩球》：命中裂变 3 颗二次追踪微星核爆裂
                if (pr.astralSplitLv8) {
                  pr.astralSplitLv8 = false
                  const baseA = Math.atan2(pr.vy, pr.vx)
                  for (let s = 0; s < 3; s++) {
                    const sa = baseA + (Math.PI * 2 * s) / 3
                    this.spawnPlayerProjectile({
                      kind: 'astral_orb',
                      spriteKey: 'astral_orb',
                      weaponLv: 4,
                      visualScale: Math.max(0.65, (pr.visualScale || 1) * 0.62),
                      x: e.x + Math.cos(sa) * 14,
                      y: e.y + Math.sin(sa) * 14,
                      vx: Math.cos(sa) * 480,
                      vy: Math.sin(sa) * 480,
                      r: 10,
                      color: 0x38bdf8,
                      dmg: pr.dmg * 0.58,
                      source: 'astral_orb',
                      life: 1.15,
                      pierce: 0,
                      homing: true,
                      astralSplash: true,
                      isCrit: hitCrit,
                      knockback: 75
                    })
                  }
                }

                // 弹射棱镜 Lv.8《碎镜雷网》：每次折射点留存青紫电弧爆闪
                if (pr.prismChainLv8) {
                  const flashR = 72 * this.getReachMul()
                  this.blasts.push({ x: e.x, y: e.y, r: flashR, color: 0xa855f7, life: 0.25, maxLife: 0.25, rune: true })
                  for (const o of this.enemyGrid.query(e.x, e.y, flashR)) {
                    if (o !== e && o.hp > 0 && Math.hypot(o.x - e.x, o.y - e.y) <= flashR + o.r) {
                      this.damageEnemy(o, pr.dmg * 0.52, 'prism_ricochet', hitCrit, 60, true)
                    }
                  }
                }

                if (pr.bounces > 0) {
                  pr.bounces--
                  if (pr.heroVfxKey?.startsWith('nyamu_')) {
                    this.blasts.push({ x: e.x, y: e.y, r: 44, color: 0xf472b6, life: 0.2, maxLife: 0.2, vfxKey: 'nyamu_vfx_2' })
                  }
                  if (pr.source === 'prism_ricochet' || pr.source === 'amp_turret') {
                    this.recordRiftChainHit(e.x, e.y)
                  }
                  const next = this.findNearestEnemy(pr.x, pr.y, 350, pr.hitSet)
                  if (next) {
                    const spd = Math.hypot(pr.vx, pr.vy) || 520
                    const ang = Math.atan2(next.y - pr.y, next.x - pr.x)
                    pr.vx = Math.cos(ang) * spd
                    pr.vy = Math.sin(ang) * spd
                    pr.life = Math.max(pr.life, 0.72)
                    break
                  } else {
                    remove = true
                    break
                  }
                } else if (pr.pierce > 0) {
                  pr.pierce--
                } else {
                  remove = true
                  break
                }
              }
            }
          }
        } else {
          if (Math.hypot(p.x - pr.x, p.y - pr.y) <= p.r + pr.r) {
            this.hurtPlayer(pr.dmg, pr.x, pr.y)
            remove = true
          }
        }
      }

      if (remove) {
        if (pr.fromPlayer && pr.splitOnEnd) {
          for (const dAng of [-0.55, 0.55]) {
            const base = Math.atan2(pr.vy, pr.vx) + dAng
            this.spawnPlayerProjectile({
              kind: 'star',
              x: pr.x,
              y: pr.y,
              vx: Math.cos(base) * 460,
              vy: Math.sin(base) * 460,
              r: 8,
              color: 0x2dd4bf,
              dmg: pr.dmg * 0.72,
              source: pr.source,
              life: 0.55,
              pierce: 2,
              isCrit: pr.isCrit,
              knockback: 50
            })
          }
        }
        this.projectiles.splice(i, 1)
        pr.trail.length = 0
        this.projPool.release(pr)
      }
    }
  }

  private updateZonesAndBeams(dt: number): void {
    // 祥子琴键延迟落柱
    for (let i = this.pianoZones.length - 1; i >= 0; i--) {
      const pz = this.pianoZones[i]
      pz.timer -= dt
      if (pz.timer <= 0) {
        this.pianoZones.splice(i, 1)
        this.detonateSoundPillar(pz.x, pz.y, pz.r, pz.dmg, pz.isCrit, 'primary')
      }
    }

    // 敌方地面预警
    for (let i = this.hazards.length - 1; i >= 0; i--) {
      const hz = this.hazards[i]
      hz.timer -= dt
      if (hz.timer <= 0) {
        this.hazards.splice(i, 1)
        this.blasts.push({ x: hz.x, y: hz.y, r: hz.r, color: 0xff1755, life: 0.28, maxLife: 0.28 })
        if (Math.hypot(this.player.x - hz.x, this.player.y - hz.y) <= hz.r + this.player.r) {
          this.hurtPlayer(hz.dmg, hz.x, hz.y)
        }
      }
    }

    // LIVE 聚光灯阵
    for (let i = this.spotlights.length - 1; i >= 0; i--) {
      const sl = this.spotlights[i]
      sl.life -= dt
      sl.tick -= dt
      if (sl.tick <= 0) {
        sl.tick = 0.36
        const cands = this.enemyGrid.query(sl.x, sl.y, sl.r)
        for (const e of cands) {
          if (e.hp <= 0) continue
          if (Math.hypot(e.x - sl.x, e.y - sl.y) <= sl.r + e.r) {
            e.slowTimer = Math.max(e.slowTimer, 0.8)
            this.damageEnemy(e, sl.dmg, 'spotlight_rig', Math.random() < this.getCritChance(), 25)
          }
        }
      }
      if (sl.life <= 0) {
        this.spotlights.splice(i, 1)
        if (sl.evolved) {
          this.blasts.push({ x: sl.x, y: sl.y, r: sl.r * 1.25, color: 0xfbbf24, life: 0.35, maxLife: 0.35 })
          const cands = this.enemyGrid.query(sl.x, sl.y, sl.r * 1.25)
          for (const e of cands) {
            if (e.hp <= 0) continue
            if (Math.hypot(e.x - sl.x, e.y - sl.y) <= sl.r * 1.25 + e.r) {
              this.damageEnemy(e, sl.dmg * 1.9, 'spotlight_rig', true, 160 * this.getKnockbackMul())
            }
          }
        }
      }
    }

    // 激光炮台
    for (let i = this.laserBeams.length - 1; i >= 0; i--) {
      const bm = this.laserBeams[i]
      if (!bm.fired) {
        bm.charge -= dt
        if (bm.charge <= 0) {
          bm.fired = true
          // 首领弹幕开火不触发屏幕震动
          this.blasts.push({ x: bm.x, y: bm.y, r: bm.r, color: bm.evolved ? 0xfbbf24 : 0xff4d8d, life: 0.3, maxLife: 0.3 })
          this.pushDecal(bm.x, bm.y, bm.r * 0.9, bm.evolved ? 0xfbbf24 : 0xff4d8d, 'laser', 4.5)
          const cands = this.enemyGrid.query(bm.x, bm.y, bm.r)
          let hitAny = false
          for (const e of cands) {
            if (e.hp <= 0) continue
            if (Math.hypot(e.x - bm.x, e.y - bm.y) <= bm.r + e.r) {
              hitAny = true
              const critRoll = Math.random() < Math.min(0.95, this.getCritChance() + (bm.evolved ? 0.25 : 0))
              this.damageEnemy(e, bm.dmg, 'live_ticket', critRoll, 140 * this.getKnockbackMul(), true)
            }
          }
          if (hitAny && (this.relicLevels.live_ticket || 0) >= 4) {
            this.addShield(6)
          }
          this.damageSpeakersInRadius(bm.x, bm.y, bm.r, bm.dmg)
        }
      } else {
        bm.life -= dt
        if (bm.life <= 0) this.laserBeams.splice(i, 1)
      }
    }
  }

  private updateDrops(dt: number): void {
    const p = this.player
    const pickR = this.getPickupRange()

    // 取消星能狂热期间的全图自动吸取掉落物
    for (let i = this.xpGems.length - 1; i >= 0; i--) {
      const gm = this.xpGems[i]
      const d = Math.hypot(p.x - gm.x, p.y - gm.y)
      if (d < pickR) gm.magnetized = true
      if (gm.magnetized) {
        const ang = Math.atan2(p.y - gm.y, p.x - gm.x)
        gm.x += Math.cos(ang) * 560 * dt
        gm.y += Math.sin(ang) * 560 * dt
      }
      if (d < 24) {
        this.xpGems.splice(i, 1)
        this.gainXp(gm.val)
        this.audio.gem()
        this.gemPool.release(gm)
      }
    }

    const goldMul = this.pacts.has('pact_horde_fuse') ? 1.45 : 1
    for (let i = this.goldCoins.length - 1; i >= 0; i--) {
      const cn = this.goldCoins[i]
      const d = Math.hypot(p.x - cn.x, p.y - cn.y)
      if (d < pickR) cn.magnetized = true
      if (cn.magnetized) {
        const ang = Math.atan2(p.y - cn.y, p.x - cn.x)
        cn.x += Math.cos(ang) * 580 * dt
        cn.y += Math.sin(ang) * 580 * dt
      }
      if (d < 24) {
        this.goldCoins.splice(i, 1)
        const gain = Math.max(1, Math.round(cn.val * goldMul))
        this.gold += gain
        this.audio.coin()
        this.coinPool.release(cn)
      }
    }

    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const pk = this.pickups[i]
      // 磁铁落地后 8~14s 自动消散，最后 3s 闪烁预警
      if (pk.type === 'magnet' && pk.life !== undefined) {
        pk.life -= dt
        if (pk.life <= 0) {
          this.pickups.splice(i, 1)
          continue
        }
      }
      const dist = Math.hypot(p.x - pk.x, p.y - pk.y)
      if (pk.type === 'crystal' && dist < pickR * 1.4 && dist > 1) {
        const ang = Math.atan2(p.y - pk.y, p.x - pk.x)
        pk.x += Math.cos(ang) * 520 * dt
        pk.y += Math.sin(ang) * 520 * dt
      }
      if (dist < 34) {
        this.pickups.splice(i, 1)
        if (pk.type === 'magnet') {
          this.audio.magnet()
          for (const gm of this.xpGems) gm.magnetized = true
          for (const cn of this.goldCoins) cn.magnetized = true
          this.addFloatText(p.x, p.y - 30, '全图磁吸！', 0x38bdf8, 1.2)
        } else if (pk.type === 'crystal') {
          const val = Math.max(1, Math.round(pk.val * (1 + this.talentBonuses.crystalBonusPct)))
          const credited = this.awardRunCrystals(val)
          this.audio.crystal()
          if (credited > 0) {
            this.addFloatText(p.x, p.y - 32, `+${credited} 星辉结晶`, 0x7dd3fc, 1.15)
          } else {
            this.addFloatText(
              p.x,
              p.y - 32,
              debugState.isDebugRun ? `+${val} 结晶 (调试不入账)` : '已达本局结晶上限',
              0x94a3b8,
              1.0
            )
          }
        } else {
          this.healPlayer(pk.val, true)
        }
      }
    }
  }

  private gainXp(val: number): void {
    this.player.xp += val
    let need = this.getXpNeed()
    let leveled = false
    while (this.player.xp >= need) {
      this.player.xp -= need
      this.player.level++
      this.pendingLevelUps++
      leveled = true
      need = this.getXpNeed()
    }
    if (leveled && this.state === 'playing') {
      this.openNextDraft()
    }
  }

  // ============ 视觉特效衰减与镜头 ============

  private updateVfx(dt: number): void {
    for (let i = this.slashes.length - 1; i >= 0; i--) {
      this.slashes[i].life -= dt
      if (this.slashes[i].life <= 0) this.slashes.splice(i, 1)
    }
    for (let i = this.blasts.length - 1; i >= 0; i--) {
      this.blasts[i].life -= dt
      if (this.blasts[i].life <= 0) this.blasts.splice(i, 1)
    }
    for (let i = this.bolts.length - 1; i >= 0; i--) {
      this.bolts[i].life -= dt
      if (this.bolts[i].life <= 0) this.bolts.splice(i, 1)
    }
    for (let i = this.soundPillars.length - 1; i >= 0; i--) {
      this.soundPillars[i].life -= dt
      if (this.soundPillars[i].life <= 0) this.soundPillars.splice(i, 1)
    }
    for (let i = this.critScars.length - 1; i >= 0; i--) {
      this.critScars[i].life -= dt
      if (this.critScars[i].life <= 0) this.critScars.splice(i, 1)
    }
    for (let i = this.decals.length - 1; i >= 0; i--) {
      this.decals[i].life -= dt
      if (this.decals[i].life <= 0) this.decals.splice(i, 1)
    }
    for (let i = this.ghosts.length - 1; i >= 0; i--) {
      this.ghosts[i].life -= dt
      if (this.ghosts[i].life <= 0) this.ghosts.splice(i, 1)
    }
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i]
      pt.x += pt.vx * dt
      pt.y += pt.vy * dt
      // 重力微弹跳像素碎块
      pt.vz -= 420 * dt
      pt.z += pt.vz * dt
      if (pt.z < 0) {
        pt.z = 0
        pt.vz = Math.abs(pt.vz) * 0.45
        pt.vx *= 0.72
        pt.vy *= 0.72
      }
      pt.life -= dt
      if (pt.life <= 0) {
        this.particles.splice(i, 1)
        this.particlePool.release(pt)
      }
    }
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const sp = this.sparks[i]
      sp.x += sp.vx * dt
      sp.y += sp.vy * dt
      sp.life -= dt
      if (sp.life <= 0) {
        this.sparks.splice(i, 1)
        this.sparkPool.release(sp)
      }
    }
    for (let i = this.floatTexts.length - 1; i >= 0; i--) {
      const ft = this.floatTexts[i]
      ft.x += ft.vx * dt
      ft.y += ft.vy * dt
      ft.vy += 120 * dt // 微弧重力感
      ft.life -= dt
      if (ft.life <= 0) {
        this.floatTexts.splice(i, 1)
        this.floatTextPool.release(ft)
      }
    }
  }

  private updateCamera(viewW: number, viewH: number): void {
    const shortSide = Math.min(viewW, viewH)
    this.camScale = shortSide < 520 ? Math.max(0.66, shortSide / 620) : Math.min(1.12, Math.max(0.84, viewW / 1280))
    this.visW = viewW / this.camScale
    this.visH = viewH / this.camScale
    const tx = this.player.x - this.visW * 0.5
    const ty = this.player.y - this.visH * 0.5
    this.camX = Math.max(0, Math.min(WORLD.WORLD_W - this.visW, tx))
    this.camY = Math.max(0, Math.min(WORLD.WORLD_H - this.visH, ty))
  }

  // ============ 结算与快照输出 ============

  private computeGrade(victory: boolean): GradeStamp {
    return this.stageNum >= 15 || this.score >= 35000
      ? 'SSS'
      : victory || this.stageNum >= 10 || this.score >= 18000
        ? 'SS'
        : this.stageNum >= 5 || this.score >= 8500
          ? 'S'
          : 'A'
  }

  private triggerGameOver(victory: boolean): void {
    if (this.daily) this.clearDailyCheckpoint()
    const dirtyRun = debugState.isDebugRun
    const dailyContext = this.daily
    const dailyAttemptKind = this.dailyAttemptKind
    if (!dirtyRun && !dailyContext) clearRunPayload()
    this.audio.stamp()
    this.audio.setBgmScene('lobby')

    const isNewBest = !dirtyRun && !dailyContext && this.score > this.bestScore
    if (isNewBest) {
      this.bestScore = this.score
      try {
        localStorage.setItem(STORAGE_KEYS.BEST, String(this.bestScore))
      } catch {
        // ignore
      }
    }

    const grade = this.computeGrade(victory)
    const chMeta = getStageMeta(this.chapterId)
    // 单局结算保底星辉结晶（受单局硬上限约束；阵亡/早退绝不触发章节解锁）
    const gradeBonus = grade === 'SSS' ? 24 : grade === 'SS' ? 16 : grade === 'S' ? 10 : 5
    const settleRaw = Math.round((this.stageNum * 2.5 + gradeBonus) * chMeta.crystalMul * (1 + this.talentBonuses.crystalBonusPct))
    if (!dailyContext) this.awardRunCrystals(settleRaw)
    const nextMeta = chMeta.nextChapterId ? getStageMeta(chMeta.nextChapterId) : undefined
    const nextChLabel = nextMeta ? `第 ${nextMeta.index} 幕 · ${nextMeta.name}` : undefined
    const unlockHeroName = chMeta.unlockHeroId ? CHARS[chMeta.unlockHeroId]?.name : undefined
    const newlyUnlocked = dirtyRun || dailyContext
      ? []
      : progression.recordStageReached(
          this.chapterId,
          this.stageNum,
          grade,
          chMeta.unlockHeroId,
          chMeta.nextChapterId,
          nextChLabel,
          unlockHeroName,
          false
        )

    const totalDmg = Object.values(this.damageStats).reduce((a, b) => a + b, 0) || 1
    const breakdown = Object.entries(this.damageStats)
      .map(([id, dmg]) => {
        const w = findWeapon(id)
        const name =
          id === 'primary'
            ? `${CHARS[this.player.charId].title}（普攻）`
            : id === 'ult'
              ? `${CHARS[this.player.charId].ultName}（大招）`
              : id === 'heavy_shock'
                ? '重音羁绊·重低音震波'
                : w
                  ? w.name
                  : id
        const colorHex =
          id === 'primary'
            ? CHARS[this.player.charId].accentHex
            : id === 'ult'
              ? '#FBBF24'
              : w
                ? w.colorHex
                : '#38BDF8'
        return { id, name, dmg: Math.round(dmg), pct: Math.round((dmg / totalDmg) * 100), colorHex }
      })
      .sort((a, b) => b.dmg - a.dmg)
      .slice(0, 6)

    const highlightLine = dailyContext
      ? `每日星音挑战 · ${dailyContext.rule.name} · ${dailyAttemptKind === 'official' ? '今日首战正式记录' : '复盘练习'}`
      : dirtyRun
      ? '调试对局 · 本场数据不计入星音排行榜'
      : newlyUnlocked.length > 0
        ? `章节突破！已解锁 ${newlyUnlocked.join('、')}`
        : this.stageNum === 4
          ? '差一点！距离第 5 关前哨精英潮仅一步之遥'
          : this.stageNum === 9
            ? '差一点！距离第 10 关中场首领仅一步之遥'
            : this.stageNum === 14
              ? '差一点！距离第 15 关关底首领仅差临门一脚'
              : victory || this.stageNum >= 15
                ? `「${chMeta.name}」平安归来！最高连杀 ${this.maxComboStreak} 连击`
                : this.maxComboStreak >= 50
                  ? `本局高光：达成 ${this.maxComboStreak} 连击，星能共鸣拉满！`
                  : `本局击退 ${this.kills} 名异界魔物，下场试试凑齐 2 件羁绊！`

    const serialNum = String((this.score % 899) + 100).padStart(3, '0')
    this.setState('gameover')
    this.hooks.onGameOver({
      charId: this.player.charId,
      charName: CHARS[this.player.charId].name,
      chapterId: this.chapterId,
      chapterName: chMeta.name,
      stageNum: this.stageNum,
      mode: this.mode,
      score: this.score,
      bestScore: this.bestScore,
      isNewBest,
      kills: this.kills,
      maxComboStreak: this.maxComboStreak,
      gold: this.gold,
      crystalsEarned: this.runCrystalsEarned,
      crystalsTotal: progression.getStarCrystals(),
      runElapsed: this.runElapsed,
      grade,
      serial: `星域档案 2026-${serialNum}`,
      runSeed: this.runSeed,
      isDebugRun: dirtyRun,
      highlightLine,
      newlyUnlocked,
      damageBreakdown: breakdown,
      relics: this.relics.map((r) => ({ ...r })),
      synergies: this.getActiveSynergies(),
      emergences: this.getActiveEmergences().map((e) => `${e.name}（${e.desc}）`),
      daily: dailyContext ? {
        date: dailyContext.date,
        seed: dailyContext.seed,
        ruleName: dailyContext.rule.name,
        attemptKind: dailyAttemptKind || 'practice',
        featuredSynergies: dailyContext.featuredSynergies.map((id) => SYNERGIES[id].name),
        runId: this.dailyRunId,
        onlineTicketId: this.dailyOnlineTicketId || undefined,
        voidedByDebug: this.dailyVoidedByDebug
      } : undefined
    })
  }

  getRenderSnapshot(dt: number): RenderSnapshot {
    const blinkDrops = !this.stageDef.bossType && this.stagePhase === 'combat' && this.stageTimer > 0 && this.stageTimer <= 5.0
    return {
      sceneId: this.sceneDef.id,
      elapsed: this.elapsed,
      dt,
      shake: this.shake,
      camKickX: this.camKickX,
      camKickY: this.camKickY,
      hurtVignette: this.hurtVignette,
      comboStreak: this.comboStreak,
      feverTimer: this.feverTimer,
      stagePhase: this.stagePhase,
      blinkDrops,
      camX: this.camX,
      camY: this.camY,
      camScale: this.camScale,
      visW: this.visW,
      visH: this.visH,
      isCoarsePointer: this.isCoarsePointer,
      showHudCanvas: this.state === 'playing' || this.state === 'paused',
      pillars: this.pillars,
      player: this.state === 'title' ? null : this.player,
      lockedTarget: this.lockedTarget,
      relicLevels: this.relicLevels,
      reachMul: this.getReachMul(),
      weaponSizeMul: this.getWeaponSizeMul(),
      extraSummons: this.getExtraSummons(),
      enemies: this.enemies,
      spawnRifts: this.spawnRifts,
      hazards: this.hazards,
      pianoZones: this.pianoZones,
      soundPillars: this.soundPillars,
      spotlights: this.spotlights,
      laserBeams: this.laserBeams,
      critScars: this.critScars,
      clearWave: this.clearWave,
      shopEntity: this.shopEntity,
      speakers: this.speakers,
      feverZone: this.feverZone,
      gimmickZones: this.gimmickZones,
      projectiles: this.projectiles,
      orbitSwords: this.orbitSwords.map((os) => ({
        x: os.x,
        y: os.y,
        ang: os.ang,
        lv: this.relicLevels.orbit_swords || 1,
        scale: weaponSizeScale(this.relicLevels.orbit_swords || 1, this.getWeaponSizeMul()),
        piercing: os.state === 'pierce',
        trail: os.trail
      })),
      voidClones: this.voidClones,
      blackHoles: this.blackHoles,
      slashes: this.slashes,
      blasts: this.blasts,
      bolts: this.bolts,
      decals: this.decals,
      xpGems: this.xpGems,
      goldCoins: this.goldCoins,
      pickups: this.pickups,
      particles: this.particles,
      sparks: this.sparks,
      ghosts: this.ghosts,
      floatTexts: this.floatTexts
    }
  }

  // ============ 属性计算与辅助方法 ============

  getXpNeed(): number {
    return expToNextLevel(this.player.level)
  }

  getMaxShield(): number {
    return Math.floor(this.player.maxHp * 0.5)
  }

  private clampShield(): void {
    this.player.shield = Math.max(0, Math.min(this.getMaxShield(), this.player.shield))
  }

  private addShield(amount: number): number {
    if (amount <= 0) return 0
    const cap = this.getMaxShield()
    const before = this.player.shield
    this.player.shield = Math.min(cap, before + amount)
    const gained = Math.max(0, Math.round(this.player.shield - before))
    if (gained > 0 && this.stagePhase === 'combat') {
      this.triggerShieldResonanceBlast()
    }
    return gained
  }

  private setShieldAtLeast(target: number): void {
    this.player.shield = Math.min(this.getMaxShield(), Math.max(this.player.shield, target))
  }

  private clampWeaponCd(rawCd: number): number {
    return Math.max(LIMITS.MIN_WEAPON_CD, rawCd)
  }

  private getExtraSummons(): number {
    return this.getSynergyTier('void') >= 2 ? 1 : 0
  }

  private awardRunCrystals(rawAmount: number): number {
    if (debugState.isDebugRun || this.daily) return 0
    const remain = Math.max(0, this.runCrystalCap - this.runCrystalsEarned)
    if (remain <= 0) return 0
    const grant = Math.min(remain, Math.max(0, Math.floor(rawAmount)))
    if (grant <= 0) return 0
    const credited = progression.addStarCrystals(grant, false)
    this.runCrystalsEarned += credited
    return credited
  }

  private getDmgMul(): number {
    const might = (this.boons.might || 0) * 0.14
    const activeTier2Count = this.getActiveSynergies().filter((s) => s.tier >= 2).length
    const starLink = (this.boons.ch_star_link || 0) * activeTier2Count * 0.10
    const coinDmg = this.stageCoinFlipMode === 'dmg' ? 0.50 : 0
    const pactLone = this.pacts.has('pact_lone_star') ? 0.35 : 0
    const clutchFury = this.boons.g_clutch_fury && this.player.hp < this.player.maxHp * 0.5 ? 0.22 * this.boons.g_clutch_fury : 0
    const goldEdge = this.boons.g_gold_edge ? Math.min(0.24, Math.floor(this.gold / 100) * 0.03 * this.boons.g_gold_edge) : 0
    const vitalPower = vitalPowerBonus(this.player.maxHp, this.boons.b_vital_power || 0, this.pacts.has('pact_blood_oath'))
    const blindFury = this.pacts.has('pact_blind_fury') ? 0.55 : 0
    const dailyOutpost = this.dailyRuleId === 'endless_outpost' ? 1.20 : 1
    return (1 + might + this.gearBonuses.dmgBonus + starLink + coinDmg + pactLone + clutchFury + goldEdge + vitalPower + blindFury) * dailyOutpost
  }

  /** 升级三选一的实时对比文案：都基于同一套生效公式，不写死静态 Lv.1 效果。 */
  private getBoonUpgradeDesc(id: string, cur: number, fallback: string): string {
    const next = cur + 1
    const pct = (v: number) => `${Math.round(v * 100)}%`
    let before = ''
    let after = ''
    switch (id) {
      case 'might': before = `全伤 +${pct(cur * 0.14)}`; after = `全伤 +${pct(next * 0.14)}`; break
      case 'haste': before = `攻速 +${pct(cur * 0.14)}`; after = `攻速 +${pct(next * 0.14)}`; break
      case 'agility': before = `移速 +${pct(cur * 0.09)} / 闪避冷却 -${pct(cur * 0.10)}`; after = `移速 +${pct(next * 0.09)} / 闪避冷却 -${pct(next * 0.10)}`; break
      case 'crit': before = `暴击率 +${pct(cur * 0.10)} / 暴伤 +${pct(cur * 0.22)}`; after = `暴击率 +${pct(next * 0.10)} / 暴伤 +${pct(next * 0.22)}`; break
      case 'weapon_cd': before = `全武装冷却 -${pct(Math.min(0.72, cur * 0.12))}`; after = `全武装冷却 -${pct(Math.min(0.72, next * 0.12))}`; break
      case 'weapon_size': before = `体积范围 +${pct(cur * 0.14)}`; after = `体积范围 +${pct(next * 0.14)}`; break
      case 'pickup': before = `拾取范围 +${42 * cur}（上限 +40%）`; after = `拾取范围 +${42 * next}（上限 +40%）`; break
      case 'regen': before = `最大生命 +${8 * cur} / 每10秒回血 ${cur > 0 ? 3 : 0}`; after = `最大生命 +${8 * next} / 每10秒回血 3`; break
      case 'b_heavy_frame': before = `最大生命 +${35 * cur} / 减伤 ${pct(heavyFrameReduction(cur))} / 移速 -${2 * cur}%`; after = `最大生命 +${35 * next} / 减伤 ${pct(heavyFrameReduction(next))} / 移速 -${2 * next}%`; break
      case 'b_vital_power': before = `每20生命全伤 +${(3.5 * cur).toFixed(1)}%`; after = `每20生命全伤 +${(3.5 * next).toFixed(1)}%`; break
      case 'b_titan_scale': before = `每40生命体积 +${(3.5 * cur).toFixed(1)}%`; after = `每40生命体积 +${(3.5 * next).toFixed(1)}%`; break
      case 'b_thorn_rebound': before = `反伤 ${pct(1 + Math.max(0, cur - 1) * 0.22)} 最大生命`; after = `反伤 ${pct(1 + Math.max(0, next - 1) * 0.22)} 最大生命`; break
      case 'b_overheal_shield': before = `溢出转盾 ${pct(1.5 * cur)}`; after = `溢出转盾 ${pct(1.5 * next)}`; break
      case 'b_eternal_ember': before = `每关永续最大生命 +${12 * cur}`; after = `每关永续最大生命 +${12 * next}`; break
      default:
        return cur > 0 ? `Lv.${cur} → Lv.${next} · ${fallback}` : fallback
    }
    return cur > 0 ? `Lv.${cur} → Lv.${next} · ${before} → ${after}` : `${fallback}（升级后：${after}）`
  }

  private getPrimaryDmgMul(): number {
    const chAmp = (this.boons.ch_star_amplify || 0) * 0.12
    return this.getDmgMul() + chAmp + this.talentBonuses.primaryDmgPct
  }

  private getWeaponDmgMul(...tags: SynergyTag[]): number {
    let mul = this.getDmgMul() + this.talentBonuses.weaponDmgPct
    for (const t of tags) {
      if (t === 'starblade') mul += (this.boons.syn_starblade || 0) * 0.16
      else if (t === 'pulse') mul += (this.boons.syn_pulse || 0) * 0.16
      else if (t === 'void') mul += (this.boons.syn_void || 0) * 0.16
      else if (t === 'rift') mul += (this.boons.syn_rift || 0) * 0.16
    }
    // 连击包「节拍叠浪」：每 25 连击全武装伤 +6%（上限 300 连 -> +72%）
    if (this.boons.c_tempo_wave && this.comboStreak >= 25) {
      const steps = Math.min(12, Math.floor(this.comboStreak / 25))
      mul += steps * 0.06 * this.boons.c_tempo_wave
    }
    // 契约「碎星契约」：全武装伤害 +42%
    if (this.pacts.has('pact_shatter_star')) mul += 0.42
    // 千早爱音重做大招「星海超频」：全武装伤害 +60%
    if (this.player.anonOverclockTimer > 0) mul *= 1.60
    // V2.1 平衡微调：在 V2 (0.70×) 基础上统一上调 +15%（0.805×），兼顾割草爽感与硬核压迫感
    return mul * 0.805
  }

  private getWeaponSizeMul(): number {
    let mul = 1 + (this.boons.weapon_size || 0) * 0.14 + (this.gearBonuses.weaponSizeBonus || 0)
    mul += (this.boons.ch_tide_gather || 0) * 0.10 + (this.boons.ch_star_amplify || 0) * 0.12
    // 连击包「节拍叠浪」：每 25 连击武装体积 +3%（上限 300 连）
    if (this.boons.c_tempo_wave && this.comboStreak >= 25) {
      const steps = Math.min(12, Math.floor(this.comboStreak / 25))
      mul += steps * 0.03 * this.boons.c_tempo_wave
    }
    if (this.pacts.has('pact_void_overclock')) mul += 0.18
    mul += titanScaleBonus(this.player.maxHp, this.boons.b_titan_scale || 0)
    return Math.min(3.2, mul)
  }

  private getProjectileSpeedMul(): number {
    const sb2 = this.getSynergyTier('starblade') >= 2 ? 0.20 : 0
    const synSb = (this.boons.syn_starblade || 0) * 0.12
    return 1 + sb2 + synSb
  }

  private getAtkSpdMul(): number {
    const haste = (this.boons.haste || 0) * 0.14
    const fever = this.feverTimer > 0 ? 0.40 : 0
    const mutUlt = this.player.mutsumiUltBowTimer > 0 ? 0.55 : 0
    const ringBonus = this.inStarlightRing ? 0.20 : 0
    const deflectBuff = this.player.anonDeflectBuffTimer > 0 ? 0.20 : 0
    const clockSurge = this.boons.ch_clock_surge ? Math.min(0.30, Math.floor(this.comboStreak / 30) * 0.05 * this.boons.ch_clock_surge) : 0
    return 1 + haste + this.gearBonuses.atkSpdBonus + fever + mutUlt + ringBonus + deflectBuff + clockSurge
  }

  private getMaxWeaponSlots(): number {
    return this.dailyRuleId === 'minimalist' ? 4 : LIMITS.MAX_RELIC_SLOTS
  }

  private getMaxBoonSlots(): number {
    return this.dailyRuleId === 'starblade' ? Math.min(LIMITS.MAX_BOON_SLOTS, 6) : LIMITS.MAX_BOON_SLOTS
  }

  private getWeaponRateMul(): number {
    // 武装触发冷却乘法叠加：武装超频祝福 + 器材 + 章节 + 狂热 + 百连狂热 + 契约 + 爱音星海超频
    let cdReduction =
      (this.boons.weapon_cd || 0) * 0.12 +
      (this.gearBonuses.weaponCdBonus || 0) +
      (this.boons.ch_neon_cd || 0) * (this.comboStreak >= 50 ? 0.16 : 0.10) +
      (this.boons.ch_corridor_pace || 0) * 0.08 +
      (this.pacts.has('pact_horde_fuse') ? 0.12 : 0)
    cdReduction = Math.min(0.72, cdReduction)
    let rate = 1 / Math.max(0.28, 1 - cdReduction)
    if (this.feverTimer > 0) rate *= 1.25
    if (this.stageOverclockTimer > 0) rate *= 1.25
    if (this.boons.c_hundred_fever && this.comboStreak >= 100) rate *= 1.25
    if (this.pacts.has('pact_void_overclock')) rate *= 1.28
    if (this.player.anonOverclockTimer > 0) rate *= 1.45
    if (this.talentBonuses.weaponFreqPct > 0) rate *= 1 + this.talentBonuses.weaponFreqPct
    if (this.pacts.has('pact_burn_life')) rate *= 1.35
    if (this.dailyRuleId === 'overdrive') rate *= 1.25
    return rate
  }

  private getPrimaryInterval(): number {
    const base = CHARS[this.player.charId].primaryInterval
    return Math.max(0.11, base / this.getAtkSpdMul())
  }

  private getMoveSpeed(): number {
    const base = CHARS[this.player.charId].speed
    const agi = (this.boons.agility || 0) * 0.09
    const pace = (this.boons.ch_corridor_pace || 0) * 0.08
    const frostDash = this.dashAfterBuffTimer > 0 ? 0.18 : 0
    const critEcho = this.critEchoTimer > 0 ? 0.10 : 0
    const deflectBuff = this.player.anonDeflectBuffTimer > 0 ? 0.15 : 0
    const coinCurse = this.stageCoinFlipMode === 'cursed' ? -0.15 : 0
    const feverSpd = this.feverTimer > 0 ? 0.20 : 0
    const anonUlt = this.player.anonOverclockTimer > 0 ? 0.55 : 0
    const bloodOathMove = this.pacts.has('pact_blood_oath') ? -0.18 : 0
    const heavyMove = -(this.boons.b_heavy_frame || 0) * 0.02
    return Math.max(
      110,
      base *
        (1 + agi + pace + frostDash + critEcho + deflectBuff + coinCurse + feverSpd + anonUlt + this.gearBonuses.moveBonus + this.talentBonuses.moveSpeedPct + bloodOathMove + heavyMove) *
        debugState.overrides.playerSpeedMul
    )
  }

  private getDashMaxCd(): number {
    const clutchCd = this.boons.g_clutch_fury && this.player.hp < this.player.maxHp * 0.5 ? 0.15 * this.boons.g_clutch_fury : 0
    const red =
      (this.boons.agility || 0) * 0.1 +
      (this.boons.syn_aegis || 0) * 0.08 +
      (this.boons.ch_mirage_dash || 0) * 0.12 +
      (this.getSynergyTier('aegis') >= 2 ? 0.15 : 0) +
      clutchCd +
      this.gearBonuses.moveBonus * 0.8 +
      this.talentBonuses.dashCdPct
    const pactPenalty = this.pacts.has('pact_void_overclock') ? 1.38 : 1.0
    const charMul = CHARS[this.player.charId].dashCdMul
    return Math.max(0.85, 2.6 * charMul * Math.max(0.45, 1 - red) * pactPenalty)
  }

  private getCritChance(): number {
    const base = CHARS[this.player.charId].crit
    const boon =
      (this.boons.crit || 0) * 0.1 +
      (this.boons.syn_rift || 0) * 0.06 +
      (this.boons.ch_mirror_split || 0) * 0.06 +
      (this.boons.g_crit_echo || 0) * 0.07
    const rift2 = this.getSynergyTier('rift') >= 2 ? 0.12 : 0
    const frostDash = this.dashAfterBuffTimer > 0 ? 0.10 : 0
    const runeBonus = this.inArcaneRune ? 0.2 : 0
    const pactGlass = this.pacts.has('pact_glass_edge') ? 0.20 : 0
    const dailyCrit = this.dailyRuleId === 'frenzy' ? 0.20 : 0
    return Math.min(0.95, base + boon + this.gearBonuses.critBonus + this.talentBonuses.critChance + rift2 + frostDash + runeBonus + pactGlass + dailyCrit)
  }

  private getCritDmgMul(): number {
    const boon = (this.boons.crit || 0) * 0.22 + (this.boons.ch_sand_jackpot || 0) * 0.25
    const comboLinger = this.boons.c_combo_linger && this.comboStreak >= 50 ? 0.30 : 0
    const nyamuPassive = this.player.charId === 'nyamu' && this.comboStreak >= 30 ? 0.22 : 0
    const pactGlass = this.pacts.has('pact_glass_edge') ? 0.45 : 0
    const burnLife = this.pacts.has('pact_burn_life') ? 0.40 : 0
    return 1.65 + boon + this.gearBonuses.critDmgBonus + this.talentBonuses.critDmgBonus + comboLinger + nyamuPassive + pactGlass + burnLife
  }

  private getReachMul(): number {
    const pulse2 = this.getSynergyTier('pulse') >= 2 ? 0.22 : 0
    const grav = (this.boons.t_gravity_pull || 0) * 0.10
    return Math.min(1.65, 1 + pulse2 + grav)
  }

  private getKnockbackMul(): number {
    const pulse2 = this.getSynergyTier('pulse') >= 2 ? 0.24 : 0
    const synPulse = (this.boons.syn_pulse || 0) * 0.18
    const wallImpact = (this.boons.ch_wall_impact || 0) * 0.22
    // 全武备击退力度统一回调 -50%，避免怪群被弹飞过远影响割草手感
    return (1 + pulse2 + synPulse + wallImpact) * 0.5
  }

  getPickupRange(): number {
    const boon = (this.boons.pickup || 0) * 42 + (this.boons.ch_tide_gather || 0) * 30
    const base = 86 + boon + this.gearBonuses.pickupRange + this.talentBonuses.pickupRange
    const bonusPct = Math.min(PICKUP_BONUS_CAP, (base - 86) / 86 + (this.getSynergyTier('aegis') >= 2 ? 0.35 : 0))
    const blindPenalty = this.pacts.has('pact_blind_fury') ? 0.65 : 1.0
    return Math.round(86 * (1 + bonusPct) * blindPenalty)
  }

  private addOrUpgradeWeapon(id: string): void {
    const ex = this.relics.find((r) => r.id === id)
    let reachedLv = 1
    if (ex) {
      ex.lv = Math.min(LIMITS.MAX_WEAPON_LV, ex.lv + 1)
      reachedLv = ex.lv
    } else if (this.relics.length < this.getMaxWeaponSlots() && !this.pacts.has('pact_lone_star')) {
      this.relics.push({ id, lv: 1 })
      reachedLv = 1
    }
    this.rebuildRelicLevels()
    if (reachedLv === 4 || reachedLv === 8) {
      const w = findWeapon(id)
      if (reachedLv === 8) this.triggerScreenShake(8)
      else this.triggerMicroImpact('heavy', 0, -1)
      this.blasts.push({ x: this.player.x, y: this.player.y, r: reachedLv === 8 ? 220 : 150, color: w?.colorNum || 0xfde047, life: 0.45, maxLife: 0.45, rune: true })
      this.addParticles(this.player.x, this.player.y, 0xfde047, 18, 200)
      if (w) {
        this.addFloatText(this.player.x, this.player.y - 44, `${w.name} Lv.${reachedLv} 质变！`, 0xfde047, 1.35)
      }
    }
  }

  private rebuildRelicLevels(): void {
    this.relicLevels = {}
    for (const r of this.relics) this.relicLevels[r.id] = r.lv
  }

  private applyBoon(id: string): void {
    if (id === 'lifesteal' || id === 'vamp' || id === 'charge') return
    const cur = this.boons[id] || 0
    const ownedCount = Object.values(this.boons).filter((v) => v > 0).length
    if (cur === 0 && ownedCount >= this.getMaxBoonSlots()) return
    if (cur >= LIMITS.MAX_BOON_LV) return
    if (id === 'regen') {
      if (cur >= LIMITS.MAX_REGEN_STACKS) return
      this.boons.regen = cur + 1
      this.player.maxHp += 8
      this.healPlayer(8, false)
      return
    }
    const def = findBoon(id)
    if (def?.maxStacks && cur >= def.maxStacks) return
    this.boons[id] = cur + 1
    if (id === 'vitality') {
      this.player.maxHp += 18
      this.healPlayer(20, true)
    } else if (id === 'ch_bloom_ward') {
      this.player.maxHp += 15
      this.healPlayer(15, false)
    } else if (id === 'aegis') {
      this.addShield(22)
    } else if (id === 'b_heavy_frame') {
      this.player.maxHp += 35
      this.player.hp += 35
    } else if (id === 'b_overheal_shield') {
      this.clampShield()
    }
  }

  private applyGearCard(item: ShopItemState): void {
    const existing = this.gearBoughtMap.get(item.id)
    if (existing) existing.count++
    else this.gearBoughtMap.set(item.id, { id: item.id, icon: item.icon, name: item.name, count: 1 })
    const v = item.val || 0
    switch (item.stat) {
      case 'pickupRange':
        this.gearBonuses.pickupRange += v
        break
      case 'dmgBonus':
        this.gearBonuses.dmgBonus += v
        break
      case 'atkSpdBonus':
        this.gearBonuses.atkSpdBonus += v
        break
      case 'moveBonus':
        this.gearBonuses.moveBonus += v
        break
      case 'critBonus':
        this.gearBonuses.critBonus += v
        this.gearBonuses.critDmgBonus += 0.18
        break
      case 'maxHpBonus':
        this.player.maxHp += v
        this.healPlayer(v, true)
        break
      case 'weaponCdBonus':
        this.gearBonuses.weaponCdBonus = (this.gearBonuses.weaponCdBonus || 0) + v
        break
      case 'weaponSizeBonus':
        this.gearBonuses.weaponSizeBonus = (this.gearBonuses.weaponSizeBonus || 0) + v
        break
      case 'allBonus':
        this.gearBonuses.dmgBonus += 0.16
        this.gearBonuses.atkSpdBonus += 0.12
        this.gearBonuses.critBonus += 0.08
        this.gearBonuses.weaponSizeBonus = (this.gearBonuses.weaponSizeBonus || 0) + 0.10
        break
    }
  }

  private applySupplyCard(item: ShopItemState): void {
    if (item.supplyKind === 'heal') {
      this.healPlayer(item.val || 35, true)
    } else if (item.supplyKind === 'fullheal') {
      this.player.maxHp += 10
      this.player.hp = this.player.maxHp
      this.audio.heal()
    } else if (item.supplyKind === 'tempShield') {
      const v = item.val || 36
      this.addShield(v)
      this.gearBonuses.nextTempShield += v
    } else if (item.supplyKind === 'overclock') {
      this.gearBonuses.nextOverclockSec = (this.gearBonuses.nextOverclockSec || 0) + (item.val || 12)
      this.audio.boon()
    }
  }

  private applyPactCard(pactId: string): void {
    this.pacts.add(pactId)
    if (pactId === 'pact_shatter_star') {
      this.player.maxHp = Math.max(30, Math.round(this.player.maxHp * 0.72))
      this.player.hp = Math.min(this.player.hp, this.player.maxHp)
      this.clampShield()
    } else if (pactId === 'pact_greed_prism') {
      this.gold += 120
    } else if (pactId === 'pact_blood_oath') {
      const gain = Math.round(this.player.maxHp * 0.45)
      this.player.maxHp += gain
      this.player.hp += gain
    } else if (pactId === 'pact_doom_wheel' && this.relics.length > 0) {
      const pool = this.relics.filter((r) => r.lv < LIMITS.MAX_WEAPON_LV)
      for (let i = 0; i < 2 && pool.length > 0; i++) {
        const idx = Math.floor(Math.random() * pool.length)
        const r = pool.splice(idx, 1)[0]
        r.lv = Math.min(LIMITS.MAX_WEAPON_LV, r.lv + 1)
      }
      this.rebuildRelicLevels()
    }
  }

  private collidesPillar(x: number, y: number, r: number): boolean {
    for (const p of this.pillars) {
      // 写实地标锚点与碰撞严格对齐底座椭圆（anchor 0.5, 0.88）：不再用方形占位体卡脚
      const cx = p.x + p.w * 0.5
      const cy = p.y + p.h * 0.88
      const rx = p.w * 0.58
      const ry = p.h * 0.42
      const dx = (x - cx) / (rx + r)
      const dy = (y - cy) / (ry + r)
      if (dx * dx + dy * dy < 1) return true
    }
    return false
  }

  private findNearestEnemy(x: number, y: number, maxRange: number, skip?: Set<number>): EnemyEntity | null {
    let best: EnemyEntity | null = null
    let bestD = maxRange
    const cands = this.enemyGrid.query(x, y, maxRange)
    for (const e of cands) {
      if (e.hp <= 0 || (skip && skip.has(e.id))) continue
      const d = Math.hypot(e.x - x, e.y - y)
      if (d < bestD) {
        bestD = d
        best = e
      }
    }
    return best
  }

  private findNearestSpeaker(x: number, y: number, maxRange: number): SpeakerEntity | null {
    let best: SpeakerEntity | null = null
    let bestD = maxRange
    for (const sp of this.speakers) {
      const d = Math.hypot(sp.x - x, sp.y - y)
      if (d < bestD) {
        bestD = d
        best = sp
      }
    }
    return best
  }

  private addParticles(x: number, y: number, color: number, count: number, spd: number): void {
    for (let i = 0; i < count; i++) {
      if (this.particles.length >= LIMITS.MAX_PARTICLES) {
        const old = this.particles.shift()!
        this.particlePool.release(old)
      }
      const pt = this.particlePool.acquire()
      const a = Math.random() * Math.PI * 2
      const v = spd * (0.35 + Math.random() * 0.75)
      pt.x = x
      pt.y = y
      pt.z = 6 + Math.random() * 10
      pt.vz = 90 + Math.random() * 110
      pt.vx = Math.cos(a) * v
      pt.vy = Math.sin(a) * v
      pt.r = 2.5 + Math.random() * 3.0
      pt.color = color
      pt.life = 0.36 + Math.random() * 0.24
      pt.maxLife = pt.life
      this.particles.push(pt)
    }
  }

  private addSparks(x: number, y: number, color: number, count: number): void {
    for (let i = 0; i < count; i++) {
      if (this.sparks.length >= LIMITS.MAX_SPARKS) {
        const old = this.sparks.shift()!
        this.sparkPool.release(old)
      }
      const sp = this.sparkPool.acquire()
      const a = Math.random() * Math.PI * 2
      const v = 160 + Math.random() * 220
      sp.x = x
      sp.y = y
      sp.vx = Math.cos(a) * v
      sp.vy = Math.sin(a) * v
      sp.color = color
      sp.life = 0.16 + Math.random() * 0.12
      sp.maxLife = sp.life
      this.sparks.push(sp)
    }
  }

  private addFloatText(x: number, y: number, text: string, color: number, scale = 1, vx = 0, vy = -55): void {
    if (this.floatTexts.length >= LIMITS.MAX_FLOAT_TEXTS) {
      const old = this.floatTexts.shift()!
      this.floatTextPool.release(old)
    }
    const ft = this.floatTextPool.acquire()
    ft.x = x
    ft.y = y
    ft.vx = vx
    ft.vy = vy
    ft.text = text
    ft.color = color
    ft.scale = scale
    ft.life = 0.65
    ft.maxLife = 0.65
    this.floatTexts.push(ft)
  }

  private clearStageEntities(): void {
    this.enemyPool.releaseAll(this.enemies)
    this.projPool.releaseAll(this.projectiles)
    this.gemPool.releaseAll(this.xpGems)
    this.coinPool.releaseAll(this.goldCoins)
    this.particlePool.releaseAll(this.particles)
    this.sparkPool.releaseAll(this.sparks)
    this.floatTextPool.releaseAll(this.floatTexts)
    this.spawnRifts.length = 0
    this.hazards.length = 0
    this.pianoZones.length = 0
    this.soundPillars.length = 0
    this.spotlights.length = 0
    this.laserBeams.length = 0
    this.critScars.length = 0
    this.player.weaponTrail.length = 0
    this.player.weaponTimer = 0
    this.player.ultSpinTimer = 0
    this.slashes.length = 0
    this.blasts.length = 0
    this.bolts.length = 0
    this.decals.length = 0
    this.pickups.length = 0
    this.ghosts.length = 0
    this.speakers.length = 0
    this.gimmickZones.length = 0
    this.orbitSwords.length = 0
    this.voidClones.length = 0
    this.blackHoles.length = 0
    this.feverZone = null
    this.lockedTarget = null
    this.bossEntity = null
    this.pendingSecondBoss = null
  }

  private persistSave(inShop: boolean): void {
    // 调试对局绝不覆盖普通玩家的本地存档；每日会话只写自己的独立检查点。
    if (debugState.isDebugRun) return
    if (this.daily) { this.persistDailyCheckpoint(); return }
    saveRunPayload({
      saveVersion: STORAGE_KEYS.SAVE_VERSION,
      savedAt: Date.now(),
      charId: this.player.charId,
      chapterId: this.chapterId,
      stageNum: this.stageNum,
      mode: this.mode,
      inShop,
      isPactShop: this.isPactShop,
      runSeed: this.runSeed,
      score: this.score,
      gold: this.gold,
      kills: this.kills,
      runElapsed: this.runElapsed,
      hp: this.player.hp,
      maxHp: this.player.maxHp,
      shield: this.player.shield,
      energy: this.player.energy,
      ultCdRemain: this.player.ultCdRemain,
      ultMaxCd: this.player.ultMaxCd,
      level: this.player.level,
      xp: this.player.xp,
      boons: { ...this.boons },
      pacts: [...this.pacts],
      runThemePacks: [...this.runThemePacks],
      relics: this.relics.map((r) => ({ ...r })),
      gearBonuses: { ...this.gearBonuses },
      damageStats: { ...this.damageStats },
      shopItems: this.shopItems.map((it) => (it ? { ...it } : null)),
      shopLockedMemory: this.shopLockedMemory.map((it) => (it ? { ...it } : null)),
      shopRefreshCount: this.shopRefreshCount
    })
  }

  private setState(next: GameState): void {
    this.state = next
    this.hooks.onStateChange(next)
  }

  // ============ 开发者调试控制台专用接口（解耦触发并标记 isDebugRun） ============

  private ensureActiveRunForDebug(): void {
    if (this.state === 'title' || this.state === 'gameover') {
      if (!this.daily) this.runSeed = generateNormalRunSeed()
      const ch = CHARS[this.selectedChar]
      this.player.charId = this.selectedChar
      this.player.maxHp = ch.hp
      this.player.hp = ch.hp
      this.player.shield = ch.shield
      this.player.ultMaxCd = ch.ultCdSec
      this.player.ultCdRemain = ch.ultCdSec
      this.player.energy = 0
      this.player.level = 1
      this.player.xp = 0
      this.boons = {}
      this.pacts.clear()
      if (this.runThemePacks.length !== 2) this.runThemePacks = ['gambler', 'combo']
      this.relics = []
      this.relicLevels = {}
      this.gearBonuses = createEmptyGearBonuses()
      this.damageStats = {}
      this.score = 0
      this.gold = 0
      this.kills = 0
      this.runElapsed = 0
    }
  }

  debugJumpToStage(stageNum: number): void {
    debugState.markDebugRun()
    this.ensureActiveRunForDebug()
    const clamped = Math.max(1, Math.min(99, Math.round(stageNum)))
    if (clamped >= 21) this.mode = 'endless'
    else if (clamped >= 16) this.mode = 'hard'
    else this.mode = 'normal'
    this.runCrystalCap = getRunCrystalCap(getStageMeta(this.chapterId).index, clamped >= 16)
    this.enterStage(clamped)
  }

  debugForceClearToShop(forcePact = false): void {
    debugState.markDebugRun()
    this.ensureActiveRunForDebug()
    this.clearStageEntities()
    this.enterIntermission(forcePact)
  }

  debugPreviewScene(sceneId: SceneId): void {
    const found = SCENES.find((s) => s.id === sceneId)
    if (found) {
      this.chapterId = sceneId
      this.sceneDef = found
      this.emitHud()
    }
  }

  debugFullHeal(): void {
    debugState.markDebugRun()
    this.player.hp = this.player.maxHp
    this.emitHud()
  }

  debugSetHpRatio(ratio: number): void {
    debugState.markDebugRun()
    this.player.hp = Math.max(1, Math.round(this.player.maxHp * ratio))
    this.player.shield = 0
    this.emitHud()
  }

  debugFillUlt(): void {
    debugState.markDebugRun()
    this.player.ultCdRemain = 0
    this.player.energy = 100
    this.emitHud()
  }

  debugFillFever(): void {
    debugState.markDebugRun()
    this.ensureActiveRunForDebug()
    this.feverGauge = 100
    this.triggerStarFever()
  }

  debugAddGold(amount: number): void {
    debugState.markDebugRun()
    this.gold = Math.max(0, this.gold + amount)
    if (this.state === 'shop') {
      this.hooks.onOpenShop(this.shopItems, this.getShopRefreshCost(), this.gold, this.isPactShop)
    }
    this.emitHud()
  }

  debugOpenDraft(): void {
    debugState.markDebugRun()
    this.ensureActiveRunForDebug()
    this.pendingLevelUps = Math.max(1, this.pendingLevelUps)
    this.openNextDraft()
  }

  debugAddLevels(count: number): void {
    debugState.markDebugRun()
    this.player.level += Math.max(1, count)
    this.player.xp = 0
    this.emitHud()
  }

  debugSpawnPickup(type: 'magnet' | 'heart'): void {
    debugState.markDebugRun()
    const x = Math.min(WORLD.PLAY_MAX_X - 40, this.player.x + 64)
    this.pickups.push({ type, x, y: this.player.y, val: type === 'heart' ? 24 : 1 })
  }

  debugSetWeaponLevel(weaponId: string, lv: number): void {
    debugState.markDebugRun()
    const target = Math.max(0, Math.min(LIMITS.MAX_WEAPON_LV, lv))
    const idx = this.relics.findIndex((r) => r.id === weaponId)
    if (target === 0) {
      if (idx !== -1) this.relics.splice(idx, 1)
    } else if (idx !== -1) {
      this.relics[idx].lv = target
    } else if (this.relics.length < LIMITS.MAX_RELIC_SLOTS) {
      this.relics.push({ id: weaponId, lv: target })
    }
    this.rebuildRelicLevels()
    this.emitHud()
  }

  debugMaxAllWeapons(): void {
    debugState.markDebugRun()
    this.relics = WEAPONS.slice(0, LIMITS.MAX_RELIC_SLOTS).map((w) => ({ id: w.id, lv: LIMITS.MAX_WEAPON_LV }))
    this.rebuildRelicLevels()
    this.emitHud()
  }

  debugClearAllWeapons(): void {
    debugState.markDebugRun()
    this.relics = []
    this.rebuildRelicLevels()
    this.emitHud()
  }

  debugAddBoon(boonId: string): void {
    debugState.markDebugRun()
    this.applyBoon(boonId)
    this.emitHud()
  }

  debugResetBoons(): void {
    debugState.markDebugRun()
    this.boons = {}
    const ch = CHARS[this.player.charId]
    this.player.maxHp = ch.hp
    this.player.hp = Math.min(this.player.hp, this.player.maxHp)
    this.clampShield()
    this.emitHud()
  }

  debugAddGearCard(gearId: string): void {
    debugState.markDebugRun()
    const g = GEAR_CARDS.find((c) => c.id === gearId)
    if (!g) return
    this.applyGearCard({
      kind: 'gear',
      id: g.id,
      icon: g.icon,
      tier: g.tier,
      catLabel: '调试器材',
      name: g.name,
      desc: g.desc,
      stat: g.stat,
      val: g.val,
      price: 0,
      sold: false,
      locked: false
    })
    this.emitHud()
  }

  debugResetGear(): void {
    debugState.markDebugRun()
    this.gearBonuses = createEmptyGearBonuses()
    this.emitHud()
  }

  debugClearEnemies(): void {
    debugState.markDebugRun()
    const dummy = this.enemies.find((e) => e.isDummy) || null
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i]
      if (e.isDummy) continue
      this.enemies.splice(i, 1)
      this.enemyPool.release(e)
    }
    this.spawnRifts.length = 0
    this.bossEntity = null
    if (!dummy) this.lockedTarget = null
    this.emitHud()
  }

  debugClearEnemyProjectiles(): void {
    debugState.markDebugRun()
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const pr = this.projectiles[i]
      if (!pr.fromPlayer) {
        this.projectiles.splice(i, 1)
        pr.trail.length = 0
        this.projPool.release(pr)
      }
    }
  }

  hasDummy(): boolean {
    return this.enemies.some((e) => e.isDummy)
  }

  debugToggleDummy(): boolean {
    debugState.markDebugRun()
    const idx = this.enemies.findIndex((e) => e.isDummy)
    if (idx !== -1) {
      const e = this.enemies.splice(idx, 1)[0]
      e.isDummy = false
      this.enemyPool.release(e)
      debugState.resetDummyTelemetry()
      return false
    }
    this.ensureActiveRunForDebug()
    if (this.state !== 'playing') this.enterStage(this.stageNum)
    debugState.resetDummyTelemetry()
    const dx = Math.cos(this.player.aim) * 145
    const dy = Math.sin(this.player.aim) * 145
    const tx = Math.max(WORLD.PLAY_MIN_X + 60, Math.min(WORLD.PLAY_MAX_X - 60, this.player.x + dx))
    const ty = Math.max(WORLD.PLAY_MIN_Y + 60, Math.min(WORLD.PLAY_MAX_Y - 60, this.player.y + dy))
    const d = this.spawnEnemyAt('golem', tx, ty, false, false, true)
    if (!d) return false
    d.isDummy = true
    d.isElite = false
    d.r = 26
    d.hp = 100000
    d.maxHp = 100000
    d.speed = 0
    d.contactDmg = 0
    return true
  }

  debugSpawnEnemyEdge(type: EnemyType, count: number): void {
    debugState.markDebugRun()
    this.ensureActiveRunForDebug()
    if (this.state !== 'playing') this.enterStage(this.stageNum)
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2
      const dist = Math.min(this.visW, this.visH) * 0.44
      const x = Math.max(WORLD.PLAY_MIN_X + 24, Math.min(WORLD.PLAY_MAX_X - 24, this.player.x + Math.cos(ang) * dist))
      const y = Math.max(WORLD.PLAY_MIN_Y + 24, Math.min(WORLD.PLAY_MAX_Y - 24, this.player.y + Math.sin(ang) * dist))
      this.spawnEnemyAt(type, x, y, false)
    }
  }

  debugSpawnBoss(type: 'midboss' | 'boss' | 'pale_eclipse' | 'void_seraph'): void {
    debugState.markDebugRun()
    this.ensureActiveRunForDebug()
    if (this.state !== 'playing') this.enterStage(this.stageNum)
    const x = Math.max(WORLD.PLAY_MIN_X + 80, Math.min(WORLD.PLAY_MAX_X - 80, this.player.x + 260))
    const y = this.player.y
    this.bossSpawned = true
    this.spawnEnemyAt(type, x, y, true)
    this.emitHud()
  }

  debugHalveBossHp(): boolean {
    debugState.markDebugRun()
    const b = this.bossEntity || this.enemies.find((e) => e.type === 'boss' || e.type === 'midboss' || e.type === 'pale_eclipse' || e.type === 'void_seraph')
    if (!b) return false
    b.hp = Math.max(1, Math.floor(b.maxHp * 0.49))
    this.emitHud()
    return true
  }

  debugApplyPreset(presetId: 'A' | 'B' | 'C' | 'D'): void {
    debugState.markDebugRun()
    const ch = CHARS[this.selectedChar]
    this.player.charId = this.selectedChar
    this.player.maxHp = ch.hp
    this.player.hp = ch.hp
    this.player.shield = ch.shield
    this.player.energy = 0
    this.player.xp = 0
    this.boons = {}
    this.gearBonuses = createEmptyGearBonuses()
    this.damageStats = {}
    this.score = 0
    this.kills = 0

    if (presetId === 'A') {
      this.mode = 'normal'
      this.player.level = 1
      this.gold = 0
      this.relics = []
      this.rebuildRelicLevels()
      this.enterStage(1)
    } else if (presetId === 'B') {
      this.mode = 'normal'
      this.player.level = 7
      this.gold = 120
      this.relics = [
        { id: 'pick_star', lv: 3 },
        { id: 'haruhikage_score', lv: 2 },
        { id: 'arc_pedal', lv: 2 }
      ]
      this.boons = { might: 2, haste: 1, crit: 1, vitality: 1 }
      this.player.maxHp = ch.hp + 18
      this.player.hp = this.player.maxHp
      this.rebuildRelicLevels()
      this.enterStage(5)
    } else if (presetId === 'C') {
      this.mode = 'normal'
      this.player.level = 14
      this.gold = 260
      this.relics = [
        { id: 'pick_star', lv: 4 },
        { id: 'haruhikage_score', lv: 4 },
        { id: 'reverb_pedal', lv: 4 },
        { id: 'arc_pedal', lv: 4 },
        { id: 'sakiko_keys', lv: 4 }
      ]
      this.boons = { might: 3, haste: 2, crit: 2, weapon_size: 2, vitality: 2, aegis: 1 }
      this.player.maxHp = ch.hp + 36
      this.player.hp = this.player.maxHp
      this.rebuildRelicLevels()
      this.enterStage(10)
    } else {
      this.mode = 'normal'
      this.player.level = 20
      this.gold = 500
      this.relics = [
        { id: 'astral_orb', lv: 8 },
        { id: 'thrown_blade', lv: 8 },
        { id: 'prism_ricochet', lv: 8 },
        { id: 'orbit_swords', lv: 8 },
        { id: 'reverb_pedal', lv: 8 },
        { id: 'sakiko_keys', lv: 8 }
      ]
      this.boons = { might: 5, haste: 4, crit: 3, weapon_size: 3, weapon_cd: 3, vitality: 3, regen: 2, aegis: 2 }
      this.player.maxHp = ch.hp + 70
      this.player.hp = this.player.maxHp
      this.rebuildRelicLevels()
      this.enterStage(15)
    }
    this.emitHud()
  }

  emitHud(): void {
    const se = this.shopEntity
    const inShopRange = Boolean(
      this.stagePhase === 'intermission' && se && se.landed && Math.hypot(this.player.x - se.x, this.player.y - se.y) < 115
    )
    const stageDuration = this.stageDef.bossType ? this.stageDef.vanguardDuration || 14 : this.stageDef.duration || 35
    const feverGauge = this.feverTimer > 0 ? Math.max(0, Math.min(100, Math.round((this.feverTimer / 8.0) * 100))) : Math.round(this.feverGauge)
    const playerScreenX = (this.player.x - this.camX) * this.camScale
    const playerScreenY = (this.player.y - this.camY) * this.camScale
    this.hooks.onHudUpdate({
      state: this.state,
      stagePhase: this.stagePhase,
      charId: this.player.charId,
      chapterId: this.chapterId,
      chapterName: getStageMeta(this.chapterId).name,
      stageNum: this.stageNum,
      stageName: this.stageDef.name,
      scene: this.sceneDef,
      mode: this.mode,
      hp: this.player.hp,
      maxHp: this.player.maxHp,
      shield: this.player.shield,
      energy: this.player.energy,
      ultCdRemain: this.player.ultCdRemain,
      ultMaxCd: this.player.ultMaxCd,
      level: this.player.level,
      xp: this.player.xp,
      xpNeed: this.getXpNeed(),
      gold: this.gold,
      crystalsRun: this.runCrystalsEarned,
      crystalsRunCap: this.runCrystalCap,
      crystalsCapReached: this.runCrystalsEarned >= this.runCrystalCap,
      crystalsTotal: progression.getStarCrystals(),
      boonCount: Object.values(this.boons).filter((v) => v > 0).length,
      boonSlotCap: LIMITS.MAX_BOON_SLOTS,
      score: this.score,
      kills: this.kills,
      comboStreak: this.comboStreak,
      maxComboStreak: this.maxComboStreak,
      feverTimer: this.feverTimer,
      feverGauge,
      timerSec: this.stageDef.bossType ? Math.max(0, this.vanguardTimer) : Math.max(0, this.stageTimer),
      stageDuration,
      isBossStage: Boolean(this.stageDef.bossType),
      bossName: this.stageDef.name,
      bossHp: this.bossEntity ? Math.max(0, this.bossEntity.hp) : 0,
      bossMaxHp: this.bossEntity ? this.bossEntity.maxHp : 0,
      dashCd: this.player.dashCd,
      dashMaxCd: this.getDashMaxCd(),
      relics: this.relics,
      boons: { ...this.boons },
      pacts: [...this.pacts],
      runThemeLabels: this.runThemePacks.map((id) => THEME_PACKS[id].name),
      isPactShop: this.isPactShop,
      gearBadges: [...this.gearBoughtMap.values()],
      synergies: this.getActiveSynergies(),
      emergences: this.getActiveEmergences(),
      draftRerolls: this.draftRerolls,
      draftBanishes: this.draftBanishes,
      playerScreenX,
      playerScreenY,
      inShopRange
    })
  }
}

function normalizeAngle(a: number): number {
  let x = a
  while (x > Math.PI) x -= Math.PI * 2
  while (x < -Math.PI) x += Math.PI * 2
  return x
}
