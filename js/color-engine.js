/* ==========================================================================
   VINYL – Music Experience | Dynamic Album Background & Color Extraction Engine
   Implements Section 11: Crossfade, 5 Modes, Ambient Sync & Parallax
   ========================================================================== */

import { mediaDB } from './store.js';

function hexToRgb(hex) {
  const clean = hex.replace('#', '');
  const full = clean.length === 3
    ? clean.split('').map((c) => c + c).join('')
    : clean;
  const num = parseInt(full, 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function rgbToHex(r, g, b) {
  return (
    '#' +
    [r, g, b]
      .map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0'))
      .join('')
  );
}

function boostVibrancy(r, g, b) {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const lum = (max + min) / 2;
  // Ensure accent color stays bright and readable against dark charcoal glass
  let nr = r;
  let ng = g;
  let nb = b;
  if (lum < 115) {
    const lift = (135 - lum) * 0.85;
    nr += lift;
    ng += lift * 0.92;
    nb += lift * 0.8;
  } else if (lum > 225) {
    nr *= 0.86;
    ng *= 0.84;
    nb *= 0.8;
  }
  return [
    Math.min(245, Math.max(85, Math.round(nr))),
    Math.min(235, Math.max(75, Math.round(ng))),
    Math.min(245, Math.max(65, Math.round(nb)))
  ];
}

function deterministicFallbackPalette(seedStr = '') {
  const curated = [
    ['#d8b45c', '#8b3a2b', '#1c120e'],
    ['#f59e0b', '#9a3412', '#17151f'],
    ['#38bdf8', '#4f46e5', '#0f172a'],
    ['#f472b6', '#7c3aed', '#191326'],
    ['#34d399', '#0f766e', '#0c1917'],
    ['#fb7185', '#9f1239', '#1c1015']
  ];
  let hash = 0;
  for (let i = 0; i < seedStr.length; i++) {
    hash = (hash * 31 + seedStr.charCodeAt(i)) >>> 0;
  }
  return curated[hash % curated.length];
}

export class DynamicBackgroundEngine {
  constructor() {
    this.layerA = document.getElementById('bgLayerA');
    this.layerB = document.getElementById('bgLayerB');
    this.activeLayer = 'A';
    this.currentBgUrl = '';
    this.customWallpaperUrl = null;
    this.motionEnabled = true;
    this.probeCanvas = document.createElement('canvas');
    this.probeCanvas.width = 48;
    this.probeCanvas.height = 48;
    this.probeCtx = this.probeCanvas.getContext('2d', { willReadFrequently: true });

    this.initParallax();
    this.loadStoredWallpaper();
  }

  async loadStoredWallpaper() {
    const url = await mediaDB.getCustomWallpaperUrl();
    if (url) {
      this.customWallpaperUrl = url;
    }
  }

  async setCustomWallpaper(file) {
    if (!file) return null;
    await mediaDB.saveCustomWallpaper(file);
    if (this.customWallpaperUrl) {
      URL.revokeObjectURL(this.customWallpaperUrl);
    }
    this.customWallpaperUrl = URL.createObjectURL(file);
    return this.customWallpaperUrl;
  }

  applySettings(state) {
    const root = document.documentElement;
    document.body.dataset.bgMode = state.bgMode || 'blurred';
    document.body.dataset.motion = state.motionEnabled ? 'on' : 'off';
    this.motionEnabled = Boolean(state.motionEnabled);

    root.style.setProperty('--bg-blur', `${state.bgBlur}px`);
    root.style.setProperty('--bg-brightness', (state.bgBrightness / 100).toFixed(2));
    root.style.setProperty('--deck-opacity', (state.deckOpacity / 100).toFixed(2));
    root.style.setProperty('--ambient-intensity', (state.ambientIntensity / 100).toFixed(2));
    root.style.setProperty('--crossfade-ms', `${Math.round(state.crossfadeDuration * 1000)}ms`);

    if (!this.motionEnabled) {
      root.style.setProperty('--parallax-x', '0px');
      root.style.setProperty('--parallax-y', '0px');
    }
  }

  async updateForTrack(track, state) {
    if (!track) return;

    const targetUrl =
      state.bgMode === 'custom' && this.customWallpaperUrl
        ? this.customWallpaperUrl
        : track.artwork || 'assets/covers/jazz-velvet.svg';

    this.crossfadeToUrl(targetUrl);

    const palette = await this.extractPalette(track);
    this.applyPaletteVariables(palette);
  }

  crossfadeToUrl(url) {
    if (!url || !this.layerA || !this.layerB) return;
    if (this.currentBgUrl === url) return;
    this.currentBgUrl = url;

    // Preload in normal Image (no CORS taint restriction for CSS background-image)
    const preloader = new Image();
    preloader.onload = () => {
      const nextEl = this.activeLayer === 'A' ? this.layerB : this.layerA;
      const prevEl = this.activeLayer === 'A' ? this.layerA : this.layerB;
      nextEl.style.backgroundImage = `url("${url}")`;
      nextEl.classList.add('is-active');
      prevEl.classList.remove('is-active');
      this.activeLayer = this.activeLayer === 'A' ? 'B' : 'A';
    };
    preloader.onerror = () => {
      const fallback = 'assets/covers/jazz-velvet.svg';
      const nextEl = this.activeLayer === 'A' ? this.layerB : this.layerA;
      const prevEl = this.activeLayer === 'A' ? this.layerA : this.layerB;
      nextEl.style.backgroundImage = `url("${fallback}")`;
      nextEl.classList.add('is-active');
      prevEl.classList.remove('is-active');
      this.activeLayer = this.activeLayer === 'A' ? 'B' : 'A';
    };
    preloader.src = url;
  }

  extractPalette(track) {
    return new Promise((resolve) => {
      const fallback =
        Array.isArray(track.fallbackPalette) && track.fallbackPalette.length >= 3
          ? track.fallbackPalette
          : deterministicFallbackPalette(track.id || track.title);

      const url = track.artwork;
      if (!url) {
        resolve(fallback);
        return;
      }

      const img = new Image();
      if (!url.startsWith('data:') && !url.startsWith('blob:')) {
        img.crossOrigin = 'anonymous';
      }

      let settled = false;
      const finish = (pal) => {
        if (settled) return;
        settled = true;
        resolve(pal);
      };

      const timer = setTimeout(() => finish(fallback), 1800);

      img.onload = () => {
        clearTimeout(timer);
        try {
          this.probeCtx.clearRect(0, 0, 48, 48);
          this.probeCtx.drawImage(img, 0, 0, 48, 48);
          const data = this.probeCtx.getImageData(0, 0, 48, 48).data;

          let bestVibScore = -1;
          let vibRgb = [216, 180, 92];
          let sumR = 0;
          let sumG = 0;
          let sumB = 0;
          let count = 0;

          for (let i = 0; i < data.length; i += 16) {
            const a = data[i + 3];
            if (a < 128) continue;
            const r = data[i];
            const g = data[i + 1];
            const b = data[i + 2];
            sumR += r;
            sumG += g;
            sumB += b;
            count++;

            const max = Math.max(r, g, b);
            const min = Math.min(r, g, b);
            const sat = max === 0 ? 0 : (max - min) / max;
            const lum = (max + min) / 510;
            const score = sat * (1 - Math.abs(lum - 0.52) * 1.4);
            if (score > bestVibScore) {
              bestVibScore = score;
              vibRgb = [r, g, b];
            }
          }

          if (count === 0) {
            finish(fallback);
            return;
          }

          const avgR = Math.round(sumR / count);
          const avgG = Math.round(sumG / count);
          const avgB = Math.round(sumB / count);
          const [ar, ag, ab] = boostVibrancy(vibRgb[0], vibRgb[1], vibRgb[2]);

          const primaryHex = rgbToHex(ar, ag, ab);
          const secondaryHex = rgbToHex(
            Math.round(avgR * 0.72),
            Math.round(avgG * 0.68),
            Math.round(avgB * 0.75)
          );
          const deepHex = rgbToHex(
            Math.round(avgR * 0.22),
            Math.round(avgG * 0.2),
            Math.round(avgB * 0.25)
          );
          finish([primaryHex, secondaryHex, deepHex]);
        } catch {
          // External server without CORS headers -> graceful curated fallback
          finish(fallback);
        }
      };

      img.onerror = () => {
        clearTimeout(timer);
        finish(fallback);
      };

      img.src = url;
    });
  }

  applyPaletteVariables([primaryHex, secondaryHex, deepHex]) {
    const root = document.documentElement;
    const [r1, g1, b1] = hexToRgb(primaryHex);
    const [r2, g2, b2] = hexToRgb(secondaryHex);

    root.style.setProperty('--accent-color', primaryHex);
    root.style.setProperty('--accent-rgb', `${r1}, ${g1}, ${b1}`);
    root.style.setProperty('--glow-primary', `rgba(${r1}, ${g1}, ${b1}, 0.56)`);
    root.style.setProperty('--glow-secondary', `rgba(${r2}, ${g2}, ${b2}, 0.46)`);
    root.style.setProperty('--grad-stop-1', secondaryHex);
    root.style.setProperty('--grad-stop-2', deepHex);
    root.style.setProperty('--grad-stop-3', '#0a090a');
  }

  initParallax() {
    const root = document.documentElement;
    window.addEventListener(
      'pointermove',
      (e) => {
        if (!this.motionEnabled) return;
        const nx = (e.clientX / window.innerWidth - 0.5) * -18;
        const ny = (e.clientY / window.innerHeight - 0.5) * -14;
        root.style.setProperty('--parallax-x', `${nx.toFixed(1)}px`);
        root.style.setProperty('--parallax-y', `${ny.toFixed(1)}px`);
      },
      { passive: true }
    );

    window.addEventListener(
      'deviceorientation',
      (e) => {
        if (!this.motionEnabled || e.gamma == null || e.beta == null) return;
        const nx = Math.max(-18, Math.min(18, e.gamma * 0.45));
        const ny = Math.max(-14, Math.min(14, (e.beta - 45) * 0.35));
        root.style.setProperty('--parallax-x', `${nx.toFixed(1)}px`);
        root.style.setProperty('--parallax-y', `${ny.toFixed(1)}px`);
      },
      { passive: true }
    );
  }
}
