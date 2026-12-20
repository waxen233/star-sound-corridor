import './debugConsole.css'
import { CHARS } from '../data/characters'
import { LIMITS } from '../data/config'
import { WEAPONS } from '../data/weapons'
import { ALL_BOONS, GEAR_CARDS } from '../data/items'
import { SCENES, type EnemyType, type SceneId } from '../data/stages'
import { progression } from '../systems/progression'
import type { GameController } from '../game/gameController'
import type { DebugState } from './debugState'

type DebugTabId = 'stage' | 'build' | 'spawn' | 'tuning' | 'overlay' | 'presets'

const ENEMY_LABELS: Array<{ id: EnemyType; label: string }> = [
  { id: 'slime', label: '杂音史莱姆 (slime)' },
  { id: 'goblin', label: '失谐小鬼 (goblin)' },
  { id: 'bat', label: '失真音符蝙蝠 (bat)' },
  { id: 'mini', label: '裂变迷你核 (mini)' },
  { id: 'knight', label: '重甲音箱骑士 (knight)' },
  { id: 'stalker', label: '暗影琴弦猎手 (stalker)' },
  { id: 'bomber', label: '过载炸弹怪 (bomber)' },
  { id: 'splitter', label: '裂变节拍怪 (splitter)' },
  { id: 'golem', label: '破音音箱傀儡 (golem)' },
  { id: 'skeleton', label: '节拍器幽灵 (skeleton)' },
  { id: 'wisp', label: '蓝青浮游灵 (wisp)' },
  { id: 'mage', label: '紫红法师灵 (mage)' },
  { id: 'turret', label: '四向音律炮台 (turret)' },
  { id: 'abyss_jellyfish', label: '深渊荧光水母 (abyss_jellyfish)' },
  { id: 'rift_prism_eye', label: '裂隙棱镜眼球 (rift_prism_eye)' },
  { id: 'clockwork_sentinel', label: '黄铜齿轮哨兵 (clockwork_sentinel)' },
  { id: 'eclipse_wraith', label: '蚀月提灯幽灵 (eclipse_wraith)' },
  { id: 'frost_wolf', label: '霜晶冰狼 (frost_wolf)' },
  { id: 'arcane_grimoire', label: '秘纹魔导书 (arcane_grimoire)' },
  { id: 'mirror_harlequin', label: '裂镜假面使者 (mirror_harlequin)' },
  { id: 'glitch_cube', label: '失重故障魔方 (glitch_cube)' }
]

const TABS: Array<{ id: DebugTabId; label: string }> = [
  { id: 'stage', label: '关卡与时间' },
  { id: 'build', label: '构筑与属性' },
  { id: 'spawn', label: '刷怪与木桩' },
  { id: 'tuning', label: '热调参与导出' },
  { id: 'overlay', label: '判定与线框' },
  { id: 'presets', label: '测试预设' }
]

export class DebugConsole {
  private root: HTMLDivElement
  private miniBar: HTMLDivElement
  private drawer: HTMLDivElement
  private tabsEl: HTMLDivElement
  private bodyEl: HTMLDivElement
  private dirtyBadge: HTMLSpanElement

  private activeTab: DebugTabId = 'stage'
  private isDocked = false
  private telemetryTimer = 0
  private toastMsg = ''
  private toastTimer: number | null = null

  // 移动端 3 秒连点左上角头像 5 次计数
  private avatarTapTimes: number[] = []

  // 下拉选择记忆
  private selectedBoonId = ALL_BOONS[0].id
  private selectedGearId = GEAR_CARDS[0].id
  private selectedEnemyType: EnemyType = 'slime'
  private customStageVal = '1'

  constructor(
    private readonly game: GameController,
    private readonly state: DebugState,
    private readonly onProgressionChange?: () => void
  ) {
    this.root = document.createElement('div')
    this.root.className = 'dbg-root'

    // 迷你常驻遥测条
    this.miniBar = document.createElement('div')
    this.miniBar.className = 'dbg-mini-bar'

    // 悬浮抽屉主面板
    this.drawer = document.createElement('div')
    this.drawer.className = 'dbg-drawer'
    this.drawer.hidden = true

    const header = document.createElement('div')
    header.className = 'dbg-header'

    const titleWrap = document.createElement('div')
    titleWrap.className = 'dbg-title'
    titleWrap.innerHTML = `<span class="dbg-badge">开发调试</span><span>星音回廊控制台</span>`
    this.dirtyBadge = document.createElement('span')
    this.dirtyBadge.className = 'dbg-dirty-tag'
    this.dirtyBadge.textContent = '调试对局'
    this.dirtyBadge.hidden = true
    titleWrap.appendChild(this.dirtyBadge)

    const headActions = document.createElement('div')
    headActions.className = 'dbg-head-actions'
    const dockBtn = document.createElement('button')
    dockBtn.type = 'button'
    dockBtn.className = 'dbg-sm-btn'
    dockBtn.textContent = '贴右吸附'
    dockBtn.addEventListener('click', () => {
      this.isDocked = !this.isDocked
      this.drawer.classList.toggle('is-docked', this.isDocked)
      dockBtn.textContent = this.isDocked ? '取消吸附' : '贴右吸附'
    })

    const closeBtn = document.createElement('button')
    closeBtn.type = 'button'
    closeBtn.className = 'dbg-sm-btn'
    closeBtn.textContent = '折叠 (F9)'
    closeBtn.addEventListener('click', () => this.togglePanel(false))

    headActions.append(dockBtn, closeBtn)
    header.append(titleWrap, headActions)

    this.tabsEl = document.createElement('div')
    this.tabsEl.className = 'dbg-tabs'

    this.bodyEl = document.createElement('div')
    this.bodyEl.className = 'dbg-body'

    this.drawer.append(header, this.tabsEl, this.bodyEl)
    this.root.append(this.miniBar, this.drawer)
    document.body.appendChild(this.root)

    this.bindIsolationEvents(this.miniBar)
    this.bindIsolationEvents(this.drawer)
    this.bindDragging(header)
    this.bindGlobalTriggers()
    this.renderTabs()
    this.renderActiveTab()
    this.updateTelemetry(true)
  }

  /** 阻止点击/触控/滚轮穿透触发游戏摇杆或画布事件 */
  private bindIsolationEvents(el: HTMLElement): void {
    const stop = (e: Event) => {
      e.stopPropagation()
    }
    el.addEventListener('pointerdown', stop)
    el.addEventListener('pointermove', stop)
    el.addEventListener('mousedown', stop)
    el.addEventListener('touchstart', stop, { passive: true })
    el.addEventListener('wheel', stop, { passive: true })
  }

  /** 拖拽标题栏移动面板 */
  private bindDragging(handle: HTMLElement): void {
    let dragging = false
    let startX = 0
    let startY = 0
    let origLeft = 0
    let origTop = 0

    handle.addEventListener('pointerdown', (e) => {
      if ((e.target as HTMLElement).tagName === 'BUTTON') return
      if (this.isDocked) return
      dragging = true
      handle.setPointerCapture(e.pointerId)
      const rect = this.drawer.getBoundingClientRect()
      startX = e.clientX
      startY = e.clientY
      origLeft = rect.left
      origTop = rect.top
      this.drawer.style.right = 'auto'
      this.drawer.style.left = `${origLeft}px`
      this.drawer.style.top = `${origTop}px`
    })

    handle.addEventListener('pointermove', (e) => {
      if (!dragging) return
      const nx = Math.max(4, Math.min(window.innerWidth - 120, origLeft + (e.clientX - startX)))
      const ny = Math.max(4, Math.min(window.innerHeight - 60, origTop + (e.clientY - startY)))
      this.drawer.style.left = `${nx}px`
      this.drawer.style.top = `${ny}px`
    })

    const stopDrag = () => {
      dragging = false
    }
    handle.addEventListener('pointerup', stopDrag)
    handle.addEventListener('pointercancel', stopDrag)
  }

  /** 键盘 F9 / 反引号快捷键 + 移动端 3 秒连点左上角角色头像 5 次 */
  private bindGlobalTriggers(): void {
    window.addEventListener('keydown', (e) => {
      const tag = document.activeElement?.tagName
      const inInput = tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA'
      if (e.code === 'F9' || (!inInput && e.code === 'Backquote')) {
        e.preventDefault()
        this.togglePanel()
      }
    })

    // 移动端连点左上角头像 5 次（3 秒内）
    const avatarWrap = document.getElementById('sc-hud-avatar-wrap')
    if (avatarWrap) {
      avatarWrap.style.pointerEvents = 'auto'
      avatarWrap.addEventListener('pointerdown', () => {
        const now = performance.now()
        this.avatarTapTimes = this.avatarTapTimes.filter((t) => now - t <= 3000)
        this.avatarTapTimes.push(now)
        if (this.avatarTapTimes.length >= 5) {
          this.avatarTapTimes.length = 0
          this.togglePanel()
        }
      })
    }
  }

  togglePanel(force?: boolean): void {
    this.state.panelOpen = force !== undefined ? force : !this.state.panelOpen
    this.drawer.hidden = !this.state.panelOpen
    if (this.state.panelOpen) {
      this.renderActiveTab()
    }
  }

  private showToast(msg: string): void {
    this.toastMsg = msg
    this.renderActiveTab()
    if (this.toastTimer !== null) window.clearTimeout(this.toastTimer)
    this.toastTimer = window.setTimeout(() => {
      this.toastMsg = ''
      if (this.state.panelOpen) this.renderActiveTab()
    }, 2200)
  }

  tick(dt: number): void {
    // 大厅态自动隐藏左下角遥测条，避免遮挡操作提示；战斗中自动恢复
    const inLobby = this.game.state === 'title'
    this.miniBar.hidden = inLobby || !this.state.telemetryVisible

    this.telemetryTimer -= dt
    if (this.telemetryTimer <= 0) {
      this.telemetryTimer = 0.2
      if (!inLobby) this.updateTelemetry(false)
    }
  }

  private updateTelemetry(force: boolean): void {
    if (!force && !this.state.telemetryVisible && !this.state.panelOpen) return
    const m = this.state.getMetrics()
    const sc = this.game.getCurrentScales()
    const eCnt = this.game.enemies.length
    const pCnt = this.game.projectiles.length
    const ptCnt = this.game.particles.length + this.game.sparks.length

    this.dirtyBadge.hidden = !this.state.isDebugRun

    this.miniBar.innerHTML = `
      <div class="dbg-mini-row">
        <span class="dbg-metric is-fps">帧率 <strong>${m.fps}</strong></span>
        <span class="dbg-metric">怪/弹/粒 <strong>${eCnt}/${pCnt}/${ptCnt}</strong></span>
        <span class="dbg-metric is-dps">5秒秒伤 <strong>${m.dps5s}</strong></span>
        <span class="dbg-metric is-hps">回血/秒 <strong>${m.hps5s}</strong></span>
        <span class="dbg-metric">倍率 <strong>血${sc.hpScale.toFixed(2)}× 伤${sc.dmgScale.toFixed(2)}×</strong></span>
        ${this.state.isDebugRun ? '<span class="dbg-dirty-tag">调试局</span>' : ''}
        <button class="dbg-mini-btn" type="button" data-open-dbg>${this.state.panelOpen ? '收起' : '调试面板'}</button>
      </div>
      <div class="dbg-share-row">
        <span>普攻 ${m.sharePrimary}%</span>
        <span>大招 ${m.shareUlt}%</span>
        <span>武装 ${m.shareWeapon}%</span>
        <div class="dbg-share-bar">
          <div class="dbg-share-p" style="width:${m.sharePrimary}%"></div>
          <div class="dbg-share-u" style="width:${m.shareUlt}%"></div>
          <div class="dbg-share-w" style="width:${m.shareWeapon}%"></div>
        </div>
      </div>
    `
    this.miniBar.querySelector('[data-open-dbg]')?.addEventListener('click', () => this.togglePanel())
  }

  private renderTabs(): void {
    this.tabsEl.innerHTML = ''
    for (const t of TABS) {
      const btn = document.createElement('button')
      btn.type = 'button'
      btn.className = `dbg-tab${this.activeTab === t.id ? ' is-active' : ''}`
      btn.textContent = t.label
      btn.addEventListener('click', () => {
        this.activeTab = t.id
        this.renderTabs()
        this.renderActiveTab()
      })
      this.tabsEl.appendChild(btn)
    }
  }

  private renderActiveTab(): void {
    this.bodyEl.innerHTML = ''
    if (this.toastMsg) {
      const toast = document.createElement('div')
      toast.className = 'dbg-toast'
      toast.textContent = this.toastMsg
      this.bodyEl.appendChild(toast)
    }

    switch (this.activeTab) {
      case 'stage':
        this.renderStageTab()
        break
      case 'build':
        this.renderBuildTab()
        break
      case 'spawn':
        this.renderSpawnTab()
        break
      case 'tuning':
        this.renderTuningTab()
        break
      case 'overlay':
        this.renderOverlayTab()
        break
      case 'presets':
        this.renderPresetsTab()
        break
    }
  }

  // ============ 标签页 1：关卡与时间 ============
  private renderStageTab(): void {
    const sUnlock = this.createSection('章节 / 全角色 / 全武备 / 星辉结晶快捷调试')
    const uGrid = document.createElement('div')
    uGrid.className = 'dbg-btn-grid cols-2'
    uGrid.append(
      this.makeBtn('一键解锁全角色/全章节/全武备', () => {
        this.state.markDebugRun()
        progression.unlockAllForDebug()
        this.onProgressionChange?.()
        this.showToast('已临时解锁全 10 章、全 10 行者与全 12 武备（已标调试局）')
      }, 'is-pink'),
      this.makeBtn('+5000 星辉结晶', () => {
        this.state.markDebugRun()
        progression.debugAddStarCrystals(5000)
        this.onProgressionChange?.()
        this.showToast(`调试会话星辉结晶 +5000（当前 ${progression.getStarCrystals()}，不污染正式存档）`)
      }, 'is-amber'),
      this.makeBtn('重置初始解锁进度', () => {
        progression.resetProgression()
        this.onProgressionChange?.()
        this.showToast('已恢复默认解锁进度（第 1 章 + 初始 3 人 + 0 结晶）')
      })
    )
    sUnlock.appendChild(uGrid)
    this.bodyEl.appendChild(sUnlock)

    const s1 = this.createSection('快捷跳关（15 关章节节奏：5 精英 / 10 中首领 / 15 关底）')
    const grid = document.createElement('div')
    grid.className = 'dbg-btn-grid'
    const quickStages = [
      { n: 1, label: '第 1 关' },
      { n: 5, label: '第 5 关(精英潮)' },
      { n: 10, label: '第 10 关(中首领)' },
      { n: 15, label: '第 15 关(关底)' },
      { n: 16, label: '第 16 关(无尽)' },
      { n: 20, label: '第 20 关' }
    ]
    for (const q of quickStages) {
      const b = this.makeBtn(q.label, () => {
        this.game.debugJumpToStage(q.n)
        this.showToast(`已跳转至第 ${q.n} 关`)
      })
      grid.appendChild(b)
    }
    s1.appendChild(grid)

    const customRow = document.createElement('div')
    customRow.className = 'dbg-row'
    const numInput = document.createElement('input')
    numInput.type = 'number'
    numInput.min = '1'
    numInput.max = '99'
    numInput.value = this.customStageVal
    numInput.className = 'dbg-input'
    numInput.placeholder = '输入任意关数'
    numInput.addEventListener('input', () => {
      this.customStageVal = numInput.value
    })
    const goBtn = this.makeBtn('跳转指定关卡', () => {
      const n = Math.max(1, Math.min(99, parseInt(this.customStageVal || '1', 10) || 1))
      this.game.debugJumpToStage(n)
      this.showToast(`已跳转至第 ${n} 关`)
    }, 'is-amber')
    customRow.append(numInput, goBtn)
    s1.appendChild(customRow)

    const shopGrid = document.createElement('div')
    shopGrid.className = 'dbg-btn-grid cols-2'
    shopGrid.append(
      this.makeBtn('降落常规幕间商店', () => {
        this.game.debugForceClearToShop(false)
        this.showToast('已触发过关并降落裂隙秘宝商铺')
      }, 'is-pink'),
      this.makeBtn('开启异界代价商铺', () => {
        this.game.debugForceClearToShop(true)
        this.showToast('已强制降落暗红金异界代价商铺')
      }, 'is-danger')
    )
    s1.appendChild(shopGrid)
    this.bodyEl.appendChild(s1)

    // 10 大异界章节快速切换预览
    const s2 = this.createSection('十大异界章节快速切换预览')
    const scRow = document.createElement('div')
    scRow.className = 'dbg-row'
    const sel = document.createElement('select')
    sel.className = 'dbg-select'
    for (const sc of SCENES) {
      const opt = document.createElement('option')
      opt.value = sc.id
      opt.textContent = `${sc.act} · ${sc.name}`
      if (sc.id === this.game.sceneDef.id) opt.selected = true
      sel.appendChild(opt)
    }
    sel.addEventListener('change', () => {
      this.game.debugPreviewScene(sel.value as SceneId)
      this.showToast(`已切换舞台背景：${sel.options[sel.selectedIndex].text}`)
    })
    scRow.appendChild(sel)
    s2.appendChild(scRow)
    this.bodyEl.appendChild(s2)

    // 全局时间倍率控制
    const s3 = this.createSection(`全局时间倍率控制（当前：${this.state.timeScale === 0 ? '暂停' : `${this.state.timeScale}×`}）`)
    const tGrid = document.createElement('div')
    tGrid.className = 'dbg-btn-grid'
    const speeds = [
      { v: 0, label: '暂停 (0×)' },
      { v: 0.25, label: '0.25× 慢放' },
      { v: 0.5, label: '0.5× 慢放' },
      { v: 1, label: '1× 正常' },
      { v: 2, label: '2× 加速' }
    ]
    for (const sp of speeds) {
      const btn = this.makeBtn(
        sp.label,
        () => {
          this.state.timeScale = sp.v
          if (sp.v !== 1) this.state.markDebugRun()
          this.renderActiveTab()
        },
        this.state.timeScale === sp.v ? 'is-pink' : ''
      )
      tGrid.appendChild(btn)
    }
    const stepBtn = this.makeBtn('单帧步进 (+16ms)', () => {
      this.state.timeScale = 0
      this.state.stepOncePending = true
      this.state.markDebugRun()
      this.renderActiveTab()
    }, 'is-amber')
    tGrid.appendChild(stepBtn)
    s3.appendChild(tGrid)
    this.bodyEl.appendChild(s3)
  }

  // ============ 标签页 2：构筑与属性 ============
  private renderBuildTab(): void {
    const s1 = this.createSection('状态开关与快捷数值操作')
    const checks = document.createElement('div')
    checks.className = 'dbg-check-list'
    checks.append(
      this.makeCheckbox('玩家无敌（免疫接触与弹幕伤害）', this.state.flags.godMode, (v) => {
        this.state.flags.godMode = v
        if (v) this.state.markDebugRun()
      }),
      this.makeCheckbox('大招无限能量（随时满能可放）', this.state.flags.infiniteUlt, (v) => {
        this.state.flags.infiniteUlt = v
        if (v) {
          this.state.markDebugRun()
          this.game.debugFillUlt()
        }
      }),
      this.makeCheckbox('禁用商店刷新涨价（固定 12 金币）', this.state.flags.noShopRefreshScaling, (v) => {
        this.state.flags.noShopRefreshScaling = v
        if (v) this.state.markDebugRun()
      })
    )
    s1.appendChild(checks)

    const bGrid = document.createElement('div')
    bGrid.className = 'dbg-btn-grid cols-2'
    bGrid.append(
      this.makeBtn('回满血量', () => { this.game.debugFullHeal(); this.showToast('生命已回满') }),
      this.makeBtn('血量设为 30%', () => { this.game.debugSetHpRatio(0.3); this.showToast('生命已设为 30%（测残血掉率）') }),
      this.makeBtn('大招冷却归零', () => { this.game.debugFillUlt(); this.showToast('大招冷却已归零，立即可释放') }),
      this.makeBtn('拉满星能共鸣 (FEVER)', () => { this.game.debugFillFever(); this.showToast('星能共鸣已拉满至 100%，触发 8 秒狂热！') }, 'is-pink'),
      this.makeBtn('金币 +500', () => { this.game.debugAddGold(500); this.showToast('金币 +500') }, 'is-amber'),
      this.makeBtn('弹出三选一', () => { this.game.debugOpenDraft(); this.showToast('已呼出升级三选一面板') }),
      this.makeBtn('升 5 级', () => { this.game.debugAddLevels(5); this.showToast('角色已连升 5 级') }),
      this.makeBtn('生成全图磁铁', () => { this.game.debugSpawnPickup('magnet'); this.showToast('已在身旁生成磁铁') }),
      this.makeBtn('生成急救血包', () => { this.game.debugSpawnPickup('heart'); this.showToast('已在身旁生成血包') })
    )
    s1.appendChild(bGrid)
    this.bodyEl.appendChild(s1)

    // 14 件武装矩阵（0~8 级实时增减，含手绘进攻武备与血牛流武装）
    const s2 = this.createSection('14 件遗器武装矩阵（0~8 级，Lv.4 觉醒 / Lv.8 超武）')
    const wTop = document.createElement('div')
    wTop.className = 'dbg-btn-grid cols-2'
    wTop.append(
      this.makeBtn('一键装备 6 件 Lv.8', () => { this.game.debugMaxAllWeapons(); this.renderActiveTab() }, 'is-pink'),
      this.makeBtn('清空全部武装', () => { this.game.debugClearAllWeapons(); this.renderActiveTab() }, 'is-danger')
    )
    s2.appendChild(wTop)

    const wList = document.createElement('div')
    wList.className = 'dbg-weapon-list'
    for (const w of WEAPONS) {
      const lv = this.game.relicLevels[w.id] || 0
      const row = document.createElement('div')
      row.className = 'dbg-weapon-row'
      row.innerHTML = `<span style="color:${w.colorHex}">${w.name}</span>`
      const minus = document.createElement('button')
      minus.type = 'button'
      minus.className = 'dbg-w-btn'
      minus.textContent = '-'
      minus.addEventListener('click', () => {
        this.game.debugSetWeaponLevel(w.id, Math.max(0, lv - 1))
        this.renderActiveTab()
      })
      const lvEl = document.createElement('span')
      lvEl.className = 'dbg-w-lv'
      lvEl.textContent = lv === 0 ? '未装' : `Lv.${lv}`
      const plus = document.createElement('button')
      plus.type = 'button'
      plus.className = 'dbg-w-btn'
      plus.textContent = '+'
      plus.addEventListener('click', () => {
        this.game.debugSetWeaponLevel(w.id, Math.min(LIMITS.MAX_WEAPON_LV, lv + 1))
        this.renderActiveTab()
      })
      row.append(minus, lvEl, plus)
      wList.appendChild(row)
    }
    s2.appendChild(wList)
    this.bodyEl.appendChild(s2)

    // 祝福与商店器材快捷添加
    const s3 = this.createSection('三层祝福池与商店秘宝快捷叠加')
    const boonRow = document.createElement('div')
    boonRow.className = 'dbg-row'
    const boonSel = document.createElement('select')
    boonSel.className = 'dbg-select'
    for (const b of ALL_BOONS) {
      const opt = document.createElement('option')
      opt.value = b.id
      const cnt = this.game.boons[b.id] || 0
      opt.textContent = `${b.name}${cnt > 0 ? ` (${cnt}层)` : ''}`
      if (b.id === this.selectedBoonId) opt.selected = true
      boonSel.appendChild(opt)
    }
    boonSel.addEventListener('change', () => { this.selectedBoonId = boonSel.value })
    boonRow.append(
      boonSel,
      this.makeBtn('+1层', () => { this.game.debugAddBoon(this.selectedBoonId); this.renderActiveTab() }, 'is-amber'),
      this.makeBtn('重置', () => { this.game.debugResetBoons(); this.showToast('已重置全部祝福') })
    )
    s3.appendChild(boonRow)

    const gearRow = document.createElement('div')
    gearRow.className = 'dbg-row'
    const gearSel = document.createElement('select')
    gearSel.className = 'dbg-select'
    for (const g of GEAR_CARDS) {
      const opt = document.createElement('option')
      opt.value = g.id
      opt.textContent = g.name
      if (g.id === this.selectedGearId) opt.selected = true
      gearSel.appendChild(opt)
    }
    gearSel.addEventListener('change', () => { this.selectedGearId = gearSel.value })
    gearRow.append(
      gearSel,
      this.makeBtn('+1件', () => { this.game.debugAddGearCard(this.selectedGearId); this.showToast('已叠加器材属性') }, 'is-amber'),
      this.makeBtn('重置', () => { this.game.debugResetGear(); this.showToast('已重置器材加成') })
    )
    s3.appendChild(gearRow)
    this.bodyEl.appendChild(s3)
  }

  // ============ 标签页 3：刷怪与木桩 ============
  private renderSpawnTab(): void {
    const s1 = this.createSection('刷怪控制与清场工具')
    const checks = document.createElement('div')
    checks.className = 'dbg-check-list'
    checks.append(
      this.makeCheckbox('暂停自动刷怪', this.state.flags.pauseAutoSpawn, (v) => {
        this.state.flags.pauseAutoSpawn = v
        if (v) this.state.markDebugRun()
      }),
      this.makeCheckbox('强制生成狂热精英怪', this.state.flags.forceElite, (v) => {
        this.state.flags.forceElite = v
        if (v) this.state.markDebugRun()
      })
    )
    s1.appendChild(checks)

    const actGrid = document.createElement('div')
    actGrid.className = 'dbg-btn-grid cols-2'
    const hasDummy = this.game.hasDummy()
    actGrid.append(
      this.makeBtn('清空小怪', () => { this.game.debugClearEnemies(); this.showToast('已清空场上敌人') }, 'is-danger'),
      this.makeBtn('清空敌方弹幕', () => { this.game.debugClearEnemyProjectiles(); this.showToast('已清空敌方弹幕') }),
      this.makeBtn(hasDummy ? '移除测试木桩' : '召唤测试木桩 (10万血)', () => {
        const added = this.game.debugToggleDummy()
        this.showToast(added ? '已在主角前方召唤 10 万血测试木桩' : '已移除测试木桩')
      }, hasDummy ? 'is-danger' : 'is-amber'),
      this.makeBtn('首领血量直降 50%', () => {
        const ok = this.game.debugHalveBossHp()
        this.showToast(ok ? '已将首领血量压至 49%（触发二阶段）' : '当前场上无首领')
      }, 'is-pink')
    )
    s1.appendChild(actGrid)
    this.bodyEl.appendChild(s1)

    // 指定怪物生成与首领召唤
    const s2 = this.createSection('在视野边缘定点生成怪物 / 首领')
    const sel = document.createElement('select')
    sel.className = 'dbg-select'
    for (const item of ENEMY_LABELS) {
      const opt = document.createElement('option')
      opt.value = item.id
      opt.textContent = item.label
      if (item.id === this.selectedEnemyType) opt.selected = true
      sel.appendChild(opt)
    }
    sel.addEventListener('change', () => { this.selectedEnemyType = sel.value as EnemyType })
    s2.appendChild(sel)

    const spGrid = document.createElement('div')
    spGrid.className = 'dbg-btn-grid cols-2'
    spGrid.append(
      this.makeBtn('生成 1 只', () => { this.game.debugSpawnEnemyEdge(this.selectedEnemyType, 1); this.showToast('已生成 1 只') }),
      this.makeBtn('生成 5 只', () => { this.game.debugSpawnEnemyEdge(this.selectedEnemyType, 5); this.showToast('已生成 5 只') }, 'is-amber'),
      this.makeBtn('召唤中首领', () => { this.game.debugSpawnBoss('midboss'); this.showToast('已召唤中场首领') }, 'is-pink'),
      this.makeBtn('召唤终幕首领', () => { this.game.debugSpawnBoss('boss'); this.showToast('已召唤关底首领') }, 'is-pink'),
      this.makeBtn('召唤苍白日蚀裁决者', () => { this.game.debugSpawnBoss('pale_eclipse'); this.showToast('已召唤苍白日蚀裁决者') }, 'is-pink'),
      this.makeBtn('召唤星盘虚空炽天使', () => { this.game.debugSpawnBoss('void_seraph'); this.showToast('已召唤星盘虚空炽天使') }, 'is-pink')
    )
    s2.appendChild(spGrid)
    this.bodyEl.appendChild(s2)
  }

  // ============ 标签页 4：热调参与导出 ============
  private renderTuningTab(): void {
    const s1 = this.createSection('战斗倍率实时热调参（无需刷新即时生效）')
    const o = this.state.overrides

    const sliders: Array<{
      key: keyof typeof o
      label: string
      min: number
      max: number
      step: number
    }> = [
      { key: 'enemyHpMul', label: '怪物血量总倍率', min: 0.2, max: 5.0, step: 0.1 },
      { key: 'enemyDmgMul', label: '怪物伤害总倍率', min: 0.2, max: 3.0, step: 0.1 },
      { key: 'spawnIntervalMul', label: '刷怪间隔倍率（越小越密）', min: 0.4, max: 2.0, step: 0.05 },
      { key: 'primaryDmgMul', label: '玩家普攻伤害倍率', min: 0.5, max: 3.0, step: 0.1 },
      { key: 'weaponDmgMul', label: '全武装伤害总倍率', min: 0.3, max: 3.0, step: 0.1 },
      { key: 'playerSpeedMul', label: '玩家移速倍率', min: 0.5, max: 2.0, step: 0.05 }
    ]

    for (const cfg of sliders) {
      const wrap = document.createElement('div')
      wrap.className = 'dbg-slider-item'
      const head = document.createElement('div')
      head.className = 'dbg-slider-head'
      const valEl = document.createElement('strong')
      valEl.textContent = `${o[cfg.key].toFixed(2)}×`
      head.innerHTML = `<span>${cfg.label}</span>`
      head.appendChild(valEl)

      const inp = document.createElement('input')
      inp.type = 'range'
      inp.min = String(cfg.min)
      inp.max = String(cfg.max)
      inp.step = String(cfg.step)
      inp.value = String(o[cfg.key])
      inp.addEventListener('input', () => {
        const v = Number(inp.value)
        o[cfg.key] = v
        valEl.textContent = `${v.toFixed(2)}×`
        this.state.markDebugRun()
      })
      wrap.append(head, inp)
      s1.appendChild(wrap)
    }

    const foot = document.createElement('div')
    foot.className = 'dbg-btn-grid cols-2'
    foot.append(
      this.makeBtn('恢复默认 (全 1.0×)', () => {
        this.state.resetOverrides()
        this.showToast('全部热调参已恢复默认 1.0×')
      }),
      this.makeBtn('复制调参快照 (JSON)', () => {
        void this.copyTuningSnapshot()
      }, 'is-amber')
    )
    s1.appendChild(foot)
    this.bodyEl.appendChild(s1)
  }

  private async copyTuningSnapshot(): Promise<void> {
    const m = this.state.getMetrics()
    const sc = this.game.getCurrentScales()
    const payload = {
      exportedAt: new Date().toISOString(),
      overrides: { ...this.state.overrides },
      activeScales: {
        hpScale: Number(sc.hpScale.toFixed(3)),
        dmgScale: Number(sc.dmgScale.toFixed(3)),
        spdScale: Number(sc.spdScale.toFixed(3))
      },
      runContext: {
        charId: this.game.player.charId,
        charName: CHARS[this.game.player.charId].name,
        mode: this.game.mode,
        stageNum: this.game.stageNum,
        level: this.game.player.level,
        hp: `${Math.ceil(this.game.player.hp)}/${this.game.player.maxHp}`,
        shield: Math.ceil(this.game.player.shield),
        gold: this.game.gold,
        relics: this.game.relics.map((r) => ({ id: r.id, lv: r.lv })),
        boons: { ...this.game.boons }
      },
      telemetry5s: {
        fps: m.fps,
        dps5s: m.dps5s,
        hps5s: m.hps5s,
        sharePrimaryPct: m.sharePrimary,
        shareUltPct: m.shareUlt,
        shareWeaponPct: m.shareWeapon,
        dummyDps3s: m.dummyDps3s,
        dummyMaxCrit: m.dummyMaxCrit
      }
    }
    const text = JSON.stringify(payload, null, 2)
    try {
      await navigator.clipboard.writeText(text)
      this.showToast('已复制调参快照 JSON 到剪贴板！')
    } catch {
      console.log('[StarCorridor Debug Snapshot]\n' + text)
      this.showToast('剪贴板受限，已输出 JSON 到控制台')
    }
  }

  // ============ 标签页 5：判定与渲染线框 ============
  private renderOverlayTab(): void {
    const s1 = this.createSection('PixiJS 顶层线框覆盖（全部关闭时零性能开销）')
    const list = document.createElement('div')
    list.className = 'dbg-check-list'
    const ov = this.state.overlay
    list.append(
      this.makeCheckbox('显示角色与怪物碰撞圆（及立柱/音箱）', ov.showHitboxes, (v) => { ov.showHitboxes = v }),
      this.makeCheckbox('显示攻击 / 挥砍 / 箭矢 / 武装判定框', ov.showAttackBoxes, (v) => { ov.showAttackBoxes = v }),
      this.makeCheckbox('显示当前拾取范围圈', ov.showPickupRange, (v) => { ov.showPickupRange = v }),
      this.makeCheckbox('显示场外刷怪边界线（绿框/黄红刷怪带）', ov.showSpawnBoundary, (v) => { ov.showSpawnBoundary = v }),
      this.makeCheckbox('显示精灵脚底锚点红叉', ov.showAnchors, (v) => { ov.showAnchors = v })
    )
    s1.appendChild(list)

    const btns = document.createElement('div')
    btns.className = 'dbg-btn-grid cols-2'
    btns.append(
      this.makeBtn('全部开启', () => {
        ov.showHitboxes = ov.showAttackBoxes = ov.showPickupRange = ov.showSpawnBoundary = ov.showAnchors = true
        this.renderActiveTab()
      }, 'is-amber'),
      this.makeBtn('全部关闭', () => {
        ov.showHitboxes = ov.showAttackBoxes = ov.showPickupRange = ov.showSpawnBoundary = ov.showAnchors = false
        this.renderActiveTab()
      })
    )
    s1.appendChild(btns)
    this.bodyEl.appendChild(s1)
  }

  // ============ 标签页 6：一键测试预设 ============
  private renderPresetsTab(): void {
    const s1 = this.createSection('一键场景与构筑预设（自动标记调试对局）')
    const presets: Array<{ id: 'A' | 'B' | 'C' | 'D'; title: string; desc: string }> = [
      { id: 'A', title: '预设 A · 第 1 关开局白板', desc: '第 1 关，1 级无武装白板，验证开荒手感与基础伤害' },
      { id: 'B', title: '预设 B · 第 5 关前哨精英潮', desc: '第 5 关精英潮，7 级，3 件 2~3 级武装 + 适量祝福' },
      { id: 'C', title: '预设 C · 第 10 关中场首领', desc: '第 10 关中首领，14 级，5 件 4 级武装 + 2 羁绊小成' },
      { id: 'D', title: '预设 D · 第 15 关 Lv.8 终极超武毕业', desc: '第 15 关关底首领，20 级，含 4 件手绘进攻武备全部 Lv.8 终极超武' }
    ]

    for (const pr of presets) {
      const card = document.createElement('div')
      card.className = 'dbg-preset-card'
      card.innerHTML = `<strong>${pr.title}</strong><span>${pr.desc}</span>`
      const applyBtn = this.makeBtn(`应用${pr.title.slice(0, 4)}`, () => {
        this.game.debugApplyPreset(pr.id)
        this.showToast(`已加载 ${pr.title}`)
      }, pr.id === 'D' ? 'is-pink' : 'is-amber')
      card.appendChild(applyBtn)
      s1.appendChild(card)
    }
    this.bodyEl.appendChild(s1)
  }

  // ============ DOM 工具 ============
  private createSection(title: string): HTMLDivElement {
    const sec = document.createElement('div')
    sec.className = 'dbg-section'
    const h = document.createElement('div')
    h.className = 'dbg-sec-title'
    h.textContent = title
    sec.appendChild(h)
    return sec
  }

  private makeBtn(label: string, onClick: () => void, extraClass = ''): HTMLButtonElement {
    const b = document.createElement('button')
    b.type = 'button'
    b.className = `dbg-btn${extraClass ? ` ${extraClass}` : ''}`
    b.textContent = label
    b.addEventListener('click', onClick)
    return b
  }

  private makeCheckbox(label: string, checked: boolean, onChange: (v: boolean) => void): HTMLLabelElement {
    const lab = document.createElement('label')
    lab.className = 'dbg-check'
    const inp = document.createElement('input')
    inp.type = 'checkbox'
    inp.checked = checked
    inp.addEventListener('change', () => onChange(inp.checked))
    const sp = document.createElement('span')
    sp.textContent = label
    lab.append(inp, sp)
    return lab
  }
}
