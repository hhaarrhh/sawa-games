import { ItemId } from './types';

const iconCache = new Map<ItemId, string>();

/**
 * Generates crisp 16x16 pixel-art icons (scaled to 32x32 data URLs) for all 76 items
 * so every hotbar, inventory, recipe book, furnace, and chest slot renders cleanly.
 */
export function getItemIconDataUrl(itemId: ItemId): string {
  const cached = iconCache.get(itemId);
  if (cached) return cached;

  const canvas = document.createElement('canvas');
  canvas.width = 16;
  canvas.height = 16;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;

  const p = (x: number, y: number, color: string) => {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, 1, 1);
  };

  const rect = (x: number, y: number, w: number, h: number, color: string) => {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  };

  // Helper: Isometric 3D Block Icon for placeable blocks (1..36)
  const drawIsoBlockIcon = (top: string, left: string, right: string, accent?: string) => {
    // Top diamond
    for (let row = 0; row < 6; row++) {
      const span = row < 3 ? (row + 1) * 2 : (6 - row) * 2;
      rect(8 - span, 2 + row, span * 2, 1, top);
    }
    // Left & right walls
    for (let col = 0; col < 6; col++) {
      const yOff = Math.floor(col / 2);
      rect(2 + col, 5 + yOff, 1, 7, left);
      rect(13 - col, 5 + yOff, 1, 7, right);
    }
    if (accent) {
      p(4, 8, accent);
      p(5, 10, accent);
      p(10, 9, accent);
      p(11, 7, accent);
    }
  };

  // Helper: Pixel Pickaxe
  const drawPickaxe = (headMain: string, headLight: string) => {
    // Stick handle
    for (let i = 0; i < 9; i++) {
      p(3 + i, 12 - i, '#7A542E');
      if (i < 8) p(4 + i, 12 - i, '#9C6D3E');
    }
    // Curved pickaxe head
    rect(4, 2, 7, 2, headMain);
    rect(5, 2, 5, 1, headLight);
    rect(11, 4, 2, 6, headMain);
    rect(12, 5, 1, 4, headLight);
    p(3, 3, headMain);
    p(10, 3, headLight);
  };

  // Helper: Pixel Axe
  const drawAxe = (headMain: string, headLight: string) => {
    for (let i = 0; i < 10; i++) {
      p(3 + i, 13 - i, '#7A542E');
    }
    rect(8, 2, 5, 5, headMain);
    rect(9, 2, 4, 2, headLight);
    rect(10, 7, 2, 2, headMain);
  };

  // Helper: Pixel Shovel
  const drawShovel = (headMain: string, headLight: string) => {
    for (let i = 0; i < 9; i++) {
      p(3 + i, 13 - i, '#7A542E');
    }
    rect(10, 2, 4, 4, headMain);
    rect(11, 2, 3, 2, headLight);
  };

  // Helper: Pixel Sword
  const drawSword = (bladeMain: string, bladeLight: string) => {
    // Handle & pommel
    rect(2, 12, 2, 2, '#5C3D20');
    p(4, 11, '#7A542E');
    // Crossguard
    p(4, 9, '#475569');
    p(5, 10, '#475569');
    p(6, 11, '#475569');
    // Blade
    for (let i = 0; i < 7; i++) {
      p(6 + i, 9 - i, bladeMain);
      p(7 + i, 9 - i, bladeLight);
      p(6 + i, 8 - i, bladeLight);
    }
    rect(12, 2, 2, 2, bladeLight);
  };

  // Helper: Ingot / Gem
  const drawIngot = (c1: string, c2: string, c3: string) => {
    rect(3, 6, 10, 5, c1);
    rect(4, 5, 8, 2, c2);
    rect(5, 6, 6, 1, c3);
  };

  // Helper: Armor piece
  const drawArmor = (slot: 'helmet' | 'chest' | 'legs' | 'boots', c1: string, c2: string) => {
    if (slot === 'helmet') {
      rect(3, 4, 10, 7, c1);
      rect(4, 3, 8, 2, c2);
      rect(5, 8, 6, 3, '#1E293B');
    } else if (slot === 'chest') {
      rect(2, 3, 12, 10, c1);
      rect(6, 3, 4, 3, '#1E293B');
      rect(4, 4, 2, 7, c2);
    } else if (slot === 'legs') {
      rect(4, 3, 8, 4, c1);
      rect(4, 7, 3, 6, c1);
      rect(9, 7, 3, 6, c2);
    } else {
      rect(3, 8, 4, 5, c1);
      rect(9, 8, 4, 5, c2);
    }
  };

  switch (itemId) {
    case ItemId.GRASS_BLOCK:
      drawIsoBlockIcon('#5E9D34', '#866043', '#6E4E35');
      break;
    case ItemId.DIRT:
      drawIsoBlockIcon('#866043', '#735137', '#5C402B');
      break;
    case ItemId.STONE:
      drawIsoBlockIcon('#8D8D8D', '#7E7E7E', '#626262');
      break;
    case ItemId.COBBLESTONE:
      drawIsoBlockIcon('#969696', '#6C6C6C', '#4E4E4E');
      break;
    case ItemId.MOSSY_COBBLESTONE:
      drawIsoBlockIcon('#6C8C54', '#5C6C54', '#465440', '#4E862B');
      break;
    case ItemId.OAK_PLANKS:
      drawIsoBlockIcon('#C49F68', '#B8945F', '#9A7848');
      break;
    case ItemId.OAK_LOG:
      drawIsoBlockIcon('#BA9660', '#594326', '#49361E');
      break;
    case ItemId.OAK_LEAVES:
      drawIsoBlockIcon('#4A842C', '#3B6E22', '#2C5418');
      break;
    case ItemId.SAND:
      drawIsoBlockIcon('#E6DFB5', '#DBD3A0', '#C7BC86');
      break;
    case ItemId.SANDSTONE:
      drawIsoBlockIcon('#E0D8A8', '#D4CA96', '#B5A872');
      break;
    case ItemId.GRAVEL:
      drawIsoBlockIcon('#A39E9B', '#85817E', '#6B6765');
      break;
    case ItemId.BEDROCK:
      drawIsoBlockIcon('#4F4F4F', '#383838', '#1E1E1E');
      break;
    case ItemId.GLASS:
      drawIsoBlockIcon('#E0F2FE', '#BAE6FD', '#7DD3FC', '#FFFFFF');
      break;
    case ItemId.COAL_ORE:
      drawIsoBlockIcon('#8D8D8D', '#7E7E7E', '#626262', '#1B1B1B');
      break;
    case ItemId.IRON_ORE:
      drawIsoBlockIcon('#8D8D8D', '#7E7E7E', '#626262', '#ECC8AE');
      break;
    case ItemId.GOLD_ORE:
      drawIsoBlockIcon('#8D8D8D', '#7E7E7E', '#626262', '#FCEE4B');
      break;
    case ItemId.DIAMOND_ORE:
      drawIsoBlockIcon('#8D8D8D', '#7E7E7E', '#626262', '#4AEDD9');
      break;
    case ItemId.EMERALD_ORE:
      drawIsoBlockIcon('#8D8D8D', '#7E7E7E', '#626262', '#17DD62');
      break;
    case ItemId.REDSTONE_ORE:
      drawIsoBlockIcon('#8D8D8D', '#7E7E7E', '#626262', '#FF3B3B');
      break;
    case ItemId.CRAFTING_TABLE:
      drawIsoBlockIcon('#B88B54', '#9A7040', '#7A562E', '#4A3018');
      break;
    case ItemId.FURNACE:
      drawIsoBlockIcon('#8D8D8D', '#6E6E6E', '#525252', '#242424');
      break;
    case ItemId.CHEST:
      drawIsoBlockIcon('#C49345', '#A87932', '#8A6024', '#E6D690');
      break;
    case ItemId.BRICKS:
      drawIsoBlockIcon('#B25442', '#9E4736', '#8C3B2B', '#C9C2BA');
      break;
    case ItemId.SNOW_BLOCK:
      drawIsoBlockIcon('#FFFFFF', '#F4F9FC', '#DCE7F0');
      break;
    case ItemId.SNOW_GRASS:
      drawIsoBlockIcon('#FFFFFF', '#866043', '#6E4E35');
      break;
    case ItemId.ICE:
      drawIsoBlockIcon('#BAE6FD', '#93C5FD', '#60A5FA');
      break;
    case ItemId.CACTUS:
      drawIsoBlockIcon('#1EA12D', '#11801E', '#0B6115');
      break;
    case ItemId.BIRCH_LOG:
      drawIsoBlockIcon('#C8B98B', '#EAE8E1', '#DCD9D0', '#323232');
      break;
    case ItemId.BIRCH_PLANKS:
      drawIsoBlockIcon('#E3D79B', '#D7CB8D', '#C7BA7C');
      break;
    case ItemId.TNT:
      drawIsoBlockIcon('#DB2C1D', '#B82014', '#991B1B', '#F2F2F2');
      break;
    case ItemId.BOOKSHELF:
      drawIsoBlockIcon('#B8945F', '#8A6238', '#6B4926', '#DC2626');
      break;
    case ItemId.WOOL_WHITE:
      drawIsoBlockIcon('#FFFFFF', '#F3F4F6', '#D1D5DB');
      break;
    case ItemId.WOOL_RED:
      drawIsoBlockIcon('#EF4444', '#DC2626', '#B91C1C');
      break;
    case ItemId.WOOL_BLUE:
      drawIsoBlockIcon('#3B82F6', '#2563EB', '#1D4ED8');
      break;
    case ItemId.WOOL_YELLOW:
      drawIsoBlockIcon('#FDE047', '#FACC15', '#EAB308');
      break;
    case ItemId.TORCH:
      rect(7, 6, 2, 8, '#8A6238');
      rect(6, 3, 4, 3, '#FF6A00');
      rect(7, 3, 2, 2, '#FFF066');
      break;

    // Raw Materials & Ingots
    case ItemId.STICK:
      for (let i = 0; i < 10; i++) {
        p(3 + i, 12 - i, '#7A542E');
        p(4 + i, 12 - i, '#A67846');
      }
      break;
    case ItemId.COAL:
      rect(5, 4, 6, 8, '#262626');
      rect(4, 5, 8, 6, '#171717');
      rect(6, 5, 3, 3, '#404040');
      break;
    case ItemId.RAW_IRON:
      rect(4, 4, 8, 8, '#B88B6E');
      rect(5, 5, 6, 5, '#ECC8AE');
      break;
    case ItemId.IRON_INGOT:
      drawIngot('#94A3B8', '#CBD5E1', '#F8FAFC');
      break;
    case ItemId.RAW_GOLD:
      rect(4, 4, 8, 8, '#D9B61E');
      rect(5, 5, 6, 5, '#FFF899');
      break;
    case ItemId.GOLD_INGOT:
      drawIngot('#D97706', '#FACC15', '#FEF08A');
      break;
    case ItemId.DIAMOND:
      rect(5, 3, 6, 10, '#22D3EE');
      rect(4, 5, 8, 6, '#06B6D4');
      rect(6, 4, 3, 4, '#A5F3FC');
      break;
    case ItemId.EMERALD:
      rect(5, 3, 6, 10, '#10B981');
      rect(6, 4, 4, 8, '#34D399');
      rect(6, 4, 2, 3, '#A7F3D0');
      break;
    case ItemId.REDSTONE_DUST:
      rect(5, 6, 6, 6, '#DC2626');
      rect(6, 5, 4, 5, '#EF4444');
      p(7, 6, '#FCA5A5');
      break;
    case ItemId.GUNPOWDER:
      rect(5, 6, 6, 6, '#52525B');
      rect(6, 5, 4, 5, '#71717A');
      p(7, 7, '#A1A1AA');
      break;

    // Tools & Weapons
    case ItemId.WOODEN_PICKAXE:
      drawPickaxe('#9C6D3E', '#C49F68');
      break;
    case ItemId.STONE_PICKAXE:
      drawPickaxe('#7E7E7E', '#A3A3A3');
      break;
    case ItemId.IRON_PICKAXE:
      drawPickaxe('#94A3B8', '#E2E8F0');
      break;
    case ItemId.DIAMOND_PICKAXE:
      drawPickaxe('#06B6D4', '#67E8F9');
      break;

    case ItemId.WOODEN_AXE:
      drawAxe('#9C6D3E', '#C49F68');
      break;
    case ItemId.STONE_AXE:
      drawAxe('#7E7E7E', '#A3A3A3');
      break;
    case ItemId.IRON_AXE:
      drawAxe('#94A3B8', '#E2E8F0');
      break;
    case ItemId.DIAMOND_AXE:
      drawAxe('#06B6D4', '#67E8F9');
      break;

    case ItemId.WOODEN_SHOVEL:
      drawShovel('#9C6D3E', '#C49F68');
      break;
    case ItemId.STONE_SHOVEL:
      drawShovel('#7E7E7E', '#A3A3A3');
      break;
    case ItemId.IRON_SHOVEL:
      drawShovel('#94A3B8', '#E2E8F0');
      break;
    case ItemId.DIAMOND_SHOVEL:
      drawShovel('#06B6D4', '#67E8F9');
      break;

    case ItemId.WOODEN_SWORD:
      drawSword('#9C6D3E', '#C49F68');
      break;
    case ItemId.STONE_SWORD:
      drawSword('#7E7E7E', '#A3A3A3');
      break;
    case ItemId.IRON_SWORD:
      drawSword('#94A3B8', '#E2E8F0');
      break;
    case ItemId.DIAMOND_SWORD:
      drawSword('#06B6D4', '#67E8F9');
      break;

    // Food & Utility
    case ItemId.APPLE:
      rect(7, 2, 2, 2, '#5C3D20');
      rect(4, 4, 8, 8, '#DC2626');
      rect(5, 5, 2, 3, '#FCA5A5');
      break;
    case ItemId.RAW_BEEF:
      rect(3, 5, 10, 6, '#DC2626');
      rect(4, 6, 6, 3, '#FCA5A5');
      break;
    case ItemId.COOKED_STEAK:
      rect(3, 5, 10, 6, '#78350F');
      rect(4, 6, 7, 3, '#A16207');
      break;
    case ItemId.BREAD:
      rect(3, 6, 10, 5, '#B45309');
      rect(4, 5, 8, 4, '#F59E0B');
      rect(5, 6, 6, 1, '#FDE68A');
      break;
    case ItemId.BED_ITEM:
      rect(2, 7, 12, 4, '#DC2626');
      rect(2, 6, 4, 3, '#FFFFFF');
      rect(2, 11, 2, 3, '#7A542E');
      rect(12, 11, 2, 3, '#7A542E');
      break;
    case ItemId.BUCKET_WATER:
      rect(4, 5, 8, 8, '#94A3B8');
      rect(5, 4, 6, 2, '#38BDF8');
      rect(6, 5, 4, 2, '#0284C7');
      break;

    // Armor Sets
    case ItemId.IRON_HELMET:
      drawArmor('helmet', '#94A3B8', '#E2E8F0');
      break;
    case ItemId.IRON_CHESTPLATE:
      drawArmor('chest', '#94A3B8', '#E2E8F0');
      break;
    case ItemId.IRON_LEGGINGS:
      drawArmor('legs', '#94A3B8', '#E2E8F0');
      break;
    case ItemId.IRON_BOOTS:
      drawArmor('boots', '#94A3B8', '#E2E8F0');
      break;
    case ItemId.DIAMOND_HELMET:
      drawArmor('helmet', '#06B6D4', '#67E8F9');
      break;
    case ItemId.DIAMOND_CHESTPLATE:
      drawArmor('chest', '#06B6D4', '#67E8F9');
      break;
    case ItemId.DIAMOND_LEGGINGS:
      drawArmor('legs', '#06B6D4', '#67E8F9');
      break;
    case ItemId.DIAMOND_BOOTS:
      drawArmor('boots', '#06B6D4', '#67E8F9');
      break;
  }

  const url = canvas.toDataURL('image/png');
  iconCache.set(itemId, url);
  return url;
}
