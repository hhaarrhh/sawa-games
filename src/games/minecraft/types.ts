export type GameModeType = 'survival' | 'creative';
export type DifficultyType = 'peaceful' | 'easy' | 'normal' | 'hard';
export type ToolCategory = 'none' | 'pickaxe' | 'axe' | 'shovel' | 'sword';
export type ToolTier = 0 | 1 | 2 | 3 | 4; // 0=Hand, 1=Wood, 2=Stone, 3=Iron, 4=Diamond
export type ArmorSlotType = 'helmet' | 'chestplate' | 'leggings' | 'boots';

export enum BlockId {
  AIR = 0,
  GRASS_BLOCK = 1,
  DIRT = 2,
  STONE = 3,
  COBBLESTONE = 4,
  OAK_PLANKS = 5,
  OAK_LOG = 6,
  OAK_LEAVES = 7,
  SAND = 8,
  SANDSTONE = 9,
  GRAVEL = 10,
  BEDROCK = 11,
  WATER = 12,
  LAVA = 13,
  GLASS = 14,
  COAL_ORE = 15,
  IRON_ORE = 16,
  GOLD_ORE = 17,
  DIAMOND_ORE = 18,
  EMERALD_ORE = 19,
  REDSTONE_ORE = 20,
  CRAFTING_TABLE = 21,
  FURNACE = 22,
  FURNACE_ON = 23,
  CHEST = 24,
  BRICKS = 25,
  SNOW_BLOCK = 26,
  SNOW_GRASS = 27,
  ICE = 28,
  CACTUS = 29,
  BIRCH_LOG = 30,
  BIRCH_PLANKS = 31,
  TNT = 32,
  BOOKSHELF = 33,
  WOOL_WHITE = 34,
  WOOL_RED = 35,
  WOOL_BLUE = 36,
  WOOL_YELLOW = 37,
  TORCH = 38,
  BED_HEAD = 39,
  BED_FOOT = 40,
  MOSSY_COBBLESTONE = 41,
}

export enum ItemId {
  // 1..36 Placeable Block Items
  GRASS_BLOCK = 1,
  DIRT = 2,
  STONE = 3,
  COBBLESTONE = 4,
  OAK_PLANKS = 5,
  OAK_LOG = 6,
  OAK_LEAVES = 7,
  SAND = 8,
  SANDSTONE = 9,
  GRAVEL = 10,
  BEDROCK = 11,
  GLASS = 12,
  COAL_ORE = 13,
  IRON_ORE = 14,
  GOLD_ORE = 15,
  DIAMOND_ORE = 16,
  EMERALD_ORE = 17,
  REDSTONE_ORE = 18,
  CRAFTING_TABLE = 19,
  FURNACE = 20,
  CHEST = 21,
  BRICKS = 22,
  SNOW_BLOCK = 23,
  SNOW_GRASS = 24,
  ICE = 25,
  CACTUS = 26,
  BIRCH_LOG = 27,
  BIRCH_PLANKS = 28,
  TNT = 29,
  BOOKSHELF = 30,
  WOOL_WHITE = 31,
  WOOL_RED = 32,
  WOOL_BLUE = 33,
  WOOL_YELLOW = 34,
  TORCH = 35,
  MOSSY_COBBLESTONE = 36,

  // 37..46 Raw Materials & Smelted Ingots
  STICK = 37,
  COAL = 38,
  RAW_IRON = 39,
  IRON_INGOT = 40,
  RAW_GOLD = 41,
  GOLD_INGOT = 42,
  DIAMOND = 43,
  EMERALD = 44,
  REDSTONE_DUST = 45,
  GUNPOWDER = 46,

  // 47..62 Tools & Weapons (16)
  WOODEN_PICKAXE = 47,
  STONE_PICKAXE = 48,
  IRON_PICKAXE = 49,
  DIAMOND_PICKAXE = 50,

  WOODEN_AXE = 51,
  STONE_AXE = 52,
  IRON_AXE = 53,
  DIAMOND_AXE = 54,

  WOODEN_SHOVEL = 55,
  STONE_SHOVEL = 56,
  IRON_SHOVEL = 57,
  DIAMOND_SHOVEL = 58,

  WOODEN_SWORD = 59,
  STONE_SWORD = 60,
  IRON_SWORD = 61,
  DIAMOND_SWORD = 62,

  // 63..68 Food & Utility
  APPLE = 63,
  RAW_BEEF = 64,
  COOKED_STEAK = 65,
  BREAD = 66,
  BED_ITEM = 67,
  BUCKET_WATER = 68,

  // 69..76 Wearable Armor Sets
  IRON_HELMET = 69,
  IRON_CHESTPLATE = 70,
  IRON_LEGGINGS = 71,
  IRON_BOOTS = 72,
  DIAMOND_HELMET = 73,
  DIAMOND_CHESTPLATE = 74,
  DIAMOND_LEGGINGS = 75,
  DIAMOND_BOOTS = 76,
}

export interface BlockTextures {
  top: number;
  bottom: number;
  north: number;
  south: number;
  east: number;
  west: number;
}

export interface BlockDef {
  id: BlockId;
  nameAr: string;
  nameEn: string;
  solid: boolean;
  opaque: boolean;
  translucent: boolean;
  cutout?: boolean;
  hardness: number; // Base break time in seconds by bare hand (0 = instant, -1 = unbreakable)
  preferredTool: ToolCategory;
  minToolTier: ToolTier;
  lightEmission: number; // 0..15
  slipperiness: number; // 0.60 default, 0.98 for Ice
  gravityAffected: boolean;
  textures: BlockTextures;
  dropItemId: ItemId | null;
  dropCount: [number, number];
}

export interface ItemDef {
  id: ItemId;
  nameAr: string;
  nameEn: string;
  maxStack: number;
  placesBlockId?: BlockId;
  toolCategory?: ToolCategory;
  toolTier?: ToolTier;
  maxDurability?: number;
  attackDamage?: number;
  foodRestore?: number;
  armorSlot?: ArmorSlotType;
  armorPoints?: number;
  smeltResult?: ItemId;
  fuelTicks?: number;
}

export interface ItemStack {
  itemId: ItemId;
  count: number;
  durability?: number;
}

export interface ChunkDirtyFlags {
  meshDirty: boolean;
  lightDirty: boolean;
  version: number;
}

export interface ChunkData {
  cx: number;
  cz: number;
  blocks: Uint8Array;    // 32768
  lightMap: Uint8Array;  // 32768 (upper 4 bits SkyLight 0..15, lower 4 bits BlockLight 0..15)
  heightMap: Uint8Array; // 256
  metaMap: Uint8Array;   // 32768
  dirtyFlags: ChunkDirtyFlags;
  generated: boolean;
}

export interface MeshGeometryBuffers {
  opaque: {
    positions: Float32Array;
    normals: Float32Array;
    uvs: Float32Array;
    colors: Float32Array;
    indices: Uint32Array;
  };
  translucent: {
    positions: Float32Array;
    normals: Float32Array;
    uvs: Float32Array;
    colors: Float32Array;
    indices: Uint32Array;
  };
  cutout: {
    positions: Float32Array;
    normals: Float32Array;
    uvs: Float32Array;
    colors: Float32Array;
    indices: Uint32Array;
  };
}

export interface RaycastHit {
  hit: boolean;
  bx: number;
  by: number;
  bz: number;
  nx: number;
  ny: number;
  nz: number;
  distance: number;
  blockId: BlockId;
}

export type MobType = 'zombie' | 'skeleton' | 'creeper' | 'sheep' | 'cow' | 'pig';
export type MobAIState = 'IDLE_WANDER' | 'CHASE_PLAYER' | 'FLEE_PANIC' | 'BURN_SUNLIGHT';

export interface MobEntity {
  id: string;
  type: MobType;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  yaw: number;
  hp: number;
  maxHp: number;
  hostile: boolean;
  state: MobAIState;
  stateTimer: number;
  walkPhase: number;
  hitFlashTimer: number;
  attackCooldown: number;
  fuseTimer: number; // For Creeper swelling & detonation
  isGrounded: boolean;
}

export interface CraftingRecipe {
  id: string;
  nameAr: string;
  category: 'basics' | 'tools' | 'weapons' | 'armor' | 'blocks';
  requiresTable: boolean; // false = fits in 2x2 inventory grid, true = requires 3x3 Crafting Table
  gridSize: 2 | 3;
  pattern: (ItemId | null)[]; // Row-major 4 or 9 elements
  shapeless?: boolean;
  ingredients: { itemId: ItemId; count: number }[];
  output: { itemId: ItemId; count: number };
}

export interface FurnaceState {
  key: string; // "bx,by,bz"
  bx: number;
  by: number;
  bz: number;
  inputSlot: ItemStack | null;
  fuelSlot: ItemStack | null;
  outputSlot: ItemStack | null;
  burnTimeRemaining: number;
  burnTimeTotal: number;
  cookProgress: number; // 0..6.0 seconds
}

export interface ChestState {
  key: string; // "bx,by,bz"
  bx: number;
  by: number;
  bz: number;
  slots: (ItemStack | null)[]; // 27 slots
}

export interface GameSettings {
  renderDistanceChunks: number; // 3..8
  touchSensitivity: number;     // 0.3..2.0
  fov: number;                  // 60..95
  autoJump: boolean;
  audioVolume: number;          // 0..1
  graphicsQuality: 'low' | 'medium' | 'high';
  weatherEnabled: boolean;
}

export interface RemotePlayerState {
  userId: string;
  name: string;
  photoUrl?: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  heldItemId: ItemId | null;
  isSwinging: boolean;
  lastSeen: number;
}
