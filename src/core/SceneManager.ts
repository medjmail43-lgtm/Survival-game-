import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { GraphicsQuality } from '../types/game';
import { clamp, lerp } from '../utils/noise';

const _colA = new THREE.Color();
const _colB = new THREE.Color();
const _colC = new THREE.Color();

export class SceneManager {
  public readonly scene: THREE.Scene;
  public readonly camera: THREE.PerspectiveCamera;
  public readonly renderer: THREE.WebGLRenderer;
  public readonly isSoftwareGl: boolean;
  public readonly isMobileDevice: boolean;

  public readonly sunLight: THREE.DirectionalLight;
  public readonly hemiLight: THREE.HemisphereLight;
  public readonly rimLight: THREE.DirectionalLight;
  public readonly fog: THREE.FogExp2;

  public readonly sunDirection = new THREE.Vector3(0.52, 0.35, -0.78).normalize();
  public readonly sunColor = new THREE.Color('#ffd39a');
  public readonly skyHorizonColor = new THREE.Color('#8494a1');
  public dayFactor = 0.85;
  public nightFactor = 0.0;
  public duskFactor = 0.25;
  public timeOfDay = 0.29;
  public timeLabel = 'Morning';

  private baseExposure = 1.06;
  private baseFogDensity = 0.0044;
  private readonly skyMesh: THREE.Mesh;
  private readonly skyMaterial: THREE.ShaderMaterial;
  private readonly maxAnisotropy: number;
  private readonly shadowTarget = new THREE.Object3D();

  constructor(container: HTMLElement) {
    this.isMobileDevice =
      typeof window !== 'undefined' &&
      (/Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) ||
        ('ontouchstart' in window && navigator.maxTouchPoints > 0));

    this.isSoftwareGl = (() => {
      try {
        const gl = document.createElement('canvas').getContext('webgl2');
        if (!gl) return true;
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
        const gpu = String(gl.getParameter(param));
        gl.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#273545');

    this.fog = new THREE.FogExp2('#637587', 0.0044);
    this.scene.fog = this.fog;

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    this.camera = new THREE.PerspectiveCamera(68, width / height, 0.1, 760);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl && !this.isMobileDevice,
      powerPreference: 'high-performance',
      stencil: false,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;
    const defaultDpr = this.isSoftwareGl
      ? 1
      : this.isMobileDevice
        ? Math.min(window.devicePixelRatio, 1.0)
        : Math.min(window.devicePixelRatio, 1.75);
    this.renderer.setPixelRatio(defaultDpr);
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = this.isMobileDevice ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
    this.maxAnisotropy = this.isMobileDevice ? 1 : Math.min(8, this.renderer.capabilities.getMaxAnisotropy() || 1);

    container.appendChild(this.renderer.domElement);

    // Zero-dependency procedural PMREM environment for believable PBR metals/crystals
    // Note: scene.environmentIntensity is dynamically modulated by day/night so trees
    // and terrain NEVER stay bright white/green at night!
    const pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.65;
    pmremGenerator.dispose();

    // Primary directional light (Sun during day/dawn/dusk, silvery Moon at night)
    this.sunLight = new THREE.DirectionalLight('#ffd39a', 2.45);
    this.sunLight.position.set(50, 62, -70);
    this.sunLight.castShadow = !this.isSoftwareGl;
    const shadowSize = this.isMobileDevice ? 1024 : 2048;
    this.sunLight.shadow.mapSize.set(shadowSize, shadowSize);
    this.sunLight.shadow.camera.near = 12;
    this.sunLight.shadow.camera.far = 210;
    const d = this.isMobileDevice ? 48 : 66;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.03;
    this.scene.add(this.shadowTarget);
    this.sunLight.target = this.shadowTarget;
    this.scene.add(this.sunLight);

    // Physically color-matched sky/earth hemisphere bounce (changes completely at night vs sunrise vs noon)
    this.hemiLight = new THREE.HemisphereLight('#8cb2d6', '#333b27', 0.85);
    this.scene.add(this.hemiLight);

    // Soft atmospheric rim fill opposite the sun/moon
    this.rimLight = new THREE.DirectionalLight('#7a9ec2', 0.36);
    this.rimLight.position.set(-45, 24, 55);
    this.scene.add(this.rimLight);

    // Atmospheric Eclipse Sky Dome (smaller radius stays inside tightened camera.far)
    const skyGeo = new THREE.SphereGeometry(240, 22, 14);
    this.skyMaterial = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        uTime: { value: 0 },
        uZenithColor: { value: new THREE.Color('#1c3c63') },
        uHorizonColor: { value: new THREE.Color('#8c9fae') },
        uSunDir: { value: this.sunDirection.clone() },
        uSunColor: { value: new THREE.Color('#ffd39a') },
        uStarOpacity: { value: 0.25 },
        uNightFactor: { value: 0.0 },
      },
      vertexShader: `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform vec3 uZenithColor;
        uniform vec3 uHorizonColor;
        uniform vec3 uSunDir;
        uniform vec3 uSunColor;
        uniform float uStarOpacity;
        uniform float uNightFactor;
        varying vec3 vDir;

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
        float fbm(vec2 p) {
          float s = 0.0;
          float a = 0.5;
          for (int i = 0; i < 3; i++) {
            s += a * vnoise(p);
            p *= 2.03;
            a *= 0.5;
          }
          return s;
        }

        void main() {
          vec3 dir = normalize(vDir);
          float h = clamp(dir.y, 0.0, 1.0);
          vec3 col = mix(uHorizonColor, uZenithColor, pow(h, 0.52));

          float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
          float ang = acos(clamp(sunDot, -1.0, 1.0));

          // Warm sunrise/day horizon scattering & sun/moon halo
          col += uSunColor * pow(sunDot, 4.5) * mix(0.42, 0.16, uNightFactor);
          col += uSunColor * pow(sunDot, 32.0) * mix(0.62, 0.34, uNightFactor);

          // Eclipsed Sun corona during day/dawn/dusk, glowing silver Moon at night
          float corona = exp(-abs(ang - 0.052) * 44.0) * mix(1.4, 0.35, uNightFactor);
          float outerHalo = exp(-ang * 7.2) * mix(0.42, 0.22, uNightFactor);
          float coreDisc = smoothstep(0.041, 0.050, ang);
          vec3 coreColor = mix(vec3(0.03, 0.03, 0.05), vec3(0.84, 0.90, 1.0), uNightFactor);
          col += uSunColor * (corona + outerHalo);
          col = mix(coreColor, col, coreDisc);

          // Subtle soft clouds illuminated by sun/moon
          if (dir.y > 0.02) {
            vec2 cloudUv = dir.xz / (dir.y + 0.18) * 1.65 + vec2(uTime * 0.008, -uTime * 0.005);
            float c = smoothstep(0.44, 0.78, fbm(cloudUv));
            vec3 cloudCol = mix(uHorizonColor * 1.08, uSunColor * mix(0.95, 0.52, uNightFactor), pow(sunDot, 2.8) * 0.55);
            col = mix(col, cloudCol, c * mix(0.36, 0.18, uNightFactor) * smoothstep(0.02, 0.26, dir.y));
          }

          // Crisp night starfield
          if (uStarOpacity > 0.05) {
            vec2 starUv = floor(dir.xz / max(dir.y + 0.35, 0.15) * 185.0);
            float s = hash(starUv);
            if (s > 0.9958 && dir.y > 0.08 && ang > 0.09) {
              float twinkle = 0.65 + 0.35 * sin(uTime * 2.1 + s * 60.0);
              col += vec3(0.85, 0.92, 1.0) * uStarOpacity * twinkle * smoothstep(0.08, 0.42, dir.y);
            }
          }

          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    this.skyMesh = new THREE.Mesh(skyGeo, this.skyMaterial);
    this.skyMesh.renderOrder = -10;
    this.scene.add(this.skyMesh);

    this.applyTimeOfDay(0.29);
  }

  public getMaxAnisotropy(): number {
    return this.maxAnisotropy;
  }

  public applyGraphicsConfig(cfg: import('../graphics/types').GraphicsConfig, dynamicRes: import('../graphics/DynamicResolution').DynamicResolution): void {
    dynamicRes.apply(this.renderer, cfg.resolutionScale, this.isMobileDevice, this.isSoftwareGl);

    if (this.isSoftwareGl || cfg.shadows === 'off') {
      this.renderer.shadowMap.enabled = false;
      this.sunLight.castShadow = false;
    } else {
      this.renderer.shadowMap.enabled = true;
      this.sunLight.castShadow = true;
      const mapSize = cfg.shadows === 'high' ? 2048 : cfg.shadows === 'medium' ? 1024 : 512;
      const finalMap = this.isMobileDevice ? Math.min(1024, mapSize) : mapSize;
      this.sunLight.shadow.mapSize.set(finalMap, finalMap);
      const d = cfg.shadows === 'high' ? 68 : cfg.shadows === 'medium' ? 48 : 34;
      this.sunLight.shadow.camera.left = -d;
      this.sunLight.shadow.camera.right = d;
      this.sunLight.shadow.camera.top = d;
      this.sunLight.shadow.camera.bottom = -d;
      this.sunLight.shadow.camera.updateProjectionMatrix();
      this.sunLight.shadow.map?.dispose();
      this.sunLight.shadow.map = null;
    }

    const farMeters =
      cfg.viewDistance === 'near'
        ? this.isMobileDevice ? 225 : 280
        : cfg.viewDistance === 'medium'
          ? this.isMobileDevice ? 305 : 390
          : this.isMobileDevice ? 405 : 560;
    this.camera.far = farMeters;
    this.camera.updateProjectionMatrix();
    this.hemiLight.intensity = cfg.ambientOcclusion === 'off' ? 0.62 : cfg.ambientOcclusion === 'low' ? 0.78 : 0.94;
  }

  public applyGraphicsQuality(quality: GraphicsQuality): void {
    if (this.isSoftwareGl) {
      this.renderer.setPixelRatio(1);
      this.renderer.shadowMap.enabled = false;
      this.sunLight.castShadow = false;
      return;
    }

    if (quality === 'low') {
      this.renderer.setPixelRatio(this.isMobileDevice ? 0.85 : 1);
      this.renderer.shadowMap.enabled = false;
      this.sunLight.castShadow = false;
      this.camera.far = 265;
    } else if (quality === 'medium') {
      this.renderer.setPixelRatio(this.isMobileDevice ? 1.0 : Math.min(window.devicePixelRatio, 1.4));
      this.renderer.shadowMap.enabled = true;
      this.sunLight.castShadow = true;
      this.sunLight.shadow.mapSize.set(1024, 1024);
      const d = this.isMobileDevice ? 38 : 48;
      this.sunLight.shadow.camera.left = -d;
      this.sunLight.shadow.camera.right = d;
      this.sunLight.shadow.camera.top = d;
      this.sunLight.shadow.camera.bottom = -d;
      this.camera.far = 310;
    } else {
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, this.isMobileDevice ? 1.25 : 2));
      this.renderer.shadowMap.enabled = true;
      this.sunLight.castShadow = true;
      this.sunLight.shadow.mapSize.set(this.isMobileDevice ? 1024 : 2048, this.isMobileDevice ? 1024 : 2048);
      const d = this.isMobileDevice ? 48 : 66;
      this.sunLight.shadow.camera.left = -d;
      this.sunLight.shadow.camera.right = d;
      this.sunLight.shadow.camera.top = d;
      this.sunLight.shadow.camera.bottom = -d;
      this.camera.far = 520;
    }
    this.camera.updateProjectionMatrix();
    this.sunLight.shadow.camera.updateProjectionMatrix();
    this.sunLight.shadow.map?.dispose();
    this.sunLight.shadow.map = null;
  }

  public applyTimeOfDay(timeOfDay: number): void {
    const t = ((timeOfDay % 1) + 1) % 1;
    this.timeOfDay = t;

    // 0.00-0.18 = Night, 0.18-0.34 = Sunrise/Morning, 0.34-0.60 = Day, 0.60-0.78 = Sunset/Dusk, 0.78-1.0 = Night
    const sunOrbit = Math.sin((t - 0.19) * Math.PI * 2); // > 0 is daytime, < 0 is night
    const sunAz = (t - 0.48) * Math.PI * 1.45;
    const rawElev = sunOrbit * 0.76;

    const dayFactor = smoothstepLite(-0.08, 0.36, rawElev);
    const nightFactor = 1 - smoothstepLite(-0.14, 0.16, rawElev);
    const duskFactor = clamp(1 - Math.abs(rawElev - 0.12) / 0.24, 0, 1);

    this.dayFactor = dayFactor;
    this.nightFactor = nightFactor;
    this.duskFactor = duskFactor;

    if (t >= 0.18 && t < 0.27) this.timeLabel = 'Dawn';
    else if (t >= 0.27 && t < 0.42) this.timeLabel = 'Morning';
    else if (t >= 0.42 && t < 0.60) this.timeLabel = 'Midday';
    else if (t >= 0.60 && t < 0.76) this.timeLabel = 'Sunset';
    else this.timeLabel = 'Night';

    // When sun sets below horizon, seamlessly swap directional source up to the Moon arc
    const activeElev = nightFactor > 0.55 ? 0.36 + Math.abs(rawElev) * 0.38 : Math.max(0.11, rawElev);
    const activeAz = nightFactor > 0.55 ? sunAz + Math.PI : sunAz;
    this.sunDirection
      .set(
        Math.sin(activeAz) * Math.cos(Math.asin(clamp(activeElev, -1, 1))),
        activeElev,
        -Math.cos(activeAz)
      )
      .normalize();

    // Rich, realistic color-temperature grading for sky, horizon, sun/moon, and ground bounce
    _colA.set('#050a14'); // Night zenith
    _colB.set('#183b68'); // Deeper crisp Skyrim-inspired day zenith
    _colC.set('#2c2246'); // Dusk zenith
    const zenith = _colA.clone().lerp(_colB, dayFactor).lerp(_colC, duskFactor * 0.52);

    _colA.set('#0d1a2e'); // Night misty horizon
    _colB.set('#93abc0'); // Crisp atmospheric horizon haze
    _colC.set('#cc7d52'); // Warm golden sunrise / sunset haze
    const horizon = _colA.clone().lerp(_colB, dayFactor).lerp(_colC, duskFactor * 0.68);

    _colA.set('#6e9be6'); // Silvery-blue moonlight
    _colB.set('#fff0cd'); // Warm natural golden daylight sun
    _colC.set('#ff9248'); // Dramatic amber sunset / dawn
    const lightCol = _colA.clone().lerp(_colB, dayFactor).lerp(_colC, duskFactor * 0.78);

    // CRITICAL FIX: Scale studio PMREM RoomEnvironment down dramatically at night
    // so trees, foliage, stones, and terrain are genuinely dark & moonlit instead of glowing studio green!
    this.scene.environmentIntensity = lerp(0.06, 0.88, dayFactor);

    // Primary directional light intensity (dim cool moon at night, vivid golden morning, bright noon)
    this.sunLight.color.copy(lightCol);
    this.sunLight.intensity = lerp(0.6, 2.85, dayFactor) + duskFactor * 0.42;

    // Sky/Ground Hemisphere light tinted to match real atmospheric bounce on trees & terrain
    const hemiSky = new THREE.Color('#132544')
      .lerp(new THREE.Color('#9bc5eb'), dayFactor)
      .lerp(new THREE.Color('#d68b66'), duskFactor * 0.46);
    const hemiGround = new THREE.Color('#050a11')
      .lerp(new THREE.Color('#3b4827'), dayFactor)
      .lerp(new THREE.Color('#2c2419'), duskFactor * 0.35);
    this.hemiLight.color.copy(hemiSky);
    this.hemiLight.groundColor.copy(hemiGround);
    this.hemiLight.intensity = lerp(0.28, 0.96, dayFactor);

    // Rim fill light shifts from dim cool moon-rim to soft daylight sky bounce
    this.rimLight.color.copy(new THREE.Color('#3b64a8').lerp(new THREE.Color('#94b8db'), dayFactor));
    this.rimLight.intensity = lerp(0.22, 0.5, dayFactor);

    // Sky dome shader uniforms
    this.skyMaterial.uniforms.uZenithColor.value.copy(zenith);
    this.skyMaterial.uniforms.uHorizonColor.value.copy(horizon);
    this.skyMaterial.uniforms.uSunDir.value.copy(this.sunDirection);
    this.skyMaterial.uniforms.uSunColor.value.copy(lightCol);
    this.skyMaterial.uniforms.uStarOpacity.value = clamp(nightFactor * 1.15 + duskFactor * 0.2, 0, 1);
    this.skyMaterial.uniforms.uNightFactor.value = nightFactor;

    this.skyHorizonColor.copy(horizon);
    this.sunColor.copy(lightCol);
    this.scene.background = this.skyHorizonColor;

    this.baseFogDensity = lerp(0.0072, 0.0035, dayFactor) + duskFactor * 0.0009;
    this.fog.color.copy(horizon);
    this.fog.density = this.baseFogDensity;

    // Cinematic exposure adjustment (rich dark shadows at night, balanced sunlit day)
    this.baseExposure = lerp(0.76, 1.12, dayFactor) + duskFactor * 0.08;
    this.renderer.toneMappingExposure = this.baseExposure;
  }

  public update(elapsed: number, playerPos: THREE.Vector3, isUnderwater: boolean): void {
    this.skyMaterial.uniforms.uTime.value = elapsed;
    this.skyMesh.position.copy(playerPos);

    this.shadowTarget.position.set(playerPos.x, playerPos.y, playerPos.z);
    this.shadowTarget.updateMatrixWorld();
    this.sunLight.position.copy(playerPos).addScaledVector(this.sunDirection, 92);

    if (isUnderwater) {
      this.fog.color.set('#0b2c3b');
      this.fog.density = 0.065;
      this.renderer.toneMappingExposure = 0.85;
    } else {
      this.fog.color.copy(this.skyHorizonColor);
      this.fog.density = this.baseFogDensity;
      this.renderer.toneMappingExposure = this.baseExposure;
    }
  }

  public resize(width: number, height: number): void {
    if (width <= 0 || height <= 0) return;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  }

  public render(): void {
    this.renderer.render(this.scene, this.camera);
  }

  public dispose(): void {
    this.skyMesh.geometry.dispose();
    this.skyMaterial.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}

function smoothstepLite(e0: number, e1: number, x: number): number {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
}
