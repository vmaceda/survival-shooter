import { el, clearElement } from './dom.ts';
import type { InputManager } from '../core/InputManager.ts';

export interface HudSnapshot {
  stageLabel: string;
  squadCount: number;
  hp: number;
  maxHp: number;
  weapon: string;
  ultCharge: number;
  ultName: string;
  dashCooldown: number;
  kills: number;
  progressRatio: number;
  bossName: string | null;
  bossHpRatio: number;
}

export class HUD {
  public readonly root: HTMLElement;
  private readonly stageText: HTMLElement;
  private readonly squadText: HTMLElement;
  private readonly hpText: HTMLElement;
  private readonly weaponText: HTMLElement;
  private readonly killsText: HTMLElement;
  private readonly progressFill: HTMLElement;
  private readonly bossBarWrap: HTMLElement;
  private readonly bossLabel: HTMLElement;
  private readonly bossFill: HTMLElement;
  private readonly ultBtn: HTMLButtonElement;
  private readonly dashBtn: HTMLButtonElement;
  private readonly pauseBtn: HTMLButtonElement;
  private readonly glyphHint: HTMLElement;

  constructor(
    private readonly input: InputManager,
    private readonly onPause: () => void,
    private readonly onDash: () => void,
    private readonly onUlt: () => void,
  ) {
    this.root = el('div', { class: 'hud-root', hidden: true });
    this.root.style.display = 'none';
    this.root.style.flexDirection = 'column';
    this.root.style.justifyContent = 'space-between';
    this.root.style.height = '100%';

    this.stageText = el('span', { class: 'hud-pill' }, 'Sector 1');
    this.squadText = el('span', { class: 'hud-pill' }, 'Squad: 1');
    this.hpText = el('span', { class: 'hud-pill' }, 'HP: 100/100');
    this.weaponText = el('span', { class: 'hud-pill' }, 'RIFLE');
    this.killsText = el('span', { class: 'hud-pill' }, 'Kills: 0');

    this.progressFill = el('div', { class: 'progress-fill' });
    const progressWrap = el(
      'div',
      {
        class: 'hud-pill',
        role: 'progressbar',
        'aria-label': 'Stage Progress',
        'aria-valuemin': '0',
        'aria-valuemax': '100',
        'aria-valuenow': '0',
      },
      el('div', { class: 'progress-track' }, this.progressFill),
    );

    this.pauseBtn = el('button', {
      type: 'button',
      class: 'btn interactive',
    }, 'Pause');
    this.pauseBtn.addEventListener('click', () => this.onPause());

    const topBar = el(
      'div',
      { class: 'hud-bar' },
      el('div', { class: 'resource-row' }, this.stageText, this.squadText, this.hpText, this.weaponText, this.killsText),
      el('div', { class: 'resource-row' }, progressWrap, this.pauseBtn),
    );

    this.bossLabel = el('div', { style: 'font-size:0.88rem;font-weight:800;letter-spacing:0.04em;color:#fecaca;' }, 'BOSS');
    this.bossFill = el('div', { class: 'progress-fill', style: 'background:linear-gradient(90deg,#dc2626,#f97316);box-shadow:0 0 10px rgba(239,68,68,0.8);' });
    this.bossBarWrap = el(
      'div',
      {
        class: 'hud-pill hud-boss-pill',
        style: 'align-self:center;width:min(440px,90%);display:none;',
      },
      this.bossLabel,
      el('div', { class: 'progress-track', style: 'width:100%;height:14px;' }, this.bossFill),
    );

    this.dashBtn = el('button', { type: 'button', class: 'btn interactive' }, 'Dash');
    this.dashBtn.addEventListener('click', () => this.onDash());

    this.ultBtn = el('button', { type: 'button', class: 'btn btn-primary interactive' }, 'Ultimate');
    this.ultBtn.addEventListener('click', () => this.onUlt());

    this.glyphHint = el('div', { class: 'hud-pill' });

    const bottomBar = el(
      'div',
      { class: 'hud-bottom' },
      this.glyphHint,
      el('div', { class: 'resource-row' }, this.dashBtn, this.ultBtn),
    );

    this.root.append(topBar, this.bossBarWrap, bottomBar);
    this.refreshGlyphs();
  }

  setVisible(visible: boolean): void {
    this.root.hidden = !visible;
    this.root.style.display = visible ? 'flex' : 'none';
  }

  refreshGlyphs(): void {
    const g = this.input.getGlyphs();
    clearElement(this.glyphHint);
    this.glyphHint.append(
      el('span', { class: 'glyph-badge' }, `Move: ${g.move}`),
      document.createTextNode(' '),
      el('span', { class: 'glyph-badge' }, `Dash: ${g.dash}`),
      document.createTextNode(' '),
      el('span', { class: 'glyph-badge' }, `Ult: ${g.ult}`),
    );
    this.pauseBtn.textContent = `Pause [${g.pause}]`;
  }

  update(snap: HudSnapshot): void {
    this.stageText.textContent = snap.stageLabel;
    this.squadText.textContent = `Squad: ${snap.squadCount}`;
    this.hpText.textContent = `HP: ${Math.max(0, Math.ceil(snap.hp))}/${Math.ceil(snap.maxHp)}`;
    this.weaponText.textContent = snap.weapon.toUpperCase();
    this.killsText.textContent = `Kills: ${snap.kills}`;
    this.progressFill.style.width = `${Math.round(Math.max(0, Math.min(1, snap.progressRatio)) * 100)}%`;

    if (snap.bossName) {
      this.bossBarWrap.style.display = 'flex';
      this.bossLabel.textContent = `BOSS: ${snap.bossName}`;
      this.bossFill.style.width = `${Math.round(Math.max(0, Math.min(1, snap.bossHpRatio)) * 100)}%`;
    } else {
      this.bossBarWrap.style.display = 'none';
    }

    const g = this.input.getGlyphs();
    this.dashBtn.disabled = snap.dashCooldown > 0;
    this.dashBtn.textContent =
      snap.dashCooldown > 0 ? `Dash (${snap.dashCooldown.toFixed(1)}s)` : `Dash [${g.dash}]`;

    const ultReady = snap.ultCharge >= 100;
    this.ultBtn.disabled = !ultReady;
    this.ultBtn.className = ultReady ? 'btn btn-ult-ready interactive' : 'btn btn-primary interactive';
    this.ultBtn.textContent = ultReady
      ? `${snap.ultName} READY [${g.ult}]`
      : `${snap.ultName} (${Math.floor(snap.ultCharge)}%)`;
  }
}
