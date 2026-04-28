import { io, Socket } from "socket.io-client";
import * as THREE from "three";

export interface NetworkPlayer {
  id: string;
  name: string;
  position: { x: number; y: number; z: number };
  rotation: { x: number; y: number; z: number };
  animation: string;
  isCrouching: boolean;
  isAiming: boolean;
  equippedWeapon: string | null;
  health: number;
  armor: number;
  isAlive: boolean;
  kills: number;
  isBot: boolean;
}

export interface GameRoomState {
  roomId: string;
  matchId: string;
  playerId: string;
  mapSeed: number;
  safeZone: SafeZoneState;
  loot: LootData[];
  players: NetworkPlayer[];
}

export interface SafeZoneState {
  centerX: number;
  centerZ: number;
  radius: number;
  targetCenterX: number;
  targetCenterZ: number;
  targetRadius: number;
  phase: number;
  damagePerSecond: number;
}

export interface LootData {
  id: string;
  type: string;
  name: string;
  position: { x: number; y: number; z: number };
  quantity: number;
}

export interface KillFeedEntry {
  victimName: string;
  killerName: string;
  isHeadshot: boolean;
  timestamp: number;
}

export class NetworkManager {
  private socket: Socket | null = null;
  private connected = false;
  private playerId = "";
  private roomId = "";
  private matchId = "";

  // Event callbacks
  public onJoinedRoom: ((state: GameRoomState) => void) | null = null;
  public onPlayerJoined: ((player: NetworkPlayer) => void) | null = null;
  public onPlayerLeft: ((playerId: string, name: string) => void) | null = null;
  public onPlayerMoved: ((data: { id: string; position: any; rotation: any; animation: string; isCrouching: boolean; isAiming: boolean; equippedWeapon: string | null }) => void) | null = null;
  public onPlayerHit: ((data: { targetId: string; shooterId: string; damage: number; isHeadshot: boolean; health: number; armor: number }) => void) | null = null;
  public onPlayerDied: ((data: { victimId: string; victimName: string; killerId: string; killerName: string; isHeadshot: boolean; aliveCount: number }) => void) | null = null;
  public onBulletFired: ((data: { bullet: any; shooterId: string }) => void) | null = null;
  public onLootSpawned: ((loot: LootData) => void) | null = null;
  public onLootRemoved: ((lootId: string) => void) | null = null;
  public onItemPickedUp: ((data: { lootId: string; item: any }) => void) | null = null;
  public onMatchStarting: ((data: { countdown: number; players: NetworkPlayer[]; aliveCount: number }) => void) | null = null;
  public onMatchStarted: ((data: { startTime: number; safeZone: SafeZoneState }) => void) | null = null;
  public onMatchEnded: ((data: { winner: { id: string; name: string } | null; results: any[]; duration: number }) => void) | null = null;
  public onZoneUpdated: ((data: { safeZone: SafeZoneState; phase: number }) => void) | null = null;
  public onZoneDamage: ((data: { damage: number; health: number }) => void) | null = null;
  public onLobbyUpdate: ((data: { playerCount: number; maxPlayers: number; status: string }) => void) | null = null;
  public onVoiceText: ((data: { playerId: string; playerName: string; text: string; timestamp: number }) => void) | null = null;
  public onDisconnected: (() => void) | null = null;

  // Lag compensation
  private positionBuffer: Map<string, Array<{ pos: THREE.Vector3; rot: THREE.Euler; time: number }>> = new Map();
  private readonly INTERPOLATION_DELAY = 100; // ms

  public connect(serverUrl?: string): Promise<void> {
    return new Promise((resolve, reject) => {
      const envWsUrl = import.meta.env.VITE_WS_URL?.trim();
      const envApiBaseUrl = import.meta.env.VITE_API_BASE_URL?.trim();
      const targetUrl = serverUrl || envWsUrl || envApiBaseUrl || window.location.origin;

      this.socket = io(targetUrl, {
        transports: ["websocket", "polling"],
        reconnection: true,
        reconnectionAttempts: 5,
        reconnectionDelay: 1000,
      });

      this.socket.on("connect", () => {
        this.connected = true;
        this.playerId = this.socket!.id || "";
        console.log("[Network] Connected:", this.playerId);
        resolve();
      });

      this.socket.on("connect_error", (err) => {
        console.error("[Network] Connection error:", err);
        reject(err);
      });

      this.setupEventListeners();
    });
  }

  private setupEventListeners() {
    if (!this.socket) return;

    this.socket.on("joined_room", (data: GameRoomState) => {
      this.roomId = data.roomId;
      this.matchId = data.matchId;
      this.playerId = data.playerId;
      this.onJoinedRoom?.(data);
    });

    this.socket.on("player_joined", (data: { player: NetworkPlayer }) => {
      this.onPlayerJoined?.(data.player);
    });

    this.socket.on("player_left", (data: { playerId: string; playerName: string }) => {
      this.positionBuffer.delete(data.playerId);
      this.onPlayerLeft?.(data.playerId, data.playerName);
    });

    this.socket.on("player_moved", (data: any) => {
      // Buffer position for interpolation
      if (!this.positionBuffer.has(data.id)) {
        this.positionBuffer.set(data.id, []);
      }
      const buffer = this.positionBuffer.get(data.id)!;
      buffer.push({
        pos: new THREE.Vector3(data.position.x, data.position.y, data.position.z),
        rot: new THREE.Euler(data.rotation.x, data.rotation.y, data.rotation.z),
        time: Date.now(),
      });
      // Keep only last 20 entries
      if (buffer.length > 20) buffer.shift();
      this.onPlayerMoved?.(data);
    });

    this.socket.on("player_hit", (data: any) => {
      this.onPlayerHit?.(data);
    });

    this.socket.on("player_died", (data: any) => {
      this.onPlayerDied?.(data);
    });

    this.socket.on("bullet_fired", (data: any) => {
      this.onBulletFired?.(data);
    });

    this.socket.on("loot_spawned", (data: { loot: LootData }) => {
      this.onLootSpawned?.(data.loot);
    });

    this.socket.on("loot_removed", (data: { lootId: string }) => {
      this.onLootRemoved?.(data.lootId);
    });

    this.socket.on("item_picked_up", (data: any) => {
      this.onItemPickedUp?.(data);
    });

    this.socket.on("match_starting", (data: any) => {
      this.onMatchStarting?.(data);
    });

    this.socket.on("match_started", (data: any) => {
      this.onMatchStarted?.(data);
    });

    this.socket.on("match_ended", (data: any) => {
      this.onMatchEnded?.(data);
    });

    this.socket.on("zone_updated", (data: any) => {
      this.onZoneUpdated?.(data);
    });

    this.socket.on("zone_damage", (data: any) => {
      this.onZoneDamage?.(data);
    });

    this.socket.on("lobby_update", (data: any) => {
      this.onLobbyUpdate?.(data);
    });

    this.socket.on("voice_text", (data: any) => {
      this.onVoiceText?.(data);
    });

    this.socket.on("disconnect", () => {
      this.connected = false;
      this.onDisconnected?.();
    });
  }

  public joinLobby(mode: string, userId?: number, playerName?: string) {
    this.socket?.emit("join_lobby", { mode, userId, playerName });
  }

  public joinBotMatch(userId?: number, playerName?: string) {
    this.socket?.emit("request_bot_match", { userId, playerName });
  }

  public sendPlayerUpdate(data: {
    position: { x: number; y: number; z: number };
    rotation: { x: number; y: number; z: number };
    velocity: { x: number; y: number; z: number };
    animation: string;
    isCrouching: boolean;
    isAiming: boolean;
    equippedWeapon: string | null;
  }) {
    this.socket?.volatile.emit("player_update", data);
  }

  public sendShoot(position: THREE.Vector3, direction: THREE.Vector3, weapon: string) {
    this.socket?.emit("shoot", {
      position: { x: position.x, y: position.y, z: position.z },
      direction: { x: direction.x, y: direction.y, z: direction.z },
      weapon,
    });
  }

  public sendHit(targetId: string, damage: number, weapon: string, isHeadshot: boolean, distance: number) {
    this.socket?.emit("hit", { targetId, damage, weapon, isHeadshot, distance });
  }

  public sendPickupLoot(lootId: string) {
    this.socket?.emit("pickup_loot", { lootId });
  }

  public sendDropItem(itemId: string, position: THREE.Vector3) {
    this.socket?.emit("drop_item", {
      itemId,
      position: { x: position.x, y: position.y, z: position.z },
    });
  }

  public sendVoiceCommand(text: string) {
    this.socket?.emit("voice_command", { text });
  }

  public getInterpolatedPosition(playerId: string): { pos: THREE.Vector3; rot: THREE.Euler } | null {
    const buffer = this.positionBuffer.get(playerId);
    if (!buffer || buffer.length < 2) return null;

    const renderTime = Date.now() - this.INTERPOLATION_DELAY;
    let i = buffer.length - 1;
    while (i > 0 && buffer[i].time > renderTime) i--;

    if (i === buffer.length - 1) return { pos: buffer[i].pos, rot: buffer[i].rot };

    const t0 = buffer[i];
    const t1 = buffer[i + 1];
    const alpha = (renderTime - t0.time) / (t1.time - t0.time);

    const pos = t0.pos.clone().lerp(t1.pos, alpha);
    const rot = new THREE.Euler(
      THREE.MathUtils.lerp(t0.rot.x, t1.rot.x, alpha),
      THREE.MathUtils.lerp(t0.rot.y, t1.rot.y, alpha),
      THREE.MathUtils.lerp(t0.rot.z, t1.rot.z, alpha),
    );

    return { pos, rot };
  }

  public getPlayerId(): string { return this.playerId; }
  public getRoomId(): string { return this.roomId; }
  public getMatchId(): string { return this.matchId; }
  public isConnected(): boolean { return this.connected; }

  public disconnect() {
    this.socket?.disconnect();
    this.socket = null;
    this.connected = false;
  }
}
