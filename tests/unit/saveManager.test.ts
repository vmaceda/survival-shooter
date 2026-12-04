import { describe, expect, it } from 'vitest';
import {
  createDefaultSave,
  sanitizeJsonParse,
  SaveManager,
  validateAndNormalizeSave,
} from '../../src/core/SaveManager.ts';

class MemoryStorage {
  private map = new Map<string, string>();
  getItem(key: string): string | null {
    return this.map.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.map.set(key, value);
  }
  removeItem(key: string): void {
    this.map.delete(key);
  }
}

describe('SaveManager security & integrity', () => {
  it('round-trips valid save data with checksum', () => {
    const storage = new MemoryStorage();
    const mgr = new SaveManager(storage);
    const def = createDefaultSave();
    def.resources.food = 500;
    mgr.save(def);

    const loaded = mgr.load();
    expect(loaded.wasCorrupted).toBe(false);
    expect(loaded.data.resources.food).toBe(500);
  });

  it('detects tampered checksum and falls back safely', () => {
    const storage = new MemoryStorage();
    const mgr = new SaveManager(storage);
    const def = createDefaultSave();
    mgr.save(def);

    const raw = storage.getItem('last_z_survival_shooter_save_v1')!;
    const tampered = raw.replace('"food":120', '"food":999999');
    storage.setItem('last_z_survival_shooter_save_v1', tampered);

    const loaded = mgr.load();
    expect(loaded.wasCorrupted).toBe(true);
    expect(loaded.data.resources.food).toBe(120);
  });

  it('clamps negative, NaN, and Infinity values', () => {
    const normalized = validateAndNormalizeSave({
      resources: { food: -500, wood: Number.NaN, power: Number.POSITIVE_INFINITY, techCores: 12.9 },
      buildings: { hq: -2, farm: 999 },
    });
    expect(normalized.resources.food).toBe(0);
    expect(normalized.resources.wood).toBe(120);
    expect(normalized.resources.power).toBe(80);
    expect(normalized.resources.techCores).toBe(12);
    expect(normalized.buildings.hq).toBe(1);
    expect(normalized.buildings.farm).toBe(100);
  });

  it('strips __proto__ and constructor keys during JSON parse', () => {
    const malicious = '{"__proto__":{"polluted":true},"constructor":{"bad":1},"safe":42}';
    const parsed = sanitizeJsonParse(malicious) as Record<string, unknown>;
    expect(({} as Record<string, unknown>)['polluted']).toBeUndefined();
    expect(Object.prototype.hasOwnProperty.call(parsed, '__proto__')).toBe(false);
    expect(Object.prototype.hasOwnProperty.call(parsed, 'constructor')).toBe(false);
    expect(parsed['safe']).toBe(42);
  });
});
