import type { BuildingLevels, PlayerSaveData, Resources } from '../core/SaveManager.ts';
import { spendResources } from './HeroRoster.ts';

export type BuildingId = keyof BuildingLevels;

export interface BuildingDefinition {
  id: BuildingId;
  name: string;
  description: string;
  effectPerLevel: string;
}

export const BUILDING_CATALOG: readonly BuildingDefinition[] = [
  {
    id: 'hq',
    name: 'Command Center (HQ)',
    description: 'Core shelter hub. Caps max Hero level and unlocks higher buildings.',
    effectPerLevel: '+5 Max Hero Level',
  },
  {
    id: 'farm',
    name: 'Hydroponic Farm',
    description: 'Produces rations to recruit and upgrade squad heroes.',
    effectPerLevel: '+12% Food Yield',
  },
  {
    id: 'sawmill',
    name: 'Salvage Sawmill',
    description: 'Processes timber and scrap for shelter fortifications.',
    effectPerLevel: '+12% Wood Yield',
  },
  {
    id: 'generator',
    name: 'Fusion Generator',
    description: 'Powers advanced weaponry and research labs.',
    effectPerLevel: '+12% Power Yield',
  },
  {
    id: 'barracks',
    name: 'Training Barracks',
    description: 'Trains starting troops and reinforces soldier durability.',
    effectPerLevel: '+1 Starting Soldier, +8% Squad HP',
  },
  {
    id: 'techLab',
    name: 'Research Lab',
    description: 'Unlocks higher tiers in the Economy & Military Tech Tree.',
    effectPerLevel: '+1 Max Tech Tier',
  },
];

export function getBuildingUpgradeCost(id: BuildingId, currentLevel: number): Partial<Resources> {
  const base = id === 'hq' ? 90 : 60;
  const scale = Math.floor(base * Math.pow(1.45, currentLevel - 1));
  return {
    food: Math.floor(scale * 0.7),
    wood: scale,
    power: Math.floor(scale * 0.6),
  };
}

export function canUpgradeBuilding(save: PlayerSaveData, id: BuildingId): boolean {
  const cur = save.buildings[id];
  if (id !== 'hq' && cur >= save.buildings.hq) {
    return false;
  }
  return cur < 20;
}

export function upgradeBuilding(save: PlayerSaveData, id: BuildingId): boolean {
  if (!canUpgradeBuilding(save, id)) return false;
  const cost = getBuildingUpgradeCost(id, save.buildings[id]);
  if (!spendResources(save.resources, cost)) return false;
  save.buildings[id] += 1;
  return true;
}
