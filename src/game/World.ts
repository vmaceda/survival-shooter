import * as THREE from 'three';

export interface BiomeTheme {
  name: string;
  skyColor: number;
  fogColor: number;
  roadColor: number;
  barrierColor: number;
  accentColor: number;
}

export const BIOME_THEMES: readonly BiomeTheme[] = [
  {
    name: 'City Outskirts',
    skyColor: 0x0f172a,
    fogColor: 0x0f172a,
    roadColor: 0x1e293b,
    barrierColor: 0x475569,
    accentColor: 0x38bdf8,
  },
  {
    name: 'Industrial Ruin',
    skyColor: 0x1c1917,
    fogColor: 0x1c1917,
    roadColor: 0x292524,
    barrierColor: 0x57534e,
    accentColor: 0xf59e0b,
  },
  {
    name: 'Frozen Highway',
    skyColor: 0x0c192c,
    fogColor: 0x0c192c,
    roadColor: 0x1e3a5f,
    barrierColor: 0x64748b,
    accentColor: 0x22d3ee,
  },
  {
    name: 'Scorched Wasteland',
    skyColor: 0x270e0e,
    fogColor: 0x270e0e,
    roadColor: 0x3b1818,
    barrierColor: 0x7f1d1d,
    accentColor: 0xf97316,
  },
];

export const CORRIDOR_HALF_WIDTH = 5.4;
export const CORRIDOR_WIDTH = CORRIDOR_HALF_WIDTH * 2;
export const SPAWN_Z = -62;
export const SQUAD_Z = 4;

export class World {
  public readonly scene: THREE.Scene;
  public readonly camera: THREE.PerspectiveCamera;
  public readonly renderer: THREE.WebGLRenderer;

  private readonly roadMat: THREE.MeshStandardMaterial;
  private readonly barrierMat: THREE.MeshStandardMaterial;
  private readonly stripeGroup = new THREE.Group();
  private readonly stripes: THREE.Mesh[] = [];
  private shakeIntensity = 0;
  private readonly baseCamPos = new THREE.Vector3(0, 9.5, 14.5);

  constructor(canvas: HTMLCanvasElement) {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(BIOME_THEMES[0]!.skyColor);
    this.scene.fog = new THREE.Fog(BIOME_THEMES[0]!.fogColor, 26, 72);

    this.camera = new THREE.PerspectiveCamera(
      52,
      Math.max(1, window.innerWidth) / Math.max(1, window.innerHeight),
      0.5,
      120,
    );
    this.camera.position.copy(this.baseCamPos);
    this.camera.lookAt(0, 1.0, -14);

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    this.renderer.setSize(window.innerWidth, window.innerHeight, false);

    // Lighting
    const hemi = new THREE.HemisphereLight(0xe2e8f0, 0x0f172a, 0.9);
    this.scene.add(hemi);

    const dir = new THREE.DirectionalLight(0xffffff, 1.15);
    dir.position.set(8, 18, 12);
    this.scene.add(dir);

    // Road deck
    this.roadMat = new THREE.MeshStandardMaterial({
      color: BIOME_THEMES[0]!.roadColor,
      roughness: 0.9,
      metalness: 0.08,
    });
    const roadGeo = new THREE.PlaneGeometry(CORRIDOR_WIDTH + 1.2, 90);
    const road = new THREE.Mesh(roadGeo, this.roadMat);
    road.rotation.x = -Math.PI / 2;
    road.position.set(0, 0, -28);
    this.scene.add(road);

    // Side concrete barriers
    this.barrierMat = new THREE.MeshStandardMaterial({
      color: BIOME_THEMES[0]!.barrierColor,
      roughness: 0.85,
    });
    const barrierGeo = new THREE.BoxGeometry(0.8, 1.4, 90);
    const leftBarrier = new THREE.Mesh(barrierGeo, this.barrierMat);
    leftBarrier.position.set(-CORRIDOR_HALF_WIDTH - 0.5, 0.7, -28);
    const rightBarrier = new THREE.Mesh(barrierGeo, this.barrierMat);
    rightBarrier.position.set(CORRIDOR_HALF_WIDTH + 0.5, 0.7, -28);
    this.scene.add(leftBarrier, rightBarrier);

    // Lane divider stripes
    const stripeGeo = new THREE.PlaneGeometry(0.18, 3.2);
    const stripeMat = new THREE.MeshBasicMaterial({ color: 0x94a3b8 });
    for (const laneX of [-1.8, 1.8]) {
      for (let z = 10; z >= -70; z -= 7) {
        const stripe = new THREE.Mesh(stripeGeo, stripeMat);
        stripe.rotation.x = -Math.PI / 2;
        stripe.position.set(laneX, 0.02, z);
        this.stripes.push(stripe);
        this.stripeGroup.add(stripe);
      }
    }
    this.scene.add(this.stripeGroup);

    window.addEventListener('resize', this.onResize);
  }

  setBiome(themeIndex: number): void {
    const theme = BIOME_THEMES[themeIndex % BIOME_THEMES.length] ?? BIOME_THEMES[0]!;
    (this.scene.background as THREE.Color).setHex(theme.skyColor);
    if (this.scene.fog instanceof THREE.Fog) {
      this.scene.fog.color.setHex(theme.fogColor);
    }
    this.roadMat.color.setHex(theme.roadColor);
    this.barrierMat.color.setHex(theme.barrierColor);
  }

  addShake(amount: number, reducedMotion: boolean, shakeScale: number): void {
    if (reducedMotion || shakeScale <= 0) return;
    this.shakeIntensity = Math.min(0.65, this.shakeIntensity + amount * shakeScale);
  }

  update(dt: number, scrollSpeed: number): void {
    for (let i = 0; i < this.stripes.length; i++) {
      const s = this.stripes[i]!;
      s.position.z += scrollSpeed * dt;
      if (s.position.z > 12) {
        s.position.z -= 84;
      }
    }

    if (this.shakeIntensity > 0.001) {
      this.camera.position.set(
        this.baseCamPos.x + (Math.random() - 0.5) * this.shakeIntensity,
        this.baseCamPos.y + (Math.random() - 0.5) * this.shakeIntensity * 0.6,
        this.baseCamPos.z,
      );
      this.shakeIntensity = Math.max(0, this.shakeIntensity - dt * 2.4);
    } else {
      this.camera.position.copy(this.baseCamPos);
    }
  }

  render(): void {
    this.renderer.render(this.scene, this.camera);
  }

  private readonly onResize = (): void => {
    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    this.renderer.setSize(w, h, false);
  };

  dispose(): void {
    window.removeEventListener('resize', this.onResize);
    this.renderer.dispose();
  }
}
