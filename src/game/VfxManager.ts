import * as THREE from 'three';
import { ObjectPool } from '../core/ObjectPool.ts';
import { createGlowParticleTexture } from './ProceduralTextures.ts';

interface Particle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  size: number;
  colorHex: number;
}

interface Shockwave {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
  maxScale: number;
}

const MAX_PARTICLES = 600;
const MAX_SHOCKWAVES = 12;
const MAX_POPUPS = 18;

export class VfxManager {
  private readonly particles: ObjectPool<Particle>;
  private readonly particleMesh: THREE.InstancedMesh;
  private readonly shockwaves: Shockwave[] = [];
  private readonly shockGeo = new THREE.RingGeometry(0.6, 1.0, 28);

  private readonly scratchMatrix = new THREE.Matrix4();
  private readonly scratchPos = new THREE.Vector3();
  private readonly scratchScale = new THREE.Vector3();
  private readonly scratchQuat = new THREE.Quaternion();
  private readonly scratchColor = new THREE.Color();
  private readonly projVec = new THREE.Vector3();

  private readonly popupLayer: HTMLElement;
  private readonly popupPool: HTMLDivElement[] = [];
  private popupCursor = 0;

  public enabled = true;
  public reducedMotion = false;

  constructor(private readonly scene: THREE.Scene, uiRoot: HTMLElement) {
    this.particles = new ObjectPool<Particle>(MAX_PARTICLES, () => ({
      x: 0,
      y: 0,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      life: 0,
      maxLife: 0.3,
      size: 0.25,
      colorHex: 0xffffff,
    }));

    const tex = createGlowParticleTexture();
    const geo = new THREE.PlaneGeometry(1, 1);
    const mat = new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    this.particleMesh = new THREE.InstancedMesh(geo, mat, MAX_PARTICLES);
    this.particleMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.particleMesh.frustumCulled = false;
    this.particleMesh.count = 0;
    this.scene.add(this.particleMesh);

    for (let i = 0; i < MAX_SHOCKWAVES; i++) {
      const sMat = new THREE.MeshBasicMaterial({
        color: 0xf97316,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const mesh = new THREE.Mesh(this.shockGeo, sMat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.visible = false;
      this.scene.add(mesh);
      this.shockwaves.push({ mesh, life: 0, maxLife: 0.4, maxScale: 4 });
    }

    this.popupLayer = document.createElement('div');
    this.popupLayer.className = 'vfx-popup-layer';
    this.popupLayer.setAttribute('aria-hidden', 'true');
    uiRoot.appendChild(this.popupLayer);

    for (let i = 0; i < MAX_POPUPS; i++) {
      const el = document.createElement('div');
      el.className = 'vfx-popup';
      el.style.display = 'none';
      this.popupLayer.appendChild(el);
      this.popupPool.push(el);
    }
  }

  spawnBurst(
    x: number,
    y: number,
    z: number,
    colorHex: number,
    count: number,
    speed = 5,
    size = 0.35,
    life = 0.35,
  ): void {
    if (!this.enabled) return;
    const actualCount = this.reducedMotion ? Math.min(3, count) : count;
    for (let i = 0; i < actualCount; i++) {
      const slot = this.particles.acquire();
      if (!slot) break;
      const p = slot.item;
      const angle = Math.random() * Math.PI * 2;
      const elev = (Math.random() - 0.15) * speed;
      const spd = (0.4 + Math.random() * 0.8) * speed;
      p.x = x;
      p.y = y;
      p.z = z;
      p.vx = Math.cos(angle) * spd;
      p.vy = Math.max(0.5, elev);
      p.vz = Math.sin(angle) * spd;
      p.life = life * (0.7 + Math.random() * 0.5);
      p.maxLife = p.life;
      p.size = size * (0.7 + Math.random() * 0.6);
      p.colorHex = colorHex;
    }
  }

  spawnMuzzleFlash(x: number, y: number, z: number, colorHex: number): void {
    if (!this.enabled || this.reducedMotion) return;
    const slot = this.particles.acquire();
    if (!slot) return;
    const p = slot.item;
    p.x = x;
    p.y = y;
    p.z = z - 0.15;
    p.vx = (Math.random() - 0.5) * 0.8;
    p.vy = (Math.random() - 0.5) * 0.8;
    p.vz = -4;
    p.life = 0.09;
    p.maxLife = 0.09;
    p.size = 0.55;
    p.colorHex = colorHex;
  }

  spawnExplosion(x: number, z: number, radius = 4.5, colorHex = 0xf97316): void {
    this.spawnBurst(x, 0.8, z, colorHex, 24, 9.5, 0.85, 0.55);
    this.spawnBurst(x, 1.0, z, 0xfef08a, 12, 6.0, 0.65, 0.35);

    for (const sw of this.shockwaves) {
      if (sw.life <= 0) {
        sw.life = 0.38;
        sw.maxLife = 0.38;
        sw.maxScale = radius;
        sw.mesh.position.set(x, 0.08, z);
        sw.mesh.scale.setScalar(0.3);
        (sw.mesh.material as THREE.MeshBasicMaterial).color.setHex(colorHex);
        sw.mesh.visible = true;
        break;
      }
    }
  }

  spawnPopup(
    worldX: number,
    worldY: number,
    worldZ: number,
    text: string,
    kind: 'buff' | 'crit' | 'hazard' | 'gold',
    camera: THREE.Camera,
  ): void {
    if (this.reducedMotion) return;
    this.projVec.set(worldX, worldY, worldZ).project(camera);
    if (this.projVec.z > 1) return;

    const sx = (this.projVec.x * 0.5 + 0.5) * window.innerWidth;
    const sy = (-this.projVec.y * 0.5 + 0.5) * window.innerHeight;

    const el = this.popupPool[this.popupCursor]!;
    this.popupCursor = (this.popupCursor + 1) % this.popupPool.length;
    el.className = `vfx-popup vfx-popup--${kind}`;
    el.textContent = text;
    el.style.left = `${Math.round(sx)}px`;
    el.style.top = `${Math.round(sy)}px`;
    el.style.display = 'block';
    // Restart CSS animation cleanly
    el.style.animation = 'none';
    void el.offsetWidth;
    el.style.animation = '';
  }

  update(dt: number, camera: THREE.Camera): void {
    // Update particles
    this.scratchQuat.copy(camera.quaternion);
    let idx = 0;

    this.particles.forEachActive((p, poolIdx) => {
      p.life -= dt;
      if (p.life <= 0) {
        this.particles.release(poolIdx);
        return;
      }
      p.vy -= 14 * dt;
      p.x += p.vx * dt;
      p.y = Math.max(0.05, p.y + p.vy * dt);
      p.z += p.vz * dt;

      const t = Math.max(0, p.life / p.maxLife);
      const scale = p.size * (0.4 + 0.6 * t);
      this.scratchPos.set(p.x, p.y, p.z);
      this.scratchScale.set(scale, scale, scale);
      this.scratchMatrix.compose(this.scratchPos, this.scratchQuat, this.scratchScale);
      this.particleMesh.setMatrixAt(idx, this.scratchMatrix);
      this.scratchColor.setHex(p.colorHex).multiplyScalar(t * 1.4);
      this.particleMesh.setColorAt(idx, this.scratchColor);
      idx++;
    });

    this.particleMesh.count = idx;
    this.particleMesh.instanceMatrix.needsUpdate = true;
    if (this.particleMesh.instanceColor) {
      this.particleMesh.instanceColor.needsUpdate = true;
    }

    // Update shockwaves
    for (const sw of this.shockwaves) {
      if (sw.life <= 0) continue;
      sw.life -= dt;
      if (sw.life <= 0) {
        sw.mesh.visible = false;
        continue;
      }
      const prog = 1 - sw.life / sw.maxLife;
      const scale = 0.4 + prog * sw.maxScale;
      sw.mesh.scale.setScalar(scale);
      (sw.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - prog) * 0.85;
    }
  }

  reset(): void {
    this.particles.releaseAll();
    this.particleMesh.count = 0;
    for (const sw of this.shockwaves) {
      sw.life = 0;
      sw.mesh.visible = false;
    }
    for (const el of this.popupPool) {
      el.style.display = 'none';
    }
  }
}
