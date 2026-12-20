import './style.css'
import { type CharId } from './data/characters'
import { HEROES_REGISTRY, getHeroMeta, isHeroPlayableNow, type BandId } from './data/heroesRegistry'
import { STAGES_REGISTRY, getStageMeta, isChapterPlayableNow, type ChapterId } from './data/stagesRegistry'
import { progression } from './systems/progression'
import { GRADE_RULE_COPY } from './systems/gradeSystem'
import { SYNERGIES, WEAPONS, findWeapon, getWeaponUnlockHint, isWeaponAvailableForRun } from './data/weapons'
import { getHeroTalentTree, type TalentNodeDef } from './data/talents'
import { ALL_BOONS, PACT_CARDS, TIER_LABEL, findBoon } from './data/items'
import { ENEMY_STATS } from './data/stages'
import { LIMITS, STORAGE_KEYS } from './data/config'
import { getSvgIcon } from './systems/icons'
import { WebGLEngine } from './render/webglEngine'
import { LobbyPreviewRenderer } from './ui/lobbyPreview'
import {
  GameController,
  type DraftOption,
  type GameMode,
  type GameOverReport,
  type HudState
} from './game/gameController'
import type { ShopItemState } from './systems/save'
import { debugState } from './debug/debugState'
import type { DebugOverlay } from './debug/DebugOverlay'
import type { DebugConsole } from './debug/DebugConsole'
import {
  addLocalScore,
  deleteLocalScore,
  formatLocalDuration,
  formatLocalScoreTime,
  loadLegacyBestScore,
  loadLocalScores,
  LOCAL_MODE_LABEL,
  markLocalScoreUploaded,
  MAX_LOCAL_SCORES
} from './systems/localScores'
import { beginDailySession, settleDailyRun } from './systems/dailySessionCoordinator'
import { loadDailyCheckpoint } from './systems/dailyResume'
import {
  defaultOnlineNickname,
  fetchDailyOnlineLeaderboard,
  formatOnlineDuration,
  isOnlineLeaderboardEnabled,
  loadDailyIdentity,
  requestDailyOnlineTicket,
  sanitizeOnlineNickname,
  setDailyNickname,
  submitDailyOnlineScore,
  type DailyOnlineSubmitResult,
  type OnlineLeaderboardData,
  type OnlineLeaderboardEntry
} from './systems/dailyOnline'
import {
  beginDailyAttempt,
  claimDailyReward,
  formatDailyDate,
  generateDailyChallenge,
  getDailyDayState,
  msUntilDailyReset,
  recordDailyAttempt,
  type DailyChallengeConfig,
  type DailyRunRecord
} from './systems/dailyChallenge'

const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T

interface RankRecord {
  name: string
  score: number
  stage?: number
  char?: string
  charName?: string
  mode?: string
}

const ENEMY_CODEX_NAMES: Record<string, string> = {
  slime: '杂音史莱姆 · 弹跳近战基础杂音',
  goblin: '失谐小鬼 · 高速斜切逼近',
  bat: '失真音符蝙蝠 · 振翅群袭',
  knight: '重甲音箱骑士 · 举盾冲锋正面减伤 40%',
  stalker: '暗影琴弦猎手 · 短预警高速突进',
  bomber: '过载电容炸弹怪 · 阵亡触发延时爆裂',
  splitter: '裂变节拍怪 · 阵亡裂变两只迷你核',
  golem: '破音音箱傀儡 · 重装高抗击退肉盾',
  skeleton: '节拍器幽灵 · 远程红弹压制',
  mage: '紫红法师灵 · 三向扇形弹幕',
  turret: '四向音律炮台 · 固定火力点',
  abyss_jellyfish: '深渊荧光水母 · 漂浮灵动近战骚扰怪',
  rift_prism_eye: '裂隙棱镜眼球 · 远程高对比双发弹幕怪',
  clockwork_sentinel: '黄铜齿轮哨兵 · 重甲举盾前排单位',
  eclipse_wraith: '蚀月提灯幽灵 · 幽光三向扇形施法怪',
  frost_wolf: '霜晶冰狼 · 寒原敏捷突袭捕食者',
  arcane_grimoire: '秘纹魔导书 · 悬空三向秘法远程施法',
  mirror_harlequin: '裂镜假面使者 · 旋转四向折射弹幕怪',
  glitch_cube: '失重故障魔方 · 阵亡触发像素脉冲爆裂',
  midboss: '中场首领 · 异界守卫（第 10 关守门）',
  boss: '关底首领 · 章节魔王（第 15 关，50% 血转二阶段狂暴）',
  pale_eclipse: '终焉裁决者 · 苍白日蚀裁决者（第 2/3/6/8/9/10 章关底首领）',
  void_seraph: '星盘炽天使 · 星盘虚空炽天使（第 1/4/5/7/10 章关底首领）'
}

async function bootstrap(): Promise<void> {
  const mountEl = $<HTMLDivElement>('sc-app')
  const engine = new WebGLEngine()
  const lobbyPreview = new LobbyPreviewRenderer()
  await Promise.all([engine.init(mountEl), lobbyPreview.init()])

  let selectedHeroId: CharId = 'anon'
  let selectedStageId: ChapterId = 'stage_01_starlight_corridor'
  let talentHeroId: CharId = 'anon'
  let talentSelectedNodeId = 'anon_t1_hp'
  let talentFeedback = ''
  let selectedBandFilter: 'all' | BandId = 'all'
  let milestoneStageNum = 15
  let pickedDraftIndex: number | null = null
  let currentDraftOptions: DraftOption[] = []
  let currentReport: GameOverReport | null = null
  let currentDaily: DailyChallengeConfig | null = null
  let currentDailyRewardNotice = ''
  let dailyClockTimer: number | null = null
  let onlineBoardDay: 'today' | 'yesterday' = 'today'
  let onlineBoardData: OnlineLeaderboardData | null = null
  let onlineBoardRequestToken = 0
  let onlineDefaultName = '星音旅人#----'
  type OnlineReportState = { state: 'idle' | 'submitting' | 'ok' | 'unavailable'; message: string; result?: DailyOnlineSubmitResult }
  let currentOnlineReportState: OnlineReportState = { state: 'idle', message: '' }
  const onlineSubmitJobs = new WeakMap<object, Promise<DailyOnlineSubmitResult>>()
  let currentLocalScoreId: string | null = null
  let bannerTimer: number | null = null
  let cutInTimer: number | null = null
  let speechTimer: number | null = null
  let pauseOpenedFromLobby = false
  let lastHudCharId: CharId | null = null
  let lastHpLagPct = 100

  // 预填静态 SVG 图标（零系统 Emoji）
  $('sc-ico-coin').innerHTML = getSvgIcon('coin')
  $('sc-ico-crystal').innerHTML = getSvgIcon('crystal')
  $('sc-lobby-crystal-ico').innerHTML = getSvgIcon('crystal')
  $('sc-talent-crystal-ico').innerHTML = getSvgIcon('crystal')
  $('sc-shop-coin-ico').innerHTML = getSvgIcon('coin')
  $('sc-btn-pause').innerHTML = getSvgIcon('pause')

  const stagePreviewCanvas = $<HTMLCanvasElement>('sc-stage-preview-canvas')
  const stagePosterImg = $<HTMLImageElement>('sc-stage-poster-img')
  const heroPosterImg = $<HTMLImageElement>('sc-hero-poster')
  const heroWatermarkEl = $('sc-hero-watermark')
  const heroPreviewCanvas = $<HTMLCanvasElement>('sc-hero-preview-canvas')
  const hudAvatarCanvas = $<HTMLCanvasElement>('sc-hud-avatar-canvas')
  const cutinPosterImg = $<HTMLImageElement>('sc-cutin-poster')
  const cutinCanvas = $<HTMLCanvasElement>('sc-cutin-canvas')

  // 优先读取注册表中的精确 posterUrl，缺省时按 .webp -> .png -> .jpg 顺序容错，零多余 404
  const POSTER_EXTS = ['webp', 'png', 'jpg'] as const
  let heroPosterSeq = 0
  let cutinPosterSeq = 0

  function loadPosterWithFallback(
    imgEl: HTMLImageElement,
    heroId: string,
    getSeq: () => number,
    onFound: () => void,
    onMissing: () => void
  ): void {
    const seq = getSeq()
    const candidates: string[] = []
    const registeredUrl = getHeroMeta(heroId as CharId)?.posterUrl
    if (registeredUrl) candidates.push(registeredUrl)
    for (const ext of POSTER_EXTS) {
      const url = `./assets/posters/heroes/${heroId}.${ext}`
      if (!candidates.includes(url)) candidates.push(url)
    }
    let idx = 0
    const tryNext = () => {
      if (seq !== getSeq()) return
      if (idx >= candidates.length) {
        imgEl.hidden = true
        onMissing()
        return
      }
      const nextUrl = candidates[idx++]
      const probe = new Image()
      probe.onload = () => {
        if (seq !== getSeq()) return
        imgEl.src = probe.src
        imgEl.hidden = false
        onFound()
      }
      probe.onerror = () => {
        tryNext()
      }
      probe.src = nextUrl
    }
    imgEl.hidden = true
    tryNext()
  }

  function applyHeroTheme(heroId: string): void {
    const meta = getHeroMeta(heroId)
    mountEl.style.setProperty('--accent', meta.accentColor)
    mountEl.style.setProperty('--accent-2', meta.accentSecondary || '#f59e0b')
  }

  const game = new GameController({
    onStateChange(st) {
      $('sc-title-modal').hidden = st !== 'title'
      $('sc-draft-modal').hidden = st !== 'draft'
      $('sc-shop-modal').hidden = st !== 'shop'
      $('sc-pause-modal').hidden = st !== 'paused'
      $('sc-milestone-modal').hidden = st !== 'milestone'
      $('sc-report-modal').hidden = st !== 'gameover'

      const showHud = st === 'playing' || st === 'paused' || st === 'draft' || st === 'shop'
      $('sc-top-center').hidden = !showHud
      $('sc-hud-tl').hidden = !showHud
      $('sc-hud-tr').hidden = !showHud
      $('sc-action-orbs').hidden = st !== 'playing'
      $('sc-joy-zone').hidden = st !== 'playing'
      if (st === 'paused' && !pauseOpenedFromLobby) {
        $('sc-pause-seed').textContent = game.runSeed
        $('sc-pause-seed-row').hidden = false
      } else {
        $('sc-pause-seed-row').hidden = true
      }

      if (st === 'title') {
        pauseOpenedFromLobby = false
        renderLobby()
        refreshResumeButton()
        lobbyPreview.start(stagePreviewCanvas, heroPreviewCanvas)
      } else {
        $('sc-daily-modal').hidden = true
        if (dailyClockTimer !== null) { window.clearInterval(dailyClockTimer); dailyClockTimer = null }
        lobbyPreview.stop()
      }
    },
    onHudUpdate(hud) {
      renderHud(hud)
    },
    onBanner(title, sub, tone = 'normal') {
      const box = $('sc-banner')
      $('sc-banner-title').textContent = title
      $('sc-banner-sub').textContent = sub || ''
      box.className = `sc-banner tone-${tone}`
      box.hidden = false
      if (bannerTimer !== null) window.clearTimeout(bannerTimer)
      bannerTimer = window.setTimeout(() => {
        box.hidden = true
      }, 2400)
    },
    onOpenDraft(options, rerolls, banishes) {
      pickedDraftIndex = null
      currentDraftOptions = options
      renderVinylDraft(options, rerolls, banishes)
    },
    onOpenShop(items, refreshCost, gold, isPactShop) {
      renderPedalboardShop(items, refreshCost, gold, isPactShop)
    },
    onOpenMilestone(stageNum, score, kills, chapterName, newlyUnlocked) {
      milestoneStageNum = stageNum
      const unlockTip = newlyUnlocked.length > 0 ? ` 已解锁：${newlyUnlocked.join('、')}！` : ''
      if (stageNum === 20) {
        $('sc-milestone-kicker').textContent = '第 20 关 · 异界硬核征服'
        $('sc-milestone-title').textContent = '硬核终焉首领讨伐成功！'
        $('sc-milestone-desc').textContent = `已完成「${chapterName}」异界硬核通道第 20 关（积分 ${score} · 击退 ${kills} 敌）。可立即平安归来结算战报，或继承当前构筑踏入无尽裂隙（第 21 关+）无上限冲关！`
        $('sc-btn-endless').textContent = '踏入无尽裂隙（第 21 关+）'
      } else {
        $('sc-milestone-kicker').textContent = '第 15 关 · 章节通关'
        $('sc-milestone-title').textContent = '关底首领讨伐成功！'
        $('sc-milestone-desc').textContent = `已完成「${chapterName}」第 15 关关底讨伐（积分 ${score} · 击退 ${kills} 敌）。${unlockTip}可立即平安归来结算并记录 15/15 评级印章，或继承当前构筑踏入异界硬核通道（第 16 ~ 20 关）！`
        $('sc-btn-endless').textContent = '踏入异界硬核通道（第 16 ~ 20 关）'
      }
    },
    onGameOver(report) {
      currentReport = report
      currentLocalScoreId = null
      currentDailyRewardNotice = ''
      currentOnlineReportState = canSubmitOnlineReport(report)
        ? (report.daily?.onlineTicketId
            ? { state: 'submitting', message: '正在确认本机战报并提交在线榜…' }
            : { state: 'unavailable', message: '本机纪录已保存 · 在线榜暂不可用' })
        : { state: 'idle', message: '' }
      if (report.daily) {
        // 生产结算统一交给零 DOM 协调层；调试作废、首战锁定、幂等发奖都在锁内完成。
        void settleDailyRun(report).then((settled) => {
          if (settled.rewardGranted) {
            currentDailyRewardNotice = `每日星辉补给 +${settled.rewardAmount} 已领取`
            syncDailyNavDot()
          } else if (settled.recorded) {
            syncDailyNavDot()
          }
          if (currentReport === report) renderConcertTicketReport(report)
          if (settled.recorded && canSubmitOnlineReport(report) && report.daily?.onlineTicketId) {
            void submitOnlineReport(report)
          }
        })
      }
      if (!report.isDebugRun && !report.daily) {
        currentLocalScoreId =
          addLocalScore({
            char: report.charId,
            charName: report.charName,
            chapterName: report.chapterName,
            stage: report.stageNum,
            mode: report.mode,
            score: report.score,
            grade: report.grade,
            kills: report.kills,
            maxCombo: report.maxComboStreak,
            durationSec: report.runElapsed
          })?.id || null
      }
      renderConcertTicketReport(report)
    },
    onPrewarmScene(sceneId) {
      engine.stageRenderer.prewarmNext(sceneId)
    },
    onUltCutIn(charId, ultName, quote) {
      const meta = getHeroMeta(charId)
      applyHeroTheme(charId)
      $('sc-cutin-char').textContent = `${meta.name} · ${meta.bandName}`
      $('sc-cutin-name').textContent = ultName
      $('sc-cutin-quote').textContent = quote
      lobbyPreview.drawPixelAttackFrame(cutinCanvas, charId)
      // 优先尝试 .png -> .jpg -> .webp 加载 2D 角色海报，缺省优雅回退像素攻击帧
      cutinPosterImg.style.setProperty('--poster-pos', meta.posterPosition)
      cutinPosterImg.hidden = true
      cutinCanvas.hidden = false
      const myCutinSeq = ++cutinPosterSeq
      loadPosterWithFallback(
        cutinPosterImg,
        charId,
        () => cutinPosterSeq,
        () => {
          if (myCutinSeq === cutinPosterSeq) cutinCanvas.hidden = true
        },
        () => {
          if (myCutinSeq === cutinPosterSeq) cutinCanvas.hidden = false
        }
      )
      const box = $('sc-ult-cutin')
      box.hidden = true
      void box.offsetWidth // 重置滑入动画
      box.hidden = false
      if (cutInTimer !== null) window.clearTimeout(cutInTimer)
      cutInTimer = window.setTimeout(() => {
        box.hidden = true
      }, 1680)
    },
    onSpeechBubble(text, colorHex) {
      const bub = $('sc-speech-bubble')
      $('sc-speech-txt').textContent = text
      bub.style.borderColor = colorHex
      bub.hidden = false
      if (speechTimer !== null) window.clearTimeout(speechTimer)
      speechTimer = window.setTimeout(() => {
        bub.hidden = true
      }, 1800)
    }
  })

  // ============ 大厅（v5 异界星图：左 10 大章节海报 + 右 2D 海报/像素双显） ============

  function formatDifficultyStars(n: number): string {
    return `${'★'.repeat(Math.max(1, Math.min(5, n)))}${'☆'.repeat(Math.max(0, 5 - n))}`
  }

  function renderLobby(): void {
    const hero = getHeroMeta(selectedHeroId)
    const stage = getStageMeta(selectedStageId)
    const heroUnlocked = isHeroPlayableNow(hero.id)
    const stageUnlocked = isChapterPlayableNow(stage.id)
    const stageRec = progression.getChapterRecord(stage.id)
    $('sc-lobby-crystals-val').textContent = String(progression.getStarCrystals())
    applyHeroTheme(hero.id)
    if (heroUnlocked) game.selectedChar = hero.id

    // 1. 左栏：16:9 异界章节海报与 10 章 2×5 选择网格
    const gradeTxt = stageRec.bestGrade ? ` · 印章 ${stageRec.bestGrade}` : ''
    const diffSummary = `${formatDifficultyStars(stage.difficultyStars)} · 结晶 ${stage.crystalMul.toFixed(1)}×`
    $('sc-stage-range-badge').textContent = stageUnlocked
      ? `第 ${stage.index} 章 · ${stageRec.bestStage}/15 关${gradeTxt}`
      : `第 ${stage.index} 章 · 暂未解锁`
    stagePosterImg.src = stage.posterUrl
    $('sc-stage-title').textContent = stageUnlocked ? stage.name : `第 ${stage.index} 章 · ${stage.name}`
    $('sc-stage-boss-tag').textContent = diffSummary
    $('sc-stage-subtitle').textContent = stage.subtitle
    $('sc-stage-tags').innerHTML = [
      `血量 ${stage.hpMul.toFixed(2)}× / 伤害 ${stage.dmgMul.toFixed(2)}×`,
      `机制 · ${stage.gimmickName}`,
      stage.unlockLabel
    ]
      .map((t) => `<span class="sc-mini-tag">${t}</span>`)
      .join('')

    const stageStrip = $('sc-stage-strip')
    stageStrip.innerHTML = ''
    for (const st of STAGES_REGISTRY) {
      const unlocked = isChapterPlayableNow(st.id)
      const rec = progression.getChapterRecord(st.id)
      const btn = document.createElement('button')
      btn.type = 'button'
      btn.className = `sc-stage-thumb${st.id === selectedStageId ? ' is-selected' : ''}${!unlocked ? ' is-locked' : ''}`
      btn.style.setProperty('--st-col', st.accentColor)
      const progBadge = !unlocked
        ? '锁'
        : rec.cleared
          ? '15/15'
          : `${rec.bestStage}/15`
      const sealHtml = unlocked && rec.cleared && rec.bestGrade
        ? `<span class="sc-chapter-seal${rec.bestGrade === 'SSS' || rec.bestGrade === 'SS' ? ' is-gold' : ''}" aria-label="通关评级 ${rec.bestGrade}">${rec.bestGrade}</span>`
        : ''
      btn.innerHTML = `
        <img class="sc-stage-thumb-bg" src="${st.posterUrl}" alt="" loading="lazy" />
        <div class="sc-stage-thumb-shade" aria-hidden="true"></div>
        <div class="sc-st-top">
          <span class="sc-st-num">第${st.index}章 · ${st.crystalMul.toFixed(1)}×</span>
          <span class="sc-st-prog">${progBadge}</span>
        </div>
        ${sealHtml}
        <span class="sc-st-name">${st.name}</span>
      `
      btn.addEventListener('click', () => {
        game.audio.unlock()
        game.audio.vinylSlide()
        selectedStageId = st.id
        renderLobby()
        lobbyPreview.setSelection(getHeroMeta(selectedHeroId), st, false)
      })
      stageStrip.appendChild(btn)
    }

    // 2. 右栏：满版 2D 海报（.png/.jpg/.webp 容错，缺省展示极简水印与光束）+ 无框 144×144 像素试演 + 10 人满行头像条
    heroPosterImg.style.setProperty('--poster-pos', hero.posterPosition)
    heroPosterImg.classList.toggle('is-contain-right', hero.posterFit === 'contain-right')
    heroWatermarkEl.textContent = hero.enName
    heroWatermarkEl.hidden = false
    const myHeroSeq = ++heroPosterSeq
    loadPosterWithFallback(
      heroPosterImg,
      hero.id,
      () => heroPosterSeq,
      () => {
        if (myHeroSeq === heroPosterSeq) heroWatermarkEl.hidden = true
      },
      () => {
        if (myHeroSeq === heroPosterSeq) heroWatermarkEl.hidden = false
      }
    )

    $('sc-hero-name').textContent = hero.name
    $('sc-hero-band').textContent = hero.bandName
    $('sc-hero-weapon').textContent = `${hero.weaponName}${heroUnlocked ? '' : '（未解锁）'}`
    $('sc-hero-tags').innerHTML = hero.roleTags.map((t) => `<span class="sc-mini-tag">${t}</span>`).join('')
    $('sc-hero-summary').textContent = hero.summary
    $('sc-hero-ult-name').textContent = `终极大招 · ${hero.ultName}`
    $('sc-hero-ult-desc').textContent = hero.ultDesc
    $('sc-hero-unlock-hint').textContent = heroUnlocked ? `解锁状态：已就绪（${hero.unlockHint}）` : `解锁条件：${hero.unlockHint}`

    const demoBtn = $<HTMLButtonElement>('sc-btn-demo-attack')
    demoBtn.disabled = !heroUnlocked
    demoBtn.textContent = heroUnlocked ? '演示攻击' : '未解锁'

    const sp = hero.statsPreview
    const statRows = [
      { label: '生命', val: sp.hp, txt: sp.hpLabel },
      { label: '移速', val: sp.speed, txt: sp.speedLabel },
      { label: '暴击', val: sp.crit, txt: sp.critLabel },
      { label: '射程', val: sp.range, txt: sp.rangeLabel }
    ]
    $('sc-hero-stats').innerHTML = statRows
      .map(
        (r) => `
      <div class="sc-stat-bar-item">
        <div class="sc-sbi-head"><span>${r.label}</span><strong>${r.txt}</strong></div>
        <div class="sc-sbi-track"><div class="sc-sbi-fill" style="width:${r.val}%"></div></div>
      </div>`
      )
      .join('')

    const heroStrip = $('sc-hero-strip')
    heroStrip.innerHTML = ''
    const filtered = HEROES_REGISTRY.filter((h) => selectedBandFilter === 'all' || h.band === selectedBandFilter)
    for (const h of filtered) {
      const hUnlocked = isHeroPlayableNow(h.id)
      const btn = document.createElement('button')
      btn.type = 'button'
      btn.className = `sc-hero-slot${h.id === selectedHeroId ? ' is-selected' : ''}${!hUnlocked ? ' is-locked' : ''}`
      btn.style.setProperty('--h-col', h.accentColor)

      const headBox = document.createElement('div')
      headBox.className = 'sc-hero-head-box'
      const cv = document.createElement('canvas')
      cv.className = 'sc-hero-head-canvas'
      cv.width = 48
      cv.height = 48
      lobbyPreview.drawPixelHeadPortrait(cv, h.id)
      headBox.appendChild(cv)
      if (!hUnlocked) {
        const badge = document.createElement('span')
        badge.className = 'sc-head-lock-badge'
        badge.innerHTML = getSvgIcon('lock')
        headBox.appendChild(badge)
      }
      const nameEl = document.createElement('span')
      nameEl.className = 'sc-hs-name'
      nameEl.textContent = h.name
      btn.append(headBox, nameEl)

      btn.addEventListener('click', () => {
        game.audio.unlock()
        game.audio.vinylSlide()
        selectedHeroId = h.id
        renderLobby()
        lobbyPreview.setSelection(h, getStageMeta(selectedStageId), true)
      })
      heroStrip.appendChild(btn)
    }

    // 3. 踏入星域按钮可用状态
    const startBtn = $<HTMLButtonElement>('sc-btn-start')
    const canStart = heroUnlocked && stageUnlocked
    startBtn.disabled = !canStart
    startBtn.textContent = !heroUnlocked
      ? '该行者暂未解锁'
      : !stageUnlocked
        ? '该章节暂未解锁'
        : '踏入星域'

    lobbyPreview.setSelection(hero, stage, false)
    syncDailyNavDot()
  }

  function refreshResumeButton(): void {
    const btn = $<HTMLButtonElement>('sc-btn-resume-save')
    const dailyCp = loadDailyCheckpoint()
    if (dailyCp && dailyCp.date === formatDailyDate()) {
      const cfg = generateDailyChallenge(dailyCp.date)
      btn.hidden = false
      btn.textContent = `继续今日挑战（${cfg.chapterName} · ${cfg.charName} · ${dailyCp.attemptKind === 'official' ? '首战' : '复盘'}）`
      return
    }
    const save = game.getSavedRun()
    if (!save) {
      btn.hidden = true
      return
    }
    const chName = getHeroMeta(save.charId).name
    const stName = getStageMeta(save.chapterId || 'stage_01_starlight_corridor').name
    btn.hidden = false
    btn.textContent = `继续上次探索（${stName} · 第 ${save.stageNum} 关 · ${chName}）`
  }

  // ============ 每日星音挑战：今日简报 / 首战锁定 / 倒计时 ============
  const PACK_LABELS: Record<string, string> = {
    terrain: '地形杀',
    gambler: '赌狗命运',
    combo: '连击叠浪',
    blood: '血牛重装'
  }

  function formatCountdown(ms: number): string {
    const total = Math.max(0, Math.floor(ms / 1000))
    const h = Math.floor(total / 3600)
    const m = Math.floor((total % 3600) / 60)
    const s = total % 60
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
  }

  function syncDailyNavDot(): void {
    const date = formatDailyDate()
    const cfg = generateDailyChallenge(date)
    const day = getDailyDayState(date, cfg.seed)
    $('sc-daily-dot').classList.toggle('is-done', Boolean(day.firstRecord))
  }

  function currentOnlineNickname(): string {
    const identity = loadDailyIdentity()
    return identity.nickname || onlineDefaultName
  }

  function updateOnlineNickButton(): void {
    const btn = $<HTMLButtonElement>('sc-btn-edit-nick')
    const identity = loadDailyIdentity()
    btn.textContent = identity.nickname || onlineDefaultName
    btn.title = identity.nickname ? '修改在线榜昵称' : '设置在线榜昵称（当前为默认代号）'
  }

  async function refreshOnlineDefaultNickname(): Promise<void> {
    const identity = loadDailyIdentity()
    onlineDefaultName = await defaultOnlineNickname(identity.deviceToken)
    updateOnlineNickButton()
    if (!$('sc-daily-board-view').hidden) renderDailyLeaderboard()
  }

  function renderDailyLeaderboard(): void {
    if (!isOnlineLeaderboardEnabled()) return
    const list = $('sc-lb-list')
    const meBox = $('sc-lb-me')
    const data = onlineBoardData
    const targetDate = onlineBoardDay === 'today' ? formatDailyDate() : formatDailyDate(new Date(Date.now() - 86400000))
    $('sc-lb-date-label').textContent = `${onlineBoardDay === 'today' ? '今日首战日榜' : '昨日首战日榜'} · ${data?.date || targetDate}`
    $('sc-lb-count').textContent = data ? `上榜 ${data.totalPlayers} 人` : '正在读取'
    $('sc-lb-tab-today').classList.toggle('is-active', onlineBoardDay === 'today')
    $('sc-lb-tab-yesterday').classList.toggle('is-active', onlineBoardDay === 'yesterday')
    $('sc-lb-tab-today').setAttribute('aria-selected', String(onlineBoardDay === 'today'))
    $('sc-lb-tab-yesterday').setAttribute('aria-selected', String(onlineBoardDay === 'yesterday'))
    updateOnlineNickButton()
    if (!data) {
      list.innerHTML = '<div class="sc-lb-placeholder">正在连接星音榜…</div>'
      meBox.hidden = true
      return
    }
    const entries = data.entries || []
    if (entries.length === 0) {
      list.innerHTML = `<div class="sc-lb-placeholder">${onlineBoardDay === 'today' ? '今日暂无上榜记录，完成正式首战即可成为第一位星音行者！' : '昨日暂无上榜记录。'}</div>`
    } else {
      list.innerHTML = entries.map((entry: OnlineLeaderboardEntry) => {
        const weaponIcons = (entry.weapons || []).slice(0, 6).map((id) => {
          const w = findWeapon(id)
          if (!w) return ''
          return `<span class="sc-lb-weapon" style="--w-col:${w.colorHex}" title="${escapeHtml(w.name)}">${getSvgIcon(id)}</span>`
        }).join('')
        return `<div class="sc-lb-row${entry.isMe ? ' is-me' : ''}">
          <span class="sc-lb-rank${entry.rank <= 3 ? ' is-top' : ''}"><b>${entry.rank}</b></span>
          <span class="sc-lb-name">${escapeHtml(entry.nickname)}${entry.isMe ? '<em>我</em>' : ''}</span>
          <span class="sc-lb-stage">第 ${entry.stageReached} 关</span>
          <span class="sc-lb-score">${entry.score.toLocaleString('zh-CN')}</span>
          <span class="sc-lb-time">${formatOnlineDuration(entry.durationSec)}</span>
          <span class="sc-lb-weapons">${weaponIcons || '<i class="sc-lb-no-weapons">未持武装</i>'}</span>
        </div>`
      }).join('')
    }
    const mine = data.myEntry || entries.find((e) => e.isMe) || null
    if (mine) {
      meBox.hidden = false
      meBox.innerHTML = `<span class="sc-lb-me-tag">我的首战</span><span class="sc-lb-me-name">${escapeHtml(mine.nickname)}</span><span class="sc-lb-me-rank">第 ${mine.rank} 名</span><span class="sc-lb-me-total">共 ${data.totalPlayers} 人</span><span class="sc-lb-me-score">${mine.score.toLocaleString('zh-CN')} 分 · 第 ${mine.stageReached} 关</span><span class="sc-lb-me-good">本机已上榜</span>`
    } else {
      meBox.hidden = true
      meBox.innerHTML = ''
    }
  }

  async function loadDailyLeaderboard(): Promise<void> {
    if (!isOnlineLeaderboardEnabled()) return
    const token = ++onlineBoardRequestToken
    onlineBoardData = null
    $('sc-lb-foot-note').textContent = '榜单仅公开匿名行者代号，不显示邮箱或设备信息。'
    renderDailyLeaderboard()
    const date = onlineBoardDay === 'today' ? formatDailyDate() : formatDailyDate(new Date(Date.now() - 86400000))
    const data = await fetchDailyOnlineLeaderboard(date)
    if (token !== onlineBoardRequestToken) return
    if (!data) {
      if (!$('sc-daily-board-view').hidden) {
        onlineBoardData = {
          date,
          today: formatDailyDate(),
          yesterday: formatDailyDate(new Date(Date.now() - 86400000)),
          entries: [],
          myEntry: null,
          totalPlayers: 0
        }
        renderDailyLeaderboard()
        $('sc-lb-list').innerHTML = '<div class="sc-lb-placeholder is-error">在线榜暂不可用，本机战绩与每日奖励不受影响。</div>'
        $('sc-lb-count').textContent = '连接失败'
        $('sc-lb-foot-note').textContent = '在线榜服务暂不可达；本地首战成绩和奖励仍已安全保存。'
      }
      return
    }
    onlineBoardData = data
    renderDailyLeaderboard()
  }

  function showDailyView(view: 'brief' | 'board'): void {
    const board = view === 'board'
    $('sc-daily-main-view').hidden = board
    $('sc-daily-board-view').hidden = !board
    $('sc-daily-title-text').textContent = board ? '今日星音榜' : '今日星音简报'
    $('sc-btn-daily-board').hidden = !isOnlineLeaderboardEnabled() || board
    if (board) void loadDailyLeaderboard()
  }

  function renderDailyModal(): void {
    const date = formatDailyDate()
    const cfg = generateDailyChallenge(date)
    currentDaily = cfg
    const day = getDailyDayState(date, cfg.seed)
    $('sc-btn-daily-board').hidden = !isOnlineLeaderboardEnabled()
    $('sc-daily-title-text').textContent = $('sc-daily-board-view').hidden ? '今日星音简报' : '今日星音榜'
    $('sc-daily-seed').textContent = cfg.seed
    $('sc-daily-date').textContent = `${date} · 东八区 00:00 刷新`
    $('sc-daily-chapter').textContent = `第 ${cfg.chapterIndex} 章 · ${cfg.chapterName}`
    $<HTMLImageElement>('sc-daily-poster').src = getStageMeta(cfg.chapterId).posterUrl
    $('sc-daily-hero').textContent = cfg.charName
    lobbyPreview.drawPixelHeadPortrait($<HTMLCanvasElement>('sc-daily-hero-canvas'), cfg.charId)
    $('sc-daily-rule-name').textContent = `今日法则 · ${cfg.rule.name}`
    $('sc-daily-rule-title').textContent = `${cfg.rule.name} · ${cfg.rule.tagline}`
    $('sc-daily-rule-desc').textContent = `${cfg.rule.description} ${cfg.rule.risk}；奖励：${cfg.rule.reward}。`
    $('sc-daily-packs').innerHTML = cfg.themePacks.map((p) => `<span class="sc-daily-chip">${PACK_LABELS[p] || p}</span>`).join('')
    $('sc-daily-synergies').innerHTML = cfg.featuredSynergies
      .map((id) => `<span class="sc-daily-chip is-syn">${escapeHtml(SYNERGIES[id]?.name || id)}</span>`)
      .join('')
    const reward = $('sc-daily-reward')
    reward.classList.toggle('is-claimed', day.rewardClaimed)
    reward.textContent = day.rewardClaimed
      ? '每日星辉补给 +60 · 今日已领取'
      : day.firstRecord
        ? (day.firstRecord.stageNum >= 3 ? '每日星辉补给 +60 · 达标待结算领取（再来一局撑过第3关即发放）' : '每日星辉补给 +60 · 首战未撑过第3关，复盘达标仍可领取')
        : '每日星辉补给 +60 · 今日尚未领取（首战或复盘撑过第3关即发）'
    const rows: Array<{ label: string; rec: DailyRunRecord }> = []
    if (day.firstRecord) rows.push({ label: '首战', rec: day.firstRecord })
    if (day.practiceBest) rows.push({ label: '练习', rec: day.practiceBest })
    $('sc-daily-board-title').textContent = '今日首战榜（本机） / 零练度差'
    $('sc-daily-top5').innerHTML = rows.length > 0
      ? rows.sort((a, b) => b.rec.score - a.rec.score).map(({ label, rec }) =>
          `<div class="sc-daily-top-row"><span>${label}</span><span>${escapeHtml(rec.charName)} · ${escapeHtml(rec.grade)}</span><span>第 ${rec.stageNum} 关</span><em>${rec.score}</em></div>`
        ).join('')
      : '<span class="sc-daily-empty">今日本机暂无战绩，快来留下第一张考卷。</span>'
    $('sc-daily-status').textContent = day.firstStarted
      ? `今日首战已锁定${day.firstRecord ? ` · ${day.firstRecord.grade} · 第 ${day.firstRecord.stageNum} 关 · ${day.firstRecord.score} 分` : ''} · 后续重开为复盘练习`
      : '今日首战尚未开始 · 同种子 · 零练度差 · 全武装开放 · 首战成绩锁定计入今日榜'
    $<HTMLButtonElement>('sc-btn-start-daily').textContent = day.firstStarted ? '复盘今日种子' : '开启今日首战'
    syncDailyNavDot()
  }

  function tickDailyClock(): void {
    const clock = $('sc-daily-countdown')
    if (clock) clock.textContent = `距离刷新 ${formatCountdown(msUntilDailyReset())}`
    if (!$('sc-daily-modal').hidden) {
      const shown = $('sc-daily-date').textContent.slice(0, 10)
      if (shown !== formatDailyDate()) {
        renderDailyModal()
        if (!$('sc-daily-board-view').hidden) {
          onlineBoardDay = 'today'
          void loadDailyLeaderboard()
        }
      }
    }
  }

  function openDailyModal(): void {
    game.audio.unlock()
    game.audio.vinylSlide()
    renderDailyModal()
    $('sc-daily-main-view').hidden = false
    $('sc-daily-board-view').hidden = true
    $('sc-daily-title-text').textContent = '今日星音简报'
    if (isOnlineLeaderboardEnabled()) {
      updateOnlineNickButton()
      void refreshOnlineDefaultNickname()
    }
    tickDailyClock()
    $('sc-daily-modal').hidden = false
    if (dailyClockTimer !== null) window.clearInterval(dailyClockTimer)
    dailyClockTimer = window.setInterval(tickDailyClock, 500)
  }

  function closeDailyModal(): void {
    $('sc-daily-modal').hidden = true
    $('sc-daily-main-view').hidden = false
    $('sc-daily-board-view').hidden = true
    $('sc-lb-nick-form').hidden = true
    if (dailyClockTimer !== null) { window.clearInterval(dailyClockTimer); dailyClockTimer = null }
  }

  function syncMuteIcon(): void {
    $('sc-btn-mute').innerHTML = getSvgIcon(game.audio.isMuted() ? 'soundOff' : 'soundOn')
    const bgmBtn = $('sc-btn-bgm-toggle')
    const sfxBtn = $('sc-btn-sfx-toggle')
    if (bgmBtn) {
      const bm = game.audio.isBgmMuted()
      bgmBtn.textContent = bm ? '音乐：关' : '音乐：开'
      bgmBtn.classList.toggle('is-muted', bm)
    }
    if (sfxBtn) {
      const sm = game.audio.isSfxMuted()
      sfxBtn.textContent = sm ? '音效：关' : '音效：开'
      sfxBtn.classList.toggle('is-muted', sm)
    }
  }

  // ============ 战斗 HUD 实时渲染（2×6 矩阵 + 延迟白条 + 首领 50% 刻线） ============

  function renderHud(hud: HudState): void {
    const heroMeta = getHeroMeta(hud.charId)
    if (lastHudCharId !== hud.charId) {
      lastHudCharId = hud.charId
      applyHeroTheme(hud.charId)
      lobbyPreview.drawPixelHeadPortrait(hudAvatarCanvas, hud.charId)
    }

    // 气泡坐标实时跟随主角头顶
    const bub = $('sc-speech-bubble')
    if (!bub.hidden) {
      bub.style.left = `${Math.max(80, Math.min(window.innerWidth - 80, hud.playerScreenX))}px`
      bub.style.top = `${Math.max(54, hud.playerScreenY - 56)}px`
    }

    // 顶部居中进度与首领宽幅血条
    const wavePanel = $('sc-wave-panel')
    const bossBar = $('sc-boss-bar')
    $('sc-stage-code').textContent = `第 ${hud.stageNum} 关`
    $('sc-scene-name').textContent = hud.scene.name

    if (hud.isBossStage && hud.bossMaxHp > 0) {
      wavePanel.hidden = true
      bossBar.hidden = false
      $('sc-boss-name').textContent = hud.bossName
      $('sc-boss-hp-txt').textContent = `${Math.ceil(hud.bossHp)} / ${Math.ceil(hud.bossMaxHp)}`
      $('sc-boss-fill').style.width = `${Math.max(0, Math.min(100, (hud.bossHp / hud.bossMaxHp) * 100))}%`
    } else {
      bossBar.hidden = true
      wavePanel.hidden = false
      const sec = Math.ceil(hud.timerSec)
      const mm = String(Math.floor(sec / 60)).padStart(2, '0')
      const ss = String(sec % 60).padStart(2, '0')
      $('sc-countdown-val').textContent = hud.stagePhase === 'intermission' ? '整备中' : `${mm}:${ss}`
      const progPct = hud.stagePhase === 'intermission' ? 100 : Math.max(0, Math.min(100, (hud.timerSec / Math.max(1, hud.stageDuration)) * 100))
      $('sc-stage-prog-fill').style.width = `${progPct}%`
      wavePanel.classList.toggle('is-urgent', hud.stagePhase === 'combat' && !hud.isBossStage && sec <= 10 && sec > 0)
    }

    const feverPill = $('sc-fever-pill')
    feverPill.hidden = hud.feverTimer <= 0
    if (hud.feverTimer > 0) $('sc-fever-time').textContent = `${hud.feverTimer.toFixed(1)}秒`

    // 左上角生命/护盾/掉血白色延迟缓冲条/经验
    $('sc-hud-char').textContent = heroMeta.name
    $('sc-hud-lv').textContent = `${hud.level} 级`
    const hpPct = Math.max(0, Math.min(100, (hud.hp / Math.max(1, hud.maxHp)) * 100))
    const shPct = Math.max(0, Math.min(100, (hud.shield / Math.max(1, hud.maxHp)) * 100))
    $('sc-hp-fill').style.width = `${hpPct}%`
    const lagEl = $('sc-hp-lag')
    lagEl.style.transitionDuration = hpPct < lastHpLagPct ? '0.45s' : '0.08s'
    lagEl.style.width = `${hpPct}%`
    lastHpLagPct = hpPct
    $('sc-shield-fill').style.width = `${shPct}%`
    $('sc-hp-txt').textContent =
      hud.shield > 0 ? `生命 ${Math.ceil(hud.hp)}/${hud.maxHp}（+${Math.ceil(hud.shield)}盾）` : `生命 ${Math.ceil(hud.hp)} / ${hud.maxHp}`

    const xpPct = Math.max(0, Math.min(100, (hud.xp / Math.max(1, hud.xpNeed)) * 100))
    $('sc-xp-fill').style.width = `${xpPct}%`
    $('sc-xp-txt').textContent = `经验 ${Math.floor(hud.xp)} / ${hud.xpNeed}`

    // 2×6 构筑矩阵：上排 6 武装，下排 6 祝福/器材
    let wHtml = ''
    for (let i = 0; i < 6; i++) {
      const r = hud.relics[i]
      if (r) {
        const w = findWeapon(r.id)
        const col = w ? w.colorHex : '#fbbf24'
        wHtml += `<div class="sc-m-slot is-filled${r.lv >= LIMITS.MAX_WEAPON_LV ? ' is-max' : ''}" style="--slot-col:${col};color:${col}" title="${w?.name || r.id} ${r.lv}级">${getSvgIcon(r.id)}<span class="sc-m-badge">${r.lv}</span></div>`
      } else {
        wHtml += '<div class="sc-m-slot"></div>'
      }
    }
    $('sc-matrix-weapons').innerHTML = wHtml

    const passiveItems: Array<{ icon: string; count: number; title: string; col: string }> = []
    for (const [bid, cnt] of Object.entries(hud.boons)) {
      if (cnt <= 0) continue
      const def = findBoon(bid)
      passiveItems.push({
        icon: def?.icon || bid,
        count: cnt,
        title: def?.name || bid,
        col: def?.rarity === 'legendary' ? '#f59e0b' : def?.rarity === 'rare' ? '#38bdf8' : '#f4f1ea'
      })
    }
    for (const gb of hud.gearBadges) {
      passiveItems.push({ icon: gb.icon, count: gb.count, title: gb.name, col: '#f59e0b' })
    }
    let bHtml = ''
    for (let i = 0; i < LIMITS.MAX_BOON_SLOTS; i++) {
      const it = passiveItems[i]
      if (it) {
        bHtml += `<div class="sc-m-slot is-filled" style="--slot-col:${it.col};color:${it.col}" title="${it.title} Lv.${it.count}（祝福槽 ${hud.boonCount}/${hud.boonSlotCap}）">${getSvgIcon(it.icon)}<span class="sc-m-badge">${it.count}</span></div>`
      } else {
        bHtml += `<div class="sc-m-slot" title="祝福槽 ${hud.boonCount}/${hud.boonSlotCap}"></div>`
      }
    }
    $('sc-matrix-boons').innerHTML = bHtml
    $('sc-matrix-boons').setAttribute('title', `祝福槽位 ${hud.boonCount}/${hud.boonSlotCap}`)

    const synHtml = hud.synergies
      .filter((s) => s.count > 0)
      .map(
        (s) =>
          `<span class="sc-syn-pill${s.tier === 4 ? ' is-tier4' : s.tier === 2 ? ' is-tier2' : ''}" style="--syn-col:${s.colorHex}">${s.name} ${s.count}/4</span>`
      )
      .join('')
    const emHtml = hud.emergences
      .map((em) => `<span class="sc-emergence-pill" style="--em-col:${em.colorHex}" title="${em.desc}">★${em.name}</span>`)
      .join('')
    $('sc-synergy-strip').innerHTML = synHtml + emHtml

    // 右上角：金币 / 星辉结晶 / 击杀 / 连击 / 现场热度
    $('sc-hud-gold').textContent = String(hud.gold)
    $('sc-hud-crystal').textContent = `${hud.crystalsRun}/${hud.crystalsRunCap}`
    $('sc-hud-crystal-cap').hidden = !hud.crystalsCapReached
    $('sc-hud-kills').textContent = String(hud.kills)
    const comboBox = $('sc-combo-box')
    comboBox.hidden = hud.comboStreak < 10
    $('sc-hud-combo').textContent = `${hud.comboStreak} 连`

    $('sc-heat-fill').style.width = `${hud.feverGauge}%`
    $('sc-heat-val').textContent = hud.feverTimer > 0 ? '共鸣' : `${hud.feverGauge}%`

    // 幕间快捷操作条
    $('sc-intermission-bar').hidden = !(hud.state === 'playing' && hud.stagePhase === 'intermission')
    $('sc-btn-open-shop').textContent = hud.isPactShop ? '打开异界代价商铺' : '打开裂隙秘宝商铺'

    // 右下角：闪避冷却圆环 & 时间制大招倒计时仪表
    const dashBtn = $('sc-btn-dash')
    dashBtn.classList.toggle('is-cd', hud.dashCd > 0)
    $('sc-dash-cd').textContent = hud.dashCd > 0 ? `${hud.dashCd.toFixed(1)}秒` : '空格'
    const dashRatio = hud.dashCd > 0 ? hud.dashCd / Math.max(0.1, hud.dashMaxCd) : 0
    $('sc-dash-arc').style.strokeDashoffset = String(201.06 * dashRatio)

    const ultBtn = $('sc-btn-ult')
    const ultReady = hud.ultCdRemain <= 0
    ultBtn.classList.toggle('is-ready', ultReady)
    if (ultReady) {
      $('sc-ult-pct').textContent = '就绪'
      $('sc-ult-arc').style.strokeDashoffset = '0'
    } else {
      const remSec = Math.ceil(hud.ultCdRemain)
      const mm = String(Math.floor(remSec / 60)).padStart(2, '0')
      const ss = String(remSec % 60).padStart(2, '0')
      $('sc-ult-pct').textContent = `${mm}:${ss}`
      const cdRatio = Math.max(0, Math.min(1, hud.ultCdRemain / Math.max(1, hud.ultMaxCd)))
      $('sc-ult-arc').style.strokeDashoffset = String(LIMITS.ULT_CIRC * cdRatio)
    }
  }

  // ============ 局内三选一（黑胶封套 + 重投 3 次 + 排除 3 次） ============

  function renderVinylDraft(options: DraftOption[], rerolls: number, banishes: number): void {
    const rerollBtn = $<HTMLButtonElement>('sc-btn-draft-reroll')
    const banishBtn = $<HTMLButtonElement>('sc-btn-draft-banish')
    rerollBtn.textContent = `重投 (${rerolls})`
    rerollBtn.disabled = rerolls <= 0
    banishBtn.textContent = `排除 (${banishes})`
    banishBtn.disabled = banishes <= 0 || pickedDraftIndex === null

    const grid = $('sc-draft-grid')
    grid.innerHTML = ''
    options.forEach((opt, idx) => {
      const w = opt.kind === 'weapon' ? findWeapon(opt.id) : undefined
      const accent = w ? w.colorHex : opt.rarity === 'legendary' ? '#f59e0b' : opt.rarity === 'rare' ? '#38bdf8' : '#ff5c93'
      const isPicked = pickedDraftIndex === idx

      const slot = document.createElement('div')
      slot.className = `sc-vinyl-slot${isPicked ? ' is-picked' : ''}`
      slot.style.setProperty('--card-accent', accent)

      const tagHtml = opt.tags
        ? `<div class="sc-sleeve-tags">${opt.tags
            .map((t) => `<span class="sc-tag-chip" style="--tag-col:${SYNERGIES[t].colorHex}">#${SYNERGIES[t].name}</span>`)
            .join('')}</div>`
        : ''
      const hookHtml = opt.hookBadge ? `<div class="sc-hook-ribbon">${opt.hookBadge}</div>` : ''

      slot.innerHTML = `
        <div class="sc-vinyl-disc" aria-hidden="true"></div>
        <div class="sc-vinyl-sleeve${opt.hookBadge ? ' has-hook' : ''}">
          ${hookHtml}
          <div class="sc-sleeve-top">
            <span class="sc-sleeve-badge">${idx + 1} · ${opt.catLabel}</span>
            <span class="sc-sleeve-badge" style="background:${accent};color:#080610">${opt.rarityLabel}</span>
          </div>
          <div class="sc-sleeve-ico">${getSvgIcon(opt.icon || opt.id)}</div>
          <h3 class="sc-sleeve-title">${opt.name}</h3>
          ${tagHtml}
          <p class="sc-sleeve-desc">${opt.desc}</p>
          <div class="sc-sleeve-confirm">${isPicked ? '再次点击 · 确认装入唱机' : '点击滑出唱片预览'}</div>
        </div>
      `
      slot.addEventListener('click', () => {
        if (pickedDraftIndex === idx) {
          game.pickDraftOption(idx)
        } else {
          pickedDraftIndex = idx
          game.audio.vinylSlide()
          renderVinylDraft(options, rerolls, banishes)
        }
      })
      grid.appendChild(slot)
    })
  }

  // ============ 幕间商店：裂隙秘宝商铺 / 异界代价商铺 ============

  function renderPedalboardShop(items: (ShopItemState | null)[], refreshCost: number, gold: number, isPactShop = false): void {
    const shopPanel = $('sc-shop-modal').querySelector('.sc-pedalboard')
    if (shopPanel) {
      shopPanel.classList.toggle('is-pact-shop', isPactShop)
      const sticker = shopPanel.querySelector('.sc-tape-sticker')
      const titleEl = shopPanel.querySelector('h2')
      if (sticker) sticker.textContent = isPactShop ? '暗红金契约 · 高风险高回报' : '幕间整备 · 裂隙秘宝商铺'
      if (titleEl) titleEl.textContent = isPactShop ? '异界代价商铺' : '裂隙秘宝商铺'
    }

    $('sc-shop-gold').textContent = String(gold)
    const refBtn = $<HTMLButtonElement>('sc-btn-shop-refresh')
    refBtn.textContent = `刷新（${refreshCost} 金币）`
    refBtn.disabled = gold < refreshCost

    const shopSynHtml = game
      .getActiveSynergies()
      .map(
        (s) =>
          `<span class="sc-syn-pill${s.tier === 4 ? ' is-tier4' : s.tier === 2 ? ' is-tier2' : ''}" style="--syn-col:${s.colorHex}">${s.name} ${s.count}/4</span>`
      )
      .join('')
    const shopEmHtml = game
      .getActiveEmergences()
      .map((em) => `<span class="sc-emergence-pill" style="--em-col:${em.colorHex}" title="${em.desc}">★${em.name}</span>`)
      .join('')
    $('sc-shop-synergy').innerHTML = shopSynHtml + shopEmHtml

    // 底部常驻当前 6 槽武装等级比对
    let ownedHtml = ''
    for (let i = 0; i < 6; i++) {
      const r = game.relics[i]
      if (r) {
        const w = findWeapon(r.id)
        const col = w ? w.colorHex : '#fbbf24'
        ownedHtml += `<div class="sc-m-slot is-filled${r.lv >= LIMITS.MAX_WEAPON_LV ? ' is-max' : ''}" style="--slot-col:${col};color:${col}" title="${w?.name || r.id} ${r.lv}级">${getSvgIcon(r.id)}<span class="sc-m-badge">${r.lv}</span></div>`
      } else {
        ownedHtml += '<div class="sc-m-slot"></div>'
      }
    }
    $('sc-shop-owned-strip').innerHTML = ownedHtml

    const grid = $('sc-shop-grid')
    grid.innerHTML = ''
    items.forEach((item, idx) => {
      const card = document.createElement('div')
      if (!item) {
        card.className = 'sc-pedal-card is-sold'
        card.innerHTML = '<div class="sc-pedal-desc">槽位空置</div>'
        grid.appendChild(card)
        return
      }

      const canAfford = !item.sold && gold >= item.price
      const isPact = item.kind === 'pact'
      const isSpecial = item.tier === 'gold' || item.tier === 'purple'
      const ledClass = item.locked ? 'is-led-lock' : canAfford ? 'is-led-ready' : ''
      card.className = `sc-pedal-card tier-${item.tier}${isPact ? ' is-pact' : ''}${item.sold ? ' is-sold' : ''}`

      const tagHtml = item.tags
        ? `<div class="sc-sleeve-tags">${item.tags
            .map((t) => {
              const syn = SYNERGIES[t as keyof typeof SYNERGIES]
              return syn ? `<span class="sc-tag-chip" style="--tag-col:${syn.colorHex}">#${syn.name}</span>` : ''
            })
            .join('')}</div>`
        : ''
      const hookHtml = item.hookBadge ? `<div class="sc-hook-ribbon is-shop${isPact ? ' is-pact-hook' : ''}">${item.hookBadge}</div>` : ''

      card.innerHTML = `
        ${isSpecial && !item.sold ? `<span class="sc-limited-tape">${isPact ? '代价契约' : TIER_LABEL[item.tier]}</span>` : ''}
        ${hookHtml}
        <div class="sc-pedal-top">
          <div class="sc-pedal-led-group">
            <span class="sc-pedal-led ${ledClass}" aria-hidden="true"></span>
            <span class="sc-pedal-cat">${item.catLabel} · ${TIER_LABEL[item.tier]}</span>
          </div>
          <button class="sc-lock-toggle${item.locked ? ' is-locked' : ''}" data-lock="${idx}" type="button" ${item.sold ? 'disabled' : ''}>
            ${getSvgIcon(item.locked ? 'lock' : 'unlock')}
            <span>${item.locked ? '已锁' : '锁定'}</span>
          </button>
        </div>
        <div class="sc-pedal-body">
          <div class="sc-pedal-ico">${getSvgIcon(item.icon)}</div>
          <h3 class="sc-pedal-name">${item.name}</h3>
        </div>
        ${tagHtml}
        <p class="sc-pedal-desc">${item.desc}</p>
        <button class="sc-footswitch" data-buy="${idx}" type="button" ${!canAfford ? 'disabled' : ''}>
          ${item.sold ? '售罄' : `${getSvgIcon('coin')} <span>${isPact ? '签契' : '购买'} · ${item.price}</span>`}
        </button>
      `

      card.querySelector<HTMLButtonElement>('[data-buy]')?.addEventListener('click', () => game.buyShopItem(idx))
      card.querySelector<HTMLButtonElement>('[data-lock]')?.addEventListener('click', () => game.toggleShopLock(idx))
      grid.appendChild(card)
    })
  }

  // ============ 撕裂边演出门票战报 & 榜单 ============

  function renderConcertTicketReport(rep: GameOverReport): void {
    $('sc-rep-kicker').textContent = `星音回廊 · ${rep.chapterName} · 异界探索战报`
    $('sc-rep-title').textContent = rep.daily ? '每日星音挑战 · 探索战报' : rep.isNewBest ? '新纪录达成！' : rep.stageNum >= 15 ? '平安归来 · 探索战报' : '异界探索战报'
    const dailyBadge = $('sc-rep-daily-badge')
    dailyBadge.hidden = !rep.daily
    if (rep.daily) dailyBadge.textContent = `每日挑战 · ${rep.daily.date.slice(5).replace('-', '/')}`
    const stamp = $('sc-rep-stamp')
    stamp.textContent = rep.grade
    stamp.className = `sc-grade-stamp${rep.grade === 'SSS' || rep.grade === 'SS' ? ' is-gold' : ''}`
    stamp.title = GRADE_RULE_COPY
    stamp.setAttribute('aria-label', `${rep.grade} 评级。${GRADE_RULE_COPY}`)

    $('sc-rep-stage').textContent = `第 ${rep.stageNum} 关`
    $('sc-rep-score').textContent = String(rep.score)
    $('sc-rep-kills').textContent = String(rep.kills)
    $('sc-rep-crystals').textContent = rep.daily
      ? (currentDailyRewardNotice || (getDailyDayState(rep.daily.date, rep.daily.seed).rewardClaimed ? '每日补给已领取' : '未达成补给条件'))
      : rep.isDebugRun ? '0 (调试隔离)' : `+${rep.crystalsEarned}（共 ${rep.crystalsTotal}）`
    const sec = Math.floor(rep.runElapsed)
    $('sc-rep-time').textContent = `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`
    $('sc-rep-serial').textContent = rep.serial
    const repSeed = $('sc-rep-seed')
    repSeed.textContent = `本局种子 ${rep.runSeed}`
    repSeed.classList.toggle('is-daily', Boolean(rep.daily))
    $('sc-rep-char-stub').textContent = rep.charName
    $('sc-rep-highlight').textContent = rep.highlightLine

    $('sc-rep-dmg-bars').innerHTML =
      rep.damageBreakdown.length === 0
        ? '<div class="sc-dmg-row">暂无伤害记录</div>'
        : rep.damageBreakdown
            .map(
              (d) => `
          <div class="sc-dmg-row">
            <div class="sc-dmg-meta"><span>${d.name}</span><span>${d.dmg} (${d.pct}%)</span></div>
            <div class="sc-dmg-track"><div class="sc-dmg-fill" style="width:${Math.max(4, d.pct)}%;background:${d.colorHex}"></div></div>
          </div>`
            )
            .join('')

    const nameInput = $<HTMLInputElement>('sc-player-name')
    try {
      nameInput.value = localStorage.getItem(STORAGE_KEYS.NAME) || ''
    } catch {
      // ignore
    }
    const uploadBtn = $<HTMLButtonElement>('sc-btn-upload')
    const uploadMsg = $('sc-upload-msg')
    const uploadForm = $('sc-upload-form')
    uploadMsg.classList.remove('is-ok', 'is-note')
    if (rep.daily) {
      uploadForm.style.display = 'none'
      uploadBtn.disabled = true
      nameInput.disabled = true
      uploadMsg.textContent = rep.isDebugRun
        ? '调试模式不记录每日正式成绩'
        : rep.daily.attemptKind === 'official'
          ? '首战成绩已写入今日本地档案'
          : '复盘练习已记录，不覆盖首战成绩'
      uploadMsg.classList.add('is-note')
    } else if (rep.isDebugRun) {
      uploadForm.style.display = ''
      uploadBtn.disabled = true
      uploadBtn.textContent = '调试局不可上传'
      nameInput.disabled = true
      uploadMsg.textContent = '调试对局（不上传榜单）'
      uploadMsg.classList.add('is-note')
    } else {
      uploadForm.style.display = ''
      uploadBtn.disabled = false
      uploadBtn.textContent = '上传成绩'
      nameInput.disabled = false
      if (currentLocalScoreId) {
        uploadMsg.textContent = '本局已自动存入本地战绩，可放心上传'
        uploadMsg.classList.add('is-ok')
      } else {
        uploadMsg.textContent = '本地战绩写入失败，请检查浏览器存储权限'
      }
    }
    $('sc-btn-copy-report').hidden = !rep.daily
    renderOnlineReportState(rep)
    void fetchRankPreview()
  }

  // null 表示榜单服务不可达/返回异常；[] 表示服务正常但尚无上榜记录
  function canSubmitOnlineReport(rep: GameOverReport): boolean {
    return isOnlineLeaderboardEnabled() && Boolean(rep.daily) && rep.daily?.attemptKind === 'official' &&
      !rep.isDebugRun && !rep.daily?.voidedByDebug
  }

  function renderOnlineReportState(rep: GameOverReport): void {
    const row = $('sc-rep-online-row')
    const msg = $('sc-rep-online-msg')
    const retry = $<HTMLButtonElement>('sc-btn-online-retry')
    if (!rep.daily || !canSubmitOnlineReport(rep)) {
      row.hidden = true
      return
    }
    row.hidden = false
    row.dataset.state = currentOnlineReportState.state
    msg.textContent = currentOnlineReportState.message
    retry.hidden = !(currentOnlineReportState.state === 'unavailable' && Boolean(rep.daily.onlineTicketId))
  }

  function submitOnlineReport(rep: GameOverReport, force = false): Promise<DailyOnlineSubmitResult> {
    const existing = onlineSubmitJobs.get(rep)
    if (existing && !force) return existing
    const ticketId = rep.daily?.onlineTicketId || ''
    if (!ticketId || !canSubmitOnlineReport(rep)) {
      const result: DailyOnlineSubmitResult = { status: 'unavailable', reason: 'no_ticket' }
      currentOnlineReportState = { state: 'unavailable', message: '本机纪录已保存 · 在线榜暂不可用', result }
      if (currentReport === rep) renderConcertTicketReport(rep)
      return Promise.resolve(result)
    }
    currentOnlineReportState = { state: 'submitting', message: '正在提交今日在线榜，请稍候…' }
    if (currentReport === rep) renderConcertTicketReport(rep)
    const job = submitDailyOnlineScore(ticketId, rep).then((result) => {
      if (result.status === 'ok') {
        currentOnlineReportState = {
          state: 'ok',
          message: `在线榜已上榜 · 第 ${result.myRank} 名 / 共 ${result.totalPlayers} 人`,
          result
        }
      } else {
        currentOnlineReportState = {
          state: 'unavailable',
          message: '本机纪录已保存 · 在线榜暂不可用，可稍后重试',
          result
        }
      }
      if (currentReport === rep) renderConcertTicketReport(rep)
      return result
    }).catch(() => {
      const failed: DailyOnlineSubmitResult = { status: 'unavailable', reason: 'network' }
      currentOnlineReportState = { state: 'unavailable', message: '本机纪录已保存 · 在线榜暂不可用，可稍后重试', result: failed }
      if (currentReport === rep) renderConcertTicketReport(rep)
      return failed
    })
    onlineSubmitJobs.set(rep, job)
    return job
  }

  async function fetchLeaderboard(): Promise<RankRecord[] | null> {
    try {
      const res = await fetch(`${STORAGE_KEYS.RANK_API}/top?page=1&size=15`, { method: 'GET' })
      if (!res.ok) return null
      const data = (await res.json()) as { board?: RankRecord[]; scores?: RankRecord[] } | RankRecord[]
      if (Array.isArray(data)) return data
      return data.board || data.scores || []
    } catch {
      return null
    }
  }

  async function fetchRankPreview(): Promise<void> {
    const box = $('sc-rep-rank-list')
    const title = $('sc-rep-rank-title')
    if (currentReport?.daily) {
      if (isOnlineLeaderboardEnabled()) {
        title.textContent = '今日首战榜（在线）'
        box.innerHTML = '<div class="sc-rank-row"><span>--</span><span>正在连接星音榜...</span><span></span><span></span></div>'
        const repRef = currentReport
        if (!repRef?.daily) return
        const dailyDate = repRef.daily.date
        const data = await fetchDailyOnlineLeaderboard(dailyDate)
        if (currentReport !== repRef) return
        if (data) {
          const top = data.entries.slice(0, 5)
          box.innerHTML = top.length > 0
            ? top.map((entry) =>
                `<div class="sc-rank-row${entry.isMe ? ' is-me' : ''}"><span>第${entry.rank}</span><span>${escapeHtml(entry.nickname)}</span><span>第 ${entry.stageReached} 关</span><span>${entry.score.toLocaleString('zh-CN')}</span></div>`
              ).join('') +
              `<div class="sc-local-offline-note">${data.totalPlayers} 人上榜${data.myEntry ? ` · 我的排名第 ${data.myEntry.rank} 名` : ''}</div>`
            : '<div class="sc-rank-row"><span>--</span><span>今日暂无上榜记录，正式首战完成后可成为第一位星音行者</span><span></span><span></span></div>'
          return
        }
      }
      title.textContent = '今日首战榜（本机）'
      const day = getDailyDayState(currentReport.daily.date, currentReport.daily.seed)
      const first = day.firstRecord
      box.innerHTML = first
        ? `<div class="sc-rank-row"><span>首战</span><span>${escapeHtml(first.charName)}</span><span>第 ${first.stageNum} 关</span><span>${first.score}</span></div>
           <div class="sc-local-offline-note">在线榜暂不可用，以上为本机首战记录；可复制战绩分享给同好。</div>`
        : '<div class="sc-rank-row"><span>--</span><span>本机暂无今日首战记录</span><span></span><span></span></div>'
      return
    }
    title.textContent = '星音排行榜 前 5 名'
    box.innerHTML = '<div class="sc-rank-row"><span>--</span><span>加载星音榜...</span><span></span><span></span></div>'
    const list = await fetchLeaderboard()
    if (list === null) {
      const local = loadLocalScores()
        .slice()
        .sort((a, b) => b.score - a.score || b.at - a.at)
        .slice(0, 5)
      title.textContent = '本地战绩 前 5 名（离线）'
      if (local.length === 0) {
        box.innerHTML = '<div class="sc-rank-row"><span>--</span><span>星音榜暂不可用，本局成绩未写入本地</span><span></span><span></span></div>'
        return
      }
      box.innerHTML =
        local
          .map(
            (r, i) => `
      <div class="sc-rank-row">
        <span>第${i + 1}</span>
        <span>${escapeHtml(r.charName)}</span>
        <span>第 ${r.stage} 关</span>
        <span>${r.score}</span>
      </div>`
          )
          .join('') +
        '<div class="sc-local-offline-note">星音榜暂不可用，以上为本机最高战绩；成绩已自动存档。</div>'
      return
    }
    if (list.length === 0) {
      box.innerHTML = '<div class="sc-rank-row"><span>--</span><span>暂无上榜成绩，等你来抢占第一位</span><span></span><span></span></div>'
      return
    }
    box.innerHTML = list
      .slice(0, 5)
      .map(
        (r, i) => `
      <div class="sc-rank-row">
        <span>第${i + 1}</span>
        <span>${escapeHtml(r.name || '匿名乐手')}</span>
        <span>第 ${r.stage || 1} 关</span>
        <span>${r.score}</span>
      </div>`
      )
      .join('')
  }

  async function openFullRankModal(): Promise<void> {
    $('sc-rank-modal').hidden = false
    const box = $('sc-rank-list')
    box.textContent = '加载全球乐手成绩中...'
    const list = await fetchLeaderboard()
    if (list === null) {
      box.textContent = '暂时无法获取在线榜单。你的每局成绩仍会自动保存在本机，可关闭后在主界面打开「本地战绩」查看。'
      return
    }
    if (list.length === 0) {
      box.textContent = '榜单已连通，暂无上榜成绩。完成一局并上传成绩，即可成为第一位星音行者！'
      return
    }
    box.innerHTML = list
      .map(
        (r, i) => `
      <div class="sc-rank-item">
        <span>第${i + 1}</span>
        <span>${escapeHtml(r.name || '匿名乐手')}</span>
        <span>${escapeHtml(r.charName || r.char || '-')}</span>
        <span>第 ${r.stage || 1} 关</span>
        <span style="color:#f59e0b">${r.score}</span>
      </div>`
      )
      .join('')
  }

  function renderLocalScoreModal(feedback = '', tone: 'ok' | 'error' | '' = ''): void {
    const records = loadLocalScores()
    const legacyBest = loadLegacyBestScore()
    const best = records.reduce((max, r) => Math.max(max, r.score), legacyBest)
    const uploadedCount = records.filter((r) => r.uploaded).length

    $('sc-local-summary').innerHTML = `
      <div class="sc-local-stat is-best">
        <span>本机最高分</span>
        <strong>${best > 0 ? best : '--'}</strong>
      </div>
      <div class="sc-local-stat">
        <span>已记录对局</span>
        <strong>${records.length}<small> 场</small></strong>
      </div>
      <div class="sc-local-stat">
        <span>已上传星音榜</span>
        <strong>${uploadedCount}<small> 场</small></strong>
      </div>`

    const list = $('sc-local-list')
    if (records.length === 0) {
      const legacyTip =
        legacyBest > 0
          ? `旧版本留下的历史最高分 ${legacyBest} 已计入上方汇总；之后每一次真实对局结算都会逐条保存在这里。`
          : '完成一局真实对局后，结算时会自动把本局分数保存在这里。'
      list.innerHTML = `
        <div class="sc-local-empty">
          <strong>暂无本地战绩</strong>
          <span>${legacyTip}</span>
        </div>`
    } else {
      list.innerHTML = records
        .map(
          (r) => `
        <article class="sc-local-item${r.uploaded ? ' is-uploaded' : ''}">
          <div class="sc-local-when">
            <strong>${formatLocalScoreTime(r.at)}</strong>
            <span>${LOCAL_MODE_LABEL[r.mode]} / ${r.uploaded ? '已上传' : '仅本地'}</span>
          </div>
          <div class="sc-local-hero">
            <strong>${escapeHtml(r.charName)}</strong>
            <span>${escapeHtml(r.chapterName || '未知章节')} / 击退 ${r.kills} / ${formatLocalDuration(r.durationSec)}</span>
          </div>
          <div class="sc-local-stage"><span>关卡</span><strong>第 ${r.stage} 关</strong></div>
          <div class="sc-local-score"><span>积分</span><strong>${r.score}</strong></div>
          <span class="sc-local-grade grade-${r.grade.toLowerCase()}" title="本局评级">${r.grade}</span>
          <button class="sc-local-del" type="button" data-local-delete="${escapeHtml(r.id)}" title="删除这条本地战绩" aria-label="删除 ${escapeHtml(r.charName)} 第 ${r.stage} 关 ${r.score} 分这条本地战绩">删除</button>
        </article>`
        )
        .join('')
    }

    const fb = $('sc-local-feedback')
    fb.textContent = feedback
    fb.className = `sc-local-feedback${tone === 'ok' ? ' is-ok' : tone === 'error' ? ' is-error' : ''}`
  }

  function openLocalScoreModal(): void {
    renderLocalScoreModal()
    $('sc-local-modal').hidden = false
  }

  function openCodexModal(): void {
    const body = $('sc-codex-body')
    const unlockedCount = WEAPONS.filter((w) => isWeaponAvailableForRun(w)).length
    const weaponsHtml = WEAPONS.map((w) => {
      const unlocked = isWeaponAvailableForRun(w)
      const hint = getWeaponUnlockHint(w.id)
      return `
      <div class="sc-codex-item${unlocked ? '' : ' is-locked'}">
        <span style="color:${unlocked ? w.colorHex : '#71717a'}">${getSvgIcon(unlocked ? w.id : 'lock')}</span>
        <div>
          <strong style="color:${unlocked ? w.colorHex : '#a1a1aa'}">${w.name}（${w.category}）${unlocked ? '' : ' [未解锁]'}</strong>
          <span>${w.desc}</span>
          <span style="color:${unlocked ? '#fbbf24' : '#38bdf8'}">${unlocked ? w.lvDesc[w.lvDesc.length - 1] : `解锁方式：${hint}`}</span>
        </div>
      </div>`
    }).join('')

    const mobsHtml = Object.entries(ENEMY_CODEX_NAMES)
      .map(([id, label]) => {
        const st = ENEMY_STATS[id as keyof typeof ENEMY_STATS]
        return `
        <div class="sc-codex-item">
          <div>
            <strong>${label.split(' · ')[0]}</strong>
            <span>${label.split(' · ')[1] || ''}</span>
            <span style="color:#fbbf24">基础生命 ${st.hp} · 移速 ${st.speed} · 掉落金币 ${st.gold}</span>
          </div>
        </div>`
      })
      .join('')

    body.innerHTML = `
      <div><h3 class="sc-codex-sec-title">遗器武装图鉴（已解锁 ${unlockedCount} / ${WEAPONS.length} 件 · 最高 Lv.8）</h3><div class="sc-codex-grid">${weaponsHtml}</div></div>
      <div><h3 class="sc-codex-sec-title">异界怪物与首领图鉴</h3><div class="sc-codex-grid">${mobsHtml}</div></div>
    `
    $('sc-codex-modal').hidden = false
  }

  // ============ 角色养成：三栏专属天赋树弹窗 ============

  function getUnlockedHeroList(): CharId[] {
    const list = HEROES_REGISTRY.filter((h) => isHeroPlayableNow(h.id)).map((h) => h.id)
    return list.length > 0 ? list : ['anon']
  }

  function openTalentModal(initialHero?: CharId): void {
    const unlocked = getUnlockedHeroList()
    const target = initialHero && unlocked.includes(initialHero) ? initialHero : unlocked.includes(selectedHeroId) ? selectedHeroId : unlocked[0]
    talentHeroId = target
    const tree = getHeroTalentTree(talentHeroId)
    talentSelectedNodeId = tree[0]?.id || `${talentHeroId}_t1_hp`
    talentFeedback = ''
    renderTalentModal()
    $('sc-talent-modal').hidden = false
  }

  function renderTalentModal(): void {
    const hero = getHeroMeta(talentHeroId)
    const tree = getHeroTalentTree(talentHeroId)
    const unlockedIds = new Set(progression.getUnlockedTalentIds(talentHeroId))
    const crystals = progression.getStarCrystals()
    const bonuses = progression.getHeroTalentBonuses(talentHeroId)

    $('sc-talent-crystals-val').textContent = String(crystals)
    $('sc-lobby-crystals-val').textContent = String(crystals)
    $('sc-talent-modal').style.setProperty('--talent-accent', hero.accentColor)

    const avatarCv = $<HTMLCanvasElement>('sc-talent-avatar-canvas')
    lobbyPreview.drawPixelHeadPortrait(avatarCv, talentHeroId)
    $('sc-talent-hero-name').textContent = hero.name
    $('sc-talent-hero-band').textContent = hero.bandName
    $('sc-talent-progress').textContent = `已激活 ${unlockedIds.size} / ${tree.length} 节点`

    const bonusTags: string[] = []
    if (bonuses.maxHpPct > 0) bonusTags.push(`生命 +${Math.round(bonuses.maxHpPct * 100)}%`)
    if (bonuses.moveSpeedPct > 0) bonusTags.push(`移速 +${Math.round(bonuses.moveSpeedPct * 100)}%`)
    if (bonuses.primaryDmgPct > 0) bonusTags.push(`主武伤 +${Math.round(bonuses.primaryDmgPct * 100)}%`)
    if (bonuses.weaponDmgPct > 0) bonusTags.push(`武装伤 +${Math.round(bonuses.weaponDmgPct * 100)}%`)
    if (bonuses.weaponFreqPct > 0) bonusTags.push(`武装频率 +${Math.round(bonuses.weaponFreqPct * 100)}%`)
    if (bonuses.critChance > 0) bonusTags.push(`暴击 +${Math.round(bonuses.critChance * 100)}%`)
    if (bonuses.critDmgBonus > 0) bonusTags.push(`暴伤 +${Math.round(bonuses.critDmgBonus * 100)}%`)
    if (bonuses.shieldFlat > 0) bonusTags.push(`基础护盾 +${bonuses.shieldFlat}`)
    if (bonuses.apexUnlocked) bonusTags.push('终极天赋已觉醒')
    $('sc-talent-bonus-list').innerHTML =
      bonusTags.length > 0
        ? bonusTags.map((t) => `<span class="sc-talent-bchip">${t}</span>`).join('')
        : '<span class="sc-talent-bchip is-muted">尚未点亮属性节点</span>'

    // 渲染纵向 3 列 × 4 层树状节点面板
    const grid = $('sc-talent-tree-grid')
    grid.innerHTML = ''
    const tierTitles: Record<number, string> = {
      1: '第 1 层 · 入门基础',
      2: '第 2 层 · 核心解锁',
      3: '第 3 层 · 进阶强化',
      4: '第 4 层 · 终极天赋'
    }

    for (const tier of [1, 2, 3, 4] as const) {
      const rowWrap = document.createElement('div')
      rowWrap.className = `sc-talent-tier-row is-tier-${tier}`
      const nodesInTier = tree.filter((n) => n.tier === tier).sort((a, b) => a.col - b.col)
      for (const node of nodesInTier) {
        const isUnlocked = unlockedIds.has(node.id)
        const reqsMet = node.requires.every((r) => unlockedIds.has(r))
        const canAfford = crystals >= node.cost
        const stateCls = isUnlocked ? 'is-unlocked' : reqsMet ? (canAfford ? 'is-available' : 'is-reachable') : 'is-locked'
        const isSel = node.id === talentSelectedNodeId
        const isSpecial = Boolean(node.unlockWeaponId || node.apexKey)

        const btn = document.createElement('button')
        btn.type = 'button'
        btn.className = `sc-talent-node ${stateCls}${isSel ? ' is-selected' : ''}${isSpecial ? ' is-special' : ''}`
        btn.style.gridColumn = String(node.col + 1)
        const badgeText = isUnlocked ? '已激活' : node.unlockWeaponId ? '解锁武备' : node.apexKey ? '终极' : `${node.cost} 晶`
        btn.innerHTML = `
          <span class="sc-tn-badge">${badgeText}</span>
          <strong class="sc-tn-name">${node.name}</strong>
        `
        btn.addEventListener('click', () => {
          talentSelectedNodeId = node.id
          talentFeedback = ''
          renderTalentModal()
        })
        rowWrap.appendChild(btn)
      }
      grid.appendChild(rowWrap)
      if (tier < 4) {
        const conn = document.createElement('div')
        conn.className = `sc-talent-connector is-after-${tier}`
        conn.setAttribute('aria-hidden', 'true')
        conn.innerHTML = tier === 3 ? '<span></span>' : '<span></span><span></span><span></span>'
        grid.appendChild(conn)
      }
    }

    // 渲染右栏选中节点详情
    const selNode: TalentNodeDef = tree.find((n) => n.id === talentSelectedNodeId) || tree[0]
    talentSelectedNodeId = selNode.id
    $('sc-talent-node-tier').textContent = tierTitles[selNode.tier] || '天赋节点'
    $('sc-talent-node-name').textContent = selNode.name
    $('sc-talent-node-desc').textContent = selNode.desc

    const reqNames = selNode.requires.map((rid) => tree.find((n) => n.id === rid)?.name || rid)
    $('sc-talent-node-req').textContent = reqNames.length > 0 ? `前置节点：${reqNames.join(' + ')}` : '前置节点：无（可直接激活）'
    $('sc-talent-node-cost').textContent = `${selNode.cost} 星辉结晶`

    const check = progression.canActivateTalentNode(talentHeroId, selNode.id)
    const isAlready = unlockedIds.has(selNode.id)
    const actBtn = $<HTMLButtonElement>('sc-btn-talent-activate')
    actBtn.disabled = !check.ok
    actBtn.textContent = isAlready ? '已激活' : check.ok ? `激活节点（-${selNode.cost} 结晶）` : check.reason || '不可激活'
    $('sc-talent-feedback').textContent = talentFeedback
  }

  let buildInspectResume = false
  function closeBuildModal(): void {
    $('sc-build-modal').hidden = true
    game.resumeFromInspect(buildInspectResume)
    buildInspectResume = false
  }

  function openBuildModal(): void {
    // 打开即冻结战斗，关闭后继续；若本来已暂停则保持暂停
    buildInspectResume = buildInspectResume || game.suspendForInspect()
    const syns = game.getActiveSynergies()
    const ems = game.getActiveEmergences()
    const synHtml = syns
      .map(
        (s) => `
      <div class="sc-build-syn-card${s.tier >= 2 ? ' is-active' : ''}" style="--syn-col:${s.colorHex}">
        <strong style="color:${s.colorHex}">${s.name}流派 (${s.count}/4)</strong>
        <div style="margin-top:4px;color:#d4d4d8">${s.tier >= 2 ? s.desc : `2 件激活：${SYNERGIES[s.tag].tier2Desc}`}</div>
      </div>`
      )
      .join('')
    const emHtml = ems
      .map(
        (em) => `
      <div class="sc-build-syn-card is-active" style="--syn-col:${em.colorHex}">
        <strong style="color:${em.colorHex}">★ 双流派涌现【${em.name}】</strong>
        <div style="margin-top:4px;color:#fde68a">${em.desc}</div>
      </div>`
      )
      .join('')
    $('sc-build-synergies').innerHTML = synHtml + emHtml

    $('sc-build-weapons').innerHTML =
      game.relics.length === 0
        ? '<div class="sc-build-w-row">尚未装备额外武装（升级或幕间商店获取）</div>'
        : game.relics
            .map((r) => {
              const w = findWeapon(r.id)
              if (!w) return ''
              const lvText = w.lvDesc[Math.min(w.lvDesc.length - 1, Math.max(0, r.lv - 1))]
              return `
          <div class="sc-build-w-row">
            <span style="color:${w.colorHex}">${getSvgIcon(w.id)}</span>
            <div>
              <strong>${w.name} · Lv.${r.lv}</strong>
              <div style="font-size:11px;color:#a1a1aa">${lvText}</div>
            </div>
          </div>`
            })
            .join('')

    const boonEntries = Object.entries(game.boons).filter(([, lv]) => lv > 0)
    $('sc-build-boons').innerHTML = boonEntries.length === 0
      ? '<div class="sc-build-empty">尚未获得祝福</div>'
      : boonEntries.map(([id, lv]) => {
          const b = findBoon(id)
          if (!b) return ''
          return `<div class="sc-build-boon-row"><strong>${b.name} <span style="color:#fbbf24">Lv.${lv}</span></strong><div style="margin-top:4px;color:#d4d4d8;line-height:1.45">${b.desc}</div></div>`
        }).join('')

    const pactHtml = Array.from(game.pacts).map((pid) => {
      const p = PACT_CARDS.find((card) => card.id === pid)
      if (!p) return ''
      return `<div class="sc-build-pact-row"><strong style="color:#fb7185">${p.name}</strong><div style="margin-top:4px;color:#fde68a;line-height:1.45">${p.desc}</div></div>`
    }).join('')
    $('sc-build-pacts').innerHTML = pactHtml || '<div class="sc-build-empty">未签订代价契约</div>'

    $('sc-build-modal').hidden = false
  }

  // ============ DOM 事件绑定 ============

  document.querySelectorAll<HTMLButtonElement>('.sc-band-tab').forEach((btn) => {
    btn.addEventListener('click', () => {
      selectedBandFilter = (btn.dataset.band as 'all' | BandId) || 'all'
      document.querySelectorAll('.sc-band-tab').forEach((b) => b.classList.toggle('is-active', b === btn))
      renderLobby()
    })
  })

  const triggerDemo = () => {
    if (!isHeroPlayableNow(selectedHeroId)) return
    game.audio.unlock()
    lobbyPreview.triggerAttackDemo()
    game.audio.slash(0)
  }
  $('sc-hero-stage-box').addEventListener('click', triggerDemo)
  $('sc-btn-demo-attack').addEventListener('click', triggerDemo)

  $('sc-btn-start').addEventListener('click', () => {
    const hero = getHeroMeta(selectedHeroId)
    const stage = getStageMeta(selectedStageId)
    if (!isHeroPlayableNow(hero.id) || !isChapterPlayableNow(stage.id)) return
    game.startNewRun(hero.id, 'normal', 1, stage.id)
  })

  $('sc-btn-daily-title').addEventListener('click', () => openDailyModal())
  $('sc-btn-close-daily').addEventListener('click', () => closeDailyModal())
  $('sc-daily-modal').addEventListener('click', (e) => { if (e.target === $('sc-daily-modal')) closeDailyModal() })
  $('sc-btn-daily-board').addEventListener('click', () => {
    game.audio.vinylSlide()
    showDailyView('board')
  })
  $('sc-btn-back-to-brief').addEventListener('click', () => {
    game.audio.vinylSlide()
    onlineBoardRequestToken++
    showDailyView('brief')
  })
  $('sc-lb-tab-today').addEventListener('click', () => {
    if (onlineBoardDay === 'today') return
    onlineBoardDay = 'today'
    game.audio.vinylSlide()
    void loadDailyLeaderboard()
  })
  $('sc-lb-tab-yesterday').addEventListener('click', () => {
    if (onlineBoardDay === 'yesterday') return
    onlineBoardDay = 'yesterday'
    game.audio.vinylSlide()
    void loadDailyLeaderboard()
  })
  $('sc-btn-edit-nick').addEventListener('click', () => {
    const form = $('sc-lb-nick-form')
    const input = $<HTMLInputElement>('sc-lb-nick-input')
    form.hidden = false
    input.value = loadDailyIdentity().nickname
    $('sc-lb-nick-hint').textContent = input.value ? `${Array.from(input.value).length}/12 字符 · 仅保存在本机` : '未填写将使用默认代号上榜'
    input.focus()
    input.select()
  })
  $<HTMLInputElement>('sc-lb-nick-input').addEventListener('input', (event) => {
    const raw = (event.target as HTMLInputElement).value
    const clean = sanitizeOnlineNickname(raw)
    $('sc-lb-nick-hint').textContent = clean ? `${Array.from(clean).length}/12 字符 · 仅保存在本机` : '留空将使用默认代号上榜'
  })
  $('sc-btn-cancel-nick').addEventListener('click', () => {
    $('sc-lb-nick-form').hidden = true
  })
  $('sc-lb-nick-form').addEventListener('submit', (event) => {
    event.preventDefault()
    const input = $<HTMLInputElement>('sc-lb-nick-input')
    const identity = setDailyNickname(input.value)
    input.value = identity.nickname
    $('sc-lb-nick-form').hidden = true
    game.audio.vinylSlide()
    updateOnlineNickButton()
    if (!$('sc-daily-board-view').hidden) void loadDailyLeaderboard()
  })
  $('sc-btn-online-retry').addEventListener('click', () => {
    const rep = currentReport
    if (!rep?.daily?.onlineTicketId || !canSubmitOnlineReport(rep)) return
    void submitOnlineReport(rep, true)
  })
  $('sc-btn-start-daily').addEventListener('click', () => {
    const cfg = currentDaily || generateDailyChallenge(formatDailyDate())
    void (async () => {
      // 调试预览绝不消耗/锁定玩家今日正式首战资格；正式开局走存储锁。
      const debugEnabled = debugState.enabled
      const kind = await beginDailySession(cfg, { debugEnabled })
      let onlineTicketId: string | null = null
      if (kind === 'official' && !debugEnabled) {
        const ticket = await requestDailyOnlineTicket(cfg)
        if (ticket.status === 'ok') onlineTicketId = ticket.ticketId
      }
      currentDaily = cfg
      closeDailyModal()
      game.startDailyChallenge(cfg, kind, onlineTicketId)
      if (debugEnabled) debugState.markDebugRun()
    })()
  })

  $('sc-btn-resume-save').addEventListener('click', () => {
    const dailyCp = loadDailyCheckpoint()
    if (dailyCp && dailyCp.date === formatDailyDate() && game.resumeDailyCheckpoint()) return
    if (!game.resumeSavedRun()) refreshResumeButton()
  })

  $('sc-btn-talent-title').addEventListener('click', () => {
    game.audio.unlock()
    game.audio.vinylSlide()
    openTalentModal(selectedHeroId)
  })
  $('sc-btn-close-talent').addEventListener('click', () => {
    $('sc-talent-modal').hidden = true
    renderLobby()
  })
  $('sc-talent-prev').addEventListener('click', () => {
    const list = getUnlockedHeroList()
    const idx = Math.max(0, list.indexOf(talentHeroId))
    talentHeroId = list[(idx - 1 + list.length) % list.length]
    talentSelectedNodeId = getHeroTalentTree(talentHeroId)[0].id
    talentFeedback = ''
    game.audio.vinylSlide()
    renderTalentModal()
  })
  $('sc-talent-next').addEventListener('click', () => {
    const list = getUnlockedHeroList()
    const idx = Math.max(0, list.indexOf(talentHeroId))
    talentHeroId = list[(idx + 1) % list.length]
    talentSelectedNodeId = getHeroTalentTree(talentHeroId)[0].id
    talentFeedback = ''
    game.audio.vinylSlide()
    renderTalentModal()
  })
  $('sc-btn-talent-activate').addEventListener('click', () => {
    const res = progression.activateTalentNode(talentHeroId, talentSelectedNodeId)
    if (res.ok) {
      game.audio.boon()
      talentFeedback = res.unlockedWeaponName
        ? `激活成功！已将「${res.unlockedWeaponName}」永久加入全角色局内卡池`
        : '节点激活成功，永久属性已生效！'
      renderTalentModal()
      renderLobby()
    } else {
      talentFeedback = res.reason || '无法激活该节点'
      renderTalentModal()
    }
  })

  $('sc-btn-rank-title').addEventListener('click', () => void openFullRankModal())
  $('sc-btn-close-rank').addEventListener('click', () => { $('sc-rank-modal').hidden = true })
  $('sc-btn-local-title').addEventListener('click', () => {
    game.audio.unlock()
    game.audio.vinylSlide()
    openLocalScoreModal()
  })
  $('sc-btn-close-local').addEventListener('click', () => { $('sc-local-modal').hidden = true })
  $('sc-local-list').addEventListener('click', (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-local-delete]')
    if (!btn) return
    const id = btn.dataset.localDelete || ''
    const rec = loadLocalScores().find((r) => r.id === id)
    if (!rec) {
      renderLocalScoreModal('这条本地战绩已不存在', 'error')
      return
    }
    const ok = window.confirm(
      `确定删除这条本地战绩吗？\n${rec.charName} / 第 ${rec.stage} 关 / ${rec.score} 分\n仅删除本机存档，不影响已上传的在线榜单。`
    )
    if (!ok) return
    if (deleteLocalScore(id)) {
      game.audio.vinylSlide()
      renderLocalScoreModal('已删除这条本地战绩', 'ok')
    } else {
      renderLocalScoreModal('删除失败，请检查浏览器存储权限', 'error')
    }
  })
  $('sc-btn-codex-title').addEventListener('click', () => openCodexModal())
  $('sc-btn-close-codex').addEventListener('click', () => { $('sc-codex-modal').hidden = true })
  $('sc-btn-sound-title').addEventListener('click', () => {
    pauseOpenedFromLobby = true
    $('sc-pause-seed-row').hidden = true
    $('sc-pause-title').textContent = '声音设置'
    $('sc-btn-resume').textContent = '关闭'
    $('sc-btn-quit').hidden = true
    $('sc-pause-modal').hidden = false
  })

  $('sc-btn-build').addEventListener('click', () => openBuildModal())
  $('sc-btn-close-build').addEventListener('click', () => closeBuildModal())

  $('sc-btn-mute').addEventListener('click', () => {
    game.audio.unlock()
    game.audio.toggleMute()
    syncMuteIcon()
  })

  $('sc-btn-pause').addEventListener('click', () => {
    pauseOpenedFromLobby = false
    $('sc-pause-title').textContent = '探索暂停'
    $('sc-btn-resume').textContent = '继续探索'
    $('sc-btn-quit').hidden = false
    $('sc-btn-quit').textContent = game.daily && game.dailyAttemptKind === 'official' && !debugState.isDebugRun ? '结算并返回星图' : '返回星图'
    game.togglePause()
  })
  $('sc-btn-resume').addEventListener('click', () => {
    if (pauseOpenedFromLobby) {
      pauseOpenedFromLobby = false
      $('sc-pause-modal').hidden = true
    } else {
      game.togglePause()
    }
  })
  $('sc-btn-quit').addEventListener('click', () => {
    if (game.daily && game.dailyAttemptKind === 'official' && !debugState.isDebugRun && !pauseOpenedFromLobby) {
      if (!window.confirm('按当前探索进度结算今日星音战报并返回星图？\n本次结算将占用今日首战资格，复盘不会覆盖首战成绩。')) return
      game.abandonDailyRunForSettlement()
      return
    }
    game.returnToTitle()
  })

  $('sc-btn-draft-reroll').addEventListener('click', () => {
    game.rerollDraftOptions()
  })
  $('sc-btn-draft-banish').addEventListener('click', () => {
    if (pickedDraftIndex !== null) game.banishDraftOption(pickedDraftIndex)
  })

  $('sc-btn-open-shop').addEventListener('click', () => game.openIntermissionShopPanel())
  $('sc-btn-next-stage-quick').addEventListener('click', () => game.proceedNextStageFromShop())
  $('sc-btn-shop-refresh').addEventListener('click', () => game.refreshShop())
  $('sc-btn-shop-next').addEventListener('click', () => game.proceedNextStageFromShop())
  $('sc-btn-shop-close').addEventListener('click', () => game.closeIntermissionShopPanel())

  $('sc-btn-endless').addEventListener('click', () => {
    if (milestoneStageNum === 20) game.proceedEndlessFromMilestone()
    else game.proceedHardcoreFromMilestone()
  })
  $('sc-btn-finish-run').addEventListener('click', () => game.finishRunFromMilestone())

  $('sc-btn-retry').addEventListener('click', () => {
    if (currentReport?.daily) {
      const date = currentReport.daily.date
      const cfg = currentDaily && currentDaily.date === date ? currentDaily : generateDailyChallenge(date)
      const debugEnabled = debugState.enabled
      void beginDailySession(cfg, { debugEnabled }).then((kind) => {
        void (async () => {
          let onlineTicketId: string | null = null
          if (kind === 'official' && !debugEnabled) {
            const ticket = await requestDailyOnlineTicket(cfg)
            if (ticket.status === 'ok') onlineTicketId = ticket.ticketId
          }
          game.startDailyChallenge(cfg, kind, onlineTicketId)
          if (debugEnabled) debugState.markDebugRun()
        })()
      })
      return
    }
    const hero = getHeroMeta(selectedHeroId)
    const stage = getStageMeta(selectedStageId)
    game.startNewRun(isHeroPlayableNow(hero.id) ? hero.id : 'anon', 'normal', 1, isChapterPlayableNow(stage.id) ? stage.id : 'stage_01_starlight_corridor')
  })
  $('sc-btn-report-home').addEventListener('click', () => game.returnToTitle())
  $('sc-btn-copy-report').addEventListener('click', async () => {
    const rep = currentReport
    if (!rep?.daily) return
    const relics = rep.relics.map((r) => `${findWeapon(r.id)?.name || r.id} Lv.${r.lv}`).join(' / ') || '无'
    const text = [
      `【星音回廊 · 每日星音挑战 ${rep.daily.date}】`,
      `种子：${rep.daily.seed}｜行者：${rep.charName}｜难度：${rep.chapterName}`,
      `今日法则：${rep.daily.ruleName}｜首战成绩：第 ${rep.stageNum} 关${rep.stageNum >= 15 ? '（通关）' : ''} · ${rep.grade} · ${rep.score} 分`,
      `核心构筑：${relics}`,
      `触发涌现：${(rep.emergences || []).join(' / ') || '暂无'}`,
      '来挑战同一副牌：https://starcorridor.waxen233.top/'
    ].join('\n')
    let ok = true
    try {
      await navigator.clipboard.writeText(text)
    } catch {
      try {
        const ta = document.createElement('textarea')
        ta.value = text
        ta.style.position = 'fixed'
        ta.style.opacity = '0'
        document.body.appendChild(ta)
        ta.select()
        ok = document.execCommand('copy')
        ta.remove()
      } catch { ok = false }
    }
    const msg = $('sc-upload-msg')
    msg.textContent = ok ? '今日战绩已复制，快去向同好下战书吧！' : '复制失败，请稍后重试'
    msg.classList.toggle('is-ok', ok)
    msg.classList.remove('is-note')
  })

  $('sc-btn-dash').addEventListener('pointerdown', (e) => { e.preventDefault(); game.triggerDash() })
  $('sc-btn-ult').addEventListener('pointerdown', (e) => { e.preventDefault(); game.triggerUlt() })

  // 首次点击或按键平滑解锁 Web Audio 轻氛围背景音景（合规不报错）
  const unlockAudioOnce = () => {
    game.audio.unlock()
    window.removeEventListener('pointerdown', unlockAudioOnce)
    window.removeEventListener('keydown', unlockAudioOnce)
  }
  window.addEventListener('pointerdown', unlockAudioOnce, { passive: true })
  window.addEventListener('keydown', unlockAudioOnce)

  // 音量滑块 + 背景音乐/战斗音效独立开关
  const bgmSlider = $<HTMLInputElement>('sc-bgm-slider')
  const sfxSlider = $<HTMLInputElement>('sc-sfx-slider')
  bgmSlider.value = String(Math.round(game.audio.getBgmVol() * 100))
  sfxSlider.value = String(Math.round(game.audio.getSfxVol() * 100))
  $('sc-bgm-val').textContent = `${bgmSlider.value}%`
  $('sc-sfx-val').textContent = `${sfxSlider.value}%`

  $('sc-btn-bgm-toggle').addEventListener('click', () => {
    game.audio.unlock()
    game.audio.toggleBgmMute()
    syncMuteIcon()
  })
  $('sc-btn-sfx-toggle').addEventListener('click', () => {
    game.audio.unlock()
    game.audio.toggleSfxMute()
    syncMuteIcon()
  })

  bgmSlider.addEventListener('input', () => {
    const v = Number(bgmSlider.value)
    $('sc-bgm-val').textContent = `${v}%`
    game.audio.setBgmVol(v / 100)
  })
  sfxSlider.addEventListener('input', () => {
    const v = Number(sfxSlider.value)
    $('sc-sfx-val').textContent = `${v}%`
    game.audio.setSfxVol(v / 100)
  })

  // 屏幕震动独立开关（默认开启；关闭后连受击与大招也完全静止）
  const SHAKE_PREF_KEY = 'star_corridor_screen_shake_enabled_v1'
  const shakeBtn = $('sc-btn-shake-toggle')
  const syncShakeToggle = () => {
    const on = game.screenShakeEnabled
    shakeBtn.textContent = `屏幕震动：${on ? '开' : '关'}`
    shakeBtn.classList.toggle('is-muted', !on)
    shakeBtn.setAttribute('aria-pressed', String(on))
    try {
      localStorage.setItem(SHAKE_PREF_KEY, on ? '1' : '0')
    } catch {
      // 隐私模式下仅本次会话生效
    }
  }
  try {
    game.setScreenShakeEnabled(localStorage.getItem(SHAKE_PREF_KEY) !== '0')
  } catch {
    game.setScreenShakeEnabled(true)
  }
  syncShakeToggle()
  shakeBtn.addEventListener('click', () => {
    game.setScreenShakeEnabled(!game.screenShakeEnabled)
    syncShakeToggle()
  })

  // 移动端竖屏「建议横屏游玩」引导交互（绝不强锁玩家）
  const portraitGuide = $('sc-portrait-guide')
  $('sc-btn-stay-portrait').addEventListener('click', () => {
    portraitGuide.classList.add('is-dismissed')
  })
  $('sc-btn-try-landscape').addEventListener('click', async () => {
    try {
      if (document.documentElement.requestFullscreen && !document.fullscreenElement) {
        await document.documentElement.requestFullscreen()
      }
      const orient = screen.orientation as ScreenOrientation & { lock?: (mode: string) => Promise<void> }
      if (orient && typeof orient.lock === 'function') {
        await orient.lock('landscape')
      }
      portraitGuide.classList.add('is-dismissed')
    } catch {
      $('sc-portrait-msg').textContent = '当前浏览器不支持自动旋转，请手动横置手机或点击下方「继续竖屏游玩」。'
    }
  })

  // 一键上传成绩到星音榜（调试对局强力拦截）
  $('sc-upload-form').addEventListener('submit', async (e) => {
    e.preventDefault()
    if (!currentReport || currentReport.isDebugRun || currentReport.daily) return
    const name = $<HTMLInputElement>('sc-player-name').value.trim() || '星音乐手'
    try {
      localStorage.setItem(STORAGE_KEYS.NAME, name)
    } catch {
      // ignore
    }
    const btn = $<HTMLButtonElement>('sc-btn-upload')
    const msg = $('sc-upload-msg')
    btn.disabled = true
    msg.textContent = '上传成绩中...'
    msg.classList.remove('is-ok', 'is-note')
    msg.classList.add('is-note')
    try {
      const res = await fetch(`${STORAGE_KEYS.RANK_API}/score`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name,
          score: currentReport.score,
          stage: currentReport.stageNum,
          char: currentReport.charId,
          charName: currentReport.charName,
          mode: currentReport.mode
        })
      })
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; best?: number; rank?: number; error?: string }
      if (res.ok && data.ok !== false) {
        const rankText = data.rank ? `（当前第 ${data.rank} 名，最高 ${data.best ?? currentReport.score} 分）` : ''
        msg.textContent = `已成功登榜！${rankText}`
        msg.classList.remove('is-note')
        msg.classList.add('is-ok')
        if (currentLocalScoreId) markLocalScoreUploaded(currentLocalScoreId, name)
        void fetchRankPreview()
      } else {
        const errMap: Record<string, string> = {
          bad_name: '代号仅支持 1~12 位中英文、数字、空格或 _ -',
          bad_score: '分数需达到 128 分以上才可上榜',
          rate_limited: '提交太频繁，请 1 分钟后再试',
          rate_limited_hour: '本小时提交次数已达上限，请稍后再试'
        }
        msg.textContent = (data.error && errMap[data.error]) || '上传失败，请稍后重试'
        msg.classList.remove('is-note', 'is-ok')
        btn.disabled = false
      }
    } catch {
      msg.textContent = currentLocalScoreId
        ? '暂无法连接星音榜服务，成绩已保存在本地战绩，可稍后重试'
        : '暂无法连接星音榜服务，且本地战绩写入失败'
      msg.classList.remove('is-note', 'is-ok')
      btn.disabled = false
    }
  })

  // 键盘输入（输入框聚焦屏蔽 + 升级三选一 1/2/3 快捷键）
  window.addEventListener('keydown', (e) => {
    const tag = document.activeElement?.tagName
    if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return

    if (game.state === 'draft' && (e.code === 'Digit1' || e.code === 'Digit2' || e.code === 'Digit3')) {
      const idx = e.code === 'Digit1' ? 0 : e.code === 'Digit2' ? 1 : 2
      if (idx < currentDraftOptions.length) {
        if (pickedDraftIndex === idx) {
          game.pickDraftOption(idx)
        } else {
          pickedDraftIndex = idx
          game.audio.vinylSlide()
          renderVinylDraft(currentDraftOptions, game.draftRerolls, game.draftBanishes)
        }
      }
      return
    }

    game.keys.add(e.code)
    if (e.code === 'Space' || e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
      if (game.state === 'playing') {
        e.preventDefault()
        game.triggerDash()
      }
    } else if (e.code === 'KeyQ' || e.code === 'KeyE') {
      if (game.state === 'playing') game.triggerUlt()
    } else if (e.code === 'Escape') {
      if (!$('sc-daily-modal').hidden) closeDailyModal()
      else if (!$('sc-talent-modal').hidden) $('sc-talent-modal').hidden = true
      else if (!$('sc-codex-modal').hidden) $('sc-codex-modal').hidden = true
      else if (!$('sc-build-modal').hidden) closeBuildModal()
      else if (!$('sc-rank-modal').hidden) $('sc-rank-modal').hidden = true
      else if (!$('sc-local-modal').hidden) $('sc-local-modal').hidden = true
      else if (pauseOpenedFromLobby) {
        pauseOpenedFromLobby = false
        $('sc-pause-modal').hidden = true
      } else if (game.state === 'shop') game.closeIntermissionShopPanel()
      else game.togglePause()
    } else if (e.code === 'KeyB' && game.stagePhase === 'intermission') {
      if (game.state === 'playing') game.openIntermissionShopPanel()
      else if (game.state === 'shop') game.closeIntermissionShopPanel()
    }
  })
  window.addEventListener('keyup', (e) => {
    game.keys.delete(e.code)
  })

  // 左半屏任意落点浮动虚拟摇杆
  const joyZone = $('sc-joy-zone')
  const joyBase = $('sc-joy-base')
  const joyKnob = $('sc-joy-knob')
  let joyPid: number | null = null
  let joyOriginX = 0
  let joyOriginY = 0
  const JOY_MAX = 46

  joyZone.addEventListener('pointerdown', (e) => {
    if (joyPid !== null) return
    joyPid = e.pointerId
    joyZone.setPointerCapture(e.pointerId)
    joyOriginX = e.clientX
    joyOriginY = e.clientY
    joyBase.style.left = `${joyOriginX}px`
    joyBase.style.top = `${joyOriginY}px`
    joyKnob.style.transform = 'translate(0px, 0px)'
    joyBase.hidden = false
    game.joyVec.x = 0
    game.joyVec.y = 0
  })

  joyZone.addEventListener('pointermove', (e) => {
    if (e.pointerId !== joyPid) return
    const dx = e.clientX - joyOriginX
    const dy = e.clientY - joyOriginY
    const d = Math.hypot(dx, dy)
    const clamped = Math.min(JOY_MAX, d)
    const nx = d > 0 ? (dx / d) * clamped : 0
    const ny = d > 0 ? (dy / d) * clamped : 0
    joyKnob.style.transform = `translate(${nx}px, ${ny}px)`
    game.joyVec.x = nx / JOY_MAX
    game.joyVec.y = ny / JOY_MAX
  })

  const endJoy = (e: PointerEvent) => {
    if (e.pointerId !== joyPid) return
    joyPid = null
    joyBase.hidden = true
    game.joyVec.x = 0
    game.joyVec.y = 0
  }
  const resetAllInputs = () => {
    game.keys.clear()
    joyPid = null
    joyBase.hidden = true
    game.joyVec.x = 0
    game.joyVec.y = 0
  }
  joyZone.addEventListener('pointerup', endJoy)
  joyZone.addEventListener('pointercancel', endJoy)
  window.addEventListener('blur', resetAllInputs)
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      resetAllInputs()
      if (game.state === 'playing') {
        game.togglePause()
      }
    }
  })

  // 本地调试预览：进入带 ?debug=1 的页面即临时解锁全章节/角色/武备，方便逐章验收（不写回正式存档）
  if (debugState.enabled) progression.unlockAllForDebug()

  // 初始化大厅与 PixiJS v8 主循环
  renderLobby()
  syncDailyNavDot()
  refreshResumeButton()
  syncMuteIcon()
  lobbyPreview.start(stagePreviewCanvas, heroPreviewCanvas)

  let debugOverlay: DebugOverlay | null = null
  let debugConsole: DebugConsole | null = null
  const debugNavBtn = $('sc-btn-debug-nav')
  if (debugState.enabled) {
    const [{ DebugOverlay: DebugOverlayCls }, { DebugConsole: DebugConsoleCls }] = await Promise.all([
      import('./debug/DebugOverlay'),
      import('./debug/DebugConsole')
    ])
    debugOverlay = new DebugOverlayCls()
    engine.attachDebugOverlay(debugOverlay.container)
    debugConsole = new DebugConsoleCls(game, debugState, () => {
      renderLobby()
      if (!$('sc-talent-modal').hidden) renderTalentModal()
    })
    debugNavBtn.hidden = false
    debugNavBtn.addEventListener('click', () => debugConsole?.togglePanel())
  }

  engine.app.ticker.add((ticker) => {
    try {
      const rawDt = Math.min(0.05, ticker.deltaMS / 1000)
      if (debugState.enabled) debugState.recordFrame(rawDt)

      let simDt = rawDt
      if (debugState.enabled) {
        if (debugState.stepOncePending) {
          simDt = 0.016
          debugState.stepOncePending = false
        } else {
          simDt = rawDt * debugState.timeScale
        }
      }

      if (simDt > 0) {
        game.step(simDt, engine.viewW, engine.viewH)
      }
      const snap = game.getRenderSnapshot(simDt)
      engine.renderFrame(snap)
      if (debugOverlay) {
        debugOverlay.render(snap, debugState, game.getPickupRange())
      }
      if (debugConsole) {
        debugConsole.tick(rawDt)
      }
    } catch (err) {
      console.error('[StarCorridor Loop Error]', err)
    }
  })
}

function escapeHtml(str: string): string {
  return str.replace(/[&<>"']/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[m] || m)
}

void bootstrap()
