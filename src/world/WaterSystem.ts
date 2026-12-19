import * as THREE from 'three';
import { WATER_LEVEL } from '../types/game';
import type { TerrainManager } from './TerrainManager';
import type { ProceduralTextureSet } from '../utils/textures';

export class WaterSystem {
  public readonly group = new THREE.Group();
  private readonly waterMaterial: THREE.ShaderMaterial;
  private readonly waterfallMaterial: THREE.ShaderMaterial;
  private readonly mistPoints: THREE.Points;
  private readonly mistBase: Float32Array;
  private readonly mistCount = 90;
  private dockLight: THREE.PointLight | null = null;

  constructor(terrain: TerrainManager, textures: ProceduralTextureSet) {
    // Build lake surface slightly wider than basin so shoreline tucks cleanly under terrain
    const waterGeo = new THREE.PlaneGeometry(92, 82, 64, 64);
    waterGeo.rotateX(-Math.PI / 2);

    // Precompute depth per vertex so shader draws crisp shoreline foam & turquoise absorption
    const pos = waterGeo.attributes.position as THREE.BufferAttribute;
    const depths = new Float32Array(pos.count);
    for (let i = 0; i < pos.count; i++) {
      const wx = pos.getX(i) + 52;
      const wz = pos.getZ(i) + 12;
      depths[i] = Math.max(0, WATER_LEVEL - terrain.getHeightAt(wx, wz));
    }
    waterGeo.setAttribute('aDepth', new THREE.BufferAttribute(depths, 1));

    this.waterMaterial = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: {
        uTime: { value: 0 },
        uSunDir: { value: new THREE.Vector3(0.5, 0.55, -0.6).normalize() },
        uSunColor: { value: new THREE.Color('#ffdca4') },
        uSkyColor: { value: new THREE.Color('#4a6e8a') },
        uShallowColor: { value: new THREE.Color('#2d8c91') },
        uDeepColor: { value: new THREE.Color('#0c2a3a') },
        uFogColor: { value: new THREE.Color('#64798a') },
        uFogDensity: { value: 0.0058 },
      },
      vertexShader: `
        attribute float aDepth;
        uniform float uTime;
        varying vec3 vWorldPos;
        varying float vDepth;
        varying vec2 vUv;
        void main() {
          vUv = uv;
          vDepth = aDepth;
          vec3 p = position;
          float wave = sin(p.x * 0.28 + uTime * 1.15) * 0.055
                     + cos(p.z * 0.34 - uTime * 0.92) * 0.045
                     + sin((p.x + p.z) * 0.52 + uTime * 1.6) * 0.025;
          p.y += wave * smoothstep(0.0, 0.9, aDepth);
          vec4 worldPos = modelMatrix * vec4(p, 1.0);
          vWorldPos = worldPos.xyz;
          gl_Position = projectionMatrix * viewMatrix * worldPos;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform vec3 uSunDir;
        uniform vec3 uSunColor;
        uniform vec3 uSkyColor;
        uniform vec3 uShallowColor;
        uniform vec3 uDeepColor;
        uniform vec3 uFogColor;
        uniform float uFogDensity;
        varying vec3 vWorldPos;
        varying float vDepth;
        varying vec2 vUv;

        float hash(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
        }
        float vnoise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          vec2 u = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
            mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
            u.y
          );
        }

        void main() {
          vec2 p = vWorldPos.xz;
          float n1 = vnoise(p * 0.42 + vec2(uTime * 0.22, -uTime * 0.16));
          float n2 = vnoise(p * 0.95 - vec2(uTime * 0.18, uTime * 0.24));
          float n3 = vnoise(p * 2.1 + vec2(uTime * 0.34, uTime * 0.21));
          vec3 N = normalize(vec3((n1 - 0.5) * 0.22 + (n3 - 0.5) * 0.12, 1.0, (n2 - 0.5) * 0.22 + (n3 - 0.5) * 0.12));

          vec3 V = normalize(cameraPosition - vWorldPos);
          float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.4);

          float depthT = smoothstep(0.0, 3.6, vDepth);
          vec3 waterCol = mix(uShallowColor, uDeepColor, depthT);

          // Caustic shimmer in shallow water
          float caustic = smoothstep(0.56, 0.85, n1 * 0.5 + n2 * 0.5) * (1.0 - depthT) * 0.22;
          waterCol += vec3(0.42, 0.85, 0.88) * caustic;

          // Sky reflection via Fresnel
          vec3 refl = reflect(-V, N);
          vec3 skyRefl = mix(uSkyColor * 0.65, uSkyColor * 1.25, clamp(refl.y * 0.8 + 0.2, 0.0, 1.0));
          waterCol = mix(waterCol, skyRefl, clamp(fresnel * 0.85 + 0.12, 0.0, 0.88));

          // Sun specular sparkle
          vec3 H = normalize(uSunDir + V);
          float spec = pow(max(dot(N, H), 0.0), 96.0);
          waterCol += uSunColor * spec * 1.15;

          // Soft animated shoreline foam
          float foamNoise = vnoise(p * 1.35 + uTime * 0.3);
          float foamEdge = (1.0 - smoothstep(0.04, 0.52, vDepth + (foamNoise - 0.5) * 0.28));
          waterCol = mix(waterCol, vec3(0.86, 0.93, 0.95), foamEdge * 0.72);

          // Distance fog matching scene FogExp2
          float dist = length(cameraPosition - vWorldPos);
          float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * dist * dist);
          waterCol = mix(waterCol, uFogColor, clamp(fogFactor, 0.0, 1.0));

          float alpha = mix(0.48, 0.92, clamp(depthT + fresnel * 0.5, 0.0, 1.0));
          alpha = max(alpha, foamEdge * 0.85);
          gl_FragColor = vec4(waterCol, alpha);
        }
      `,
    });

    const lakeMesh = new THREE.Mesh(waterGeo, this.waterMaterial);
    lakeMesh.position.set(52, WATER_LEVEL, 12);
    lakeMesh.renderOrder = 2;
    this.group.add(lakeMesh);

    // Whispering Swamp murky water pool (-88, 54)
    const swampMat = this.waterMaterial.clone();
    swampMat.uniforms = THREE.UniformsUtils.clone(this.waterMaterial.uniforms);
    swampMat.uniforms.uShallowColor.value.set('#3b5436');
    swampMat.uniforms.uDeepColor.value.set('#162116');
    const swampGeo = new THREE.CircleGeometry(42, 32);
    swampGeo.rotateX(-Math.PI / 2);
    const swampDepth = new Float32Array(swampGeo.attributes.position.count).fill(1.4);
    swampGeo.setAttribute('aDepth', new THREE.BufferAttribute(swampDepth, 1));
    const swampMesh = new THREE.Mesh(swampGeo, swampMat);
    swampMesh.position.set(-88, WATER_LEVEL, 54);
    swampMesh.renderOrder = 2;
    this.group.add(swampMesh);

    // Winding southern Emerald River sheet feeding into Crystal Lake
    const riverGeo = new THREE.PlaneGeometry(54, 124, 10, 26);
    riverGeo.rotateX(-Math.PI / 2);
    const riverDepth = new Float32Array(riverGeo.attributes.position.count).fill(1.1);
    riverGeo.setAttribute('aDepth', new THREE.BufferAttribute(riverDepth, 1));
    const riverMesh = new THREE.Mesh(riverGeo, this.waterMaterial);
    riverMesh.position.set(16, WATER_LEVEL - 0.04, 72);
    riverMesh.rotation.y = 0.44;
    riverMesh.renderOrder = 1;
    this.group.add(riverMesh);

    // Waterfall spilling from the northern cliff at (63, y, -12) down into Crystal Lake
    const wfTop = terrain.getHeightAt(62, -16) + 0.6;
    const wfHeight = Math.max(8, wfTop - WATER_LEVEL + 0.6);
    const wfGeo = new THREE.CylinderGeometry(3.8, 5.2, wfHeight, 20, 14, true, -0.55, 1.1);
    this.waterfallMaterial = new THREE.ShaderMaterial({
      transparent: true,
      side: THREE.DoubleSide,
      depthWrite: false,
      uniforms: {
        uTime: { value: 0 },
        uColorTop: { value: new THREE.Color('#74b9c9') },
        uColorFoam: { value: new THREE.Color('#e3f4f8') },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform vec3 uColorTop;
        uniform vec3 uColorFoam;
        varying vec2 vUv;
        float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
        float noise(vec2 p) {
          vec2 i = floor(p); vec2 f = fract(p);
          vec2 u = f * f * (3.0 - 2.0 * f);
          return mix(mix(hash(i), hash(i+vec2(1,0)), u.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), u.x), u.y);
        }
        void main() {
          float s1 = noise(vec2(vUv.x * 16.0, vUv.y * 4.5 + uTime * 2.4));
          float s2 = noise(vec2(vUv.x * 28.0 + 3.0, vUv.y * 9.0 + uTime * 3.8));
          float streak = smoothstep(0.32, 0.85, s1 * 0.65 + s2 * 0.45);
          float edgeFade = smoothstep(0.0, 0.16, vUv.x) * smoothstep(1.0, 0.84, vUv.x);
          float bottomFoam = smoothstep(0.38, 0.0, vUv.y);
          vec3 col = mix(uColorTop, uColorFoam, clamp(streak * 0.72 + bottomFoam * 0.8, 0.0, 1.0));
          float alpha = (0.45 + streak * 0.4 + bottomFoam * 0.35) * edgeFade;
          gl_FragColor = vec4(col, alpha);
        }
      `,
    });

    const wfMesh = new THREE.Mesh(wfGeo, this.waterfallMaterial);
    wfMesh.position.set(62, WATER_LEVEL + wfHeight * 0.5 - 0.3, -15.5);
    wfMesh.rotation.y = Math.PI * 0.08;
    wfMesh.renderOrder = 3;
    this.group.add(wfMesh);

    // Rising waterfall mist particles
    const mistPos = new Float32Array(this.mistCount * 3);
    this.mistBase = new Float32Array(this.mistCount * 3);
    for (let i = 0; i < this.mistCount; i++) {
      const rx = 62 + (Math.random() - 0.5) * 9.5;
      const ry = WATER_LEVEL + Math.random() * 4.2;
      const rz = -10.5 + (Math.random() - 0.5) * 4.8;
      mistPos[i * 3] = rx;
      mistPos[i * 3 + 1] = ry;
      mistPos[i * 3 + 2] = rz;
      this.mistBase[i * 3] = rx;
      this.mistBase[i * 3 + 1] = ry;
      this.mistBase[i * 3 + 2] = rz;
    }
    const mistGeo = new THREE.BufferGeometry();
    mistGeo.setAttribute('position', new THREE.BufferAttribute(mistPos, 3));
    const mistMat = new THREE.PointsMaterial({
      map: textures.particleGlow,
      color: '#d9eff5',
      size: 2.8,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
      sizeAttenuation: true,
    });
    this.mistPoints = new THREE.Points(mistGeo, mistMat);
    this.mistPoints.renderOrder = 4;
    this.group.add(this.mistPoints);

    // Stylized weathered wooden shoreline dock / bridge spanning the shallow lake inlet
    const woodMat = new THREE.MeshStandardMaterial({
      map: textures.woodPlank.map,
      normalMap: textures.woodPlank.normalMap,
      roughnessMap: textures.woodPlank.roughnessMap,
      roughness: 0.85,
      metalness: 0.04,
      color: '#9e8468',
    });
    const pier = new THREE.Group();
    const deckY = WATER_LEVEL + 0.68;
    const plankGeo = new THREE.BoxGeometry(0.46, 0.09, 2.75);
    for (let i = 0; i < 18; i++) {
      const plank = new THREE.Mesh(plankGeo, woodMat);
      plank.position.set(26.5 + i * 0.54, deckY + (Math.sin(i * 1.9) * 0.015), 12.0 + Math.sin(i * 0.7) * 0.04);
      plank.rotation.y = Math.sin(i * 2.1) * 0.025;
      plank.castShadow = true;
      plank.receiveShadow = true;
      pier.add(plank);
    }
    const postGeo = new THREE.CylinderGeometry(0.11, 0.13, 3.8, 8);
    const beamGeo = new THREE.BoxGeometry(9.6, 0.14, 0.16);
    const railL = new THREE.Mesh(beamGeo, woodMat);
    railL.position.set(31.1, deckY + 0.78, 10.72);
    const railR = new THREE.Mesh(beamGeo, woodMat);
    railR.position.set(31.1, deckY + 0.78, 13.28);
    pier.add(railL, railR);

    for (let i = 0; i <= 3; i++) {
      const px = 26.8 + i * 2.85;
      for (const pz of [10.72, 13.28]) {
        const post = new THREE.Mesh(postGeo, woodMat);
        post.position.set(px, deckY - 0.95, pz);
        post.castShadow = true;
        post.receiveShadow = true;
        pier.add(post);
      }
    }
    // Glowing pier lantern at the end of the dock
    const lanternFrame = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.16, 0.34, 6),
      new THREE.MeshStandardMaterial({ color: '#2b2d30', metalness: 0.78, roughness: 0.4 })
    );
    lanternFrame.position.set(35.35, deckY + 1.06, 10.72);
    const lanternGlow = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.1, 0),
      new THREE.MeshStandardMaterial({ color: '#ffdf9e', emissive: '#ffaa44', emissiveIntensity: 2.2, roughness: 0.2 })
    );
    lanternGlow.position.copy(lanternFrame.position);
    pier.add(lanternFrame, lanternGlow);

    const dockLight = new THREE.PointLight('#ffbd6a', 6.5, 16, 1.8);
    dockLight.position.set(35.35, deckY + 1.25, 10.72);
    pier.add(dockLight);
    this.dockLight = dockLight;

    this.group.add(pier);
  }

  public update(
    elapsed: number,
    sunDir: THREE.Vector3,
    sunColor: THREE.Color,
    skyColor: THREE.Color,
    fogColor: THREE.Color,
    fogDensity: number,
    nightFactor = 0,
    duskFactor = 0,
    playerPos?: THREE.Vector3
  ): void {
    this.waterMaterial.uniforms.uTime.value = elapsed;
    this.waterMaterial.uniforms.uSunDir.value.copy(sunDir);
    this.waterMaterial.uniforms.uSunColor.value.copy(sunColor);
    this.waterMaterial.uniforms.uSkyColor.value.copy(skyColor);
    this.waterMaterial.uniforms.uFogColor.value.copy(fogColor);
    this.waterMaterial.uniforms.uFogDensity.value = fogDensity;

    // Realistic water color shift from bright turquoise day -> copper dusk -> dark sapphire night
    const shallow = this.waterMaterial.uniforms.uShallowColor.value as THREE.Color;
    const deep = this.waterMaterial.uniforms.uDeepColor.value as THREE.Color;
    shallow.set('#2c7d82').lerp(new THREE.Color('#4a5c6b'), duskFactor * 0.45).lerp(new THREE.Color('#0c2136'), nightFactor * 0.85);
    deep.set('#0c2a3a').lerp(new THREE.Color('#181f2e'), duskFactor * 0.4).lerp(new THREE.Color('#040b14'), nightFactor * 0.88);

    const wfTop = this.waterfallMaterial.uniforms.uColorTop.value as THREE.Color;
    const wfFoam = this.waterfallMaterial.uniforms.uColorFoam.value as THREE.Color;
    wfTop.set('#6aaab8').lerp(new THREE.Color('#1f3854'), nightFactor * 0.78);
    wfFoam.set('#deeff4').lerp(new THREE.Color('#5a7ba3'), nightFactor * 0.72);
    this.waterfallMaterial.uniforms.uTime.value = elapsed;

    // Disable dock point light and skip waterfall mist CPU updates when player is far away
    if (this.dockLight && playerPos) {
      const dPier = (35.35 - playerPos.x) * (35.35 - playerPos.x) + (10.72 - playerPos.z) * (10.72 - playerPos.z);
      this.dockLight.visible = dPier < 42 * 42;
    }

    if (playerPos) {
      const dWf = (66 - playerPos.x) * (66 - playerPos.x) + (-20 - playerPos.z) * (-20 - playerPos.z);
      this.mistPoints.visible = dWf < 90 * 90;
      if (!this.mistPoints.visible) return;
    }

    const attr = this.mistPoints.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < this.mistCount; i++) {
      const phase = elapsed * 0.65 + i * 0.37;
      const lift = (phase % 1.0) * 4.6;
      attr.setXYZ(
        i,
        this.mistBase[i * 3] + Math.sin(elapsed * 0.5 + i) * 0.85,
        WATER_LEVEL + lift * 0.9,
        this.mistBase[i * 3 + 2] + Math.cos(elapsed * 0.4 + i) * 0.75 + lift * 0.4
      );
    }
    attr.needsUpdate = true;
  }

  public dispose(): void {
    this.waterMaterial.dispose();
    this.waterfallMaterial.dispose();
    this.group.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh || (obj as THREE.Points).isPoints) {
        (obj as THREE.Mesh).geometry?.dispose();
      }
    });
  }
}
