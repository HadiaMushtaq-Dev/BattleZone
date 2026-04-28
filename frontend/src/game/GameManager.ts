import * as THREE from "three";
import { GameEngine } from "./GameEngine";
import { CharacterController, InputState } from "./CharacterController";
import { WeaponSystem, LootSystem, WEAPON_CONFIGS } from "./WeaponSystem";
import { NetworkManager, NetworkPlayer, SafeZoneState, KillFeedEntry } from "./NetworkManager";

export interface GameState {
  phase: "menu" | "lobby" | "loading" | "parachute" | "playing" | "dead" | "ended";
  health: number;
  armor: number;
  ammo: { current: number; reserve: number; isReloading: boolean };
  equippedWeapon: string | null;
  kills: number;
  aliveCount: number;
  totalPlayers: number;
  safeZone: SafeZoneState | null;
  zonePhase: number;
  matchId: string;
  placement: number;
  killFeed: KillFeedEntry[];
  nearbyLoot: Array<{ id: string; name: string; type: string }>;
  voiceTexts: Array<{ playerName: string; text: string; timestamp: number }>;
  matchResults: any[] | null;
  winner: { id: string; name: string } | null;
  lobbyPlayerCount: number;
  lobbyMaxPlayers: number;
  damageFlash: number;
  zoneWarning: boolean;
  isInZone: boolean;
}

export class GameManager {
  private engine: GameEngine;
  private localPlayer: CharacterController;
  private weaponSystem: WeaponSystem;
  private lootSystem: LootSystem;
  private network: NetworkManager;
  private remotePlayers: Map<string, { controller: CharacterController; mesh: THREE.Group }> = new Map();
  private input: InputState;
  private gameState: GameState;
  private updateCallbacks: Array<(state: GameState) => void> = [];
  private keys: Set<string> = new Set();
  private mouseButtons: Set<number> = new Set();
  private isPointerLocked = false;
  private lastNetworkUpdate = 0;
  private readonly NETWORK_UPDATE_RATE = 50; // ms (20Hz)
  private parachuteHeight = 500;
  private parachuteActive = false;
  private zoneVisual: THREE.Mesh | null = null;
  private matchStartTime = 0;
  private survivalTime = 0;
  private totalDamageDealt = 0;
  private totalDamageTaken = 0;
  private headshotKills = 0;
  private distanceTraveled = 0;
  private lastPosition = new THREE.Vector3();
  private longestKill = 0;
  private weaponsUsed: Set<string> = new Set();

  constructor(canvas: HTMLCanvasElement, mapSeed: number = 12345) {
    this.engine = new GameEngine({ canvas, mapSeed });
    this.localPlayer = new CharacterController(this.engine, true);
    this.weaponSystem = new WeaponSystem(this.engine, this.localPlayer);
    this.lootSystem = new LootSystem(this.engine);
    this.network = new NetworkManager();

    this.input = {
      forward: false, backward: false, left: false, right: false,
      jump: false, crouch: false, aim: false, sprint: false,
      shoot: false, reload: false, interact: false, inventory: false,
    };

    this.gameState = {
      phase: "menu",
      health: 100, armor: 0,
      ammo: { current: 0, reserve: 0, isReloading: false },
      equippedWeapon: null,
      kills: 0, aliveCount: 0, totalPlayers: 0,
      safeZone: null, zonePhase: 0,
      matchId: "",
      placement: 0,
      killFeed: [],
      nearbyLoot: [],
      voiceTexts: [],
      matchResults: null,
      winner: null,
      lobbyPlayerCount: 0,
      lobbyMaxPlayers: 100,
      damageFlash: 0,
      zoneWarning: false,
      isInZone: true,
    };

    this.setupInput();
    this.setupNetworkHandlers();
    this.weaponSystem.equipWeapon(1, "AR_M416");
    this.weaponSystem.equipWeapon(2, "PISTOL_P18C");

    this.engine.onRender((delta) => this.update(delta));
    this.engine.start();
  }

  private setupInput() {
    document.addEventListener("keydown", (e) => {
      this.keys.add(e.code);
      if (e.code === "KeyR") this.weaponSystem.reload();
      if (e.code === "Digit1") this.weaponSystem.switchSlot(1);
      if (e.code === "Digit2") this.weaponSystem.switchSlot(2);
      if (e.code === "KeyF") this.pickupNearbyLoot();
      if (e.code === "KeyV") this.togglePerspective();
      if (e.code === "Escape") this.unlockPointer();
    });

    document.addEventListener("keyup", (e) => {
      this.keys.delete(e.code);
    });

    document.addEventListener("mousedown", (e) => {
      this.mouseButtons.add(e.button);
      if (e.button === 0 && this.isPointerLocked) {
        this.input.shoot = true;
      }
    });

    document.addEventListener("mouseup", (e) => {
      this.mouseButtons.delete(e.button);
      if (e.button === 0) this.input.shoot = false;
    });

    document.addEventListener("mousemove", (e) => {
      if (this.isPointerLocked && this.gameState.phase === "playing") {
        this.localPlayer.lookAt(e.movementX, e.movementY, 0.002);
      }
    });

    document.addEventListener("pointerlockchange", () => {
      this.isPointerLocked = document.pointerLockElement !== null;
    });

    // Wheel for weapon switch
    document.addEventListener("wheel", (e) => {
      if (this.gameState.phase !== "playing") return;
      const currentSlot = this.weaponSystem["equippedSlot"];
      const newSlot = e.deltaY > 0 ? (currentSlot % 2) + 1 : ((currentSlot - 2 + 2) % 2) + 1;
      this.weaponSystem.switchSlot(newSlot);
    });
  }

  private setupNetworkHandlers() {
    this.network.onJoinedRoom = (state) => {
      this.gameState.matchId = state.matchId;
      this.gameState.phase = "lobby";

      // Spawn initial loot
      state.loot.forEach(l => {
        this.lootSystem.spawnLoot(l.id, l.type, l.name, l.position, l.quantity);
      });

      // Spawn remote players
      state.players.forEach(p => {
        if (p.id !== this.network.getPlayerId()) {
          this.spawnRemotePlayer(p);
        }
      });

      this.gameState.aliveCount = state.players.filter(p => p.isAlive).length;
      this.gameState.totalPlayers = state.players.length;
      this.notifyUpdate();
    };

    this.network.onPlayerJoined = (player) => {
      if (player.id !== this.network.getPlayerId()) {
        this.spawnRemotePlayer(player);
        this.gameState.totalPlayers++;
        this.notifyUpdate();
      }
    };

    this.network.onPlayerLeft = (playerId) => {
      this.removeRemotePlayer(playerId);
      this.gameState.totalPlayers = Math.max(0, this.gameState.totalPlayers - 1);
      this.notifyUpdate();
    };

    this.network.onPlayerMoved = (data) => {
      const remote = this.remotePlayers.get(data.id);
      if (!remote) return;
      const interp = this.network.getInterpolatedPosition(data.id);
      if (interp) {
        remote.mesh.position.copy(interp.pos);
        remote.mesh.rotation.y = interp.rot.y;
      } else {
        remote.mesh.position.set(data.position.x, data.position.y - 1.8, data.position.z);
        remote.mesh.rotation.y = data.rotation.y;
      }
    };

    this.network.onPlayerHit = (data) => {
      if (data.targetId === this.network.getPlayerId()) {
        this.localPlayer.state.health = data.health;
        this.localPlayer.state.armor = data.armor;
        this.gameState.health = data.health;
        this.gameState.armor = data.armor;
        this.gameState.damageFlash = 1.0;
        this.totalDamageTaken += data.damage;
        if (data.health <= 0) {
          this.handleLocalDeath();
        }
        this.notifyUpdate();
      }
    };

    this.network.onPlayerDied = (data) => {
      const entry: KillFeedEntry = {
        victimName: data.victimName,
        killerName: data.killerName,
        isHeadshot: data.isHeadshot,
        timestamp: Date.now(),
      };
      this.gameState.killFeed.unshift(entry);
      if (this.gameState.killFeed.length > 5) this.gameState.killFeed.pop();
      this.gameState.aliveCount = data.aliveCount;

      if (data.victimId !== this.network.getPlayerId()) {
        const remote = this.remotePlayers.get(data.victimId);
        if (remote) {
          remote.controller.die();
        }
      }
      this.notifyUpdate();
    };

    this.network.onBulletFired = (data) => {
      if (data.shooterId !== this.network.getPlayerId()) {
        const pos = new THREE.Vector3(data.bullet.position.x, data.bullet.position.y, data.bullet.position.z);
        const dir = new THREE.Vector3(data.bullet.direction.x, data.bullet.direction.y, data.bullet.direction.z);
        this.engine.createMuzzleFlash(pos, dir.clone());
        const end = pos.clone().add(dir.multiplyScalar(50));
        this.engine.createBulletTracer(pos, end);
      }
    };

    this.network.onLootSpawned = (loot) => {
      this.lootSystem.spawnLoot(loot.id, loot.type, loot.name, loot.position, loot.quantity);
    };

    this.network.onLootRemoved = (lootId) => {
      this.lootSystem.removeLoot(lootId);
    };

    this.network.onMatchStarting = (data) => {
      this.gameState.phase = "loading";
      this.gameState.aliveCount = data.aliveCount;
      this.gameState.totalPlayers = data.players.length;
      this.notifyUpdate();
    };

    this.network.onMatchStarted = (data) => {
      this.matchStartTime = data.startTime;
      this.gameState.safeZone = data.safeZone;
      this.gameState.phase = "parachute";
      this.startParachute();
      this.notifyUpdate();
    };

    this.network.onMatchEnded = (data) => {
      this.gameState.phase = "ended";
      this.gameState.matchResults = data.results;
      this.gameState.winner = data.winner;
      this.unlockPointer();
      this.notifyUpdate();
    };

    this.network.onZoneUpdated = (data) => {
      this.gameState.safeZone = data.safeZone;
      this.gameState.zonePhase = data.phase;
      if (this.zoneVisual) {
        this.engine.scene.remove(this.zoneVisual);
      }
      this.zoneVisual = this.engine.createSafeZoneVisual(
        data.safeZone.centerX,
        data.safeZone.centerZ,
        data.safeZone.radius
      );
      this.notifyUpdate();
    };

    this.network.onZoneDamage = (data) => {
      this.gameState.health = data.health;
      this.gameState.damageFlash = 0.5;
      this.gameState.zoneWarning = true;
      this.localPlayer.state.health = data.health;
      this.totalDamageTaken += data.damage;
      if (data.health <= 0) this.handleLocalDeath();
      this.notifyUpdate();
    };

    this.network.onLobbyUpdate = (data) => {
      this.gameState.lobbyPlayerCount = data.playerCount;
      this.gameState.lobbyMaxPlayers = data.maxPlayers;
      this.notifyUpdate();
    };

    this.network.onVoiceText = (data) => {
      this.gameState.voiceTexts.unshift(data);
      if (this.gameState.voiceTexts.length > 5) this.gameState.voiceTexts.pop();
      this.notifyUpdate();
    };

    this.network.onDisconnected = () => {
      this.gameState.phase = "menu";
      this.notifyUpdate();
    };

    this.weaponSystem.onShoot((pos, dir, weapon) => {
      this.network.sendShoot(pos, dir, weapon);
      this.weaponsUsed.add(weapon);
    });

    this.weaponSystem.onHit((targetId, damage, isHeadshot, distance) => {
      const weapon = this.localPlayer.state.equippedWeapon || "PISTOL_P18C";
      this.network.sendHit(targetId, damage, weapon, isHeadshot, distance);
      this.totalDamageDealt += damage;
      if (distance > this.longestKill && isHeadshot) {
        this.longestKill = distance;
      }
    });
  }

  private startParachute() {
    this.parachuteActive = true;
    const spawnX = (Math.random() - 0.5) * 800;
    const spawnZ = (Math.random() - 0.5) * 800;
    this.localPlayer.setPosition(spawnX, this.parachuteHeight, spawnZ);
    this.localPlayer.state.velocity.y = -15;
    this.gameState.phase = "parachute";
  }

  private update(delta: number) {
    if (this.gameState.phase === "playing" || this.gameState.phase === "parachute") {
      this.updateInput();
      this.localPlayer.updateMovement(this.input, delta);

      if (this.gameState.phase === "parachute") {
        if (this.localPlayer.state.isOnGround) {
          this.parachuteActive = false;
          this.gameState.phase = "playing";
          this.lockPointer();
          this.notifyUpdate();
        }
      }

      if (this.gameState.phase === "playing") {
        // Shooting
        if (this.input.shoot) {
          const remotePlayerMeshes = new Map<string, THREE.Group>();
          this.remotePlayers.forEach((rp, id) => remotePlayerMeshes.set(id, rp.mesh));
          this.weaponSystem.tryShoot(remotePlayerMeshes);
        }

        this.weaponSystem.update(delta);

        // Update game state from player
        this.gameState.health = this.localPlayer.state.health;
        this.gameState.armor = this.localPlayer.state.armor;
        this.gameState.ammo = this.weaponSystem.getAmmoDisplay();
        this.gameState.equippedWeapon = this.localPlayer.state.equippedWeapon;

        // Zone check
        if (this.gameState.safeZone) {
          const pos = this.localPlayer.state.position;
          const dx = pos.x - this.gameState.safeZone.centerX;
          const dz = pos.z - this.gameState.safeZone.centerZ;
          const dist = Math.sqrt(dx * dx + dz * dz);
          this.gameState.isInZone = dist <= this.gameState.safeZone.radius;
          this.gameState.zoneWarning = !this.gameState.isInZone;
        }

        // Nearby loot
        const nearby = this.lootSystem.getNearbyLoot(this.localPlayer.state.position);
        this.gameState.nearbyLoot = nearby.map(l => ({ id: l.id, name: l.name, type: l.type }));

        // Damage flash decay
        if (this.gameState.damageFlash > 0) {
          this.gameState.damageFlash = Math.max(0, this.gameState.damageFlash - delta * 3);
        }

        // Distance tracking
        const dist = this.localPlayer.state.position.distanceTo(this.lastPosition);
        if (dist > 0.1) {
          this.distanceTraveled += dist;
          this.lastPosition.copy(this.localPlayer.state.position);
        }

        // Network update
        const now = Date.now();
        if (now - this.lastNetworkUpdate > this.NETWORK_UPDATE_RATE) {
          this.lastNetworkUpdate = now;
          const pos = this.localPlayer.state.position;
          const rot = this.localPlayer.state.rotation;
          this.network.sendPlayerUpdate({
            position: { x: pos.x, y: pos.y, z: pos.z },
            rotation: { x: rot.x, y: this.localPlayer.getYaw(), z: rot.z },
            velocity: { x: this.localPlayer.state.velocity.x, y: this.localPlayer.state.velocity.y, z: this.localPlayer.state.velocity.z },
            animation: this.localPlayer.state.animation,
            isCrouching: this.localPlayer.state.isCrouching,
            isAiming: this.localPlayer.state.isAiming,
            equippedWeapon: this.localPlayer.state.equippedWeapon,
          });
        }

        // Update remote players with interpolation
        this.remotePlayers.forEach((rp, id) => {
          const interp = this.network.getInterpolatedPosition(id);
          if (interp) {
            rp.mesh.position.copy(interp.pos);
            rp.mesh.rotation.y = interp.rot.y;
          }
          // Billboard name tags
          const tag = rp.mesh.getObjectByName("nameTag") as THREE.Mesh;
          if (tag) {
            tag.lookAt(this.engine.camera.position);
          }
        });

        this.notifyUpdate();
      }
    }
  }

  private updateInput() {
    this.input.forward = this.keys.has("KeyW") || this.keys.has("ArrowUp");
    this.input.backward = this.keys.has("KeyS") || this.keys.has("ArrowDown");
    this.input.left = this.keys.has("KeyA") || this.keys.has("ArrowLeft");
    this.input.right = this.keys.has("KeyD") || this.keys.has("ArrowRight");
    this.input.jump = this.keys.has("Space");
    this.input.crouch = this.keys.has("KeyC") || this.keys.has("ControlLeft");
    this.input.aim = this.mouseButtons.has(2);
    this.input.sprint = this.keys.has("ShiftLeft");
    this.input.shoot = this.mouseButtons.has(0);
    this.input.reload = this.keys.has("KeyR");
    this.input.interact = this.keys.has("KeyF");
    this.input.inventory = this.keys.has("Tab");
  }

  private spawnRemotePlayer(player: NetworkPlayer) {
    const controller = new CharacterController(this.engine, false);
    controller.setNameTag(player.name);
    controller.setPosition(player.position.x, player.position.y, player.position.z);
    this.remotePlayers.set(player.id, { controller, mesh: controller.mesh });
  }

  private removeRemotePlayer(playerId: string) {
    const remote = this.remotePlayers.get(playerId);
    if (remote) {
      remote.controller.dispose();
      this.remotePlayers.delete(playerId);
    }
  }

  private handleLocalDeath() {
    this.localPlayer.die();
    this.gameState.phase = "dead";
    this.unlockPointer();
    this.gameState.placement = this.gameState.aliveCount + 1;
    this.notifyUpdate();
  }

  private pickupNearbyLoot() {
    const nearby = this.lootSystem.getNearbyLoot(this.localPlayer.state.position);
    if (nearby.length === 0) return;
    const closest = nearby[0];
    this.network.sendPickupLoot(closest.id);
    this.lootSystem.removeLoot(closest.id);

    // Add to inventory
    if (closest.type === "weapon") {
      const slot = this.weaponSystem["weapons"].size < 2 ? 1 : 2;
      this.weaponSystem.equipWeapon(slot, closest.name);
    } else if (closest.type === "ammo") {
      this.weaponSystem.addAmmo(closest.name, closest.quantity);
    } else if (closest.type === "heal") {
      this.localPlayer.state.health = Math.min(100, this.localPlayer.state.health + 30);
      this.gameState.health = this.localPlayer.state.health;
    } else if (closest.type === "armor") {
      this.localPlayer.state.armor = Math.min(100, this.localPlayer.state.armor + 50);
      this.gameState.armor = this.localPlayer.state.armor;
    }
  }

  private togglePerspective() {
    this.localPlayer.togglePerspective();
  }

  public async connectAndJoin(mode: "solo" | "duo" | "squad" | "bot_training", userId?: number, playerName?: string) {
    try {
      await this.network.connect();
      if (mode === "bot_training") {
        this.network.joinBotMatch(userId, playerName);
      } else {
        this.network.joinLobby(mode, userId, playerName);
      }
      this.gameState.phase = "lobby";
      this.notifyUpdate();
    } catch (err) {
      console.error("[GameManager] Failed to connect:", err);
    }
  }

  public lockPointer() {
    const canvas = this.engine.renderer.domElement;
    canvas.requestPointerLock();
  }

  public unlockPointer() {
    if (document.pointerLockElement) {
      document.exitPointerLock();
    }
  }

  public sendVoiceText(text: string) {
    this.network.sendVoiceCommand(text);
  }

  public getMatchSummary() {
    return {
      kills: this.gameState.kills,
      damageDealt: this.totalDamageDealt,
      damageTaken: this.totalDamageTaken,
      headshotKills: this.headshotKills,
      survivalTimeSeconds: Math.floor((Date.now() - this.matchStartTime) / 1000),
      distanceTraveled: this.distanceTraveled,
      longestKill: this.longestKill,
      weaponsUsed: Array.from(this.weaponsUsed),
      placement: this.gameState.placement,
    };
  }

  public getMatchId(): string { return this.gameState.matchId; }
  public getNetworkManager(): NetworkManager { return this.network; }
  public getGameState(): GameState { return this.gameState; }

  public onStateUpdate(callback: (state: GameState) => void) {
    this.updateCallbacks.push(callback);
  }

  private notifyUpdate() {
    for (const cb of this.updateCallbacks) cb({ ...this.gameState });
  }

  public dispose() {
    this.engine.dispose();
    this.network.disconnect();
    this.remotePlayers.forEach(rp => rp.controller.dispose());
    this.lootSystem.clearAll();
  }
}
