import * as THREE from 'three';
import { BLOCK_REGISTRY } from './BlockRegistry';
import { getTileUV } from './AtlasGenerator';
import { SeededSimplexNoise } from './SimplexNoise3D';
import { BlockId, ChunkData } from './types';
import {
  CHUNK_DEPTH,
  CHUNK_HEIGHT,
  CHUNK_VOLUME,
  CHUNK_WIDTH,
  createEmptyChunk,
  getVoxelIndex,
  SEA_LEVEL,
  WorldChunkStore,
} from './WorldChunkStore';

const noiseCache = new Map<number, SeededSimplexNoise>();

function getNoiseForSeed(seed: number): SeededSimplexNoise {
  let n = noiseCache.get(seed);
  if (!n) {
    n = new SeededSimplexNoise(seed);
    if (noiseCache.size > 8) noiseCache.clear();
    noiseCache.set(seed, n);
  }
  return n;
}

function deterministicHash3D(x: number, y: number, z: number, seed: number): number {
  let h = (x * 374761393 + y * 668265263 + z * 2147483647 + seed * 1442695041) | 0;
  h = (h ^ (h >>> 13)) * 1274126177;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

type BiomeType = 'ocean' | 'desert' | 'snowy' | 'forest' | 'plains';

/**
 * PART 4.2: Exact Terrain, Biome, 3D Cave, Ore & Margin-Safe Tree/Cactus Generator
 */
export function generateChunkTerrain(cx: number, cz: number, seed: number): ChunkData {
  const chunk = createEmptyChunk(cx, cz);
  const noise = getNoiseForSeed(seed);
  const blocks = chunk.blocks;
  const heightMap = chunk.heightMap;
  const biomes = new Array<BiomeType>(256);

  const worldBaseX = cx * 16;
  const worldBaseZ = cz * 16;

  for (let lz = 0; lz < CHUNK_DEPTH; lz++) {
    for (let lx = 0; lx < CHUNK_WIDTH; lx++) {
      const wx = worldBaseX + lx;
      const wz = worldBaseZ + lz;

      // 1. Sample Climate Noise
      const temp = noise.fbm2D(wx * 0.0035, wz * 0.0035, 3);
      const humid = noise.fbm2D((wx + 9187) * 0.0035, (wz - 4321) * 0.0035, 3);
      const cont = noise.fbm2D((wx - 3141) * 0.005, (wz + 2718) * 0.005, 4);
      const detail = noise.fbm2D(wx * 0.025, wz * 0.025, 3);

      // 2. Determine Biome & Surface Elevation surfaceY
      let biome: BiomeType = 'plains';
      let surfaceY = 64;

      if (cont < -0.22) {
        biome = 'ocean';
        surfaceY = Math.floor(54 + (cont + 0.22) * 28 + detail * 2);
      } else if (temp > 0.28 && humid < -0.1) {
        biome = 'desert';
        surfaceY = Math.floor(64 + cont * 12 + detail * 3);
      } else if (temp < -0.25) {
        biome = 'snowy';
        surfaceY = Math.floor(68 + Math.max(0, cont + 0.1) * 34 + detail * 6);
      } else if (humid >= 0.15) {
        biome = 'forest';
        surfaceY = Math.floor(64 + cont * 14 + detail * 4);
      } else {
        biome = 'plains';
        surfaceY = Math.floor(63 + cont * 11 + detail * 3);
      }

      surfaceY = Math.max(20, Math.min(115, surfaceY));
      biomes[(lz << 4) | lx] = biome;

      // 3. Stratified Column Filling (y = 0 .. 127)
      for (let y = 0; y < CHUNK_HEIGHT; y++) {
        const idx = getVoxelIndex(lx, y, lz);
        let id = BlockId.AIR;

        if (y === 0 || (y <= 2 && deterministicHash3D(wx, y, wz, seed) < 0.5)) {
          id = BlockId.BEDROCK;
        } else if (y < surfaceY - 4) {
          id = BlockId.STONE;
        } else if (y < surfaceY) {
          if (biome === 'desert') {
            id = y < surfaceY - 3 ? BlockId.SANDSTONE : BlockId.SAND;
          } else if (surfaceY < 61) {
            id = deterministicHash3D(wx, y, wz, seed + 7) < 0.45 ? BlockId.GRAVEL : BlockId.SAND;
          } else {
            id = BlockId.DIRT;
          }
        } else if (y === surfaceY) {
          if (surfaceY < 61) {
            id = BlockId.SAND;
          } else if (biome === 'desert') {
            id = BlockId.SAND;
          } else if (biome === 'snowy') {
            id = BlockId.SNOW_GRASS;
          } else {
            id = BlockId.GRASS_BLOCK;
          }
        } else if (y <= SEA_LEVEL) {
          if (biome === 'snowy' && y === SEA_LEVEL) {
            id = BlockId.ICE;
          } else {
            id = BlockId.WATER;
          }
        }

        // 4. 3D Worm & Cavern Carving (y = 6 .. surfaceY - 3)
        if (y >= 6 && y <= surfaceY - 3 && id !== BlockId.BEDROCK) {
          const caveA = Math.abs(noise.noise3D(wx * 0.045, y * 0.065, wz * 0.045));
          const caveB = Math.abs(
            noise.noise3D((wx + 500) * 0.045, y * 0.065, (wz - 500) * 0.045)
          );
          if (caveA < 0.065 && caveB < 0.065) {
            id = y <= 10 ? BlockId.LAVA : BlockId.AIR;
          }
        }

        // 5. Deterministic Mineral Ore Vein Seeding inside STONE
        if (id === BlockId.STONE) {
          const oreNoise = Math.abs(noise.noise3D(wx * 0.14, y * 0.14, wz * 0.14));
          const rOre = deterministicHash3D(wx, y, wz, seed + 99);

          if (y >= 4 && y <= 16 && oreNoise > 0.72 && rOre < 0.045) {
            id = BlockId.DIAMOND_ORE;
          } else if (y >= 4 && y <= 16 && oreNoise > 0.68 && rOre < 0.09) {
            id = BlockId.REDSTONE_ORE;
          } else if (biome === 'snowy' && y >= 10 && y <= 48 && oreNoise > 0.71 && rOre < 0.05) {
            id = BlockId.EMERALD_ORE;
          } else if (y >= 5 && y <= 32 && oreNoise > 0.67 && rOre < 0.07) {
            id = BlockId.GOLD_ORE;
          } else if (y >= 5 && y <= 64 && oreNoise > 0.63 && rOre < 0.16) {
            id = BlockId.IRON_ORE;
          } else if (y >= 8 && y <= 115 && oreNoise > 0.6 && rOre < 0.24) {
            id = BlockId.COAL_ORE;
          }
        }

        blocks[idx] = id;
      }

      heightMap[(lz << 4) | lx] = surfaceY;
    }
  }

  // 6. Surface Trees & Cacti (Margin-Safe lx in 2..13, lz in 2..13)
  const placedPositions: [number, number][] = [];
  for (let lz = 2; lz <= 13; lz++) {
    for (let lx = 2; lx <= 13; lx++) {
      const wx = worldBaseX + lx;
      const wz = worldBaseZ + lz;
      const biome = biomes[(lz << 4) | lx];
      const surfaceY = heightMap[(lz << 4) | lx];

      if (surfaceY <= SEA_LEVEL) continue;

      // Enforce spacing >= 4 blocks between trees/cacti
      let tooClose = false;
      for (const [px, pz] of placedPositions) {
        if (Math.abs(px - lx) + Math.abs(pz - lz) < 4) {
          tooClose = true;
          break;
        }
      }
      if (tooClose) continue;

      const rFeature = deterministicHash3D(wx, surfaceY, wz, seed + 555);

      if (biome === 'desert') {
        if (rFeature < 0.032) {
          placedPositions.push([lx, lz]);
          const cactusH = 2 + Math.floor(deterministicHash3D(wx, 1, wz, seed) * 2);
          for (let h = 1; h <= cactusH; h++) {
            if (surfaceY + h < CHUNK_HEIGHT - 1) {
              blocks[getVoxelIndex(lx, surfaceY + h, lz)] = BlockId.CACTUS;
            }
          }
        }
      } else if (biome === 'forest' || biome === 'plains' || biome === 'snowy') {
        const treeChance = biome === 'forest' ? 0.065 : biome === 'plains' ? 0.015 : 0.022;
        if (rFeature < treeChance) {
          placedPositions.push([lx, lz]);
          const isBirch =
            biome === 'forest' && deterministicHash3D(wx, 2, wz, seed + 33) < 0.35;
          const logId = isBirch ? BlockId.BIRCH_LOG : BlockId.OAK_LOG;
          const trunkH = 4 + Math.floor(deterministicHash3D(wx, 3, wz, seed + 44) * 3);

          // Leaf crown
          for (let dy = trunkH - 2; dy <= trunkH + 1; dy++) {
            const radius = dy >= trunkH ? 1 : 2;
            for (let dz = -radius; dz <= radius; dz++) {
              for (let dx = -radius; dx <= radius; dx++) {
                if (
                  Math.abs(dx) === radius &&
                  Math.abs(dz) === radius &&
                  (dy === trunkH + 1 || deterministicHash3D(wx + dx, dy, wz + dz, seed) < 0.45)
                ) {
                  continue;
                }
                const tx = lx + dx;
                const ty = surfaceY + dy;
                const tz = lz + dz;
                if (tx >= 0 && tx < 16 && tz >= 0 && tz < 16 && ty < CHUNK_HEIGHT - 1) {
                  const vIdx = getVoxelIndex(tx, ty, tz);
                  if (blocks[vIdx] === BlockId.AIR) {
                    blocks[vIdx] = BlockId.OAK_LEAVES;
                  }
                }
              }
            }
          }

          // Tree trunk
          for (let h = 1; h <= trunkH; h++) {
            if (surfaceY + h < CHUNK_HEIGHT - 1) {
              blocks[getVoxelIndex(lx, surfaceY + h, lz)] = logId;
            }
          }
        }
      }
    }
  }

  chunk.generated = true;
  computeChunkLighting(chunk);
  return chunk;
}

/**
 * PART 5: Dual-Channel BFS Lighting (SkyLight 0..15 + BlockLight 0..15)
 */
export function computeChunkLighting(chunk: ChunkData): void {
  const blocks = chunk.blocks;
  const lightMap = chunk.lightMap;
  lightMap.fill(0);

  const blockQueue: number[] = [];

  // 1. Vertical Sky-Light Column Propagation + Seed Emissive Blocks
  for (let lz = 0; lz < CHUNK_DEPTH; lz++) {
    for (let lx = 0; lx < CHUNK_WIDTH; lx++) {
      let skyLight = 15;
      for (let y = CHUNK_HEIGHT - 1; y >= 0; y--) {
        const idx = getVoxelIndex(lx, y, lz);
        const blockId = blocks[idx] as BlockId;
        const def = BLOCK_REGISTRY[blockId];

        if (def) {
          if (def.opaque) {
            skyLight = 0;
          } else if (blockId === BlockId.WATER || blockId === BlockId.ICE) {
            skyLight = Math.max(0, skyLight - 2);
          } else if (blockId === BlockId.OAK_LEAVES) {
            skyLight = Math.max(0, skyLight - 1);
          }
        }

        const emission = def ? def.lightEmission : 0;
        lightMap[idx] = ((skyLight & 0x0f) << 4) | (emission & 0x0f);
        if (emission > 0) {
          blockQueue.push(idx);
        }
      }
    }
  }

  // 2. 3D BFS Propagation for Emissive Block Light (Torches, Lava, Lit Furnaces, Redstone)
  const dirs = [
    [1, 0, 0], [-1, 0, 0],
    [0, 1, 0], [0, -1, 0],
    [0, 0, 1], [0, 0, -1],
  ];

  let head = 0;
  while (head < blockQueue.length) {
    const idx = blockQueue[head++];
    const ly = idx & 0x7f;
    const lx = (idx >> 7) & 0x0f;
    const lz = (idx >> 11) & 0x0f;

    const currentPacked = lightMap[idx];
    const currentBlockLight = currentPacked & 0x0f;
    if (currentBlockLight <= 1) continue;

    for (let d = 0; d < 6; d++) {
      const nx = lx + dirs[d][0];
      const ny = ly + dirs[d][1];
      const nz = lz + dirs[d][2];
      if (nx < 0 || nx >= 16 || nz < 0 || nz >= 16 || ny < 0 || ny >= CHUNK_HEIGHT) continue;

      const nIdx = getVoxelIndex(nx, ny, nz);
      const nBlock = blocks[nIdx] as BlockId;
      if (BLOCK_REGISTRY[nBlock]?.opaque) continue;

      const nPacked = lightMap[nIdx];
      const nBlockLight = nPacked & 0x0f;
      if (currentBlockLight - 1 > nBlockLight) {
        lightMap[nIdx] = (nPacked & 0xf0) | ((currentBlockLight - 1) & 0x0f);
        blockQueue.push(nIdx);
      }
    }
  }

  chunk.dirtyFlags.lightDirty = false;
}

export interface ChunkMeshTriple {
  opaque: THREE.BufferGeometry | null;
  translucent: THREE.BufferGeometry | null;
  cutout: THREE.BufferGeometry | null;
}

interface FaceDescriptor {
  dir: [number, number, number];
  shade: number;
  faceKey: 'top' | 'bottom' | 'north' | 'south' | 'east' | 'west';
  // Tangent axes uAxis, vAxis and 4 corner offsets
  corners: [number, number, number][];
  t1: [number, number, number];
  t2: [number, number, number];
}

const FACES: FaceDescriptor[] = [
  {
    // +Y Top
    dir: [0, 1, 0],
    shade: 1.0,
    faceKey: 'top',
    corners: [
      [0, 1, 1],
      [1, 1, 1],
      [1, 1, 0],
      [0, 1, 0],
    ],
    t1: [1, 0, 0],
    t2: [0, 0, 1],
  },
  {
    // -Y Bottom
    dir: [0, -1, 0],
    shade: 0.58,
    faceKey: 'bottom',
    corners: [
      [0, 0, 0],
      [1, 0, 0],
      [1, 0, 1],
      [0, 0, 1],
    ],
    t1: [1, 0, 0],
    t2: [0, 0, -1],
  },
  {
    // +Z South
    dir: [0, 0, 1],
    shade: 0.86,
    faceKey: 'south',
    corners: [
      [0, 0, 1],
      [1, 0, 1],
      [1, 1, 1],
      [0, 1, 1],
    ],
    t1: [1, 0, 0],
    t2: [0, 1, 0],
  },
  {
    // -Z North
    dir: [0, 0, -1],
    shade: 0.86,
    faceKey: 'north',
    corners: [
      [1, 0, 0],
      [0, 0, 0],
      [0, 1, 0],
      [1, 1, 0],
    ],
    t1: [-1, 0, 0],
    t2: [0, 1, 0],
  },
  {
    // +X East
    dir: [1, 0, 0],
    shade: 0.76,
    faceKey: 'east',
    corners: [
      [1, 0, 1],
      [1, 0, 0],
      [1, 1, 0],
      [1, 1, 1],
    ],
    t1: [0, 0, -1],
    t2: [0, 1, 0],
  },
  {
    // -X West
    dir: [-1, 0, 0],
    shade: 0.76,
    faceKey: 'west',
    corners: [
      [0, 0, 0],
      [0, 0, 1],
      [0, 1, 1],
      [0, 1, 0],
    ],
    t1: [0, 0, 1],
    t2: [0, 1, 0],
  },
];

const AO_CURVE = [0.46, 0.66, 0.83, 1.0];

/**
 * PART 5: Face-Culled Mesher with Per-Vertex 4-Corner Voxel AO, Diagonal Quad Flip Guard,
 * Dual-Channel Light Sampling & Specialized Torch / Water / Foliage Geometry.
 */
export function buildChunkMeshes(chunk: ChunkData, store: WorldChunkStore): ChunkMeshTriple {
  if (chunk.dirtyFlags.lightDirty) {
    computeChunkLighting(chunk);
  }

  const worldBaseX = chunk.cx * 16;
  const worldBaseZ = chunk.cz * 16;

  type MeshAccumulator = {
    positions: number[];
    normals: number[];
    uvs: number[];
    colors: number[];
    indices: number[];
  };

  const createAcc = (): MeshAccumulator => ({
    positions: [],
    normals: [],
    uvs: [],
    colors: [],
    indices: [],
  });

  const opaqueAcc = createAcc();
  const transAcc = createAcc();
  const cutoutAcc = createAcc();

  const isOpaqueAt = (wx: number, wy: number, wz: number): boolean => {
    const b = store.getBlockWorld(wx, wy, wz);
    return Boolean(BLOCK_REGISTRY[b]?.opaque);
  };

  const getLightFactorAt = (wx: number, wy: number, wz: number): number => {
    const l = store.getLightWorld(wx, wy, wz);
    const combined = Math.max(l.sky * 0.92, l.block);
    return Math.max(0.14, Math.min(1.0, combined / 15));
  };

  for (let lz = 0; lz < CHUNK_DEPTH; lz++) {
    for (let lx = 0; lx < CHUNK_WIDTH; lx++) {
      const wx = worldBaseX + lx;
      const wz = worldBaseZ + lz;

      for (let y = 0; y < CHUNK_HEIGHT; y++) {
        const blockId = chunk.blocks[getVoxelIndex(lx, y, lz)] as BlockId;
        if (blockId === BlockId.AIR) continue;

        const def = BLOCK_REGISTRY[blockId];
        if (!def) continue;

        // Special Cross-Plane Mesh for Torches
        if (blockId === BlockId.TORCH) {
          const uv = getTileUV(def.textures.north);
          const vBase = cutoutAcc.positions.length / 3;
          const diag = [
            [
              [wx + 0.25, y, wz + 0.25],
              [wx + 0.75, y, wz + 0.75],
              [wx + 0.75, y + 0.75, wz + 0.75],
              [wx + 0.25, y + 0.75, wz + 0.25],
            ],
            [
              [wx + 0.75, y, wz + 0.25],
              [wx + 0.25, y, wz + 0.75],
              [wx + 0.25, y + 0.75, wz + 0.75],
              [wx + 0.75, y + 0.75, wz + 0.25],
            ],
          ];
          const uvPts = [
            [uv.u0, uv.v0],
            [uv.u1, uv.v0],
            [uv.u1, uv.v1],
            [uv.u0, uv.v1],
          ];
          for (let p = 0; p < 2; p++) {
            const quad = diag[p];
            for (let c = 0; c < 4; c++) {
              cutoutAcc.positions.push(quad[c][0], quad[c][1], quad[c][2]);
              cutoutAcc.normals.push(0, 1, 0);
              cutoutAcc.uvs.push(uvPts[c][0], uvPts[c][1]);
              cutoutAcc.colors.push(1.0, 0.96, 0.85);
            }
            const o = vBase + p * 4;
            cutoutAcc.indices.push(o, o + 1, o + 2, o, o + 2, o + 3);
            cutoutAcc.indices.push(o, o + 2, o + 1, o, o + 3, o + 2);
          }
          continue;
        }

        const targetAcc = def.translucent
          ? transAcc
          : def.cutout
          ? cutoutAcc
          : opaqueAcc;

        const isWater = blockId === BlockId.WATER;
        const topWaterDrop =
          isWater && store.getBlockWorld(wx, y + 1, wz) !== BlockId.WATER ? 0.12 : 0.0;

        for (let f = 0; f < 6; f++) {
          const face = FACES[f];
          const nx = wx + face.dir[0];
          const ny = y + face.dir[1];
          const nz = wz + face.dir[2];

          const nb = store.getBlockWorld(nx, ny, nz);
          const nbDef = BLOCK_REGISTRY[nb];

          // Face Culling Rules (Part 5.1)
          if (def.translucent) {
            // Suppress internal water-to-water or glass-to-glass faces
            if (nb === blockId || nbDef?.opaque) continue;
          } else if (def.cutout) {
            if (nbDef?.opaque) continue;
          } else {
            // Opaque pass: emit face only if neighbor is not opaque
            if (nbDef?.opaque) continue;
          }

          const tileIdx = def.textures[face.faceKey];
          const uv = getTileUV(tileIdx);
          const lightVal = getLightFactorAt(nx, ny, nz);

          // 4-Corner Voxel Ambient Occlusion Formula (Part 5.2)
          const cornerAO: number[] = [3, 3, 3, 3];
          const cornerShades: number[] = [1, 1, 1, 1];

          for (let c = 0; c < 4; c++) {
            const corner = face.corners[c];
            const sign1 =
              corner[0] * face.t1[0] + corner[1] * face.t1[1] + corner[2] * face.t1[2] > 0.5
                ? 1
                : -1;
            const sign2 =
              corner[0] * face.t2[0] + corner[1] * face.t2[1] + corner[2] * face.t2[2] > 0.5
                ? 1
                : -1;

            const s1x = wx + face.dir[0] + face.t1[0] * sign1;
            const s1y = y + face.dir[1] + face.t1[1] * sign1;
            const s1z = wz + face.dir[2] + face.t1[2] * sign1;

            const s2x = wx + face.dir[0] + face.t2[0] * sign2;
            const s2y = y + face.dir[1] + face.t2[1] * sign2;
            const s2z = wz + face.dir[2] + face.t2[2] * sign2;

            const crx = wx + face.dir[0] + face.t1[0] * sign1 + face.t2[0] * sign2;
            const cry = y + face.dir[1] + face.t1[1] * sign1 + face.t2[1] * sign2;
            const crz = wz + face.dir[2] + face.t1[2] * sign1 + face.t2[2] * sign2;

            const s1 = isOpaqueAt(s1x, s1y, s1z) ? 1 : 0;
            const s2 = isOpaqueAt(s2x, s2y, s2z) ? 1 : 0;
            const cr = isOpaqueAt(crx, cry, crz) ? 1 : 0;

            const aoIndex = def.translucent ? 3 : s1 && s2 ? 0 : 3 - (s1 + s2 + cr);
            cornerAO[c] = aoIndex;
            cornerShades[c] = AO_CURVE[aoIndex] * face.shade * lightVal;
          }

          const uvCoords = [
            [uv.u0, uv.v0],
            [uv.u1, uv.v0],
            [uv.u1, uv.v1],
            [uv.u0, uv.v1],
          ];

          const vStart = targetAcc.positions.length / 3;
          for (let c = 0; c < 4; c++) {
            const cxPos = wx + face.corners[c][0];
            let cyPos = y + face.corners[c][1];
            if (isWater && face.corners[c][1] > 0.5) {
              cyPos -= topWaterDrop;
            }
            const czPos = wz + face.corners[c][2];

            targetAcc.positions.push(cxPos, cyPos, czPos);
            targetAcc.normals.push(face.dir[0], face.dir[1], face.dir[2]);
            targetAcc.uvs.push(uvCoords[c][0], uvCoords[c][1]);

            const s = cornerShades[c];
            // Slight warm tint on grass/leaves for rich vibrancy
            if (blockId === BlockId.GRASS_BLOCK && face.faceKey === 'top') {
              targetAcc.colors.push(s * 0.96, s * 1.03, s * 0.92);
            } else {
              targetAcc.colors.push(s, s, s);
            }
          }

          // Diagonal Quad Flip Guard (Part 5.2)
          if (cornerAO[0] + cornerAO[2] > cornerAO[1] + cornerAO[3]) {
            targetAcc.indices.push(vStart, vStart + 1, vStart + 2, vStart, vStart + 2, vStart + 3);
          } else {
            targetAcc.indices.push(
              vStart + 1,
              vStart + 2,
              vStart + 3,
              vStart + 1,
              vStart + 3,
              vStart
            );
          }
        }
      }
    }
  }

  const toBufferGeometry = (acc: MeshAccumulator): THREE.BufferGeometry | null => {
    if (acc.indices.length === 0) return null;
    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.Float32BufferAttribute(acc.positions, 3));
    geom.setAttribute('normal', new THREE.Float32BufferAttribute(acc.normals, 3));
    geom.setAttribute('uv', new THREE.Float32BufferAttribute(acc.uvs, 2));
    geom.setAttribute('color', new THREE.Float32BufferAttribute(acc.colors, 3));
    geom.setIndex(acc.indices);
    geom.computeBoundingSphere();
    return geom;
  };

  chunk.dirtyFlags.meshDirty = false;

  return {
    opaque: toBufferGeometry(opaqueAcc),
    translucent: toBufferGeometry(transAcc),
    cutout: toBufferGeometry(cutoutAcc),
  };
}
