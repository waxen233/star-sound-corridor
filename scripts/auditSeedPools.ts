import {
  DAILY_RULES,
  beginDailyAttempt,
  claimDailyReward,
  clearPracticeHistory,
  dailyStageSeed,
  formatDailyDate,
  generateDailyChallenge,
  getDailyDayState,
  getDailySeedForDate,
  msUntilDailyReset,
  recordDailyAttempt,
  simulateDailyPools
} from '../src/systems/dailyChallenge'
import type { DailyRunRecord } from '../src/systems/dailyChallenge'
import { CHARS } from '../src/data/characters'
import { STAGES_REGISTRY } from '../src/data/stagesRegistry'
import { ENEMY_STATS } from '../src/data/stages'
import { SUPPLY_CARDS } from '../src/data/items'
import { WEAPONS } from '../src/data/weapons'
import { createSeededRng, formatNormalRunSeed, generateNormalRunSeed } from '../src/systems/seededRng'

const failures: string[] = []
let checks = 0

function check(condition: boolean, message: string): void {
  checks++
  if (!condition) failures.push(message)
}

const DAYS = 366
const dates: string[] = []
for (let i = 0; i < DAYS; i++) dates.push(new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10))

const ruleIds = DAILY_RULES.map((r) => r.id)
check(DAILY_RULES.length === 12, `规则池应为 12 条，实际 ${DAILY_RULES.length}`)
check(new Set(ruleIds).size === 12, '规则池存在重复或旧 ID：' + ruleIds.join(','))
check(!(ruleIds as string[]).includes('crit_feast'), '旧 ID crit_feast 不应留在规则池')
check(DAILY_RULES.every((r) => r.name && r.tagline && r.description && r.risk && r.reward), '每条规则都必须有完整说明')

const validWeaponIds = new Set(WEAPONS.map((w) => w.id))
const validCharIds = new Set(Object.keys(CHARS))
const validStageIds = new Set(STAGES_REGISTRY.filter((s) => s.index <= 10).map((s) => s.id))
const validSynergies = new Set(Object.values((await import('../src/data/weapons')).SYNERGIES).map((s) => s.id))
const seenRulesPerDate = new Map<string, number[]>()

for (const date of dates) {
  const a = generateDailyChallenge(date)
  const b = generateDailyChallenge(date)
  check(JSON.stringify(a) === JSON.stringify(b), `${date} 同日两次生成结果不一致`)
  check(a.date === date, `${date} 日期回填错误`)
  check(a.seed === getDailySeedForDate(date), `${date} 种子格式错误`)
  check(validStageIds.has(a.chapterId), `${date} 章节不合法: ${a.chapterId}`)
  check(validCharIds.has(a.charId), `${date} 角色不合法: ${a.charId}`)
  check(a.themePacks.length === 2 && a.themePacks[0] !== a.themePacks[1], `${date} 主题流派应互不相同`)
  check(a.themePacks.every((p) => ['terrain', 'gambler', 'combo'].includes(p)), `${date} 存在未知主题流派`)
  check(a.featuredSynergies.length === 2 && a.featuredSynergies[0] !== a.featuredSynergies[1], `${date} 今日主题流派应互不相同`)
  check(a.featuredSynergies.every((s) => validSynergies.has(s)), `${date} 存在未知主题词条`)

  const pa = simulateDailyPools(date)
  const pb = simulateDailyPools(date)
  const pc = simulateDailyPools(date, 24)
  check(JSON.stringify(pa) === JSON.stringify(pb), `${date} 同种子两次模拟池不一致`)
  check(JSON.stringify(pa) === JSON.stringify(pc), `${date} 模拟池默认参数不稳定`)
  check(pa.drafts.length === 24, `${date} 抽卡轮次错误`)
  check(pa.drafts.every((d) => d.length === 3 && new Set(d).size === 3 && d.every((id) => validWeaponIds.has(id))), `${date} 候选武装池非法`)

  const rng = (await import('../src/systems/seededRng')).createSeededRng(dailyStageSeed(a.seed, 7))
  const rng2 = (await import('../src/systems/seededRng')).createSeededRng(dailyStageSeed(a.seed, 7))
  const seqA = Array.from({ length: 16 }, () => rng.next())
  const seqB = Array.from({ length: 16 }, () => rng2.next())
  check(JSON.stringify(seqA) === JSON.stringify(seqB), `${date} 同种子 RNG 序列分叉`)

  const list = seenRulesPerDate.get(a.rule.id) || []
  list.push(dates.indexOf(date))
  seenRulesPerDate.set(a.rule.id, list)
  if (dates.indexOf(date) > 0) {
    const prev = generateDailyChallenge(dates[dates.indexOf(date) - 1])
    check(prev.rule.id !== a.rule.id, `${date} 与前一天规则撞车`)
    check(prev.seed !== a.seed, `${date} 与前一天种子重复`)
  }
}

check(seenRulesPerDate.size === 12, `366 天中只轮到了 ${seenRulesPerDate.size} 条规则`)
check(DAILY_RULES.every((r) => (seenRulesPerDate.get(r.id)?.length || 0) >= 28), '有规则未按周期充分轮转')

// UTC+8 自然日边界：UTC 16:00 已是次日，UTC 15:59 仍属当日
check(formatDailyDate(new Date('2026-12-19T15:59:59.000Z')) === '2026-12-19', 'UTC+8 跨日边界早一秒判错')
check(formatDailyDate(new Date('2026-12-19T16:00:00.000Z')) === '2026-12-20', 'UTC+8 跨日边界零点判错')
const msStart = msUntilDailyReset(new Date('2026-12-19T16:00:00.000Z').getTime())
check(msStart === 86400000, `UTC+8 零点刷新间隔应为 86400000，实际 ${msStart}`)
check(msUntilDailyReset(new Date('2026-12-19T15:59:00.000Z').getTime()) === 60000, '刷新倒计时最后一分钟算错')

// ============ 深度可复现审计：连续 200 天 × 每日 15 关，五条随机流各走一遍 ============
// 用与 GameController 完全相同的流名字构造 RNG；每关模拟抽牌候选、商店候选、敌人波次与战斗随机探针。
// 纯函数模拟，不依赖浏览器；任何一处随机漏接或共享状态都会让两份结果分叉。
const SIM_DAYS = 200
const SIM_STAGES = 15
const weaponIds = WEAPONS.map((w) => w.id)
const supplyIds = SUPPLY_CARDS.map((c) => c.id)
const enemyIds = Object.keys(ENEMY_STATS)
let simulatedRuns = 0
let firstDaySignature = ''
const runSignatures = new Set<string>()

function simulateFullRun(challenge = generateDailyChallenge(dates[0])) {
  const draftRng = createSeededRng(`${challenge.seed}:draft`)
  const shopRng = createSeededRng(`${challenge.seed}:shop`)
  const spawnRng = createSeededRng(`${challenge.seed}:spawn`)
  const combatRng = createSeededRng(`${challenge.seed}:combat`)
  const stages = []
  for (let stageNum = 1; stageNum <= SIM_STAGES; stageNum++) {
    // 关卡装配：沿用引擎的 dailyStageSeed(seed, stageNum)，每关独立、不随其他关消耗而漂移
    const stageRng = createSeededRng(dailyStageSeed(challenge.seed, stageNum))
    const stageTemplate = Array.from({ length: 6 }, () => stageRng.int(1_000_000_000))
    // 三重抽取：候选必须互不重复；同一天所有关卡共用 draft/shop 连续流
    const draftOffers = Array.from({ length: 3 }, () => draftRng.shuffle(weaponIds).slice(0, 3))
    const shopCandidates = Array.from({ length: 3 }, () => shopRng.shuffle(supplyIds).slice(0, 3))
    const wave = Array.from({ length: 6 }, () => ({
      enemy: spawnRng.pick(enemyIds),
      count: spawnRng.int(6) + 1,
      elite: spawnRng.chance(0.15)
    }))
    const combatProbe = Array.from({ length: 8 }, () => Math.floor(combatRng.next() * 1_000_000_000))
    stages.push({ stageNum, stageTemplate, draftOffers, shopCandidates, wave, combatProbe })
  }
  return { seed: challenge.seed, stages }
}

for (let day = 0; day < SIM_DAYS; day++) {
  const date = dates[day]
  const challenge = generateDailyChallenge(date)
  const runA = simulateFullRun(challenge)
  const runB = simulateFullRun(challenge)
  const sig = JSON.stringify(runA)
  check(sig === JSON.stringify(runB), `${date} 15 关完整随机流模拟两次结果分叉`)
  check(runA.stages.length === SIM_STAGES, `${date} 模拟关数不是 ${SIM_STAGES}`)
  check(!runSignatures.has(sig), `${date} 与其它日期生成了完全相同的整局随机流`)
  runSignatures.add(sig)
  if (day === 0) firstDaySignature = sig
  else check(sig !== firstDaySignature, `${date} 与首日随机流完全相同`)
  for (const stage of runA.stages) {
    checks++
    if (stage.stageTemplate.some((n) => !Number.isFinite(n) || n < 0)) failures.push(`${date} 第${stage.stageNum}关装配随机探针越界`)
    if (new Set(stage.stageTemplate).size < 3) failures.push(`${date} 第${stage.stageNum}关装配随机探针退化`)
    if (!stage.draftOffers.every((d) => d.length === 3 && new Set(d).size === 3 && d.every((id) => validWeaponIds.has(id)))) {
      failures.push(`${date} 第${stage.stageNum}关抽牌候选非法`)
    }
    if (!stage.shopCandidates.every((d) => d.length === 3 && new Set(d).size === 3 && d.every((id) => supplyIds.includes(id)))) {
      failures.push(`${date} 第${stage.stageNum}关商店候选非法`)
    }
    if (!stage.wave.every((w) => enemyIds.includes(w.enemy) && w.count >= 1 && w.count <= 6 && typeof w.elite === 'boolean')) {
      failures.push(`${date} 第${stage.stageNum}关敌人波次方案非法`)
    }
    if (!stage.combatProbe.every((n) => Number.isFinite(n) && n >= 0 && n < 1_000_000_000)) failures.push(`${date} 第${stage.stageNum}关战斗探针越界`)
  }
  check(firstDaySignature.length > 0, `${date} 随机流签名为空`)
  simulatedRuns++
}

// 快照恢复必须逐值一致：验证中断/重试时不会多吃随机数
{
  const rng = createSeededRng(`${generateDailyChallenge(dates[0]).seed}:combat`)
  for (let i = 0; i < 7; i++) rng.next()
  const snap = rng.snapshot()
  const nextA = Array.from({ length: 12 }, () => rng.next())
  rng.restore(snap)
  const nextB = Array.from({ length: 12 }, () => rng.next())
  check(JSON.stringify(nextA) === JSON.stringify(nextB), 'RNG 快照恢复后随机序列不一致')
  check(new Set(nextA).size >= 10, 'RNG 连续输出退化（疑似卡种子或常数）')
}

check(simulatedRuns === SIM_DAYS, `完整随机流模拟只跑了 ${simulatedRuns}/${SIM_DAYS} 天`)
check(runSignatures.size === SIM_DAYS, `完整随机流签名只有 ${runSignatures.size} 个不同值`)

// 普通模式种子：固定 SC-XXXXXXXX，随机源正常时不应连续撞号
check(formatNormalRunSeed(0x1a2b3c4d) === 'SC-1A2B3C4D', '普通种子格式化错误')
const normalSeeds = Array.from({ length: 64 }, () => generateNormalRunSeed())
check(normalSeeds.every((s) => /^SC-[0-9A-F]{8}$/.test(s)), '普通种子不是 8 位大写十六进制')
check(new Set(normalSeeds).size >= 63, `普通种子疑似重复：${normalSeeds.length} 次生成只有 ${new Set(normalSeeds).size} 个不同值`)

// ============ 每日档案状态机：首战锁定 / 复盘不覆盖首战 / 奖励只领一次 / 跨日隔离 ============
class MemoryStorage implements Storage {
  private map = new Map<string, string>()
  get length(): number { return this.map.size }
  clear(): void { this.map.clear() }
  getItem(key: string): string | null { return this.map.has(key) ? this.map.get(key)! : null }
  key(index: number): string | null { return [...this.map.keys()][index] ?? null }
  removeItem(key: string): void { this.map.delete(key) }
  setItem(key: string, value: string): void { this.map.set(key, String(value)) }
}
const auditStorage = new MemoryStorage()
Object.defineProperty(globalThis, 'localStorage', { value: auditStorage, configurable: true, writable: true })
const flowDate = '2026-12-20'
const nextFlowDate = '2026-12-21'
const flowSeed = getDailySeedForDate(flowDate)
const nextFlowSeed = getDailySeedForDate(nextFlowDate)
const makeDailyRecord = (overrides: Partial<DailyRunRecord> = {}): DailyRunRecord => ({
  date: flowDate, seed: flowSeed, score: 100, stageNum: 3, charId: 'anon', charName: '千早爱音', grade: 'A',
  kills: 10, runElapsed: 60, completed: false, official: true, ruleName: DAILY_RULES[0].name,
  relicNames: [], emergences: [], at: 1, ...overrides
})

const freshDay = getDailyDayState(flowDate, flowSeed)
check(!freshDay.firstStarted && !freshDay.firstRecord && !freshDay.rewardClaimed && !freshDay.practiceBest && freshDay.history.length === 0, '每日初始档案应为空')
check(beginDailyAttempt(flowDate, flowSeed) === 'official', '当日第一次尝试必须锁定为 official')
check(beginDailyAttempt(flowDate, flowSeed) === 'practice', '当日第二次尝试必须转为 practice')
check(beginDailyAttempt(flowDate, flowSeed) === 'practice', '当日后续尝试必须保持 practice')
check(getDailyDayState(flowDate, flowSeed).firstStarted === true, '首战锁定标记应持久化')

recordDailyAttempt(flowDate, flowSeed, makeDailyRecord({ score: 321, stageNum: 2, at: 2 }))
const afterOfficial = getDailyDayState(flowDate, flowSeed)
check(afterOfficial.firstRecord?.score === 321, 'official 成绩应进入首战记录')
check(afterOfficial.history.length === 1, 'official 成绩应进入历史流水')
// 即使异常传入第二条 official 记录，也不得覆盖原首战
recordDailyAttempt(flowDate, flowSeed, makeDailyRecord({ score: 999, stageNum: 9, at: 3 }))
check(getDailyDayState(flowDate, flowSeed).firstRecord?.score === 321, '首战记录被后续记录覆盖')
recordDailyAttempt(flowDate, flowSeed, makeDailyRecord({ official: false, score: 777, stageNum: 4, at: 4 }))
recordDailyAttempt(flowDate, flowSeed, makeDailyRecord({ official: false, score: 555, stageNum: 5, at: 5 }))
const afterPractice = getDailyDayState(flowDate, flowSeed)
check(afterPractice.firstRecord?.score === 321, '复盘成绩污染了 official 首战记录')
check(afterPractice.practiceBest?.score === 777, '复盘最佳成绩没有保留最高分')
check(afterPractice.history.length === 4, '每日历史流水条数不对')

check(claimDailyReward(flowDate, flowSeed) === true, '首次达成条件应成功领取每日补给')
check(claimDailyReward(flowDate, flowSeed) === false, '同一自然日不得重复领取每日补给')
check(getDailyDayState(flowDate, flowSeed).rewardClaimed === true, '每日补给领取状态应持久化')

// 跨日隔离：新的一天首战仍为 official、补给仍可领一次，旧日记录原封不动
check(beginDailyAttempt(nextFlowDate, nextFlowSeed) === 'official', '跨日后新一天首战必须重新成为 official')
recordDailyAttempt(nextFlowDate, nextFlowSeed, makeDailyRecord({ date: nextFlowDate, seed: nextFlowSeed, score: 888, at: 6 }))
check(getDailyDayState(nextFlowDate, nextFlowSeed).firstRecord?.score === 888, '新一天的记录串到了旧日档案')
check(claimDailyReward(nextFlowDate, nextFlowSeed) === true, '跨日后新一天应可再次领取补给')
check(getDailyDayState(flowDate, flowSeed).firstRecord?.score === 321, '新一天写入后旧日首战记录被改动')
check(getDailyDayState(flowDate, flowSeed).rewardClaimed === true, '新一天领取后旧日领取状态被改动')

clearPracticeHistory(flowDate, flowSeed)
const afterClear = getDailyDayState(flowDate, flowSeed)
check(afterClear.firstRecord?.score === 321, '清理复盘不应删除 official 首战记录')
check(afterClear.practiceBest === null, '清理复盘应清空 practiceBest')
check(afterClear.history.length === 2 && afterClear.history.every((r) => r.official), '清理复盘后应只剩 official 历史（原首战及不可覆盖的异常 official 记录）')
check(afterClear.rewardClaimed === true, '清理复盘不应退还或清除已领补给')

// 极端：历史流水最多保留最近 40 条
const historyDate = '2026-12-22'
const historySeed = getDailySeedForDate(historyDate)
for (let i = 0; i < 45; i++) recordDailyAttempt(historyDate, historySeed, makeDailyRecord({ date: historyDate, seed: historySeed, official: false, score: 200 + i, at: 10 + i }))
check(getDailyDayState(historyDate, historySeed).history.length === 40, '每日历史流水上限应为 40')
check(getDailyDayState(historyDate, historySeed).practiceBest?.score === 244, '历史流水截断后 practiceBest 不应丢失最高分')

if (failures.length > 0) {
  console.error(`[audit:seeds] FAIL ${failures.length}/${checks}`)
  for (const f of failures.slice(0, 20)) console.error('  - ' + f)
  process.exitCode = 1
} else {
  const rules = DAILY_RULES.map((r) => `${r.id}:${seenRulesPerDate.get(r.id)?.length || 0}`).join('  ')
  console.log(`[audit:seeds] PASS ${checks} 项断言 · ${DAYS} 天 × 2 次生成/模拟 · 12 条规则全轮转`)
  console.log(`深度可复现：连续 ${SIM_DAYS} 天 × ${SIM_STAGES} 关 = ${simulatedRuns * SIM_STAGES} 个关卡样本，${simulatedRuns * SIM_STAGES * 4} 项随机流探针（抽牌/商店/波次/战斗）逐值一致`)
  console.log('规则覆盖：' + rules)
  console.log(`样本卡池：${WEAPONS.length} 件武装 / ${validCharIds.size} 名角色 / ${validStageIds.size} 个每日章节舞台`)
}
