export interface DebugOverrides {
  enemyHpMul: number
  enemyDmgMul: number
  spawnIntervalMul: number
  primaryDmgMul: number
  weaponDmgMul: number
  playerSpeedMul: number
}

export interface DebugFlags {
  godMode: boolean
  infiniteUlt: boolean
  noShopRefreshScaling: boolean
  pauseAutoSpawn: boolean
  forceElite: boolean
}

export interface DebugOverlayFlags {
  showHitboxes: boolean
  showAttackBoxes: boolean
  showPickupRange: boolean
  showSpawnBoundary: boolean
  showAnchors: boolean
}

export type DamageCategory = 'primary' | 'ult' | 'weapon'

interface TimedSample {
  t: number
  val: number
  cat?: DamageCategory
}

export interface DebugMetricsSnapshot {
  fps: number
  dps5s: number
  hps5s: number
  sharePrimary: number
  shareUlt: number
  shareWeapon: number
  dummyDps3s: number
  dummyMaxCrit: number
}

export function createDefaultOverrides(): DebugOverrides {
  return {
    enemyHpMul: 1.0,
    enemyDmgMul: 1.0,
    spawnIntervalMul: 1.0,
    primaryDmgMul: 1.0,
    weaponDmgMul: 1.0,
    playerSpeedMul: 1.0
  }
}

export function isDebugConsoleAllowed(): boolean {
  if (import.meta.env.DEV) return true
  try {
    return new URLSearchParams(window.location.search).get('debug') === '1'
  } catch {
    return false
  }
}

export class DebugState {
  readonly enabled: boolean = isDebugConsoleAllowed()

  /** 本局是否触发过任何修改战局的调试操作（用于隔离榜单与存档） */
  isDebugRun = false

  /** 面板展开状态与迷你遥测条可见状态 */
  panelOpen = false
  telemetryVisible = true

  /** 时间倍率控制 */
  timeScale = 1.0
  stepOncePending = false

  /** 热调参倍率（默认全 1.0，未调整时与线上数值 100% 一致） */
  overrides: DebugOverrides = createDefaultOverrides()

  /** 战斗开关 */
  flags: DebugFlags = {
    godMode: false,
    infiniteUlt: false,
    noShopRefreshScaling: false,
    pauseAutoSpawn: false,
    forceElite: false
  }

  /** 渲染线框开关（全关时 DebugOverlay 零开销） */
  overlay: DebugOverlayFlags = {
    showHitboxes: false,
    showAttackBoxes: false,
    showPickupRange: false,
    showSpawnBoundary: false,
    showAnchors: false
  }

  // 滑动窗口统计
  private dmgSamples: TimedSample[] = []
  private healSamples: TimedSample[] = []
  private dummySamples: TimedSample[] = []
  private dummyMaxCrit = 0
  private fpsSmooth = 60

  private debugRunListeners: Array<() => void> = []
  /** 控制器订阅“本局刚被调试操作弄脏”的时机，用来立即撤销每日首战检查点。 */
  onDebugRunMarked(listener: () => void): () => void {
    this.debugRunListeners.push(listener)
    return () => { this.debugRunListeners = this.debugRunListeners.filter((l) => l !== listener) }
  }

  markDebugRun(): void {
    const wasDirty = this.isDebugRun
    this.isDebugRun = true
    if (!wasDirty) for (const listener of [...this.debugRunListeners]) listener()
  }

  hasAnyOverrideOrFlagActive(): boolean {
    const o = this.overrides
    const f = this.flags
    return (
      o.enemyHpMul !== 1 ||
      o.enemyDmgMul !== 1 ||
      o.spawnIntervalMul !== 1 ||
      o.primaryDmgMul !== 1 ||
      o.weaponDmgMul !== 1 ||
      o.playerSpeedMul !== 1 ||
      f.godMode ||
      f.infiniteUlt ||
      f.noShopRefreshScaling ||
      f.pauseAutoSpawn ||
      f.forceElite ||
      this.timeScale !== 1
    )
  }

  resetRunTelemetry(): void {
    this.dmgSamples.length = 0
    this.healSamples.length = 0
    this.dummySamples.length = 0
    this.dummyMaxCrit = 0
    this.isDebugRun = this.hasAnyOverrideOrFlagActive()
  }

  resetDummyTelemetry(): void {
    this.dummySamples.length = 0
    this.dummyMaxCrit = 0
  }

  resetOverrides(): void {
    this.overrides = createDefaultOverrides()
  }

  hasAnyOverlayEnabled(): boolean {
    const ov = this.overlay
    return ov.showHitboxes || ov.showAttackBoxes || ov.showPickupRange || ov.showSpawnBoundary || ov.showAnchors
  }

  recordFrame(rawDtSec: number): void {
    if (rawDtSec <= 0.0001) return
    const inst = Math.min(240, 1 / rawDtSec)
    this.fpsSmooth = this.fpsSmooth * 0.88 + inst * 0.12
  }

  recordDamage(amount: number, source: string, isCrit: boolean, isDummy: boolean): void {
    if (!this.enabled || amount <= 0) return
    const now = performance.now() * 0.001
    const cat: DamageCategory = source === 'primary' ? 'primary' : source === 'ult' ? 'ult' : 'weapon'
    this.dmgSamples.push({ t: now, val: amount, cat })
    if (isDummy) {
      this.dummySamples.push({ t: now, val: amount })
      if (isCrit && amount > this.dummyMaxCrit) {
        this.dummyMaxCrit = amount
      }
    }
  }

  recordHeal(amount: number): void {
    if (!this.enabled || amount <= 0) return
    const now = performance.now() * 0.001
    this.healSamples.push({ t: now, val: amount })
  }

  getMetrics(): DebugMetricsSnapshot {
    const now = performance.now() * 0.001
    const cut5 = now - 5.0
    const cut3 = now - 3.0

    while (this.dmgSamples.length > 0 && this.dmgSamples[0].t < cut5) this.dmgSamples.shift()
    while (this.healSamples.length > 0 && this.healSamples[0].t < cut5) this.healSamples.shift()
    while (this.dummySamples.length > 0 && this.dummySamples[0].t < cut3) this.dummySamples.shift()

    let totalDmg = 0
    let pDmg = 0
    let uDmg = 0
    let wDmg = 0
    for (let i = 0; i < this.dmgSamples.length; i++) {
      const s = this.dmgSamples[i]
      totalDmg += s.val
      if (s.cat === 'primary') pDmg += s.val
      else if (s.cat === 'ult') uDmg += s.val
      else wDmg += s.val
    }

    let totalHeal = 0
    for (let i = 0; i < this.healSamples.length; i++) totalHeal += this.healSamples[i].val

    let dummyDmg = 0
    for (let i = 0; i < this.dummySamples.length; i++) dummyDmg += this.dummySamples[i].val

    const denom = totalDmg > 0 ? totalDmg : 1
    return {
      fps: Math.round(this.fpsSmooth),
      dps5s: Math.round(totalDmg / 5.0),
      hps5s: Number((totalHeal / 5.0).toFixed(1)),
      sharePrimary: totalDmg > 0 ? Math.round((pDmg / denom) * 100) : 0,
      shareUlt: totalDmg > 0 ? Math.round((uDmg / denom) * 100) : 0,
      shareWeapon: totalDmg > 0 ? Math.round((wDmg / denom) * 100) : 0,
      dummyDps3s: Math.round(dummyDmg / 3.0),
      dummyMaxCrit: Math.round(this.dummyMaxCrit)
    }
  }
}

export const debugState = new DebugState()
