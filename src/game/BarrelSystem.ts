import * as THREE from 'three';
import { createBarrelHazardTexture, createSupplyCrateTexture } from './ProceduralTextures.ts';
import { CORRIDOR_HALF_WIDTH, SPAWN_Z, SQUAD_Z } from './World.ts';

export type BarrelKind = 'explosive' | 'supply';

export interface BarrelEntity {
  kind: BarrelKind;
  x: number;
  z: number;
  hp: number;
  maxHp: number;
  radius: number;
  mesh: THREE.Mesh;
}

export class BarrelSystem {
  public readonly barrels: BarrelEntity[] = [];
  private readonly explosiveGeo = new THREE.CylinderGeometry(0.55, 0.58, 1.35, 16);
  private readonly supplyGeo = new THREE.BoxGeometry(1.15, 1.15, 1.15);
  private readonly explosiveMat = new THREE.MeshStandardMaterial({
    map: createBarrelHazardTexture(),
    roughness: 0.38,
    metalness: 0.35,
  });
  private readonly supplyMat = new THREE.MeshStandardMaterial({
    map: createSupplyCrateTexture(),
    roughness: 0.42,
    metalness: 0.25,
  });

  constructor(private readonly scene: THREE.Scene) {}

  spawnBarrel(kind: BarrelKind, x?: number, z: number = SPAWN_Z): void {
    const laneX =
      x ?? (Math.random() * 2 - 1) * (CORRIDOR_HALF_WIDTH - 1.1);
    const mesh = new THREE.Mesh(
      kind === 'explosive' ? this.explosiveGeo : this.supplyGeo,
      kind === 'explosive' ? this.explosiveMat : this.supplyMat,
    );
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.position.set(laneX, 0.65, z);
    this.scene.add(mesh);

    this.barrels.push({
      kind,
      x: laneX,
      z,
      hp: kind === 'explosive' ? 28 : 35,
      maxHp: kind === 'explosive' ? 28 : 35,
      radius: 0.85,
      mesh,
    });
  }

  update(dt: number, scrollSpeed: number): void {
    for (let i = this.barrels.length - 1; i >= 0; i--) {
      const b = this.barrels[i]!;
      b.z += scrollSpeed * dt;
      b.mesh.position.z = b.z;
      if (b.kind === 'supply') {
        b.mesh.rotation.y += dt * 1.6;
      }
      if (b.z > SQUAD_Z + 4) {
        this.removeAt(i);
      }
    }
  }

  damageBarrel(index: number, dmg: number): BarrelEntity | null {
    const b = this.barrels[index];
    if (!b) return null;
    b.hp -= dmg;
    if (b.hp <= 0) {
      this.removeAt(index);
      return b;
    }
    return null;
  }

  private removeAt(index: number): void {
    const b = this.barrels[index];
    if (!b) return;
    this.scene.remove(b.mesh);
    this.barrels.splice(index, 1);
  }

  reset(): void {
    while (this.barrels.length > 0) {
      this.removeAt(this.barrels.length - 1);
    }
  }
}
