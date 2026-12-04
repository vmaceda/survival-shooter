import { BIOME_THEMES } from './World.ts';

export type GameMode = 'campaign' | 'endless';

export interface CampaignStageDef {
  stage: number;
  name: string;
  biomeIndex: number;
  durationSec: number;
  hpScale: number;
  spawnInterval: number;
  bossName: string;
  bossHp: number;
}

export interface RoguelitePerk {
  id: string;
  title: string;
  description: string;
  apply: (state: RunPerkState) => void;
}

export interface RunPerkState {
  bonusSoldiers: number;
  fireRateMult: number;
  damageMult: number;
  critBonus: number;
}

export const CAMPAIGN_STAGES: readonly CampaignStageDef[] = Array.from({ length: 10 }, (_, idx) => {
  const stage = idx + 1;
  const biomeIndex = Math.floor(idx / 3) % BIOME_THEMES.length;
  return {
    stage,
    name: `Sector ${stage}: ${BIOME_THEMES[biomeIndex]!.name}`,
    biomeIndex,
    durationSec: 28 + stage * 3,
    hpScale: 1 + idx * 0.45,
    spawnInterval: Math.max(0.28, 0.85 - idx * 0.055),
    bossName: `Abomination Mk.${stage}`,
    bossHp: 650 * Math.pow(1.42, idx),
  };
});

export const ENDLESS_PERKS: readonly RoguelitePerk[] = [
  {
    id: 'perk_reinforce',
    title: '+8 Squad Troopers',
    description: 'Immediately deploy 8 additional soldiers.',
    apply: (s) => {
      s.bonusSoldiers += 8;
    },
  },
  {
    id: 'perk_overclock',
    title: '+25% Fire Rate',
    description: 'Increases squad weapon fire rate for this run.',
    apply: (s) => {
      s.fireRateMult += 0.25;
    },
  },
  {
    id: 'perk_hollowpoint',
    title: '+30% Bullet Damage',
    description: 'Increases all projectile and explosive damage.',
    apply: (s) => {
      s.damageMult += 0.3;
    },
  },
  {
    id: 'perk_optics',
    title: '+15% Critical Chance',
    description: 'Higher chance for 2x critical hits.',
    apply: (s) => {
      s.critBonus += 0.15;
    },
  },
];
