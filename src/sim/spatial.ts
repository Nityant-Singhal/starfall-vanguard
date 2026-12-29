// Built by Nityant Singhal — © 2026 Nityant Singhal. All Rights Reserved.

export interface SpatialItem {
  id: number;
  x: number;
  y: number;
  radius: number;
}

/**
 * Reusable zero-churn spatial hash grid for fast O(1) broad-phase collision
 * and nearest-target lookups across hundreds of enemies.
 */
export class SpatialHash<T extends SpatialItem> {
  private readonly cellSize: number;
  private readonly invCellSize: number;
  private readonly buckets: Map<number, T[]> = new Map();
  private readonly activeKeys: number[] = [];

  constructor(cellSize = 128) {
    this.cellSize = cellSize;
    this.invCellSize = 1 / cellSize;
  }

  private hashKey(cx: number, cy: number): number {
    // Pack signed integer cell coords into a safe 32-bit key (supports +/- 32k cells)
    return ((cx + 32768) << 16) | ((cy + 32768) & 0xffff);
  }

  clear(): void {
    for (let i = 0; i < this.activeKeys.length; i++) {
      const bucket = this.buckets.get(this.activeKeys[i] as number);
      if (bucket) bucket.length = 0;
    }
    this.activeKeys.length = 0;
  }

  insert(item: T): void {
    const cx = Math.floor(item.x * this.invCellSize);
    const cy = Math.floor(item.y * this.invCellSize);
    const key = this.hashKey(cx, cy);
    let bucket = this.buckets.get(key);
    if (!bucket) {
      bucket = [];
      this.buckets.set(key, bucket);
    }
    if (bucket.length === 0) {
      this.activeKeys.push(key);
    }
    bucket.push(item);
  }

  queryRadius(x: number, y: number, radius: number, out: T[] = []): T[] {
    out.length = 0;
    const minX = Math.floor((x - radius) * this.invCellSize);
    const maxX = Math.floor((x + radius) * this.invCellSize);
    const minY = Math.floor((y - radius) * this.invCellSize);
    const maxY = Math.floor((y + radius) * this.invCellSize);

    for (let cy = minY; cy <= maxY; cy++) {
      for (let cx = minX; cx <= maxX; cx++) {
        const bucket = this.buckets.get(this.hashKey(cx, cy));
        if (!bucket || bucket.length === 0) continue;
        for (let i = 0; i < bucket.length; i++) {
          const item = bucket[i] as T;
          const dx = item.x - x;
          const dy = item.y - y;
          const reach = radius + item.radius;
          if (dx * dx + dy * dy <= reach * reach) {
            out.push(item);
          }
        }
      }
    }
    return out;
  }

  queryNearest(
    x: number,
    y: number,
    maxRadius: number,
    predicate?: (item: T) => boolean,
  ): T | null {
    const cellSpan = Math.ceil(maxRadius * this.invCellSize);
    const centerCx = Math.floor(x * this.invCellSize);
    const centerCy = Math.floor(y * this.invCellSize);
    let best: T | null = null;
    let bestDistSq = maxRadius * maxRadius;

    for (let ring = 0; ring <= cellSpan; ring++) {
      for (let dy = -ring; dy <= ring; dy++) {
        for (let dx = -ring; dx <= ring; dx++) {
          if (ring > 0 && Math.abs(dx) !== ring && Math.abs(dy) !== ring) continue;
          const bucket = this.buckets.get(this.hashKey(centerCx + dx, centerCy + dy));
          if (!bucket || bucket.length === 0) continue;
          for (let i = 0; i < bucket.length; i++) {
            const item = bucket[i] as T;
            if (predicate && !predicate(item)) continue;
            const ddx = item.x - x;
            const ddy = item.y - y;
            const dSq = ddx * ddx + ddy * ddy;
            if (dSq < bestDistSq) {
              bestDistSq = dSq;
              best = item;
            }
          }
        }
      }
      if (best && ring * this.cellSize > Math.sqrt(bestDistSq) + this.cellSize) {
        break;
      }
    }
    return best;
  }
}
