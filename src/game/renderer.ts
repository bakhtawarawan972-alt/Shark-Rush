import {
  BubbleProp,
  CoralProp,
  DistantFish,
  Fish,
  FloatingText,
  Hazard,
  HomeCave,
  KelpProp,
  Particle,
  PowerUp,
  Shark,
  ZONES,
} from './types';

export interface RenderState {
  width: number;
  height: number;
  surfaceY: number;
  floorY: number;
  time: number;
  scrollX: number;
  zoneBlend: number; // 0..2 continuous across zones
  shark: Shark;
  fish: Fish[];
  powerUps: PowerUp[];
  hazards: Hazard[];
  homeCave: HomeCave | null;
  particles: Particle[];
  floatingTexts: FloatingText[];
  bubbles: BubbleProp[];
  kelp: KelpProp[];
  corals: CoralProp[];
  distantFish: DistantFish[];
  shakeX: number;
  shakeY: number;
  damageVignette: number;
  lowHungerPulse: number;
  dashBurstAlpha: number;
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const n = parseInt(clean, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function lerpColor(a: string, b: string, t: number): string {
  const [r1, g1, b1] = hexToRgb(a);
  const [r2, g2, b2] = hexToRgb(b);
  const r = Math.round(r1 + (r2 - r1) * t);
  const g = Math.round(g1 + (g2 - g1) * t);
  const bl = Math.round(b1 + (b2 - b1) * t);
  return `rgb(${r}, ${g}, ${bl})`;
}

export class GameRenderer {
  public render(ctx: CanvasRenderingContext2D, state: RenderState): void {
    const { width, height, surfaceY, floorY, time, scrollX, zoneBlend } = state;

    ctx.save();
    ctx.translate(state.shakeX, state.shakeY);

    // 1. Ocean Backdrop Gradient
    this.drawSkyAndOcean(ctx, width, height, surfaceY, floorY, zoneBlend, time);

    // 2. Sunlit caustic shafts
    this.drawSunRays(ctx, width, surfaceY, floorY, zoneBlend, time);

    // 3. Distant silhouette ridges & fish schools
    this.drawDistantReef(ctx, width, floorY, scrollX, zoneBlend);
    this.drawDistantFish(ctx, state.distantFish, time);

    // 4. Ambient rising bubbles & deep bioluminescent motes
    this.drawAmbientBubbles(ctx, state.bubbles, time, zoneBlend, surfaceY);

    // 5. Back kelp forest
    this.drawKelp(ctx, state.kelp, floorY, time, zoneBlend);

    // 6. Surface water line (drawn behind fishing floats)
    this.drawWaterSurface(ctx, width, surfaceY, time, scrollX);

    // 7. Incoming hazard lane warnings (behind hazards)
    this.drawHazardWarnings(ctx, state.hazards, width, time);

    // 8. Prey (Small Fish & Pearls)
    for (let i = 0; i < state.fish.length; i++) {
      const f = state.fish[i];
      if (!f.eaten) this.drawFish(ctx, f, time);
    }

    // 8b. Edible Power-Up Boosters
    for (let i = 0; i < state.powerUps.length; i++) {
      const p = state.powerUps[i];
      if (!p.collected) this.drawPowerUp(ctx, p, time);
    }

    // 9. Hazards (Whales, Orcas, Hooks, Jellyfish, Pufferfish, Swordfish, Anchors)
    for (let i = 0; i < state.hazards.length; i++) {
      this.drawHazard(ctx, state.hazards[i], surfaceY, time);
    }

    // 9b. Home Cave Sanctuary & Waiting Shark Family (end of every level!)
    if (state.homeCave) {
      this.drawHomeCave(ctx, state.homeCave, floorY, time);
    }

    // 10. Player Shark
    this.drawShark(ctx, state.shark, time);

    // 10b. Floating hearts above family cave during reunion!
    if (state.homeCave && state.homeCave.reunionActive) {
      this.drawReunionHearts(ctx, state.homeCave, time);
    }

    // 11. Sandy Seabed & Corals
    this.drawSeabed(ctx, width, height, floorY, scrollX, state.corals, zoneBlend);

    // 12. Particles
    this.drawParticles(ctx, state.particles);

    // 13. Floating score popups
    this.drawFloatingTexts(ctx, state.floatingTexts);

    // 14. Screen-space feedback vignettes
    this.drawOverlays(ctx, width, height, state);

    ctx.restore();
  }

  private sampleZoneColors(zoneBlend: number) {
    const idx = Math.min(Math.floor(zoneBlend), ZONES.length - 2);
    const t = Math.max(0, Math.min(1, zoneBlend - idx));
    const a = ZONES[idx];
    const b = ZONES[idx + 1];
    return {
      surface: lerpColor(a.surfaceColor, b.surfaceColor, t),
      mid: lerpColor(a.midColor, b.midColor, t),
      deep: lerpColor(a.deepColor, b.deepColor, t),
      rayAlpha: a.rayAlpha + (b.rayAlpha - a.rayAlpha) * t,
      biolumAlpha: a.biolumAlpha + (b.biolumAlpha - a.biolumAlpha) * t,
    };
  }

  private drawSkyAndOcean(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    surfaceY: number,
    _floorY: number,
    zoneBlend: number,
    time: number
  ): void {
    const colors = this.sampleZoneColors(zoneBlend);

    // Above-water sunlit sky band (warm coastal morning horizon)
    const skyGrad = ctx.createLinearGradient(0, 0, 0, surfaceY + 14);
    const dusk = Math.min(1, zoneBlend * 0.45);
    skyGrad.addColorStop(0, lerpColor('#9ae3f5', '#2a5a75', dusk));
    skyGrad.addColorStop(1, lerpColor('#def8ff', '#5c9eb5', dusk));
    ctx.fillStyle = skyGrad;
    ctx.fillRect(-20, -20, width + 40, surfaceY + 40);

    // Soft sun disc above surface
    const sunX = width * 0.72;
    const sunY = surfaceY * 0.42;
    const sunGlow = ctx.createRadialGradient(sunX, sunY, 6, sunX, sunY, 140);
    sunGlow.addColorStop(0, `rgba(255, 250, 224, ${0.85 - dusk * 0.4})`);
    sunGlow.addColorStop(0.35, `rgba(255, 238, 175, ${0.28 - dusk * 0.14})`);
    sunGlow.addColorStop(1, 'rgba(255, 238, 175, 0)');
    ctx.fillStyle = sunGlow;
    ctx.beginPath();
    ctx.arc(sunX, sunY, 140, 0, Math.PI * 2);
    ctx.fill();

    // Gentle distant cloud wisps
    ctx.fillStyle = `rgba(255, 255, 255, ${0.32 - dusk * 0.14})`;
    for (let i = 0; i < 4; i++) {
      const cx = ((i * width * 0.31 - time * 8) % (width + 240) + (width + 240)) % (width + 240) - 120;
      const cy = surfaceY * (0.28 + (i % 2) * 0.24);
      ctx.beginPath();
      ctx.ellipse(cx, cy, 56 + i * 8, 10, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Underwater gradient
    const waterGrad = ctx.createLinearGradient(0, surfaceY, 0, height);
    waterGrad.addColorStop(0, colors.surface);
    waterGrad.addColorStop(0.45, colors.mid);
    waterGrad.addColorStop(1, colors.deep);
    ctx.fillStyle = waterGrad;
    ctx.fillRect(-20, surfaceY, width + 40, height - surfaceY + 40);
  }

  private drawSunRays(
    ctx: CanvasRenderingContext2D,
    width: number,
    surfaceY: number,
    floorY: number,
    zoneBlend: number,
    time: number
  ): void {
    const colors = this.sampleZoneColors(zoneBlend);
    const rayCount = 7;
    ctx.save();
    for (let i = 0; i < rayCount; i++) {
      const baseX = (i / (rayCount - 1)) * width * 1.15 - width * 0.08;
      const sway = Math.sin(time * 0.45 + i * 1.7) * 34;
      const topW = 48 + (i % 3) * 28;
      const botW = topW * 2.5;
      const x1 = baseX + sway;
      const x2 = x1 + topW;
      const bx1 = x1 - 110;
      const bx2 = bx1 + botW;

      const grad = ctx.createLinearGradient(x1, surfaceY, bx1 + botW * 0.4, floorY);
      const pulse = 0.72 + Math.sin(time * 0.9 + i * 2.1) * 0.28;
      const alpha = colors.rayAlpha * pulse;
      grad.addColorStop(0, `rgba(195, 248, 255, ${alpha})`);
      grad.addColorStop(0.65, `rgba(130, 224, 242, ${alpha * 0.35})`);
      grad.addColorStop(1, 'rgba(130, 224, 242, 0)');

      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(x1, surfaceY);
      ctx.lineTo(x2, surfaceY);
      ctx.lineTo(bx2, floorY + 20);
      ctx.lineTo(bx1, floorY + 20);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  private drawDistantReef(
    ctx: CanvasRenderingContext2D,
    width: number,
    floorY: number,
    scrollX: number,
    zoneBlend: number
  ): void {
    const dusk = Math.min(1, zoneBlend * 0.5);

    // Far ridge
    ctx.fillStyle = lerpColor('rgba(7, 66, 92, 0.45)', 'rgba(3, 28, 46, 0.65)', dusk);
    ctx.beginPath();
    ctx.moveTo(-20, floorY + 20);
    const step = 48;
    for (let x = -20; x <= width + step; x += step) {
      const worldX = x + scrollX * 0.14;
      const h =
        46 +
        Math.sin(worldX * 0.0045) * 28 +
        Math.sin(worldX * 0.011 + 1.3) * 18 +
        Math.cos(worldX * 0.0022) * 14;
      ctx.lineTo(x, floorY - h);
    }
    ctx.lineTo(width + step, floorY + 20);
    ctx.closePath();
    ctx.fill();

    // Mid reef silhouette
    ctx.fillStyle = lerpColor('rgba(5, 50, 74, 0.55)', 'rgba(2, 20, 34, 0.72)', dusk);
    ctx.beginPath();
    ctx.moveTo(-20, floorY + 20);
    for (let x = -20; x <= width + step; x += 38) {
      const worldX = x + scrollX * 0.28;
      const h =
        24 +
        Math.sin(worldX * 0.008 + 2.4) * 16 +
        Math.cos(worldX * 0.019) * 12;
      ctx.lineTo(x, floorY - h);
    }
    ctx.lineTo(width + step, floorY + 20);
    ctx.closePath();
    ctx.fill();
  }

  private drawDistantFish(ctx: CanvasRenderingContext2D, list: DistantFish[], time: number): void {
    ctx.save();
    for (let i = 0; i < list.length; i++) {
      const df = list[i];
      const y = df.y + Math.sin(time * 1.4 + df.phase) * 6;
      const alpha = 0.16 + df.depth * 0.1;
      ctx.fillStyle = `rgba(170, 232, 245, ${alpha})`;
      ctx.beginPath();
      ctx.ellipse(df.x, y, df.size, df.size * 0.42, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(df.x + df.size * 0.85, y);
      ctx.lineTo(df.x + df.size * 1.4, y - df.size * 0.38);
      ctx.lineTo(df.x + df.size * 1.4, y + df.size * 0.38);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  private drawAmbientBubbles(
    ctx: CanvasRenderingContext2D,
    bubbles: BubbleProp[],
    time: number,
    zoneBlend: number,
    surfaceY: number
  ): void {
    const colors = this.sampleZoneColors(zoneBlend);
    ctx.save();
    for (let i = 0; i < bubbles.length; i++) {
      const b = bubbles[i];
      if (b.y < surfaceY + 4) continue;
      const bx = b.x + Math.sin(time * 1.8 + b.wobblePhase) * b.wobbleAmp;

      if (colors.biolumAlpha > 0.2 && i % 3 === 0) {
        // Subtle deep-sea glowing speck
        ctx.fillStyle = `rgba(116, 240, 255, ${b.alpha * colors.biolumAlpha * 0.9})`;
        ctx.beginPath();
        ctx.arc(bx, b.y, b.radius * 0.72, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.strokeStyle = `rgba(215, 248, 255, ${b.alpha})`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(bx, b.y, b.radius, 0, Math.PI * 2);
        ctx.stroke();

        ctx.fillStyle = `rgba(255, 255, 255, ${b.alpha * 0.7})`;
        ctx.beginPath();
        ctx.arc(bx - b.radius * 0.3, b.y - b.radius * 0.3, Math.max(0.7, b.radius * 0.26), 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  private drawKelp(
    ctx: CanvasRenderingContext2D,
    kelpList: KelpProp[],
    floorY: number,
    time: number,
    zoneBlend: number
  ): void {
    const darkness = Math.min(1, zoneBlend * 0.45);
    ctx.save();
    for (let i = 0; i < kelpList.length; i++) {
      const k = kelpList[i];
      const baseColor = lerpColor('#116a5e', '#0a3f46', darkness);
      const leafColor = lerpColor('#1a8d75', '#0f5c5c', darkness);

      for (let b = 0; b < k.blades; b++) {
        const offsetX = (b - (k.blades - 1) / 2) * 11;
        const h = k.height * (0.78 + (b % 2) * 0.24);
        const sway1 = Math.sin(time * 1.6 + k.phase + b * 0.9) * 14;
        const sway2 = Math.sin(time * 1.6 + k.phase + b * 0.9 - 1.1) * 26;

        ctx.strokeStyle = b % 2 === 0 ? baseColor : leafColor;
        ctx.lineWidth = 5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(k.x + offsetX, floorY + 8);
        ctx.bezierCurveTo(
          k.x + offsetX + sway1,
          floorY - h * 0.38,
          k.x + offsetX + sway2 * 0.7,
          floorY - h * 0.72,
          k.x + offsetX + sway2,
          floorY - h
        );
        ctx.stroke();

        // Small kelp leaves
        ctx.fillStyle = leafColor;
        for (let l = 1; l <= 3; l++) {
          const t = l * 0.25;
          const lx = k.x + offsetX + sway1 * t + (l % 2 === 0 ? 7 : -7);
          const ly = floorY - h * t;
          ctx.beginPath();
          ctx.ellipse(lx, ly, 8, 3.5, (l % 2 === 0 ? -0.5 : 0.5) + sway1 * 0.015, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
    ctx.restore();
  }

  private drawWaterSurface(
    ctx: CanvasRenderingContext2D,
    width: number,
    surfaceY: number,
    time: number,
    scrollX: number
  ): void {
    ctx.save();
    // Bright refracted underside band
    ctx.beginPath();
    ctx.moveTo(-20, surfaceY - 12);
    for (let x = -20; x <= width + 32; x += 24) {
      const wave =
        Math.sin((x + scrollX * 0.65) * 0.018 + time * 2.4) * 4.5 +
        Math.cos((x - scrollX * 0.25) * 0.032 + time * 1.6) * 2.5;
      ctx.lineTo(x, surfaceY + wave);
    }
    ctx.lineTo(width + 32, surfaceY - 12);
    ctx.closePath();
    ctx.fillStyle = 'rgba(215, 250, 255, 0.25)';
    ctx.fill();

    // Crisp foam crest line
    ctx.beginPath();
    for (let x = -20; x <= width + 32; x += 20) {
      const wave =
        Math.sin((x + scrollX * 0.65) * 0.018 + time * 2.4) * 4.5 +
        Math.cos((x - scrollX * 0.25) * 0.032 + time * 1.6) * 2.5;
      if (x === -20) ctx.moveTo(x, surfaceY + wave);
      else ctx.lineTo(x, surfaceY + wave);
    }
    ctx.strokeStyle = 'rgba(235, 253, 255, 0.85)';
    ctx.lineWidth = 3;
    ctx.stroke();

    // Secondary shimmer line just underneath
    ctx.beginPath();
    for (let x = -20; x <= width + 32; x += 24) {
      const wave = Math.sin((x + scrollX * 0.5) * 0.02 + time * 2.0 + 0.9) * 3.5;
      if (x === -20) ctx.moveTo(x, surfaceY + 7 + wave);
      else ctx.lineTo(x, surfaceY + 7 + wave);
    }
    ctx.strokeStyle = 'rgba(145, 238, 252, 0.35)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
  }

  private drawSeabed(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    floorY: number,
    scrollX: number,
    corals: CoralProp[],
    zoneBlend: number
  ): void {
    const dusk = Math.min(1, zoneBlend * 0.55);

    // Back sandy ridge
    ctx.fillStyle = lerpColor('#b99764', '#384654', dusk);
    ctx.beginPath();
    ctx.moveTo(-20, height + 20);
    for (let x = -20; x <= width + 40; x += 32) {
      const wx = x + scrollX * 0.82;
      const y = floorY - 5 + Math.sin(wx * 0.012) * 5 + Math.cos(wx * 0.028) * 3;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(width + 40, height + 20);
    ctx.closePath();
    ctx.fill();

    // Coral decorations resting on seabed
    for (let i = 0; i < corals.length; i++) {
      const c = corals[i];
      this.drawCoral(ctx, c, floorY, dusk);
    }

    // Foreground sand dune gradient
    const sandGrad = ctx.createLinearGradient(0, floorY, 0, height);
    sandGrad.addColorStop(0, lerpColor('#d4b483', '#495a69', dusk));
    sandGrad.addColorStop(0.55, lerpColor('#9b7a4f', '#2c3947', dusk));
    sandGrad.addColorStop(1, lerpColor('#63492c', '#18232f', dusk));
    ctx.fillStyle = sandGrad;
    ctx.beginPath();
    ctx.moveTo(-20, height + 20);
    for (let x = -20; x <= width + 40; x += 28) {
      const wx = x + scrollX;
      const y = floorY + 2 + Math.sin(wx * 0.015 + 1.1) * 4 + Math.cos(wx * 0.036) * 2.2;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(width + 40, height + 20);
    ctx.closePath();
    ctx.fill();

    // Subtle sand ripples / pebbles
    ctx.fillStyle = lerpColor('rgba(255, 236, 198, 0.25)', 'rgba(130, 165, 195, 0.14)', dusk);
    const pebbleSpacing = 64;
    const offset = ((scrollX % pebbleSpacing) + pebbleSpacing) % pebbleSpacing;
    for (let x = -offset; x < width + pebbleSpacing; x += pebbleSpacing) {
      ctx.beginPath();
      ctx.ellipse(x + 20, floorY + 18, 12, 3, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(x + 48, floorY + 28, 7, 2.2, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  private drawCoral(
    ctx: CanvasRenderingContext2D,
    coral: CoralProp,
    floorY: number,
    dusk: number
  ): void {
    ctx.save();
    ctx.translate(coral.x, floorY + 4);
    ctx.globalAlpha = 0.85 - dusk * 0.25;
    ctx.fillStyle = coral.color;

    if (coral.kind === 'rock') {
      ctx.fillStyle = lerpColor('#5c6f7a', '#243442', dusk);
      ctx.beginPath();
      ctx.ellipse(0, -coral.height * 0.35, coral.width * 0.55, coral.height * 0.5, 0, Math.PI, 0);
      ctx.lineTo(coral.width * 0.55, 6);
      ctx.lineTo(-coral.width * 0.55, 6);
      ctx.closePath();
      ctx.fill();
    } else if (coral.kind === 'brain') {
      ctx.beginPath();
      ctx.arc(0, -coral.height * 0.22, coral.width * 0.42, Math.PI, 0);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.22)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(-coral.width * 0.14, -coral.height * 0.45, coral.width * 0.12, 0.2, 2.9);
      ctx.stroke();
    } else if (coral.kind === 'fan') {
      for (let i = -2; i <= 2; i++) {
        ctx.save();
        ctx.rotate(i * 0.24);
        ctx.beginPath();
        ctx.ellipse(0, -coral.height * 0.55, 5, coral.height * 0.5, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    } else {
      // Staghorn coral
      ctx.strokeStyle = coral.color;
      ctx.lineWidth = 6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(0, 2);
      ctx.lineTo(0, -coral.height * 0.6);
      ctx.lineTo(-coral.width * 0.34, -coral.height * 0.95);
      ctx.moveTo(0, -coral.height * 0.55);
      ctx.lineTo(coral.width * 0.32, -coral.height * 0.9);
      ctx.moveTo(0, -coral.height * 0.6);
      ctx.lineTo(coral.width * 0.06, -coral.height);
      ctx.stroke();
    }

    ctx.restore();
  }

  private drawHazardWarnings(
    ctx: CanvasRenderingContext2D,
    hazards: Hazard[],
    width: number,
    time: number
  ): void {
    ctx.save();
    for (let i = 0; i < hazards.length; i++) {
      const h = hazards[i];
      if (!h.warned || h.x <= width - 10) continue;

      const blink = 0.55 + Math.sin(time * 16) * 0.45;
      if (h.kind === 'swordfish') {
        // Dashed attack lane line
        ctx.save();
        ctx.strokeStyle = `rgba(255, 112, 67, ${0.42 * blink})`;
        ctx.lineWidth = 2;
        ctx.setLineDash([10, 8]);
        ctx.beginPath();
        ctx.moveTo(width - 42, h.y);
        ctx.lineTo(width * 0.28, h.y);
        ctx.stroke();
        ctx.restore();
      }

      // Clean warning marker badge at right edge
      const mx = width - 30;
      const my = Math.max(84, h.y);
      const isBig = h.kind === 'whale' || h.kind === 'orca';
      const badgeColor =
        h.kind === 'swordfish' ? '#ff7043' : isBig ? '#f59e0b' : '#ef4444';

      ctx.save();
      ctx.translate(mx, my);
      ctx.fillStyle = `rgba(10, 26, 40, ${0.78})`;
      ctx.strokeStyle = badgeColor;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, isBig ? 17 : 14, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = badgeColor;
      ctx.globalAlpha = blink;
      ctx.font = `700 ${isBig ? 17 : 15}px Outfit, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('!', 0, 1);
      ctx.restore();
    }
    ctx.restore();
  }

  private drawFish(ctx: CanvasRenderingContext2D, fish: Fish, time: number): void {
    ctx.save();
    ctx.translate(fish.x, fish.y);

    if (fish.kind === 'pearl') {
      // Luminous golden pearl bonus pickup
      const pulse = 1 + Math.sin(time * 6 + fish.phase) * 0.1;
      const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, fish.size * 1.9);
      glow.addColorStop(0, 'rgba(255, 240, 168, 0.72)');
      glow.addColorStop(0.5, 'rgba(255, 198, 72, 0.25)');
      glow.addColorStop(1, 'rgba(255, 198, 72, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, 0, fish.size * 1.9 * pulse, 0, Math.PI * 2);
      ctx.fill();

      // Pearl sphere
      const pg = ctx.createRadialGradient(-fish.size * 0.28, -fish.size * 0.28, 1, 0, 0, fish.size * 0.85);
      pg.addColorStop(0, '#fffdf5');
      pg.addColorStop(0.5, '#ffe07d');
      pg.addColorStop(1, '#e6981e');
      ctx.fillStyle = pg;
      ctx.beginPath();
      ctx.arc(0, 0, fish.size * 0.78, 0, Math.PI * 2);
      ctx.fill();

      // Crisp specular highlight
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(-fish.size * 0.28, -fish.size * 0.3, fish.size * 0.22, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      return;
    }

    const r = fish.size;
    const wag = Math.sin(time * (fish.scaredTimer > 0 ? 22 : 12) + fish.phase) * 0.28;

    let bodyColor = '#b8e8ff';
    let topColor = '#56b4d9';
    let finColor = '#e0f7ff';
    let stripe = false;
    let bodyAspect = 0.56;

    if (fish.kind === 'reef') {
      bodyColor = '#ff9838';
      topColor = '#ff5722';
      finColor = '#ffd166';
      stripe = true;
      bodyAspect = 0.68;
    } else if (fish.kind === 'tuna') {
      bodyColor = '#f43f5e';
      topColor = '#9f1239';
      finColor = '#fda4af';
      bodyAspect = 0.48;
    }

    // Subtle shimmer halo so prey pops cleanly against the water
    ctx.fillStyle =
      fish.kind === 'tuna'
        ? 'rgba(255, 160, 175, 0.16)'
        : fish.kind === 'reef'
        ? 'rgba(255, 200, 110, 0.16)'
        : 'rgba(190, 245, 255, 0.14)';
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.4, 0, Math.PI * 2);
    ctx.fill();

    // Animated tail fin (facing left since fish swim left toward/away from shark)
    ctx.save();
    ctx.translate(r * 0.85, 0);
    ctx.rotate(wag);
    ctx.fillStyle = finColor;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(r * 0.72, -r * 0.52);
    ctx.lineTo(r * 0.48, 0);
    ctx.lineTo(r * 0.72, r * 0.52);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Small dorsal fin
    ctx.fillStyle = finColor;
    ctx.beginPath();
    ctx.moveTo(-r * 0.25, -r * bodyAspect * 0.72);
    ctx.lineTo(r * 0.25, -r * bodyAspect * 1.25);
    ctx.lineTo(r * 0.42, -r * bodyAspect * 0.6);
    ctx.closePath();
    ctx.fill();

    // Main body
    const bg = ctx.createLinearGradient(0, -r * bodyAspect, 0, r * bodyAspect);
    bg.addColorStop(0, topColor);
    bg.addColorStop(0.55, bodyColor);
    bg.addColorStop(1, '#fff6e8');
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.ellipse(0, 0, r, r * bodyAspect, 0, 0, Math.PI * 2);
    ctx.fill();

    if (stripe) {
      // Bright tropical reef stripe
      ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
      ctx.fillRect(-r * 0.08, -r * bodyAspect * 0.95, r * 0.22, r * bodyAspect * 1.9);
    }

    // Crisp eye
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(-r * 0.48, -r * 0.12, Math.max(2, r * 0.16), 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(-r * 0.52, -r * 0.16, Math.max(0.8, r * 0.065), 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  private drawHazard(
    ctx: CanvasRenderingContext2D,
    h: Hazard,
    surfaceY: number,
    time: number
  ): void {
    switch (h.kind) {
      case 'whale':
        this.drawWhale(ctx, h, time, false);
        break;
      case 'orca':
        this.drawWhale(ctx, h, time, true);
        break;
      case 'hook':
        this.drawFishingHook(ctx, h, surfaceY, time);
        break;
      case 'puffer':
        this.drawPufferfish(ctx, h, time);
        break;
      case 'jellyfish':
        this.drawJellyfish(ctx, h, time);
        break;
      case 'swordfish':
        this.drawSwordfish(ctx, h, time);
        break;
      case 'anchor':
        this.drawAnchor(ctx, h, surfaceY, time);
        break;
    }
  }

  private drawWhale(
    ctx: CanvasRenderingContext2D,
    h: Hazard,
    time: number,
    isOrca: boolean
  ): void {
    const w = h.width;
    const ht = h.height;
    const fluke = Math.sin(time * (isOrca ? 5.2 : 2.8) + h.phase) * (ht * 0.16);

    ctx.save();
    ctx.translate(h.x, h.y);

    // Subtle dark aura shadow under whale for depth
    ctx.fillStyle = 'rgba(0, 12, 22, 0.22)';
    ctx.beginPath();
    ctx.ellipse(6, 12, w * 0.48, ht * 0.42, 0, 0, Math.PI * 2);
    ctx.fill();

    // Tail fluke (right side, whale swims left)
    ctx.fillStyle = isOrca ? '#0e1726' : '#1e4260';
    ctx.beginPath();
    ctx.moveTo(w * 0.42, 0);
    ctx.quadraticCurveTo(w * 0.56, -ht * 0.08 + fluke, w * 0.64, -ht * 0.46 + fluke);
    ctx.quadraticCurveTo(w * 0.54, -ht * 0.14 + fluke, w * 0.51, fluke * 0.4);
    ctx.quadraticCurveTo(w * 0.54, ht * 0.16 + fluke, w * 0.64, ht * 0.44 + fluke);
    ctx.quadraticCurveTo(w * 0.55, ht * 0.1 + fluke, w * 0.42, 0);
    ctx.fill();

    // Dorsal fin
    ctx.fillStyle = isOrca ? '#0b1220' : '#244e70';
    if (isOrca) {
      // Iconic tall curved orca dorsal fin
      ctx.beginPath();
      ctx.moveTo(-w * 0.02, -ht * 0.36);
      ctx.quadraticCurveTo(w * 0.08, -ht * 0.96, w * 0.14, -ht * 0.92);
      ctx.quadraticCurveTo(w * 0.12, -ht * 0.52, w * 0.15, -ht * 0.34);
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.moveTo(w * 0.12, -ht * 0.34);
      ctx.quadraticCurveTo(w * 0.22, -ht * 0.54, w * 0.26, -ht * 0.28);
      ctx.closePath();
      ctx.fill();
    }

    // Main body shape
    ctx.beginPath();
    ctx.moveTo(-w * 0.5, ht * 0.05);
    ctx.bezierCurveTo(-w * 0.48, -ht * 0.48, -w * 0.1, -ht * 0.54, w * 0.25, -ht * 0.3);
    ctx.bezierCurveTo(w * 0.38, -ht * 0.2, w * 0.46, -ht * 0.08, w * 0.47, 0);
    ctx.bezierCurveTo(w * 0.46, ht * 0.1, w * 0.34, ht * 0.22, w * 0.2, ht * 0.32);
    ctx.bezierCurveTo(-w * 0.14, ht * 0.55, -w * 0.48, ht * 0.44, -w * 0.5, ht * 0.05);
    ctx.closePath();

    const bodyGrad = ctx.createLinearGradient(0, -ht * 0.5, 0, ht * 0.5);
    if (isOrca) {
      bodyGrad.addColorStop(0, '#0f172a');
      bodyGrad.addColorStop(0.55, '#111827');
      bodyGrad.addColorStop(1, '#1e293b');
    } else {
      bodyGrad.addColorStop(0, '#2c5f85');
      bodyGrad.addColorStop(0.52, '#224b6b');
      bodyGrad.addColorStop(1, '#17354d');
    }
    ctx.fillStyle = bodyGrad;
    ctx.fill();

    // Pale belly
    ctx.save();
    ctx.clip();
    if (isOrca) {
      ctx.fillStyle = '#f1f5f9';
      ctx.beginPath();
      ctx.ellipse(-w * 0.12, ht * 0.34, w * 0.34, ht * 0.24, -0.06, 0, Math.PI * 2);
      ctx.fill();
      // White flank saddle patch
      ctx.beginPath();
      ctx.ellipse(w * 0.18, ht * 0.1, w * 0.16, ht * 0.12, -0.35, 0, Math.PI * 2);
      ctx.fill();
      // Iconic white eye patch
      ctx.beginPath();
      ctx.ellipse(-w * 0.28, -ht * 0.08, w * 0.09, ht * 0.075, -0.18, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = '#9ac0d4';
      ctx.beginPath();
      ctx.ellipse(-w * 0.16, ht * 0.34, w * 0.38, ht * 0.26, 0.05, 0, Math.PI * 2);
      ctx.fill();

      // Whale throat grooves
      ctx.strokeStyle = 'rgba(20, 52, 74, 0.55)';
      ctx.lineWidth = 2;
      for (let g = 0; g < 4; g++) {
        ctx.beginPath();
        ctx.moveTo(-w * 0.44, ht * (0.16 + g * 0.07));
        ctx.quadraticCurveTo(-w * 0.18, ht * (0.28 + g * 0.07), -w * 0.02, ht * (0.22 + g * 0.06));
        ctx.stroke();
      }
      // Subtle barnacle spots along nose
      ctx.fillStyle = 'rgba(218, 236, 245, 0.42)';
      ctx.beginPath();
      ctx.arc(-w * 0.36, -ht * 0.18, 3.2, 0, Math.PI * 2);
      ctx.arc(-w * 0.26, -ht * 0.26, 2.5, 0, Math.PI * 2);
      ctx.arc(-w * 0.14, -ht * 0.32, 3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Rim highlight along back for clarity
    ctx.strokeStyle = isOrca ? 'rgba(148, 163, 184, 0.4)' : 'rgba(135, 210, 240, 0.45)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(-w * 0.45, -ht * 0.08);
    ctx.bezierCurveTo(-w * 0.38, -ht * 0.45, -w * 0.06, -ht * 0.5, w * 0.2, -ht * 0.31);
    ctx.stroke();

    // Pectoral flipper
    ctx.fillStyle = isOrca ? '#0b1220' : '#1b3f5b';
    ctx.save();
    ctx.translate(-w * 0.16, ht * 0.22);
    ctx.rotate(Math.sin(time * 2.2 + h.phase) * 0.08);
    ctx.beginPath();
    ctx.ellipse(w * 0.08, ht * 0.16, w * 0.11, ht * 0.08, 0.65, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Mouth line
    ctx.strokeStyle = isOrca ? '#05080f' : '#10283b';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(-w * 0.48, ht * 0.1);
    ctx.quadraticCurveTo(-w * 0.34, ht * 0.14, -w * 0.22, ht * 0.08);
    ctx.stroke();

    // Eye
    ctx.fillStyle = '#090d16';
    ctx.beginPath();
    ctx.arc(-w * 0.35, -ht * 0.02, isOrca ? 4.2 : 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(-w * 0.36, -ht * 0.04, 1.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  private drawFishingHook(
    ctx: CanvasRenderingContext2D,
    h: Hazard,
    surfaceY: number,
    time: number
  ): void {
    const topX = h.x + Math.sin(time * 1.4 + h.phase) * 5;
    const hookX = h.x;
    const hookY = h.y;

    ctx.save();

    // Taut glistening monofilament fishing line from bobber down to hook
    ctx.strokeStyle = 'rgba(220, 245, 255, 0.72)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(topX, surfaceY);
    ctx.quadraticCurveTo((topX + hookX) * 0.5 + 4, (surfaceY + hookY) * 0.5, hookX, hookY - 22);
    ctx.stroke();

    // Subtle danger highlight shimmer on line
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
    ctx.lineWidth = 1;
    ctx.setLineDash([6, 12]);
    ctx.beginPath();
    ctx.moveTo(topX, surfaceY + 8);
    ctx.lineTo(hookX, hookY - 22);
    ctx.stroke();
    ctx.setLineDash([]);

    // Red-and-white cork bobber float at the surface
    const bobY = surfaceY + Math.sin(time * 3.1 + h.phase) * 3;
    ctx.save();
    ctx.translate(topX, bobY);
    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.arc(0, 0, 10, Math.PI, 0);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.arc(0, 0, 10, 0, Math.PI);
    ctx.closePath();
    ctx.fill();
    // Stem
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(0, -10);
    ctx.lineTo(0, -21);
    ctx.stroke();
    ctx.restore();

    // Metallic steel fishing hook (Kanta)
    ctx.save();
    ctx.translate(hookX, hookY);

    // Subtle pulsing amber caution ring around hook
    const pulse = 0.2 + Math.sin(time * 5 + h.phase) * 0.1;
    ctx.fillStyle = `rgba(248, 113, 113, ${pulse})`;
    ctx.beginPath();
    ctx.arc(0, 2, 27, 0, Math.PI * 2);
    ctx.fill();

    // Eye ring at top of hook
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(0, -24, 4.5, 0, Math.PI * 2);
    ctx.stroke();

    // Hook shank & sharp curved barb
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 8.5;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(0, -20);
    ctx.lineTo(0, 6);
    ctx.arc(-10, 6, 10, 0, Math.PI, false);
    ctx.lineTo(-20, -4);
    ctx.stroke();

    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.moveTo(0, -20);
    ctx.lineTo(0, 6);
    ctx.arc(-10, 6, 10, 0, Math.PI, false);
    ctx.lineTo(-20, -4);
    ctx.stroke();

    // Sharp hook point & barb
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.moveTo(-20, -12);
    ctx.lineTo(-25, 0);
    ctx.lineTo(-15, -2);
    ctx.closePath();
    ctx.fill();

    // Wiggling pink bait worm hooked on the curve
    const wig = Math.sin(time * 8 + h.baitWiggle) * 4;
    ctx.strokeStyle = '#fb7185';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-8, 15);
    ctx.bezierCurveTo(-18, 22 + wig, -26, 12 - wig, -32, 18 + wig * 0.7);
    ctx.stroke();
    ctx.strokeStyle = '#fecdd3';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-8, 14);
    ctx.bezierCurveTo(-18, 21 + wig, -26, 11 - wig, -32, 17 + wig * 0.7);
    ctx.stroke();

    ctx.restore();
    ctx.restore();
  }

  private drawPufferfish(ctx: CanvasRenderingContext2D, h: Hazard, time: number): void {
    const r = (h.width * 0.44) * h.puffScale;
    const spikes = 14;

    ctx.save();
    ctx.translate(h.x, h.y);
    ctx.rotate(Math.sin(time * 2.5 + h.phase) * 0.08);

    // Warning glow
    ctx.fillStyle = 'rgba(251, 191, 36, 0.16)';
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.48, 0, Math.PI * 2);
    ctx.fill();

    // Spikes
    ctx.fillStyle = '#fef3c7';
    for (let i = 0; i < spikes; i++) {
      const ang = (i / spikes) * Math.PI * 2;
      const len = r * (0.28 + (h.puffScale - 0.85) * 0.65);
      ctx.save();
      ctx.rotate(ang);
      ctx.beginPath();
      ctx.moveTo(r * 0.82, -3.5);
      ctx.lineTo(r + len, 0);
      ctx.lineTo(r * 0.82, 3.5);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // Body
    const g = ctx.createRadialGradient(-r * 0.25, -r * 0.25, r * 0.1, 0, 0, r);
    g.addColorStop(0, '#fde68a');
    g.addColorStop(0.65, '#d99626');
    g.addColorStop(1, '#7c4a10');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();

    // Spots
    ctx.fillStyle = 'rgba(92, 52, 10, 0.45)';
    ctx.beginPath();
    ctx.arc(-r * 0.1, -r * 0.42, r * 0.14, 0, Math.PI * 2);
    ctx.arc(r * 0.35, -r * 0.15, r * 0.16, 0, Math.PI * 2);
    ctx.arc(r * 0.22, r * 0.35, r * 0.12, 0, Math.PI * 2);
    ctx.fill();

    // Big expressive eye
    ctx.fillStyle = '#fefce8';
    ctx.beginPath();
    ctx.arc(-r * 0.36, -r * 0.18, r * 0.22, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(-r * 0.4, -r * 0.18, r * 0.11, 0, Math.PI * 2);
    ctx.fill();

    // Pursed lips
    ctx.fillStyle = '#fef3c7';
    ctx.beginPath();
    ctx.ellipse(-r * 0.78, r * 0.08, r * 0.12, r * 0.18, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  private drawJellyfish(ctx: CanvasRenderingContext2D, h: Hazard, time: number): void {
    const r = h.width * 0.46;
    const pulse = 1 + Math.sin(time * 4.5 + h.phase) * 0.09;

    ctx.save();
    ctx.translate(h.x, h.y);

    // Translucent glow
    const glow = ctx.createRadialGradient(0, -r * 0.1, 4, 0, 0, r * 2.1);
    glow.addColorStop(0, 'rgba(251, 113, 133, 0.32)');
    glow.addColorStop(1, 'rgba(251, 113, 133, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, 0, r * 2.1, 0, Math.PI * 2);
    ctx.fill();

    // Trailing stinging tentacles
    for (let i = -2; i <= 2; i++) {
      const tx = i * (r * 0.3);
      ctx.strokeStyle = i % 2 === 0 ? 'rgba(253, 164, 175, 0.85)' : 'rgba(251, 146, 60, 0.78)';
      ctx.lineWidth = i === 0 ? 3 : 2.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(tx, r * 0.25);
      const wave1 = Math.sin(time * 5.2 + h.phase + i * 0.8) * 10;
      const wave2 = Math.cos(time * 4.4 + h.phase + i * 0.6) * 13;
      ctx.bezierCurveTo(
        tx + wave1,
        r * 0.9,
        tx - wave2,
        r * 1.45,
        tx + wave1 * 0.7,
        h.height * 0.56
      );
      ctx.stroke();
    }

    // Bell dome
    ctx.save();
    ctx.scale(pulse, 1 / Math.sqrt(pulse));
    const bell = ctx.createRadialGradient(0, -r * 0.35, 3, 0, 0, r * 1.15);
    bell.addColorStop(0, 'rgba(255, 228, 230, 0.94)');
    bell.addColorStop(0.55, 'rgba(244, 63, 94, 0.78)');
    bell.addColorStop(1, 'rgba(190, 24, 93, 0.62)');
    ctx.fillStyle = bell;
    ctx.beginPath();
    ctx.arc(0, r * 0.1, r, Math.PI, 0);
    ctx.bezierCurveTo(r * 0.75, r * 0.38, -r * 0.75, r * 0.38, -r, r * 0.1);
    ctx.closePath();
    ctx.fill();

    // Inner spots
    ctx.fillStyle = 'rgba(255, 241, 242, 0.48)';
    ctx.beginPath();
    ctx.ellipse(-r * 0.28, -r * 0.25, r * 0.22, r * 0.14, -0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.restore();
  }

  private drawSwordfish(ctx: CanvasRenderingContext2D, h: Hazard, time: number): void {
    const w = h.width;
    const ht = h.height;
    const wag = Math.sin(time * 22 + h.phase) * 0.25;

    ctx.save();
    ctx.translate(h.x, h.y);

    // Motion streak behind charging swordfish
    const streak = ctx.createLinearGradient(w * 0.3, 0, w * 1.25, 0);
    streak.addColorStop(0, 'rgba(125, 211, 252, 0.42)');
    streak.addColorStop(1, 'rgba(125, 211, 252, 0)');
    ctx.fillStyle = streak;
    ctx.fillRect(w * 0.3, -ht * 0.32, w * 0.95, ht * 0.64);

    // Tail
    ctx.save();
    ctx.translate(w * 0.38, 0);
    ctx.rotate(wag);
    ctx.fillStyle = '#0c4a6e';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(w * 0.22, -ht * 0.75);
    ctx.lineTo(w * 0.1, 0);
    ctx.lineTo(w * 0.22, ht * 0.75);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Tall sail dorsal fin
    ctx.fillStyle = '#0369a1';
    ctx.beginPath();
    ctx.moveTo(-w * 0.12, -ht * 0.28);
    ctx.quadraticCurveTo(w * 0.04, -ht * 1.15, w * 0.16, -ht * 0.3);
    ctx.closePath();
    ctx.fill();

    // Sharp long sword bill
    ctx.fillStyle = '#cbd5e1';
    ctx.beginPath();
    ctx.moveTo(-w * 0.26, -ht * 0.08);
    ctx.lineTo(-w * 0.72, 0);
    ctx.lineTo(-w * 0.26, ht * 0.08);
    ctx.closePath();
    ctx.fill();

    // Sleek torpedo body
    const bg = ctx.createLinearGradient(0, -ht * 0.4, 0, ht * 0.4);
    bg.addColorStop(0, '#075985');
    bg.addColorStop(0.55, '#38bdf8');
    bg.addColorStop(1, '#f0f9ff');
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.ellipse(w * 0.06, 0, w * 0.36, ht * 0.38, 0, 0, Math.PI * 2);
    ctx.fill();

    // Fierce orange-rimmed eye
    ctx.fillStyle = '#fb923c';
    ctx.beginPath();
    ctx.arc(-w * 0.16, -ht * 0.06, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(-w * 0.17, -ht * 0.06, 2.8, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  private drawAnchor(
    ctx: CanvasRenderingContext2D,
    h: Hazard,
    surfaceY: number,
    time: number
  ): void {
    const sway = Math.sin(time * 1.2 + h.phase) * 0.04;
    ctx.save();
    ctx.translate(h.x, h.y);

    // Linked iron chain reaching up to the surface
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 4;
    const distTop = h.y - surfaceY - 26;
    const linkStep = 14;
    for (let dy = 0; dy < distTop; dy += linkStep) {
      ctx.save();
      ctx.translate(Math.sin(dy * 0.02 + time) * 1.5, -28 - dy);
      ctx.beginPath();
      if ((Math.floor(dy / linkStep) % 2) === 0) {
        ctx.ellipse(0, 0, 4.5, 8, 0, 0, Math.PI * 2);
      } else {
        ctx.moveTo(0, -8);
        ctx.lineTo(0, 8);
      }
      ctx.stroke();
      ctx.restore();
    }

    ctx.rotate(sway);

    // Heavy iron anchor silhouette
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 14;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    this.traceAnchorPath(ctx);
    ctx.stroke();

    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 8;
    this.traceAnchorPath(ctx);
    ctx.stroke();

    // Specular edge
    ctx.strokeStyle = 'rgba(226, 232, 240, 0.45)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-2, -26);
    ctx.lineTo(-2, 26);
    ctx.stroke();

    ctx.restore();
  }

  private traceAnchorPath(ctx: CanvasRenderingContext2D): void {
    ctx.beginPath();
    // Ring
    ctx.arc(0, -30, 8, 0, Math.PI * 2);
    // Shank
    ctx.moveTo(0, -22);
    ctx.lineTo(0, 28);
    // Crossbar
    ctx.moveTo(-20, -10);
    ctx.lineTo(20, -10);
    // Fluke arms
    ctx.moveTo(-28, 12);
    ctx.quadraticCurveTo(-18, 36, 0, 30);
    ctx.quadraticCurveTo(18, 36, 28, 12);
    // Fluke tips
    ctx.moveTo(-28, 12);
    ctx.lineTo(-22, 18);
    ctx.moveTo(28, 12);
    ctx.lineTo(22, 18);
  }

  private drawShark(ctx: CanvasRenderingContext2D, shark: Shark, time: number): void {
    // Blink during invulnerability frames
    if (shark.invulnTimer > 0 && Math.floor(shark.invulnTimer * 16) % 2 === 0) {
      return;
    }

    const len = shark.length;
    const ht = shark.height;
    const tailWag = Math.sin(shark.tailPhase) * (shark.dashTimer > 0 ? 15 : 10);
    const mouthAmt = Math.max(shark.mouthOpen, shark.chompTimer > 0 ? Math.sin((shark.chompTimer / 0.18) * Math.PI) : 0);

    ctx.save();
    ctx.translate(shark.x, shark.y);
    ctx.rotate(shark.angle + shark.hurtTilt);

    // 1. Dash / Turbo speed glow aura
    if (shark.turboTimer > 0) {
      const turboGrad = ctx.createLinearGradient(-len * 1.35, 0, len * 0.65, 0);
      turboGrad.addColorStop(0, 'rgba(251, 191, 36, 0)');
      turboGrad.addColorStop(0.5, 'rgba(251, 191, 36, 0.38)');
      turboGrad.addColorStop(0.85, 'rgba(125, 211, 252, 0.55)');
      turboGrad.addColorStop(1, 'rgba(254, 240, 138, 0.85)');
      ctx.fillStyle = turboGrad;
      ctx.beginPath();
      ctx.ellipse(-len * 0.2, 0, len * 1.05, ht * 0.92, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (shark.dashTimer > 0) {
      const aura = ctx.createLinearGradient(-len * 0.9, 0, len * 0.6, 0);
      aura.addColorStop(0, 'rgba(125, 211, 252, 0)');
      aura.addColorStop(0.65, 'rgba(125, 211, 252, 0.36)');
      aura.addColorStop(1, 'rgba(224, 242, 254, 0.65)');
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.ellipse(-len * 0.08, 0, len * 0.82, ht * 0.78, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Magnet attraction pulse rings near snout
    if (shark.magnetTimer > 0) {
      const pulse = (time * 2.2) % 1;
      const rad = 28 + (1 - pulse) * 76;
      ctx.strokeStyle = `rgba(167, 243, 208, ${pulse * 0.55})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(len * 0.35, 0, rad, -Math.PI * 0.6, Math.PI * 0.6);
      ctx.stroke();
    }

    // Back pectoral fin
    ctx.fillStyle = '#334e68';
    ctx.beginPath();
    ctx.moveTo(-len * 0.06, ht * 0.18);
    ctx.lineTo(-len * 0.2, ht * 0.76);
    ctx.lineTo(len * 0.08, ht * 0.22);
    ctx.closePath();
    ctx.fill();

    // Animated sweeping crescent tail fin
    ctx.fillStyle = '#3b5b78';
    ctx.beginPath();
    ctx.moveTo(-len * 0.38, tailWag * 0.25);
    ctx.quadraticCurveTo(-len * 0.56, -ht * 0.18 + tailWag, -len * 0.66, -ht * 0.82 + tailWag);
    ctx.quadraticCurveTo(-len * 0.54, -ht * 0.2 + tailWag * 0.6, -len * 0.52, tailWag * 0.55);
    ctx.quadraticCurveTo(-len * 0.56, ht * 0.34 + tailWag * 0.7, -len * 0.6, ht * 0.66 + tailWag);
    ctx.quadraticCurveTo(-len * 0.48, ht * 0.22 + tailWag * 0.3, -len * 0.38, tailWag * 0.25);
    ctx.closePath();
    ctx.fill();

    // Iconic tall dorsal fin
    ctx.fillStyle = shark.hitFlash > 0 ? '#f87171' : '#2c4a63';
    ctx.beginPath();
    ctx.moveTo(-len * 0.1, -ht * 0.36);
    ctx.quadraticCurveTo(-len * 0.18, -ht * 1.12, -len * 0.04, -ht * 1.08);
    ctx.quadraticCurveTo(len * 0.06, -ht * 0.68, len * 0.12, -ht * 0.34);
    ctx.closePath();
    ctx.fill();

    // Small rear anal/second dorsal fins
    ctx.fillStyle = '#33536f';
    ctx.beginPath();
    ctx.moveTo(-len * 0.3, -ht * 0.22);
    ctx.lineTo(-len * 0.35, -ht * 0.46);
    ctx.lineTo(-len * 0.22, -ht * 0.24);
    ctx.closePath();
    ctx.fill();

    // Main shark body
    const jawDrop = mouthAmt * ht * 0.34;
    ctx.beginPath();
    ctx.moveTo(len * 0.52, -ht * 0.04); // Snout tip
    ctx.bezierCurveTo(len * 0.34, -ht * 0.44, -len * 0.08, -ht * 0.52, -len * 0.42, tailWag * 0.25 - ht * 0.1);
    ctx.lineTo(-len * 0.42, tailWag * 0.25 + ht * 0.14);
    ctx.bezierCurveTo(-len * 0.1, ht * 0.48, len * 0.14, ht * 0.44, len * 0.28, ht * 0.26 + jawDrop * 0.4);
    // Open lower jaw
    ctx.lineTo(len * 0.42, ht * 0.14 + jawDrop);
    ctx.lineTo(len * 0.24, ht * 0.12);
    ctx.lineTo(len * 0.48, ht * 0.04);
    ctx.closePath();

    const bodyGrad = ctx.createLinearGradient(0, -ht * 0.5, 0, ht * 0.45);
    if (shark.hitFlash > 0) {
      bodyGrad.addColorStop(0, '#fca5a5');
      bodyGrad.addColorStop(0.6, '#ef4444');
      bodyGrad.addColorStop(1, '#fee2e2');
    } else {
      bodyGrad.addColorStop(0, '#365875');
      bodyGrad.addColorStop(0.55, '#5b82a1');
      bodyGrad.addColorStop(0.68, '#e8f1f8');
      bodyGrad.addColorStop(1, '#f8fbff');
    }
    ctx.fillStyle = bodyGrad;
    ctx.fill();

    // Dark mouth interior & crisp white teeth when opening jaw
    if (mouthAmt > 0.08) {
      ctx.fillStyle = '#4c1d24';
      ctx.beginPath();
      ctx.moveTo(len * 0.46, ht * 0.04);
      ctx.lineTo(len * 0.22, ht * 0.12);
      ctx.lineTo(len * 0.4, ht * 0.14 + jawDrop);
      ctx.closePath();
      ctx.fill();

      // Upper teeth
      ctx.fillStyle = '#ffffff';
      for (let t = 0; t < 4; t++) {
        const tx = len * (0.28 + t * 0.045);
        ctx.beginPath();
        ctx.moveTo(tx - 2.5, ht * 0.07);
        ctx.lineTo(tx, ht * 0.16);
        ctx.lineTo(tx + 2.5, ht * 0.06);
        ctx.closePath();
        ctx.fill();
      }
      // Lower teeth
      for (let t = 0; t < 3; t++) {
        const tx = len * (0.27 + t * 0.045);
        const ty = ht * 0.14 + jawDrop * (0.45 + t * 0.22);
        ctx.beginPath();
        ctx.moveTo(tx - 2.2, ty);
        ctx.lineTo(tx, ty - 6);
        ctx.lineTo(tx + 2.2, ty);
        ctx.closePath();
        ctx.fill();
      }
    } else {
      // Closed toothy smirk line
      ctx.strokeStyle = '#1d3549';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(len * 0.45, ht * 0.08);
      ctx.quadraticCurveTo(len * 0.34, ht * 0.15, len * 0.22, ht * 0.11);
      ctx.stroke();
    }

    // Back sheen highlight
    ctx.strokeStyle = 'rgba(205, 238, 255, 0.5)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(len * 0.4, -ht * 0.14);
    ctx.quadraticCurveTo(len * 0.08, -ht * 0.46, -len * 0.22, -ht * 0.28);
    ctx.stroke();

    // Gill slits
    ctx.strokeStyle = 'rgba(28, 52, 74, 0.65)';
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    for (let g = 0; g < 3; g++) {
      const gx = len * (0.08 + g * 0.042);
      ctx.beginPath();
      ctx.moveTo(gx, -ht * 0.08);
      ctx.quadraticCurveTo(gx - 3, ht * 0.04, gx, ht * 0.16);
      ctx.stroke();
    }

    // Front pectoral fin
    ctx.fillStyle = shark.hitFlash > 0 ? '#dc2626' : '#3d6382';
    ctx.save();
    ctx.translate(len * 0.06, ht * 0.24);
    ctx.rotate(Math.sin(time * 5) * 0.08);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(-len * 0.08, ht * 0.35, -len * 0.2, ht * 0.64);
    ctx.quadraticCurveTo(-len * 0.04, ht * 0.42, len * 0.12, ht * 0.06);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Fierce, charismatic shark eye
    ctx.fillStyle = '#090f1a';
    ctx.beginPath();
    ctx.arc(len * 0.31, -ht * 0.1, 4.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(len * 0.32, -ht * 0.12, 1.6, 0, Math.PI * 2);
    ctx.fill();
    // Subtle determined brow ridge
    ctx.strokeStyle = '#1f384d';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(len * 0.25, -ht * 0.19);
    ctx.lineTo(len * 0.37, -ht * 0.14);
    ctx.stroke();

    // Active Bubble Shield sphere wrapping the shark
    if (shark.hasShield) {
      const sPulse = 1 + Math.sin(time * 5.2) * 0.03;
      const shieldGrad = ctx.createRadialGradient(-len * 0.12, -ht * 0.28, 6, 0, 0, len * 0.68);
      shieldGrad.addColorStop(0, 'rgba(224, 247, 255, 0.28)');
      shieldGrad.addColorStop(0.7, 'rgba(56, 189, 248, 0.12)');
      shieldGrad.addColorStop(1, 'rgba(125, 211, 252, 0.45)');
      ctx.fillStyle = shieldGrad;
      ctx.strokeStyle = 'rgba(186, 230, 253, 0.82)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.ellipse(0, 0, len * 0.66 * sPulse, ht * 0.96 * sPulse, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Glint arc
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.68)';
      ctx.lineWidth = 2.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(-len * 0.14, -ht * 0.18, ht * 0.68, Math.PI * 1.15, Math.PI * 1.52);
      ctx.stroke();
    }

    ctx.restore();
  }

  private drawPowerUp(ctx: CanvasRenderingContext2D, p: PowerUp, time: number): void {
    const r = p.size;
    const bob = Math.sin(time * 4.5 + p.phase) * 0.08;

    const palette: Record<
      PowerUp['kind'],
      { glow: string; inner: string; outer: string; stroke: string }
    > = {
      turbo: {
        glow: 'rgba(251, 191, 36, 0.5)',
        inner: '#fef08a',
        outer: '#f59e0b',
        stroke: '#fffbeb',
      },
      shield: {
        glow: 'rgba(56, 189, 248, 0.48)',
        inner: '#e0f2fe',
        outer: '#0284c7',
        stroke: '#f0f9ff',
      },
      magnet: {
        glow: 'rgba(52, 211, 153, 0.48)',
        inner: '#d1fae5',
        outer: '#059669',
        stroke: '#ecfdf5',
      },
      heart: {
        glow: 'rgba(251, 113, 133, 0.52)',
        inner: '#ffe4e6',
        outer: '#e11d48',
        stroke: '#fff1f2',
      },
    };

    const c = palette[p.kind];
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(bob);

    // Outer luminous halo
    const halo = ctx.createRadialGradient(0, 0, r * 0.25, 0, 0, r * 2.15);
    halo.addColorStop(0, c.glow);
    halo.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(0, 0, r * 2.15, 0, Math.PI * 2);
    ctx.fill();

    // Pulsing crisp ring
    const ringScale = 1.05 + Math.sin(time * 5 + p.phase) * 0.1;
    ctx.strokeStyle = c.stroke;
    ctx.globalAlpha = 0.65;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, r * ringScale, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;

    // Core bubble orb
    const grad = ctx.createRadialGradient(-r * 0.25, -r * 0.25, 2, 0, 0, r);
    grad.addColorStop(0, c.inner);
    grad.addColorStop(1, c.outer);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.88, 0, Math.PI * 2);
    ctx.fill();

    // Center glyph
    ctx.fillStyle = '#0f172a';
    if (p.kind === 'turbo') {
      // Lightning bolt
      ctx.fillStyle = '#451a03';
      ctx.beginPath();
      ctx.moveTo(2, -r * 0.5);
      ctx.lineTo(-r * 0.32, r * 0.06);
      ctx.lineTo(0, r * 0.06);
      ctx.lineTo(-2, r * 0.5);
      ctx.lineTo(r * 0.34, -r * 0.06);
      ctx.lineTo(0, -r * 0.06);
      ctx.closePath();
      ctx.fill();
    } else if (p.kind === 'shield') {
      // Shield icon
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.6;
      ctx.fillStyle = 'rgba(255,255,255,0.28)';
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.44);
      ctx.lineTo(r * 0.36, -r * 0.26);
      ctx.lineTo(r * 0.32, r * 0.1);
      ctx.quadraticCurveTo(0, r * 0.48, 0, r * 0.48);
      ctx.quadraticCurveTo(0, r * 0.48, -r * 0.32, r * 0.1);
      ctx.lineTo(-r * 0.36, -r * 0.26);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (p.kind === 'magnet') {
      // U-Magnet
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 3.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-r * 0.28, -r * 0.28);
      ctx.lineTo(-r * 0.28, r * 0.1);
      ctx.arc(0, r * 0.1, r * 0.28, Math.PI, 0, true);
      ctx.lineTo(r * 0.28, -r * 0.28);
      ctx.stroke();
    } else {
      // Heart
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(0, r * 0.38);
      ctx.bezierCurveTo(-r * 0.56, r * 0.06, -r * 0.5, -r * 0.44, 0, -r * 0.16);
      ctx.bezierCurveTo(r * 0.5, -r * 0.44, r * 0.56, r * 0.06, 0, r * 0.38);
      ctx.fill();
    }

    // Specular bubble glint
    ctx.fillStyle = 'rgba(255,255,255,0.65)';
    ctx.beginPath();
    ctx.arc(-r * 0.34, -r * 0.34, r * 0.16, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  private drawHomeCave(
    ctx: CanvasRenderingContext2D,
    cave: HomeCave,
    floorY: number,
    time: number
  ): void {
    const cx = cave.x;
    const w = cave.width;
    const h = cave.height;
    const baseY = floorY + 14;

    const palette =
      cave.kind === 'coral'
        ? {
            rockOuter: '#355c70',
            rockInner: '#213f50',
            trim: '#e07a5f',
            glow: 'rgba(254, 240, 138, 0.42)',
            pearl: '#fef08a',
            label: 'HOME',
          }
        : cave.kind === 'kelp'
        ? {
            rockOuter: '#1c4d52',
            rockInner: '#103036',
            trim: '#34d399',
            glow: 'rgba(110, 231, 183, 0.4)',
            pearl: '#a7f3d0',
            label: 'HOME',
          }
        : {
            rockOuter: '#273a61',
            rockInner: '#15213b',
            trim: '#f59e0b',
            glow: 'rgba(253, 224, 71, 0.48)',
            pearl: '#fde68a',
            label: 'PALACE',
          };

    ctx.save();

    // 1. Warm welcoming beacon light streaming out of cave entrance
    const beacon = ctx.createRadialGradient(cx, baseY - h * 0.4, 24, cx - 90, baseY - h * 0.45, w * 1.45);
    beacon.addColorStop(0, palette.glow);
    beacon.addColorStop(0.55, 'rgba(254, 243, 199, 0.14)');
    beacon.addColorStop(1, 'rgba(254, 243, 199, 0)');
    ctx.fillStyle = beacon;
    ctx.beginPath();
    ctx.arc(cx - 40, baseY - h * 0.45, w * 1.45, 0, Math.PI * 2);
    ctx.fill();

    // 2. Outer rocky sanctuary dome
    ctx.fillStyle = palette.rockOuter;
    ctx.beginPath();
    ctx.moveTo(cx - w * 0.56, baseY);
    ctx.bezierCurveTo(cx - w * 0.62, baseY - h * 0.72, cx - w * 0.28, baseY - h * 1.08, cx + w * 0.18, baseY - h * 1.04);
    ctx.bezierCurveTo(cx + w * 0.65, baseY - h * 0.96, cx + w * 0.76, baseY - h * 0.45, cx + w * 0.72, baseY);
    ctx.closePath();
    ctx.fill();

    // Subtle ridge highlight on dome
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(cx - w * 0.48, baseY - h * 0.42);
    ctx.bezierCurveTo(cx - w * 0.4, baseY - h * 0.85, cx - w * 0.1, baseY - h * 0.98, cx + w * 0.22, baseY - h * 0.96);
    ctx.stroke();

    // 3. Cozy warm glowing interior arch
    ctx.fillStyle = palette.rockInner;
    ctx.beginPath();
    ctx.moveTo(cx - w * 0.34, baseY);
    ctx.bezierCurveTo(cx - w * 0.36, baseY - h * 0.72, cx + w * 0.18, baseY - h * 0.76, cx + w * 0.28, baseY);
    ctx.closePath();
    ctx.fill();

    const innerGlow = ctx.createRadialGradient(cx - 8, baseY - h * 0.3, 10, cx - 8, baseY - h * 0.3, w * 0.42);
    innerGlow.addColorStop(0, 'rgba(254, 240, 138, 0.42)');
    innerGlow.addColorStop(0.65, 'rgba(251, 191, 36, 0.16)');
    innerGlow.addColorStop(1, 'rgba(15, 23, 42, 0)');
    ctx.fillStyle = innerGlow;
    ctx.fill();

    // 4. Decorative glowing string pearls draped over the cave arch
    const pearlCount = 7;
    for (let i = 0; i < pearlCount; i++) {
      const t = i / (pearlCount - 1);
      const ang = Math.PI + t * Math.PI;
      const px = cx - w * 0.03 + Math.cos(ang) * (w * 0.36);
      const py = baseY - h * 0.2 + Math.sin(ang) * (h * 0.56);
      const twinkle = 0.75 + Math.sin(time * 4 + i * 1.1) * 0.25;
      ctx.fillStyle = palette.pearl;
      ctx.globalAlpha = twinkle;
      ctx.beginPath();
      ctx.arc(px, py, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    // 5. Coral / Trim accents crowning the home
    ctx.fillStyle = palette.trim;
    for (let i = -2; i <= 2; i++) {
      ctx.save();
      ctx.translate(cx + i * 26, baseY - h * 0.94 + Math.abs(i) * 8);
      ctx.rotate(i * 0.18);
      ctx.beginPath();
      ctx.ellipse(0, -14, 7, 18, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 6. Clean wooden / shell sign above entrance
    ctx.save();
    ctx.translate(cx - 10, baseY - h * 0.84);
    ctx.fillStyle = 'rgba(7, 25, 38, 0.84)';
    ctx.strokeStyle = palette.pearl;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-48, -14, 96, 28, 8);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fefce8';
    ctx.font = '800 13px Outfit, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(palette.label, 0, 1);
    ctx.restore();

    // 7. Waiting Shark Family inside the warm entrance!
    const bounce = cave.reunionActive ? Math.sin(time * 8) * 9 : Math.sin(time * 2.8) * 5;
    // Partner shark (slightly softer rose-blue tint) facing LEFT toward arriving player shark
    this.drawFamilyShark(ctx, cx + 10, baseY - h * 0.34 + bounce * 0.7, 68, 29, '#6ea1bd', '#f4a2b8', time, 0);
    // Cute Baby Shark 1
    this.drawFamilyShark(
      ctx,
      cx - 34 + (cave.reunionActive ? Math.sin(time * 5) * 14 : 0),
      baseY - h * 0.22 + Math.sin(time * 4.2 + 1) * 7,
      38,
      17,
      '#7dd3fc',
      '#fde68a',
      time,
      1.6
    );
    // Cute Baby Shark 2
    this.drawFamilyShark(
      ctx,
      cx - 14 + (cave.reunionActive ? Math.cos(time * 4.6) * 12 : 0),
      baseY - h * 0.48 + Math.cos(time * 3.8 + 2) * 6,
      32,
      14,
      '#93c5fd',
      '#fbcfe8',
      time,
      3.1
    );

    ctx.restore();
  }

  private drawFamilyShark(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    len: number,
    ht: number,
    topColor: string,
    cheekColor: string,
    time: number,
    phase: number
  ): void {
    const wag = Math.sin(time * 7 + phase) * 5;
    ctx.save();
    ctx.translate(x, y);

    // Tail fin (on right side, facing left to greet player!)
    ctx.fillStyle = topColor;
    ctx.beginPath();
    ctx.moveTo(len * 0.36, 0);
    ctx.lineTo(len * 0.58, -ht * 0.65 + wag);
    ctx.lineTo(len * 0.48, wag * 0.3);
    ctx.lineTo(len * 0.58, ht * 0.62 + wag);
    ctx.closePath();
    ctx.fill();

    // Dorsal fin
    ctx.beginPath();
    ctx.moveTo(-len * 0.08, -ht * 0.35);
    ctx.quadraticCurveTo(len * 0.08, -ht * 0.95, len * 0.16, -ht * 0.32);
    ctx.closePath();
    ctx.fill();

    // Plump friendly body
    const g = ctx.createLinearGradient(0, -ht * 0.5, 0, ht * 0.5);
    g.addColorStop(0, topColor);
    g.addColorStop(0.62, '#e0f2fe');
    g.addColorStop(1, '#ffffff');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(0, 0, len * 0.46, ht * 0.52, 0, 0, Math.PI * 2);
    ctx.fill();

    // Happy smiling mouth
    ctx.strokeStyle = '#1e3a5f';
    ctx.lineWidth = Math.max(1.5, len * 0.032);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(-len * 0.28, ht * 0.04, ht * 0.2, 0.2, 1.35);
    ctx.stroke();

    // Rosy cheek dot
    ctx.fillStyle = cheekColor;
    ctx.globalAlpha = 0.72;
    ctx.beginPath();
    ctx.ellipse(-len * 0.2, ht * 0.12, len * 0.06, ht * 0.11, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;

    // Bright happy eye
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(-len * 0.26, -ht * 0.12, Math.max(2.2, ht * 0.14), 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(-len * 0.28, -ht * 0.16, Math.max(1, ht * 0.06), 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  private drawReunionHearts(ctx: CanvasRenderingContext2D, cave: HomeCave, time: number): void {
    ctx.save();
    for (let i = 0; i < 6; i++) {
      const cycle = (time * 0.8 + i * 0.23) % 1;
      const hx = cave.x - 45 + Math.sin(time * 3 + i * 1.9) * 38 + (i - 2.5) * 14;
      const hy = cave.y - 20 - cycle * 150;
      const alpha = Math.sin(cycle * Math.PI);
      const size = 9 + (i % 3) * 4;

      ctx.save();
      ctx.translate(hx, hy);
      ctx.globalAlpha = alpha * 0.92;
      ctx.fillStyle = i % 2 === 0 ? '#fb7185' : '#fde047';
      ctx.beginPath();
      ctx.moveTo(0, size * 0.45);
      ctx.bezierCurveTo(-size * 0.8, 0, -size * 0.72, -size * 0.65, 0, -size * 0.22);
      ctx.bezierCurveTo(size * 0.72, -size * 0.65, size * 0.8, 0, 0, size * 0.45);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }

  private drawParticles(ctx: CanvasRenderingContext2D, particles: Particle[]): void {
    ctx.save();
    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      const alpha = Math.max(0, p.life / p.maxLife);
      ctx.globalAlpha = alpha;

      if (p.kind === 'bubble') {
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.stroke();
      } else if (p.kind === 'ring') {
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 2.5 * alpha;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (1.8 - alpha * 0.8), 0, Math.PI * 2);
        ctx.stroke();
      } else {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (0.4 + alpha * 0.6), 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  private drawFloatingTexts(ctx: CanvasRenderingContext2D, texts: FloatingText[]): void {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let i = 0; i < texts.length; i++) {
      const ft = texts[i];
      const alpha = Math.max(0, Math.min(1, (ft.life / ft.maxLife) * 1.3));
      ctx.globalAlpha = alpha;
      ctx.font = `800 ${Math.round(18 * ft.scale)}px Outfit, sans-serif`;
      ctx.strokeStyle = 'rgba(3, 20, 32, 0.78)';
      ctx.lineWidth = 4;
      ctx.strokeText(ft.text, ft.x, ft.y);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
    }
    ctx.restore();
  }

  private drawOverlays(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    state: RenderState
  ): void {
    // Red impact flash vignette
    if (state.damageVignette > 0.01) {
      const grad = ctx.createRadialGradient(
        width / 2,
        height / 2,
        Math.min(width, height) * 0.25,
        width / 2,
        height / 2,
        Math.max(width, height) * 0.72
      );
      grad.addColorStop(0, 'rgba(239, 68, 68, 0)');
      grad.addColorStop(1, `rgba(220, 38, 38, ${state.damageVignette * 0.48})`);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, width, height);
    }

    // Subtle amber low-hunger warning border pulse
    if (state.lowHungerPulse > 0.01) {
      const grad = ctx.createRadialGradient(
        width / 2,
        height / 2,
        Math.min(width, height) * 0.34,
        width / 2,
        height / 2,
        Math.max(width, height) * 0.72
      );
      grad.addColorStop(0, 'rgba(245, 158, 11, 0)');
      grad.addColorStop(1, `rgba(245, 158, 11, ${state.lowHungerPulse * 0.28})`);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, width, height);
    }

    // Subtle dash speed radial streak
    if (state.dashBurstAlpha > 0.02) {
      ctx.save();
      ctx.strokeStyle = `rgba(205, 245, 255, ${state.dashBurstAlpha * 0.24})`;
      ctx.lineWidth = 2;
      for (let i = 0; i < 10; i++) {
        const ly = state.surfaceY + ((i * 97 + state.time * 120) % (state.floorY - state.surfaceY));
        const lx = width - ((state.time * 1900 + i * 230) % (width + 200));
        ctx.beginPath();
        ctx.moveTo(lx, ly);
        ctx.lineTo(lx + 90, ly);
        ctx.stroke();
      }
      ctx.restore();
    }
  }
}
