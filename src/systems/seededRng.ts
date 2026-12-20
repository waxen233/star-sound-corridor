/** 可复现随机数：FNV-1a 字符串散列 + mulberry32。每日挑战所有核心随机均走这里。 */
export interface SeededRng {
  next(): number
  int(maxExclusive: number): number
  range(min: number, max: number): number
  chance(probability: number): boolean
  pick<T>(items: readonly T[]): T
  shuffle<T>(items: readonly T[]): T[]
  fork(label: string): SeededRng
  snapshot(): number
  restore(state: number): void
}

export function hashSeed(input: string | number): number {
  const text = String(input)
  let h = 2166136261 >>> 0
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i)
    h = Math.imul(h, 16777619) >>> 0
  }
  h ^= h >>> 16
  h = Math.imul(h, 0x7feb352d) >>> 0
  h ^= h >>> 15
  h = Math.imul(h, 0x846ca68b) >>> 0
  return (h ^ (h >>> 16)) >>> 0
}

/** 普通对局的本局种子：固定 8 位十六进制，方便玩家在暂停面板或战报里抄下来排查。 */
export function formatNormalRunSeed(value: number): string {
  return `SC-${(value >>> 0).toString(16).toUpperCase().padStart(8, '0')}`
}

export function generateNormalRunSeed(): string {
  try {
    const cryptoApi = globalThis.crypto
    if (cryptoApi && typeof cryptoApi.getRandomValues === 'function') {
      const buf = new Uint32Array(1)
      cryptoApi.getRandomValues(buf)
      return formatNormalRunSeed(buf[0])
    }
  } catch {
    // 某些老浏览器 / 非安全上下文不提供 crypto，退回 Math.random 即可
  }
  return formatNormalRunSeed(Math.floor(Math.random() * 0x100000000))
}

export function createSeededRng(seed: string | number): SeededRng {
  let state = typeof seed === 'number' && Number.isFinite(seed) ? seed >>> 0 : hashSeed(seed)
  const factory = (getState: () => number, setState: (v: number) => void, key: string): SeededRng => {
    const next = (): number => {
      let t = (getState() + 0x6d2b79f5) >>> 0
      setState(t)
      t = Math.imul(t ^ (t >>> 15), t | 1) >>> 0
      t ^= (t + Math.imul(t ^ (t >>> 7), t | 61)) >>> 0
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296
    }
    const int = (maxExclusive: number): number => {
      if (maxExclusive <= 1) return 0
      return Math.floor(next() * maxExclusive)
    }
    const pick = <T>(items: readonly T[]): T => items[int(items.length)]
    return {
      next,
      int,
      range: (min, max) => min + next() * (max - min),
      chance: (p) => next() < p,
      pick,
      shuffle: <T>(items: readonly T[]): T[] => {
        const out = [...items]
        for (let i = out.length - 1; i > 0; i--) {
          const j = int(i + 1)
          const tmp = out[i]
          out[i] = out[j]
          out[j] = tmp
        }
        return out
      },
      fork: (label) => factory(getState, setState, `${key}/${label}`),
      snapshot: () => getState(),
      restore: (v) => setState(v >>> 0)
    }
  }
  return factory(() => state, (v) => { state = v }, String(seed))
}

/**
 * 普通局的非确定性随机适配器：把 Math.random 包装成同一套显式接口。
 * 它每次调用都动态读取 Math.random，所以普通玩法手感不变，也仍可由测试替换；
 * snapshot/restore 只对每日种子流有意义，普通流不支持检查点并直接抛错。
 * 每日的 draft / shop / stage 绝不使用此适配器。
 */
export function createNativeRng(): SeededRng {
  const next = (): number => Math.random()
  const int = (maxExclusive: number): number => {
    if (maxExclusive <= 1) return 0
    return Math.floor(next() * maxExclusive)
  }
  const unavailable = (): never => {
    throw new Error('NATIVE_RNG_HAS_NO_SNAPSHOT')
  }
  return {
    next,
    int,
    range: (min, max) => min + next() * (max - min),
    chance: (p) => next() < p,
    pick: <T>(items: readonly T[]): T => items[int(items.length)],
    shuffle: <T>(items: readonly T[]): T[] => {
      const out = [...items]
      for (let i = out.length - 1; i > 0; i--) {
        const j = int(i + 1)
        const tmp = out[i]
        out[i] = out[j]
        out[j] = tmp
      }
      return out
    },
    fork: () => createNativeRng(),
    snapshot: unavailable,
    restore: unavailable
  }
}
