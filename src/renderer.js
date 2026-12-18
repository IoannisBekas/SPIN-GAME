window.Schulte = window.Schulte || {};

(() => {
  'use strict';

  const HIT_FLASH_MS = 350;
  const DIM_FADE_MS = 380;
  const WRONG_FLASH_MS = 420;
  const TARGET_POP_MS = 230;
  const BLOOM_DURATION_MS = 320;
  const FONT_FAMILY = "'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif";

  function easeOutCubic(t) {
    return 1 - Math.pow(1 - t, 3);
  }

  function easeOutBack(t) {
    const c1 = 1.4;
    const c3 = c1 + 1;
    return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
  }

  function clamp01(v) {
    return v < 0 ? 0 : v > 1 ? 1 : v;
  }

  class BoardRenderer {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.layout = {
        size: 420,
        cx: 210,
        cy: 210,
        outerR: 196,
        progressR: 204,
        dr: 30.15,
        centerR: 45.2,
      };
      this.ringCount = 5;
      this.ripples = [];
      this.particles = [];
      this.displayedProgress = 0;
      this.flowGlow = 0;
    }

    setRingCount(count) {
      this.ringCount = count;
      return this.resize();
    }

    resize() {
      const rect = this.canvas.getBoundingClientRect();
      const cssSize = Math.max(180, Math.floor(Math.min(rect.width, rect.height)));
      const dpr = Math.min(window.devicePixelRatio || 1, 3);
      const targetPx = Math.round(cssSize * dpr);

      if (this.canvas.width !== targetPx || this.canvas.height !== targetPx) {
        this.canvas.width = targetPx;
        this.canvas.height = targetPx;
      }

      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // Leave crisp room outside Ring 5 for the precision radial progress arc & flow aura
      const progressR = cssSize * 0.486;
      const outerR = cssSize * 0.464;
      // Center circle takes 1.5 ring-widths, so N rings span N + 1.5 widths
      const dr = outerR / (this.ringCount + 1.5);

      this.layout = {
        size: cssSize,
        cx: cssSize / 2,
        cy: cssSize / 2,
        outerR,
        progressR,
        dr,
        centerR: dr * 1.5,
      };
      return this.layout;
    }

    getCellScreenPos(cell, ringAngles) {
      const { cx, cy, centerR, dr } = this.layout;
      const midR = centerR + (cell.ringIndex + 0.5) * dr;
      const theta = cell.baseAngle + ringAngles[cell.ringIndex];
      return {
        x: cx + midR * Math.cos(theta),
        y: cy + midR * Math.sin(theta),
      };
    }

    clearEffects() {
      this.ripples.length = 0;
      this.particles.length = 0;
    }

    spawnHitEffect(cell, ringAngles, now, streak) {
      const pos = this.getCellScreenPos(cell, ringAngles);
      const { dr } = this.layout;

      this.ripples.push({
        x: pos.x,
        y: pos.y,
        startR: dr * 0.22,
        endR: dr * 1.15,
        startTime: now,
        duration: 440,
        kind: streak >= 8 ? 'flow' : 'hit',
      });

      const count = streak >= 8 ? 9 : 7;
      const baseAngle = Math.random() * Math.PI * 2;
      for (let i = 0; i < count; i++) {
        const angle = baseAngle + (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.25;
        const speed = dr * (0.72 + Math.random() * 0.55);
        this.particles.push({
          x: pos.x,
          y: pos.y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          radius: Math.max(1.5, dr * (0.055 + Math.random() * 0.03)),
          startTime: now,
          duration: 380 + Math.random() * 140,
          kind: streak >= 8 ? 'flow' : 'hit',
        });
      }
    }

    spawnWrongEffect(cell, ringAngles, now) {
      const pos = this.getCellScreenPos(cell, ringAngles);
      const { dr } = this.layout;

      this.ripples.push({
        x: pos.x,
        y: pos.y,
        startR: dr * 0.18,
        endR: dr * 0.92,
        startTime: now,
        duration: 360,
        kind: 'wrong',
      });
    }

    spawnFlowPulse(now) {
      const { cx, cy, centerR, outerR } = this.layout;
      this.ripples.push({
        x: cx,
        y: cy,
        startR: centerR,
        endR: outerR * 1.03,
        startTime: now,
        duration: 720,
        kind: 'flowWave',
      });
    }

    render(state, theme, now, dtSec) {
      const ctx = this.ctx;
      const { size, cx, cy, outerR, progressR, dr, centerR } = this.layout;

      ctx.clearRect(0, 0, size, size);

      // Smoothly interpolate progress arc & flow aura
      const targetProgress = state.foundCount / state.totalNumbers;
      const lerpFactor = 1 - Math.exp(-10 * dtSec);
      this.displayedProgress += (targetProgress - this.displayedProgress) * lerpFactor;

      const targetFlow = state.status === 'playing' && state.streak >= 5
        ? Math.min(1, (state.streak - 4) / 10)
        : 0;
      this.flowGlow += (targetFlow - this.flowGlow) * (1 - Math.exp(-5 * dtSec));

      // 1. Subtle ambient flow aura behind board when in streak flow state
      if (this.flowGlow > 0.01) {
        const breath = 0.88 + 0.12 * Math.sin(now * 0.0032);
        const auraGrad = ctx.createRadialGradient(
          cx,
          cy,
          outerR * 0.85,
          cx,
          cy,
          progressR + dr * 0.45
        );
        auraGrad.addColorStop(0, 'rgba(0,0,0,0)');
        auraGrad.addColorStop(0.55, theme.flowAura);
        auraGrad.addColorStop(1, 'rgba(0,0,0,0)');

        ctx.save();
        ctx.globalAlpha = this.flowGlow * breath;
        ctx.beginPath();
        ctx.arc(cx, cy, progressR + dr * 0.45, 0, Math.PI * 2);
        ctx.fillStyle = auraGrad;
        ctx.fill();
        ctx.restore();
      }

      // 2. Precision outer radial progress track + animated arc
      const arcWidth = Math.max(2, size * 0.0062);
      ctx.beginPath();
      ctx.arc(cx, cy, progressR, 0, Math.PI * 2);
      ctx.strokeStyle = theme.progressTrack;
      ctx.lineWidth = arcWidth;
      ctx.stroke();

      if (this.displayedProgress > 0.002) {
        const startAngle = -Math.PI / 2;
        const endAngle = startAngle + Math.PI * 2 * clamp01(this.displayedProgress);
        const arcGrad = ctx.createLinearGradient(cx, cy - progressR, cx, cy + progressR);
        if (this.flowGlow > 0.45) {
          arcGrad.addColorStop(0, theme.flowArc);
          arcGrad.addColorStop(1, theme.progressEnd);
        } else {
          arcGrad.addColorStop(0, theme.progressStart);
          arcGrad.addColorStop(1, theme.progressEnd);
        }

        ctx.save();
        ctx.beginPath();
        ctx.arc(cx, cy, progressR, startAngle, endAngle);
        ctx.strokeStyle = arcGrad;
        ctx.lineWidth = arcWidth;
        ctx.lineCap = 'round';
        ctx.stroke();
        ctx.restore();
      }

      // 3. Sculptural board elevation shadow
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, outerR, 0, Math.PI * 2);
      ctx.shadowColor = theme.boardGlow;
      ctx.shadowBlur = Math.max(12, size * 0.036);
      ctx.shadowOffsetY = Math.max(2, size * 0.008);
      ctx.fillStyle = theme.ringFills[Math.min(state.rings.length, theme.ringFills.length) - 1];
      ctx.fill();
      ctx.restore();

      // 4. Five concentric rings layered outside-in
      for (let i = state.rings.length - 1; i >= 0; i--) {
        const rOuter = centerR + (i + 1) * dr;
        ctx.beginPath();
        ctx.arc(cx, cy, rOuter, 0, Math.PI * 2);
        ctx.fillStyle = theme.ringFills[Math.min(i, theme.ringFills.length - 1)];
        ctx.fill();
      }

      // 5. Center sanctuary circle with soft studio lighting gradient
      const centerGrad = ctx.createRadialGradient(
        cx,
        cy - centerR * 0.22,
        centerR * 0.08,
        cx,
        cy,
        centerR
      );
      centerGrad.addColorStop(0, theme.centerGradInner);
      centerGrad.addColorStop(1, theme.centerGradOuter);

      ctx.beginPath();
      ctx.arc(cx, cy, centerR, 0, Math.PI * 2);
      ctx.fillStyle = centerGrad;
      ctx.fill();

      // 6. Crisp hairline concentric ring borders
      const strokeW = Math.max(1, size * 0.0024);
      for (let i = 0; i <= state.rings.length; i++) {
        const r = centerR + i * dr;
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.strokeStyle = i === 0 ? theme.centerRingStroke : theme.ringStroke;
        ctx.lineWidth = i === 0 ? strokeW * 1.25 : strokeW;
        ctx.stroke();
      }

      // 7. Subtle breathing peripheral-vision fixation guide inside the center circle
      if (state.status === 'playing' || state.status === 'idle') {
        const breath = 0.5 + 0.5 * Math.sin(now * 0.0018);
        const guideR = centerR * (0.77 + 0.07 * breath);
        ctx.save();
        ctx.beginPath();
        ctx.arc(cx, cy, guideR, 0, Math.PI * 2);
        ctx.strokeStyle = theme.fixationRing;
        ctx.lineWidth = Math.max(0.8, strokeW * 0.85);
        ctx.globalAlpha = 0.25 + 0.35 * breath;
        ctx.stroke();
        ctx.restore();
      }

      // 8. Expanding geometric ripples (beneath text for cleanliness)
      this.renderRipples(ctx, theme, now);

      // 9. Upright numbers distributed across all 5 concentric rings
      const fontSize = Math.max(11.5, Math.min(dr * 0.49, size * 0.05));
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      for (let ringIndex = 0; ringIndex < state.rings.length; ringIndex++) {
        const ringCells = state.rings[ringIndex];
        const midR = centerR + (ringIndex + 0.5) * dr;
        const ringAngle = state.ringAngles[ringIndex];

        // Radial bloom stagger on shuffle/reset
        const bloomDelay = ringIndex * 28;
        const bloomRaw = state.boardSpawnAt > 0
          ? clamp01((now - state.boardSpawnAt - bloomDelay) / BLOOM_DURATION_MS)
          : 1;
        const bloomEase = easeOutCubic(bloomRaw);

        for (let j = 0; j < ringCells.length; j++) {
          const cell = ringCells[j];
          const theta = cell.baseAngle + ringAngle;
          const x = cx + midR * Math.cos(theta);
          const y = cy + midR * Math.sin(theta);

          const baseColor = cell.color === 'red' ? theme.duoRed : theme.numberText;
          let textColor = baseColor;
          let alpha = bloomEase;
          let scale = 0.84 + 0.16 * bloomEase;
          let offsetX = 0;
          let haloColor = null;
          let haloRadius = dr * 0.43;

          // Subtle hover ring on desktop
          if (
            !cell.found &&
            state.hoveredCell === cell &&
            (state.status === 'idle' || state.status === 'playing')
          ) {
            haloColor = theme.hoverHalo;
            scale *= 1.07;
          }

          if (cell.found) {
            const elapsed = now - cell.foundAt;
            if (elapsed < HIT_FLASH_MS) {
              const t = elapsed / HIT_FLASH_MS;
              textColor = theme.hitText;
              scale *= 1 + 0.18 * Math.sin(t * Math.PI);
              haloColor = theme.hitHalo;
              haloRadius = dr * (0.42 + 0.11 * easeOutCubic(t));
            } else if (elapsed < HIT_FLASH_MS + DIM_FADE_MS) {
              const t = easeOutCubic((elapsed - HIT_FLASH_MS) / DIM_FADE_MS);
              textColor = theme.numberDimmed;
              // Brief emerald-to-dimmed crossfade via alpha + halo fade
              if (t < 0.35) {
                textColor = theme.hitText;
                alpha *= 1 - t * 1.9;
              } else {
                textColor = theme.numberDimmed;
                alpha *= 1;
              }
            } else {
              textColor = theme.numberDimmed;
            }
          } else if (cell.wrongAt > 0 && now - cell.wrongAt < WRONG_FLASH_MS) {
            const t = (now - cell.wrongAt) / WRONG_FLASH_MS;
            textColor = theme.wrongText;
            offsetX = Math.sin(t * Math.PI * 4) * (1 - t) * (dr * 0.14);
            scale *= 1 + 0.10 * Math.sin(t * Math.PI);
            haloColor = theme.wrongHalo;
            haloRadius = dr * (0.45 + 0.06 * t);
          }

          if (haloColor && alpha > 0.02) {
            ctx.save();
            ctx.globalAlpha = alpha;
            ctx.beginPath();
            ctx.arc(x + offsetX, y, haloRadius, 0, Math.PI * 2);
            ctx.fillStyle = haloColor;
            ctx.fill();
            ctx.restore();
          }

          ctx.save();
          ctx.globalAlpha = alpha;
          ctx.translate(x + offsetX, y);
          if (scale !== 1) {
            ctx.scale(scale, scale);
          }
          ctx.font = `700 ${fontSize}px ${FONT_FAMILY}`;
          ctx.fillStyle = textColor;
          ctx.fillText(String(cell.value), 0, 0.5);
          ctx.restore();
        }
      }

      // 10. Crisp geometric micro-particles
      this.renderParticles(ctx, theme, now);

      // 11. Center target number (vermilion anchor) or emerald completion mark
      const centerFontSize = Math.max(21, Math.min(centerR * 0.88, size * 0.105));
      let centerScale = 1;
      if (state.targetPopAt > 0) {
        const popElapsed = now - state.targetPopAt;
        if (popElapsed < TARGET_POP_MS) {
          const t = popElapsed / TARGET_POP_MS;
          centerScale = 0.86 + 0.14 * easeOutBack(t);
        }
      }

      ctx.save();
      ctx.translate(cx, cy);
      if (centerScale !== 1) {
        ctx.scale(centerScale, centerScale);
      }
      ctx.font = `800 ${centerFontSize}px ${FONT_FAMILY}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      if (state.status === 'won') {
        ctx.shadowColor = theme.winGlow;
        ctx.shadowBlur = 12;
        ctx.fillStyle = theme.winCheck;
        ctx.fillText('✓', 0, 1);
      } else if (state.target) {
        // Red/Black mode shows black targets in the number ink; every other target is the red anchor
        const isBlack = state.target.color === 'black';
        ctx.shadowColor = isBlack ? theme.duoBlackGlow : theme.targetGlow;
        ctx.shadowBlur = 10;
        ctx.fillStyle = isBlack ? theme.numberText : theme.targetText;
        ctx.fillText(String(state.target.value), 0, 1);
      }
      ctx.restore();
    }

    renderRipples(ctx, theme, now) {
      for (let i = this.ripples.length - 1; i >= 0; i--) {
        const rp = this.ripples[i];
        const t = (now - rp.startTime) / rp.duration;
        if (t >= 1) {
          this.ripples.splice(i, 1);
          continue;
        }
        const eased = easeOutCubic(t);
        const radius = rp.startR + (rp.endR - rp.startR) * eased;
        const alpha = (1 - t) * (rp.kind === 'flowWave' ? 0.55 : 0.8);

        ctx.save();
        ctx.globalAlpha = Math.max(0, alpha);
        ctx.beginPath();
        ctx.arc(rp.x, rp.y, radius, 0, Math.PI * 2);
        if (rp.kind === 'wrong') {
          ctx.strokeStyle = theme.wrongRipple;
          ctx.lineWidth = 2;
        } else if (rp.kind === 'flow' || rp.kind === 'flowWave') {
          ctx.strokeStyle = theme.flowArc;
          ctx.lineWidth = rp.kind === 'flowWave' ? 2.5 : 2;
        } else {
          ctx.strokeStyle = theme.hitRipple;
          ctx.lineWidth = 2;
        }
        ctx.stroke();
        ctx.restore();
      }
    }

    renderParticles(ctx, theme, now) {
      for (let i = this.particles.length - 1; i >= 0; i--) {
        const p = this.particles[i];
        const t = (now - p.startTime) / p.duration;
        if (t >= 1) {
          this.particles.splice(i, 1);
          continue;
        }
        const eased = easeOutCubic(t);
        const px = p.x + p.vx * eased;
        const py = p.y + p.vy * eased;
        const radius = p.radius * (1 - 0.65 * t);

        ctx.save();
        ctx.globalAlpha = Math.max(0, 1 - t);
        ctx.beginPath();
        ctx.arc(px, py, Math.max(0.5, radius), 0, Math.PI * 2);
        ctx.fillStyle = p.kind === 'flow' ? theme.flowArc : theme.hitParticle;
        ctx.fill();
        ctx.restore();
      }
    }
  }

  window.Schulte.BoardRenderer = BoardRenderer;
})();
