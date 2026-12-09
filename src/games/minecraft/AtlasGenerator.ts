import * as THREE from 'three';

export const ATLAS_SIZE = 256;
export const TILE_SIZE = 16;
export const TILES_PER_ROW = 16;

// Exact Tile Index Map (tileIndex = tileY * 16 + tileX)
export enum AtlasTile {
  GRASS_TOP = 0,
  GRASS_SIDE = 1,
  DIRT = 2,
  STONE = 3,
  COBBLESTONE = 4,
  OAK_PLANKS = 5,
  OAK_LOG_SIDE = 6,
  OAK_LOG_TOP = 7,
  OAK_LEAVES = 8,
  SAND = 9,
  SANDSTONE_SIDE = 10,
  GRAVEL = 11,
  BEDROCK = 12,
  WATER_STILL = 13,
  LAVA_STILL = 14,
  GLASS = 15,

  COAL_ORE = 16,
  IRON_ORE = 17,
  GOLD_ORE = 18,
  DIAMOND_ORE = 19,
  EMERALD_ORE = 20,
  REDSTONE_ORE = 21,
  CRAFTING_TABLE_TOP = 22,
  CRAFTING_TABLE_SIDE = 23,
  FURNACE_FRONT_OFF = 24,
  FURNACE_FRONT_ON = 25,
  FURNACE_SIDE_TOP = 26,
  CHEST_FRONT = 27,
  CHEST_SIDE_TOP = 28,
  BRICKS = 29,
  SNOW_TOP = 30,
  SNOW_GRASS_SIDE = 31,

  ICE = 32,
  CACTUS_SIDE = 33,
  BIRCH_LOG_SIDE = 34,
  BIRCH_PLANKS = 35,
  TNT_SIDE = 36,
  TNT_TOP = 37,
  BOOKSHELF = 38,
  WOOL_WHITE = 39,
  WOOL_RED = 40,
  WOOL_BLUE = 41,
  WOOL_YELLOW = 42,
  TORCH_TILE = 43,
  SANDSTONE_TOP = 44,
  CACTUS_TOP = 45,
  BED_HEAD_TOP = 46,
  BED_FOOT_TOP = 47,

  DESTROY_STAGE_0 = 48,
  DESTROY_STAGE_1 = 49,
  DESTROY_STAGE_2 = 50,
  DESTROY_STAGE_3 = 51,
  DESTROY_STAGE_4 = 52,
  DESTROY_STAGE_5 = 53,
  DESTROY_STAGE_6 = 54,
  DESTROY_STAGE_7 = 55,
  DESTROY_STAGE_8 = 56,
  DESTROY_STAGE_9 = 57,
  MOSSY_COBBLE = 58,
}

export interface TileUV {
  u0: number;
  v0: number;
  u1: number;
  v1: number;
}

/**
 * Exact UV Coordinate Formula for Tile (tileX, tileY) with Half-Texel Bleeding Guard
 */
export function getTileUV(tileIndex: number): TileUV {
  const tileX = tileIndex % TILES_PER_ROW;
  const tileY = Math.floor(tileIndex / TILES_PER_ROW);
  const EPS = 0.0005; // Half-texel inset guard (1 / 2048)
  const u0 = tileX / TILES_PER_ROW + EPS;
  const v0 = 1 - (tileY + 1) / TILES_PER_ROW + EPS;
  const u1 = (tileX + 1) / TILES_PER_ROW - EPS;
  const v1 = 1 - tileY / TILES_PER_ROW - EPS;
  return { u0, v0, u1, v1 };
}

function hash2D(x: number, y: number, seed: number): number {
  let n = (x * 374761393 + y * 668265263 + seed * 1442695041) | 0;
  n = (n ^ (n >>> 13)) * 1274126177;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

export interface GeneratedAtlas {
  canvas: HTMLCanvasElement;
  texture: THREE.CanvasTexture;
}

export function createProceduralAtlas(): GeneratedAtlas {
  const canvas = document.createElement('canvas');
  canvas.width = ATLAS_SIZE;
  canvas.height = ATLAS_SIZE;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, ATLAS_SIZE, ATLAS_SIZE);

  const px = (tileIdx: number, x: number, y: number, color: string) => {
    const tx = (tileIdx % 16) * 16;
    const ty = Math.floor(tileIdx / 16) * 16;
    ctx.fillStyle = color;
    ctx.fillRect(tx + x, ty + y, 1, 1);
  };

  const clearPx = (tileIdx: number, x: number, y: number) => {
    const tx = (tileIdx % 16) * 16;
    const ty = Math.floor(tileIdx / 16) * 16;
    ctx.clearRect(tx + x, ty + y, 1, 1);
  };

  const fillTile = (tileIdx: number, color: string) => {
    const tx = (tileIdx % 16) * 16;
    const ty = Math.floor(tileIdx / 16) * 16;
    ctx.fillStyle = color;
    ctx.fillRect(tx, ty, 16, 16);
  };

  // Helper to paint base stone
  const paintStoneBase = (tileIdx: number, seedOffset = 0) => {
    const palette = ['#7E7E7E', '#6E6E6E', '#8D8D8D', '#626262'];
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 16; x++) {
        const r = hash2D(Math.floor(x / 2), y, 30 + seedOffset);
        px(tileIdx, x, y, palette[Math.floor(r * palette.length)]);
      }
    }
  };

  // Tile 0: GRASS_TOP
  {
    const gPal = ['#5E9D34', '#528C2C', '#6BB03D', '#497D26'];
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 16; x++) {
        const r = hash2D(x, y, 1);
        px(AtlasTile.GRASS_TOP, x, y, gPal[Math.floor(r * gPal.length)]);
      }
    }
  }

  // Tile 2: DIRT
  const paintDirtBase = (tileIdx: number, seedOffset = 0) => {
    const dPal = ['#866043', '#735137', '#966D4D', '#5C402B'];
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 16; x++) {
        const r = hash2D(x, y, 20 + seedOffset);
        px(tileIdx, x, y, dPal[Math.floor(r * dPal.length)]);
      }
    }
  };
  paintDirtBase(AtlasTile.DIRT);

  // Tile 1: GRASS_SIDE
  paintDirtBase(AtlasTile.GRASS_SIDE, 5);
  for (let x = 0; x < 16; x++) {
    const hang = 3 + Math.floor(hash2D(x, 0, 11) * 3); // 3..5px irregular overhang
    for (let y = 0; y < hang; y++) {
      px(AtlasTile.GRASS_SIDE, x, y, y === hang - 1 ? '#4E862B' : '#5E9D34');
    }
  }

  // Tile 3: STONE
  paintStoneBase(AtlasTile.STONE);

  // Tile 4: COBBLESTONE
  {
    fillTile(AtlasTile.COBBLESTONE, '#4E4E4E');
    const cobbles = [
      [1, 1, 6, 4], [8, 1, 7, 5],
      [1, 6, 4, 4], [6, 7, 5, 4], [12, 7, 3, 4],
      [1, 11, 7, 4], [9, 12, 6, 3],
    ];
    const cPal = ['#828282', '#969696', '#6C6C6C'];
    cobbles.forEach(([cx, cy, cw, ch], idx) => {
      for (let y = cy; y < cy + ch; y++) {
        for (let x = cx; x < cx + cw; x++) {
          const r = hash2D(x, y, 40 + idx);
          px(AtlasTile.COBBLESTONE, x, y, cPal[Math.floor(r * cPal.length)]);
        }
      }
    });
  }

  // Tile 58: MOSSY_COBBLESTONE
  {
    fillTile(AtlasTile.MOSSY_COBBLE, '#3B5E28');
    const cobbles = [
      [1, 1, 6, 4], [8, 1, 7, 5],
      [1, 6, 4, 4], [6, 7, 5, 4], [12, 7, 3, 4],
      [1, 11, 7, 4], [9, 12, 6, 3],
    ];
    cobbles.forEach(([cx, cy, cw, ch], idx) => {
      for (let y = cy; y < cy + ch; y++) {
        for (let x = cx; x < cx + cw; x++) {
          const r = hash2D(x, y, 580 + idx);
          px(AtlasTile.MOSSY_COBBLE, x, y, r < 0.28 ? '#4E862B' : '#7E7E7E');
        }
      }
    });
  }

  // Tile 5: OAK_PLANKS
  {
    const wPal = ['#B8945F', '#A88552', '#C49F68'];
    for (let y = 0; y < 16; y++) {
      const board = Math.floor(y / 4);
      const isSeam = y % 4 === 3;
      const jointX = (board * 5 + 3) % 16;
      for (let x = 0; x < 16; x++) {
        if (isSeam || x === jointX) {
          px(AtlasTile.OAK_PLANKS, x, y, '#7A5E38');
        } else {
          const r = hash2D(x, y, 50);
          px(AtlasTile.OAK_PLANKS, x, y, wPal[Math.floor(r * wPal.length)]);
        }
      }
    }
  }

  // Tile 6: OAK_LOG_SIDE
  {
    const bPal = ['#594326', '#49361E', '#684F2E'];
    for (let x = 0; x < 16; x++) {
      const colColor = bPal[x % 3];
      for (let y = 0; y < 16; y++) {
        const r = hash2D(x, Math.floor(y / 2), 60);
        px(AtlasTile.OAK_LOG_SIDE, x, y, r > 0.72 ? '#49361E' : colColor);
      }
    }
  }

  // Tile 7: OAK_LOG_TOP
  {
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 16; x++) {
        const dist = Math.max(Math.abs(x - 7.5), Math.abs(y - 7.5));
        if (dist >= 6.2) px(AtlasTile.OAK_LOG_TOP, x, y, '#594326');
        else if (dist >= 4.5) px(AtlasTile.OAK_LOG_TOP, x, y, '#BA9660');
        else if (dist >= 2.8) px(AtlasTile.OAK_LOG_TOP, x, y, '#9C7B4B');
        else px(AtlasTile.OAK_LOG_TOP, x, y, '#C8A46E');
      }
    }
  }

  // Tile 8: OAK_LEAVES (~22% transparent alpha=0 cutouts)
  {
    const lPal = ['#3B6E22', '#2C5418', '#4A842C'];
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 16; x++) {
        const r = hash2D(x, y, 80);
        if (r < 0.22) {
          clearPx(AtlasTile.OAK_LEAVES, x, y);
        } else {
          px(AtlasTile.OAK_LEAVES, x, y, lPal[Math.floor(r * lPal.length)]);
        }
      }
    }
  }

  // Tile 9: SAND
  {
    const sPal = ['#DBD3A0', '#D0C690', '#E6DFB5'];
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 16; x++) {
        const r = hash2D(x + (y % 2), y, 90);
        px(AtlasTile.SAND, x, y, sPal[Math.floor(r * sPal.length)]);
      }
    }
  }

  // Tile 10: SANDSTONE_SIDE
  {
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 16; x++) {
        const r = hash2D(x, y, 100);
        if (y < 3) px(AtlasTile.SANDSTONE_SIDE, x, y, '#E0D8A8');
        else if (y >= 4 && y <= 8) {
          px(AtlasTile.SANDSTONE_SIDE, x, y, (x + y) % 4 === 0 ? '#B5A872' : '#D4CA96');
        } else {
          px(AtlasTile.SANDSTONE_SIDE, x, y, r > 0.5 ? '#C7BC86' : '#D4CA96');
        }
      }
    }
  }

  // Tile 44: SANDSTONE_TOP
  fillTile(AtlasTile.SANDSTONE_TOP, '#E0D8A8');

  // Tile 11: GRAVEL
  {
    const grPal = ['#85817E', '#6B6765', '#A39E9B', '#575351'];
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 16; x++) {
        const r = hash2D(x, y, 110);
        px(AtlasTile.GRAVEL, x, y, grPal[Math.floor(r * grPal.length)]);
      }
    }
  }

  // Tile 12: BEDROCK
  {
    const brPal = ['#1E1E1E', '#383838', '#0D0D0D', '#4F4F4F'];
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 16; x++) {
        const r = hash2D(x, y, 120);
        px(AtlasTile.BEDROCK, x, y, brPal[Math.floor(r * brPal.length)]);
      }
    }
  }

  // Tile 13: WATER_STILL
  {
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 16; x++) {
        const wave = (x + y * 2) % 7 === 0;
        px(
          AtlasTile.WATER_STILL,
          x,
          y,
          wave ? 'rgba(96, 168, 255, 0.80)' : 'rgba(38, 118, 226, 0.74)'
        );
      }
    }
  }

  // Tile 14: LAVA_STILL
  {
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 16; x++) {
        const r = hash2D(x, y, 140);
        if (r > 0.82) px(AtlasTile.LAVA_STILL, x, y, '#FFF066');
        else if (r > 0.58) px(AtlasTile.LAVA_STILL, x, y, '#FFAE00');
        else px(AtlasTile.LAVA_STILL, x, y, '#E84A00');
      }
    }
  }

  // Tile 15: GLASS (1px #D8F0F8 outer frame, transparent interior + 3 diagonal 2px white glint streaks)
  {
    for (let i = 0; i < 16; i++) {
      px(AtlasTile.GLASS, i, 0, '#D8F0F8');
      px(AtlasTile.GLASS, i, 15, '#D8F0F8');
      px(AtlasTile.GLASS, 0, i, '#D8F0F8');
      px(AtlasTile.GLASS, 15, i, '#D8F0F8');
    }
    const glints = [
      [3, 4], [4, 3],
      [6, 7], [7, 6],
      [11, 12], [12, 11],
    ];
    glints.forEach(([gx, gy]) => px(AtlasTile.GLASS, gx, gy, 'rgba(255,255,255,0.9)'));
  }

  // Tiles 16..21: ORES on Stone Base
  const paintOreClusters = (
    tileIdx: number,
    seed: number,
    colors: string[],
    clusters: [number, number][]
  ) => {
    paintStoneBase(tileIdx, seed);
    clusters.forEach(([cx, cy], i) => {
      px(tileIdx, cx, cy, colors[0]);
      px(tileIdx, Math.min(14, cx + 1), cy, colors[1 % colors.length]);
      px(tileIdx, cx, Math.min(14, cy + 1), colors[2 % colors.length]);
      if (i % 2 === 0 && cx > 1) px(tileIdx, cx - 1, cy + 1, colors[0]);
    });
  };

  paintOreClusters(AtlasTile.COAL_ORE, 16, ['#1B1B1B', '#2B2B2B', '#111111'], [
    [3, 3], [10, 4], [5, 11], [11, 11],
  ]);
  paintOreClusters(AtlasTile.IRON_ORE, 17, ['#D8AF93', '#B88B6E', '#ECC8AE'], [
    [3, 4], [11, 3], [4, 10], [10, 12],
  ]);
  paintOreClusters(AtlasTile.GOLD_ORE, 18, ['#FCEE4B', '#D9B61E', '#FFF899'], [
    [4, 3], [10, 5], [3, 11], [11, 10],
  ]);
  paintOreClusters(AtlasTile.DIAMOND_ORE, 19, ['#4AEDD9', '#2BC4B2', '#9EFFF3'], [
    [3, 3], [11, 4], [5, 11], [10, 11],
  ]);
  paintOreClusters(AtlasTile.EMERALD_ORE, 20, ['#17DD62', '#0EA847', '#7DFFAC'], [
    [4, 4], [11, 5], [7, 11],
  ]);
  paintOreClusters(AtlasTile.REDSTONE_ORE, 21, ['#D91414', '#FF3B3B', '#8F0909'], [
    [3, 3], [9, 3], [12, 8], [4, 11], [9, 12],
  ]);

  // Tile 22: CRAFTING_TABLE_TOP
  {
    fillTile(AtlasTile.CRAFTING_TABLE_TOP, '#5C3D20');
    for (let y = 2; y < 14; y++) {
      for (let x = 2; x < 14; x++) {
        const isGrid = x === 5 || x === 6 || x === 9 || x === 10 || y === 5 || y === 6 || y === 9 || y === 10;
        px(AtlasTile.CRAFTING_TABLE_TOP, x, y, isGrid ? '#4A3018' : '#B88B54');
      }
    }
  }

  // Tile 23: CRAFTING_TABLE_SIDE
  {
    fillTile(AtlasTile.CRAFTING_TABLE_SIDE, '#B8945F');
    for (let x = 0; x < 16; x++) {
      px(AtlasTile.CRAFTING_TABLE_SIDE, x, 0, '#5C3D20');
      px(AtlasTile.CRAFTING_TABLE_SIDE, x, 1, '#5C3D20');
      px(AtlasTile.CRAFTING_TABLE_SIDE, x, 15, '#5C3D20');
    }
    // Iron saw & wooden mallet silhouette
    for (let y = 4; y < 11; y++) {
      px(AtlasTile.CRAFTING_TABLE_SIDE, 4, y, '#A8B2BD');
      px(AtlasTile.CRAFTING_TABLE_SIDE, 5, y, '#CBD5E1');
      px(AtlasTile.CRAFTING_TABLE_SIDE, 10, y, '#8A6238');
    }
    px(AtlasTile.CRAFTING_TABLE_SIDE, 9, 4, '#5C3D20');
    px(AtlasTile.CRAFTING_TABLE_SIDE, 11, 4, '#5C3D20');
  }

  // Tile 24 & 25: FURNACE_FRONT_OFF & FURNACE_FRONT_ON
  const paintFurnace = (tileIdx: number, lit: boolean) => {
    paintStoneBase(tileIdx, 240);
    // Border
    for (let i = 0; i < 16; i++) {
      px(tileIdx, i, 0, '#4E4E4E');
      px(tileIdx, i, 15, '#4E4E4E');
    }
    // Top vent
    for (let y = 3; y <= 6; y++) {
      for (let x = 4; x <= 11; x++) {
        px(tileIdx, x, y, '#242424');
      }
    }
    // Lower firebox
    for (let y = 10; y <= 14; y++) {
      for (let x = 4; x <= 11; x++) {
        if (!lit) {
          px(tileIdx, x, y, '#242424');
        } else {
          px(tileIdx, x, y, (x + y) % 2 === 0 ? '#FF6A00' : '#FFD500');
        }
      }
    }
  };
  paintFurnace(AtlasTile.FURNACE_FRONT_OFF, false);
  paintFurnace(AtlasTile.FURNACE_FRONT_ON, true);

  // Tile 26: FURNACE_SIDE_TOP
  paintStoneBase(AtlasTile.FURNACE_SIDE_TOP, 260);

  // Tile 27 & 28: CHEST_FRONT & CHEST_SIDE_TOP
  {
    fillTile(AtlasTile.CHEST_FRONT, '#A87932');
    fillTile(AtlasTile.CHEST_SIDE_TOP, '#A87932');
    for (let i = 0; i < 16; i++) {
      px(AtlasTile.CHEST_FRONT, i, 0, '#2C2C2C');
      px(AtlasTile.CHEST_FRONT, i, 15, '#2C2C2C');
      px(AtlasTile.CHEST_FRONT, 0, i, '#2C2C2C');
      px(AtlasTile.CHEST_FRONT, 15, i, '#2C2C2C');
      px(AtlasTile.CHEST_FRONT, i, 6, '#2C2C2C');

      px(AtlasTile.CHEST_SIDE_TOP, i, 0, '#2C2C2C');
      px(AtlasTile.CHEST_SIDE_TOP, i, 15, '#2C2C2C');
      px(AtlasTile.CHEST_SIDE_TOP, i, 6, '#2C2C2C');
    }
    // Latch
    px(AtlasTile.CHEST_FRONT, 7, 5, '#E6D690');
    px(AtlasTile.CHEST_FRONT, 8, 5, '#E6D690');
    px(AtlasTile.CHEST_FRONT, 7, 6, '#E6D690');
    px(AtlasTile.CHEST_FRONT, 8, 6, '#E6D690');
    px(AtlasTile.CHEST_FRONT, 7, 7, '#E6D690');
    px(AtlasTile.CHEST_FRONT, 8, 7, '#E6D690');
  }

  // Tile 29: BRICKS
  {
    fillTile(AtlasTile.BRICKS, '#C9C2BA');
    const bCols = ['#9E4736', '#8C3B2B', '#B25442'];
    for (let row = 0; row < 4; row++) {
      const y0 = row * 4;
      const offset = (row % 2) * 4;
      for (let y = y0; y < y0 + 3; y++) {
        for (let x = 0; x < 16; x++) {
          if ((x + offset) % 8 !== 7) {
            const c = bCols[(row + Math.floor((x + offset) / 8)) % bCols.length];
            px(AtlasTile.BRICKS, x, y, c);
          }
        }
      }
    }
  }

  // Tile 30: SNOW_TOP
  {
    const snPal = ['#F4F9FC', '#E6EFF5', '#FFFFFF'];
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 16; x++) {
        const r = hash2D(x, y, 300);
        px(AtlasTile.SNOW_TOP, x, y, snPal[Math.floor(r * snPal.length)]);
      }
    }
  }

  // Tile 31: SNOW_GRASS_SIDE
  paintDirtBase(AtlasTile.SNOW_GRASS_SIDE, 31);
  for (let x = 0; x < 16; x++) {
    const hang = 3 + Math.floor(hash2D(x, 0, 311) * 3);
    for (let y = 0; y < hang; y++) {
      px(AtlasTile.SNOW_GRASS_SIDE, x, y, y === hang - 1 ? '#DCE7F0' : '#F4F9FC');
    }
  }

  // Tile 32: ICE
  {
    fillTile(AtlasTile.ICE, 'rgba(148, 198, 248, 0.82)');
    for (let i = 2; i < 12; i++) {
      px(AtlasTile.ICE, i, i, 'rgba(255,255,255,0.85)');
      if (i + 3 < 15) px(AtlasTile.ICE, i + 3, i, 'rgba(255,255,255,0.65)');
    }
  }

  // Tile 33 & 45: CACTUS_SIDE & CACTUS_TOP
  {
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 16; x++) {
        const stripe = x % 4 === 0 ? '#0B6115' : x % 2 === 0 ? '#1EA12D' : '#11801E';
        px(AtlasTile.CACTUS_SIDE, x, y, stripe);
        px(AtlasTile.CACTUS_TOP, x, y, (x + y) % 3 === 0 ? '#1EA12D' : '#11801E');
      }
    }
    // Spine pixels
    [
      [2, 3], [13, 5], [3, 11], [12, 13],
    ].forEach(([sx, sy]) => px(AtlasTile.CACTUS_SIDE, sx, sy, '#072E0B'));
  }

  // Tile 34: BIRCH_LOG_SIDE
  {
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 16; x++) {
        const r = hash2D(x, y, 340);
        px(AtlasTile.BIRCH_LOG_SIDE, x, y, r > 0.5 ? '#EAE8E1' : '#DCD9D0');
      }
    }
    const knots = [
      [2, 3, 4], [9, 6, 5], [3, 11, 5], [10, 14, 4],
    ];
    knots.forEach(([kx, ky, kw]) => {
      for (let i = 0; i < kw; i++) {
        px(AtlasTile.BIRCH_LOG_SIDE, (kx + i) % 16, ky, '#323232');
      }
    });
  }

  // Tile 35: BIRCH_PLANKS
  {
    const bpPal = ['#D7CB8D', '#C7BA7C', '#E3D79B'];
    for (let y = 0; y < 16; y++) {
      const board = Math.floor(y / 4);
      const isSeam = y % 4 === 3;
      const jointX = (board * 5 + 3) % 16;
      for (let x = 0; x < 16; x++) {
        if (isSeam || x === jointX) {
          px(AtlasTile.BIRCH_PLANKS, x, y, '#9E9058');
        } else {
          const r = hash2D(x, y, 350);
          px(AtlasTile.BIRCH_PLANKS, x, y, bpPal[Math.floor(r * bpPal.length)]);
        }
      }
    }
  }

  // Tile 36 & 37: TNT_SIDE & TNT_TOP
  {
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 16; x++) {
        if (y >= 5 && y <= 10) {
          px(AtlasTile.TNT_SIDE, x, y, '#F2F2F2');
        } else {
          px(AtlasTile.TNT_SIDE, x, y, x % 3 === 0 ? '#B82014' : '#DB2C1D');
        }
        px(AtlasTile.TNT_TOP, x, y, (x + y) % 3 === 0 ? '#B82014' : '#DB2C1D');
      }
    }
    // "TNT" text in black pixels on white band
    const tntPixels = [
      // T
      [2, 6], [3, 6], [4, 6], [3, 7], [3, 8], [3, 9],
      // N
      [6, 6], [6, 7], [6, 8], [6, 9], [7, 7], [8, 8], [9, 6], [9, 7], [9, 8], [9, 9],
      // T
      [11, 6], [12, 6], [13, 6], [12, 7], [12, 8], [12, 9],
    ];
    tntPixels.forEach(([tx, ty]) => px(AtlasTile.TNT_SIDE, tx, ty, '#111111'));
    // Fuse dot on TNT_TOP
    px(AtlasTile.TNT_TOP, 7, 7, '#FFFFFF');
    px(AtlasTile.TNT_TOP, 8, 8, '#FFFFFF');
  }

  // Tile 38: BOOKSHELF
  {
    fillTile(AtlasTile.BOOKSHELF, '#5C3D20');
    const spines = ['#B91C1C', '#1D4ED8', '#15803D', '#D97706', '#78350F', '#6D28D9'];
    for (let shelf = 0; shelf < 2; shelf++) {
      const yStart = shelf === 0 ? 2 : 9;
      for (let x = 1; x < 15; x++) {
        const col = spines[(x + shelf * 3) % spines.length];
        for (let y = yStart; y < yStart + 5; y++) {
          px(AtlasTile.BOOKSHELF, x, y, x % 3 === 0 ? '#FDE68A' : col);
        }
      }
    }
  }

  // Tiles 39..42: WOOL_WHITE, WOOL_RED, WOOL_BLUE, WOOL_YELLOW
  const paintWool = (tileIdx: number, c1: string, c2: string) => {
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 16; x++) {
        px(tileIdx, x, y, (x + y) % 2 === 0 ? c1 : c2);
      }
    }
  };
  paintWool(AtlasTile.WOOL_WHITE, '#F3F4F6', '#E5E7EB');
  paintWool(AtlasTile.WOOL_RED, '#DC2626', '#B91C1C');
  paintWool(AtlasTile.WOOL_BLUE, '#2563EB', '#1D4ED8');
  paintWool(AtlasTile.WOOL_YELLOW, '#FACC15', '#EAB308');

  // Tile 43: TORCH_TILE (Transparent background + 2px oak shaft + 3x3 flame)
  {
    for (let y = 6; y < 16; y++) {
      px(AtlasTile.TORCH_TILE, 7, y, '#8A6238');
      px(AtlasTile.TORCH_TILE, 8, y, '#6B4926');
    }
    for (let y = 3; y <= 5; y++) {
      for (let x = 6; x <= 9; x++) {
        px(AtlasTile.TORCH_TILE, x, y, '#FF6A00');
      }
    }
    px(AtlasTile.TORCH_TILE, 7, 4, '#FFF066');
    px(AtlasTile.TORCH_TILE, 8, 4, '#FFFFFF');
    px(AtlasTile.TORCH_TILE, 7, 3, '#FFD500');
  }

  // Tile 46 & 47: BED_HEAD_TOP & BED_FOOT_TOP
  {
    fillTile(AtlasTile.BED_HEAD_TOP, '#DC2626');
    for (let y = 1; y <= 6; y++) {
      for (let x = 1; x <= 14; x++) {
        px(AtlasTile.BED_HEAD_TOP, x, y, '#F8FAFC');
      }
    }
    fillTile(AtlasTile.BED_FOOT_TOP, '#DC2626');
    for (let x = 0; x < 16; x++) {
      px(AtlasTile.BED_FOOT_TOP, x, 14, '#7A5E38');
      px(AtlasTile.BED_FOOT_TOP, x, 15, '#5C3D20');
    }
  }

  // Tiles 48..57: DESTROY_STAGE_0 .. DESTROY_STAGE_9
  for (let stage = 0; stage < 10; stage++) {
    const tileIdx = AtlasTile.DESTROY_STAGE_0 + stage;
    const rays = (stage + 1) * 3;
    for (let r = 0; r < rays; r++) {
      let cx = 8;
      let cy = 8;
      const angle = (r / rays) * Math.PI * 2 + stage * 0.4;
      const steps = 2 + Math.floor((stage + 1) * 0.75);
      for (let s = 0; s < steps; s++) {
        cx = Math.max(0, Math.min(15, Math.round(8 + Math.cos(angle + s * 0.15) * s)));
        cy = Math.max(0, Math.min(15, Math.round(8 + Math.sin(angle - s * 0.15) * s)));
        px(tileIdx, cx, cy, 'rgba(15, 23, 42, 0.78)');
      }
    }
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.NearestFilter;
  texture.generateMipmaps = false;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;

  return { canvas, texture };
}
