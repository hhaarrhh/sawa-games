import React, { useCallback, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  Pause,
  Play,
  Settings,
  LogOut,
  Users,
  Copy,
  Check,
  Hammer,
  Flame,
  Package,
  Sparkles,
  Sun,
  Moon,
  Compass,
  Sword,
  ArrowUp,
  ArrowDown,
  X,
} from 'lucide-react';
import { LaunchMinecraftConfig } from '../../components/MinecraftModeModal';
import { buildDirectWebRoomUrl, TelegramPlayerProfile } from '../../platform/telegramIntegration';
import { createProceduralAtlas } from './AtlasGenerator';
import { BLOCK_REGISTRY, calculateBlockMining, ITEM_REGISTRY } from './BlockRegistry';
import { getItemIconDataUrl } from './ItemIconGenerator';
import {
  addItemToInventory,
  calculateTotalArmorPoints,
  canCraftRecipe,
  CRAFTING_RECIPES,
  createEmptyChest,
  createInitialInventory,
  executeOneTapCraft,
  FURNACE_COOK_DURATION,
  matchCraftingGrid,
  PlayerInventoryState,
  tickFurnace,
} from './InventorySystem';
import { MobManager } from './MobSystem';
import {
  FIXED_DT,
  getPlayerEyeHeight,
  MAX_FRAME_DT,
  PhysicsInput,
  PlayerPhysicsState,
  playerOverlapsBlock,
  stepPlayerPhysics,
} from './PhysicsEngine';
import {
  loadWorldSave,
  MultiplayerRoomBridge,
  RemotePlayerAvatarManager,
  saveWorldState,
  serializeModifiedBlocks,
} from './SaveAndMultiplayer';
import { SkyAndParticleSystem, TICKS_PER_DAY, TICKS_PER_SECOND } from './SkyAndParticles';
import {
  ArmorSlotType,
  BlockId,
  ChestState,
  CraftingRecipe,
  FurnaceState,
  GameSettings,
  ItemId,
  ItemStack,
  RaycastHit,
} from './types';
import { VoxelAudioEngine } from './VoxelAudioEngine';
import {
  BlockHighlightRig,
  FirstPersonViewmodelRig,
  raycastVoxel,
} from './VoxelRaycaster';
import {
  chunkKeyString,
  WorldChunkStore,
  worldToChunkCoord,
} from './WorldChunkStore';
import { buildChunkMeshes, generateChunkTerrain } from './WorldGenWorker';

interface MinecraftGameProps {
  config: LaunchMinecraftConfig;
  player: TelegramPlayerProfile;
  onExitToLibrary: () => void;
}

interface ActiveTntFuse {
  bx: number;
  by: number;
  bz: number;
  timer: number;
}

interface ChunkMeshEntry {
  opaque: THREE.Mesh | null;
  translucent: THREE.Mesh | null;
  cutout: THREE.Mesh | null;
}

const DEFAULT_SETTINGS: GameSettings = {
  renderDistanceChunks: 4,
  touchSensitivity: 1.0,
  fov: 75,
  autoJump: true,
  audioVolume: 0.75,
  graphicsQuality: 'high',
  weatherEnabled: false,
};

export const MinecraftGame: React.FC<MinecraftGameProps> = ({
  config,
  player,
  onExitToLibrary,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const isCreative = config.gameMode === 'creative';

  // UI React State (synchronized cleanly without re-creating Three.js engine)
  const [screenMode, setScreenMode] = useState<'playing' | 'title' | 'paused' | 'dead'>('playing');
  const [activeModal, setActiveModal] = useState<
    null | 'inventory' | 'crafting_table' | 'furnace' | 'chest' | 'settings' | 'multiplayer'
  >(null);

  const [hp, setHp] = useState<number>(20);
  const [hunger, setHunger] = useState<number>(20);
  const [armorPts, setArmorPts] = useState<number>(0);
  const [coords, setCoords] = useState<{ x: number; y: number; z: number }>({ x: 0, y: 70, z: 0 });
  const [dayCount, setDayCount] = useState<number>(1);
  const [isNightHud, setIsNightHud] = useState<boolean>(false);
  const [isFlyingHud, setIsFlyingHud] = useState<boolean>(false);
  const [onlinePeersCount, setOnlinePeersCount] = useState<number>(1);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [copiedInvite, setCopiedInvite] = useState<boolean>(false);

  const [settings, setSettings] = useState<GameSettings>(DEFAULT_SETTINGS);
  const settingsRef = useRef<GameSettings>(DEFAULT_SETTINGS);
  settingsRef.current = settings;

  // Inventory & Interactive Container UI State
  const invRef = useRef<PlayerInventoryState>(createInitialInventory(isCreative));
  const [invVersion, setInvVersion] = useState<number>(0);
  const [recipeCategory, setRecipeCategory] = useState<string>('all');
  const [craftGrid2x2, setCraftGrid2x2] = useState<(ItemId | null)[]>([null, null, null, null]);
  const [craftGrid3x3, setCraftGrid3x3] = useState<(ItemId | null)[]>(new Array(9).fill(null));
  const [activeFurnaceKey, setActiveFurnaceKey] = useState<string | null>(null);
  const [activeChestKey, setActiveChestKey] = useState<string | null>(null);
  const [, setContainerVersion] = useState<number>(0);

  // Mutable Engine References
  const storeRef = useRef<WorldChunkStore>(new WorldChunkStore());
  const furnacesRef = useRef<Map<string, FurnaceState>>(new Map());
  const chestsRef = useRef<Map<string, ChestState>>(new Map());
  const tntFusesRef = useRef<ActiveTntFuse[]>([]);
  const worldTicksRef = useRef<number>(1500); // Morning start
  const hpRef = useRef<number>(20);
  const hungerRef = useRef<number>(20);
  const spawnPointRef = useRef<{ x: number; y: number; z: number }>({ x: 8, y: 72, z: 8 });
  const screenModeRef = useRef<'playing' | 'title' | 'paused' | 'dead'>('playing');
  screenModeRef.current = screenMode;
  const activeModalRef = useRef(activeModal);
  activeModalRef.current = activeModal;

  const playerPhysRef = useRef<PlayerPhysicsState>({
    x: 8.5,
    y: 74,
    z: 8.5,
    vx: 0,
    vy: 0,
    vz: 0,
    yaw: 0,
    pitch: -0.15,
    isGrounded: false,
    isInWater: false,
    isInLava: false,
    isSprinting: false,
    isCrouching: false,
    isFlying: false,
    fallDistance: 0,
    walkPhase: 0,
  });

  // Multi-touch & keyboard input state
  const inputRef = useRef<{
    joyX: number;
    joyY: number;
    keyForward: number;
    keyBack: number;
    keyLeft: number;
    keyRight: number;
    jumpHeld: boolean;
    crouchHeld: boolean;
    sprintHeld: boolean;
    miningHeld: boolean;
  }>({
    joyX: 0,
    joyY: 0,
    keyForward: 0,
    keyBack: 0,
    keyLeft: 0,
    keyRight: 0,
    jumpHeld: false,
    crouchHeld: false,
    sprintHeld: false,
    miningHeld: false,
  });

  // Pointer IDs for simultaneous Left Virtual Joystick + Right Camera Look/Mine/Place
  const movePointerIdRef = useRef<number | null>(null);
  const joyOriginRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const [joyNubOffset, setJoyNubOffset] = useState<{ x: number; y: number; active: boolean }>({
    x: 0,
    y: 0,
    active: false,
  });

  const lookPointerIdRef = useRef<number | null>(null);
  const lookStartRef = useRef<{ x: number; y: number; time: number; moved: boolean }>({
    x: 0,
    y: 0,
    time: 0,
    moved: false,
  });
  const lookLastRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });

  // Mining & Combat Action Callbacks exposed from Three.js engine
  const engineActionsRef = useRef<{
    performPrimaryTapAction: () => void;
    performSecondaryPlaceOrInteract: () => void;
    saveNow: () => void;
  }>({
    performPrimaryTapAction: () => {},
    performSecondaryPlaceOrInteract: () => {},
    saveNow: () => {},
  });

  const lastJumpTapTimeRef = useRef<number>(0);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    setTimeout(() => {
      setToastMsg((prev) => (prev === msg ? null : prev));
    }, 2400);
  }, []);

  const syncInventoryUi = useCallback(() => {
    setInvVersion((v) => v + 1);
    setArmorPts(calculateTotalArmorPoints(invRef.current));
  }, []);

  const persistCurrentWorld = useCallback(() => {
    const p = playerPhysRef.current;
    saveWorldState({
      worldId: config.worldId,
      worldName: config.worldName,
      seed: config.seed,
      gameMode: config.gameMode,
      difficulty: config.difficulty,
      updatedAt: Date.now(),
      worldTicks: worldTicksRef.current,
      playerState: {
        x: p.x,
        y: p.y,
        z: p.z,
        yaw: p.yaw,
        pitch: p.pitch,
        hp: hpRef.current,
        hunger: hungerRef.current,
        spawnPoint: spawnPointRef.current,
        inventory: invRef.current,
      },
      furnaces: Array.from(furnacesRef.current.values()),
      chests: Array.from(chestsRef.current.values()),
      modifiedBlocks: serializeModifiedBlocks(storeRef.current),
    });
  }, [config]);

  // ============================================================================
  // MAIN THREE.JS VOXEL ENGINE LIFECYCLE (ZERO-LEAK INIT & CLEANUP)
  // ============================================================================
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const store = storeRef.current;
    const saved = loadWorldSave(config.worldId);
    if (saved) {
      worldTicksRef.current = saved.worldTicks;
      hpRef.current = saved.playerState.hp;
      hungerRef.current = saved.playerState.hunger;
      setHp(saved.playerState.hp);
      setHunger(saved.playerState.hunger);
      spawnPointRef.current = saved.playerState.spawnPoint;
      invRef.current = saved.playerState.inventory;
      syncInventoryUi();
      Object.entries(saved.modifiedBlocks).forEach(([k, v]) => {
        store.modifiedBlocksDelta.set(k, v);
      });
      saved.furnaces.forEach((f) => furnacesRef.current.set(f.key, f));
      saved.chests.forEach((c) => chestsRef.current.set(c.key, c));
    }

    // 1. WebGLRenderer Setup
    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    const renderer = new THREE.WebGLRenderer({
      antialias: false,
      powerPreference: 'high-performance',
      stencil: false,
    });
    const dpr =
      settingsRef.current.graphicsQuality === 'low'
        ? 1
        : Math.min(window.devicePixelRatio || 1, 2);
    renderer.setPixelRatio(dpr);
    renderer.setSize(width, height);
    renderer.autoClear = false;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.appendChild(renderer.domElement);

    // 2. Scene & Primary Camera
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(
      settingsRef.current.fov,
      width / height,
      0.1,
      260
    );
    camera.rotation.order = 'YXZ';

    // 3. Procedural 256x256 Pixel Atlas & Shared Chunk Materials
    const atlas = createProceduralAtlas();

    const opaqueMaterial = new THREE.MeshBasicMaterial({
      map: atlas.texture,
      vertexColors: true,
    });

    const translucentMaterial = new THREE.MeshBasicMaterial({
      map: atlas.texture,
      vertexColors: true,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    const cutoutMaterial = new THREE.MeshBasicMaterial({
      map: atlas.texture,
      vertexColors: true,
      alphaTest: 0.35,
      side: THREE.DoubleSide,
    });

    // 4. Subsystems Initialization
    const skySystem = new SkyAndParticleSystem(
      scene,
      atlas.texture,
      settingsRef.current.renderDistanceChunks
    );
    const highlightRig = new BlockHighlightRig(atlas.texture);
    scene.add(highlightRig.wireframe, highlightRig.crackCube);

    const viewmodelRig = new FirstPersonViewmodelRig(atlas.texture, width / height);
    const mobManager = new MobManager(scene);
    const audioEngine = new VoxelAudioEngine();
    audioEngine.setVolume(settingsRef.current.audioVolume);

    const remoteAvatarMgr = new RemotePlayerAvatarManager(scene);
    const mpBridge = config.isMultiplayer && config.roomCode
      ? new MultiplayerRoomBridge(config.roomCode, player, (wx, wy, wz, id, meta) => {
          store.setBlockWorld(wx, wy, wz, id, meta, true);
        })
      : null;

    const chunkMeshes = new Map<string, ChunkMeshEntry>();

    const disposeChunkMeshEntry = (entry: ChunkMeshEntry) => {
      if (entry.opaque) {
        scene.remove(entry.opaque);
        entry.opaque.geometry.dispose();
      }
      if (entry.translucent) {
        scene.remove(entry.translucent);
        entry.translucent.geometry.dispose();
      }
      if (entry.cutout) {
        scene.remove(entry.cutout);
        entry.cutout.geometry.dispose();
      }
    };

    // 5. Generate Initial Spawn Chunks Immediately so Player Lands Safely on Solid Ground
    const spawnCx = worldToChunkCoord(8);
    const spawnCz = worldToChunkCoord(8);
    for (let dz = -2; dz <= 2; dz++) {
      for (let dx = -2; dx <= 2; dx++) {
        const c = generateChunkTerrain(spawnCx + dx, spawnCz + dz, config.seed);
        store.applySavedDeltasToChunk(c);
        store.setChunk(c);
      }
    }

    if (saved) {
      playerPhysRef.current.x = saved.playerState.x;
      playerPhysRef.current.y = saved.playerState.y;
      playerPhysRef.current.z = saved.playerState.z;
      playerPhysRef.current.yaw = saved.playerState.yaw;
      playerPhysRef.current.pitch = saved.playerState.pitch;
    } else {
      const surfaceY = store.getSurfaceHeightAt(8, 8);
      playerPhysRef.current.x = 8.5;
      playerPhysRef.current.y = surfaceY + 0.2;
      playerPhysRef.current.z = 8.5;
      spawnPointRef.current = { x: 8.5, y: surfaceY + 0.2, z: 8.5 };
    }

    // Spawn 3 initial friendly animals nearby
    const initSurfA = store.getSurfaceHeightAt(13, 12);
    mobManager.spawnMob('sheep', 13.5, initSurfA, 12.5);
    const initSurfB = store.getSurfaceHeightAt(4, 14);
    mobManager.spawnMob('cow', 4.5, initSurfB, 14.5);

    // Mining & Interaction State
    let currentTargetHit: RaycastHit = {
      hit: false,
      bx: 0,
      by: 0,
      bz: 0,
      nx: 0,
      ny: 0,
      nz: 0,
      distance: 5.5,
      blockId: BlockId.AIR,
    };
    let miningBlockKey = '';
    let miningElapsed = 0;
    let miningSwingCooldown = 0;

    const getHeldStack = (): ItemStack | null => {
      return invRef.current.hotbar[invRef.current.selectedSlot] ?? null;
    };

    const damagePlayer = (amount: number, sourceName: string) => {
      if (isCreative || screenModeRef.current !== 'playing') return;
      const armor = calculateTotalArmorPoints(invRef.current);
      const mitigated = Math.max(1, Math.round(amount * (1 - armor * 0.032)));
      hpRef.current = Math.max(0, hpRef.current - mitigated);
      setHp(hpRef.current);
      audioEngine.playHurtImpact();
      if (hpRef.current <= 0) {
        setScreenMode('dead');
        showToast(`تعرضت للإصابة من: ${sourceName}`);
      }
    };

    const detonateExplosion = (cx: number, cy: number, cz: number, radius = 3) => {
      audioEngine.playTntExplosion();
      skySystem.spawnExplosionParticles(cx, cy, cz);

      const ix = Math.floor(cx);
      const iy = Math.floor(cy);
      const iz = Math.floor(cz);

      for (let dy = -radius; dy <= radius; dy++) {
        for (let dz = -radius; dz <= radius; dz++) {
          for (let dx = -radius; dx <= radius; dx++) {
            if (dx * dx + dy * dy + dz * dz <= radius * radius + 1) {
              const bx = ix + dx;
              const by = iy + dy;
              const bz = iz + dz;
              if (by <= 1) continue;
              const b = store.getBlockWorld(bx, by, bz);
              if (b !== BlockId.AIR && b !== BlockId.BEDROCK && b !== BlockId.WATER) {
                store.setBlockWorld(bx, by, bz, BlockId.AIR, 0, true);
                mpBridge?.broadcastBlockEdit(bx, by, bz, BlockId.AIR, 0);
              }
            }
          }
        }
      }

      // Damage player & mobs within blast radius
      const distPlayer = Math.hypot(
        playerPhysRef.current.x - cx,
        playerPhysRef.current.y - cy,
        playerPhysRef.current.z - cz
      );
      if (distPlayer < radius + 2.2) {
        damagePlayer(Math.max(2, Math.round((radius + 2.2 - distPlayer) * 3.5)), 'انفجار TNT');
      }

      [...mobManager.mobs].forEach((m) => {
        const d = Math.hypot(m.x - cx, m.y - cy, m.z - cz);
        if (d < radius + 2.5) {
          mobManager.hitMob(m.id, 18, cx, cz, {
            onDamagePlayer: damagePlayer,
            onCreeperExplode: (ex, ey, ez) => detonateExplosion(ex, ey, ez, 3),
            onMobDropItem: (itemId, count) => {
              addItemToInventory(invRef.current, itemId, count);
              syncInventoryUi();
            },
          });
        }
      });
    };

    const triggerGravityFallCheck = (wx: number, wy: number, wz: number) => {
      for (let y = wy; y < 126; y++) {
        const b = store.getBlockWorld(wx, y, wz);
        if (BLOCK_REGISTRY[b]?.gravityAffected) {
          let landY = y;
          while (landY > 1) {
            const below = store.getBlockWorld(wx, landY - 1, wz);
            if (below === BlockId.AIR || below === BlockId.WATER) {
              landY--;
            } else {
              break;
            }
          }
          if (landY < y) {
            store.setBlockWorld(wx, y, wz, BlockId.AIR, 0, true);
            store.setBlockWorld(wx, landY, wz, b, 0, true);
            mpBridge?.broadcastBlockEdit(wx, y, wz, BlockId.AIR, 0);
            mpBridge?.broadcastBlockEdit(wx, landY, wz, b, 0);
          }
        } else if (b !== BlockId.AIR) {
          break;
        }
      }
    };

    const breakTargetedBlock = (hit: RaycastHit) => {
      const def = BLOCK_REGISTRY[hit.blockId];
      if (!def || hit.blockId === BlockId.AIR || hit.blockId === BlockId.BEDROCK) return;

      const held = getHeldStack();
      const calc = calculateBlockMining(hit.blockId, held, isCreative);

      audioEngine.playBlockSound(hit.blockId, true);
      skySystem.spawnBlockBreakParticles(hit.bx, hit.by, hit.bz, hit.blockId);

      // Remove furnace/chest state if broken
      const bKey = `${hit.bx},${hit.by},${hit.bz}`;
      furnacesRef.current.delete(bKey);
      chestsRef.current.delete(bKey);

      store.setBlockWorld(hit.bx, hit.by, hit.bz, BlockId.AIR, 0, true);
      mpBridge?.broadcastBlockEdit(hit.bx, hit.by, hit.bz, BlockId.AIR, 0);

      // Check gravity blocks above (Sand / Gravel)
      triggerGravityFallCheck(hit.bx, hit.by + 1, hit.bz);

      // Drop loot in Survival
      if (!isCreative && calc.canHarvestDrop && def.dropItemId !== null) {
        const [minC, maxC] = def.dropCount;
        const dropAmount =
          minC === maxC ? minC : minC + Math.floor(Math.random() * (maxC - minC + 1));
        if (dropAmount > 0) {
          addItemToInventory(invRef.current, def.dropItemId, dropAmount);
          audioEngine.playPickupPop();
          syncInventoryUi();
        }
      }

      // Reduce tool durability in Survival
      if (!isCreative && held && held.durability !== undefined) {
        held.durability -= 1;
        if (held.durability <= 0) {
          invRef.current.hotbar[invRef.current.selectedSlot] = null;
          showToast('انكسرت الأداة!');
        }
        syncInventoryUi();
      }
    };

    // Primary Tap Action: Attack Mob in Crosshair OR Instant Mine in Creative
    const performPrimaryTapAction = () => {
      if (screenModeRef.current !== 'playing' || activeModalRef.current !== null) return;
      viewmodelRig.triggerSwing();

      const origin = new THREE.Vector3(
        playerPhysRef.current.x,
        playerPhysRef.current.y + getPlayerEyeHeight(playerPhysRef.current),
        playerPhysRef.current.z
      );
      const dir = new THREE.Vector3(0, 0, -1).applyEuler(
        new THREE.Euler(playerPhysRef.current.pitch, playerPhysRef.current.yaw, 0, 'YXZ')
      );

      // Check Mob Melee Attack first
      const hitMob = mobManager.raycastMobs(origin, dir, 4.2);
      if (hitMob) {
        const held = getHeldStack();
        const dmg = held ? ITEM_REGISTRY[held.itemId]?.attackDamage ?? 2 : 2;
        audioEngine.playHurtImpact();
        mobManager.hitMob(hitMob.id, dmg, playerPhysRef.current.x, playerPhysRef.current.z, {
          onDamagePlayer: damagePlayer,
          onCreeperExplode: (ex, ey, ez) => detonateExplosion(ex, ey, ez, 3),
          onMobDropItem: (itemId, count) => {
            addItemToInventory(invRef.current, itemId, count);
            audioEngine.playPickupPop();
            syncInventoryUi();
          },
        });
        return;
      }

      if (currentTargetHit.hit) {
        if (currentTargetHit.blockId === BlockId.TNT) {
          // Ignite TNT fuse!
          store.setBlockWorld(
            currentTargetHit.bx,
            currentTargetHit.by,
            currentTargetHit.bz,
            BlockId.AIR,
            0,
            true
          );
          tntFusesRef.current.push({
            bx: currentTargetHit.bx,
            by: currentTargetHit.by,
            bz: currentTargetHit.bz,
            timer: 3.5,
          });
          audioEngine.playCreeperHiss();
          showToast('🔥 تم إشعال TNT! ابتعد!');
          return;
        }
        if (isCreative) {
          breakTargetedBlock(currentTargetHit);
        }
      }
    };

    // Secondary Action (Tap on Right Screen / Right-Click): Interact with Block OR Eat/Equip OR Place Block
    const performSecondaryPlaceOrInteract = () => {
      if (screenModeRef.current !== 'playing' || activeModalRef.current !== null) return;

      // 1. Check Interactive Block under Crosshair (Crafting Table, Furnace, Chest, Bed, TNT)
      if (currentTargetHit.hit && !playerPhysRef.current.isCrouching) {
        const bId = currentTargetHit.blockId;
        const bKey = `${currentTargetHit.bx},${currentTargetHit.by},${currentTargetHit.bz}`;

        if (bId === BlockId.CRAFTING_TABLE) {
          setActiveModal('crafting_table');
          return;
        }
        if (bId === BlockId.FURNACE || bId === BlockId.FURNACE_ON) {
          if (!furnacesRef.current.has(bKey)) {
            furnacesRef.current.set(bKey, {
              key: bKey,
              bx: currentTargetHit.bx,
              by: currentTargetHit.by,
              bz: currentTargetHit.bz,
              inputSlot: null,
              fuelSlot: null,
              outputSlot: null,
              burnTimeRemaining: 0,
              burnTimeTotal: 1,
              cookProgress: 0,
            });
          }
          setActiveFurnaceKey(bKey);
          setActiveModal('furnace');
          return;
        }
        if (bId === BlockId.CHEST) {
          if (!chestsRef.current.has(bKey)) {
            chestsRef.current.set(
              bKey,
              createEmptyChest(currentTargetHit.bx, currentTargetHit.by, currentTargetHit.bz)
            );
          }
          setActiveChestKey(bKey);
          setActiveModal('chest');
          return;
        }
        if (bId === BlockId.BED_HEAD || bId === BlockId.BED_FOOT) {
          spawnPointRef.current = {
            x: currentTargetHit.bx + 0.5,
            y: currentTargetHit.by + 1.0,
            z: currentTargetHit.bz + 0.5,
          };
          const dayFrac = (worldTicksRef.current % TICKS_PER_DAY) / TICKS_PER_DAY;
          if (dayFrac > 0.48) {
            const nextDayStart =
              (Math.floor(worldTicksRef.current / TICKS_PER_DAY) + 1) * TICKS_PER_DAY + 1000;
            worldTicksRef.current = nextDayStart;
            showToast('🛏️ نمت بسلام وأشرق الصباح! تم حفظ نقطة العودة');
          } else {
            showToast('🛏️ تم تعيين السرير كنقطة عودة');
          }
          return;
        }
        if (bId === BlockId.TNT) {
          store.setBlockWorld(
            currentTargetHit.bx,
            currentTargetHit.by,
            currentTargetHit.bz,
            BlockId.AIR,
            0,
            true
          );
          tntFusesRef.current.push({
            bx: currentTargetHit.bx,
            by: currentTargetHit.by,
            bz: currentTargetHit.bz,
            timer: 3.5,
          });
          audioEngine.playCreeperHiss();
          showToast('🔥 تم إشعال TNT! ابتعد!');
          return;
        }
      }

      const held = getHeldStack();
      if (!held) return;
      const itemDef = ITEM_REGISTRY[held.itemId];
      if (!itemDef) return;

      // 2. Eat Food Item
      if (itemDef.foodRestore && (hungerRef.current < 20 || isCreative)) {
        hungerRef.current = Math.min(20, hungerRef.current + itemDef.foodRestore);
        setHunger(hungerRef.current);
        viewmodelRig.triggerSwing();
        audioEngine.playPickupPop();
        if (!isCreative) {
          held.count -= 1;
          if (held.count <= 0) invRef.current.hotbar[invRef.current.selectedSlot] = null;
          syncInventoryUi();
        }
        showToast(`🍖 تناولت ${itemDef.nameAr} (+${itemDef.foodRestore})`);
        return;
      }

      // 3. Equip Wearable Armor Item
      if (itemDef.armorSlot) {
        const prevArmor = invRef.current.armor[itemDef.armorSlot];
        invRef.current.armor[itemDef.armorSlot] = { ...held };
        invRef.current.hotbar[invRef.current.selectedSlot] = prevArmor;
        audioEngine.playPickupPop();
        syncInventoryUi();
        showToast(`🛡️ تم ارتداء ${itemDef.nameAr}`);
        return;
      }

      // 4. Place Block on Targeted Face
      if (currentTargetHit.hit && itemDef.placesBlockId !== undefined) {
        const px = currentTargetHit.bx + currentTargetHit.nx;
        const py = currentTargetHit.by + currentTargetHit.ny;
        const pz = currentTargetHit.bz + currentTargetHit.nz;

        if (py < 1 || py >= 127) return;
        const existing = store.getBlockWorld(px, py, pz);
        if (existing !== BlockId.AIR && existing !== BlockId.WATER) return;

        const targetBlockId = itemDef.placesBlockId;
        if (
          BLOCK_REGISTRY[targetBlockId]?.solid &&
          playerOverlapsBlock(playerPhysRef.current, px, py, pz)
        ) {
          return; // Prevent placing solid block inside player's own AABB
        }

        // Compute horizontal facing orientation (0..3)
        const dirIdx = Math.floor(((playerPhysRef.current.yaw * 4) / (Math.PI * 2) + 0.5) & 3);
        store.setBlockWorld(px, py, pz, targetBlockId, dirIdx, true);
        mpBridge?.broadcastBlockEdit(px, py, pz, targetBlockId, dirIdx);

        // If Bed, also place foot half adjacent
        if (held.itemId === ItemId.BED_ITEM) {
          const fx = px - Math.round(Math.sin(playerPhysRef.current.yaw));
          const fz = pz - Math.round(Math.cos(playerPhysRef.current.yaw));
          if (store.getBlockWorld(fx, py, fz) === BlockId.AIR) {
            store.setBlockWorld(fx, py, fz, BlockId.BED_FOOT, dirIdx, true);
          }
        }

        triggerGravityFallCheck(px, py, pz);

        viewmodelRig.triggerSwing();
        if (targetBlockId === BlockId.WATER) {
          audioEngine.playWaterSplash();
        } else {
          audioEngine.playBlockSound(targetBlockId, false);
        }

        if (!isCreative && held.itemId !== ItemId.BUCKET_WATER) {
          held.count -= 1;
          if (held.count <= 0) {
            invRef.current.hotbar[invRef.current.selectedSlot] = null;
          }
          syncInventoryUi();
        }
      }
    };

    engineActionsRef.current = {
      performPrimaryTapAction,
      performSecondaryPlaceOrInteract,
      saveNow: persistCurrentWorld,
    };

    // Resize Observer
    const handleResize = () => {
      if (!container) return;
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', handleResize);

    // ============================================================================
    // MAIN 60 FPS ANIMATION & FIXED-TIMESTEP SIMULATION LOOP
    // ============================================================================
    let rafId = 0;
    let lastTime = performance.now();
    let accumulator = 0;
    let hudSyncTimer = 0;
    let autoSaveTimer = 0;
    let hungerTimer = 0;

    const animate = (now: number) => {
      rafId = requestAnimationFrame(animate);

      const rawDt = (now - lastTime) / 1000;
      lastTime = now;
      const frameDt = Math.min(MAX_FRAME_DT, Math.max(0, rawDt));

      const isPlaying = screenModeRef.current === 'playing' && activeModalRef.current === null;
      const isTitleOrbit = screenModeRef.current === 'title';

      // Update FOV & Volume from live settings
      if (camera.fov !== settingsRef.current.fov) {
        camera.fov = settingsRef.current.fov;
        camera.updateProjectionMatrix();
      }
      audioEngine.setVolume(settingsRef.current.audioVolume);

      // 1. Stream Chunks Around Player (Time-Sliced: Max 2 Chunk Generations & 3 Mesh Builds per Frame)
      const p = playerPhysRef.current;
      const pcx = worldToChunkCoord(p.x);
      const pcz = worldToChunkCoord(p.z);
      const radius = settingsRef.current.renderDistanceChunks;

      let chunksGeneratedThisFrame = 0;
      let meshesBuiltThisFrame = 0;

      // Spiral-like radial order from player outward
      for (let r = 0; r <= radius; r++) {
        for (let dz = -r; dz <= r; dz++) {
          for (let dx = -r; dx <= r; dx++) {
            if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
            const cx = pcx + dx;
            const cz = pcz + dz;
            const key = chunkKeyString(cx, cz);
            let chunk = store.getChunk(cx, cz);

            if (!chunk && chunksGeneratedThisFrame < 2) {
              chunk = generateChunkTerrain(cx, cz, config.seed);
              store.applySavedDeltasToChunk(chunk);
              store.setChunk(chunk);
              chunksGeneratedThisFrame++;
            }

            if (chunk && chunk.generated && chunk.dirtyFlags.meshDirty && meshesBuiltThisFrame < 3) {
              const oldEntry = chunkMeshes.get(key);
              if (oldEntry) disposeChunkMeshEntry(oldEntry);

              const built = buildChunkMeshes(chunk, store);
              const newEntry: ChunkMeshEntry = {
                opaque: built.opaque ? new THREE.Mesh(built.opaque, opaqueMaterial) : null,
                translucent: built.translucent
                  ? new THREE.Mesh(built.translucent, translucentMaterial)
                  : null,
                cutout: built.cutout ? new THREE.Mesh(built.cutout, cutoutMaterial) : null,
              };
              if (newEntry.opaque) scene.add(newEntry.opaque);
              if (newEntry.cutout) scene.add(newEntry.cutout);
              if (newEntry.translucent) {
                newEntry.translucent.renderOrder = 2;
                scene.add(newEntry.translucent);
              }
              chunkMeshes.set(key, newEntry);
              meshesBuiltThisFrame++;
            }
          }
        }
      }

      // Unload out-of-range chunk meshes to keep memory lean
      const unloadDist = radius + 2;
      for (const [key, entry] of chunkMeshes.entries()) {
        const [scx, scz] = key.split(',').map(Number);
        if (Math.abs(scx - pcx) > unloadDist || Math.abs(scz - pcz) > unloadDist) {
          disposeChunkMeshEntry(entry);
          chunkMeshes.delete(key);
          store.deleteChunk(scx, scz);
        }
      }

      // 2. Fixed-Timestep Physics & Gameplay Simulation
      if (isPlaying) {
        accumulator += frameDt;
        while (accumulator >= FIXED_DT) {
          accumulator -= FIXED_DT;

          const inp = inputRef.current;
          const joyMag = Math.hypot(inp.joyX, inp.joyY);
          const forwardInput =
            Math.abs(inp.joyY) > 0.12
              ? -inp.joyY
              : inp.keyForward - inp.keyBack;
          const rightInput =
            Math.abs(inp.joyX) > 0.12
              ? inp.joyX
              : inp.keyRight - inp.keyLeft;

          const physInput: PhysicsInput = {
            moveForward: Math.max(-1, Math.min(1, forwardInput)),
            moveRight: Math.max(-1, Math.min(1, rightInput)),
            jumpHeld: inp.jumpHeld,
            crouchHeld: inp.crouchHeld,
            sprintHeld: inp.sprintHeld || joyMag > 0.78, // >78% joystick radius engages Sprint
            autoJump: settingsRef.current.autoJump,
            isCreative,
          };

          const events = stepPlayerPhysics(p, physInput, store, FIXED_DT);

          if (events.fallDamage > 0) {
            damagePlayer(events.fallDamage, 'السقوط من مكان مرتفع');
          }
          if (events.lavaDamage > 0) {
            damagePlayer(events.lavaDamage, 'الحمم البركانية');
          }
          if (events.landedWater) {
            audioEngine.playWaterSplash();
          }
          if (events.steppedFootstep) {
            const under = store.getBlockWorld(
              Math.floor(p.x),
              Math.floor(p.y - 0.1),
              Math.floor(p.z)
            );
            if (under !== BlockId.AIR) {
              audioEngine.playBlockSound(under, false);
            }
          }

          // Void safety respawn
          if (p.y < -12) {
            p.x = spawnPointRef.current.x;
            p.y = spawnPointRef.current.y + 2;
            p.z = spawnPointRef.current.z;
            p.vy = 0;
          }
        }

        // Advance 20-minute celestial cycle (20 ticks/sec)
        worldTicksRef.current += frameDt * TICKS_PER_SECOND;
        audioEngine.tickAmbientPiano(frameDt);

        // Survival Hunger & Natural Regeneration
        if (!isCreative) {
          hungerTimer += frameDt;
          if (hungerTimer >= 16.0) {
            hungerTimer = 0;
            if (hungerRef.current > 0) {
              hungerRef.current = Math.max(0, hungerRef.current - 1);
              setHunger(hungerRef.current);
            }
            if (hungerRef.current >= 18 && hpRef.current < 20) {
              hpRef.current = Math.min(20, hpRef.current + 1);
              setHp(hpRef.current);
            } else if (hungerRef.current === 0 && hpRef.current > 1) {
              damagePlayer(1, 'الجوع');
            }
          }
        }

        // Tick Background Furnaces
        let anyFurnaceUpdated = false;
        furnacesRef.current.forEach((f) => {
          const res = tickFurnace(f, frameDt);
          anyFurnaceUpdated = true;
          if (res.litStateChanged) {
            store.setBlockWorld(
              f.bx,
              f.by,
              f.bz,
              res.isLit ? BlockId.FURNACE_ON : BlockId.FURNACE,
              0,
              true
            );
          }
        });
        if (anyFurnaceUpdated && activeModalRef.current === 'furnace') {
          setContainerVersion((v) => v + 1);
        }

        // Tick Ignited TNT Fuses
        for (let i = tntFusesRef.current.length - 1; i >= 0; i--) {
          const fuse = tntFusesRef.current[i];
          fuse.timer -= frameDt;
          if (fuse.timer <= 0) {
            tntFusesRef.current.splice(i, 1);
            detonateExplosion(fuse.bx + 0.5, fuse.by + 0.5, fuse.bz + 0.5, 3);
          }
        }
      }

      // 3. Camera Placement & Raycasting
      if (isTitleOrbit) {
        const orbitAngle = now * 0.00025;
        camera.position.set(
          p.x + Math.cos(orbitAngle) * 14,
          p.y + 8,
          p.z + Math.sin(orbitAngle) * 14
        );
        camera.lookAt(p.x, p.y + 1, p.z);
        highlightRig.wireframe.visible = false;
        highlightRig.crackCube.visible = false;
      } else {
        const eyeY = p.y + getPlayerEyeHeight(p);
        const bobOffset =
          p.isGrounded && !p.isFlying
            ? Math.sin(p.walkPhase) * Math.min(1, Math.hypot(p.vx, p.vz) / 4.5) * 0.045
            : 0;
        camera.position.set(p.x, eyeY + bobOffset, p.z);
        camera.rotation.set(p.pitch, p.yaw, 0, 'YXZ');

        const lookDir = new THREE.Vector3(0, 0, -1).applyEuler(camera.rotation);
        currentTargetHit = raycastVoxel(store, camera.position, lookDir, 5.5);

        // Continuous Hold-to-Mine Progress
        if (isPlaying && inputRef.current.miningHeld && currentTargetHit.hit) {
          const key = `${currentTargetHit.bx},${currentTargetHit.by},${currentTargetHit.bz}`;
          if (key !== miningBlockKey) {
            miningBlockKey = key;
            miningElapsed = 0;
          }
          const held = getHeldStack();
          const { breakSeconds } = calculateBlockMining(
            currentTargetHit.blockId,
            held,
            isCreative
          );
          if (Number.isFinite(breakSeconds)) {
            miningElapsed += frameDt;
            miningSwingCooldown -= frameDt;
            if (miningSwingCooldown <= 0) {
              miningSwingCooldown = 0.24;
              viewmodelRig.triggerSwing();
              audioEngine.playBlockSound(currentTargetHit.blockId, false);
            }
            const progress = Math.min(1, miningElapsed / breakSeconds);
            highlightRig.update(currentTargetHit, progress);
            if (progress >= 1) {
              breakTargetedBlock(currentTargetHit);
              miningElapsed = 0;
              miningBlockKey = '';
            }
          } else {
            highlightRig.update(currentTargetHit, 0);
          }
        } else {
          miningElapsed = 0;
          miningBlockKey = '';
          highlightRig.update(currentTargetHit, 0);
        }
      }

      // 4. Sky, Fog, Particles & Mobs Update
      const headBlock = store.getBlockWorld(
        Math.floor(camera.position.x),
        Math.floor(camera.position.y),
        Math.floor(camera.position.z)
      );
      const isUnderwater = headBlock === BlockId.WATER;

      const skyStatus = skySystem.update(
        frameDt,
        worldTicksRef.current,
        p,
        settingsRef.current.renderDistanceChunks,
        isUnderwater
      );

      if (isPlaying) {
        mobManager.update(
          frameDt,
          p,
          skyStatus.isNight,
          config.difficulty,
          isCreative,
          store,
          {
            onDamagePlayer: damagePlayer,
            onCreeperExplode: (ex, ey, ez) => {
              audioEngine.playCreeperHiss();
              detonateExplosion(ex, ey, ez, 3);
            },
            onMobDropItem: (itemId, count) => {
              addItemToInventory(invRef.current, itemId, count);
              audioEngine.playPickupPop();
              syncInventoryUi();
            },
          }
        );
      }

      // 5. Multiplayer Sync (15 Hz)
      if (mpBridge) {
        mpBridge.sendPlayerTransform(
          p.x,
          p.y,
          p.z,
          p.yaw,
          p.pitch,
          getHeldStack()?.itemId ?? null,
          inputRef.current.miningHeld
        );
        mpBridge.pruneStalePeers();
        remoteAvatarMgr.sync(mpBridge.remotePlayers);
      }

      // 6. Update First-Person 3D Viewmodel Rig
      const aspect =
        (container.clientWidth || window.innerWidth) /
        (container.clientHeight || window.innerHeight);
      viewmodelRig.update(
        getHeldStack()?.itemId ?? null,
        p.walkPhase,
        Math.hypot(p.vx, p.vz),
        frameDt,
        aspect
      );

      // 7. Dual-Pass Render (World Pass + Cleared-Depth First-Person Viewmodel Pass)
      renderer.clear();
      renderer.render(scene, camera);
      if (!isTitleOrbit) {
        renderer.clearDepth();
        renderer.render(viewmodelRig.scene, viewmodelRig.camera);
      }

      // 8. Throttled HUD & Auto-Save Updates (4 Hz)
      hudSyncTimer += frameDt;
      if (hudSyncTimer >= 0.25) {
        hudSyncTimer = 0;
        setCoords({
          x: Math.floor(p.x),
          y: Math.floor(p.y),
          z: Math.floor(p.z),
        });
        setDayCount(Math.floor(worldTicksRef.current / TICKS_PER_DAY) + 1);
        setIsNightHud(skyStatus.isNight);
        setIsFlyingHud(p.isFlying);
        if (mpBridge) {
          setOnlinePeersCount(1 + mpBridge.remotePlayers.size);
        }
      }

      autoSaveTimer += frameDt;
      if (autoSaveTimer >= 15.0) {
        autoSaveTimer = 0;
        persistCurrentWorld();
      }
    };

    rafId = requestAnimationFrame(animate);

    // ============================================================================
    // DESKTOP KEYBOARD & MOUSE CONTROLS (WASD, Space, Shift, 1..9, E, PointerLock)
    // ============================================================================
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        if (activeModalRef.current !== null) {
          setActiveModal(null);
        } else if (screenModeRef.current === 'playing') {
          setScreenMode('paused');
        } else if (screenModeRef.current === 'paused') {
          setScreenMode('playing');
        }
        return;
      }

      if (e.code === 'KeyE') {
        if (activeModalRef.current !== null) {
          setActiveModal(null);
        } else if (screenModeRef.current === 'playing') {
          setActiveModal('inventory');
        }
        return;
      }

      if (screenModeRef.current !== 'playing' || activeModalRef.current !== null) return;

      switch (e.code) {
        case 'KeyW':
        case 'ArrowUp':
          inputRef.current.keyForward = 1;
          break;
        case 'KeyS':
        case 'ArrowDown':
          inputRef.current.keyBack = 1;
          break;
        case 'KeyA':
        case 'ArrowLeft':
          inputRef.current.keyLeft = 1;
          break;
        case 'KeyD':
        case 'ArrowRight':
          inputRef.current.keyRight = 1;
          break;
        case 'Space': {
          if (!inputRef.current.jumpHeld && isCreative) {
            const nowT = performance.now();
            if (nowT - lastJumpTapTimeRef.current < 280) {
              playerPhysRef.current.isFlying = !playerPhysRef.current.isFlying;
              setIsFlyingHud(playerPhysRef.current.isFlying);
            }
            lastJumpTapTimeRef.current = nowT;
          }
          inputRef.current.jumpHeld = true;
          break;
        }
        case 'ShiftLeft':
        case 'ShiftRight':
          inputRef.current.crouchHeld = true;
          break;
        case 'ControlLeft':
        case 'ControlRight':
          inputRef.current.sprintHeld = true;
          break;
        default:
          if (e.code.startsWith('Digit')) {
            const n = Number(e.code.replace('Digit', ''));
            if (n >= 1 && n <= 9) {
              invRef.current.selectedSlot = n - 1;
              syncInventoryUi();
            }
          }
          break;
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      switch (e.code) {
        case 'KeyW':
        case 'ArrowUp':
          inputRef.current.keyForward = 0;
          break;
        case 'KeyS':
        case 'ArrowDown':
          inputRef.current.keyBack = 0;
          break;
        case 'KeyA':
        case 'ArrowLeft':
          inputRef.current.keyLeft = 0;
          break;
        case 'KeyD':
        case 'ArrowRight':
          inputRef.current.keyRight = 0;
          break;
        case 'Space':
          inputRef.current.jumpHeld = false;
          break;
        case 'ShiftLeft':
        case 'ShiftRight':
          inputRef.current.crouchHeld = false;
          break;
        case 'ControlLeft':
        case 'ControlRight':
          inputRef.current.sprintHeld = false;
          break;
      }
    };

    const onMouseMove = (e: MouseEvent) => {
      if (document.pointerLockElement === renderer.domElement && screenModeRef.current === 'playing') {
        const sens = 0.0022 * settingsRef.current.touchSensitivity;
        playerPhysRef.current.yaw -= e.movementX * sens;
        playerPhysRef.current.pitch = Math.max(
          -Math.PI / 2 + 0.02,
          Math.min(Math.PI / 2 - 0.02, playerPhysRef.current.pitch - e.movementY * sens)
        );
      }
    };

    const onMouseDown = (e: MouseEvent) => {
      if (e.target !== renderer.domElement) return;
      if (screenModeRef.current !== 'playing' || activeModalRef.current !== null) return;

      if (e.button === 0) {
        inputRef.current.miningHeld = true;
        performPrimaryTapAction();
        if (document.pointerLockElement !== renderer.domElement && renderer.domElement.requestPointerLock) {
          try {
            renderer.domElement.requestPointerLock();
          } catch {
            // Touch devices ignore pointerLock
          }
        }
      } else if (e.button === 2) {
        performSecondaryPlaceOrInteract();
      }
    };

    const onMouseUp = (e: MouseEvent) => {
      if (e.button === 0) {
        inputRef.current.miningHeld = false;
      }
    };

    const onWheel = (e: WheelEvent) => {
      if (screenModeRef.current !== 'playing' || activeModalRef.current !== null) return;
      const delta = e.deltaY > 0 ? 1 : -1;
      invRef.current.selectedSlot = (invRef.current.selectedSlot + delta + 9) % 9;
      syncInventoryUi();
    };

    const onContextMenu = (e: MouseEvent) => e.preventDefault();

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mousedown', onMouseDown);
    window.addEventListener('mouseup', onMouseUp);
    window.addEventListener('wheel', onWheel, { passive: true });
    renderer.domElement.addEventListener('contextmenu', onContextMenu);

    // ============================================================================
    // ZERO-LEAK CLEANUP ON EXIT TO LIBRARY
    // ============================================================================
    return () => {
      cancelAnimationFrame(rafId);
      persistCurrentWorld();

      window.removeEventListener('resize', handleResize);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('mouseup', onMouseUp);
      window.removeEventListener('wheel', onWheel);
      renderer.domElement.removeEventListener('contextmenu', onContextMenu);

      if (document.pointerLockElement === renderer.domElement && document.exitPointerLock) {
        try {
          document.exitPointerLock();
        } catch {
          // Ignore
        }
      }

      chunkMeshes.forEach((entry) => disposeChunkMeshEntry(entry));
      chunkMeshes.clear();

      highlightRig.dispose();
      viewmodelRig.dispose();
      mobManager.dispose();
      skySystem.dispose();
      audioEngine.dispose();
      remoteAvatarMgr.dispose();
      mpBridge?.dispose();

      opaqueMaterial.dispose();
      translucentMaterial.dispose();
      cutoutMaterial.dispose();
      atlas.texture.dispose();

      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [config, isCreative, persistCurrentWorld, player, showToast, syncInventoryUi]);

  // ============================================================================
  // MULTI-TOUCH VIRTUAL JOYSTICK & CAMERA LOOK/MINE/PLACE HANDLERS (PART 11.2)
  // ============================================================================
  const handleJoyPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    if (movePointerIdRef.current !== null) return;
    movePointerIdRef.current = e.pointerId;
    e.currentTarget.setPointerCapture(e.pointerId);
    const rect = e.currentTarget.getBoundingClientRect();
    joyOriginRef.current = {
      x: rect.left + rect.width * 0.5,
      y: rect.top + rect.height * 0.5,
    };
    setJoyNubOffset({ x: 0, y: 0, active: true });
  };

  const handleJoyPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    if (e.pointerId !== movePointerIdRef.current) return;
    const maxR = 46;
    const dx = e.clientX - joyOriginRef.current.x;
    const dy = e.clientY - joyOriginRef.current.y;
    const dist = Math.hypot(dx, dy);
    const clampedDist = Math.min(maxR, dist);
    const angle = Math.atan2(dy, dx);
    const nx = Math.cos(angle) * clampedDist;
    const ny = Math.sin(angle) * clampedDist;

    setJoyNubOffset({ x: nx, y: ny, active: true });
    inputRef.current.joyX = nx / maxR;
    inputRef.current.joyY = ny / maxR;
  };

  const handleJoyPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    if (e.pointerId !== movePointerIdRef.current) return;
    movePointerIdRef.current = null;
    inputRef.current.joyX = 0;
    inputRef.current.joyY = 0;
    setJoyNubOffset({ x: 0, y: 0, active: false });
  };

  // Right Screen Touch Zone: Drag = Camera Look, Quick Tap (<180ms & <10px) = Place/Interact, Hold (>=180ms) = Mine
  const holdMineTimeoutRef = useRef<number | null>(null);

  const handleLookPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse') return; // Mouse uses pointerLock handlers
    if (lookPointerIdRef.current !== null) return;
    lookPointerIdRef.current = e.pointerId;
    e.currentTarget.setPointerCapture(e.pointerId);
    lookStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      time: performance.now(),
      moved: false,
    };
    lookLastRef.current = { x: e.clientX, y: e.clientY };

    if (holdMineTimeoutRef.current) window.clearTimeout(holdMineTimeoutRef.current);
    holdMineTimeoutRef.current = window.setTimeout(() => {
      if (lookPointerIdRef.current === e.pointerId && !lookStartRef.current.moved) {
        inputRef.current.miningHeld = true;
      }
    }, 180);
  };

  const handleLookPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== lookPointerIdRef.current) return;
    const dx = e.clientX - lookLastRef.current.x;
    const dy = e.clientY - lookLastRef.current.y;
    lookLastRef.current = { x: e.clientX, y: e.clientY };

    if (
      Math.hypot(
        e.clientX - lookStartRef.current.x,
        e.clientY - lookStartRef.current.y
      ) > 10
    ) {
      lookStartRef.current.moved = true;
      inputRef.current.miningHeld = false;
    }

    const sens = 0.0052 * settingsRef.current.touchSensitivity;
    playerPhysRef.current.yaw -= dx * sens;
    playerPhysRef.current.pitch = Math.max(
      -Math.PI / 2 + 0.02,
      Math.min(Math.PI / 2 - 0.02, playerPhysRef.current.pitch - dy * sens)
    );
  };

  const handleLookPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== lookPointerIdRef.current) return;
    if (holdMineTimeoutRef.current) {
      window.clearTimeout(holdMineTimeoutRef.current);
      holdMineTimeoutRef.current = null;
    }
    const elapsed = performance.now() - lookStartRef.current.time;
    const wasQuickTap = !lookStartRef.current.moved && elapsed < 180;
    inputRef.current.miningHeld = false;
    lookPointerIdRef.current = null;

    if (wasQuickTap) {
      engineActionsRef.current.performSecondaryPlaceOrInteract();
    }
  };

  const handleExitGame = () => {
    persistCurrentWorld();
    onExitToLibrary();
  };

  const handleRespawn = () => {
    hpRef.current = 20;
    hungerRef.current = 20;
    setHp(20);
    setHunger(20);
    playerPhysRef.current.x = spawnPointRef.current.x;
    playerPhysRef.current.y = spawnPointRef.current.y + 0.5;
    playerPhysRef.current.z = spawnPointRef.current.z;
    playerPhysRef.current.vx = 0;
    playerPhysRef.current.vy = 0;
    playerPhysRef.current.vz = 0;
    setScreenMode('playing');
  };

  // Helper to render a single ItemSlot button
  const renderItemSlot = (
    stack: ItemStack | null,
    onClick: () => void,
    isActive = false,
    placeholderLabel?: string
  ) => {
    const def = stack ? ITEM_REGISTRY[stack.itemId] : undefined;
    const durRatio =
      stack && def?.maxDurability && stack.durability !== undefined
        ? Math.max(0, Math.min(1, stack.durability / def.maxDurability))
        : null;

    return (
      <button
        type="button"
        onClick={onClick}
        title={def ? `${def.nameAr} (${def.nameEn})` : placeholderLabel}
        className={`relative w-11 h-11 sm:w-12 sm:h-12 flex items-center justify-center shrink-0 select-none ${
          isActive ? 'mc-slot-active' : 'mc-slot'
        }`}
      >
        {stack ? (
          <>
            <img
              src={getItemIconDataUrl(stack.itemId)}
              alt={def?.nameAr}
              className="w-8 h-8 pixelated pointer-events-none"
            />
            {stack.count > 1 && (
              <span className="absolute bottom-0.5 right-1 font-mono font-black text-[11px] text-white drop-shadow-[0_1px_1px_#000]">
                {stack.count}
              </span>
            )}
            {durRatio !== null && durRatio < 1 && (
              <div className="absolute bottom-1 left-1 right-1 h-1 bg-slate-900">
                <div
                  className="h-full"
                  style={{
                    width: `${durRatio * 100}%`,
                    backgroundColor:
                      durRatio > 0.5 ? '#22C55E' : durRatio > 0.25 ? '#FACC15' : '#EF4444',
                  }}
                />
              </div>
            )}
          </>
        ) : (
          placeholderLabel && (
            <span className="text-[9px] font-bold text-slate-700/70">{placeholderLabel}</span>
          )
        )}
      </button>
    );
  };

  // Active Furnace & Chest references for modals
  const activeFurnace = activeFurnaceKey ? furnacesRef.current.get(activeFurnaceKey) ?? null : null;
  const activeChest = activeChestKey ? chestsRef.current.get(activeChestKey) ?? null : null;

  const filteredRecipes =
    recipeCategory === 'all'
      ? CRAFTING_RECIPES
      : CRAFTING_RECIPES.filter((r) => r.category === recipeCategory);

  const hasTableOpen = activeModal === 'crafting_table';
  const currentCraftGrid = hasTableOpen ? craftGrid3x3 : craftGrid2x2;
  const matchedGridRecipe = matchCraftingGrid(currentCraftGrid, hasTableOpen ? 3 : 2);

  const handleCraftFromGrid = () => {
    if (!matchedGridRecipe) return;
    if (executeOneTapCraft(invRef.current, matchedGridRecipe, hasTableOpen)) {
      if (hasTableOpen) setCraftGrid3x3(new Array(9).fill(null));
      else setCraftGrid2x2([null, null, null, null]);
      syncInventoryUi();
      showToast(`✨ تم تصنيع ${matchedGridRecipe.nameAr}`);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 h-[100dvh] w-screen overflow-hidden select-none touch-none bg-sky-400"
      dir="rtl"
    >
      {/* 3D WebGL Viewport Mount */}
      <div ref={mountRef} className="absolute inset-0 w-full h-full" />

      {/* Right-Screen Touch Look / Tap-to-Place / Hold-to-Mine Zone */}
      {screenMode === 'playing' && activeModal === null && (
        <div
          onPointerDown={handleLookPointerDown}
          onPointerMove={handleLookPointerMove}
          onPointerUp={handleLookPointerUp}
          onPointerCancel={handleLookPointerUp}
          className="absolute inset-0 z-10"
        />
      )}

      {/* Center Pixel Crosshair */}
      {screenMode === 'playing' && activeModal === null && (
        <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center">
          <div className="relative w-5 h-5 flex items-center justify-center">
            <div className="w-4 h-0.5 bg-white/90 shadow-[0_0_2px_#000]" />
            <div className="absolute w-0.5 h-4 bg-white/90 shadow-[0_0_2px_#000]" />
          </div>
        </div>
      )}

      {/* Floating Notification Toast */}
      {toastMsg && (
        <div className="pointer-events-none absolute top-20 left-1/2 -translate-x-1/2 z-40 px-4 py-1.5 rounded-xl bg-slate-900/85 text-white font-extrabold text-xs sm:text-sm border-2 border-[#FACC15] shadow-lg">
          {toastMsg}
        </div>
      )}

      {/* ====================================================================
          TOP HUD BAR (PART 11.2): Pause, Day/Time, XYZ, Telegram Player, Hearts/Hunger/Armor
         ==================================================================== */}
      {screenMode === 'playing' && (
        <div className="pointer-events-none absolute top-0 inset-x-0 z-30 p-2.5 sm:p-3 flex flex-col gap-2">
          <div className="flex items-start justify-between gap-2">
            {/* Left/Right Controls: Pause + Title Screen + Multiplayer Room Pill */}
            <div className="pointer-events-auto flex items-center gap-2">
              <button
                type="button"
                onClick={() => setScreenMode('paused')}
                aria-label="إيقاف مؤقت"
                className="mc-stone-btn w-10 h-10 rounded-xl flex items-center justify-center text-white"
              >
                <Pause className="w-5 h-5" />
              </button>

              <button
                type="button"
                onClick={() => setActiveModal('settings')}
                aria-label="الإعدادات"
                className="mc-stone-btn w-10 h-10 rounded-xl flex items-center justify-center text-white"
              >
                <Settings className="w-5 h-5" />
              </button>

              {config.isMultiplayer && config.roomCode && (
                <button
                  type="button"
                  onClick={() => setActiveModal('multiplayer')}
                  className="px-3 py-2 rounded-xl bg-[#2DC4F6] text-white font-black text-xs border-2 border-[#1E293B] shadow-[0_3px_0_#1E293B] flex items-center gap-1.5"
                >
                  <Users className="w-4 h-4" />
                  <span>غرفة {config.roomCode}</span>
                  <span className="px-1.5 py-0.2 bg-white text-[#1E293B] rounded-md">
                    {onlinePeersCount}/4
                  </span>
                </button>
              )}
            </div>

            {/* Center Telemetry: Day/Time & XYZ Coordinates */}
            <div className="flex flex-col items-center gap-1">
              <div className="px-3 py-1 rounded-xl bg-slate-900/75 text-white border border-white/20 text-[11px] sm:text-xs font-extrabold flex items-center gap-2">
                {isNightHud ? (
                  <Moon className="w-3.5 h-3.5 text-indigo-300" />
                ) : (
                  <Sun className="w-3.5 h-3.5 text-amber-300" />
                )}
                <span>يوم {dayCount}</span>
                <span className="text-slate-400">|</span>
                <span className="font-mono" dir="ltr">
                  XYZ: {coords.x}, {coords.y}, {coords.z}
                </span>
              </div>

              {/* Survival Hearts, Hunger & Armor Bars */}
              {!isCreative ? (
                <div className="flex flex-wrap items-center justify-center gap-2 bg-slate-900/65 px-2.5 py-1 rounded-xl border border-white/15">
                  {/* 10 Hearts */}
                  <div className="flex items-center gap-0.5" title={`الصحة: ${hp}/20`}>
                    {Array.from({ length: 10 }).map((_, i) => {
                      const val = hp - i * 2;
                      return (
                        <span
                          key={i}
                          className={`text-xs leading-none ${
                            val >= 2
                              ? 'opacity-100 scale-100'
                              : val === 1
                              ? 'opacity-65 scale-90'
                              : 'opacity-20 grayscale'
                          }`}
                        >
                          ❤️
                        </span>
                      );
                    })}
                  </div>

                  {/* 10 Hunger */}
                  <div className="flex items-center gap-0.5" title={`الجوع: ${hunger}/20`}>
                    {Array.from({ length: 10 }).map((_, i) => {
                      const val = hunger - i * 2;
                      return (
                        <span
                          key={i}
                          className={`text-xs leading-none ${
                            val >= 2
                              ? 'opacity-100'
                              : val === 1
                              ? 'opacity-65'
                              : 'opacity-20 grayscale'
                          }`}
                        >
                          🍖
                        </span>
                      );
                    })}
                  </div>

                  {/* Armor Bar if equipped */}
                  {armorPts > 0 && (
                    <div className="flex items-center gap-0.5" title={`الدرع: ${armorPts}/20`}>
                      {Array.from({ length: Math.ceil(armorPts / 2) }).map((_, i) => (
                        <span key={i} className="text-xs leading-none">
                          🛡️
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              ) : (
                <div className="px-3 py-0.5 rounded-full bg-[#FACC15] text-[#1E293B] border border-[#1E293B] text-[11px] font-black">
                  ✨ وضع الإبداع (Creative ∞) {isFlyingHud ? '• 🕊️ طيران نشط' : ''}
                </div>
              )}
            </div>

            {/* Telegram Authenticated Profile Badge */}
            <div className="hidden sm:flex items-center gap-2 bg-slate-900/75 text-white px-2.5 py-1.5 rounded-xl border border-white/20">
              <div className="w-6 h-6 rounded-full bg-[#2DC4F6] flex items-center justify-center font-black text-xs text-slate-900">
                {player.first_name.charAt(0)}
              </div>
              <span className="text-xs font-extrabold">{player.first_name}</span>
            </div>
          </div>
        </div>
      )}

      {/* ====================================================================
          BOTTOM CONTROLS: Left Virtual Thumbstick + Center 9-Slot Hotbar + Right Action Buttons
         ==================================================================== */}
      {screenMode === 'playing' && activeModal === null && (
        <>
          {/* Left Bottom Virtual Thumbstick (movePointerId) */}
          <div
            onPointerDown={handleJoyPointerDown}
            onPointerMove={handleJoyPointerMove}
            onPointerUp={handleJoyPointerUp}
            onPointerCancel={handleJoyPointerUp}
            className="absolute bottom-20 left-4 sm:bottom-8 sm:left-8 z-30 w-28 h-28 rounded-full bg-slate-900/35 border-2 border-white/35 backdrop-blur-[2px] flex items-center justify-center touch-none"
          >
            <div
              style={{
                transform: `translate3d(${joyNubOffset.x}px, ${joyNubOffset.y}px, 0)`,
              }}
              className={`w-12 h-12 rounded-full border-2 border-[#1E293B] shadow-md transition-colors ${
                Math.hypot(joyNubOffset.x, joyNubOffset.y) > 36
                  ? 'bg-[#FACC15]'
                  : 'bg-white/85'
              }`}
            />
          </div>

          {/* Bottom-Right Action Cluster: Jump, Crouch/Edge-Lock, Attack/Mine */}
          <div className="absolute bottom-20 right-4 sm:bottom-8 sm:right-8 z-30 flex flex-col items-end gap-2.5">
            <div className="flex items-center gap-2.5">
              {/* Dedicated Attack / Mine Button */}
              <button
                type="button"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  inputRef.current.miningHeld = true;
                  engineActionsRef.current.performPrimaryTapAction();
                }}
                onPointerUp={(e) => {
                  e.stopPropagation();
                  inputRef.current.miningHeld = false;
                }}
                onPointerCancel={() => {
                  inputRef.current.miningHeld = false;
                }}
                className="mc-stone-btn w-14 h-14 rounded-2xl flex flex-col items-center justify-center text-white active:scale-95"
              >
                <Sword className="w-5 h-5 text-[#FACC15]" />
                <span className="text-[10px] font-black mt-0.5">هجوم/كسر</span>
              </button>

              {/* Crouch / Edge-Lock / Fly Down */}
              <button
                type="button"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  inputRef.current.crouchHeld = true;
                }}
                onPointerUp={(e) => {
                  e.stopPropagation();
                  inputRef.current.crouchHeld = false;
                }}
                onPointerCancel={() => {
                  inputRef.current.crouchHeld = false;
                }}
                className="mc-stone-btn w-14 h-14 rounded-2xl flex flex-col items-center justify-center text-white active:scale-95"
              >
                <ArrowDown className="w-5 h-5 text-sky-300" />
                <span className="text-[10px] font-black mt-0.5">تسلل</span>
              </button>
            </div>

            {/* Jump / Swim / Creative Double-Tap Fly */}
            <button
              type="button"
              onPointerDown={(e) => {
                e.stopPropagation();
                if (isCreative) {
                  const nowT = performance.now();
                  if (nowT - lastJumpTapTimeRef.current < 300) {
                    playerPhysRef.current.isFlying = !playerPhysRef.current.isFlying;
                    setIsFlyingHud(playerPhysRef.current.isFlying);
                  }
                  lastJumpTapTimeRef.current = nowT;
                }
                inputRef.current.jumpHeld = true;
              }}
              onPointerUp={(e) => {
                e.stopPropagation();
                inputRef.current.jumpHeld = false;
              }}
              onPointerCancel={() => {
                inputRef.current.jumpHeld = false;
              }}
              className="mc-green-btn w-28 h-14 rounded-2xl flex items-center justify-center gap-1.5 text-white font-black text-sm"
            >
              <ArrowUp className="w-5 h-5" />
              <span>قفز</span>
            </button>
          </div>

          {/* Bottom Center: 9-Slot Pixel Hotbar + [ ... ] Inventory/Crafting Button */}
          <div
            key={invVersion}
            className="absolute bottom-2.5 left-1/2 -translate-x-1/2 z-30 flex items-center gap-1 bg-slate-900/75 p-1.5 rounded-2xl border-2 border-[#1E293B] shadow-xl max-w-[98vw] overflow-x-auto"
          >
            {invRef.current.hotbar.map((stack, idx) => (
              <React.Fragment key={idx}>
                {renderItemSlot(
                  stack,
                  () => {
                    invRef.current.selectedSlot = idx;
                    syncInventoryUi();
                  },
                  invRef.current.selectedSlot === idx
                )}
              </React.Fragment>
            ))}

            {/* [ ... ] Open Full Inventory & Crafting Button */}
            <button
              type="button"
              onClick={() => setActiveModal('inventory')}
              title="الحقيبة والصياغة"
              className="mc-stone-btn w-11 h-11 sm:w-12 sm:h-12 rounded-xl flex items-center justify-center text-white font-black text-base shrink-0"
            >
              •••
            </button>
          </div>
        </>
      )}

      {/* ====================================================================
          INVENTORY & 2x2 / 3x3 CRAFTING + ONE-TAP RECIPE BOOK MODAL (PART 8)
         ==================================================================== */}
      {(activeModal === 'inventory' || activeModal === 'crafting_table') && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/75 backdrop-blur-sm p-2 sm:p-4">
          <div className="mc-panel w-full max-w-4xl max-h-[92dvh] rounded-2xl p-3 sm:p-5 flex flex-col gap-3 overflow-hidden text-[#1E293B]">
            <div className="flex items-center justify-between border-b-2 border-slate-500 pb-2">
              <div className="flex items-center gap-2 font-black text-base sm:text-lg">
                <Hammer className="w-5 h-5 text-amber-800" />
                <span>
                  {hasTableOpen
                    ? 'طاولة الصياغة (3×3) وكتاب الوصفات'
                    : 'الحقيبة والصياغة السريعة (2×2)'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                className="mc-stone-btn px-3 py-1 rounded-xl text-white font-black text-xs flex items-center gap-1"
              >
                <X className="w-4 h-4" />
                <span>إغلاق</span>
              </button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 overflow-y-auto pr-1">
              {/* Left Column: Mobile-Friendly One-Tap Recipe Book */}
              <div className="bg-[#b0b0b0] p-3 rounded-xl border-2 border-[#555555] flex flex-col gap-2.5">
                <div className="flex items-center justify-between">
                  <span className="font-black text-sm">📖 كتاب الوصفات (لمسة واحدة للصنع)</span>
                  <span className="text-[11px] font-bold text-emerald-900 bg-emerald-200 px-2 py-0.5 rounded-md border border-emerald-700">
                    الأخضر = جاهز للصنع
                  </span>
                </div>

                {/* Category Filter */}
                <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                  {(
                    [
                      { id: 'all', label: 'الكل' },
                      { id: 'basics', label: 'أساسيات' },
                      { id: 'tools', label: 'أدوات' },
                      { id: 'weapons', label: 'أسلحة' },
                      { id: 'armor', label: 'دروع' },
                      { id: 'blocks', label: 'بلوكات' },
                    ] as const
                  ).map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setRecipeCategory(c.id)}
                      className={`px-2.5 py-1 rounded-lg text-xs font-extrabold border border-[#1E293B] whitespace-nowrap ${
                        recipeCategory === c.id
                          ? 'bg-[#2DC4F6] text-white'
                          : 'bg-white/80 text-[#1E293B]'
                      }`}
                    >
                      {c.label}
                    </button>
                  ))}
                </div>

                {/* Recipes List */}
                <div className="space-y-1.5 max-h-64 overflow-y-auto pr-1">
                  {filteredRecipes.map((rec: CraftingRecipe) => {
                    const craftable = canCraftRecipe(invRef.current, rec, hasTableOpen);
                    const needsTableWarning = rec.requiresTable && !hasTableOpen;
                    return (
                      <button
                        key={rec.id}
                        type="button"
                        disabled={!craftable}
                        onClick={() => {
                          if (executeOneTapCraft(invRef.current, rec, hasTableOpen)) {
                            syncInventoryUi();
                            showToast(`✨ تم تصنيع ${rec.nameAr}`);
                          }
                        }}
                        className={`w-full flex items-center justify-between p-2 rounded-xl border-2 text-right transition-all ${
                          craftable
                            ? 'bg-[#22C55E]/25 border-[#15803D] hover:bg-[#22C55E]/40 cursor-pointer'
                            : 'bg-slate-300/60 border-slate-500/50 opacity-65 cursor-not-allowed'
                        }`}
                      >
                        <div className="flex items-center gap-2.5">
                          <img
                            src={getItemIconDataUrl(rec.output.itemId)}
                            alt={rec.nameAr}
                            className="w-8 h-8 pixelated bg-slate-700/20 rounded p-0.5"
                          />
                          <div>
                            <div className="font-black text-xs text-[#1E293B]">{rec.nameAr}</div>
                            <div className="text-[10px] font-bold text-slate-700">
                              المكونات:{' '}
                              {rec.ingredients
                                .map((ing) => `${ITEM_REGISTRY[ing.itemId].nameAr} ×${ing.count}`)
                                .join(' + ')}
                            </div>
                          </div>
                        </div>

                        <div className="shrink-0">
                          {needsTableWarning ? (
                            <span className="text-[10px] font-extrabold px-2 py-0.5 rounded bg-amber-200 border border-amber-700 text-amber-950">
                              يتطلب طاولة 3×3
                            </span>
                          ) : craftable ? (
                            <span className="text-[11px] font-black px-2.5 py-1 rounded-lg bg-[#22C55E] text-white border border-[#1E293B]">
                              اصنع ×{rec.output.count}
                            </span>
                          ) : (
                            <span className="text-[10px] font-bold text-slate-600">نقص موارد</span>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Right Column: Armor + Crafting Grid + 27-Slot Backpack + 9-Slot Hotbar */}
              <div className="space-y-3">
                {/* Armor & Manual Crafting Grid */}
                <div className="flex flex-wrap items-center justify-between gap-3 bg-[#b0b0b0] p-3 rounded-xl border-2 border-[#555555]">
                  {/* 4 Armor Slots */}
                  <div>
                    <div className="text-[11px] font-black mb-1">🛡️ الدروع ({armorPts}/20)</div>
                    <div className="flex gap-1">
                      {(
                        [
                          { slot: 'helmet', label: 'خوذة' },
                          { slot: 'chestplate', label: 'صدر' },
                          { slot: 'leggings', label: 'بنطال' },
                          { slot: 'boots', label: 'حذاء' },
                        ] as { slot: ArmorSlotType; label: string }[]
                      ).map((a) => (
                        <React.Fragment key={a.slot}>
                          {renderItemSlot(
                            invRef.current.armor[a.slot],
                            () => {
                              const cur = invRef.current.armor[a.slot];
                              if (cur) {
                                addItemToInventory(invRef.current, cur.itemId, 1, cur.durability);
                                invRef.current.armor[a.slot] = null;
                                syncInventoryUi();
                              }
                            },
                            false,
                            a.label
                          )}
                        </React.Fragment>
                      ))}
                    </div>
                  </div>

                  {/* 2x2 or 3x3 Manual Crafting Grid */}
                  <div className="flex items-center gap-2">
                    <div
                      className={`grid gap-1 ${
                        hasTableOpen ? 'grid-cols-3' : 'grid-cols-2'
                      }`}
                    >
                      {currentCraftGrid.map((cellItemId, idx) => (
                        <React.Fragment key={idx}>
                          {renderItemSlot(
                            cellItemId ? { itemId: cellItemId, count: 1 } : null,
                            () => {
                              if (cellItemId) {
                                addItemToInventory(invRef.current, cellItemId, 1);
                                const copy = [...currentCraftGrid];
                                copy[idx] = null;
                                if (hasTableOpen) setCraftGrid3x3(copy);
                                else setCraftGrid2x2(copy);
                                syncInventoryUi();
                              }
                            }
                          )}
                        </React.Fragment>
                      ))}
                    </div>
                    <span className="font-black text-lg">⬅️</span>
                    {renderItemSlot(
                      matchedGridRecipe
                        ? {
                            itemId: matchedGridRecipe.output.itemId,
                            count: matchedGridRecipe.output.count,
                          }
                        : null,
                      handleCraftFromGrid,
                      Boolean(matchedGridRecipe),
                      'الناتج'
                    )}
                  </div>
                </div>

                {/* 27-Slot Backpack */}
                <div>
                  <div className="text-xs font-black mb-1">
                    🎒 الحقيبة (اضغط لنقل العنصر للشريط السريع أو ارتداء الدرع)
                  </div>
                  <div className="grid grid-cols-9 gap-1">
                    {invRef.current.backpack.map((stack, idx) => (
                      <React.Fragment key={idx}>
                        {renderItemSlot(stack, () => {
                          if (!stack) return;
                          const def = ITEM_REGISTRY[stack.itemId];
                          if (def?.armorSlot) {
                            const prev = invRef.current.armor[def.armorSlot];
                            invRef.current.armor[def.armorSlot] = stack;
                            invRef.current.backpack[idx] = prev;
                          } else {
                            // Swap with selected hotbar slot
                            const prevHot = invRef.current.hotbar[invRef.current.selectedSlot];
                            invRef.current.hotbar[invRef.current.selectedSlot] = stack;
                            invRef.current.backpack[idx] = prevHot;
                          }
                          syncInventoryUi();
                        })}
                      </React.Fragment>
                    ))}
                  </div>
                </div>

                {/* 9-Slot Hotbar */}
                <div>
                  <div className="text-xs font-black mb-1">⚡ الشريط السريع (Hotbar)</div>
                  <div className="grid grid-cols-9 gap-1">
                    {invRef.current.hotbar.map((stack, idx) => (
                      <React.Fragment key={idx}>
                        {renderItemSlot(
                          stack,
                          () => {
                            invRef.current.selectedSlot = idx;
                            syncInventoryUi();
                          },
                          invRef.current.selectedSlot === idx
                        )}
                      </React.Fragment>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ====================================================================
          FURNACE SMELTING MODAL (PART 8.1)
         ==================================================================== */}
      {activeModal === 'furnace' && activeFurnace && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/75 p-4">
          <div className="mc-panel w-full max-w-md rounded-2xl p-4 space-y-4 text-[#1E293B]">
            <div className="flex items-center justify-between border-b-2 border-slate-500 pb-2">
              <div className="flex items-center gap-2 font-black text-base">
                <Flame className="w-5 h-5 text-orange-600" />
                <span>فرن الصهر (Furnace)</span>
              </div>
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                className="mc-stone-btn px-3 py-1 rounded-xl text-white font-black text-xs"
              >
                إغلاق
              </button>
            </div>

            <div className="flex items-center justify-around bg-[#b0b0b0] p-4 rounded-xl border-2 border-[#555555]">
              <div className="flex flex-col items-center gap-2">
                <span className="text-[11px] font-black">الخام / الطعام</span>
                {renderItemSlot(
                  activeFurnace.inputSlot,
                  () => {
                    if (activeFurnace.inputSlot) {
                      addItemToInventory(
                        invRef.current,
                        activeFurnace.inputSlot.itemId,
                        activeFurnace.inputSlot.count
                      );
                      activeFurnace.inputSlot = null;
                      syncInventoryUi();
                      setContainerVersion((v) => v + 1);
                    }
                  },
                  false,
                  'خام'
                )}

                <span className="text-lg">
                  {activeFurnace.burnTimeRemaining > 0 ? '🔥' : '🕯️'}
                </span>

                <span className="text-[11px] font-black">الوقود (فحم/خشب)</span>
                {renderItemSlot(
                  activeFurnace.fuelSlot,
                  () => {
                    if (activeFurnace.fuelSlot) {
                      addItemToInventory(
                        invRef.current,
                        activeFurnace.fuelSlot.itemId,
                        activeFurnace.fuelSlot.count
                      );
                      activeFurnace.fuelSlot = null;
                      syncInventoryUi();
                      setContainerVersion((v) => v + 1);
                    }
                  },
                  false,
                  'وقود'
                )}
              </div>

              <div className="flex flex-col items-center gap-1">
                <div className="w-20 h-3 bg-slate-700 rounded-full overflow-hidden border border-[#1E293B]">
                  <div
                    className="h-full bg-emerald-500 transition-all"
                    style={{
                      width: `${Math.min(
                        100,
                        (activeFurnace.cookProgress / FURNACE_COOK_DURATION) * 100
                      )}%`,
                    }}
                  />
                </div>
                <span className="text-[11px] font-extrabold">
                  {Math.round((activeFurnace.cookProgress / FURNACE_COOK_DURATION) * 100)}%
                </span>
              </div>

              <div className="flex flex-col items-center gap-2">
                <span className="text-[11px] font-black">الناتج الجاهز</span>
                {renderItemSlot(
                  activeFurnace.outputSlot,
                  () => {
                    if (activeFurnace.outputSlot) {
                      addItemToInventory(
                        invRef.current,
                        activeFurnace.outputSlot.itemId,
                        activeFurnace.outputSlot.count
                      );
                      activeFurnace.outputSlot = null;
                      audioEngine.playPickupPop();
                      syncInventoryUi();
                      setContainerVersion((v) => v + 1);
                    }
                  },
                  Boolean(activeFurnace.outputSlot),
                  'الناتج'
                )}
              </div>
            </div>

            {/* Tap item from Hotbar to insert into Furnace */}
            <div>
              <div className="text-xs font-black mb-1">
                اضغط على عنصر من شريطك لإضافته إلى الفرن:
              </div>
              <div className="grid grid-cols-9 gap-1">
                {invRef.current.hotbar.map((stack, idx) => (
                  <React.Fragment key={idx}>
                    {renderItemSlot(stack, () => {
                      if (!stack) return;
                      const def = ITEM_REGISTRY[stack.itemId];
                      if (def?.smeltResult && !activeFurnace.inputSlot) {
                        activeFurnace.inputSlot = { ...stack };
                        invRef.current.hotbar[idx] = null;
                        syncInventoryUi();
                        setContainerVersion((v) => v + 1);
                      } else if (def?.fuelTicks && !activeFurnace.fuelSlot) {
                        activeFurnace.fuelSlot = { ...stack };
                        invRef.current.hotbar[idx] = null;
                        syncInventoryUi();
                        setContainerVersion((v) => v + 1);
                      } else {
                        showToast('ضع خام الحديد/الذهب أو اللحم النيء + فحم أو خشب');
                      }
                    })}
                  </React.Fragment>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ====================================================================
          CHEST 27-SLOT STORAGE MODAL
         ==================================================================== */}
      {activeModal === 'chest' && activeChest && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/75 p-4">
          <div className="mc-panel w-full max-w-xl rounded-2xl p-4 space-y-3 text-[#1E293B]">
            <div className="flex items-center justify-between border-b-2 border-slate-500 pb-2">
              <div className="flex items-center gap-2 font-black text-base">
                <Package className="w-5 h-5 text-amber-800" />
                <span>صندوق التخزين (27 خانة)</span>
              </div>
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                className="mc-stone-btn px-3 py-1 rounded-xl text-white font-black text-xs"
              >
                إغلاق
              </button>
            </div>

            <div className="grid grid-cols-9 gap-1 bg-[#b0b0b0] p-2 rounded-xl border-2 border-[#555555]">
              {activeChest.slots.map((stack, idx) => (
                <React.Fragment key={idx}>
                  {renderItemSlot(stack, () => {
                    if (stack) {
                      addItemToInventory(invRef.current, stack.itemId, stack.count, stack.durability);
                      activeChest.slots[idx] = null;
                      syncInventoryUi();
                      setContainerVersion((v) => v + 1);
                    }
                  })}
                </React.Fragment>
              ))}
            </div>

            <div>
              <div className="text-xs font-black mb-1">اضغط على عنصر من شريطك لحفظه في الصندوق:</div>
              <div className="grid grid-cols-9 gap-1">
                {invRef.current.hotbar.map((stack, idx) => (
                  <React.Fragment key={idx}>
                    {renderItemSlot(stack, () => {
                      if (!stack) return;
                      const emptyIdx = activeChest.slots.findIndex((s) => s === null);
                      if (emptyIdx !== -1) {
                        activeChest.slots[emptyIdx] = stack;
                        invRef.current.hotbar[idx] = null;
                        syncInventoryUi();
                        setContainerVersion((v) => v + 1);
                      }
                    })}
                  </React.Fragment>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ====================================================================
          SETTINGS DRAWER MODAL (PART 11.3)
         ==================================================================== */}
      {activeModal === 'settings' && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/75 p-4">
          <div className="mc-panel w-full max-w-md rounded-2xl p-5 space-y-4 text-[#1E293B]">
            <div className="flex items-center justify-between border-b-2 border-slate-500 pb-2">
              <div className="flex items-center gap-2 font-black text-base">
                <Settings className="w-5 h-5" />
                <span>إعدادات المحرك والتحكم</span>
              </div>
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                className="mc-stone-btn px-3 py-1 rounded-xl text-white font-black text-xs"
              >
                حفظ وإغلاق
              </button>
            </div>

            <div className="space-y-3 text-xs font-extrabold">
              <div>
                <div className="flex justify-between mb-1">
                  <span>مدى الرؤية (Render Distance):</span>
                  <span>{settings.renderDistanceChunks} Chunks</span>
                </div>
                <input
                  type="range"
                  min={3}
                  max={8}
                  value={settings.renderDistanceChunks}
                  onChange={(e) =>
                    setSettings((s) => ({ ...s, renderDistanceChunks: Number(e.target.value) }))
                  }
                  className="w-full"
                />
              </div>

              <div>
                <div className="flex justify-between mb-1">
                  <span>حساسية الكاميرا (Touch Sensitivity):</span>
                  <span>{settings.touchSensitivity.toFixed(1)}x</span>
                </div>
                <input
                  type="range"
                  min={0.3}
                  max={2.0}
                  step={0.1}
                  value={settings.touchSensitivity}
                  onChange={(e) =>
                    setSettings((s) => ({ ...s, touchSensitivity: Number(e.target.value) }))
                  }
                  className="w-full"
                />
              </div>

              <div>
                <div className="flex justify-between mb-1">
                  <span>زاوية الرؤية (FOV):</span>
                  <span>{settings.fov}°</span>
                </div>
                <input
                  type="range"
                  min={60}
                  max={95}
                  value={settings.fov}
                  onChange={(e) => setSettings((s) => ({ ...s, fov: Number(e.target.value) }))}
                  className="w-full"
                />
              </div>

              <div>
                <div className="flex justify-between mb-1">
                  <span>مستوى الصوت (Audio Volume):</span>
                  <span>{Math.round(settings.audioVolume * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={settings.audioVolume}
                  onChange={(e) =>
                    setSettings((s) => ({ ...s, audioVolume: Number(e.target.value) }))
                  }
                  className="w-full"
                />
              </div>

              <div className="flex items-center justify-between pt-1">
                <span>القفز التلقائي فوق البلوكات (Auto-Jump):</span>
                <button
                  type="button"
                  onClick={() => setSettings((s) => ({ ...s, autoJump: !s.autoJump }))}
                  className={`px-3 py-1 rounded-xl border-2 border-[#1E293B] font-black ${
                    settings.autoJump ? 'bg-[#22C55E] text-white' : 'bg-slate-300'
                  }`}
                >
                  {settings.autoJump ? 'مفعّل' : 'متوقف'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ====================================================================
          MULTIPLAYER ROOM INVITE MODAL
         ==================================================================== */}
      {activeModal === 'multiplayer' && config.roomCode && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/75 p-4">
          <div className="bg-white border-2 border-[#1E293B] rounded-2xl p-5 w-full max-w-md shadow-[0_6px_0_#1E293B] space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-black text-base text-[#1E293B]">
                غرفة اللعب الجماعي ({config.roomCode})
              </h3>
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                className="p-1.5 rounded-lg bg-slate-100 border border-[#1E293B]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs font-bold text-slate-600">
              شارك رابط الغرفة مع أصدقائك في تيليجرام أو افتحه في نافذة ثانية للعب معاً في نفس العالم مباشرة:
            </p>
            <div className="flex items-center gap-2">
              <input
                type="text"
                readOnly
                value={buildDirectWebRoomUrl(config.roomCode)}
                dir="ltr"
                className="flex-1 px-3 py-2 rounded-xl bg-slate-100 border-2 border-[#1E293B] text-xs font-mono"
              />
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(buildDirectWebRoomUrl(config.roomCode!));
                  setCopiedInvite(true);
                  setTimeout(() => setCopiedInvite(false), 2000);
                }}
                className="px-3.5 py-2 rounded-xl bg-[#FACC15] border-2 border-[#1E293B] font-black text-xs flex items-center gap-1"
              >
                {copiedInvite ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                <span>{copiedInvite ? 'تم النسخ' : 'نسخ'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ====================================================================
          PAUSE MENU / IN-GAME TITLE OVERLAY WITH "خروج للمكتبة" (SECTION 0.5 & 11.1)
         ==================================================================== */}
      {(screenMode === 'paused' || screenMode === 'title') && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/65 backdrop-blur-sm p-4">
          <div className="w-full max-w-sm bg-white/95 border-2 border-[#1E293B] rounded-3xl p-6 shadow-[0_8px_0_#1E293B] text-center space-y-4">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#2DC4F6] text-white text-xs font-black border-2 border-[#1E293B]">
              <Sparkles className="w-3.5 h-3.5" />
              <span>ألعاب شهد • SHAHAD GAMES</span>
            </div>

            <div>
              <h2 className="font-pixel text-2xl text-[#1E293B] tracking-wider">MINECRAFT</h2>
              <p className="font-black text-sm text-slate-600 mt-1">
                {config.worldName} • بذرة #{config.seed}
              </p>
            </div>

            <div className="space-y-2.5 pt-1">
              <button
                type="button"
                onClick={() => setScreenMode('playing')}
                className="mc-green-btn w-full py-3 rounded-2xl text-white font-black text-base flex items-center justify-center gap-2"
              >
                <Play className="w-5 h-5 fill-white" />
                <span>{screenMode === 'title' ? 'العب الآن' : 'متابعة اللعب'}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setScreenMode('playing');
                  setActiveModal('settings');
                }}
                className="mc-stone-btn w-full py-2.5 rounded-2xl text-white font-black text-sm flex items-center justify-center gap-2"
              >
                <Settings className="w-4 h-4" />
                <span>الإعدادات</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  persistCurrentWorld();
                  showToast('💾 تم حفظ تقدم العالم بنجاح!');
                }}
                className="w-full py-2.5 rounded-2xl bg-sky-100 hover:bg-sky-200 text-[#1E293B] font-black text-sm border-2 border-[#1E293B] flex items-center justify-center gap-2"
              >
                <Compass className="w-4 h-4 text-[#0284C7]" />
                <span>حفظ العالم الآن</span>
              </button>

              <button
                type="button"
                onClick={handleExitGame}
                className="w-full py-3 rounded-2xl bg-[#FACC15] hover:brightness-105 text-[#1E293B] font-black text-sm border-2 border-[#1E293B] shadow-[0_4px_0_#1E293B] flex items-center justify-center gap-2"
              >
                <LogOut className="w-4 h-4" />
                <span>خروج للمكتبة</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ====================================================================
          DEATH / RESPAWN SCREEN
         ==================================================================== */}
      {screenMode === 'dead' && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-red-950/80 backdrop-blur-sm p-4">
          <div className="w-full max-w-sm bg-white border-2 border-[#1E293B] rounded-3xl p-6 shadow-[0_8px_0_#1E293B] text-center space-y-4">
            <div className="text-4xl">💀</div>
            <h2 className="font-black text-xl text-red-600">لقد سقطت في المعركة!</h2>
            <p className="text-xs font-bold text-slate-600">
              يمكنك العودة فوراً إلى نقطة البداية ومواصلة مغامرتك.
            </p>
            <div className="space-y-2.5">
              <button
                type="button"
                onClick={handleRespawn}
                className="mc-green-btn w-full py-3 rounded-2xl text-white font-black text-base"
              >
                إعادة الإحياء (Respawn)
              </button>
              <button
                type="button"
                onClick={handleExitGame}
                className="w-full py-2.5 rounded-2xl bg-[#FACC15] text-[#1E293B] font-black text-sm border-2 border-[#1E293B]"
              >
                خروج للمكتبة
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
