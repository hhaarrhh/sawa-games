import { BLOCK_REGISTRY } from './BlockRegistry';
import { BlockId, ChunkData } from './types';

export const CHUNK_WIDTH = 16;
export const CHUNK_DEPTH = 16;
export const CHUNK_HEIGHT = 128;
export const CHUNK_VOLUME = CHUNK_WIDTH * CHUNK_HEIGHT * CHUNK_DEPTH; // 32,768
export const SEA_LEVEL = 62;

/**
 * Exact World-to-Chunk Coordinate Conversion (Handles Negative Coordinates Properly - Part 1.1)
 */
export function worldToChunkCoord(worldCoord: number): number {
  return Math.floor(worldCoord >> 4); // Bitwise arithmetic floor division by 16
}

export function worldToLocalCoord(worldCoord: number): number {
  return ((worldCoord % 16) + 16) % 16; // Always returns 0..15 even when worldCoord < 0
}

export function getVoxelIndex(lx: number, ly: number, lz: number): number {
  // Y-major contiguous memory layout for super-fast vertical column & sky-light scans:
  // index = (lz << 11) | (lx << 7) | ly
  return (lz << 11) | (lx << 7) | ly;
}

export function packChunkKeyBigInt(cx: number, cz: number): bigint {
  return (BigInt(cx) << 32n) | (BigInt(cz) & 0xffffffffn);
}

export function chunkKeyString(cx: number, cz: number): string {
  return `${cx},${cz}`;
}

export interface BlockDeltaRecord {
  id: BlockId;
  meta: number;
}

export function createEmptyChunk(cx: number, cz: number): ChunkData {
  return {
    cx,
    cz,
    blocks: new Uint8Array(CHUNK_VOLUME),
    lightMap: new Uint8Array(CHUNK_VOLUME),
    heightMap: new Uint8Array(CHUNK_WIDTH * CHUNK_DEPTH),
    metaMap: new Uint8Array(CHUNK_VOLUME),
    dirtyFlags: {
      meshDirty: true,
      lightDirty: true,
      version: 1,
    },
    generated: false,
  };
}

export class WorldChunkStore {
  public readonly chunks = new Map<string, ChunkData>();
  public readonly modifiedBlocksDelta = new Map<string, BlockDeltaRecord>();

  public getChunk(cx: number, cz: number): ChunkData | undefined {
    return this.chunks.get(chunkKeyString(cx, cz));
  }

  public setChunk(chunk: ChunkData): void {
    this.chunks.set(chunkKeyString(chunk.cx, chunk.cz), chunk);
  }

  public deleteChunk(cx: number, cz: number): void {
    this.chunks.delete(chunkKeyString(cx, cz));
  }

  /**
   * Safe Cross-Chunk Voxel Getter (Part 1.2)
   */
  public getBlockWorld(wx: number, wy: number, wz: number): BlockId {
    if (wy < 0) return BlockId.BEDROCK;
    if (wy >= CHUNK_HEIGHT) return BlockId.AIR;
    const cx = worldToChunkCoord(wx);
    const cz = worldToChunkCoord(wz);
    const chunk = this.chunks.get(chunkKeyString(cx, cz));
    if (!chunk || !chunk.generated) return BlockId.AIR;
    const lx = worldToLocalCoord(wx);
    const lz = worldToLocalCoord(wz);
    return chunk.blocks[getVoxelIndex(lx, wy, lz)] as BlockId;
  }

  public getMetaWorld(wx: number, wy: number, wz: number): number {
    if (wy < 0 || wy >= CHUNK_HEIGHT) return 0;
    const cx = worldToChunkCoord(wx);
    const cz = worldToChunkCoord(wz);
    const chunk = this.chunks.get(chunkKeyString(cx, cz));
    if (!chunk || !chunk.generated) return 0;
    const lx = worldToLocalCoord(wx);
    const lz = worldToLocalCoord(wz);
    return chunk.metaMap[getVoxelIndex(lx, wy, lz)];
  }

  public getLightWorld(wx: number, wy: number, wz: number): { sky: number; block: number } {
    if (wy < 0) return { sky: 0, block: 0 };
    if (wy >= CHUNK_HEIGHT) return { sky: 15, block: 0 };
    const cx = worldToChunkCoord(wx);
    const cz = worldToChunkCoord(wz);
    const chunk = this.chunks.get(chunkKeyString(cx, cz));
    if (!chunk || !chunk.generated) return { sky: 15, block: 0 };
    const lx = worldToLocalCoord(wx);
    const lz = worldToLocalCoord(wz);
    const packed = chunk.lightMap[getVoxelIndex(lx, wy, lz)];
    return {
      sky: (packed >> 4) & 0x0f,
      block: packed & 0x0f,
    };
  }

  public getSurfaceHeightAt(wx: number, wz: number): number {
    const cx = worldToChunkCoord(wx);
    const cz = worldToChunkCoord(wz);
    const chunk = this.chunks.get(chunkKeyString(cx, cz));
    if (!chunk || !chunk.generated) return SEA_LEVEL + 2;
    const lx = worldToLocalCoord(wx);
    const lz = worldToLocalCoord(wz);
    const topY = chunk.heightMap[(lz << 4) | lx];
    // Scan upward just in case non-opaque blocks sit above heightMap
    for (let y = CHUNK_HEIGHT - 2; y >= 1; y--) {
      const b = chunk.blocks[getVoxelIndex(lx, y, lz)] as BlockId;
      if (BLOCK_REGISTRY[b]?.solid) return y + 1;
    }
    return topY + 1;
  }

  /**
   * Safe Cross-Chunk Voxel Setter with Neighbor Boundary Dirty Flagging & Delta Recording
   */
  public setBlockWorld(
    wx: number,
    wy: number,
    wz: number,
    id: BlockId,
    meta = 0,
    recordDelta = true
  ): boolean {
    if (wy < 0 || wy >= CHUNK_HEIGHT) return false;
    const ix = Math.floor(wx);
    const iy = Math.floor(wy);
    const iz = Math.floor(wz);

    const cx = worldToChunkCoord(ix);
    const cz = worldToChunkCoord(iz);
    const chunk = this.chunks.get(chunkKeyString(cx, cz));
    if (!chunk) return false;

    const lx = worldToLocalCoord(ix);
    const lz = worldToLocalCoord(iz);
    const idx = getVoxelIndex(lx, iy, lz);

    chunk.blocks[idx] = id;
    chunk.metaMap[idx] = meta;

    // Recompute column heightMap
    let highestOpaque = 0;
    for (let y = CHUNK_HEIGHT - 1; y >= 0; y--) {
      const b = chunk.blocks[getVoxelIndex(lx, y, lz)] as BlockId;
      if (BLOCK_REGISTRY[b]?.opaque) {
        highestOpaque = y;
        break;
      }
    }
    chunk.heightMap[(lz << 4) | lx] = highestOpaque;

    chunk.dirtyFlags.meshDirty = true;
    chunk.dirtyFlags.lightDirty = true;
    chunk.dirtyFlags.version += 1;

    // Mark adjacent neighbor chunk(s) meshDirty so shared boundary faces update with zero seam holes
    if (lx === 0) {
      const n = this.getChunk(cx - 1, cz);
      if (n) n.dirtyFlags.meshDirty = true;
    } else if (lx === 15) {
      const n = this.getChunk(cx + 1, cz);
      if (n) n.dirtyFlags.meshDirty = true;
    }
    if (lz === 0) {
      const n = this.getChunk(cx, cz - 1);
      if (n) n.dirtyFlags.meshDirty = true;
    } else if (lz === 15) {
      const n = this.getChunk(cx, cz + 1);
      if (n) n.dirtyFlags.meshDirty = true;
    }

    if (recordDelta) {
      this.modifiedBlocksDelta.set(`${ix},${iy},${iz}`, { id, meta });
    }
    return true;
  }

  public applySavedDeltasToChunk(chunk: ChunkData): void {
    const baseX = chunk.cx * 16;
    const baseZ = chunk.cz * 16;
    for (let lz = 0; lz < 16; lz++) {
      for (let lx = 0; lx < 16; lx++) {
        const wx = baseX + lx;
        const wz = baseZ + lz;
        for (let y = 0; y < CHUNK_HEIGHT; y++) {
          const rec = this.modifiedBlocksDelta.get(`${wx},${y},${wz}`);
          if (rec !== undefined) {
            const idx = getVoxelIndex(lx, y, lz);
            chunk.blocks[idx] = rec.id;
            chunk.metaMap[idx] = rec.meta;
          }
        }
      }
    }
  }
}
