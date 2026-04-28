import { Server as SocketIOServer, Socket } from "socket.io";
import { Server as HttpServer } from "http";
import { nanoid } from "nanoid";
import { createMatch, addMatchPlayer, updateMatch, finalizeMatch } from "./db";

// ─── Types ───────────────────────────────────────────────────────────────────

export interface Vec3 { x: number; y: number; z: number }
export interface Vec2 { x: number; y: number }

export interface PlayerState {
  id: string;
  userId?: number;
  name: string;
  position: Vec3;
  rotation: Vec3;
  velocity: Vec3;
  health: number;
  armor: number;
  isAlive: boolean;
  isBot: boolean;
  kills: number;
  damageDealt: number;
  damageTaken: number;
  headshotKills: number;
  distanceTraveled: number;
  longestKill: number;
  weaponsUsed: Set<string>;
  inventory: InventoryItem[];
  equippedWeapon: string | null;
  equippedWeaponSlot: number;
  animation: string;
  isCrouching: boolean;
  isAiming: boolean;
  joinedAt: number;
  lastUpdate: number;
}

export interface InventoryItem {
  id: string;
  type: "weapon" | "ammo" | "heal" | "armor" | "throwable";
  name: string;
  quantity: number;
  slot?: number;
}

export interface LootItem {
  id: string;
  type: string;
  name: string;
  position: Vec3;
  quantity: number;
}

export interface BulletState {
  id: string;
  shooterId: string;
  position: Vec3;
  direction: Vec3;
  speed: number;
  damage: number;
  weapon: string;
  timestamp: number;
  isHeadshot?: boolean;
}

export interface GameRoom {
  id: string;
  matchId: string;
  mode: "solo" | "duo" | "squad" | "bot_training";
  status: "waiting" | "starting" | "active" | "ended";
  players: Map<string, PlayerState>;
  loot: Map<string, LootItem>;
  bullets: BulletState[];
  safeZone: {
    centerX: number;
    centerZ: number;
    radius: number;
    targetCenterX: number;
    targetCenterZ: number;
    targetRadius: number;
    phase: number;
    shrinkStartTime: number;
    shrinkDuration: number;
    damagePerSecond: number;
  };
  mapSeed: number;
  startTime: number;
  endTime?: number;
  maxPlayers: number;
  botCount: number;
  aliveCount: number;
  phase: number;
}

// ─── Constants ────────────────────────────────────────────────────────────────

const MAP_SIZE = 1000;
const ZONE_PHASES = [
  { radius: 500, duration: 60000, shrinkDuration: 30000, damage: 1 },
  { radius: 350, duration: 45000, shrinkDuration: 25000, damage: 2 },
  { radius: 220, duration: 35000, shrinkDuration: 20000, damage: 3 },
  { radius: 130, duration: 25000, shrinkDuration: 15000, damage: 5 },
  { radius: 70, duration: 20000, shrinkDuration: 12000, damage: 8 },
  { radius: 30, duration: 15000, shrinkDuration: 10000, damage: 12 },
  { radius: 10, duration: 10000, shrinkDuration: 8000, damage: 20 },
];

const BOT_NAMES = [
  "ShadowWolf", "NightHawk", "IronGhost", "StormBlade", "CyberFox",
  "DarkPulse", "VoidRunner", "NeonReaper", "GlitchKing", "ByteHunter",
  "PixelSniper", "DataPhantom", "CodeBreaker", "NetRunner", "GridWalker",
  "SynthKiller", "BinaryGhost", "HexBlade", "NullPointer", "StackOverflow",
];

const WEAPONS: Record<string, { damage: number; fireRate: number; range: number; ammoType: string; headshotMultiplier: number }> = {
  AR_M416: { damage: 41, fireRate: 750, range: 400, ammoType: "5.56mm", headshotMultiplier: 2.0 },
  AR_AKM: { damage: 47, fireRate: 600, range: 350, ammoType: "7.62mm", headshotMultiplier: 2.0 },
  SR_AWM: { damage: 120, fireRate: 40, range: 1000, ammoType: ".300Mag", headshotMultiplier: 2.5 },
  SR_KAR98: { damage: 79, fireRate: 60, range: 800, ammoType: "7.62mm", headshotMultiplier: 2.5 },
  SG_S686: { damage: 26, fireRate: 120, range: 100, ammoType: "12gauge", headshotMultiplier: 1.5 },
  SMG_UMP: { damage: 39, fireRate: 650, range: 200, ammoType: "9mm", headshotMultiplier: 1.8 },
  PISTOL_P18C: { damage: 23, fireRate: 900, range: 150, ammoType: "9mm", headshotMultiplier: 1.8 },
  LMG_M249: { damage: 45, fireRate: 800, range: 500, ammoType: "5.56mm", headshotMultiplier: 1.8 },
};

// ─── Game Server ──────────────────────────────────────────────────────────────

export class GameServer {
  private io: SocketIOServer;
  private rooms: Map<string, GameRoom> = new Map();
  private playerRooms: Map<string, string> = new Map();
  private tickInterval: NodeJS.Timeout | null = null;

  constructor(httpServer: HttpServer) {
    this.io = new SocketIOServer(httpServer, {
      cors: { origin: "*", methods: ["GET", "POST"] },
      transports: ["websocket", "polling"],
    });
    this.setupEventHandlers();
    this.startGameLoop();
  }

  private setupEventHandlers() {
    this.io.on("connection", (socket: Socket) => {
      console.log(`[GameServer] Player connected: ${socket.id}`);

      socket.on("join_lobby", (data: { mode: string; userId?: number; playerName: string }) => {
        this.handleJoinLobby(socket, data);
      });

      socket.on("player_update", (data: Partial<PlayerState>) => {
        this.handlePlayerUpdate(socket, data);
      });

      socket.on("shoot", (data: { position: Vec3; direction: Vec3; weapon: string; isHeadshot?: boolean }) => {
        this.handleShoot(socket, data);
      });

      socket.on("hit", (data: { targetId: string; damage: number; weapon: string; isHeadshot: boolean; distance: number }) => {
        this.handleHit(socket, data);
      });

      socket.on("pickup_loot", (data: { lootId: string }) => {
        this.handlePickupLoot(socket, data);
      });

      socket.on("drop_item", (data: { itemId: string; position: Vec3 }) => {
        this.handleDropItem(socket, data);
      });

      socket.on("voice_command", (data: { text: string }) => {
        this.handleVoiceCommand(socket, data);
      });

      socket.on("request_bot_match", (data: { userId?: number; playerName: string }) => {
        this.handleBotMatch(socket, data);
      });

      socket.on("disconnect", () => {
        this.handleDisconnect(socket);
      });
    });
  }

  private handleJoinLobby(socket: Socket, data: { mode: string; userId?: number; playerName: string }) {
    const mode = (data.mode as GameRoom["mode"]) || "solo";
    let room = this.findAvailableRoom(mode);

    if (!room) {
      room = this.createRoom(mode);
    }

    const player: PlayerState = {
      id: socket.id,
      userId: data.userId,
      name: data.playerName || `Player_${socket.id.slice(0, 6)}`,
      position: this.getRandomSpawnPosition(),
      rotation: { x: 0, y: Math.random() * Math.PI * 2, z: 0 },
      velocity: { x: 0, y: 0, z: 0 },
      health: 100,
      armor: 0,
      isAlive: true,
      isBot: false,
      kills: 0,
      damageDealt: 0,
      damageTaken: 0,
      headshotKills: 0,
      distanceTraveled: 0,
      longestKill: 0,
      weaponsUsed: new Set(),
      inventory: [
        { id: nanoid(), type: "weapon", name: "PISTOL_P18C", quantity: 1, slot: 2 },
        { id: nanoid(), type: "ammo", name: "9mm", quantity: 60, slot: -1 },
      ],
      equippedWeapon: "PISTOL_P18C",
      equippedWeaponSlot: 2,
      animation: "idle",
      isCrouching: false,
      isAiming: false,
      joinedAt: Date.now(),
      lastUpdate: Date.now(),
    };

    room.players.set(socket.id, player);
    this.playerRooms.set(socket.id, room.id);
    socket.join(room.id);

    // Send initial state
    socket.emit("joined_room", {
      roomId: room.id,
      matchId: room.matchId,
      playerId: socket.id,
      mapSeed: room.mapSeed,
      safeZone: room.safeZone,
      loot: Array.from(room.loot.values()),
      players: this.serializePlayers(room),
    });

    // Notify others
    socket.to(room.id).emit("player_joined", { player: this.serializePlayer(player) });

    // Add bots if bot_training mode
    if (mode === "bot_training" && room.players.size === 1) {
      this.fillWithBots(room, 15);
      setTimeout(() => this.startMatch(room!), 5000);
    }

    // Auto-start when enough players
    if (room.players.size >= 2 && room.status === "waiting") {
      setTimeout(() => {
        if (room && room.status === "waiting") {
          this.fillWithBots(room, Math.max(0, 20 - room.players.size));
          this.startMatch(room);
        }
      }, 10000);
    }

    this.io.to(room.id).emit("lobby_update", {
      playerCount: room.players.size,
      maxPlayers: room.maxPlayers,
      status: room.status,
    });

    // Save to DB
    addMatchPlayer({ matchId: room.matchId, userId: data.userId, playerName: player.name, isBot: false }).catch(console.error);
  }

  private handleBotMatch(socket: Socket, data: { userId?: number; playerName: string }) {
    const room = this.createRoom("bot_training");
    const player: PlayerState = {
      id: socket.id,
      userId: data.userId,
      name: data.playerName || `Player_${socket.id.slice(0, 6)}`,
      position: this.getRandomSpawnPosition(),
      rotation: { x: 0, y: 0, z: 0 },
      velocity: { x: 0, y: 0, z: 0 },
      health: 100,
      armor: 0,
      isAlive: true,
      isBot: false,
      kills: 0,
      damageDealt: 0,
      damageTaken: 0,
      headshotKills: 0,
      distanceTraveled: 0,
      longestKill: 0,
      weaponsUsed: new Set(),
      inventory: [
        { id: nanoid(), type: "weapon", name: "AR_M416", quantity: 1, slot: 1 },
        { id: nanoid(), type: "weapon", name: "PISTOL_P18C", quantity: 1, slot: 2 },
        { id: nanoid(), type: "ammo", name: "5.56mm", quantity: 120, slot: -1 },
        { id: nanoid(), type: "ammo", name: "9mm", quantity: 60, slot: -1 },
        { id: nanoid(), type: "heal", name: "Bandage", quantity: 3, slot: -1 },
      ],
      equippedWeapon: "AR_M416",
      equippedWeaponSlot: 1,
      animation: "idle",
      isCrouching: false,
      isAiming: false,
      joinedAt: Date.now(),
      lastUpdate: Date.now(),
    };

    room.players.set(socket.id, player);
    this.playerRooms.set(socket.id, room.id);
    socket.join(room.id);
    this.fillWithBots(room, 19);

    socket.emit("joined_room", {
      roomId: room.id,
      matchId: room.matchId,
      playerId: socket.id,
      mapSeed: room.mapSeed,
      safeZone: room.safeZone,
      loot: Array.from(room.loot.values()),
      players: this.serializePlayers(room),
    });

    addMatchPlayer({ matchId: room.matchId, userId: data.userId, playerName: player.name, isBot: false }).catch(console.error);
    setTimeout(() => this.startMatch(room), 5000);
  }

  private handlePlayerUpdate(socket: Socket, data: Partial<PlayerState>) {
    const roomId = this.playerRooms.get(socket.id);
    if (!roomId) return;
    const room = this.rooms.get(roomId);
    if (!room) return;
    const player = room.players.get(socket.id);
    if (!player || !player.isAlive) return;

    const prevPos = { ...player.position };
    Object.assign(player, {
      position: data.position ?? player.position,
      rotation: data.rotation ?? player.rotation,
      velocity: data.velocity ?? player.velocity,
      animation: data.animation ?? player.animation,
      isCrouching: data.isCrouching ?? player.isCrouching,
      isAiming: data.isAiming ?? player.isAiming,
      equippedWeapon: data.equippedWeapon ?? player.equippedWeapon,
      lastUpdate: Date.now(),
    });

    if (data.position) {
      const dx = data.position.x - prevPos.x;
      const dz = data.position.z - prevPos.z;
      player.distanceTraveled += Math.sqrt(dx * dx + dz * dz);
    }

    socket.to(roomId).emit("player_moved", {
      id: socket.id,
      position: player.position,
      rotation: player.rotation,
      animation: player.animation,
      isCrouching: player.isCrouching,
      isAiming: player.isAiming,
      equippedWeapon: player.equippedWeapon,
    });
  }

  private handleShoot(socket: Socket, data: { position: Vec3; direction: Vec3; weapon: string; isHeadshot?: boolean }) {
    const roomId = this.playerRooms.get(socket.id);
    if (!roomId) return;
    const room = this.rooms.get(roomId);
    if (!room || room.status !== "active") return;
    const player = room.players.get(socket.id);
    if (!player || !player.isAlive) return;

    const weaponData = WEAPONS[data.weapon];
    if (!weaponData) return;

    player.weaponsUsed.add(data.weapon);

    const bullet: BulletState = {
      id: nanoid(),
      shooterId: socket.id,
      position: data.position,
      direction: data.direction,
      speed: 800,
      damage: weaponData.damage,
      weapon: data.weapon,
      timestamp: Date.now(),
    };

    room.bullets.push(bullet);
    socket.to(roomId).emit("bullet_fired", { bullet, shooterId: socket.id });
  }

  private handleHit(socket: Socket, data: { targetId: string; damage: number; weapon: string; isHeadshot: boolean; distance: number }) {
    const roomId = this.playerRooms.get(socket.id);
    if (!roomId) return;
    const room = this.rooms.get(roomId);
    if (!room || room.status !== "active") return;

    const shooter = room.players.get(socket.id);
    const target = room.players.get(data.targetId);
    if (!shooter || !target || !target.isAlive || !shooter.isAlive) return;

    const weaponData = WEAPONS[data.weapon];
    if (!weaponData) return;

    let damage = weaponData.damage;
    if (data.isHeadshot) damage *= weaponData.headshotMultiplier;

    // Apply armor
    let armorAbsorb = 0;
    if (target.armor > 0) {
      armorAbsorb = Math.min(damage * 0.5, target.armor);
      target.armor = Math.max(0, target.armor - armorAbsorb);
      damage -= armorAbsorb;
    }

    target.health = Math.max(0, target.health - damage);
    target.damageTaken += damage;
    shooter.damageDealt += damage;

    if (data.isHeadshot) shooter.headshotKills += 0; // count only on kill
    if (data.distance > shooter.longestKill && target.health <= 0) {
      shooter.longestKill = data.distance;
    }

    this.io.to(roomId).emit("player_hit", {
      targetId: data.targetId,
      shooterId: socket.id,
      damage,
      isHeadshot: data.isHeadshot,
      health: target.health,
      armor: target.armor,
    });

    if (target.health <= 0) {
      this.handlePlayerDeath(room, target, shooter, data.isHeadshot);
    }
  }

  private handlePlayerDeath(room: GameRoom, victim: PlayerState, killer: PlayerState, isHeadshot: boolean) {
    victim.isAlive = false;
    victim.health = 0;
    killer.kills++;
    if (isHeadshot) killer.headshotKills++;

    room.aliveCount = Array.from(room.players.values()).filter(p => p.isAlive).length;

    this.io.to(room.id).emit("player_died", {
      victimId: victim.id,
      victimName: victim.name,
      killerId: killer.id,
      killerName: killer.name,
      isHeadshot,
      aliveCount: room.aliveCount,
    });

    // Drop loot
    const lootItems = victim.inventory.filter(i => i.type === "weapon");
    for (const item of lootItems) {
      const loot: LootItem = {
        id: nanoid(),
        type: item.type,
        name: item.name,
        position: { ...victim.position, y: 0 },
        quantity: 1,
      };
      room.loot.set(loot.id, loot);
      this.io.to(room.id).emit("loot_spawned", { loot });
    }

    if (room.aliveCount <= 1) {
      this.endMatch(room);
    }
  }

  private handlePickupLoot(socket: Socket, data: { lootId: string }) {
    const roomId = this.playerRooms.get(socket.id);
    if (!roomId) return;
    const room = this.rooms.get(roomId);
    if (!room) return;
    const player = room.players.get(socket.id);
    if (!player || !player.isAlive) return;

    const loot = room.loot.get(data.lootId);
    if (!loot) return;

    room.loot.delete(data.lootId);
    player.inventory.push({ id: nanoid(), type: loot.type as any, name: loot.name, quantity: loot.quantity });

    socket.emit("item_picked_up", { lootId: data.lootId, item: loot });
    socket.to(roomId).emit("loot_removed", { lootId: data.lootId });
  }

  private handleDropItem(socket: Socket, data: { itemId: string; position: Vec3 }) {
    const roomId = this.playerRooms.get(socket.id);
    if (!roomId) return;
    const room = this.rooms.get(roomId);
    if (!room) return;
    const player = room.players.get(socket.id);
    if (!player) return;

    const itemIdx = player.inventory.findIndex(i => i.id === data.itemId);
    if (itemIdx === -1) return;

    const [item] = player.inventory.splice(itemIdx, 1);
    const loot: LootItem = { id: nanoid(), type: item.type, name: item.name, position: data.position, quantity: item.quantity };
    room.loot.set(loot.id, loot);

    socket.emit("item_dropped", { itemId: data.itemId });
    this.io.to(roomId).emit("loot_spawned", { loot });
  }

  private handleVoiceCommand(socket: Socket, data: { text: string }) {
    const roomId = this.playerRooms.get(socket.id);
    if (!roomId) return;
    const room = this.rooms.get(roomId);
    if (!room) return;
    const player = room.players.get(socket.id);
    if (!player) return;

    this.io.to(roomId).emit("voice_text", {
      playerId: socket.id,
      playerName: player.name,
      text: data.text,
      timestamp: Date.now(),
    });
  }

  private handleDisconnect(socket: Socket) {
    const roomId = this.playerRooms.get(socket.id);
    if (!roomId) return;
    const room = this.rooms.get(roomId);
    if (!room) return;

    const player = room.players.get(socket.id);
    if (player) {
      player.isAlive = false;
      room.aliveCount = Array.from(room.players.values()).filter(p => p.isAlive).length;
      this.io.to(roomId).emit("player_left", { playerId: socket.id, playerName: player.name });
      room.players.delete(socket.id);
    }

    this.playerRooms.delete(socket.id);

    if (room.players.size === 0) {
      this.rooms.delete(roomId);
    }
  }

  private createRoom(mode: GameRoom["mode"]): GameRoom {
    const matchId = nanoid();
    const mapSeed = Math.floor(Math.random() * 999999);
    const room: GameRoom = {
      id: nanoid(),
      matchId,
      mode,
      status: "waiting",
      players: new Map(),
      loot: new Map(),
      bullets: [],
      safeZone: {
        centerX: 0,
        centerZ: 0,
        radius: ZONE_PHASES[0].radius,
        targetCenterX: 0,
        targetCenterZ: 0,
        targetRadius: ZONE_PHASES[0].radius,
        phase: 0,
        shrinkStartTime: 0,
        shrinkDuration: ZONE_PHASES[0].shrinkDuration,
        damagePerSecond: ZONE_PHASES[0].damage,
      },
      mapSeed,
      startTime: 0,
      maxPlayers: mode === "bot_training" ? 20 : 100,
      botCount: 0,
      aliveCount: 0,
      phase: 0,
    };

    this.rooms.set(room.id, room);
    this.spawnLoot(room);
    createMatch({ matchId, mode, maxPlayers: room.maxPlayers, mapSeed }).catch(console.error);
    return room;
  }

  private findAvailableRoom(mode: GameRoom["mode"]): GameRoom | null {
    for (const room of Array.from(this.rooms.values())) {
      if (room.mode === mode && room.status === "waiting" && room.players.size < room.maxPlayers) {
        return room;
      }
    }
    return null;
  }

  private spawnLoot(room: GameRoom) {
    const weaponPool = Object.keys(WEAPONS);
    const lootCount = 200;
    for (let i = 0; i < lootCount; i++) {
      const x = (Math.random() - 0.5) * MAP_SIZE;
      const z = (Math.random() - 0.5) * MAP_SIZE;
      const isWeapon = Math.random() < 0.4;
      const loot: LootItem = isWeapon
        ? { id: nanoid(), type: "weapon", name: weaponPool[Math.floor(Math.random() * weaponPool.length)], position: { x, y: 0, z }, quantity: 1 }
        : { id: nanoid(), type: Math.random() < 0.5 ? "heal" : "ammo", name: Math.random() < 0.5 ? "Bandage" : "5.56mm", position: { x, y: 0, z }, quantity: Math.floor(Math.random() * 30) + 10 };
      room.loot.set(loot.id, loot);
    }
  }

  private fillWithBots(room: GameRoom, count: number) {
    const usedNames = new Set(Array.from(room.players.values()).map(p => p.name));
    let added = 0;
    for (const name of BOT_NAMES) {
      if (added >= count) break;
      if (usedNames.has(name)) continue;
      const botId = `bot_${nanoid(6)}`;
      const weaponKeys = Object.keys(WEAPONS);
      const primaryWeapon = weaponKeys[Math.floor(Math.random() * 4)];
      const bot: PlayerState = {
        id: botId,
        name,
        position: this.getRandomSpawnPosition(),
        rotation: { x: 0, y: Math.random() * Math.PI * 2, z: 0 },
        velocity: { x: 0, y: 0, z: 0 },
        health: 100,
        armor: Math.random() < 0.5 ? 50 : 0,
        isAlive: true,
        isBot: true,
        kills: 0,
        damageDealt: 0,
        damageTaken: 0,
        headshotKills: 0,
        distanceTraveled: 0,
        longestKill: 0,
        weaponsUsed: new Set([primaryWeapon]),
        inventory: [
          { id: nanoid(), type: "weapon", name: primaryWeapon, quantity: 1, slot: 1 },
          { id: nanoid(), type: "ammo", name: "5.56mm", quantity: 120, slot: -1 },
        ],
        equippedWeapon: primaryWeapon,
        equippedWeaponSlot: 1,
        animation: "idle",
        isCrouching: false,
        isAiming: false,
        joinedAt: Date.now(),
        lastUpdate: Date.now(),
      };
      room.players.set(botId, bot);
      room.botCount++;
      usedNames.add(name);
      added++;
      addMatchPlayer({ matchId: room.matchId, playerName: name, isBot: true }).catch(console.error);
    }
  }

  private startMatch(room: GameRoom) {
    if (room.status !== "waiting") return;
    room.status = "starting";
    room.aliveCount = Array.from(room.players.values()).filter(p => p.isAlive).length;

    this.io.to(room.id).emit("match_starting", {
      countdown: 5,
      players: this.serializePlayers(room),
      aliveCount: room.aliveCount,
    });

    setTimeout(() => {
      room.status = "active";
      room.startTime = Date.now();
      room.safeZone.shrinkStartTime = Date.now() + ZONE_PHASES[0].duration;

      this.io.to(room.id).emit("match_started", {
        startTime: room.startTime,
        safeZone: room.safeZone,
      });

      updateMatch(room.matchId, { status: "active", startedAt: new Date() }).catch(console.error);
    }, 5000);
  }

  private endMatch(room: GameRoom) {
    if (room.status === "ended") return;
    room.status = "ended";
    room.endTime = Date.now();

    const winner = Array.from(room.players.values()).find(p => p.isAlive);
    const allPlayers = Array.from(room.players.values());
    allPlayers.sort((a, b) => {
      if (a.isAlive && !b.isAlive) return -1;
      if (!a.isAlive && b.isAlive) return 1;
      return b.kills - a.kills;
    });

    const results = allPlayers.map((p, i) => ({
      playerName: p.name,
      userId: p.userId,
      placement: i + 1,
      kills: p.kills,
      damageDealt: p.damageDealt,
      damageTaken: p.damageTaken,
      headshotKills: p.headshotKills,
      survivalTimeSeconds: Math.floor((Date.now() - p.joinedAt) / 1000),
      distanceTraveled: p.distanceTraveled,
      longestKill: p.longestKill,
      weaponsUsed: Array.from(p.weaponsUsed),
    }));

    this.io.to(room.id).emit("match_ended", {
      winner: winner ? { id: winner.id, name: winner.name } : null,
      results,
      duration: Math.floor((room.endTime - room.startTime) / 1000),
    });

    updateMatch(room.matchId, {
      status: "ended",
      endedAt: new Date(),
      winnerId: winner?.userId,
      winnerName: winner?.name,
      duration: Math.floor((room.endTime - room.startTime) / 1000),
    }).catch(console.error);

    finalizeMatch(room.matchId, results).catch(console.error);

    setTimeout(() => this.rooms.delete(room.id), 60000);
  }

  private startGameLoop() {
    this.tickInterval = setInterval(() => this.tick(), 50); // 20 TPS
  }

  private tick() {
    const now = Date.now();
    for (const room of Array.from(this.rooms.values())) {
      if (room.status !== "active") continue;
      this.updateZone(room, now);
      this.updateBots(room, now);
      this.applyZoneDamage(room, now);
      this.cleanBullets(room, now);
    }
  }

  private updateZone(room: GameRoom, now: number) {
    const zone = room.safeZone;
    const phaseData = ZONE_PHASES[room.phase];
    if (!phaseData) return;

    if (now >= zone.shrinkStartTime && room.phase < ZONE_PHASES.length - 1) {
      const elapsed = now - zone.shrinkStartTime;
      const progress = Math.min(1, elapsed / phaseData.shrinkDuration);

      const nextPhase = ZONE_PHASES[room.phase + 1];
      if (!nextPhase) return;

      zone.radius = phaseData.radius + (nextPhase.radius - phaseData.radius) * progress;
      zone.centerX = zone.centerX + (zone.targetCenterX - zone.centerX) * progress;
      zone.centerZ = zone.centerZ + (zone.targetCenterZ - zone.centerZ) * progress;

      if (progress >= 1) {
        room.phase++;
        const newPhase = ZONE_PHASES[room.phase];
        if (newPhase) {
          zone.radius = newPhase.radius;
          zone.shrinkStartTime = now + newPhase.duration;
          zone.damagePerSecond = newPhase.damage;
          const angle = Math.random() * Math.PI * 2;
          const dist = Math.random() * zone.radius * 0.3;
          zone.targetCenterX = zone.centerX + Math.cos(angle) * dist;
          zone.targetCenterZ = zone.centerZ + Math.sin(angle) * dist;
          zone.targetRadius = ZONE_PHASES[Math.min(room.phase + 1, ZONE_PHASES.length - 1)].radius;

          this.io.to(room.id).emit("zone_updated", { safeZone: zone, phase: room.phase });
        }
      }
    }
  }

  private applyZoneDamage(room: GameRoom, now: number) {
    if (now % 1000 > 100) return; // ~every second
    const zone = room.safeZone;
    for (const player of Array.from(room.players.values())) {
      if (!player.isAlive || player.isBot) continue;
      const dx = player.position.x - zone.centerX;
      const dz = player.position.z - zone.centerZ;
      const dist = Math.sqrt(dx * dx + dz * dz);
      if (dist > zone.radius) {
        player.health = Math.max(0, player.health - zone.damagePerSecond);
        this.io.to(player.id).emit("zone_damage", { damage: zone.damagePerSecond, health: player.health });
        if (player.health <= 0) {
          player.isAlive = false;
          room.aliveCount = Array.from(room.players.values()).filter(p => p.isAlive).length;
          this.io.to(room.id).emit("player_died", {
            victimId: player.id,
            victimName: player.name,
            killerId: "zone",
            killerName: "Blue Zone",
            isHeadshot: false,
            aliveCount: room.aliveCount,
          });
          if (room.aliveCount <= 1) this.endMatch(room);
        }
      }
    }
  }

  private updateBots(room: GameRoom, now: number) {
    const zone = room.safeZone;
    for (const bot of Array.from(room.players.values())) {
      if (!bot.isBot || !bot.isAlive) continue;
      if (now - bot.lastUpdate < 500) continue; // update bots at 2Hz

      // Move towards zone center if outside
      const dx = bot.position.x - zone.centerX;
      const dz = bot.position.z - zone.centerZ;
      const dist = Math.sqrt(dx * dx + dz * dz);

      let targetX = bot.position.x;
      let targetZ = bot.position.z;

      if (dist > zone.radius * 0.8) {
        const angle = Math.atan2(dz, dx) + Math.PI;
        targetX = bot.position.x + Math.cos(angle) * 3;
        targetZ = bot.position.z + Math.sin(angle) * 3;
      } else {
        // Random wander
        const wanderAngle = Math.random() * Math.PI * 2;
        targetX = bot.position.x + Math.cos(wanderAngle) * (Math.random() * 5);
        targetZ = bot.position.z + Math.sin(wanderAngle) * (Math.random() * 5);
      }

      targetX = Math.max(-MAP_SIZE / 2, Math.min(MAP_SIZE / 2, targetX));
      targetZ = Math.max(-MAP_SIZE / 2, Math.min(MAP_SIZE / 2, targetZ));

      bot.position.x = targetX;
      bot.position.z = targetZ;
      bot.rotation.y = Math.atan2(targetX - bot.position.x, targetZ - bot.position.z);
      bot.animation = "run";
      bot.lastUpdate = now;

      // Bot shooting at nearby players
      if (Math.random() < 0.1) {
        for (const target of Array.from(room.players.values())) {
          if (target.id === bot.id || !target.isAlive || target.isBot) continue;
          const tdx = target.position.x - bot.position.x;
          const tdz = target.position.z - bot.position.z;
          const tdist = Math.sqrt(tdx * tdx + tdz * tdz);
          if (tdist < 80) {
            const weapon = bot.equippedWeapon || "AR_M416";
            const weaponData = WEAPONS[weapon];
            if (weaponData) {
              const damage = weaponData.damage * (0.7 + Math.random() * 0.3);
              target.health = Math.max(0, target.health - damage);
              target.damageTaken += damage;
              bot.damageDealt += damage;
              this.io.to(target.id).emit("player_hit", {
                targetId: target.id,
                shooterId: bot.id,
                damage,
                isHeadshot: false,
                health: target.health,
                armor: target.armor,
              });
              this.io.to(room.id).emit("bullet_fired", {
                bullet: { id: nanoid(), shooterId: bot.id, position: bot.position, direction: { x: tdx / tdist, y: 0, z: tdz / tdist }, speed: 800, damage, weapon, timestamp: now },
                shooterId: bot.id,
              });
              if (target.health <= 0) {
                this.handlePlayerDeath(room, target, bot, false);
              }
            }
            break;
          }
        }
      }

      this.io.to(room.id).emit("player_moved", {
        id: bot.id,
        position: bot.position,
        rotation: bot.rotation,
        animation: bot.animation,
        isCrouching: false,
        isAiming: false,
        equippedWeapon: bot.equippedWeapon,
      });
    }
  }

  private cleanBullets(room: GameRoom, now: number) {
    room.bullets = room.bullets.filter(b => now - b.timestamp < 3000);
  }

  private getRandomSpawnPosition(): Vec3 {
    return {
      x: (Math.random() - 0.5) * MAP_SIZE * 0.8,
      y: 5,
      z: (Math.random() - 0.5) * MAP_SIZE * 0.8,
    };
  }

  private serializePlayer(player: PlayerState) {
    return {
      ...player,
      weaponsUsed: Array.from(player.weaponsUsed),
    };
  }

  private serializePlayers(room: GameRoom) {
    return Array.from(room.players.values()).map(p => this.serializePlayer(p));
  }

  public getRoomStats() {
    return Array.from(this.rooms.values()).map(r => ({
      id: r.id,
      mode: r.mode,
      status: r.status,
      playerCount: r.players.size,
      aliveCount: r.aliveCount,
    }));
  }
}
