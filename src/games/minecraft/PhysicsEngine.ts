import { BLOCK_REGISTRY } from './BlockRegistry';
import { BlockId } from './types';
import { WorldChunkStore } from './WorldChunkStore';

export const FIXED_DT = 1 / 60;
export const MAX_FRAME_DT = 0.05;
export const GRAVITY = -28.0;
export const TERMINAL_VELOCITY = -52.0;

export interface PlayerPhysicsState {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  yaw: number;   // radians
  pitch: number; // radians
  isGrounded: boolean;
  isInWater: boolean;
  isInLava: boolean;
  isSprinting: boolean;
  isCrouching: boolean;
  isFlying: boolean;
  fallDistance: number;
  walkPhase: number;
}

export interface PhysicsInput {
  moveForward: number; // -1..+1
  moveRight: number;   // -1..+1
  jumpHeld: boolean;
  crouchHeld: boolean;
  sprintHeld: boolean;
  autoJump: boolean;
  isCreative: boolean;
}

export interface PhysicsStepEvents {
  fallDamage: number;
  lavaDamage: number;
  steppedFootstep: boolean;
  landedWater: boolean;
}

const PLAYER_HALF_WIDTH = 0.3;
const PLAYER_HEIGHT_STAND = 1.8;
const PLAYER_HEIGHT_CROUCH = 1.5;
const EPSILON = 0.0005;

export function getPlayerEyeHeight(state: PlayerPhysicsState): number {
  return state.isCrouching ? 1.32 : 1.62;
}

function aabbOverlapsSolid(
  store: WorldChunkStore,
  minX: number,
  maxX: number,
  minY: number,
  maxY: number,
  minZ: number,
  maxZ: number
): { hit: boolean; maxBlockY: number; minBlockY: number } {
  const x0 = Math.floor(minX);
  const x1 = Math.floor(maxX);
  const y0 = Math.floor(minY);
  const y1 = Math.floor(maxY);
  const z0 = Math.floor(minZ);
  const z1 = Math.floor(maxZ);

  let hit = false;
  let maxBlockY = -Infinity;
  let minBlockY = Infinity;

  for (let by = y0; by <= y1; by++) {
    for (let bz = z0; bz <= z1; bz++) {
      for (let bx = x0; bx <= x1; bx++) {
        const block = store.getBlockWorld(bx, by, bz);
        if (BLOCK_REGISTRY[block]?.solid) {
          // Exact AABB check against [bx, bx+1] x [by, by+1] x [bz, bz+1]
          if (
            maxX > bx + EPSILON &&
            minX < bx + 1 - EPSILON &&
            maxY > by + EPSILON &&
            minY < by + 1 - EPSILON &&
            maxZ > bz + EPSILON &&
            minZ < bz + 1 - EPSILON
          ) {
            hit = true;
            if (by + 1 > maxBlockY) maxBlockY = by + 1;
            if (by < minBlockY) minBlockY = by;
          }
        }
      }
    }
  }
  return { hit, maxBlockY, minBlockY };
}

/**
 * PART 6: Independent 3-Axis Swept AABB Resolution, Fluid Dynamics & Crouch Edge-Safety Clamp
 */
export function stepPlayerPhysics(
  state: PlayerPhysicsState,
  input: PhysicsInput,
  store: WorldChunkStore,
  dt: number
): PhysicsStepEvents {
  const events: PhysicsStepEvents = {
    fallDamage: 0,
    lavaDamage: 0,
    steppedFootstep: false,
    landedWater: false,
  };

  state.isCrouching = input.crouchHeld && !state.isFlying;
  state.isSprinting = input.sprintHeld && !state.isCrouching && input.moveForward > 0.2;

  const height = state.isCrouching ? PLAYER_HEIGHT_CROUCH : PLAYER_HEIGHT_STAND;

  // Check fluid overlap at feet & torso
  const feetBlock = store.getBlockWorld(
    Math.floor(state.x),
    Math.floor(state.y + 0.15),
    Math.floor(state.z)
  );
  const bodyBlock = store.getBlockWorld(
    Math.floor(state.x),
    Math.floor(state.y + 0.95),
    Math.floor(state.z)
  );
  const wasInWater = state.isInWater;
  state.isInWater = feetBlock === BlockId.WATER || bodyBlock === BlockId.WATER;
  state.isInLava = feetBlock === BlockId.LAVA || bodyBlock === BlockId.LAVA;

  if (state.isInWater && !wasInWater && state.vy < -3.0) {
    events.landedWater = true;
  }
  if (state.isInWater) {
    state.fallDistance = 0;
  }
  if (state.isInLava && !input.isCreative) {
    events.lavaDamage = 4 * dt;
  }

  // Ground slipperiness (0.98 on Ice, 0.60 default)
  const underBlock = store.getBlockWorld(
    Math.floor(state.x),
    Math.floor(state.y - 0.08),
    Math.floor(state.z)
  );
  const slipperiness = BLOCK_REGISTRY[underBlock]?.slipperiness ?? 0.6;
  const isIce = slipperiness > 0.9;

  // Forward & Right horizontal unit vectors from yaw
  const forwardX = -Math.sin(state.yaw);
  const forwardZ = -Math.cos(state.yaw);
  const rightX = Math.cos(state.yaw);
  const rightZ = -Math.sin(state.yaw);

  let wishX = forwardX * input.moveForward + rightX * input.moveRight;
  let wishZ = forwardZ * input.moveForward + rightZ * input.moveRight;
  const wishLen = Math.hypot(wishX, wishZ);
  if (wishLen > 1) {
    wishX /= wishLen;
    wishZ /= wishLen;
  }

  // 1. Directional Input Acceleration & Friction (Part 6.1)
  const groundAccel = 65.0;
  const airAccel = 18.0;
  const accel = state.isFlying ? 55.0 : state.isGrounded ? groundAccel : airAccel;

  let speedMult = 1.0;
  if (state.isFlying) speedMult = state.isSprinting ? 2.2 : 1.45;
  else if (state.isSprinting) speedMult = 1.38;
  else if (state.isCrouching) speedMult = 0.42;
  else if (state.isInWater) speedMult = 0.65;

  state.vx += wishX * accel * speedMult * dt;
  state.vz += wishZ * accel * speedMult * dt;

  const friction = state.isFlying
    ? 0.84
    : state.isInWater
    ? 0.8
    : state.isGrounded
    ? isIce
      ? 0.975
      : 0.82
    : 0.96;

  const frameFriction = Math.pow(friction, dt * 60);
  state.vx *= frameFriction;
  state.vz *= frameFriction;

  // Clamp max horizontal speed
  const maxHorizSpeed = state.isFlying
    ? state.isSprinting
      ? 14.0
      : 9.0
    : state.isSprinting
    ? 6.4
    : state.isCrouching
    ? 2.1
    : 4.6;
  const curHoriz = Math.hypot(state.vx, state.vz);
  if (curHoriz > maxHorizSpeed) {
    const scale = maxHorizSpeed / curHoriz;
    state.vx *= scale;
    state.vz *= scale;
  }

  // 2. Gravity, Jump & Fluid Buoyancy
  if (state.isFlying) {
    let flyVy = 0;
    if (input.jumpHeld) flyVy += 7.5;
    if (input.crouchHeld) flyVy -= 7.5;
    state.vy = flyVy;
    state.fallDistance = 0;
  } else if (state.isInWater) {
    state.vy += GRAVITY * 0.25 * dt;
    if (input.jumpHeld) {
      state.vy = Math.min(5.2, state.vy + 26.0 * dt);
    }
    state.vy *= Math.pow(0.84, dt * 60);
  } else {
    if (input.jumpHeld && state.isGrounded) {
      state.vy = 8.95; // Clears 1.25m jump height cleanly
      state.isGrounded = false;
    }
    state.vy = Math.max(TERMINAL_VELOCITY, state.vy + GRAVITY * dt);
  }

  // 3. Resolve Y-Axis First (pos.y += vy * dt)
  const dy = state.vy * dt;
  const nextY = state.y + dy;
  const yCheck = aabbOverlapsSolid(
    store,
    state.x - PLAYER_HALF_WIDTH,
    state.x + PLAYER_HALF_WIDTH,
    nextY,
    nextY + height,
    state.z - PLAYER_HALF_WIDTH,
    state.z + PLAYER_HALF_WIDTH
  );

  if (yCheck.hit) {
    if (dy < 0) {
      state.y = yCheck.maxBlockY + EPSILON;
      if (!state.isGrounded && state.fallDistance > 3.5 && !input.isCreative && !state.isInWater) {
        events.fallDamage = Math.floor(state.fallDistance - 3.0);
      }
      state.fallDistance = 0;
      state.isGrounded = true;
    } else if (dy > 0) {
      state.y = yCheck.minBlockY - height - EPSILON;
    }
    state.vy = 0;
  } else {
    if (dy < 0 && !state.isFlying && !state.isInWater) {
      state.fallDistance += -dy;
    }
    state.y = nextY;
    state.isGrounded = false;
  }

  // Helper: Check if center of mass would drop > 0.6m when crouching on ground
  const isSafeCrouchPosition = (testX: number, testZ: number): boolean => {
    if (!state.isCrouching || !state.isGrounded || state.isFlying) return true;
    const supportCheck = aabbOverlapsSolid(
      store,
      testX - PLAYER_HALF_WIDTH * 0.75,
      testX + PLAYER_HALF_WIDTH * 0.75,
      state.y - 0.65,
      state.y - 0.01,
      testZ - PLAYER_HALF_WIDTH * 0.75,
      testZ + PLAYER_HALF_WIDTH * 0.75
    );
    return supportCheck.hit;
  };

  // 4. Resolve X-Axis (pos.x += vx * dt) with Auto-Step-Up (1.02m) & Crouch Edge-Clamp
  const dx = state.vx * dt;
  if (Math.abs(dx) > 1e-6) {
    const nextX = state.x + dx;
    if (!isSafeCrouchPosition(nextX, state.z)) {
      state.vx = 0;
    } else {
      const xCheck = aabbOverlapsSolid(
        store,
        nextX - PLAYER_HALF_WIDTH,
        nextX + PLAYER_HALF_WIDTH,
        state.y,
        state.y + height,
        state.z - PLAYER_HALF_WIDTH,
        state.z + PLAYER_HALF_WIDTH
      );
      if (!xCheck.hit) {
        state.x = nextX;
      } else {
        // Test Auto-Step-Up (pos.y + 1.02m)
        const canStep =
          input.autoJump &&
          state.isGrounded &&
          Math.hypot(state.vx, state.vz) > 0.5 &&
          !aabbOverlapsSolid(
            store,
            nextX - PLAYER_HALF_WIDTH,
            nextX + PLAYER_HALF_WIDTH,
            state.y + 1.02,
            state.y + 1.02 + height,
            state.z - PLAYER_HALF_WIDTH,
            state.z + PLAYER_HALF_WIDTH
          ).hit;
        if (canStep) {
          state.y += 1.02;
          state.x = nextX;
        } else {
          state.vx = 0;
        }
      }
    }
  }

  // 5. Resolve Z-Axis (pos.z += vz * dt) with Auto-Step-Up (1.02m) & Crouch Edge-Clamp
  const dz = state.vz * dt;
  if (Math.abs(dz) > 1e-6) {
    const nextZ = state.z + dz;
    if (!isSafeCrouchPosition(state.x, nextZ)) {
      state.vz = 0;
    } else {
      const zCheck = aabbOverlapsSolid(
        store,
        state.x - PLAYER_HALF_WIDTH,
        state.x + PLAYER_HALF_WIDTH,
        state.y,
        state.y + height,
        nextZ - PLAYER_HALF_WIDTH,
        nextZ + PLAYER_HALF_WIDTH
      );
      if (!zCheck.hit) {
        state.z = nextZ;
      } else {
        const canStep =
          input.autoJump &&
          state.isGrounded &&
          Math.hypot(state.vx, state.vz) > 0.5 &&
          !aabbOverlapsSolid(
            store,
            state.x - PLAYER_HALF_WIDTH,
            state.x + PLAYER_HALF_WIDTH,
            state.y + 1.02,
            state.y + 1.02 + height,
            nextZ - PLAYER_HALF_WIDTH,
            nextZ + PLAYER_HALF_WIDTH
          ).hit;
        if (canStep) {
          state.y += 1.02;
          state.z = nextZ;
        } else {
          state.vz = 0;
        }
      }
    }
  }

  // Walk bobbing phase & footsteps
  const horizSpeed = Math.hypot(state.vx, state.vz);
  if (state.isGrounded && horizSpeed > 0.45 && !state.isFlying) {
    const prevCycle = Math.floor(state.walkPhase / Math.PI);
    state.walkPhase += horizSpeed * dt * 2.4;
    const nextCycle = Math.floor(state.walkPhase / Math.PI);
    if (nextCycle > prevCycle) {
      events.steppedFootstep = true;
    }
  }

  return events;
}

export function playerOverlapsBlock(
  state: PlayerPhysicsState,
  bx: number,
  by: number,
  bz: number
): boolean {
  const height = state.isCrouching ? PLAYER_HEIGHT_CROUCH : PLAYER_HEIGHT_STAND;
  return (
    state.x + PLAYER_HALF_WIDTH > bx + 0.02 &&
    state.x - PLAYER_HALF_WIDTH < bx + 0.98 &&
    state.y + height > by + 0.02 &&
    state.y < by + 0.98 &&
    state.z + PLAYER_HALF_WIDTH > bz + 0.02 &&
    state.z - PLAYER_HALF_WIDTH < bz + 0.98
  );
}
