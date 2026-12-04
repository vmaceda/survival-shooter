import { el, clearElement } from './dom.ts';
import type { UserSettings } from '../core/SaveManager.ts';

export class SettingsModal {
  public readonly root: HTMLElement;
  private readonly content: HTMLElement;
  private confirmReset = false;

  constructor(
    private settings: UserSettings,
    private readonly onChange: (next: UserSettings) => void,
    private readonly onResetSave: () => void,
    private readonly onClose: () => void,
  ) {
    this.root = el('div', {
      class: 'modal-backdrop',
      role: 'dialog',
      'aria-modal': 'true',
      'aria-label': 'Settings',
    });
    this.root.style.display = 'none';
    this.content = el('div', { class: 'panel' });
    this.root.appendChild(this.content);
  }

  open(settings: UserSettings): void {
    this.settings = { ...settings };
    this.confirmReset = false;
    this.render();
    this.root.style.display = 'flex';
    const firstBtn = this.content.querySelector('button, input') as HTMLElement | null;
    firstBtn?.focus();
  }

  close(): void {
    this.root.style.display = 'none';
    this.onClose();
  }

  isOpen(): boolean {
    return this.root.style.display !== 'none';
  }

  private makeSlider(
    id: string,
    labelText: string,
    value: number,
    onInput: (val: number) => void,
  ): HTMLElement {
    const label = el('label', { for: id, style: 'display:flex;justify-content:space-between;' }, labelText, `${Math.round(value * 100)}%`);
    const input = el('input', {
      id,
      type: 'range',
      min: '0',
      max: '1',
      step: '0.05',
      value: String(value),
      style: 'width:100%;',
    });
    input.addEventListener('input', () => {
      const v = Number.parseFloat(input.value);
      label.lastChild!.textContent = `${Math.round(v * 100)}%`;
      onInput(v);
    });
    return el('div', { class: 'card' }, label, input);
  }

  private render(): void {
    clearElement(this.content);
    const closeBtn = el('button', { type: 'button', class: 'btn' }, 'Close [Esc]');
    closeBtn.addEventListener('click', () => this.close());

    const header = el('div', { class: 'panel-header' }, el('h2', { style: 'margin:0;' }, 'Settings & Controls'), closeBtn);

    const masterSlider = this.makeSlider('set-master', 'Master Volume', this.settings.masterVolume, (v) => {
      this.settings.masterVolume = v;
      this.onChange({ ...this.settings });
    });
    const sfxSlider = this.makeSlider('set-sfx', 'SFX Volume', this.settings.sfxVolume, (v) => {
      this.settings.sfxVolume = v;
      this.onChange({ ...this.settings });
    });
    const musicSlider = this.makeSlider('set-music', 'Music Volume', this.settings.musicVolume, (v) => {
      this.settings.musicVolume = v;
      this.onChange({ ...this.settings });
    });
    const shakeSlider = this.makeSlider('set-shake', 'Screen Shake', this.settings.screenShake, (v) => {
      this.settings.screenShake = v;
      this.onChange({ ...this.settings });
    });

    const reducedBtn = el(
      'button',
      { type: 'button', class: 'btn', 'aria-pressed': String(this.settings.reducedMotion) },
      `Reduced Motion: ${this.settings.reducedMotion ? 'ON' : 'OFF'}`,
    );
    reducedBtn.addEventListener('click', () => {
      this.settings.reducedMotion = !this.settings.reducedMotion;
      this.onChange({ ...this.settings });
      this.render();
    });

    const cbBtn = el(
      'button',
      { type: 'button', class: 'btn', 'aria-pressed': String(this.settings.colorblindMode) },
      `Colorblind-Safe Mode: ${this.settings.colorblindMode ? 'ON' : 'OFF'}`,
    );
    cbBtn.addEventListener('click', () => {
      this.settings.colorblindMode = !this.settings.colorblindMode;
      this.onChange({ ...this.settings });
      this.render();
    });

    const controlsCard = el(
      'div',
      { class: 'card' },
      el('h3', { style: 'margin:0;' }, 'Controls Reference'),
      el('div', {}, 'Move: A/D, Arrows, Mouse/Touch Drag, or Gamepad L-Stick/D-Pad'),
      el('div', {}, 'Dash: Shift / K / Gamepad B or LB'),
      el('div', {}, 'Ultimate: Space / J / Gamepad A or RT'),
      el('div', {}, 'Menus: Arrows/D-Pad + Enter/A to Confirm + Esc/B to Back + [/] or LB/RB Tabs'),
      el('div', {}, 'Perf Debug HUD: F3 or Gamepad Select+Y'),
    );

    const resetSection = el('div', { class: 'card' });
    if (!this.confirmReset) {
      const resetBtn = el('button', { type: 'button', class: 'btn btn-danger' }, 'Reset Save Data');
      resetBtn.addEventListener('click', () => {
        this.confirmReset = true;
        this.render();
      });
      resetSection.append(el('div', {}, 'Danger Zone'), resetBtn);
    } else {
      const confirmBtn = el('button', { type: 'button', class: 'btn btn-danger' }, 'Confirm Wipe Save');
      confirmBtn.addEventListener('click', () => {
        this.onResetSave();
        this.confirmReset = false;
        this.render();
      });
      const cancelBtn = el('button', { type: 'button', class: 'btn' }, 'Cancel');
      cancelBtn.addEventListener('click', () => {
        this.confirmReset = false;
        this.render();
      });
      resetSection.append(
        el('div', {}, 'Are you sure? All Shelter, Hero, and Tech progress will be lost.'),
        el('div', { class: 'resource-row' }, confirmBtn, cancelBtn),
      );
    }

    const qualityRow = el('div', { class: 'resource-row' });
    for (const q of ['low', 'medium', 'high'] as const) {
      const active = (this.settings.graphicsQuality ?? 'high') === q;
      const qBtn = el(
        'button',
        {
          type: 'button',
          class: active ? 'btn btn-primary' : 'btn',
          'aria-pressed': String(active),
        },
        q.toUpperCase(),
      );
      qBtn.addEventListener('click', () => {
        this.settings.graphicsQuality = q;
        this.onChange({ ...this.settings });
        this.render();
      });
      qualityRow.appendChild(qBtn);
    }
    const qualityCard = el('div', { class: 'card' }, el('div', {}, 'Graphics Quality (Shadows & Bloom)'), qualityRow);

    const grid = el(
      'div',
      { class: 'grid-cards' },
      masterSlider,
      sfxSlider,
      musicSlider,
      shakeSlider,
      qualityCard,
      el('div', { class: 'card' }, el('div', {}, 'Accessibility'), reducedBtn, cbBtn),
      controlsCard,
      resetSection,
    );

    this.content.append(header, grid);
  }
}
