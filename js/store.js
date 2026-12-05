/* ==========================================================================
   VINYL – Music Experience | State Store, IndexedDB Media Storage & ID3 Parser
   ========================================================================== */

const STORAGE_KEY = 'vinyl_app_state_v2';
const DB_NAME = 'vinyl_media_db';
const DB_VERSION = 1;

export const DEFAULT_TRACKS = [
  {
    id: 'studio-lofi-3',
    sourceType: 'studio',
    title: 'Mưa Trên Đĩa Than',
    artist: 'Saigon Lo-Fi Collective',
    composer: 'Hoàng Minh',
    lyricist: 'Lam Sơn',
    album: 'Analog Rain 33⅓',
    duration: 29,
    artwork: 'assets/covers/rain-vinyl.svg',
    audioUrl: 'assets/audio/mua-tren-dia-than.wav',
    fallbackPalette: ['#2dd4bf', '#0f766e', '#1e1b2e'],
    lyrics: [
      'Đặt chiếc đĩa than lên mâm xoay tĩnh lặng',
      'Kéo nhẹ cần kim chạm vào rãnh nhạc đầu tiên',
      'Ngoài hiên mưa rơi chậm qua ánh đèn vàng ấm',
      'Từng vòng quay ba mươi ba nhịp thở dịu êm',
      'Âm thanh mộc mạc giữ lại khoảnh khắc bình yên',
      'Khi muốn dừng lại chỉ cần nhấc nhẹ cần kim',
      'Giai điệu vẫn đợi nơi rãnh đĩa vừa khép lại'
    ]
  },
  {
    id: 'studio-jazz-1',
    sourceType: 'studio',
    title: 'Đêm Jazz Phòng Trà',
    artist: 'Trio Lam Sơn',
    composer: 'Lam Sơn',
    lyricist: 'Hòa tấu Phòng trà',
    album: 'Saigon Analog Sessions',
    duration: 32,
    artwork: 'assets/covers/jazz-velvet.svg',
    audioUrl: 'assets/audio/dem-jazz-phong-tra.wav',
    fallbackPalette: ['#d8b45c', '#7c2d12', '#1c120d'],
    lyrics: [
      'Tiếng dương cầm ngân vang giữa căn phòng gỗ trầm',
      'Ánh sáng phản chiếu trên mặt đĩa vinyl đen tuyền',
      'Khói cà phê bay nhẹ theo từng hợp âm Jazz',
      'Đêm trôi thật chậm qua từng vòng xoay hoài niệm',
      'Không gian lắng đọng chỉ còn âm nhạc và bạn'
    ]
  },
  {
    id: 'studio-acoustic-2',
    sourceType: 'studio',
    title: 'Nắng Chiều Hà Nội',
    artist: 'Hoàng Minh Acoustic',
    composer: 'Hoàng Minh',
    lyricist: 'Bản thu Acoustic',
    album: 'Ký Ức Phố Cổ',
    duration: 30,
    artwork: 'assets/covers/hanoi-sunset.svg',
    audioUrl: 'assets/audio/nang-chieu-ha-noi.wav',
    fallbackPalette: ['#f59e0b', '#0d9488', '#131c26'],
    lyrics: [
      'Nắng chiều nghiêng xuống mái ngói rêu phong',
      'Tiếng đàn guitar mộc ngân dài cuối con ngõ nhỏ',
      'Gió thu mang theo hương hoa sữa dịu nhẹ',
      'Mỗi vòng đĩa quay như lật mở một trang ký ức',
      'Chiều thu lắng lại trong từng nốt nhạc êm đềm'
    ]
  },
  {
    id: 'yt-9E6b3swbnWg',
    sourceType: 'youtube',
    youtubeId: '9E6b3swbnWg',
    title: 'Nocturne Op. 9 No. 2',
    artist: 'Frédéric Chopin • YouTube Music',
    composer: 'Frédéric Chopin',
    lyricist: 'Độc tấu Dương cầm',
    album: 'Classical Vinyl Selection',
    duration: 270,
    artwork: 'https://i.ytimg.com/vi/9E6b3swbnWg/hqdefault.jpg',
    fallbackPalette: ['#38bdf8', '#0f766e', '#111827'],
    lyrics: [
      'Bản Dạ khúc số 2 cung Mi giáng trưởng – Op. 9 No. 2',
      'Một trong những tuyệt phẩm lãng mạn nhất của Chopin',
      'Đang phát trực tiếp qua trình phát YouTube chính thức',
      'Kéo nhẹ cần kim trên mặt đĩa để tua đến đoạn bất kỳ',
      'Hoặc nhấc cần kim ra ngoài để tạm dừng bản nhạc'
    ]
  },
  {
    id: 'yt-4Tr0otuiQuU',
    sourceType: 'youtube',
    youtubeId: '4Tr0otuiQuU',
    title: 'Moonlight Sonata (Giao Hưởng Ánh Trăng)',
    artist: 'Ludwig van Beethoven • YouTube Music',
    composer: 'Ludwig van Beethoven',
    lyricist: 'Sonata số 14',
    album: 'Midnight Grand Piano',
    duration: 452,
    artwork: 'https://i.ytimg.com/vi/4Tr0otuiQuU/hqdefault.jpg',
    fallbackPalette: ['#2dd4bf', '#1e3a8a', '#090d16']
  },
  {
    id: 'yt-jfKfPfyJRdk',
    sourceType: 'youtube',
    youtubeId: 'jfKfPfyJRdk',
    title: 'Lofi Hip Hop Radio – Beats to Relax / Study',
    artist: 'Lofi Girl • Trực tiếp YouTube Music',
    album: 'Chilled Vinyl Stream',
    duration: 0,
    artwork: 'https://i.ytimg.com/vi/jfKfPfyJRdk/hqdefault.jpg',
    fallbackPalette: ['#2dd4bf', '#6d28d9', '#131b2e']
  },
  {
    id: 'yt-Dx5qFachd3A',
    sourceType: 'youtube',
    youtubeId: 'Dx5qFachd3A',
    title: 'Relaxing Jazz Piano Radio – Quán Cà Phê Cổ Điển',
    artist: 'Cafe Music BGM • Trực tiếp YouTube Music',
    album: 'Warm Coffee & Vinyl',
    duration: 0,
    artwork: 'https://i.ytimg.com/vi/Dx5qFachd3A/hqdefault.jpg',
    fallbackPalette: ['#fbbf24', '#0f766e', '#141a1d']
  }
];

const INITIAL_SETTINGS = {
  queue: DEFAULT_TRACKS,
  currentTrackId: DEFAULT_TRACKS[0].id,
  savedPosition: 0,
  volume: 0.82,
  isMuted: false,
  vinylCrackle: 0.04,
  shuffle: false,
  repeatMode: 'all',
  favorites: ['studio-lofi-3', 'studio-jazz-1', 'yt-9E6b3swbnWg'],
  history: [],

  // Default matches the user's reference screenshot: Frameless Floating Vinyl + White Curved Tonearm!
  turntableTheme: 'floating-minimal',
  vinylColor: 'obsidian',
  spinRpmMode: '33',
  plinthMaterial: 'wood',

  // Dynamic Album Background (Lush Blurred Atmospheric Mesh like reference image)
  bgMode: 'blurred',
  bgBlur: 44,
  bgBrightness: 58,
  deckOpacity: 95,
  ambientIntensity: 82,
  crossfadeDuration: 1.0,
  motionEnabled: true,

  keepAwake: false,
  lockScreenVinylArt: true,

  youtubeApiKey: '',
  googleClientId: ''
};

/* ==========================================================================
   IndexedDB Helper for Persistent Local Audio Files & Custom Wallpaper
   ========================================================================== */

class MediaDatabase {
  constructor() {
    this.dbPromise = null;
  }

  open() {
    if (this.dbPromise) return this.dbPromise;
    this.dbPromise = new Promise((resolve) => {
      try {
        if (!window.indexedDB) {
          resolve(null);
          return;
        }
        const req = indexedDB.open(DB_NAME, DB_VERSION);
        req.onupgradeneeded = (e) => {
          const db = e.target.result;
          if (!db.objectStoreNames.contains('audio_files')) {
            db.createObjectStore('audio_files', { keyPath: 'key' });
          }
          if (!db.objectStoreNames.contains('wallpapers')) {
            db.createObjectStore('wallpapers', { keyPath: 'key' });
          }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
    return this.dbPromise;
  }

  async saveAudioBlob(key, blob) {
    const db = await this.open();
    if (!db) return false;
    return new Promise((resolve) => {
      const tx = db.transaction('audio_files', 'readwrite');
      tx.objectStore('audio_files').put({ key, blob, savedAt: Date.now() });
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    });
  }

  async getAudioBlob(key) {
    const db = await this.open();
    if (!db) return null;
    return new Promise((resolve) => {
      const tx = db.transaction('audio_files', 'readonly');
      const req = tx.objectStore('audio_files').get(key);
      req.onsuccess = () => resolve(req.result ? req.result.blob : null);
      req.onerror = () => resolve(null);
    });
  }

  async deleteAudioBlob(key) {
    const db = await this.open();
    if (!db) return;
    const tx = db.transaction('audio_files', 'readwrite');
    tx.objectStore('audio_files').delete(key);
  }

  async saveCustomWallpaper(blob) {
    const db = await this.open();
    if (!db) return false;
    return new Promise((resolve) => {
      const tx = db.transaction('wallpapers', 'readwrite');
      tx.objectStore('wallpapers').put({ key: 'custom_bg', blob });
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    });
  }

  async getCustomWallpaperUrl() {
    const db = await this.open();
    if (!db) return null;
    return new Promise((resolve) => {
      const tx = db.transaction('wallpapers', 'readonly');
      const req = tx.objectStore('wallpapers').get('custom_bg');
      req.onsuccess = () => {
        if (req.result && req.result.blob) {
          resolve(URL.createObjectURL(req.result.blob));
        } else {
          resolve(null);
        }
      };
      req.onerror = () => resolve(null);
    });
  }
}

export const mediaDB = new MediaDatabase();

/* ==========================================================================
   Lightweight Binary ID3v2 Parser
   ========================================================================== */

export async function extractLocalAudioMetadata(file) {
  const cleanFileName = file.name.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' ');
  let title = cleanFileName;
  let artist = 'Thư viện nhạc cá nhân';
  let album = 'Local Audio';
  let artwork = 'assets/covers/rain-vinyl.svg';

  try {
    const slice = await file.slice(0, Math.min(file.size, 512 * 1024)).arrayBuffer();
    const bytes = new Uint8Array(slice);
    if (bytes[0] === 0x49 && bytes[1] === 0x44 && bytes[2] === 0x33) {
      const version = bytes[3];
      const tagSize =
        ((bytes[6] & 0x7f) << 21) |
        ((bytes[7] & 0x7f) << 14) |
        ((bytes[8] & 0x7f) << 7) |
        (bytes[9] & 0x7f);
      const limit = Math.min(bytes.length, 10 + tagSize);
      let offset = 10;

      const decodeText = (frameBytes) => {
        if (!frameBytes || frameBytes.length <= 1) return '';
        const enc = frameBytes[0];
        const payload = frameBytes.subarray(1);
        let decoderName = 'iso-8859-1';
        if (enc === 1) decoderName = 'utf-16';
        else if (enc === 2) decoderName = 'utf-16be';
        else if (enc === 3) decoderName = 'utf-8';
        try {
          return new TextDecoder(decoderName).decode(payload).replace(/\0/g, '').trim();
        } catch {
          return new TextDecoder('utf-8').decode(payload).replace(/\0/g, '').trim();
        }
      };

      while (offset + 10 < limit) {
        const frameId = String.fromCharCode(
          bytes[offset],
          bytes[offset + 1],
          bytes[offset + 2],
          bytes[offset + 3]
        );
        if (!/^[A-Z0-9]{4}$/.test(frameId)) break;

        let frameSize = 0;
        if (version === 4) {
          frameSize =
            ((bytes[offset + 4] & 0x7f) << 21) |
            ((bytes[offset + 5] & 0x7f) << 14) |
            ((bytes[offset + 6] & 0x7f) << 7) |
            (bytes[offset + 7] & 0x7f);
        } else {
          frameSize =
            (bytes[offset + 4] << 24) |
            (bytes[offset + 5] << 16) |
            (bytes[offset + 6] << 8) |
            bytes[offset + 7];
        }
        if (frameSize <= 0 || offset + 10 + frameSize > bytes.length) break;

        const body = bytes.subarray(offset + 10, offset + 10 + frameSize);
        if (frameId === 'TIT2') {
          const val = decodeText(body);
          if (val) title = val;
        } else if (frameId === 'TPE1') {
          const val = decodeText(body);
          if (val) artist = val;
        } else if (frameId === 'TALB') {
          const val = decodeText(body);
          if (val) album = val;
        } else if (frameId === 'APIC') {
          let p = 1;
          let mime = '';
          while (p < body.length && body[p] !== 0) {
            mime += String.fromCharCode(body[p]);
            p++;
          }
          p += 2;
          while (p < body.length && body[p] !== 0) p++;
          p++;
          if (body[0] === 1 || body[0] === 2) {
            if (body[p] === 0) p++;
          }
          const imgBytes = body.subarray(p);
          if (imgBytes.length > 64) {
            const imgBlob = new Blob([imgBytes], { type: mime || 'image/jpeg' });
            artwork = await blobToDataUrl(imgBlob);
          }
        }
        offset += 10 + frameSize;
      }
    }
  } catch {
    // Fallback gracefully
  }

  const duration = await probeFileDuration(file);
  return { title, artist, album, artwork, duration };
}

function blobToDataUrl(blob) {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(reader.result);
    reader.onerror = () => resolve('assets/covers/rain-vinyl.svg');
    reader.readAsDataURL(blob);
  });
}

function probeFileDuration(file) {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const audio = new Audio();
    const cleanup = (dur) => {
      URL.revokeObjectURL(url);
      resolve(Number.isFinite(dur) && dur > 0 ? Math.round(dur) : 0);
    };
    audio.preload = 'metadata';
    audio.onloadedmetadata = () => cleanup(audio.duration);
    audio.onerror = () => cleanup(0);
    setTimeout(() => cleanup(audio.duration || 0), 3000);
    audio.src = url;
  });
}

class AppStore {
  constructor() {
    this.listeners = new Set();
    this.saveTimer = null;
    this.state = this.loadState();
  }

  loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return structuredClone(INITIAL_SETTINGS);
      const parsed = JSON.parse(raw);
      const merged = {
        ...structuredClone(INITIAL_SETTINGS),
        ...parsed
      };
      if (!Array.isArray(merged.queue) || merged.queue.length === 0) {
        merged.queue = structuredClone(DEFAULT_TRACKS);
      }
      if (!merged.queue.some((t) => t.id === merged.currentTrackId)) {
        merged.currentTrackId = merged.queue[0].id;
        merged.savedPosition = 0;
      }
      return merged;
    } catch {
      return structuredClone(INITIAL_SETTINGS);
    }
  }

  subscribe(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  update(patch, immediateSave = false) {
    this.state = { ...this.state, ...patch };
    this.listeners.forEach((fn) => fn(this.state, patch));
    this.scheduleSave(immediateSave);
  }

  scheduleSave(immediate = false) {
    if (this.saveTimer) clearTimeout(this.saveTimer);
    const persist = () => {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(this.state));
      } catch {
        // Ignore quota errors
      }
    };
    if (immediate) persist();
    else this.saveTimer = setTimeout(persist, 350);
  }

  getCurrentTrack() {
    return (
      this.state.queue.find((t) => t.id === this.state.currentTrackId) ||
      this.state.queue[0] ||
      null
    );
  }

  isFavorite(trackId) {
    return this.state.favorites.includes(trackId);
  }

  toggleFavorite(trackId) {
    const exists = this.isFavorite(trackId);
    const favorites = exists
      ? this.state.favorites.filter((id) => id !== trackId)
      : [trackId, ...this.state.favorites];
    this.update({ favorites }, true);
    return !exists;
  }

  recordHistory(track) {
    if (!track) return;
    const filtered = this.state.history.filter((h) => h.track.id !== track.id);
    const history = [{ track, playedAt: Date.now() }, ...filtered].slice(0, 60);
    this.update({ history });
  }

  addTrackToQueue(track, playImmediately = false) {
    const exists = this.state.queue.find((t) => t.id === track.id);
    let queue = this.state.queue;
    if (!exists) {
      queue = [...this.state.queue, track];
    }
    const patch = { queue };
    if (playImmediately) {
      patch.currentTrackId = track.id;
      patch.savedPosition = 0;
    }
    this.update(patch, true);
  }

  addTracksToQueue(tracks, playFirst = false) {
    if (!tracks || !tracks.length) return;
    const existingIds = new Set(this.state.queue.map((t) => t.id));
    const newOnes = tracks.filter((t) => !existingIds.has(t.id));
    const queue = [...this.state.queue, ...newOnes];
    const patch = { queue };
    if (playFirst) {
      patch.currentTrackId = tracks[0].id;
      patch.savedPosition = 0;
    }
    this.update(patch, true);
  }

  removeTrackFromQueue(trackId) {
    if (this.state.queue.length <= 1) return false;
    const idx = this.state.queue.findIndex((t) => t.id === trackId);
    if (idx === -1) return false;
    const removed = this.state.queue[idx];
    if (removed.sourceType === 'local' && removed.localBlobKey) {
      mediaDB.deleteAudioBlob(removed.localBlobKey);
    }
    const queue = this.state.queue.filter((t) => t.id !== trackId);
    const patch = { queue };
    if (this.state.currentTrackId === trackId) {
      const nextTrack = queue[Math.min(idx, queue.length - 1)];
      patch.currentTrackId = nextTrack.id;
      patch.savedPosition = 0;
    }
    this.update(patch, true);
    return true;
  }

  reorderQueue(fromIndex, toIndex) {
    if (
      fromIndex === toIndex ||
      fromIndex < 0 ||
      toIndex < 0 ||
      fromIndex >= this.state.queue.length ||
      toIndex >= this.state.queue.length
    ) {
      return;
    }
    const queue = [...this.state.queue];
    const [moved] = queue.splice(fromIndex, 1);
    queue.splice(toIndex, 0, moved);
    this.update({ queue }, true);
  }
}

export const store = new AppStore();
