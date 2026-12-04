import { el, clearElement } from './dom.ts';
import type { PlayerSaveData, Resources } from '../core/SaveManager.ts';
import { CAMPAIGN_STAGES, ENDLESS_PERKS, type GameMode, type RoguelitePerk } from '../game/StageDirector.ts';
import { BUILDING_CATALOG, canUpgradeBuilding, getBuildingUpgradeCost, upgradeBuilding } from '../meta/ShelterState.ts';
import {
  HERO_CATALOG,
  canAfford,
  getFactionSynergy,
  getHeroEffectiveStats,
  getHeroUpgradeCost,
  maxHeroLevelForHq,
  spendResources,
  upgradeHero,
} from '../meta/HeroRoster.ts';
import { TECH_CATALOG, getTechUpgradeCost, upgradeTech } from '../meta/TechTree.ts';

export type HubTab = 'campaign' | 'endless' | 'shelter' | 'heroes' | 'tech';

const TABS: readonly { id: HubTab; label: string }[] = [
  { id: 'campaign', label: 'Campaign' },
  { id: 'endless', label: 'Endless' },
  { id: 'shelter', label: 'Shelter' },
  { id: 'heroes', label: 'Heroes' },
  { id: 'tech', label: 'Tech Tree' },
];

function formatCost(cost: Partial<Resources>): string {
  const parts: string[] = [];
  if (cost.food) parts.push(`${cost.food} Food`);
  if (cost.wood) parts.push(`${cost.wood} Wood`);
  if (cost.power) parts.push(`${cost.power} Power`);
  if (cost.techCores) parts.push(`${cost.techCores} Cores`);
  return parts.length > 0 ? parts.join(' | ') : 'Free';
}

export class ShelterUI {
  public readonly root: HTMLElement;
  private readonly panel: HTMLElement;
  private activeTab: HubTab = 'campaign';

  constructor(
    private save: PlayerSaveData,
    private readonly onSaveChanged: (save: PlayerSaveData) => void,
    private readonly onStartRun: (mode: GameMode, stageNumber: number) => void,
    private readonly onOpenSettings: () => void,
  ) {
    this.root = el('div', {
      class: 'modal-backdrop',
      role: 'region',
      'aria-label': 'Shelter Command Hub',
    });
    this.panel = el('div', { class: 'panel' });
    this.root.appendChild(this.panel);
    this.render();
  }

  setSave(save: PlayerSaveData): void {
    this.save = save;
    this.render();
  }

  setVisible(visible: boolean): void {
    this.root.style.display = visible ? 'flex' : 'none';
    if (visible) {
      this.render();
      const first = this.panel.querySelector('button') as HTMLElement | null;
      first?.focus();
    }
  }

  isVisible(): boolean {
    return this.root.style.display !== 'none';
  }

  cycleTab(dir: -1 | 1): void {
    const idx = TABS.findIndex((t) => t.id === this.activeTab);
    const next = (idx + dir + TABS.length) % TABS.length;
    this.activeTab = TABS[next]!.id;
    this.render();
    const activeBtn = this.panel.querySelector(`[data-tab="${this.activeTab}"]`) as HTMLElement | null;
    activeBtn?.focus();
  }

  handleDirectionalNav(dir: 'up' | 'down' | 'left' | 'right'): void {
    const focusables = Array.from(
      this.panel.querySelectorAll<HTMLButtonElement>('button:not(:disabled)'),
    );
    if (focusables.length === 0) return;
    const curIdx = focusables.indexOf(document.activeElement as HTMLButtonElement);
    if (curIdx === -1) {
      focusables[0]?.focus();
      return;
    }
    const delta = dir === 'right' || dir === 'down' ? 1 : -1;
    const nextIdx = (curIdx + delta + focusables.length) % focusables.length;
    focusables[nextIdx]?.focus();
  }

  render(): void {
    clearElement(this.panel);

    const settingsBtn = el('button', { type: 'button', class: 'btn', 'aria-label': 'Open Settings' }, 'Settings');
    settingsBtn.addEventListener('click', () => this.onOpenSettings());

    const resRow = el(
      'div',
      { class: 'resource-row', 'aria-label': 'Shelter Resources' },
      el('span', { class: 'hud-pill' }, `Food: ${this.save.resources.food}`),
      el('span', { class: 'hud-pill' }, `Wood: ${this.save.resources.wood}`),
      el('span', { class: 'hud-pill' }, `Power: ${this.save.resources.power}`),
      el('span', { class: 'hud-pill' }, `Cores: ${this.save.resources.techCores}`),
    );

    const header = el(
      'div',
      { class: 'panel-header' },
      el('div', {}, el('h1', { style: 'margin:0;font-size:1.35rem;' }, 'Last Z: Survival Shooter'), resRow),
      settingsBtn,
    );

    const tabBar = el('div', { class: 'tab-bar', role: 'tablist', 'aria-label': 'Command Hub Sections' });
    for (const tab of TABS) {
      const btn = el(
        'button',
        {
          type: 'button',
          class: 'btn tab-btn',
          role: 'tab',
          'data-tab': tab.id,
          'aria-selected': String(this.activeTab === tab.id),
        },
        tab.label,
      );
      btn.addEventListener('click', () => {
        this.activeTab = tab.id;
        this.render();
      });
      tabBar.appendChild(btn);
    }

    const body = el('div', { role: 'tabpanel' });
    if (this.activeTab === 'campaign') this.renderCampaign(body);
    else if (this.activeTab === 'endless') this.renderEndless(body);
    else if (this.activeTab === 'shelter') this.renderShelter(body);
    else if (this.activeTab === 'heroes') this.renderHeroes(body);
    else this.renderTech(body);

    this.panel.append(header, tabBar, body);
  }

  private renderCampaign(container: HTMLElement): void {
    const grid = el('div', { class: 'grid-cards' });
    for (const st of CAMPAIGN_STAGES) {
      const unlocked = st.stage <= this.save.highestCampaignStage;
      const playBtn = el(
        'button',
        {
          type: 'button',
          class: unlocked ? 'btn btn-primary' : 'btn',
          disabled: !unlocked,
        },
        unlocked ? `Deploy Stage ${st.stage}` : 'Locked',
      );
      playBtn.addEventListener('click', () => this.onStartRun('campaign', st.stage));
      grid.appendChild(
        el(
          'div',
          { class: 'card' },
          el('strong', {}, st.name),
          el('div', { style: 'font-size:0.85rem;color:var(--text-muted);' }, `Boss: ${st.bossName}`),
          playBtn,
        ),
      );
    }
    container.appendChild(grid);
  }

  private renderEndless(container: HTMLElement): void {
    const startBtn = el(
      'button',
      { type: 'button', class: 'btn btn-primary' },
      'Launch Endless Survival',
    );
    startBtn.addEventListener('click', () => this.onStartRun('endless', 1));
    container.appendChild(
      el(
        'div',
        { class: 'card' },
        el('h2', { style: 'margin:0;' }, 'Endless Survival Mode'),
        el('p', { style: 'margin:0;color:var(--text-muted);' }, 'Infinite escalating hordes, periodic Bosses, and Roguelite Perk Drafts every wave.'),
        el('div', {}, `Best Wave Reached: ${this.save.bestEndlessWave}`),
        startBtn,
      ),
    );
  }

  private renderShelter(container: HTMLElement): void {
    const grid = el('div', { class: 'grid-cards' });
    for (const b of BUILDING_CATALOG) {
      const lvl = this.save.buildings[b.id];
      const cost = getBuildingUpgradeCost(b.id, lvl);
      const canUp = canUpgradeBuilding(this.save, b.id) && canAfford(this.save.resources, cost);
      const upBtn = el(
        'button',
        { type: 'button', class: 'btn btn-primary', disabled: !canUp },
        canUpgradeBuilding(this.save, b.id) ? `Upgrade (${formatCost(cost)})` : 'Requires Higher HQ',
      );
      upBtn.addEventListener('click', () => {
        if (upgradeBuilding(this.save, b.id)) {
          this.onSaveChanged(this.save);
          this.render();
        }
      });
      grid.appendChild(
        el(
          'div',
          { class: 'card' },
          el('strong', {}, `${b.name} (Lv.${lvl})`),
          el('div', { style: 'font-size:0.85rem;color:var(--text-muted);' }, b.description),
          el('div', { style: 'font-size:0.85rem;' }, b.effectPerLevel),
          upBtn,
        ),
      );
    }
    container.appendChild(grid);
  }

  private renderHeroes(container: HTMLElement): void {
    const synergy = getFactionSynergy(this.save.deployedHeroIds);
    const synBanner = el(
      'div',
      { class: 'hud-pill', style: 'margin-bottom:0.75rem;' },
      `Active Squad Synergy: ${synergy.label}`,
    );

    const grid = el('div', { class: 'grid-cards' });
    const maxLvl = maxHeroLevelForHq(this.save.buildings.hq);

    for (const h of HERO_CATALOG) {
      const unlocked = this.save.unlockedHeroes.includes(h.id);
      const lvl = this.save.heroLevels[h.id] ?? 1;
      const stats = getHeroEffectiveStats(h, lvl);
      const isLead = this.save.deployedHeroIds[0] === h.id;
      const isDeployed = this.save.deployedHeroIds.includes(h.id);

      const card = el('div', { class: isLead ? 'card selected' : 'card' });
      const hexStr = `#${h.colorHex.toString(16).padStart(6, '0')}`;
      const headerRow = el(
        'div',
        { style: 'display:flex;align-items:center;gap:0.55rem;' },
        el('span', {
          'aria-hidden': 'true',
          style: `display:inline-flex;align-items:center;justify-content:center;width:32px;height:32px;border-radius:8px;background:${hexStr};color:#0f172a;font-weight:900;font-size:0.9rem;border:2px solid rgba(255,255,255,0.45);flex-shrink:0;`,
        }, h.name.slice(0, 2).toUpperCase()),
        el('strong', {}, `${h.name} ${unlocked ? `(Lv.${lvl}/${maxLvl})` : '(Locked)'}`),
      );
      card.append(
        headerRow,
        el('div', { style: 'font-size:0.82rem;color:var(--text-muted);' }, `${h.role} • ${h.faction}`),
        el('div', { style: 'font-size:0.78rem;color:#fde68a;font-style:italic;' }, `"${h.tagline}"`),
        el('div', { style: 'font-size:0.82rem;' }, `DPS: ${stats.dps} | HP: ${stats.hp}`),
        el('div', { style: 'font-size:0.8rem;color:var(--text-muted);' }, `Ult: ${h.ultimateName}`),
      );

      if (!unlocked) {
        const unlockBtn = el(
          'button',
          { type: 'button', class: 'btn btn-primary', disabled: !canAfford(this.save.resources, h.unlockCost) },
          `Recruit (${formatCost(h.unlockCost)})`,
        );
        unlockBtn.addEventListener('click', () => {
          if (spendResources(this.save.resources, h.unlockCost)) {
            this.save.unlockedHeroes.push(h.id);
            this.save.heroLevels[h.id] = 1;
            this.onSaveChanged(this.save);
            this.render();
          }
        });
        card.appendChild(unlockBtn);
      } else {
        const upCost = getHeroUpgradeCost(lvl);
        const canUp = lvl < maxLvl && canAfford(this.save.resources, upCost);
        const upBtn = el(
          'button',
          { type: 'button', class: 'btn', disabled: !canUp },
          lvl >= maxLvl ? 'Max (Upgrade HQ)' : `Level Up (${formatCost(upCost)})`,
        );
        upBtn.addEventListener('click', () => {
          if (upgradeHero(this.save, h.id)) {
            this.onSaveChanged(this.save);
            this.render();
          }
        });

        const leadBtn = el(
          'button',
          { type: 'button', class: isLead ? 'btn btn-primary' : 'btn', disabled: isLead },
          isLead ? 'Lead Hero' : isDeployed ? 'Make Lead' : 'Deploy as Lead',
        );
        leadBtn.addEventListener('click', () => {
          const others = this.save.deployedHeroIds.filter((id) => id !== h.id);
          this.save.deployedHeroIds = [
            h.id,
            others[0] ?? this.save.deployedHeroIds[1],
            others[1] ?? this.save.deployedHeroIds[2],
          ];
          this.onSaveChanged(this.save);
          this.render();
        });
        card.append(upBtn, leadBtn);
      }
      grid.appendChild(card);
    }

    container.append(synBanner, grid);
  }

  private renderTech(container: HTMLElement): void {
    const grid = el('div', { class: 'grid-cards' });
    for (const node of TECH_CATALOG) {
      const lvl = this.save.techLevels[node.id] ?? 0;
      const labOk = this.save.buildings.techLab >= node.requiredLabLevel;
      const maxed = lvl >= node.maxLevel;
      const cost = getTechUpgradeCost(node, lvl);
      const canUp = labOk && !maxed && canAfford(this.save.resources, cost);

      const btn = el(
        'button',
        { type: 'button', class: 'btn btn-primary', disabled: !canUp },
        !labOk
          ? `Requires Lab Lv.${node.requiredLabLevel}`
          : maxed
            ? 'Maxed'
            : `Research (${formatCost(cost)})`,
      );
      btn.addEventListener('click', () => {
        if (upgradeTech(this.save, node.id)) {
          this.onSaveChanged(this.save);
          this.render();
        }
      });

      grid.appendChild(
        el(
          'div',
          { class: 'card' },
          el('strong', {}, `[${node.branch}] ${node.name} (${lvl}/${node.maxLevel})`),
          el('div', { style: 'font-size:0.85rem;color:var(--text-muted);' }, node.description),
          btn,
        ),
      );
    }
    container.appendChild(grid);
  }
}

export class OverlayModal {
  public readonly root: HTMLElement;
  private readonly panel: HTMLElement;

  constructor() {
    this.root = el('div', {
      class: 'modal-backdrop',
      role: 'dialog',
      'aria-modal': 'true',
      'aria-label': 'Game Overlay',
    });
    this.root.style.display = 'none';
    this.panel = el('div', { class: 'panel', style: 'max-width:540px;' });
    this.root.appendChild(this.panel);
  }

  hide(): void {
    this.root.style.display = 'none';
  }

  isOpen(): boolean {
    return this.root.style.display !== 'none';
  }

  showPause(onResume: () => void, onSettings: () => void, onRetreat: () => void): void {
    clearElement(this.panel);
    const resumeBtn = el('button', { type: 'button', class: 'btn btn-primary' }, 'Resume [Esc]');
    resumeBtn.addEventListener('click', onResume);
    const setBtn = el('button', { type: 'button', class: 'btn' }, 'Settings');
    setBtn.addEventListener('click', onSettings);
    const quitBtn = el('button', { type: 'button', class: 'btn btn-danger' }, 'Return to Shelter');
    quitBtn.addEventListener('click', onRetreat);
    this.panel.append(
      el('h2', { style: 'margin-top:0;' }, 'Mission Paused'),
      el('div', { class: 'resource-row' }, resumeBtn, setBtn, quitBtn),
    );
    this.root.style.display = 'flex';
    resumeBtn.focus();
  }

  showPerkDraft(wave: number, onPick: (perk: RoguelitePerk) => void): void {
    clearElement(this.panel);
    const grid = el('div', { class: 'grid-cards' });
    const choices = [...ENDLESS_PERKS].sort(() => Math.random() - 0.5).slice(0, 3);
    for (const perk of choices) {
      const btn = el('button', { type: 'button', class: 'btn btn-primary' }, 'Select Perk');
      btn.addEventListener('click', () => {
        this.hide();
        onPick(perk);
      });
      grid.appendChild(
        el(
          'div',
          { class: 'card' },
          el('strong', {}, perk.title),
          el('div', { style: 'font-size:0.85rem;color:var(--text-muted);' }, perk.description),
          btn,
        ),
      );
    }
    this.panel.append(
      el('h2', { style: 'margin-top:0;' }, `Wave ${wave} Cleared! Choose a Perk`),
      grid,
    );
    this.root.style.display = 'flex';
    (this.panel.querySelector('button') as HTMLElement | null)?.focus();
  }

  showRunEnd(
    victory: boolean,
    summary: string,
    earned: Resources,
    onContinue: () => void,
  ): void {
    clearElement(this.panel);
    const btn = el('button', { type: 'button', class: 'btn btn-primary' }, 'Return to Shelter');
    btn.addEventListener('click', () => {
      this.hide();
      onContinue();
    });
    this.panel.append(
      el('h2', { style: 'margin-top:0;' }, victory ? 'Sector Cleared!' : 'Squad Overrun'),
      el('p', {}, summary),
      el(
        'div',
        { class: 'hud-pill', style: 'margin-bottom:1rem;' },
        `Earned: +${earned.food} Food, +${earned.wood} Wood, +${earned.power} Power, +${earned.techCores} Cores`,
      ),
      btn,
    );
    this.root.style.display = 'flex';
    btn.focus();
  }
}
