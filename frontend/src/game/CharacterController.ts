import * as THREE from "three";
import TWEEN from "@tweenjs/tween.js";
import { GameEngine } from "./GameEngine";

export interface CharacterState {
  position: THREE.Vector3;
  rotation: THREE.Euler;
  velocity: THREE.Vector3;
  health: number;
  armor: number;
  isAlive: boolean;
  isCrouching: boolean;
  isAiming: boolean;
  isRunning: boolean;
  isSprinting: boolean;
  isJumping: boolean;
  isOnGround: boolean;
  animation: string;
  equippedWeapon: string | null;
}

export interface InputState {
  forward: boolean;
  backward: boolean;
  left: boolean;
  right: boolean;
  jump: boolean;
  crouch: boolean;
  aim: boolean;
  sprint: boolean;
  shoot: boolean;
  reload: boolean;
  interact: boolean;
  inventory: boolean;
}

export class CharacterController {
  public mesh: THREE.Group;
  public state: CharacterState;
  private engine: GameEngine;
  private mixer: THREE.AnimationMixer | null = null;
  private animations: Map<string, THREE.AnimationAction> = new Map();
  private currentAnimation = "idle";
  private camera: THREE.PerspectiveCamera;
  private cameraOffset = new THREE.Vector3(0, 1.7, 0);
  private thirdPersonOffset = new THREE.Vector3(0, 3, -6);
  private isThirdPerson = false;
  private cameraYaw = 0;
  private cameraPitch = 0;
  private readonly MOVE_SPEED = 8;
  private readonly SPRINT_SPEED = 14;
  private readonly CROUCH_SPEED = 4;
  private readonly JUMP_FORCE = 12;
  private readonly GRAVITY = -25;
  private readonly MAX_PITCH = Math.PI / 3;

  // Weapon bob
  private weaponBobTime = 0;
  private weaponMesh: THREE.Group | null = null;
  private weaponBobAmount = 0;

  constructor(engine: GameEngine, isLocal: boolean = true) {
    this.engine = engine;
    this.camera = engine.camera;

    this.state = {
      position: new THREE.Vector3(0, 5, 0),
      rotation: new THREE.Euler(0, 0, 0),
      velocity: new THREE.Vector3(0, 0, 0),
      health: 100,
      armor: 0,
      isAlive: true,
      isCrouching: false,
      isAiming: false,
      isRunning: false,
      isSprinting: false,
      isJumping: false,
      isOnGround: true,
      animation: "idle",
      equippedWeapon: null,
    };

    this.mesh = this.createCharacterMesh();
    if (isLocal) {
      this.mesh.visible = false; // Hide local player mesh in FPS mode
    }
    engine.scene.add(this.mesh);
  }

  private createCharacterMesh(): THREE.Group {
    const group = new THREE.Group();

    // Body
    const bodyGeo = new THREE.BoxGeometry(0.6, 0.9, 0.3);
    const bodyMat = new THREE.MeshLambertMaterial({ color: 0x2a3a2a });
    const body = new THREE.Mesh(bodyGeo, bodyMat);
    body.position.y = 0.9;
    body.castShadow = true;
    group.add(body);

    // Head
    const headGeo = new THREE.BoxGeometry(0.35, 0.35, 0.35);
    const headMat = new THREE.MeshLambertMaterial({ color: 0xc4a882 });
    const head = new THREE.Mesh(headGeo, headMat);
    head.position.y = 1.55;
    head.castShadow = true;
    group.add(head);

    // Helmet
    const helmetGeo = new THREE.BoxGeometry(0.4, 0.25, 0.4);
    const helmetMat = new THREE.MeshLambertMaterial({ color: 0x1a2a1a });
    const helmet = new THREE.Mesh(helmetGeo, helmetMat);
    helmet.position.y = 1.72;
    group.add(helmet);

    // Arms
    const armGeo = new THREE.BoxGeometry(0.2, 0.7, 0.2);
    const armMat = new THREE.MeshLambertMaterial({ color: 0x2a3a2a });

    const leftArm = new THREE.Mesh(armGeo, armMat);
    leftArm.position.set(-0.4, 1.0, 0);
    leftArm.castShadow = true;
    group.add(leftArm);

    const rightArm = new THREE.Mesh(armGeo, armMat);
    rightArm.position.set(0.4, 1.0, 0);
    rightArm.castShadow = true;
    group.add(rightArm);

    // Legs
    const legGeo = new THREE.BoxGeometry(0.25, 0.8, 0.25);
    const legMat = new THREE.MeshLambertMaterial({ color: 0x1a1a2a });

    const leftLeg = new THREE.Mesh(legGeo, legMat);
    leftLeg.position.set(-0.18, 0.4, 0);
    leftLeg.castShadow = true;
    group.add(leftLeg);

    const rightLeg = new THREE.Mesh(legGeo, legMat);
    rightLeg.position.set(0.18, 0.4, 0);
    rightLeg.castShadow = true;
    group.add(rightLeg);

    // Neon accent strips
    const accentGeo = new THREE.BoxGeometry(0.62, 0.05, 0.32);
    const accentMat = new THREE.MeshBasicMaterial({ color: 0x00ffff });
    const accent = new THREE.Mesh(accentGeo, accentMat);
    accent.position.set(0, 1.35, 0);
    group.add(accent);

    // Name tag (for remote players)
    const canvas = document.createElement("canvas");
    canvas.width = 256;
    canvas.height = 64;
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "rgba(0,0,0,0.7)";
    ctx.fillRect(0, 0, 256, 64);
    ctx.fillStyle = "#00ffff";
    ctx.font = "bold 28px monospace";
    ctx.textAlign = "center";
    ctx.fillText("Player", 128, 42);
    const texture = new THREE.CanvasTexture(canvas);
    const tagGeo = new THREE.PlaneGeometry(1.5, 0.4);
    const tagMat = new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthTest: false });
    const tag = new THREE.Mesh(tagGeo, tagMat);
    tag.name = "nameTag";
    tag.position.y = 2.1;
    group.add(tag);

    return group;
  }

  public createWeaponMesh(weaponName: string): THREE.Group {
    const group = new THREE.Group();

    const colors: Record<string, number> = {
      AR_M416: 0x2a2a2a,
      AR_AKM: 0x1a1a1a,
      SR_AWM: 0x3a3a3a,
      SR_KAR98: 0x4a3a2a,
      SG_S686: 0x2a1a1a,
      SMG_UMP: 0x2a2a3a,
      PISTOL_P18C: 0x1a1a1a,
      LMG_M249: 0x2a2a2a,
    };

    const lengths: Record<string, number> = {
      AR_M416: 0.9, AR_AKM: 0.85, SR_AWM: 1.2, SR_KAR98: 1.1,
      SG_S686: 0.7, SMG_UMP: 0.65, PISTOL_P18C: 0.3, LMG_M249: 1.0,
    };

    const color = colors[weaponName] || 0x2a2a2a;
    const length = lengths[weaponName] || 0.8;

    // Main body
    const bodyGeo = new THREE.BoxGeometry(0.08, 0.12, length);
    const bodyMat = new THREE.MeshLambertMaterial({ color });
    const body = new THREE.Mesh(bodyGeo, bodyMat);
    group.add(body);

    // Barrel
    const barrelGeo = new THREE.CylinderGeometry(0.025, 0.025, length * 0.6, 8);
    barrelGeo.rotateX(Math.PI / 2);
    const barrelMat = new THREE.MeshLambertMaterial({ color: 0x111111 });
    const barrel = new THREE.Mesh(barrelGeo, barrelMat);
    barrel.position.z = length * 0.3;
    barrel.position.y = 0.02;
    group.add(barrel);

    // Scope/sight
    const sightGeo = new THREE.BoxGeometry(0.04, 0.06, 0.15);
    const sightMat = new THREE.MeshLambertMaterial({ color: 0x111111 });
    const sight = new THREE.Mesh(sightGeo, sightMat);
    sight.position.y = 0.09;
    group.add(sight);

    // Neon accent
    const neonGeo = new THREE.BoxGeometry(0.082, 0.01, length * 0.3);
    const neonMat = new THREE.MeshBasicMaterial({ color: 0x00ffff });
    const neon = new THREE.Mesh(neonGeo, neonMat);
    neon.position.y = -0.065;
    group.add(neon);

    // Muzzle point
    const muzzle = new THREE.Object3D();
    muzzle.name = "muzzle";
    muzzle.position.z = length / 2 + 0.1;
    group.add(muzzle);

    this.weaponMesh = group;
    return group;
  }

  public updateMovement(input: InputState, delta: number) {
    if (!this.state.isAlive) return;

    const speed = this.state.isCrouching
      ? this.CROUCH_SPEED
      : input.sprint ? this.SPRINT_SPEED : this.MOVE_SPEED;

    // Get camera-relative movement direction
    const forward = new THREE.Vector3(-Math.sin(this.cameraYaw), 0, -Math.cos(this.cameraYaw));
    const right = new THREE.Vector3(Math.cos(this.cameraYaw), 0, -Math.sin(this.cameraYaw));

    const moveDir = new THREE.Vector3();
    if (input.forward) moveDir.add(forward);
    if (input.backward) moveDir.sub(forward);
    if (input.right) moveDir.add(right);
    if (input.left) moveDir.sub(right);

    if (moveDir.length() > 0) {
      moveDir.normalize();
      this.state.velocity.x = moveDir.x * speed;
      this.state.velocity.z = moveDir.z * speed;
      this.state.isRunning = true;
      this.state.isSprinting = input.sprint;
    } else {
      this.state.velocity.x *= 0.85;
      this.state.velocity.z *= 0.85;
      this.state.isRunning = false;
      this.state.isSprinting = false;
    }

    // Jump
    if (input.jump && this.state.isOnGround) {
      this.state.velocity.y = this.JUMP_FORCE;
      this.state.isJumping = true;
      this.state.isOnGround = false;
    }

    // Gravity
    if (!this.state.isOnGround) {
      this.state.velocity.y += this.GRAVITY * delta;
    }

    // Crouch
    this.state.isCrouching = input.crouch;
    this.state.isAiming = input.aim;

    // Apply velocity
    this.state.position.x += this.state.velocity.x * delta;
    this.state.position.y += this.state.velocity.y * delta;
    this.state.position.z += this.state.velocity.z * delta;

    // Terrain collision
    const terrainY = this.engine.getTerrainHeight(this.state.position.x, this.state.position.z);
    const minY = terrainY + (this.state.isCrouching ? 0.8 : 1.8);
    if (this.state.position.y <= minY) {
      this.state.position.y = minY;
      this.state.velocity.y = 0;
      this.state.isOnGround = true;
      this.state.isJumping = false;
    }

    // Boundary clamp
    const halfMap = 490;
    this.state.position.x = Math.max(-halfMap, Math.min(halfMap, this.state.position.x));
    this.state.position.z = Math.max(-halfMap, Math.min(halfMap, this.state.position.z));

    // Update mesh
    this.mesh.position.copy(this.state.position);
    this.mesh.position.y -= 1.8;
    this.mesh.rotation.y = this.cameraYaw + Math.PI;

    // Update camera
    this.updateCamera();

    // Update weapon bob
    this.updateWeaponBob(delta);

    // Update animation
    this.updateAnimation();

    // Update TWEEN
    TWEEN.update();
  }

  private updateCamera() {
    const eyeHeight = this.state.isCrouching ? 1.1 : 1.7;
    const cameraPos = this.state.position.clone();
    cameraPos.y += eyeHeight;

    if (this.isThirdPerson) {
      const offset = this.thirdPersonOffset.clone();
      offset.applyEuler(new THREE.Euler(this.cameraPitch, this.cameraYaw, 0));
      cameraPos.add(offset);
    }

    this.camera.position.copy(cameraPos);
    this.camera.rotation.order = "YXZ";
    this.camera.rotation.y = this.cameraYaw;
    this.camera.rotation.x = this.cameraPitch;
  }

  private updateWeaponBob(delta: number) {
    if (!this.weaponMesh) return;
    if (this.state.isRunning) {
      this.weaponBobTime += delta * (this.state.isSprinting ? 12 : 8);
      this.weaponBobAmount = Math.sin(this.weaponBobTime) * 0.02;
    } else {
      this.weaponBobAmount *= 0.9;
    }
  }

  private updateAnimation() {
    let anim = "idle";
    if (!this.state.isAlive) {
      anim = "death";
    } else if (this.state.isJumping) {
      anim = "jump";
    } else if (this.state.isCrouching) {
      anim = this.state.isRunning ? "crouch_walk" : "crouch_idle";
    } else if (this.state.isSprinting) {
      anim = "sprint";
    } else if (this.state.isRunning) {
      anim = "run";
    } else if (this.state.isAiming) {
      anim = "aim_idle";
    }

    if (anim !== this.currentAnimation) {
      this.currentAnimation = anim;
      this.state.animation = anim;
    }
  }

  public lookAt(deltaX: number, deltaY: number, sensitivity: number = 0.002) {
    this.cameraYaw -= deltaX * sensitivity;
    this.cameraPitch -= deltaY * sensitivity;
    this.cameraPitch = Math.max(-this.MAX_PITCH, Math.min(this.MAX_PITCH, this.cameraPitch));
  }

  public getMuzzlePosition(): THREE.Vector3 {
    const pos = this.state.position.clone();
    pos.y += 1.5;
    const forward = new THREE.Vector3(
      -Math.sin(this.cameraYaw) * Math.cos(this.cameraPitch),
      Math.sin(this.cameraPitch),
      -Math.cos(this.cameraYaw) * Math.cos(this.cameraPitch)
    );
    pos.add(forward.multiplyScalar(0.5));
    return pos;
  }

  public getShootDirection(): THREE.Vector3 {
    return new THREE.Vector3(
      -Math.sin(this.cameraYaw) * Math.cos(this.cameraPitch),
      Math.sin(this.cameraPitch),
      -Math.cos(this.cameraYaw) * Math.cos(this.cameraPitch)
    ).normalize();
  }

  public setPosition(x: number, y: number, z: number) {
    this.state.position.set(x, y, z);
    this.mesh.position.set(x, y - 1.8, z);
  }

  public takeDamage(amount: number, isHeadshot: boolean = false) {
    if (!this.state.isAlive) return;
    const actualDamage = isHeadshot ? amount * 1.5 : amount;
    this.state.health = Math.max(0, this.state.health - actualDamage);
    if (this.state.health <= 0) {
      this.die();
    }
  }

  public die() {
    this.state.isAlive = false;
    this.state.animation = "death";
    // Fall animation
    new TWEEN.Tween(this.mesh.rotation)
      .to({ x: Math.PI / 2 }, 500)
      .easing(TWEEN.Easing.Quadratic.Out)
      .start();
    new TWEEN.Tween(this.mesh.position)
      .to({ y: this.mesh.position.y - 1 }, 500)
      .easing(TWEEN.Easing.Quadratic.In)
      .start();
  }

  public setNameTag(name: string) {
    const tag = this.mesh.getObjectByName("nameTag") as THREE.Mesh;
    if (!tag) return;
    const canvas = document.createElement("canvas");
    canvas.width = 256;
    canvas.height = 64;
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "rgba(0,0,0,0.7)";
    ctx.fillRect(0, 0, 256, 64);
    ctx.fillStyle = "#00ffff";
    ctx.font = "bold 24px monospace";
    ctx.textAlign = "center";
    ctx.fillText(name, 128, 42);
    (tag.material as THREE.MeshBasicMaterial).map = new THREE.CanvasTexture(canvas);
    (tag.material as THREE.MeshBasicMaterial).needsUpdate = true;
  }

  public togglePerspective() {
    this.isThirdPerson = !this.isThirdPerson;
    this.mesh.visible = this.isThirdPerson;
  }

  public getYaw(): number { return this.cameraYaw; }
  public getPitch(): number { return this.cameraPitch; }

  public dispose() {
    this.engine.scene.remove(this.mesh);
  }
}
