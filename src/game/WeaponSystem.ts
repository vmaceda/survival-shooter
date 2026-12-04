import * as THREE from 'three';
import { ObjectPool } from '../core/ObjectPool.ts';
import type { AudioEngine } from '../core/AudioEngine.ts';
import type { SquadManager } from './SquadManager.ts';

export type WeaponType = 'rifle' | 'shotgun' | 'minigun' | 'laser' | 'rocket';

export interface Projectile {
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  damage: number;
  pierce: number;
  aoeRadius: number;
  life: number;
  colorHex: number;
}

export const MAX_PROJECTILES = 1200;

export class WeaponSystem {
  public currentWeapon: WeaponType = 'rifle';
  public weaponTimer = 0;

  public readonly pool: ObjectPool<Projectile>;
  private readonly mesh: THREE.InstancedMesh;
  private readonly scratchMatrix = new THREE.Matrix4();
  private readonly scratchPos = new THREE.Vector3();
  private readonly scratchScale = new THREE.Vector3(1, 1, 1);
  private readonly scratchQuat = new THREE.Quaternion();
  private readonly scratchColor = new THREE.Color();

  private fireCooldown = 0;

  constructor(scene: THREE.Scene) {
    this.pool = new ObjectPool<Projectile>(
      MAX_PROJECTILES,
      () => ({
        x: 0,
        y: 0.55,
        z: 0,
        vx: 0,
        vz: -36,
        damage: 10,
        pierce: 1,
        aoeRadius: 0,
        life: 0,
        colorHex: 0xfef08a,
      }),
    );

    const geo = new THREE.CapsuleGeometry(0.065, 0.52, 4, 6);
    geo.rotateX(Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.mesh = new THREE.InstancedMesh(geo, mat, MAX_PROJECTILES);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    scene.add(this.mesh);
  }

  setWeapon(type: WeaponType, duration = 12): void {
    this.currentWeapon = type;
    this.weaponTimer = type === 'rifle' ? 0 : duration;
  }

  reset(): void {
    this.currentWeapon = 'rifle';
    this.weaponTimer = 0;
    this.fireCooldown = 0;
    this.pool.releaseAll();
    this.mesh.count = 0;
  }

  update(
    dt: number,
    squad: SquadManager,
    baseDps: number,
    fireRateMult: number,
    critChance: number,
    aoeMult: number,
    hasTargets: boolean,
    audio: AudioEngine,
    onMuzzleFire?: (x: number, y: number, z: number, colorHex: number) => void,
  ): void {
    if (this.weaponTimer > 0) {
      this.weaponTimer -= dt;
      if (this.weaponTimer <= 0) {
        this.currentWeapon = 'rifle';
      }
    }

    this.fireCooldown -= dt;
    if (hasTargets && this.fireCooldown <= 0 && squad.soldierCount > 0) {
      const overdrive = squad.overdriveTimer > 0 ? 2.8 : 1;
      const effectiveRate = fireRateMult * overdrive;

      let interval = 0.22;
      let speed = 38;
      let dmgScale = 1;
      let pellets = 1;
      let spread = 0;
      let pierce = 1;
      let aoe = 0;
      let color = 0xfef08a;

      switch (this.currentWeapon) {
        case 'shotgun':
          interval = 0.42;
          pellets = 5;
          spread = 0.28;
          dmgScale = 0.55;
          color = 0xfb923c;
          audio.play('shoot_shotgun');
          break;
        case 'minigun':
          interval = 0.085;
          spread = 0.08;
          dmgScale = 0.52;
          color = 0xfacc15;
          audio.play('shoot_minigun');
          break;
        case 'laser':
          interval = 0.26;
          speed = 54;
          pierce = 5;
          dmgScale = 1.45;
          color = 0x38bdf8;
          audio.play('shoot_laser');
          break;
        case 'rocket':
          interval = 0.55;
          speed = 28;
          aoe = 3.2 * aoeMult;
          dmgScale = 2.6;
          color = 0xf43f5e;
          audio.play('shoot_rocket');
          break;
        default:
          audio.play('shoot_rifle');
          break;
      }

      this.fireCooldown = interval / effectiveRate;
      const layout = squad.getLayout();
      const totalPower = Math.max(1, layout.totalPowerCount);
      const visCount = Math.max(1, layout.visualCount);
      const powerPerShot = totalPower / Math.min(visCount, 14);
      const emitters = Math.min(visCount, 14);

      for (let e = 0; e < emitters; e++) {
        const muzzle = squad.getMuzzlePosition(Math.floor((e / emitters) * visCount));
        if (onMuzzleFire && e < 6) {
          onMuzzleFire(muzzle.x, muzzle.y, muzzle.z, color);
        }
        for (let p = 0; p < pellets; p++) {
          const slot = this.pool.acquire();
          if (!slot) break;
          const isCrit = Math.random() < critChance;
          const angle = pellets > 1 ? ((p / (pellets - 1)) - 0.5) * spread : (Math.random() - 0.5) * spread;
          const proj = slot.item;
          proj.x = muzzle.x;
          proj.y = muzzle.y;
          proj.z = muzzle.z;
          proj.vx = Math.sin(angle) * speed;
          proj.vz = -Math.cos(angle) * speed;
          proj.damage = baseDps * dmgScale * powerPerShot * (isCrit ? 2 : 1) * interval;
          proj.pierce = pierce;
          proj.aoeRadius = aoe;
          proj.life = 1.85;
          proj.colorHex = isCrit ? 0x22d3ee : color;
        }
      }
    }

    // Advance active projectiles
    let renderIdx = 0;
    this.pool.forEachActive((proj, idx) => {
      proj.x += proj.vx * dt;
      proj.z += proj.vz * dt;
      proj.life -= dt;
      if (proj.life <= 0 || proj.z < -68) {
        this.pool.release(idx);
        return;
      }
      this.scratchPos.set(proj.x, proj.y, proj.z);
      this.scratchScale.set(
        proj.aoeRadius > 0 ? 1.8 : 1,
        proj.aoeRadius > 0 ? 1.8 : 1,
        proj.pierce > 1 ? 2.2 : 1,
      );
      this.scratchMatrix.compose(this.scratchPos, this.scratchQuat, this.scratchScale);
      this.mesh.setMatrixAt(renderIdx, this.scratchMatrix);
      this.scratchColor.setHex(proj.colorHex);
      this.mesh.setColorAt(renderIdx, this.scratchColor);
      renderIdx++;
    });

    this.mesh.count = renderIdx;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }
}
