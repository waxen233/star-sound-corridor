/**
 * 浏览器存储安全层（零业务依赖，Node 审计可注入 globalThis.localStorage）。
 * - withStorageLock：有 navigator.locks 时用真跨标签互斥；没有时仅退化到当前调用栈顺序执行，
 *   只保证单标签内的 read→merge→write 不被打断，不承诺跨标签互斥。
 * - backupCorruptStorage：遇到坏档先保留原始字符串到独立的 :corrupt-backup 键，不覆盖已有有效备份。
 */
export async function withStorageLock<T>(lockName: string, task: () => Promise<T> | T): Promise<T> {
  const locks = (globalThis.navigator as unknown as { locks?: { request?: (name: string, cb: () => Promise<T> | T) => Promise<T> } } | undefined)?.locks
  if (locks && typeof locks.request === 'function') {
    return await locks.request(lockName, () => Promise.resolve(task()))
  }
  return await Promise.resolve(task())
}

function isValidJson(text: string): boolean {
  try {
    JSON.parse(text)
    return true
  } catch {
    return false
  }
}

/** 仅在当前档损坏时调用：把原始串完整备份，已有有效备份时不覆盖。 */
export function backupCorruptStorage(storageKey: string, raw: string, reason: string): void {
  try {
    const backupKey = `${storageKey}:corrupt-backup`
    const existing = globalThis.localStorage.getItem(backupKey)
    if (existing !== null && isValidJson(existing)) return
    globalThis.localStorage.setItem(backupKey, JSON.stringify({
      sourceKey: storageKey,
      corruptSavedAt: new Date().toISOString(),
      reason,
      raw
    }))
  } catch {
    // 存储不可用或配额已满时不能反过来打断游戏启动。
  }
}

export function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}
