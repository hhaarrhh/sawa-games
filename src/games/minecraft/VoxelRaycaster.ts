import * as THREE from 'three';
import { AtlasTile, getTileUV } from './AtlasGenerator';
import { BLOCK_REGISTRY, ITEM_REGISTRY } from './BlockRegistry';
import { BlockId, ItemId, RaycastHit } from './types';
import { WorldChunkStore } from './WorldChunkStore';

/**
 * PART 7.1: Exact Amanatides-Woo 3D DDA Voxel Raycaster (O(steps) <= 12 iterations)
 */
export function raycastVoxel(
  store: WorldChunkStore,
  origin: THREE.Vector3,
  dir: THREE.Vector3,
  maxDist = 5.5
): RaycastHit {
  let x = Math.floor(origin.x);
  let y = Math.floor(origin.y);
  let z = Math.floor(origin.z);

  const stepX = dir.x > 0 ? 1 : dir.x < 0 ? -1 : 0;
  const stepY = dir.y > 0 ? 1 : dir.y < 0 ? -1 : 0;
  const stepZ = dir.z > 0 ? 1 : dir.z < 0 ? -1 : 0;

  const tDeltaX = stepX !== 0 ? Math.abs(1 / dir.x) : Infinity;
  const tDeltaY = stepY !== 0 ? Math.abs(1 / dir.y) : Infinity;
  const tDeltaZ = stepZ !== 0 ? Math.abs(1 / dir.z) : Infinity;

  let tMaxX =
    stepX > 0
      ? (x + 1 - origin.x) * tDeltaX
      : stepX < 0
      ? (origin.x - x) * tDeltaX
      : Infinity;
  let tMaxY =
    stepY > 0
      ? (y + 1 - origin.y) * tDeltaY
      : stepY < 0
      ? (origin.y - y) * tDeltaY
      : Infinity;
  let tMaxZ =
    stepZ > 0
      ? (z + 1 - origin.z) * tDeltaZ
      : stepZ < 0
      ? (origin.z - z) * tDeltaZ
      : Infinity;

  let nx = 0;
  let ny = 0;
  let nz = 0;
  let dist = 0;

  for (let iter = 0; iter < 24; iter++) {
    const blockId = store.getBlockWorld(x, y, z);
    if (blockId !== BlockId.AIR && blockId !== BlockId.WATER && blockId !== BlockId.LAVA) {
      return {
        hit: true,
        bx: x,
        by: y,
        bz: z,
        nx,
        ny,
        nz,
        distance: dist,
        blockId,
      };
    }

    if (tMaxX < tMaxY) {
      if (tMaxX < tMaxZ) {
        dist = tMaxX;
        if (dist > maxDist) break;
        x += stepX;
        tMaxX += tDeltaX;
        nx = -stepX;
        ny = 0;
        nz = 0;
      } else {
        dist = tMaxZ;
        if (dist > maxDist) break;
        z += stepZ;
        tMaxZ += tDeltaZ;
        nx = 0;
        ny = 0;
        nz = -stepZ;
      }
    } else {
      if (tMaxY < tMaxZ) {
        dist = tMaxY;
        if (dist > maxDist) break;
        y += stepY;
        tMaxY += tDeltaY;
        nx = 0;
        ny = -stepY;
        nz = 0;
      } else {
        dist = tMaxZ;
        if (dist > maxDist) break;
        z += stepZ;
        tMaxZ += tDeltaZ;
        nx = 0;
        ny = 0;
        nz = -stepZ;
      }
    }
  }

  return {
    hit: false,
    bx: 0,
    by: 0,
    bz: 0,
    nx: 0,
    ny: 0,
    nz: 0,
    distance: maxDist,
    blockId: BlockId.AIR,
  };
}

/**
 * Selection Wireframe & Progressive Crack-Stage Overlay Cube (destroy_stage_0..9)
 */
export class BlockHighlightRig {
  public readonly wireframe: THREE.LineSegments;
  public readonly crackCube: THREE.Mesh;
  private readonly crackMat: THREE.MeshBasicMaterial;
  private currentStage = -1;

  constructor(atlasTexture: THREE.Texture) {
    const boxGeom = new THREE.BoxGeometry(1.004, 1.004, 1.004);
    const edges = new THREE.EdgesGeometry(boxGeom);
    boxGeom.dispose();

    const lineMat = new THREE.LineBasicMaterial({
      color: 0x1e293b,
      transparent: true,
      opacity: 0.78,
    });
    this.wireframe = new THREE.LineSegments(edges, lineMat);
    this.wireframe.visible = false;

    const crackGeom = new THREE.BoxGeometry(1.006, 1.006, 1.006);
    this.crackMat = new THREE.MeshBasicMaterial({
      map: atlasTexture,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    this.crackCube = new THREE.Mesh(crackGeom, this.crackMat);
    this.crackCube.visible = false;
  }

  public update(hit: RaycastHit, miningProgress: number): void {
    if (!hit.hit) {
      this.wireframe.visible = false;
      this.crackCube.visible = false;
      return;
    }

    this.wireframe.visible = true;
    this.wireframe.position.set(hit.bx + 0.5, hit.by + 0.5, hit.bz + 0.5);

    if (miningProgress > 0.01) {
      this.crackCube.visible = true;
      this.crackCube.position.set(hit.bx + 0.5, hit.by + 0.5, hit.bz + 0.5);
      const stage = Math.min(9, Math.max(0, Math.floor(miningProgress * 10)));
      if (stage !== this.currentStage) {
        this.currentStage = stage;
        const uv = getTileUV(AtlasTile.DESTROY_STAGE_0 + stage);
        const uvAttr = this.crackCube.geometry.getAttribute('uv') as THREE.BufferAttribute;
        for (let face = 0; face < 6; face++) {
          const i = face * 4;
          uvAttr.setXY(i + 0, uv.u0, uv.v1);
          uvAttr.setXY(i + 1, uv.u1, uv.v1);
          uvAttr.setXY(i + 2, uv.u0, uv.v0);
          uvAttr.setXY(i + 3, uv.u1, uv.v0);
        }
        uvAttr.needsUpdate = true;
      }
    } else {
      this.crackCube.visible = false;
      this.currentStage = -1;
    }
  }

  public dispose(): void {
    this.wireframe.geometry.dispose();
    (this.wireframe.material as THREE.Material).dispose();
    this.crackCube.geometry.dispose();
    this.crackMat.dispose();
  }
}

/**
 * PART 7.2: First-Person 3D Viewmodel Rig (Secondary Camera Pass with renderer.clearDepth())
 * Renders Empty Hand, 45deg Isometric Mini Voxel Block, or 3D Tool/Sword/Torch with walk-bobbing & 220ms chop swing.
 */
export class FirstPersonViewmodelRig {
  public readonly scene: THREE.Scene;
  public readonly camera: THREE.PerspectiveCamera;
  private readonly rootGroup: THREE.Group;
  private currentMesh: THREE.Object3D | null = null;
  private currentItemId: ItemId | null | undefined = undefined;
  private readonly atlasTexture: THREE.Texture;
  private swingTimer = 0;
  private readonly swingDuration = 0.22; // 220ms snappy chop swing

  constructor(atlasTexture: THREE.Texture, aspect: number) {
    this.atlasTexture = atlasTexture;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(60, aspect, 0.05, 10);

    const amb = new THREE.AmbientLight(0xffffff, 0.85);
    const dir = new THREE.DirectionalLight(0xffffff, 0.65);
    dir.position.set(1.5, 3, 2);
    this.scene.add(amb, dir);

    this.rootGroup = new THREE.Group();
    this.scene.add(this.rootGroup);
  }

  public triggerSwing(): void {
    this.swingTimer = this.swingDuration;
  }

  private rebuildHeldItemMesh(itemId: ItemId | null): void {
    if (this.currentMesh) {
      this.rootGroup.remove(this.currentMesh);
      this.currentMesh.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose();
          if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
          else obj.material.dispose();
        }
      });
      this.currentMesh = null;
    }

    if (itemId === null) {
      // Realistic blocky skin forearm (#C69072 with sleeve cuff)
      const armGroup = new THREE.Group();
      const skinGeom = new THREE.BoxGeometry(0.18, 0.18, 0.56);
      const skinMat = new THREE.MeshLambertMaterial({ color: 0xc69072 });
      const skinMesh = new THREE.Mesh(skinGeom, skinMat);
      armGroup.add(skinMesh);

      const cuffGeom = new THREE.BoxGeometry(0.19, 0.19, 0.14);
      const cuffMat = new THREE.MeshLambertMaterial({ color: 0x0ea5e9 });
      const cuffMesh = new THREE.Mesh(cuffGeom, cuffMat);
      cuffMesh.position.z = 0.24;
      armGroup.add(cuffMesh);

      armGroup.position.set(0.36, -0.34, -0.58);
      armGroup.rotation.set(0.35, -0.35, -0.15);
      this.currentMesh = armGroup;
      this.rootGroup.add(armGroup);
      return;
    }

    const itemDef = ITEM_REGISTRY[itemId];
    if (itemDef?.placesBlockId && itemDef.placesBlockId !== BlockId.TORCH && itemDef.placesBlockId !== BlockId.WATER) {
      // Mini textured 3D voxel cube rotated at 45deg isometric angle
      const blockDef = BLOCK_REGISTRY[itemDef.placesBlockId];
      const geom = new THREE.BoxGeometry(0.28, 0.28, 0.28);
      const uvAttr = geom.getAttribute('uv') as THREE.BufferAttribute;
      const faceTiles = [
        blockDef.textures.east,
        blockDef.textures.west,
        blockDef.textures.top,
        blockDef.textures.bottom,
        blockDef.textures.south,
        blockDef.textures.north,
      ];
      for (let f = 0; f < 6; f++) {
        const uv = getTileUV(faceTiles[f]);
        const i = f * 4;
        uvAttr.setXY(i + 0, uv.u0, uv.v1);
        uvAttr.setXY(i + 1, uv.u1, uv.v1);
        uvAttr.setXY(i + 2, uv.u0, uv.v0);
        uvAttr.setXY(i + 3, uv.u1, uv.v0);
      }
      uvAttr.needsUpdate = true;

      const mat = new THREE.MeshLambertMaterial({
        map: this.atlasTexture,
        transparent: Boolean(blockDef.translucent || blockDef.cutout),
        alphaTest: blockDef.cutout ? 0.3 : 0,
      });
      const cube = new THREE.Mesh(geom, mat);
      cube.position.set(0.38, -0.32, -0.56);
      cube.rotation.set(0.22, Math.PI / 4, -0.1);
      this.currentMesh = cube;
      this.rootGroup.add(cube);
      return;
    }

    // Tool / Sword / Torch / Food / Armor 3D voxel item mesh
    const toolGroup = new THREE.Group();
    const isPickaxe = itemDef?.toolCategory === 'pickaxe';
    const isAxe = itemDef?.toolCategory === 'axe';
    const isShovel = itemDef?.toolCategory === 'shovel';
    const isSword = itemDef?.toolCategory === 'sword';

    const tierColors: Record<number, number> = {
      1: 0x9c6d3e,
      2: 0x8d8d8d,
      3: 0xd8dee9,
      4: 0x22d3ee,
    };
    const headColor = tierColors[itemDef?.toolTier ?? 3] ?? 0xf59e0b;

    if (isPickaxe || isAxe || isShovel || isSword) {
      // Wooden handle
      const handleGeom = new THREE.BoxGeometry(0.04, 0.36, 0.04);
      const handleMat = new THREE.MeshLambertMaterial({ color: 0x7a542e });
      const handle = new THREE.Mesh(handleGeom, handleMat);
      toolGroup.add(handle);

      if (isPickaxe) {
        const headGeom = new THREE.BoxGeometry(0.3, 0.055, 0.045);
        const headMat = new THREE.MeshLambertMaterial({ color: headColor });
        const head = new THREE.Mesh(headGeom, headMat);
        head.position.y = 0.16;
        toolGroup.add(head);
      } else if (isAxe) {
        const headGeom = new THREE.BoxGeometry(0.14, 0.14, 0.045);
        const headMat = new THREE.MeshLambertMaterial({ color: headColor });
        const head = new THREE.Mesh(headGeom, headMat);
        head.position.set(-0.05, 0.13, 0);
        toolGroup.add(head);
      } else if (isShovel) {
        const headGeom = new THREE.BoxGeometry(0.11, 0.13, 0.045);
        const headMat = new THREE.MeshLambertMaterial({ color: headColor });
        const head = new THREE.Mesh(headGeom, headMat);
        head.position.y = 0.2;
        toolGroup.add(head);
      } else if (isSword) {
        const guardGeom = new THREE.BoxGeometry(0.14, 0.035, 0.05);
        const guardMat = new THREE.MeshLambertMaterial({ color: 0x475569 });
        const guard = new THREE.Mesh(guardGeom, guardMat);
        guard.position.y = -0.05;
        toolGroup.add(guard);

        const bladeGeom = new THREE.BoxGeometry(0.065, 0.34, 0.035);
        const bladeMat = new THREE.MeshLambertMaterial({ color: headColor });
        const blade = new THREE.Mesh(bladeGeom, bladeMat);
        blade.position.y = 0.13;
        toolGroup.add(blade);
      }
    } else if (itemId === ItemId.TORCH) {
      const stick = new THREE.Mesh(
        new THREE.BoxGeometry(0.05, 0.32, 0.05),
        new THREE.MeshLambertMaterial({ color: 0x8a6238 })
      );
      const flame = new THREE.Mesh(
        new THREE.BoxGeometry(0.065, 0.07, 0.065),
        new THREE.MeshBasicMaterial({ color: 0xffae00 })
      );
      flame.position.y = 0.18;
      toolGroup.add(stick, flame);
    } else {
      // Generic item ingot / food / gem
      const gemColor =
        itemId === ItemId.DIAMOND
          ? 0x22d3ee
          : itemId === ItemId.EMERALD
          ? 0x10b981
          : itemId === ItemId.GOLD_INGOT
          ? 0xfacc15
          : itemId === ItemId.APPLE || itemId === ItemId.RAW_BEEF
          ? 0xdc2626
          : 0xcbd5e1;
      const itemBox = new THREE.Mesh(
        new THREE.BoxGeometry(0.18, 0.12, 0.1),
        new THREE.MeshLambertMaterial({ color: gemColor })
      );
      toolGroup.add(itemBox);
    }

    toolGroup.position.set(0.38, -0.28, -0.55);
    toolGroup.rotation.set(0.25, -0.35, 0.25);
    this.currentMesh = toolGroup;
    this.rootGroup.add(toolGroup);
  }

  public update(
    itemId: ItemId | null,
    walkPhase: number,
    horizSpeed: number,
    dt: number,
    aspect: number
  ): void {
    if (this.camera.aspect !== aspect) {
      this.camera.aspect = aspect;
      this.camera.updateProjectionMatrix();
    }

    if (itemId !== this.currentItemId) {
      this.currentItemId = itemId;
      this.rebuildHeldItemMesh(itemId);
    }

    // Walk-bobbing sinusoidal animation
    const bobAmp = Math.min(1, horizSpeed / 4.5) * 0.024;
    const bobX = Math.cos(walkPhase * 0.5) * bobAmp;
    const bobY = Math.abs(Math.sin(walkPhase * 0.5)) * bobAmp;

    // 220ms downward/inward chop swing
    let swingRotX = 0;
    let swingRotZ = 0;
    let swingOffsetY = 0;
    let swingOffsetZ = 0;
    if (this.swingTimer > 0) {
      this.swingTimer = Math.max(0, this.swingTimer - dt);
      const t = 1 - this.swingTimer / this.swingDuration;
      const arc = Math.sin(t * Math.PI);
      swingRotX = -arc * 0.95;
      swingRotZ = arc * 0.45;
      swingOffsetY = -arc * 0.1;
      swingOffsetZ = -arc * 0.12;
    }

    this.rootGroup.position.set(bobX, -bobY + swingOffsetY, swingOffsetZ);
    this.rootGroup.rotation.set(swingRotX, 0, swingRotZ);
  }

  public dispose(): void {
    if (this.currentMesh) {
      this.currentMesh.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose();
          if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
          else obj.material.dispose();
        }
      });
    }
  }
}
