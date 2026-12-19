import * as THREE from 'three';
import type { BoxCollider, CircleCollider, WalkablePlatform } from '../types/game';
import type { TerrainManager } from './TerrainManager';
import type { ProceduralTextureSet } from '../utils/textures';
import { SeededRandom } from '../utils/noise';

/**
 * Handcrafted medieval settlements, giant hollow ancient trees with enterable
 * root caves holding glowing diamonds, ruined watchtowers, and roadside shrines.
 * Shares procedural PBR materials and distance-gates every PointLight (<= 46m)
 * so Galaxy A05s stays smooth and cool.
 */
export class VillagesManager {
  public readonly group = new THREE.Group();
  public readonly colliders: CircleCollider[] = [];
  public readonly boxColliders: BoxCollider[] = [];
  public readonly platforms: WalkablePlatform[] = [];
  public readonly interactiveProps: Array<{ name: string; position: THREE.Vector3; radius: number }> = [];

  private readonly lights: Array<{ light: THREE.PointLight; baseIntensity: number; phase: number }> = [];
  private readonly crystals: Array<{ mesh: THREE.Object3D; baseY: number; phase: number }> = [];

  constructor(terrain: TerrainManager, textures: ProceduralTextureSet) {
    const woodMat = new THREE.MeshStandardMaterial({
      map: textures.woodPlank.map,
      normalMap: textures.woodPlank.normalMap,
      roughnessMap: textures.woodPlank.roughnessMap,
      roughness: 0.88,
      color: '#9b744f',
    });
    const darkWoodMat = new THREE.MeshStandardMaterial({
      map: textures.barkOak.map,
      normalMap: textures.barkOak.normalMap,
      roughness: 0.94,
      color: '#4e3927',
    });
    const stoneMat = new THREE.MeshStandardMaterial({
      map: textures.stoneMoss.map,
      normalMap: textures.stoneMoss.normalMap,
      roughnessMap: textures.stoneMoss.roughnessMap,
      roughness: 0.9,
      color: '#b5b2a8',
    });
    const sandstoneMat = new THREE.MeshStandardMaterial({
      map: textures.sandstone.map,
      normalMap: textures.sandstone.normalMap,
      roughnessMap: textures.sandstone.roughnessMap,
      roughness: 0.9,
      color: '#d9b480',
    });
    const roofSlateMat = new THREE.MeshStandardMaterial({
      map: textures.slateRoof.map,
      normalMap: textures.slateRoof.normalMap,
      roughnessMap: textures.slateRoof.roughnessMap,
      roughness: 0.68,
      metalness: 0.18,
      color: '#4e5869',
    });
    const snowMat = new THREE.MeshStandardMaterial({
      color: '#e5eef6',
      roughness: 0.86,
      metalness: 0.04,
    });
    const ironMat = new THREE.MeshStandardMaterial({
      color: '#2f343c',
      metalness: 0.82,
      roughness: 0.35,
    });
    const windowGlowMat = new THREE.MeshStandardMaterial({
      color: '#ffe09b',
      emissive: '#ff9d3b',
      emissiveIntensity: 1.5,
      roughness: 0.35,
    });
    const clothWarmMat = new THREE.MeshStandardMaterial({
      color: '#993a32',
      roughness: 0.9,
      side: THREE.DoubleSide,
    });
    const clothSandMat = new THREE.MeshStandardMaterial({
      color: '#c98e49',
      roughness: 0.92,
      side: THREE.DoubleSide,
    });
    const oakBarkMat = new THREE.MeshStandardMaterial({
      map: textures.barkOak.map,
      normalMap: textures.barkOak.normalMap,
      roughnessMap: textures.barkOak.roughnessMap,
      roughness: 0.96,
      color: '#5a4430',
    });
    const canopyMat = new THREE.MeshStandardMaterial({
      map: textures.leafCluster,
      alphaTest: 0.42,
      side: THREE.DoubleSide,
      roughness: 0.84,
      color: '#486638',
    });
    const diamondMat = new THREE.MeshPhysicalMaterial({
      color: '#d8fbff',
      emissive: '#3ee0ff',
      emissiveIntensity: 1.45,
      roughness: 0.08,
      metalness: 0.25,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
      normalMap: textures.crystalMap.normalMap,
    });

    // 1. Three complete remote villages tailored to their biome
    this.buildForestVillage(terrain, 38, 62, woodMat, darkWoodMat, stoneMat, roofSlateMat, windowGlowMat, clothWarmMat, ironMat);
    this.buildDesertOutpost(terrain, -148, 22, sandstoneMat, woodMat, darkWoodMat, windowGlowMat, clothSandMat, ironMat);
    this.buildFrostwatchVillage(terrain, 18, -168, woodMat, darkWoodMat, stoneMat, roofSlateMat, snowMat, windowGlowMat, ironMat);

    // 2. Three Giant Hollow Ancient Trees with enterable root caves containing glowing diamonds
    this.buildGiantHollowTree(terrain, -54, 18, 0.28, 'Elder Hollow Oak', oakBarkMat, canopyMat, stoneMat, diamondMat);
    this.buildGiantHollowTree(terrain, 86, 48, -2.35, 'Heartwood Cavern', oakBarkMat, canopyMat, stoneMat, diamondMat);
    this.buildGiantHollowTree(terrain, -18, -82, 1.32, 'Crownroot Hollow', oakBarkMat, canopyMat, stoneMat, diamondMat);

    // 3. Abandoned Watchtowers & Roadside Shrines enriching exploration
    this.buildRuinedWatchtower(terrain, -16, 48, stoneMat, woodMat, ironMat);
    this.buildRuinedWatchtower(terrain, 68, -46, stoneMat, woodMat, ironMat);
    this.buildRoadShrine(terrain, 16, 36, stoneMat, diamondMat);
    this.buildRoadShrine(terrain, -82, 16, stoneMat, diamondMat);
    this.buildRoadShrine(terrain, 26, -112, stoneMat, diamondMat);
  }

  private addOrientedBoxCollider(
    originX: number,
    originZ: number,
    originRotY: number,
    localX: number,
    localZ: number,
    halfW: number,
    halfD: number,
    localRotY: number,
    tag: string
  ): void {
    const cos = Math.cos(originRotY);
    const sin = Math.sin(originRotY);
    // Match Three.js Y-rotation convention: x' = x*cos + z*sin, z' = -x*sin + z*cos
    const wx = originX + localX * cos + localZ * sin;
    const wz = originZ - localX * sin + localZ * cos;
    this.boxColliders.push({
      cx: wx,
      cz: wz,
      halfW,
      halfD,
      rotY: originRotY + localRotY,
      tag,
    });
  }

  private buildCottage(
    terrain: TerrainManager,
    x: number,
    z: number,
    rotY: number,
    w: number,
    d: number,
    h: number,
    wallMat: THREE.Material,
    trimMat: THREE.Material,
    baseMat: THREE.Material,
    roofMat: THREE.Material,
    windowMat: THREE.Material,
    snowCapMat?: THREE.Material
  ): THREE.Group {
    const y = terrain.getHeightAt(x, z);
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.rotation.y = rotY;

    // Grounded stone foundation plinth
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(w + 0.55, 0.72, d + 0.55), baseMat);
    plinth.position.y = 0.28;
    plinth.receiveShadow = true;
    plinth.castShadow = true;
    g.add(plinth);

    // Main cabin body
    const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat);
    body.position.y = 0.64 + h * 0.5;
    body.castShadow = true;
    body.receiveShadow = true;
    g.add(body);

    // Corner timber framing posts
    const postGeo = new THREE.BoxGeometry(0.32, h + 0.2, 0.32);
    for (const sx of [-w * 0.5, w * 0.5]) {
      for (const sz of [-d * 0.5, d * 0.5]) {
        const post = new THREE.Mesh(postGeo, trimMat);
        post.position.set(sx, 0.64 + h * 0.5, sz);
        post.castShadow = true;
        g.add(post);
      }
    }

    // Cross horizontal timber lintel
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(w + 0.16, 0.22, d + 0.16), trimMat);
    lintel.position.y = 0.64 + h * 0.96;
    g.add(lintel);

    // Pitched gable roof
    const roofH = Math.max(2.0, d * 0.42);
    const roofShape = new THREE.Shape();
    roofShape.moveTo(-d * 0.62, 0);
    roofShape.lineTo(0, roofH);
    roofShape.lineTo(d * 0.62, 0);
    roofShape.closePath();
    const roofGeo = new THREE.ExtrudeGeometry(roofShape, {
      depth: w + 0.9,
      bevelEnabled: false,
    });
    roofGeo.rotateY(Math.PI * 0.5);
    roofGeo.translate(-(w + 0.9) * 0.5, 0.64 + h, 0);
    const roof = new THREE.Mesh(roofGeo, roofMat);
    roof.castShadow = true;
    roof.receiveShadow = true;
    g.add(roof);

    if (snowCapMat) {
      const capGeo = new THREE.ExtrudeGeometry(roofShape, {
        depth: w + 1.0,
        bevelEnabled: false,
      });
      capGeo.rotateY(Math.PI * 0.5);
      capGeo.translate(-(w + 1.0) * 0.5, 0.64 + h + 0.18, 0);
      capGeo.scale(1.01, 0.55, 1.02);
      const cap = new THREE.Mesh(capGeo, snowCapMat);
      cap.position.y = (0.64 + h) * 0.45;
      g.add(cap);
    }

    // Stone chimney rising above roof ridge
    const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.85, roofH + 2.2, 0.85), baseMat);
    chimney.position.set(w * 0.28, 0.64 + h + roofH * 0.45, -d * 0.22);
    chimney.castShadow = true;
    g.add(chimney);

    // Oak front door & stone step
    const door = new THREE.Mesh(new THREE.BoxGeometry(1.15, 2.05, 0.16), trimMat);
    door.position.set(0, 1.62, d * 0.5 + 0.04);
    const step = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.36, 0.72), baseMat);
    step.position.set(0, 0.22, d * 0.5 + 0.34);
    g.add(door, step);

    // Glowing warm windows framed on front and side walls
    const winGeo = new THREE.BoxGeometry(0.76, 0.76, 0.12);
    const frameGeo = new THREE.BoxGeometry(0.94, 0.94, 0.09);
    const wPos: Array<[number, number, number, number]> = [
      [-w * 0.3, 2.0, d * 0.5 + 0.05, 0],
      [w * 0.3, 2.0, d * 0.5 + 0.05, 0],
      [w * 0.5 + 0.05, 2.0, 0, Math.PI * 0.5],
      [-w * 0.5 - 0.05, 2.0, 0, Math.PI * 0.5],
    ];
    for (const [wx, wy, wz, ry] of wPos) {
      const f = new THREE.Mesh(frameGeo, trimMat);
      f.position.set(wx, wy, wz);
      f.rotation.y = ry;
      const pane = new THREE.Mesh(winGeo, windowMat);
      pane.position.set(wx, wy, wz);
      pane.rotation.y = ry;
      g.add(f, pane);
    }

    // Solid oriented collider so player cannot clip into cottages
    this.boxColliders.push({
      cx: x,
      cz: z,
      halfW: w * 0.5 + 0.24,
      halfD: d * 0.5 + 0.24,
      rotY,
      tag: 'village_house',
    });

    this.group.add(g);
    return g;
  }

  private buildVillageWell(
    terrain: TerrainManager,
    x: number,
    z: number,
    stoneMat: THREE.Material,
    woodMat: THREE.Material,
    roofMat: THREE.Material
  ): void {
    const y = terrain.getHeightAt(x, z);
    const g = new THREE.Group();
    g.position.set(x, y, z);

    const rim = new THREE.Mesh(new THREE.CylinderGeometry(1.35, 1.48, 1.05, 10), stoneMat);
    rim.position.y = 0.45;
    rim.castShadow = true;
    rim.receiveShadow = true;
    const waterDisc = new THREE.Mesh(
      new THREE.CylinderGeometry(1.06, 1.06, 0.08, 10),
      new THREE.MeshStandardMaterial({ color: '#1b6d8a', roughness: 0.12, metalness: 0.2 })
    );
    waterDisc.position.y = 0.85;
    const pGeo = new THREE.BoxGeometry(0.18, 2.2, 0.18);
    const pL = new THREE.Mesh(pGeo, woodMat);
    pL.position.set(-1.12, 1.8, 0);
    const pR = pL.clone();
    pR.position.x = 1.12;
    const cross = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.25, 6), woodMat);
    cross.rotation.z = Math.PI * 0.5;
    cross.position.y = 2.05;
    const cap = new THREE.Mesh(new THREE.ConeGeometry(1.9, 1.15, 4), roofMat);
    cap.rotation.y = Math.PI * 0.25;
    cap.position.y = 3.25;
    cap.castShadow = true;
    g.add(rim, waterDisc, pL, pR, cross, cap);

    this.colliders.push({ x, z, radius: 1.55, tag: 'village_well' });
    this.group.add(g);
  }

  private buildLanternPost(
    terrain: TerrainManager,
    x: number,
    z: number,
    woodMat: THREE.Material,
    ironMat: THREE.Material,
    glowMat: THREE.Material,
    addLight: boolean,
    colorHex = '#ffaa55'
  ): void {
    const y = terrain.getHeightAt(x, z);
    const g = new THREE.Group();
    g.position.set(x, y, z);

    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 3.2, 6), woodMat);
    post.position.y = 1.55;
    post.castShadow = true;
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.1, 0.1), ironMat);
    arm.position.set(0.32, 3.05, 0);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.22, 6), ironMat);
    cap.position.set(0.62, 2.86, 0);
    const glass = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), glowMat);
    glass.position.set(0.62, 2.66, 0);
    g.add(post, arm, cap, glass);

    if (addLight) {
      const l = new THREE.PointLight(colorHex, 10.5, 22, 1.55);
      l.position.set(0.62, 2.6, 0);
      g.add(l);
      this.lights.push({ light: l, baseIntensity: 10.5, phase: x * 0.13 + z * 0.07 });
    }
    this.colliders.push({ x, z, radius: 0.28, tag: 'lantern_post' });
    this.group.add(g);
  }

  private buildMarketStall(
    terrain: TerrainManager,
    x: number,
    z: number,
    rotY: number,
    woodMat: THREE.Material,
    clothMat: THREE.Material
  ): void {
    const y = terrain.getHeightAt(x, z);
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.rotation.y = rotY;

    const counter = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.95, 1.3), woodMat);
    counter.position.y = 0.48;
    counter.castShadow = true;
    counter.receiveShadow = true;
    g.add(counter);

    const poleGeo = new THREE.CylinderGeometry(0.06, 0.07, 2.5, 6);
    for (const [px, pz] of [[-1.45, -0.58], [1.45, -0.58], [-1.45, 0.58], [1.45, 0.58]]) {
      const p = new THREE.Mesh(poleGeo, woodMat);
      p.position.set(px, 1.25, pz);
      g.add(p);
    }

    const awning = new THREE.Mesh(new THREE.BoxGeometry(3.55, 0.12, 2.1), clothMat);
    awning.position.set(0, 2.45, 0.1);
    awning.rotation.x = 0.16;
    awning.castShadow = true;
    g.add(awning);

    // Crates & barrel beside stall
    const crate = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.68, 0.68), woodMat);
    crate.position.set(1.1, 0.34, 1.05);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.82, 8), woodMat);
    barrel.position.set(-1.15, 0.41, 1.0);
    g.add(crate, barrel);

    this.boxColliders.push({
      cx: x,
      cz: z,
      halfW: 1.65,
      halfD: 0.72,
      rotY,
      tag: 'market_stall',
    });
    this.group.add(g);
  }

  private buildFenceSegment(
    terrain: TerrainManager,
    x1: number,
    z1: number,
    x2: number,
    z2: number,
    woodMat: THREE.Material
  ): void {
    const cx = (x1 + x2) * 0.5;
    const cz = (z1 + z2) * 0.5;
    const len = Math.hypot(x2 - x1, z2 - z1);
    const rotY = Math.atan2(x2 - x1, z2 - z1) - Math.PI * 0.5;
    const y = terrain.getHeightAt(cx, cz);

    const g = new THREE.Group();
    g.position.set(cx, y, cz);
    g.rotation.y = -Math.atan2(z2 - z1, x2 - x1);

    const railGeo = new THREE.BoxGeometry(len, 0.11, 0.1);
    const rTop = new THREE.Mesh(railGeo, woodMat);
    rTop.position.y = 0.96;
    const rBot = new THREE.Mesh(railGeo, woodMat);
    rBot.position.y = 0.52;
    g.add(rTop, rBot);

    const posts = Math.max(2, Math.floor(len / 2.2) + 1);
    const postGeo = new THREE.BoxGeometry(0.16, 1.25, 0.16);
    for (let i = 0; i < posts; i++) {
      const p = new THREE.Mesh(postGeo, woodMat);
      p.position.set(-len * 0.5 + (i / (posts - 1)) * len, 0.62, 0);
      p.castShadow = true;
      g.add(p);
    }

    this.boxColliders.push({
      cx,
      cz,
      halfW: len * 0.5,
      halfD: 0.22,
      rotY: -Math.atan2(z2 - z1, x2 - x1),
      tag: 'village_fence',
    });
    void rotY;
    this.group.add(g);
  }

  private buildForestVillage(
    terrain: TerrainManager,
    cx: number,
    cz: number,
    woodMat: THREE.Material,
    darkWoodMat: THREE.Material,
    stoneMat: THREE.Material,
    roofMat: THREE.Material,
    winMat: THREE.Material,
    clothMat: THREE.Material,
    ironMat: THREE.Material
  ): void {
    // Central stone well + village square
    this.buildVillageWell(terrain, cx, cz, stoneMat, darkWoodMat, roofMat);

    // 4 Timber-framed medieval cottages forming a cozy hamlet ring
    this.buildCottage(terrain, cx - 10.5, cz - 8.5, 0.65, 6.2, 5.2, 3.3, woodMat, darkWoodMat, stoneMat, roofMat, winMat);
    this.buildCottage(terrain, cx + 10.2, cz - 7.8, -0.7, 6.8, 5.4, 3.5, woodMat, darkWoodMat, stoneMat, roofMat, winMat);
    this.buildCottage(terrain, cx + 9.4, cz + 9.6, -2.4, 5.8, 4.8, 3.2, woodMat, darkWoodMat, stoneMat, roofMat, winMat);
    this.buildCottage(terrain, cx - 11.2, cz + 7.2, 2.1, 5.6, 4.8, 3.1, woodMat, darkWoodMat, stoneMat, roofMat, winMat);

    // Market stall & lantern posts
    this.buildMarketStall(terrain, cx - 2.2, cz + 6.5, 0.15, woodMat, clothMat);
    this.buildLanternPost(terrain, cx - 4.4, cz - 3.6, darkWoodMat, ironMat, winMat, true);
    this.buildLanternPost(terrain, cx + 5.2, cz + 3.2, darkWoodMat, ironMat, winMat, true);

    // Rustic wooden fences framing village perimeter with wide open entrances
    this.buildFenceSegment(terrain, cx - 15.5, cz - 1.5, cx - 15.5, cz - 10.5, darkWoodMat);
    this.buildFenceSegment(terrain, cx + 15.5, cz - 1.5, cx + 15.5, cz + 5.5, darkWoodMat);
    this.buildFenceSegment(terrain, cx - 4.5, cz + 14.5, cx + 4.5, cz + 14.5, darkWoodMat);

    const cy = terrain.getHeightAt(cx, cz);
    this.interactiveProps.push({
      name: 'Oakhaven Hamlet — Village Well',
      position: new THREE.Vector3(cx, cy + 1.8, cz),
      radius: 6.5,
    });
  }

  private buildDesertOutpost(
    terrain: TerrainManager,
    cx: number,
    cz: number,
    sandstoneMat: THREE.Material,
    woodMat: THREE.Material,
    darkWoodMat: THREE.Material,
    winMat: THREE.Material,
    clothMat: THREE.Material,
    ironMat: THREE.Material
  ): void {
    this.buildVillageWell(terrain, cx, cz, sandstoneMat, darkWoodMat, sandstoneMat);

    // Sandstone adobe trading huts with timber roof accents
    this.buildCottage(terrain, cx - 9.8, cz - 7.8, 0.45, 5.8, 5.0, 3.2, sandstoneMat, darkWoodMat, sandstoneMat, woodMat, winMat);
    this.buildCottage(terrain, cx + 9.2, cz - 6.5, -0.82, 6.2, 5.0, 3.3, sandstoneMat, darkWoodMat, sandstoneMat, woodMat, winMat);
    this.buildCottage(terrain, cx + 7.5, cz + 9.2, -2.5, 5.4, 4.6, 3.0, sandstoneMat, darkWoodMat, sandstoneMat, woodMat, winMat);

    // Shaded bazaar stalls & warm fire lanterns
    this.buildMarketStall(terrain, cx - 5.5, cz + 6.4, 0.55, woodMat, clothMat);
    this.buildMarketStall(terrain, cx + 2.4, cz - 9.8, -0.1, woodMat, clothMat);
    this.buildLanternPost(terrain, cx - 3.8, cz - 3.2, darkWoodMat, ironMat, winMat, true, '#ff9d42');
    this.buildLanternPost(terrain, cx + 4.4, cz + 3.8, darkWoodMat, ironMat, winMat, false);

    const cy = terrain.getHeightAt(cx, cz);
    this.interactiveProps.push({
      name: 'Duneward Outpost — Traders Camp',
      position: new THREE.Vector3(cx, cy + 1.8, cz),
      radius: 6.5,
    });
  }

  private buildFrostwatchVillage(
    terrain: TerrainManager,
    cx: number,
    cz: number,
    woodMat: THREE.Material,
    darkWoodMat: THREE.Material,
    stoneMat: THREE.Material,
    roofMat: THREE.Material,
    snowMat: THREE.Material,
    winMat: THREE.Material,
    ironMat: THREE.Material
  ): void {
    // Glowing communal hearth firepit in center of Frostwatch
    const cy = terrain.getHeightAt(cx, cz);
    const pit = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.75, 0.45, 9), stoneMat);
    pit.position.set(cx, cy + 0.16, cz);
    const flame = new THREE.Mesh(
      new THREE.ConeGeometry(0.45, 1.2, 6),
      new THREE.MeshStandardMaterial({ color: '#ffcb74', emissive: '#ff6418', emissiveIntensity: 2.3 })
    );
    flame.position.set(cx, cy + 0.85, cz);
    const pLight = new THREE.PointLight('#ff9c42', 13.5, 26, 1.5);
    pLight.position.set(cx, cy + 1.6, cz);
    this.group.add(pit, flame, pLight);
    this.lights.push({ light: pLight, baseIntensity: 13.5, phase: 1.9 });
    this.colliders.push({ x: cx, z: cz, radius: 1.6, tag: 'frost_hearth' });

    // Snow-capped northern pine cabins
    this.buildCottage(terrain, cx - 10.2, cz - 7.8, 0.58, 6.2, 5.2, 3.4, woodMat, darkWoodMat, stoneMat, roofMat, winMat, snowMat);
    this.buildCottage(terrain, cx + 10.4, cz - 6.8, -0.62, 6.0, 5.0, 3.3, woodMat, darkWoodMat, stoneMat, roofMat, winMat, snowMat);
    this.buildCottage(terrain, cx - 8.8, cz + 8.8, 2.25, 5.6, 4.8, 3.2, woodMat, darkWoodMat, stoneMat, roofMat, winMat, snowMat);

    this.buildLanternPost(terrain, cx + 5.6, cz + 6.4, darkWoodMat, ironMat, winMat, true, '#ffba64');
    this.buildFenceSegment(terrain, cx - 15.0, cz + 1.0, cx - 15.0, cz - 9.0, darkWoodMat);
    this.buildFenceSegment(terrain, cx + 15.0, cz + 0.0, cx + 15.0, cz + 9.0, darkWoodMat);

    this.interactiveProps.push({
      name: 'Frostwatch — Northern Outpost',
      position: new THREE.Vector3(cx, cy + 1.8, cz),
      radius: 7.0,
    });
  }

  /**
   * Builds a colossal ancient oak tree with arched giant roots forming a real,
   * enterable subterranean root cave filled with glowing Radiant Diamonds.
   */
  private buildGiantHollowTree(
    terrain: TerrainManager,
    cx: number,
    cz: number,
    facingYaw: number,
    name: string,
    barkMat: THREE.Material,
    canopyMat: THREE.Material,
    stoneMat: THREE.Material,
    diamondMat: THREE.Material
  ): void {
    const cy = terrain.getHeightAt(cx, cz);
    const rng = new SeededRandom(Math.abs(cx * 31 + cz * 17) + 77);
    const g = new THREE.Group();
    g.position.set(cx, cy, cz);
    g.rotation.y = facingYaw;

    // 1. Stone-moss hollow cave floor pad inside the root chamber
    const floor = new THREE.Mesh(new THREE.CylinderGeometry(5.6, 6.2, 0.36, 12), stoneMat);
    floor.position.y = 0.04;
    floor.receiveShadow = true;
    g.add(floor);

    // 2. Massive arched hollow trunk walls forming an enterable cavern opening toward local +Z!
    // Leave a generous doorway arc centered at angle = 0 (+Z) so the player walks right inside.
    const numWallArc = 7;
    for (let i = 0; i < numWallArc; i++) {
      // Angles span from +0.62 rad around the back to +5.66 rad (gap ~1.24 rad = ~6.2m wide entrance!)
      const a = 0.62 + (i / (numWallArc - 1)) * (Math.PI * 2 - 1.24);
      const rx = Math.sin(a) * 4.9;
      const rz = Math.cos(a) * 4.9;
      const pillar = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.85, 8.6, 7), barkMat);
      pillar.position.set(rx, 4.1, rz);
      pillar.rotation.set(Math.cos(a) * -0.1, a, Math.sin(a) * 0.1);
      pillar.castShadow = true;
      pillar.receiveShadow = true;
      g.add(pillar);

      // Register solid world-space colliders along each root buttress wall (doorway stays wide open!)
      const cos = Math.cos(facingYaw);
      const sin = Math.sin(facingYaw);
      const wx = cx + rx * cos + rz * sin;
      const wz = cz - rx * sin + rz * cos;
      this.colliders.push({ x: wx, z: wz, radius: 1.55, tag: 'hollow_tree_wall' });

      // Spreading gnarled exterior surface root
      const rootLen = 6.2 + rng.range(0, 2.2);
      const root = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 1.05, rootLen, 6), barkMat);
      root.position.set(Math.sin(a) * 6.9, 1.35, Math.cos(a) * 6.9);
      root.rotation.set(Math.cos(a) * 1.15, a, Math.sin(a) * -1.15);
      root.castShadow = true;
      g.add(root);
    }

    // 3. Doorway framing root arch over the cave mouth (high enough to walk under easily!)
    const arch = new THREE.Mesh(new THREE.TorusGeometry(3.2, 0.92, 6, 12, Math.PI), barkMat);
    arch.position.set(0, 3.0, 4.7);
    arch.castShadow = true;
    g.add(arch);

    // 4. Upper colossal trunk cylinder rising above the hollow cave ceiling (y >= 6.8)
    const ceiling = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 5.4, 2.6, 10), barkMat);
    ceiling.position.y = 7.4;
    g.add(ceiling);

    const upperTrunk = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 4.3, 14.5, 9), barkMat);
    upperTrunk.position.y = 14.8;
    upperTrunk.castShadow = true;
    g.add(upperTrunk);

    // 5. Giant spreading canopy limbs & oversized lush foliage crown
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.3;
      const limb = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 1.45, 9.5, 6), barkMat);
      limb.position.set(Math.sin(a) * 4.4, 21.2, Math.cos(a) * 4.4);
      limb.rotation.set(Math.cos(a) * 0.65, a, -Math.sin(a) * 0.65);
      g.add(limb);

      // Multi-angle leaf cluster cards for full majestic silhouette
      for (let k = 0; k < 3; k++) {
        const card = new THREE.Mesh(new THREE.PlaneGeometry(10.5, 9.5), canopyMat);
        card.position.set(
          Math.sin(a) * (6.2 + k * 0.6),
          22.8 + (k === 2 ? 2.4 : 0),
          Math.cos(a) * (6.2 + k * 0.6)
        );
        card.rotation.set(k === 2 ? Math.PI * 0.42 : 0.28, a + (k * Math.PI) / 3, 0);
        g.add(card);
      }
    }
    // Central towering crown cap
    for (let k = 0; k < 3; k++) {
      const topCard = new THREE.Mesh(new THREE.PlaneGeometry(13.5, 11.5), canopyMat);
      topCard.position.set(0, 26.2 + k * 1.1, 0);
      topCard.rotation.set(k === 0 ? Math.PI * 0.48 : 0.32, (k * Math.PI) / 3, 0);
      g.add(topCard);
    }

    // 6. Hanging roots inside the hollow cave ceiling + glowing Radiant Diamond clusters
    const hangGeo = new THREE.ConeGeometry(0.14, 1.8, 5);
    hangGeo.rotateX(Math.PI);
    for (let i = 0; i < 8; i++) {
      const hr = new THREE.Mesh(hangGeo, barkMat);
      hr.position.set(rng.range(-2.8, 2.8), 5.6, rng.range(-2.8, 2.2));
      hr.scale.setScalar(rng.range(0.7, 1.25));
      g.add(hr);
    }

    // Sparkling decorative diamond vein clusters glowing softly on inner walls
    const shardGeo = new THREE.OctahedronGeometry(0.45, 0);
    const veinSpecs: Array<[number, number, number]> = [
      [0, 1.25, -3.55],
      [-2.8, 1.1, -2.0],
      [2.8, 1.15, -2.0],
      [0, 2.4, -3.95],
    ];
    for (let i = 0; i < veinSpecs.length; i++) {
      const [vx, vy, vz] = veinSpecs[i];
      const d = new THREE.Mesh(shardGeo, diamondMat);
      d.position.set(vx, vy, vz);
      d.scale.set(0.78, 1.45, 0.78);
      d.rotation.set(rng.range(-0.3, 0.3), i * 1.1, rng.range(-0.3, 0.3));
      g.add(d);
      if (i === 0) {
        this.crystals.push({ mesh: d, baseY: vy, phase: cx * 0.1 });
      }
    }

    // Cool luminous diamond aura inside the hollow cavern (distance-gated)
    const caveLight = new THREE.PointLight('#52ebff', 14.0, 22, 1.5);
    caveLight.position.set(0, 2.8, -0.8);
    g.add(caveLight);
    this.lights.push({ light: caveLight, baseIntensity: 14.0, phase: cx * 0.2 + cz * 0.1 });

    this.interactiveProps.push({
      name: `${name} — Enter root cave for Radiant Diamonds`,
      position: new THREE.Vector3(cx, cy + 2.2, cz),
      radius: 8.5,
    });
    this.group.add(g);
  }

  private buildRuinedWatchtower(
    terrain: TerrainManager,
    x: number,
    z: number,
    stoneMat: THREE.Material,
    woodMat: THREE.Material,
    ironMat: THREE.Material
  ): void {
    const y = terrain.getHeightAt(x, z);
    const g = new THREE.Group();
    g.position.set(x, y, z);

    const base = new THREE.Mesh(new THREE.BoxGeometry(5.6, 1.2, 5.6), stoneMat);
    base.position.y = 0.5;
    base.castShadow = true;
    base.receiveShadow = true;
    const shaft = new THREE.Mesh(new THREE.BoxGeometry(4.6, 9.6, 4.6), stoneMat);
    shaft.position.y = 5.4;
    shaft.castShadow = true;
    shaft.receiveShadow = true;
    const top = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.65, 5.2), stoneMat);
    top.position.y = 10.4;
    const roofPost = new THREE.Mesh(new THREE.BoxGeometry(0.28, 2.2, 0.28), woodMat);
    roofPost.position.set(-1.9, 11.7, -1.9);
    const rp2 = roofPost.clone();
    rp2.position.x = 1.9;
    const brazier = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.35, 0.45, 7), ironMat);
    brazier.position.set(0, 10.95, 0);
    const ember = new THREE.Mesh(
      new THREE.ConeGeometry(0.28, 0.68, 6),
      new THREE.MeshStandardMaterial({ color: '#ffca75', emissive: '#ff5d14', emissiveIntensity: 2.0 })
    );
    ember.position.set(0, 11.4, 0);
    g.add(base, shaft, top, roofPost, rp2, brazier, ember);

    this.addOrientedBoxCollider(x, z, 0, 0, 0, 2.8, 2.8, 0, 'watchtower');
    this.group.add(g);
  }

  private buildRoadShrine(
    terrain: TerrainManager,
    x: number,
    z: number,
    stoneMat: THREE.Material,
    diamondMat: THREE.Material
  ): void {
    const y = terrain.getHeightAt(x, z);
    const g = new THREE.Group();
    g.position.set(x, y, z);

    const base = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.4, 0.6, 6), stoneMat);
    base.position.y = 0.25;
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.56, 2.1, 6), stoneMat);
    col.position.y = 1.5;
    col.castShadow = true;
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), diamondMat);
    gem.position.y = 3.05;
    g.add(base, col, gem);

    this.crystals.push({ mesh: gem, baseY: 3.05, phase: x * 0.3 });
    this.colliders.push({ x, z, radius: 1.05, tag: 'road_shrine' });
    this.group.add(g);
  }

  public update(elapsed: number, nightFactor = 0, playerPos?: THREE.Vector3): void {
    const px = playerPos ? playerPos.x : 0;
    const pz = playerPos ? playerPos.z : 18;
    const boost = 0.85 + nightFactor * 1.1;

    for (const item of this.lights) {
      if (playerPos) {
        const wp = item.light.parent ? item.light.parent.position : null;
        const lx = item.light.position.x + (wp ? wp.x : 0);
        const lz = item.light.position.z + (wp ? wp.z : 0);
        const dSq = (lx - px) * (lx - px) + (lz - pz) * (lz - pz);
        item.light.visible = dSq < 46 * 46;
        if (!item.light.visible) continue;
      }
      item.light.intensity =
        item.baseIntensity * boost * (0.88 + Math.sin(elapsed * 3.1 + item.phase) * 0.12);
    }

    for (const c of this.crystals) {
      c.mesh.position.y = c.baseY + Math.sin(elapsed * 2.1 + c.phase) * 0.14;
      c.mesh.rotation.y = elapsed * 0.9 + c.phase;
    }
  }

  public dispose(): void {
    this.group.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        (obj as THREE.Mesh).geometry?.dispose();
      }
    });
  }
}
