import * as THREE from 'three';
import { TelegramPlayerProfile } from '../../platform/telegramIntegration';
import { PlayerInventoryState } from './InventorySystem';
import {
  BlockId,
  ChestState,
  DifficultyType,
  FurnaceState,
  GameModeType,
  ItemId,
  RemotePlayerState,
} from './types';
import { BlockDeltaRecord, WorldChunkStore } from './WorldChunkStore';

const STORAGE_INDEX_KEY = 'shahad_mc_worlds_index_v1';
const STORAGE_WORLD_PREFIX = 'shahad_mc_world_data_v1_';

export interface SavedWorldSummary {
  worldId: string;
  worldName: string;
  seed: number;
  gameMode: GameModeType;
  difficulty: DifficultyType;
  updatedAt: number;
}

export interface FullWorldSavePayload extends SavedWorldSummary {
  worldTicks: number;
  playerState: {
    x: number;
    y: number;
    z: number;
    yaw: number;
    pitch: number;
    hp: number;
    hunger: number;
    spawnPoint: { x: number; y: number; z: number };
    inventory: PlayerInventoryState;
  };
  furnaces: FurnaceState[];
  chests: ChestState[];
  modifiedBlocks: Record<string, BlockDeltaRecord>;
}

export function listSavedWorlds(): SavedWorldSummary[] {
  try {
    const raw = localStorage.getItem(STORAGE_INDEX_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as SavedWorldSummary[];
    return Array.isArray(parsed) ? parsed.sort((a, b) => b.updatedAt - a.updatedAt) : [];
  } catch {
    return [];
  }
}

export function loadWorldSave(worldId: string): FullWorldSavePayload | null {
  try {
    const raw = localStorage.getItem(`${STORAGE_WORLD_PREFIX}${worldId}`);
    if (!raw) return null;
    return JSON.parse(raw) as FullWorldSavePayload;
  } catch {
    return null;
  }
}

export function saveWorldState(payload: FullWorldSavePayload): void {
  try {
    localStorage.setItem(`${STORAGE_WORLD_PREFIX}${payload.worldId}`, JSON.stringify(payload));
    const list = listSavedWorlds().filter((w) => w.worldId !== payload.worldId);
    list.unshift({
      worldId: payload.worldId,
      worldName: payload.worldName,
      seed: payload.seed,
      gameMode: payload.gameMode,
      difficulty: payload.difficulty,
      updatedAt: Date.now(),
    });
    localStorage.setItem(STORAGE_INDEX_KEY, JSON.stringify(list.slice(0, 12)));
  } catch {
    // Handle storage quota gracefully
  }
}

/**
 * PART 12.2: Multiplayer Co-Op Delta Protocol (< 80 bytes per packet) & 3D Remote Player Avatars
 */
export type MultiplayerDeltaPacket =
  | {
      t: 'P'; // Player Transform (15 Hz throttled)
      u: string;
      n: string;
      ph?: string;
      x: number;
      y: number;
      z: number;
      yaw: number;
      pitch: number;
      item: ItemId | null;
      swing: number;
    }
  | {
      t: 'B'; // Block Edit (Immediate reliable)
      u: string;
      x: number;
      y: number;
      z: number;
      id: BlockId;
      m: number;
    };

export class MultiplayerRoomBridge {
  private channel: BroadcastChannel | null = null;
  private readonly roomCode: string;
  private readonly localPlayer: TelegramPlayerProfile;
  public readonly remotePlayers = new Map<string, RemotePlayerState>();
  private readonly onRemoteBlockEdit: (
    wx: number,
    wy: number,
    wz: number,
    id: BlockId,
    meta: number
  ) => void;
  private lastTransformSent = 0;

  constructor(
    roomCode: string,
    localPlayer: TelegramPlayerProfile,
    onRemoteBlockEdit: (wx: number, wy: number, wz: number, id: BlockId, meta: number) => void
  ) {
    this.roomCode = roomCode;
    this.localPlayer = localPlayer;
    this.onRemoteBlockEdit = onRemoteBlockEdit;

    if (typeof BroadcastChannel !== 'undefined') {
      this.channel = new BroadcastChannel(`shahad_mc_room_${roomCode}`);
      this.channel.onmessage = (ev: MessageEvent<MultiplayerDeltaPacket>) => {
        this.handlePacket(ev.data);
      };
    }
  }

  private handlePacket(pkt: MultiplayerDeltaPacket): void {
    if (!pkt || pkt.u === this.localPlayer.id) return;
    if (pkt.t === 'P') {
      this.remotePlayers.set(pkt.u, {
        userId: pkt.u,
        name: pkt.n,
        photoUrl: pkt.ph,
        x: pkt.x,
        y: pkt.y,
        z: pkt.z,
        yaw: pkt.yaw,
        pitch: pkt.pitch,
        heldItemId: pkt.item,
        isSwinging: pkt.swing === 1,
        lastSeen: performance.now(),
      });
    } else if (pkt.t === 'B') {
      this.onRemoteBlockEdit(pkt.x, pkt.y, pkt.z, pkt.id, pkt.m);
    }
  }

  public sendPlayerTransform(
    x: number,
    y: number,
    z: number,
    yaw: number,
    pitch: number,
    heldItemId: ItemId | null,
    isSwinging: boolean
  ): void {
    const now = performance.now();
    // 15 Hz throttled (every ~66ms)
    if (now - this.lastTransformSent < 66) return;
    this.lastTransformSent = now;

    const pkt: MultiplayerDeltaPacket = {
      t: 'P',
      u: this.localPlayer.id,
      n: this.localPlayer.first_name,
      ph: this.localPlayer.photo_url,
      x: Math.round(x * 100) / 100,
      y: Math.round(y * 100) / 100,
      z: Math.round(z * 100) / 100,
      yaw: Math.round(yaw * 100) / 100,
      pitch: Math.round(pitch * 100) / 100,
      item: heldItemId,
      swing: isSwinging ? 1 : 0,
    };
    this.channel?.postMessage(pkt);
  }

  public broadcastBlockEdit(wx: number, wy: number, wz: number, id: BlockId, meta = 0): void {
    const pkt: MultiplayerDeltaPacket = {
      t: 'B',
      u: this.localPlayer.id,
      x: wx,
      y: wy,
      z: wz,
      id,
      m: meta,
    };
    this.channel?.postMessage(pkt);
  }

  public pruneStalePeers(): void {
    const now = performance.now();
    for (const [uid, peer] of this.remotePlayers.entries()) {
      if (now - peer.lastSeen > 8000) {
        this.remotePlayers.delete(uid);
      }
    }
  }

  public dispose(): void {
    this.channel?.close();
    this.channel = null;
    this.remotePlayers.clear();
  }
}

/**
 * Renders 3D Blocky Player Avatars with Floating Telegram Nameplates for Connected Friends
 */
export class RemotePlayerAvatarManager {
  private readonly scene: THREE.Scene;
  private readonly avatars = new Map<string, THREE.Group>();

  constructor(scene: THREE.Scene) {
    this.scene = scene;
  }

  private createAvatarGroup(name: string): THREE.Group {
    const group = new THREE.Group();

    const head = new THREE.Mesh(
      new THREE.BoxGeometry(0.5, 0.5, 0.5),
      new THREE.MeshLambertMaterial({ color: 0xc69072 })
    );
    head.position.y = 1.65;

    const torso = new THREE.Mesh(
      new THREE.BoxGeometry(0.5, 0.75, 0.25),
      new THREE.MeshLambertMaterial({ color: 0x2dc4f6 })
    );
    torso.position.y = 1.02;

    const leftLeg = new THREE.Mesh(
      new THREE.BoxGeometry(0.22, 0.65, 0.22),
      new THREE.MeshLambertMaterial({ color: 0x1e293b })
    );
    leftLeg.position.set(-0.13, 0.325, 0);

    const rightLeg = new THREE.Mesh(
      new THREE.BoxGeometry(0.22, 0.65, 0.22),
      new THREE.MeshLambertMaterial({ color: 0x1e293b })
    );
    rightLeg.position.set(0.13, 0.325, 0);

    // Floating Telegram Nameplate Sprite
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 64;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
    ctx.beginPath();
    ctx.roundRect(16, 12, 224, 40, 12);
    ctx.fill();
    ctx.strokeStyle = '#2DC4F6';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 22px Cairo, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(name, 128, 33);

    const tex = new THREE.CanvasTexture(canvas);
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true }));
    sprite.position.set(0, 2.25, 0);
    sprite.scale.set(1.6, 0.4, 1);

    group.add(head, torso, leftLeg, rightLeg, sprite);
    return group;
  }

  public sync(peers: Map<string, RemotePlayerState>): void {
    // Remove disconnected avatars
    for (const [uid, grp] of this.avatars.entries()) {
      if (!peers.has(uid)) {
        this.scene.remove(grp);
        grp.traverse((obj) => {
          if (obj instanceof THREE.Mesh || obj instanceof THREE.Sprite) {
            obj.geometry.dispose();
            if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
            else obj.material.dispose();
          }
        });
        this.avatars.delete(uid);
      }
    }

    // Update or spawn active peer avatars
    for (const [uid, peer] of peers.entries()) {
      let grp = this.avatars.get(uid);
      if (!grp) {
        grp = this.createAvatarGroup(peer.name);
        this.scene.add(grp);
        this.avatars.set(uid, grp);
      }
      grp.position.lerp(new THREE.Vector3(peer.x, peer.y, peer.z), 0.35);
      grp.rotation.y = peer.yaw;
    }
  }

  public dispose(): void {
    this.sync(new Map());
  }
}

export function serializeModifiedBlocks(
  store: WorldChunkStore
): Record<string, BlockDeltaRecord> {
  const out: Record<string, BlockDeltaRecord> = {};
  for (const [k, v] of store.modifiedBlocksDelta.entries()) {
    out[k] = v;
  }
  return out;
}
