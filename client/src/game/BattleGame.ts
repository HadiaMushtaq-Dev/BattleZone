import * as THREE from "three";
import { createNoise2D } from "simplex-noise";

// ─── Types ────────────────────────────────────────────────────────────────────
export interface GameStateUpdate {
  health: number;
  armor: number;
  ammo: { current: number; reserve: number; isReloading: boolean };
  weaponName: string;
  kills: number;
  aliveCount: number;
  totalPlayers: number;
  zonePhase: number;
  zoneTimeLeft: number;
  isInZone: boolean;
  damageFlash: number;
  killFeed: KillEntry[];
  nearbyLoot: LootItem[];
  phase: GamePhase;
  placement: number;
  matchTime: number;
  enemies: EnemyState[];
  playerPos: { x: number; z: number };
  zoneCenter: { x: number; z: number };
  zoneRadius: number;
}

export type GamePhase = "menu" | "playing" | "dead" | "won";

export interface KillEntry {
  killer: string;
  victim: string;
  weapon: string;
  headshot: boolean;
  time: number;
}

export interface LootItem {
  id: string;
  name: string;
  type: string;
  distance: number;
}

export interface EnemyState {
  id: string;
  health: number;
  maxHealth: number;
  pos: { x: number; z: number };
  name: string;
  isShooting: boolean;
}

// ─── Weapon Definitions ───────────────────────────────────────────────────────
const WEAPONS = {
  AR_M416:  { name: "M416",    damage: 41, rpm: 750, mag: 30, reserve: 120, spread: 0.03, range: 200, reloadTime: 2.2, color: 0x888888 },
  AR_AKM:   { name: "AKM",     damage: 47, rpm: 600, mag: 30, reserve: 120, spread: 0.05, range: 180, reloadTime: 2.5, color: 0x664422 },
  SMG_UMP:  { name: "UMP45",   damage: 35, rpm: 600, mag: 25, reserve: 100, spread: 0.04, range: 120, reloadTime: 2.0, color: 0x445566 },
  SG_S686:  { name: "S686",    damage: 90, rpm: 60,  mag: 2,  reserve: 20,  spread: 0.15, range: 40,  reloadTime: 3.0, color: 0x553311, pellets: 9 },
  SR_AWM:   { name: "AWM",     damage: 120,rpm: 40,  mag: 5,  reserve: 20,  spread: 0.01, range: 500, reloadTime: 3.5, color: 0x336633 },
  PISTOL:   { name: "P18C",    damage: 23, rpm: 900, mag: 17, reserve: 68,  spread: 0.06, range: 80,  reloadTime: 1.8, color: 0x777777 },
};
type WeaponKey = keyof typeof WEAPONS;

// ─── Sound Manager ────────────────────────────────────────────────────────────
class SoundManager {
  private ctx: AudioContext | null = null;
  private enabled = true;

  private getCtx(): AudioContext {
    if (!this.ctx) this.ctx = new AudioContext();
    if (this.ctx.state === "suspended") this.ctx.resume();
    return this.ctx;
  }

  playGunshot(type: "rifle" | "shotgun" | "sniper" | "pistol" = "rifle") {
    if (!this.enabled) return;
    try {
      const ctx = this.getCtx();
      const buf = ctx.createBuffer(1, ctx.sampleRate * 0.15, ctx.sampleRate);
      const data = buf.getChannelData(0);
      const attack = type === "sniper" ? 0.001 : 0.002;
      const decay = type === "shotgun" ? 0.12 : type === "sniper" ? 0.13 : 0.08;
      for (let i = 0; i < data.length; i++) {
        const t = i / ctx.sampleRate;
        const env = t < attack ? t / attack : Math.exp(-(t - attack) / decay);
        data[i] = (Math.random() * 2 - 1) * env * (type === "sniper" ? 1.2 : 0.9);
      }
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const gain = ctx.createGain();
      gain.gain.value = type === "sniper" ? 0.7 : type === "shotgun" ? 0.8 : 0.5;
      const filter = ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = type === "sniper" ? 2000 : 4000;
      src.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      src.start();
    } catch {}
  }

  playHit() {
    if (!this.enabled) return;
    try {
      const ctx = this.getCtx();
      const buf = ctx.createBuffer(1, ctx.sampleRate * 0.05, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < data.length; i++) {
        const t = i / ctx.sampleRate;
        data[i] = (Math.random() * 2 - 1) * Math.exp(-t * 50) * 0.8;
      }
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const gain = ctx.createGain();
      gain.gain.value = 0.6;
      src.connect(gain);
      gain.connect(ctx.destination);
      src.start();
    } catch {}
  }

  playFootstep() {
    if (!this.enabled) return;
    try {
      const ctx = this.getCtx();
      const buf = ctx.createBuffer(1, ctx.sampleRate * 0.06, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < data.length; i++) {
        const t = i / ctx.sampleRate;
        data[i] = (Math.random() * 2 - 1) * Math.exp(-t * 40) * 0.3;
      }
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const gain = ctx.createGain();
      gain.gain.value = 0.2;
      const filter = ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = 800;
      src.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      src.start();
    } catch {}
  }

  playReload() {
    if (!this.enabled) return;
    try {
      const ctx = this.getCtx();
      const buf = ctx.createBuffer(1, ctx.sampleRate * 0.3, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < data.length; i++) {
        const t = i / ctx.sampleRate;
        const click1 = Math.exp(-Math.abs(t - 0.05) * 200) * 0.8;
        const click2 = Math.exp(-Math.abs(t - 0.2) * 200) * 0.6;
        data[i] = (Math.random() * 2 - 1) * 0.1 + click1 + click2;
      }
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const gain = ctx.createGain();
      gain.gain.value = 0.4;
      src.connect(gain);
      gain.connect(ctx.destination);
      src.start();
    } catch {}
  }

  playKill() {
    if (!this.enabled) return;
    try {
      const ctx = this.getCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.frequency.setValueAtTime(880, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(440, ctx.currentTime + 0.1);
      gain.gain.setValueAtTime(0.3, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.15);
      osc.start();
      osc.stop(ctx.currentTime + 0.15);
    } catch {}
  }

  playZoneDamage() {
    if (!this.enabled) return;
    try {
      const ctx = this.getCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sawtooth";
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.frequency.setValueAtTime(200, ctx.currentTime);
      gain.gain.setValueAtTime(0.2, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.3);
      osc.start();
      osc.stop(ctx.currentTime + 0.3);
    } catch {}
  }

  playAmbient() {
    if (!this.enabled) return;
    try {
      const ctx = this.getCtx();
      // Wind-like ambient noise
      const bufLen = ctx.sampleRate * 3;
      const buf = ctx.createBuffer(1, bufLen, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < bufLen; i++) data[i] = (Math.random() * 2 - 1) * 0.04;
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = "bandpass";
      filter.frequency.value = 300;
      filter.Q.value = 0.5;
      const gain = ctx.createGain();
      gain.gain.value = 0.08;
      src.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      src.start();
    } catch {}
  }

  setEnabled(v: boolean) { this.enabled = v; }
}

// ─── Enemy Bot ────────────────────────────────────────────────────────────────
class EnemyBot {
  public mesh: THREE.Group;
  public health: number = 100;
  public maxHealth: number = 100;
  public id: string;
  public name: string;
  public isAlive: boolean = true;
  public isShooting: boolean = false;

  private position: THREE.Vector3;
  private velocity: THREE.Vector3 = new THREE.Vector3();
  private targetPosition: THREE.Vector3 = new THREE.Vector3();
  private state: "patrol" | "chase" | "attack" | "flee" = "patrol";
  private stateTimer: number = 0;
  private shootTimer: number = 0;
  private shootCooldown: number = 0;
  private patrolTimer: number = 0;
  private headMesh: THREE.Mesh;
  private bodyMesh: THREE.Mesh;
  private healthBarBg: THREE.Mesh;
  private healthBarFill: THREE.Mesh;
  private nameLabel: THREE.Sprite;
  private deathTimer: number = 0;
  private footstepTimer: number = 0;
  private weaponKey: WeaponKey;
  private scene: THREE.Scene;

  constructor(scene: THREE.Scene, id: string, name: string, x: number, z: number, y: number) {
    this.scene = scene;
    this.id = id;
    this.name = name;
    this.position = new THREE.Vector3(x, y + 1.8, z);
    this.weaponKey = (["AR_M416", "AR_AKM", "SMG_UMP", "PISTOL"] as WeaponKey[])[Math.floor(Math.random() * 4)];

    this.mesh = new THREE.Group();

    // Body (torso)
    const bodyGeo = new THREE.BoxGeometry(0.7, 1.1, 0.4);
    const bodyMat = new THREE.MeshLambertMaterial({ color: this.getEnemyColor() });
    this.bodyMesh = new THREE.Mesh(bodyGeo, bodyMat);
    this.bodyMesh.position.y = 0;
    this.bodyMesh.castShadow = true;
    this.mesh.add(this.bodyMesh);

    // Head
    const headGeo = new THREE.BoxGeometry(0.45, 0.45, 0.45);
    const headMat = new THREE.MeshLambertMaterial({ color: 0xffcc99 });
    this.headMesh = new THREE.Mesh(headGeo, headMat);
    this.headMesh.position.y = 0.78;
    this.headMesh.castShadow = true;
    this.mesh.add(this.headMesh);

    // Arms
    const armGeo = new THREE.BoxGeometry(0.2, 0.8, 0.2);
    const armMat = new THREE.MeshLambertMaterial({ color: this.getEnemyColor() });
    const leftArm = new THREE.Mesh(armGeo, armMat);
    leftArm.position.set(-0.45, -0.1, 0);
    this.mesh.add(leftArm);
    const rightArm = new THREE.Mesh(armGeo, armMat);
    rightArm.position.set(0.45, -0.1, 0);
    this.mesh.add(rightArm);

    // Legs
    const legGeo = new THREE.BoxGeometry(0.28, 0.9, 0.28);
    const legMat = new THREE.MeshLambertMaterial({ color: 0x222244 });
    const leftLeg = new THREE.Mesh(legGeo, legMat);
    leftLeg.position.set(-0.2, -0.95, 0);
    this.mesh.add(leftLeg);
    const rightLeg = new THREE.Mesh(legGeo, legMat);
    rightLeg.position.set(0.2, -0.95, 0);
    this.mesh.add(rightLeg);

    // Weapon visual
    const weaponGeo = new THREE.BoxGeometry(0.1, 0.1, 0.6);
    const weaponMat = new THREE.MeshLambertMaterial({ color: WEAPONS[this.weaponKey].color });
    const weaponMesh = new THREE.Mesh(weaponGeo, weaponMat);
    weaponMesh.position.set(0.5, -0.1, 0.3);
    this.mesh.add(weaponMesh);

    // Health bar background
    const hbBgGeo = new THREE.PlaneGeometry(0.8, 0.08);
    const hbBgMat = new THREE.MeshBasicMaterial({ color: 0x330000, side: THREE.DoubleSide });
    this.healthBarBg = new THREE.Mesh(hbBgGeo, hbBgMat);
    this.healthBarBg.position.y = 1.4;
    this.mesh.add(this.healthBarBg);

    // Health bar fill
    const hbFillGeo = new THREE.PlaneGeometry(0.8, 0.08);
    const hbFillMat = new THREE.MeshBasicMaterial({ color: 0x00ff44, side: THREE.DoubleSide });
    this.healthBarFill = new THREE.Mesh(hbFillGeo, hbFillMat);
    this.healthBarFill.position.y = 1.4;
    this.healthBarFill.position.z = 0.001;
    this.mesh.add(this.healthBarFill);

    // Name sprite
    this.nameLabel = this.createNameSprite(name);
    this.nameLabel.position.y = 1.7;
    this.mesh.add(this.nameLabel);

    // Neon outline
    const outlineGeo = new THREE.BoxGeometry(0.75, 1.15, 0.45);
    const outlineMat = new THREE.MeshBasicMaterial({ color: 0xff0044, wireframe: true });
    const outline = new THREE.Mesh(outlineGeo, outlineMat);
    this.mesh.add(outline);

    this.mesh.position.copy(this.position);
    scene.add(this.mesh);

    // Random patrol target
    this.setNewPatrolTarget();
  }

  private getEnemyColor(): number {
    const colors = [0xff2222, 0xcc44ff, 0xff6600, 0x00cc88, 0xff4488];
    return colors[Math.floor(Math.random() * colors.length)];
  }

  private createNameSprite(name: string): THREE.Sprite {
    const canvas = document.createElement("canvas");
    canvas.width = 256;
    canvas.height = 64;
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "rgba(0,0,0,0.7)";
    ctx.fillRect(0, 0, 256, 64);
    ctx.fillStyle = "#ff4444";
    ctx.font = "bold 20px 'Share Tech Mono', monospace";
    ctx.textAlign = "center";
    ctx.fillText(name, 128, 40);
    const tex = new THREE.CanvasTexture(canvas);
    const mat = new THREE.SpriteMaterial({ map: tex, transparent: true });
    const sprite = new THREE.Sprite(mat);
    sprite.scale.set(1.5, 0.4, 1);
    return sprite;
  }

  private setNewPatrolTarget() {
    const angle = Math.random() * Math.PI * 2;
    const dist = 20 + Math.random() * 60;
    this.targetPosition.set(
      this.position.x + Math.cos(angle) * dist,
      this.position.y,
      this.position.z + Math.sin(angle) * dist
    );
    this.targetPosition.x = Math.max(-480, Math.min(480, this.targetPosition.x));
    this.targetPosition.z = Math.max(-480, Math.min(480, this.targetPosition.z));
  }

  update(delta: number, playerPos: THREE.Vector3, getHeight: (x: number, z: number) => number, onShoot: (pos: THREE.Vector3, dir: THREE.Vector3) => void, cameraPos?: THREE.Vector3): void {
    if (!this.isAlive) {
      this.deathTimer += delta;
      if (this.deathTimer < 3) {
        this.mesh.rotation.z = Math.min(Math.PI / 2, this.deathTimer * 1.5);
        this.mesh.position.y = Math.max(getHeight(this.mesh.position.x, this.mesh.position.z), this.mesh.position.y - delta * 2);
      }
      return;
    }

    const distToPlayer = this.position.distanceTo(playerPos);
    this.stateTimer += delta;

    // State machine
    if (distToPlayer < 20) {
      this.state = "attack";
    } else if (distToPlayer < 120) {
      this.state = "chase";
    } else if (this.health < 30) {
      this.state = "flee";
    } else {
      if (this.stateTimer > 5) {
        this.state = "patrol";
        this.stateTimer = 0;
        this.setNewPatrolTarget();
      }
    }

    // Movement
    const speed = this.state === "flee" ? 6 : this.state === "chase" ? 5 : 3;
    let moveDir = new THREE.Vector3();

    if (this.state === "patrol") {
      moveDir.subVectors(this.targetPosition, this.position).normalize();
      const distToTarget = this.position.distanceTo(this.targetPosition);
      if (distToTarget < 3) this.setNewPatrolTarget();
    } else if (this.state === "chase" || this.state === "attack") {
      moveDir.subVectors(playerPos, this.position).normalize();
    } else if (this.state === "flee") {
      moveDir.subVectors(this.position, playerPos).normalize();
    }

    // Apply movement
    if (this.state !== "attack") {
      this.position.x += moveDir.x * speed * delta;
      this.position.z += moveDir.z * speed * delta;
      this.position.x = Math.max(-490, Math.min(490, this.position.x));
      this.position.z = Math.max(-490, Math.min(490, this.position.z));

      // Footstep sounds (handled externally)
      this.footstepTimer += delta;
    }

    // Terrain following
    const terrainY = getHeight(this.position.x, this.position.z);
    this.position.y = terrainY + 1.0;

    // Shooting
    this.shootCooldown = Math.max(0, this.shootCooldown - delta);
    const weapon = WEAPONS[this.weaponKey];
    const fireInterval = 60 / weapon.rpm;

    if ((this.state === "attack" || (this.state === "chase" && distToPlayer < 80)) && this.shootCooldown <= 0) {
      const dirToPlayer = new THREE.Vector3().subVectors(playerPos, this.position).normalize();
      // Add spread
      dirToPlayer.x += (Math.random() - 0.5) * weapon.spread * 3;
      dirToPlayer.z += (Math.random() - 0.5) * weapon.spread * 3;
      dirToPlayer.normalize();

      const shootPos = this.position.clone().add(new THREE.Vector3(0, 0.5, 0));
      onShoot(shootPos, dirToPlayer);
      this.shootCooldown = fireInterval;
      this.isShooting = true;
      this.shootTimer = 0.15;
    } else {
      this.shootTimer = Math.max(0, this.shootTimer - delta);
      this.isShooting = this.shootTimer > 0;
    }

    // Update mesh
    this.mesh.position.copy(this.position);
    if (moveDir.length() > 0.1 && this.state !== "attack") {
      const angle = Math.atan2(moveDir.x, moveDir.z);
      this.mesh.rotation.y = angle;
    } else if (this.state === "attack" || this.state === "chase") {
      const dirToP = new THREE.Vector3().subVectors(playerPos, this.position);
      this.mesh.rotation.y = Math.atan2(dirToP.x, dirToP.z);
    }

    // Animate body bob
    const bobSpeed = this.state === "patrol" ? 3 : 6;
    this.bodyMesh.position.y = Math.sin(Date.now() * 0.001 * bobSpeed) * 0.05;

    // Health bar
    const hpRatio = this.health / this.maxHealth;
    (this.healthBarFill.material as THREE.MeshBasicMaterial).color.setHex(
      hpRatio > 0.6 ? 0x00ff44 : hpRatio > 0.3 ? 0xffaa00 : 0xff2200
    );
    this.healthBarFill.scale.x = hpRatio;
    this.healthBarFill.position.x = -(1 - hpRatio) * 0.4;

    // Always face camera (health bar + name)
    if (cameraPos) {
      this.healthBarBg.lookAt(cameraPos);
      this.nameLabel.lookAt(cameraPos);
    }

    // Shooting flash
    if (this.isShooting) {
      const flashLight = new THREE.PointLight(0xffaa00, 3, 5);
      flashLight.position.copy(this.position).add(new THREE.Vector3(0, 0.5, 0));
      this.scene.add(flashLight);
      setTimeout(() => this.scene.remove(flashLight), 50);
    }
  }

  takeDamage(damage: number): boolean {
    this.health = Math.max(0, this.health - damage);
    if (this.health <= 0 && this.isAlive) {
      this.isAlive = false;
      this.deathTimer = 0;
      // Turn red on death
      (this.bodyMesh.material as THREE.MeshLambertMaterial).color.setHex(0x440000);
      (this.headMesh.material as THREE.MeshLambertMaterial).color.setHex(0x440000);
      return true; // killed
    }
    // Flash red on hit
    const origColor = (this.bodyMesh.material as THREE.MeshLambertMaterial).color.getHex();
    (this.bodyMesh.material as THREE.MeshLambertMaterial).color.setHex(0xff0000);
    setTimeout(() => {
      if (this.bodyMesh) (this.bodyMesh.material as THREE.MeshLambertMaterial).color.setHex(origColor);
    }, 100);
    return false;
  }

  getState(): EnemyState {
    return {
      id: this.id,
      health: this.health,
      maxHealth: this.maxHealth,
      pos: { x: this.position.x, z: this.position.z },
      name: this.name,
      isShooting: this.isShooting,
    };
  }

  dispose() {
    this.scene.remove(this.mesh);
  }
}

// ─── Bullet ───────────────────────────────────────────────────────────────────
interface Bullet {
  mesh: THREE.Mesh;
  velocity: THREE.Vector3;
  lifetime: number;
  ownerId: string; // "player" or enemy id
  damage: number;
  isHeadshot?: boolean;
}

// ─── Loot Pickup ─────────────────────────────────────────────────────────────
interface LootPickup {
  id: string;
  mesh: THREE.Group;
  position: THREE.Vector3;
  type: "ammo" | "health" | "armor" | "weapon";
  name: string;
  value: number;
  weaponKey?: WeaponKey;
}

// ─── Main Battle Game Class ───────────────────────────────────────────────────
export class BattleGame {
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private renderer: THREE.WebGLRenderer;
  private clock: THREE.Clock;
  private canvas: HTMLCanvasElement;

  // Terrain
  private terrainMesh!: THREE.Mesh;
  private terrainData: Float32Array = new Float32Array(0);
  private readonly MAP_SIZE = 1000;
  private readonly SEGMENTS = 100;

  // Player — start high so they fall to terrain
  private playerPos: THREE.Vector3 = new THREE.Vector3(0, 50, 0);
  private playerVel: THREE.Vector3 = new THREE.Vector3();
  private playerYaw: number = 0;
  private playerPitch: number = -0.15; // slight downward tilt to see terrain
  private isOnGround: boolean = false;
  private isCrouching: boolean = false;
  private isSprinting: boolean = false;
  private isAiming: boolean = false;
  private playerHeight: number = 1.8;
  private footstepTimer: number = 0;
  private footstepInterval: number = 0.4;

  // Weapons
  private currentWeaponKey: WeaponKey = "AR_M416";
  private weapons: Map<WeaponKey, { ammo: number; reserve: number; isReloading: boolean; reloadTimer: number }> = new Map();
  private shootCooldown: number = 0;
  private muzzleFlashTimer: number = 0;
  private muzzleFlashMesh: THREE.Mesh | null = null;
  private recoilOffset: number = 0;

  // Enemies
  private enemies: EnemyBot[] = [];
  private readonly ENEMY_COUNT = 15;
  private enemyNames = ["GHOST-7","VIPER","NEXUS","CIPHER","ROGUE","PHANTOM","BLADE","STORM","ECHO","TITAN","WRAITH","NOVA","APEX","ZERO","KIRA"];

  // Bullets
  private bullets: Bullet[] = [];
  private bulletGeo: THREE.SphereGeometry;
  private playerBulletMat: THREE.MeshBasicMaterial;
  private enemyBulletMat: THREE.MeshBasicMaterial;

  // Loot
  private lootItems: LootPickup[] = [];

  // Game state
  private health: number = 100;
  private armor: number = 50;
  private kills: number = 0;
  private damageFlash: number = 0;
  private screenShake: number = 0;
  private killFeed: KillEntry[] = [];
  private phase: GamePhase = "playing";
  private matchStartTime: number = Date.now();
  private placement: number = 0;

  // Safe zone
  private zoneCenter: THREE.Vector3 = new THREE.Vector3(0, 0, 0);
  private zoneRadius: number = 400;
  private zoneTargetRadius: number = 400;
  private zonePhase: number = 1;
  private zoneTimer: number = 60;
  private zoneDamageTimer: number = 0;
  private zoneRing: THREE.Mesh | null = null;
  private readonly ZONE_PHASES = [
    { radius: 400, shrinkTo: 250, duration: 90, damage: 1 },
    { radius: 250, shrinkTo: 150, duration: 75, damage: 2 },
    { radius: 150, shrinkTo: 80,  duration: 60, damage: 3 },
    { radius: 80,  shrinkTo: 40,  duration: 45, damage: 5 },
    { radius: 40,  shrinkTo: 15,  duration: 30, damage: 8 },
    { radius: 15,  shrinkTo: 5,   duration: 20, damage: 12 },
    { radius: 5,   shrinkTo: 0,   duration: 15, damage: 20 },
  ];

  // Input
  private keys: Set<string> = new Set();
  private isPointerLocked: boolean = false;
  private mouseDX: number = 0;
  private mouseDY: number = 0;

  // Callbacks
  private onStateUpdate: ((state: GameStateUpdate) => void) | null = null;
  private onKill: ((entry: KillEntry) => void) | null = null;
  private onDamage: ((amount: number) => void) | null = null;
  private onPointerLockChange: ((locked: boolean) => void) | null = null;

  // Sound
  private sound: SoundManager = new SoundManager();

  // Particles
  private particles: Array<{ mesh: THREE.Mesh; vel: THREE.Vector3; life: number }> = [];

  // Respawn bots timer
  private botRespawnTimer: number = 0;

  // Animation frame
  private animId: number = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;

    // Scene
    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(0x0a1020, 0.0006);
    this.scene.background = new THREE.Color(0x0a1020);

    // Camera — use window dimensions for correct aspect ratio
    this.camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 2000);

    // Renderer — use window size directly since canvas may not be painted yet
    const W = window.innerWidth;
    const H = window.innerHeight;
    canvas.width = W;
    canvas.height = H;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.renderer.setSize(W, H, false);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.9;

    this.clock = new THREE.Clock();

    // Geometry reuse
    this.bulletGeo = new THREE.SphereGeometry(0.05, 4, 4);
    this.playerBulletMat = new THREE.MeshBasicMaterial({ color: 0xffff00 });
    this.enemyBulletMat = new THREE.MeshBasicMaterial({ color: 0xff4400 });

    this.setupLighting();
    this.setupSkybox();
    this.generateTerrain();
    this.generateEnvironment();
    this.spawnLoot();
    this.spawnEnemies();
    this.setupZone();
    this.setupWeapons();
    this.setupInput();
    this.setupResize();

    this.startRenderLoop();
  }

  // ─── Setup ──────────────────────────────────────────────────────────────────
  private setupLighting() {
    this.scene.add(new THREE.AmbientLight(0x334466, 1.2));
    const sun = new THREE.DirectionalLight(0xfff5e0, 1.8);
    sun.position.set(200, 400, 100);
    sun.castShadow = true;
    sun.shadow.mapSize.width = 1024;
    sun.shadow.mapSize.height = 1024;
    sun.shadow.camera.near = 0.5;
    sun.shadow.camera.far = 1200;
    sun.shadow.camera.left = -600;
    sun.shadow.camera.right = 600;
    sun.shadow.camera.top = 600;
    sun.shadow.camera.bottom = -600;
    this.scene.add(sun);
    const cyan = new THREE.DirectionalLight(0x00ffff, 0.3);
    cyan.position.set(-100, 50, -100);
    this.scene.add(cyan);
    const mag = new THREE.DirectionalLight(0xff00ff, 0.2);
    mag.position.set(100, 20, -200);
    this.scene.add(mag);
    const fill = new THREE.DirectionalLight(0x8899aa, 0.6);
    fill.position.set(0, 100, 200);
    this.scene.add(fill);
  }

  private setupSkybox() {
    const skyGeo = new THREE.SphereGeometry(1400, 16, 16);
    const skyMat = new THREE.ShaderMaterial({
      uniforms: {
        topColor: { value: new THREE.Color(0x000510) },
        bottomColor: { value: new THREE.Color(0x0a0a1a) },
      },
      vertexShader: `varying vec3 vPos; void main() { vPos = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
      fragmentShader: `uniform vec3 topColor; uniform vec3 bottomColor; varying vec3 vPos; void main() { float h = normalize(vPos).y * 0.5 + 0.5; gl_FragColor = vec4(mix(bottomColor, topColor, h), 1.0); }`,
      side: THREE.BackSide,
    });
    this.scene.add(new THREE.Mesh(skyGeo, skyMat));

    // Stars
    const starGeo = new THREE.BufferGeometry();
    const pos = new Float32Array(2000 * 3);
    for (let i = 0; i < 2000; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const r = 1300;
      pos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      pos[i * 3 + 1] = r * Math.cos(phi);
      pos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
    }
    starGeo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    this.scene.add(new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xffffff, size: 1.5 })));
  }

  private generateTerrain() {
    const noise2D = createNoise2D(() => 0.42);
    const size = this.MAP_SIZE;
    const segs = this.SEGMENTS;
    const geo = new THREE.PlaneGeometry(size, size, segs, segs);
    geo.rotateX(-Math.PI / 2);

    const positions = geo.attributes.position;
    const count = positions.count;
    this.terrainData = new Float32Array(count);

    for (let i = 0; i < count; i++) {
      const x = positions.getX(i);
      const z = positions.getZ(i);
      const nx = x / size, nz = z / size;
      let h = noise2D(nx * 2, nz * 2) * 12 + noise2D(nx * 5, nz * 5) * 5 + noise2D(nx * 10, nz * 10) * 2;
      const d = Math.sqrt(x * x + z * z);
      if (d < 60) h *= d / 60;
      positions.setY(i, h);
      this.terrainData[i] = h;
    }
    geo.computeVertexNormals();

    const colors = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const h = this.terrainData[i];
      if (h < 1)       { colors[i*3]=0.25; colors[i*3+1]=0.35; colors[i*3+2]=0.15; }
      else if (h < 6)  { colors[i*3]=0.18; colors[i*3+1]=0.30; colors[i*3+2]=0.08; }
      else if (h < 12) { colors[i*3]=0.35; colors[i*3+1]=0.28; colors[i*3+2]=0.18; }
      else             { colors[i*3]=0.45; colors[i*3+1]=0.42; colors[i*3+2]=0.40; }
    }
    geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));

    this.terrainMesh = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true }));
    this.terrainMesh.receiveShadow = true;
    this.scene.add(this.terrainMesh);

    // Water
    const waterGeo = new THREE.PlaneGeometry(size * 2, size * 2);
    waterGeo.rotateX(-Math.PI / 2);
    const water = new THREE.Mesh(waterGeo, new THREE.MeshPhongMaterial({ color: 0x001133, transparent: true, opacity: 0.8, shininess: 80 }));
    water.position.y = 0.3;
    this.scene.add(water);
  }

  private generateEnvironment() {
    const rng = this.seededRandom(42);

    // Buildings
    const zones = [[-200,-200,12],[200,200,10],[-150,250,7],[300,-100,8],[-300,100,6],[0,300,5],[-250,-350,4]];
    for (const [bx, bz, count] of zones) {
      for (let i = 0; i < count; i++) {
        const x = bx + (rng() - 0.5) * 80;
        const z = bz + (rng() - 0.5) * 80;
        const w = 8 + rng() * 18, h = 5 + rng() * 20, d = 8 + rng() * 18;
        const y = this.getTerrainHeight(x, z);
        const group = new THREE.Group();
        const buildMat = new THREE.MeshLambertMaterial({ color: new THREE.Color(0.12 + rng() * 0.08, 0.12 + rng() * 0.08, 0.18 + rng() * 0.08) });
        const building = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), buildMat);
        building.castShadow = true;
        building.receiveShadow = true;
        group.add(building);
        // Windows
        const wRows = Math.floor(h / 3.5), wCols = Math.floor(w / 3);
        for (let wr = 0; wr < wRows; wr++) {
          for (let wc = 0; wc < wCols; wc++) {
            if (rng() > 0.4) {
              const lit = rng() > 0.35;
              const wColor = lit ? (rng() > 0.5 ? 0x00ffff : 0xff00ff) : 0x111122;
              const win = new THREE.Mesh(new THREE.BoxGeometry(1.0, 1.2, 0.1), new THREE.MeshBasicMaterial({ color: wColor }));
              win.position.set(-w/2 + wc*(w/wCols) + w/wCols/2, -h/2 + wr*3.5 + 2, d/2 + 0.05);
              group.add(win);
            }
          }
        }
        group.position.set(x, y + h / 2, z);
        group.rotation.y = rng() * Math.PI * 2;
        this.scene.add(group);
      }
    }

    // Trees
    const trunkMat = new THREE.MeshLambertMaterial({ color: 0x3d2b1f });
    const leafMat = new THREE.MeshLambertMaterial({ color: 0x1a3d1a });
    for (let i = 0; i < 600; i++) {
      const x = (rng() - 0.5) * 900, z = (rng() - 0.5) * 900;
      const d2 = Math.sqrt(x * x + z * z);
      if (d2 < 40) continue;
      const y = this.getTerrainHeight(x, z);
      const h = 3 + rng() * 5;
      const group = new THREE.Group();
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.3, h, 5), trunkMat);
      trunk.position.y = h / 2;
      group.add(trunk);
      const leaves = new THREE.Mesh(new THREE.ConeGeometry(1.5 + rng(), 3 + rng() * 2, 6), leafMat);
      leaves.position.y = h + 1;
      group.add(leaves);
      group.position.set(x, y, z);
      this.scene.add(group);
    }

    // Rocks
    const rockMat = new THREE.MeshLambertMaterial({ color: 0x444455 });
    for (let i = 0; i < 200; i++) {
      const x = (rng() - 0.5) * 900, z = (rng() - 0.5) * 900;
      const y = this.getTerrainHeight(x, z);
      const s = 0.5 + rng() * 2;
      const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(s, 0), rockMat);
      rock.position.set(x, y + s * 0.3, z);
      rock.rotation.set(rng() * Math.PI, rng() * Math.PI, rng() * Math.PI);
      rock.castShadow = true;
      this.scene.add(rock);
    }
  }

  private spawnLoot() {
    const rng = this.seededRandom(99);
    const lootTypes: Array<{ type: LootPickup["type"]; name: string; value: number; color: number; weaponKey?: WeaponKey }> = [
      { type: "ammo",   name: "5.56 Ammo",   value: 30,  color: 0xffcc00 },
      { type: "ammo",   name: "7.62 Ammo",   value: 30,  color: 0xffaa00 },
      { type: "health", name: "Med Kit",      value: 75,  color: 0x00ff44 },
      { type: "health", name: "First Aid",    value: 40,  color: 0x00cc33 },
      { type: "armor",  name: "Level 2 Vest", value: 50,  color: 0x4488ff },
      { type: "armor",  name: "Helmet",       value: 30,  color: 0x2266cc },
      { type: "weapon", name: "AKM",          value: 0,   color: 0x884422, weaponKey: "AR_AKM" },
      { type: "weapon", name: "AWM Sniper",   value: 0,   color: 0x336633, weaponKey: "SR_AWM" },
      { type: "weapon", name: "S686 Shotgun", value: 0,   color: 0x553311, weaponKey: "SG_S686" },
    ];

    for (let i = 0; i < 60; i++) {
      const x = (rng() - 0.5) * 800, z = (rng() - 0.5) * 800;
      const y = this.getTerrainHeight(x, z);
      const template = lootTypes[Math.floor(rng() * lootTypes.length)];

      const group = new THREE.Group();
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 0.5), new THREE.MeshLambertMaterial({ color: template.color }));
      group.add(box);
      // Glow ring
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.05, 8, 16), new THREE.MeshBasicMaterial({ color: template.color }));
      ring.rotation.x = Math.PI / 2;
      group.add(ring);
      // Label
      const sprite = this.createLootSprite(template.name);
      sprite.position.y = 0.8;
      group.add(sprite);

      group.position.set(x, y + 0.5, z);
      this.scene.add(group);

      this.lootItems.push({
        id: `loot_${i}`,
        mesh: group,
        position: new THREE.Vector3(x, y + 0.5, z),
        type: template.type,
        name: template.name,
        value: template.value,
        weaponKey: template.weaponKey,
      });
    }
  }

  private createLootSprite(name: string): THREE.Sprite {
    const canvas = document.createElement("canvas");
    canvas.width = 200; canvas.height = 40;
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "rgba(0,0,0,0.6)";
    ctx.fillRect(0, 0, 200, 40);
    ctx.fillStyle = "#00ffff";
    ctx.font = "14px 'Share Tech Mono', monospace";
    ctx.textAlign = "center";
    ctx.fillText(name, 100, 26);
    const tex = new THREE.CanvasTexture(canvas);
    const mat = new THREE.SpriteMaterial({ map: tex, transparent: true });
    const sprite = new THREE.Sprite(mat);
    sprite.scale.set(1.2, 0.3, 1);
    return sprite;
  }

  private spawnEnemies() {
    const rng = this.seededRandom(77);
    for (let i = 0; i < this.ENEMY_COUNT; i++) {
      let x: number, z: number;
      do {
        x = (rng() - 0.5) * 700;
        z = (rng() - 0.5) * 700;
      } while (Math.sqrt(x * x + z * z) < 30);
      const y = this.getTerrainHeight(x, z);
      const bot = new EnemyBot(this.scene, `bot_${i}`, this.enemyNames[i % this.enemyNames.length], x, z, y);
      this.enemies.push(bot);
    }
  }

  private setupZone() {
    this.zoneCenter.set(0, 0, 0);
    this.zoneRadius = 400;
    this.zoneTargetRadius = this.ZONE_PHASES[0].shrinkTo;
    this.zoneTimer = this.ZONE_PHASES[0].duration;
    this.updateZoneVisual();
  }

  private setupWeapons() {
    for (const key of Object.keys(WEAPONS) as WeaponKey[]) {
      const w = WEAPONS[key];
      this.weapons.set(key, { ammo: w.mag, reserve: w.reserve, isReloading: false, reloadTimer: 0 });
    }
  }

  private setupInput() {
    document.addEventListener("keydown", (e) => {
      this.keys.add(e.code);
      if (e.code === "KeyR") this.startReload();
      if (e.code === "Digit1") this.currentWeaponKey = "AR_M416";
      if (e.code === "Digit2") this.currentWeaponKey = "AR_AKM";
      if (e.code === "Digit3") this.currentWeaponKey = "SMG_UMP";
      if (e.code === "Digit4") this.currentWeaponKey = "SG_S686";
      if (e.code === "Digit5") this.currentWeaponKey = "SR_AWM";
      if (e.code === "Digit6") this.currentWeaponKey = "PISTOL";
      if (e.code === "KeyF") this.tryPickupLoot();
      if (e.code === "Escape") this.unlockPointer();
    });
    document.addEventListener("keyup", (e) => this.keys.delete(e.code));
    document.addEventListener("mousedown", (e) => {
      if (e.button === 0) {
        if (!this.isPointerLocked) {
          this.canvas.requestPointerLock();
        } else {
          this.tryShoot();
        }
      }
      if (e.button === 2) this.isAiming = true;
    });
    document.addEventListener("mouseup", (e) => {
      if (e.button === 2) this.isAiming = false;
    });
    document.addEventListener("mousemove", (e) => {
      if (this.isPointerLocked) {
        this.mouseDX += e.movementX;
        this.mouseDY += e.movementY;
      }
    });
    document.addEventListener("pointerlockchange", () => {
      this.isPointerLocked = document.pointerLockElement === this.canvas;
      if (this.onPointerLockChange) this.onPointerLockChange(this.isPointerLocked);
    });
    document.addEventListener("contextmenu", (e) => e.preventDefault());
  }

  private setupResize() {
    const onResize = () => {
      const w = window.innerWidth, h = window.innerHeight;
      this.canvas.width = w;
      this.canvas.height = h;
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(w, h, false);
    };
    window.addEventListener("resize", onResize);
  }

  // ─── Game Loop ───────────────────────────────────────────────────────────────
  private startRenderLoop() {
    const loop = () => {
      this.animId = requestAnimationFrame(loop);
      const delta = Math.min(this.clock.getDelta(), 0.05);
      this.update(delta);
      this.renderer.render(this.scene, this.camera);
    };
    loop();
  }

  private update(delta: number) {
    if (this.phase !== "playing") return;

    this.updateInput(delta);
    this.updateCamera();
    this.updateBullets(delta);
    this.updateEnemies(delta);
    this.updateLoot(delta);
    this.updateZone(delta);
    this.updateParticles(delta);
    this.updateWeapons(delta);
    this.updateBotRespawn(delta);

    // Damage flash decay
    this.damageFlash = Math.max(0, this.damageFlash - delta * 4);

    // Screen shake decay
    this.screenShake = Math.max(0, this.screenShake - delta * 8);

    // Recoil recovery
    this.recoilOffset = Math.max(0, this.recoilOffset - delta * 8);

    // Notify UI
    if (this.onStateUpdate) {
      this.onStateUpdate(this.getState());
    }
  }

  private updateInput(delta: number) {
    const speed = this.isSprinting ? 10 : this.isCrouching ? 3 : 6;
    const forward = new THREE.Vector3(-Math.sin(this.playerYaw), 0, -Math.cos(this.playerYaw));
    const right = new THREE.Vector3(Math.cos(this.playerYaw), 0, -Math.sin(this.playerYaw));

    let moving = false;
    const moveVel = new THREE.Vector3();

    if (this.keys.has("KeyW") || this.keys.has("ArrowUp"))    { moveVel.add(forward.clone().multiplyScalar(speed)); moving = true; }
    if (this.keys.has("KeyS") || this.keys.has("ArrowDown"))  { moveVel.add(forward.clone().multiplyScalar(-speed * 0.7)); moving = true; }
    if (this.keys.has("KeyA") || this.keys.has("ArrowLeft"))  { moveVel.add(right.clone().multiplyScalar(-speed * 0.8)); moving = true; }
    if (this.keys.has("KeyD") || this.keys.has("ArrowRight")) { moveVel.add(right.clone().multiplyScalar(speed * 0.8)); moving = true; }

    this.isSprinting = this.keys.has("ShiftLeft") && moving;
    this.isCrouching = this.keys.has("ControlLeft") || this.keys.has("KeyC");

    // Jump
    if ((this.keys.has("Space") || this.keys.has("KeyJ")) && this.isOnGround) {
      this.playerVel.y = 7;
      this.isOnGround = false;
    }

    // Mouse look
    const sensitivity = this.isAiming ? 0.0012 : 0.002;
    this.playerYaw -= this.mouseDX * sensitivity;
    this.playerPitch -= this.mouseDY * sensitivity;
    this.playerPitch = Math.max(-Math.PI / 3, Math.min(Math.PI / 3, this.playerPitch));
    this.mouseDX = 0;
    this.mouseDY = 0;

    // Apply horizontal velocity
    this.playerVel.x = moveVel.x;
    this.playerVel.z = moveVel.z;

    // Gravity
    if (!this.isOnGround) {
      this.playerVel.y -= 20 * delta;
    }

    // Move player
    this.playerPos.x += this.playerVel.x * delta;
    this.playerPos.z += this.playerVel.z * delta;
    this.playerPos.y += this.playerVel.y * delta;

    // Clamp to map
    this.playerPos.x = Math.max(-490, Math.min(490, this.playerPos.x));
    this.playerPos.z = Math.max(-490, Math.min(490, this.playerPos.z));

    // Terrain collision
    const terrainY = this.getTerrainHeight(this.playerPos.x, this.playerPos.z);
    const eyeHeight = this.isCrouching ? 1.2 : this.playerHeight;
    if (this.playerPos.y < terrainY + eyeHeight) {
      this.playerPos.y = terrainY + eyeHeight;
      this.playerVel.y = 0;
      this.isOnGround = true;
    } else {
      this.isOnGround = false;
    }

    // Footstep sounds
    if (moving && this.isOnGround) {
      this.footstepTimer += delta;
      const interval = this.isSprinting ? 0.28 : 0.42;
      if (this.footstepTimer >= interval) {
        this.sound.playFootstep();
        this.footstepTimer = 0;
      }
    }

    // Auto-shoot while holding mouse (handled in mousedown for click, here for hold)
    if (this.keys.has("Mouse0") || this.mouseButtons?.has?.(0)) {
      // handled by mousedown
    }
  }

  // Track mouse buttons for auto-fire
  private mouseButtons: Set<number> = new Set();

  private updateCamera() {
    const eyeHeight = this.isCrouching ? 1.0 : 1.7;
    const aimOffset = this.isAiming ? 0.15 : 0;
    this.camera.position.set(
      this.playerPos.x,
      this.playerPos.y + eyeHeight - (this.playerHeight - 1.8),
      this.playerPos.z
    );
    const pitchWithRecoil = this.playerPitch - this.recoilOffset;
    const shakeX = this.screenShake > 0 ? (Math.random() - 0.5) * this.screenShake * 0.15 : 0;
    const shakeY = this.screenShake > 0 ? (Math.random() - 0.5) * this.screenShake * 0.15 : 0;
    this.camera.rotation.order = "YXZ";
    this.camera.rotation.y = this.playerYaw + shakeX;
    this.camera.rotation.x = pitchWithRecoil + shakeY;
    this.camera.fov = this.isAiming ? 45 : 75;
    this.camera.updateProjectionMatrix();
  }

  private updateWeapons(delta: number) {
    this.shootCooldown = Math.max(0, this.shootCooldown - delta);
    this.muzzleFlashTimer = Math.max(0, this.muzzleFlashTimer - delta);
    if (this.muzzleFlashMesh && this.muzzleFlashTimer <= 0) {
      this.scene.remove(this.muzzleFlashMesh);
      this.muzzleFlashMesh = null;
    }

    const wState = this.weapons.get(this.currentWeaponKey)!;
    if (wState.isReloading) {
      wState.reloadTimer -= delta;
      if (wState.reloadTimer <= 0) {
        const w = WEAPONS[this.currentWeaponKey];
        const needed = w.mag - wState.ammo;
        const take = Math.min(needed, wState.reserve);
        wState.ammo += take;
        wState.reserve -= take;
        wState.isReloading = false;
      }
    }
  }

  private tryShoot() {
    if (this.phase !== "playing") return;
    const wState = this.weapons.get(this.currentWeaponKey)!;
    if (wState.isReloading || wState.ammo <= 0) {
      if (wState.ammo <= 0 && wState.reserve > 0) this.startReload();
      return;
    }
    const w = WEAPONS[this.currentWeaponKey];
    if (this.shootCooldown > 0) return;

    wState.ammo--;
    this.shootCooldown = 60 / w.rpm;

    // Sound
    const sType = this.currentWeaponKey.startsWith("SR") ? "sniper" : this.currentWeaponKey.startsWith("SG") ? "shotgun" : this.currentWeaponKey.startsWith("PISTOL") ? "pistol" : "rifle";
    this.sound.playGunshot(sType as any);

    // Recoil
    this.recoilOffset += 0.015;

    // Muzzle flash
    this.spawnMuzzleFlash();

    // Shoot bullet(s)
      const pellets = (w as any).pellets ?? 1;
    for (let p = 0; p < pellets; p++) {
      const dir = new THREE.Vector3(0, 0, -1);
      dir.applyEuler(new THREE.Euler(this.playerPitch, this.playerYaw, 0, "YXZ"));
      dir.x += (Math.random() - 0.5) * w.spread;
      dir.y += (Math.random() - 0.5) * w.spread;
      dir.z += (Math.random() - 0.5) * w.spread;
      dir.normalize();

      const bulletMesh = new THREE.Mesh(this.bulletGeo, this.playerBulletMat);
      bulletMesh.position.copy(this.camera.position).add(dir.clone().multiplyScalar(0.5));
      this.scene.add(bulletMesh);

      this.bullets.push({
        mesh: bulletMesh,
        velocity: dir.clone().multiplyScalar(200),
        lifetime: w.range / 200,
        ownerId: "player",
        damage: w.damage,
      });
    }

    // Tracer
    this.spawnBulletTracer(this.camera.position.clone(), this.camera.position.clone().add(new THREE.Vector3(0,0,-1).applyEuler(new THREE.Euler(this.playerPitch, this.playerYaw, 0, "YXZ")).multiplyScalar(80)));

    // Auto-reload
    if (wState.ammo === 0 && wState.reserve > 0) {
      setTimeout(() => this.startReload(), 200);
    }
  }

  private startReload() {
    const wState = this.weapons.get(this.currentWeaponKey)!;
    if (wState.isReloading || wState.reserve <= 0 || wState.ammo === WEAPONS[this.currentWeaponKey].mag) return;
    wState.isReloading = true;
    wState.reloadTimer = WEAPONS[this.currentWeaponKey].reloadTime;
    this.sound.playReload();
  }

  private spawnMuzzleFlash() {
    if (this.muzzleFlashMesh) this.scene.remove(this.muzzleFlashMesh);
    const geo = new THREE.SphereGeometry(0.08, 6, 6);
    const mat = new THREE.MeshBasicMaterial({ color: 0xffaa00 });
    this.muzzleFlashMesh = new THREE.Mesh(geo, mat);
    const dir = new THREE.Vector3(0, 0, -1).applyEuler(new THREE.Euler(this.playerPitch, this.playerYaw, 0, "YXZ"));
    this.muzzleFlashMesh.position.copy(this.camera.position).add(dir.multiplyScalar(0.8));
    this.scene.add(this.muzzleFlashMesh);
    this.muzzleFlashTimer = 0.05;

    // Flash light
    const light = new THREE.PointLight(0xffaa00, 5, 8);
    light.position.copy(this.muzzleFlashMesh.position);
    this.scene.add(light);
    setTimeout(() => this.scene.remove(light), 60);
  }

  private spawnBulletTracer(from: THREE.Vector3, to: THREE.Vector3) {
    const dir = new THREE.Vector3().subVectors(to, from);
    const len = dir.length();
    const geo = new THREE.CylinderGeometry(0.01, 0.01, len, 3);
    const mat = new THREE.MeshBasicMaterial({ color: 0xffff88, transparent: true, opacity: 0.7 });
    const tracer = new THREE.Mesh(geo, mat);
    tracer.position.copy(from).add(dir.clone().multiplyScalar(0.5));
    tracer.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
    this.scene.add(tracer);
    setTimeout(() => this.scene.remove(tracer), 80);
  }

  private updateBullets(delta: number) {
    for (let i = this.bullets.length - 1; i >= 0; i--) {
      const b = this.bullets[i];
      b.lifetime -= delta;

      const prevPos = b.mesh.position.clone();
      b.mesh.position.add(b.velocity.clone().multiplyScalar(delta));
      b.velocity.y -= 9.8 * delta * 0.5; // slight gravity

      if (b.lifetime <= 0) {
        this.scene.remove(b.mesh);
        this.bullets.splice(i, 1);
        continue;
      }

      // Check terrain hit
      const terrainY = this.getTerrainHeight(b.mesh.position.x, b.mesh.position.z);
      if (b.mesh.position.y < terrainY) {
        this.spawnImpactParticles(b.mesh.position, 0x886644);
        this.scene.remove(b.mesh);
        this.bullets.splice(i, 1);
        continue;
      }

      // Player bullet hits enemies
      if (b.ownerId === "player") {
        let hit = false;
        for (const enemy of this.enemies) {
          if (!enemy.isAlive) continue;
          const dist = b.mesh.position.distanceTo(enemy.mesh.position);
          if (dist < 1.2) {
            const isHeadshot = b.mesh.position.y > enemy.mesh.position.y + 0.6;
            const dmg = isHeadshot ? b.damage * 2 : b.damage;
            const killed = enemy.takeDamage(dmg);
            this.spawnImpactParticles(b.mesh.position, 0xff2200);
            if (killed) {
              this.kills++;
              this.sound.playKill();
              const entry: KillEntry = {
                killer: "YOU",
                victim: enemy.name,
                weapon: WEAPONS[this.currentWeaponKey].name,
                headshot: isHeadshot,
                time: Date.now(),
              };
              this.killFeed.unshift(entry);
              if (this.killFeed.length > 6) this.killFeed.pop();
              if (this.onKill) this.onKill(entry);
            } else {
              this.sound.playHit();
            }
            this.scene.remove(b.mesh);
            this.bullets.splice(i, 1);
            hit = true;
            break;
          }
        }
        if (hit) continue;
      }

      // Enemy bullet hits player
      if (b.ownerId !== "player") {
        const distToPlayer = b.mesh.position.distanceTo(this.playerPos);
        if (distToPlayer < 0.8) {
          const isHeadshot = b.mesh.position.y > this.playerPos.y + 0.5;
          let dmg = b.damage * (isHeadshot ? 1.5 : 1);
          // Armor absorbs 40%
          if (this.armor > 0) {
            const armorAbsorb = dmg * 0.4;
            this.armor = Math.max(0, this.armor - armorAbsorb);
            dmg -= armorAbsorb;
          }
          this.health = Math.max(0, this.health - dmg);
          this.damageFlash = 1.0;
          this.screenShake = 0.8;
          this.sound.playHit();
          if (this.onDamage) this.onDamage(dmg);
          if (this.health <= 0) this.handleDeath();
          this.scene.remove(b.mesh);
          this.bullets.splice(i, 1);
          continue;
        }
      }
    }
  }

  private updateEnemies(delta: number) {
    for (const enemy of this.enemies) {
      enemy.update(delta, this.playerPos, (x, z) => this.getTerrainHeight(x, z), (pos, dir) => {
        // Enemy shoots
        const w = WEAPONS["AR_M416"]; // enemies use AR
        const bulletMesh = new THREE.Mesh(this.bulletGeo, this.enemyBulletMat);
        bulletMesh.position.copy(pos);
        this.scene.add(bulletMesh);
        this.bullets.push({
          mesh: bulletMesh,
          velocity: dir.clone().multiplyScalar(150),
          lifetime: 0.8,
          ownerId: enemy.id,
          damage: 15 + Math.random() * 10,
        });
        this.sound.playGunshot("rifle");
      }, this.camera.position);
    }
  }

  private updateLoot(delta: number) {
    for (const loot of this.lootItems) {
      // Animate rotation
      loot.mesh.rotation.y += delta * 1.5;
      loot.mesh.position.y = loot.position.y + Math.sin(Date.now() * 0.002) * 0.1;
    }
  }

  private updateZone(delta: number) {
    this.zoneTimer -= delta;

    // Shrink zone
    const phase = this.ZONE_PHASES[Math.min(this.zonePhase - 1, this.ZONE_PHASES.length - 1)];
    if (this.zoneRadius > this.zoneTargetRadius) {
      const shrinkSpeed = (phase.radius - phase.shrinkTo) / phase.duration;
      this.zoneRadius = Math.max(this.zoneTargetRadius, this.zoneRadius - shrinkSpeed * delta);
      this.updateZoneVisual();
    }

    // Next phase
    if (this.zoneTimer <= 0 && this.zonePhase < this.ZONE_PHASES.length) {
      this.zonePhase++;
      const nextPhase = this.ZONE_PHASES[Math.min(this.zonePhase - 1, this.ZONE_PHASES.length - 1)];
      this.zoneTargetRadius = nextPhase.shrinkTo;
      this.zoneTimer = nextPhase.duration;
      // Move zone center slightly
      this.zoneCenter.x += (Math.random() - 0.5) * 50;
      this.zoneCenter.z += (Math.random() - 0.5) * 50;
    }

    // Zone damage
    const dx = this.playerPos.x - this.zoneCenter.x;
    const dz = this.playerPos.z - this.zoneCenter.z;
    const distFromCenter = Math.sqrt(dx * dx + dz * dz);
    const isInZone = distFromCenter <= this.zoneRadius;

    if (!isInZone) {
      this.zoneDamageTimer += delta;
      if (this.zoneDamageTimer >= 1) {
        this.zoneDamageTimer = 0;
        const dmg = phase.damage;
        this.health = Math.max(0, this.health - dmg);
        this.damageFlash = 0.4;
        this.screenShake = 0.4;
        this.sound.playZoneDamage();
        if (this.health <= 0) this.handleDeath();
      }
    } else {
      this.zoneDamageTimer = 0;
    }
  }

  private updateZoneVisual() {
    if (this.zoneRing) this.scene.remove(this.zoneRing);
    const geo = new THREE.RingGeometry(this.zoneRadius - 2, this.zoneRadius, 64);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({ color: 0x0088ff, side: THREE.DoubleSide, transparent: true, opacity: 0.4 });
    this.zoneRing = new THREE.Mesh(geo, mat);
    this.zoneRing.position.set(this.zoneCenter.x, 1, this.zoneCenter.z);
    this.scene.add(this.zoneRing);
  }

  private updateParticles(delta: number) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= delta;
      p.mesh.position.add(p.vel.clone().multiplyScalar(delta));
      p.vel.y -= 5 * delta;
      (p.mesh.material as THREE.MeshBasicMaterial).opacity = p.life * 2;
      if (p.life <= 0) {
        this.scene.remove(p.mesh);
        this.particles.splice(i, 1);
      }
    }
  }

  private updateBotRespawn(delta: number) {
    const aliveCount = this.enemies.filter(e => e.isAlive).length;
    if (aliveCount < 5) {
      this.botRespawnTimer += delta;
      if (this.botRespawnTimer > 15) {
        this.botRespawnTimer = 0;
        // Respawn a bot far from player
        let x: number, z: number;
        do {
          x = (Math.random() - 0.5) * 700;
          z = (Math.random() - 0.5) * 700;
        } while (Math.sqrt((x - this.playerPos.x) ** 2 + (z - this.playerPos.z) ** 2) < 80);
        const y = this.getTerrainHeight(x, z);
        const idx = Math.floor(Math.random() * this.enemyNames.length);
        const bot = new EnemyBot(this.scene, `bot_r${Date.now()}`, this.enemyNames[idx], x, z, y);
        this.enemies.push(bot);
      }
    }
  }

  private spawnImpactParticles(pos: THREE.Vector3, color: number) {
    for (let i = 0; i < 6; i++) {
      const geo = new THREE.SphereGeometry(0.04, 3, 3);
      const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 1 });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.copy(pos);
      this.scene.add(mesh);
      this.particles.push({
        mesh,
        vel: new THREE.Vector3((Math.random() - 0.5) * 8, Math.random() * 6 + 2, (Math.random() - 0.5) * 8),
        life: 0.5,
      });
    }
  }

  private tryPickupLoot() {
    for (let i = this.lootItems.length - 1; i >= 0; i--) {
      const loot = this.lootItems[i];
      const dist = this.playerPos.distanceTo(loot.position);
      if (dist < 3) {
        if (loot.type === "health") {
          this.health = Math.min(100, this.health + loot.value);
        } else if (loot.type === "armor") {
          this.armor = Math.min(100, this.armor + loot.value);
        } else if (loot.type === "ammo") {
          const wState = this.weapons.get(this.currentWeaponKey)!;
          wState.reserve = Math.min(wState.reserve + loot.value, 200);
        } else if (loot.type === "weapon" && loot.weaponKey) {
          this.currentWeaponKey = loot.weaponKey;
        }
        this.scene.remove(loot.mesh);
        this.lootItems.splice(i, 1);
        break;
      }
    }
  }

  private handleDeath() {
    this.phase = "dead";
    this.placement = this.enemies.filter(e => !e.isAlive).length + 1;
    this.unlockPointer();
    if (this.onStateUpdate) this.onStateUpdate(this.getState());
  }

  // ─── Utilities ───────────────────────────────────────────────────────────────
  getTerrainHeight(x: number, z: number): number {
    const size = this.MAP_SIZE;
    const segs = this.SEGMENTS;
    const nx = (x + size / 2) / size;
    const nz = (z + size / 2) / size;
    const ix = Math.floor(nx * segs);
    const iz = Math.floor(nz * segs);
    const clampedIx = Math.max(0, Math.min(segs - 1, ix));
    const clampedIz = Math.max(0, Math.min(segs - 1, iz));
    const idx = clampedIz * (segs + 1) + clampedIx;
    return this.terrainData[idx] ?? 0;
  }

  private seededRandom(seed: number): () => number {
    let s = seed;
    return () => {
      s = (s * 16807 + 0) % 2147483647;
      return (s - 1) / 2147483646;
    };
  }

  lockPointer() {
    this.canvas.requestPointerLock();
  }

  unlockPointer() {
    if (document.pointerLockElement) document.exitPointerLock();
  }

  getState(): GameStateUpdate {
    const wState = this.weapons.get(this.currentWeaponKey)!;
    const aliveEnemies = this.enemies.filter(e => e.isAlive);
    const dx = this.playerPos.x - this.zoneCenter.x;
    const dz = this.playerPos.z - this.zoneCenter.z;
    const distFromCenter = Math.sqrt(dx * dx + dz * dz);
    const isInZone = distFromCenter <= this.zoneRadius;

    const nearbyLoot: LootItem[] = this.lootItems
      .filter(l => this.playerPos.distanceTo(l.position) < 5)
      .map(l => ({ id: l.id, name: l.name, type: l.type, distance: Math.round(this.playerPos.distanceTo(l.position)) }));

    return {
      health: Math.round(this.health),
      armor: Math.round(this.armor),
      ammo: { current: wState.ammo, reserve: wState.reserve, isReloading: wState.isReloading },
      weaponName: WEAPONS[this.currentWeaponKey].name,
      kills: this.kills,
      aliveCount: aliveEnemies.length + 1,
      totalPlayers: this.ENEMY_COUNT + 1,
      zonePhase: this.zonePhase,
      zoneTimeLeft: Math.ceil(this.zoneTimer),
      isInZone,
      damageFlash: this.damageFlash,
      killFeed: this.killFeed.slice(0, 5),
      nearbyLoot,
      phase: this.phase,
      placement: this.placement,
      matchTime: Math.floor((Date.now() - this.matchStartTime) / 1000),
      enemies: aliveEnemies.map(e => e.getState()),
      playerPos: { x: this.playerPos.x, z: this.playerPos.z },
      zoneCenter: { x: this.zoneCenter.x, z: this.zoneCenter.z },
      zoneRadius: this.zoneRadius,
    };
  }

  onUpdate(cb: (state: GameStateUpdate) => void) { this.onStateUpdate = cb; }
  onKillEvent(cb: (entry: KillEntry) => void) { this.onKill = cb; }
  onDamageEvent(cb: (amount: number) => void) { this.onDamage = cb; }
  onPointerLockEvent(cb: (locked: boolean) => void) { this.onPointerLockChange = cb; }

  dispose() {
    cancelAnimationFrame(this.animId);
    this.unlockPointer();
    this.renderer.dispose();
    document.removeEventListener("keydown", () => {});
    document.removeEventListener("keyup", () => {});
    document.removeEventListener("mousedown", () => {});
    document.removeEventListener("mouseup", () => {});
    document.removeEventListener("mousemove", () => {});
  }
}
