/* ==========================================================================
   VINYL – Music Experience | Official YouTube Music Account & Library Service
   100% Official Google Identity Services (OAuth 2.0) + YouTube Data API v3:
   - Sign in with Google Account -> Auto-syncs Liked Songs, Personal Playlists,
     Subscribed Artists & Full YouTube Music Catalog Search (No link pasting!)
   - Persists session token & profile with 1-click silent reconnect
   - Also supports direct URL import & oEmbed fallback
   ========================================================================== */

const OAUTH_SESSION_KEY = 'vinyl_yt_oauth_session_v1';

export const CURATED_YOUTUBE_DISCOVERY = [
  {
    id: 'yt-9E6b3swbnWg',
    sourceType: 'youtube',
    youtubeId: '9E6b3swbnWg',
    title: 'Chopin – Nocturne Op. 9 No. 2',
    artist: 'Frédéric Chopin • Dương cầm cổ điển',
    duration: 270,
    artwork: 'https://i.ytimg.com/vi/9E6b3swbnWg/hqdefault.jpg'
  },
  {
    id: 'yt-4Tr0otuiQuU',
    sourceType: 'youtube',
    youtubeId: '4Tr0otuiQuU',
    title: 'Beethoven – Moonlight Sonata (Full)',
    artist: 'Ludwig van Beethoven • Giao hưởng Ánh trăng',
    duration: 900,
    artwork: 'https://i.ytimg.com/vi/4Tr0otuiQuU/hqdefault.jpg'
  },
  {
    id: 'yt-jfKfPfyJRdk',
    sourceType: 'youtube',
    youtubeId: 'jfKfPfyJRdk',
    title: 'Lofi Hip Hop Radio – Beats to Relax/Study to',
    artist: 'Lofi Girl • Trực tiếp YouTube Music',
    duration: 0,
    artwork: 'https://i.ytimg.com/vi/jfKfPfyJRdk/hqdefault.jpg'
  },
  {
    id: 'yt-Dx5qFachd3A',
    sourceType: 'youtube',
    youtubeId: 'Dx5qFachd3A',
    title: 'Warm Jazz & Bossa Nova Piano Coffee Shop',
    artist: 'Cafe Music BGM • Trực tiếp YouTube Music',
    duration: 0,
    artwork: 'https://i.ytimg.com/vi/Dx5qFachd3A/hqdefault.jpg'
  },
  {
    id: 'yt-DWcJFNfaw9c',
    sourceType: 'youtube',
    youtubeId: 'DWcJFNfaw9c',
    title: 'Ambient Chillout Study & Midnight Lounge',
    artist: 'Lofi Girl Ambient • YouTube Chính thức',
    duration: 0,
    artwork: 'https://i.ytimg.com/vi/DWcJFNfaw9c/hqdefault.jpg'
  },
  {
    id: 'yt-rUxyKA_-grg',
    sourceType: 'youtube',
    youtubeId: 'rUxyKA_-grg',
    title: 'Synthwave & Retro Chill Radio',
    artist: 'Lofi Girl Synthwave • YouTube Chính thức',
    duration: 0,
    artwork: 'https://i.ytimg.com/vi/rUxyKA_-grg/hqdefault.jpg'
  }
];

export function parseYouTubeUrl(input) {
  if (!input || typeof input !== 'string') return null;
  const trimmed = input.trim();

  if (/^[a-zA-Z0-9_-]{11}$/.test(trimmed)) {
    return { videoId: trimmed, listId: null };
  }

  try {
    const withProto = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    const url = new URL(withProto);
    const host = url.hostname.replace(/^www\./, '').toLowerCase();

    const isYT =
      host === 'youtube.com' ||
      host === 'm.youtube.com' ||
      host === 'music.youtube.com' ||
      host === 'youtu.be';

    if (!isYT) return null;

    let videoId = url.searchParams.get('v');
    const listId = url.searchParams.get('list');

    if (host === 'youtu.be') {
      const seg = url.pathname.split('/').filter(Boolean)[0];
      if (seg && /^[a-zA-Z0-9_-]{11}$/.test(seg)) videoId = seg;
    } else if (!videoId && url.pathname.startsWith('/shorts/')) {
      const seg = url.pathname.split('/')[2];
      if (seg && /^[a-zA-Z0-9_-]{11}$/.test(seg)) videoId = seg;
    } else if (!videoId && url.pathname.startsWith('/embed/')) {
      const seg = url.pathname.split('/')[2];
      if (seg && /^[a-zA-Z0-9_-]{11}$/.test(seg)) videoId = seg;
    }

    if (!videoId && !listId) return null;
    return { videoId: videoId || null, listId: listId || null };
  } catch {
    return null;
  }
}

export function getYouTubeMusicDeepLink(track) {
  if (!track) return 'https://music.youtube.com';
  if (track.youtubeId) {
    return `https://music.youtube.com/watch?v=${encodeURIComponent(track.youtubeId)}`;
  }
  if (track.youtubePlaylistId) {
    return `https://music.youtube.com/playlist?list=${encodeURIComponent(track.youtubePlaylistId)}`;
  }
  return 'https://music.youtube.com';
}

export function parseISODuration(iso) {
  if (!iso || typeof iso !== 'string') return 0;
  const m = iso.match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/);
  if (!m) return 0;
  const h = parseInt(m[1] || '0', 10);
  const min = parseInt(m[2] || '0', 10);
  const sec = parseInt(m[3] || '0', 10);
  return h * 3600 + min * 60 + sec;
}

async function ytApiFetch(endpoint, params, apiKey = '', oauthToken = '') {
  const url = new URL(`https://www.googleapis.com/youtube/v3/${endpoint}`);
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '') url.searchParams.set(k, v);
  });
  if (apiKey && !oauthToken) {
    url.searchParams.set('key', apiKey);
  }
  const headers = {};
  if (oauthToken) {
    headers.Authorization = `Bearer ${oauthToken}`;
  }
  const res = await fetch(url.toString(), { headers });
  if (!res.ok) {
    const errJson = await res.json().catch(() => ({}));
    const reason = errJson?.error?.message || `Mã lỗi HTTP ${res.status}`;
    const err = new Error(`YouTube API: ${reason}`);
    err.status = res.status;
    throw err;
  }
  return res.json();
}

async function fetchVideoDurations(videoIds, apiKey = '', oauthToken = '') {
  if (!videoIds.length) return {};
  const data = await ytApiFetch(
    'videos',
    {
      part: 'contentDetails',
      id: videoIds.slice(0, 50).join(',')
    },
    apiKey,
    oauthToken
  );
  const map = {};
  (data.items || []).forEach((item) => {
    map[item.id] = parseISODuration(item.contentDetails?.duration);
  });
  return map;
}

export async function importFromYouTubeUrl(rawUrl, apiKey = '', oauthToken = '') {
  const parsed = parseYouTubeUrl(rawUrl);
  if (!parsed) {
    throw new Error('Đường dẫn không hợp lệ. Hãy dán link từ YouTube Music hoặc YouTube.');
  }

  if (parsed.listId && (apiKey || oauthToken)) {
    try {
      const tracks = await fetchPlaylistTracksOfficial(parsed.listId, apiKey, oauthToken);
      if (tracks.length > 0) {
        return { type: 'playlist', tracks };
      }
    } catch {
      // Fallback to playlist embed below
    }
  }

  if (parsed.videoId) {
    let title = `Bài hát YouTube (${parsed.videoId})`;
    let artist = 'YouTube Music';
    let artwork = `https://i.ytimg.com/vi/${parsed.videoId}/hqdefault.jpg`;
    let duration = 0;

    try {
      const oembedRes = await fetch(
        `https://www.youtube.com/oembed?url=${encodeURIComponent(
          `https://www.youtube.com/watch?v=${parsed.videoId}`
        )}&format=json`
      );
      if (oembedRes.ok) {
        const data = await oembedRes.json();
        if (data.title) title = data.title;
        if (data.author_name) artist = `${data.author_name} • YouTube Music`;
        if (data.thumbnail_url) artwork = data.thumbnail_url;
      }
    } catch {
      // Keep default thumbnail
    }

    if (apiKey || oauthToken) {
      try {
        const durMap = await fetchVideoDurations([parsed.videoId], apiKey, oauthToken);
        if (durMap[parsed.videoId]) duration = durMap[parsed.videoId];
      } catch {
        // Ignore optional duration error
      }
    }

    return {
      type: 'single',
      tracks: [
        {
          id: `yt-${parsed.videoId}`,
          sourceType: 'youtube',
          youtubeId: parsed.videoId,
          youtubePlaylistId: parsed.listId || undefined,
          title,
          artist,
          album: 'YouTube Music',
          duration,
          artwork
        }
      ]
    };
  }

  if (parsed.listId) {
    let title = `Danh sách phát YouTube Music (${parsed.listId.slice(0, 8)}…)`;
    let artwork = 'assets/covers/rain-vinyl.svg';
    try {
      const oembedRes = await fetch(
        `https://www.youtube.com/oembed?url=${encodeURIComponent(
          `https://www.youtube.com/playlist?list=${parsed.listId}`
        )}&format=json`
      );
      if (oembedRes.ok) {
        const data = await oembedRes.json();
        if (data.title) title = data.title;
        if (data.thumbnail_url) artwork = data.thumbnail_url;
      }
    } catch {
      // Keep default
    }

    return {
      type: 'playlist-embed',
      tracks: [
        {
          id: `yt-list-${parsed.listId}`,
          sourceType: 'youtube',
          youtubePlaylistId: parsed.listId,
          title,
          artist: 'Playlist YouTube Music chính thức',
          album: 'YouTube Music Playlist',
          duration: 0,
          artwork
        }
      ]
    };
  }

  throw new Error('Không tìm thấy mã bài hát hoặc danh sách phát trong đường dẫn.');
}

export async function searchYouTubeOfficial(query, apiKey = '', oauthToken = '') {
  const q = (query || '').trim();
  if (!q) return { mode: oauthToken || apiKey ? 'live-api' : 'curated', items: CURATED_YOUTUBE_DISCOVERY };

  if (!apiKey && !oauthToken) {
    const lower = q.toLowerCase();
    const filtered = CURATED_YOUTUBE_DISCOVERY.filter(
      (t) => t.title.toLowerCase().includes(lower) || t.artist.toLowerCase().includes(lower)
    );
    return { mode: 'curated', items: filtered };
  }

  const searchData = await ytApiFetch(
    'search',
    {
      part: 'snippet',
      type: 'video',
      videoCategoryId: '10',
      videoEmbeddable: 'true',
      maxResults: '20',
      q
    },
    apiKey,
    oauthToken
  );

  const rawItems = searchData.items || [];
  const videoIds = rawItems.map((it) => it.id?.videoId).filter(Boolean);
  const durations = await fetchVideoDurations(videoIds, apiKey, oauthToken).catch(() => ({}));

  const tracks = rawItems
    .filter((it) => it.id?.videoId)
    .map((it) => {
      const vid = it.id.videoId;
      const sn = it.snippet || {};
      return {
        id: `yt-${vid}`,
        sourceType: 'youtube',
        youtubeId: vid,
        title: decodeHtmlEntities(sn.title || 'Bài hát YouTube'),
        artist: decodeHtmlEntities(sn.channelTitle || 'Nghệ sĩ'),
        album: 'YouTube Music',
        duration: durations[vid] || 0,
        artwork:
          sn.thumbnails?.high?.url ||
          sn.thumbnails?.medium?.url ||
          `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`
      };
    });

  return { mode: 'live-api', items: tracks };
}

export async function fetchPlaylistTracksOfficial(playlistId, apiKey = '', oauthToken = '') {
  const data = await ytApiFetch(
    'playlistItems',
    {
      part: 'snippet,contentDetails',
      playlistId,
      maxResults: '50'
    },
    apiKey,
    oauthToken
  );

  const items = data.items || [];
  const videoIds = items
    .map((it) => it.contentDetails?.videoId || it.snippet?.resourceId?.videoId)
    .filter(Boolean);
  const durations = await fetchVideoDurations(videoIds, apiKey, oauthToken).catch(() => ({}));

  return items
    .map((it) => {
      const vid = it.contentDetails?.videoId || it.snippet?.resourceId?.videoId;
      const sn = it.snippet || {};
      if (!vid || sn.title === 'Private video' || sn.title === 'Deleted video') return null;
      return {
        id: `yt-${vid}`,
        sourceType: 'youtube',
        youtubeId: vid,
        youtubePlaylistId: playlistId,
        title: decodeHtmlEntities(sn.title || 'Bài hát YouTube'),
        artist: decodeHtmlEntities(sn.videoOwnerChannelTitle || sn.channelTitle || 'YouTube Music'),
        album: 'Playlist Cá nhân',
        duration: durations[vid] || 0,
        artwork:
          sn.thumbnails?.high?.url ||
          sn.thumbnails?.medium?.url ||
          `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`
      };
    })
    .filter(Boolean);
}

export async function fetchChannelTracksOfficial(channelId, channelTitle, apiKey = '', oauthToken = '') {
  const searchData = await ytApiFetch(
    'search',
    {
      part: 'snippet',
      channelId,
      type: 'video',
      videoEmbeddable: 'true',
      order: 'date',
      maxResults: '20'
    },
    apiKey,
    oauthToken
  );

  const rawItems = searchData.items || [];
  const videoIds = rawItems.map((it) => it.id?.videoId).filter(Boolean);
  const durations = await fetchVideoDurations(videoIds, apiKey, oauthToken).catch(() => ({}));

  return rawItems
    .filter((it) => it.id?.videoId)
    .map((it) => {
      const vid = it.id.videoId;
      const sn = it.snippet || {};
      return {
        id: `yt-${vid}`,
        sourceType: 'youtube',
        youtubeId: vid,
        title: decodeHtmlEntities(sn.title || 'Bài hát YouTube'),
        artist: decodeHtmlEntities(sn.channelTitle || channelTitle || 'Nghệ sĩ'),
        album: channelTitle || 'Kênh Nghệ sĩ',
        duration: durations[vid] || 0,
        artwork:
          sn.thumbnails?.high?.url ||
          sn.thumbnails?.medium?.url ||
          `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`
      };
    });
}

/* ==========================================================================
   Official Google Account / YouTube Music Library Session Manager
   ========================================================================== */

export class GoogleOAuthManager {
  constructor() {
    this.accessToken = '';
    this.expiresAt = 0;
    this.userProfile = null;
    this.likedTracks = [];
    this.personalPlaylists = [];
    this.subscriptions = [];
    this.scriptLoaded = false;

    this.restoreSessionFromStorage();
  }

  restoreSessionFromStorage() {
    try {
      const raw = localStorage.getItem(OAUTH_SESSION_KEY);
      if (!raw) return;
      const saved = JSON.parse(raw);
      if (saved.expiresAt && Date.now() < saved.expiresAt - 30000 && saved.accessToken) {
        this.accessToken = saved.accessToken;
        this.expiresAt = saved.expiresAt;
        this.userProfile = saved.userProfile || null;
      } else if (saved.userProfile) {
        // Keep profile hint so user can reconnect with 1 click!
        this.userProfile = { ...saved.userProfile, expired: true };
      }
    } catch {
      // Ignore storage error
    }
  }

  saveSessionToStorage() {
    try {
      localStorage.setItem(
        OAUTH_SESSION_KEY,
        JSON.stringify({
          accessToken: this.accessToken,
          expiresAt: this.expiresAt,
          userProfile: this.userProfile
        })
      );
    } catch {
      // Ignore
    }
  }

  isSignedIn() {
    return Boolean(this.accessToken && Date.now() < this.expiresAt - 15000);
  }

  signOut() {
    if (this.accessToken && window.google?.accounts?.oauth2?.revoke) {
      try {
        window.google.accounts.oauth2.revoke(this.accessToken, () => {});
      } catch {
        // Ignore
      }
    }
    this.accessToken = '';
    this.expiresAt = 0;
    this.userProfile = null;
    this.likedTracks = [];
    this.personalPlaylists = [];
    this.subscriptions = [];
    try {
      localStorage.removeItem(OAUTH_SESSION_KEY);
    } catch {
      // Ignore
    }
  }

  ensureGisScript() {
    if (this.scriptLoaded || window.google?.accounts?.oauth2) {
      this.scriptLoaded = true;
      return Promise.resolve();
    }
    return new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = 'https://accounts.google.com/gsi/client';
      script.async = true;
      script.onload = () => {
        this.scriptLoaded = true;
        resolve();
      };
      script.onerror = () =>
        reject(new Error('Không thể tải thư viện đăng nhập Google (kiểm tra kết nối Internet).'));
      document.head.appendChild(script);
    });
  }

  async signIn(clientId, silentPrompt = false) {
    if (window.location.protocol === 'file:') {
      const err = new Error('Google yêu cầu mở qua http://localhost:3456 để đăng nhập an toàn (không hỗ trợ file://).');
      err.code = 'FILE_PROTOCOL';
      throw err;
    }

    if (!clientId || !clientId.trim()) {
      const err = new Error('Cần thiết lập mã Google OAuth Client ID (chỉ làm 1 lần đầu).');
      err.code = 'MISSING_CLIENT_ID';
      throw err;
    }

    await this.ensureGisScript();

    const tokenResp = await new Promise((resolve, reject) => {
      const tokenClient = window.google.accounts.oauth2.initTokenClient({
        client_id: clientId.trim(),
        scope:
          'https://www.googleapis.com/auth/youtube.readonly https://www.googleapis.com/auth/userinfo.profile https://www.googleapis.com/auth/userinfo.email',
        callback: (resp) => {
          if (resp.error) {
            reject(new Error(`Đăng nhập Google không thành công: ${resp.error}`));
            return;
          }
          resolve(resp);
        }
      });
      tokenClient.requestAccessToken({ prompt: silentPrompt ? '' : 'select_account' });
    });

    this.accessToken = tokenResp.access_token;
    const expiresInSec = Number(tokenResp.expires_in) || 3599;
    this.expiresAt = Date.now() + expiresInSec * 1000;

    await this.fetchUserProfile();
    this.saveSessionToStorage();
    return this.syncFullYouTubeMusicLibrary();
  }

  async fetchUserProfile() {
    if (!this.accessToken) return null;
    try {
      const res = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
        headers: { Authorization: `Bearer ${this.accessToken}` }
      });
      if (res.ok) {
        const info = await res.json();
        this.userProfile = {
          name: info.name || info.given_name || 'Tài khoản Google',
          email: info.email || '',
          picture: info.picture || '',
          expired: false
        };
      }
    } catch {
      this.userProfile = { name: 'Tài khoản YouTube Music', email: '', picture: '', expired: false };
    }
    return this.userProfile;
  }

  async syncFullYouTubeMusicLibrary() {
    if (!this.accessToken) throw new Error('Chưa đăng nhập tài khoản Google.');

    const [likedRes, playlistsRes, subsRes] = await Promise.allSettled([
      this.fetchLikedMusicTracks(),
      this.fetchPersonalPlaylists(),
      this.fetchMusicSubscriptions()
    ]);

    this.likedTracks = likedRes.status === 'fulfilled' ? likedRes.value : [];
    this.personalPlaylists = playlistsRes.status === 'fulfilled' ? playlistsRes.value : [];
    this.subscriptions = subsRes.status === 'fulfilled' ? subsRes.value : [];

    return {
      profile: this.userProfile,
      likedTracks: this.likedTracks,
      playlists: this.personalPlaylists,
      subscriptions: this.subscriptions
    };
  }

  async fetchLikedMusicTracks() {
    const data = await ytApiFetch(
      'videos',
      {
        part: 'snippet,contentDetails',
        myRating: 'like',
        maxResults: '50'
      },
      '',
      this.accessToken
    );

    return (data.items || []).map((v) => {
      const sn = v.snippet || {};
      return {
        id: `yt-${v.id}`,
        sourceType: 'youtube',
        youtubeId: v.id,
        title: decodeHtmlEntities(sn.title || 'Bài hát Đã thích'),
        artist: decodeHtmlEntities(sn.channelTitle || 'YouTube Music'),
        album: 'Nhạc Đã Thích (YouTube Music)',
        duration: parseISODuration(v.contentDetails?.duration),
        artwork:
          sn.thumbnails?.high?.url ||
          sn.thumbnails?.medium?.url ||
          `https://i.ytimg.com/vi/${v.id}/hqdefault.jpg`
      };
    });
  }

  async fetchPersonalPlaylists() {
    const data = await ytApiFetch(
      'playlists',
      {
        part: 'snippet,contentDetails',
        mine: 'true',
        maxResults: '50'
      },
      '',
      this.accessToken
    );

    return (data.items || []).map((pl) => ({
      id: pl.id,
      title: decodeHtmlEntities(pl.snippet?.title || 'Playlist cá nhân'),
      count: pl.contentDetails?.itemCount || 0,
      artwork:
        pl.snippet?.thumbnails?.high?.url ||
        pl.snippet?.thumbnails?.medium?.url ||
        pl.snippet?.thumbnails?.default?.url ||
        'assets/covers/rain-vinyl.svg'
    }));
  }

  async fetchMusicSubscriptions() {
    const data = await ytApiFetch(
      'subscriptions',
      {
        part: 'snippet',
        mine: 'true',
        maxResults: '30'
      },
      '',
      this.accessToken
    );

    return (data.items || [])
      .map((sub) => {
        const sn = sub.snippet || {};
        const channelId = sn.resourceId?.channelId;
        if (!channelId) return null;
        return {
          channelId,
          title: decodeHtmlEntities(sn.title || 'Nghệ sĩ'),
          artwork:
            sn.thumbnails?.medium?.url ||
            sn.thumbnails?.default?.url ||
            'assets/covers/jazz-velvet.svg'
        };
      })
      .filter(Boolean);
  }
}

function decodeHtmlEntities(str) {
  const txt = document.createElement('textarea');
  txt.innerHTML = str;
  return txt.value;
}
