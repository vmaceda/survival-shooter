import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import {
  createAsphaltTexture,
  createBarrierTexture,
  createBuildingTexture,
} from './ProceduralTextures.ts';

export type GraphicsQuality = 'low' | 'medium' | 'high';

export interface BiomeTheme {
  name: string;
  skyTop: number;
  skyHorizon: number;
  fogColor: number;
  roadColor: number;
  barrierColor: number;
  accentColor: number;
}

export const BIOME_THEMES: readonly BiomeTheme[] = [
  {
    name: 'City Outskirts',
    skyTop: 0x0b1f3a,
    skyHorizon: 0x2563eb,
    fogColor: 0x172554,
    roadColor: 0x263244,
    barrierColor: 0x64748b,
    accentColor: 0x38bdf8,
  },
  {
    name: 'Industrial Ruin',
    skyTop: 0x1f1209,
    skyHorizon: 0xb45309,
    fogColor: 0x291a0e,
    roadColor: 0x2c2623,
    barrierColor: 0x78716c,
    accentColor: 0xf59e0b,
  },
  {
    name: 'Frozen Highway',
    skyTop: 0x082f49,
    skyHorizon: 0x38bdf8,
    fogColor: 0x0c4a6e,
    roadColor: 0x1e3a5f,
    barrierColor: 0x94a3b8,
    accentColor: 0x22d3ee,
  },
  {
    name: 'Scorched Wasteland',
    skyTop: 0x2a0808,
    skyHorizon: 0xdc2626,
    fogColor: 0x3b0d0d,
    roadColor: 0x3b1f1f,
    barrierColor: 0x7f1d1d,
    accentColor: 0xf97316,
  },
];

export const CORRIDOR_HALF_WIDTH = 5.4;
export const CORRIDOR_WIDTH = CORRIDOR_HALF_WIDTH * 2;
export const SPAWN_Z = -62;
export const SQUAD_Z = 4;

interface RoadsideProp {
  group: THREE.Group;
  z: number;
}

export class World {
  public readonly scene: THREE.Scene;
  public readonly camera: THREE.PerspectiveCamera;
  public readonly renderer: THREE.WebGLRenderer;

  private readonly composer: EffectComposer;
  private readonly bloomPass: UnrealBloomPass;
  private readonly dirLight: THREE.DirectionalLight;
  private readonly hemiLight: THREE.HemisphereLight;
  private readonly skyUniforms: {
    topColor: { value: THREE.Color };
    bottomColor: { value: THREE.Color };
  };

  private readonly roadMat: THREE.MeshStandardMaterial;
  private roadTex: THREE.CanvasTexture;
  private readonly barrierMat: THREE.MeshStandardMaterial;
  private barrierTex: THREE.CanvasTexture;
  private readonly buildingMat: THREE.MeshStandardMaterial;
  private buildingTex: THREE.CanvasTexture;
  private readonly streetGlowMat: THREE.MeshBasicMaterial;

  private readonly stripeGroup = new THREE.Group();
  private readonly stripes: THREE.Mesh[] = [];
  private readonly props: RoadsideProp[] = [];

  private shakeIntensity = 0;
  private quality: GraphicsQuality = 'high';
  private readonly baseCamPos = new THREE.Vector3(0, 10.2, 13.8);

  constructor(canvas: HTMLCanvasElement) {
    this.scene = new THREE.Scene();
    const initial = BIOME_THEMES[0]!;
    this.scene.background = new THREE.Color(initial.skyHorizon);
    this.scene.fog = new THREE.FogExp2(initial.fogColor, 0.0145);

    this.camera = new THREE.PerspectiveCamera(
      50,
      Math.max(1, window.innerWidth) / Math.max(1, window.innerHeight),
      0.5,
      160,
    );
    this.camera.position.copy(this.baseCamPos);
    this.camera.lookAt(0, 1.1, -14);

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    this.renderer.setSize(window.innerWidth, window.innerHeight, false);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    // Post-processing Composer + Selective Bloom
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(Math.max(1, window.innerWidth), Math.max(1, window.innerHeight)),
      0.38,
      0.55,
      0.86,
    );
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(new OutputPass());

    // Gradient Sky Dome
    this.skyUniforms = {
      topColor: { value: new THREE.Color(initial.skyTop) },
      bottomColor: { value: new THREE.Color(initial.skyHorizon) },
    };
    const skyGeo = new THREE.SphereGeometry(115, 24, 16);
    const skyMat = new THREE.ShaderMaterial({
      uniforms: this.skyUniforms,
      side: THREE.BackSide,
      depthWrite: false,
      vertexShader: `
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 topColor;
        uniform vec3 bottomColor;
        varying vec3 vWorldPos;
        void main() {
          float h = clamp(normalize(vWorldPos).y * 1.6 + 0.12, 0.0, 1.0);
          gl_FragColor = vec4(mix(bottomColor, topColor, pow(h, 0.7)), 1.0);
        }
      `,
    });
    this.scene.add(new THREE.Mesh(skyGeo, skyMat));

    // Lighting
    this.hemiLight = new THREE.HemisphereLight(0xdbeafe, 0x1e293b, 0.95);
    this.scene.add(this.hemiLight);

    this.dirLight = new THREE.DirectionalLight(0xfff7ed, 1.55);
    this.dirLight.position.set(12, 24, 14);
    this.dirLight.castShadow = true;
    this.dirLight.shadow.mapSize.set(1024, 1024);
    this.dirLight.shadow.camera.near = 2;
    this.dirLight.shadow.camera.far = 75;
    this.dirLight.shadow.camera.left = -14;
    this.dirLight.shadow.camera.right = 14;
    this.dirLight.shadow.camera.top = 26;
    this.dirLight.shadow.camera.bottom = -38;
    this.dirLight.shadow.bias = -0.0008;
    this.scene.add(this.dirLight);

    const rimLight = new THREE.DirectionalLight(0x38bdf8, 0.55);
    rimLight.position.set(-12, 10, -24);
    this.scene.add(rimLight);

    // Ground plane outside highway
    const groundGeo = new THREE.PlaneGeometry(140, 140);
    const groundMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.95,
    });
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(0, -0.08, -32);
    ground.receiveShadow = true;
    this.scene.add(ground);

    // Textured Road Deck
    this.roadTex = createAsphaltTexture(initial.roadColor);
    this.roadMat = new THREE.MeshStandardMaterial({
      map: this.roadTex,
      roughness: 0.78,
      metalness: 0.12,
    });
    const roadGeo = new THREE.PlaneGeometry(CORRIDOR_WIDTH + 1.4, 96);
    const road = new THREE.Mesh(roadGeo, this.roadMat);
    road.rotation.x = -Math.PI / 2;
    road.position.set(0, 0, -28);
    road.receiveShadow = true;
    this.scene.add(road);

    // Side Concrete Jersey Barriers
    this.barrierTex = createBarrierTexture(initial.barrierColor);
    this.barrierMat = new THREE.MeshStandardMaterial({
      map: this.barrierTex,
      roughness: 0.72,
      metalness: 0.15,
    });
    const barrierGeo = new THREE.BoxGeometry(0.85, 1.25, 96);
    const leftBarrier = new THREE.Mesh(barrierGeo, this.barrierMat);
    leftBarrier.position.set(-CORRIDOR_HALF_WIDTH - 0.55, 0.62, -28);
    leftBarrier.castShadow = true;
    leftBarrier.receiveShadow = true;
    const rightBarrier = new THREE.Mesh(barrierGeo, this.barrierMat);
    rightBarrier.position.set(CORRIDOR_HALF_WIDTH + 0.55, 0.62, -28);
    rightBarrier.castShadow = true;
    rightBarrier.receiveShadow = true;
    this.scene.add(leftBarrier, rightBarrier);

    // Glowing Lane Divider Stripes
    const stripeGeo = new THREE.PlaneGeometry(0.22, 3.0);
    const stripeMat = new THREE.MeshBasicMaterial({ color: 0xe2e8f0 });
    for (let z = -74; z <= 14; z += 7.5) {
      const sLeft = new THREE.Mesh(stripeGeo, stripeMat);
      sLeft.rotation.x = -Math.PI / 2;
      sLeft.position.set(-CORRIDOR_HALF_WIDTH * 0.48, 0.02, z);
      const sRight = new THREE.Mesh(stripeGeo, stripeMat);
      sRight.rotation.x = -Math.PI / 2;
      sRight.position.set(CORRIDOR_HALF_WIDTH * 0.48, 0.02, z);
      this.stripes.push(sLeft, sRight);
      this.stripeGroup.add(sLeft, sRight);
    }
    this.scene.add(this.stripeGroup);

    // Cityscape Props (Buildings, Streetlights, Abandoned Vehicles)
    this.buildingTex = createBuildingTexture(initial.accentColor);
    this.buildingMat = new THREE.MeshStandardMaterial({
      map: this.buildingTex,
      roughness: 0.65,
      metalness: 0.2,
    });
    this.streetGlowMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
    this.buildCityscapeProps();
  }

  private buildCityscapeProps(): void {
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.6, roughness: 0.4 });
    const carMat = new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.45, roughness: 0.45 });
    const roofMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.85 });

    for (let i = 0; i < 16; i++) {
      const z = -76 + i * 6.2;
      for (const side of [-1, 1] as const) {
        const group = new THREE.Group();
        group.position.set(0, 0, z);

        // Building
        const bw = 5 + ((i * 7 + (side > 0 ? 3 : 1)) % 4);
        const bd = 4.6;
        const bh = 8 + ((i * 11 + (side > 0 ? 5 : 2)) % 14);
        const bx = side * (CORRIDOR_HALF_WIDTH + 5.2 + bw * 0.5);
        const bMesh = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), this.buildingMat);
        bMesh.position.set(bx, bh * 0.5 - 0.1, 0);
        bMesh.castShadow = true;
        bMesh.receiveShadow = true;
        group.add(bMesh);

        // Rooftop trim
        const roof = new THREE.Mesh(new THREE.BoxGeometry(bw + 0.3, 0.45, bd + 0.3), roofMat);
        roof.position.set(bx, bh - 0.05, 0);
        group.add(roof);

        // Streetlight every 2nd block
        if (i % 2 === 0) {
          const px = side * (CORRIDOR_HALF_WIDTH + 1.35);
          const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 4.6, 6), poleMat);
          pole.position.set(px, 2.3, 0);
          const arm = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.09, 0.09), poleMat);
          arm.position.set(px - side * 0.5, 4.55, 0);
          const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.12, 0.22), this.streetGlowMat);
          bulb.position.set(px - side * 0.95, 4.46, 0);
          group.add(pole, arm, bulb);
        }

        // Occasional abandoned car hull near shoulder
        if (i % 3 === (side > 0 ? 1 : 0)) {
          const cx = side * (CORRIDOR_HALF_WIDTH + 2.3);
          const carBody = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.65, 2.7), carMat);
          carBody.position.set(cx, 0.35, 1.4);
          carBody.rotation.y = side * 0.14;
          carBody.castShadow = true;
          const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.48, 1.4), roofMat);
          cabin.position.set(cx, 0.85, 1.35);
          cabin.rotation.y = side * 0.14;
          group.add(carBody, cabin);
        }

        this.scene.add(group);
        this.props.push({ group, z });
      }
    }
  }

  setQuality(quality: GraphicsQuality): void {
    this.quality = quality;
    const baseDpr = window.devicePixelRatio || 1;
    if (quality === 'low') {
      this.renderer.setPixelRatio(Math.min(1, baseDpr));
      this.renderer.shadowMap.enabled = false;
      this.dirLight.castShadow = false;
      this.bloomPass.enabled = false;
    } else if (quality === 'medium') {
      this.renderer.setPixelRatio(Math.min(1.5, baseDpr));
      this.renderer.shadowMap.enabled = true;
      this.dirLight.castShadow = true;
      this.bloomPass.enabled = false;
    } else {
      this.renderer.setPixelRatio(Math.min(2, baseDpr));
      this.renderer.shadowMap.enabled = true;
      this.dirLight.castShadow = true;
      this.bloomPass.enabled = true;
    }
    this.resize(window.innerWidth, window.innerHeight);
  }

  setBiome(biomeIndex: number): void {
    const theme = BIOME_THEMES[biomeIndex % BIOME_THEMES.length]!;
    this.scene.background = new THREE.Color(theme.skyHorizon);
    this.scene.fog = new THREE.FogExp2(theme.fogColor, 0.0145);
    this.skyUniforms.topColor.value.setHex(theme.skyTop);
    this.skyUniforms.bottomColor.value.setHex(theme.skyHorizon);
    this.streetGlowMat.color.setHex(theme.accentColor);

    this.roadTex.dispose();
    this.roadTex = createAsphaltTexture(theme.roadColor);
    this.roadMat.map = this.roadTex;
    this.roadMat.needsUpdate = true;

    this.barrierTex.dispose();
    this.barrierTex = createBarrierTexture(theme.barrierColor);
    this.barrierMat.map = this.barrierTex;
    this.barrierMat.needsUpdate = true;

    this.buildingTex.dispose();
    this.buildingTex = createBuildingTexture(theme.accentColor);
    this.buildingMat.map = this.buildingTex;
    this.buildingMat.needsUpdate = true;
  }

  addShake(amount: number, reducedMotion: boolean, shakeScale: number): void {
    if (reducedMotion || shakeScale <= 0) return;
    this.shakeIntensity = Math.min(0.65, this.shakeIntensity + amount * shakeScale);
  }

  update(dt: number, scrollSpeed: number): void {
    // Scroll road texture & lane stripes
    this.roadTex.offset.y -= (scrollSpeed * dt) / 13.5;

    for (const s of this.stripes) {
      s.position.z += scrollSpeed * dt;
      if (s.position.z > 16) {
        s.position.z -= 90;
      }
    }

    // Scroll roadside cityscape
    const propSpan = 16 * 6.2;
    for (const p of this.props) {
      p.z += scrollSpeed * dt;
      if (p.z > 20) {
        p.z -= propSpan;
      }
      p.group.position.z = p.z;
    }

    // Camera shake decay
    if (this.shakeIntensity > 0.001) {
      const sx = (Math.random() - 0.5) * this.shakeIntensity;
      const sy = (Math.random() - 0.5) * this.shakeIntensity * 0.7;
      this.camera.position.set(this.baseCamPos.x + sx, this.baseCamPos.y + sy, this.baseCamPos.z);
      this.shakeIntensity = Math.max(0, this.shakeIntensity - dt * 2.4);
    } else {
      this.camera.position.copy(this.baseCamPos);
    }
  }

  render(): void {
    if (this.quality === 'high') {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  }

  resize(width: number, height: number): void {
    const w = Math.max(1, width);
    const h = Math.max(1, height);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
    this.composer.setSize(w, h);
    this.bloomPass.setSize(w, h);
  }
}
