/**
 * 战报评级：以真实抵达关卡为唯一阶梯，积分只用于排行，不得保送评级。
 * A：止步 1–4 关；S：抵达 5–9 关；SS：抵达 10–14 关；SSS：抵达 15 关或通关。
 * 旧版用单局积分兜底（例如 8500 分即 S），会奖励“刷分但早退”，已移除。
 */
export type GradeStamp = 'A' | 'S' | 'SS' | 'SSS'

export const GRADE_RULE_COPY = '评级按抵达关卡：A 1–4 关 · S 5–9 关 · SS 10–14 关 · SSS 抵达 15 关或通关'

export function computeGradeForRun(stageNum: number, victory: boolean): GradeStamp {
  if (victory) return 'SSS'
  const stage = Number.isFinite(stageNum) ? Math.max(1, Math.floor(stageNum)) : 1
  if (stage >= 15) return 'SSS'
  if (stage >= 10) return 'SS'
  if (stage >= 5) return 'S'
  return 'A'
}

/** 读旧档时按新阶梯重算，收回被“积分保送”抬高的历史印章；不改写已发货币。 */
export function normalizeStoredGrade(stageNum: number): GradeStamp {
  return computeGradeForRun(stageNum, false)
}
