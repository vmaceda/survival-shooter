import type { PlayerSaveData, Resources } from '../core/SaveManager.ts';

export type HeroRole = 'Defender' | 'DPS' | 'Support';
export type HeroFaction = 'Crimson Vanguard' | 'Dawnbreakers' | 'Iron Order';
export type UltimateType = 'orbital_strike' | 'cryo_nova' | 'overdrive_barrage';

export interface HeroDefinition {
  id: string;
  name: string;
  role: HeroRole;
  faction: HeroFaction;
  ultimate: UltimateType;
  ultimateName: string;
  ultimateDesc: string;
  baseDps: number;
  baseHp: number;
  unlockCost: Partial<Resources>;
  colorHex: number;
  tagline: string;
}

export const HERO_CATALOG: readonly HeroDefinition[] = [
  {
    id: 'vanguard_rex',
    name: 'Cmdr. Rex',
    role: 'DPS',
    faction: 'Crimson Vanguard',
    ultimate: 'overdrive_barrage',
    ultimateName: 'Overdrive Barrage',
    ultimateDesc: 'Triples squad fire rate for 5 seconds.',
    baseDps: 18,
    baseHp: 110,
    unlockCost: {},
    colorHex: 0xef4444,
    tagline: 'Taped 3 extra scopes onto a minigun. Helmet still slips over one eye.',
  },
  {
    id: 'dawn_aria',
    name: 'Lt. Aria',
    role: 'Support',
    faction: 'Dawnbreakers',
    ultimate: 'cryo_nova',
    ultimateName: 'Cryo Nova',
    ultimateDesc: 'Freezes all zombies for 4s and deals AoE shatter damage.',
    baseDps: 14,
    baseHp: 120,
    unlockCost: {},
    colorHex: 0x38bdf8,
    tagline: 'Converted an espresso machine into a freeze-ray. Permanently unimpressed.',
  },
  {
    id: 'iron_titan',
    name: 'Sgt. Titan',
    role: 'Defender',
    faction: 'Iron Order',
    ultimate: 'orbital_strike',
    ultimateName: 'Orbital Airstrike',
    ultimateDesc: 'Calls down devastating lane missiles across the corridor.',
    baseDps: 13,
    baseHp: 170,
    unlockCost: {},
    colorHex: 0xf59e0b,
    tagline: 'Fridge-sized armor, duct-taped traffic cone, upside-down walkie-talkie.',
  },
  {
    id: 'vanguard_blaze',
    name: 'Pyro Blaze',
    role: 'DPS',
    faction: 'Crimson Vanguard',
    ultimate: 'orbital_strike',
    ultimateName: 'Napalm Barrage',
    ultimateDesc: 'Scorches forward lanes with explosive shells.',
    baseDps: 24,
    baseHp: 105,
    unlockCost: { food: 180, wood: 140 },
    colorHex: 0xf97316,
    tagline: 'Always keeps a marshmallow skewered on his bayonet for mid-battle snacks.',
  },
  {
    id: 'vanguard_mara',
    name: 'Medic Mara',
    role: 'Support',
    faction: 'Crimson Vanguard',
    ultimate: 'overdrive_barrage',
    ultimateName: 'Adrenaline Surge',
    ultimateDesc: 'Boosts fire rate and restores squad morale.',
    baseDps: 15,
    baseHp: 135,
    unlockCost: { food: 220, power: 140 },
    colorHex: 0xfb7185,
    tagline: 'Carries a novelty giant syringe filled with triple-shot espresso.',
  },
  {
    id: 'dawn_kael',
    name: 'Sniper Kael',
    role: 'DPS',
    faction: 'Dawnbreakers',
    ultimate: 'overdrive_barrage',
    ultimateName: 'Railgun Volley',
    ultimateDesc: 'Rapid-fires high-velocity piercing rounds.',
    baseDps: 26,
    baseHp: 100,
    unlockCost: { wood: 200, power: 180 },
    colorHex: 0x0ea5e9,
    tagline: 'His rifle barrel is taller than he is. Wears a highway tarp as a cape.',
  },
  {
    id: 'dawn_lyra',
    name: 'Valkyrie Lyra',
    role: 'Defender',
    faction: 'Dawnbreakers',
    ultimate: 'cryo_nova',
    ultimateName: 'Aegis Frost',
    ultimateDesc: 'Chills hordes and grants brief squad invulnerability.',
    baseDps: 16,
    baseHp: 185,
    unlockCost: { food: 250, techCores: 15 },
    colorHex: 0x22d3ee,
    tagline: 'Built jetpack wings out of highway exit signs.',
  },
  {
    id: 'iron_brick',
    name: 'Heavy Brick',
    role: 'Defender',
    faction: 'Iron Order',
    ultimate: 'orbital_strike',
    ultimateName: 'Siege Mortar',
    ultimateDesc: 'Heavy explosive shells shatter armored brutes.',
    baseDps: 17,
    baseHp: 210,
    unlockCost: { wood: 260, power: 200 },
    colorHex: 0xeab308,
    tagline: 'Literally shaped like a cinderblock with legs and a yellow hard-hat.',
  },
  {
    id: 'iron_nova',
    name: 'Tech Nova',
    role: 'Support',
    faction: 'Iron Order',
    ultimate: 'cryo_nova',
    ultimateName: 'EMP Shockwave',
    ultimateDesc: 'Stuns and damages all zombies in range.',
    baseDps: 19,
    baseHp: 130,
    unlockCost: { power: 240, techCores: 20 },
    colorHex: 0xa855f7,
    tagline: 'Drops a giant Wi-Fi router that zaps zombies whenever it loses signal.',
  },
];

export interface FactionSynergyBonus {
  activeFaction: HeroFaction | null;
  count: number;
  fireRateMult: number;
  aoeRadiusMult: number;
  resourceMult: number;
  label: string;
}

export function getHeroById(id: string): HeroDefinition {
  return HERO_CATALOG.find((h) => h.id === id) ?? HERO_CATALOG[0]!;
}

export function getFactionSynergy(deployedIds: readonly [string, string, string]): FactionSynergyBonus {
  const counts = new Map<HeroFaction, number>();
  for (const id of deployedIds) {
    const hero = getHeroById(id);
    counts.set(hero.faction, (counts.get(hero.faction) ?? 0) + 1);
  }
  let topFaction: HeroFaction | null = null;
  let topCount = 0;
  for (const [faction, count] of counts.entries()) {
    if (count > topCount) {
      topFaction = faction;
      topCount = count;
    }
  }
  if (!topFaction || topCount < 2) {
    return {
      activeFaction: null,
      count: topCount,
      fireRateMult: 1,
      aoeRadiusMult: 1,
      resourceMult: 1,
      label: 'No Faction Synergy (Deploy 2+ same faction)',
    };
  }
  const tier = topCount >= 3 ? 2 : 1;
  if (topFaction === 'Crimson Vanguard') {
    const bonus = tier === 2 ? 0.3 : 0.15;
    return {
      activeFaction: topFaction,
      count: topCount,
      fireRateMult: 1 + bonus,
      aoeRadiusMult: 1,
      resourceMult: 1,
      label: `Crimson Vanguard (${topCount}/3): +${Math.round(bonus * 100)}% Fire Rate`,
    };
  }
  if (topFaction === 'Dawnbreakers') {
    const bonus = tier === 2 ? 0.35 : 0.18;
    return {
      activeFaction: topFaction,
      count: topCount,
      fireRateMult: 1,
      aoeRadiusMult: 1 + bonus,
      resourceMult: 1,
      label: `Dawnbreakers (${topCount}/3): +${Math.round(bonus * 100)}% AoE & Ult Radius`,
    };
  }
  const bonus = tier === 2 ? 0.3 : 0.15;
  return {
    activeFaction: topFaction,
    count: topCount,
    fireRateMult: 1,
    aoeRadiusMult: 1,
    resourceMult: 1 + bonus,
    label: `Iron Order (${topCount}/3): +${Math.round(bonus * 100)}% Resource Yield`,
  };
}

export function getHeroUpgradeCost(currentLevel: number): Partial<Resources> {
  const scale = Math.floor(40 * Math.pow(1.35, currentLevel - 1));
  return { food: scale, power: Math.floor(scale * 0.6) };
}

export function getHeroEffectiveStats(hero: HeroDefinition, level: number): { dps: number; hp: number } {
  const mult = 1 + (level - 1) * 0.18;
  return {
    dps: Math.round(hero.baseDps * mult),
    hp: Math.round(hero.baseHp * mult),
  };
}

export function canAfford(res: Resources, cost: Partial<Resources>): boolean {
  return (
    res.food >= (cost.food ?? 0) &&
    res.wood >= (cost.wood ?? 0) &&
    res.power >= (cost.power ?? 0) &&
    res.techCores >= (cost.techCores ?? 0)
  );
}

export function spendResources(res: Resources, cost: Partial<Resources>): boolean {
  if (!canAfford(res, cost)) return false;
  res.food -= cost.food ?? 0;
  res.wood -= cost.wood ?? 0;
  res.power -= cost.power ?? 0;
  res.techCores -= cost.techCores ?? 0;
  return true;
}

export function maxHeroLevelForHq(hqLevel: number): number {
  return hqLevel * 5;
}

export function upgradeHero(save: PlayerSaveData, heroId: string): boolean {
  if (!save.unlockedHeroes.includes(heroId)) return false;
  const cur = save.heroLevels[heroId] ?? 1;
  if (cur >= maxHeroLevelForHq(save.buildings.hq)) return false;
  const cost = getHeroUpgradeCost(cur);
  if (!spendResources(save.resources, cost)) return false;
  save.heroLevels[heroId] = cur + 1;
  return true;
}
