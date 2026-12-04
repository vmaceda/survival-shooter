import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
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

function buildTrooperBodyGeo(): THREE.BufferGeometry {
  const legL = new THREE.CapsuleGeometry(0.085, 0.24, 4, 6);
  legL.translate(-0.11, 0.2, 0);
  const legR = new THREE.CapsuleGeometry(0.085, 0.24, 4, 6);
  legR.translate(0.11, 0.2, 0);
  const torso = new THREE.BoxGeometry(0.38, 0.42, 0.24);
  torso.translate(0, 0.56, 0);
  const padL = new THREE.BoxGeometry(0.14, 0.16, 0.24);
  padL.translate(-0.24, 0.68, 0);
  const padR = new THREE.BoxGeometry(0.14, 0.16, 0.24);
  padR.translate(0.24, 0.68, 0);
  const pack = new THREE.BoxGeometry(0.26, 0.3, 0.14);
  pack.translate(0, 0.58, 0.17);
  return mergeGeometries([legL, legR, torso, padL, padR, pack])!;
}

function buildTrooperHelmetGeo(): THREE.BufferGeometry {
  const dome = new THREE.SphereGeometry(0.185, 10, 8);
  dome.translate(0, 0.92, 0);
  const brim = new THREE.BoxGeometry(0.32, 0.06, 0.22);
  brim.translate(0, 0.96, -0.07);
  return mergeGeometries([dome, brim])!;
}

function buildTrooperGunGeo(): THREE.BufferGeometry {
  const receiver = new THREE.BoxGeometry(0.1, 0.13, 0.44);
  receiver.translate(0.18, 0.56, -0.24);
  const barrel = new THREE.CylinderGeometry(0.032, 0.032, 0.36, 6);
  barrel.rotateX(Math.PI / 2);
  barrel.translate(0.18, 0.58, -0.56);
  return mergeGeometries([receiver, barrel])!;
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
  private readonly helmetMesh: THREE.InstancedMesh;
  private readonly visorMesh: THREE.InstancedMesh;
  private readonly gunMesh: THREE.InstancedMesh;
  private readonly shieldRing: THREE.Mesh;
  private readonly leadHeroGroup = new THREE.Group();

  private readonly scratchMatrix = new THREE.Matrix4();
  private readonly scratchPos = new THREE.Vector3();
  private readonly scratchScale = new THREE.Vector3();
  private readonly scratchQuat = new THREE.Quaternion();
  private readonly scratchEuler = new THREE.Euler();
  private readonly scratchColor = new THREE.Color();

  private readonly muzzlePositions: THREE.Vector3[] = [];
  private dashDir = 0;
  private bankAngle = 0;
  private time = 0;

  constructor(scene: THREE.Scene, leadColorHex: number) {
    const bodyGeo = buildTrooperBodyGeo();
    const bodyMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.42,
      metalness: 0.25,
    });
    this.bodyMesh = new THREE.InstancedMesh(bodyGeo, bodyMat, MAX_VISUAL_SOLDIERS);
    this.bodyMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.bodyMesh.castShadow = true;
    this.bodyMesh.receiveShadow = true;
    this.bodyMesh.frustumCulled = false;

    const helmetGeo = buildTrooperHelmetGeo();
    const helmetMat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      roughness: 0.35,
      metalness: 0.45,
    });
    this.helmetMesh = new THREE.InstancedMesh(helmetGeo, helmetMat, MAX_VISUAL_SOLDIERS);
    this.helmetMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.helmetMesh.castShadow = true;
    this.helmetMesh.frustumCulled = false;

    const visorGeo = new THREE.BoxGeometry(0.26, 0.095, 0.14);
    visorGeo.translate(0, 0.91, -0.14);
    const visorMat = new THREE.MeshBasicMaterial({ color: leadColorHex });
    this.visorMesh = new THREE.InstancedMesh(visorGeo, visorMat, MAX_VISUAL_SOLDIERS);
    this.visorMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.visorMesh.frustumCulled = false;

    const gunGeo = buildTrooperGunGeo();
    const gunMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.3,
      metalness: 0.75,
    });
    this.gunMesh = new THREE.InstancedMesh(gunGeo, gunMat, MAX_VISUAL_SOLDIERS);
    this.gunMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.gunMesh.castShadow = true;
    this.gunMesh.frustumCulled = false;

    const ringGeo = new THREE.RingGeometry(1.1, 1.35, 32);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.65,
    });
    this.shieldRing = new THREE.Mesh(ringGeo, ringMat);
    this.shieldRing.rotation.x = -Math.PI / 2;
    this.shieldRing.position.set(0, 0.06, this.z);
    this.shieldRing.visible = false;

    scene.add(
      this.bodyMesh,
      this.helmetMesh,
      this.visorMesh,
      this.gunMesh,
      this.shieldRing,
      this.leadHeroGroup,
    );
    this.buildLeadHeroProps('vanguard_rex', leadColorHex);
    for (let i = 0; i < MAX_VISUAL_SOLDIERS; i++) {
      this.muzzlePositions.push(new THREE.Vector3());
    }
    this.updateInstances();
  }

  private buildLeadHeroProps(heroId: string, colorHex: number): void {
    while (this.leadHeroGroup.children.length > 0) {
      this.leadHeroGroup.remove(this.leadHeroGroup.children[0]!);
    }

    const armorMat = new THREE.MeshStandardMaterial({
      color: colorHex,
      roughness: 0.38,
      metalness: 0.35,
    });
    const darkMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.4,
      metalness: 0.65,
    });
    const visorMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });

    // Chunky hero body + oversized slightly crooked helmet
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.56, 0.34), armorMat);
    torso.position.y = 0.62;
    torso.castShadow = true;

    const legs = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.38, 0.28), darkMat);
    legs.position.y = 0.2;
    legs.castShadow = true;

    const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 10), armorMat);
    helmet.position.set(0, 1.08, 0);
    helmet.rotation.z = 0.16; // Comically tilted over one eye
    helmet.castShadow = true;

    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.12, 0.16), visorMat);
    visor.position.set(0, 1.05, -0.2);
    visor.rotation.z = 0.12;

    this.leadHeroGroup.add(legs, torso, helmet, visor);

    // Hero-specific funny props
    if (heroId === 'iron_titan' || heroId === 'iron_brick') {
      // Traffic cone taped to shoulder + chunky riot shield
      const cone = new THREE.Mesh(
        new THREE.ConeGeometry(0.16, 0.42, 10),
        new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.4 }),
      );
      cone.position.set(-0.34, 1.1, 0);
      cone.rotation.z = 0.22;
      const shield = new THREE.Mesh(
        new THREE.BoxGeometry(0.12, 0.85, 0.55),
        new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.5, roughness: 0.35 }),
      );
      shield.position.set(-0.42, 0.62, -0.28);
      shield.rotation.y = 0.45;
      this.leadHeroGroup.add(cone, shield);
    } else if (heroId === 'vanguard_blaze') {
      // Orange fuel tank + marshmallow skewered on bayonet
      const tank = new THREE.Mesh(
        new THREE.CylinderGeometry(0.14, 0.14, 0.45, 8),
        new THREE.MeshStandardMaterial({ color: 0xf97316 }),
      );
      tank.position.set(0, 0.66, 0.25);
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.72, 8), darkMat);
      barrel.rotation.x = Math.PI / 2;
      barrel.position.set(0.25, 0.64, -0.44);
      const marsh = new THREE.Mesh(
        new THREE.CylinderGeometry(0.08, 0.08, 0.14, 8),
        new THREE.MeshStandardMaterial({ color: 0xfffbeb, roughness: 0.8 }),
      );
      marsh.position.set(0.25, 0.72, -0.82);
      this.leadHeroGroup.add(tank, barrel, marsh);
    } else if (heroId === 'dawn_aria') {
      // Espresso-freeze tank with glowing cyan ice block
      const tank = new THREE.Mesh(
        new THREE.BoxGeometry(0.32, 0.42, 0.24),
        new THREE.MeshBasicMaterial({ color: 0x38bdf8 }),
      );
      tank.position.set(0, 0.68, 0.26);
      this.leadHeroGroup.add(tank);
    } else if (heroId === 'dawn_lyra') {
      // Highway exit-sign wings
      const signMat = new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.4 });
      const wingL = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.32, 0.06), signMat);
      wingL.position.set(-0.48, 0.78, 0.22);
      wingL.rotation.z = 0.35;
      const wingR = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.32, 0.06), signMat);
      wingR.position.set(0.48, 0.78, 0.22);
      wingR.rotation.z = -0.35;
      this.leadHeroGroup.add(wingL, wingR);
    } else if (heroId === 'vanguard_mara') {
      // Giant novelty syringe on back
      const syr = new THREE.Mesh(
        new THREE.CylinderGeometry(0.09, 0.09, 0.65, 8),
        new THREE.MeshBasicMaterial({ color: 0xfb7185 }),
      );
      syr.position.set(0, 0.78, 0.26);
      syr.rotation.z = -0.35;
      this.leadHeroGroup.add(syr);
    } else if (heroId === 'iron_nova') {
      // Glowing Wi-Fi router antenna
      const ant = new THREE.Mesh(
        new THREE.CylinderGeometry(0.03, 0.03, 0.55, 6),
        new THREE.MeshBasicMaterial({ color: 0xc084fc }),
      );
      ant.position.set(0.16, 1.15, 0.2);
      this.leadHeroGroup.add(ant);
    } else {
      // Cmdr. Rex / Sniper Kael: absurdly over-engineered triple-scope gun
      const bigGun = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 0.85, 8), darkMat);
      bigGun.rotation.x = Math.PI / 2;
      bigGun.position.set(0.28, 0.62, -0.45);
      const scope = new THREE.Mesh(
        new THREE.CylinderGeometry(0.05, 0.05, 0.3, 6),
        new THREE.MeshBasicMaterial({ color: 0xef4444 }),
      );
      scope.rotation.x = Math.PI / 2;
      scope.position.set(0.28, 0.76, -0.4);
      this.leadHeroGroup.add(bigGun, scope);
    }
  }

  reset(startingSoldiers: number, maxHp: number, leadColorHex: number, leadHeroId = 'vanguard_rex'): void {
    this.x = 0;
    this.bankAngle = 0;
    this.soldierCount = Math.max(1, startingSoldiers);
    this.maxHp = maxHp;
    this.hp = maxHp;
    this.dashCooldown = 0;
    this.dashDuration = 0;
    this.invulnTimer = 0;
    this.ultCharge = 35;
    this.overdriveTimer = 0;
    (this.visorMesh.material as THREE.MeshBasicMaterial).color.setHex(leadColorHex);
    this.buildLeadHeroProps(leadHeroId, leadColorHex);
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

    const prevX = this.x;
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

    const vx = dt > 0 ? (this.x - prevX) / dt : 0;
    const targetBank = Math.max(-0.18, Math.min(0.18, -vx * 0.014));
    this.bankAngle += (targetBank - this.bankAngle) * Math.min(1, dt * 12);

    this.ultCharge = Math.min(100, this.ultCharge + dt * 5.5 * ultChargeMult);
    this.shieldRing.visible = this.invulnTimer > 0 || this.overdriveTimer > 0;
    this.shieldRing.position.set(this.x, 0.08, this.z);
    const heroBob = Math.abs(Math.sin(this.time * 11)) * 0.09;
    this.leadHeroGroup.position.set(this.x, heroBob, this.z - 0.68);
    this.leadHeroGroup.rotation.z = this.bankAngle;
    this.leadHeroGroup.visible = this.soldierCount > 0;
    if (this.overdriveTimer > 0) {
      (this.shieldRing.material as THREE.MeshBasicMaterial).color.setHex(0xfacc15);
      this.shieldRing.scale.setScalar(1 + Math.sin(this.time * 12) * 0.08);
    } else {
      (this.shieldRing.material as THREE.MeshBasicMaterial).color.setHex(0x38bdf8);
      this.shieldRing.scale.setScalar(1);
    }

    this.updateInstances();
  }

  private updateInstances(): void {
    const layout = computeSquadCondense(this.soldierCount, MAX_VISUAL_SOLDIERS);
    const totalVis = layout.visualCount;
    this.bodyMesh.count = totalVis;
    this.helmetMesh.count = totalVis;
    this.visorMesh.count = totalVis;
    this.gunMesh.count = totalVis;

    let idx = 0;
    const cols = Math.min(7, Math.max(1, Math.ceil(Math.sqrt(totalVis))));
    const spacingX = 0.72;
    const spacingZ = 0.68;

    for (let i = 0; i < totalVis; i++) {
      const row = Math.floor(i / cols);
      const col = i % cols;
      const rowCount = Math.min(cols, totalVis - row * cols);
      const offsetX = (col - (rowCount - 1) / 2) * spacingX;
      const offsetZ = row * spacingZ;
      const bob = Math.abs(Math.sin(this.time * 11 + i * 0.85)) * 0.07;

      let scale = 1;
      if (i < layout.commanders) {
        scale = 1.45;
        this.scratchColor.setHex(0xfacc15); // Gold Commander
      } else if (i < layout.commanders + layout.elites) {
        scale = 1.22;
        this.scratchColor.setHex(0x38bdf8); // Cyan Elite
      } else {
        scale = 1.0;
        this.scratchColor.setHex(0x60a5fa); // Tactical Blue Trooper
      }

      const wx = Math.max(-CORRIDOR_HALF_WIDTH + 0.35, Math.min(CORRIDOR_HALF_WIDTH - 0.35, this.x + offsetX));
      const wz = this.z + offsetZ;

      this.scratchEuler.set(0, 0, this.bankAngle);
      this.scratchQuat.setFromEuler(this.scratchEuler);
      this.scratchPos.set(wx, bob, wz);
      this.scratchScale.set(scale, scale, scale);
      this.scratchMatrix.compose(this.scratchPos, this.scratchQuat, this.scratchScale);

      this.bodyMesh.setMatrixAt(idx, this.scratchMatrix);
      this.bodyMesh.setColorAt(idx, this.scratchColor);
      this.helmetMesh.setMatrixAt(idx, this.scratchMatrix);
      this.visorMesh.setMatrixAt(idx, this.scratchMatrix);
      this.gunMesh.setMatrixAt(idx, this.scratchMatrix);

      this.muzzlePositions[idx]?.set(wx + 0.18 * scale, 0.58 * scale + bob, wz - 0.72 * scale);
      idx++;
    }

    this.bodyMesh.instanceMatrix.needsUpdate = true;
    if (this.bodyMesh.instanceColor) this.bodyMesh.instanceColor.needsUpdate = true;
    this.helmetMesh.instanceMatrix.needsUpdate = true;
    this.visorMesh.instanceMatrix.needsUpdate = true;
    this.gunMesh.instanceMatrix.needsUpdate = true;
  }

  getLayout(): SquadCondenseLayout {
    return computeSquadCondense(this.soldierCount, MAX_VISUAL_SOLDIERS);
  }

  getMuzzlePosition(index: number): THREE.Vector3 {
    return this.muzzlePositions[index] ?? this.muzzlePositions[0]!;
  }
}
