import * as THREE from 'three';
import { BLOCK_REGISTRY } from './BlockRegistry';
import { DifficultyType, ItemId, MobEntity, MobType } from './types';
import { WorldChunkStore } from './WorldChunkStore';

export interface MobMeshRig {
  root: THREE.Group;
  head: THREE.Object3D;
  leftArm?: THREE.Object3D;
  rightArm?: THREE.Object3D;
  leftLeg: THREE.Object3D;
  rightLeg: THREE.Object3D;
  backLeftLeg?: THREE.Object3D;
  backRightLeg?: THREE.Object3D;
  materials: THREE.MeshLambertMaterial[];
}

export interface ArrowProjectile {
  id: string;
  mesh: THREE.Mesh;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  age: number;
}

export interface MobStepCallbacks {
  onDamagePlayer: (amount: number, sourceName: string) => void;
  onCreeperExplode: (x: number, y: number, z: number) => void;
  onMobDropItem: (itemId: ItemId, count: number) => void;
}

/**
 * PART 9: Articulated 3D Voxel Mobs, Pathfinding AI, Skeleton Arrows & Creeper Detonation
 */
export class MobManager {
  public readonly mobs: MobEntity[] = [];
  private readonly rigs = new Map<string, MobMeshRig>();
  private readonly arrows: ArrowProjectile[] = [];
  private readonly scene: THREE.Scene;
  private spawnCooldown = 2.0;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
  }

  private buildMobRig(type: MobType): MobMeshRig {
    const root = new THREE.Group();
    const materials: THREE.MeshLambertMaterial[] = [];

    const makeBox = (w: number, h: number, d: number, colorHex: number): THREE.Mesh => {
      const mat = new THREE.MeshLambertMaterial({ color: colorHex });
      materials.push(mat);
      const geom = new THREE.BoxGeometry(w, h, d);
      return new THREE.Mesh(geom, mat);
    };

    if (type === 'zombie' || type === 'skeleton') {
      const isZombie = type === 'zombie';
      const headCol = isZombie ? 0x4d8c3f : 0xd6d3d1;
      const bodyCol = isZombie ? 0x0ea5e9 : 0xa8a29e;
      const legCol = isZombie ? 0x3730a3 : 0x78716c;

      const head = makeBox(0.5, 0.5, 0.5, headCol);
      head.position.set(0, 1.65, 0);
      root.add(head);

      const torso = makeBox(0.5, 0.75, 0.25, bodyCol);
      torso.position.set(0, 1.02, 0);
      root.add(torso);

      const armW = isZombie ? 0.22 : 0.12;
      const leftArm = makeBox(armW, 0.22, 0.68, headCol);
      leftArm.position.set(-0.36, 1.28, -0.24);
      root.add(leftArm);

      const rightArm = makeBox(armW, 0.22, 0.68, headCol);
      rightArm.position.set(0.36, 1.28, -0.24);
      root.add(rightArm);

      const legW = isZombie ? 0.22 : 0.12;
      const leftLeg = makeBox(legW, 0.65, legW, legCol);
      leftLeg.position.set(-0.13, 0.325, 0);
      root.add(leftLeg);

      const rightLeg = makeBox(legW, 0.65, legW, legCol);
      rightLeg.position.set(0.13, 0.325, 0);
      root.add(rightLeg);

      return { root, head, leftArm, rightArm, leftLeg, rightLeg, materials };
    }

    if (type === 'creeper') {
      const green = 0x22c55e;
      const darkGreen = 0x15803d;

      const head = makeBox(0.5, 0.5, 0.5, green);
      head.position.set(0, 1.38, 0);

      // Iconic Creeper black eyes & mouth on front (-Z)
      const faceMat = new THREE.MeshBasicMaterial({ color: 0x0f172a });
      const leftEye = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.02), faceMat);
      leftEye.position.set(-0.11, 0.06, -0.255);
      const rightEye = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.02), faceMat);
      rightEye.position.set(0.11, 0.06, -0.255);
      const mouth = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.14, 0.02), faceMat);
      mouth.position.set(0, -0.09, -0.255);
      head.add(leftEye, rightEye, mouth);
      root.add(head);

      const torso = makeBox(0.5, 0.75, 0.25, darkGreen);
      torso.position.set(0, 0.76, 0);
      root.add(torso);

      const leftLeg = makeBox(0.22, 0.38, 0.22, green);
      leftLeg.position.set(-0.14, 0.19, -0.18);
      const rightLeg = makeBox(0.22, 0.38, 0.22, green);
      rightLeg.position.set(0.14, 0.19, -0.18);
      const backLeftLeg = makeBox(0.22, 0.38, 0.22, green);
      backLeftLeg.position.set(-0.14, 0.19, 0.18);
      const backRightLeg = makeBox(0.22, 0.38, 0.22, green);
      backRightLeg.position.set(0.14, 0.19, 0.18);
      root.add(leftLeg, rightLeg, backLeftLeg, backRightLeg);

      return { root, head, leftLeg, rightLeg, backLeftLeg, backRightLeg, materials };
    }

    // Quadruped Passive Mobs: Sheep, Cow, Pig
    const bodyColor =
      type === 'sheep' ? 0xf8fafc : type === 'cow' ? 0x573d28 : 0xf472b6;
    const headColor =
      type === 'sheep' ? 0xe2e8f0 : type === 'cow' ? 0x452c1a : 0xf9a8d4;

    const head = makeBox(0.42, 0.42, 0.42, headColor);
    head.position.set(0, 0.88, -0.52);
    root.add(head);

    const torso = makeBox(0.58, 0.52, 0.86, bodyColor);
    torso.position.set(0, 0.68, 0);
    root.add(torso);

    const leftLeg = makeBox(0.18, 0.44, 0.18, headColor);
    leftLeg.position.set(-0.18, 0.22, -0.3);
    const rightLeg = makeBox(0.18, 0.44, 0.18, headColor);
    rightLeg.position.set(0.18, 0.22, -0.3);
    const backLeftLeg = makeBox(0.18, 0.44, 0.18, headColor);
    backLeftLeg.position.set(-0.18, 0.22, 0.3);
    const backRightLeg = makeBox(0.18, 0.44, 0.18, headColor);
    backRightLeg.position.set(0.18, 0.22, 0.3);
    root.add(leftLeg, rightLeg, backLeftLeg, backRightLeg);

    return { root, head, leftLeg, rightLeg, backLeftLeg, backRightLeg, materials };
  }

  public spawnMob(type: MobType, x: number, y: number, z: number): MobEntity {
    const isHostile = type === 'zombie' || type === 'skeleton' || type === 'creeper';
    const maxHp =
      type === 'sheep' ? 8 : type === 'cow' || type === 'pig' ? 10 : 20;

    const mob: MobEntity = {
      id: `mob_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      type,
      x,
      y,
      z,
      vx: 0,
      vy: 0,
      vz: 0,
      yaw: Math.random() * Math.PI * 2,
      hp: maxHp,
      maxHp,
      hostile: isHostile,
      state: 'IDLE_WANDER',
      stateTimer: 2 + Math.random() * 3,
      walkPhase: 0,
      hitFlashTimer: 0,
      attackCooldown: 0,
      fuseTimer: 0,
      isGrounded: false,
    };

    const rig = this.buildMobRig(type);
    rig.root.position.set(x, y, z);
    this.scene.add(rig.root);
    this.rigs.set(mob.id, rig);
    this.mobs.push(mob);
    return mob;
  }

  public hitMob(
    mobId: string,
    damage: number,
    attackerX: number,
    attackerZ: number,
    callbacks: MobStepCallbacks
  ): boolean {
    const idx = this.mobs.findIndex((m) => m.id === mobId);
    if (idx === -1) return false;
    const mob = this.mobs[idx];

    mob.hp -= damage;
    mob.hitFlashTimer = 0.4; // 400ms red hit-flash tint (#FF4444)

    // Knockback vector (knockX, +4.8 m/s, knockZ)
    const dx = mob.x - attackerX;
    const dz = mob.z - attackerZ;
    const dist = Math.max(0.01, Math.hypot(dx, dz));
    mob.vx = (dx / dist) * 6.5;
    mob.vy = 4.8;
    mob.vz = (dz / dist) * 6.5;
    mob.isGrounded = false;

    if (!mob.hostile) {
      mob.state = 'FLEE_PANIC';
      mob.stateTimer = 4.0;
    }

    if (mob.hp <= 0) {
      // Drop loot
      if (mob.type === 'creeper') {
        callbacks.onMobDropItem(ItemId.GUNPOWDER, 1 + Math.floor(Math.random() * 2));
      } else if (mob.type === 'sheep') {
        callbacks.onMobDropItem(ItemId.WOOL_WHITE, 1);
      } else if (mob.type === 'cow' || mob.type === 'pig') {
        callbacks.onMobDropItem(ItemId.RAW_BEEF, 1 + Math.floor(Math.random() * 2));
      } else if (mob.type === 'skeleton') {
        callbacks.onMobDropItem(ItemId.STICK, 2);
      } else if (mob.type === 'zombie') {
        callbacks.onMobDropItem(ItemId.RAW_IRON, 1);
      }
      this.removeMob(mob.id);
      return true;
    }
    return true;
  }

  public removeMob(mobId: string): void {
    const idx = this.mobs.findIndex((m) => m.id === mobId);
    if (idx !== -1) this.mobs.splice(idx, 1);
    const rig = this.rigs.get(mobId);
    if (rig) {
      this.scene.remove(rig.root);
      rig.root.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose();
          if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
          else obj.material.dispose();
        }
      });
      this.rigs.delete(mobId);
    }
  }

  private mobOverlapsSolid(store: WorldChunkStore, x: number, y: number, z: number): boolean {
    const hw = 0.32;
    const h = 1.65;
    for (let by = Math.floor(y); by <= Math.floor(y + h); by++) {
      for (let bz = Math.floor(z - hw); bz <= Math.floor(z + hw); bz++) {
        for (let bx = Math.floor(x - hw); bx <= Math.floor(x + hw); bx++) {
          const b = store.getBlockWorld(bx, by, bz);
          if (BLOCK_REGISTRY[b]?.solid) {
            if (
              x + hw > bx + 0.01 &&
              x - hw < bx + 0.99 &&
              y + h > by + 0.01 &&
              y < by + 0.99 &&
              z + hw > bz + 0.01 &&
              z - hw < bz + 0.99
            ) {
              return true;
            }
          }
        }
      }
    }
    return false;
  }

  public update(
    dt: number,
    playerPos: { x: number; y: number; z: number },
    isNight: boolean,
    difficulty: DifficultyType,
    isCreative: boolean,
    store: WorldChunkStore,
    callbacks: MobStepCallbacks
  ): void {
    // Dynamic Mob Spawning around player (max 14 mobs)
    this.spawnCooldown -= dt;
    if (this.spawnCooldown <= 0 && this.mobs.length < 14) {
      this.spawnCooldown = 4.5;
      const angle = Math.random() * Math.PI * 2;
      const dist = 14 + Math.random() * 14;
      const sx = Math.floor(playerPos.x + Math.cos(angle) * dist);
      const sz = Math.floor(playerPos.z + Math.sin(angle) * dist);
      const sy = store.getSurfaceHeightAt(sx, sz);
      const groundBlock = store.getBlockWorld(sx, sy - 1, sz);
      if (groundBlock !== BlockId.WATER && groundBlock !== BlockId.LAVA && sy > 58) {
        if (isNight && difficulty !== 'peaceful') {
          const hostiles: MobType[] = ['zombie', 'skeleton', 'creeper'];
          this.spawnMob(hostiles[Math.floor(Math.random() * hostiles.length)], sx + 0.5, sy, sz + 0.5);
        } else {
          const passives: MobType[] = ['sheep', 'cow', 'pig'];
          this.spawnMob(passives[Math.floor(Math.random() * passives.length)], sx + 0.5, sy, sz + 0.5);
        }
      }
    }

    // Update each mob
    for (let i = this.mobs.length - 1; i >= 0; i--) {
      const mob = this.mobs[i];
      const distToPlayer = Math.hypot(playerPos.x - mob.x, playerPos.z - mob.z);

      // Despawn far mobs (> 56m)
      if (distToPlayer > 56) {
        this.removeMob(mob.id);
        continue;
      }

      // Despawn hostile mobs in peaceful mode
      if (mob.hostile && difficulty === 'peaceful') {
        this.removeMob(mob.id);
        continue;
      }

      // Sunlight burn for Zombies & Skeletons at High Noon
      if (!isNight && (mob.type === 'zombie' || mob.type === 'skeleton')) {
        mob.state = 'BURN_SUNLIGHT';
        mob.hp -= 2.5 * dt;
        mob.hitFlashTimer = 0.15;
        if (mob.hp <= 0) {
          this.removeMob(mob.id);
          continue;
        }
      }

      // AI State Machine
      mob.stateTimer -= dt;
      mob.attackCooldown = Math.max(0, mob.attackCooldown - dt);

      let moveSpeed = 1.4;
      if (mob.hostile && !isCreative && distToPlayer < 18) {
        mob.state = 'CHASE_PLAYER';
        const dx = playerPos.x - mob.x;
        const dz = playerPos.z - mob.z;
        mob.yaw = Math.atan2(-dx, -dz);
        moveSpeed = mob.type === 'creeper' ? 2.5 : 2.35;

        // Skeleton ranged bow attack every 2.2s
        if (mob.type === 'skeleton' && distToPlayer < 14 && mob.attackCooldown <= 0) {
          mob.attackCooldown = 2.2;
          this.fireSkeletonArrow(mob, playerPos);
        }

        // Creeper swelling & detonation
        if (mob.type === 'creeper') {
          if (distToPlayer < 2.8) {
            mob.fuseTimer += dt;
            if (mob.fuseTimer >= 1.5) {
              const ex = mob.x;
              const ey = mob.y;
              const ez = mob.z;
              this.removeMob(mob.id);
              callbacks.onCreeperExplode(ex, ey, ez);
              continue;
            }
          } else {
            mob.fuseTimer = Math.max(0, mob.fuseTimer - dt);
          }
        } else if (distToPlayer < 1.55 && mob.attackCooldown <= 0) {
          mob.attackCooldown = 1.1;
          const dmg = difficulty === 'hard' ? 4 : difficulty === 'easy' ? 2 : 3;
          callbacks.onDamagePlayer(dmg, mob.type === 'zombie' ? 'زومبي' : 'هيكل عظمي');
        }
      } else {
        if (mob.stateTimer <= 0) {
          mob.state = 'IDLE_WANDER';
          mob.stateTimer = 2.5 + Math.random() * 4.0;
          mob.yaw = Math.random() * Math.PI * 2;
        }
        moveSpeed = mob.state === 'FLEE_PANIC' ? 3.2 : 1.1;
      }

      const forwardX = -Math.sin(mob.yaw);
      const forwardZ = -Math.cos(mob.yaw);
      mob.vx += (forwardX * moveSpeed - mob.vx) * Math.min(1, dt * 8);
      mob.vz += (forwardZ * moveSpeed - mob.vz) * Math.min(1, dt * 8);

      // Gravity + Swept AABB + 1.02m Auto-Step-Up
      mob.vy -= 26.0 * dt;
      const nextY = mob.y + mob.vy * dt;
      if (this.mobOverlapsSolid(store, mob.x, nextY, mob.z)) {
        if (mob.vy < 0) {
          mob.y = Math.floor(nextY) + 1.001;
          mob.isGrounded = true;
        }
        mob.vy = 0;
      } else {
        mob.y = nextY;
        mob.isGrounded = false;
      }

      const nextX = mob.x + mob.vx * dt;
      if (!this.mobOverlapsSolid(store, nextX, mob.y, mob.z)) {
        mob.x = nextX;
      } else if (mob.isGrounded && !this.mobOverlapsSolid(store, nextX, mob.y + 1.02, mob.z)) {
        mob.y += 1.02;
        mob.x = nextX;
      } else {
        mob.yaw += Math.PI * 0.5;
      }

      const nextZ = mob.z + mob.vz * dt;
      if (!this.mobOverlapsSolid(store, mob.x, mob.y, nextZ)) {
        mob.z = nextZ;
      } else if (mob.isGrounded && !this.mobOverlapsSolid(store, mob.x, mob.y + 1.02, nextZ)) {
        mob.y += 1.02;
        mob.z = nextZ;
      } else {
        mob.yaw += Math.PI * 0.5;
      }

      // Animate Articulated Limbs & Hit-Flash
      const rig = this.rigs.get(mob.id);
      if (rig) {
        rig.root.position.set(mob.x, mob.y, mob.z);
        rig.root.rotation.y = mob.yaw;

        if (mob.type === 'creeper' && mob.fuseTimer > 0) {
          const swell = 1.0 + (mob.fuseTimer / 1.5) * 0.28;
          rig.root.scale.set(swell, swell, swell);
        } else {
          rig.root.scale.set(1, 1, 1);
        }

        const speed = Math.hypot(mob.vx, mob.vz);
        mob.walkPhase += speed * dt * 4.5;
        const swing = Math.sin(mob.walkPhase) * 0.55;
        rig.leftLeg.rotation.x = swing;
        rig.rightLeg.rotation.x = -swing;
        if (rig.backLeftLeg) rig.backLeftLeg.rotation.x = -swing;
        if (rig.backRightLeg) rig.backRightLeg.rotation.x = swing;

        if (mob.hitFlashTimer > 0) {
          mob.hitFlashTimer = Math.max(0, mob.hitFlashTimer - dt);
          rig.materials.forEach((m) => m.emissive.setHex(0xff4444));
        } else if (mob.type === 'creeper' && mob.fuseTimer > 0 && Math.floor(mob.fuseTimer * 12) % 2 === 0) {
          rig.materials.forEach((m) => m.emissive.setHex(0xffffff));
        } else {
          rig.materials.forEach((m) => m.emissive.setHex(0x000000));
        }
      }
    }

    // Update Skeleton Arrows
    for (let i = this.arrows.length - 1; i >= 0; i--) {
      const arr = this.arrows[i];
      arr.age += dt;
      arr.vy -= 14.0 * dt;
      arr.x += arr.vx * dt;
      arr.y += arr.vy * dt;
      arr.z += arr.vz * dt;
      arr.mesh.position.set(arr.x, arr.y, arr.z);

      const hitPlayer =
        Math.hypot(arr.x - playerPos.x, arr.z - playerPos.z) < 0.55 &&
        arr.y >= playerPos.y &&
        arr.y <= playerPos.y + 1.8;

      if (hitPlayer && !isCreative) {
        callbacks.onDamagePlayer(3, 'سهم هيكل عظمي');
        this.scene.remove(arr.mesh);
        arr.mesh.geometry.dispose();
        (arr.mesh.material as THREE.Material).dispose();
        this.arrows.splice(i, 1);
        continue;
      }

      const hitBlock = BLOCK_REGISTRY[store.getBlockWorld(Math.floor(arr.x), Math.floor(arr.y), Math.floor(arr.z))]?.solid;
      if (hitBlock || arr.age > 4.0) {
        this.scene.remove(arr.mesh);
        arr.mesh.geometry.dispose();
        (arr.mesh.material as THREE.Material).dispose();
        this.arrows.splice(i, 1);
      }
    }
  }

  private fireSkeletonArrow(
    mob: MobEntity,
    target: { x: number; y: number; z: number }
  ): void {
    const dx = target.x - mob.x;
    const dy = target.y + 1.1 - (mob.y + 1.3);
    const dz = target.z - mob.z;
    const dist = Math.max(0.1, Math.hypot(dx, dz));
    const speed = 16.0;

    const geom = new THREE.BoxGeometry(0.06, 0.06, 0.55);
    const mat = new THREE.MeshBasicMaterial({ color: 0xf8fafc });
    const mesh = new THREE.Mesh(geom, mat);
    mesh.position.set(mob.x, mob.y + 1.3, mob.z);
    mesh.lookAt(target.x, target.y + 1.1, target.z);
    this.scene.add(mesh);

    this.arrows.push({
      id: `arr_${Date.now()}_${Math.random()}`,
      mesh,
      x: mob.x,
      y: mob.y + 1.3,
      z: mob.z,
      vx: (dx / dist) * speed,
      vy: (dy / dist) * speed + 2.2,
      vz: (dz / dist) * speed,
      age: 0,
    });
  }

  public raycastMobs(
    origin: THREE.Vector3,
    dir: THREE.Vector3,
    maxDist = 4.2
  ): MobEntity | null {
    let bestMob: MobEntity | null = null;
    let bestT = maxDist;

    for (const mob of this.mobs) {
      const center = new THREE.Vector3(mob.x, mob.y + 0.85, mob.z);
      const toMob = center.clone().sub(origin);
      const proj = toMob.dot(dir);
      if (proj < 0 || proj > bestT) continue;
      const closestPt = origin.clone().addScaledVector(dir, proj);
      const perpDist = closestPt.distanceTo(center);
      if (perpDist < 0.72) {
        bestT = proj;
        bestMob = mob;
      }
    }
    return bestMob;
  }

  public dispose(): void {
    [...this.mobs].forEach((m) => this.removeMob(m.id));
    this.arrows.forEach((a) => {
      this.scene.remove(a.mesh);
      a.mesh.geometry.dispose();
      (a.mesh.material as THREE.Material).dispose();
    });
    this.arrows.length = 0;
  }
}
