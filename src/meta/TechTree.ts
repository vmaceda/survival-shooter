import type { PlayerSaveData, Resources } from '../core/SaveManager.ts';
import { spendResources } from './HeroRoster.ts';

export type TechBranch = 'Economy' | 'Military';

export interface TechNodeDefinition {
  id: string;
  branch: TechBranch;
  name: string;
  description: string;
  maxLevel: number;
  requiredLabLevel: number;
  baseCost: Partial<Resources>;
}

export const TECH_CATALOG: readonly TechNodeDefinition[] = [
  {
    id: 'econ_scavenger',
    branch: 'Economy',
    name: 'Scavenger Drones',
    description: '+10% all resources earned from stages and crates per level.',
    maxLevel: 5,
    requiredLabLevel: 1,
    baseCost: { wood: 80, techCores: 5 },
  },
  {
    id: 'econ_gate_boost',
    branch: 'Economy',
    name: 'Gate Calibration',
    description: 'Math gates start +1 point closer to buff state per level.',
    maxLevel: 3,
    requiredLabLevel: 2,
    baseCost: { power: 100, techCores: 8 },
  },
  {
    id: 'econ_crate_luck',
    branch: 'Economy',
    name: 'Supply Magnet',
    description: '+15% bonus soldiers or cores from Supply Crates per level.',
    maxLevel: 5,
    requiredLabLevel: 3,
    baseCost: { food: 120, techCores: 10 },
  },
  {
    id: 'mil_rapid_fire',
    branch: 'Military',
    name: 'Rapid Recoil Springs',
    description: '+8% squad fire rate per level.',
    maxLevel: 5,
    requiredLabLevel: 1,
    baseCost: { power: 90, techCores: 5 },
  },
  {
    id: 'mil_crit_optics',
    branch: 'Military',
    name: 'Ballistic Optics',
    description: '+6% critical hit chance (2x damage) per level.',
    maxLevel: 5,
    requiredLabLevel: 2,
    baseCost: { wood: 110, techCores: 8 },
  },
  {
    id: 'mil_kinetic_dash',
    branch: 'Military',
    name: 'Kinetic Thrusters',
    description: '-12% Dash cooldown and +10% Ultimate charge rate per level.',
    maxLevel: 4,
    requiredLabLevel: 2,
    baseCost: { power: 130, techCores: 10 },
  },
  {
    id: 'mil_boss_slayer',
    branch: 'Military',
    name: 'Armor-Piercing Cores',
    description: '+12% damage against Armored Brutes and Bosses per level.',
    maxLevel: 5,
    requiredLabLevel: 3,
    baseCost: { food: 140, power: 140, techCores: 14 },
  },
];

export function getTechUpgradeCost(node: TechNodeDefinition, currentLevel: number): Partial<Resources> {
  const mult = Math.pow(1.4, currentLevel);
  return {
    food: node.baseCost.food ? Math.floor(node.baseCost.food * mult) : undefined,
    wood: node.baseCost.wood ? Math.floor(node.baseCost.wood * mult) : undefined,
    power: node.baseCost.power ? Math.floor(node.baseCost.power * mult) : undefined,
    techCores: node.baseCost.techCores ? Math.floor(node.baseCost.techCores * mult) : undefined,
  };
}

export function upgradeTech(save: PlayerSaveData, techId: string): boolean {
  const node = TECH_CATALOG.find((n) => n.id === techId);
  if (!node) return false;
  if (save.buildings.techLab < node.requiredLabLevel) return false;
  const cur = save.techLevels[techId] ?? 0;
  if (cur >= node.maxLevel) return false;
  const cost = getTechUpgradeCost(node, cur);
  if (!spendResources(save.resources, cost)) return false;
  save.techLevels[techId] = cur + 1;
  return true;
}

export interface ComputedCombatBonuses {
  startingSoldiers: number;
  squadHpMult: number;
  fireRateMult: number;
  critChance: number;
  dashCooldownMult: number;
  ultChargeMult: number;
  bossDamageMult: number;
  resourceMult: number;
  gateCalibrationBonus: number;
  crateBonusMult: number;
}

export function computeMetaBonuses(save: PlayerSaveData): ComputedCombatBonuses {
  const t = save.techLevels;
  const b = save.buildings;
  return {
    startingSoldiers: 1 + (b.barracks - 1),
    squadHpMult: 1 + (b.barracks - 1) * 0.08,
    fireRateMult: 1 + (t['mil_rapid_fire'] ?? 0) * 0.08,
    critChance: Math.min(0.6, (t['mil_crit_optics'] ?? 0) * 0.06),
    dashCooldownMult: Math.max(0.45, 1 - (t['mil_kinetic_dash'] ?? 0) * 0.12),
    ultChargeMult: 1 + (t['mil_kinetic_dash'] ?? 0) * 0.1,
    bossDamageMult: 1 + (t['mil_boss_slayer'] ?? 0) * 0.12,
    resourceMult: 1 + (t['econ_scavenger'] ?? 0) * 0.1,
    gateCalibrationBonus: t['econ_gate_boost'] ?? 0,
    crateBonusMult: 1 + (t['econ_crate_luck'] ?? 0) * 0.15,
  };
}
