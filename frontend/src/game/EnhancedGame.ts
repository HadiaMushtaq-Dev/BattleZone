import * as THREE from "three";
import { createNoise2D } from "simplex-noise";

// ─── Types ────────────────────────────────────────────────────────────────────
export type TerrainType = "forest" | "beach" | "mountains";
export type OperatorClass = "assault" | "medic" | "scout" | "tank" | "sniper" | "hacker";

export interface PlayerAbility {
  class: OperatorClass;
  name: string;
  description: string;
  passive: string;
  active?: { name: string; cooldown: number; description: string };
  color: number;
  healthBonus: number;
  armorBonus: number;
  speedBonus: number;
  damageBonus: number;
}

export interface GameStateUpdate {
  health: number;
  armor: number;
  shield: number;
  maxShield: number;
  shieldActive: boolean;
  shieldCooldown: number;
  ammo: { current: number; reserve: number; isReloading: boolean };
  weaponName: string;
  level: number;
  kills: number;
  aliveCount: number;
  totalPlayers: number;
  zonePhase: number;
  zoneTimeLeft: number;
  isInZone: boolean;
  outOfZoneTimeLeft: number;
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
  timeOfDay: number; // 0-1, 0=midnight, 0.5=noon
  score: number;
  operatorClass: OperatorClass;
  terrainType: TerrainType;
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
  operatorClass: OperatorClass;
}

// ─── Operator Abilities ───────────────────────────────────────────────────────
const OPERATORS: Record<OperatorClass, PlayerAbility> = {
  assault: {
    class: "assault",
    name: "Assault",
    description: "High damage output, no special ability",
    passive: "+20% weapon damage",
    color: 0xff3333,
    healthBonus: 0,
    armorBonus: 0,
    speedBonus: 0,
    damageBonus: 0.2,
  },
  medic: {
    class: "medic",
    name: "Medic",
    description: "Heal teammates and self faster",
    passive: "Healing items +50% effective, can heal nearby teammates",
    color: 0x00ff88,
    healthBonus: 10,
    armorBonus: 0,
    speedBonus: 0,
    damageBonus: 0,
  },
  scout: {
    class: "scout",
    name: "Scout",
    description: "Fast movement and enhanced vision",
    passive: "+25% movement speed, +50% vision range",
    color: 0x00ccff,
    healthBonus: 0,
    armorBonus: 0,
    speedBonus: 0.25,
    damageBonus: 0,
  },
  tank: {
    class: "tank",
    name: "Tank",
    description: "Heavy armor and damage reduction",
    passive: "+50 armor, -20% incoming damage",
    color: 0x888888,
    healthBonus: 0,
    armorBonus: 50,
    speedBonus: -0.15,
    damageBonus: 0,
  },
  sniper: {
    class: "sniper",
    name: "Sniper",
    description: "Long-range specialist with precision",
    passive: "+50% headshot damage, -15% movement speed",
    color: 0x336633,
    healthBonus: 0,
    armorBonus: 0,
    speedBonus: -0.15,
    damageBonus: 0,
  },
  hacker: {
    class: "hacker",
    name: "Hacker",
    description: "Tactical intel and electronic warfare",
    passive: "Radar ability: see enemies through walls for 5s (60s cooldown)",
    color: 0xff00ff,
    healthBonus: 0,
    armorBonus: 0,
    speedBonus: 0,
    damageBonus: 0,
  },
};

// ─── Expanded Weapon Definitions ───────────────────────────────────────────────
const WEAPONS = {
  // Assault Rifles
  AR_M416: { name: "M416", damage: 41, rpm: 750, mag: 30, reserve: 120, spread: 0.03, range: 200, reloadTime: 2.2, color: 0x888888, type: "ar", pellets: 1 },
  AR_AKM: { name: "AKM", damage: 47, rpm: 600, mag: 30, reserve: 120, spread: 0.05, range: 180, reloadTime: 2.5, color: 0x664422, type: "ar", pellets: 1 },
  AR_FAMAS: { name: "FAMAS", damage: 38, rpm: 900, mag: 25, reserve: 100, spread: 0.04, range: 190, reloadTime: 2.1, color: 0x4488aa, type: "ar", pellets: 1 },
  AR_G36C: { name: "G36C", damage: 40, rpm: 800, mag: 30, reserve: 120, spread: 0.025, range: 210, reloadTime: 2.3, color: 0x66aa66, type: "ar", pellets: 1 },

  // SMGs
  SMG_UMP: { name: "UMP45", damage: 35, rpm: 600, mag: 25, reserve: 100, spread: 0.04, range: 120, reloadTime: 2.0, color: 0x445566, type: "smg", pellets: 1 },
  SMG_MP5: { name: "MP5", damage: 32, rpm: 800, mag: 30, reserve: 120, spread: 0.035, range: 100, reloadTime: 1.9, color: 0x555577, type: "smg", pellets: 1 },
  SMG_VECTOR: { name: "Vector", damage: 28, rpm: 1200, mag: 19, reserve: 76, spread: 0.06, range: 80, reloadTime: 1.7, color: 0x334455, type: "smg", pellets: 1 },

  // Shotguns
  SG_S686: { name: "S686", damage: 90, rpm: 60, mag: 2, reserve: 20, spread: 0.15, range: 40, reloadTime: 3.0, color: 0x553311, type: "sg", pellets: 9 },
  SG_SPAS12: { name: "SPAS-12", damage: 100, rpm: 50, mag: 8, reserve: 24, spread: 0.12, range: 50, reloadTime: 3.5, color: 0x664422, type: "sg", pellets: 10 },

  // Sniper Rifles
  SR_AWM: { name: "AWM", damage: 120, rpm: 40, mag: 5, reserve: 20, spread: 0.01, range: 500, reloadTime: 3.5, color: 0x336633, type: "sr", pellets: 1 },
  SR_KAR98: { name: "KAR98", damage: 110, rpm: 35, mag: 5, reserve: 20, spread: 0.008, range: 480, reloadTime: 3.2, color: 0x443322, type: "sr", pellets: 1 },
  SR_M24: { name: "M24", damage: 105, rpm: 45, mag: 5, reserve: 20, spread: 0.012, range: 450, reloadTime: 3.0, color: 0x555555, type: "sr", pellets: 1 },

  // Pistols
  PISTOL_P18C: { name: "P18C", damage: 23, rpm: 900, mag: 17, reserve: 68, spread: 0.06, range: 80, reloadTime: 1.8, color: 0x777777, type: "pistol", pellets: 1 },
  PISTOL_DEAGLE: { name: "Desert Eagle", damage: 65, rpm: 120, mag: 7, reserve: 28, spread: 0.08, range: 150, reloadTime: 2.5, color: 0xffaa00, type: "pistol", pellets: 1 },
};
type WeaponKey = keyof typeof WEAPONS;

// ─── Enhanced Sound Manager ───────────────────────────────────────────────────
class SoundManager {
  private ctx: AudioContext | null = null;
  private enabled = true;
  private musicSource: AudioBufferSourceNode | null = null;
  private activeSources: Set<AudioBufferSourceNode | OscillatorNode> = new Set();
  private maxActiveSources: number = 32; // Limit concurrent sounds

  private getCtx(): AudioContext {
    if (!this.ctx) this.ctx = new AudioContext();
    if (this.ctx.state === "suspended") this.ctx.resume();
    return this.ctx;
  }

  private trackSource(source: AudioBufferSourceNode | OscillatorNode, duration: number) {
    this.activeSources.add(source);
    
    // Limit concurrent sounds to prevent memory leaks
    if (this.activeSources.size > this.maxActiveSources) {
      const sources = Array.from(this.activeSources);
      const oldest = sources[0];
      try {
        if ('stop' in oldest) oldest.stop();
      } catch {}
      this.activeSources.delete(oldest);
    }
    
    // Auto-remove after duration
    setTimeout(() => {
      this.activeSources.delete(source);
    }, duration * 1000 + 100);
  }

  playMusic(audioBuffer: AudioBuffer) {
    if (!this.enabled) return;
    try {
      const ctx = this.getCtx();
      if (this.musicSource) this.musicSource.stop();
      this.musicSource = ctx.createBufferSource();
      this.musicSource.buffer = audioBuffer;
      this.musicSource.loop = true;
      const gain = ctx.createGain();
      gain.gain.value = 0.3;
      this.musicSource.connect(gain);
      gain.connect(ctx.destination);
      this.musicSource.start();
    } catch {}
  }

  stopMusic() {
    if (this.musicSource) {
      try {
        this.musicSource.stop();
      } catch {}
      this.musicSource = null;
    }
  }

  playGunshot(type: "rifle" | "shotgun" | "sniper" | "pistol" = "rifle", volumeScale: number = 1, pitchJitter: number = 0) {
    if (!this.enabled) return;
    try {
      const ctx = this.getCtx();
      const duration = type === "shotgun" ? 0.12 : type === "sniper" ? 0.13 : 0.08;
      const buf = ctx.createBuffer(1, ctx.sampleRate * duration, ctx.sampleRate);
      const data = buf.getChannelData(0);
      const attack = type === "sniper" ? 0.001 : 0.002;
      const decay = duration;
      for (let i = 0; i < data.length; i++) {
        const t = i / ctx.sampleRate;
        const env = t < attack ? t / attack : Math.exp(-(t - attack) / decay);
        data[i] = (Math.random() * 2 - 1) * env * (type === "sniper" ? 1.2 : 0.9);
      }
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const gain = ctx.createGain();
      const baseVolume = type === "sniper" ? 0.36 : type === "shotgun" ? 0.44 : 0.3;
      gain.gain.value = baseVolume * Math.max(0.05, Math.min(1, volumeScale));
      const filter = ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = type === "sniper" ? 1800 : type === "shotgun" ? 1300 : type === "pistol" ? 3200 : 4200;

      if (pitchJitter !== 0) {
        const playbackRate = Math.max(0.82, Math.min(1.22, 1 + pitchJitter));
        src.playbackRate.value = playbackRate;
      }
      src.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      src.start();
      this.trackSource(src, duration);
    } catch {}
  }

  playHit() {
    if (!this.enabled) return;
    try {
      const ctx = this.getCtx();
      const duration = 0.05;
      const buf = ctx.createBuffer(1, ctx.sampleRate * duration, ctx.sampleRate);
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
      this.trackSource(src, duration);
    } catch {}
  }

  playFootstep() {
    if (!this.enabled) return;
    try {
      const ctx = this.getCtx();
      const duration = 0.06;
      const buf = ctx.createBuffer(1, ctx.sampleRate * duration, ctx.sampleRate);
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
      this.trackSource(src, duration);
    } catch {}
  }

  playReload() {
    if (!this.enabled) return;
    try {
      const ctx = this.getCtx();
      const duration = 0.3;
      const buf = ctx.createBuffer(1, ctx.sampleRate * duration, ctx.sampleRate);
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
      this.trackSource(src, duration);
    } catch {}
  }

  playKill() {
    if (!this.enabled) return;
    try {
      const ctx = this.getCtx();
      const duration = 0.15;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.frequency.setValueAtTime(880, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(440, ctx.currentTime + 0.1);
      gain.gain.setValueAtTime(0.3, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
      osc.start();
      osc.stop(ctx.currentTime + duration);
      this.trackSource(osc, duration);
    } catch {}
  }

  playZoneDamage() {
    if (!this.enabled) return;
    try {
      const ctx = this.getCtx();
      const duration = 0.3;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sawtooth";
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.frequency.setValueAtTime(200, ctx.currentTime);
      gain.gain.setValueAtTime(0.2, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
      osc.start();
      osc.stop(ctx.currentTime + duration);
      this.trackSource(osc, duration);
    } catch {}
  }

  playAmbient() {
    // Ambient sound disabled - was causing background noise confusion
    // This method is kept for compatibility but does nothing
    return;
  }

  setEnabled(v: boolean) { this.enabled = v; }
}

// ─── Enhanced Game Engine ─────────────────────────────────────────────────────
export class EnhancedGame {
  private canvas: HTMLCanvasElement;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private renderer: THREE.WebGLRenderer;
  private terrainMesh: THREE.Mesh | null = null;
  private groundRaycaster: THREE.Raycaster = new THREE.Raycaster();
  private sound: SoundManager = new SoundManager();
  private terrainNoise = createNoise2D(() => 0.314159);
  private windNoise = createNoise2D(() => 0.271828);

  // Game state
  private health: number = 100;
  private armor: number = 50;
  private maxArmor: number = 100;
  private kills: number = 0;
  private score: number = 0;
  private level: number = 1;
  private readonly maxStage: number = 5;
  private damageScaleByLevel: number = 0.65;
  private damageFlash: number = 0;
  private screenShake: number = 0;
  private killFeed: KillEntry[] = [];
  private phase: GamePhase = "playing";
  private paused: boolean = false;
  private matchStartTime: number = Date.now();
  private placement: number = 0;
  private damageCooldownTimer: number = 0;

  // Player
  private playerPos: THREE.Vector3 = new THREE.Vector3(0, 50, 0);
  private playerVel: THREE.Vector3 = new THREE.Vector3();
  private playerYaw: number = 0;
  private playerPitch: number = -0.15;
  private isOnGround: boolean = false;
  private isCrouching: boolean = false;
  private isSprinting: boolean = false;
  private isAiming: boolean = false;
  private playerHeight: number = 1.8;
  private recoilOffset: number = 0;
  private movementCycle: number = 0;
  private shieldEnergy: number = 100;
  private shieldMax: number = 100;
  private shieldActive: boolean = false;
  private shieldActiveTimer: number = 0;
  private shieldCooldown: number = 0;

  // Movement
  private keys: Record<string, boolean> = {};
  private moveDir: THREE.Vector3 = new THREE.Vector3();
  private moveSpeed: number = 30;
  private sprintSpeed: number = 46;
  private crouchSpeed: number = 4;
  private acceleration: number = 132;
  private friction: number = 0.92;
  private jumpForce: number = 12;
  private gravity: number = 30;
  private velocitySmoothing: number = 0.95;

  // Operator & Terrain
  private operatorClass: OperatorClass = "assault";
  private terrainType: TerrainType = "forest";
  private timeOfDay: number = 0.5; // 0=midnight, 0.5=noon
  private timeSpeed: number = 0.0001; // How fast time progresses

  // Weapons
  private weapons: Map<WeaponKey, any> = new Map();
  private currentWeaponKey: WeaponKey = "AR_M416";
  private bullets: any[] = [];
  private bulletMat: THREE.Material;
  private enemyBulletMat: THREE.Material;

  // Enemies
  private enemies: EnemyBot[] = [];
  private enemyBullets: any[] = [];

  // Zone
  private zoneCenter: THREE.Vector3 = new THREE.Vector3();
  private zoneRadius: number = 400;
  private zonePhase: number = 0;
  private zoneTimeLeft: number = 60;
  private zoneDamageTimer: number = 0;
  private outOfZoneGraceSeconds: number = 10;
  private outOfZoneTimeLeft: number = 10;

  // Loot
  private lootItems: any[] = [];
  private atmosphereParticles: THREE.Points | null = null;
  private atmosphereVelocities: Float32Array = new Float32Array(0);
  private atmosphereElapsed: number = 0;
  private lastFrameTime: number = performance.now();
  private enemyIdCounter: number = 0;
  private obstacleColliders: Array<{ x: number; z: number; radius: number }> = [];

  // Callbacks
  public onStateUpdate: ((state: GameStateUpdate) => void) | null = null;
  public onDamage: ((dmg: number) => void) | null = null;
  public onPointerLockChange: ((locked: boolean) => void) | null = null;

  constructor(canvas: HTMLCanvasElement, operatorClass: OperatorClass = "assault", terrainType: TerrainType = "forest", startLevel: number = 1) {
    this.canvas = canvas;
    this.operatorClass = operatorClass;
    this.terrainType = terrainType;
    this.level = THREE.MathUtils.clamp(startLevel, 1, this.maxStage);

    // Apply operator bonuses
    const op = OPERATORS[operatorClass];
    this.health = 100 + op.healthBonus;
    this.armor = 50 + op.armorBonus;
    this.maxArmor = 100 + op.armorBonus;
    this.moveSpeed *= (1 + op.speedBonus);
    this.sprintSpeed *= (1 + op.speedBonus);

    // Three.js setup
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 2000);
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;

    this.bulletMat = new THREE.MeshBasicMaterial({ color: 0xffff00 });
    this.enemyBulletMat = new THREE.MeshBasicMaterial({ color: 0xff4400 });

    this.setupLighting();
    this.setupSkybox();
    this.generateTerrain();
    this.generateEnvironment();
    this.placePlayerOnGround();
    this.setupBattlefieldEffects();
    this.applyLevelScaling(true);
    this.spawnLoot();
    this.spawnEnemies();
    this.setupZone();
    this.setupWeapons();
    this.setupInput();
    this.setupResize();

    // Start the game
    this.phase = "playing";
    this.startRenderLoop();
    // Ambient sound disabled - was causing background noise confusion
    // setTimeout(() => this.sound.playAmbient(), 500);
  }

  // ─── Setup ────────────────────────────────────────────────────────────────────
  private setupLighting() {
    this.scene.add(new THREE.AmbientLight(this.terrainType === "forest" ? 0x263026 : 0x334466, this.terrainType === "forest" ? 0.85 : 1.2));
    const sun = new THREE.DirectionalLight(0xfff5e0, 1.8);
    sun.position.set(80, 140, 60);
    sun.castShadow = true;
    sun.shadow.mapSize.width = 2048;
    sun.shadow.mapSize.height = 2048;
    sun.shadow.camera.left = -500;
    sun.shadow.camera.right = 500;
    sun.shadow.camera.top = 500;
    sun.shadow.camera.bottom = -500;
    sun.shadow.camera.far = 1000;
    this.scene.add(sun);
  }

  private setupSkybox() {
    const skyGeo = new THREE.SphereGeometry(1000, 32, 32);
    const skyMat = new THREE.MeshBasicMaterial({ color: this.terrainType === "forest" ? 0x1f2a22 : 0x87ceeb, side: THREE.BackSide });
    const sky = new THREE.Mesh(skyGeo, skyMat);
    this.scene.add(sky);
    if (this.terrainType === "forest") {
      this.scene.fog = new THREE.FogExp2(0x1d2a21, 0.0032);
    }
  }

  private getMountainHeight(x: number, z: number): number {
    const distanceFromCenter = Math.hypot(x, z);
    const radialFalloff = Math.max(0, 1 - distanceFromCenter / 560);
    const mountainCore = this.terrainNoise(x / 240, z / 240) * 70;
    const midDetail = this.terrainNoise(x / 90 + 13.4, z / 90 + 7.7) * 34;
    const ridge = Math.abs(this.terrainNoise(x / 60 + 31.2, z / 60 + 11.8)) * 36;
    const sharp = Math.abs(this.terrainNoise(x / 28 + 19.1, z / 28 + 2.6)) * 20;
    return 12 + mountainCore + (midDetail + ridge + sharp) * (0.45 + radialFalloff);
  }

  private generateTerrain() {
    const noise = this.terrainNoise;
    const size = 800;
    const segments = 128;
    const geo = new THREE.PlaneGeometry(size, size, segments, segments);
    const pos = geo.attributes.position;

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getY(i);
      let height = 0;

      if (this.terrainType === "forest") {
        height = noise(x / 100, z / 100) * 15 + 5;
      } else if (this.terrainType === "beach") {
        height = Math.sin(x / 200) * 3 + 2;
      } else if (this.terrainType === "mountains") {
        height = this.getMountainHeight(x, z);
      }

      pos.setZ(i, height);
    }

    pos.needsUpdate = true;
    geo.computeVertexNormals();

    const mat = new THREE.MeshLambertMaterial({
      color: this.terrainType === "beach" ? 0xd4a574 : this.terrainType === "mountains" ? 0x6f6e6a : 0x1e4d2a,
    });
    const terrain = new THREE.Mesh(geo, mat);
    terrain.castShadow = true;
    terrain.receiveShadow = true;
    terrain.rotation.x = -Math.PI / 2;
    this.terrainMesh = terrain;
    this.scene.add(terrain);
  }

  private getGroundHeightAt(x: number, z: number): number {
    if (!this.terrainMesh) return this.getTerrainHeight(x, z);
    const origin = new THREE.Vector3(x, 600, z);
    const direction = new THREE.Vector3(0, -1, 0);
    this.groundRaycaster.set(origin, direction);
    const hit = this.groundRaycaster.intersectObject(this.terrainMesh, false)[0];
    return hit ? hit.point.y : this.getTerrainHeight(x, z);
  }

  private generateEnvironment() {
    if (this.terrainType === "forest") {
      for (let i = 0; i < 220; i++) {
        const x = (Math.random() - 0.5) * 600;
        const z = (Math.random() - 0.5) * 600;
        const height = this.getGroundHeightAt(x, z);
        const trunkGeo = new THREE.CylinderGeometry(0.5, 0.6, 8, 8);
        const trunkMat = new THREE.MeshLambertMaterial({ color: 0x654321 });
        const trunk = new THREE.Mesh(trunkGeo, trunkMat);
        trunk.position.set(x, height + 4, z);
        trunk.castShadow = true;
        this.scene.add(trunk);
        this.obstacleColliders.push({ x, z, radius: 2.1 });

        const foliageGeo = new THREE.SphereGeometry(5, 8, 8);
        const foliageMat = new THREE.MeshLambertMaterial({ color: 0x228b22 });
        const foliage = new THREE.Mesh(foliageGeo, foliageMat);
        foliage.position.set(x, height + 12, z);
        foliage.castShadow = true;
        this.scene.add(foliage);

        if (Math.random() > 0.45) {
          const bushGeo = new THREE.SphereGeometry(2.1, 6, 6);
          const bushMat = new THREE.MeshLambertMaterial({ color: 0x2f6b37 });
          const bush = new THREE.Mesh(bushGeo, bushMat);
          bush.position.set(x + (Math.random() - 0.5) * 4, height + 2.1, z + (Math.random() - 0.5) * 4);
          bush.castShadow = true;
          this.scene.add(bush);
          this.obstacleColliders.push({ x: bush.position.x, z: bush.position.z, radius: 1.45 });
        }
      }

      const pathGeo = new THREE.PlaneGeometry(36, 900);
      const pathMat = new THREE.MeshLambertMaterial({ color: 0x3f3226 });
      const forestPath = new THREE.Mesh(pathGeo, pathMat);
      forestPath.rotation.x = -Math.PI / 2;
      forestPath.position.set(0, this.getGroundHeightAt(0, 0) + 0.18, 0);
      forestPath.receiveShadow = true;
      this.scene.add(forestPath);
    } else if (this.terrainType === "beach") {
      for (let i = 0; i < 20; i++) {
        const x = (Math.random() - 0.5) * 600;
        const z = (Math.random() - 0.5) * 600;
        const rockRadius = Math.random() * 3 + 1;
        const rockGeo = new THREE.SphereGeometry(rockRadius, 8, 8);
        const rockMat = new THREE.MeshLambertMaterial({ color: 0x888888 });
        const rock = new THREE.Mesh(rockGeo, rockMat);
        const groundY = this.getGroundHeightAt(x, z);
        rock.position.set(x, groundY + rockRadius * 0.6, z);
        rock.castShadow = true;
        this.scene.add(rock);
        this.obstacleColliders.push({ x, z, radius: rockRadius + 0.75 });
      }
    } else if (this.terrainType === "mountains") {
      for (let i = 0; i < 80; i++) {
        const x = (Math.random() - 0.5) * 600;
        const z = (Math.random() - 0.5) * 600;
        const groundY = this.getGroundHeightAt(x, z);
        const rockHeight = Math.random() * 12 + 8;
        const rockGeo = new THREE.BoxGeometry(Math.random() * 8 + 4, rockHeight, Math.random() * 8 + 4);
        const rockMat = new THREE.MeshLambertMaterial({ color: 0x696969 });
        const rock = new THREE.Mesh(rockGeo, rockMat);
        rock.position.set(x, groundY + rockHeight * 0.45, z);
        rock.rotation.set((Math.random() - 0.5) * 0.25, Math.random() * Math.PI * 2, (Math.random() - 0.5) * 0.2);
        rock.castShadow = true;
        rock.receiveShadow = true;
        this.scene.add(rock);
        this.obstacleColliders.push({ x, z, radius: 2.8 });
      }

      for (let i = 0; i < 120; i++) {
        const x = (Math.random() - 0.5) * 700;
        const z = (Math.random() - 0.5) * 700;
        const groundY = this.getGroundHeightAt(x, z);
        if (groundY < 20) continue;
        const trunkGeo = new THREE.CylinderGeometry(0.18, 0.28, 4.5, 7);
        const trunk = new THREE.Mesh(trunkGeo, new THREE.MeshLambertMaterial({ color: 0x4e3f2b }));
        trunk.position.set(x, groundY + 2.25, z);
        trunk.castShadow = true;
        this.scene.add(trunk);
        this.obstacleColliders.push({ x, z, radius: 1.65 });

        const pineGeo = new THREE.ConeGeometry(2.1, 7.8, 9);
        const pine = new THREE.Mesh(pineGeo, new THREE.MeshLambertMaterial({ color: 0x2b4a35 }));
        pine.position.set(x, groundY + 8.35, z);
        pine.castShadow = true;
        this.scene.add(pine);
      }
    }
  }

  private setupBattlefieldEffects() {
    const count = 1400;
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const velocities = new Float32Array(count);

    for (let i = 0; i < count; i++) {
      const x = (Math.random() - 0.5) * 900;
      const y = 6 + Math.random() * 70;
      const z = (Math.random() - 0.5) * 900;
      positions[i * 3] = x;
      positions[i * 3 + 1] = y;
      positions[i * 3 + 2] = z;

      const warm = Math.random() > 0.55;
      colors[i * 3] = warm ? 1 : 0.55;
      colors[i * 3 + 1] = warm ? 0.6 : 0.7;
      colors[i * 3 + 2] = warm ? 0.2 : 1;
      velocities[i] = 0.15 + Math.random() * 0.45;
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));

    const material = new THREE.PointsMaterial({
      size: 1.2,
      transparent: true,
      opacity: 0.2,
      depthWrite: false,
      vertexColors: true,
      blending: THREE.AdditiveBlending,
    });

    this.atmosphereParticles = new THREE.Points(geometry, material);
    this.atmosphereParticles.frustumCulled = false;
    this.scene.add(this.atmosphereParticles);
    this.atmosphereVelocities = velocities;
  }

  private spawnLoot() {
    const lootTypes = ["ammo", "health", "armor", "shield"];
    for (let i = 0; i < 30; i++) {
      const x = (Math.random() - 0.5) * 600;
      const z = (Math.random() - 0.5) * 600;
      const type = lootTypes[Math.floor(Math.random() * lootTypes.length)];
      this.lootItems.push({ x, z, type, id: `loot-${i}` });
    }
  }

  private spawnEnemies() {
    const names = ["Echo", "Viper", "Phantom", "Rogue", "Cipher", "Nexus", "Reaper", "Shadow", "Specter", "Wraith", "Blaze", "Frost", "Storm", "Inferno", "Titan"];
    const classPool = this.getEnemyClassPoolForLevel(this.level);
    const enemyCount = this.getEnemyCountForLevel(this.level);
    for (let i = 0; i < enemyCount; i++) {
      // Spawn enemies in a wider range but ensure they're on terrain
      const angle = (i / Math.max(1, enemyCount)) * Math.PI * 2;
      const distance = 60 + Math.random() * 220;
      const x = Math.cos(angle) * distance;
      const z = Math.sin(angle) * distance;
      const y = this.getGroundHeightAt(x, z);
      const operatorClass = classPool[Math.floor(Math.random() * classPool.length)];
      const nameBase = names[i % names.length];
      const bot = new EnemyBot(this.scene, `enemy-${this.enemyIdCounter++}`, `${nameBase}-${this.level}-${i + 1}`, x, z, y, operatorClass, this.level);
      this.enemies.push(bot);
    }
  }

  private getEnemyCountForLevel(level: number): number {
    return [3, 5, 7, 10, 13][THREE.MathUtils.clamp(level, 1, 5) - 1];
  }

  private getEnemyClassPoolForLevel(level: number): OperatorClass[] {
    if (level <= 1) return ["assault", "scout"];
    if (level === 2) return ["assault", "scout", "medic"];
    if (level === 3) return ["assault", "scout", "medic", "tank"];
    if (level === 4) return ["assault", "scout", "medic", "tank", "sniper"];
    return ["assault", "scout", "medic", "tank", "sniper", "hacker"];
  }

  private getArmorCapForLevel(level: number): number {
    return Math.max(35, 130 - (level - 1) * 11);
  }

  private getShieldCapForLevel(level: number): number {
    return Math.max(20, 140 - (level - 1) * 12);
  }

  private applyLevelScaling(isInitial: boolean = false) {
    const op = OPERATORS[this.operatorClass];
    this.maxArmor = this.getArmorCapForLevel(this.level) + op.armorBonus;
    this.shieldMax = this.getShieldCapForLevel(this.level);
    this.damageScaleByLevel = Math.min(1.4, 0.55 + (this.level - 1) * 0.12);
    
    // IMPORTANT: Player movement speed remains CONSTANT across all levels for balanced gameplay
    // moveSpeed and sprintSpeed are NOT modified by level - they stay at base values
    // This ensures consistent player control and fair difficulty through enemy behavior only

    if (isInitial) {
      this.armor = this.maxArmor;
      this.shieldEnergy = this.shieldMax;
      return;
    }

    this.armor = Math.min(this.maxArmor, this.armor + Math.round(this.maxArmor * 0.28));
    this.shieldEnergy = Math.min(this.shieldMax, this.shieldEnergy + Math.round(this.shieldMax * 0.35));
  }

  private placePlayerOnGround() {
    const groundY = this.getGroundHeightAt(0, 0);
    this.playerPos.set(0, groundY + this.playerHeight, 0);
    this.playerVel.set(0, 0, 0);
    this.isOnGround = true;
  }

  private setupZone() {
    this.zoneCenter.set(0, 0, 0);
    this.zoneRadius = 400;
  }

  private setupWeapons() {
    for (const key of Object.keys(WEAPONS) as WeaponKey[]) {
      const w = WEAPONS[key as WeaponKey];
      this.weapons.set(key, { ...w, ammo: w.mag, reserve: w.reserve, isReloading: false });
    }

    const startingWeaponByClass: Record<OperatorClass, WeaponKey> = {
      assault: "AR_AKM",
      medic: "AR_M416",
      scout: "SMG_MP5",
      tank: "SG_SPAS12",
      sniper: "SR_M24",
      hacker: "AR_G36C",
    };
    this.currentWeaponKey = startingWeaponByClass[this.operatorClass] ?? "AR_M416";
  }

  private setupInput() {
    window.addEventListener("keydown", (e) => {
      this.keys[e.code] = true;
      if (e.code === "KeyR") this.reload();
      if (e.code === "KeyF") this.pickupNearbyLoot();
      if (e.code === "KeyQ" && this.shieldCooldown <= 0 && this.shieldEnergy > 0) {
        this.shieldActive = !this.shieldActive;
      }
      if (e.code === "Escape") this.unlockPointer();
      if (["Digit1", "Digit2", "Digit3", "Digit4", "Digit5", "Digit6", "Digit7", "Digit8", "Digit9"].includes(e.code)) {
        const idx = parseInt(e.code.slice(-1)) - 1;
        const keys = Array.from(this.weapons.keys());
        if (idx < keys.length) this.currentWeaponKey = keys[idx] as WeaponKey;
      }
    });

    window.addEventListener("keyup", (e) => {
      this.keys[e.code] = false;
    });

    this.canvas.addEventListener("click", () => {
      this.canvas.requestPointerLock();
    });

    document.addEventListener("pointerlockchange", () => {
      if (this.onPointerLockChange) {
        this.onPointerLockChange(document.pointerLockElement === this.canvas);
      }
    });

    document.addEventListener("mousemove", (e) => {
      if (document.pointerLockElement === this.canvas) {
        this.playerYaw -= e.movementX * 0.005;
        this.playerPitch -= e.movementY * 0.005;
        this.playerPitch = Math.max(-Math.PI / 2, Math.min(Math.PI / 2, this.playerPitch));
      }
    });

    window.addEventListener("contextmenu", (e) => {
      e.preventDefault();
    });

    let isMouseDown = false;
    window.addEventListener("mousedown", (e) => {
      if (e.button === 0) isMouseDown = true;
      if (e.button === 2) this.isAiming = true;
    });

    window.addEventListener("mouseup", (e) => {
      if (e.button === 0) isMouseDown = false;
      if (e.button === 2) this.isAiming = false;
    });
    
    // Store shooting state for continuous fire
    (this as any).isMouseDown = () => isMouseDown && document.pointerLockElement === this.canvas;

    window.addEventListener("wheel", (e) => {
      e.preventDefault();
      const keys = Array.from(this.weapons.keys());
      const idx = keys.indexOf(this.currentWeaponKey);
      this.currentWeaponKey = keys[(idx + (e.deltaY > 0 ? 1 : -1) + keys.length) % keys.length];
    });
  }

  private setupResize() {
    window.addEventListener("resize", () => {
      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(window.innerWidth, window.innerHeight);
    });
  }

  private startRenderLoop() {
    const loop = (now: number) => {
      requestAnimationFrame(loop);
      const delta = Math.min(0.033, Math.max(0.008, (now - this.lastFrameTime) / 1000));
      this.lastFrameTime = now;

      this.update(delta);
      this.updateCamera();
      this.updateLighting();
      this.renderer.render(this.scene, this.camera);
    };
    requestAnimationFrame(loop);
  }

  private update(delta: number) {
    if (this.phase !== "playing") return;
    if (this.paused) {
      if (this.onStateUpdate) this.onStateUpdate(this.getState());
      return;
    }

    this.updateInput(delta);
    this.updatePhysics(delta);
    this.updateWeapons(delta);
    this.updateShield(delta);
    this.updateEnemies(delta);
    this.updateBullets(delta);
    this.updateZone(delta);
    this.updateTimeOfDay(delta);
    this.updateBattlefieldEffects(delta);

    this.damageFlash = Math.max(0, this.damageFlash - delta * 4);
    this.screenShake = Math.max(0, this.screenShake - delta * 8);
    this.recoilOffset = Math.max(0, this.recoilOffset - delta * 8);
    this.damageCooldownTimer = Math.max(0, this.damageCooldownTimer - delta);

    if (this.operatorClass === "medic" && this.damageCooldownTimer <= 0) {
      this.health = Math.min(100 + OPERATORS.medic.healthBonus, this.health + delta * 2.2);
    }

    if (this.enemies.length === 0 && this.phase === "playing") {
      this.phase = "won";
      this.placement = 1;
    }

    if (this.onStateUpdate) {
      this.onStateUpdate(this.getState());
    }
  }

  private updateBattlefieldEffects(delta: number) {
    if (!this.atmosphereParticles) return;

    this.atmosphereElapsed += delta;
    const geometry = this.atmosphereParticles.geometry;
    const posAttr = geometry.getAttribute("position") as THREE.BufferAttribute;
    const material = this.atmosphereParticles.material as THREE.PointsMaterial;

    for (let i = 0; i < posAttr.count; i++) {
      const x = posAttr.getX(i);
      const y = posAttr.getY(i);
      const z = posAttr.getZ(i);
      const drift = this.windNoise(x * 0.002 + this.atmosphereElapsed * 0.2, z * 0.002) * 0.2;
      const vertical = this.atmosphereVelocities[i] * delta;

      let nextX = x + drift * delta * 35;
      let nextY = y + vertical;
      let nextZ = z + (0.12 + drift) * delta * 12;

      if (nextY > 90) nextY = 4 + Math.random() * 6;
      if (nextX > 470) nextX = -470;
      if (nextX < -470) nextX = 470;
      if (nextZ > 470) nextZ = -470;
      if (nextZ < -470) nextZ = 470;

      posAttr.setXYZ(i, nextX, nextY, nextZ);
    }

    posAttr.needsUpdate = true;
    material.opacity = 0.16 + Math.abs(Math.sin(this.atmosphereElapsed * 0.3)) * 0.08;
  }

  private updateInput(delta: number) {
    this.moveDir.set(0, 0, 0);
    if (this.keys["KeyW"] || this.keys["ArrowUp"]) this.moveDir.z -= 1;
    if (this.keys["KeyS"] || this.keys["ArrowDown"]) this.moveDir.z += 1;
    if (this.keys["KeyA"] || this.keys["ArrowLeft"]) this.moveDir.x -= 1;
    if (this.keys["KeyD"] || this.keys["ArrowRight"]) this.moveDir.x += 1;

    // Forward input uses run pace by default; Shift remains an explicit sprint modifier.
    this.isSprinting = (this.keys["ShiftLeft"] || this.keys["KeyW"] || this.keys["ArrowUp"]) && this.moveDir.length() > 0;
    this.isCrouching = this.keys["ControlLeft"] || this.keys["KeyC"];

    if (this.keys["Space"] && this.isOnGround) {
      this.playerVel.y = this.jumpForce;
      this.isOnGround = false;
    }
  }

  private updatePhysics(delta: number) {
    const targetHeight = this.isCrouching ? 1.35 : 1.8;
    this.playerHeight += (targetHeight - this.playerHeight) * Math.min(1, delta * 10);

    // Hyperrealistic movement with acceleration, friction, and smooth interpolation
    const targetSpeed = this.isSprinting ? this.sprintSpeed : this.isCrouching ? this.crouchSpeed : this.moveSpeed;
    const moveSpeedTarget = this.moveDir.length() > 0 ? targetSpeed : 0;

    const forward = new THREE.Vector3(Math.sin(this.playerYaw), 0, Math.cos(this.playerYaw));
    const right = new THREE.Vector3(Math.cos(this.playerYaw), 0, -Math.sin(this.playerYaw));

    const moveVel = new THREE.Vector3();
    moveVel.addScaledVector(forward, this.moveDir.z * moveSpeedTarget);
    moveVel.addScaledVector(right, this.moveDir.x * moveSpeedTarget);

    // Apply acceleration with frame-time independence (faster response)
    const accelFactor = Math.min(this.acceleration * delta * 1.5, 1);
    this.playerVel.x += (moveVel.x - this.playerVel.x) * accelFactor;
    this.playerVel.z += (moveVel.z - this.playerVel.z) * accelFactor;
    
    // Apply friction for smooth deceleration
    this.playerVel.x *= this.friction;
    this.playerVel.z *= this.friction;
    
    // Apply damping to reduce velocity oscillation (improves smoothness)
    // This creates a natural deceleration curve when no input is given
    const dampingFactor = 1.0 - (1.0 - this.velocitySmoothing) * delta;
    this.playerVel.x *= dampingFactor;
    this.playerVel.z *= dampingFactor;

    // Apply gravity
    this.playerVel.y -= this.gravity * delta;
    
    // Update position with smooth interpolation
    const prevX = this.playerPos.x;
    const prevZ = this.playerPos.z;
    this.playerPos.addScaledVector(this.playerVel, delta);

    // Block unrealistic clipping through steep hills.
    const previousGround = this.getGroundHeightAt(prevX, prevZ);
    const currentGround = this.getGroundHeightAt(this.playerPos.x, this.playerPos.z);
    if (Math.abs(currentGround - previousGround) > 2.8) {
      this.playerPos.x = prevX;
      this.playerPos.z = prevZ;
      this.playerVel.x *= 0.2;
      this.playerVel.z *= 0.2;
    }

    this.resolvePlayerObstacleCollisions();

    // Terrain collision with smooth landing
    const terrainHeight = this.getGroundHeightAt(this.playerPos.x, this.playerPos.z);
    if (this.playerPos.y <= terrainHeight + this.playerHeight + 0.2) {
      this.playerPos.y = terrainHeight + this.playerHeight + 0.2;
      // Smooth landing: gradually reduce vertical velocity
      if (this.playerVel.y < 0) {
        this.playerVel.y *= 0.1; // Dampen bounce
      } else {
        this.playerVel.y = 0;
      }
      this.isOnGround = true;
    } else {
      this.isOnGround = false;
    }

    // Boundary check with smooth clamping
    if (Math.abs(this.playerPos.x) > 500 || Math.abs(this.playerPos.z) > 500) {
      this.playerPos.x = Math.max(-500, Math.min(500, this.playerPos.x));
      this.playerPos.z = Math.max(-500, Math.min(500, this.playerPos.z));
    }
  }

  private getTerrainHeight(x: number, z: number): number {
    const noise = this.terrainNoise;
    if (this.terrainType === "forest") {
      return noise(x / 100, z / 100) * 15 + 5;
    } else if (this.terrainType === "beach") {
      return Math.sin(x / 200) * 3 + 2;
    } else {
      return this.getMountainHeight(x, z);
    }
  }

  private updateWeapons(delta: number) {
    const wState = this.weapons.get(this.currentWeaponKey)!;
    if (wState.isReloading) {
      wState.reloadTimer = (wState.reloadTimer || 0) - delta;
      if (wState.reloadTimer <= 0) {
        wState.ammo = wState.mag;
        wState.isReloading = false;
      }
    }
    
    // Continuous shooting when mouse is held down
    const isMouseDown = (this as any).isMouseDown?.();
    if (isMouseDown) {
      wState.shootTimer = (wState.shootTimer || 0) - delta;
      if (wState.shootTimer <= 0) {
        this.shoot();
        const w = WEAPONS[this.currentWeaponKey];
        wState.shootTimer = 1 / (w.rpm / 60);
      }
    } else {
      wState.shootTimer = 0;
    }
  }

  private updateShield(delta: number) {
    if (this.shieldActive && (this.shieldEnergy <= 0 || this.shieldCooldown > 0 || this.phase !== "playing")) {
      this.shieldActive = false;
    }

    if (this.shieldActive) {
      this.shieldEnergy = Math.max(0, this.shieldEnergy - delta * 24);
      this.shieldActiveTimer += delta;
      if (this.shieldEnergy <= 0) {
        this.shieldActive = false;
        this.shieldCooldown = 4;
      }
      return;
    }

    this.shieldActiveTimer = 0;
    this.shieldCooldown = Math.max(0, this.shieldCooldown - delta);
    if (this.shieldCooldown <= 0 && this.damageCooldownTimer <= 0) {
      this.shieldEnergy = Math.min(this.shieldMax, this.shieldEnergy + delta * 12);
    }
  }

  private updateEnemies(delta: number) {
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const enemy = this.enemies[i];
      if (!enemy.isAlive) {
        this.scene.remove(enemy.mesh);
        this.enemies.splice(i, 1);
        continue;
      }
      const groundY = this.getGroundHeightAt(enemy.position.x, enemy.position.z);
      enemy.position.y = groundY + 1.05;
      enemy.update(delta, this.playerPos, this.sound);
      const firedBullets = enemy.drainEnemyBullets();
      if (firedBullets.length) {
        this.enemyBullets.push(...firedBullets);
      }
    }
  }

  private updateBullets(delta: number) {
    for (let i = this.bullets.length - 1; i >= 0; i--) {
      const b = this.bullets[i] as any;
      const prevPos = b.pos.clone();
      b.pos.addScaledVector(b.vel, delta);
      b.vel.y -= 9.8 * delta;
      b.mesh.position.copy(b.pos);

      // Check enemy hits
      for (const enemy of this.enemies) {
        if (!enemy.isAlive) continue;
        const dist = this.distanceToSegment(enemy.mesh.position, prevPos, b.pos);
        if (dist < 1.65) {
          const dmg = WEAPONS[b.weaponKey as WeaponKey].damage * (1 + OPERATORS[this.operatorClass].damageBonus);
          const killed = enemy.takeDamage(dmg, false);
          if (killed) {
            this.kills++;
            this.score += 100;
            this.killFeed.unshift({ killer: "Player", victim: enemy.name, weapon: WEAPONS[b.weaponKey as WeaponKey].name, headshot: false, time: Date.now() });
            this.createKillExplosion(enemy.mesh.position);
          } else {
            this.score += 15;
            this.createImpactEffect(b.pos, WEAPONS[b.weaponKey as WeaponKey].type);
          }
          this.sound.playHit();
          this.scene.remove(b.mesh);
          this.bullets.splice(i, 1);
          break;
        }
      }

      if (b.pos.y < -100 || Math.abs(b.pos.x) > 600 || Math.abs(b.pos.z) > 600) {
        this.scene.remove(b.mesh);
        this.bullets.splice(i, 1);
      }
    }

    for (let i = this.enemyBullets.length - 1; i >= 0; i--) {
      const b = this.enemyBullets[i] as any;
      b.pos.addScaledVector(b.vel, delta);
      b.mesh.position.copy(b.pos);

      const playerHitPos = this.playerPos.clone().add(new THREE.Vector3(0, this.playerHeight * 0.65, 0));
      if (b.pos.distanceTo(playerHitPos) < 1.1) {
        this.applyIncomingDamage(b.damage ?? 14);
        this.createPlayerHitEffect(this.playerPos);
        this.scene.remove(b.mesh);
        this.enemyBullets.splice(i, 1);
        continue;
      }

      if (Math.abs(b.pos.x) > 620 || Math.abs(b.pos.z) > 620 || b.pos.y < -80 || b.pos.y > 220) {
        this.scene.remove(b.mesh);
        this.enemyBullets.splice(i, 1);
      }
    }
  }

  private distanceToSegment(point: THREE.Vector3, segmentStart: THREE.Vector3, segmentEnd: THREE.Vector3): number {
    const seg = segmentEnd.clone().sub(segmentStart);
    const lenSq = seg.lengthSq();
    if (lenSq === 0) return point.distanceTo(segmentStart);
    const t = THREE.MathUtils.clamp(point.clone().sub(segmentStart).dot(seg) / lenSq, 0, 1);
    const closest = segmentStart.clone().add(seg.multiplyScalar(t));
    return point.distanceTo(closest);
  }

  private applyIncomingDamage(rawDamage: number) {
    if (this.phase !== "playing") return;
    let damage = rawDamage * this.damageScaleByLevel;

    if (this.shieldActive && this.shieldEnergy > 0) {
      const absorbedByShield = Math.min(this.shieldEnergy, damage * 0.85);
      this.shieldEnergy = Math.max(0, this.shieldEnergy - absorbedByShield);
      damage -= absorbedByShield;
      if (this.shieldEnergy <= 0) {
        this.shieldActive = false;
        this.shieldCooldown = 4;
      }
    }

    if (!this.shieldActive && this.shieldEnergy > 0 && damage > 0) {
      const passiveAbsorb = Math.min(this.shieldEnergy, damage * 0.25);
      this.shieldEnergy = Math.max(0, this.shieldEnergy - passiveAbsorb);
      damage -= passiveAbsorb;
    }

    if (this.armor > 0 && damage > 0) {
      const armorAbsorb = Math.min(this.armor, damage * 0.55);
      this.armor = Math.max(0, this.armor - armorAbsorb);
      damage -= armorAbsorb * 0.7;
    }
    this.health = Math.max(0, this.health - damage);
    this.damageCooldownTimer = 3;
    this.damageFlash = 0.35;
    this.screenShake = Math.max(this.screenShake, 0.25);
    if (this.onDamage) this.onDamage(damage);
    if (this.health <= 0) this.handleDeath();
  }

  private updateZone(delta: number) {
    this.zoneTimeLeft = Math.max(0, this.zoneTimeLeft - delta);
    if (this.zoneTimeLeft <= 0) {
      this.zonePhase++;
      this.zoneRadius *= 0.72;
      this.zoneTimeLeft = 60;
      if (this.zonePhase >= 7) {
        this.phase = "won";
      }
    }

    const distToZone = this.playerPos.distanceTo(this.zoneCenter);
    if (distToZone > this.zoneRadius) {
      this.outOfZoneTimeLeft = 0;
      this.health = 0;
      this.damageFlash = Math.max(this.damageFlash, 0.25);
      this.screenShake = Math.max(this.screenShake, 0.22);
      this.sound.playZoneDamage();
      this.handleDeath();
    } else {
      this.outOfZoneTimeLeft = this.outOfZoneGraceSeconds;
      this.zoneDamageTimer = 0;
    }
  }

  private updateTimeOfDay(delta: number) {
    this.timeOfDay = (this.timeOfDay + this.timeSpeed * delta) % 1;
  }

  private updateLighting() {
    // Day/night cycle lighting
    const lights = this.scene.children.filter(c => c instanceof THREE.Light) as THREE.Light[];
    for (const light of lights) {
      if (light instanceof THREE.DirectionalLight) {
        const brightness = 0.5 + Math.abs(Math.sin(this.timeOfDay * Math.PI)) * 1.3;
        (light as any).intensity = brightness;
      } else if (light instanceof THREE.AmbientLight) {
        const brightness = 0.3 + Math.abs(Math.sin(this.timeOfDay * Math.PI)) * 0.9;
        (light as any).intensity = brightness;
      }
    }
  }

  private updateCamera() {
    const eyeHeight = this.playerHeight - 0.22;
    const horizontalSpeed = Math.hypot(this.playerVel.x, this.playerVel.z);
    const movingOnGround = this.isOnGround && horizontalSpeed > 0.12;
    if (movingOnGround) {
      this.movementCycle += this.isSprinting ? 0.34 : 0.24;
    } else {
      this.movementCycle *= 0.92;
    }
    const bobAmount = movingOnGround ? Math.sin(this.movementCycle) * (this.isCrouching ? 0.012 : 0.024) : 0;
    const swayAmount = movingOnGround ? Math.sin(this.movementCycle * 0.5) * 0.01 : 0;

    this.camera.position.set(
      this.playerPos.x,
      this.playerPos.y + eyeHeight - (this.playerHeight - 1.8) + bobAmount,
      this.playerPos.z
    );
    const pitchWithRecoil = this.playerPitch - this.recoilOffset;
    const shakeX = this.screenShake > 0 ? (Math.random() - 0.5) * this.screenShake * 0.15 : 0;
    const shakeY = this.screenShake > 0 ? (Math.random() - 0.5) * this.screenShake * 0.15 : 0;
    this.camera.rotation.order = "YXZ";
    this.camera.rotation.y = this.playerYaw + shakeX;
    this.camera.rotation.x = pitchWithRecoil + shakeY;
    this.camera.rotation.z = swayAmount;
    this.camera.fov = this.isAiming ? 45 : 75;
    this.camera.updateProjectionMatrix();
  }

  private resolvePlayerObstacleCollisions() {
    const playerRadius = 0.62;
    for (const obstacle of this.obstacleColliders) {
      const dx = this.playerPos.x - obstacle.x;
      const dz = this.playerPos.z - obstacle.z;
      const dist = Math.hypot(dx, dz);
      const minDist = playerRadius + obstacle.radius;
      if (dist === 0 || dist >= minDist) continue;
      const push = (minDist - dist) + 0.01;
      const nx = dx / dist;
      const nz = dz / dist;
      this.playerPos.x += nx * push;
      this.playerPos.z += nz * push;
      const against = this.playerVel.x * nx + this.playerVel.z * nz;
      if (against < 0) {
        this.playerVel.x -= against * nx;
        this.playerVel.z -= against * nz;
      }
    }
  }

  private shoot() {
    const wState = this.weapons.get(this.currentWeaponKey)!;
    if (wState.isReloading || wState.ammo <= 0) {
      if (wState.ammo <= 0) this.reload();
      return;
    }

    const w = WEAPONS[this.currentWeaponKey];
    const pellets = w.pellets || 1;

    for (let p = 0; p < pellets; p++) {
      const spread = w.spread * (this.isAiming ? 0.3 : 1);
      const yaw = this.playerYaw + (Math.random() - 0.5) * spread;
      const pitch = this.playerPitch + (Math.random() - 0.5) * spread;

      // Camera forward in Three.js is -Z at yaw=0, so projectiles must match that.
      const dir = new THREE.Vector3(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch));
      const startPos = this.playerPos.clone().add(new THREE.Vector3(0, 1.5, 0));

      const bulletGeo = new THREE.SphereGeometry(0.065, 6, 6);
      const bulletMat = this.bulletMat instanceof THREE.Material ? this.bulletMat : (this.bulletMat as any)[0];
      const bullet = new THREE.Mesh(bulletGeo, bulletMat);
      bullet.position.copy(startPos);
      this.scene.add(bullet);

      this.bullets.push({
        pos: startPos,
        vel: dir.multiplyScalar(w.range * 2),
        mesh: bullet,
        weaponKey: this.currentWeaponKey,
      });
    }

    wState.ammo--;
    const wType = (w as any).type as string;

    const recoilByType: Record<string, number> = { ar: 0.017, smg: 0.011, sg: 0.032, sr: 0.042, pistol: 0.014 };
    const shakeByType: Record<string, number> = { ar: 0.07, smg: 0.05, sg: 0.11, sr: 0.12, pistol: 0.06 };
    const flashByType: Record<string, number> = { ar: 0.4, smg: 0.3, sg: 0.55, sr: 0.6, pistol: 0.35 };

    this.recoilOffset += recoilByType[wType] ?? 0.017;
    this.screenShake = Math.max(this.screenShake, shakeByType[wType] ?? 0.07);
    this.createMuzzleFlash(flashByType[wType] ?? 0.4, wType);

    const soundType = wType === "sr" ? "sniper" : wType === "sg" ? "shotgun" : wType === "pistol" ? "pistol" : "rifle";
    const jitter = (Math.random() - 0.5) * 0.14;
    this.sound.playGunshot(soundType, 1, jitter);
  }

  private createMuzzleFlash(size: number = 0.38, weaponType: string = "ar") {
    // Create a bright sphere at the muzzle position
    const flashGeo = new THREE.SphereGeometry(size, 8, 8);
    const flashColor = weaponType === "sr" ? 0xfff0cc : weaponType === "sg" ? 0xffb347 : weaponType === "pistol" ? 0xffdd99 : 0xffee88;
    const flashMat = new THREE.MeshBasicMaterial({ color: flashColor });
    const flash = new THREE.Mesh(flashGeo, flashMat);
    
    // Position at player's eye + forward direction
    const forward = new THREE.Vector3(-Math.sin(this.playerYaw), 0, -Math.cos(this.playerYaw));
    flash.position.copy(this.playerPos.clone().add(new THREE.Vector3(0, 1.5, 0)).add(forward.clone().multiplyScalar(0.5)));
    
    this.scene.add(flash);
    
    // Animate and remove
    let lifespan = weaponType === "sr" ? 0.17 : weaponType === "sg" ? 0.14 : 0.11;
    const updateFlash = () => {
      lifespan -= 0.016;
      if (lifespan <= 0) {
        this.scene.remove(flash);
      } else {
        // Fade out
        flashMat.opacity = lifespan / 0.1;
        flashMat.transparent = true;
        setTimeout(updateFlash, 16);
      }
    };
    updateFlash();
  }

  private createImpactEffect(pos: THREE.Vector3, weaponType: string = "AR") {
    // Create blood/impact particles for weapon hits
    const particleCount = weaponType === "SG" ? 12 : weaponType === "SR" ? 4 : 6;
    for (let i = 0; i < particleCount; i++) {
      const angle = (Math.random() * Math.PI * 2);
      const elevation = (Math.random() - 0.5) * Math.PI * 0.6;
      const speed = 25 + Math.random() * 40;
      
      let vx = Math.cos(angle) * Math.cos(elevation) * speed;
      let vy = Math.sin(elevation) * speed + 5;
      let vz = Math.sin(angle) * Math.cos(elevation) * speed;
      
      const pGeo = new THREE.SphereGeometry(0.08 + Math.random() * 0.06, 4, 4);
      const pColor = [0xff2200, 0xff4400, 0xff6600, 0xaa1100][Math.floor(Math.random() * 4)];
      const pMat = new THREE.MeshBasicMaterial({ color: pColor });
      const particle = new THREE.Mesh(pGeo, pMat);
      particle.position.copy(pos);
      this.scene.add(particle);
      
      let lifetime = 0.6;
      const updateParticle = () => {
        lifetime -= 0.016;
        if (lifetime <= 0) {
          this.scene.remove(particle);
        } else {
          particle.position.x += vx * 0.016;
          particle.position.y += vy * 0.016;
          particle.position.z += vz * 0.016;
          vy -= 9.8 * 0.016;
          pMat.opacity = Math.max(0, lifetime / 0.15);
          pMat.transparent = true;
          setTimeout(updateParticle, 16);
        }
      };
      updateParticle();
    }
  }

  private createKillExplosion(pos: THREE.Vector3) {
    // Create a more dramatic explosion effect for kills
    const particleCount = 16;
    for (let i = 0; i < particleCount; i++) {
      const angle = (Math.random() * Math.PI * 2);
      const elevation = (Math.random() - 0.3) * Math.PI * 0.5;
      const speed = 40 + Math.random() * 60;
      
      let vx = Math.cos(angle) * Math.cos(elevation) * speed;
      let vy = Math.sin(elevation) * speed + 8;
      let vz = Math.sin(angle) * Math.cos(elevation) * speed;
      
      const pSize = 0.12 + Math.random() * 0.1;
      const pGeo = new THREE.SphereGeometry(pSize, 5, 5);
      const pColor = [0xff0000, 0xff3300, 0xff6600, 0xffaa00, 0xffdd00][Math.floor(Math.random() * 5)];
      const pMat = new THREE.MeshBasicMaterial({ color: pColor });
      const particle = new THREE.Mesh(pGeo, pMat);
      particle.position.copy(pos.clone().add(new THREE.Vector3(0, 0.5, 0)));
      this.scene.add(particle);
      
      let lifetime = 0.8;
      const updateParticle = () => {
        lifetime -= 0.016;
        if (lifetime <= 0) {
          this.scene.remove(particle);
        } else {
          particle.position.x += vx * 0.016;
          particle.position.y += vy * 0.016;
          particle.position.z += vz * 0.016;
          vy -= 12 * 0.016;
          pMat.opacity = Math.max(0, lifetime / 0.2);
          pMat.transparent = true;
          setTimeout(updateParticle, 16);
        }
      };
      updateParticle();
    }
  }

  private createPlayerHitEffect(pos: THREE.Vector3) {
    // Visual feedback for when player is hit
    const particleCount = 8;
    for (let i = 0; i < particleCount; i++) {
      const angle = (Math.random() * Math.PI * 2);
      const elevation = (Math.random() - 0.5) * Math.PI * 0.4;
      const speed = 15 + Math.random() * 25;
      
      let vx = Math.cos(angle) * Math.cos(elevation) * speed;
      let vy = Math.sin(elevation) * speed;
      let vz = Math.sin(angle) * Math.cos(elevation) * speed;
      
      const pGeo = new THREE.SphereGeometry(0.06 + Math.random() * 0.04, 4, 4);
      const pColor = [0xff4444, 0xffcccc][Math.floor(Math.random() * 2)];
      const pMat = new THREE.MeshBasicMaterial({ color: pColor });
      const particle = new THREE.Mesh(pGeo, pMat);
      particle.position.copy(pos.clone().add(new THREE.Vector3(0, this.playerHeight * 0.6, 0)));
      this.scene.add(particle);
      
      let lifetime = 0.4;
      const updateParticle = () => {
        lifetime -= 0.016;
        if (lifetime <= 0) {
          this.scene.remove(particle);
        } else {
          particle.position.x += vx * 0.016;
          particle.position.y += vy * 0.016;
          particle.position.z += vz * 0.016;
          vy -= 8 * 0.016;
          pMat.opacity = Math.max(0, lifetime / 0.1);
          pMat.transparent = true;
          setTimeout(updateParticle, 16);
        }
      };
      updateParticle();
    }
  }

  private reload() {
    const wState = this.weapons.get(this.currentWeaponKey)!;
    if (wState.reserve > 0 && !wState.isReloading) {
      wState.isReloading = true;
      wState.reloadTimer = WEAPONS[this.currentWeaponKey].reloadTime;
      this.sound.playReload();
    }
  }

  private pickupNearbyLoot() {
    for (let i = this.lootItems.length - 1; i >= 0; i--) {
      const loot = this.lootItems[i];
      const dist = Math.hypot(loot.x - this.playerPos.x, loot.z - this.playerPos.z);
      if (dist < 3) {
        if (loot.type === "health") this.health = Math.min(100, this.health + 25);
        if (loot.type === "armor") this.armor = Math.min(this.maxArmor, this.armor + 25);
        if (loot.type === "shield") {
          this.shieldEnergy = Math.min(this.shieldMax, this.shieldEnergy + 30);
          this.shieldCooldown = Math.max(0, this.shieldCooldown - 1);
        }
        if (loot.type === "ammo") {
          const wState = this.weapons.get(this.currentWeaponKey)!;
          wState.reserve += 30;
        }
        this.lootItems.splice(i, 1);
      }
    }
  }

  private handleDeath() {
    this.phase = "dead";
    this.placement = this.enemies.filter(e => e.isAlive).length + 1;
    this.unlockPointer();
  }

  public setPaused(paused: boolean) {
    this.paused = paused;
  }

  private unlockPointer() {
    if (document.pointerLockElement === this.canvas) {
      document.exitPointerLock();
    }
  }

  private getState(): GameStateUpdate {
    const wState = this.weapons.get(this.currentWeaponKey)!;
    return {
      health: this.health,
      armor: this.armor,
      shield: this.shieldEnergy,
      maxShield: this.shieldMax,
      shieldActive: this.shieldActive,
      shieldCooldown: this.shieldCooldown,
      ammo: { current: wState.ammo, reserve: wState.reserve, isReloading: wState.isReloading },
      weaponName: WEAPONS[this.currentWeaponKey].name,
      level: this.level,
      kills: this.kills,
      aliveCount: this.enemies.filter(e => e.isAlive).length + 1,
      totalPlayers: 16,
      zonePhase: this.zonePhase,
      zoneTimeLeft: Math.ceil(this.zoneTimeLeft),
      isInZone: this.playerPos.distanceTo(this.zoneCenter) <= this.zoneRadius,
      outOfZoneTimeLeft: this.playerPos.distanceTo(this.zoneCenter) > this.zoneRadius ? 0 : this.outOfZoneGraceSeconds,
      damageFlash: this.damageFlash,
      killFeed: this.killFeed.slice(0, 5),
      nearbyLoot: this.lootItems
        .filter(l => Math.hypot(l.x - this.playerPos.x, l.z - this.playerPos.z) < 20)
        .map(l => ({ id: l.id, name: l.type, type: l.type, distance: Math.round(Math.hypot(l.x - this.playerPos.x, l.z - this.playerPos.z)) })),
      phase: this.phase,
      placement: this.placement,
      matchTime: Math.floor((Date.now() - this.matchStartTime) / 1000),
      enemies: this.enemies.map(e => ({ id: e.id, health: e.health, maxHealth: e.maxHealth, pos: { x: e.position.x, z: e.position.z }, name: e.name, isShooting: e.isShooting, operatorClass: e.operatorClass })),
      playerPos: { x: this.playerPos.x, z: this.playerPos.z },
      zoneCenter: { x: this.zoneCenter.x, z: this.zoneCenter.z },
      zoneRadius: this.zoneRadius,
      timeOfDay: this.timeOfDay,
      score: this.score,
      operatorClass: this.operatorClass,
      terrainType: this.terrainType,
    };
  }

  public dispose() {
    this.sound.stopMusic();
    if (this.atmosphereParticles) {
      this.scene.remove(this.atmosphereParticles);
      this.atmosphereParticles.geometry.dispose();
      (this.atmosphereParticles.material as THREE.Material).dispose();
      this.atmosphereParticles = null;
    }
    this.renderer.dispose();
  }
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
  public operatorClass: OperatorClass;
  public position: THREE.Vector3;

  private velocity: THREE.Vector3 = new THREE.Vector3();
  private targetPosition: THREE.Vector3 = new THREE.Vector3();
  private state: "patrol" | "chase" | "attack" | "flee" = "patrol";
  private stateTimer: number = 0;
  private shootTimer: number = 0;
  private shootCooldown: number = 0;
  private patrolTimer: number = 0;
  private headMesh: THREE.Mesh;
  private bodyMesh: THREE.Mesh;
  private leftLeg: THREE.Mesh;
  private rightLeg: THREE.Mesh;
  private healthBarBg: THREE.Mesh;
  private healthBarFill: THREE.Mesh;
  private nameLabel: THREE.Sprite;
  private shootMarker: THREE.Mesh;
  private deathTimer: number = 0;
  private footstepTimer: number = 0;
  private weaponKey: WeaponKey;
  private attackDamage: number = 14;
  private scene: THREE.Scene;

  constructor(scene: THREE.Scene, id: string, name: string, x: number, z: number, y: number, operatorClass: OperatorClass, level: number) {
    this.scene = scene;
    this.id = id;
    this.name = name;
    this.operatorClass = operatorClass;
    this.position = new THREE.Vector3(x, y + 1.05, z);
    this.weaponKey = (["AR_M416", "AR_AKM", "SMG_UMP", "PISTOL"] as WeaponKey[])[Math.floor(Math.random() * 4)];

    // Apply operator bonuses
    const op = OPERATORS[operatorClass];
    const levelHealthScale = 1 + Math.min(1.2, (level - 1) * 0.18);
    this.maxHealth = Math.round((100 + op.healthBonus) * levelHealthScale);
    this.health = this.maxHealth;
    this.attackDamage = Math.round(12 + level * 2 + op.damageBonus * 10);

    this.mesh = new THREE.Group();

    // Checkpoint body
    const bodyGeo = new THREE.CylinderGeometry(0.34, 0.46, 1.6, 14);
    const bodyMat = new THREE.MeshLambertMaterial({ color: 0xff2727, emissive: 0x3a0000, emissiveIntensity: 0.55 });
    this.bodyMesh = new THREE.Mesh(bodyGeo, bodyMat);
    this.bodyMesh.position.y = 0.2;
    this.bodyMesh.castShadow = true;
    this.mesh.add(this.bodyMesh);

    // Base supports (small, non-humanoid)
    const legGeo = new THREE.CylinderGeometry(0.12, 0.14, 0.35, 8);
    this.leftLeg = new THREE.Mesh(legGeo, new THREE.MeshLambertMaterial({ color: 0x991818 }));
    this.leftLeg.position.set(-0.14, -0.84, 0);
    this.leftLeg.castShadow = true;
    this.mesh.add(this.leftLeg);

    this.rightLeg = new THREE.Mesh(legGeo, new THREE.MeshLambertMaterial({ color: 0x991818 }));
    this.rightLeg.position.set(0.14, -0.84, 0);
    this.rightLeg.castShadow = true;
    this.mesh.add(this.rightLeg);

    // Beacon
    const headGeo = new THREE.SphereGeometry(0.2, 10, 10);
    this.headMesh = new THREE.Mesh(headGeo, new THREE.MeshBasicMaterial({ color: 0xffd04d }));
    this.headMesh.position.y = 1.15;
    this.headMesh.castShadow = true;
    this.mesh.add(this.headMesh);

    const ringGeo = new THREE.TorusGeometry(0.42, 0.05, 8, 18);
    const ring = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0xff5a5a, transparent: true, opacity: 0.6 }));
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.5;
    this.mesh.add(ring);

    // Health bar background
    const hbBgGeo = new THREE.PlaneGeometry(2, 0.2);
    const hbBgMat = new THREE.MeshBasicMaterial({ color: 0x000000 });
    this.healthBarBg = new THREE.Mesh(hbBgGeo, hbBgMat);
    this.healthBarBg.position.y = 2.2;
    this.mesh.add(this.healthBarBg);

    // Health bar fill
    const hbFillGeo = new THREE.PlaneGeometry(2, 0.2);
    const hbFillMat = new THREE.MeshBasicMaterial({ color: 0x00ff00 });
    this.healthBarFill = new THREE.Mesh(hbFillGeo, hbFillMat);
    this.healthBarFill.position.z = 0.01;
    this.healthBarFill.position.y = 2.21;
    this.mesh.add(this.healthBarFill);

    // Name label (sprite)
    const canvas = document.createElement("canvas");
    canvas.width = 256;
    canvas.height = 64;
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "#00ffff";
    ctx.font = "bold 40px Arial";
    ctx.textAlign = "center";
    ctx.fillText(name, 128, 45);
    const texture = new THREE.CanvasTexture(canvas);
    const spriteMat = new THREE.SpriteMaterial({ map: texture });
    this.nameLabel = new THREE.Sprite(spriteMat);
    this.nameLabel.scale.set(2, 0.5, 1);
    this.nameLabel.position.y = 2.5;
    this.mesh.add(this.nameLabel);

    const markerGeo = new THREE.SphereGeometry(0.12, 8, 8);
    const markerMat = new THREE.MeshBasicMaterial({ color: 0xffcc66, transparent: true, opacity: 0.95 });
    this.shootMarker = new THREE.Mesh(markerGeo, markerMat);
    this.shootMarker.position.set(0, 1.1, 0.42);
    this.shootMarker.visible = false;
    this.mesh.add(this.shootMarker);

    this.mesh.position.copy(this.position);
    this.scene.add(this.mesh);
  }

  public update(delta: number, playerPos: THREE.Vector3, sound: SoundManager) {
    if (!this.isAlive) return;

    const distToPlayer = this.position.distanceTo(playerPos);

    // State machine
    if (distToPlayer < 95) {
      this.state = "attack";
    } else if (distToPlayer < 175) {
      this.state = "chase";
    } else {
      this.state = "patrol";
    }

    // Behavior
    if (this.state === "patrol") {
      this.patrolTimer -= delta;
      if (this.patrolTimer <= 0) {
        this.targetPosition.set((Math.random() - 0.5) * 400, 0, (Math.random() - 0.5) * 400);
        this.patrolTimer = Math.random() * 5 + 3;
      }
      this.moveTowards(this.targetPosition, delta, 5.5);
    } else if (this.state === "chase") {
      this.moveTowards(playerPos, delta, 12);
    } else if (this.state === "attack") {
      this.shootTimer -= delta;
      if (this.shootTimer <= 0) {
        this.isShooting = true;
        this.shootTimer = 0.55 + Math.random() * 0.25;
        const shotVolume = Math.max(0.28, 1 - distToPlayer / 90);
        sound.playGunshot("rifle", shotVolume);
        
        // Create bullet from enemy to player
        const dir = playerPos.clone().sub(this.position).normalize();
        const bulletGeo = new THREE.SphereGeometry(0.05, 4, 4);
        const bulletMat = new THREE.MeshBasicMaterial({ color: 0xff4400 });
        const bullet = new THREE.Mesh(bulletGeo, bulletMat);
        const startPos = this.position.clone().add(new THREE.Vector3(0, 1, 0));
        bullet.position.copy(startPos);
        this.scene.add(bullet);
        
        // Store bullet for tracking
        (this as any).enemyBullets = (this as any).enemyBullets || [];
        (this as any).enemyBullets.push({
          pos: startPos,
          vel: dir.multiplyScalar(150),
          mesh: bullet,
          damage: this.attackDamage,
        });
        
        setTimeout(() => { this.isShooting = false; }, 100);
      }
    }

    this.shootMarker.visible = this.isShooting;
    this.shootMarker.scale.setScalar(this.isShooting ? 1.6 : 1);
    const shootMat = this.shootMarker.material as THREE.MeshBasicMaterial;
    shootMat.opacity = this.isShooting ? 0.95 : 0;

    this.stateTimer += delta * (this.state === "attack" ? 8 : 5);
    const beaconPulse = 0.9 + Math.abs(Math.sin(this.stateTimer * 3.2)) * 0.35;
    this.headMesh.scale.setScalar(this.isShooting ? 1.2 : beaconPulse);
    this.bodyMesh.rotation.y += delta * 0.6;

    // Update position
    this.mesh.position.copy(this.position);

    // Update health bar
    const healthPercent = this.health / this.maxHealth;
    this.healthBarFill.scale.x = healthPercent;
    const mat = this.healthBarFill.material as THREE.MeshBasicMaterial;
    mat.color.setHex(healthPercent > 0.5 ? 0x00ff00 : healthPercent > 0.25 ? 0xffaa00 : 0xff2200);

    // Face player
    const dir = playerPos.clone().sub(this.position);
    this.mesh.lookAt(this.position.clone().add(dir));
  }

  public getEnemyBullets() {
    return (this as any).enemyBullets || [];
  }

  public drainEnemyBullets() {
    const bullets = (this as any).enemyBullets || [];
    (this as any).enemyBullets = [];
    return bullets;
  }

  private moveTowards(target: THREE.Vector3, delta: number, speed: number) {
    const dir = target.clone().sub(this.position).normalize();
    const targetVel = dir.multiplyScalar(speed);
    this.velocity.lerp(targetVel, 0.18);
    this.position.addScaledVector(this.velocity, delta);
  }

  public takeDamage(dmg: number, headshot: boolean): boolean {
    this.health = Math.max(0, this.health - dmg);
    if (this.health <= 0) {
      this.isAlive = false;
      this.mesh.visible = false;
      return true;
    }
    return false;
  }
}
