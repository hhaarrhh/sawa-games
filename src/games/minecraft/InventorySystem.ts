import { ITEM_REGISTRY } from './BlockRegistry';
import {
  ArmorSlotType,
  ChestState,
  CraftingRecipe,
  FurnaceState,
  ItemId,
  ItemStack,
} from './types';

export interface PlayerInventoryState {
  hotbar: (ItemStack | null)[];   // 9 slots
  backpack: (ItemStack | null)[]; // 27 slots
  armor: Record<ArmorSlotType, ItemStack | null>;
  selectedSlot: number;           // 0..8
}

export function createInitialInventory(isCreative: boolean): PlayerInventoryState {
  const hotbar: (ItemStack | null)[] = new Array(9).fill(null);
  const backpack: (ItemStack | null)[] = new Array(27).fill(null);

  if (isCreative) {
    hotbar[0] = { itemId: ItemId.GRASS_BLOCK, count: 64 };
    hotbar[1] = { itemId: ItemId.OAK_PLANKS, count: 64 };
    hotbar[2] = { itemId: ItemId.COBBLESTONE, count: 64 };
    hotbar[3] = { itemId: ItemId.GLASS, count: 64 };
    hotbar[4] = { itemId: ItemId.BRICKS, count: 64 };
    hotbar[5] = { itemId: ItemId.TORCH, count: 64 };
    hotbar[6] = { itemId: ItemId.TNT, count: 64 };
    hotbar[7] = { itemId: ItemId.DIAMOND_SWORD, count: 1, durability: 1562 };
    hotbar[8] = { itemId: ItemId.DIAMOND_PICKAXE, count: 1, durability: 1562 };

    const creativeItems: ItemId[] = [
      ItemId.DIRT, ItemId.STONE, ItemId.OAK_LOG, ItemId.OAK_LEAVES, ItemId.SAND,
      ItemId.SANDSTONE, ItemId.GRAVEL, ItemId.CRAFTING_TABLE, ItemId.FURNACE,
      ItemId.CHEST, ItemId.SNOW_BLOCK, ItemId.ICE, ItemId.CACTUS, ItemId.BIRCH_LOG,
      ItemId.BIRCH_PLANKS, ItemId.BOOKSHELF, ItemId.WOOL_WHITE, ItemId.WOOL_RED,
      ItemId.WOOL_BLUE, ItemId.WOOL_YELLOW, ItemId.BED_ITEM, ItemId.BUCKET_WATER,
      ItemId.DIAMOND_AXE, ItemId.DIAMOND_SHOVEL, ItemId.COOKED_STEAK, ItemId.APPLE,
      ItemId.DIAMOND_CHESTPLATE,
    ];
    creativeItems.forEach((id, idx) => {
      if (idx < 27) {
        const def = ITEM_REGISTRY[id];
        backpack[idx] = {
          itemId: id,
          count: def.maxStack,
          durability: def.maxDurability,
        };
      }
    });
  } else {
    // Survival starter kit: Wooden Axe, Torch x4, Apple x3
    hotbar[0] = { itemId: ItemId.WOODEN_AXE, count: 1, durability: 60 };
    hotbar[1] = { itemId: ItemId.TORCH, count: 4 };
    hotbar[2] = { itemId: ItemId.APPLE, count: 3 };
  }

  return {
    hotbar,
    backpack,
    armor: {
      helmet: null,
      chestplate: null,
      leggings: null,
      boots: null,
    },
    selectedSlot: 0,
  };
}

/**
 * PART 8.1: Smart Auto-Stacking (addItemToInventory)
 * 1. Fills partial stacks in hotbar (0..8), then backpack (0..26) up to maxStack.
 * 2. Fills first empty slot in hotbar, then backpack.
 * 3. Returns remaining overflow count.
 */
export function addItemToInventory(
  inv: PlayerInventoryState,
  itemId: ItemId,
  count: number,
  durability?: number
): number {
  const def = ITEM_REGISTRY[itemId];
  if (!def || count <= 0) return 0;

  let remaining = count;
  const maxStack = def.maxStack;

  if (maxStack > 1) {
    for (let i = 0; i < 9 && remaining > 0; i++) {
      const slot = inv.hotbar[i];
      if (slot && slot.itemId === itemId && slot.count < maxStack) {
        const add = Math.min(remaining, maxStack - slot.count);
        slot.count += add;
        remaining -= add;
      }
    }
    for (let i = 0; i < 27 && remaining > 0; i++) {
      const slot = inv.backpack[i];
      if (slot && slot.itemId === itemId && slot.count < maxStack) {
        const add = Math.min(remaining, maxStack - slot.count);
        slot.count += add;
        remaining -= add;
      }
    }
  }

  for (let i = 0; i < 9 && remaining > 0; i++) {
    if (!inv.hotbar[i]) {
      const add = Math.min(remaining, maxStack);
      inv.hotbar[i] = {
        itemId,
        count: add,
        durability: durability ?? def.maxDurability,
      };
      remaining -= add;
    }
  }

  for (let i = 0; i < 27 && remaining > 0; i++) {
    if (!inv.backpack[i]) {
      const add = Math.min(remaining, maxStack);
      inv.backpack[i] = {
        itemId,
        count: add,
        durability: durability ?? def.maxDurability,
      };
      remaining -= add;
    }
  }

  return remaining;
}

export function countItemInInventory(inv: PlayerInventoryState, itemId: ItemId): number {
  let total = 0;
  for (const s of inv.hotbar) if (s && s.itemId === itemId) total += s.count;
  for (const s of inv.backpack) if (s && s.itemId === itemId) total += s.count;
  return total;
}

export function consumeItemFromInventory(
  inv: PlayerInventoryState,
  itemId: ItemId,
  count: number
): boolean {
  if (countItemInInventory(inv, itemId) < count) return false;
  let need = count;

  for (let i = 26; i >= 0 && need > 0; i--) {
    const s = inv.backpack[i];
    if (s && s.itemId === itemId) {
      const take = Math.min(need, s.count);
      s.count -= take;
      need -= take;
      if (s.count <= 0) inv.backpack[i] = null;
    }
  }

  for (let i = 8; i >= 0 && need > 0; i--) {
    const s = inv.hotbar[i];
    if (s && s.itemId === itemId) {
      const take = Math.min(need, s.count);
      s.count -= take;
      need -= take;
      if (s.count <= 0) inv.hotbar[i] = null;
    }
  }

  return true;
}

export function calculateTotalArmorPoints(inv: PlayerInventoryState): number {
  let pts = 0;
  (['helmet', 'chestplate', 'leggings', 'boots'] as ArmorSlotType[]).forEach((slot) => {
    const st = inv.armor[slot];
    if (st) pts += ITEM_REGISTRY[st.itemId]?.armorPoints ?? 0;
  });
  return Math.min(20, pts);
}

/**
 * PART 8.1: Complete 46-Recipe Crafting & One-Tap Recipe Book Registry
 */
export const CRAFTING_RECIPES: CraftingRecipe[] = [
  // Basics (2x2 & 3x3)
  {
    id: 'oak_planks',
    nameAr: 'ألواح خشب البلوط (×4)',
    category: 'basics',
    requiresTable: false,
    gridSize: 2,
    pattern: [ItemId.OAK_LOG, null, null, null],
    shapeless: true,
    ingredients: [{ itemId: ItemId.OAK_LOG, count: 1 }],
    output: { itemId: ItemId.OAK_PLANKS, count: 4 },
  },
  {
    id: 'birch_planks',
    nameAr: 'ألواح خشب البتولا (×4)',
    category: 'basics',
    requiresTable: false,
    gridSize: 2,
    pattern: [ItemId.BIRCH_LOG, null, null, null],
    shapeless: true,
    ingredients: [{ itemId: ItemId.BIRCH_LOG, count: 1 }],
    output: { itemId: ItemId.BIRCH_PLANKS, count: 4 },
  },
  {
    id: 'sticks',
    nameAr: 'عصي خشبية (×4)',
    category: 'basics',
    requiresTable: false,
    gridSize: 2,
    pattern: [ItemId.OAK_PLANKS, null, ItemId.OAK_PLANKS, null],
    ingredients: [{ itemId: ItemId.OAK_PLANKS, count: 2 }],
    output: { itemId: ItemId.STICK, count: 4 },
  },
  {
    id: 'sticks_birch',
    nameAr: 'عصي خشبية من البتولا (×4)',
    category: 'basics',
    requiresTable: false,
    gridSize: 2,
    pattern: [ItemId.BIRCH_PLANKS, null, ItemId.BIRCH_PLANKS, null],
    ingredients: [{ itemId: ItemId.BIRCH_PLANKS, count: 2 }],
    output: { itemId: ItemId.STICK, count: 4 },
  },
  {
    id: 'crafting_table',
    nameAr: 'طاولة الصياغة',
    category: 'basics',
    requiresTable: false,
    gridSize: 2,
    pattern: [ItemId.OAK_PLANKS, ItemId.OAK_PLANKS, ItemId.OAK_PLANKS, ItemId.OAK_PLANKS],
    ingredients: [{ itemId: ItemId.OAK_PLANKS, count: 4 }],
    output: { itemId: ItemId.CRAFTING_TABLE, count: 1 },
  },
  {
    id: 'torches',
    nameAr: 'شعلات إضاءة (×4)',
    category: 'basics',
    requiresTable: false,
    gridSize: 2,
    pattern: [ItemId.COAL, null, ItemId.STICK, null],
    ingredients: [
      { itemId: ItemId.COAL, count: 1 },
      { itemId: ItemId.STICK, count: 1 },
    ],
    output: { itemId: ItemId.TORCH, count: 4 },
  },
  {
    id: 'furnace',
    nameAr: 'فرن الصهر',
    category: 'basics',
    requiresTable: true,
    gridSize: 3,
    pattern: [
      ItemId.COBBLESTONE, ItemId.COBBLESTONE, ItemId.COBBLESTONE,
      ItemId.COBBLESTONE, null, ItemId.COBBLESTONE,
      ItemId.COBBLESTONE, ItemId.COBBLESTONE, ItemId.COBBLESTONE,
    ],
    ingredients: [{ itemId: ItemId.COBBLESTONE, count: 8 }],
    output: { itemId: ItemId.FURNACE, count: 1 },
  },
  {
    id: 'chest',
    nameAr: 'صندوق تخزين',
    category: 'basics',
    requiresTable: true,
    gridSize: 3,
    pattern: [
      ItemId.OAK_PLANKS, ItemId.OAK_PLANKS, ItemId.OAK_PLANKS,
      ItemId.OAK_PLANKS, null, ItemId.OAK_PLANKS,
      ItemId.OAK_PLANKS, ItemId.OAK_PLANKS, ItemId.OAK_PLANKS,
    ],
    ingredients: [{ itemId: ItemId.OAK_PLANKS, count: 8 }],
    output: { itemId: ItemId.CHEST, count: 1 },
  },
  {
    id: 'bed',
    nameAr: 'سرير النوم',
    category: 'basics',
    requiresTable: true,
    gridSize: 3,
    pattern: [
      null, null, null,
      ItemId.WOOL_WHITE, ItemId.WOOL_WHITE, ItemId.WOOL_WHITE,
      ItemId.OAK_PLANKS, ItemId.OAK_PLANKS, ItemId.OAK_PLANKS,
    ],
    ingredients: [
      { itemId: ItemId.WOOL_WHITE, count: 3 },
      { itemId: ItemId.OAK_PLANKS, count: 3 },
    ],
    output: { itemId: ItemId.BED_ITEM, count: 1 },
  },
  {
    id: 'bucket_water',
    nameAr: 'دلو ماء',
    category: 'basics',
    requiresTable: true,
    gridSize: 3,
    pattern: [
      null, null, null,
      ItemId.IRON_INGOT, null, ItemId.IRON_INGOT,
      null, ItemId.IRON_INGOT, null,
    ],
    ingredients: [{ itemId: ItemId.IRON_INGOT, count: 3 }],
    output: { itemId: ItemId.BUCKET_WATER, count: 1 },
  },

  // Tools: Pickaxes
  {
    id: 'wooden_pickaxe',
    nameAr: 'فأس خشبي',
    category: 'tools',
    requiresTable: true,
    gridSize: 3,
    pattern: [
      ItemId.OAK_PLANKS, ItemId.OAK_PLANKS, ItemId.OAK_PLANKS,
      null, ItemId.STICK, null,
      null, ItemId.STICK, null,
    ],
    ingredients: [
      { itemId: ItemId.OAK_PLANKS, count: 3 },
      { itemId: ItemId.STICK, count: 2 },
    ],
    output: { itemId: ItemId.WOODEN_PICKAXE, count: 1 },
  },
  {
    id: 'stone_pickaxe',
    nameAr: 'فأس حجري',
    category: 'tools',
    requiresTable: true,
    gridSize: 3,
    pattern: [
      ItemId.COBBLESTONE, ItemId.COBBLESTONE, ItemId.COBBLESTONE,
      null, ItemId.STICK, null,
      null, ItemId.STICK, null,
    ],
    ingredients: [
      { itemId: ItemId.COBBLESTONE, count: 3 },
      { itemId: ItemId.STICK, count: 2 },
    ],
    output: { itemId: ItemId.STONE_PICKAXE, count: 1 },
  },
  {
    id: 'iron_pickaxe',
    nameAr: 'فأس حديدي',
    category: 'tools',
    requiresTable: true,
    gridSize: 3,
    pattern: [
      ItemId.IRON_INGOT, ItemId.IRON_INGOT, ItemId.IRON_INGOT,
      null, ItemId.STICK, null,
      null, ItemId.STICK, null,
    ],
    ingredients: [
      { itemId: ItemId.IRON_INGOT, count: 3 },
      { itemId: ItemId.STICK, count: 2 },
    ],
    output: { itemId: ItemId.IRON_PICKAXE, count: 1 },
  },
  {
    id: 'diamond_pickaxe',
    nameAr: 'فأس ألماسي',
    category: 'tools',
    requiresTable: true,
    gridSize: 3,
    pattern: [
      ItemId.DIAMOND, ItemId.DIAMOND, ItemId.DIAMOND,
      null, ItemId.STICK, null,
      null, ItemId.STICK, null,
    ],
    ingredients: [
      { itemId: ItemId.DIAMOND, count: 3 },
      { itemId: ItemId.STICK, count: 2 },
    ],
    output: { itemId: ItemId.DIAMOND_PICKAXE, count: 1 },
  },

  // Tools: Axes
  {
    id: 'wooden_axe',
    nameAr: 'فأس حطب خشبي',
    category: 'tools',
    requiresTable: true,
    gridSize: 3,
    pattern: [
      ItemId.OAK_PLANKS, ItemId.OAK_PLANKS, null,
      ItemId.OAK_PLANKS, ItemId.STICK, null,
      null, ItemId.STICK, null,
    ],
    ingredients: [
      { itemId: ItemId.OAK_PLANKS, count: 3 },
      { itemId: ItemId.STICK, count: 2 },
    ],
    output: { itemId: ItemId.WOODEN_AXE, count: 1 },
  },
  {
    id: 'stone_axe',
    nameAr: 'فأس حطب حجري',
    category: 'tools',
    requiresTable: true,
    gridSize: 3,
    pattern: [
      ItemId.COBBLESTONE, ItemId.COBBLESTONE, null,
      ItemId.COBBLESTONE, ItemId.STICK, null,
      null, ItemId.STICK, null,
    ],
    ingredients: [
      { itemId: ItemId.COBBLESTONE, count: 3 },
      { itemId: ItemId.STICK, count: 2 },
    ],
    output: { itemId: ItemId.STONE_AXE, count: 1 },
  },
  {
    id: 'iron_axe',
    nameAr: 'فأس حطب حديدي',
    category: 'tools',
    requiresTable: true,
    gridSize: 3,
    pattern: [
      ItemId.IRON_INGOT, ItemId.IRON_INGOT, null,
      ItemId.IRON_INGOT, ItemId.STICK, null,
      null, ItemId.STICK, null,
    ],
    ingredients: [
      { itemId: ItemId.IRON_INGOT, count: 3 },
      { itemId: ItemId.STICK, count: 2 },
    ],
    output: { itemId: ItemId.IRON_AXE, count: 1 },
  },
  {
    id: 'diamond_axe',
    nameAr: 'فأس حطب ألماسي',
    category: 'tools',
    requiresTable: true,
    gridSize: 3,
    pattern: [
      ItemId.DIAMOND, ItemId.DIAMOND, null,
      ItemId.DIAMOND, ItemId.STICK, null,
      null, ItemId.STICK, null,
    ],
    ingredients: [
      { itemId: ItemId.DIAMOND, count: 3 },
      { itemId: ItemId.STICK, count: 2 },
    ],
    output: { itemId: ItemId.DIAMOND_AXE, count: 1 },
  },

  // Tools: Shovels
  {
    id: 'wooden_shovel',
    nameAr: 'مجرفة خشبية',
    category: 'tools',
    requiresTable: true,
    gridSize: 3,
    pattern: [
      null, ItemId.OAK_PLANKS, null,
      null, ItemId.STICK, null,
      null, ItemId.STICK, null,
    ],
    ingredients: [
      { itemId: ItemId.OAK_PLANKS, count: 1 },
      { itemId: ItemId.STICK, count: 2 },
    ],
    output: { itemId: ItemId.WOODEN_SHOVEL, count: 1 },
  },
  {
    id: 'stone_shovel',
    nameAr: 'مجرفة حجرية',
    category: 'tools',
    requiresTable: true,
    gridSize: 3,
    pattern: [
      null, ItemId.COBBLESTONE, null,
      null, ItemId.STICK, null,
      null, ItemId.STICK, null,
    ],
    ingredients: [
      { itemId: ItemId.COBBLESTONE, count: 1 },
      { itemId: ItemId.STICK, count: 2 },
    ],
    output: { itemId: ItemId.STONE_SHOVEL, count: 1 },
  },
  {
    id: 'iron_shovel',
    nameAr: 'مجرفة حديدية',
    category: 'tools',
    requiresTable: true,
    gridSize: 3,
    pattern: [
      null, ItemId.IRON_INGOT, null,
      null, ItemId.STICK, null,
      null, ItemId.STICK, null,
    ],
    ingredients: [
      { itemId: ItemId.IRON_INGOT, count: 1 },
      { itemId: ItemId.STICK, count: 2 },
    ],
    output: { itemId: ItemId.IRON_SHOVEL, count: 1 },
  },
  {
    id: 'diamond_shovel',
    nameAr: 'مجرفة ألماسية',
    category: 'tools',
    requiresTable: true,
    gridSize: 3,
    pattern: [
      null, ItemId.DIAMOND, null,
      null, ItemId.STICK, null,
      null, ItemId.STICK, null,
    ],
    ingredients: [
      { itemId: ItemId.DIAMOND, count: 1 },
      { itemId: ItemId.STICK, count: 2 },
    ],
    output: { itemId: ItemId.DIAMOND_SHOVEL, count: 1 },
  },

  // Weapons: Swords
  {
    id: 'wooden_sword',
    nameAr: 'سيف خشبي',
    category: 'weapons',
    requiresTable: true,
    gridSize: 3,
    pattern: [
      null, ItemId.OAK_PLANKS, null,
      null, ItemId.OAK_PLANKS, null,
      null, ItemId.STICK, null,
    ],
    ingredients: [
      { itemId: ItemId.OAK_PLANKS, count: 2 },
      { itemId: ItemId.STICK, count: 1 },
    ],
    output: { itemId: ItemId.WOODEN_SWORD, count: 1 },
  },
  {
    id: 'stone_sword',
    nameAr: 'سيف حجري',
    category: 'weapons',
    requiresTable: true,
    gridSize: 3,
    pattern: [
      null, ItemId.COBBLESTONE, null,
      null, ItemId.COBBLESTONE, null,
      null, ItemId.STICK, null,
    ],
    ingredients: [
      { itemId: ItemId.COBBLESTONE, count: 2 },
      { itemId: ItemId.STICK, count: 1 },
    ],
    output: { itemId: ItemId.STONE_SWORD, count: 1 },
  },
  {
    id: 'iron_sword',
    nameAr: 'سيف حديدي',
    category: 'weapons',
    requiresTable: true,
    gridSize: 3,
    pattern: [
      null, ItemId.IRON_INGOT, null,
      null, ItemId.IRON_INGOT, null,
      null, ItemId.STICK, null,
    ],
    ingredients: [
      { itemId: ItemId.IRON_INGOT, count: 2 },
      { itemId: ItemId.STICK, count: 1 },
    ],
    output: { itemId: ItemId.IRON_SWORD, count: 1 },
  },
  {
    id: 'diamond_sword',
    nameAr: 'سيف ألماسي',
    category: 'weapons',
    requiresTable: true,
    gridSize: 3,
    pattern: [
      null, ItemId.DIAMOND, null,
      null, ItemId.DIAMOND, null,
      null, ItemId.STICK, null,
    ],
    ingredients: [
      { itemId: ItemId.DIAMOND, count: 2 },
      { itemId: ItemId.STICK, count: 1 },
    ],
    output: { itemId: ItemId.DIAMOND_SWORD, count: 1 },
  },

  // Armor Sets (Iron & Diamond)
  {
    id: 'iron_helmet',
    nameAr: 'خوذة حديدية',
    category: 'armor',
    requiresTable: true,
    gridSize: 3,
    pattern: [
      ItemId.IRON_INGOT, ItemId.IRON_INGOT, ItemId.IRON_INGOT,
      ItemId.IRON_INGOT, null, ItemId.IRON_INGOT,
      null, null, null,
    ],
    ingredients: [{ itemId: ItemId.IRON_INGOT, count: 5 }],
    output: { itemId: ItemId.IRON_HELMET, count: 1 },
  },
  {
    id: 'iron_chestplate',
    nameAr: 'درع صدر حديدي',
    category: 'armor',
    requiresTable: true,
    gridSize: 3,
    pattern: [
      ItemId.IRON_INGOT, null, ItemId.IRON_INGOT,
      ItemId.IRON_INGOT, ItemId.IRON_INGOT, ItemId.IRON_INGOT,
      ItemId.IRON_INGOT, ItemId.IRON_INGOT, ItemId.IRON_INGOT,
    ],
    ingredients: [{ itemId: ItemId.IRON_INGOT, count: 8 }],
    output: { itemId: ItemId.IRON_CHESTPLATE, count: 1 },
  },
  {
    id: 'iron_leggings',
    nameAr: 'بنطال درع حديدي',
    category: 'armor',
    requiresTable: true,
    gridSize: 3,
    pattern: [
      ItemId.IRON_INGOT, ItemId.IRON_INGOT, ItemId.IRON_INGOT,
      ItemId.IRON_INGOT, null, ItemId.IRON_INGOT,
      ItemId.IRON_INGOT, null, ItemId.IRON_INGOT,
    ],
    ingredients: [{ itemId: ItemId.IRON_INGOT, count: 7 }],
    output: { itemId: ItemId.IRON_LEGGINGS, count: 1 },
  },
  {
    id: 'iron_boots',
    nameAr: 'حذاء حديدي',
    category: 'armor',
    requiresTable: true,
    gridSize: 3,
    pattern: [
      null, null, null,
      ItemId.IRON_INGOT, null, ItemId.IRON_INGOT,
      ItemId.IRON_INGOT, null, ItemId.IRON_INGOT,
    ],
    ingredients: [{ itemId: ItemId.IRON_INGOT, count: 4 }],
    output: { itemId: ItemId.IRON_BOOTS, count: 1 },
  },
  {
    id: 'diamond_helmet',
    nameAr: 'خوذة ألماسية',
    category: 'armor',
    requiresTable: true,
    gridSize: 3,
    pattern: [
      ItemId.DIAMOND, ItemId.DIAMOND, ItemId.DIAMOND,
      ItemId.DIAMOND, null, ItemId.DIAMOND,
      null, null, null,
    ],
    ingredients: [{ itemId: ItemId.DIAMOND, count: 5 }],
    output: { itemId: ItemId.DIAMOND_HELMET, count: 1 },
  },
  {
    id: 'diamond_chestplate',
    nameAr: 'درع صدر ألماسي',
    category: 'armor',
    requiresTable: true,
    gridSize: 3,
    pattern: [
      ItemId.DIAMOND, null, ItemId.DIAMOND,
      ItemId.DIAMOND, ItemId.DIAMOND, ItemId.DIAMOND,
      ItemId.DIAMOND, ItemId.DIAMOND, ItemId.DIAMOND,
    ],
    ingredients: [{ itemId: ItemId.DIAMOND, count: 8 }],
    output: { itemId: ItemId.DIAMOND_CHESTPLATE, count: 1 },
  },
  {
    id: 'diamond_leggings',
    nameAr: 'بنطال درع ألماسي',
    category: 'armor',
    requiresTable: true,
    gridSize: 3,
    pattern: [
      ItemId.DIAMOND, ItemId.DIAMOND, ItemId.DIAMOND,
      ItemId.DIAMOND, null, ItemId.DIAMOND,
      ItemId.DIAMOND, null, ItemId.DIAMOND,
    ],
    ingredients: [{ itemId: ItemId.DIAMOND, count: 7 }],
    output: { itemId: ItemId.DIAMOND_LEGGINGS, count: 1 },
  },
  {
    id: 'diamond_boots',
    nameAr: 'حذاء ألماسي',
    category: 'armor',
    requiresTable: true,
    gridSize: 3,
    pattern: [
      null, null, null,
      ItemId.DIAMOND, null, ItemId.DIAMOND,
      ItemId.DIAMOND, null, ItemId.DIAMOND,
    ],
    ingredients: [{ itemId: ItemId.DIAMOND, count: 4 }],
    output: { itemId: ItemId.DIAMOND_BOOTS, count: 1 },
  },

  // Blocks & Special Items
  {
    id: 'tnt',
    nameAr: 'متفجرات TNT',
    category: 'blocks',
    requiresTable: true,
    gridSize: 3,
    pattern: [
      ItemId.GUNPOWDER, ItemId.SAND, ItemId.GUNPOWDER,
      ItemId.SAND, ItemId.GUNPOWDER, ItemId.SAND,
      ItemId.GUNPOWDER, ItemId.SAND, ItemId.GUNPOWDER,
    ],
    ingredients: [
      { itemId: ItemId.GUNPOWDER, count: 5 },
      { itemId: ItemId.SAND, count: 4 },
    ],
    output: { itemId: ItemId.TNT, count: 1 },
  },
  {
    id: 'bricks',
    nameAr: 'طوب أحمر (×4)',
    category: 'blocks',
    requiresTable: false,
    gridSize: 2,
    pattern: [ItemId.DIRT, ItemId.STONE, ItemId.STONE, ItemId.DIRT],
    ingredients: [
      { itemId: ItemId.DIRT, count: 2 },
      { itemId: ItemId.STONE, count: 2 },
    ],
    output: { itemId: ItemId.BRICKS, count: 4 },
  },
  {
    id: 'bookshelf',
    nameAr: 'مكتبة كتب',
    category: 'blocks',
    requiresTable: true,
    gridSize: 3,
    pattern: [
      ItemId.OAK_PLANKS, ItemId.OAK_PLANKS, ItemId.OAK_PLANKS,
      ItemId.OAK_PLANKS, ItemId.OAK_PLANKS, ItemId.OAK_PLANKS,
      ItemId.OAK_PLANKS, ItemId.OAK_PLANKS, ItemId.OAK_PLANKS,
    ],
    ingredients: [{ itemId: ItemId.OAK_PLANKS, count: 9 }],
    output: { itemId: ItemId.BOOKSHELF, count: 1 },
  },
  {
    id: 'sandstone',
    nameAr: 'حجر رملي',
    category: 'blocks',
    requiresTable: false,
    gridSize: 2,
    pattern: [ItemId.SAND, ItemId.SAND, ItemId.SAND, ItemId.SAND],
    ingredients: [{ itemId: ItemId.SAND, count: 4 }],
    output: { itemId: ItemId.SANDSTONE, count: 1 },
  },
  {
    id: 'snow_block',
    nameAr: 'بلوك ثلج',
    category: 'blocks',
    requiresTable: false,
    gridSize: 2,
    pattern: [ItemId.SNOW_GRASS, ItemId.SNOW_GRASS, ItemId.SNOW_GRASS, ItemId.SNOW_GRASS],
    ingredients: [{ itemId: ItemId.SNOW_GRASS, count: 4 }],
    output: { itemId: ItemId.SNOW_BLOCK, count: 1 },
  },
  {
    id: 'wool_red',
    nameAr: 'صوف أحمر',
    category: 'blocks',
    requiresTable: false,
    gridSize: 2,
    pattern: [ItemId.WOOL_WHITE, ItemId.REDSTONE_DUST, null, null],
    shapeless: true,
    ingredients: [
      { itemId: ItemId.WOOL_WHITE, count: 1 },
      { itemId: ItemId.REDSTONE_DUST, count: 1 },
    ],
    output: { itemId: ItemId.WOOL_RED, count: 1 },
  },
  {
    id: 'wool_yellow',
    nameAr: 'صوف أصفر',
    category: 'blocks',
    requiresTable: false,
    gridSize: 2,
    pattern: [ItemId.WOOL_WHITE, ItemId.SAND, null, null],
    shapeless: true,
    ingredients: [
      { itemId: ItemId.WOOL_WHITE, count: 1 },
      { itemId: ItemId.SAND, count: 1 },
    ],
    output: { itemId: ItemId.WOOL_YELLOW, count: 1 },
  },
  {
    id: 'wool_blue',
    nameAr: 'صوف أزرق',
    category: 'blocks',
    requiresTable: false,
    gridSize: 2,
    pattern: [ItemId.WOOL_WHITE, ItemId.ICE, null, null],
    shapeless: true,
    ingredients: [
      { itemId: ItemId.WOOL_WHITE, count: 1 },
      { itemId: ItemId.ICE, count: 1 },
    ],
    output: { itemId: ItemId.WOOL_BLUE, count: 1 },
  },
];

export function canCraftRecipe(
  inv: PlayerInventoryState,
  recipe: CraftingRecipe,
  hasCraftingTable: boolean
): boolean {
  if (recipe.requiresTable && !hasCraftingTable) return false;
  return recipe.ingredients.every(
    (ing) => countItemInInventory(inv, ing.itemId) >= ing.count
  );
}

export function executeOneTapCraft(
  inv: PlayerInventoryState,
  recipe: CraftingRecipe,
  hasCraftingTable: boolean
): boolean {
  if (!canCraftRecipe(inv, recipe, hasCraftingTable)) return false;
  for (const ing of recipe.ingredients) {
    consumeItemFromInventory(inv, ing.itemId, ing.count);
  }
  addItemToInventory(inv, recipe.output.itemId, recipe.output.count);
  return true;
}

export function matchCraftingGrid(
  grid: (ItemId | null)[],
  gridSize: 2 | 3
): CraftingRecipe | null {
  const nonNull = grid.filter((x): x is ItemId => x !== null);
  if (nonNull.length === 0) return null;

  for (const recipe of CRAFTING_RECIPES) {
    if (recipe.gridSize > gridSize) continue;

    if (recipe.shapeless) {
      const reqList: ItemId[] = [];
      recipe.ingredients.forEach((ing) => {
        for (let i = 0; i < ing.count; i++) reqList.push(ing.itemId);
      });
      if (reqList.length === nonNull.length) {
        const sortedA = [...reqList].sort();
        const sortedB = [...nonNull].sort();
        if (sortedA.every((v, idx) => v === sortedB[idx])) {
          return recipe;
        }
      }
    } else if (recipe.gridSize === gridSize && recipe.pattern.length === grid.length) {
      if (recipe.pattern.every((v, idx) => v === grid[idx])) {
        return recipe;
      }
    }
  }
  return null;
}

/**
 * PART 8.1: Real-Time Background Furnace Smelting Ticker (cookDuration = 6.0s per item)
 */
export const FURNACE_COOK_DURATION = 6.0;

export function tickFurnace(
  furnace: FurnaceState,
  dt: number
): { litStateChanged: boolean; isLit: boolean } {
  const wasLit = furnace.burnTimeRemaining > 0;

  if (furnace.burnTimeRemaining > 0) {
    furnace.burnTimeRemaining = Math.max(0, furnace.burnTimeRemaining - dt * 20);
  }

  const inputDef = furnace.inputSlot ? ITEM_REGISTRY[furnace.inputSlot.itemId] : undefined;
  const resultId = inputDef?.smeltResult;
  const canOutput =
    resultId !== undefined &&
    (!furnace.outputSlot ||
      (furnace.outputSlot.itemId === resultId && furnace.outputSlot.count < 64));

  if (resultId !== undefined && canOutput) {
    // Ignite fuel if needed
    if (furnace.burnTimeRemaining <= 0 && furnace.fuelSlot && furnace.fuelSlot.count > 0) {
      const fuelDef = ITEM_REGISTRY[furnace.fuelSlot.itemId];
      if (fuelDef?.fuelTicks && fuelDef.fuelTicks > 0) {
        furnace.burnTimeRemaining = fuelDef.fuelTicks / 10; // scaled to seconds-equivalent
        furnace.burnTimeTotal = furnace.burnTimeRemaining;
        furnace.fuelSlot.count -= 1;
        if (furnace.fuelSlot.count <= 0) furnace.fuelSlot = null;
      }
    }

    if (furnace.burnTimeRemaining > 0) {
      furnace.cookProgress += dt;
      if (furnace.cookProgress >= FURNACE_COOK_DURATION) {
        furnace.cookProgress = 0;
        if (furnace.inputSlot) {
          furnace.inputSlot.count -= 1;
          if (furnace.inputSlot.count <= 0) furnace.inputSlot = null;
        }
        if (!furnace.outputSlot) {
          furnace.outputSlot = { itemId: resultId, count: 1 };
        } else {
          furnace.outputSlot.count += 1;
        }
      }
    } else {
      furnace.cookProgress = Math.max(0, furnace.cookProgress - dt * 0.5);
    }
  } else {
    furnace.cookProgress = 0;
  }

  const isLit = furnace.burnTimeRemaining > 0;
  return {
    litStateChanged: wasLit !== isLit,
    isLit,
  };
}

export function createEmptyChest(bx: number, by: number, bz: number): ChestState {
  return {
    key: `${bx},${by},${bz}`,
    bx,
    by,
    bz,
    slots: new Array(27).fill(null),
  };
}
