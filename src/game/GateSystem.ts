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
  headerMat: THREE.MeshBasicMaterial;
  hitFlash: number;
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
    const pillarGeo = new THREE.BoxGeometry(0.28, 2.85, 0.36);
    const pillarMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      metalness: 0.75,
      roughness: 0.3,
    });
    const leftPillar = new THREE.Mesh(pillarGeo, pillarMat);
    leftPillar.position.set(-width * 0.5 + 0.14, 1.42, 0);
    leftPillar.castShadow = true;
    const rightPillar = new THREE.Mesh(pillarGeo, pillarMat);
    rightPillar.position.set(width * 0.5 - 0.14, 1.42, 0);
    rightPillar.castShadow = true;

    const headerGeo = new THREE.BoxGeometry(width + 0.1, 0.24, 0.38);
    const headerMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
    const headerBar = new THREE.Mesh(headerGeo, headerMat);
    headerBar.position.set(0, 2.82, 0);

    const frameGeo = new THREE.PlaneGeometry(width - 0.32, 2.65);
    const frameMat = new THREE.MeshStandardMaterial({
      color: 0x2563eb,
      emissive: 0x1d4ed8,
      emissiveIntensity: 0.85,
      transparent: true,
      opacity: 0.52,
      side: THREE.DoubleSide,
    });
    const frameMesh = new THREE.Mesh(frameGeo, frameMat);
    frameMesh.position.y = 1.38;
    group.add(leftPillar, rightPillar, headerBar, frameMesh);

    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 256;
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    const spriteMat = new THREE.SpriteMaterial({ map: tex, transparent: true });
    const sprite = new THREE.Sprite(spriteMat);
    sprite.scale.set(3.8, 1.9, 1);
    sprite.position.set(0, 1.5, 0.26);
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
      headerMat,
      hitFlash: 0,
    };

    this.redrawGateVisuals(entity);
    this.scene.add(group);
    this.gates.push(entity);
  }

  redrawGateVisuals(gate: GateEntity): void {
    const isPositive = gate.kind === 'weapon' || gate.op === '+' || gate.op === '×';
    const buffHex = this.colorblindMode ? 0x0284c7 : 0x2563eb;
    const hazardHex = this.colorblindMode ? 0xea580c : 0xdc2626;
    const activeHex = gate.kind === 'weapon' ? 0x8b5cf6 : isPositive ? buffHex : hazardHex;
    const mat = gate.frameMesh.material as THREE.MeshStandardMaterial;
    mat.color.setHex(activeHex);
    mat.emissive.setHex(activeHex);
    gate.headerMat.color.setHex(gate.kind === 'weapon' ? 0xc084fc : isPositive ? 0x38bdf8 : 0xfb7185);

    const ctx = gate.labelCanvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, 512, 256);

    // Glossy rounded pill badge
    const x = 24;
    const y = 32;
    const w = 464;
    const h = 192;
    const r = 34;

    ctx.save();
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    const bgGrad = ctx.createLinearGradient(0, y, 0, y + h);
    if (gate.kind === 'weapon') {
      bgGrad.addColorStop(0, 'rgba(91, 33, 182, 0.94)');
      bgGrad.addColorStop(1, 'rgba(46, 16, 101, 0.94)');
    } else if (isPositive) {
      bgGrad.addColorStop(0, this.colorblindMode ? 'rgba(3, 105, 161, 0.94)' : 'rgba(29, 78, 216, 0.94)');
      bgGrad.addColorStop(1, 'rgba(15, 23, 42, 0.94)');
    } else {
      bgGrad.addColorStop(0, this.colorblindMode ? 'rgba(194, 65, 12, 0.94)' : 'rgba(185, 28, 28, 0.94)');
      bgGrad.addColorStop(1, 'rgba(69, 10, 10, 0.94)');
    }
    ctx.fillStyle = bgGrad;
    ctx.fill();

    ctx.lineWidth = 8;
    ctx.strokeStyle = gate.kind === 'weapon' ? '#e9d5ff' : isPositive ? '#7dd3fc' : '#fca5a5';
    ctx.stroke();

    // Top specular highlight strip
    ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.beginPath();
    ctx.roundRect(x + 10, y + 8, w - 20, 44, 20);
    ctx.fill();

    ctx.shadowColor = 'rgba(0, 0, 0, 0.65)';
    ctx.shadowBlur = 10;
    ctx.shadowOffsetY = 4;
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 76px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    if (gate.kind === 'weapon' && gate.weaponType) {
      ctx.font = '900 60px system-ui, -apple-system, sans-serif';
      ctx.fillText(`★ ${gate.weaponType.toUpperCase()}`, 256, 130);
    } else {
      const icon = isPositive ? '▲' : '▼';
      ctx.fillText(`${icon} ${gate.op}${gate.value}`, 256, 130);
    }
    ctx.restore();
    gate.labelTex.needsUpdate = true;
  }

  onGateShot(gate: GateEntity): boolean {
    if (gate.kind !== 'math') return false;
    const res = evaluateGateHit(gate.op, gate.value, 1);
    gate.op = res.op;
    gate.value = res.value;
    gate.hitFlash = 0.14;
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

      if (g.hitFlash > 0) {
        g.hitFlash = Math.max(0, g.hitFlash - dt);
        const pop = 1 + (g.hitFlash / 0.14) * 0.08;
        g.labelSprite.scale.set(3.8 * pop, 1.9 * pop, 1);
      }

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
