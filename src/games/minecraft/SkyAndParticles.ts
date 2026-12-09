import * as THREE from 'three';
import { getTileUV } from './AtlasGenerator';
import { BLOCK_REGISTRY } from './BlockRegistry';
import { BlockId } from './types';

export const TICKS_PER_DAY = 24000;
export const TICKS_PER_SECOND = 20; // 1 Tick = 50ms -> 20-minute celestial cycle

interface PooledParticle {
  mesh: THREE.Mesh;
  active: boolean;
  vx: number;
  vy: number;
  vz: number;
  gravity: number;
  age: number;
  maxAge: number;
}

/**
 * PART 10: 20-Minute Celestial Sky (24,000 Ticks), Horizon Fog & 250-Cube Pooled Particle System
 */
export class SkyAndParticleSystem {
  private readonly scene: THREE.Scene;
  private readonly sunMesh: THREE.Mesh;
  private readonly moonMesh: THREE.Mesh;
  private readonly starsPoints: THREE.Points;
  private readonly celestialGroup: THREE.Group;
  private readonly fog: THREE.Fog;
  private readonly particles: PooledParticle[] = [];
  private readonly sharedParticleMat: THREE.MeshBasicMaterial;
  private readonly skyColor = new THREE.Color(0x78a7ff);
  private ambientTimer = 0;

  constructor(scene: THREE.Scene, atlasTexture: THREE.Texture, renderDistanceChunks: number) {
    this.scene = scene;

    this.fog = new THREE.Fog(0x78a7ff, 16, (renderDistanceChunks - 0.8) * 16);
    this.scene.fog = this.fog;
    this.scene.background = this.skyColor;

    this.celestialGroup = new THREE.Group();
    this.scene.add(this.celestialGroup);

    // 3D Sun
    this.sunMesh = new THREE.Mesh(
      new THREE.BoxGeometry(14, 14, 14),
      new THREE.MeshBasicMaterial({ color: 0xfef08a, fog: false })
    );
    this.celestialGroup.add(this.sunMesh);

    // 3D Moon
    this.moonMesh = new THREE.Mesh(
      new THREE.BoxGeometry(11, 11, 11),
      new THREE.MeshBasicMaterial({ color: 0xe2e8f0, fog: false })
    );
    this.celestialGroup.add(this.moonMesh);

    // Procedural Twinkling Starfield Dome
    const starCount = 320;
    const starPositions = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const r = 135;
      starPositions[i * 3 + 0] = r * Math.sin(phi) * Math.cos(theta);
      starPositions[i * 3 + 1] = Math.abs(r * Math.cos(phi)) + 10;
      starPositions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
    }
    const starGeom = new THREE.BufferGeometry();
    starGeom.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
    const starMat = new THREE.PointsMaterial({
      color: 0xffffff,
      size: 1.4,
      transparent: true,
      opacity: 0,
      fog: false,
    });
    this.starsPoints = new THREE.Points(starGeom, starMat);
    this.celestialGroup.add(this.starsPoints);

    // Pre-allocated 250 Pooled 3D Textured Micro-Cubes
    this.sharedParticleMat = new THREE.MeshBasicMaterial({
      map: atlasTexture,
      vertexColors: false,
    });

    for (let i = 0; i < 250; i++) {
      const geom = new THREE.BoxGeometry(0.14, 0.14, 0.14);
      const mesh = new THREE.Mesh(geom, this.sharedParticleMat);
      mesh.visible = false;
      this.scene.add(mesh);
      this.particles.push({
        mesh,
        active: false,
        vx: 0,
        vy: 0,
        vz: 0,
        gravity: -18,
        age: 0,
        maxAge: 0.6,
      });
    }
  }

  public spawnBlockBreakParticles(bx: number, by: number, bz: number, blockId: BlockId): void {
    const def = BLOCK_REGISTRY[blockId];
    if (!def) return;
    const uv = getTileUV(def.textures.north);

    let spawned = 0;
    for (const p of this.particles) {
      if (!p.active) {
        p.active = true;
        p.age = 0;
        p.maxAge = 0.45 + Math.random() * 0.35;
        p.gravity = -20;
        p.mesh.visible = true;
        p.mesh.scale.set(1, 1, 1);
        p.mesh.position.set(
          bx + 0.15 + Math.random() * 0.7,
          by + 0.15 + Math.random() * 0.7,
          bz + 0.15 + Math.random() * 0.7
        );
        p.vx = (Math.random() - 0.5) * 4.5;
        p.vy = 2.0 + Math.random() * 3.5;
        p.vz = (Math.random() - 0.5) * 4.5;

        const uvAttr = p.mesh.geometry.getAttribute('uv') as THREE.BufferAttribute;
        for (let f = 0; f < 6; f++) {
          const idx = f * 4;
          uvAttr.setXY(idx + 0, uv.u0, uv.v1);
          uvAttr.setXY(idx + 1, uv.u1, uv.v1);
          uvAttr.setXY(idx + 2, uv.u0, uv.v0);
          uvAttr.setXY(idx + 3, uv.u1, uv.v0);
        }
        uvAttr.needsUpdate = true;

        spawned++;
        if (spawned >= 16) break;
      }
    }
  }

  public spawnExplosionParticles(x: number, y: number, z: number): void {
    const uv = getTileUV(BLOCK_REGISTRY[BlockId.WOOL_WHITE].textures.top);
    let spawned = 0;
    for (const p of this.particles) {
      if (!p.active) {
        p.active = true;
        p.age = 0;
        p.maxAge = 0.7 + Math.random() * 0.5;
        p.gravity = 2.5; // Rising smoke
        p.mesh.visible = true;
        const s = 1.8 + Math.random() * 1.6;
        p.mesh.scale.set(s, s, s);
        p.mesh.position.set(
          x + (Math.random() - 0.5) * 2.2,
          y + (Math.random() - 0.5) * 2.2,
          z + (Math.random() - 0.5) * 2.2
        );
        p.vx = (Math.random() - 0.5) * 8;
        p.vy = 1.5 + Math.random() * 5;
        p.vz = (Math.random() - 0.5) * 8;

        const uvAttr = p.mesh.geometry.getAttribute('uv') as THREE.BufferAttribute;
        for (let f = 0; f < 6; f++) {
          const idx = f * 4;
          uvAttr.setXY(idx + 0, uv.u0, uv.v1);
          uvAttr.setXY(idx + 1, uv.u1, uv.v1);
          uvAttr.setXY(idx + 2, uv.u0, uv.v0);
          uvAttr.setXY(idx + 3, uv.u1, uv.v0);
        }
        uvAttr.needsUpdate = true;

        spawned++;
        if (spawned >= 36) break;
      }
    }
  }

  public update(
    dt: number,
    worldTicks: number,
    playerPos: { x: number; y: number; z: number },
    renderDistanceChunks: number,
    isUnderwater: boolean
  ): { isNight: boolean; skyBrightness: number } {
    this.ambientTimer += dt;
    const dayFraction = (worldTicks % TICKS_PER_DAY) / TICKS_PER_DAY;
    // 0 = Sunrise, 0.25 (6000) = High Noon, 0.5 (12000) = Sunset, 0.75 (18000) = Midnight
    const sunAngle = dayFraction * Math.PI * 2;
    const sunHeight = Math.sin(sunAngle); // +1 at Noon (6000), -1 at Midnight (18000)

    this.celestialGroup.position.set(playerPos.x, playerPos.y, playerPos.z);
    const orbitR = 120;
    this.sunMesh.position.set(Math.cos(sunAngle) * orbitR, Math.sin(sunAngle) * orbitR, -18);
    this.moonMesh.position.set(-Math.cos(sunAngle) * orbitR, -Math.sin(sunAngle) * orbitR, 18);

    const cSunrise = new THREE.Color(0xff9e5e);
    const cNoon = new THREE.Color(0x78a7ff);
    const cSunset = new THREE.Color(0xe86a33);
    const cMidnight = new THREE.Color(0x070b19);
    const cUnderwater = new THREE.Color(0x1d4ed8);

    let skyBrightness = 1.0;
    if (isUnderwater) {
      this.skyColor.copy(cUnderwater);
      skyBrightness = 0.65;
    } else if (sunHeight >= 0.25) {
      // Day
      this.skyColor.copy(cNoon);
      skyBrightness = 1.0;
    } else if (sunHeight >= -0.15) {
      // Sunrise or Sunset transition
      const t = (sunHeight + 0.15) / 0.4;
      const horizonTarget = dayFraction < 0.5 ? cSunrise : cSunset;
      this.skyColor.copy(horizonTarget).lerp(cNoon, t);
      skyBrightness = 0.45 + t * 0.55;
    } else {
      // Night
      const t = Math.min(1, (-sunHeight - 0.15) / 0.45);
      this.skyColor.copy(cSunset).lerp(cMidnight, t);
      skyBrightness = Math.max(0.28, 0.45 - t * 0.17);
    }

    this.scene.background = this.skyColor;
    this.fog.color.copy(this.skyColor);
    this.fog.near = isUnderwater ? 2 : Math.max(12, (renderDistanceChunks - 1.8) * 16);
    this.fog.far = isUnderwater ? 24 : Math.max(28, (renderDistanceChunks - 0.8) * 16);

    // Twinkling stars at night
    const starMat = this.starsPoints.material as THREE.PointsMaterial;
    if (sunHeight < 0) {
      starMat.opacity = Math.min(0.95, -sunHeight * 1.1) * (0.85 + 0.15 * Math.sin(this.ambientTimer * 3));
    } else {
      starMat.opacity = 0;
    }

    // Update pooled particles
    for (const p of this.particles) {
      if (!p.active) continue;
      p.age += dt;
      if (p.age >= p.maxAge) {
        p.active = false;
        p.mesh.visible = false;
        continue;
      }
      p.vy += p.gravity * dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      const lifeRatio = 1 - p.age / p.maxAge;
      p.mesh.scale.setScalar(Math.max(0.1, lifeRatio));
    }

    return {
      isNight: sunHeight < -0.1,
      skyBrightness,
    };
  }

  public dispose(): void {
    this.sunMesh.geometry.dispose();
    (this.sunMesh.material as THREE.Material).dispose();
    this.moonMesh.geometry.dispose();
    (this.moonMesh.material as THREE.Material).dispose();
    this.starsPoints.geometry.dispose();
    (this.starsPoints.material as THREE.Material).dispose();
    this.particles.forEach((p) => {
      p.mesh.geometry.dispose();
    });
    this.sharedParticleMat.dispose();
  }
}
