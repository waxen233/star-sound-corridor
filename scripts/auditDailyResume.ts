/**
 * 每日模式会话硬化审计：
 * 1) 真实 GameController 的 official/checkpoint/resume/report 接线；
 * 2) 跨标签出错的存储锁、坏档备份、同 runId 去重、每日补给账本幂等；
 * 3) 每日卡池不泄漏血槽专属武备，规则携带的开局赠礼仍会真实进引擎。
 * Node 只模拟 localStorage 与无声音频驱动，不模拟游戏规则本身。
 */
class MemoryStorage {
  private data = new Map<string, string>()
  get length(): number { return this.data.size }
  clear(): void { this.data.clear() }
  getItem(key: string): string | null { return this.data.has(key) ? this.data.get(key)! : null }
  setItem(key: string, value: string): void { this.data.set(key, String(value)) }
  removeItem(key: string): void { this.data.delete(key) }
  key(index: number): string | null { return [...this.data.keys()][index] ?? null }
}

const storage = new MemoryStorage()
Object.defineProperty(globalThis, 'localStorage', { value: storage, configurable: true })

const { GameController } = await import('../src/game/gameController')
const { progression, PROG_KEY, dailyGrantKey, DAILY_CLEAR3_GRANT_AMOUNT } = await import('../src/systems/progression')
const {
  DAILY_KEY, generateDailyChallenge, beginDailyAttempt, getDailyDayState, formatDailyDate, makeDailyRunId
} = await import('../src/systems/dailyChallenge')
const { beginDailySession, settleDailyRun } = await import('../src/systems/dailySessionCoordinator')
const {
  DAILY_CHECKPOINT_KEY, loadDailyCheckpoint, saveDailyCheckpoint, clearDailyCheckpoint
} = await import('../src/systems/dailyResume')
const { debugState } = await import('../src/debug/debugState')
const { isWeaponAvailableForRun, WEAPONS } = await import('../src/data/weapons')
const { simulateDailyPools } = await import('../src/systems/dailyChallenge')
const { formatNormalRunSeed } = await import('../src/systems/seededRng')

let checks = 0
const failures: string[] = []
function check(cond: boolean, message: string): void {
  checks++
  if (!cond) failures.push(message)
}
function section(name: string): void { console.log(`  · ${name}`) }

const CALENDAR_DAY = '2026-12-20'
const RULES = ['red_market', 'blood_trial', 'overdrive', 'frenzy', 'starblade', 'all_in', 'shield_bastion',
  'double_elite', 'horde_pressure', 'minimalist', 'boss_hunt', 'endless_outpost'] as const

// ---------- A. 卡池规则：血槽武备不可随机刷，但规则可开局带入 ----------
section('每日卡池与血槽武备边界')
const BLOOD = ['vital_thorns', 'crimson_core']
for (const w of WEAPONS) {
  if (BLOOD.includes(w.id)) check(!isWeaponAvailableForRun(w, true), `${w.id} 不应因全解锁进入常规随机池`)
  else check(isWeaponAvailableForRun(w, true), `${w.id} 全解锁时应可入池`)
}
for (let i = 0; i < 120; i++) {
  const date = new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10)
  const pools = simulateDailyPools(date)
  check(pools.drafts.every((round) => round.every((id) => !BLOOD.includes(id))), `${date} 每日三选一泄漏血槽武备`)
}

// ---------- B. 真实引擎：official 开局、快照、原位恢复、相同后续 ----------
const reports: Array<Record<string, any>> = []
const opened: string[] = []
function hooks() {
  return {
    onStateChange: () => {}, onHudUpdate: () => {}, onBanner: () => {},
    onOpenDraft: () => { opened.push('draft') }, onOpenShop: () => { opened.push('shop') },
    onOpenMilestone: () => {}, onGameOver: (r: any) => { reports.push(r) },
    onPrewarmScene: () => {}
  }
}
const silent = new Proxy({}, { get: () => () => undefined })
function makeGame(): any {
  const c = new GameController(hooks())
  c.audio = silent
  return c
}
function snapRng(c: any): string {
  return JSON.stringify(['stage', 'draft', 'shop', 'spawn', 'combat'].map((s) => c.dailyStreams[s].snapshot()))
}

section('真实引擎 official 检查点与同轨迹续玩')
storage.clear(); debugState.resetRunTelemetry(); reports.length = 0
const cfg = generateDailyChallenge(CALENDAR_DAY)
check(await beginDailySession(cfg) === 'official', '空档案首战应为 official')
const g1 = makeGame()
g1.startDailyChallenge(cfg, 'official')
check(g1.state === 'draft', '每日首战应直接进入开局选牌')
check(g1.dailyRunId.length > 0 && g1.runSeed === cfg.seed, '开局应固定 runId 与当日种子')
const cp1 = loadDailyCheckpoint()
check(!!cp1 && cp1?.phase === 'draft' && cp1?.runId === g1.dailyRunId, '开局选牌应写入 draft 检查点')
check(!!cp1 && cp1?.payload.draftOptions !== undefined && (cp1?.payload.pendingStartDrafts as unknown[])?.length !== undefined, '检查点应包含选牌与后续开局草稿队列')
const beforeRng = snapRng(g1)
const g1State = JSON.stringify({ opts: g1.draftOptions, rerolls: g1.draftRerolls, gold: g1.gold })
// 模拟刷新后的全新控制器：直接恢复检查点，不重新开局、不重新掷随机数。
const g3 = makeGame()
opened.length = 0
const resumed = g3.resumeDailyCheckpoint()
check(resumed, '当天合法检查点应恢复成功')
check(g3.state === 'draft' && opened.includes('draft'), '恢复后应直接回到三选一并触发 UI 回调')
check(g3.dailyRunId === cp1?.runId && g3.runSeed === cfg.seed, '恢复必须保持同一 runId 与种子')
check(JSON.stringify({ opts: g3.draftOptions, rerolls: g3.draftRerolls, gold: g3.gold }) === g1State, '恢复后候选/重投/金币应逐值一致')
check(snapRng(g3) === beforeRng, '恢复后五条随机流游标应逐值一致')

section('恢复后继续做相同选择，后续三选一仍相同')
let picks = 0
while (g1.state === 'draft' && picks < 8) {
  g1.pickDraftOption(0)
  g3.pickDraftOption(0)
  picks++
  check(g1.state === g3.state, `第 ${picks} 次选牌后状态分叉 ${g1.state}/${g3.state}`)
  check(JSON.stringify(g1.relics) === JSON.stringify(g3.relics), `第 ${picks} 次选牌后武装分叉`)
  check(JSON.stringify(g1.boons) === JSON.stringify(g3.boons), `第 ${picks} 次选牌后祝福分叉`)
  if (g1.state === 'draft') {
    check(JSON.stringify(g1.draftOptions.map((o: any) => o.id)) === JSON.stringify(g3.draftOptions.map((o: any) => o.id)), `第 ${picks} 次续抽候选分叉`)
    check(JSON.stringify(g1.draftRerolls) === JSON.stringify(g3.draftRerolls), '重投次数分叉')
  }
}
check(picks > 0 && g1.state === 'playing' && g3.state === 'playing', '完成开局草稿后应进入真实战斗态')
check(snapRng(g1) === snapRng(g3), '继续选择后五条流仍同步')
const cpRuntime = loadDailyCheckpoint()
check(!!cpRuntime && cpRuntime.phase === 'runtime', '进入战斗应把检查点切到 runtime')
// 位图/池缓存不应把非数据对象写进快照，否则 localStorage 会膨胀或恢复时报错。
check(!('particlePool' in (cpRuntime?.payload || {})) && !('audio' in (cpRuntime?.payload || {})), '运行时快照应排除引擎之外的表现缓存')

section('恢复后的战斗步进可执行')
let stepped = true
try {
  for (let i = 0; i < 30; i++) g3.step(1 / 60)
} catch (error) { stepped = false; failures.push(`恢复后的控制器 step 抛错: ${String(error)}`) }
check(stepped, '恢复后的控制器应能正常步进 30 帧')
check(Number.isFinite(g3.player.hp) && Number.isFinite(g3.player.x), '步进后玩家状态必须为有限数值')
check(g3.getRenderSnapshot(1 / 60) !== null, '恢复后的控制器应可生成渲染快照')
// 走 30 帧后仍可按真实游戏流程死亡，报告带同一种子与 runId。
try { (g3 as any).triggerGameOver(false) } catch (error) { failures.push(`恢复后的结算抛错: ${String(error)}`) }
check(reports.length >= 1, '恢复正常对局应触发结算报告')
const report = reports[reports.length - 1]
check(report?.runSeed === cfg.seed, '结算报告应带本局种子')
check(report?.daily?.seed === cfg.seed && report?.daily?.runId === cp1?.runId, '结算报告应带同一每日 runId')
check(loadDailyCheckpoint() === null, '结算完成后应清除每日检查点')

section('报告结算与首战/复盘/奖励幂等')
// 报告来自真实引擎（战死时第 1 关）；仅把结算样本的到达关数提到 4，专门覆盖过关奖励分支。
check(report?.stageNum === 1, `刚开局战死的真实报告应记第 1 关，实际 ${report?.stageNum}`)
const firstReport: any = { ...report, stageNum: 4 }
const settled = await settleDailyRun(firstReport, Date.now())
check(settled.recorded && settled.record?.official === true, '首个 official 报告应写入首战')
check(settled.rewardGranted && settled.rewardAmount === DAILY_CLEAR3_GRANT_AMOUNT, '首战第 3 关及以上应发一次 60 结晶')
const crystalsAfterFirst = progression.getStarCrystals()
check(crystalsAfterFirst === DAILY_CLEAR3_GRANT_AMOUNT, `首战后结晶应增加 60，实际 ${crystalsAfterFirst}`)
const duplicate = await settleDailyRun(firstReport, Date.now() + 1)
check(!duplicate.recorded && duplicate.reason === 'duplicate', '同一报告重放必须判重')
check(progression.getStarCrystals() === crystalsAfterFirst, '重复报告不可重复发奖')
check(getDailyDayState(CALENDAR_DAY, cfg.seed).history.length === 1, '重复报告不可挤占历史')

const practiceId = makeDailyRunId(CALENDAR_DAY, false, 2000)
const practiceReport: any = {
  ...firstReport, score: (firstReport.score || 0) + 77, stageNum: 4,
  daily: { ...report.daily, attemptKind: 'practice', runId: practiceId }
}
const settledPractice = await settleDailyRun(practiceReport, Date.now() + 2)
check(settledPractice.recorded && settledPractice.record?.official === false, '练习报告应标为非 official')
check(settledPractice.rewardGranted === false && settledPractice.rewardAmount === 0, '当日已发奖后练习不可二次发奖')
const dayAfterPractice = getDailyDayState(CALENDAR_DAY, cfg.seed)
check(dayAfterPractice.firstRecord?.runId === cp1?.runId, `练习高分不得覆盖正式首战 expected=${cp1?.runId} actual=${dayAfterPractice.firstRecord?.runId} outcome=${JSON.stringify(settledPractice.reason)} practice=${practiceId}`)
check(dayAfterPractice.rewardClaimed === true && dayAfterPractice.history.length === 2, `练习应只追加复盘历史 reward=${dayAfterPractice.rewardClaimed} len=${dayAfterPractice.history.length} ids=${dayAfterPractice.history.map((r:any)=>r.runId).join(',')}`)

// 首战未过 3 关：奖励未领；之后复盘过 3 关应可补领且只补一次。
const NEXT_DAY = '2026-12-21'
const cfg2 = generateDailyChallenge(NEXT_DAY)
check(await beginDailySession(cfg2) === 'official', '新一天首战重新 official')
const earlyReport: any = {
  ...report, score: 500, stageNum: 1,
  daily: { ...report.daily, date: NEXT_DAY, seed: cfg2.seed, runId: makeDailyRunId(NEXT_DAY, true, 3000) }
}
const early = await settleDailyRun(earlyReport, Date.now() + 3)
check(early.recorded && early.record?.official && !early.rewardGranted, '新一天首战未到 3 关不发奖')
const beforeReplayReward = progression.getStarCrystals()
const replayReport: any = {
  ...report, score: 1500, stageNum: 3,
  daily: { ...report.daily, date: NEXT_DAY, seed: cfg2.seed, attemptKind: 'practice', runId: makeDailyRunId(NEXT_DAY, false, 4000) }
}
const replay = await settleDailyRun(replayReport, Date.now() + 4)
check(replay.rewardGranted && replay.rewardAmount === 60, '首战未拿奖励时，复盘撑过第 3 关应补发奖励')
check(progression.getStarCrystals() === beforeReplayReward + 60, '补发奖励应只增加 60')
const replayAgain: any = { ...replayReport, daily: { ...replayReport.daily, runId: makeDailyRunId(NEXT_DAY, false, 5000) } }
const again = await settleDailyRun(replayAgain, Date.now() + 5)
check(!again.rewardGranted && progression.getStarCrystals() === beforeReplayReward + 60, '同一天复盘奖励不可重复领取')

// 账本已记过（例如另一标签先写完账本，但 day.rewardClaimed 没来得及落盘）：结算只补标记不重复加钱。
const THIRD_DAY = '2026-12-22'
const cfg3 = generateDailyChallenge(THIRD_DAY)
check(await beginDailySession(cfg3) === 'official', '第三天首战应为 official')
progression.reloadFromStorage()
check(progression.claimDailyClearGrant(THIRD_DAY, 60) === true, '模拟另一标签先写账本发奖')
const thirdCrystal = progression.getStarCrystals()
const ledgerOnly: any = {
  ...report, score: 2222, stageNum: 6,
  daily: { ...report.daily, date: THIRD_DAY, seed: cfg3.seed, runId: makeDailyRunId(THIRD_DAY, true, 6000) }
}
const third = await settleDailyRun(ledgerOnly, Date.now() + 6)
check(third.recorded && third.rewardGranted === false, '账本已发过奖励时结算不可重复记账')
check(progression.getStarCrystals() === thirdCrystal, '账本兜底：余额不应重复加 60')
check(getDailyDayState(THIRD_DAY, cfg3.seed).rewardClaimed === true, '账本已有记录时补写当日已领标记，避免界面反复提示')
check(progression.hasClaimedGrant(dailyGrantKey(CALENDAR_DAY)) && progression.hasClaimedGrant(dailyGrantKey(NEXT_DAY)), '前两日奖励账本应保留')

section('调试隔离与普通模式隔离')
const FOURTH_DAY = '2026-12-23'
const cfg4 = generateDailyChallenge(FOURTH_DAY)
storage.removeItem(DAILY_KEY); storage.removeItem(DAILY_CHECKPOINT_KEY); storage.removeItem(PROG_KEY)
debugState.resetRunTelemetry(); progression.reloadFromStorage()
const g4 = makeGame()
g4.startNewRun('anon', 'normal')
check(loadDailyCheckpoint() === null, '普通模式绝不创建每日检查点')
check(g4.daily === null && formatNormalRunSeed(g4.runSeed).length === 11, '普通模式保持 SC- 普通种子且不挂每日上下文')
const debugKind = await beginDailySession(cfg4, { debugEnabled: true })
check(debugKind === 'practice', '调试入口必须被协调层降为 practice，不抢占 official')
check(getDailyDayState(FOURTH_DAY, cfg4.seed).firstStarted === false, '调试入口不可写 firstStarted')
debugState.enabled = true
const g5 = makeGame()
g5.startDailyChallenge(cfg4, 'practice')
// 与 main.ts 的真实顺序一致：先异步决定练习态→开局→标记本局为调试局。
debugState.markDebugRun()
check(['draft', 'playing'].includes(g5.state) && g5.dailyRuleId === cfg4.rule.id && g5.runSeed === cfg4.seed, `调试练习仍能正常开每日局用于测试 state=${g5.state} rule=${g5.dailyRuleId} seed=${g5.runSeed}`)
check(loadDailyCheckpoint() === null, '调试练习不得落正式每日检查点')
debugState.enabled = false; debugState.resetRunTelemetry()

// official 中途开调试：应立刻作废检查点，报告 voided，协调层拒绝入账。
const FIFTH_DAY = '2026-12-24'
const cfg5 = generateDailyChallenge(FIFTH_DAY)
debugState.resetRunTelemetry()
check(await beginDailySession(cfg5) === 'official', '第五天 begins official')
const g6 = makeGame(); g6.startDailyChallenge(cfg5, 'official')
check(loadDailyCheckpoint() !== null, 'official 开局应存在检查点以便事故恢复')
debugState.enabled = true
debugState.markDebugRun()
check(loadDailyCheckpoint() === null, 'official 中途被调试污染时应立刻清掉检查点')
debugState.enabled = false
reports.length = 0
try { (g6 as any).triggerGameOver(false) } catch (error) { failures.push(`调试报告生成抛错: ${String(error)}`) }
const debugReport: any = reports[reports.length - 1]
check(debugReport?.isDebugRun === true && debugReport?.daily?.voidedByDebug === true, '调试污染报告应标 isDebugRun 与 voidedByDebug')
const historyBefore = getDailyDayState(FIFTH_DAY, cfg5.seed).history.length
const crystalsBefore = progression.getStarCrystals()
const voided = await settleDailyRun(debugReport, Date.now())
check(!voided.recorded && voided.reason === 'voided-debug', '被调试污染报告必须拒绝入账')
check(getDailyDayState(FIFTH_DAY, cfg5.seed).history.length === historyBefore && progression.getStarCrystals() === crystalsBefore, '作废报告不得改历史/余额')
debugState.resetRunTelemetry()

// ---------- C. 检查点坏档、跨日/串种和半写保护 ----------
section('检查点坏档与防串日')
const validCp = loadDailyCheckpoint() // 刚才已清空；直接构造一个合法基准
const seedDay = '2026-12-25'; const cfgSeed = generateDailyChallenge(seedDay)
const baseCp = {
  version: 1 as const, savedAt: 123, date: seedDay, seed: cfgSeed.seed, runId: 'test-run-id',
  attemptKind: 'practice' as const, phase: 'runtime' as const,
  payload: { state: 'playing' }, rng: { stage: 1, draft: 2, shop: 3, spawn: 4, combat: 5 }
}
check(saveDailyCheckpoint(baseCp), '合法检查点应写入成功')
check(loadDailyCheckpoint()?.runId === 'test-run-id', '合法检查点应读取成功')
const rawValid = storage.getItem(DAILY_CHECKPOINT_KEY)!
storage.setItem(DAILY_CHECKPOINT_KEY, '{broken-json')
check(loadDailyCheckpoint() === null, '坏 JSON 检查点必须判无效')
check(storage.getItem(DAILY_CHECKPOINT_KEY + ':corrupt-backup')?.includes('broken-json') === true, '坏检查点原文必须备份')
const effectiveDay = formatDailyDate()
// resume 对非当天/串种一律 false
const gDay = makeGame()
const oldDay = effectiveDay === '2026-12-19' ? '2026-12-18' : '2026-12-19'
const oldCfg = generateDailyChallenge(oldDay)
check(saveDailyCheckpoint({ ...baseCp, date: oldDay, seed: oldCfg.seed }), '旧日检查点可写入供拒绝测试')
check(gDay.resumeDailyCheckpoint() === false && gDay.state === 'title', '不允许恢复非当天检查点')
check(saveDailyCheckpoint({ ...baseCp, date: effectiveDay, seed: 'DAILY-00000000' }), '串种检查点可写入供拒绝测试')
check(gDay.resumeDailyCheckpoint() === false && gDay.state === 'title', '不允许恢复种子与当日配置不符的检查点')
const goodToday = generateDailyChallenge(effectiveDay)
let badRngOk = true
for (const bad of [null, 'NaN', undefined, Infinity, -Infinity, Number.MAX_VALUE * 2]) {
  try {
    saveDailyCheckpoint({ ...baseCp, date: effectiveDay, seed: goodToday.seed, rng: { ...baseCp.rng, shop: bad as any } })
  } catch { badRngOk = false }
}
// 手动写 JSON（NaN 会被 stringify 成 null；Infinity 同理），读出必须拒收
storage.setItem(DAILY_CHECKPOINT_KEY, rawValid.replace('"shop":3', '"shop":null'))
const backupBefore = storage.getItem(DAILY_CHECKPOINT_KEY + ':corrupt-backup')
check(loadDailyCheckpoint() === null, '非有限随机流游标必须拒收')
check(storage.getItem(DAILY_CHECKPOINT_KEY + ':corrupt-backup') === backupBefore, '已有有效坏档备份不可被后续坏档覆盖')
check(storage.getItem(DAILY_CHECKPOINT_KEY + ':corrupt-backup')?.includes('broken-json') === true, '首份坏档原文应被保留用于排查')
check(badRngOk, 'saveDailyCheckpoint 不应向调用方抛错')
storage.setItem(DAILY_CHECKPOINT_KEY, '{"version":1,"date":"2026-12-20","seed":"DAILY-20261220","runId":"x","savedAt":1,"attemptKind":"official","phase":"runtime","payload":[],"rng":{}}')
check(loadDailyCheckpoint() === null, 'payload 非对象必须拒收')
saveDailyCheckpoint({ ...baseCp, date: effectiveDay, seed: goodToday.seed })
check(loadDailyCheckpoint() !== null, '坏档之后合法新档仍可正常保存读取')
clearDailyCheckpoint()
check(loadDailyCheckpoint() === null, 'clearDailyCheckpoint 应清空')

if (failures.length) {
  console.error(`[audit:daily-resume] FAIL ${failures.length}/${checks}`)
  for (const f of failures.slice(0, 100)) console.error('  - ' + f)
  process.exitCode = 1
} else {
  console.log(`[audit:daily-resume] PASS ${checks} 项断言`)
  console.log('覆盖：真实 GameController official 开局→检查点→原位恢复→同轨迹选牌/步进/报告；首战/复盘/奖励账本幂等；调试/普通隔离；跨日串种与坏档拒收。')
}
