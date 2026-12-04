import './style.css';
import { AudioEngine } from './core/AudioEngine.ts';
import { GameLoop } from './core/GameLoop.ts';
import { InputManager } from './core/InputManager.ts';
import { SaveManager, type PlayerSaveData, type Resources } from './core/SaveManager.ts';
import { BarrelSystem } from './game/BarrelSystem.ts';
import { BossManager } from './game/BossManager.ts';
import { EnemyManager, type ZombieKind } from './game/EnemyManager.ts';
import { GateSystem } from './game/GateSystem.ts';
import { SquadManager } from './game/SquadManager.ts';
import { CAMPAIGN_STAGES, type GameMode, type RunPerkState } from './game/StageDirector.ts';
import { VfxManager } from './game/VfxManager.ts';
import { WeaponSystem } from './game/WeaponSystem.ts';
import { World } from './game/World.ts';
import { getFactionSynergy, getHeroById, getHeroEffectiveStats } from './meta/HeroRoster.ts';
import { computeMetaBonuses } from './meta/TechTree.ts';
import { DebugOverlay } from './ui/DebugOverlay.ts';
import { HUD } from './ui/HUD.ts';
import { SettingsModal } from './ui/SettingsModal.ts';
import { OverlayModal, ShelterUI } from './ui/ShelterUI.ts';

type AppState = 'MENU' | 'PLAYING' | 'PAUSED' | 'PERK_DRAFT' | 'RUN_END';

const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
const uiRoot = document.getElementById('ui-root') as HTMLElement;

const saveManager = new SaveManager();
let save: PlayerSaveData = saveManager.load().data;

const audio = new AudioEngine();
const input = new InputManager();
const world = new World(canvas);
const squad = new SquadManager(world.scene, getHeroById(save.deployedHeroIds[0]).colorHex);
const weapons = new WeaponSystem(world.scene);
const gates = new GateSystem(world.scene);
const barrels = new BarrelSystem(world.scene);
const enemies = new EnemyManager(world.scene);
const boss = new BossManager(world.scene);
const vfx = new VfxManager(world.scene, uiRoot);
const debugOverlay = new DebugOverlay();

let appState: AppState = 'MENU';
let runMode: GameMode = 'campaign';
let currentStageNum = 1;
let endlessWave = 1;
let runTimer = 0;
let waveTimer = 0;
let spawnTimer = 0;
let gateTimer = 0;
let barrelTimer = 0;
let bossSpawned = false;
let earnedRun: Resources = { food: 0, wood: 0, power: 0, techCores: 0 };
let perkState: RunPerkState = { bonusSoldiers: 0, fireRateMult: 1, damageMult: 1, critBonus: 0 };

const neighborScratch: number[] = [];

function applySettingsToRuntime(s: PlayerSaveData['settings']): void {
  audio.setVolumes(s.masterVolume, s.sfxVolume, s.musicVolume);
  document.documentElement.dataset['reducedMotion'] = String(s.reducedMotion);
  document.documentElement.dataset['colorblind'] = String(s.colorblindMode);
  gates.setColorblindMode(s.colorblindMode);
  world.setQuality(s.graphicsQuality ?? 'high');
  vfx.reducedMotion = s.reducedMotion;
}
applySettingsToRuntime(save.settings);

const overlayModal = new OverlayModal();

const settingsModal = new SettingsModal(
  save.settings,
  (next) => {
    save.settings = next;
    applySettingsToRuntime(next);
    saveManager.save(save);
  },
  () => {
    save = saveManager.reset();
    applySettingsToRuntime(save.settings);
    shelterUI.setSave(save);
  },
  () => {
    if (appState === 'MENU') {
      shelterUI.setVisible(true);
    } else if (appState === 'PAUSED') {
      openPauseMenu();
    }
  },
);

const shelterUI = new ShelterUI(
  save,
  (updated) => {
    save = updated;
    saveManager.save(save);
    if (appState === 'MENU') {
      const lead = getHeroById(save.deployedHeroIds[0]);
      squad.reset(6, 100, lead.colorHex, lead.id);
    }
  },
  (mode, stageNum) => startRun(mode, stageNum),
  () => {
    shelterUI.setVisible(false);
    settingsModal.open(save.settings);
  },
);

const hud = new HUD(
  input,
  () => pauseGame(),
  () => triggerDash(),
  () => triggerUltimate(),
);

input.onDeviceChange(() => {
  hud.refreshGlyphs();
});

uiRoot.append(hud.root, shelterUI.root, overlayModal.root, settingsModal.root, debugOverlay.root);

function startRun(mode: GameMode, stageNum: number): void {
  audio.unlock();
  audio.startMusic();
  runMode = mode;
  currentStageNum = stageNum;
  endlessWave = 1;
  runTimer = 0;
  waveTimer = 0;
  spawnTimer = 0.4;
  gateTimer = 3.2;
  barrelTimer = 2.0;
  bossSpawned = false;
  earnedRun = { food: 0, wood: 0, power: 0, techCores: 0 };
  perkState = { bonusSoldiers: 0, fireRateMult: 1, damageMult: 1, critBonus: 0 };

  const meta = computeMetaBonuses(save);
  const lead = getHeroById(save.deployedHeroIds[0]);
  const leadStats = getHeroEffectiveStats(lead, save.heroLevels[lead.id] ?? 1);

  squad.reset(meta.startingSoldiers + 2, leadStats.hp * meta.squadHpMult, lead.colorHex, lead.id);
  weapons.reset();
  gates.reset();
  barrels.reset();
  enemies.reset();
  boss.clear();
  vfx.reset();

  const stageDef = CAMPAIGN_STAGES[stageNum - 1] ?? CAMPAIGN_STAGES[0]!;
  world.setBiome(mode === 'campaign' ? stageDef.biomeIndex : 0);

  appState = 'PLAYING';
  shelterUI.setVisible(false);
  overlayModal.hide();
  hud.setVisible(true);
}

function pauseGame(): void {
  if (appState !== 'PLAYING') return;
  appState = 'PAUSED';
  audio.suspend();
  openPauseMenu();
}

function openPauseMenu(): void {
  overlayModal.showPause(
    () => {
      overlayModal.hide();
      appState = 'PLAYING';
      audio.resume();
    },
    () => {
      overlayModal.hide();
      settingsModal.open(save.settings);
    },
    () => {
      overlayModal.hide();
      returnToMenu();
    },
  );
}

function returnToMenu(): void {
  appState = 'MENU';
  audio.stopMusic();
  hud.setVisible(false);
  vfx.reset();
  enemies.reset();
  gates.reset();
  barrels.reset();
  weapons.reset();
  boss.clear();
  const lead = getHeroById(save.deployedHeroIds[0]);
  squad.reset(6, 100, lead.colorHex, lead.id);
  shelterUI.setSave(save);
  shelterUI.setVisible(true);
}

function finishRun(victory: boolean): void {
  appState = 'RUN_END';
  const meta = computeMetaBonuses(save);
  const synergy = getFactionSynergy(save.deployedHeroIds);
  const mult = meta.resourceMult * synergy.resourceMult;

  const baseFood = Math.round((enemies.killsThisRun * 1.4 + (victory ? 65 : 20)) * mult * (1 + (save.buildings.farm - 1) * 0.12));
  const baseWood = Math.round((enemies.killsThisRun * 1.2 + (victory ? 55 : 15)) * mult * (1 + (save.buildings.sawmill - 1) * 0.12));
  const basePower = Math.round((enemies.killsThisRun * 0.9 + (victory ? 40 : 10)) * mult * (1 + (save.buildings.generator - 1) * 0.12));
  const cores = Math.round(((victory ? 8 : 2) + Math.floor(enemies.killsThisRun / 25)) * meta.resourceMult);

  earnedRun.food += baseFood;
  earnedRun.wood += baseWood;
  earnedRun.power += basePower;
  earnedRun.techCores += cores;

  save.resources.food += earnedRun.food;
  save.resources.wood += earnedRun.wood;
  save.resources.power += earnedRun.power;
  save.resources.techCores += earnedRun.techCores;

  if (victory && runMode === 'campaign' && currentStageNum >= save.highestCampaignStage) {
    save.highestCampaignStage = Math.min(CAMPAIGN_STAGES.length, currentStageNum + 1);
  }
  if (runMode === 'endless' && endlessWave > save.bestEndlessWave) {
    save.bestEndlessWave = endlessWave;
  }
  saveManager.save(save);

  const summary =
    runMode === 'campaign'
      ? `Stage ${currentStageNum} • ${enemies.killsThisRun} Zombies Eliminated`
      : `Reached Wave ${endlessWave} • ${enemies.killsThisRun} Zombies Eliminated`;

  overlayModal.showRunEnd(victory, summary, earnedRun, () => returnToMenu());
}

function triggerDash(): void {
  if (appState !== 'PLAYING') return;
  const meta = computeMetaBonuses(save);
  if (squad.triggerDash(0, meta.dashCooldownMult)) {
    audio.play('dash');
  }
}

function triggerUltimate(): void {
  if (appState !== 'PLAYING' || squad.ultCharge < 100) return;
  squad.ultCharge = 0;
  audio.play('ultimate');
  const lead = getHeroById(save.deployedHeroIds[0]);
  const synergy = getFactionSynergy(save.deployedHeroIds);

  if (lead.ultimate === 'overdrive_barrage') {
    squad.overdriveTimer = 5.0;
    vfx.spawnBurst(squad.x, 1.0, squad.z, 0xfacc15, 22, 7, 0.5, 0.45);
    vfx.spawnPopup(squad.x, 1.8, squad.z, 'OVERDRIVE!', 'gold', world.camera);
  } else if (lead.ultimate === 'cryo_nova') {
    enemies.freezeAll(4.0, 45 * synergy.aoeRadiusMult);
    vfx.spawnExplosion(0, -14, 14, 0x38bdf8);
    vfx.spawnPopup(0, 2.0, -12, 'CRYO NOVA!', 'buff', world.camera);
    world.addShake(0.25, save.settings.reducedMotion, save.settings.screenShake);
  } else {
    // orbital_strike
    enemies.damageInRadius(0, -18, 12 * synergy.aoeRadiusMult, 220);
    vfx.spawnExplosion(0, -18, 11 * synergy.aoeRadiusMult, 0xf97316);
    vfx.spawnPopup(0, 2.5, -18, 'ORBITAL STRIKE!', 'crit', world.camera);
    if (boss.activeBoss) {
      if (boss.damageBoss(220)) {
        finishRun(true);
      }
    }
    audio.play('explosion');
    world.addShake(0.45, save.settings.reducedMotion, save.settings.screenShake);
  }
}

function fixedUpdate(dt: number): void {
  const snap = input.poll(dt);

  if (snap.debugPressed) {
    debugOverlay.toggle();
  }

  if (appState === 'MENU' || appState === 'PAUSED' || appState === 'PERK_DRAFT') {
    if (input.consumeMenuAction('cancel')) {
      if (settingsModal.isOpen()) {
        settingsModal.close();
      } else if (appState === 'PAUSED') {
        overlayModal.hide();
        appState = 'PLAYING';
        audio.resume();
      }
    }
    if (appState === 'MENU' && !settingsModal.isOpen()) {
      if (input.consumeMenuAction('tabPrev')) shelterUI.cycleTab(-1);
      if (input.consumeMenuAction('tabNext')) shelterUI.cycleTab(1);
      if (input.consumeMenuAction('navUp')) shelterUI.handleDirectionalNav('up');
      if (input.consumeMenuAction('navDown')) shelterUI.handleDirectionalNav('down');
      if (input.consumeMenuAction('navLeft')) shelterUI.handleDirectionalNav('left');
      if (input.consumeMenuAction('navRight')) shelterUI.handleDirectionalNav('right');
      if (input.consumeMenuAction('confirm')) {
        const active = document.activeElement as HTMLButtonElement | null;
        if (active && active.tagName === 'BUTTON' && !active.disabled) {
          active.click();
        }
      }
    }
    if (appState === 'MENU') {
      world.update(dt, 5.5);
      squad.update(dt, 0, null, 0);
      vfx.update(dt, world.camera);
    }
    return;
  }

  if (appState !== 'PLAYING') return;

  if (snap.pausePressed) {
    pauseGame();
    return;
  }

  const meta = computeMetaBonuses(save);
  const synergy = getFactionSynergy(save.deployedHeroIds);

  if (snap.dashPressed && squad.triggerDash(snap.moveAxis, meta.dashCooldownMult)) {
    audio.play('dash');
  }
  if (snap.ultimatePressed) {
    triggerUltimate();
  }

  const scrollSpeed = 9.5;
  runTimer += dt;
  waveTimer += dt;

  const stageDef = CAMPAIGN_STAGES[currentStageNum - 1] ?? CAMPAIGN_STAGES[0]!;
  const hpScale = runMode === 'campaign' ? stageDef.hpScale : 1 + (endlessWave - 1) * 0.35;
  const spawnInterval =
    runMode === 'campaign' ? stageDef.spawnInterval : Math.max(0.22, 0.8 - endlessWave * 0.04);

  // Spawning
  if (!bossSpawned || runMode === 'endless') {
    spawnTimer -= dt;
    if (spawnTimer <= 0) {
      spawnTimer = spawnInterval;
      const roll = Math.random();
      let kind: ZombieKind = 'shambler';
      if (roll > 0.85) kind = 'brute';
      else if (roll > 0.7) kind = 'spitter';
      else if (roll > 0.45) kind = 'runner';
      enemies.spawnZombie(kind, hpScale);
    }

    gateTimer -= dt;
    if (gateTimer <= 0) {
      gateTimer = 6.5;
      gates.spawnGatePair(meta.gateCalibrationBonus, true);
    }

    barrelTimer -= dt;
    if (barrelTimer <= 0) {
      barrelTimer = 4.2;
      barrels.spawnBarrel(Math.random() < 0.65 ? 'explosive' : 'supply');
    }
  }

  // Boss & wave progression
  if (runMode === 'campaign' && !bossSpawned && runTimer >= stageDef.durationSec) {
    bossSpawned = true;
    audio.play('boss_warn');
    boss.spawnBoss(stageDef.bossName, stageDef.bossHp);
  }

  if (runMode === 'endless' && waveTimer >= 22) {
    waveTimer = 0;
    endlessWave++;
    if (endlessWave % 3 === 0 && !boss.activeBoss) {
      audio.play('boss_warn');
      boss.spawnBoss(`Endless Tyrant W${endlessWave}`, 800 * (1 + endlessWave * 0.45));
    } else {
      appState = 'PERK_DRAFT';
      overlayModal.showPerkDraft(endlessWave - 1, (perk) => {
        perk.apply(perkState);
        if (perkState.bonusSoldiers > 0) {
          squad.soldierCount += perkState.bonusSoldiers;
          perkState.bonusSoldiers = 0;
        }
        appState = 'PLAYING';
      });
      return;
    }
  }

  // Squad, Weapons, Gates, Barrels, Enemies, Boss updates
  squad.update(dt, snap.moveAxis, snap.pointerTargetX, meta.ultChargeMult);

  const leadHero = getHeroById(save.deployedHeroIds[0]);
  const leadStats = getHeroEffectiveStats(leadHero, save.heroLevels[leadHero.id] ?? 1);
  const totalDps = leadStats.dps * perkState.damageMult;
  const hasTargets =
    enemies.pool.activeCount > 0 ||
    gates.gates.length > 0 ||
    barrels.barrels.length > 0 ||
    boss.activeBoss !== null;

  weapons.update(
    dt,
    squad,
    totalDps,
    meta.fireRateMult * synergy.fireRateMult * perkState.fireRateMult,
    Math.min(0.8, meta.critChance + perkState.critBonus),
    synergy.aoeRadiusMult,
    hasTargets,
    audio,
    (mx, my, mz, mColor) => vfx.spawnMuzzleFlash(mx, my, mz, mColor),
  );

  // Projectile collisions (Spatial Grid for zombies + gates + barrels + boss)
  weapons.pool.forEachActive((proj, pIdx) => {
    // 1. Check Zombies via Spatial Grid
    enemies.grid.queryNeighbors(proj.x, proj.z, 1.4, neighborScratch);
    for (let i = 0; i < neighborScratch.length; i++) {
      const zIdx = neighborScratch[i]!;
      const zmb = enemies.pool.get(zIdx);
      if (!zmb) continue;
      const dx = zmb.x - proj.x;
      const dz = zmb.z - proj.z;
      const hitR = zmb.radius + 0.35;
      if (dx * dx + dz * dz <= hitR * hitR) {
        const dmg = zmb.kind === 'brute' ? proj.damage * meta.bossDamageMult : proj.damage;
        zmb.hp -= dmg;
        if (proj.aoeRadius > 0) {
          enemies.damageInRadius(proj.x, proj.z, proj.aoeRadius, proj.damage * 0.8);
          vfx.spawnExplosion(proj.x, proj.z, proj.aoeRadius, 0xf97316);
          audio.play('explosion');
        } else {
          vfx.spawnBurst(proj.x, 0.7, proj.z, proj.colorHex, 4, 4.5, 0.25, 0.2);
          audio.play('hit');
        }
        if (zmb.hp <= 0) {
          vfx.spawnBurst(zmb.x, 0.6, zmb.z, zmb.kind === 'brute' ? 0xf97316 : 0x4ade80, 9, 6, 0.4, 0.32);
          enemies.pool.release(zIdx);
          enemies.killsThisRun++;
          squad.ultCharge = Math.min(100, squad.ultCharge + 1.4 * meta.ultChargeMult);
        }
        proj.pierce--;
        if (proj.pierce <= 0) {
          weapons.pool.release(pIdx);
          return;
        }
      }
    }

    // 2. Check Boss
    if (boss.activeBoss) {
      const b = boss.activeBoss;
      const dx = b.x - proj.x;
      const dz = b.z - proj.z;
      if (dx * dx + dz * dz <= (b.radius + 0.4) * (b.radius + 0.4)) {
        const killed = boss.damageBoss(proj.damage * meta.bossDamageMult);
        weapons.pool.release(pIdx);
        if (killed) {
          audio.play('explosion');
          world.addShake(0.5, save.settings.reducedMotion, save.settings.screenShake);
          if (runMode === 'campaign') {
            finishRun(true);
            return;
          }
        }
        return;
      }
    }

    // 3. Check Barrels
    for (let bIdx = barrels.barrels.length - 1; bIdx >= 0; bIdx--) {
      const b = barrels.barrels[bIdx]!;
      const dx = b.x - proj.x;
      const dz = b.z - proj.z;
      if (dx * dx + dz * dz <= (b.radius + 0.3) * (b.radius + 0.3)) {
        weapons.pool.release(pIdx);
        const destroyed = barrels.damageBarrel(bIdx, proj.damage);
        if (destroyed) {
          if (destroyed.kind === 'explosive') {
            enemies.damageInRadius(destroyed.x, destroyed.z, 5.2 * synergy.aoeRadiusMult, 140);
            vfx.spawnExplosion(destroyed.x, destroyed.z, 5.2 * synergy.aoeRadiusMult, 0xf97316);
            vfx.spawnPopup(destroyed.x, 1.4, destroyed.z, 'BOOM!', 'crit', world.camera);
            audio.play('explosion');
            world.addShake(0.32, save.settings.reducedMotion, save.settings.screenShake);
          } else {
            audio.play('pickup');
            const extraSoldiers = Math.round(2 * meta.crateBonusMult);
            squad.soldierCount += extraSoldiers;
            earnedRun.techCores += 1;
            vfx.spawnBurst(destroyed.x, 0.8, destroyed.z, 0x22c55e, 14, 6, 0.45, 0.4);
            vfx.spawnPopup(destroyed.x, 1.4, destroyed.z, `+${extraSoldiers} SQUAD`, 'buff', world.camera);
          }
        }
        return;
      }
    }

    // 4. Check Math Gates
    for (let gIdx = 0; gIdx < gates.gates.length; gIdx++) {
      const g = gates.gates[gIdx]!;
      if (g.kind === 'math' && Math.abs(g.z - proj.z) < 0.6 && Math.abs(g.x - proj.x) < g.width * 0.5) {
        const flipped = gates.onGateShot(g);
        vfx.spawnBurst(proj.x, 1.3, g.z, flipped ? 0x38bdf8 : 0xfef08a, flipped ? 14 : 4, 5, 0.3, 0.25);
        if (flipped) {
          vfx.spawnPopup(g.x, 2.1, g.z, 'FLIPPED!', 'buff', world.camera);
        }
        audio.play(flipped ? 'gate_flip' : 'gate_tick');
        weapons.pool.release(pIdx);
        return;
      }
    }
  });

  gates.update(dt, scrollSpeed, squad.x, (g) => {
    if (g.kind === 'weapon' && g.weaponType) {
      weapons.setWeapon(g.weaponType, 12);
      vfx.spawnBurst(squad.x, 1.0, squad.z, 0xc084fc, 16, 6, 0.45, 0.4);
      vfx.spawnPopup(squad.x, 1.9, squad.z, g.weaponType.toUpperCase(), 'gold', world.camera);
      audio.play('pickup');
    } else {
      squad.applyMathGate(g.op, g.value);
      const isGood = g.op === '+' || g.op === '×';
      vfx.spawnBurst(squad.x, 1.0, squad.z, isGood ? 0x38bdf8 : 0xef4444, 14, 6, 0.4, 0.35);
      vfx.spawnPopup(squad.x, 1.9, squad.z, `${g.op}${g.value}`, isGood ? 'buff' : 'hazard', world.camera);
      audio.play(isGood ? 'gate_flip' : 'hit');
    }
  });

  barrels.update(dt, scrollSpeed);

  enemies.update(dt, scrollSpeed, squad.x, (dmg) => {
    if (squad.takeDamage(dmg)) {
      audio.play('hit');
      world.addShake(0.2, save.settings.reducedMotion, save.settings.screenShake);
    }
  });

  boss.update(dt, squad.x, (dmg) => {
    if (squad.takeDamage(dmg)) {
      audio.play('explosion');
      world.addShake(0.35, save.settings.reducedMotion, save.settings.screenShake);
    }
  });

  world.update(dt, scrollSpeed);
  vfx.update(dt, world.camera);

  if (squad.soldierCount <= 0 || squad.hp <= 0) {
    finishRun(false);
    return;
  }

  hud.update({
    stageLabel: runMode === 'campaign' ? stageDef.name : `Endless Wave ${endlessWave}`,
    squadCount: squad.soldierCount,
    hp: squad.hp,
    maxHp: squad.maxHp,
    weapon: weapons.currentWeapon,
    ultCharge: squad.ultCharge,
    ultName: leadHero.ultimateName,
    dashCooldown: squad.dashCooldown,
    kills: enemies.killsThisRun,
    progressRatio: runMode === 'campaign' ? Math.min(1, runTimer / stageDef.durationSec) : (waveTimer / 22),
    bossName: boss.activeBoss ? boss.activeBoss.name : null,
    bossHpRatio: boss.activeBoss ? boss.activeBoss.hp / boss.activeBoss.maxHp : 0,
  });
}

function renderFrame(): void {
  world.render();
  debugOverlay.update({
    fps: loop.currentFps,
    frameMs: loop.lastFrameMs,
    zombies: enemies.pool.activeCount,
    projectiles: weapons.pool.activeCount,
    squadPower: squad.soldierCount,
    squadVisual: squad.getLayout().visualCount,
  });
}

const loop = new GameLoop(fixedUpdate, renderFrame, () => {
  if (appState === 'PLAYING') {
    pauseGame();
  }
});

// Expose deterministic debug/stress-test hook for Playwright performance verification
(window as unknown as { __GAME_DEBUG__?: unknown }).__GAME_DEBUG__ = {
  spawnStressWave: (zombieCount: number, squadCount: number) => {
    if (appState !== 'PLAYING') startRun('endless', 1);
    squad.soldierCount = squadCount;
    for (let i = 0; i < zombieCount; i++) {
      enemies.spawnZombie(i % 4 === 0 ? 'brute' : 'shambler', 5, undefined, -10 - Math.random() * 48);
    }
  },
  getStats: () => ({
    fps: loop.currentFps,
    frameMs: loop.lastFrameMs,
    zombies: enemies.pool.activeCount,
    projectiles: weapons.pool.activeCount,
    squadCount: squad.soldierCount,
    appState,
  }),
};

const initialLead = getHeroById(save.deployedHeroIds[0]);
squad.reset(6, 100, initialLead.colorHex, initialLead.id);
loop.start();
shelterUI.setVisible(true);
