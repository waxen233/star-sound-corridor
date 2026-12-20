/**
 * V4 每日会话协调层（零 DOM，浏览器生产与 Node 审计共用）。
 * 所有“读状态→合并→发奖→写回”都在同一个存储锁内完成，且有 progression 账本兜底幂等。
 */
import { progression, dailyGrantKey, DAILY_CLEAR3_GRANT_AMOUNT } from './progression'
import {
  DAILY_STORAGE_LOCK,
  beginDailyAttempt,
  claimDailyReward,
  generateDailyChallenge,
  getDailyDayState,
  makeDailyRunId,
  recordDailyAttempt,
  type DailyChallengeConfig,
  type DailyDayState,
  type DailyRunRecord
} from './dailyChallenge'
import { findWeapon } from '../data/weapons'
import { withStorageLock } from './storageSafety'

export interface DailyReportDaily {
  date: string
  seed: string
  ruleName: string
  attemptKind: 'official' | 'practice'
  featuredSynergies?: string[]
  runId?: string
  onlineTicketId?: string
  voidedByDebug?: boolean
}
export interface DailySettlementReport {
  charId: string
  charName: string
  score: number
  stageNum: number
  grade: string
  kills: number
  runElapsed: number
  isDebugRun: boolean
  relics: Array<{ id: string; lv: number }>
  emergences?: string[]
  daily?: DailyReportDaily
}
export interface DailySettlementResult {
  recorded: boolean
  reason: 'not-daily' | 'voided-debug' | 'recorded' | 'duplicate'
  record?: DailyRunRecord
  rewardGranted: boolean
  rewardAmount: number
  day?: DailyDayState
  dailyConfig?: DailyChallengeConfig
}
const reportRunIds = new WeakMap<object, string>()

export async function beginDailySession(
  config: DailyChallengeConfig,
  options: { debugEnabled: boolean } = { debugEnabled: false }
): Promise<'official' | 'practice'> {
  if (options.debugEnabled) return 'practice'
  return withStorageLock(DAILY_STORAGE_LOCK, () => beginDailyAttempt(config.date, config.seed))
}

function buildRecord(report: DailySettlementReport, runId: string, official: boolean, at: number): DailyRunRecord {
  const d = report.daily!
  return {
    runId,
    date: d.date,
    seed: d.seed,
    score: report.score,
    stageNum: report.stageNum,
    charId: report.charId as DailyRunRecord['charId'],
    charName: report.charName,
    grade: report.grade,
    kills: report.kills,
    runElapsed: report.runElapsed,
    completed: report.stageNum >= 15,
    official,
    ruleName: d.ruleName,
    relicNames: report.relics.map((r) => ({ id: r.id, name: findWeapon(r.id)?.name || r.id, lv: r.lv })),
    emergences: report.emergences || [],
    at
  }
}

/**
 * 统一结算：正式首战写 firstRecord；练习只刷新 practiceBest；调试/中途变脏只作废不入账。
 * 奖励按开局日归属，账本先落盘再置 dailyStore 标记；重复调用同一报告不重复记账/发奖。
 */
export async function settleDailyRun(
  report: DailySettlementReport,
  now: number = Date.now()
): Promise<DailySettlementResult> {
  const d = report.daily
  if (!d) return { recorded: false, reason: 'not-daily', rewardGranted: false, rewardAmount: 0 }
  if (report.isDebugRun || d.voidedByDebug) {
    return { recorded: false, reason: 'voided-debug', rewardGranted: false, rewardAmount: 0, dailyConfig: generateDailyChallenge(d.date) }
  }
  const cfg = generateDailyChallenge(d.date)
  let runId = d.runId
  if (!runId) {
    runId = reportRunIds.get(report)
    if (!runId) { runId = makeDailyRunId(d.date, d.attemptKind === 'official', now); reportRunIds.set(report, runId) }
  }
  return withStorageLock(DAILY_STORAGE_LOCK, async () => {
    // 锁内重新读两份真存储；progression 保留会话调试字段但正式数据取最新值。
    progression.reloadFromStorage()
    const before = getDailyDayState(d.date, d.seed)
    const already = Boolean(runId && before.history.some((r) => r.runId === runId))
    if (already) {
      return { recorded: false, reason: 'duplicate' as const, rewardGranted: false, rewardAmount: 0, day: before, dailyConfig: cfg }
    }
    // 正式资格由每日档案的 firstStarted 锁定状态决定；理论上进入 official 时已是 true。
    const official = d.attemptKind === 'official' && before.firstStarted
    const record = buildRecord(report, runId, official, now)
    let day = recordDailyAttempt(d.date, cfg.seed, record)
    let rewardGranted = false
    let rewardAmount = 0
    if (record.stageNum >= 3 && !day.rewardClaimed) {
      const key = dailyGrantKey(d.date)
      if (!progression.hasClaimedGrant(key)) {
        // 先写账本并保存余额，成功后才置领奖标记；即便中间崩了，重读账本也能对账。
        rewardGranted = progression.claimDailyClearGrant(d.date, DAILY_CLEAR3_GRANT_AMOUNT)
        rewardAmount = rewardGranted ? DAILY_CLEAR3_GRANT_AMOUNT : 0
      }
      claimDailyReward(d.date, cfg.seed)
      day = getDailyDayState(d.date, cfg.seed)
    }
    return { recorded: true, reason: 'recorded' as const, record, rewardGranted, rewardAmount, day, dailyConfig: cfg }
  })
}

export async function getDailyStateLocked(date: string, seed: string): Promise<DailyDayState> {
  return withStorageLock(DAILY_STORAGE_LOCK, () => {
    progression.reloadFromStorage()
    return getDailyDayState(date, seed)
  })
}
