import * as THREE from "three";
import { GameEngine } from "./GameEngine";
import { CharacterController } from "./CharacterController";

export interface WeaponConfig {
  id: string;
  name: string;
  type: "AR" | "SR" | "SG" | "SMG" | "PISTOL" | "LMG";
  damage: number;
  headshotMultiplier: number;
  fireRate: number; // rounds per minute
  reloadTime: number; // seconds
  magazineSize: number;
  maxAmmo: number;
  range: number;
  spread: number;
  recoilX: number;
  recoilY: number;
  bulletSpeed: number;
  isAutomatic: boolean;
  pellets?: number; // for shotguns
}

export const WEAPON_CONFIGS: Record<string, WeaponConfig> = {
  AR_M416: {
    id: "AR_M416", name: "M416", type: "AR",
    damage: 41, headshotMultiplier: 2.0, fireRate: 750, reloadTime: 2.1,
    magazineSize: 30, maxAmmo: 120, range: 400, spread: 0.03,
    recoilX: 0.02, recoilY: 0.04, bulletSpeed: 900, isAutomatic: true,
  },
  AR_AKM: {
    id: "AR_AKM", name: "AKM", type: "AR",
    damage: 47, headshotMultiplier: 2.0, fireRate: 600, reloadTime: 2.9,
    magazineSize: 30, maxAmmo: 120, range: 350, spread: 0.05,
    recoilX: 0.04, recoilY: 0.06, bulletSpeed: 850, isAutomatic: true,
  },
  SR_AWM: {
    id: "SR_AWM", name: "AWM", type: "SR",
    damage: 120, headshotMultiplier: 2.5, fireRate: 40, reloadTime: 3.5,
    magazineSize: 5, maxAmmo: 20, range: 1000, spread: 0.001,
    recoilX: 0.01, recoilY: 0.12, bulletSpeed: 1200, isAutomatic: false,
  },
  SR_KAR98: {
    id: "SR_KAR98", name: "Kar98k", type: "SR",
    damage: 79, headshotMultiplier: 2.5, fireRate: 60, reloadTime: 3.0,
    magazineSize: 5, maxAmmo: 25, range: 800, spread: 0.002,
    recoilX: 0.01, recoilY: 0.1, bulletSpeed: 1100, isAutomatic: false,
  },
  SG_S686: {
    id: "SG_S686", name: "S686", type: "SG",
    damage: 26, headshotMultiplier: 1.5, fireRate: 120, reloadTime: 2.5,
    magazineSize: 2, maxAmmo: 20, range: 100, spread: 0.15,
    recoilX: 0.05, recoilY: 0.15, bulletSpeed: 600, isAutomatic: false, pellets: 9,
  },
  SMG_UMP: {
    id: "SMG_UMP", name: "UMP45", type: "SMG",
    damage: 39, headshotMultiplier: 1.8, fireRate: 650, reloadTime: 2.3,
    magazineSize: 25, maxAmmo: 100, range: 200, spread: 0.06,
    recoilX: 0.02, recoilY: 0.03, bulletSpeed: 700, isAutomatic: true,
  },
  PISTOL_P18C: {
    id: "PISTOL_P18C", name: "P18C", type: "PISTOL",
    damage: 23, headshotMultiplier: 1.8, fireRate: 900, reloadTime: 1.9,
    magazineSize: 17, maxAmmo: 68, range: 150, spread: 0.08,
    recoilX: 0.03, recoilY: 0.05, bulletSpeed: 600, isAutomatic: true,
  },
  LMG_M249: {
    id: "LMG_M249", name: "M249", type: "LMG",
    damage: 45, headshotMultiplier: 1.8, fireRate: 800, reloadTime: 4.5,
    magazineSize: 100, maxAmmo: 200, range: 500, spread: 0.04,
    recoilX: 0.02, recoilY: 0.03, bulletSpeed: 950, isAutomatic: true,
  },
};

export interface WeaponState {
  config: WeaponConfig;
  currentAmmo: number;
  reserveAmmo: number;
  isReloading: boolean;
  lastFireTime: number;
  recoilAccumX: number;
  recoilAccumY: number;
}

export class WeaponSystem {
  private engine: GameEngine;
  private character: CharacterController;
  private weapons: Map<number, WeaponState> = new Map();
  private equippedSlot: number = 0;
  private recoilRecoveryRate = 0.1;
  private onShootCallbacks: Array<(pos: THREE.Vector3, dir: THREE.Vector3, weapon: string) => void> = [];
  private onHitCallbacks: Array<(targetId: string, damage: number, isHeadshot: boolean, distance: number) => void> = [];
  private raycaster = new THREE.Raycaster();

  constructor(engine: GameEngine, character: CharacterController) {
    this.engine = engine;
    this.character = character;
  }

  public equipWeapon(slot: number, weaponId: string) {
    const config = WEAPON_CONFIGS[weaponId];
    if (!config) return;

    this.weapons.set(slot, {
      config,
      currentAmmo: config.magazineSize,
      reserveAmmo: config.maxAmmo,
      isReloading: false,
      lastFireTime: 0,
      recoilAccumX: 0,
      recoilAccumY: 0,
    });

    this.equippedSlot = slot;
    this.character.state.equippedWeapon = weaponId;
  }

  public getEquipped(): WeaponState | null {
    return this.weapons.get(this.equippedSlot) || null;
  }

  public switchSlot(slot: number) {
    if (this.weapons.has(slot)) {
      this.equippedSlot = slot;
      const w = this.weapons.get(slot)!;
      this.character.state.equippedWeapon = w.config.id;
    }
  }

  public tryShoot(remotePlayerMeshes: Map<string, THREE.Group>): boolean {
    const weapon = this.getEquipped();
    if (!weapon || weapon.isReloading) return false;
    if (weapon.currentAmmo <= 0) {
      this.reload();
      return false;
    }

    const now = Date.now();
    const fireInterval = 60000 / weapon.config.fireRate;
    if (now - weapon.lastFireTime < fireInterval) return false;

    weapon.lastFireTime = now;
    weapon.currentAmmo--;

    const muzzlePos = this.character.getMuzzlePosition();
    const baseDir = this.character.getShootDirection();

    // Apply spread
    const spread = weapon.config.spread * (this.character.state.isAiming ? 0.3 : 1.0);
    const pellets = weapon.config.pellets || 1;

    for (let p = 0; p < pellets; p++) {
      const dir = baseDir.clone();
      dir.x += (Math.random() - 0.5) * spread;
      dir.y += (Math.random() - 0.5) * spread;
      dir.z += (Math.random() - 0.5) * spread;
      dir.normalize();

      // Visual effects
      this.engine.createMuzzleFlash(muzzlePos.clone(), dir.clone());

      // Raycast hit detection
      this.raycaster.set(muzzlePos, dir);
      this.raycaster.far = weapon.config.range;

      const targets: THREE.Object3D[] = [];
      remotePlayerMeshes.forEach(mesh => targets.push(mesh));

      const hits = this.raycaster.intersectObjects(targets, true);
      if (hits.length > 0) {
        const hit = hits[0];
        const distance = hit.distance;
        const hitPoint = hit.point;

        // Determine headshot
        const isHeadshot = hit.object.name === "head" || hitPoint.y > (hit.object.position.y + 1.3);

        // Distance falloff
        const falloff = Math.max(0.3, 1 - distance / weapon.config.range);
        let damage = weapon.config.damage * falloff;
        if (isHeadshot) damage *= weapon.config.headshotMultiplier;

        // Find which player was hit
        remotePlayerMeshes.forEach((mesh, playerId) => {
          if (mesh.getObjectById(hit.object.id) || hit.object === mesh) {
            for (const cb of this.onHitCallbacks) {
              cb(playerId, damage, isHeadshot, distance);
            }
          }
        });

        this.engine.createHitEffect(hitPoint, isHeadshot);
        this.engine.createBulletTracer(muzzlePos.clone(), hitPoint);
      } else {
        // Tracer to max range
        const endPoint = muzzlePos.clone().add(dir.clone().multiplyScalar(weapon.config.range));
        this.engine.createBulletTracer(muzzlePos.clone(), endPoint);
      }
    }

    // Apply recoil
    weapon.recoilAccumX += (Math.random() - 0.5) * weapon.config.recoilX;
    weapon.recoilAccumY += weapon.config.recoilY;
    this.character.lookAt(weapon.recoilAccumX * 0.5, -weapon.recoilAccumY * 0.5, 1);

    for (const cb of this.onShootCallbacks) {
      cb(muzzlePos, baseDir, weapon.config.id);
    }

    return true;
  }

  public reload() {
    const weapon = this.getEquipped();
    if (!weapon || weapon.isReloading || weapon.reserveAmmo <= 0) return;
    if (weapon.currentAmmo === weapon.config.magazineSize) return;

    weapon.isReloading = true;
    setTimeout(() => {
      if (!weapon.isReloading) return;
      const needed = weapon.config.magazineSize - weapon.currentAmmo;
      const available = Math.min(needed, weapon.reserveAmmo);
      weapon.currentAmmo += available;
      weapon.reserveAmmo -= available;
      weapon.isReloading = false;
    }, weapon.config.reloadTime * 1000);
  }

  public addAmmo(ammoType: string, amount: number) {
    this.weapons.forEach(weapon => {
      const ammoTypes: Record<string, string[]> = {
        "5.56mm": ["AR_M416", "LMG_M249"],
        "7.62mm": ["AR_AKM", "SR_KAR98"],
        ".300Mag": ["SR_AWM"],
        "12gauge": ["SG_S686"],
        "9mm": ["SMG_UMP", "PISTOL_P18C"],
      };
      const compatible = ammoTypes[ammoType] || [];
      if (compatible.includes(weapon.config.id)) {
        weapon.reserveAmmo = Math.min(weapon.reserveAmmo + amount, weapon.config.maxAmmo);
      }
    });
  }

  public update(delta: number) {
    // Recoil recovery
    this.weapons.forEach(weapon => {
      weapon.recoilAccumX *= (1 - this.recoilRecoveryRate);
      weapon.recoilAccumY *= (1 - this.recoilRecoveryRate);
    });
  }

  public onShoot(callback: (pos: THREE.Vector3, dir: THREE.Vector3, weapon: string) => void) {
    this.onShootCallbacks.push(callback);
  }

  public onHit(callback: (targetId: string, damage: number, isHeadshot: boolean, distance: number) => void) {
    this.onHitCallbacks.push(callback);
  }

  public getAmmoDisplay(): { current: number; reserve: number; isReloading: boolean } {
    const w = this.getEquipped();
    if (!w) return { current: 0, reserve: 0, isReloading: false };
    return { current: w.currentAmmo, reserve: w.reserveAmmo, isReloading: w.isReloading };
  }
}

// Loot System
export interface LootItem3D {
  id: string;
  type: string;
  name: string;
  position: THREE.Vector3;
  quantity: number;
  mesh: THREE.Group;
}

export class LootSystem {
  private engine: GameEngine;
  private lootItems: Map<string, LootItem3D> = new Map();
  private pickupRange = 3;

  constructor(engine: GameEngine) {
    this.engine = engine;
  }

  public spawnLoot(id: string, type: string, name: string, position: { x: number; y: number; z: number }, quantity: number) {
    if (this.lootItems.has(id)) return;

    const mesh = this.createLootMesh(type, name);
    const terrainY = this.engine.getTerrainHeight(position.x, position.z);
    mesh.position.set(position.x, terrainY + 0.5, position.z);

    this.engine.scene.add(mesh);
    this.lootItems.set(id, {
      id, type, name,
      position: new THREE.Vector3(position.x, terrainY + 0.5, position.z),
      quantity,
      mesh,
    });
  }

  private createLootMesh(type: string, name: string): THREE.Group {
    const group = new THREE.Group();

    const colors: Record<string, number> = {
      weapon: 0xffaa00,
      ammo: 0x00ff88,
      heal: 0xff4444,
      armor: 0x4444ff,
      throwable: 0xff8800,
    };

    const color = colors[type] || 0xffffff;

    // Base platform
    const baseGeo = new THREE.CylinderGeometry(0.4, 0.4, 0.05, 8);
    const baseMat = new THREE.MeshBasicMaterial({ color: 0x111111 });
    const base = new THREE.Mesh(baseGeo, baseMat);
    group.add(base);

    // Item icon
    const iconGeo = type === "weapon"
      ? new THREE.BoxGeometry(0.6, 0.1, 0.2)
      : new THREE.BoxGeometry(0.3, 0.3, 0.3);
    const iconMat = new THREE.MeshBasicMaterial({ color });
    const icon = new THREE.Mesh(iconGeo, iconMat);
    icon.position.y = 0.2;
    group.add(icon);

    // Glow ring
    const ringGeo = new THREE.TorusGeometry(0.5, 0.05, 8, 32);
    const ringMat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.7 });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.05;
    group.add(ring);

    // Animate rotation
    const startTime = Date.now();
    const animate = () => {
      if (!group.parent) return;
      const t = (Date.now() - startTime) / 1000;
      icon.rotation.y = t * 2;
      ring.rotation.z = t;
      icon.position.y = 0.2 + Math.sin(t * 3) * 0.05;
      requestAnimationFrame(animate);
    };
    animate();

    return group;
  }

  public removeLoot(id: string) {
    const item = this.lootItems.get(id);
    if (!item) return;
    this.engine.scene.remove(item.mesh);
    this.lootItems.delete(id);
  }

  public getNearbyLoot(playerPos: THREE.Vector3): LootItem3D[] {
    const nearby: LootItem3D[] = [];
    this.lootItems.forEach(item => {
      const dist = playerPos.distanceTo(item.position);
      if (dist <= this.pickupRange) nearby.push(item);
    });
    return nearby;
  }

  public clearAll() {
    this.lootItems.forEach(item => this.engine.scene.remove(item.mesh));
    this.lootItems.clear();
  }
}
