import * as THREE from 'three';
import { CORRIDOR_HALF_WIDTH, SQUAD_Z } from './World.ts';

export const MAX_VISUAL_SOLDIERS = 48;

export interface SquadCondenseLayout {
  commanders: number; // 50x power each
  elites: number;     // 10x power each
  basics: number;     // 1x power each
  totalPowerCount: number;
  visualCount: number;
}

/**
 * Pure math helper for condensing large squad counts into a capped
 * number of visual instances (<= MAX_VISUAL_SOLDIERS) without losing DPS.
 */
export function computeSquadCondense(
  rawCount: number,
  maxVisual: number = MAX_VISUAL_SOLDIERS,
): SquadCondenseLayout {
  const safeCount = Math.max(0, Math.floor(rawCount));
  if (safeCount <= maxVisual) {
    return {
      commanders: 0,
      elites: 0,
      basics: safeCount,
      totalPowerCount: safeCount,
      visualCount: safeCount,
    };
  }
  let remaining = safeCount;
  let commanders = 0;
  let elites = 0;

  while (remaining > maxVisual && commanders < 12) {
    if (remaining >= 50) {
      commanders++;
      remaining -= 49; // 50 soldiers -> 1 commander (-50 + 1 slot)
    } else {
      break;
    }
  }
  while (commanders + elites + remaining > maxVisual && remaining >= 10) {
    elites++;
    remaining -= 9; // 10 soldiers -> 1 elite
  }

  const basics = Math.max(0, Math.min(maxVisual - commanders - elites, remaining));
  return {
    commanders,
    elites,
    basics,
    totalPowerCount: safeCount,
    visualCount: commanders + elites + basics,
  };
}

export class SquadManager {
  public x = 0;
  public readonly z = SQUAD_Z;
  public soldierCount = 1;
  public hp = 100;
  public maxHp = 100;

  public dashCooldown = 0;
  public dashDuration = 0;
  public invulnTimer = 0;
  public ultCharge = 0; // 0..100
  public overdriveTimer = 0;

  private readonly bodyMesh: THREE.InstancedMesh;
  private readonly visorMesh: THREE.InstancedMesh;
  private readonly shieldRing: THREE.Mesh;
  private readonly scratchMatrix = new THREE.Matrix4();
  private readonly scratchPos = new THREE.Vector3();
  private readonly scratchScale = new THREE.Vector3();
  private readonly scratchQuat = new THREE.Quaternion();
  private readonly scratchColor = new THREE.Color();

  private readonly muzzlePositions: THREE.Vector3[] = [];
  private dashDir = 0;
  private time = 0;

  constructor(scene: THREE.Scene, leadColorHex: number) {
    const bodyGeo = new THREE.BoxGeometry(0.46, 0.85, 0.46);
    const bodyMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.45 });
    this.bodyMesh = new THREE.InstancedMesh(bodyGeo, bodyMat, MAX_VISUAL_SOLDIERS);
    this.bodyMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.bodyMesh.frustumCulled = false;

    const visorGeo = new THREE.BoxGeometry(0.36, 0.16, 0.2);
    const visorMat = new THREE.MeshBasicMaterial({ color: leadColorHex });
    this.visorMesh = new THREE.InstancedMesh(visorGeo, visorMat, MAX_VISUAL_SOLDIERS);
    this.visorMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.visorMesh.frustumCulled = false;

    const ringGeo = new THREE.RingGeometry(0.95, 1.15, 24);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.55,
    });
    this.shieldRing = new THREE.Mesh(ringGeo, ringMat);
    this.shieldRing.rotation.x = -Math.PI / 2;
    this.shieldRing.position.set(0, 0.06, this.z);
    this.shieldRing.visible = false;

    scene.add(this.bodyMesh, this.visorMesh, this.shieldRing);
    for (let i = 0; i < MAX_VISUAL_SOLDIERS; i++) {
      this.muzzlePositions.push(new THREE.Vector3());
    }
    this.updateInstances();
  }

  reset(startingSoldiers: number, maxHp: number, leadColorHex: number): void {
    this.x = 0;
    this.soldierCount = Math.max(1, startingSoldiers);
    this.maxHp = maxHp;
    this.hp = maxHp;
    this.dashCooldown = 0;
    this.dashDuration = 0;
    this.invulnTimer = 0;
    this.ultCharge = 35;
    this.overdriveTimer = 0;
    (this.visorMesh.material as THREE.MeshBasicMaterial).color.setHex(leadColorHex);
    this.updateInstances();
  }

  applyMathGate(op: '+' | '-' | '×' | '÷', value: number): void {
    if (op === '+') {
      this.soldierCount = Math.min(5000, this.soldierCount + value);
    } else if (op === '-') {
      this.soldierCount = Math.max(0, this.soldierCount - value);
    } else if (op === '×') {
      this.soldierCount = Math.min(5000, Math.max(1, Math.floor(this.soldierCount * value)));
    } else if (op === '÷') {
      this.soldierCount = Math.max(1, Math.floor(this.soldierCount / Math.max(1, value)));
    }
    if (this.soldierCount <= 0) {
      this.hp = 0;
    }
  }

  takeDamage(amount: number): boolean {
    if (this.invulnTimer > 0) return false;
    this.hp -= amount;
    if (this.hp <= 0) {
      if (this.soldierCount > 1) {
        const lost = Math.max(1, Math.ceil(this.soldierCount * 0.15));
        this.soldierCount = Math.max(0, this.soldierCount - lost);
        this.hp = this.soldierCount > 0 ? this.maxHp * 0.6 : 0;
        this.invulnTimer = 0.45;
      } else {
        this.soldierCount = 0;
        this.hp = 0;
      }
    }
    return true;
  }

  triggerDash(moveAxis: number, cooldownMult: number): boolean {
    if (this.dashCooldown > 0) return false;
    this.dashDuration = 0.18;
    this.invulnTimer = Math.max(this.invulnTimer, 0.28);
    this.dashCooldown = 2.4 * cooldownMult;
    this.dashDir = moveAxis !== 0 ? Math.sign(moveAxis) : this.x >= 0 ? -1 : 1;
    return true;
  }

  update(
    dt: number,
    moveAxis: number,
    pointerTargetX: number | null,
    ultChargeMult: number,
  ): void {
    this.time += dt;
    if (this.dashCooldown > 0) this.dashCooldown = Math.max(0, this.dashCooldown - dt);
    if (this.invulnTimer > 0) this.invulnTimer = Math.max(0, this.invulnTimer - dt);
    if (this.overdriveTimer > 0) this.overdriveTimer = Math.max(0, this.overdriveTimer - dt);

    const maxX = CORRIDOR_HALF_WIDTH - 0.75;
    if (this.dashDuration > 0) {
      this.dashDuration = Math.max(0, this.dashDuration - dt);
      this.x += this.dashDir * 22 * dt;
    } else if (pointerTargetX !== null && moveAxis === 0) {
      const desired = pointerTargetX * maxX;
      const diff = desired - this.x;
      const step = Math.sign(diff) * Math.min(Math.abs(diff), 16 * dt);
      this.x += step;
    } else {
      this.x += moveAxis * 11.5 * dt;
    }
    this.x = Math.max(-maxX, Math.min(maxX, this.x));

    this.ultCharge = Math.min(100, this.ultCharge + dt * 5.5 * ultChargeMult);
    this.shieldRing.visible = this.invulnTimer > 0;
    this.shieldRing.position.set(this.x, 0.08, this.z);

    this.updateInstances();
  }

  private updateInstances(): void {
    const layout = computeSquadCondense(this.soldierCount, MAX_VISUAL_SOLDIERS);
    const totalVis = layout.visualCount;
    this.bodyMesh.count = totalVis;
    this.visorMesh.count = totalVis;

    let idx = 0;
    const cols = Math.min(7, Math.max(1, Math.ceil(Math.sqrt(totalVis))));
    const spacingX = 0.68;
    const spacingZ = 0.65;

    for (let i = 0; i < totalVis; i++) {
      const row = Math.floor(i / cols);
      const col = i % cols;
      const rowCount = Math.min(cols, totalVis - row * cols);
      const offsetX = (col - (rowCount - 1) / 2) * spacingX;
      const offsetZ = row * spacingZ;
      const bob = Math.sin(this.time * 10 + i * 0.7) * 0.04;

      let scale = 1;
      if (i < layout.commanders) {
        scale = 1.48;
        this.scratchColor.setHex(0xfacc15); // Gold Commander
      } else if (i < layout.commanders + layout.elites) {
        scale = 1.24;
        this.scratchColor.setHex(0x38bdf8); // Cyan Elite
      } else {
        scale = 1.0;
        this.scratchColor.setHex(0x94a3b8); // Steel Trooper
      }

      const wx = Math.max(-CORRIDOR_HALF_WIDTH + 0.35, Math.min(CORRIDOR_HALF_WIDTH - 0.35, this.x + offsetX));
      const wz = this.z + offsetZ;

      this.scratchPos.set(wx, 0.43 * scale + bob, wz);
      this.scratchScale.set(scale, scale, scale);
      this.scratchMatrix.compose(this.scratchPos, this.scratchQuat, this.scratchScale);
      this.bodyMesh.setMatrixAt(idx, this.scratchMatrix);
      this.bodyMesh.setColorAt(idx, this.scratchColor);

      this.scratchPos.set(wx, 0.72 * scale + bob, wz - 0.18 * scale);
      this.scratchMatrix.compose(this.scratchPos, this.scratchQuat, this.scratchScale);
      this.visorMesh.setMatrixAt(idx, this.scratchMatrix);

      this.muzzlePositions[idx]?.set(wx, 0.55 * scale, wz - 0.35);
      idx++;
    }

    this.bodyMesh.instanceMatrix.needsUpdate = true;
    if (this.bodyMesh.instanceColor) this.bodyMesh.instanceColor.needsUpdate = true;
    this.visorMesh.instanceMatrix.needsUpdate = true;
  }

  getLayout(): SquadCondenseLayout {
    return computeSquadCondense(this.soldierCount, MAX_VISUAL_SOLDIERS);
  }

  getMuzzlePosition(index: number): THREE.Vector3 {
    return this.muzzlePositions[index] ?? this.muzzlePositions[0]!;
  }
}
