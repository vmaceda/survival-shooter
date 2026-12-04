/**
 * Zero-allocation generic object pool for high-frequency entities
 * (projectiles, zombies, particles, floating combat text).
 */
export class ObjectPool<T> {
  private readonly items: T[];
  private readonly activeFlags: Uint8Array;
  private readonly activeIndices: number[] = [];
  private readonly freeIndices: number[] = [];

  constructor(
    public readonly capacity: number,
    factory: (index: number) => T,
    private readonly onReset?: (item: T) => void,
  ) {
    this.items = new Array<T>(capacity);
    this.activeFlags = new Uint8Array(capacity);
    for (let i = capacity - 1; i >= 0; i--) {
      this.items[i] = factory(i);
      this.freeIndices.push(i);
    }
  }

  get activeCount(): number {
    return this.activeIndices.length;
  }

  acquire(): { index: number; item: T } | null {
    const index = this.freeIndices.pop();
    if (index === undefined) return null;
    const item = this.items[index];
    if (item === undefined) return null;
    this.activeFlags[index] = 1;
    this.activeIndices.push(index);
    if (this.onReset) this.onReset(item);
    return { index, item };
  }

  release(index: number): void {
    if (index < 0 || index >= this.capacity || this.activeFlags[index] === 0) {
      return;
    }
    this.activeFlags[index] = 0;
    const pos = this.activeIndices.indexOf(index);
    if (pos !== -1) {
      const last = this.activeIndices.pop()!;
      if (pos < this.activeIndices.length) {
        this.activeIndices[pos] = last;
      }
    }
    this.freeIndices.push(index);
  }

  releaseAll(): void {
    while (this.activeIndices.length > 0) {
      const idx = this.activeIndices.pop()!;
      this.activeFlags[idx] = 0;
      this.freeIndices.push(idx);
    }
  }

  forEachActive(fn: (item: T, index: number) => void): void {
    for (let i = this.activeIndices.length - 1; i >= 0; i--) {
      const idx = this.activeIndices[i];
      if (idx === undefined) continue;
      const item = this.items[idx];
      if (item !== undefined) {
        fn(item, idx);
      }
    }
  }

  get(index: number): T | undefined {
    return this.items[index];
  }
}
