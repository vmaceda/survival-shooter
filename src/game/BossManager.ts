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
  private readonly coreMat: THREE.MeshBasicMaterial;
  private readonly telegraphMesh: THREE.Mesh;
  private time = 0;

  constructor(private readonly scene: THREE.Scene) {
    this.bossMesh = new THREE.Group();

    const armorMat = new THREE.MeshStandardMaterial({
      color: 0x7f1d1d,
      roughness: 0.38,
      metalness: 0.45,
    });
    const darkMetalMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.35,
      metalness: 0.75,
    });
    const skinMat = new THREE.MeshStandardMaterial({
      color: 0xfca5a5,
      roughness: 0.55,
    });
    this.coreMat = new THREE.MeshBasicMaterial({ color: 0xf97316 });

    // Legs
    const legGeo = new THREE.CapsuleGeometry(0.42, 0.9, 5, 8);
    const legL = new THREE.Mesh(legGeo, darkMetalMat);
    legL.position.set(-0.72, 0.75, 0);
    legL.castShadow = true;
    const legR = new THREE.Mesh(legGeo, darkMetalMat);
    legR.position.set(0.72, 0.75, 0);
    legR.castShadow = true;

    // Hulking torso
    const torso = new THREE.Mesh(new THREE.BoxGeometry(2.5, 2.3, 1.8), armorMat);
    torso.position.set(0, 2.35, 0);
    torso.castShadow = true;

    // Glowing reactor core
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.48, 0), this.coreMat);
    core.position.set(0, 2.45, 0.88);

    // Shoulder pauldrons + spikes
    const pauldronGeo = new THREE.BoxGeometry(1.1, 0.95, 1.4);
    const spikeGeo = new THREE.ConeGeometry(0.22, 0.85, 6);
    const pL = new THREE.Mesh(pauldronGeo, darkMetalMat);
    pL.position.set(-1.65, 3.25, 0);
    pL.castShadow = true;
    const pR = new THREE.Mesh(pauldronGeo, darkMetalMat);
    pR.position.set(1.65, 3.25, 0);
    pR.castShadow = true;
    const sL = new THREE.Mesh(spikeGeo, this.coreMat);
    sL.position.set(-1.75, 4.05, 0);
    const sR = new THREE.Mesh(spikeGeo, this.coreMat);
    sR.position.set(1.75, 4.05, 0);

    // Heavy arms
    const armGeo = new THREE.BoxGeometry(0.68, 1.9, 0.72);
    const armL = new THREE.Mesh(armGeo, armorMat);
    armL.position.set(-1.75, 1.95, 0.35);
    armL.rotation.x = -0.35;
    armL.castShadow = true;
    const armR = new THREE.Mesh(armGeo, armorMat);
    armR.position.set(1.75, 1.95, 0.35);
    armR.rotation.x = -0.35;
    armR.castShadow = true;

    // Head + tiny traffic-cone horn + goofy underbite + glowing eyes
    const head = new THREE.Mesh(new THREE.BoxGeometry(1.15, 1.05, 1.15), skinMat);
    head.position.set(0, 4.05, 0.25);
    head.castShadow = true;

    const coneHorn = new THREE.Mesh(
      new THREE.ConeGeometry(0.24, 0.72, 10),
      new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.4 }),
    );
    coneHorn.position.set(0.12, 4.88, 0.28);
    coneHorn.rotation.z = -0.18;

    const toothGeo = new THREE.BoxGeometry(0.16, 0.22, 0.14);
    const toothMat = new THREE.MeshStandardMaterial({ color: 0xfefce8, roughness: 0.3 });
    const toothL = new THREE.Mesh(toothGeo, toothMat);
    toothL.position.set(-0.26, 3.74, 0.86);
    const toothR = new THREE.Mesh(toothGeo, toothMat);
    toothR.position.set(0.26, 3.74, 0.86);

    // STOP sign jammed into left shoulder pauldron
    const stopCanvas = document.createElement('canvas');
    stopCanvas.width = 128;
    stopCanvas.height = 128;
    const sCtx = stopCanvas.getContext('2d')!;
    sCtx.fillStyle = '#dc2626';
    sCtx.fillRect(0, 0, 128, 128);
    sCtx.strokeStyle = '#ffffff';
    sCtx.lineWidth = 8;
    sCtx.strokeRect(8, 8, 112, 112);
    sCtx.fillStyle = '#ffffff';
    sCtx.font = '900 36px system-ui, sans-serif';
    sCtx.textAlign = 'center';
    sCtx.textBaseline = 'middle';
    sCtx.fillText('STOP', 64, 64);
    const stopTex = new THREE.CanvasTexture(stopCanvas);
    stopTex.colorSpace = THREE.SRGBColorSpace;

    const stopPole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.5, 6), darkMetalMat);
    stopPole.position.set(-1.95, 4.25, -0.1);
    stopPole.rotation.z = 0.28;
    const stopSign = new THREE.Mesh(
      new THREE.CylinderGeometry(0.62, 0.62, 0.1, 8),
      new THREE.MeshStandardMaterial({ map: stopTex, roughness: 0.35 }),
    );
    stopSign.rotation.x = Math.PI / 2;
    stopSign.rotation.z = 0.28;
    stopSign.position.set(-2.12, 4.88, -0.05);

    const eyeGeo = new THREE.BoxGeometry(0.24, 0.16, 0.15);
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
    const eyeL = new THREE.Mesh(eyeGeo, eyeMat);
    eyeL.position.set(-0.26, 4.18, 0.82);
    const eyeR = new THREE.Mesh(eyeGeo, eyeMat);
    eyeR.position.set(0.26, 4.12, 0.82);

    this.bossMesh.add(
      legL,
      legR,
      torso,
      core,
      pL,
      pR,
      sL,
      sR,
      armL,
      armR,
      head,
      coneHorn,
      toothL,
      toothR,
      stopPole,
      stopSign,
      eyeL,
      eyeR,
    );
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
    this.time += dt;
    const b = this.activeBoss;

    // Lateral pacing + heavy stomp bob
    b.x = Math.sin(this.time * 1.15) * (CORRIDOR_HALF_WIDTH - 2.2);
    const stompY = Math.abs(Math.sin(this.time * 4.5)) * 0.14;
    this.bossMesh.position.set(b.x, stompY, b.z);

    if (b.telegraphLaneX !== null) {
      b.telegraphTimer -= dt;
      this.telegraphMesh.visible = true;
      this.telegraphMesh.position.set(b.telegraphLaneX, 0.05, (b.z + SQUAD_Z) * 0.5);
      const pulse = 0.35 + Math.abs(Math.sin(this.time * 18)) * 0.4;
      (this.telegraphMesh.material as THREE.MeshBasicMaterial).opacity = pulse;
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
