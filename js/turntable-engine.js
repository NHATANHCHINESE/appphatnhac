/* ==========================================================================
   VINYL – Music Experience | 60 FPS Turntable, Top-Pivot Tonearm & Wave Engine
   Matches the Minimalist Floating Reference Aesthetic + Full Plinth Themes:
   - Top-mounted white/metallic curved tonearm above floating vinyl disc
   - Large center album cover (~51.5% diameter) with dark center spindle ring
   - 33⅓ RPM inertia physics (smooth acceleration & natural coast-down stop)
   - 0.66s vinyl swap animation on track change
   - Exact polar pivot trajectory: Rest (26°), Entry Rim, Groove Scrub (47.8°..69.3°), Invalid Snap-back
   - Subtle bottom glowing audio wave mist synchronized with playback
   ========================================================================== */

export const TURNTABLE_GEOMETRY = {
  VIEW_W: 760,
  VIEW_H: 680,
  PLATTER_CX: 350,
  PLATTER_CY: 395,
  VINYL_OUTER_R: 225,
  GROOVE_OUTER_R: 212,
  GROOVE_INNER_R: 126,
  LABEL_R: 116,

  // Top-mounted circular pivot above the vinyl disc (matches reference UI)
  PIVOT_X: 355,
  PIVOT_Y: 85,
  ARM_LENGTH: 235,

  // Exact polar angles around (355, 85), where 0° = +X right, 90° = +Y straight down:
  // At 26°: lifted up & right off the vinyl (Paused / Rest) -> r = 299 > 225
  // At 44.6°: crosses outer vinyl rim (r = 225)
  // At 47.8°: outer groove 0% (r = 212)
  // At 51.5°: matches the exact screenshot playing pose!
  // At 69.3°: inner groove 100% (r = 126, right outside the 116px cover label)
  // > 71.2°: over center album cover (Invalid drop -> snaps back!)
  REST_ANGLE: 25.5,
  REST_SNAP_MAX: 37.5,
  ENTRY_MIN_ANGLE: 44.2,
  GROOVE_START_ANGLE: 47.8,
  GROOVE_END_ANGLE: 69.3,
  LABEL_INVALID_ANGLE: 70.8,
  HARD_MIN_ANGLE: 18.0,
  HARD_MAX_ANGLE: 79.0
};

const VINYL_COLOR_THEMES = {
  obsidian: {
    baseInner: '#171717',
    baseOuter: '#0b0b0c',
    grooveLight: 'rgba(255, 255, 255, 0.058)',
    grooveDark: 'rgba(0, 0, 0, 0.62)',
    sheenRgb: '255, 255, 255'
  },
  ruby: {
    baseInner: '#5c111b',
    baseOuter: '#24060a',
    grooveLight: 'rgba(255, 190, 195, 0.085)',
    grooveDark: 'rgba(15, 2, 4, 0.58)',
    sheenRgb: '255, 210, 215'
  },
  amber: {
    baseInner: '#6b4411',
    baseOuter: '#291805',
    grooveLight: 'rgba(255, 228, 165, 0.095)',
    grooveDark: 'rgba(20, 10, 2, 0.55)',
    sheenRgb: '255, 232, 175'
  },
  ocean: {
    baseInner: '#0f3f4c',
    baseOuter: '#061a22',
    grooveLight: 'rgba(186, 240, 250, 0.085)',
    grooveDark: 'rgba(3, 10, 16, 0.58)',
    sheenRgb: '205, 245, 255'
  },
  emerald: {
    baseInner: '#0f4738',
    baseOuter: '#051f18',
    grooveLight: 'rgba(167, 243, 215, 0.085)',
    grooveDark: 'rgba(2, 14, 10, 0.58)',
    sheenRgb: '200, 255, 232'
  },
  pearl: {
    baseInner: '#454340',
    baseOuter: '#22201e',
    grooveLight: 'rgba(255, 252, 245, 0.11)',
    grooveDark: 'rgba(12, 10, 9, 0.48)',
    sheenRgb: '255, 250, 240'
  }
};

const RPM_SPEEDS_DEG_PER_SEC = {
  '33': (33.3333 / 60) * 360, // True 33⅓ RPM = 200 deg/s
  '45': (45.0 / 60) * 360,    // True 45 RPM = 270 deg/s
  slow: 135.0,
  fast: 320.0
};

function formatTime(sec) {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const s = Math.floor(sec);
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${rem.toString().padStart(2, '0')}`;
}

export class TurntableEngine {
  constructor(callbacks = {}) {
    this.callbacks = callbacks;

    this.deckEl = document.getElementById('turntableDeck');
    this.carrierEl = document.getElementById('vinylDiscCarrier');
    this.canvas = document.getElementById('vinylCanvas');
    this.ctx = this.canvas.getContext('2d');
    this.centerLabelEl = document.getElementById('vinylCenterLabel');
    this.centerCoverImg = document.getElementById('vinylCenterArt');
    this.grooveRingEl = document.getElementById('grooveSeekRing');

    this.svgEl = document.getElementById('tonearmSvg');
    this.armGroup = document.getElementById('tonearmInteractiveGroup');
    this.armShadowGroup = document.getElementById('tonearmShadowGroup');
    this.stylusLiftGlow = document.getElementById('stylusContactDot');
    this.dragTooltip = document.getElementById('tonearmDragTooltip');

    this.waveCanvas = document.getElementById('auroraWaveCanvas');
    this.waveCtx = this.waveCanvas ? this.waveCanvas.getContext('2d') : null;
    this.wavePhase = 0;
    this.waveEnergy = 0.12;

    // Platter Physics
    this.discAngle = 0;
    this.angularVelocity = 0;
    this.rpmMode = '33';
    this.vinylColor = 'obsidian';
    this.isMotorOn = false;
    this.isSwapping = false;

    // Tonearm Physics
    this.currentAngle = TURNTABLE_GEOMETRY.REST_ANGLE;
    this.targetAngle = TURNTABLE_GEOMETRY.REST_ANGLE;
    this.isStylusDown = false;
    this.isDraggingArm = false;
    this.dragStartedWhilePlaying = false;

    // Playback Mirror
    this.isPlaying = false;
    this.progress = 0;
    this.trackDuration = 0;

    // Cached Groove Layer
    this.grooveCache = document.createElement('canvas');
    this.grooveCacheCtx = this.grooveCache.getContext('2d');
    this.canvasSize = 0;

    this.lastFrameTs = performance.now();
    this.rafId = null;

    this.setupResizeObserver();
    this.setupTonearmPointerEvents();
    this.renderTonearmTransform();
    this.startLoop();
  }

  setupResizeObserver() {
    const resize = () => {
      if (this.canvas) {
        const rect = this.canvas.getBoundingClientRect();
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const px = Math.max(260, Math.round(rect.width * dpr));
        if (Math.abs(px - this.canvasSize) > 4) {
          this.canvasSize = px;
          this.canvas.width = px;
          this.canvas.height = px;
          this.grooveCache.width = px;
          this.grooveCache.height = px;
          this.rebuildGrooveCache();
          this.drawVinylFrame();
        }
      }
      if (this.waveCanvas) {
        const wRect = this.waveCanvas.getBoundingClientRect();
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        this.waveCanvas.width = Math.max(320, Math.round(wRect.width * dpr));
        this.waveCanvas.height = Math.max(60, Math.round(wRect.height * dpr));
      }
    };

    const ro = new ResizeObserver(resize);
    if (this.canvas) ro.observe(this.canvas);
    window.addEventListener('resize', resize);
    resize();
  }

  rebuildGrooveCache() {
    const size = this.canvasSize;
    if (!size) return;
    const ctx = this.grooveCacheCtx;
    const cx = size / 2;
    const cy = size / 2;
    const outerR = size * 0.496;
    const theme = VINYL_COLOR_THEMES[this.vinylColor] || VINYL_COLOR_THEMES.obsidian;

    ctx.clearRect(0, 0, size, size);

    // Rich Matte-Satin Vinyl Disc Base
    const baseGrad = ctx.createRadialGradient(cx, cy, size * 0.24, cx, cy, outerR);
    baseGrad.addColorStop(0, theme.baseInner);
    baseGrad.addColorStop(0.62, theme.baseOuter);
    baseGrad.addColorStop(0.96, theme.baseInner);
    baseGrad.addColorStop(1, '#050506');

    ctx.beginPath();
    ctx.arc(cx, cy, outerR, 0, Math.PI * 2);
    ctx.fillStyle = baseGrad;
    ctx.fill();

    // Subtle Outer Rim Highlight
    ctx.beginPath();
    ctx.arc(cx, cy, outerR - 1, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.10)';
    ctx.lineWidth = Math.max(1, size * 0.0022);
    ctx.stroke();

    // Fine Concentric Grooves in the Outer Vinyl Band (from 26% to 48% radius)
    const grooveStart = size * 0.262;
    const grooveEnd = size * 0.478;
    const totalRings = 48;
    const bandGaps = new Set([12, 26, 38]);

    for (let i = 0; i <= totalRings; i++) {
      const t = i / totalRings;
      const r = grooveStart + t * (grooveEnd - grooveStart);
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      if (bandGaps.has(i)) {
        ctx.strokeStyle = theme.grooveDark;
        ctx.lineWidth = Math.max(1.3, size * 0.003);
      } else {
        ctx.strokeStyle = i % 2 === 0 ? theme.grooveLight : theme.grooveDark;
        ctx.lineWidth = Math.max(0.75, size * 0.0014);
      }
      ctx.stroke();
    }

    // Subtle rotating sheen wedges on the vinyl surface
    for (let k = 0; k < 4; k++) {
      const a = (k * Math.PI) / 2 + 0.4;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(a);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, outerR * 0.96, -0.1, 0.1);
      ctx.closePath();
      ctx.fillStyle = `rgba(${theme.sheenRgb}, 0.032)`;
      ctx.fill();
      ctx.restore();
    }
  }

  drawVinylFrame() {
    const size = this.canvasSize;
    if (!size) return;
    const ctx = this.ctx;
    const cx = size / 2;
    const cy = size / 2;
    const outerR = size * 0.496;
    const theme = VINYL_COLOR_THEMES[this.vinylColor] || VINYL_COLOR_THEMES.obsidian;

    ctx.clearRect(0, 0, size, size);

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate((this.discAngle * Math.PI) / 180);
    ctx.drawImage(this.grooveCache, -cx, -cy);
    ctx.restore();

    // Soft Dual-Cone Specular Light Reflection
    const wobble = Math.sin((this.discAngle * Math.PI) / 180) * 0.03;
    for (const baseConeAngle of [-0.75 + wobble, Math.PI - 0.75 + wobble]) {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(baseConeAngle);

      const coneGrad = ctx.createLinearGradient(0, -outerR * 0.34, 0, outerR * 0.34);
      coneGrad.addColorStop(0, `rgba(${theme.sheenRgb}, 0)`);
      coneGrad.addColorStop(0.4, `rgba(${theme.sheenRgb}, 0.04)`);
      coneGrad.addColorStop(0.5, `rgba(${theme.sheenRgb}, 0.125)`);
      coneGrad.addColorStop(0.6, `rgba(${theme.sheenRgb}, 0.04)`);
      coneGrad.addColorStop(1, `rgba(${theme.sheenRgb}, 0)`);

      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, outerR, -0.32, 0.32);
      ctx.closePath();
      ctx.fillStyle = coneGrad;
      ctx.fill();
      ctx.restore();
    }

    if (this.centerLabelEl) {
      this.centerLabelEl.style.transform = `rotate(${this.discAngle.toFixed(2)}deg)`;
    }
  }

  drawAuroraWave(dt) {
    if (!this.waveCtx || !this.waveCanvas) return;
    const w = this.waveCanvas.width;
    const h = this.waveCanvas.height;
    const ctx = this.waveCtx;

    const targetEnergy = this.isPlaying ? 1.0 : 0.18;
    this.waveEnergy += (targetEnergy - this.waveEnergy) * (1 - Math.exp(-dt * 3.0));
    this.wavePhase += dt * (this.isPlaying ? 2.4 : 0.45);

    ctx.clearRect(0, 0, w, h);

    const accentRgb =
      getComputedStyle(document.documentElement).getPropertyValue('--accent-rgb').trim() ||
      '94, 234, 212';

    for (let layer = 0; layer < 2; layer++) {
      ctx.beginPath();
      ctx.moveTo(0, h);
      const baseH = h * (layer === 0 ? 0.56 : 0.68);
      const amp = h * (layer === 0 ? 0.24 : 0.16) * this.waveEnergy;
      const speedMul = layer === 0 ? 1.0 : -1.35;

      for (let x = 0; x <= w; x += 8) {
        const nx = x / w;
        const y =
          baseH +
          Math.sin(nx * 9.5 + this.wavePhase * speedMul) * amp * 0.55 +
          Math.sin(nx * 21.0 - this.wavePhase * 1.6) * amp * 0.28 +
          Math.cos(nx * 35.0 + this.wavePhase * 2.3) * amp * 0.17;
        ctx.lineTo(x, y);
      }
      ctx.lineTo(w, h);
      ctx.closePath();

      const grad = ctx.createLinearGradient(0, h * 0.15, 0, h);
      grad.addColorStop(0, `rgba(${accentRgb}, ${layer === 0 ? 0.26 : 0.34})`);
      grad.addColorStop(1, `rgba(${accentRgb}, 0.02)`);
      ctx.fillStyle = grad;
      ctx.fill();
    }
  }

  /* ========================================================================
     Polar Math Helpers
     ======================================================================== */

  angleToProgress(angleDeg) {
    const { GROOVE_START_ANGLE, GROOVE_END_ANGLE } = TURNTABLE_GEOMETRY;
    const p = (angleDeg - GROOVE_START_ANGLE) / (GROOVE_END_ANGLE - GROOVE_START_ANGLE);
    return Math.max(0, Math.min(1, p));
  }

  progressToAngle(progress) {
    const { GROOVE_START_ANGLE, GROOVE_END_ANGLE } = TURNTABLE_GEOMETRY;
    const clamped = Math.max(0, Math.min(1, Number.isFinite(progress) ? progress : 0));
    return GROOVE_START_ANGLE + clamped * (GROOVE_END_ANGLE - GROOVE_START_ANGLE);
  }

  getStylusTipCoords(angleDeg) {
    const { PIVOT_X, PIVOT_Y, ARM_LENGTH } = TURNTABLE_GEOMETRY;
    const rad = (angleDeg * Math.PI) / 180;
    return {
      x: PIVOT_X + ARM_LENGTH * Math.cos(rad),
      y: PIVOT_Y + ARM_LENGTH * Math.sin(rad)
    };
  }

  getStylusRadiusFromPlatterCenter(angleDeg) {
    const tip = this.getStylusTipCoords(angleDeg);
    return Math.hypot(
      tip.x - TURNTABLE_GEOMETRY.PLATTER_CX,
      tip.y - TURNTABLE_GEOMETRY.PLATTER_CY
    );
  }

  /* ========================================================================
     Interactive Tonearm Pointer Dragging (Mouse & Touch)
     ======================================================================== */

  setupTonearmPointerEvents() {
    if (!this.armGroup || !this.svgEl) return;

    const clientToPivotAngle = (clientX, clientY) => {
      const rect = this.svgEl.getBoundingClientRect();
      const scaleX = TURNTABLE_GEOMETRY.VIEW_W / rect.width;
      const scaleY = TURNTABLE_GEOMETRY.VIEW_H / rect.height;
      const svgX = (clientX - rect.left) * scaleX;
      const svgY = (clientY - rect.top) * scaleY;

      const dx = svgX - TURNTABLE_GEOMETRY.PIVOT_X;
      const dy = svgY - TURNTABLE_GEOMETRY.PIVOT_Y;
      let deg = (Math.atan2(dy, dx) * 180) / Math.PI;
      if (deg < 0) deg += 360;
      return Math.max(
        TURNTABLE_GEOMETRY.HARD_MIN_ANGLE,
        Math.min(TURNTABLE_GEOMETRY.HARD_MAX_ANGLE, deg)
      );
    };

    const onPointerDown = (e) => {
      if (e.button !== undefined && e.button !== 0) return;
      e.preventDefault();
      e.stopPropagation();

      this.isDraggingArm = true;
      this.isStylusDown = false;
      this.dragStartedWhilePlaying = this.isPlaying;

      this.armGroup.classList.add('is-dragging');
      if (this.armGroup.setPointerCapture && e.pointerId !== undefined) {
        try {
          this.armGroup.setPointerCapture(e.pointerId);
        } catch {
          // Ignore synthetic event capture errors
        }
      }
      this.updateDragFeedback(this.currentAngle);
      this.renderTonearmTransform();
    };

    const onPointerMove = (e) => {
      if (!this.isDraggingArm) return;
      e.preventDefault();
      const newAngle = clientToPivotAngle(e.clientX, e.clientY);
      this.currentAngle = newAngle;
      this.targetAngle = newAngle;
      this.renderTonearmTransform();
      this.updateDragFeedback(newAngle);
    };

    const onPointerUp = (e) => {
      if (!this.isDraggingArm) return;
      e.preventDefault();
      this.isDraggingArm = false;
      this.armGroup.classList.remove('is-dragging');
      this.hideDragFeedback();
      this.evaluateTonearmDrop(this.currentAngle);
    };

    this.armGroup.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove, { passive: false });
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
  }

  updateDragFeedback(angle) {
    const G = TURNTABLE_GEOMETRY;
    const tip = this.getStylusTipCoords(angle);
    const pctX = (tip.x / G.VIEW_W) * 100;
    const pctY = (tip.y / G.VIEW_H) * 100;

    if (this.dragTooltip) {
      this.dragTooltip.style.left = `${pctX}%`;
      this.dragTooltip.style.top = `${pctY}%`;
      this.dragTooltip.classList.add('visible');
      this.dragTooltip.classList.remove('invalid');
    }

    if (angle <= G.REST_SNAP_MAX) {
      this.setTooltipText(
        this.dragStartedWhilePlaying ? 'Thả để nhấc kim & Tạm dừng' : 'Vị trí nghỉ (Tạm dừng)',
        false
      );
      this.hideGrooveRing();
      return;
    }

    if (angle < G.ENTRY_MIN_ANGLE) {
      this.setTooltipText('Kéo thêm vào mặt đĩa để phát', true);
      this.hideGrooveRing();
      return;
    }

    if (angle < G.GROOVE_START_ANGLE) {
      if (!this.dragStartedWhilePlaying && this.progress > 0.02) {
        const resumeSec = this.trackDuration > 0 ? ` (${formatTime(this.progress * this.trackDuration)})` : '';
        this.setTooltipText(`Thả để tiếp tục phát${resumeSec}`, false);
        this.showGrooveRingAtAngle(this.progressToAngle(this.progress));
      } else {
        this.setTooltipText('Thả kim để bắt đầu phát nhạc', false);
        this.showGrooveRingAtAngle(G.GROOVE_START_ANGLE);
      }
      return;
    }

    if (angle <= G.LABEL_INVALID_ANGLE) {
      const scrubProg = this.angleToProgress(angle);
      this.showGrooveRingAtAngle(angle);
      if (this.trackDuration > 0) {
        const targetSec = scrubProg * this.trackDuration;
        this.setTooltipText(
          `Phát tại ${formatTime(targetSec)} (${Math.round(scrubProg * 100)}%)`,
          false
        );
      } else {
        this.setTooltipText('Thả kim để phát trực tiếp', false);
      }
      return;
    }

    this.setTooltipText('Ngoài vùng rãnh nhạc — Sẽ quay về vị trí cũ', true);
    this.hideGrooveRing();
  }

  setTooltipText(text, isInvalid) {
    if (!this.dragTooltip) return;
    this.dragTooltip.textContent = text;
    this.dragTooltip.classList.toggle('invalid', Boolean(isInvalid));
  }

  showGrooveRingAtAngle(angle) {
    if (!this.grooveRingEl) return;
    const r = this.getStylusRadiusFromPlatterCenter(angle);
    const pctDiameter = (r / TURNTABLE_GEOMETRY.VINYL_OUTER_R) * 100;
    this.grooveRingEl.style.width = `${pctDiameter.toFixed(2)}%`;
    this.grooveRingEl.style.height = `${pctDiameter.toFixed(2)}%`;
    this.grooveRingEl.classList.add('visible');
  }

  hideGrooveRing() {
    if (this.grooveRingEl) this.grooveRingEl.classList.remove('visible');
  }

  hideDragFeedback() {
    if (this.dragTooltip) this.dragTooltip.classList.remove('visible');
    this.hideGrooveRing();
  }

  evaluateTonearmDrop(dropAngle) {
    const G = TURNTABLE_GEOMETRY;

    if (dropAngle <= G.REST_SNAP_MAX) {
      this.targetAngle = G.REST_ANGLE;
      this.isStylusDown = false;
      if (this.isPlaying && this.callbacks.onRequestPause) {
        this.callbacks.onRequestPause();
      }
      return;
    }

    if (dropAngle < G.ENTRY_MIN_ANGLE || dropAngle > G.LABEL_INVALID_ANGLE) {
      if (this.dragStartedWhilePlaying) {
        this.targetAngle = this.progressToAngle(this.progress);
        this.isStylusDown = true;
      } else {
        this.targetAngle = G.REST_ANGLE;
        this.isStylusDown = false;
      }
      if (this.callbacks.onInvalidDrop) {
        this.callbacks.onInvalidDrop('Vị trí ngoài rãnh đĩa — Cần kim đã trở về vị trí trước đó.');
      }
      return;
    }

    if (dropAngle < G.GROOVE_START_ANGLE) {
      this.targetAngle = this.progressToAngle(this.progress);
      this.isStylusDown = true;
      if (!this.isPlaying && this.callbacks.onRequestPlay) {
        this.callbacks.onRequestPlay(null);
      }
      return;
    }

    const desiredProgress = this.angleToProgress(dropAngle);
    const existingAngle = this.progressToAngle(this.progress);

    if (!this.dragStartedWhilePlaying && Math.abs(dropAngle - existingAngle) <= 1.4 && this.progress > 0.01) {
      this.targetAngle = existingAngle;
      this.isStylusDown = true;
      if (this.callbacks.onRequestPlay) {
        this.callbacks.onRequestPlay(null);
      }
      return;
    }

    this.progress = desiredProgress;
    this.targetAngle = dropAngle;
    this.isStylusDown = true;

    if (!this.isPlaying) {
      if (this.callbacks.onRequestPlay) {
        this.callbacks.onRequestPlay(desiredProgress);
      }
    } else if (this.callbacks.onRequestSeek) {
      this.callbacks.onRequestSeek(desiredProgress);
    }
  }

  /* ========================================================================
     External State Synchronization
     ======================================================================== */

  syncPlaybackState({ isPlaying, progress, duration }) {
    this.isPlaying = Boolean(isPlaying);
    if (Number.isFinite(duration) && duration >= 0) {
      this.trackDuration = duration;
    }
    if (Number.isFinite(progress)) {
      this.progress = Math.max(0, Math.min(1, progress));
    }

    this.isMotorOn = this.isPlaying && !this.isSwapping;

    if (!this.isDraggingArm) {
      if (this.isPlaying) {
        this.targetAngle = this.progressToAngle(this.progress);
        this.isStylusDown = true;
      } else {
        this.targetAngle = TURNTABLE_GEOMETRY.REST_ANGLE;
        this.isStylusDown = false;
      }
    }
  }

  syncProgressOnly(progress, duration) {
    if (Number.isFinite(duration) && duration >= 0) {
      this.trackDuration = duration;
    }
    if (Number.isFinite(progress)) {
      this.progress = Math.max(0, Math.min(1, progress));
    }
    if (this.isPlaying && !this.isDraggingArm) {
      this.targetAngle = this.progressToAngle(this.progress);
    }
  }

  animateTrackChange(artworkUrl) {
    const safeArt = artworkUrl || 'assets/covers/jazz-velvet.svg';
    if (!this.carrierEl) {
      if (this.centerCoverImg) this.centerCoverImg.src = safeArt;
      return;
    }

    this.isSwapping = true;
    this.carrierEl.classList.remove('swapping');
    void this.carrierEl.offsetWidth;
    this.carrierEl.classList.add('swapping');

    setTimeout(() => {
      if (this.centerCoverImg) this.centerCoverImg.src = safeArt;
    }, 290);

    setTimeout(() => {
      this.carrierEl.classList.remove('swapping');
      this.isSwapping = false;
      this.isMotorOn = this.isPlaying;
    }, 670);
  }

  applyAppearance({ turntableTheme, vinylColor, spinRpmMode, plinthMaterial }) {
    if (this.deckEl && turntableTheme) {
      this.deckEl.dataset.theme = turntableTheme;
    }
    if (this.deckEl && plinthMaterial) {
      this.deckEl.dataset.material = plinthMaterial;
    }
    if (spinRpmMode && RPM_SPEEDS_DEG_PER_SEC[spinRpmMode]) {
      this.rpmMode = spinRpmMode;
    }
    if (vinylColor && vinylColor !== this.vinylColor) {
      this.vinylColor = vinylColor;
      this.rebuildGrooveCache();
      this.drawVinylFrame();
    }
  }

  renderTonearmTransform() {
    // SVG arm is drawn in 90° vertical reference pose: Pivot (355, 85) -> Stylus Tip (355, 320)
    const deltaDeg = this.currentAngle - 90.0;
    const { PIVOT_X, PIVOT_Y } = TURNTABLE_GEOMETRY;

    if (this.armGroup) {
      const liftScale = this.isStylusDown && !this.isDraggingArm ? 1.0 : 1.018;
      this.armGroup.setAttribute(
        'transform',
        `translate(${PIVOT_X}, ${PIVOT_Y}) rotate(${deltaDeg.toFixed(3)}) scale(${liftScale}) translate(${-PIVOT_X}, ${-PIVOT_Y})`
      );
    }

    if (this.armShadowGroup) {
      const shadowOffsetX = this.isStylusDown && !this.isDraggingArm ? -3 : -10;
      const shadowOffsetY = this.isStylusDown && !this.isDraggingArm ? 6 : 16;
      this.armShadowGroup.setAttribute(
        'transform',
        `translate(${shadowOffsetX}, ${shadowOffsetY}) rotate(${deltaDeg.toFixed(3)}, ${PIVOT_X}, ${PIVOT_Y})`
      );
      this.armShadowGroup.style.opacity = this.isStylusDown && !this.isDraggingArm ? '0.45' : '0.24';
    }

    if (this.stylusLiftGlow) {
      const onGroove =
        this.isStylusDown &&
        !this.isDraggingArm &&
        Math.abs(this.currentAngle - this.targetAngle) < 1.2 &&
        this.currentAngle >= TURNTABLE_GEOMETRY.ENTRY_MIN_ANGLE;
      this.stylusLiftGlow.setAttribute('opacity', onGroove ? '0.85' : '0');
    }
  }

  startLoop() {
    const tick = (now) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - this.lastFrameTs) / 1000));
      this.lastFrameTs = now;

      if (!this.isDraggingArm) {
        const diff = this.targetAngle - this.currentAngle;
        if (Math.abs(diff) > 0.015) {
          const speedFactor = 1 - Math.exp(-dt * 9.2);
          this.currentAngle += diff * speedFactor;
          this.renderTonearmTransform();
        } else if (this.currentAngle !== this.targetAngle) {
          this.currentAngle = this.targetAngle;
          this.renderTonearmTransform();
        }
      }

      const targetVel = this.isMotorOn ? (RPM_SPEEDS_DEG_PER_SEC[this.rpmMode] || 200) : 0;
      if (this.isMotorOn) {
        this.angularVelocity += (targetVel - this.angularVelocity) * (1 - Math.exp(-dt * 3.8));
      } else if (this.angularVelocity > 0.05) {
        this.angularVelocity *= Math.exp(-dt * 2.25);
        if (this.angularVelocity < 0.08) this.angularVelocity = 0;
      }

      if (this.angularVelocity > 0) {
        this.discAngle = (this.discAngle + this.angularVelocity * dt) % 360;
        this.drawVinylFrame();
      }

      this.drawAuroraWave(dt);
      this.rafId = requestAnimationFrame(tick);
    };

    this.rafId = requestAnimationFrame(tick);
  }
}
