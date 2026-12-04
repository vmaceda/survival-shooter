export type InputDeviceType = 'keyboard' | 'gamepad' | 'pointer';

export type MenuAction =
  | 'navUp'
  | 'navDown'
  | 'navLeft'
  | 'navRight'
  | 'confirm'
  | 'cancel'
  | 'tabPrev'
  | 'tabNext';

export interface InputSnapshot {
  moveAxis: number;
  pointerTargetX: number | null;
  dashPressed: boolean;
  ultimatePressed: boolean;
  pausePressed: boolean;
  debugPressed: boolean;
  device: InputDeviceType;
}

const GAMEPAD_DEADZONE = 0.15;
const MENU_REPEAT_DELAY = 0.35;
const MENU_REPEAT_RATE = 0.12;

export class InputManager {
  private readonly keysDown = new Set<string>();
  private readonly keysJustPressed = new Set<string>();
  private prevGamepadButtons: boolean[] = [];
  private pointerActive = false;
  private pointerNormalizedX: number | null = null;
  private activeDevice: InputDeviceType = 'keyboard';
  private readonly deviceListeners = new Set<(device: InputDeviceType) => void>();

  private menuHoldTimers = new Map<MenuAction, number>();
  private readonly menuTriggered = new Set<MenuAction>();

  private readonly onKeyDown = (e: KeyboardEvent): void => {
    if (!this.keysDown.has(e.code)) {
      this.keysJustPressed.add(e.code);
    }
    this.keysDown.add(e.code);
    this.setDevice('keyboard');

    if (
      e.code === 'ArrowLeft' ||
      e.code === 'ArrowRight' ||
      e.code === 'ArrowUp' ||
      e.code === 'ArrowDown' ||
      e.code === 'Space'
    ) {
      const target = e.target as HTMLElement | null;
      const isInput =
        target !== null &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT');
      if (!isInput) {
        e.preventDefault();
      }
    }
  };

  private readonly onKeyUp = (e: KeyboardEvent): void => {
    this.keysDown.delete(e.code);
  };

  private readonly onPointerDown = (e: PointerEvent): void => {
    if ((e.target as HTMLElement | null)?.id !== 'game-canvas') return;
    this.pointerActive = true;
    this.updatePointerX(e.clientX);
    this.setDevice('pointer');
  };

  private readonly onPointerMove = (e: PointerEvent): void => {
    if (!this.pointerActive) return;
    this.updatePointerX(e.clientX);
    this.setDevice('pointer');
  };

  private readonly onPointerUp = (): void => {
    this.pointerActive = false;
  };

  constructor(private readonly targetElement: HTMLElement | Window = window) {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    window.addEventListener('pointercancel', this.onPointerUp);
  }

  private updatePointerX(clientX: number): void {
    const width = window.innerWidth || 1;
    const norm = (clientX / width) * 2 - 1;
    this.pointerNormalizedX = Math.max(-1, Math.min(1, norm));
  }

  private setDevice(device: InputDeviceType): void {
    if (this.activeDevice === device) return;
    this.activeDevice = device;
    for (const cb of this.deviceListeners) {
      cb(device);
    }
  }

  get device(): InputDeviceType {
    return this.activeDevice;
  }

  onDeviceChange(cb: (device: InputDeviceType) => void): () => void {
    this.deviceListeners.add(cb);
    return () => this.deviceListeners.delete(cb);
  }

  private readFirstGamepad(): Gamepad | null {
    if (typeof navigator === 'undefined' || typeof navigator.getGamepads !== 'function') {
      return null;
    }
    const pads = navigator.getGamepads();
    for (let i = 0; i < pads.length; i++) {
      const pad = pads[i];
      if (pad && pad.connected) return pad;
    }
    return null;
  }

  poll(dt: number): InputSnapshot {
    this.menuTriggered.clear();

    let moveAxis = 0;
    if (this.keysDown.has('KeyA') || this.keysDown.has('ArrowLeft')) moveAxis -= 1;
    if (this.keysDown.has('KeyD') || this.keysDown.has('ArrowRight')) moveAxis += 1;

    if (moveAxis !== 0) {
      this.pointerNormalizedX = null;
    }

    let dashPressed =
      this.keysJustPressed.has('ShiftLeft') ||
      this.keysJustPressed.has('ShiftRight') ||
      this.keysJustPressed.has('KeyK');
    let ultimatePressed =
      this.keysJustPressed.has('Space') || this.keysJustPressed.has('KeyJ');
    let pausePressed =
      this.keysJustPressed.has('Escape') || this.keysJustPressed.has('KeyP');
    let debugPressed = this.keysJustPressed.has('F3');

    // Keyboard menu actions
    this.processMenuAction('navUp', this.keysDown.has('ArrowUp') || this.keysDown.has('KeyW'), dt);
    this.processMenuAction('navDown', this.keysDown.has('ArrowDown') || this.keysDown.has('KeyS'), dt);
    this.processMenuAction('navLeft', this.keysDown.has('ArrowLeft') || this.keysDown.has('KeyA'), dt);
    this.processMenuAction('navRight', this.keysDown.has('ArrowRight') || this.keysDown.has('KeyD'), dt);
    if (this.keysJustPressed.has('Enter')) this.menuTriggered.add('confirm');
    if (this.keysJustPressed.has('Escape')) this.menuTriggered.add('cancel');
    if (this.keysJustPressed.has('BracketLeft')) this.menuTriggered.add('tabPrev');
    if (this.keysJustPressed.has('BracketRight')) this.menuTriggered.add('tabNext');

    const pad = this.readFirstGamepad();
    if (pad) {
      const axisX = pad.axes[0] ?? 0;
      const axisY = pad.axes[1] ?? 0;
      const dpadLeft = pad.buttons[14]?.pressed ?? false;
      const dpadRight = pad.buttons[15]?.pressed ?? false;
      const dpadUp = pad.buttons[12]?.pressed ?? false;
      const dpadDown = pad.buttons[13]?.pressed ?? false;

      if (Math.abs(axisX) > GAMEPAD_DEADZONE) {
        moveAxis = Math.max(-1, Math.min(1, axisX));
        this.pointerNormalizedX = null;
        this.setDevice('gamepad');
      } else if (dpadLeft || dpadRight) {
        moveAxis = (dpadRight ? 1 : 0) - (dpadLeft ? 1 : 0);
        this.pointerNormalizedX = null;
        this.setDevice('gamepad');
      }

      const btnJustPressed = (idx: number): boolean => {
        const cur = pad.buttons[idx]?.pressed ?? false;
        const prev = this.prevGamepadButtons[idx] ?? false;
        if (cur) this.setDevice('gamepad');
        return cur && !prev;
      };

      if (btnJustPressed(1) || btnJustPressed(4)) dashPressed = true; // B or LB
      if (btnJustPressed(0) || btnJustPressed(7)) ultimatePressed = true; // A or RT
      if (btnJustPressed(9)) pausePressed = true; // Start
      if ((pad.buttons[8]?.pressed ?? false) && btnJustPressed(3)) debugPressed = true; // Select+Y

      this.processMenuAction('navUp', dpadUp || axisY < -0.5, dt);
      this.processMenuAction('navDown', dpadDown || axisY > 0.5, dt);
      this.processMenuAction('navLeft', dpadLeft || axisX < -0.5, dt);
      this.processMenuAction('navRight', dpadRight || axisX > 0.5, dt);
      if (btnJustPressed(0)) this.menuTriggered.add('confirm');
      if (btnJustPressed(1)) this.menuTriggered.add('cancel');
      if (btnJustPressed(4)) this.menuTriggered.add('tabPrev');
      if (btnJustPressed(5)) this.menuTriggered.add('tabNext');

      this.prevGamepadButtons = pad.buttons.map((b) => b.pressed);
    } else {
      this.prevGamepadButtons = [];
    }

    this.keysJustPressed.clear();

    return {
      moveAxis: Math.max(-1, Math.min(1, moveAxis)),
      pointerTargetX: this.pointerNormalizedX,
      dashPressed,
      ultimatePressed,
      pausePressed,
      debugPressed,
      device: this.activeDevice,
    };
  }

  private processMenuAction(action: MenuAction, held: boolean, dt: number): void {
    if (!held) {
      this.menuHoldTimers.delete(action);
      return;
    }
    const prev = this.menuHoldTimers.get(action);
    if (prev === undefined) {
      this.menuTriggered.add(action);
      this.menuHoldTimers.set(action, 0);
    } else {
      const next = prev + dt;
      if (next >= MENU_REPEAT_DELAY) {
        this.menuTriggered.add(action);
        this.menuHoldTimers.set(action, MENU_REPEAT_DELAY - MENU_REPEAT_RATE);
      } else {
        this.menuHoldTimers.set(action, next);
      }
    }
  }

  consumeMenuAction(action: MenuAction): boolean {
    return this.menuTriggered.has(action);
  }

  getGlyphs(): { move: string; dash: string; ult: string; pause: string; confirm: string; back: string } {
    if (this.activeDevice === 'gamepad') {
      return {
        move: 'L-Stick / D-Pad',
        dash: 'B / LB',
        ult: 'A / RT',
        pause: 'Start',
        confirm: 'A',
        back: 'B',
      };
    }
    if (this.activeDevice === 'pointer') {
      return {
        move: 'Drag L/R',
        dash: 'Shift / K',
        ult: 'Space / J',
        pause: 'Esc',
        confirm: 'Click / Enter',
        back: 'Esc',
      };
    }
    return {
      move: 'A / D or Arrows',
      dash: 'Shift / K',
      ult: 'Space / J',
      pause: 'Esc / P',
      confirm: 'Enter',
      back: 'Esc',
    };
  }

  dispose(): void {
    void this.targetElement;
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('pointercancel', this.onPointerUp);
  }
}
