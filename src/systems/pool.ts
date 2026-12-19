/**
 * 轻量级通用对象池（Object Pool）
 * 复用怪物、弹道、经验球、金币、粒子与飘字对象，杜绝中后期高频 GC 卡顿
 */
export class ObjectPool<T> {
  private readonly freeList: T[] = []
  private readonly factory: () => T
  private readonly maxFree: number

  constructor(factory: () => T, prewarm = 0, maxFree = 512) {
    this.factory = factory
    this.maxFree = maxFree
    for (let i = 0; i < prewarm; i++) {
      this.freeList.push(factory())
    }
  }

  acquire(): T {
    return this.freeList.length > 0 ? this.freeList.pop()! : this.factory()
  }

  release(obj: T): void {
    if (this.freeList.length < this.maxFree) {
      this.freeList.push(obj)
    }
  }

  releaseAll(list: T[]): void {
    for (let i = 0; i < list.length; i++) {
      this.release(list[i])
    }
    list.length = 0
  }
}
