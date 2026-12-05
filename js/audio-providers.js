/* ==========================================================================
   VINYL – Music Experience | Multi-Source Audio Engine & MediaSession Bridge
   Decoupled Provider Architecture:
   1. HtmlAudioProvider (Studio Licensed Tracks & IndexedDB Local Files)
   2. YouTubeOfficialProvider (Official YouTube IFrame Player API)
   3. AnalogVinylWarmthEngine (Optional Subtle Web Audio Vinyl Surface Warmth)
   4. LockScreenMediaBridge (MediaSession API + Vinyl-Shaped Lock Screen Art)
   ========================================================================== */

import { mediaDB } from './store.js';

/* ==========================================================================
   1. Subtle Analog Vinyl Surface Warmth Synthesizer (Web Audio API)
   ========================================================================== */

class AnalogVinylWarmthEngine {
  constructor() {
    this.ctx = null;
    this.gainNode = null;
    this.isPlaying = false;
    this.level = 0.05;
  }

  ensureContext() {
    if (this.ctx) return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    this.ctx = new AudioCtx();
    const bufferSize = this.ctx.sampleRate * 3;
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);

    // Soft analog surface hiss + occasional gentle micro-crackle
    for (let i = 0; i < bufferSize; i++) {
      const hiss = (Math.random() * 2 - 1) * 0.06;
      const pop = Math.random() > 0.9988 ? (Math.random() * 2 - 1) * 0.65 : 0;
      data[i] = hiss + pop;
    }

    const noiseSource = this.ctx.createBufferSource();
    noiseSource.buffer = buffer;
    noiseSource.loop = true;

    const bandpass = this.ctx.createBiquadFilter();
    bandpass.type = 'bandpass';
    bandpass.frequency.value = 1850;
    bandpass.Q.value = 0.85;

    this.gainNode = this.ctx.createGain();
    this.gainNode.gain.value = 0;

    noiseSource.connect(bandpass);
    bandpass.connect(this.gainNode);
    this.gainNode.connect(this.ctx.destination);
    noiseSource.start(0);
  }

  setLevel(level) {
    this.level = Math.max(0, Math.min(0.35, level));
    this.updateGain();
  }

  setActive(playing) {
    this.isPlaying = playing;
    if (playing && this.level > 0.002) {
      this.ensureContext();
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
    }
    this.updateGain();
  }

  updateGain() {
    if (!this.ctx || !this.gainNode) return;
    const target = this.isPlaying ? this.level * 0.14 : 0;
    this.gainNode.gain.setTargetAtTime(target, this.ctx.currentTime, 0.12);
  }
}

/* ==========================================================================
   2. HTML5 Audio Provider (Licensed Studio WAV & Personal Local Audio Files)
   ========================================================================== */

class HtmlAudioProvider {
  constructor(events) {
    this.events = events;
    this.audio = new Audio();
    this.audio.preload = 'auto';
    this.currentObjectUrl = null;

    this.audio.addEventListener('timeupdate', () => {
      this.events.onTimeUpdate(this.audio.currentTime || 0, this.getDuration());
    });
    this.audio.addEventListener('loadedmetadata', () => {
      this.events.onDurationChange(this.getDuration());
    });
    this.audio.addEventListener('playing', () => {
      this.events.onStateChange(true);
    });
    this.audio.addEventListener('pause', () => {
      if (!this.audio.ended) {
        this.events.onStateChange(false);
      }
    });
    this.audio.addEventListener('ended', () => {
      this.events.onEnded();
    });
    this.audio.addEventListener('error', () => {
      if (this._activeTrack && this._activeTrack.sourceType === 'studio' && !this._usedSynthFallback) {
        this._usedSynthFallback = true;
        const wavUrl = synthesizeStudioWavBlobUrl(this._activeTrack.id);
        this.currentObjectUrl = wavUrl;
        this.audio.src = wavUrl;
        if (this._pendingAutoPlay) {
          this.audio.play().catch(() => {});
        }
        return;
      }
      this.events.onError('Không thể đọc tệp âm thanh này. Vui lòng kiểm tra lại định dạng tệp.');
    });
  }

  async loadTrack(track, startSeconds = 0, autoPlay = false) {
    this._activeTrack = track;
    this._usedSynthFallback = false;
    this._pendingAutoPlay = autoPlay;
    if (this.currentObjectUrl) {
      URL.revokeObjectURL(this.currentObjectUrl);
      this.currentObjectUrl = null;
    }

    let src = track.audioUrl || '';
    if (track.sourceType === 'local' && track.localBlobKey) {
      const blob = await mediaDB.getAudioBlob(track.localBlobKey);
      if (!blob) {
        this.events.onError('Tệp nhạc cá nhân không còn trong bộ nhớ trình duyệt. Hãy tải lại tệp.');
        return;
      }
      this.currentObjectUrl = URL.createObjectURL(blob);
      src = this.currentObjectUrl;
    }

    this.audio.src = src;
    this.audio.load();

    const applyStart = () => {
      if (startSeconds > 0 && Number.isFinite(this.audio.duration) && startSeconds < this.audio.duration) {
        try {
          this.audio.currentTime = startSeconds;
        } catch {
          // Ignore early seek before metadata
        }
      }
    };

    if (this.audio.readyState >= 1) {
      applyStart();
    } else {
      this.audio.addEventListener('loadedmetadata', applyStart, { once: true });
    }

    if (autoPlay) {
      try {
        await this.audio.play();
      } catch {
        this.events.onStateChange(false);
      }
    }
  }

  async play() {
    try {
      await this.audio.play();
      return true;
    } catch {
      this.events.onStateChange(false);
      return false;
    }
  }

  pause() {
    this.audio.pause();
  }

  seekToSeconds(sec) {
    const dur = this.getDuration();
    if (dur > 0) {
      this.audio.currentTime = Math.max(0, Math.min(dur - 0.1, sec));
    }
  }

  setVolume(vol0to1, muted) {
    this.audio.muted = Boolean(muted);
    this.audio.volume = Math.max(0, Math.min(1, vol0to1));
  }

  getCurrentTime() {
    return this.audio.currentTime || 0;
  }

  getDuration() {
    const d = this.audio.duration;
    return Number.isFinite(d) && d > 0 ? d : 0;
  }

  stop() {
    this.audio.pause();
  }
}

/* ==========================================================================
   3. Official YouTube IFrame Player API Provider (YouTube ToS Compliant)
   ========================================================================== */

class YouTubeOfficialProvider {
  constructor(events) {
    this.events = events;
    this.player = null;
    this.apiReadyPromise = null;
    this.pollTimer = null;
    this.pendingLoad = null;
    this.currentTrack = null;
    this.volume = 82;
    this.muted = false;
  }

  ensureYouTubeAPI() {
    if (this.apiReadyPromise) return this.apiReadyPromise;

    this.apiReadyPromise = new Promise((resolve, reject) => {
      if (window.YT && window.YT.Player) {
        this.mountPlayer(resolve);
        return;
      }

      const timeout = setTimeout(() => {
        reject(new Error('Không thể kết nối YouTube IFrame API (kiểm tra kết nối mạng).'));
      }, 10000);

      const prevCallback = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => {
        clearTimeout(timeout);
        if (typeof prevCallback === 'function') prevCallback();
        this.mountPlayer(resolve);
      };

      if (!document.getElementById('yt-iframe-api-script')) {
        const tag = document.createElement('script');
        tag.id = 'yt-iframe-api-script';
        tag.src = 'https://www.youtube.com/iframe_api';
        tag.onerror = () => {
          clearTimeout(timeout);
          reject(new Error('Không tải được trình phát YouTube chính thức (kiểm tra mạng Internet).'));
        };
        document.head.appendChild(tag);
      }
    });

    return this.apiReadyPromise;
  }

  mountPlayer(onReadyDone) {
    const playerVars = {
      autoplay: 0,
      controls: 1,       // Official YouTube controls kept visible per YouTube policy
      rel: 0,
      modestbranding: 1,
      playsinline: 1
    };
    if (window.location.protocol.startsWith('http')) {
      playerVars.origin = window.location.origin;
    }

    this.player = new window.YT.Player('youtubePlayerMount', {
      width: '100%',
      height: '100%',
      playerVars,
      events: {
        onReady: () => {
          this.applyVolume();
          onReadyDone(this.player);
          if (this.pendingLoad) {
            const { track, startSeconds, autoPlay } = this.pendingLoad;
            this.pendingLoad = null;
            this.executeTrackLoad(track, startSeconds, autoPlay);
          }
        },
        onStateChange: (e) => this.handleYTState(e),
        onError: (e) => this.handleYTError(e)
      }
    });
  }

  handleYTState(e) {
    const YTState = window.YT ? window.YT.PlayerState : {};
    if (e.data === YTState.PLAYING) {
      this.events.onStateChange(true);
      this.startPolling();
      const dur = this.getDuration();
      if (dur > 0) this.events.onDurationChange(dur);

      // Sync live metadata when playing an official YouTube playlist
      if (this.player && typeof this.player.getVideoData === 'function') {
        const vData = this.player.getVideoData();
        if (vData && vData.video_id && vData.title) {
          this.events.onYouTubeMetadataSync?.({
            youtubeId: vData.video_id,
            title: vData.title,
            artist: vData.author ? `${vData.author} • YouTube Music` : 'YouTube Music',
            duration: dur
          });
        }
      }
    } else if (e.data === YTState.PAUSED) {
      this.events.onStateChange(false);
      this.stopPolling();
    } else if (e.data === YTState.ENDED) {
      this.stopPolling();
      this.events.onEnded();
    }
  }

  handleYTError(e) {
    this.stopPolling();
    this.events.onStateChange(false);
    const code = e?.data;
    if (code === 101 || code === 150) {
      this.events.onError(
        'Chủ sở hữu bản quyền bài hát này không cho phép phát nhúng ngoài ứng dụng.',
        this.currentTrack
      );
    } else if (code === 100) {
      this.events.onError('Bài hát YouTube này không còn khả dụng hoặc ở chế độ riêng tư.', this.currentTrack);
    } else {
      this.events.onError('Không thể phát video YouTube này ngay lúc này.', this.currentTrack);
    }
  }

  async loadTrack(track, startSeconds = 0, autoPlay = false) {
    this.currentTrack = track;
    try {
      await this.ensureYouTubeAPI();
    } catch (err) {
      this.apiReadyPromise = null;
      this.events.onError(err.message || 'Lỗi kết nối YouTube.', track);
      return;
    }

    if (!this.player || typeof this.player.loadVideoById !== 'function') {
      this.pendingLoad = { track, startSeconds, autoPlay };
      return;
    }

    this.executeTrackLoad(track, startSeconds, autoPlay);
  }

  executeTrackLoad(track, startSeconds, autoPlay) {
    const start = Math.max(0, Math.floor(startSeconds || 0));
    if (track.youtubePlaylistId && !track.youtubeId) {
      if (autoPlay) {
        this.player.loadPlaylist({ list: track.youtubePlaylistId, listType: 'playlist' });
      } else {
        this.player.cuePlaylist({ list: track.youtubePlaylistId, listType: 'playlist' });
      }
      return;
    }

    if (autoPlay) {
      this.player.loadVideoById({ videoId: track.youtubeId, startSeconds: start });
    } else {
      this.player.cueVideoById({ videoId: track.youtubeId, startSeconds: start });
    }
  }

  play() {
    if (this.player && typeof this.player.playVideo === 'function') {
      this.player.playVideo();
      return true;
    }
    return false;
  }

  pause() {
    if (this.player && typeof this.player.pauseVideo === 'function') {
      this.player.pauseVideo();
    }
  }

  seekToSeconds(sec) {
    if (this.player && typeof this.player.seekTo === 'function') {
      this.player.seekTo(Math.max(0, sec), true);
    }
  }

  setVolume(vol0to1, muted) {
    this.volume = Math.round(Math.max(0, Math.min(1, vol0to1)) * 100);
    this.muted = Boolean(muted);
    this.applyVolume();
  }

  applyVolume() {
    if (!this.player || typeof this.player.setVolume !== 'function') return;
    if (this.muted) {
      this.player.mute();
    } else {
      this.player.unMute();
      this.player.setVolume(this.volume);
    }
  }

  getCurrentTime() {
    if (this.player && typeof this.player.getCurrentTime === 'function') {
      return this.player.getCurrentTime() || 0;
    }
    return 0;
  }

  getDuration() {
    if (this.player && typeof this.player.getDuration === 'function') {
      const d = this.player.getDuration();
      return Number.isFinite(d) && d > 0 ? d : 0;
    }
    return 0;
  }

  startPolling() {
    this.stopPolling();
    this.pollTimer = setInterval(() => {
      const cur = this.getCurrentTime();
      const dur = this.getDuration();
      this.events.onTimeUpdate(cur, dur);
    }, 240);
  }

  stopPolling() {
    if (this.pollTimer) {
      clearInterval(this.pollTimer);
      this.pollTimer = null;
    }
  }

  stop() {
    this.stopPolling();
    if (this.player && typeof this.player.pauseVideo === 'function') {
      this.player.pauseVideo();
    }
  }
}

/* ==========================================================================
   4. Lock Screen, Control Center, Dynamic Island & Vinyl Artwork Generator
   ========================================================================== */

class LockScreenMediaBridge {
  constructor(handlers) {
    this.handlers = handlers;
    this.artCanvas = document.createElement('canvas');
    this.artCanvas.width = 512;
    this.artCanvas.height = 512;
    this.artCtx = this.artCanvas.getContext('2d');
    this.registerActionHandlers();
  }

  registerActionHandlers() {
    if (!('mediaSession' in navigator)) return;
    const ms = navigator.mediaSession;
    const safeSet = (action, fn) => {
      try {
        ms.setActionHandler(action, fn);
      } catch {
        // Unsupported action on older OS
      }
    };

    safeSet('play', () => this.handlers.onPlay?.());
    safeSet('pause', () => this.handlers.onPause?.());
    safeSet('previoustrack', () => this.handlers.onPrev?.());
    safeSet('nexttrack', () => this.handlers.onNext?.());
    safeSet('seekto', (details) => {
      if (details && Number.isFinite(details.seekTime)) {
        this.handlers.onSeekToSeconds?.(details.seekTime);
      }
    });
    safeSet('seekbackward', (details) => {
      this.handlers.onSeekRelative?.(-(details?.seekOffset || 10));
    });
    safeSet('seekforward', (details) => {
      this.handlers.onSeekRelative?.(details?.seekOffset || 10);
    });
  }

  async updateMetadata(track, useVinylDiscShape = true) {
    if (!('mediaSession' in navigator) || !track) return;

    let artworkUrl = track.artwork || 'assets/icons/icon-512.png';
    if (useVinylDiscShape) {
      const rendered = await this.renderVinylLockScreenArt(artworkUrl);
      if (rendered) artworkUrl = rendered;
    }

    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: track.title,
        artist: track.artist,
        album: track.album || 'VINYL – Music Experience',
        artwork: [
          { src: artworkUrl, sizes: '512x512', type: 'image/png' }
        ]
      });
    } catch {
      // Fallback if MediaMetadata fails on custom URI
    }
  }

  updatePlaybackState(isPlaying) {
    if (!('mediaSession' in navigator)) return;
    navigator.mediaSession.playbackState = isPlaying ? 'playing' : 'paused';
  }

  updatePosition(currentTime, duration) {
    if (!('mediaSession' in navigator) || !navigator.mediaSession.setPositionState) return;
    if (!Number.isFinite(duration) || duration <= 0) return;
    try {
      navigator.mediaSession.setPositionState({
        duration: Math.max(duration, currentTime),
        playbackRate: 1,
        position: Math.max(0, Math.min(duration, currentTime))
      });
    } catch {
      // Ignore transient range mismatch
    }
  }

  renderVinylLockScreenArt(coverSrc) {
    return new Promise((resolve) => {
      const img = new Image();
      if (!coverSrc.startsWith('data:') && !coverSrc.startsWith('blob:')) {
        img.crossOrigin = 'anonymous';
      }
      img.onload = () => {
        try {
          const ctx = this.artCtx;
          ctx.clearRect(0, 0, 512, 512);

          // Dark luxury backdrop for iOS Lock Screen square widget
          const bg = ctx.createLinearGradient(0, 0, 512, 512);
          bg.addColorStop(0, '#1c1816');
          bg.addColorStop(1, '#0b0a0a');
          ctx.fillStyle = bg;
          ctx.fillRect(0, 0, 512, 512);

          // Vinyl Disc Body
          ctx.beginPath();
          ctx.arc(256, 256, 232, 0, Math.PI * 2);
          ctx.fillStyle = '#111010';
          ctx.fill();

          // Concentric Gold-Tinted Grooves
          for (let r = 112; r < 224; r += 7) {
            ctx.beginPath();
            ctx.arc(256, 256, r, 0, Math.PI * 2);
            ctx.strokeStyle = r % 14 === 0 ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.6)';
            ctx.lineWidth = 1.4;
            ctx.stroke();
          }

          // Clipped Circular Album Cover Label
          ctx.save();
          ctx.beginPath();
          ctx.arc(256, 256, 98, 0, Math.PI * 2);
          ctx.clip();
          ctx.drawImage(img, 158, 158, 196, 196);
          ctx.restore();

          // Champagne Gold Ring & Center Spindle Hole
          ctx.beginPath();
          ctx.arc(256, 256, 99, 0, Math.PI * 2);
          ctx.strokeStyle = '#d8b45c';
          ctx.lineWidth = 3;
          ctx.stroke();

          ctx.beginPath();
          ctx.arc(256, 256, 11, 0, Math.PI * 2);
          ctx.fillStyle = '#141210';
          ctx.fill();

          resolve(this.artCanvas.toDataURL('image/png'));
        } catch {
          // Canvas tainted by non-CORS external image -> return original URL cleanly
          resolve(null);
        }
      };
      img.onerror = () => resolve(null);
      img.src = coverSrc;
    });
  }
}

/* ==========================================================================
   5. Unified Music Source Coordinator
   ========================================================================== */

export class MusicSourceManager {
  constructor(callbacks) {
    this.callbacks = callbacks;
    this.activeProviderName = 'html'; // 'html' | 'youtube'
    this.isPlaying = false;
    this.currentTrack = null;

    this.vinylWarmth = new AnalogVinylWarmthEngine();

    const makeEvents = (providerTag) => ({
      onTimeUpdate: (cur, dur) => {
        if (this.activeProviderName !== providerTag) return;
        this.mediaBridge.updatePosition(cur, dur);
        this.callbacks.onTimeUpdate?.(cur, dur);
      },
      onDurationChange: (dur) => {
        if (this.activeProviderName !== providerTag) return;
        this.callbacks.onDurationChange?.(dur);
      },
      onStateChange: (playing) => {
        if (this.activeProviderName !== providerTag) return;
        this.isPlaying = playing;
        this.vinylWarmth.setActive(playing);
        this.mediaBridge.updatePlaybackState(playing);
        this.callbacks.onPlayStateChange?.(playing);
      },
      onEnded: () => {
        if (this.activeProviderName !== providerTag) return;
        this.vinylWarmth.setActive(false);
        this.callbacks.onTrackEnded?.();
      },
      onError: (msg, track) => {
        if (this.activeProviderName !== providerTag) return;
        this.isPlaying = false;
        this.vinylWarmth.setActive(false);
        this.callbacks.onError?.(msg, track || this.currentTrack);
      },
      onYouTubeMetadataSync: (meta) => {
        if (this.activeProviderName !== 'youtube') return;
        this.callbacks.onYouTubeMetadataSync?.(meta);
      }
    });

    this.htmlProvider = new HtmlAudioProvider(makeEvents('html'));
    this.ytProvider = new YouTubeOfficialProvider(makeEvents('youtube'));

    this.mediaBridge = new LockScreenMediaBridge({
      onPlay: () => this.play(),
      onPause: () => this.pause(),
      onPrev: () => this.callbacks.onRemotePrev?.(),
      onNext: () => this.callbacks.onRemoteNext?.(),
      onSeekToSeconds: (sec) => this.seekToSeconds(sec),
      onSeekRelative: (delta) => {
        const target = this.getCurrentTime() + delta;
        this.seekToSeconds(target);
      }
    });
  }

  getActiveProvider() {
    return this.activeProviderName === 'youtube' ? this.ytProvider : this.htmlProvider;
  }

  async loadTrack(track, { startSeconds = 0, autoPlay = false, useVinylLockArt = true } = {}) {
    if (!track) return;
    this.currentTrack = track;

    const nextProvider = track.sourceType === 'youtube' ? 'youtube' : 'html';
    if (this.activeProviderName !== nextProvider) {
      this.getActiveProvider().stop();
      this.activeProviderName = nextProvider;
    }

    this.callbacks.onSourceTypeChanged?.(track.sourceType, track);
    this.mediaBridge.updateMetadata(track, useVinylLockArt);

    await this.getActiveProvider().loadTrack(track, startSeconds, autoPlay);
    if (!autoPlay) {
      this.isPlaying = false;
      this.vinylWarmth.setActive(false);
      this.mediaBridge.updatePlaybackState(false);
    }
  }

  async play() {
    const ok = await this.getActiveProvider().play();
    return ok;
  }

  pause() {
    this.getActiveProvider().pause();
    this.isPlaying = false;
    this.vinylWarmth.setActive(false);
    this.mediaBridge.updatePlaybackState(false);
    this.callbacks.onPlayStateChange?.(false);
  }

  seekToProgress(progress0to1) {
    const dur = this.getDuration() || this.currentTrack?.duration || 0;
    if (dur > 0) {
      this.seekToSeconds(progress0to1 * dur);
    }
  }

  seekToSeconds(sec) {
    this.getActiveProvider().seekToSeconds(sec);
    const dur = this.getDuration() || this.currentTrack?.duration || 0;
    this.callbacks.onTimeUpdate?.(sec, dur);
  }

  setVolume(vol0to1, muted) {
    this.htmlProvider.setVolume(vol0to1, muted);
    this.ytProvider.setVolume(vol0to1, muted);
  }

  setVinylCrackle(level) {
    this.vinylWarmth.setLevel(level);
  }

  getCurrentTime() {
    return this.getActiveProvider().getCurrentTime();
  }

  getDuration() {
    return this.getActiveProvider().getDuration() || this.currentTrack?.duration || 0;
  }
}

/* ==========================================================================
   Standalone Fallback Stereo WAV Synthesizer (Used only if VINYL.html is moved
   outside its assets/ folder so standalone HTML still plays real stereo music!)
   ========================================================================== */

function synthesizeStudioWavBlobUrl(trackId = '') {
  const sr = 16000;
  const duration = 24;
  const numSamples = sr * duration;
  const buffer = new ArrayBuffer(44 + numSamples * 4);
  const view = new DataView(buffer);

  const writeStr = (offset, str) => {
    for (let i = 0; i < str.length; i++) view.setUint8(offset + i, str.charCodeAt(i));
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + numSamples * 4, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 2, true);
  view.setUint32(24, sr, true);
  view.setUint32(28, sr * 4, true);
  view.setUint16(32, 4, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, numSamples * 4, true);

  const progressions = trackId.includes('acoustic')
    ? [[174.6, 261.6, 329.6, 440.0], [164.8, 246.9, 293.7, 392.0], [146.8, 220.0, 261.6, 349.2], [130.8, 196.0, 246.9, 329.6]]
    : trackId.includes('lofi')
      ? [[220.0, 261.6, 329.6, 392.0], [146.8, 220.0, 261.6, 329.6], [196.0, 246.9, 293.7, 349.2], [130.8, 196.0, 246.9, 329.6]]
      : [[146.8, 261.6, 329.6, 440.0], [98.0, 246.9, 293.7, 392.0], [130.8, 246.9, 329.6, 392.0], [110.0, 220.0, 277.2, 415.3]];

  let ptr = 44;
  for (let i = 0; i < numSamples; i++) {
    const t = i / sr;
    const bar = Math.floor(t / 3.0);
    const bt = t - bar * 3.0;
    const chord = progressions[bar % 4];
    const env = Math.exp(-bt * 1.15) * Math.min(1, bt * 45);
    let l = 0;
    let r = 0;
    for (let k = 0; k < 4; k++) {
      const s = Math.sin(2 * Math.PI * chord[k] * t) * env * 0.18;
      l += k % 2 === 0 ? s : s * 0.6;
      r += k % 2 === 1 ? s : s * 0.6;
    }
    const melFreq = chord[(Math.floor(bt / 0.75) + 1) % 4] * 2;
    const mdt = bt % 0.75;
    const mel = Math.sin(2 * Math.PI * melFreq * mdt) * Math.exp(-mdt * 3.2) * 0.14;
    const fade = t < 0.5 ? t / 0.5 : t > duration - 1.2 ? (duration - t) / 1.2 : 1;
    const li = Math.max(-32767, Math.min(32767, Math.round((l + mel) * fade * 28000)));
    const ri = Math.max(-32767, Math.min(32767, Math.round((r + mel) * fade * 28000)));
    view.setInt16(ptr, li, true);
    view.setInt16(ptr + 2, ri, true);
    ptr += 4;
  }

  return URL.createObjectURL(new Blob([buffer], { type: 'audio/wav' }));
}

