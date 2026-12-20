/**
 * 评级系统回归：关卡阶梯是唯一标准，积分再高也不能让早退拿 S；
 * 同时检查真实 GameController、旧本地战绩、每日档案与局外档案的兼容重算。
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

let checks = 0
const failures: string[] = []
function check(cond: boolean, message: string): void {
  checks++
  if (!cond) failures.push(message)
}

const { computeGradeForRun, normalizeStoredGrade } = await import('../src/systems/gradeSystem')
const { GameController } = await import('../src/game/gameController')
const { STORAGE_KEYS } = await import('../src/data/config')
const { loadLocalScores } = await import('../src/systems/localScores')
const { DAILY_KEY, getDailyDayState } = await import('../src/systems/dailyChallenge')
const { progression, PROG_KEY } = await import('../src/systems/progression')

const expectedFor = (stage: number): 'A' | 'S' | 'SS' | 'SSS' =>
  stage >= 15 ? 'SSS' : stage >= 10 ? 'SS' : stage >= 5 ? 'S' : 'A'

// ---------- A. 纯函数阶梯 ----------
for (let stage = 1; stage <= 30; stage++) {
  const expected = expectedFor(stage)
  check(computeGradeForRun(stage, false) === expected, `阵亡第${stage}关应为${expected}，实际${computeGradeForRun(stage, false)}`)
  check(normalizeStoredGrade(stage) === expected, `旧档第${stage}关应归一为${expected}，实际${normalizeStoredGrade(stage)}`)
  if (stage < 15) check(computeGradeForRun(stage, true) === 'SSS', `胜利应直接SSS（stage=${stage}）`)
}
for (const weird of [0, -8, NaN, Infinity]) {
  const got = computeGradeForRun(weird as number, false)
  check(got === 'A' || got === 'SSS', `异常关卡输入 ${String(weird)} 应落到合法评级，实际${got}`)
}

// ---------- B. 真实 GameController：旧版靠分数保送的场景全部锁死 ----------
const hooks = {
  onStateChange: () => {}, onHudUpdate: () => {}, onBanner: () => {},
  onOpenDraft: () => {}, onOpenShop: () => {}, onOpenMilestone: () => {},
  onGameOver: () => {}, onPrewarmScene: () => {}
}
const c: any = new GameController(hooks)
c.audio = new Proxy({}, { get: () => () => undefined })
const oldScoreGates = [0, 8499, 8500, 13200, 17999, 18000, 34999, 35000, 999999]
for (const score of oldScoreGates) {
  c.stageNum = 1
  c.score = score
  check(c.computeGrade(false) === 'A', `真实引擎第1关止步、${score}分仍应为A，实际${c.computeGrade(false)}`)
  c.stageNum = 4
  check(c.computeGrade(false) === 'A', `第4关止步、${score}分应为A`)
  c.stageNum = 5
  check(c.computeGrade(false) === 'S', `第5关、${score}分应为S`)
  c.stageNum = 9
  check(c.computeGrade(false) === 'S', `第9关、${score}分应为S`)
  c.stageNum = 10
  check(c.computeGrade(false) === 'SS', `第10关、${score}分应为SS`)
  c.stageNum = 14
  check(c.computeGrade(false) === 'SS', `第14关、${score}分应为SS`)
  c.stageNum = 15
  check(c.computeGrade(false) === 'SSS', `抵达第15关、${score}分应为SSS`)
}
c.stageNum = 1
c.score = 13200
check(c.computeGrade(true) === 'SSS', '胜利即使处于测试阶段编号也应SSS')

// ---------- C. 旧本地战绩读档自动降级 ----------
const oldLocal = {
  id: 'legacy-1', at: 1, char: 'mutsumi', charName: '若叶睦', chapterName: '枯骨沙海与日蚀',
  stage: 1, mode: 'normal', score: 13200, grade: 'SSS', kills: 181, maxCombo: 35, durationSec: 56, uploaded: false
}
storage.setItem(STORAGE_KEYS.LOCAL_SCORES, JSON.stringify([
  oldLocal,
  { ...oldLocal, id: 'legacy-7', stage: 7, grade: 'SSS' },
  { ...oldLocal, id: 'legacy-12', stage: 12, grade: 'SSS' },
  { ...oldLocal, id: 'legacy-15', stage: 15, grade: 'SSS' }
]))
const normalizedLocal = loadLocalScores()
check(normalizedLocal.find((r) => r.id === 'legacy-1')?.grade === 'A', '旧本地战绩：第1关旧SSS应降为A')
check(normalizedLocal.find((r) => r.id === 'legacy-7')?.grade === 'S', '旧本地战绩：第7关旧SSS应降为S')
check(normalizedLocal.find((r) => r.id === 'legacy-12')?.grade === 'SS', '旧本地战绩：第12关旧SSS应降为SS')
check(normalizedLocal.find((r) => r.id === 'legacy-15')?.grade === 'SSS', '旧本地战绩：第15关SSS应保留')

// ---------- D. 每日档案：首战/练习/历史全部重算，旧第1关S不再复现 ----------
const baseRun = {
  date: '2026-12-20', seed: 'DAILY-20261220', score: 13200, stageNum: 1, charId: 'mutsumi', charName: '若叶睦',
  grade: 'S', kills: 181, runElapsed: 56, completed: false, official: true, ruleName: '无尽前哨',
  relicNames: [], emergences: [], at: 1
}
storage.setItem(DAILY_KEY, JSON.stringify({
  version: 1,
  days: {
    '2026-12-20': {
      seed: 'DAILY-20261220', firstStarted: true, rewardClaimed: false,
      firstRecord: { ...baseRun, runId: 'bad-first' },
      practiceBest: { ...baseRun, official: false, runId: 'bad-best', stageNum: 8, grade: 'SSS', score: 50000 },
      history: [
        { ...baseRun, runId: 'h1', grade: 'S' },
        { ...baseRun, runId: 'h2', stageNum: 10, grade: 'SSS' },
        { ...baseRun, runId: 'h3', stageNum: 15, grade: 'SSS', completed: true }
      ]
    }
  }
}))
const day = getDailyDayState('2026-12-20', 'DAILY-20261220')
check(day.firstRecord?.grade === 'A', `旧每日首战第1关S应重算为A，实际${day.firstRecord?.grade}`)
check(day.practiceBest?.grade === 'S', `旧每日练习最佳第8关SSS应重算为S，实际${day.practiceBest?.grade}`)
check(day.history.find((r) => r.runId === 'h1')?.grade === 'A', '每日历史第1关旧S应重算为A')
check(day.history.find((r) => r.runId === 'h2')?.grade === 'SS', '每日历史第10关旧SSS应重算为SS')
check(day.history.find((r) => r.runId === 'h3')?.grade === 'SSS', '每日历史第15关SSS应保留')

// ---------- E. 局外章节档案：旧虚高印章读档重算，货币/解锁不回收 ----------
storage.setItem(PROG_KEY, JSON.stringify({
  unlockedChapters: ['stage_01_starlight_corridor'],
  unlockedHeroes: ['anon', 'mutsumi', 'sakiko'],
  chapterRecords: {
    low: { bestStage: 1, cleared: false, bestGrade: 'S' },
    mid: { bestStage: 10, cleared: false, bestGrade: 'SSS' },
    done: { bestStage: 15, cleared: true, bestGrade: 'SSS' }
  },
  endlessUnlocked: true, starCrystals: 321, unlockedTalents: {}, unlockedWeapons: [], claimedGrants: {}
}))
progression.reloadFromStorage()
check(progression.getChapterRecord('low').bestGrade === 'A', `旧局外档案第1关S应重算为A，实际${progression.getChapterRecord('low').bestGrade}`)
check(progression.getChapterRecord('mid').bestGrade === 'SS', `旧局外档案第10关SSS应重算为SS，实际${progression.getChapterRecord('mid').bestGrade}`)
check(progression.getChapterRecord('done').bestGrade === 'SSS', '已通关档案SSS应保留')
check(progression.getStarCrystals() === 321, '评级迁移不得回收已发星辉结晶')
check(progression.isEndlessUnlocked(), '评级迁移不得影响已解锁的无尽模式')
progression.recordStageReached('guarded' as any, 1, 'SSS')
check(progression.getChapterRecord('guarded').bestGrade === 'A', '写入端防线：第1关即使误传SSS也只能记录A')

if (failures.length > 0) {
  console.error(`GRADE AUDIT FAILED · ${failures.length} 项失败 / ${checks} 项检查`)
  for (const line of failures.slice(0, 80)) console.error(' - ' + line)
  process.exitCode = 1
} else {
  console.log(`GRADE AUDIT PASS · ${checks} 项断言 · 真实引擎/旧档/每日/局外评级统一`)
}
