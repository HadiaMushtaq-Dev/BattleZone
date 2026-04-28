import * as THREE from "three";
import { createNoise2D } from "simplex-noise";

export interface GameEngineConfig {
  canvas: HTMLCanvasElement;
  mapSeed: number;
}

export class GameEngine {
  public scene: THREE.Scene;
  public camera: THREE.PerspectiveCamera;
  public renderer: THREE.WebGLRenderer;
  public clock: THREE.Clock;

  private terrain!: THREE.Mesh;
  private terrainData: Float32Array = new Float32Array(0);
  private readonly TERRAIN_SIZE = 1000;
  private readonly TERRAIN_SEGMENTS = 128;
  private buildings: THREE.Group[] = [];
  private trees: THREE.InstancedMesh[] = [];
  private animationId: number = 0;
  private onRenderCallbacks: Array<(delta: number) => void> = [];

  // Post-processing
  private scanlineOverlay!: THREE.Mesh;
  private vignetteOverlay!: THREE.Mesh;

  constructor(config: GameEngineConfig) {
    this.scene = new THREE.Scene();
    this.clock = new THREE.Clock();

    // Camera
    this.camera = new THREE.PerspectiveCamera(
      75,
      config.canvas.clientWidth / config.canvas.clientHeight,
      0.1,
      3000
    );
    this.camera.position.set(0, 5, 0);

    // Renderer
    this.renderer = new THREE.WebGLRenderer({
      canvas: config.canvas,
      antialias: true,
      alpha: false,
    });
    this.renderer.setSize(config.canvas.clientWidth, config.canvas.clientHeight);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.8;
    this.renderer.setClearColor(0x0a0a0f);

    this.setupLighting();
    this.setupSkybox();
    this.generateTerrain(config.mapSeed);
    this.generateEnvironment(config.mapSeed);
    this.setupPostProcessing();
    this.setupResizeHandler(config.canvas);
  }

  private setupLighting() {
    // Ambient - dark dystopian atmosphere
    const ambient = new THREE.AmbientLight(0x1a1a2e, 0.4);
    this.scene.add(ambient);

    // Directional sun - harsh, low angle
    const sun = new THREE.DirectionalLight(0xfff5e0, 1.2);
    sun.position.set(200, 300, 100);
    sun.castShadow = true;
    sun.shadow.mapSize.width = 2048;
    sun.shadow.mapSize.height = 2048;
    sun.shadow.camera.near = 0.5;
    sun.shadow.camera.far = 1500;
    sun.shadow.camera.left = -500;
    sun.shadow.camera.right = 500;
    sun.shadow.camera.top = 500;
    sun.shadow.camera.bottom = -500;
    sun.shadow.bias = -0.0001;
    this.scene.add(sun);

    // Neon cyan fill light
    const cyanFill = new THREE.DirectionalLight(0x00ffff, 0.15);
    cyanFill.position.set(-100, 50, -100);
    this.scene.add(cyanFill);

    // Magenta rim light
    const magentaRim = new THREE.DirectionalLight(0xff00ff, 0.1);
    magentaRim.position.set(100, 20, -200);
    this.scene.add(magentaRim);

    // Fog
    this.scene.fog = new THREE.FogExp2(0x0a0a1a, 0.0015);
  }

  private setupSkybox() {
    const skyGeo = new THREE.SphereGeometry(1500, 32, 32);
    const skyMat = new THREE.ShaderMaterial({
      uniforms: {
        topColor: { value: new THREE.Color(0x000510) },
        bottomColor: { value: new THREE.Color(0x0a0a1a) },
        offset: { value: 33 },
        exponent: { value: 0.6 },
      },
      vertexShader: `
        varying vec3 vWorldPosition;
        void main() {
          vec4 worldPosition = modelMatrix * vec4(position, 1.0);
          vWorldPosition = worldPosition.xyz;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 topColor;
        uniform vec3 bottomColor;
        uniform float offset;
        uniform float exponent;
        varying vec3 vWorldPosition;
        void main() {
          float h = normalize(vWorldPosition + offset).y;
          gl_FragColor = vec4(mix(bottomColor, topColor, max(pow(max(h, 0.0), exponent), 0.0)), 1.0);
        }
      `,
      side: THREE.BackSide,
    });
    this.scene.add(new THREE.Mesh(skyGeo, skyMat));

    // Stars
    const starGeo = new THREE.BufferGeometry();
    const starCount = 3000;
    const positions = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const r = 1400 + Math.random() * 50;
      positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      positions[i * 3 + 1] = r * Math.cos(phi);
      positions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
    }
    starGeo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    const starMat = new THREE.PointsMaterial({ color: 0xffffff, size: 1.5, sizeAttenuation: true });
    this.scene.add(new THREE.Points(starGeo, starMat));
  }

  private generateTerrain(seed: number) {
    const noise2D = createNoise2D(() => seed / 999999);
    const size = this.TERRAIN_SIZE;
    const segments = this.TERRAIN_SEGMENTS;

    const geo = new THREE.PlaneGeometry(size, size, segments, segments);
    geo.rotateX(-Math.PI / 2);

    const positions = geo.attributes.position;
    const count = positions.count;
    this.terrainData = new Float32Array(count);

    for (let i = 0; i < count; i++) {
      const x = positions.getX(i);
      const z = positions.getZ(i);
      const nx = x / size;
      const nz = z / size;

      let height =
        noise2D(nx * 2, nz * 2) * 15 +
        noise2D(nx * 4, nz * 4) * 8 +
        noise2D(nx * 8, nz * 8) * 4 +
        noise2D(nx * 16, nz * 16) * 2;

      // Flatten center area (landing zone)
      const distFromCenter = Math.sqrt(x * x + z * z);
      if (distFromCenter < 80) {
        height *= distFromCenter / 80;
      }

      positions.setY(i, height);
      this.terrainData[i] = height;
    }

    geo.computeVertexNormals();

    // Vertex colors for terrain variety
    const colors = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const h = this.terrainData[i];
      if (h < 2) { colors[i * 3] = 0.3; colors[i * 3 + 1] = 0.4; colors[i * 3 + 2] = 0.2; } // wet ground
      else if (h < 8) { colors[i * 3] = 0.2; colors[i * 3 + 1] = 0.35; colors[i * 3 + 2] = 0.1; } // grass
      else if (h < 15) { colors[i * 3] = 0.4; colors[i * 3 + 1] = 0.35; colors[i * 3 + 2] = 0.25; } // dirt
      else { colors[i * 3] = 0.5; colors[i * 3 + 1] = 0.5; colors[i * 3 + 2] = 0.5; } // rock
    }
    geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));

    const mat = new THREE.MeshLambertMaterial({
      vertexColors: true,
      wireframe: false,
    });

    this.terrain = new THREE.Mesh(geo, mat);
    this.terrain.receiveShadow = true;
    this.terrain.castShadow = false;
    this.scene.add(this.terrain);

    // Water plane
    const waterGeo = new THREE.PlaneGeometry(size * 2, size * 2);
    waterGeo.rotateX(-Math.PI / 2);
    const waterMat = new THREE.MeshPhongMaterial({
      color: 0x001133,
      transparent: true,
      opacity: 0.85,
      shininess: 100,
    });
    const water = new THREE.Mesh(waterGeo, waterMat);
    water.position.y = 0.5;
    this.scene.add(water);
  }

  private generateEnvironment(seed: number) {
    const rng = this.seededRandom(seed);

    // Buildings
    this.generateBuildings(rng);

    // Trees
    this.generateTrees(rng);

    // Rocks
    this.generateRocks(rng);

    // Boundary walls (invisible)
    this.generateBoundary();
  }

  private generateBuildings(rng: () => number) {
    const buildingZones = [
      { x: -200, z: -200, count: 15 },
      { x: 200, z: 200, count: 12 },
      { x: -150, z: 250, count: 8 },
      { x: 300, z: -100, count: 10 },
      { x: -300, z: 100, count: 6 },
    ];

    for (const zone of buildingZones) {
      for (let i = 0; i < zone.count; i++) {
        const group = new THREE.Group();
        const w = 8 + rng() * 20;
        const h = 6 + rng() * 25;
        const d = 8 + rng() * 20;

        // Main structure
        const buildingGeo = new THREE.BoxGeometry(w, h, d);
        const buildingMat = new THREE.MeshLambertMaterial({
          color: new THREE.Color(0.15 + rng() * 0.1, 0.15 + rng() * 0.1, 0.2 + rng() * 0.1),
        });
        const building = new THREE.Mesh(buildingGeo, buildingMat);
        building.castShadow = true;
        building.receiveShadow = true;
        group.add(building);

        // Windows with neon glow
        const windowRows = Math.floor(h / 4);
        const windowCols = Math.floor(w / 3);
        for (let wr = 0; wr < windowRows; wr++) {
          for (let wc = 0; wc < windowCols; wc++) {
            if (rng() > 0.4) {
              const winGeo = new THREE.BoxGeometry(1.2, 1.5, 0.1);
              const isLit = rng() > 0.3;
              const winColor = isLit
                ? (rng() > 0.5 ? 0x00ffff : 0xff00ff)
                : 0x111122;
              const winMat = new THREE.MeshBasicMaterial({
                color: winColor,
                emissive: isLit ? winColor : 0x000000,
              } as any);
              const win = new THREE.Mesh(winGeo, winMat);
              win.position.set(
                -w / 2 + wc * (w / windowCols) + w / windowCols / 2,
                -h / 2 + wr * 4 + 2,
                d / 2 + 0.1
              );
              group.add(win);
            }
          }
        }

        // Roof details
        const roofGeo = new THREE.BoxGeometry(w + 0.5, 0.5, d + 0.5);
        const roofMat = new THREE.MeshLambertMaterial({ color: 0x1a1a2e });
        const roof = new THREE.Mesh(roofGeo, roofMat);
        roof.position.y = h / 2 + 0.25;
        group.add(roof);

        const x = zone.x + (rng() - 0.5) * 80;
        const z = zone.z + (rng() - 0.5) * 80;
        const terrainY = this.getTerrainHeight(x, z);
        group.position.set(x, terrainY + h / 2, z);
        group.rotation.y = rng() * Math.PI * 2;

        this.scene.add(group);
        this.buildings.push(group);
      }
    }
  }

  private generateTrees(rng: () => number) {
    const treeCount = 800;
    const trunkGeo = new THREE.CylinderGeometry(0.2, 0.4, 4, 6);
    const trunkMat = new THREE.MeshLambertMaterial({ color: 0x3d2b1f });
    const foliageGeo = new THREE.ConeGeometry(2.5, 6, 8);
    const foliageMat = new THREE.MeshLambertMaterial({ color: 0x1a3a1a });

    const trunkMesh = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCount);
    const foliageMesh = new THREE.InstancedMesh(foliageGeo, foliageMat, treeCount);
    trunkMesh.castShadow = true;
    foliageMesh.castShadow = true;

    const dummy = new THREE.Object3D();
    for (let i = 0; i < treeCount; i++) {
      const x = (rng() - 0.5) * 900;
      const z = (rng() - 0.5) * 900;
      const distFromCenter = Math.sqrt(x * x + z * z);
      if (distFromCenter < 30) continue;

      const terrainY = this.getTerrainHeight(x, z);
      const scale = 0.7 + rng() * 0.8;

      dummy.position.set(x, terrainY + 2 * scale, z);
      dummy.scale.set(scale, scale, scale);
      dummy.rotation.y = rng() * Math.PI * 2;
      dummy.updateMatrix();
      trunkMesh.setMatrixAt(i, dummy.matrix);

      dummy.position.set(x, terrainY + 5 * scale + 2, z);
      dummy.updateMatrix();
      foliageMesh.setMatrixAt(i, dummy.matrix);
    }

    trunkMesh.instanceMatrix.needsUpdate = true;
    foliageMesh.instanceMatrix.needsUpdate = true;
    this.scene.add(trunkMesh);
    this.scene.add(foliageMesh);
    this.trees.push(trunkMesh, foliageMesh);
  }

  private generateRocks(rng: () => number) {
    const rockCount = 200;
    const rockGeo = new THREE.DodecahedronGeometry(1.5, 0);
    const rockMat = new THREE.MeshLambertMaterial({ color: 0x3a3a3a });
    const rockMesh = new THREE.InstancedMesh(rockGeo, rockMat, rockCount);
    rockMesh.castShadow = true;
    rockMesh.receiveShadow = true;

    const dummy = new THREE.Object3D();
    for (let i = 0; i < rockCount; i++) {
      const x = (rng() - 0.5) * 900;
      const z = (rng() - 0.5) * 900;
      const terrainY = this.getTerrainHeight(x, z);
      const scale = 0.5 + rng() * 2;
      dummy.position.set(x, terrainY + scale * 0.5, z);
      dummy.scale.set(scale, scale * 0.6, scale);
      dummy.rotation.set(rng() * 0.5, rng() * Math.PI * 2, rng() * 0.5);
      dummy.updateMatrix();
      rockMesh.setMatrixAt(i, dummy.matrix);
    }
    rockMesh.instanceMatrix.needsUpdate = true;
    this.scene.add(rockMesh);
  }

  private generateBoundary() {
    const size = this.TERRAIN_SIZE / 2;
    const wallMat = new THREE.MeshBasicMaterial({ color: 0x00ffff, transparent: true, opacity: 0.1, side: THREE.BackSide });
    const wallGeo = new THREE.BoxGeometry(1, 100, this.TERRAIN_SIZE);

    const walls = [
      { pos: [size, 50, 0], rot: [0, 0, 0] },
      { pos: [-size, 50, 0], rot: [0, 0, 0] },
      { pos: [0, 50, size], rot: [0, Math.PI / 2, 0] },
      { pos: [0, 50, -size], rot: [0, Math.PI / 2, 0] },
    ];

    for (const w of walls) {
      const wall = new THREE.Mesh(wallGeo, wallMat);
      wall.position.set(w.pos[0], w.pos[1], w.pos[2]);
      wall.rotation.set(w.rot[0], w.rot[1], w.rot[2]);
      this.scene.add(wall);
    }
  }

  private setupPostProcessing() {
    // Scanline overlay (screen-space)
    const scanGeo = new THREE.PlaneGeometry(2, 2);
    const scanMat = new THREE.ShaderMaterial({
      uniforms: {
        time: { value: 0 },
        resolution: { value: new THREE.Vector2(window.innerWidth, window.innerHeight) },
      },
      vertexShader: `
        void main() {
          gl_Position = vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float time;
        uniform vec2 resolution;
        void main() {
          vec2 uv = gl_FragCoord.xy / resolution;
          float scanline = sin(uv.y * resolution.y * 1.5 + time * 2.0) * 0.03;
          float noise = fract(sin(dot(uv, vec2(12.9898, 78.233))) * 43758.5453) * 0.02;
          float vignette = 1.0 - length(uv - 0.5) * 1.2;
          vignette = clamp(vignette, 0.0, 1.0);
          gl_FragColor = vec4(0.0, 0.0, 0.0, (scanline + noise) * 0.3 * (1.0 - vignette));
        }
      `,
      transparent: true,
      depthTest: false,
      depthWrite: false,
    });
    this.scanlineOverlay = new THREE.Mesh(scanGeo, scanMat);
    this.scanlineOverlay.renderOrder = 999;
    this.scanlineOverlay.frustumCulled = false;
  }

  public getTerrainHeight(x: number, z: number): number {
    const size = this.TERRAIN_SIZE;
    const segments = this.TERRAIN_SEGMENTS;
    const geo = this.terrain.geometry as THREE.BufferGeometry;
    const positions = geo.attributes.position;

    const nx = (x / size + 0.5) * segments;
    const nz = (z / size + 0.5) * segments;
    const ix = Math.floor(nx);
    const iz = Math.floor(nz);

    if (ix < 0 || ix >= segments || iz < 0 || iz >= segments) return 0;

    const idx = iz * (segments + 1) + ix;
    if (idx < positions.count) {
      return positions.getY(idx);
    }
    return 0;
  }

  public createSafeZoneVisual(centerX: number, centerZ: number, radius: number): THREE.Mesh {
    // Remove old zone visual
    const old = this.scene.getObjectByName("safeZone");
    if (old) this.scene.remove(old);

    const geo = new THREE.CylinderGeometry(radius, radius, 200, 64, 1, true);
    const mat = new THREE.ShaderMaterial({
      uniforms: {
        time: { value: 0 },
        color: { value: new THREE.Color(0x0088ff) },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float time;
        uniform vec3 color;
        varying vec2 vUv;
        void main() {
          float edge = abs(vUv.y - 0.5) * 2.0;
          float pulse = sin(time * 3.0 + vUv.y * 10.0) * 0.5 + 0.5;
          float alpha = (1.0 - edge) * 0.3 + pulse * 0.1;
          gl_FragColor = vec4(color, alpha * 0.6);
        }
      `,
      transparent: true,
      side: THREE.DoubleSide,
      depthWrite: false,
    });

    const zone = new THREE.Mesh(geo, mat);
    zone.name = "safeZone";
    zone.position.set(centerX, 0, centerZ);
    this.scene.add(zone);
    return zone;
  }

  public createExplosionEffect(position: THREE.Vector3) {
    const particleCount = 50;
    const geo = new THREE.BufferGeometry();
    const positions = new Float32Array(particleCount * 3);
    const velocities: THREE.Vector3[] = [];

    for (let i = 0; i < particleCount; i++) {
      positions[i * 3] = position.x;
      positions[i * 3 + 1] = position.y;
      positions[i * 3 + 2] = position.z;
      velocities.push(new THREE.Vector3(
        (Math.random() - 0.5) * 20,
        Math.random() * 15,
        (Math.random() - 0.5) * 20
      ));
    }

    geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({ color: 0xff4400, size: 0.5, sizeAttenuation: true });
    const particles = new THREE.Points(geo, mat);
    this.scene.add(particles);

    let life = 0;
    const animate = () => {
      life += 0.05;
      const pos = geo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < particleCount; i++) {
        pos.setX(i, pos.getX(i) + velocities[i].x * 0.05);
        pos.setY(i, pos.getY(i) + velocities[i].y * 0.05 - 9.8 * life * 0.05);
        pos.setZ(i, pos.getZ(i) + velocities[i].z * 0.05);
      }
      pos.needsUpdate = true;
      mat.opacity = Math.max(0, 1 - life);
      if (life < 1) requestAnimationFrame(animate);
      else this.scene.remove(particles);
    };
    animate();
  }

  public createMuzzleFlash(position: THREE.Vector3, direction: THREE.Vector3) {
    const flashGeo = new THREE.SphereGeometry(0.3, 8, 8);
    const flashMat = new THREE.MeshBasicMaterial({ color: 0xffaa00, transparent: true });
    const flash = new THREE.Mesh(flashGeo, flashMat);
    flash.position.copy(position).add(direction.multiplyScalar(1.5));
    this.scene.add(flash);

    let life = 0;
    const animate = () => {
      life += 0.3;
      flashMat.opacity = Math.max(0, 1 - life);
      flash.scale.setScalar(1 + life * 2);
      if (life < 1) requestAnimationFrame(animate);
      else this.scene.remove(flash);
    };
    animate();
  }

  public createBulletTracer(start: THREE.Vector3, end: THREE.Vector3) {
    const points = [start, end];
    const geo = new THREE.BufferGeometry().setFromPoints(points);
    const mat = new THREE.LineBasicMaterial({ color: 0xffff00, transparent: true, opacity: 0.6 });
    const line = new THREE.Line(geo, mat);
    this.scene.add(line);

    setTimeout(() => {
      this.scene.remove(line);
      geo.dispose();
      mat.dispose();
    }, 100);
  }

  public createHitEffect(position: THREE.Vector3, isHeadshot: boolean) {
    const color = isHeadshot ? 0xff0000 : 0xff6600;
    const geo = new THREE.SphereGeometry(0.2, 8, 8);
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true });
    const hit = new THREE.Mesh(geo, mat);
    hit.position.copy(position);
    this.scene.add(hit);

    let life = 0;
    const animate = () => {
      life += 0.15;
      mat.opacity = Math.max(0, 1 - life);
      hit.scale.setScalar(1 + life * 3);
      if (life < 1) requestAnimationFrame(animate);
      else this.scene.remove(hit);
    };
    animate();
  }

  public onRender(callback: (delta: number) => void) {
    this.onRenderCallbacks.push(callback);
  }

  public start() {
    const animate = () => {
      this.animationId = requestAnimationFrame(animate);
      const delta = this.clock.getDelta();

      // Update scanline time
      const scanMat = this.scanlineOverlay.material as THREE.ShaderMaterial;
      scanMat.uniforms.time.value = this.clock.getElapsedTime();

      // Update zone visual
      const zone = this.scene.getObjectByName("safeZone");
      if (zone) {
        const mat = (zone as THREE.Mesh).material as THREE.ShaderMaterial;
        if (mat.uniforms?.time) mat.uniforms.time.value = this.clock.getElapsedTime();
      }

      for (const cb of this.onRenderCallbacks) cb(delta);
      this.renderer.render(this.scene, this.camera);
    };
    animate();
  }

  public stop() {
    cancelAnimationFrame(this.animationId);
  }

  public resize(width: number, height: number) {
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
    const scanMat = this.scanlineOverlay.material as THREE.ShaderMaterial;
    scanMat.uniforms.resolution.value.set(width, height);
  }

  private setupResizeHandler(canvas: HTMLCanvasElement) {
    const observer = new ResizeObserver(() => {
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      this.resize(w, h);
    });
    observer.observe(canvas);
  }

  private seededRandom(seed: number): () => number {
    let s = seed;
    return () => {
      s = (s * 1664525 + 1013904223) & 0xffffffff;
      return (s >>> 0) / 0xffffffff;
    };
  }

  public dispose() {
    this.stop();
    this.renderer.dispose();
    this.scene.traverse(obj => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        if (Array.isArray(obj.material)) obj.material.forEach(m => m.dispose());
        else obj.material.dispose();
      }
    });
  }
}
