export type GamePhase = 'TITLE_MENU' | 'PLAYING' | 'PAUSED' | 'LEVEL_COMPLETE' | 'GAME_OVER';

export type FishKind = 'minnow' | 'reef' | 'tuna' | 'pearl';

export type PowerUpKind = 'turbo' | 'shield' | 'magnet' | 'heart';

export type HazardKind =
  | 'whale'
  | 'orca'
  | 'hook'
  | 'puffer'
  | 'jellyfish'
  | 'swordfish'
  | 'anchor';

export type DeathCause =
  | 'starved'
  | 'whale'
  | 'orca'
  | 'hook'
  | 'puffer'
  | 'jellyfish'
  | 'swordfish'
  | 'anchor';

export interface ZoneConfig {
  id: number;
  round: number;
  name: string;
  homeName: string;
  minDistance: number;
  goalDistance: number;
  surfaceColor: string;
  midColor: string;
  deepColor: string;
  rayAlpha: number;
  biolumAlpha: number;
  speedMult: number;
}

export interface HomeCave {
  x: number;
  y: number;
  width: number;
  height: number;
  kind: 'coral' | 'kelp' | 'palace';
  reunionActive: boolean;
}

export interface Shark {
  x: number;
  y: number;
  vy: number;
  targetY: number | null;
  angle: number;
  length: number;
  height: number;
  mouthOpen: number;
  chompTimer: number;
  tailPhase: number;
  invulnTimer: number;
  dashTimer: number;
  dashCooldown: number;
  dashMaxCooldown: number;
  turboTimer: number;
  turboMax: number;
  magnetTimer: number;
  magnetMax: number;
  hasShield: boolean;
  hitFlash: number;
  hurtTilt: number;
  hearts: number;
  maxHearts: number;
  hunger: number;
  maxHunger: number;
  breached: boolean;
}

export interface PowerUp {
  id: number;
  kind: PowerUpKind;
  x: number;
  y: number;
  baseY: number;
  size: number;
  phase: number;
  collected: boolean;
}

export interface Fish {
  id: number;
  kind: FishKind;
  x: number;
  y: number;
  baseY: number;
  vx: number;
  size: number;
  phase: number;
  amp: number;
  freq: number;
  score: number;
  hunger: number;
  eaten: boolean;
  scaredTimer: number;
}

export interface Hazard {
  id: number;
  kind: HazardKind;
  x: number;
  y: number;
  baseY: number;
  width: number;
  height: number;
  vx: number;
  phase: number;
  swayAmp: number;
  swayFreq: number;
  lineLength: number;
  bobOffset: number;
  warned: boolean;
  warningTimer: number;
  active: boolean;
  puffScale: number;
  struck: boolean;
  baitWiggle: number;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  maxLife: number;
  color: string;
  kind: 'bubble' | 'spark' | 'scale' | 'splash' | 'sand' | 'ring';
}

export interface FloatingText {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
  scale: number;
}

export interface BubbleProp {
  x: number;
  y: number;
  radius: number;
  speed: number;
  wobblePhase: number;
  wobbleAmp: number;
  alpha: number;
}

export interface KelpProp {
  x: number;
  height: number;
  blades: number;
  phase: number;
  hueShift: number;
}

export interface CoralProp {
  x: number;
  width: number;
  height: number;
  kind: 'fan' | 'stag' | 'brain' | 'rock';
  color: string;
}

export interface DistantFish {
  x: number;
  y: number;
  size: number;
  speed: number;
  phase: number;
  depth: number;
}

export interface HudSnapshot {
  phase: GamePhase;
  score: number;
  bestScore: number;
  distance: number;
  levelDistance: number;
  levelGoal: number;
  homeProgress: number; // 0..1
  fishEaten: number;
  hearts: number;
  maxHearts: number;
  hunger: number;
  combo: number;
  round: number;
  zoneName: string;
  homeName: string;
  zoneIndex: number;
  allLevelsComplete: boolean;
  dashReadyRatio: number;
  turboRatio: number;
  magnetRatio: number;
  hasShield: boolean;
  muted: boolean;
  deathCause: DeathCause | null;
  newRecord: boolean;
  zoneBannerText: string | null;
}

export interface SavedStats {
  bestScore: number;
  bestDistance: number;
  totalFish: number;
}

export const ZONES: ZoneConfig[] = [
  {
    id: 0,
    round: 1,
    name: 'Sunlit Reef',
    homeName: 'Coral Home',
    minDistance: 0,
    goalDistance: 220,
    surfaceColor: '#1798b5',
    midColor: '#0b6485',
    deepColor: '#053852',
    rayAlpha: 0.22,
    biolumAlpha: 0.0,
    speedMult: 1.0,
  },
  {
    id: 1,
    round: 2,
    name: 'Kelp Current',
    homeName: 'Kelp Sanctuary',
    minDistance: 220,
    goalDistance: 420,
    surfaceColor: '#117d94',
    midColor: '#084b68',
    deepColor: '#04273d',
    rayAlpha: 0.14,
    biolumAlpha: 0.35,
    speedMult: 1.15,
  },
  {
    id: 2,
    round: 3,
    name: 'Deep Trench',
    homeName: 'Pearl Palace',
    minDistance: 640,
    goalDistance: 720,
    surfaceColor: '#0d5675',
    midColor: '#063352',
    deepColor: '#03192b',
    rayAlpha: 0.08,
    biolumAlpha: 0.85,
    speedMult: 1.28,
  },
];

export const DEATH_COPY: Record<DeathCause, { title: string; tip: string }> = {
  starved: {
    title: 'Ran out of food',
    tip: 'Keep eating small fish to keep your hunger bar full.',
  },
  whale: {
    title: 'Hit a giant whale',
    tip: 'Watch the warning fin on the right and swim above or below the whale.',
  },
  orca: {
    title: 'Struck by an orca',
    tip: 'Orcas cruise fast in deeper waters — give them plenty of room.',
  },
  hook: {
    title: 'Caught on a fishing hook',
    tip: 'Watch for swaying lines hanging from the surface and avoid the bait.',
  },
  puffer: {
    title: 'Hit a pufferfish',
    tip: 'Steer around pufferfish before they inflate their spikes.',
  },
  jellyfish: {
    title: 'Stung by a jellyfish',
    tip: 'Watch their glowing bell and long trailing tentacles.',
  },
  swordfish: {
    title: 'Impaled by a swordfish',
    tip: 'Move out of the dashed arrow lane when you see a charge alert.',
  },
  anchor: {
    title: 'Crashed into an anchor',
    tip: 'Heavy iron anchors hang deep — thread through the open water gap.',
  },
};
