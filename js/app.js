/* ==========================================================================
   VINYL – Music Experience | Main Application Controller
   Full Personal YouTube Music Account Sync (Liked Songs, Playlists, Artists &
   Direct Search without Link Pasting) + Turntable & Tonearm Physics
   ========================================================================== */

import { store, mediaDB, extractLocalAudioMetadata } from './store.js';
import { DynamicBackgroundEngine } from './color-engine.js';
import { TurntableEngine } from './turntable-engine.js';
import { MusicSourceManager } from './audio-providers.js';
import {
  CURATED_YOUTUBE_DISCOVERY,
  parseYouTubeUrl,
  getYouTubeMusicDeepLink,
  importFromYouTubeUrl,
  searchYouTubeOfficial,
  fetchPlaylistTracksOfficial,
  fetchChannelTracksOfficial,
  GoogleOAuthManager
} from './youtube-service.js';

function formatSeconds(sec) {
  if (!Number.isFinite(sec) || sec <= 0) return '0:00';
  const total = Math.floor(sec);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) {
    return `${h}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  }
  return `${m}:${s.toString().padStart(2, '0')}`;
}

function showToast(message, { isError = false, actionLabel = '', onAction = null } = {}) {
  const container = document.getElementById('toastContainer');
  if (!container) return;

  const toast = document.createElement('div');
  toast.className = `toast-msg${isError ? ' error' : ''}`;
  const span = document.createElement('span');
  span.textContent = message;
  toast.appendChild(span);

  if (actionLabel && typeof onAction === 'function') {
    const link = document.createElement('span');
    link.className = 'toast-action-link';
    link.textContent = actionLabel;
    link.addEventListener('click', () => {
      onAction();
      toast.remove();
    });
    toast.appendChild(link);
  }

  container.appendChild(toast);
  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transition = 'opacity 250ms ease';
    setTimeout(() => toast.remove(), 260);
  }, actionLabel ? 6500 : 3400);
}

class VinylApplication {
  constructor() {
    this.activeTab = 'queue'; // 'queue' | 'youtube' | 'lyrics' | 'favorites' | 'history'
    this.ytSubView = 'liked'; // 'liked' | 'playlists' | 'artists' | 'search'
    this.searchQuery = '';
    this.searchDebounceTimer = null;
    this.youtubeSearchResults = [...CURATED_YOUTUBE_DISCOVERY];

    this.isUserSeekingBar = false;
    this.currentTime = store.state.savedPosition || 0;
    this.currentDuration = store.getCurrentTrack()?.duration || 0;
    this.isPlaying = false;
    this.lastPosSaveTs = 0;
    this.activeLyricIndex = -1;

    this.focusIdleTimer = null;
    this.wakeLockSentinel = null;
    this.draggedQueueIndex = null;

    this.oauthManager = new GoogleOAuthManager();
    this.bgEngine = new DynamicBackgroundEngine();

    this.turntable = new TurntableEngine({
      onRequestPlay: (seekProgressOrNull) => this.handleTonearmPlayRequest(seekProgressOrNull),
      onRequestPause: () => this.pausePlayback(),
      onRequestSeek: (progress0to1) => this.handleTonearmSeek(progress0to1),
      onInvalidDrop: (msg) => showToast(msg)
    });

    this.audioManager = new MusicSourceManager({
      onTimeUpdate: (cur, dur) => this.handleAudioTimeUpdate(cur, dur),
      onDurationChange: (dur) => this.handleAudioDurationChange(dur),
      onPlayStateChange: (playing) => this.handleAudioPlayStateChange(playing),
      onTrackEnded: () => this.handleTrackEnded(),
      onError: (msg, failedTrack) => this.handleAudioError(msg, failedTrack),
      onSourceTypeChanged: (sourceType, track) => this.updateSourceBadges(sourceType, track),
      onYouTubeMetadataSync: (meta) => this.handleLiveYouTubeMetadata(meta),
      onRemotePrev: () => this.prevTrack(),
      onRemoteNext: () => this.nextTrack()
    });

    this.bindDOMElements();
    this.bindEvents();
    this.initializeFromStore();
    this.registerServiceWorker();
  }

  bindDOMElements() {
    this.els = {
      sourceStatusText: document.getElementById('sourceStatusText'),
      bottomMiniCover: document.getElementById('bottomMiniCover'),
      nowPlayingTitle: document.getElementById('nowPlayingTitle'),
      nowPlayingArtist: document.getElementById('nowPlayingArtist'),
      heroCreditsTitle: document.getElementById('heroCreditsTitle'),
      heroCreditsArtist: document.getElementById('heroCreditsArtist'),
      heroCreditsAlbum: document.getElementById('heroCreditsAlbum'),
      openInYtMusicBtn: document.getElementById('openInYtMusicBtn'),
      favCurrentBtn: document.getElementById('favCurrentBtn'),

      ytAccountHeaderBtn: document.getElementById('ytAccountHeaderBtn'),
      ytAccountAvatar: document.getElementById('ytAccountAvatar'),
      ytAccountBtnLabel: document.getElementById('ytAccountBtnLabel'),

      ytmLibraryToolbar: document.getElementById('ytmLibraryToolbar'),
      ytmPlayAllBtn: document.getElementById('ytmPlayAllBtn'),

      timeCurrent: document.getElementById('timeCurrent'),
      timeTotal: document.getElementById('timeTotal'),
      seekSlider: document.getElementById('seekSlider'),

      shuffleBtn: document.getElementById('shuffleBtn'),
      repeatBtn: document.getElementById('repeatBtn'),
      repeatOneBadge: document.getElementById('repeatOneBadge'),
      prevBtn: document.getElementById('prevBtn'),
      playPauseBtn: document.getElementById('playPauseBtn'),
      playIconSvg: document.getElementById('playIconSvg'),
      pauseIconSvg: document.getElementById('pauseIconSvg'),
      nextBtn: document.getElementById('nextBtn'),

      muteBtn: document.getElementById('muteBtn'),
      volIconOn: document.getElementById('volIconOn'),
      volIconMuted: document.getElementById('volIconMuted'),
      volumeSlider: document.getElementById('volumeSlider'),
      queueCountBadge: document.getElementById('queueCountBadge'),

      playlistColumn: document.getElementById('playlistColumn'),
      mobileSheetToggleBtn: document.getElementById('mobileSheetToggleBtn'),
      collapsePanelBtn: document.getElementById('collapsePanelBtn'),
      sheetCloseHandle: document.getElementById('sheetCloseHandle'),

      searchForm: document.getElementById('searchForm'),
      searchInput: document.getElementById('searchInput'),
      searchClearBtn: document.getElementById('searchClearBtn'),
      trackListContainer: document.getElementById('trackListContainer'),

      youtubeOfficialDock: document.getElementById('youtubeOfficialDock'),
      dockOpenYtMusicLink: document.getElementById('dockOpenYtMusicLink'),

      settingsModal: document.getElementById('settingsModal'),
      openSettingsBtn: document.getElementById('openSettingsBtn'),
      closeSettingsBtn: document.getElementById('closeSettingsBtn'),

      enterFocusBtn: document.getElementById('enterFocusBtn'),
      exitFocusBtn: document.getElementById('exitFocusBtn'),
      focusWakeBtn: document.getElementById('focusWakeBtn'),
      focusWakeLabel: document.getElementById('focusWakeLabel'),
      topWakeQuickBtn: document.getElementById('topWakeQuickBtn'),

      localAudioInput: document.getElementById('localAudioInput'),
      customWallpaperInput: document.getElementById('customWallpaperInput'),

      // Modal Account Elements
      fileProtocolWarning: document.getElementById('fileProtocolWarning'),
      connectedAccountBanner: document.getElementById('connectedAccountBanner'),
      modalUserPic: document.getElementById('modalUserPic'),
      modalUserName: document.getElementById('modalUserName'),
      modalUserEmail: document.getElementById('modalUserEmail'),
      resyncLibraryBtn: document.getElementById('resyncLibraryBtn'),
      signOutGoogleBtn: document.getElementById('signOutGoogleBtn'),
      currentOriginText: document.getElementById('currentOriginText'),
      copyOriginCodeBtn: document.getElementById('copyOriginCodeBtn'),

      // Settings Controls
      crackleSlider: document.getElementById('crackleSlider'),
      crackleValLabel: document.getElementById('crackleValLabel'),
      lockVinylArtToggle: document.getElementById('lockVinylArtToggle'),
      keepAwakeToggle: document.getElementById('keepAwakeToggle'),

      bgBlurSlider: document.getElementById('bgBlurSlider'),
      bgBlurVal: document.getElementById('bgBlurVal'),
      bgBrightnessSlider: document.getElementById('bgBrightnessSlider'),
      bgBrightnessVal: document.getElementById('bgBrightnessVal'),
      deckOpacitySlider: document.getElementById('deckOpacitySlider'),
      deckOpacityVal: document.getElementById('deckOpacityVal'),
      ambientIntensitySlider: document.getElementById('ambientIntensitySlider'),
      ambientIntensityVal: document.getElementById('ambientIntensityVal'),
      crossfadeSlider: document.getElementById('crossfadeSlider'),
      crossfadeVal: document.getElementById('crossfadeVal'),
      motionToggle: document.getElementById('motionToggle'),
      uploadWallpaperBtn: document.getElementById('uploadWallpaperBtn'),

      modalYtUrlInput: document.getElementById('modalYtUrlInput'),
      modalImportYtBtn: document.getElementById('modalImportYtBtn'),
      modalUploadAudioBtn: document.getElementById('modalUploadAudioBtn'),
      ytApiKeyInput: document.getElementById('ytApiKeyInput'),
      saveApiKeyBtn: document.getElementById('saveApiKeyBtn'),
      googleClientIdInput: document.getElementById('googleClientIdInput'),
      googleSignInBtn: document.getElementById('googleSignInBtn')
    };
  }

  async initializeFromStore() {
    const st = store.state;

    // Show detected Origin & File-protocol warning in modal
    const isFileProto = window.location.protocol === 'file:';
    if (this.els.fileProtocolWarning) {
      this.els.fileProtocolWarning.classList.toggle('is-visible', isFileProto);
    }
    if (this.els.currentOriginText) {
      this.els.currentOriginText.textContent = isFileProto
        ? 'http://localhost:3456'
        : window.location.origin;
    }

    this.bgEngine.applySettings(st);
    this.turntable.applyAppearance(st);
    this.audioManager.setVolume(st.volume, st.isMuted);
    this.audioManager.setVinylCrackle(st.vinylCrackle);
    this.syncSettingsControlsUI(st);
    this.syncTransportModesUI(st);
    this.syncVolumeUI(st.volume, st.isMuted);
    this.updateQueueBadge();
    this.updateAccountUI();

    const initialTrack = store.getCurrentTrack();
    if (initialTrack) {
      this.currentDuration = initialTrack.duration || 0;
      this.currentTime = Math.min(st.savedPosition || 0, this.currentDuration || Infinity);
      const art = initialTrack.artwork || 'assets/covers/rain-vinyl.svg';
      document.getElementById('vinylCenterArt').src = art;

      const initProg = this.currentDuration > 0 ? this.currentTime / this.currentDuration : 0;
      this.turntable.syncPlaybackState({
        isPlaying: false,
        progress: initProg,
        duration: this.currentDuration
      });
      this.updateProgressUI(this.currentTime, this.currentDuration);
      this.updateTrackHeaderUI(initialTrack);
      this.bgEngine.updateForTrack(initialTrack, st);

      await this.audioManager.loadTrack(initialTrack, {
        startSeconds: this.currentTime,
        autoPlay: false,
        useVinylLockArt: st.lockScreenVinylArt
      });
    }

    if (st.keepAwake) this.setKeepAwake(true);

    // If user still has an active Google OAuth token, auto-sync their YouTube Music library!
    if (this.oauthManager.isSignedIn()) {
      this.oauthManager
        .syncFullYouTubeMusicLibrary()
        .then(() => {
          this.updateAccountUI();
          if (this.activeTab === 'youtube') this.renderTrackList();
        })
        .catch(() => {
          this.oauthManager.signOut();
          this.updateAccountUI();
        });
    }

    this.renderTrackList();
  }

  /* ========================================================================
     YouTube Music Account Sign-In & Instant Library Playback
     ======================================================================== */

  updateAccountUI() {
    const signedIn = this.oauthManager.isSignedIn();
    const profile = this.oauthManager.userProfile;

    if (signedIn) {
      this.els.ytAccountHeaderBtn.classList.add('is-connected');
      const displayName = profile?.name || 'YouTube Music';
      this.els.ytAccountBtnLabel.textContent = `${displayName} • Đã kết nối`;
      if (profile?.picture) {
        this.els.ytAccountAvatar.src = profile.picture;
        this.els.ytAccountHeaderBtn.classList.add('has-avatar');
        this.els.modalUserPic.src = profile.picture;
      } else {
        this.els.ytAccountHeaderBtn.classList.remove('has-avatar');
      }
      this.els.connectedAccountBanner.classList.add('is-visible');
      this.els.modalUserName.textContent = displayName;
      this.els.modalUserEmail.textContent =
        profile?.email ||
        `${this.oauthManager.likedTracks.length} bài đã thích • ${this.oauthManager.personalPlaylists.length} playlist`;
    } else if (profile?.expired && store.state.googleClientId) {
      this.els.ytAccountHeaderBtn.classList.remove('is-connected');
      this.els.ytAccountBtnLabel.textContent = `↻ Kết nối lại (${profile.name || 'YouTube Music'})`;
      this.els.connectedAccountBanner.classList.remove('is-visible');
    } else {
      this.els.ytAccountHeaderBtn.classList.remove('is-connected', 'has-avatar');
      this.els.ytAccountBtnLabel.textContent = 'Đăng nhập YouTube Music';
      this.els.connectedAccountBanner.classList.remove('is-visible');
    }

    const showSubToolbar = this.activeTab === 'youtube' && signedIn;
    this.els.ytmLibraryToolbar.classList.toggle('is-visible', showSubToolbar);
    if (showSubToolbar) {
      this.els.ytmPlayAllBtn.style.display =
        this.ytSubView === 'liked' || this.ytSubView === 'search' ? 'inline-flex' : 'none';
    }
  }

  async triggerGoogleSignInFlow(silentReconnect = false) {
    if (window.location.protocol === 'file:') {
      this.openSettingsModal('pane-youtube');
      showToast('Hãy nhấn nút chuyển sang http://localhost:3456 để đăng nhập tài khoản Google.', {
        isError: true,
        actionLabel: 'Mở localhost:3456 ↗',
        onAction: () => {
          window.location.href = 'http://localhost:3456';
        }
      });
      return;
    }

    const clientId = (
      this.els.googleClientIdInput.value.trim() ||
      store.state.googleClientId ||
      ''
    ).trim();

    if (!clientId) {
      this.openSettingsModal('pane-youtube');
      setTimeout(() => this.els.googleClientIdInput.focus(), 120);
      showToast('Nhập mã Google OAuth Client ID 1 lần đầu để kích hoạt đăng nhập.');
      return;
    }

    store.update({ googleClientId: clientId }, true);
    this.els.googleClientIdInput.value = clientId;

    try {
      showToast('Đang xác thực tài khoản Google & đồng bộ thư viện YouTube Music…');
      const library = await this.oauthManager.signIn(clientId, silentReconnect);
      this.closeSettingsModal();
      this.updateAccountUI();

      // Immediately open the user's YouTube Music library & start playing without needing any link!
      if (library.likedTracks.length > 0) {
        this.ytSubView = 'liked';
        this.syncYtSubPillUI();
        this.switchTab('youtube');

        // Load their Liked Music straight into the turntable queue & start spinning!
        store.update(
          {
            queue: library.likedTracks,
            currentTrackId: library.likedTracks[0].id,
            savedPosition: 0
          },
          true
        );
        this.updateQueueBadge();
        await this.selectAndPlayTrack(library.likedTracks[0].id, true);
        showToast(
          `Xin chào ${library.profile?.name || ''}! Đang phát ${library.likedTracks.length} bài Nhạc Đã Thích của bạn.`
        );
      } else if (library.playlists.length > 0) {
        this.ytSubView = 'playlists';
        this.syncYtSubPillUI();
        this.switchTab('youtube');
        showToast(
          `Đã đồng bộ ${library.playlists.length} Playlist cá nhân! Chọn 1 playlist bất kỳ để nghe ngay.`
        );
      } else {
        this.ytSubView = 'search';
        this.syncYtSubPillUI();
        this.switchTab('youtube');
        this.els.searchInput.focus();
        showToast('Đã đăng nhập YouTube Music! Gõ tên bài hát bất kỳ vào ô tìm kiếm để nghe ngay.');
      }
    } catch (err) {
      showToast(err.message || 'Đăng nhập Google chưa hoàn tất.', { isError: true });
    }
  }

  syncYtSubPillUI() {
    document.querySelectorAll('.ytm-subpill-btn').forEach((b) => {
      b.classList.toggle('is-active', b.dataset.ytsub === this.ytSubView);
    });
    this.updateAccountUI();
  }

  /* ========================================================================
     Synchronized Playback & Tonearm Controls
     ======================================================================== */

  async togglePlayPause() {
    if (this.isPlaying) this.pausePlayback();
    else await this.startPlayback();
  }

  async startPlayback() {
    const track = store.getCurrentTrack();
    if (!track) return;

    const prog = this.currentDuration > 0 ? this.currentTime / this.currentDuration : 0;
    this.turntable.syncPlaybackState({
      isPlaying: true,
      progress: prog,
      duration: this.currentDuration
    });
    this.setPlayingUI(true);

    await this.audioManager.play();
    store.recordHistory(track);
    if (this.activeTab === 'history') this.renderTrackList();
  }

  pausePlayback() {
    this.audioManager.pause();
    this.setPlayingUI(false);
    const prog = this.currentDuration > 0 ? this.currentTime / this.currentDuration : 0;
    this.turntable.syncPlaybackState({
      isPlaying: false,
      progress: prog,
      duration: this.currentDuration
    });
    store.update({ savedPosition: Math.floor(this.currentTime) }, true);
  }

  async handleTonearmPlayRequest(seekProgressOrNull) {
    const track = store.getCurrentTrack();
    if (!track) return;

    if (seekProgressOrNull !== null && Number.isFinite(seekProgressOrNull) && this.currentDuration > 0) {
      const targetSec = seekProgressOrNull * this.currentDuration;
      this.currentTime = targetSec;
      this.audioManager.seekToSeconds(targetSec);
      this.updateProgressUI(targetSec, this.currentDuration);
    }

    this.setPlayingUI(true);
    const prog = this.currentDuration > 0 ? this.currentTime / this.currentDuration : 0;
    this.turntable.syncPlaybackState({
      isPlaying: true,
      progress: prog,
      duration: this.currentDuration
    });
    await this.audioManager.play();
    store.recordHistory(track);
  }

  handleTonearmSeek(progress0to1) {
    if (this.currentDuration > 0) {
      const sec = progress0to1 * this.currentDuration;
      this.currentTime = sec;
      this.audioManager.seekToSeconds(sec);
      this.updateProgressUI(sec, this.currentDuration);
    }
  }

  async selectAndPlayTrack(trackId, autoPlay = true) {
    const nextTrack = store.state.queue.find((t) => t.id === trackId);
    if (!nextTrack) return;

    const isDifferent = store.state.currentTrackId !== nextTrack.id;
    store.update({ currentTrackId: nextTrack.id, savedPosition: 0 }, true);

    this.currentTime = 0;
    this.currentDuration = nextTrack.duration || 0;
    this.activeLyricIndex = -1;
    this.updateTrackHeaderUI(nextTrack);
    this.updateProgressUI(0, this.currentDuration);
    this.renderTrackList();

    if (isDifferent) {
      this.turntable.animateTrackChange(nextTrack.artwork);
      this.bgEngine.updateForTrack(nextTrack, store.state);
    }

    await this.audioManager.loadTrack(nextTrack, {
      startSeconds: 0,
      autoPlay,
      useVinylLockArt: store.state.lockScreenVinylArt
    });

    if (autoPlay) {
      this.setPlayingUI(true);
      this.turntable.syncPlaybackState({
        isPlaying: true,
        progress: 0,
        duration: this.currentDuration
      });
      store.recordHistory(nextTrack);
    }
  }

  async nextTrack(fromAutoEnd = false) {
    const { queue, currentTrackId, shuffle, repeatMode } = store.state;
    if (!queue.length) return;

    if (fromAutoEnd && repeatMode === 'one') {
      this.audioManager.seekToSeconds(0);
      await this.audioManager.play();
      return;
    }

    const curIdx = queue.findIndex((t) => t.id === currentTrackId);
    let nextIdx = 0;

    if (shuffle && queue.length > 1) {
      do {
        nextIdx = Math.floor(Math.random() * queue.length);
      } while (nextIdx === curIdx);
    } else {
      nextIdx = curIdx + 1;
      if (nextIdx >= queue.length) {
        if (fromAutoEnd && repeatMode === 'off') {
          this.pausePlayback();
          this.audioManager.seekToSeconds(0);
          this.updateProgressUI(0, this.currentDuration);
          return;
        }
        nextIdx = 0;
      }
    }

    await this.selectAndPlayTrack(queue[nextIdx].id, true);
  }

  async prevTrack() {
    if (this.currentTime > 3.5) {
      this.audioManager.seekToSeconds(0);
      this.currentTime = 0;
      this.updateProgressUI(0, this.currentDuration);
      this.turntable.syncProgressOnly(0, this.currentDuration);
      return;
    }

    const { queue, currentTrackId } = store.state;
    if (!queue.length) return;
    const curIdx = queue.findIndex((t) => t.id === currentTrackId);
    const prevIdx = curIdx <= 0 ? queue.length - 1 : curIdx - 1;
    await this.selectAndPlayTrack(queue[prevIdx].id, true);
  }

  /* ========================================================================
     Audio Provider Event Callbacks
     ======================================================================== */

  handleAudioTimeUpdate(cur, dur) {
    this.currentTime = cur;
    if (dur > 0) this.currentDuration = dur;

    const progress = this.currentDuration > 0 ? cur / this.currentDuration : 0;
    this.turntable.syncProgressOnly(progress, this.currentDuration);

    if (!this.isUserSeekingBar) {
      this.updateProgressUI(cur, this.currentDuration);
    }

    if (this.activeTab === 'lyrics') {
      this.syncActiveLyricHighlight(progress);
    }

    const now = Date.now();
    if (now - this.lastPosSaveTs > 3000) {
      this.lastPosSaveTs = now;
      store.update({ savedPosition: Math.floor(cur) });
    }
  }

  handleAudioDurationChange(dur) {
    if (dur > 0) {
      this.currentDuration = dur;
      this.updateProgressUI(this.currentTime, dur);

      const curTrack = store.getCurrentTrack();
      if (curTrack && !curTrack.duration) {
        const updatedQueue = store.state.queue.map((t) =>
          t.id === curTrack.id ? { ...t, duration: Math.round(dur) } : t
        );
        store.update({ queue: updatedQueue });
        if (this.activeTab === 'queue') this.renderTrackList();
      }
    }
  }

  handleAudioPlayStateChange(playing) {
    this.setPlayingUI(playing);
    const prog = this.currentDuration > 0 ? this.currentTime / this.currentDuration : 0;
    this.turntable.syncPlaybackState({
      isPlaying: playing,
      progress: prog,
      duration: this.currentDuration
    });
  }

  handleTrackEnded() {
    this.nextTrack(true);
  }

  handleAudioError(message, failedTrack) {
    this.setPlayingUI(false);
    this.turntable.syncPlaybackState({
      isPlaying: false,
      progress: 0,
      duration: this.currentDuration
    });

    if (failedTrack && failedTrack.sourceType === 'youtube') {
      const deepLink = getYouTubeMusicDeepLink(failedTrack);
      showToast(message, {
        isError: true,
        actionLabel: 'Mở trên YouTube Music ↗',
        onAction: () => window.open(deepLink, '_blank', 'noopener')
      });
    } else {
      showToast(message, { isError: true });
    }
  }

  handleLiveYouTubeMetadata(meta) {
    const curTrack = store.getCurrentTrack();
    if (!curTrack || curTrack.sourceType !== 'youtube') return;

    const newArt = meta.youtubeId
      ? `https://i.ytimg.com/vi/${meta.youtubeId}/hqdefault.jpg`
      : curTrack.artwork;

    if (meta.title) {
      this.els.nowPlayingTitle.textContent = meta.title;
      this.els.heroCreditsTitle.textContent = `${meta.title} – ${meta.artist || ''}`;
    }
    if (meta.artist) {
      this.els.nowPlayingArtist.textContent = meta.artist;
      this.els.heroCreditsArtist.textContent = `Nghệ sĩ: ${meta.artist}`;
    }
    if (newArt && newArt !== curTrack.artwork) {
      document.getElementById('vinylCenterArt').src = newArt;
      if (this.els.bottomMiniCover) this.els.bottomMiniCover.src = newArt;
      this.bgEngine.updateForTrack({ ...curTrack, artwork: newArt }, store.state);
    }
  }

  /* ========================================================================
     UI Rendering & Personal YouTube Music Views
     ======================================================================== */

  setPlayingUI(playing) {
    this.isPlaying = playing;
    document.body.classList.toggle('is-playing', playing);
    this.els.playIconSvg.style.display = playing ? 'none' : 'block';
    this.els.pauseIconSvg.style.display = playing ? 'block' : 'none';
  }

  updateQueueBadge() {
    if (this.els.queueCountBadge) {
      this.els.queueCountBadge.textContent = String(store.state.queue.length);
    }
  }

  updateTrackHeaderUI(track) {
    if (!track) return;
    const art = track.artwork || 'assets/covers/rain-vinyl.svg';
    this.els.nowPlayingTitle.textContent = track.title;
    this.els.nowPlayingArtist.textContent = track.artist;
    if (this.els.bottomMiniCover) this.els.bottomMiniCover.src = art;

    if (this.els.heroCreditsTitle) {
      this.els.heroCreditsTitle.textContent = `${track.title} – ${track.artist}`;
    }
    if (this.els.heroCreditsArtist) {
      this.els.heroCreditsArtist.textContent = track.composer
        ? `Sáng tác: ${track.composer}`
        : `Nghệ sĩ: ${track.artist}`;
    }
    if (this.els.heroCreditsAlbum) {
      this.els.heroCreditsAlbum.textContent = `Album: ${track.album || 'VINYL Selection'}`;
    }

    const isFav = store.isFavorite(track.id);
    this.els.favCurrentBtn.classList.toggle('is-favorited', isFav);
    this.els.favCurrentBtn.querySelector('svg').setAttribute('fill', isFav ? 'currentColor' : 'none');

    this.updateSourceBadges(track.sourceType, track);
  }

  updateSourceBadges(sourceType, track) {
    const isYT = sourceType === 'youtube';
    const isLocal = sourceType === 'local';

    if (this.els.sourceStatusText) {
      this.els.sourceStatusText.textContent = isYT
        ? 'Đang phát từ YouTube Music • Kéo cần kim để tua hoặc nhấc ra để dừng'
        : isLocal
          ? 'Tệp nhạc cá nhân • Hỗ trợ phát nền & màn hình khóa'
          : 'Kéo cần kim vào đĩa để phát • Nhấc ra ngoài để tạm dừng';
    }

    if (this.els.youtubeOfficialDock) {
      this.els.youtubeOfficialDock.classList.toggle('is-visible', isYT);
    }
    if (this.els.openInYtMusicBtn) {
      this.els.openInYtMusicBtn.style.display = isYT ? 'inline-flex' : 'none';
      if (isYT && track) {
        const deepLink = getYouTubeMusicDeepLink(track);
        this.els.openInYtMusicBtn.href = deepLink;
        if (this.els.dockOpenYtMusicLink) this.els.dockOpenYtMusicLink.href = deepLink;
      }
    }
  }

  updateProgressUI(curSec, totalSec) {
    this.els.timeCurrent.textContent = formatSeconds(curSec);
    if (totalSec > 0) {
      this.els.timeTotal.textContent = formatSeconds(totalSec);
      const permille = Math.max(0, Math.min(1000, Math.round((curSec / totalSec) * 1000)));
      this.els.seekSlider.value = String(permille);
      this.els.seekSlider.style.setProperty('--seek-pct', `${(permille / 10).toFixed(1)}%`);
      this.els.seekSlider.disabled = false;
    } else {
      this.els.timeTotal.textContent = 'LIVE';
      this.els.seekSlider.value = '0';
      this.els.seekSlider.style.setProperty('--seek-pct', '100%');
      this.els.seekSlider.disabled = true;
    }
  }

  syncTransportModesUI(st) {
    this.els.shuffleBtn.classList.toggle('is-active', Boolean(st.shuffle));
    const rep = st.repeatMode || 'off';
    this.els.repeatBtn.classList.toggle('is-active', rep !== 'off');
    this.els.repeatOneBadge.style.display = rep === 'one' ? 'block' : 'none';
  }

  syncVolumeUI(vol, muted) {
    const pct = muted ? 0 : Math.round(vol * 100);
    this.els.volumeSlider.value = String(pct);
    this.els.volumeSlider.style.setProperty('--vol-pct', `${pct}%`);
    this.els.volIconOn.style.display = muted || pct === 0 ? 'none' : 'block';
    this.els.volIconMuted.style.display = muted || pct === 0 ? 'block' : 'none';
  }

  syncSettingsControlsUI(st) {
    document.querySelectorAll('#themeCardsGrid .theme-option-card').forEach((btn) => {
      btn.classList.toggle('is-selected', btn.dataset.theme === st.turntableTheme);
    });
    document.querySelectorAll('#vinylColorGrid .vinyl-color-chip').forEach((btn) => {
      btn.classList.toggle('is-selected', btn.dataset.vcolor === st.vinylColor);
    });
    document.querySelectorAll('.rpm-setting-chip, .deck-rpm-switch .rpm-btn').forEach((btn) => {
      btn.classList.toggle('is-selected', btn.dataset.rpm === st.spinRpmMode);
      btn.classList.toggle('is-active', btn.dataset.rpm === st.spinRpmMode);
    });
    document.querySelectorAll('#bgModeGrid .mode-chip-btn').forEach((btn) => {
      btn.classList.toggle('is-selected', btn.dataset.bgmode === st.bgMode);
    });

    const cracklePct = Math.round((st.vinylCrackle || 0) * 100);
    this.els.crackleSlider.value = String(cracklePct);
    this.els.crackleValLabel.textContent = `${cracklePct}%`;
    this.els.lockVinylArtToggle.checked = Boolean(st.lockScreenVinylArt);
    this.els.keepAwakeToggle.checked = Boolean(st.keepAwake);
    this.els.focusWakeLabel.textContent = `Giữ sáng: ${st.keepAwake ? 'Bật' : 'Tắt'}`;
    this.els.topWakeQuickBtn?.classList.toggle('is-active', Boolean(st.keepAwake));

    this.els.bgBlurSlider.value = String(st.bgBlur);
    this.els.bgBlurVal.textContent = `${st.bgBlur}px`;
    this.els.bgBrightnessSlider.value = String(st.bgBrightness);
    this.els.bgBrightnessVal.textContent = `${st.bgBrightness}%`;
    this.els.deckOpacitySlider.value = String(st.deckOpacity);
    this.els.deckOpacityVal.textContent = `${st.deckOpacity}%`;
    this.els.ambientIntensitySlider.value = String(st.ambientIntensity);
    this.els.ambientIntensityVal.textContent = `${st.ambientIntensity}%`;
    this.els.crossfadeSlider.value = String(Math.round(st.crossfadeDuration * 10));
    this.els.crossfadeVal.textContent = `${st.crossfadeDuration.toFixed(1)} giây`;
    this.els.motionToggle.checked = Boolean(st.motionEnabled);

    this.els.ytApiKeyInput.value = st.youtubeApiKey || '';
    this.els.googleClientIdInput.value = st.googleClientId || '';
  }

  renderLyricsView() {
    const container = this.els.trackListContainer;
    container.innerHTML = '';
    const curTrack = store.getCurrentTrack();
    const lines =
      curTrack?.lyrics && curTrack.lyrics.length
        ? curTrack.lyrics
        : [
            `♪ ${curTrack?.title || 'Giai điệu đĩa than'}`,
            `Biểu diễn bởi ${curTrack?.artist || 'Nghệ sĩ'}`,
            'Đang phát trên mâm đĩa than VINYL 33⅓ vòng/phút',
            'Kéo nhẹ cần kim trắng vào rãnh đĩa để tua đến đoạn mong muốn',
            'Nhấc cần kim ra ngoài mặt đĩa để tạm dừng thưởng thức'
          ];

    lines.forEach((line, idx) => {
      const div = document.createElement('div');
      div.className = 'lyric-line';
      div.textContent = line;
      div.addEventListener('click', () => {
        if (this.currentDuration > 0) {
          const targetProg = idx / Math.max(1, lines.length);
          this.audioManager.seekToProgress(targetProg);
          if (!this.isPlaying) this.startPlayback();
        }
      });
      container.appendChild(div);
    });

    const prog = this.currentDuration > 0 ? this.currentTime / this.currentDuration : 0;
    this.activeLyricIndex = -1;
    this.syncActiveLyricHighlight(prog);
  }

  syncActiveLyricHighlight(progress0to1) {
    const lines = this.els.trackListContainer.querySelectorAll('.lyric-line');
    if (!lines.length) return;
    const idx = Math.min(lines.length - 1, Math.max(0, Math.floor(progress0to1 * lines.length)));
    if (idx === this.activeLyricIndex) return;
    this.activeLyricIndex = idx;

    lines.forEach((el, i) => {
      el.classList.toggle('is-active', i === idx);
      if (i === idx) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
  }

  renderYouTubeMusicHub() {
    const container = this.els.trackListContainer;
    container.innerHTML = '';
    const signedIn = this.oauthManager.isSignedIn();

    // If NOT signed in yet, show prominent 1-click Login Banner above search/curated results!
    if (!signedIn) {
      const card = document.createElement('div');
      card.className = 'ytm-connect-card';
      const hasClientId = Boolean(store.state.googleClientId);
      const isFile = window.location.protocol === 'file:';

      card.innerHTML = `
        <div class="ytm-connect-title">Kết nối trực tiếp Tài khoản YouTube Music của bạn</div>
        <div class="ytm-connect-desc">
          Đăng nhập tài khoản Google để tự động hiển thị toàn bộ <strong>Bài hát Đã thích, Playlist cá nhân, Nghệ sĩ theo dõi</strong> và <strong>tìm kiếm mọi bài hát trực tiếp</strong> ngay trên máy phát đĩa than mà không cần gửi link.
        </div>
        <div class="ytm-connect-actions">
          ${
            isFile
              ? `<a class="primary-action-btn" href="http://localhost:3456" style="text-decoration:none;">Mở trên localhost:3456 để Đăng nhập ↗</a>`
              : `<button type="button" class="primary-action-btn ytm-card-login-btn">
                  ${hasClientId ? 'Đăng nhập YouTube Music ngay' : 'Thiết lập & Đăng nhập Google (60 giây)'}
                </button>`
          }
        </div>
      `;

      card.querySelector('.ytm-card-login-btn')?.addEventListener('click', () => {
        this.triggerGoogleSignInFlow(false);
      });
      container.appendChild(card);

      // Below banner, render search results or curated YouTube Music selection
      this.appendTrackRows(container, this.youtubeSearchResults, {
        allowReorder: false,
        isDiscoveryTab: true
      });
      return;
    }

    // Signed In! Render selected personal sub-view: 'liked' | 'playlists' | 'artists' | 'search'
    if (this.ytSubView === 'playlists') {
      const pls = this.oauthManager.personalPlaylists;
      if (!pls.length) {
        container.innerHTML =
          '<div class="empty-list-state">Tài khoản chưa có playlist cá nhân nào. Hãy chuyển sang mục "Nhạc Đã Thích" hoặc gõ tên bài hát vào ô tìm kiếm!</div>';
        return;
      }
      pls.forEach((pl) => {
        const el = document.createElement('div');
        el.className = 'ytm-collection-card';
        el.innerHTML = `
          <img class="ytm-collection-thumb" src="${pl.artwork}" alt="" loading="lazy" />
          <div class="ytm-collection-meta">
            <div class="ytm-collection-title">${escapeHtml(pl.title)}</div>
            <div class="ytm-collection-sub">${pl.count} bài hát • Nhấn để phát toàn bộ trên đĩa than</div>
          </div>
          <span class="mini-btn">▶ Phát ngay</span>
        `;
        el.addEventListener('click', async () => {
          try {
            showToast(`Đang mở playlist "${pl.title}"…`);
            const tracks = await fetchPlaylistTracksOfficial(
              pl.id,
              store.state.youtubeApiKey,
              this.oauthManager.accessToken
            );
            if (!tracks.length) {
              showToast('Playlist này hiện chưa có bài hát khả dụng.', { isError: true });
              return;
            }
            store.update(
              {
                queue: tracks,
                currentTrackId: tracks[0].id,
                savedPosition: 0
              },
              true
            );
            this.updateQueueBadge();
            this.switchTab('queue');
            await this.selectAndPlayTrack(tracks[0].id, true);
            showToast(`Đang phát ${tracks.length} bài từ "${pl.title}"!`);
          } catch (err) {
            showToast(err.message || 'Không thể tải playlist này.', { isError: true });
          }
        });
        container.appendChild(el);
      });
      return;
    }

    if (this.ytSubView === 'artists') {
      const subs = this.oauthManager.subscriptions;
      if (!subs.length) {
        container.innerHTML =
          '<div class="empty-list-state">Chưa tìm thấy kênh nghệ sĩ theo dõi. Hãy gõ tên ca sĩ bất kỳ vào ô tìm kiếm phía trên!</div>';
        return;
      }
      subs.forEach((artist) => {
        const el = document.createElement('div');
        el.className = 'ytm-collection-card';
        el.innerHTML = `
          <img class="ytm-collection-thumb artist-round" src="${artist.artwork}" alt="" loading="lazy" />
          <div class="ytm-collection-meta">
            <div class="ytm-collection-title">${escapeHtml(artist.title)}</div>
            <div class="ytm-collection-sub">Kênh đang theo dõi • Nhấn để nghe các bài mới nhất</div>
          </div>
          <span class="mini-btn">▶ Nghe kênh</span>
        `;
        el.addEventListener('click', async () => {
          try {
            showToast(`Đang tải các bài hát của ${artist.title}…`);
            const tracks = await fetchChannelTracksOfficial(
              artist.channelId,
              artist.title,
              store.state.youtubeApiKey,
              this.oauthManager.accessToken
            );
            if (!tracks.length) {
              showToast('Không tìm thấy bài hát cho phép phát nhúng từ kênh này.', { isError: true });
              return;
            }
            store.update(
              {
                queue: tracks,
                currentTrackId: tracks[0].id,
                savedPosition: 0
              },
              true
            );
            this.updateQueueBadge();
            this.switchTab('queue');
            await this.selectAndPlayTrack(tracks[0].id, true);
            showToast(`Đang phát tuyển tập của ${artist.title}!`);
          } catch (err) {
            showToast(err.message || 'Lỗi tải kênh nghệ sĩ.', { isError: true });
          }
        });
        container.appendChild(el);
      });
      return;
    }

    const list =
      this.ytSubView === 'liked' ? this.oauthManager.likedTracks : this.youtubeSearchResults;

    if (!list.length) {
      container.innerHTML =
        this.ytSubView === 'liked'
          ? '<div class="empty-list-state">Chưa có bài hát Đã thích nào. Gõ tên bài hát vào ô tìm kiếm phía trên để nghe ngay!</div>'
          : '<div class="empty-list-state">Gõ tên bài hát hoặc ca sĩ vào ô tìm kiếm phía trên để tìm trực tiếp trên YouTube Music.</div>';
      return;
    }

    this.appendTrackRows(container, list, { allowReorder: false, isDiscoveryTab: true });
  }

  renderTrackList() {
    this.updateQueueBadge();
    this.updateAccountUI();

    if (this.activeTab === 'lyrics') {
      this.renderLyricsView();
      return;
    }

    if (this.activeTab === 'youtube') {
      this.renderYouTubeMusicHub();
      return;
    }

    const container = this.els.trackListContainer;
    if (!container) return;
    container.innerHTML = '';

    const q = this.searchQuery.trim().toLowerCase();
    let tracksToRender = [];
    let allowReorder = false;

    if (this.activeTab === 'queue') {
      tracksToRender = store.state.queue;
      allowReorder = !q;
    } else if (this.activeTab === 'favorites') {
      const favSet = new Set(store.state.favorites);
      tracksToRender = store.state.queue.filter((t) => favSet.has(t.id));
    } else if (this.activeTab === 'history') {
      tracksToRender = store.state.history.map((h) => h.track);
    }

    if (q) {
      tracksToRender = tracksToRender.filter(
        (t) =>
          t.title.toLowerCase().includes(q) ||
          t.artist.toLowerCase().includes(q) ||
          (t.album && t.album.toLowerCase().includes(q))
      );
    }

    if (!tracksToRender.length) {
      const empty = document.createElement('div');
      empty.className = 'empty-list-state';
      empty.textContent =
        this.activeTab === 'favorites'
          ? 'Chưa có bài hát yêu thích nào. Nhấn biểu tượng trái tim để lưu bài hát.'
          : this.activeTab === 'history'
            ? 'Lịch sử nghe nhạc sẽ xuất hiện khi bạn bắt đầu phát đĩa than.'
            : 'Không có bài hát nào trong hàng đợi khớp từ khóa. Nhấn Enter để tìm trực tiếp trên YouTube Music!';
      container.appendChild(empty);
      return;
    }

    this.appendTrackRows(container, tracksToRender, { allowReorder, isDiscoveryTab: false });
  }

  appendTrackRows(container, tracks, { allowReorder = false, isDiscoveryTab = false }) {
    tracks.forEach((track, index) => {
      const isCurrent = store.state.currentTrackId === track.id;
      const isFav = store.isFavorite(track.id);
      const row = document.createElement('div');
      row.className = `track-item${isCurrent ? ' is-current' : ''}`;
      row.dataset.id = track.id;

      if (allowReorder) {
        row.draggable = true;
        row.addEventListener('dragstart', (e) => {
          this.draggedQueueIndex = index;
          row.classList.add('dragging');
          e.dataTransfer.effectAllowed = 'move';
        });
        row.addEventListener('dragend', () => {
          row.classList.remove('dragging');
          container.querySelectorAll('.drag-over').forEach((el) => el.classList.remove('drag-over'));
        });
        row.addEventListener('dragover', (e) => {
          e.preventDefault();
          row.classList.add('drag-over');
        });
        row.addEventListener('dragleave', () => row.classList.remove('drag-over'));
        row.addEventListener('drop', (e) => {
          e.preventDefault();
          row.classList.remove('drag-over');
          if (this.draggedQueueIndex !== null && this.draggedQueueIndex !== index) {
            store.reorderQueue(this.draggedQueueIndex, index);
            this.draggedQueueIndex = null;
            this.renderTrackList();
          }
        });
      }

      const sourceBadge =
        track.sourceType === 'youtube'
          ? '<span class="source-mini-dot yt">YT</span>'
          : track.sourceType === 'local'
            ? '<span class="source-mini-dot">Tệp máy</span>'
            : '<span class="source-mini-dot">Studio</span>';

      const durText = track.duration > 0 ? formatSeconds(track.duration) : 'LIVE';

      row.innerHTML = `
        ${allowReorder ? '<span class="drag-grip" title="Kéo thả để đổi thứ tự phát">⋮⋮</span>' : ''}
        <div class="track-thumb-wrap">
          <img src="${track.artwork || 'assets/covers/rain-vinyl.svg'}" alt="" loading="lazy" />
          <div class="playing-eq-overlay">
            <span class="eq-bar"></span>
            <span class="eq-bar"></span>
            <span class="eq-bar"></span>
          </div>
        </div>
        <div class="track-info-col">
          <div class="track-item-title">${escapeHtml(track.title)}</div>
          <div class="track-item-sub">${sourceBadge} <span>${escapeHtml(track.artist)}</span></div>
        </div>
        <div class="track-right-col">
          <span class="track-duration">${durText}</span>
          ${
            isDiscoveryTab
              ? `<button type="button" class="row-icon-btn add-queue-btn" title="Thêm vào danh sách phát">+</button>`
              : `
                <button type="button" class="row-icon-btn fav-row-btn ${isFav ? 'fav-active' : ''}" title="Yêu thích">♥</button>
                ${
                  this.activeTab === 'queue' && store.state.queue.length > 1
                    ? `<button type="button" class="row-icon-btn remove-row-btn" title="Xóa khỏi hàng đợi">✕</button>`
                    : ''
                }
              `
          }
        </div>
      `;

      row.addEventListener('click', (e) => {
        if (e.target.closest('.row-icon-btn') || e.target.closest('.drag-grip')) return;
        if (isDiscoveryTab) {
          store.addTrackToQueue(track, true);
          this.updateQueueBadge();
          this.selectAndPlayTrack(track.id, true);
        } else {
          if (!store.state.queue.some((t) => t.id === track.id)) {
            store.addTrackToQueue(track, false);
          }
          this.selectAndPlayTrack(track.id, true);
        }
        this.els.playlistColumn.classList.remove('sheet-open');
      });

      row.querySelector('.add-queue-btn')?.addEventListener('click', (e) => {
        e.stopPropagation();
        store.addTrackToQueue(track, false);
        this.updateQueueBadge();
        showToast(`Đã thêm "${track.title}" vào danh sách phát.`);
      });

      row.querySelector('.fav-row-btn')?.addEventListener('click', (e) => {
        e.stopPropagation();
        store.toggleFavorite(track.id);
        if (store.state.currentTrackId === track.id) this.updateTrackHeaderUI(track);
        this.renderTrackList();
      });

      row.querySelector('.remove-row-btn')?.addEventListener('click', (e) => {
        e.stopPropagation();
        const wasCurrent = store.state.currentTrackId === track.id;
        if (store.removeTrackFromQueue(track.id)) {
          this.updateQueueBadge();
          if (wasCurrent) {
            const newCur = store.getCurrentTrack();
            if (newCur) this.selectAndPlayTrack(newCur.id, this.isPlaying);
          } else {
            this.renderTrackList();
          }
        }
      });

      container.appendChild(row);
    });
  }

  /* ========================================================================
     Live YouTube Search, URL Import & Local Audio Upload
     ======================================================================== */

  async runLiveYouTubeSearch(query) {
    const q = (query || '').trim();
    if (!q) return;

    this.ytSubView = 'search';
    this.syncYtSubPillUI();
    this.switchTab('youtube');

    try {
      const res = await searchYouTubeOfficial(
        q,
        store.state.youtubeApiKey,
        this.oauthManager.isSignedIn() ? this.oauthManager.accessToken : ''
      );
      this.youtubeSearchResults = res.items;
      this.renderTrackList();
      if (res.mode === 'curated') {
        showToast('Hãy đăng nhập YouTube Music ở góc trên bên phải để tìm kiếm toàn bộ bài hát trực tiếp!');
      }
    } catch (err) {
      if (err.status === 401) {
        this.oauthManager.signOut();
        this.updateAccountUI();
        showToast('Phiên đăng nhập đã hết hạn. Nhấn nút Đăng nhập YouTube Music để kết nối lại.', {
          isError: true
        });
      } else {
        showToast(err.message || 'Lỗi tìm kiếm YouTube Music.', { isError: true });
      }
    }
  }

  async handleImportYouTubeUrl(rawUrl) {
    try {
      showToast('Đang đồng bộ thông tin từ YouTube Music…');
      const result = await importFromYouTubeUrl(
        rawUrl,
        store.state.youtubeApiKey,
        this.oauthManager.isSignedIn() ? this.oauthManager.accessToken : ''
      );

      if (result.tracks.length > 1) {
        store.addTracksToQueue(result.tracks, true);
        await this.selectAndPlayTrack(result.tracks[0].id, true);
        showToast(`Đã thêm ${result.tracks.length} bài hát từ Playlist!`);
      } else if (result.tracks.length === 1) {
        const track = result.tracks[0];
        store.addTrackToQueue(track, true);
        await this.selectAndPlayTrack(track.id, true);
        showToast(`Đang phát "${track.title}" trên đĩa than!`);
      }
      this.switchTab('queue');
    } catch (err) {
      showToast(err.message || 'Không thể nhập đường dẫn YouTube.', { isError: true });
    }
  }

  async handleLocalAudioFiles(fileList) {
    if (!fileList || !fileList.length) return;
    const files = Array.from(fileList);
    showToast(`Đang đọc ${files.length} tệp âm thanh…`);

    const addedTracks = [];
    for (const file of files) {
      const key = `local-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      await mediaDB.saveAudioBlob(key, file);
      const meta = await extractLocalAudioMetadata(file);
      addedTracks.push({
        id: key,
        sourceType: 'local',
        localBlobKey: key,
        title: meta.title,
        artist: meta.artist,
        album: meta.album,
        duration: meta.duration,
        artwork: meta.artwork
      });
    }

    if (addedTracks.length) {
      store.addTracksToQueue(addedTracks, true);
      this.switchTab('queue');
      await this.selectAndPlayTrack(addedTracks[0].id, true);
      showToast(`Đã thêm ${addedTracks.length} bài nhạc cá nhân!`);
    }
  }

  switchTab(tabName) {
    this.activeTab = tabName;
    document.querySelectorAll('.playlist-tabs .tab-btn').forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.tab === tabName);
    });
    this.renderTrackList();
  }

  /* ========================================================================
     Focus Mode (5s Auto-Hide) & Wake Lock
     ======================================================================== */

  enterFocusMode() {
    document.body.classList.add('focus-mode');
    if (document.documentElement.requestFullscreen && !document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => {});
    }
    this.resetFocusIdleTimer();
  }

  exitFocusMode() {
    document.body.classList.remove('focus-mode', 'focus-idle');
    if (this.focusIdleTimer) clearTimeout(this.focusIdleTimer);
    if (document.fullscreenElement && document.exitFullscreen) {
      document.exitFullscreen().catch(() => {});
    }
  }

  resetFocusIdleTimer() {
    if (!document.body.classList.contains('focus-mode')) return;
    document.body.classList.remove('focus-idle');
    if (this.focusIdleTimer) clearTimeout(this.focusIdleTimer);
    this.focusIdleTimer = setTimeout(() => {
      if (document.body.classList.contains('focus-mode')) {
        document.body.classList.add('focus-idle');
      }
    }, 5000);
  }

  async setKeepAwake(enabled) {
    store.update({ keepAwake: enabled });
    this.els.keepAwakeToggle.checked = enabled;
    this.els.focusWakeLabel.textContent = `Giữ sáng: ${enabled ? 'Bật' : 'Tắt'}`;
    this.els.topWakeQuickBtn?.classList.toggle('is-active', enabled);

    if (enabled && 'wakeLock' in navigator) {
      try {
        this.wakeLockSentinel = await navigator.wakeLock.request('screen');
      } catch {
        // Ignore
      }
    } else if (!enabled && this.wakeLockSentinel) {
      try {
        await this.wakeLockSentinel.release();
      } catch {
        // Ignore
      }
      this.wakeLockSentinel = null;
    }
  }

  /* ========================================================================
     DOM Event Wiring
     ======================================================================== */

  bindEvents() {
    // Prominent Top-Right YouTube Music Account Button
    this.els.ytAccountHeaderBtn.addEventListener('click', () => {
      if (this.oauthManager.isSignedIn()) {
        // Already signed in -> Jump straight to their YouTube Music library!
        this.switchTab('youtube');
        this.els.playlistColumn.classList.add('sheet-open');
        document.body.classList.remove('right-panel-collapsed');
      } else if (this.oauthManager.userProfile?.expired && store.state.googleClientId) {
        // Expired session -> 1-click silent reconnect!
        this.triggerGoogleSignInFlow(true);
      } else if (store.state.googleClientId && window.location.protocol !== 'file:') {
        // Client ID already configured -> Popup Google account picker directly!
        this.triggerGoogleSignInFlow(false);
      } else {
        // First time -> Open guided 60-second setup pane
        this.openSettingsModal('pane-youtube');
      }
    });

    // Personal YouTube Music Sub-Filter Pills
    document.querySelectorAll('.ytm-subpill-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.ytSubView = btn.dataset.ytsub;
        this.syncYtSubPillUI();
        this.renderTrackList();
      });
    });

    // Play All Button inside Personal YouTube Music Hub
    this.els.ytmPlayAllBtn.addEventListener('click', async () => {
      const tracks =
        this.ytSubView === 'liked' ? this.oauthManager.likedTracks : this.youtubeSearchResults;
      if (!tracks.length) return;
      store.update(
        {
          queue: tracks,
          currentTrackId: tracks[0].id,
          savedPosition: 0
        },
        true
      );
      this.updateQueueBadge();
      await this.selectAndPlayTrack(tracks[0].id, true);
      showToast(`Đang phát toàn bộ ${tracks.length} bài trên mâm đĩa than!`);
    });

    // Modal Google Account Actions
    this.els.googleSignInBtn.addEventListener('click', () => this.triggerGoogleSignInFlow(false));

    this.els.resyncLibraryBtn.addEventListener('click', async () => {
      try {
        showToast('Đang làm mới thư viện YouTube Music…');
        await this.oauthManager.syncFullYouTubeMusicLibrary();
        this.updateAccountUI();
        this.renderTrackList();
        showToast('Đã đồng bộ dữ liệu mới nhất từ YouTube Music!');
      } catch (err) {
        showToast(err.message || 'Không thể đồng bộ lại.', { isError: true });
      }
    });

    this.els.signOutGoogleBtn.addEventListener('click', () => {
      this.oauthManager.signOut();
      this.updateAccountUI();
      this.renderTrackList();
      showToast('Đã đăng xuất tài khoản Google.');
    });

    this.els.copyOriginCodeBtn.addEventListener('click', () => {
      const originStr = this.els.currentOriginText.textContent;
      navigator.clipboard?.writeText(originStr);
      showToast(`Đã sao chép: ${originStr}`);
    });

    // Primary Transport Controls
    this.els.playPauseBtn.addEventListener('click', () => this.togglePlayPause());
    this.els.nextBtn.addEventListener('click', () => this.nextTrack(false));
    this.els.prevBtn.addEventListener('click', () => this.prevTrack());

    this.els.shuffleBtn.addEventListener('click', () => {
      const nextShuffle = !store.state.shuffle;
      store.update({ shuffle: nextShuffle }, true);
      this.syncTransportModesUI(store.state);
      showToast(nextShuffle ? 'Đã bật Phát ngẫu nhiên' : 'Đã tắt Phát ngẫu nhiên');
    });

    this.els.repeatBtn.addEventListener('click', () => {
      const order = ['all', 'one', 'off'];
      const idx = order.indexOf(store.state.repeatMode);
      const nextMode = order[(idx + 1) % order.length];
      store.update({ repeatMode: nextMode }, true);
      this.syncTransportModesUI(store.state);
      const labels = {
        all: 'Lặp lại toàn bộ danh sách phát',
        one: 'Lặp lại 1 bài hát hiện tại',
        off: 'Đã tắt chế độ lặp'
      };
      showToast(labels[nextMode]);
    });

    this.els.favCurrentBtn.addEventListener('click', () => {
      const cur = store.getCurrentTrack();
      if (!cur) return;
      const added = store.toggleFavorite(cur.id);
      this.updateTrackHeaderUI(cur);
      this.renderTrackList();
      showToast(added ? 'Đã thêm vào Yêu thích ♥' : 'Đã bỏ khỏi Yêu thích');
    });

    // Seek Bar
    this.els.seekSlider.addEventListener('pointerdown', () => {
      this.isUserSeekingBar = true;
    });
    this.els.seekSlider.addEventListener('input', (e) => {
      const ratio = Number(e.target.value) / 1000;
      this.els.seekSlider.style.setProperty('--seek-pct', `${(ratio * 100).toFixed(1)}%`);
      if (this.currentDuration > 0) {
        const previewSec = ratio * this.currentDuration;
        this.els.timeCurrent.textContent = formatSeconds(previewSec);
        this.turntable.syncProgressOnly(ratio, this.currentDuration);
      }
    });
    const finishBarSeek = () => {
      if (!this.isUserSeekingBar) return;
      this.isUserSeekingBar = false;
      const ratio = Number(this.els.seekSlider.value) / 1000;
      this.audioManager.seekToProgress(ratio);
      this.turntable.syncProgressOnly(ratio, this.currentDuration);
    };
    this.els.seekSlider.addEventListener('change', finishBarSeek);
    window.addEventListener('pointerup', finishBarSeek);

    // Volume
    this.els.volumeSlider.addEventListener('input', (e) => {
      const vol = Number(e.target.value) / 100;
      store.update({ volume: vol, isMuted: vol === 0 });
      this.audioManager.setVolume(vol, vol === 0);
      this.syncVolumeUI(vol, vol === 0);
    });
    this.els.muteBtn.addEventListener('click', () => {
      const nextMuted = !store.state.isMuted;
      store.update({ isMuted: nextMuted }, true);
      this.audioManager.setVolume(store.state.volume, nextMuted);
      this.syncVolumeUI(store.state.volume, nextMuted);
    });

    // RPM & Quick Mood Dots
    document.querySelectorAll('.deck-rpm-switch .rpm-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const rpm = btn.dataset.rpm;
        store.update({ spinRpmMode: rpm }, true);
        this.turntable.applyAppearance(store.state);
        this.syncSettingsControlsUI(store.state);
        showToast(`Tốc độ đĩa than: ${rpm === '33' ? '33⅓' : '45'} vòng/phút`);
      });
    });

    document.querySelectorAll('.mood-dot[data-quick-theme]').forEach((dot) => {
      dot.addEventListener('click', () => {
        store.update({ turntableTheme: dot.dataset.quickTheme }, true);
        this.turntable.applyAppearance(store.state);
        this.syncSettingsControlsUI(store.state);
      });
    });

    const togglePlaylistPanel = () => {
      const isPortraitOrMobile = window.matchMedia('(max-width: 920px), (orientation: portrait)').matches;
      if (isPortraitOrMobile) {
        this.els.playlistColumn.classList.toggle('sheet-open');
      } else {
        document.body.classList.toggle('right-panel-collapsed');
      }
    };
    this.els.collapsePanelBtn.addEventListener('click', togglePlaylistPanel);
    this.els.mobileSheetToggleBtn.addEventListener('click', togglePlaylistPanel);
    this.els.sheetCloseHandle.addEventListener('click', () => {
      this.els.playlistColumn.classList.remove('sheet-open');
    });

    // Tabs & Live Debounced YouTube Music Search
    document.querySelectorAll('.playlist-tabs .tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => this.switchTab(btn.dataset.tab));
    });

    this.els.searchInput.addEventListener('input', (e) => {
      this.searchQuery = e.target.value;
      this.els.searchClearBtn.classList.toggle('visible', this.searchQuery.length > 0);

      if (this.activeTab === 'youtube') {
        if (this.searchDebounceTimer) clearTimeout(this.searchDebounceTimer);
        if (this.searchQuery.trim().length >= 2 && (this.oauthManager.isSignedIn() || store.state.youtubeApiKey)) {
          this.searchDebounceTimer = setTimeout(() => {
            this.runLiveYouTubeSearch(this.searchQuery);
          }, 480);
        }
      } else if (this.activeTab !== 'lyrics') {
        this.renderTrackList();
      }
    });

    this.els.searchClearBtn.addEventListener('click', () => {
      this.searchQuery = '';
      this.els.searchInput.value = '';
      this.els.searchClearBtn.classList.remove('visible');
      this.youtubeSearchResults = [...CURATED_YOUTUBE_DISCOVERY];
      this.renderTrackList();
    });

    this.els.searchForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const val = this.els.searchInput.value.trim();
      if (!val) return;
      if (this.searchDebounceTimer) clearTimeout(this.searchDebounceTimer);

      if (parseYouTubeUrl(val) && (val.includes('youtu') || val.length === 11)) {
        this.els.searchInput.value = '';
        this.searchQuery = '';
        this.els.searchClearBtn.classList.remove('visible');
        await this.handleImportYouTubeUrl(val);
        return;
      }

      await this.runLiveYouTubeSearch(val);
    });

    document.getElementById('quickUploadLocalBtn').addEventListener('click', () => {
      this.els.localAudioInput.click();
    });

    this.els.localAudioInput.addEventListener('change', (e) => {
      this.handleLocalAudioFiles(e.target.files);
      e.target.value = '';
    });

    // Focus Mode & Wake Lock
    this.els.enterFocusBtn.addEventListener('click', () => this.enterFocusMode());
    this.els.exitFocusBtn.addEventListener('click', () => this.exitFocusMode());
    this.els.focusWakeBtn.addEventListener('click', () => this.setKeepAwake(!store.state.keepAwake));
    this.els.topWakeQuickBtn.addEventListener('click', () => {
      const next = !store.state.keepAwake;
      this.setKeepAwake(next);
      showToast(next ? 'Đã bật Giữ màn hình luôn sáng' : 'Đã tắt Giữ màn hình sáng');
    });

    ['pointermove', 'pointerdown', 'touchstart', 'keydown'].forEach((evt) => {
      window.addEventListener(evt, () => this.resetFocusIdleTimer(), { passive: true });
    });

    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && store.state.keepAwake) {
        this.setKeepAwake(true);
      }
    });

    // Settings Modal
    this.els.openSettingsBtn.addEventListener('click', () => this.openSettingsModal('pane-turntable'));
    this.els.closeSettingsBtn.addEventListener('click', () => this.closeSettingsModal());
    this.els.settingsModal.addEventListener('click', (e) => {
      if (e.target === this.els.settingsModal) this.closeSettingsModal();
    });

    document.querySelectorAll('.modal-nav-tabs .modal-tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => this.switchSettingsPane(btn.dataset.pane));
    });

    document.querySelectorAll('#themeCardsGrid .theme-option-card').forEach((card) => {
      card.addEventListener('click', () => {
        store.update(
          {
            turntableTheme: card.dataset.theme,
            plinthMaterial: card.dataset.mat || 'wood'
          },
          true
        );
        this.turntable.applyAppearance(store.state);
        this.syncSettingsControlsUI(store.state);
      });
    });

    document.querySelectorAll('#vinylColorGrid .vinyl-color-chip').forEach((chip) => {
      chip.addEventListener('click', () => {
        store.update({ vinylColor: chip.dataset.vcolor }, true);
        this.turntable.applyAppearance(store.state);
        this.syncSettingsControlsUI(store.state);
      });
    });

    document.querySelectorAll('.rpm-setting-chip').forEach((chip) => {
      chip.addEventListener('click', () => {
        store.update({ spinRpmMode: chip.dataset.rpm }, true);
        this.turntable.applyAppearance(store.state);
        this.syncSettingsControlsUI(store.state);
      });
    });

    this.els.crackleSlider.addEventListener('input', (e) => {
      const level = Number(e.target.value) / 100;
      store.update({ vinylCrackle: level });
      this.audioManager.setVinylCrackle(level);
      this.els.crackleValLabel.textContent = `${e.target.value}%`;
    });

    this.els.lockVinylArtToggle.addEventListener('change', (e) => {
      const checked = e.target.checked;
      store.update({ lockScreenVinylArt: checked }, true);
      const cur = store.getCurrentTrack();
      if (cur) this.audioManager.mediaBridge.updateMetadata(cur, checked);
    });

    this.els.keepAwakeToggle.addEventListener('change', (e) => {
      this.setKeepAwake(e.target.checked);
    });

    document.querySelectorAll('#bgModeGrid .mode-chip-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const mode = btn.dataset.bgmode;
        store.update({ bgMode: mode }, true);
        this.bgEngine.applySettings(store.state);
        this.bgEngine.currentBgUrl = '';
        this.bgEngine.updateForTrack(store.getCurrentTrack(), store.state);
        this.syncSettingsControlsUI(store.state);
      });
    });

    this.els.uploadWallpaperBtn.addEventListener('click', () => {
      this.els.customWallpaperInput.click();
    });

    this.els.customWallpaperInput.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      await this.bgEngine.setCustomWallpaper(file);
      store.update({ bgMode: 'custom' }, true);
      this.bgEngine.applySettings(store.state);
      this.bgEngine.currentBgUrl = '';
      this.bgEngine.updateForTrack(store.getCurrentTrack(), store.state);
      this.syncSettingsControlsUI(store.state);
      showToast('Đã cập nhật hình nền cá nhân!');
      e.target.value = '';
    });

    const bindBgRange = (sliderEl, valEl, key, formatFn) => {
      sliderEl.addEventListener('input', (e) => {
        const num = Number(e.target.value);
        const storedVal = key === 'crossfadeDuration' ? num / 10 : num;
        store.update({ [key]: storedVal });
        valEl.textContent = formatFn(storedVal);
        this.bgEngine.applySettings(store.state);
      });
    };

    bindBgRange(this.els.bgBlurSlider, this.els.bgBlurVal, 'bgBlur', (v) => `${v}px`);
    bindBgRange(this.els.bgBrightnessSlider, this.els.bgBrightnessVal, 'bgBrightness', (v) => `${v}%`);
    bindBgRange(this.els.deckOpacitySlider, this.els.deckOpacityVal, 'deckOpacity', (v) => `${v}%`);
    bindBgRange(this.els.ambientIntensitySlider, this.els.ambientIntensityVal, 'ambientIntensity', (v) => `${v}%`);
    bindBgRange(this.els.crossfadeSlider, this.els.crossfadeVal, 'crossfadeDuration', (v) => `${v.toFixed(1)} giây`);

    this.els.motionToggle.addEventListener('change', (e) => {
      store.update({ motionEnabled: e.target.checked }, true);
      this.bgEngine.applySettings(store.state);
    });

    this.els.modalImportYtBtn.addEventListener('click', async () => {
      const val = this.els.modalYtUrlInput.value.trim();
      if (!val) {
        showToast('Hãy dán đường dẫn bài hát hoặc playlist từ YouTube Music.', { isError: true });
        return;
      }
      this.els.modalYtUrlInput.value = '';
      this.closeSettingsModal();
      await this.handleImportYouTubeUrl(val);
    });

    this.els.modalUploadAudioBtn.addEventListener('click', () => {
      this.closeSettingsModal();
      this.els.localAudioInput.click();
    });

    this.els.saveApiKeyBtn.addEventListener('click', () => {
      const key = this.els.ytApiKeyInput.value.trim();
      store.update({ youtubeApiKey: key }, true);
      showToast(
        key
          ? 'Đã lưu khóa API! Giờ bạn có thể gõ tìm mọi bài hát ngay tại ô tìm kiếm.'
          : 'Đã xóa khóa YouTube API.'
      );
    });

    // Keyboard Shortcuts
    window.addEventListener('keydown', (e) => {
      if (['INPUT', 'TEXTAREA'].includes(document.activeElement?.tagName)) return;
      if (e.code === 'Space') {
        e.preventDefault();
        this.togglePlayPause();
      } else if (e.key === 'f' || e.key === 'F') {
        if (document.body.classList.contains('focus-mode')) this.exitFocusMode();
        else this.enterFocusMode();
      } else if (e.key === 'Escape') {
        if (this.els.settingsModal.classList.contains('is-open')) this.closeSettingsModal();
        else if (document.body.classList.contains('focus-mode')) this.exitFocusMode();
      } else if (e.code === 'ArrowRight' && this.currentDuration > 0) {
        this.audioManager.seekToSeconds(Math.min(this.currentDuration, this.currentTime + 5));
      } else if (e.code === 'ArrowLeft' && this.currentDuration > 0) {
        this.audioManager.seekToSeconds(Math.max(0, this.currentTime - 5));
      }
    });
  }

  openSettingsModal(defaultPane = 'pane-youtube') {
    this.els.settingsModal.classList.add('is-open');
    this.els.settingsModal.setAttribute('aria-hidden', 'false');
    this.switchSettingsPane(defaultPane);
  }

  closeSettingsModal() {
    this.els.settingsModal.classList.remove('is-open');
    this.els.settingsModal.setAttribute('aria-hidden', 'true');
  }

  switchSettingsPane(paneId) {
    document.querySelectorAll('.modal-nav-tabs .modal-tab-btn').forEach((b) => {
      b.classList.toggle('is-active', b.dataset.pane === paneId);
    });
    document.querySelectorAll('.settings-pane').forEach((p) => {
      p.classList.toggle('is-active', p.id === paneId);
    });
  }

  registerServiceWorker() {
    if ('serviceWorker' in navigator && window.location.protocol.startsWith('http')) {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    }
  }
}

function escapeHtml(str = '') {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

window.addEventListener('DOMContentLoaded', () => {
  window.vinylApp = new VinylApplication();
});
