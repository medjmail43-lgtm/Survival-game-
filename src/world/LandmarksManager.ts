import * as THREE from 'three';
import type { BoxCollider, CircleCollider, WalkablePlatform } from '../types/game';
import type { TerrainManager } from './TerrainManager';
import type { ProceduralTextureSet } from '../utils/textures';
import { SeededRandom } from '../utils/noise';

export class LandmarksManager {
  public readonly group = new THREE.Group();
  public readonly colliders: CircleCollider[] = [];
  public readonly boxColliders: BoxCollider[] = [];
  public readonly platforms: WalkablePlatform[] = [];
  public readonly interactiveProps: Array<{ name: string; position: THREE.Vector3; radius: number }> = [];

  private readonly floatingRelics: Array<{ mesh: THREE.Object3D; baseY: number; phase: number }> = [];
  private readonly glowLights: Array<{ light: THREE.PointLight; baseIntensity: number; phase: number }> = [];

  constructor(terrain: TerrainManager, textures: ProceduralTextureSet) {
    const stoneMat = new THREE.MeshStandardMaterial({
      map: textures.stoneMoss.map,
      normalMap: textures.stoneMoss.normalMap,
      roughnessMap: textures.stoneMoss.roughnessMap,
      roughness: 0.88,
      metalness: 0.04,
      color: '#b8b6ad',
    });

    const graniteMat = new THREE.MeshStandardMaterial({
      map: textures.stoneGranite.map,
      normalMap: textures.stoneGranite.normalMap,
      roughnessMap: textures.stoneGranite.roughnessMap,
      roughness: 0.9,
      metalness: 0.05,
      color: '#6b7078',
    });

    const darkCaveMat = new THREE.MeshStandardMaterial({
      map: textures.basalt.map,
      normalMap: textures.basalt.normalMap,
      roughnessMap: textures.basalt.roughnessMap,
      roughness: 0.86,
      metalness: 0.14,
      color: '#4f525e',
    });

    const sandstoneMat = new THREE.MeshStandardMaterial({
      map: textures.sandstone.map,
      normalMap: textures.sandstone.normalMap,
      roughnessMap: textures.sandstone.roughnessMap,
      roughness: 0.9,
      metalness: 0.03,
      color: '#d9b584',
    });

    const ironMat = new THREE.MeshStandardMaterial({
      color: '#32363f',
      metalness: 0.82,
      roughness: 0.36,
    });

    const slateRoofMat = new THREE.MeshStandardMaterial({
      map: textures.slateRoof.map,
      normalMap: textures.slateRoof.normalMap,
      roughnessMap: textures.slateRoof.roughnessMap,
      roughness: 0.68,
      metalness: 0.22,
      color: '#5c6678',
    });

    const runeMat = new THREE.MeshStandardMaterial({
      map: textures.runeStone.map,
      normalMap: textures.runeStone.normalMap,
      emissive: '#64f0f5',
      emissiveMap: textures.runeStone.emissiveMap,
      emissiveIntensity: 1.5,
      roughness: 0.72,
      metalness: 0.12,
    });

    const crystalCyanMat = new THREE.MeshPhysicalMaterial({
      color: '#7ef3fa',
      emissive: '#1ea7b8',
      emissiveIntensity: 0.9,
      roughness: 0.14,
      metalness: 0.15,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
      normalMap: textures.crystalMap.normalMap,
    });

    const crystalVioletMat = new THREE.MeshPhysicalMaterial({
      color: '#b68bff',
      emissive: '#6236b8',
      emissiveIntensity: 0.85,
      roughness: 0.16,
      metalness: 0.18,
      clearcoat: 1.0,
      normalMap: textures.crystalMap.normalMap,
    });

    this.buildStartingClearing(terrain, stoneMat, runeMat, textures);
    this.buildAncientRuins(terrain, stoneMat, runeMat, crystalCyanMat);
    this.buildDarkCaves(terrain, darkCaveMat, graniteMat, crystalCyanMat, crystalVioletMat);
    this.buildMountainLookout(terrain, graniteMat, runeMat, crystalCyanMat);
    this.buildTrailWaystones(terrain, stoneMat, runeMat);
    this.buildAncientCastle(terrain, stoneMat, graniteMat, runeMat, slateRoofMat, ironMat, textures);
    this.buildDragonNests(terrain, darkCaveMat, graniteMat);
    this.buildSwampProps(terrain, textures);
    this.buildSunTemple(terrain, stoneMat, sandstoneMat, runeMat);
    this.buildIceCavern(terrain, darkCaveMat, crystalCyanMat, textures);
    this.buildShadowCrypt(terrain, darkCaveMat, graniteMat, runeMat, ironMat);
    this.buildVolcanicCaldera(terrain, darkCaveMat);

    // Register wooden pier walkable platform (aligned with WaterSystem pier at x 26.5..35.8, z 10.7..13.3)
    this.platforms.push({
      minX: 26.1,
      maxX: 36.1,
      minZ: 10.65,
      maxZ: 13.35,
      height: -1.15 + 0.73,
      surface: 'wood',
    });
  }

  private buildStartingClearing(
    terrain: TerrainManager,
    stoneMat: THREE.Material,
    runeMat: THREE.Material,
    textures: ProceduralTextureSet
  ): void {
    const cx = 0;
    const cz = 18;
    const cy = terrain.getHeightAt(cx, cz);
    const rng = new SeededRandom(101);

    // Ancient stone circle cobbles sunk flush into the clearing floor
    const cobbleGeo = new THREE.CylinderGeometry(0.9, 1.05, 0.22, 7);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const rx = cx + Math.cos(a) * 6.4;
      const rz = cz + Math.sin(a) * 6.4;
      const ry = terrain.getHeightAt(rx, rz);
      const stone = new THREE.Mesh(cobbleGeo, stoneMat);
      stone.position.set(rx, ry - 0.04, rz);
      stone.scale.set(rng.range(0.7, 1.25), rng.range(0.6, 1.15), rng.range(0.7, 1.2));
      stone.rotation.set(rng.range(-0.08, 0.08), rng.range(0, Math.PI * 2), rng.range(-0.08, 0.08));
      stone.receiveShadow = true;
      this.group.add(stone);
    }

    // Small unlit stone fire-ring hearth with warm glowing embers
    const emberGeo = new THREE.CylinderGeometry(0.55, 0.62, 0.08, 12);
    const emberMat = new THREE.MeshStandardMaterial({
      color: '#3b2419',
      emissive: '#ff6a1f',
      emissiveIntensity: 1.4,
      roughness: 0.9,
    });
    const hearthX = 3.2;
    const hearthZ = 15.2;
    const hearthY = terrain.getHeightAt(hearthX, hearthZ);
    const embers = new THREE.Mesh(emberGeo, emberMat);
    embers.position.set(hearthX, hearthY + 0.04, hearthZ);
    this.group.add(embers);

    const hearthRockGeo = new THREE.DodecahedronGeometry(0.24, 0);
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2;
      const rx = hearthX + Math.cos(a) * 0.72;
      const rz = hearthZ + Math.sin(a) * 0.72;
      const rock = new THREE.Mesh(hearthRockGeo, stoneMat);
      rock.position.set(rx, hearthY + 0.1, rz);
      rock.scale.set(1.15, 0.7, 0.95);
      rock.rotation.set(rng.range(0, 3), rng.range(0, 3), 0);
      rock.castShadow = true;
      rock.receiveShadow = true;
      this.group.add(rock);
    }
    const charLogGeo = new THREE.CylinderGeometry(0.06, 0.07, 0.85, 7);
    const charMat = new THREE.MeshStandardMaterial({
      map: textures.barkOak.map,
      color: '#2c1e16',
      roughness: 0.95,
    });
    for (let i = 0; i < 3; i++) {
      const log = new THREE.Mesh(charLogGeo, charMat);
      log.position.set(hearthX, hearthY + 0.24, hearthZ);
      log.rotation.set(0.95, (i * Math.PI * 2) / 3, 0);
      log.castShadow = true;
      this.group.add(log);
    }
    const hearthLight = new THREE.PointLight('#ff8f42', 8.5, 16, 1.8);
    hearthLight.position.set(hearthX, hearthY + 0.85, hearthZ);
    this.group.add(hearthLight);
    this.glowLights.push({ light: hearthLight, baseIntensity: 8.5, phase: 0 });
    this.colliders.push({ x: hearthX, z: hearthZ, radius: 0.85, tag: 'hearth' });
    this.interactiveProps.push({
      name: 'Ancient Hearth — Ember Rest',
      position: new THREE.Vector3(hearthX, hearthY + 0.5, hearthZ),
      radius: 3.2,
    });

    // Clearing Rune Waystone drawing the player's eye north toward the Ruins
    const ws = this.createRuneObelisk(runeMat, stoneMat, 3.1);
    const wx = -5.6;
    const wz = 11.4;
    const wy = terrain.getHeightAt(wx, wz);
    ws.position.set(wx, wy - 0.15, wz);
    ws.rotation.y = 0.65;
    this.group.add(ws);
    this.colliders.push({ x: wx, z: wz, radius: 0.72, tag: 'waystone' });
    this.interactiveProps.push({
      name: 'Eclipse Waystone — Follow the path north',
      position: new THREE.Vector3(wx, wy + 1.5, wz),
      radius: 4.5,
    });

    const wayLight = new THREE.PointLight('#6cecf2', 5.0, 14, 1.7);
    wayLight.position.set(wx, wy + 2.0, wz);
    this.group.add(wayLight);
    this.glowLights.push({ light: wayLight, baseIntensity: 5.0, phase: 1.7 });

    // Subtle ground contact ring under hearth
    const shadowPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(3.6, 3.6),
      new THREE.MeshBasicMaterial({
        map: textures.contactShadow,
        transparent: true,
        depthWrite: false,
        opacity: 0.4,
      })
    );
    shadowPlane.rotation.x = -Math.PI / 2;
    shadowPlane.position.set(hearthX, hearthY + 0.02, hearthZ);
    this.group.add(shadowPlane);

    void cy;
  }

  private buildAncientRuins(
    terrain: TerrainManager,
    stoneMat: THREE.Material,
    runeMat: THREE.Material,
    crystalMat: THREE.Material
  ): void {
    const rx = -38;
    const rz = -36;
    const ry = terrain.getHeightAt(rx, rz);
    const ruins = new THREE.Group();
    ruins.position.set(rx, ry, rz);

    // Tiered octagonal stone dais
    const daisLower = new THREE.Mesh(new THREE.CylinderGeometry(11.6, 12.4, 0.55, 8), stoneMat);
    daisLower.position.y = 0.15;
    daisLower.receiveShadow = true;
    daisLower.castShadow = true;
    ruins.add(daisLower);

    const daisUpper = new THREE.Mesh(new THREE.CylinderGeometry(8.4, 8.9, 0.5, 8), stoneMat);
    daisUpper.position.y = 0.56;
    daisUpper.receiveShadow = true;
    daisUpper.castShadow = true;
    ruins.add(daisUpper);

    // Walkable height plates for the dais
    this.platforms.push({ minX: rx - 10.5, maxX: rx + 10.5, minZ: rz - 10.5, maxZ: rz + 10.5, height: ry + 0.42, surface: 'stone' });
    this.platforms.push({ minX: rx - 7.6, maxX: rx + 7.6, minZ: rz - 7.6, maxZ: rz + 7.6, height: ry + 0.81, surface: 'stone' });

    // Ring of 8 fluted ancient columns (varied heights: intact, broken, weathered)
    const heights = [7.4, 4.6, 7.6, 3.2, 6.2, 7.5, 2.8, 5.4];
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + 0.25;
      const px = Math.cos(a) * 9.6;
      const pz = Math.sin(a) * 9.6;
      const h = heights[i];

      const colGroup = this.createRuinedPillar(stoneMat, h, i % 3 === 0);
      colGroup.position.set(px, 0.15, pz);
      colGroup.rotation.y = a;
      if (i === 3 || i === 6) {
        colGroup.rotation.z = 0.08 * (i === 3 ? 1 : -1);
      }
      ruins.add(colGroup);
      this.colliders.push({ x: rx + px, z: rz + pz, radius: 0.78, tag: 'ruin_pillar' });
    }

    // Two grand curved lintel arch spans uniting standing columns on the north side
    const lintelGeo = new THREE.BoxGeometry(7.9, 0.9, 1.4);
    const lintel1 = new THREE.Mesh(lintelGeo, stoneMat);
    lintel1.position.set(-1.7, 7.8, -9.2);
    lintel1.rotation.y = 0.2;
    lintel1.castShadow = true;
    lintel1.receiveShadow = true;
    ruins.add(lintel1);

    const lintel2 = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.85, 1.35), stoneMat);
    lintel2.position.set(6.8, 6.85, -5.8);
    lintel2.rotation.set(0.08, -0.78, -0.14);
    lintel2.castShadow = true;
    ruins.add(lintel2);

    // Toppled mossy pillar fragments on the ground outside the south edge
    const fallenGeo = new THREE.CylinderGeometry(0.55, 0.58, 3.8, 12);
    const fallen = new THREE.Mesh(fallenGeo, stoneMat);
    fallen.position.set(5.2, 0.52, 11.4);
    fallen.rotation.set(Math.PI * 0.48, 0.65, 0.12);
    fallen.castShadow = true;
    fallen.receiveShadow = true;
    ruins.add(fallen);
    this.colliders.push({ x: rx + 5.2, z: rz + 11.4, radius: 1.05, tag: 'fallen_pillar' });

    // Central Rune Altar & floating Eclipse Relic Crystal
    const altarBase = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.65, 2.6), stoneMat);
    altarBase.position.y = 1.1;
    altarBase.castShadow = true;
    altarBase.receiveShadow = true;
    ruins.add(altarBase);

    const altarTop = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.85, 1.9), runeMat);
    altarTop.position.y = 1.8;
    altarTop.castShadow = true;
    ruins.add(altarTop);

    const relicGroup = new THREE.Group();
    const relicCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.62, 0), crystalMat);
    relicCore.scale.set(0.75, 1.55, 0.75);
    const relicRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.95, 0.06, 8, 24),
      new THREE.MeshStandardMaterial({ color: '#c8a862', metalness: 0.85, roughness: 0.25 })
    );
    relicRing.rotation.x = Math.PI * 0.35;
    relicGroup.add(relicCore, relicRing);
    relicGroup.position.set(0, 3.45, 0);
    ruins.add(relicGroup);
    this.floatingRelics.push({ mesh: relicGroup, baseY: 3.45, phase: 0 });
    this.boxColliders.push({ cx: rx, cz: rz, halfW: 1.35, halfD: 1.35, rotY: 0, tag: 'altar_box' });
    this.interactiveProps.push({
      name: 'Sanctum Altar — Eclipse Relic',
      position: new THREE.Vector3(rx, ry + 2.8, rz),
      radius: 5.5,
    });

    const relicLight = new THREE.PointLight('#5ae8f2', 14.0, 24, 1.6);
    relicLight.position.set(0, 3.5, 0);
    ruins.add(relicLight);
    this.glowLights.push({ light: relicLight, baseIntensity: 14.0, phase: 0.5 });

    // Flanking carved rune obelisks
    const obPos: Array<[number, number]> = [
      [-11.5, 4.2],
      [11.5, 4.2],
      [-5.2, -13.2],
    ];
    obPos.forEach(([ox, oz], idx) => {
      const ob = this.createRuneObelisk(runeMat, stoneMat, 3.8 + (idx % 2) * 0.8);
      ob.position.set(ox, 0, oz);
      ob.lookAt(0, 0, 0);
      ruins.add(ob);
      this.colliders.push({ x: rx + ox, z: rz + oz, radius: 0.72, tag: 'obelisk' });
    });

    // Ancient Carved Guardian Statue overlooking the entrance from the north-west dais edge
    const statue = this.createGuardianStatue(stoneMat, runeMat);
    statue.position.set(-4.2, 0.8, -5.0);
    statue.rotation.y = 0.65;
    ruins.add(statue);
    this.colliders.push({ x: rx - 4.2, z: rz - 5.0, radius: 1.15, tag: 'statue' });

    this.group.add(ruins);
  }

  private createRuinedPillar(stoneMat: THREE.Material, height: number, intactCap: boolean): THREE.Group {
    const g = new THREE.Group();
    const base = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.55, 1.55), stoneMat);
    base.position.y = 0.275;
    base.castShadow = true;
    base.receiveShadow = true;
    g.add(base);

    const torus = new THREE.Mesh(new THREE.CylinderGeometry(0.66, 0.72, 0.28, 12), stoneMat);
    torus.position.y = 0.65;
    g.add(torus);

    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.54, 0.6, height, 10), stoneMat);
    shaft.position.y = 0.75 + height * 0.5;
    shaft.castShadow = true;
    shaft.receiveShadow = true;
    g.add(shaft);

    if (intactCap) {
      const cap = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.45, 1.55), stoneMat);
      cap.position.y = 0.75 + height + 0.18;
      cap.castShadow = true;
      g.add(cap);
    } else {
      const chip = new THREE.Mesh(new THREE.DodecahedronGeometry(0.45, 0), stoneMat);
      chip.position.set(0.18, 0.75 + height, 0.08);
      chip.scale.set(1.0, 0.65, 0.9);
      g.add(chip);
    }
    return g;
  }

  private createRuneObelisk(runeMat: THREE.Material, stoneMat: THREE.Material, height: number): THREE.Group {
    const g = new THREE.Group();
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.45, 1.25), stoneMat);
    plinth.position.y = 0.22;
    plinth.castShadow = true;
    plinth.receiveShadow = true;
    g.add(plinth);

    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.52, height, 4), runeMat);
    shaft.position.y = 0.45 + height * 0.5;
    shaft.rotation.y = Math.PI * 0.25;
    shaft.castShadow = true;
    shaft.receiveShadow = true;
    g.add(shaft);

    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.33, 0.72, 4), stoneMat);
    tip.position.y = 0.45 + height + 0.35;
    tip.rotation.y = Math.PI * 0.25;
    tip.castShadow = true;
    g.add(tip);
    return g;
  }

  private createGuardianStatue(stoneMat: THREE.Material, runeMat: THREE.Material): THREE.Group {
    const g = new THREE.Group();
    // Plinth
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.8, 2.0), stoneMat);
    plinth.position.y = 0.4;
    plinth.castShadow = true;
    plinth.receiveShadow = true;
    g.add(plinth);
    // Draped lower robe
    const robe = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.82, 2.0, 8), stoneMat);
    robe.position.y = 1.8;
    robe.castShadow = true;
    g.add(robe);
    // Armored torso
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.52, 1.45, 7), stoneMat);
    torso.position.y = 3.25;
    torso.castShadow = true;
    g.add(torso);
    // Rune chest sigil
    const sigil = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.72, 0.14), runeMat);
    sigil.position.set(0, 3.25, 0.58);
    g.add(sigil);
    // Broad shoulder pauldrons
    const pauldronGeo = new THREE.DodecahedronGeometry(0.46, 0);
    const pL = new THREE.Mesh(pauldronGeo, stoneMat);
    pL.position.set(-0.85, 3.7, 0);
    pL.scale.set(1.1, 0.78, 0.95);
    pL.castShadow = true;
    const pR = pL.clone();
    pR.position.x = 0.85;
    g.add(pL, pR);
    // Hooded helm
    const hood = new THREE.Mesh(new THREE.ConeGeometry(0.54, 1.1, 7), stoneMat);
    hood.position.set(0, 4.48, 0.05);
    hood.rotation.x = 0.12;
    hood.castShadow = true;
    g.add(hood);
    // Weathered greatsword planted directly in front of the statue
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.8, 0.08), stoneMat);
    blade.position.set(0.32, 1.95, 0.92);
    blade.castShadow = true;
    const guard = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.14, 0.18), stoneMat);
    guard.position.set(0.32, 2.85, 0.92);
    g.add(blade, guard);
    return g;
  }

  private buildDarkCaves(
    terrain: TerrainManager,
    caveMat: THREE.Material,
    graniteMat: THREE.Material,
    crystalCyanMat: THREE.Material,
    crystalVioletMat: THREE.Material
  ): void {
    const cx = -68;
    const cz = -52;
    const cy = terrain.getHeightAt(cx, cz);
    const cave = new THREE.Group();
    cave.position.set(cx, cy, cz);
    // Rotate cavern mouth so it opens directly eastward toward the Ancient Ruins path
    cave.rotation.y = 0.42;

    const rng = new SeededRandom(444);

    // Build arched rocky vault tunnel receding -Z/local-X (open at +X mouth!)
    const archGeo = new THREE.DodecahedronGeometry(3.2, 1);
    const numRings = 6;
    for (let ring = 0; ring < numRings; ring++) {
      const tx = -ring * 3.1; // goes deeper inside along negative local X
      const width = 5.4 - ring * 0.25;
      const height = 4.6 - ring * 0.22;

      const segments = 9;
      for (let s = 0; s < segments; s++) {
        const theta = (s / (segments - 1)) * Math.PI;
        const lx = tx + rng.range(-0.55, 0.55);
        const ly = Math.sin(theta) * height + 0.1;
        const lz = Math.cos(theta) * width;
        const boulder = new THREE.Mesh(archGeo, ring === 0 ? graniteMat : caveMat);
        boulder.position.set(lx, ly, lz);
        boulder.scale.set(rng.range(0.75, 1.15), rng.range(0.68, 1.05), rng.range(0.7, 1.05));
        boulder.rotation.set(rng.range(0, 6), rng.range(0, 6), rng.range(0, 6));
        boulder.castShadow = true;
        boulder.receiveShadow = true;
        cave.add(boulder);

        // Register side-wall collision cylinders around base of arch (skip overhead ceiling)
        if (ly < 2.2) {
          const worldOffset = new THREE.Vector3(lx, 0, lz).applyAxisAngle(new THREE.Vector3(0, 1, 0), cave.rotation.y);
          this.colliders.push({
            x: cx + worldOffset.x,
            z: cz + worldOffset.z,
            radius: 1.9,
            tag: 'cave_wall',
          });
        }
      }
    }

    // Back sealing rocky chamber wall
    const backWall = new THREE.Mesh(new THREE.DodecahedronGeometry(6.8, 1), caveMat);
    backWall.position.set(-numRings * 3.1 - 1.5, 2.2, 0);
    backWall.scale.set(0.65, 0.9, 1.15);
    cave.add(backWall);
    const backWorld = new THREE.Vector3(-numRings * 3.1 - 1.5, 0, 0).applyAxisAngle(new THREE.Vector3(0, 1, 0), cave.rotation.y);
    this.colliders.push({ x: cx + backWorld.x, z: cz + backWorld.z, radius: 3.8, tag: 'cave_back' });

    // Stalactites hanging from ceiling vault
    const coneGeo = new THREE.ConeGeometry(0.32, 1.8, 6);
    coneGeo.rotateX(Math.PI);
    for (let i = 0; i < 18; i++) {
      const st = new THREE.Mesh(coneGeo, caveMat);
      st.position.set(rng.range(-15, -1.5), rng.range(3.2, 4.4), rng.range(-3.0, 3.0));
      st.scale.setScalar(rng.range(0.55, 1.25));
      cave.add(st);
    }

    // Bioluminescent crystal clusters inside the cave
    const clusterCoords: Array<[number, number, number, boolean]> = [
      [-1.2, 0, 3.6, true],
      [-5.2, 0, -2.8, false],
      [-9.5, 0, 2.6, true],
      [-13.4, 0, -1.9, false],
      [-15.2, 0.2, 0.8, true],
    ];
    clusterCoords.forEach(([kx, ky, kz, isViolet], idx) => {
      const cluster = this.createCrystalCluster(isViolet ? crystalVioletMat : crystalCyanMat, 1.0 + (idx % 2) * 0.45);
      cluster.position.set(kx, ky, kz);
      cave.add(cluster);

      const light = new THREE.PointLight(isViolet ? '#b27aff' : '#58eaf5', 11.0, 18, 1.6);
      light.position.set(kx, ky + 1.4, kz);
      cave.add(light);
      this.glowLights.push({ light, baseIntensity: 11.0, phase: idx * 1.1 });
    });

    this.interactiveProps.push({
      name: 'The Dark Caves — Crystal Grotto',
      position: new THREE.Vector3(cx, cy + 2.0, cz),
      radius: 5.5,
    });

    this.group.add(cave);
  }

  private createCrystalCluster(mat: THREE.Material, scale: number): THREE.Group {
    const g = new THREE.Group();
    const shardGeo = new THREE.ConeGeometry(0.28, 1.65, 5);
    const angles: Array<[number, number, number, number]> = [
      [0, 0, 0, 1.0],
      [0.32, 0.1, 0.28, 0.78],
      [-0.3, 0.4, -0.22, 0.7],
      [0.12, -0.25, -0.35, 0.6],
      [-0.18, 0.2, 0.38, 0.55],
    ];
    for (const [rx, ry, rz, s] of angles) {
      const shard = new THREE.Mesh(shardGeo, mat);
      shard.scale.setScalar(s * scale);
      shard.rotation.set(rx, ry, rz);
      shard.position.set(rz * 0.4 * scale, s * 0.62 * scale, -rx * 0.4 * scale);
      g.add(shard);
    }
    return g;
  }

  private buildMountainLookout(
    terrain: TerrainManager,
    graniteMat: THREE.Material,
    runeMat: THREE.Material,
    crystalMat: THREE.Material
  ): void {
    const lx = 34;
    const lz = -74;
    const ly = terrain.getHeightAt(lx, lz);
    const g = new THREE.Group();
    g.position.set(lx, ly, lz);

    // Ancient summit stone beacon frame overlooking Crystal Lake with plinths & buttresses
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.55, 3.2), graniteMat);
    plinth.position.set(0, 0.2, 0);
    plinth.receiveShadow = true;
    g.add(plinth);
    const pGeo = new THREE.BoxGeometry(0.95, 4.4, 0.95);
    const pL = new THREE.Mesh(pGeo, graniteMat);
    pL.position.set(-2.3, 2.35, 0);
    pL.castShadow = true;
    const pR = pL.clone();
    pR.position.x = 2.3;
    const capGeo = new THREE.BoxGeometry(1.32, 0.42, 1.32);
    const capL = new THREE.Mesh(capGeo, graniteMat);
    capL.position.set(-2.3, 0.65, 0);
    const capR = capL.clone();
    capR.position.x = 2.3;
    const beam = new THREE.Mesh(new THREE.BoxGeometry(6.2, 0.78, 1.25), runeMat);
    beam.position.set(0, 4.75, 0);
    beam.castShadow = true;
    const crest = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.42, 0.95), graniteMat);
    crest.position.set(0, 5.32, 0);
    g.add(pL, pR, capL, capR, beam, crest);

    const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.58, 0), crystalMat);
    orb.position.set(0, 2.8, 0);
    g.add(orb);
    this.floatingRelics.push({ mesh: orb, baseY: 2.8, phase: 2.3 });

    const light = new THREE.PointLight('#6cecf2', 11.5, 22, 1.5);
    light.position.set(0, 2.8, 0);
    g.add(light);
    this.glowLights.push({ light, baseIntensity: 11.5, phase: 2.1 });

    this.boxColliders.push(
      { cx: lx - 2.3, cz: lz, halfW: 0.68, halfD: 0.68, rotY: 0, tag: 'lookout_pillar' },
      { cx: lx + 2.3, cz: lz, halfW: 0.68, halfD: 0.68, rotY: 0, tag: 'lookout_pillar' }
    );
    this.interactiveProps.push({
      name: 'High Mist Overlook Beacon',
      position: new THREE.Vector3(lx, ly + 2.2, lz),
      radius: 5.0,
    });
    this.group.add(g);
  }

  private buildTrailWaystones(
    terrain: TerrainManager,
    stoneMat: THREE.Material,
    runeMat: THREE.Material
  ): void {
    const spots: Array<[number, number]> = [
      [14, 15.5],
      [-17, -6],
      [-51, -42],
      [18, -32],
      [28, -56],
    ];
    for (let i = 0; i < spots.length; i++) {
      const [x, z] = spots[i];
      const y = terrain.getHeightAt(x, z);
      const ws = this.createRuneObelisk(runeMat, stoneMat, 1.9 + (i % 2) * 0.45);
      ws.position.set(x + (i % 2 === 0 ? 2.4 : -2.4), y - 0.1, z);
      ws.rotation.y = i * 1.1;
      this.group.add(ws);
      this.colliders.push({ x: ws.position.x, z: ws.position.z, radius: 0.55, tag: 'trail_marker' });
    }
  }

  private buildAncientCastle(
    terrain: TerrainManager,
    stoneMat: THREE.Material,
    graniteMat: THREE.Material,
    runeMat: THREE.Material,
    slateRoofMat: THREE.Material,
    ironMat: THREE.Material,
    textures: ProceduralTextureSet
  ): void {
    const cx = 108;
    const cz = -88;
    const cy = terrain.getHeightAt(cx, cz);
    const g = new THREE.Group();
    g.position.set(cx, cy, cz);

    const bannerMat = new THREE.MeshStandardMaterial({
      color: '#7a1f28',
      roughness: 0.88,
      side: THREE.DoubleSide,
    });
    const flameMat = new THREE.MeshStandardMaterial({
      color: '#ffbe61',
      emissive: '#ff5d14',
      emissiveIntensity: 2.2,
    });
    const slitMat = new THREE.MeshStandardMaterial({
      color: '#0e1116',
      roughness: 0.95,
    });
    const woodMat = new THREE.MeshStandardMaterial({
      map: textures.woodPlank.map,
      normalMap: textures.woodPlank.normalMap,
      roughness: 0.86,
      color: '#5a4332',
    });

    // Flagstone courtyard floor + raised outer stone plinth
    const courtyard = new THREE.Mesh(new THREE.BoxGeometry(31, 0.55, 31), graniteMat);
    courtyard.position.y = 0.05;
    courtyard.receiveShadow = true;
    g.add(courtyard);
    this.platforms.push({
      minX: cx - 15.2,
      maxX: cx + 15.2,
      minZ: cz - 15.2,
      maxZ: cz + 15.2,
      height: cy + 0.32,
      surface: 'stone',
    });

    // Four corner round towers with slate shingle roofs, stone crenellations, arrow slits & finials
    const towerOffsets: Array<[number, number]> = [
      [-13, -13],
      [13, -13],
      [-13, 13],
      [13, 13],
    ];
    const merlonGeo = new THREE.BoxGeometry(0.95, 1.05, 0.72);
    const finialGeo = new THREE.CylinderGeometry(0.05, 0.14, 1.8, 6);
    const slitGeo = new THREE.BoxGeometry(0.28, 1.65, 0.18);
    for (const [tx, tz] of towerOffsets) {
      const baseRing = new THREE.Mesh(new THREE.CylinderGeometry(3.85, 4.15, 2.2, 12), graniteMat);
      baseRing.position.set(tx, 1.05, tz);
      baseRing.receiveShadow = true;
      g.add(baseRing);

      const tower = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.6, 15, 12), stoneMat);
      tower.position.set(tx, 7.2, tz);
      tower.castShadow = true;
      tower.receiveShadow = true;
      g.add(tower);

      const rim = new THREE.Mesh(new THREE.CylinderGeometry(3.82, 3.45, 1.15, 12), graniteMat);
      rim.position.set(tx, 14.3, tz);
      g.add(rim);

      // Tower battlements
      for (let m = 0; m < 8; m++) {
        const a = (m / 8) * Math.PI * 2;
        const merlon = new THREE.Mesh(merlonGeo, graniteMat);
        merlon.position.set(tx + Math.cos(a) * 3.42, 15.35, tz + Math.sin(a) * 3.42);
        merlon.rotation.y = -a + Math.PI * 0.5;
        g.add(merlon);
      }

      // Recessed arrow-slit windows facing outward
      for (let w = 0; w < 2; w++) {
        const wy = 6.2 + w * 4.4;
        const sFront = new THREE.Mesh(slitGeo, slitMat);
        sFront.position.set(tx, wy, tz + (tz > 0 ? 3.35 : -3.35));
        const sSide = new THREE.Mesh(slitGeo, slitMat);
        sSide.position.set(tx + (tx > 0 ? 3.35 : -3.35), wy, tz);
        sSide.rotation.y = Math.PI * 0.5;
        g.add(sFront, sSide);
      }

      const roof = new THREE.Mesh(new THREE.ConeGeometry(4.25, 6.4, 12), slateRoofMat);
      roof.position.set(tx, 17.8, tz);
      roof.castShadow = true;
      g.add(roof);

      const finial = new THREE.Mesh(finialGeo, ironMat);
      finial.position.set(tx, 21.6, tz);
      g.add(finial);

      this.colliders.push({ x: cx + tx, z: cz + tz, radius: 3.55, tag: 'castle_tower' });
    }

    // Curtain walls with stone buttresses & crenellated parapets
    const wallNorth = new THREE.Mesh(new THREE.BoxGeometry(22, 8.6, 2.2), stoneMat);
    wallNorth.position.set(0, 4.1, -13);
    wallNorth.castShadow = true;
    wallNorth.receiveShadow = true;
    const wallWest = new THREE.Mesh(new THREE.BoxGeometry(2.2, 8.6, 22), stoneMat);
    wallWest.position.set(-13, 4.1, 0);
    wallWest.castShadow = true;
    const wallEast = new THREE.Mesh(new THREE.BoxGeometry(2.2, 8.6, 22), stoneMat);
    wallEast.position.set(13, 4.1, 0);
    wallEast.castShadow = true;
    g.add(wallNorth, wallWest, wallEast);

    const buttressGeo = new THREE.BoxGeometry(1.15, 7.6, 0.95);
    for (const off of [-6.5, 0, 6.5]) {
      const bmN = new THREE.Mesh(buttressGeo, graniteMat);
      bmN.position.set(off, 3.6, -14.35);
      const bmW = new THREE.Mesh(buttressGeo, graniteMat);
      bmW.position.set(-14.35, 3.6, off);
      bmW.rotation.y = Math.PI * 0.5;
      const bmE = new THREE.Mesh(buttressGeo, graniteMat);
      bmE.position.set(14.35, 3.6, off);
      bmE.rotation.y = Math.PI * 0.5;
      g.add(bmN, bmW, bmE);

      const mN = new THREE.Mesh(merlonGeo, graniteMat);
      mN.position.set(off, 8.92, -13.75);
      const mW = new THREE.Mesh(merlonGeo, graniteMat);
      mW.position.set(-13.75, 8.92, off);
      mW.rotation.y = Math.PI * 0.5;
      const mE = new THREE.Mesh(merlonGeo, graniteMat);
      mE.position.set(13.75, 8.92, off);
      mE.rotation.y = Math.PI * 0.5;
      g.add(mN, mW, mE);
    }

    // South gatehouse flanking segments + arch bridge + raised iron portcullis bars
    const gateL = new THREE.Mesh(new THREE.BoxGeometry(7.2, 8.8, 2.8), stoneMat);
    gateL.position.set(-7.4, 4.2, 13);
    const gateR = gateL.clone();
    gateR.position.x = 7.4;
    const gateArch = new THREE.Mesh(new THREE.BoxGeometry(8.4, 3.1, 3.0), stoneMat);
    gateArch.position.set(0, 7.65, 13);
    const gateTrim = new THREE.Mesh(new THREE.BoxGeometry(8.8, 0.55, 3.35), graniteMat);
    gateTrim.position.set(0, 9.2, 13);
    g.add(gateL, gateR, gateArch, gateTrim);

    // Partially raised iron portcullis teeth
    const barGeo = new THREE.CylinderGeometry(0.065, 0.065, 2.2, 6);
    for (let bx = -2.4; bx <= 2.4; bx += 0.8) {
      const bar = new THREE.Mesh(barGeo, ironMat);
      bar.position.set(bx, 5.2, 13.05);
      g.add(bar);
    }
    const crossBar = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.14, 0.14), ironMat);
    crossBar.position.set(0, 5.4, 13.05);
    g.add(crossBar);

    for (const mx of [-8.8, -5.6, -2.6, 0, 2.6, 5.6, 8.8]) {
      const mS = new THREE.Mesh(merlonGeo, graniteMat);
      mS.position.set(mx, 9.75, 14.0);
      g.add(mS);
    }

    // Solid box colliders along curtain walls & gatehouse flanks (central archway remains completely walkable)
    this.boxColliders.push(
      { cx: cx, cz: cz - 13, halfW: 11.2, halfD: 1.25, rotY: 0, tag: 'castle_wall_n' },
      { cx: cx - 13, cz: cz, halfW: 1.25, halfD: 11.2, rotY: 0, tag: 'castle_wall_w' },
      { cx: cx + 13, cz: cz, halfW: 1.25, halfD: 11.2, rotY: 0, tag: 'castle_wall_e' },
      { cx: cx - 7.4, cz: cz + 13, halfW: 3.65, halfD: 1.5, rotY: 0, tag: 'castle_gate_l' },
      { cx: cx + 7.4, cz: cz + 13, halfW: 3.65, halfD: 1.5, rotY: 0, tag: 'castle_gate_r' }
    );

    // Central Royal Keep with buttresses, slate shingle roof, spire, framed oak door & windows
    const keepBase = new THREE.Mesh(new THREE.BoxGeometry(12.6, 1.8, 11.6), graniteMat);
    keepBase.position.set(0, 0.9, -3.5);
    g.add(keepBase);
    const keep = new THREE.Mesh(new THREE.BoxGeometry(11.5, 17, 10.5), stoneMat);
    keep.position.set(0, 8.4, -3.5);
    keep.castShadow = true;
    keep.receiveShadow = true;
    g.add(keep);

    for (const kx of [-4.8, 4.8]) {
      const kb = new THREE.Mesh(new THREE.BoxGeometry(1.1, 14.2, 1.1), graniteMat);
      kb.position.set(kx, 7.1, 1.75);
      const kw = new THREE.Mesh(slitGeo, slitMat);
      kw.position.set(kx * 0.55, 12.2, 1.82);
      g.add(kb, kw);
    }

    const keepRoof = new THREE.Mesh(new THREE.ConeGeometry(8.9, 6.8, 4), slateRoofMat);
    keepRoof.position.set(0, 20.3, -3.5);
    keepRoof.rotation.y = Math.PI * 0.25;
    keepRoof.castShadow = true;
    const keepSpire = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.22, 2.8, 6), ironMat);
    keepSpire.position.set(0, 24.8, -3.5);
    g.add(keepRoof, keepSpire);

    const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(4.0, 5.2, 0.65), graniteMat);
    doorFrame.position.set(0, 2.6, 1.75);
    const door = new THREE.Mesh(new THREE.BoxGeometry(3.2, 4.6, 0.35), woodMat);
    door.position.set(0, 2.3, 1.95);
    const doorStrap1 = new THREE.Mesh(new THREE.BoxGeometry(3.25, 0.16, 0.42), ironMat);
    doorStrap1.position.set(0, 1.5, 1.97);
    const doorStrap2 = doorStrap1.clone();
    doorStrap2.position.y = 3.2;
    g.add(doorFrame, door, doorStrap1, doorStrap2);

    const keepRune = new THREE.Mesh(new THREE.OctahedronGeometry(1.05, 0), runeMat);
    keepRune.position.set(0, 9.2, 2.25);
    g.add(keepRune);
    this.floatingRelics.push({ mesh: keepRune, baseY: 9.2, phase: 2.1 });

    // Crimson castle banners with iron hanging rods flanking the gatehouse
    const bannerGeo = new THREE.PlaneGeometry(1.3, 4.4);
    const rodGeo = new THREE.CylinderGeometry(0.06, 0.06, 1.7, 6);
    rodGeo.rotateZ(Math.PI * 0.5);
    for (const bx of [-4.6, 4.6]) {
      const b = new THREE.Mesh(bannerGeo, bannerMat);
      b.position.set(bx, 5.2, 14.55);
      const rod = new THREE.Mesh(rodGeo, ironMat);
      rod.position.set(bx, 7.42, 14.55);
      g.add(b, rod);
    }

    // Two courtyard fire braziers with iron bowls
    for (const bx of [-4.2, 4.2]) {
      const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.65, 1.35, 8), graniteMat);
      stand.position.set(bx, 0.85, 6.5);
      const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.4, 0.36, 8), ironMat);
      bowl.position.set(bx, 1.62, 6.5);
      const flame = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.78, 6), flameMat);
      flame.position.set(bx, 2.05, 6.5);
      const light = new THREE.PointLight('#ff9a48', 9.0, 20, 1.5);
      light.position.set(bx, 2.3, 6.5);
      g.add(stand, bowl, flame, light);
      this.glowLights.push({ light, baseIntensity: 9.0, phase: bx });
    }

    this.boxColliders.push({ cx: cx, cz: cz - 3.5, halfW: 6.3, halfD: 5.8, rotY: 0, tag: 'castle_keep' });
    this.interactiveProps.push({
      name: 'Ashen Citadel Courtyard',
      position: new THREE.Vector3(cx, cy + 2.5, cz + 4),
      radius: 9.0,
    });
    this.group.add(g);
  }

  private buildDragonNests(
    terrain: TerrainManager,
    darkCaveMat: THREE.Material,
    graniteMat: THREE.Material
  ): void {
    const nests: Array<{ name: string; x: number; z: number; scale: number }> = [
      { name: 'Elder Wyrm Roost', x: -148, z: -136, scale: 1.05 },
      { name: 'Emberwing Nest', x: 168, z: 48, scale: 0.96 },
    ];

    const charMat = new THREE.MeshStandardMaterial({
      color: '#221c18',
      roughness: 0.96,
      metalness: 0.04,
    });
    const boneMat = new THREE.MeshStandardMaterial({
      color: '#d2c9b4',
      roughness: 0.76,
      metalness: 0.02,
    });
    const eggMat = new THREE.MeshStandardMaterial({
      color: '#4a1d14',
      emissive: '#ff4e14',
      emissiveIntensity: 1.15,
      roughness: 0.35,
      metalness: 0.2,
    });

    for (const nest of nests) {
      const ny = terrain.getHeightAt(nest.x, nest.z);
      const g = new THREE.Group();
      g.position.set(nest.x, ny, nest.z);
      g.scale.setScalar(nest.scale);

      // Scorched ring of boulders & charred logs forming the crater nest
      const rng = new SeededRandom(Math.abs(nest.x * 13 + nest.z * 7));
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * Math.PI * 2;
        const r = 7.4 + rng.range(-0.9, 1.1);
        const rock = new THREE.Mesh(
          new THREE.DodecahedronGeometry(rng.range(1.1, 2.3), 1),
          i % 2 === 0 ? darkCaveMat : graniteMat
        );
        rock.position.set(Math.cos(a) * r, rng.range(0.3, 1.1), Math.sin(a) * r);
        rock.scale.set(1.2, 0.75, 1.1);
        rock.rotation.set(rng.range(0, 3), rng.range(0, 3), rng.range(0, 3));
        rock.castShadow = true;
        rock.receiveShadow = true;
        g.add(rock);

        if (i % 3 === 0) {
          this.colliders.push({
            x: nest.x + Math.cos(a) * r * nest.scale,
            z: nest.z + Math.sin(a) * r * nest.scale,
            radius: 1.35 * nest.scale,
            tag: 'nest_rock',
          });
        }

        const log = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.28, 4.8, 6), charMat);
        log.position.set(Math.cos(a + 0.2) * 5.4, 0.45, Math.sin(a + 0.2) * 5.4);
        log.rotation.set(Math.PI * 0.48, a + Math.PI * 0.5, 0.14);
        g.add(log);
      }

      // Ancient colossal rib bones arching around the roost
      const ribGeo = new THREE.TorusGeometry(2.8, 0.18, 6, 12, Math.PI * 0.85);
      for (let i = 0; i < 5; i++) {
        const a = -0.9 + i * 0.45;
        const rib = new THREE.Mesh(ribGeo, boneMat);
        rib.position.set(Math.cos(a) * 6.5, 0.4, Math.sin(a) * 6.5);
        rib.rotation.set(0.18, -a + Math.PI * 0.5, 0.2);
        rib.castShadow = true;
        g.add(rib);
      }

      // Darkened scorched ash nest floor mound beneath eggs
      const ashBed = new THREE.Mesh(new THREE.CylinderGeometry(4.8, 6.0, 0.48, 12), charMat);
      ashBed.position.y = 0.08;
      ashBed.receiveShadow = true;
      g.add(ashBed);

      // Colossal horned dragon skull & jawbone resting on the rim
      const skullGroup = new THREE.Group();
      const cranium = new THREE.Mesh(new THREE.DodecahedronGeometry(1.15, 0), boneMat);
      cranium.scale.set(0.95, 0.78, 1.25);
      const snout = new THREE.Mesh(new THREE.ConeGeometry(0.68, 2.1, 6), boneMat);
      snout.rotation.x = Math.PI * 0.5;
      snout.position.set(0, -0.05, 1.55);
      const jaw = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.28, 1.85), boneMat);
      jaw.position.set(0, -0.58, 1.22);
      jaw.rotation.x = 0.22;
      const hornGeo = new THREE.ConeGeometry(0.2, 1.9, 5);
      const hL = new THREE.Mesh(hornGeo, boneMat);
      hL.position.set(-0.62, 0.68, -0.65);
      hL.rotation.set(-0.78, 0, 0.35);
      const hR = hL.clone();
      hR.position.x = 0.62;
      hR.rotation.z = -0.35;
      skullGroup.add(cranium, snout, jaw, hL, hR);
      skullGroup.position.set(-4.6, 0.88, -4.4);
      skullGroup.rotation.set(-0.18, 0.82, 0.08);
      skullGroup.castShadow = true;
      g.add(skullGroup);

      // Three glowing dragon eggs nestled in the warm center
      const eggGeo = new THREE.SphereGeometry(0.72, 10, 10);
      eggGeo.scale(0.84, 1.24, 0.84);
      const eggPos: Array<[number, number, number]> = [
        [0, 0.68, 0],
        [1.15, 0.58, 0.72],
        [-0.95, 0.62, 0.85],
      ];
      for (const [ex, ey, ez] of eggPos) {
        const egg = new THREE.Mesh(eggGeo, eggMat);
        egg.position.set(ex, ey, ez);
        egg.rotation.set(rng.range(-0.2, 0.2), 0, rng.range(-0.2, 0.2));
        egg.castShadow = true;
        g.add(egg);
      }

      const emberLight = new THREE.PointLight('#ff6a28', 11.0, 24, 1.5);
      emberLight.position.set(0, 2.2, 0.4);
      g.add(emberLight);
      this.glowLights.push({ light: emberLight, baseIntensity: 11.0, phase: nest.x * 0.1 });

      this.interactiveProps.push({
        name: nest.name,
        position: new THREE.Vector3(nest.x, ny + 1.4, nest.z),
        radius: 6.5,
      });
      this.group.add(g);
    }
  }

  private buildSwampProps(terrain: TerrainManager, textures: ProceduralTextureSet): void {
    const sx = -102;
    const sz = 88;
    const rng = new SeededRandom(7331);
    const deadwoodMat = new THREE.MeshStandardMaterial({
      map: textures.barkOak.map,
      roughness: 0.96,
      color: '#343b2e',
    });
    const wispMat = new THREE.MeshStandardMaterial({
      color: '#8fffc8',
      emissive: '#38e89e',
      emissiveIntensity: 1.9,
    });

    const g = new THREE.Group();
    for (let i = 0; i < 18; i++) {
      const a = rng.range(0, Math.PI * 2);
      const r = rng.range(6, 36);
      const x = sx + Math.cos(a) * r;
      const z = sz + Math.sin(a) * r * 0.8;
      const y = terrain.getHeightAt(x, z);

      // Gnarled deadwood swamp snag / leaning trunk
      const h = rng.range(4.2, 9.2);
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.56, h, 7), deadwoodMat);
      trunk.position.set(x, y + h * 0.42 - 0.3, z);
      trunk.rotation.set(rng.range(-0.22, 0.22), rng.range(0, 6), rng.range(-0.22, 0.22));
      trunk.castShadow = true;
      g.add(trunk);

      // Forked twisted dead limb
      const limb = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.18, 2.8, 5), deadwoodMat);
      limb.position.set(x + rng.range(-0.5, 0.5), y + h * 0.65, z + rng.range(-0.5, 0.5));
      limb.rotation.set(rng.range(-0.9, 0.9), rng.range(0, 6), rng.range(-0.9, 0.9));
      g.add(limb);

      if (i < 12) {
        this.colliders.push({ x, z, radius: 0.5, tag: 'swamp_snag' });
      }
    }

    // Eerie marsh gas wisps hovering over the murky swamp water
    const wispGeo = new THREE.SphereGeometry(0.18, 8, 8);
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      const wx = sx + Math.cos(a) * rng.range(8, 22);
      const wz = sz + Math.sin(a) * rng.range(7, 18);
      const wy = -0.15 + rng.range(0.3, 1.3);
      const wisp = new THREE.Mesh(wispGeo, wispMat);
      wisp.position.set(wx, wy, wz);
      g.add(wisp);
      this.floatingRelics.push({ mesh: wisp, baseY: wy, phase: i * 1.1 });
    }

    const swampLight = new THREE.PointLight('#55f0a8', 6.0, 26, 1.5);
    swampLight.position.set(sx, 1.5, sz);
    g.add(swampLight);
    this.glowLights.push({ light: swampLight, baseIntensity: 6.0, phase: 4.2 });

    this.group.add(g);
  }

  public update(elapsed: number, nightFactor = 0, playerPos?: THREE.Vector3): void {
    const px = playerPos ? playerPos.x : 0;
    const pz = playerPos ? playerPos.z : 18;

    for (const relic of this.floatingRelics) {
      const wp = relic.mesh.parent ? relic.mesh.parent.position : null;
      const rx = relic.mesh.position.x + (wp ? wp.x : 0);
      const rz = relic.mesh.position.z + (wp ? wp.z : 0);
      if (playerPos && (rx - px) * (rx - px) + (rz - pz) * (rz - pz) > 72 * 72) continue;
      relic.mesh.position.y = relic.baseY + Math.sin(elapsed * 1.65 + relic.phase) * 0.2;
      relic.mesh.rotation.y = elapsed * 0.65 + relic.phase;
    }

    const nightBoost = 0.8 + nightFactor * 0.95;
    for (const item of this.glowLights) {
      if (playerPos) {
        const wp = item.light.parent ? item.light.parent.position : null;
        const lx = item.light.position.x + (wp ? wp.x : 0);
        const lz = item.light.position.z + (wp ? wp.z : 0);
        const dSq = (lx - px) * (lx - px) + (lz - pz) * (lz - pz);
        // Disable distant PointLights completely so mobile GPU never shades off-range lights
        item.light.visible = dSq < 46 * 46;
        if (!item.light.visible) continue;
      }
      item.light.intensity =
        item.baseIntensity * nightBoost * (0.86 + Math.sin(elapsed * 2.4 + item.phase) * 0.14);
    }
  }

  private buildSunTemple(
    terrain: TerrainManager,
    stoneMat: THREE.Material,
    sandMat: THREE.Material,
    runeMat: THREE.Material
  ): void {
    const tx = -228;
    const tz = -24;
    const ty = terrain.getHeightAt(tx, tz);
    const goldMat = new THREE.MeshStandardMaterial({
      color: '#e5bc63',
      emissive: '#a87018',
      emissiveIntensity: 0.35,
      metalness: 0.86,
      roughness: 0.24,
    });
    const bowlEmberMat = new THREE.MeshStandardMaterial({
      color: '#ff9d3b',
      emissive: '#ff5212',
      emissiveIntensity: 1.5,
      roughness: 0.4,
    });

    const g = new THREE.Group();
    g.position.set(tx, ty, tz);

    // Three-tier stepped sandstone pyramid altar with bevel trim edges
    const t1 = new THREE.Mesh(new THREE.BoxGeometry(22.4, 1.4, 22.4), sandMat);
    t1.position.y = 0.6;
    t1.receiveShadow = true;
    const t2 = new THREE.Mesh(new THREE.BoxGeometry(15.4, 1.4, 15.4), sandMat);
    t2.position.y = 2.0;
    t2.receiveShadow = true;
    const t3 = new THREE.Mesh(new THREE.BoxGeometry(8.8, 1.5, 8.8), sandMat);
    t3.position.y = 3.4;
    t3.receiveShadow = true;
    const altarTrim = new THREE.Mesh(new THREE.BoxGeometry(9.2, 0.28, 9.2), goldMat);
    altarTrim.position.y = 4.18;
    g.add(t1, t2, t3, altarTrim);

    // Grand sandstone front staircase ascending toward the solar altar
    for (let s = 0; s < 6; s++) {
      const step = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.55, 1.2), sandMat);
      step.position.set(0, 0.28 + s * 0.62, 12.2 - s * 1.15);
      step.receiveShadow = true;
      g.add(step);
    }

    // Fluted solar colonnade ringing the second terrace
    for (const cx of [-6.4, 6.4]) {
      for (const cz of [-6.4, 0, 6.4]) {
        const col = this.createRuinedPillar(sandMat, 4.2, cz !== 0);
        col.position.set(cx, 2.7, cz);
        col.scale.setScalar(0.68);
        g.add(col);
      }
    }

    this.platforms.push(
      { minX: tx - 11.2, maxX: tx + 11.2, minZ: tz - 11.2, maxZ: tz + 11.2, height: ty + 1.3, surface: 'stone' },
      { minX: tx - 7.7, maxX: tx + 7.7, minZ: tz - 7.7, maxZ: tz + 7.7, height: ty + 2.7, surface: 'stone' },
      { minX: tx - 4.4, maxX: tx + 4.4, minZ: tz - 4.4, maxZ: tz + 4.4, height: ty + 4.15, surface: 'stone' },
      // Walkable sloped front staircase leading straight up the Sun Temple tiers
      {
        minX: tx - 2.6,
        maxX: tx + 2.6,
        minZ: tz + 4.8,
        maxZ: tz + 12.8,
        height: ty + 4.15,
        cx: tx,
        cz: tz + 8.8,
        halfW: 2.6,
        halfD: 4.0,
        rotY: 0,
        slopeAxis: 'z',
        heightStart: ty + 4.15,
        heightEnd: ty + 0.15,
        surface: 'stone',
      }
    );
    // Solid pedestal block on top tier
    this.boxColliders.push({ cx: tx, cz: tz, halfW: 1.3, halfD: 1.3, rotY: 0, minY: ty + 3.0, tag: 'sun_pedestal' });

    // Golden Solar Disc rotating above carved pedestal
    const ped = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.4, 1.1, 8), sandMat);
    ped.position.y = 4.7;
    g.add(ped);
    const discGroup = new THREE.Group();
    const disc = new THREE.Mesh(new THREE.TorusGeometry(2.1, 0.24, 10, 24), goldMat);
    const innerSun = new THREE.Mesh(new THREE.OctahedronGeometry(0.75, 0), goldMat);
    discGroup.add(disc, innerSun);
    discGroup.position.set(0, 7.1, 0);
    g.add(discGroup);
    this.floatingRelics.push({ mesh: discGroup, baseY: 7.1, phase: 1.2 });

    // Corner sandstone obelisks & carved ember bowls (no extra point lights)
    const obCoords: Array<[number, number]> = [[-13, -13], [13, -13], [-13, 13], [13, 13]];
    for (const [ox, oz] of obCoords) {
      const ob = this.createRuneObelisk(runeMat, stoneMat, 5.4);
      ob.position.set(ox, 0, oz);
      g.add(ob);
      const braz = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.42, 0.72, 7), sandMat);
      braz.position.set(ox * 0.72, 1.65, oz * 0.72);
      const glow = new THREE.Mesh(new THREE.SphereGeometry(0.32, 6, 5), bowlEmberMat);
      glow.position.set(ox * 0.72, 2.08, oz * 0.72);
      g.add(braz, glow);
      this.colliders.push({ x: tx + ox, z: tz + oz, radius: 0.78, tag: 'sun_obelisk' });
    }

    const light = new THREE.PointLight('#ffd07a', 10, 28, 1.5);
    light.position.set(0, 7.2, 0);
    g.add(light);
    this.glowLights.push({ light, baseIntensity: 10, phase: 0.7 });

    this.interactiveProps.push({
      name: 'Sunken Sun Temple — Solar Sanctum',
      position: new THREE.Vector3(tx, ty + 4.5, tz),
      radius: 8,
    });
    this.group.add(g);
  }

  private buildIceCavern(
    terrain: TerrainManager,
    darkCaveMat: THREE.Material,
    crystalCyanMat: THREE.Material,
    textures: ProceduralTextureSet
  ): void {
    const ix = -56;
    const iz = -288;
    const iy = terrain.getHeightAt(ix, iz);
    const iceMat = new THREE.MeshPhysicalMaterial({
      color: '#bfe8ff',
      normalMap: textures.crystalMap.normalMap,
      emissive: '#226688',
      emissiveIntensity: 0.48,
      roughness: 0.14,
      metalness: 0.22,
      clearcoat: 1.0,
    });
    const g = new THREE.Group();
    g.position.set(ix, iy, iz);

    // Multi-rib jagged glacial vault arch framing entrance
    const shardGeo = new THREE.ConeGeometry(2.4, 12.8, 6);
    for (let ring = 0; ring < 2; ring++) {
      const rz = -ring * 4.2;
      const sc = ring === 0 ? 1.0 : 0.86;
      for (let i = 0; i < 9; i++) {
        const a = (i / 8) * Math.PI;
        const sx = Math.cos(a) * 8.6 * sc;
        const sy = Math.sin(a) * 6.4 * sc;
        const s = new THREE.Mesh(shardGeo, (i + ring) % 2 === 0 ? iceMat : darkCaveMat);
        s.position.set(sx, sy, rz);
        s.scale.set(sc, 0.92 + (i % 3) * 0.12, sc);
        s.rotation.set((ring - 0.5) * 0.22, 0, a - Math.PI * 0.5);
        g.add(s);
        if (sy < 2.2) {
          this.colliders.push({ x: ix + sx, z: iz + rz, radius: 1.9, tag: 'ice_arch' });
        }
      }
    }

    // Hanging glacial icicles under the arch mouth
    const icicleGeo = new THREE.ConeGeometry(0.28, 2.8, 5);
    icicleGeo.rotateX(Math.PI);
    for (let i = -3; i <= 3; i++) {
      const ic = new THREE.Mesh(icicleGeo, iceMat);
      ic.position.set(i * 1.4, 6.2 - Math.abs(i) * 0.55, -0.4 - Math.abs(i % 2) * 1.6);
      ic.scale.y = 0.7 + (Math.abs(i * 3) % 4) * 0.22;
      g.add(ic);
    }

    // Glowing frost crystal monolith mounted on a faceted ice plinth
    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 3.2, 0.9, 6), iceMat);
    plinth.position.set(0, 0.4, -6.5);
    g.add(plinth);
    const mono = this.createCrystalCluster(crystalCyanMat, 1.9);
    mono.position.set(0, 0.65, -6.5);
    g.add(mono);
    this.colliders.push({ x: ix, z: iz - 6.5, radius: 1.5, tag: 'frost_crystal' });

    const light = new THREE.PointLight('#7ce8ff', 11, 28, 1.5);
    light.position.set(0, 3.2, -5.5);
    g.add(light);
    this.glowLights.push({ light, baseIntensity: 11, phase: 2.8 });

    this.interactiveProps.push({
      name: 'Glacier Maw — Frost Vault',
      position: new THREE.Vector3(ix, iy + 2.5, iz - 2),
      radius: 7,
    });
    this.group.add(g);
  }

  private buildShadowCrypt(
    terrain: TerrainManager,
    darkCaveMat: THREE.Material,
    graniteMat: THREE.Material,
    runeMat: THREE.Material,
    ironMat: THREE.Material
  ): void {
    const sx = 146;
    const sz = -116;
    const sy = terrain.getHeightAt(sx, sz);
    const g = new THREE.Group();
    g.position.set(sx, sy, sz);

    // Abandoned dungeon mausoleum walls, corner pilasters & pediment lintel
    const floor = new THREE.Mesh(new THREE.BoxGeometry(12.8, 0.4, 12.8), darkCaveMat);
    floor.position.y = 0.12;
    floor.receiveShadow = true;
    const wallL = new THREE.Mesh(new THREE.BoxGeometry(2.2, 6.2, 12), graniteMat);
    wallL.position.set(-5.2, 3.0, 0);
    const wallR = wallL.clone();
    wallR.position.x = 5.2;
    const roof = new THREE.Mesh(new THREE.BoxGeometry(13.6, 1.4, 13.4), darkCaveMat);
    roof.position.set(0, 6.5, 0);
    const pediment = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 7.6, 2.2, 4), darkCaveMat);
    pediment.position.set(0, 8.2, 0);
    pediment.rotation.y = Math.PI * 0.25;
    pediment.scale.set(1.25, 1, 1.25);
    const back = new THREE.Mesh(new THREE.BoxGeometry(12.2, 6.2, 2.2), graniteMat);
    back.position.set(0, 3.0, -5.6);
    g.add(floor, wallL, wallR, roof, pediment, back);

    // Carved flanking portal pilasters & arch lintel
    for (const px of [-4.1, 4.1]) {
      const pilaster = new THREE.Mesh(new THREE.BoxGeometry(1.45, 6.4, 1.65), graniteMat);
      pilaster.position.set(px, 3.1, 5.9);
      const cap = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.55, 2.0), darkCaveMat);
      cap.position.set(px, 6.1, 5.9);
      g.add(pilaster, cap);
    }
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(10.2, 1.1, 1.8), graniteMat);
    lintel.position.set(0, 5.85, 5.9);
    g.add(lintel);

    // Scattered fallen masonry rubble outside crypt entrance
    const rubbleGeo = new THREE.DodecahedronGeometry(0.55, 0);
    for (const [rx, rz, rs] of [[-5.6, 7.4, 1.15], [5.8, 6.9, 0.9], [-2.8, 8.2, 0.65]]) {
      const rb = new THREE.Mesh(rubbleGeo, graniteMat);
      rb.position.set(rx, 0.28, rz);
      rb.scale.set(rs * 1.2, rs * 0.65, rs);
      rb.rotation.set(0.3, rx, 0.2);
      g.add(rb);
    }

    // Solid box colliders sealing crypt sides, back, pilasters (front entry stays open!) & sarcophagus
    this.boxColliders.push(
      { cx: sx - 5.2, cz: sz, halfW: 1.15, halfD: 6.1, rotY: 0, tag: 'crypt_wall_l' },
      { cx: sx + 5.2, cz: sz, halfW: 1.15, halfD: 6.1, rotY: 0, tag: 'crypt_wall_r' },
      { cx: sx, cz: sz - 5.6, halfW: 6.1, halfD: 1.15, rotY: 0, tag: 'crypt_wall_b' },
      { cx: sx - 4.1, cz: sz + 5.9, halfW: 0.9, halfD: 0.95, rotY: 0, tag: 'crypt_pilaster_l' },
      { cx: sx + 4.1, cz: sz + 5.9, halfW: 0.9, halfD: 0.95, rotY: 0, tag: 'crypt_pilaster_r' },
      { cx: sx, cz: sz - 1.8, halfW: 1.35, halfD: 2.05, rotY: 0, tag: 'crypt_sarcophagus' }
    );

    // Stepped ancient stone sarcophagus with iron corner clasps & glowing violet seal
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.35, 4.8), graniteMat);
    plinth.position.set(0, 0.38, -1.8);
    const tomb = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.05, 3.8), darkCaveMat);
    tomb.position.set(0, 1.02, -1.8);
    const lid = new THREE.Mesh(new THREE.BoxGeometry(2.65, 0.26, 4.05), graniteMat);
    lid.position.set(0, 1.62, -1.8);
    const seal = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.14, 2.4), runeMat);
    seal.position.set(0, 1.78, -1.8);
    g.add(plinth, tomb, lid, seal);
    for (const cx of [-1.22, 1.22]) {
      for (const cz of [-3.62, 0.02]) {
        const clasp = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.42, 0.28), ironMat);
        clasp.position.set(cx, 1.56, cz);
        g.add(clasp);
      }
    }

    const light = new THREE.PointLight('#9e7bff', 9, 20, 1.5);
    light.position.set(0, 2.8, -1.2);
    g.add(light);
    this.glowLights.push({ light, baseIntensity: 9, phase: 3.4 });

    this.interactiveProps.push({
      name: 'Shadow Crypt — Sealed Tomb',
      position: new THREE.Vector3(sx, sy + 2.0, sz),
      radius: 6,
    });
    this.group.add(g);
  }

  private buildVolcanicCaldera(terrain: TerrainManager, darkCaveMat: THREE.Material): void {
    const vx = 248;
    const vz = 108;
    const rng = new SeededRandom(9001);
    const g = new THREE.Group();
    const emberMat = new THREE.MeshStandardMaterial({
      color: '#ff6624',
      emissive: '#ff3c00',
      emissiveIntensity: 1.9,
      roughness: 0.32,
    });
    // Clustered hexagonal jagged basalt spires ringing the molten caldera rim
    const hexGeo = new THREE.CylinderGeometry(1.15, 2.35, 11.8, 6);
    const sideGeo = new THREE.CylinderGeometry(0.65, 1.45, 7.6, 6);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const r = 39 + rng.range(-4, 5);
      const sx = vx + Math.cos(a) * r;
      const sz = vz + Math.sin(a) * r;
      const sy = terrain.getHeightAt(sx, sz);

      const cluster = new THREE.Group();
      cluster.position.set(sx, sy - 0.5, sz);
      const sScale = rng.range(0.85, 1.55);
      cluster.scale.set(sScale, rng.range(0.85, 1.65), sScale);
      cluster.rotation.set(rng.range(-0.14, 0.14), rng.range(0, 6), rng.range(-0.14, 0.14));

      const main = new THREE.Mesh(hexGeo, darkCaveMat);
      main.position.y = 5.4;
      const flank = new THREE.Mesh(sideGeo, i % 3 === 0 ? emberMat : darkCaveMat);
      flank.position.set(1.65, 3.4, 0.45);
      flank.rotation.z = -0.22;
      const flank2 = new THREE.Mesh(sideGeo, darkCaveMat);
      flank2.position.set(-1.35, 2.9, -0.75);
      flank2.rotation.z = 0.2;
      flank2.scale.setScalar(0.8);
      cluster.add(main, flank, flank2);
      g.add(cluster);

      this.colliders.push({ x: sx, z: sz, radius: 2.1 * sScale, tag: 'basalt_spire' });
    }
    this.group.add(g);
  }

  public dispose(): void {
    this.group.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        (obj as THREE.Mesh).geometry?.dispose();
      }
    });
  }
}
