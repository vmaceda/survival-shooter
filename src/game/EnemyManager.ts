import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { ObjectPool } from '../core/ObjectPool.ts';
import { CORRIDOR_HALF_WIDTH, SPAWN_Z, SQUAD_Z } from './World.ts';

function buildZombieBodyGeo(): THREE.BufferGeometry {
  const legL = new THREE.CapsuleGeometry(0.085, 0.25, 4, 5);
  legL.translate(-0.12, 0.21, 0);
  const legR = new THREE.CapsuleGeometry(0.085, 0.25, 4, 5);
  legR.translate(0.12, 0.21, 0);
  const torso = new THREE.BoxGeometry(0.4, 0.48, 0.26);
  torso.rotateX(0.14);
  torso.translate(0, 0.62, 0.02);
  const head = new THREE.SphereGeometry(0.19, 8, 7);
  head.translate(0, 0.99, 0.08);
  const armL = new THREE.BoxGeometry(0.12, 0.12, 0.44);
  armL.translate(-0.26, 0.74, 0.24);
  const armR = new THREE.BoxGeometry(0.12, 0.12, 0.44);
  armR.translate(0.26, 0.74, 0.24);
  return mergeGeometries([legL, legR, torso, head, armL, armR])!;
}

function buildZombieEyesGeo(): THREE.BufferGeometry {
  // Goofy asymmetrical eyes (cross-eyed comic look)
  const eyeL = new THREE.BoxGeometry(0.075, 0.06, 0.06);
  eyeL.translate(-0.065, 1.02, 0.24);
  const eyeR = new THREE.BoxGeometry(0.055, 0.045, 0.06);
  eyeR.translate(0.075, 0.98, 0.24);
  return mergeGeometries([eyeL, eyeR])!;
}

function buildZombiePropGeo(): THREE.BufferGeometry {
  // Crooked tie on chest + headband/goggle band on forehead
  const tie = new THREE.BoxGeometry(0.09, 0.28, 0.04);
  tie.rotateZ(0.22);
  tie.translate(0.02, 0.62, 0.16);
  const band = new THREE.BoxGeometry(0.4, 0.07, 0.4);
  band.translate(0, 1.07, 0.08);
  return mergeGeometries([tie, band])!;
}

export type ZombieKind = 'shambler' | 'runner' | 'brute' | 'spitter';

export interface ZombieEntity {
  kind: ZombieKind;
  x: number;
  z: number;
  vx: number;
  vz: number;
  hp: number;
  maxHp: number;
  radius: number;
  damage: number;
  freezeTimer: number;
  spitCooldown: number;
  phase: number;
}

export interface AcidPool {
  x: number;
  z: number;
  radius: number;
  life: number;
  mesh: THREE.Mesh;
}

export const MAX_ZOMBIES = 700;

/**
 * Lightweight 2D spatial hash grid for O(1) average-case collision queries
 * with zero per-query heap allocations.
 */
export class SpatialGrid {
  private readonly cellSize: number;
  private readonly buckets = new Map<number, number[]>();

  constructor(cellSize = 2.0) {
    this.cellSize = cellSize;
  }

  private hash(cx: number, cz: number): number {
    return ((cx + 512) << 12) ^ (cz + 512);
  }

  clear(): void {
    for (const arr of this.buckets.values()) {
      arr.length = 0;
    }
  }

  insert(x: number, z: number, entityIndex: number): void {
    const cx = Math.floor(x / this.cellSize);
    const cz = Math.floor(z / this.cellSize);
    const key = this.hash(cx, cz);
    let list = this.buckets.get(key);
    if (!list) {
      list = [];
      this.buckets.set(key, list);
    }
    list.push(entityIndex);
  }

  queryNeighbors(x: number, z: number, radius: number, outIndices: number[]): void {
    outIndices.length = 0;
    const minCx = Math.floor((x - radius) / this.cellSize);
    const maxCx = Math.floor((x + radius) / this.cellSize);
    const minCz = Math.floor((z - radius) / this.cellSize);
    const maxCz = Math.floor((z + radius) / this.cellSize);

    for (let cx = minCx; cx <= maxCx; cx++) {
      for (let cz = minCz; cz <= maxCz; cz++) {
        const list = this.buckets.get(this.hash(cx, cz));
        if (!list) continue;
        for (let i = 0; i < list.length; i++) {
          outIndices.push(list[i]!);
        }
      }
    }
  }
}

export class EnemyManager {
  public readonly pool: ObjectPool<ZombieEntity>;
  public readonly grid = new SpatialGrid(2.0);
  public readonly acidPools: AcidPool[] = [];

  private readonly mesh: THREE.InstancedMesh;
  private readonly eyeMesh: THREE.InstancedMesh;
  private readonly propMesh: THREE.InstancedMesh;
  private readonly scratchMatrix = new THREE.Matrix4();
  private readonly scratchPos = new THREE.Vector3();
  private readonly scratchScale = new THREE.Vector3();
  private readonly scratchQuat = new THREE.Quaternion();
  private readonly scratchEuler = new THREE.Euler();
  private readonly scratchColor = new THREE.Color();
  private readonly acidGeo = new THREE.CircleGeometry(1.15, 16);
  private readonly acidMat = new THREE.MeshBasicMaterial({
    color: 0x84cc16,
    transparent: true,
    opacity: 0.65,
    side: THREE.DoubleSide,
  });

  public killsThisRun = 0;

  constructor(private readonly scene: THREE.Scene) {
    this.pool = new ObjectPool<ZombieEntity>(MAX_ZOMBIES, () => ({
      kind: 'shambler',
      x: 0,
      z: 0,
      vx: 0,
      vz: 4,
      hp: 20,
      maxHp: 20,
      radius: 0.5,
      damage: 12,
      freezeTimer: 0,
      spitCooldown: 0,
      phase: 0,
    }));

    const geo = buildZombieBodyGeo();
    const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.55, metalness: 0.1 });
    this.mesh = new THREE.InstancedMesh(geo, mat, MAX_ZOMBIES);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;

    const eyeGeo = buildZombieEyesGeo();
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
    this.eyeMesh = new THREE.InstancedMesh(eyeGeo, eyeMat, MAX_ZOMBIES);
    this.eyeMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.eyeMesh.frustumCulled = false;
    this.eyeMesh.count = 0;

    const propGeo = buildZombiePropGeo();
    const propMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4 });
    this.propMesh = new THREE.InstancedMesh(propGeo, propMat, MAX_ZOMBIES);
    this.propMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.propMesh.frustumCulled = false;
    this.propMesh.count = 0;

    scene.add(this.mesh, this.eyeMesh, this.propMesh);
  }

  spawnZombie(kind: ZombieKind, hpScale = 1, x?: number, z = SPAWN_Z): boolean {
    const slot = this.pool.acquire();
    if (!slot) return false;
    const zmb = slot.item;
    zmb.kind = kind;
    zmb.x = x ?? (Math.random() * 2 - 1) * (CORRIDOR_HALF_WIDTH - 0.8);
    zmb.z = z;
    zmb.vx = 0;
    zmb.freezeTimer = 0;
    zmb.phase = Math.random() * Math.PI * 2;
    zmb.spitCooldown = 2.5 + Math.random() * 2;

    switch (kind) {
      case 'runner':
        zmb.vz = 7.4;
        zmb.maxHp = 16 * hpScale;
        zmb.radius = 0.45;
        zmb.damage = 14;
        break;
      case 'brute':
        zmb.vz = 3.2;
        zmb.maxHp = 95 * hpScale;
        zmb.radius = 0.85;
        zmb.damage = 28;
        break;
      case 'spitter':
        zmb.vz = 4.0;
        zmb.maxHp = 32 * hpScale;
        zmb.radius = 0.52;
        zmb.damage = 16;
        break;
      default:
        zmb.vz = 4.6;
        zmb.maxHp = 24 * hpScale;
        zmb.radius = 0.5;
        zmb.damage = 12;
        break;
    }
    zmb.hp = zmb.maxHp;
    return true;
  }

  freezeAll(duration: number, shatterDamage: number): number {
    let kills = 0;
    this.pool.forEachActive((zmb, idx) => {
      zmb.freezeTimer = Math.max(zmb.freezeTimer, duration);
      zmb.hp -= shatterDamage;
      if (zmb.hp <= 0) {
        this.pool.release(idx);
        this.killsThisRun++;
        kills++;
      }
    });
    return kills;
  }

  damageInRadius(cx: number, cz: number, radius: number, damage: number): number {
    let kills = 0;
    const r2 = radius * radius;
    this.pool.forEachActive((zmb, idx) => {
      const dx = zmb.x - cx;
      const dz = zmb.z - cz;
      if (dx * dx + dz * dz <= r2) {
        zmb.hp -= damage;
        if (zmb.hp <= 0) {
          this.pool.release(idx);
          this.killsThisRun++;
          kills++;
        }
      }
    });
    return kills;
  }

  update(
    dt: number,
    scrollSpeed: number,
    squadX: number,
    onSquadHit: (damage: number) => void,
  ): void {
    this.grid.clear();
    let renderIdx = 0;

    this.pool.forEachActive((zmb, idx) => {
      zmb.phase += dt * 5;
      if (zmb.freezeTimer > 0) {
        zmb.freezeTimer = Math.max(0, zmb.freezeTimer - dt);
        zmb.z += scrollSpeed * 0.25 * dt;
      } else {
        if (zmb.kind === 'runner') {
          zmb.x += Math.sin(zmb.phase) * 3.2 * dt;
        }
        if (zmb.kind === 'spitter' && zmb.z > -22 && zmb.z < -6) {
          zmb.z += scrollSpeed * 0.2 * dt;
          zmb.spitCooldown -= dt;
          if (zmb.spitCooldown <= 0) {
            zmb.spitCooldown = 3.5;
            this.spawnAcidPool(squadX, SQUAD_Z - 1.5);
          }
        } else {
          zmb.z += (zmb.vz + scrollSpeed * 0.45) * dt;
        }
      }

      const maxX = CORRIDOR_HALF_WIDTH - 0.6;
      zmb.x = Math.max(-maxX, Math.min(maxX, zmb.x));

      // Check collision with squad
      if (Math.abs(zmb.z - SQUAD_Z) < 0.85 && Math.abs(zmb.x - squadX) < zmb.radius + 0.9) {
        onSquadHit(zmb.damage);
        this.pool.release(idx);
        return;
      }

      if (zmb.z > SQUAD_Z + 5) {
        this.pool.release(idx);
        return;
      }

      this.grid.insert(zmb.x, zmb.z, idx);

      let s = 1;
      let colorHex = 0x4ade80;
      if (zmb.kind === 'runner') {
        s = 0.9;
        colorHex = 0xfacc15;
      } else if (zmb.kind === 'brute') {
        s = 1.68;
        colorHex = 0xf97316;
      } else if (zmb.kind === 'spitter') {
        s = 1.08;
        colorHex = 0xa3e635;
      }
      if (zmb.freezeTimer > 0) colorHex = 0x38bdf8;

      const sway = zmb.freezeTimer > 0 ? 0 : Math.sin(zmb.phase) * 0.14;
      const bob = zmb.freezeTimer > 0 ? 0 : Math.abs(Math.sin(zmb.phase)) * 0.08;

      this.scratchEuler.set(0.08, 0, sway);
      this.scratchQuat.setFromEuler(this.scratchEuler);
      this.scratchPos.set(zmb.x, bob, zmb.z);
      this.scratchScale.set(s, s, s);
      this.scratchMatrix.compose(this.scratchPos, this.scratchQuat, this.scratchScale);
      this.mesh.setMatrixAt(renderIdx, this.scratchMatrix);
      this.eyeMesh.setMatrixAt(renderIdx, this.scratchMatrix);
      this.propMesh.setMatrixAt(renderIdx, this.scratchMatrix);
      this.scratchColor.setHex(colorHex);
      this.mesh.setColorAt(renderIdx, this.scratchColor);
      const propHex =
        zmb.kind === 'runner'
          ? 0xf43f5e // Neon pink sweatband
          : zmb.kind === 'spitter'
            ? 0x38bdf8 // Lab goggles
            : zmb.kind === 'brute'
              ? 0x475569 // Gym barbell collar
              : 0xdc2626; // Red crooked office tie
      this.scratchColor.setHex(propHex);
      this.propMesh.setColorAt(renderIdx, this.scratchColor);
      renderIdx++;
    });

    this.mesh.count = renderIdx;
    this.eyeMesh.count = renderIdx;
    this.propMesh.count = renderIdx;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.eyeMesh.instanceMatrix.needsUpdate = true;
    this.propMesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
    if (this.propMesh.instanceColor) this.propMesh.instanceColor.needsUpdate = true;

    // Update acid pools
    for (let i = this.acidPools.length - 1; i >= 0; i--) {
      const p = this.acidPools[i]!;
      p.life -= dt;
      if (Math.abs(p.z - SQUAD_Z) < 1.1 && Math.abs(p.x - squadX) < p.radius) {
        onSquadHit(6 * dt * 10);
      }
      if (p.life <= 0) {
        this.scene.remove(p.mesh);
        this.acidPools.splice(i, 1);
      }
    }
  }

  private spawnAcidPool(x: number, z: number): void {
    if (this.acidPools.length >= 12) return;
    const mesh = new THREE.Mesh(this.acidGeo, this.acidMat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(x, 0.04, z);
    this.scene.add(mesh);
    this.acidPools.push({ x, z, radius: 1.15, life: 3.2, mesh });
  }

  reset(): void {
    this.pool.releaseAll();
    this.grid.clear();
    this.mesh.count = 0;
    this.eyeMesh.count = 0;
    this.propMesh.count = 0;
    this.killsThisRun = 0;
    for (const p of this.acidPools) {
      this.scene.remove(p.mesh);
    }
    this.acidPools.length = 0;
  }
}
