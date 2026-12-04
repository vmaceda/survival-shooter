import * as THREE from 'three';
import { CORRIDOR_HALF_WIDTH, SQUAD_Z } from './World.ts';

export interface ActiveBoss {
  name: string;
  x: number;
  z: number;
  hp: number;
  maxHp: number;
  radius: number;
  attackTimer: number;
  telegraphLaneX: number | null;
  telegraphTimer: number;
}

export class BossManager {
  public activeBoss: ActiveBoss | null = null;
  private readonly bossMesh: THREE.Group;
  private readonly telegraphMesh: THREE.Mesh;

  constructor(private readonly scene: THREE.Scene) {
    this.bossMesh = new THREE.Group();
    const torso = new THREE.Mesh(
      new THREE.BoxGeometry(2.6, 3.2, 2.2),
      new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.45 }),
    );
    torso.position.y = 1.6;
    const head = new THREE.Mesh(
      new THREE.BoxGeometry(1.4, 1.2, 1.4),
      new THREE.MeshStandardMaterial({ color: 0xfca5a5, roughness: 0.5 }),
    );
    head.position.set(0, 3.5, 0.2);
    this.bossMesh.add(torso, head);
    this.bossMesh.visible = false;

    this.telegraphMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(3.2, 34),
      new THREE.MeshBasicMaterial({
        color: 0xef4444,
        transparent: true,
        opacity: 0.45,
        side: THREE.DoubleSide,
      }),
    );
    this.telegraphMesh.rotation.x = -Math.PI / 2;
    this.telegraphMesh.position.set(0, 0.05, -10);
    this.telegraphMesh.visible = false;

    this.scene.add(this.bossMesh, this.telegraphMesh);
  }

  spawnBoss(name: string, maxHp: number): void {
    this.activeBoss = {
      name,
      x: 0,
      z: -24,
      hp: maxHp,
      maxHp,
      radius: 1.75,
      attackTimer: 2.5,
      telegraphLaneX: null,
      telegraphTimer: 0,
    };
    this.bossMesh.position.set(0, 0, -24);
    this.bossMesh.visible = true;
    this.telegraphMesh.visible = false;
  }

  damageBoss(amount: number): boolean {
    if (!this.activeBoss) return false;
    this.activeBoss.hp -= amount;
    if (this.activeBoss.hp <= 0) {
      this.activeBoss.hp = 0;
      this.clear();
      return true; // Boss defeated
    }
    return false;
  }

  update(dt: number, squadX: number, onLaneHit: (damage: number) => void): void {
    if (!this.activeBoss) return;
    const b = this.activeBoss;
    // Gentle lateral pacing
    b.x = Math.sin(performance.now() * 0.0012) * (CORRIDOR_HALF_WIDTH - 2.2);
    this.bossMesh.position.set(b.x, 0, b.z);

    if (b.telegraphLaneX !== null) {
      b.telegraphTimer -= dt;
      this.telegraphMesh.visible = true;
      this.telegraphMesh.position.set(b.telegraphLaneX, 0.05, (b.z + SQUAD_Z) * 0.5);
      if (b.telegraphTimer <= 0) {
        if (Math.abs(squadX - b.telegraphLaneX) < 1.7) {
          onLaneHit(35);
        }
        b.telegraphLaneX = null;
        this.telegraphMesh.visible = false;
        b.attackTimer = 2.8;
      }
    } else {
      b.attackTimer -= dt;
      if (b.attackTimer <= 0) {
        b.telegraphLaneX = squadX;
        b.telegraphTimer = 1.25;
      }
    }
  }

  clear(): void {
    this.activeBoss = null;
    this.bossMesh.visible = false;
    this.telegraphMesh.visible = false;
  }
}
