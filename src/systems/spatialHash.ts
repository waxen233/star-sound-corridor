export interface SpatialEntity {
  x: number
  y: number
  r: number
}

/**
 * 空间哈希网格（Spatial Hash Grid）
 * 将子弹、武装、软排斥与怪物的碰撞查询复杂度从 O(N^2) 降至接近 O(N)
 */
export class SpatialHashGrid<T extends SpatialEntity> {
  private readonly cellSize: number
  private readonly invCell: number
  private readonly cells = new Map<number, T[]>()
  private readonly queryResult: T[] = []

  constructor(cellSize = 128) {
    this.cellSize = cellSize
    this.invCell = 1 / cellSize
  }

  private key(cx: number, cy: number): number {
    return ((cx + 1024) << 12) | ((cy + 1024) & 0xfff)
  }

  clear(): void {
    this.cells.forEach((bucket) => {
      bucket.length = 0
    })
  }

  insert(item: T): void {
    const cx = Math.floor(item.x * this.invCell)
    const cy = Math.floor(item.y * this.invCell)
    const k = this.key(cx, cy)
    let bucket = this.cells.get(k)
    if (!bucket) {
      bucket = []
      this.cells.set(k, bucket)
    }
    bucket.push(item)
  }

  rebuild(items: readonly T[]): void {
    this.clear()
    for (let i = 0; i < items.length; i++) {
      this.insert(items[i])
    }
  }

  /**
   * 查询以 (x, y) 为圆心、radius 为半径覆盖到的所有格子内候选实体
   * 注意：返回的数组为复用缓冲区，请勿跨帧持有引用
   */
  query(x: number, y: number, radius: number): readonly T[] {
    const out = this.queryResult
    out.length = 0
    const pad = radius + 40
    const minX = Math.floor((x - pad) * this.invCell)
    const maxX = Math.floor((x + pad) * this.invCell)
    const minY = Math.floor((y - pad) * this.invCell)
    const maxY = Math.floor((y + pad) * this.invCell)

    for (let cy = minY; cy <= maxY; cy++) {
      for (let cx = minX; cx <= maxX; cx++) {
        const bucket = this.cells.get(this.key(cx, cy))
        if (!bucket || bucket.length === 0) continue
        for (let i = 0; i < bucket.length; i++) {
          out.push(bucket[i])
        }
      }
    }
    return out
  }
}
