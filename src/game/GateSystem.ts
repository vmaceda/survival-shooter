import * as THREE from 'three';
import { CORRIDOR_HALF_WIDTH, SPAWN_Z, SQUAD_Z } from './World.ts';
import type { WeaponType } from './WeaponSystem.ts';

export type GateKind = 'math' | 'weapon';
export type MathOp = '+' | '-' | '×' | '÷';

export interface GateEntity {
  id: number;
  kind: GateKind;
  op: MathOp;
  value: number;
  weaponType?: WeaponType;
  x: number;
  z: number;
  width: number;
  triggered: boolean;
  mesh: THREE.Group;
  frameMesh: THREE.Mesh;
  labelSprite: THREE.Sprite;
  labelCanvas: HTMLCanvasElement;
  labelTex: THREE.CanvasTexture;
}

export function evaluateGateHit(
  op: MathOp,
  value: number,
  hitPoints: number = 1,
): { op: MathOp; value: number; flippedToPositive: boolean } {
  if (op === '-') {
    const next = value - hitPoints;
    if (next <= 0) {
      return { op: '+', value: Math.abs(next) + 1, flippedToPositive: true };
    }
    return { op: '-', value: next, flippedToPositive: false };
  }
  if (op === '+') {
    return { op: '+', value: value + hitPoints, flippedToPositive: false };
  }
  if (op === '÷' && hitPoints >= 3) {
    return { op: '×', value: 2, flippedToPositive: true };
  }
  return { op, value, flippedToPositive: false };
}

export class GateSystem {
  public readonly gates: GateEntity[] = [];
  private nextId = 1;
  private colorblindMode = false;

  constructor(private readonly scene: THREE.Scene) {}

  setColorblindMode(enabled: boolean): void {
    if (this.colorblindMode === enabled) return;
    this.colorblindMode = enabled;
    for (const g of this.gates) {
      this.redrawGateVisuals(g);
    }
  }

  spawnGatePair(calibrationBonus: number, allowWeaponGate: boolean): void {
    const laneLeft = -CORRIDOR_HALF_WIDTH * 0.5;
    const laneRight = CORRIDOR_HALF_WIDTH * 0.5;

    const leftIsWeapon = allowWeaponGate && Math.random() < 0.32;
    this.createGate(laneLeft, SPAWN_Z, leftIsWeapon, calibrationBonus);
    this.createGate(laneRight, SPAWN_Z, false, calibrationBonus);
  }

  private createGate(x: number, z: number, isWeapon: boolean, calibrationBonus: number): void {
    const group = new THREE.Group();
    group.position.set(x, 0, z);

    const width = CORRIDOR_HALF_WIDTH - 0.5;
    const frameGeo = new THREE.BoxGeometry(width, 2.5, 0.25);
    const frameMat = new THREE.MeshStandardMaterial({
      color: 0x2563eb,
      transparent: true,
      opacity: 0.68,
    });
    const frameMesh = new THREE.Mesh(frameGeo, frameMat);
    frameMesh.position.y = 1.25;
    group.add(frameMesh);

    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 128;
    const tex = new THREE.CanvasTexture(canvas);
    const spriteMat = new THREE.SpriteMaterial({ map: tex, transparent: true });
    const sprite = new THREE.Sprite(spriteMat);
    sprite.scale.set(3.4, 1.7, 1);
    sprite.position.set(0, 1.45, 0.22);
    group.add(sprite);

    let op: MathOp = '+';
    let value = 3;
    let weaponType: WeaponType | undefined;

    if (isWeapon) {
      const choices: WeaponType[] = ['shotgun', 'minigun', 'laser', 'rocket'];
      weaponType = choices[Math.floor(Math.random() * choices.length)]!;
    } else {
      const roll = Math.random();
      if (roll < 0.45) {
        op = '-';
        value = Math.max(1, 2 + Math.floor(Math.random() * 5) - calibrationBonus);
      } else if (roll < 0.8) {
        op = '+';
        value = 2 + Math.floor(Math.random() * 5) + calibrationBonus;
      } else {
        op = '×';
        value = 2;
      }
    }

    const entity: GateEntity = {
      id: this.nextId++,
      kind: isWeapon ? 'weapon' : 'math',
      op,
      value,
      weaponType,
      x,
      z,
      width,
      triggered: false,
      mesh: group,
      frameMesh,
      labelSprite: sprite,
      labelCanvas: canvas,
      labelTex: tex,
    };

    this.redrawGateVisuals(entity);
    this.scene.add(group);
    this.gates.push(entity);
  }

  redrawGateVisuals(gate: GateEntity): void {
    const isPositive = gate.kind === 'weapon' || gate.op === '+' || gate.op === '×';
    const buffHex = this.colorblindMode ? 0x0284c7 : 0x2563eb;
    const hazardHex = this.colorblindMode ? 0xea580c : 0xdc2626;
    const mat = gate.frameMesh.material as THREE.MeshStandardMaterial;
    mat.color.setHex(gate.kind === 'weapon' ? 0x7c3aed : isPositive ? buffHex : hazardHex);

    const ctx = gate.labelCanvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, 256, 128);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
    ctx.fillRect(8, 12, 240, 104);
    ctx.strokeStyle = isPositive ? '#38bdf8' : '#fb923c';
    ctx.lineWidth = 6;
    ctx.strokeRect(8, 12, 240, 104);

    // Colorblind-safe pattern/icon cue
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 42px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    if (gate.kind === 'weapon' && gate.weaponType) {
      ctx.fillText(`★ ${gate.weaponType.toUpperCase()}`, 128, 64);
    } else {
      const icon = isPositive ? '▲' : '▼';
      ctx.fillText(`${icon} ${gate.op}${gate.value}`, 128, 64);
    }
    gate.labelTex.needsUpdate = true;
  }

  onGateShot(gate: GateEntity): boolean {
    if (gate.kind !== 'math') return false;
    const res = evaluateGateHit(gate.op, gate.value, 1);
    gate.op = res.op;
    gate.value = res.value;
    this.redrawGateVisuals(gate);
    return res.flippedToPositive;
  }

  update(
    dt: number,
    scrollSpeed: number,
    squadX: number,
    onTrigger: (gate: GateEntity) => void,
  ): void {
    for (let i = this.gates.length - 1; i >= 0; i--) {
      const g = this.gates[i]!;
      g.z += scrollSpeed * dt;
      g.mesh.position.z = g.z;

      if (!g.triggered && Math.abs(g.z - SQUAD_Z) < 0.7 && Math.abs(squadX - g.x) < g.width * 0.5) {
        g.triggered = true;
        onTrigger(g);
        this.removeGateAt(i);
        continue;
      }

      if (g.z > SQUAD_Z + 5) {
        this.removeGateAt(i);
      }
    }
  }

  private removeGateAt(index: number): void {
    const g = this.gates[index];
    if (!g) return;
    this.scene.remove(g.mesh);
    g.labelTex.dispose();
    this.gates.splice(index, 1);
  }

  reset(): void {
    while (this.gates.length > 0) {
      this.removeGateAt(this.gates.length - 1);
    }
  }
}
