import { describe, expect, it } from 'vitest';
import { ObjectPool } from '../../src/core/ObjectPool.ts';
import { SpatialGrid } from '../../src/game/EnemyManager.ts';
import { evaluateGateHit } from '../../src/game/GateSystem.ts';
import { computeSquadCondense, MAX_VISUAL_SOLDIERS } from '../../src/game/SquadManager.ts';

describe('GateSystem math', () => {
  it('increments positive gates and flips negative gates to positive', () => {
    const r1 = evaluateGateHit('-', 2, 1);
    expect(r1).toEqual({ op: '-', value: 1, flippedToPositive: false });

    const r2 = evaluateGateHit('-', 1, 1);
    expect(r2).toEqual({ op: '+', value: 1, flippedToPositive: true });

    const r3 = evaluateGateHit('+', 4, 2);
    expect(r3).toEqual({ op: '+', value: 6, flippedToPositive: false });
  });
});

describe('SquadManager condensing', () => {
  it('keeps small squads 1:1 and condenses large squads under visual cap', () => {
    const small = computeSquadCondense(15);
    expect(small.visualCount).toBe(15);
    expect(small.elites).toBe(0);

    const large = computeSquadCondense(260);
    expect(large.visualCount).toBeLessThanOrEqual(MAX_VISUAL_SOLDIERS);
    expect(large.totalPowerCount).toBe(260);
    expect(large.commanders + large.elites).toBeGreaterThan(0);
  });
});

describe('ObjectPool', () => {
  it('acquires and releases without exceeding capacity or leaking', () => {
    const pool = new ObjectPool(3, (i) => ({ id: i }));
    const a = pool.acquire()!;
    const b = pool.acquire()!;
    const c = pool.acquire()!;
    expect(pool.acquire()).toBeNull();
    expect(pool.activeCount).toBe(3);

    pool.release(b.index);
    expect(pool.activeCount).toBe(2);
    const d = pool.acquire()!;
    expect(d.index).toBe(b.index);
    pool.releaseAll();
    expect(pool.activeCount).toBe(0);
    void a;
    void c;
  });
});

describe('SpatialGrid', () => {
  it('queries nearby indices accurately', () => {
    const grid = new SpatialGrid(2.0);
    grid.insert(0.5, -10.2, 10);
    grid.insert(1.1, -9.8, 11);
    grid.insert(20.0, -40.0, 99);

    const out: number[] = [];
    grid.queryNeighbors(0.8, -10.0, 1.5, out);
    expect(out).toContain(10);
    expect(out).toContain(11);
    expect(out).not.toContain(99);
  });
});
