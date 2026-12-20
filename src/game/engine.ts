import { SoundEngine } from './audio';
import { GameRenderer } from './renderer';
import {
  BubbleProp,
  CoralProp,
  DeathCause,
  DistantFish,
  Fish,
  FishKind,
  FloatingText,
  GamePhase,
  Hazard,
  HazardKind,
  HomeCave,
  HudSnapshot,
  KelpProp,
  Particle,
  PowerUp,
  PowerUpKind,
  SavedStats,
  Shark,
  ZONES,
} from './types';

const STORAGE_KEY = 'shark_rush_saved_stats_v1';

const CORAL_PALETTE = ['#e07a5f', '#d97757', '#c85a7a', '#3b9b8e', '#e9a954'];

export class SharkGameEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private renderer = new GameRenderer();
  private sound = new SoundEngine(false);
  private onHudUpdate: (snapshot: HudSnapshot) => void;

  private rafId: number | null = null;
  private lastTimestamp = 0;
  private hudEmitTimer = 0;

  private width = 1280;
  private height = 720;
  private surfaceY = 92;
  private floorY = 638;

  private phase: GamePhase = 'TITLE_MENU';
  private time = 0;
  private scrollX = 0;
  private baseSpeed = 290;
  private currentSpeed = 290;
  private distance = 0;
  private levelDistance = 0;
  private score = 0;
  private fishEaten = 0;
  private combo = 0;
  private comboTimer = 0;
  private zoneIndex = 0;
  private zoneBlend = 0;
  private zoneBannerText: string | null = null;
  private zoneBannerTimer = 0;
  private deathCause: DeathCause | null = null;
  private newRecord = false;
  private allLevelsComplete = false;
  private hitstopTimer = 0;
  private homeCave: HomeCave | null = null;
  private homeSpawned = false;

  private shakeMag = 0;
  private shakeX = 0;
  private shakeY = 0;
  private damageVignette = 0;
  private lowHungerPulse = 0;
  private lowHungerBeepTimer = 0;
  private dashBurstAlpha = 0;

  private nextEntityId = 1;
  private fishSpawnTimer = 0.6;
  private powerUpSpawnTimer = 6.5;
  private hazardSpawnTimer = 1.6;
  private whaleCooldown = 8.5;
  private hookCooldown = 2.8;
  private lastHazardY = 360;

  private savedStats: SavedStats = {
    bestScore: 0,
    bestDistance: 0,
    totalFish: 0,
  };

  private shark: Shark;
  private fish: Fish[] = [];
  private powerUps: PowerUp[] = [];
  private hazards: Hazard[] = [];
  private particles: Particle[] = [];
  private floatingTexts: FloatingText[] = [];
  private bubbles: BubbleProp[] = [];
  private kelp: KelpProp[] = [];
  private corals: CoralProp[] = [];
  private distantFish: DistantFish[] = [];

  // Input state
  private keys = new Set<string>();
  private pointerActive = false;
  private pointerY = 0;

  constructor(canvas: HTMLCanvasElement, onHudUpdate: (snapshot: HudSnapshot) => void) {
    this.canvas = canvas;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Could not initialize 2D canvas context');
    this.ctx = context;
    this.onHudUpdate = onHudUpdate;

    this.loadStats();
    this.shark = this.createInitialShark();
    this.resize();
    this.populateEnvironment();
    this.seedTitleFish();
    this.bindEvents();
    this.emitHud();
  }

  private loadStats(): void {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<SavedStats>;
        this.savedStats = {
          bestScore: typeof parsed.bestScore === 'number' ? parsed.bestScore : 0,
          bestDistance: typeof parsed.bestDistance === 'number' ? parsed.bestDistance : 0,
          totalFish: typeof parsed.totalFish === 'number' ? parsed.totalFish : 0,
        };
      }
    } catch {
      // Ignore storage access errors
    }
  }

  private saveStats(): void {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.savedStats));
    } catch {
      // Ignore storage access errors
    }
  }

  private createInitialShark(): Shark {
    return {
      x: Math.max(130, Math.min(250, this.width * 0.21)),
      y: this.surfaceY + (this.floorY - this.surfaceY) * 0.48,
      vy: 0,
      targetY: null,
      angle: 0,
      length: 108,
      height: 46,
      mouthOpen: 0,
      chompTimer: 0,
      tailPhase: 0,
      invulnTimer: 0,
      dashTimer: 0,
      dashCooldown: 0,
      dashMaxCooldown: 2.6,
      turboTimer: 0,
      turboMax: 5.0,
      magnetTimer: 0,
      magnetMax: 7.5,
      hasShield: false,
      hitFlash: 0,
      hurtTilt: 0,
      hearts: 3,
      maxHearts: 3,
      hunger: 100,
      maxHunger: 100,
      breached: false,
    };
  }

  public start(): void {
    if (this.rafId !== null) return;
    this.lastTimestamp = performance.now();
    const tick = (now: number) => {
      const rawDt = (now - this.lastTimestamp) / 1000;
      this.lastTimestamp = now;
      const dt = Math.min(0.05, Math.max(0.001, rawDt));

      this.update(dt);
      this.render();

      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  public destroy(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    this.canvas.removeEventListener('pointerdown', this.handlePointerDown);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    window.removeEventListener('pointercancel', this.handlePointerUp);
  }

  public startGame(): void {
    this.sound.unlock();
    this.phase = 'PLAYING';
    this.distance = 0;
    this.levelDistance = 0;
    this.score = 0;
    this.fishEaten = 0;
    this.combo = 0;
    this.comboTimer = 0;
    this.zoneIndex = 0;
    this.zoneBlend = 0;
    this.allLevelsComplete = false;
    this.homeCave = null;
    this.homeSpawned = false;
    this.zoneBannerText = `Round 1 · ${ZONES[0].name}`;
    this.zoneBannerTimer = 2.4;
    this.deathCause = null;
    this.newRecord = false;
    this.hitstopTimer = 0;
    this.shakeMag = 0;
    this.damageVignette = 0;
    this.lowHungerPulse = 0;
    this.dashBurstAlpha = 0;
    this.currentSpeed = this.baseSpeed;
    this.fish = [];
    this.powerUps = [];
    this.hazards = [];
    this.particles = [];
    this.floatingTexts = [];
    this.fishSpawnTimer = 0.25;
    this.powerUpSpawnTimer = 6.2;
    this.hazardSpawnTimer = 1.9;
    this.whaleCooldown = 7.5;
    this.hookCooldown = 2.6;
    this.shark = this.createInitialShark();
    this.pointerActive = false;

    // Seed immediate welcoming fish school right ahead so player chomps within 2s
    this.spawnFishSchool(this.width * 0.62, this.surfaceY + (this.floorY - this.surfaceY) * 0.48, 5, 'minnow');
    this.spawnFishSchool(this.width * 0.92, this.surfaceY + (this.floorY - this.surfaceY) * 0.32, 3, 'reef');

    this.emitHud();
  }

  public startNextLevel(): void {
    if (this.zoneIndex >= ZONES.length - 1) {
      this.startGame();
      return;
    }
    this.sound.unlock();
    this.zoneIndex += 1;
    const z = ZONES[this.zoneIndex];
    this.phase = 'PLAYING';
    this.levelDistance = 0;
    this.homeCave = null;
    this.homeSpawned = false;
    this.combo = 0;
    this.comboTimer = 0;
    this.zoneBannerText = `Level ${z.round} · ${z.name}`;
    this.zoneBannerTimer = 2.8;
    this.hitstopTimer = 0;
    this.shakeMag = 0;
    this.damageVignette = 0;
    this.lowHungerPulse = 0;
    this.dashBurstAlpha = 0;
    this.fish = [];
    this.powerUps = [];
    this.hazards = [];
    this.particles = [];
    this.floatingTexts = [];
    this.fishSpawnTimer = 0.3;
    this.powerUpSpawnTimer = 5.5;
    this.hazardSpawnTimer = 1.9;
    this.whaleCooldown = 6.8;
    this.hookCooldown = 2.4;

    // Fresh shark positioned on left, keep score & fishEaten, refill hunger and +1 heart!
    const keptHearts = Math.min(this.shark.maxHearts, this.shark.hearts + 1);
    const keptShield = this.shark.hasShield;
    this.shark = this.createInitialShark();
    this.shark.hearts = keptHearts;
    this.shark.hasShield = keptShield;
    this.shark.hunger = this.shark.maxHunger;
    this.pointerActive = false;

    this.spawnFishSchool(this.width * 0.6, this.surfaceY + (this.floorY - this.surfaceY) * 0.45, 5, 'reef');
    this.sound.playZoneUp();
    this.emitHud();
  }

  public togglePause(): void {
    if (this.phase === 'PLAYING') {
      this.phase = 'PAUSED';
      this.pointerActive = false;
      this.emitHud();
    } else if (this.phase === 'PAUSED') {
      this.phase = 'PLAYING';
      this.lastTimestamp = performance.now();
      this.emitHud();
    }
  }

  public returnToTitle(): void {
    this.phase = 'TITLE_MENU';
    this.powerUps = [];
    this.hazards = [];
    this.homeCave = null;
    this.homeSpawned = false;
    this.allLevelsComplete = false;
    this.floatingTexts = [];
    this.particles = [];
    this.pointerActive = false;
    this.shark = this.createInitialShark();
    this.zoneIndex = 0;
    this.zoneBlend = 0;
    this.damageVignette = 0;
    this.lowHungerPulse = 0;
    this.seedTitleFish();
    this.emitHud();
  }

  public toggleMute(): void {
    this.sound.toggleMute();
    this.emitHud();
  }

  public triggerDash(): void {
    if (this.phase !== 'PLAYING') return;
    if (this.shark.dashCooldown > 0 || this.shark.dashTimer > 0) return;

    this.sound.unlock();
    this.sound.playDash();
    this.shark.dashTimer = 0.36;
    this.shark.dashCooldown = this.shark.dashMaxCooldown;
    this.dashBurstAlpha = 1;
    this.shakeMag = Math.max(this.shakeMag, 4.5);

    // Bubble surge burst behind shark tail
    for (let i = 0; i < 16; i++) {
      this.particles.push({
        x: this.shark.x - this.shark.length * 0.42,
        y: this.shark.y + (Math.random() - 0.5) * 32,
        vx: -180 - Math.random() * 260,
        vy: (Math.random() - 0.5) * 90,
        size: 3 + Math.random() * 5,
        life: 0.4 + Math.random() * 0.35,
        maxLife: 0.75,
        color: '#e0f7ff',
        kind: 'bubble',
      });
    }
    this.particles.push({
      x: this.shark.x + 12,
      y: this.shark.y,
      vx: -60,
      vy: 0,
      size: 28,
      life: 0.32,
      maxLife: 0.32,
      color: '#bae6fd',
      kind: 'ring',
    });

    this.emitHud();
  }

  private bindEvents(): void {
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    this.canvas.addEventListener('pointerdown', this.handlePointerDown);
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);
    window.addEventListener('pointercancel', this.handlePointerUp);
  }

  private handleResize = (): void => {
    this.resize();
  };

  private resize(): void {
    const parent = this.canvas.parentElement;
    const rect = parent ? parent.getBoundingClientRect() : { width: window.innerWidth, height: window.innerHeight };
    const w = Math.max(320, Math.round(rect.width));
    const h = Math.max(320, Math.round(rect.height));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    this.width = w;
    this.height = h;
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.canvas.style.width = `${w}px`;
    this.canvas.style.height = `${h}px`;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    this.surfaceY = Math.round(Math.max(76, Math.min(112, h * 0.13)));
    this.floorY = Math.round(h - Math.max(66, Math.min(92, h * 0.11)));

    if (this.shark) {
      this.shark.x = Math.max(96, Math.min(250, w * 0.21));
      this.shark.y = Math.max(this.surfaceY + 20, Math.min(this.floorY - 28, this.shark.y));
      this.shark.length = w < 640 ? 90 : 110;
      this.shark.height = w < 640 ? 39 : 47;
    }
  }

  private handleKeyDown = (e: KeyboardEvent): void => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', ' '].includes(e.key)) {
      e.preventDefault();
    }
    const key = e.key.toLowerCase();
    this.keys.add(key);

    if (key === 'p' || key === 'escape') {
      if (this.phase === 'PLAYING' || this.phase === 'PAUSED') {
        this.togglePause();
      }
      return;
    }

    if ((key === ' ' || key === 'shift' || key === 'arrowright' || key === 'd') && this.phase === 'PLAYING') {
      this.triggerDash();
    }

    if (key === 'enter' && (this.phase === 'TITLE_MENU' || this.phase === 'GAME_OVER')) {
      this.startGame();
    }

    if (key === 'm') {
      this.toggleMute();
    }
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.key.toLowerCase());
  };

  private handlePointerDown = (e: PointerEvent): void => {
    if (this.phase !== 'PLAYING') return;
    this.sound.unlock();
    const rect = this.canvas.getBoundingClientRect();
    this.pointerActive = true;
    this.pointerY = e.clientY - rect.top;
  };

  private handlePointerMove = (e: PointerEvent): void => {
    if (!this.pointerActive || this.phase !== 'PLAYING') return;
    const rect = this.canvas.getBoundingClientRect();
    this.pointerY = e.clientY - rect.top;
  };

  private handlePointerUp = (): void => {
    this.pointerActive = false;
  };

  private populateEnvironment(): void {
    this.bubbles = [];
    for (let i = 0; i < 38; i++) {
      this.bubbles.push({
        x: Math.random() * this.width,
        y: this.surfaceY + Math.random() * (this.floorY - this.surfaceY),
        radius: 1.8 + Math.random() * 4.5,
        speed: 22 + Math.random() * 46,
        wobblePhase: Math.random() * Math.PI * 2,
        wobbleAmp: 4 + Math.random() * 10,
        alpha: 0.16 + Math.random() * 0.34,
      });
    }

    this.kelp = [];
    const kelpCount = Math.max(8, Math.floor(this.width / 120));
    for (let i = 0; i < kelpCount; i++) {
      this.kelp.push({
        x: (i / kelpCount) * (this.width + 260),
        height: 90 + Math.random() * 140,
        blades: 2 + Math.floor(Math.random() * 2),
        phase: Math.random() * Math.PI * 2,
        hueShift: Math.random(),
      });
    }

    this.corals = [];
    const coralKinds: CoralProp['kind'][] = ['fan', 'stag', 'brain', 'rock'];
    const coralCount = Math.max(10, Math.floor(this.width / 115));
    for (let i = 0; i < coralCount; i++) {
      this.corals.push({
        x: (i / coralCount) * (this.width + 220),
        width: 36 + Math.random() * 44,
        height: 26 + Math.random() * 38,
        kind: coralKinds[Math.floor(Math.random() * coralKinds.length)],
        color: CORAL_PALETTE[Math.floor(Math.random() * CORAL_PALETTE.length)],
      });
    }

    this.distantFish = [];
    for (let i = 0; i < 16; i++) {
      this.distantFish.push({
        x: Math.random() * this.width,
        y: this.surfaceY + 45 + Math.random() * (this.floorY - this.surfaceY - 110),
        size: 5 + Math.random() * 6,
        speed: 30 + Math.random() * 48,
        phase: Math.random() * Math.PI * 2,
        depth: Math.random(),
      });
    }
  }

  private seedTitleFish(): void {
    this.fish = [];
    this.spawnFishSchool(this.width * 0.55, this.surfaceY + (this.floorY - this.surfaceY) * 0.42, 5, 'minnow');
    this.spawnFishSchool(this.width * 0.85, this.surfaceY + (this.floorY - this.surfaceY) * 0.65, 3, 'reef');
  }

  private update(dt: number): void {
    this.time += dt;

    if (this.phase === 'PAUSED') {
      return;
    }

    if (this.hitstopTimer > 0) {
      this.hitstopTimer -= dt;
      this.updateCameraEffects(dt);
      return;
    }

    if (this.phase === 'TITLE_MENU') {
      this.updateTitleDemo(dt);
      return;
    }

    if (this.phase === 'LEVEL_COMPLETE') {
      // Heartwarming reunion cinematic — shark glides peacefully home to its family!
      this.scrollX += 24 * dt;
      this.updateEnvironment(dt, 24);
      if (this.homeCave) {
        const targetCaveX = Math.max(this.width * 0.56, this.width - 260);
        this.homeCave.x += (targetCaveX - this.homeCave.x) * Math.min(1, dt * 2.2);
        const greetX = this.homeCave.x - 108;
        const greetY = this.floorY - this.homeCave.height * 0.36 + Math.sin(this.time * 2.6) * 8;
        this.shark.x += (greetX - this.shark.x) * Math.min(1, dt * 2.6);
        this.shark.y += (greetY - this.shark.y) * Math.min(1, dt * 2.8);
        this.shark.angle += (0 - this.shark.angle) * Math.min(1, dt * 6);
        this.shark.mouthOpen = 0.04;
        this.shark.tailPhase += dt * 7.5;
      }
      // Clear remaining fish/hazards gently
      this.hazards = [];
      for (let i = this.fish.length - 1; i >= 0; i--) {
        this.fish[i].x -= 120 * dt;
        if (this.fish[i].x < -60) this.fish.splice(i, 1);
      }
      if (Math.random() < dt * 9 && this.homeCave) {
        this.particles.push({
          x: this.homeCave.x - 50 + (Math.random() - 0.5) * 140,
          y: this.homeCave.y + (Math.random() - 0.5) * 80,
          vx: (Math.random() - 0.5) * 28,
          vy: -45 - Math.random() * 55,
          size: 3 + Math.random() * 4.5,
          life: 0.9,
          maxLife: 0.9,
          color: Math.random() < 0.5 ? '#fde047' : '#bae6fd',
          kind: 'bubble',
        });
      }
      this.updateParticles(dt);
      this.updateFloatingTexts(dt);
      this.updateCameraEffects(dt);
      return;
    }

    if (this.phase === 'GAME_OVER') {
      // Gently drift ocean behind game-over summary
      this.scrollX += 65 * dt;
      this.updateEnvironment(dt, 65);
      this.updateParticles(dt);
      this.updateFloatingTexts(dt);
      this.updateCameraEffects(dt);
      return;
    }

    // --- Active PLAYING Simulation ---
    const currentZone = ZONES[this.zoneIndex];
    this.zoneBlend += (this.zoneIndex - this.zoneBlend) * Math.min(1, dt * 0.9);

    if (this.zoneBannerTimer > 0) {
      this.zoneBannerTimer -= dt;
      if (this.zoneBannerTimer <= 0) this.zoneBannerText = null;
    }

    // Ramp speed smoothly within current level + Dash / Turbo boost
    const levelSpeedBase = this.baseSpeed * currentZone.speedMult;
    const distBoost = Math.min(120, this.levelDistance * 0.14);
    const turboBonus = this.shark.turboTimer > 0 ? 310 : 0;
    const dashBonus = this.shark.dashTimer > 0 ? 290 : 0;
    this.currentSpeed = levelSpeedBase + distBoost + Math.max(turboBonus, dashBonus);
    const stepMeters = (this.currentSpeed * dt) / 28;
    this.scrollX += this.currentSpeed * dt;
    this.distance += stepMeters;
    this.levelDistance += stepMeters;
    this.score += (this.currentSpeed * dt) * (this.shark.turboTimer > 0 ? 0.05 : 0.025);

    const remainingToHome = currentZone.goalDistance - this.levelDistance;

    // Spawn the glowing Home Cave with shark family when approaching the goal!
    if (!this.homeSpawned && remainingToHome <= 36) {
      this.homeSpawned = true;
      const kinds: HomeCave['kind'][] = ['coral', 'kelp', 'palace'];
      this.homeCave = {
        x: this.width + 260,
        y: this.floorY - 90,
        width: 260,
        height: 225,
        kind: kinds[this.zoneIndex] ?? 'coral',
        reunionActive: false,
      };
      // Celebratory banner announcing Home is ahead!
      this.zoneBannerText = `${currentZone.homeName} Ahead!`;
      this.zoneBannerTimer = 2.6;
    }

    this.updateEnvironment(dt, this.currentSpeed);
    this.updateShark(dt);
    this.updateSpawners(dt, remainingToHome);
    this.updateFish(dt);
    this.updatePowerUps(dt);
    this.updateHazards(dt);
    this.updateHomeCave(dt);
    this.checkCollisions();
    this.updateParticles(dt);
    this.updateFloatingTexts(dt);
    this.updateCameraEffects(dt);

    // Hunger drain (must keep eating small fish to survive; paused gently during Turbo!)
    const drainMult = this.shark.turboTimer > 0 ? 0.35 : 1.0;
    const hungerDrain = (5.2 + Math.min(3.5, this.distance * 0.0028)) * drainMult;
    this.shark.hunger = Math.max(0, this.shark.hunger - hungerDrain * dt);

    if (this.shark.hunger < 28 && this.shark.hunger > 0) {
      this.lowHungerPulse = 0.5 + Math.sin(this.time * 7) * 0.5;
      this.lowHungerBeepTimer -= dt;
      if (this.lowHungerBeepTimer <= 0) {
        this.sound.playLowHungerTick();
        this.lowHungerBeepTimer = 1.15;
      }
    } else {
      this.lowHungerPulse = Math.max(0, this.lowHungerPulse - dt * 3);
    }

    if (this.shark.hunger <= 0) {
      this.triggerGameOver('starved');
    }

    // Combo decay
    if (this.combo > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) {
        this.combo = 0;
      }
    }

    // Throttle HUD React updates to ~20fps for crisp zero-jank performance
    this.hudEmitTimer += dt;
    if (this.hudEmitTimer >= 0.05) {
      this.hudEmitTimer = 0;
      this.emitHud();
    }
  }

  private updateTitleDemo(dt: number): void {
    const demoSpeed = 140;
    this.scrollX += demoSpeed * dt;
    this.updateEnvironment(dt, demoSpeed);

    const midY = this.surfaceY + (this.floorY - this.surfaceY) * 0.48;
    const prevY = this.shark.y;
    this.shark.y = midY + Math.sin(this.time * 1.4) * 58;
    this.shark.angle = Math.max(-0.22, Math.min(0.22, (this.shark.y - prevY) * 0.04));
    this.shark.tailPhase += dt * 7.5;
    this.shark.mouthOpen = Math.max(0, Math.sin(this.time * 1.8) * 0.14);

    // Keep little fish schools cruising in the title backdrop
    this.fishSpawnTimer -= dt;
    if (this.fishSpawnTimer <= 0 && this.fish.length < 14) {
      this.fishSpawnTimer = 2.1;
      const laneY = this.surfaceY + 70 + Math.random() * (this.floorY - this.surfaceY - 140);
      this.spawnFishSchool(this.width + 60, laneY, 3 + Math.floor(Math.random() * 3), Math.random() < 0.45 ? 'reef' : 'minnow');
    }

    for (let i = this.fish.length - 1; i >= 0; i--) {
      const f = this.fish[i];
      f.x -= (demoSpeed * 0.75 + f.vx) * dt;
      f.y = f.baseY + Math.sin(this.time * f.freq + f.phase) * f.amp;
      if (f.x < -80) this.fish.splice(i, 1);
    }

    // Gentle bubble trail behind shark
    if (Math.random() < dt * 7) {
      this.particles.push({
        x: this.shark.x - this.shark.length * 0.45,
        y: this.shark.y + (Math.random() - 0.5) * 16,
        vx: -60 - Math.random() * 40,
        vy: -18 - Math.random() * 24,
        size: 2.5 + Math.random() * 3.5,
        life: 0.75,
        maxLife: 0.75,
        color: 'rgba(220, 248, 255, 0.7)',
        kind: 'bubble',
      });
    }
    this.updateParticles(dt);
  }

  private getZoneIndexForDistance(dist: number): number {
    let idx = 0;
    for (let i = 0; i < ZONES.length; i++) {
      if (dist >= ZONES[i].minDistance) idx = i;
    }
    return idx;
  }

  private updateEnvironment(dt: number, speed: number): void {
    for (let i = 0; i < this.bubbles.length; i++) {
      const b = this.bubbles[i];
      b.y -= b.speed * dt;
      b.x -= speed * 0.12 * dt;
      if (b.y < this.surfaceY + 4 || b.x < -20) {
        b.y = this.floorY + 12 + Math.random() * 30;
        b.x = Math.random() * (this.width + 120);
      }
    }

    for (let i = 0; i < this.kelp.length; i++) {
      const k = this.kelp[i];
      k.x -= speed * 0.55 * dt;
      if (k.x < -120) {
        k.x = this.width + 80 + Math.random() * 140;
        k.height = 90 + Math.random() * 140;
      }
    }

    for (let i = 0; i < this.corals.length; i++) {
      const c = this.corals[i];
      c.x -= speed * 0.86 * dt;
      if (c.x < -100) {
        c.x = this.width + 60 + Math.random() * 140;
      }
    }

    for (let i = 0; i < this.distantFish.length; i++) {
      const df = this.distantFish[i];
      df.x -= (df.speed + speed * 0.18) * dt;
      if (df.x < -40) {
        df.x = this.width + 40 + Math.random() * 80;
        df.y = this.surfaceY + 45 + Math.random() * (this.floorY - this.surfaceY - 110);
      }
    }
  }

  private updateShark(dt: number): void {
    const s = this.shark;
    const up = this.keys.has('arrowup') || this.keys.has('w');
    const down = this.keys.has('arrowdown') || this.keys.has('s');

    const moveForce = 1850;
    const maxVy = 460;

    if (up && !down) {
      s.vy -= moveForce * dt;
    } else if (down && !up) {
      s.vy += moveForce * dt;
    } else if (this.pointerActive) {
      const desiredY = Math.max(this.surfaceY + 12, Math.min(this.floorY - 22, this.pointerY));
      const diff = desiredY - s.y;
      s.vy = Math.max(-maxVy * 1.15, Math.min(maxVy * 1.15, diff * 9.5));
    } else {
      // Smooth hydrodynamic damping
      s.vy *= Math.pow(0.035, dt);
    }

    s.vy = Math.max(-maxVy * 1.15, Math.min(maxVy * 1.15, s.vy));
    s.y += s.vy * dt;

    // Surface splash feedback when breaching near the top!
    const topBound = this.surfaceY + 12;
    const botBound = this.floorY - 24;
    if (s.y <= topBound) {
      if (!s.breached && s.vy < -65) {
        this.sound.playSplash();
        this.spawnSplash(s.x + 14, this.surfaceY + 2);
      }
      s.breached = true;
      s.y = topBound;
      if (s.vy < 0) s.vy *= 0.25;
    } else {
      s.breached = false;
    }

    if (s.y >= botBound) {
      s.y = botBound;
      if (s.vy > 0) s.vy = 0;
      // Sand kick puff while skimming seabed
      if (Math.random() < dt * 16) {
        this.particles.push({
          x: s.x - 10,
          y: this.floorY + 2,
          vx: -this.currentSpeed * 0.45 - Math.random() * 60,
          vy: -15 - Math.random() * 35,
          size: 2.5 + Math.random() * 3.5,
          life: 0.42,
          maxLife: 0.42,
          color: '#d9be90',
          kind: 'sand',
        });
      }
    }

    // Smooth pitch angle aligned with vertical velocity
    const targetAngle = Math.max(-0.42, Math.min(0.42, s.vy * 0.00085));
    s.angle += (targetAngle - s.angle) * Math.min(1, dt * 12);

    // Subtle forward lunge during Dash or Turbo Boost
    const restX = Math.max(96, Math.min(250, this.width * 0.21));
    const desiredX = s.turboTimer > 0 ? restX + 62 : s.dashTimer > 0 ? restX + 46 : restX;
    s.x += (desiredX - s.x) * Math.min(1, dt * 10);

    // Timers
    s.tailPhase += dt * (s.turboTimer > 0 ? 24 : s.dashTimer > 0 ? 19 : 9.5 + Math.abs(s.vy) * 0.01);
    if (s.chompTimer > 0) s.chompTimer -= dt;
    if (s.invulnTimer > 0) s.invulnTimer = Math.max(0, s.invulnTimer - dt);
    if (s.dashTimer > 0) s.dashTimer = Math.max(0, s.dashTimer - dt);
    if (s.dashCooldown > 0) s.dashCooldown = Math.max(0, s.dashCooldown - dt);
    if (s.turboTimer > 0) {
      s.turboTimer = Math.max(0, s.turboTimer - dt);
      this.dashBurstAlpha = Math.max(this.dashBurstAlpha, 0.72);
    }
    if (s.magnetTimer > 0) s.magnetTimer = Math.max(0, s.magnetTimer - dt);
    if (s.hitFlash > 0) s.hitFlash = Math.max(0, s.hitFlash - dt);
    s.hurtTilt *= Math.pow(0.02, dt);

    // Anticipation jaw opening when prey is right in front of snout
    let nearestPreyDist = 999;
    const snoutX = s.x + s.length * 0.44;
    for (let i = 0; i < this.fish.length; i++) {
      const f = this.fish[i];
      if (f.eaten) continue;
      if (f.x > s.x - 10 && f.x < snoutX + 125) {
        const d = Math.hypot(f.x - snoutX, f.y - s.y);
        if (d < nearestPreyDist) nearestPreyDist = d;
      }
    }
    const desiredMouth =
      s.turboTimer > 0 || s.dashTimer > 0
        ? 0.78
        : nearestPreyDist < 120
        ? Math.min(1, (120 - nearestPreyDist) / 72)
        : 0;
    s.mouthOpen += (desiredMouth - s.mouthOpen) * Math.min(1, dt * 16);

    // Trailing bubbles / golden turbo sparks
    if (Math.random() < dt * (s.turboTimer > 0 ? 44 : s.dashTimer > 0 ? 32 : 8)) {
      this.particles.push({
        x: s.x - s.length * 0.46,
        y: s.y + (Math.random() - 0.5) * (s.turboTimer > 0 ? 28 : 18),
        vx: s.turboTimer > 0 ? -240 - Math.random() * 140 : -80 - Math.random() * 80,
        vy: -14 - Math.random() * 26,
        size: s.turboTimer > 0 ? 3 + Math.random() * 4.5 : 2 + Math.random() * 3.8,
        life: 0.48 + Math.random() * 0.25,
        maxLife: 0.75,
        color: s.turboTimer > 0 ? (Math.random() < 0.5 ? '#fde047' : '#bae6fd') : 'rgba(225, 249, 255, 0.78)',
        kind: s.turboTimer > 0 && Math.random() < 0.5 ? 'spark' : 'bubble',
      });
    }
  }

  private updateSpawners(dt: number, remainingToHome: number): void {
    const waterH = this.floorY - this.surfaceY;
    const nearHome = remainingToHome <= 48;

    // 1. Small Fish (Prey) — generous & fun so shark stays alive with skill
    this.fishSpawnTimer -= dt;
    if (this.fishSpawnTimer <= 0 && remainingToHome > 18) {
      const baseInterval = Math.max(0.95, 1.55 - this.levelDistance * 0.0005);
      this.fishSpawnTimer = baseInterval * (0.82 + Math.random() * 0.36);

      const roll = Math.random();
      const laneY = this.surfaceY + 62 + Math.random() * (waterH - 124);

      if (roll < 0.1) {
        // Rare bonus golden pearl!
        this.spawnSingleFish(this.width + 50, laneY, 'pearl');
      } else if (roll < 0.26) {
        // Zippy ruby tuna pair
        this.spawnSingleFish(this.width + 45, laneY, 'tuna');
        if (Math.random() < 0.55) {
          this.spawnSingleFish(this.width + 110, Math.max(this.surfaceY + 55, Math.min(this.floorY - 60, laneY + (Math.random() - 0.5) * 70)), 'tuna');
        }
      } else if (roll < 0.58) {
        // Colorful reef tang cluster
        this.spawnFishSchool(this.width + 55, laneY, 2 + Math.floor(Math.random() * 3), 'reef');
      } else {
        // School of silver minnows
        this.spawnFishSchool(this.width + 55, laneY, 4 + Math.floor(Math.random() * 3), 'minnow');
      }
    }

    // 2. Hazards (Whales, Hooks, Pufferfish, Jellyfish, Swordfish, Anchors)
    // Pause new hazards right before Home so the ending feels safe & triumphant!
    this.whaleCooldown -= dt;
    this.hookCooldown -= dt;
    this.hazardSpawnTimer -= dt;

    if (!nearHome && this.hazardSpawnTimer <= 0) {
      const minGap = Math.max(0.92, 1.85 - this.distance * 0.0011);
      this.hazardSpawnTimer = minGap * (0.82 + Math.random() * 0.38);

      // Weighted fair hazard picker
      const pool: HazardKind[] = ['puffer', 'jellyfish'];
      if (this.hookCooldown <= 0) {
        pool.push('hook', 'hook');
      }
      if (this.whaleCooldown <= 0 && this.distance > 25) {
        pool.push('whale', 'whale');
        if (this.zoneIndex >= 1) pool.push('orca');
      }
      if (this.distance > 110) {
        pool.push('anchor');
      }
      if (this.zoneIndex >= 1) {
        pool.push('swordfish');
      }
      if (this.zoneIndex >= 2) {
        pool.push('swordfish', 'orca');
      }

      const choice = pool[Math.floor(Math.random() * pool.length)];
      this.spawnHazard(choice);
    }

    // 3. Edible Power-Up Boosters (Turbo Boost, Bubble Shield, Fish Magnet, Heart)
    this.powerUpSpawnTimer -= dt;
    if (this.powerUpSpawnTimer <= 0 && this.powerUps.length < 2) {
      this.powerUpSpawnTimer = 9.0 + Math.random() * 4.5;
      const choices: PowerUpKind[] = ['turbo', 'magnet'];
      if (!this.shark.hasShield) choices.push('shield', 'shield');
      if (this.shark.hearts < this.shark.maxHearts) choices.push('heart', 'heart');
      else choices.push('turbo');
      if (this.shark.hunger < 55) choices.push('magnet');

      const kind = choices[Math.floor(Math.random() * choices.length)];
      const py = this.surfaceY + 75 + Math.random() * Math.max(80, waterH - 150);
      this.powerUps.push({
        id: this.nextEntityId++,
        kind,
        x: this.width + 60,
        y: py,
        baseY: py,
        size: 22,
        phase: Math.random() * Math.PI * 2,
        collected: false,
      });
    }
  }

  private spawnFishSchool(startX: number, centerY: number, count: number, kind: FishKind): void {
    for (let i = 0; i < count; i++) {
      const col = i;
      const rowOffset = (i % 2 === 0 ? 1 : -1) * Math.ceil(i / 2) * 18;
      const y = Math.max(this.surfaceY + 42, Math.min(this.floorY - 46, centerY + rowOffset));
      this.spawnSingleFish(startX + col * 36, y, kind);
    }
  }

  private spawnSingleFish(x: number, y: number, kind: FishKind): void {
    const config: Record<FishKind, { size: number; vx: number; score: number; hunger: number; amp: number; freq: number }> = {
      minnow: { size: 13, vx: 38, score: 10, hunger: 8.5, amp: 10, freq: 3.1 },
      reef: { size: 16.5, vx: 22, score: 20, hunger: 14, amp: 15, freq: 2.3 },
      tuna: { size: 19, vx: 95, score: 40, hunger: 23, amp: 8, freq: 4.0 },
      pearl: { size: 15, vx: 0, score: 65, hunger: 20, amp: 14, freq: 2.2 },
    };
    const cfg = config[kind];
    this.fish.push({
      id: this.nextEntityId++,
      kind,
      x,
      y,
      baseY: y,
      vx: cfg.vx,
      size: cfg.size,
      phase: Math.random() * Math.PI * 2,
      amp: cfg.amp,
      freq: cfg.freq,
      score: cfg.score,
      hunger: cfg.hunger,
      eaten: false,
      scaredTimer: 0,
    });
  }

  private spawnHazard(kind: HazardKind): void {
    const waterH = this.floorY - this.surfaceY;
    const id = this.nextEntityId++;

    // Ensure new hazard picks a reasonable vertical band from previous one
    const pickClearY = (minPad: number, maxPad: number) => {
      let y = this.surfaceY + minPad + Math.random() * (waterH - minPad - maxPad);
      if (Math.abs(y - this.lastHazardY) < 70 && waterH > 260) {
        y = y < this.surfaceY + waterH * 0.5 ? this.floorY - maxPad - 20 : this.surfaceY + minPad + 20;
      }
      this.lastHazardY = y;
      return y;
    };

    if (kind === 'whale' || kind === 'orca') {
      const isOrca = kind === 'orca';
      const w = isOrca ? 210 : 285;
      const ht = isOrca ? 82 : 112;
      // Leave generous swim space above or below
      const y = Math.random() < 0.5
        ? this.surfaceY + ht * 0.72 + 28
        : this.floorY - ht * 0.68 - 22;
      this.lastHazardY = y;
      this.whaleCooldown = isOrca ? 8.5 : 10.5;
      this.sound.playWhaleWarning();

      this.hazards.push({
        id,
        kind,
        x: this.width + w + 140,
        y,
        baseY: y,
        width: w,
        height: ht,
        vx: isOrca ? 120 : 58,
        phase: Math.random() * Math.PI * 2,
        swayAmp: isOrca ? 14 : 10,
        swayFreq: isOrca ? 1.5 : 0.9,
        lineLength: 0,
        bobOffset: 0,
        warned: true,
        warningTimer: 1.5,
        active: true,
        puffScale: 1,
        struck: false,
        baitWiggle: 0,
      });
      return;
    }

    if (kind === 'hook') {
      // Fishing hook drops from the surface with a cork float and wriggling worm
      // Never goes lower than 72% depth so shark can always duck safely beneath!
      const minDepth = 95;
      const maxDepth = Math.max(150, waterH * 0.72);
      const depth = minDepth + Math.random() * (maxDepth - minDepth);
      const y = this.surfaceY + depth;
      this.lastHazardY = y;
      this.hookCooldown = Math.max(1.8, 3.0 - this.distance * 0.0008);

      this.hazards.push({
        id,
        kind: 'hook',
        x: this.width + 90,
        y,
        baseY: y,
        width: 44,
        height: 48,
        vx: -this.currentSpeed * 0.25, // Drifts slightly slower like real fishing lines
        phase: Math.random() * Math.PI * 2,
        swayAmp: this.zoneIndex >= 1 ? 36 : 16,
        swayFreq: this.zoneIndex >= 1 ? 1.9 : 1.1,
        lineLength: depth,
        bobOffset: 0,
        warned: false,
        warningTimer: 0,
        active: true,
        puffScale: 1,
        struck: false,
        baitWiggle: Math.random() * Math.PI * 2,
      });
      return;
    }

    if (kind === 'anchor') {
      const y = this.surfaceY + 130 + Math.random() * (waterH * 0.5);
      this.lastHazardY = y;
      this.hazards.push({
        id,
        kind: 'anchor',
        x: this.width + 90,
        y,
        baseY: y,
        width: 56,
        height: 62,
        vx: -this.currentSpeed * 0.15,
        phase: Math.random() * Math.PI * 2,
        swayAmp: 8,
        swayFreq: 0.9,
        lineLength: y - this.surfaceY,
        bobOffset: 0,
        warned: false,
        warningTimer: 0,
        active: true,
        puffScale: 1,
        struck: false,
        baitWiggle: 0,
      });
      return;
    }

    if (kind === 'swordfish') {
      const y = Math.max(this.surfaceY + 60, Math.min(this.floorY - 70, this.shark.y + (Math.random() - 0.5) * 90));
      this.lastHazardY = y;
      this.sound.playWhaleWarning();
      this.hazards.push({
        id,
        kind: 'swordfish',
        x: this.width + 300,
        y,
        baseY: y,
        width: 118,
        height: 36,
        vx: 310,
        phase: Math.random() * Math.PI * 2,
        swayAmp: 0,
        swayFreq: 0,
        lineLength: 0,
        bobOffset: 0,
        warned: true,
        warningTimer: 1.2,
        active: true,
        puffScale: 1,
        struck: false,
        baitWiggle: 0,
      });
      return;
    }

    if (kind === 'puffer') {
      const y = pickClearY(85, 85);
      this.hazards.push({
        id,
        kind: 'puffer',
        x: this.width + 70,
        y,
        baseY: y,
        width: 58,
        height: 58,
        vx: 15,
        phase: Math.random() * Math.PI * 2,
        swayAmp: 18,
        swayFreq: 1.8,
        lineLength: 0,
        bobOffset: 0,
        warned: false,
        warningTimer: 0,
        active: true,
        puffScale: 0.9,
        struck: false,
        baitWiggle: 0,
      });
      return;
    }

    // Jellyfish
    const y = pickClearY(85, 115);
    this.hazards.push({
      id,
      kind: 'jellyfish',
      x: this.width + 70,
      y,
      baseY: y,
      width: 54,
      height: 82,
      vx: -10,
      phase: Math.random() * Math.PI * 2,
      swayAmp: 42,
      swayFreq: 1.25,
      lineLength: 0,
      bobOffset: 0,
      warned: false,
      warningTimer: 0,
      active: true,
      puffScale: 1,
      struck: false,
      baitWiggle: 0,
    });
  }

  private updateFish(dt: number): void {
    const magnetOn = this.shark.magnetTimer > 0;
    const mouthX = this.shark.x + this.shark.length * 0.34;
    const mouthY = this.shark.y;

    for (let i = this.fish.length - 1; i >= 0; i--) {
      const f = this.fish[i];
      if (f.eaten) {
        this.fish.splice(i, 1);
        continue;
      }

      if (magnetOn) {
        const dx = mouthX - f.x;
        const dy = mouthY - f.y;
        const dist = Math.hypot(dx, dy);
        if (dist < 320 && dist > 1) {
          const pull = Math.min(680, 320 + (320 - dist) * 1.4);
          f.x += (dx / dist) * pull * dt;
          f.baseY += (dy / dist) * pull * dt;
          f.y = f.baseY;
        } else {
          f.x -= (this.currentSpeed + f.vx) * dt;
          f.y = f.baseY + Math.sin(this.time * f.freq + f.phase) * f.amp;
        }
      } else {
        f.x -= (this.currentSpeed + f.vx) * dt;
        f.y = f.baseY + Math.sin(this.time * f.freq + f.phase) * f.amp;
      }

      // Tiny flee wiggle if shark gets very close
      const dx = f.x - this.shark.x;
      if (dx > 0 && dx < 160 && Math.abs(f.y - this.shark.y) < 70) {
        f.scaredTimer = 0.35;
      } else {
        f.scaredTimer = Math.max(0, f.scaredTimer - dt);
      }

      if (f.x < -80) {
        this.fish.splice(i, 1);
      }
    }
  }

  private updatePowerUps(dt: number): void {
    for (let i = this.powerUps.length - 1; i >= 0; i--) {
      const p = this.powerUps[i];
      if (p.collected) {
        this.powerUps.splice(i, 1);
        continue;
      }
      p.x -= this.currentSpeed * 0.88 * dt;
      p.y = p.baseY + Math.sin(this.time * 2.6 + p.phase) * 20;
      if (p.x < -60) {
        this.powerUps.splice(i, 1);
      }
    }
  }

  private updateHazards(dt: number): void {
    for (let i = this.hazards.length - 1; i >= 0; i--) {
      const h = this.hazards[i];
      h.x -= (this.currentSpeed + h.vx) * dt;

      if (h.swayAmp > 0) {
        h.y = h.baseY + Math.sin(this.time * h.swayFreq + h.phase) * h.swayAmp;
      }

      // Clamp hooks/jellyfish nicely inside water bounds
      if (h.kind === 'hook') {
        h.y = Math.max(this.surfaceY + 65, Math.min(this.floorY - 70, h.y));
      } else if (h.kind === 'jellyfish') {
        h.y = Math.max(this.surfaceY + 55, Math.min(this.floorY - 75, h.y));
      }

      if (h.kind === 'puffer') {
        // Rhythmically inflate spikes as shark approaches
        const distX = h.x - this.shark.x;
        const targetPuff = distX > -80 && distX < 340 ? 1.24 : 0.88 + Math.sin(this.time * 2.5 + h.phase) * 0.08;
        h.puffScale += (targetPuff - h.puffScale) * Math.min(1, dt * 6);
      }

      if (h.x < -h.width - 140) {
        this.hazards.splice(i, 1);
      }
    }
  }

  private updateHomeCave(dt: number): void {
    if (!this.homeCave) return;
    this.homeCave.x -= this.currentSpeed * 0.72 * dt;

    // Trigger happy ending family reunion as soon as shark reaches home entrance!
    if (this.homeCave.x <= this.shark.x + 175) {
      this.triggerLevelComplete();
    }
  }

  private triggerLevelComplete(): void {
    if (this.phase !== 'PLAYING' || !this.homeCave) return;
    this.phase = 'LEVEL_COMPLETE';
    this.homeCave.reunionActive = true;
    this.pointerActive = false;
    this.lowHungerPulse = 0;
    this.damageVignette = 0;
    this.zoneBannerText = null;
    this.allLevelsComplete = this.zoneIndex >= ZONES.length - 1;

    const bonus = 300 * ZONES[this.zoneIndex].round;
    this.score += bonus;
    this.shark.hunger = this.shark.maxHunger;
    this.shark.turboTimer = 0;
    this.shark.magnetTimer = 0;
    this.sound.playHappyEnding();

    const finalScore = Math.floor(this.score);
    const finalDist = Math.floor(this.distance);
    this.newRecord = finalScore > this.savedStats.bestScore;
    if (finalScore > this.savedStats.bestScore) {
      this.savedStats.bestScore = finalScore;
    }
    if (finalDist > this.savedStats.bestDistance) {
      this.savedStats.bestDistance = finalDist;
    }
    this.saveStats();

    this.floatingTexts.push({
      x: this.homeCave.x - 40,
      y: this.floorY - 210,
      vy: -32,
      text: `+${bonus} HOME BONUS!`,
      color: '#fde047',
      life: 2.0,
      maxLife: 2.0,
      scale: 1.25,
    });

    for (let i = 0; i < 24; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 70 + Math.random() * 170;
      this.particles.push({
        x: this.homeCave.x - 30,
        y: this.floorY - 95,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 60,
        size: 3.5 + Math.random() * 4.5,
        life: 0.9 + Math.random() * 0.4,
        maxLife: 1.3,
        color: i % 2 === 0 ? '#fde047' : '#fda4af',
        kind: i % 3 === 0 ? 'spark' : 'bubble',
      });
    }

    this.emitHud();
  }

  private checkCollisions(): void {
    const s = this.shark;
    const mouthX = s.x + s.length * 0.32;
    const mouthY = s.y + 2;
    const eatRadius = s.turboTimer > 0 ? 68 : s.dashTimer > 0 ? 52 : 39;

    // 1. Eating small fish & pearls (generous, juicy!)
    for (let i = 0; i < this.fish.length; i++) {
      const f = this.fish[i];
      if (f.eaten) continue;
      const dist = Math.hypot(f.x - mouthX, f.y - mouthY);
      if (dist <= eatRadius + f.size * 0.78) {
        f.eaten = true;
        this.eatFish(f);
      }
    }

    // 1b. Collecting edible Power-Up boosters!
    for (let i = 0; i < this.powerUps.length; i++) {
      const p = this.powerUps[i];
      if (p.collected) continue;
      const dist = Math.hypot(p.x - mouthX, p.y - mouthY);
      if (dist <= eatRadius + p.size * 0.95) {
        p.collected = true;
        this.collectPowerUp(p);
      }
    }

    // 2. Hazard collisions (slightly forgiving hitboxes so dodging feels fair)
    if (s.invulnTimer > 0) return;

    const sx = s.x + 2;
    const sy = s.y;
    const srX = s.length * 0.31;
    const srY = s.height * 0.32;

    for (let i = 0; i < this.hazards.length; i++) {
      const h = this.hazards[i];
      if (h.struck) continue;

      let hit = false;
      if (h.kind === 'hook') {
        // Forgiving hitbox centered right around the sharp metallic hook & bait
        const d = Math.hypot((sx - h.x + 8) / (srX + 14), (sy - (h.y + 4)) / (srY + 18));
        hit = d < 1;
      } else if (h.kind === 'whale' || h.kind === 'orca') {
        // Elliptical body match (no unfair hits on empty corners near tail tips)
        const dx = (sx - h.x) / (h.width * 0.41 + srX * 0.75);
        const dy = (sy - h.y) / (h.height * 0.38 + srY * 0.7);
        hit = dx * dx + dy * dy < 1;
      } else if (h.kind === 'puffer') {
        const pr = h.width * 0.36 * h.puffScale;
        const d = Math.hypot(sx - h.x, sy - h.y);
        hit = d < pr + srY * 0.85;
      } else if (h.kind === 'jellyfish') {
        const dx = (sx - h.x) / (h.width * 0.36 + srX * 0.7);
        const dy = (sy - (h.y + 12)) / (h.height * 0.42 + srY * 0.7);
        hit = dx * dx + dy * dy < 1;
      } else if (h.kind === 'swordfish') {
        const dx = (sx - h.x) / (h.width * 0.44 + srX * 0.7);
        const dy = (sy - h.y) / (h.height * 0.4 + srY * 0.65);
        hit = dx * dx + dy * dy < 1;
      } else if (h.kind === 'anchor') {
        const dx = (sx - h.x) / (h.width * 0.38 + srX * 0.72);
        const dy = (sy - h.y) / (h.height * 0.42 + srY * 0.72);
        hit = dx * dx + dy * dy < 1;
      }

      if (hit) {
        this.handleHazardHit(h);
        break;
      }
    }
  }

  private eatFish(f: Fish): void {
    this.fishEaten += 1;
    this.combo = Math.min(5, this.combo + 1);
    this.comboTimer = 3.2;

    const gained = f.score * this.combo;
    this.score += gained;
    this.shark.hunger = Math.min(this.shark.maxHunger, this.shark.hunger + f.hunger);
    this.shark.chompTimer = 0.18;

    // Bonus dash recharge on Tuna or Pearl
    if (f.kind === 'tuna' || f.kind === 'pearl') {
      this.shark.dashCooldown = Math.max(0, this.shark.dashCooldown - 0.8);
    }

    if (f.kind === 'pearl') {
      this.sound.playPearlBonus();
    } else {
      this.sound.playChomp(this.combo);
    }

    // Scale / sparkle burst
    const color =
      f.kind === 'pearl'
        ? '#ffe07d'
        : f.kind === 'tuna'
        ? '#fb7185'
        : f.kind === 'reef'
        ? '#fbbf24'
        : '#bae6fd';
    for (let i = 0; i < (f.kind === 'pearl' ? 14 : 8); i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 60 + Math.random() * 140;
      this.particles.push({
        x: f.x,
        y: f.y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        size: 2.5 + Math.random() * 3.5,
        life: 0.35 + Math.random() * 0.25,
        maxLife: 0.6,
        color,
        kind: i % 3 === 0 ? 'bubble' : 'scale',
      });
    }

    const label = this.combo > 1 ? `+${gained}  x${this.combo}` : `+${gained}`;
    this.floatingTexts.push({
      x: f.x,
      y: f.y - 16,
      vy: -58,
      text: label,
      color: f.kind === 'pearl' ? '#fde047' : this.combo >= 3 ? '#fcd34d' : '#f8fafc',
      life: 0.78,
      maxLife: 0.78,
      scale: f.kind === 'pearl' ? 1.25 : this.combo >= 3 ? 1.12 : 0.96,
    });
  }

  private collectPowerUp(p: PowerUp): void {
    this.sound.playPowerUp();
    this.shark.chompTimer = 0.2;
    this.score += 75;
    this.shark.hunger = Math.min(this.shark.maxHunger, this.shark.hunger + 16);

    let text = 'BOOST!';
    let color = '#fde047';
    if (p.kind === 'turbo') {
      this.shark.turboTimer = this.shark.turboMax;
      this.shark.dashCooldown = 0;
      this.shakeMag = Math.max(this.shakeMag, 6);
      text = 'TURBO BOOST!';
      color = '#fde047';
    } else if (p.kind === 'shield') {
      this.shark.hasShield = true;
      text = 'SHIELD ON!';
      color = '#7dd3fc';
    } else if (p.kind === 'magnet') {
      this.shark.magnetTimer = this.shark.magnetMax;
      text = 'FISH MAGNET!';
      color = '#6ee7b7';
    } else {
      if (this.shark.hearts < this.shark.maxHearts) {
        this.shark.hearts += 1;
        text = '+1 HEART!';
      } else {
        this.shark.hunger = this.shark.maxHunger;
        this.score += 150;
        text = 'FULL FEAST!';
      }
      color = '#fda4af';
    }

    // Radial ring + sparkle celebration
    this.particles.push({
      x: p.x,
      y: p.y,
      vx: 0,
      vy: 0,
      size: 32,
      life: 0.42,
      maxLife: 0.42,
      color,
      kind: 'ring',
    });
    for (let i = 0; i < 16; i++) {
      const ang = (i / 16) * Math.PI * 2;
      const spd = 80 + Math.random() * 140;
      this.particles.push({
        x: p.x,
        y: p.y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        size: 3 + Math.random() * 4,
        life: 0.48 + Math.random() * 0.2,
        maxLife: 0.68,
        color,
        kind: i % 2 === 0 ? 'spark' : 'bubble',
      });
    }

    this.floatingTexts.push({
      x: this.shark.x,
      y: this.shark.y - 46,
      vy: -54,
      text,
      color,
      life: 1.15,
      maxLife: 1.15,
      scale: 1.25,
    });

    this.emitHud();
  }

  private handleHazardHit(h: Hazard): void {
    h.struck = true;

    // 1. If Turbo Boost is active, blast right past the hazard for bonus points!
    if (this.shark.turboTimer > 0) {
      this.sound.playChomp(5);
      this.score += 50;
      this.shakeMag = Math.max(this.shakeMag, 5);
      this.floatingTexts.push({
        x: h.x,
        y: h.y - 24,
        vy: -52,
        text: '+50 BLAST!',
        color: '#fde047',
        life: 0.72,
        maxLife: 0.72,
        scale: 1.05,
      });
      for (let i = 0; i < 12; i++) {
        const ang = Math.random() * Math.PI * 2;
        this.particles.push({
          x: h.x,
          y: h.y,
          vx: Math.cos(ang) * 180,
          vy: Math.sin(ang) * 180,
          size: 3 + Math.random() * 3.5,
          life: 0.4,
          maxLife: 0.4,
          color: '#fef08a',
          kind: 'spark',
        });
      }
      return;
    }

    // 2. If Bubble Shield is active, pop it and save the shark's Heart!
    if (this.shark.hasShield) {
      this.shark.hasShield = false;
      this.shark.invulnTimer = 1.45;
      this.sound.playShieldBreak();
      this.shakeMag = 8;
      this.particles.push({
        x: this.shark.x,
        y: this.shark.y,
        vx: 0,
        vy: 0,
        size: 56,
        life: 0.42,
        maxLife: 0.42,
        color: '#7dd3fc',
        kind: 'ring',
      });
      for (let i = 0; i < 18; i++) {
        const ang = (i / 18) * Math.PI * 2;
        this.particles.push({
          x: this.shark.x + Math.cos(ang) * 28,
          y: this.shark.y + Math.sin(ang) * 18,
          vx: Math.cos(ang) * 170,
          vy: Math.sin(ang) * 150,
          size: 3.5 + Math.random() * 4,
          life: 0.5,
          maxLife: 0.5,
          color: '#bae6fd',
          kind: 'bubble',
        });
      }
      this.floatingTexts.push({
        x: this.shark.x,
        y: this.shark.y - 46,
        vy: -50,
        text: 'SHIELD SAVED!',
        color: '#7dd3fc',
        life: 0.95,
        maxLife: 0.95,
        scale: 1.15,
      });
      this.emitHud();
      return;
    }

    const metallic = h.kind === 'hook' || h.kind === 'anchor';
    this.sound.playHit(metallic);

    this.shark.hearts = Math.max(0, this.shark.hearts - 1);
    this.shark.invulnTimer = 1.65;
    this.shark.hitFlash = 0.28;
    this.shark.hurtTilt = -0.35;
    this.shark.vy = this.shark.y < h.y ? -220 : 220;
    this.combo = 0;
    this.comboTimer = 0;
    this.damageVignette = 1;
    this.shakeMag = 14;
    this.hitstopTimer = 0.065;

    // Impact ring + spark burst
    this.particles.push({
      x: (this.shark.x + h.x) * 0.5,
      y: (this.shark.y + h.y) * 0.5,
      vx: 0,
      vy: 0,
      size: 26,
      life: 0.36,
      maxLife: 0.36,
      color: '#fca5a5',
      kind: 'ring',
    });
    for (let i = 0; i < 16; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 90 + Math.random() * 200;
      this.particles.push({
        x: this.shark.x + 12,
        y: this.shark.y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        size: 3 + Math.random() * 4,
        life: 0.45 + Math.random() * 0.2,
        maxLife: 0.65,
        color: i % 2 === 0 ? '#fecaca' : '#ffffff',
        kind: 'spark',
      });
    }

    this.floatingTexts.push({
      x: this.shark.x,
      y: this.shark.y - 44,
      vy: -48,
      text: metallic ? 'HOOKED!' : h.kind === 'whale' || h.kind === 'orca' ? 'CRUNCH!' : 'OUCH!',
      color: '#fca5a5',
      life: 0.9,
      maxLife: 0.9,
      scale: 1.18,
    });

    if (this.shark.hearts <= 0) {
      this.triggerGameOver(h.kind);
    } else {
      this.emitHud();
    }
  }

  private triggerGameOver(cause: DeathCause): void {
    this.phase = 'GAME_OVER';
    this.deathCause = cause;
    this.pointerActive = false;
    this.sound.playGameOver();

    const finalScore = Math.floor(this.score);
    const finalDist = Math.floor(this.distance);
    this.newRecord = finalScore > this.savedStats.bestScore;
    if (finalScore > this.savedStats.bestScore) {
      this.savedStats.bestScore = finalScore;
    }
    if (finalDist > this.savedStats.bestDistance) {
      this.savedStats.bestDistance = finalDist;
    }
    this.savedStats.totalFish += this.fishEaten;
    this.saveStats();
    this.emitHud();
  }

  private spawnSplash(x: number, y: number): void {
    for (let i = 0; i < 12; i++) {
      this.particles.push({
        x: x + (Math.random() - 0.5) * 28,
        y,
        vx: -80 + (Math.random() - 0.5) * 160,
        vy: -90 - Math.random() * 140,
        size: 3 + Math.random() * 4,
        life: 0.45 + Math.random() * 0.25,
        maxLife: 0.7,
        color: '#e0f7ff',
        kind: 'splash',
      });
    }
  }

  private updateParticles(dt: number): void {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.kind === 'splash') {
        p.vy += 420 * dt;
      } else if (p.kind === 'bubble') {
        p.vy -= 48 * dt;
      }
    }
  }

  private updateFloatingTexts(dt: number): void {
    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const ft = this.floatingTexts[i];
      ft.life -= dt;
      ft.y += ft.vy * dt;
      ft.vy *= Math.pow(0.25, dt);
      if (ft.life <= 0) {
        this.floatingTexts.splice(i, 1);
      }
    }
  }

  private updateCameraEffects(dt: number): void {
    if (this.shakeMag > 0.2) {
      this.shakeX = (Math.random() - 0.5) * this.shakeMag * 2;
      this.shakeY = (Math.random() - 0.5) * this.shakeMag * 2;
      this.shakeMag *= Math.pow(0.008, dt);
    } else {
      this.shakeMag = 0;
      this.shakeX = 0;
      this.shakeY = 0;
    }

    this.damageVignette = Math.max(0, this.damageVignette - dt * 2.4);
    this.dashBurstAlpha = Math.max(0, this.dashBurstAlpha - dt * 2.6);
  }

  private render(): void {
    this.renderer.render(this.ctx, {
      width: this.width,
      height: this.height,
      surfaceY: this.surfaceY,
      floorY: this.floorY,
      time: this.time,
      scrollX: this.scrollX,
      zoneBlend: this.zoneBlend,
      shark: this.shark,
      fish: this.fish,
      powerUps: this.powerUps,
      hazards: this.hazards,
      homeCave: this.homeCave,
      particles: this.particles,
      floatingTexts: this.floatingTexts,
      bubbles: this.bubbles,
      kelp: this.kelp,
      corals: this.corals,
      distantFish: this.distantFish,
      shakeX: this.shakeX,
      shakeY: this.shakeY,
      damageVignette: this.damageVignette,
      lowHungerPulse: this.lowHungerPulse,
      dashBurstAlpha: this.dashBurstAlpha,
    });
  }

  private emitHud(): void {
    const dashReadyRatio =
      this.shark.dashCooldown <= 0
        ? 1
        : Math.max(0, 1 - this.shark.dashCooldown / this.shark.dashMaxCooldown);
    const currentZone = ZONES[this.zoneIndex];
    const clampedLevelDist = Math.min(currentZone.goalDistance, Math.floor(this.levelDistance));
    const homeProgress = Math.max(0, Math.min(1, this.levelDistance / currentZone.goalDistance));

    this.onHudUpdate({
      phase: this.phase,
      score: Math.floor(this.score),
      bestScore: Math.max(this.savedStats.bestScore, Math.floor(this.score)),
      distance: Math.floor(this.distance),
      levelDistance: clampedLevelDist,
      levelGoal: currentZone.goalDistance,
      homeProgress,
      fishEaten: this.fishEaten,
      hearts: this.shark.hearts,
      maxHearts: this.shark.maxHearts,
      hunger: Math.round(this.shark.hunger),
      combo: this.combo,
      round: currentZone.round,
      zoneName: currentZone.name,
      homeName: currentZone.homeName,
      zoneIndex: this.zoneIndex,
      allLevelsComplete: this.allLevelsComplete,
      dashReadyRatio,
      turboRatio: this.shark.turboTimer / this.shark.turboMax,
      magnetRatio: this.shark.magnetTimer / this.shark.magnetMax,
      hasShield: this.shark.hasShield,
      muted: this.sound.isMuted(),
      deathCause: this.deathCause,
      newRecord: this.newRecord,
      zoneBannerText: this.zoneBannerText,
    });
  }
}
