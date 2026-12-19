import { BGM_CONFIG, STORAGE_KEYS } from '../data/config'

export type BgmScene = 'lobby' | 'battle' | 'boss' | 'shop'

interface HtmlAudioEntry {
  audio: HTMLAudioElement
  fade: number
  failed: boolean
}

const ALL_SCENES: BgmScene[] = ['lobby', 'battle', 'boss', 'shop']

interface AmbientPattern {
  stepMs: number
  /** 空灵底垫和弦（每 8 步切一次柔和 Pad） */
  pads: number[][]
  /** 清透星点琶音 / 旋律音 */
  arp: number[]
  /** 脉冲低音 */
  bass: number[]
  arpWave: OscillatorType
  bassWave: OscillatorType
  padVol: number
  arpVol: number
  bassVol: number
  arpDecay: number
  filterHz: number
}

const AMBIENT_PATTERNS: Record<BgmScene, AmbientPattern> = {
  // 1. 大厅 / 角色养成：空灵缓拍星际 Pad 和弦（静谧高级、不吵耳）
  lobby: {
    stepMs: 420,
    pads: [
      [220.0, 261.63, 329.63, 392.0],
      [174.61, 220.0, 261.63, 329.63],
      [196.0, 246.94, 293.66, 392.0],
      [164.81, 196.0, 246.94, 329.63]
    ],
    arp: [659.25, 0, 783.99, 0, 880.0, 0, 659.25, 587.33, 523.25, 0, 659.25, 0, 783.99, 0, 659.25, 0],
    bass: [110.0, 0, 0, 0, 87.31, 0, 0, 0, 98.0, 0, 0, 0, 82.41, 0, 0, 0],
    arpWave: 'sine',
    bassWave: 'sine',
    padVol: 0.022,
    arpVol: 0.032,
    bassVol: 0.036,
    arpDecay: 0.72,
    filterHz: 1850
  },
  // 2. 常规异界探索：轻快律动合成脉冲低音 + 清透星点琶音
  battle: {
    stepMs: 215,
    pads: [
      [261.63, 329.63, 392.0],
      [220.0, 261.63, 329.63],
      [174.61, 220.0, 261.63],
      [196.0, 246.94, 293.66]
    ],
    arp: [523.25, 659.25, 783.99, 659.25, 880.0, 783.99, 659.25, 0, 587.33, 659.25, 783.99, 1046.5, 880.0, 783.99, 659.25, 587.33],
    bass: [130.81, 0, 130.81, 196.0, 110.0, 0, 110.0, 164.81, 87.31, 0, 87.31, 130.81, 98.0, 0, 146.83, 123.47],
    arpWave: 'triangle',
    bassWave: 'triangle',
    padVol: 0.016,
    arpVol: 0.028,
    bassVol: 0.044,
    arpDecay: 0.24,
    filterHz: 2300
  },
  // 3. 首领战 / 星能狂热爆发：略微拉高律动感与张力
  boss: {
    stepMs: 178,
    pads: [
      [220.0, 261.63, 329.63],
      [196.0, 233.08, 293.66],
      [174.61, 220.0, 261.63],
      [164.81, 207.65, 246.94]
    ],
    arp: [440.0, 523.25, 659.25, 523.25, 587.33, 523.25, 466.16, 440.0, 659.25, 587.33, 523.25, 440.0, 523.25, 659.25, 783.99, 659.25],
    bass: [110.0, 110.0, 164.81, 110.0, 98.0, 98.0, 146.83, 98.0, 87.31, 87.31, 130.81, 87.31, 82.41, 98.0, 110.0, 123.47],
    arpWave: 'triangle',
    bassWave: 'sawtooth',
    padVol: 0.018,
    arpVol: 0.032,
    bassVol: 0.038,
    arpDecay: 0.20,
    filterHz: 2100
  },
  // 4. 裂隙秘宝商铺 / 代价商铺：柔和悬疑暗调氛围音
  shop: {
    stepMs: 360,
    pads: [
      [196.0, 233.08, 293.66, 369.99],
      [174.61, 207.65, 261.63, 329.63],
      [155.56, 196.0, 233.08, 293.66],
      [146.83, 185.0, 220.0, 293.66]
    ],
    arp: [587.33, 0, 523.25, 466.16, 0, 392.0, 466.16, 0, 523.25, 0, 466.16, 392.0, 369.99, 0, 440.0, 0],
    bass: [98.0, 0, 0, 146.83, 87.31, 0, 0, 130.81, 77.78, 0, 0, 116.54, 73.42, 0, 0, 110.0],
    arpWave: 'sine',
    bassWave: 'triangle',
    padVol: 0.022,
    arpVol: 0.026,
    bassVol: 0.034,
    arpDecay: 0.58,
    filterHz: 1450
  }
}

export class AudioManager {
  private ctx: AudioContext | null = null
  private bgmMaster: GainNode | null = null
  private bgmFilter: BiquadFilterNode | null = null
  private sfxMaster: GainNode | null = null
  private sceneGains: Partial<Record<BgmScene, GainNode>> = {}
  private htmlAudios: Partial<Record<BgmScene, HtmlAudioEntry>> = {}
  private muted = false
  private bgmMuted = false
  private sfxMuted = false
  private bgmVol = 0.65
  private sfxVol = 0.80
  private unlocked = false
  private currentScene: BgmScene | null = null
  private seqTimer: number | null = null
  private seqStep = 0
  private lastHitSfxAt = 0
  private hitSfxBurst = 0

  constructor() {
    try {
      this.muted = localStorage.getItem(STORAGE_KEYS.MUTE) === '1'
      this.bgmMuted = localStorage.getItem(STORAGE_KEYS.BGM_MUTE) === '1'
      this.sfxMuted = localStorage.getItem(STORAGE_KEYS.SFX_MUTE) === '1'
      const bv = parseFloat(localStorage.getItem(STORAGE_KEYS.BGM_VOL) || '')
      const sv = parseFloat(localStorage.getItem(STORAGE_KEYS.SFX_VOL) || '')
      if (!Number.isNaN(bv)) this.bgmVol = Math.max(0, Math.min(1, bv))
      if (!Number.isNaN(sv)) this.sfxVol = Math.max(0, Math.min(1, sv))
    } catch {
      // ignore
    }
  }

  private ensureCtx(): AudioContext | null {
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
      if (!AC) return null
      this.ctx = new AC()
      this.bgmFilter = this.ctx.createBiquadFilter()
      this.bgmFilter.type = 'lowpass'
      this.bgmFilter.frequency.setValueAtTime(1900, this.ctx.currentTime)
      this.bgmFilter.Q.setValueAtTime(0.7, this.ctx.currentTime)

      this.bgmMaster = this.ctx.createGain()
      this.sfxMaster = this.ctx.createGain()
      this.bgmFilter.connect(this.bgmMaster)
      this.bgmMaster.connect(this.ctx.destination)
      this.sfxMaster.connect(this.ctx.destination)
      this.applyVolumes(true)
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {})
    }
    return this.ctx
  }

  private effectiveBgmVol(): number {
    return this.muted || this.bgmMuted ? 0 : this.bgmVol
  }

  private effectiveSfxVol(): number {
    return this.muted || this.sfxMuted ? 0 : this.sfxVol
  }

  private applyVolumes(immediate: boolean): void {
    if (!this.ctx || !this.bgmMaster || !this.sfxMaster) return
    const now = this.ctx.currentTime
    const bv = Math.max(0.0001, this.effectiveBgmVol())
    const sv = Math.max(0.0001, this.effectiveSfxVol())
    if (immediate) {
      this.bgmMaster.gain.setValueAtTime(bv, now)
      this.sfxMaster.gain.setValueAtTime(sv, now)
    } else {
      this.bgmMaster.gain.cancelScheduledValues(now)
      this.bgmMaster.gain.setTargetAtTime(bv, now, 0.06)
      this.sfxMaster.gain.cancelScheduledValues(now)
      this.sfxMaster.gain.setTargetAtTime(sv, now, 0.04)
    }
    ALL_SCENES.forEach((k) => {
      const entry = this.htmlAudios[k]
      if (entry) {
        const base = BGM_CONFIG.tracks[k].volume
        entry.audio.volume = Math.max(0, Math.min(1, entry.fade * this.effectiveBgmVol() * base))
      }
    })
  }

  unlock(): void {
    if (this.unlocked) {
      if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume().catch(() => {})
      return
    }
    this.unlocked = true
    this.ensureCtx()
    if (!this.currentScene) this.setBgmScene('lobby')
    else this.startBgmEngine()
  }

  private getSceneGain(scene: BgmScene): GainNode | null {
    const c = this.ensureCtx()
    if (!c || !this.bgmFilter) return null
    if (!this.sceneGains[scene]) {
      const g = c.createGain()
      g.gain.setValueAtTime(0.0001, c.currentTime)
      g.connect(this.bgmFilter)
      this.sceneGains[scene] = g
    }
    return this.sceneGains[scene]!
  }

  private playSynthStep(): void {
    if (!this.unlocked || this.effectiveBgmVol() <= 0.001 || !this.ctx || this.ctx.state !== 'running' || !this.currentScene) return
    const tCfg = BGM_CONFIG.tracks[this.currentScene]
    const hEntry = this.htmlAudios[this.currentScene]
    if (tCfg.url && hEntry && !hEntry.failed) return

    const pat = AMBIENT_PATTERNS[this.currentScene]
    const sg = this.getSceneGain(this.currentScene)
    if (!sg) return
    const now = this.ctx.currentTime
    const idx = this.seqStep % pat.arp.length

    // 柔和空灵 Pad 和弦（每 4 拍轻抚铺底，带缓慢淡入淡出）
    if (idx % 4 === 0) {
      const chord = pat.pads[Math.floor(this.seqStep / 4) % pat.pads.length]
      const padDur = (pat.stepMs * 4.2) / 1000
      for (const freq of chord) {
        const op = this.ctx.createOscillator()
        const gp = this.ctx.createGain()
        op.type = 'sine'
        op.frequency.setValueAtTime(freq, now)
        gp.gain.setValueAtTime(0.0001, now)
        gp.gain.exponentialRampToValueAtTime(pat.padVol, now + padDur * 0.35)
        gp.gain.exponentialRampToValueAtTime(0.0001, now + padDur)
        op.connect(gp)
        gp.connect(sg)
        op.start(now)
        op.stop(now + padDur + 0.05)
      }
    }

    // 清透星点琶音
    const af = pat.arp[idx]
    if (af > 0) {
      const o1 = this.ctx.createOscillator()
      const g1 = this.ctx.createGain()
      o1.type = pat.arpWave
      o1.frequency.setValueAtTime(af, now)
      g1.gain.setValueAtTime(0.0001, now)
      g1.gain.exponentialRampToValueAtTime(pat.arpVol, now + 0.018)
      g1.gain.exponentialRampToValueAtTime(0.0001, now + pat.arpDecay)
      o1.connect(g1)
      g1.connect(sg)
      o1.start(now)
      o1.stop(now + pat.arpDecay + 0.04)
    }

    // 柔和低音脉冲
    const bf = pat.bass[idx]
    if (bf > 0) {
      const o2 = this.ctx.createOscillator()
      const g2 = this.ctx.createGain()
      o2.type = pat.bassWave
      o2.frequency.setValueAtTime(bf, now)
      g2.gain.setValueAtTime(0.0001, now)
      g2.gain.exponentialRampToValueAtTime(pat.bassVol, now + 0.015)
      g2.gain.exponentialRampToValueAtTime(0.0001, now + pat.arpDecay * 0.95)
      o2.connect(g2)
      g2.connect(sg)
      o2.start(now)
      o2.stop(now + pat.arpDecay + 0.04)
    }

    this.seqStep++
  }

  private restartSeqTimer(): void {
    if (this.seqTimer !== null) {
      window.clearInterval(this.seqTimer)
      this.seqTimer = null
    }
    if (!this.currentScene) return
    const pat = AMBIENT_PATTERNS[this.currentScene]
    this.seqTimer = window.setInterval(() => this.playSynthStep(), pat.stepMs)
  }

  private startBgmEngine(): void {
    const c = this.ensureCtx()
    if (!c || !this.currentScene) return
    const now = c.currentTime
    const fade = BGM_CONFIG.fadeSeconds

    if (this.bgmFilter) {
      this.bgmFilter.frequency.cancelScheduledValues(now)
      this.bgmFilter.frequency.setTargetAtTime(AMBIENT_PATTERNS[this.currentScene].filterHz, now, fade * 0.35)
    }

    // 0.8s 无缝 crossfade
    ALL_SCENES.forEach((sc) => {
      const g = this.getSceneGain(sc)
      if (!g) return
      g.gain.cancelScheduledValues(now)
      g.gain.setTargetAtTime(sc === this.currentScene ? 1.0 : 0.0001, now, fade * 0.32)
    })

    const tCfg = BGM_CONFIG.tracks[this.currentScene]
    if (tCfg.url) {
      if (!this.htmlAudios[this.currentScene]) {
        const el = new Audio(tCfg.url)
        el.loop = true
        el.preload = 'auto'
        const entry: HtmlAudioEntry = { audio: el, fade: 0, failed: false }
        el.addEventListener('error', () => {
          entry.failed = true
        })
        this.htmlAudios[this.currentScene] = entry
      }
      const cur = this.htmlAudios[this.currentScene]!
      if (!cur.failed) cur.audio.play().catch(() => {})
    }
    this.restartSeqTimer()
  }

  updateFades(dt: number): void {
    ALL_SCENES.forEach((k) => {
      const entry = this.htmlAudios[k]
      if (!entry || entry.failed) return
      const target = k === this.currentScene ? 1 : 0
      const rate = dt / Math.max(0.2, BGM_CONFIG.fadeSeconds)
      if (entry.fade < target) entry.fade = Math.min(target, entry.fade + rate)
      else if (entry.fade > target) entry.fade = Math.max(target, entry.fade - rate)
      const base = BGM_CONFIG.tracks[k].volume
      entry.audio.volume = Math.max(0, Math.min(1, entry.fade * this.effectiveBgmVol() * base))
      if (entry.fade <= 0.001 && !entry.audio.paused && target === 0) entry.audio.pause()
    })
  }

  setBgmScene(scene: BgmScene): void {
    if (this.currentScene === scene) return
    this.currentScene = scene
    this.seqStep = 0
    if (this.unlocked) this.startBgmEngine()
  }

  getCurrentScene(): BgmScene | null { return this.currentScene }
  isMuted(): boolean { return this.muted || (this.bgmMuted && this.sfxMuted) }
  isBgmMuted(): boolean { return this.muted || this.bgmMuted }
  isSfxMuted(): boolean { return this.muted || this.sfxMuted }
  getBgmVol(): number { return this.bgmVol }
  getSfxVol(): number { return this.sfxVol }

  setBgmVol(v: number): void {
    this.bgmVol = Math.max(0, Math.min(1, v))
    try { localStorage.setItem(STORAGE_KEYS.BGM_VOL, String(this.bgmVol)) } catch {}
    this.applyVolumes(false)
  }

  setSfxVol(v: number): void {
    this.sfxVol = Math.max(0, Math.min(1, v))
    try { localStorage.setItem(STORAGE_KEYS.SFX_VOL, String(this.sfxVol)) } catch {}
    this.applyVolumes(false)
  }

  toggleBgmMute(): boolean {
    if (this.muted) {
      this.muted = false
      this.bgmMuted = false
      try { localStorage.setItem(STORAGE_KEYS.MUTE, '0') } catch {}
    } else {
      this.bgmMuted = !this.bgmMuted
    }
    try { localStorage.setItem(STORAGE_KEYS.BGM_MUTE, this.bgmMuted ? '1' : '0') } catch {}
    this.applyVolumes(false)
    return this.isBgmMuted()
  }

  toggleSfxMute(): boolean {
    if (this.muted) {
      this.muted = false
      this.sfxMuted = false
      try { localStorage.setItem(STORAGE_KEYS.MUTE, '0') } catch {}
    } else {
      this.sfxMuted = !this.sfxMuted
    }
    try { localStorage.setItem(STORAGE_KEYS.SFX_MUTE, this.sfxMuted ? '1' : '0') } catch {}
    this.applyVolumes(false)
    return this.isSfxMuted()
  }

  toggleMute(): boolean {
    this.muted = !this.muted
    if (!this.muted) {
      this.bgmMuted = false
      this.sfxMuted = false
      try {
        localStorage.setItem(STORAGE_KEYS.BGM_MUTE, '0')
        localStorage.setItem(STORAGE_KEYS.SFX_MUTE, '0')
      } catch {}
    }
    try { localStorage.setItem(STORAGE_KEYS.MUTE, this.muted ? '1' : '0') } catch {}
    this.applyVolumes(false)
    return this.muted
  }

  private tone(freq: number, offset = 0, dur = 0.12, peak = 0.05, type: OscillatorType = 'triangle', endFreq?: number): void {
    if (this.effectiveSfxVol() <= 0.001) return
    const c = this.ensureCtx()
    if (!c || !this.sfxMaster) return
    const now = c.currentTime + offset
    const osc = c.createOscillator()
    const gain = c.createGain()
    osc.type = type
    osc.frequency.setValueAtTime(freq, now)
    if (endFreq) osc.frequency.exponentialRampToValueAtTime(endFreq, now + dur)
    gain.gain.setValueAtTime(0.0001, now)
    gain.gain.exponentialRampToValueAtTime(peak, now + 0.008)
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur)
    osc.connect(gain)
    gain.connect(this.sfxMaster)
    osc.start(now)
    osc.stop(now + dur + 0.02)
  }

  private allowHitSfx(): boolean {
    const now = performance.now()
    if (now - this.lastHitSfxAt > 48) {
      this.lastHitSfxAt = now
      this.hitSfxBurst = 1
      return true
    }
    if (this.hitSfxBurst < 3) {
      this.hitSfxBurst++
      return true
    }
    return false
  }

  slash(c: number): void {
    const f = [245, 310, 415][c % 3]
    this.tone(f * 0.55, 0, 0.16, 0.068, 'triangle', f * 0.34)
    this.tone(f, 0.008, 0.14, 0.062, 'sawtooth', f * 0.62)
    this.tone(f * 1.5, 0.015, 0.11, 0.042, 'sine', f * 1.85)
  }
  shoot(c: number): void {
    const f = [587.3, 659.3, 740.0, 880.0][c % 4]
    this.tone(f * 1.2, 0, 0.06, 0.048, 'triangle', f * 0.78)
    this.tone(f, 0.01, 0.11, 0.046, 'sine', f * 0.72)
  }
  chord(): void {
    this.tone(110.0, 0, 0.34, 0.072, 'triangle', 68)
    this.tone(293.7, 0, 0.25, 0.058, 'triangle')
    this.tone(440.0, 0.015, 0.25, 0.052, 'sine')
    this.tone(587.3, 0.03, 0.28, 0.048, 'sine')
  }
  ultReady(): void {
    this.tone(659.25, 0, 0.18, 0.072, 'sine')
    this.tone(880.0, 0.06, 0.22, 0.078, 'triangle')
    this.tone(1318.5, 0.12, 0.38, 0.072, 'sine')
  }
  ult(): void {
    ;[392, 493.9, 587.3, 784, 987.8].forEach((n, i) => this.tone(n, i * 0.045, 0.5, 0.072, 'triangle'))
  }
  dash(): void { this.tone(480, 0, 0.12, 0.048, 'sine', 200) }
  hit(material: 'soft' | 'armor' | 'normal' = 'normal', combo = 0): void {
    if (!this.allowHitSfx()) return
    const pitchMul = 1 + Math.min(0.32, combo * 0.004)
    if (material === 'soft') {
      this.tone(145 * pitchMul, 0, 0.075, 0.055, 'sine', 78 * pitchMul)
    } else if (material === 'armor') {
      this.tone(420 * pitchMul, 0, 0.065, 0.048, 'square', 220 * pitchMul)
      this.tone(190 * pitchMul, 0, 0.08, 0.045, 'triangle', 95)
    } else {
      this.tone(175 * pitchMul, 0, 0.065, 0.048, 'sawtooth', 90)
    }
  }
  shieldClang(): void {
    if (!this.allowHitSfx()) return
    this.tone(1280, 0, 0.12, 0.065, 'triangle', 740)
    this.tone(620, 0.01, 0.09, 0.05, 'square', 380)
  }
  vinylBounce(): void {
    if (!this.allowHitSfx()) return
    this.tone(135, 0, 0.14, 0.072, 'triangle', 62)
    this.tone(320, 0.01, 0.09, 0.036, 'sine', 190)
  }
  crit(combo = 0): void {
    if (!this.allowHitSfx()) return
    const pitchMul = 1 + Math.min(0.35, combo * 0.0045)
    this.tone(820 * pitchMul, 0, 0.12, 0.056, 'triangle', 1240 * pitchMul)
    this.tone(1568 * pitchMul, 0.015, 0.09, 0.038, 'sine', 1960 * pitchMul)
  }
  deflect(): void {
    this.tone(1046, 0, 0.18, 0.078, 'sine', 1568)
    this.tone(1568, 0.02, 0.14, 0.05, 'triangle', 2093)
  }
  hurt(): void { this.tone(145, 0, 0.22, 0.095, 'sawtooth', 62) }
  heal(): void { this.tone(523.3, 0, 0.15, 0.058, 'sine'); this.tone(659.3, 0.06, 0.2, 0.058, 'sine') }
  gem(): void { this.tone(840 + Math.random() * 140, 0, 0.06, 0.026, 'sine', 1240) }
  coin(): void { this.tone(1174, 0, 0.07, 0.036, 'triangle', 1568) }
  crystal(): void {
    this.tone(1318.5, 0, 0.14, 0.055, 'sine', 1760)
    this.tone(1975.5, 0.035, 0.18, 0.048, 'triangle', 2637)
  }
  magnet(): void {
    ;[440, 587.3, 784, 1174.7].forEach((n, i) => this.tone(n, i * 0.04, 0.24, 0.065, 'sine', n * 1.15))
  }
  pedalClick(): void {
    this.tone(1800, 0, 0.025, 0.075, 'square', 420)
    this.tone(240, 0.02, 0.08, 0.085, 'triangle', 110)
    this.tone(987.8, 0.05, 0.16, 0.058, 'sine')
  }
  vinylSlide(): void {
    this.tone(320, 0, 0.09, 0.045, 'triangle', 560)
  }
  speakerBoom(): void {
    this.tone(120, 0, 0.35, 0.12, 'sawtooth', 42)
    this.tone(620, 0.02, 0.25, 0.07, 'square', 180)
  }
  /** 星能共鸣满 100% 狂热爆发上扬和弦 */
  feverOn(): void {
    ;[523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((n, i) => {
      this.tone(n, i * 0.045, 0.42, 0.068, 'triangle', n * 1.03)
      this.tone(n * 1.5, i * 0.045 + 0.02, 0.32, 0.032, 'sine')
    })
  }
  stageClear(): void {
    ;[523.3, 659.3, 784.0, 1046.5, 1318.5].forEach((n, i) => this.tone(n, i * 0.075, 0.55, 0.075, 'triangle'))
  }
  shopDrop(): void {
    this.tone(196, 0, 0.22, 0.09, 'triangle', 88)
    this.tone(587.3, 0.06, 0.28, 0.065, 'sine', 880)
  }
  boon(): void {
    ;[523.3, 659.3, 784.0].forEach((n, i) => this.tone(n, i * 0.05, 0.3, 0.052, 'triangle'))
  }
  stamp(): void {
    this.tone(130, 0, 0.18, 0.11, 'sawtooth', 58)
    this.tone(523.3, 0.04, 0.35, 0.07, 'triangle', 784)
  }
}
