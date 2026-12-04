export interface Resources {
  food: number;
  wood: number;
  power: number;
  techCores: number;
}

export interface BuildingLevels {
  hq: number;
  farm: number;
  sawmill: number;
  generator: number;
  barracks: number;
  techLab: number;
}

export interface UserSettings {
  masterVolume: number;
  sfxVolume: number;
  musicVolume: number;
  reducedMotion: boolean;
  screenShake: number;
  colorblindMode: boolean;
  graphicsQuality: 'low' | 'medium' | 'high';
}

export interface PlayerSaveData {
  resources: Resources;
  buildings: BuildingLevels;
  unlockedHeroes: string[];
  heroLevels: Record<string, number>;
  deployedHeroIds: [string, string, string];
  techLevels: Record<string, number>;
  highestCampaignStage: number;
  bestEndlessWave: number;
  settings: UserSettings;
}

export interface SaveEnvelope {
  version: number;
  checksum: string;
  data: PlayerSaveData;
}

const SAVE_VERSION = 1;
const STORAGE_KEY = 'last_z_survival_shooter_save_v1';
const MAX_RESOURCE = 999_999_999;
const MAX_LEVEL = 100;
const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

export function createDefaultSave(): PlayerSaveData {
  return {
    resources: { food: 120, wood: 120, power: 80, techCores: 15 },
    buildings: { hq: 1, farm: 1, sawmill: 1, generator: 1, barracks: 1, techLab: 1 },
    unlockedHeroes: ['vanguard_rex', 'dawn_aria', 'iron_titan'],
    heroLevels: { vanguard_rex: 1, dawn_aria: 1, iron_titan: 1 },
    deployedHeroIds: ['vanguard_rex', 'dawn_aria', 'iron_titan'],
    techLevels: {},
    highestCampaignStage: 1,
    bestEndlessWave: 0,
    settings: {
      masterVolume: 0.7,
      sfxVolume: 0.8,
      musicVolume: 0.35,
      reducedMotion: false,
      screenShake: 1,
      colorblindMode: false,
      graphicsQuality: 'high',
    },
  };
}

function clampInt(val: unknown, min: number, max: number, fallback: number): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return fallback;
  return Math.max(min, Math.min(max, Math.floor(val)));
}

function clampFloat(val: unknown, min: number, max: number, fallback: number): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return fallback;
  return Math.max(min, Math.min(max, val));
}

function computeChecksum(payload: string): string {
  // Deterministic 64-bit-style dual FNV-1a integrity tag
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < payload.length; i++) {
    const c = payload.charCodeAt(i);
    h1 ^= c;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= c + i;
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return `${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}`;
}

export function sanitizeJsonParse(raw: string): unknown {
  return JSON.parse(raw, (key, value: unknown) => {
    if (FORBIDDEN_KEYS.has(key)) {
      return undefined;
    }
    return value;
  });
}

export function validateAndNormalizeSave(raw: unknown): PlayerSaveData {
  const def = createDefaultSave();
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    return def;
  }
  const obj = raw as Record<string, unknown>;
  const res = (typeof obj['resources'] === 'object' && obj['resources'] !== null
    ? obj['resources']
    : {}) as Record<string, unknown>;
  const bld = (typeof obj['buildings'] === 'object' && obj['buildings'] !== null
    ? obj['buildings']
    : {}) as Record<string, unknown>;
  const set = (typeof obj['settings'] === 'object' && obj['settings'] !== null
    ? obj['settings']
    : {}) as Record<string, unknown>;

  const unlockedHeroes = Array.isArray(obj['unlockedHeroes'])
    ? obj['unlockedHeroes'].filter((x): x is string => typeof x === 'string' && x.length > 0 && x.length <= 40)
    : def.unlockedHeroes;
  if (unlockedHeroes.length === 0) unlockedHeroes.push(...def.unlockedHeroes);

  const heroLevels: Record<string, number> = {};
  if (typeof obj['heroLevels'] === 'object' && obj['heroLevels'] !== null) {
    for (const [k, v] of Object.entries(obj['heroLevels'] as Record<string, unknown>)) {
      if (!FORBIDDEN_KEYS.has(k) && k.length <= 40) {
        heroLevels[k] = clampInt(v, 1, MAX_LEVEL, 1);
      }
    }
  }
  for (const h of unlockedHeroes) {
    if (heroLevels[h] === undefined) heroLevels[h] = 1;
  }

  const techLevels: Record<string, number> = {};
  if (typeof obj['techLevels'] === 'object' && obj['techLevels'] !== null) {
    for (const [k, v] of Object.entries(obj['techLevels'] as Record<string, unknown>)) {
      if (!FORBIDDEN_KEYS.has(k) && k.length <= 40) {
        techLevels[k] = clampInt(v, 0, MAX_LEVEL, 0);
      }
    }
  }

  const rawDeployed = Array.isArray(obj['deployedHeroIds']) ? obj['deployedHeroIds'] : def.deployedHeroIds;
  const deployed: [string, string, string] = [
    typeof rawDeployed[0] === 'string' && unlockedHeroes.includes(rawDeployed[0])
      ? rawDeployed[0]
      : unlockedHeroes[0]!,
    typeof rawDeployed[1] === 'string' && unlockedHeroes.includes(rawDeployed[1])
      ? rawDeployed[1]
      : unlockedHeroes[1] ?? unlockedHeroes[0]!,
    typeof rawDeployed[2] === 'string' && unlockedHeroes.includes(rawDeployed[2])
      ? rawDeployed[2]
      : unlockedHeroes[2] ?? unlockedHeroes[0]!,
  ];

  return {
    resources: {
      food: clampInt(res['food'], 0, MAX_RESOURCE, def.resources.food),
      wood: clampInt(res['wood'], 0, MAX_RESOURCE, def.resources.wood),
      power: clampInt(res['power'], 0, MAX_RESOURCE, def.resources.power),
      techCores: clampInt(res['techCores'], 0, MAX_RESOURCE, def.resources.techCores),
    },
    buildings: {
      hq: clampInt(bld['hq'], 1, MAX_LEVEL, 1),
      farm: clampInt(bld['farm'], 1, MAX_LEVEL, 1),
      sawmill: clampInt(bld['sawmill'], 1, MAX_LEVEL, 1),
      generator: clampInt(bld['generator'], 1, MAX_LEVEL, 1),
      barracks: clampInt(bld['barracks'], 1, MAX_LEVEL, 1),
      techLab: clampInt(bld['techLab'], 1, MAX_LEVEL, 1),
    },
    unlockedHeroes,
    heroLevels,
    deployedHeroIds: deployed,
    techLevels,
    highestCampaignStage: clampInt(obj['highestCampaignStage'], 1, 50, 1),
    bestEndlessWave: clampInt(obj['bestEndlessWave'], 0, 9999, 0),
    settings: {
      masterVolume: clampFloat(set['masterVolume'], 0, 1, def.settings.masterVolume),
      sfxVolume: clampFloat(set['sfxVolume'], 0, 1, def.settings.sfxVolume),
      musicVolume: clampFloat(set['musicVolume'], 0, 1, def.settings.musicVolume),
      reducedMotion: typeof set['reducedMotion'] === 'boolean' ? set['reducedMotion'] : false,
      screenShake: clampFloat(set['screenShake'], 0, 1, 1),
      colorblindMode: typeof set['colorblindMode'] === 'boolean' ? set['colorblindMode'] : false,
      graphicsQuality:
        set['graphicsQuality'] === 'low' ||
        set['graphicsQuality'] === 'medium' ||
        set['graphicsQuality'] === 'high'
          ? set['graphicsQuality']
          : 'high',
    },
  };
}

export class SaveManager {
  constructor(private readonly storage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> = localStorage) {}

  load(): { data: PlayerSaveData; wasCorrupted: boolean } {
    try {
      const raw = this.storage.getItem(STORAGE_KEY);
      if (!raw) return { data: createDefaultSave(), wasCorrupted: false };
      const parsed = sanitizeJsonParse(raw);
      if (typeof parsed !== 'object' || parsed === null) {
        return { data: createDefaultSave(), wasCorrupted: true };
      }
      const env = parsed as Partial<SaveEnvelope>;
      if (env.version !== SAVE_VERSION || typeof env.checksum !== 'string' || !env.data) {
        return { data: createDefaultSave(), wasCorrupted: true };
      }
      const canonical = JSON.stringify(env.data);
      if (computeChecksum(canonical) !== env.checksum) {
        return { data: createDefaultSave(), wasCorrupted: true };
      }
      return { data: validateAndNormalizeSave(env.data), wasCorrupted: false };
    } catch {
      return { data: createDefaultSave(), wasCorrupted: true };
    }
  }

  save(data: PlayerSaveData): void {
    const normalized = validateAndNormalizeSave(data);
    const canonical = JSON.stringify(normalized);
    const envelope: SaveEnvelope = {
      version: SAVE_VERSION,
      checksum: computeChecksum(canonical),
      data: normalized,
    };
    this.storage.setItem(STORAGE_KEY, JSON.stringify(envelope));
  }

  reset(): PlayerSaveData {
    this.storage.removeItem(STORAGE_KEY);
    const def = createDefaultSave();
    this.save(def);
    return def;
  }
}
