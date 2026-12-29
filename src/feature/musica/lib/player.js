// src/feature/musica/lib/player.js
// Singleton continuo (0 KB en /, MediaSession nativo con barra de progreso y /musica?N autoplay)
import { Mensaje } from '@widev/mensajes.js';
import { configurar, normalizarRuta, RUTAS } from '@semillas';
import { suscribirLikes, toggleLikeGlobal, hasLiked, getLikeCount } from '@servicios/likes.js';

const $ = (id) => document.getElementById(id);
const CAT_LBL = { alabanza: 'Alabanza', acustico: 'Acústico & Piano', lofi: 'Lofi & Calma' };

const state = {
  tracks: [],
  curIdx: 0,
  isShuffle: false,
  repAll: true,
  isPlaying: false,
  lastVol: 0.65,
  likes: [],
  boundAudio: null,
  boundMini: null,
  msBound: false,
  lastMetaId: '',
  clearUnlocker: null,
  unsubLikes: null,
  onSync: null,
  onTime: null
};

const musLikeKey = (trackId) => `mus_${trackId}`;
const refreshLikesList = () => {
  state.likes = state.tracks.filter((t) => hasLiked(musLikeKey(t.id))).map((t) => t.id);
};
export const getTrackLikeCount = (trackId) => getLikeCount(musLikeKey(trackId));

const getAudio = () => $('kwAudio');
const hasMS = () => typeof navigator !== 'undefined' && 'mediaSession' in navigator;

function syncPositionState() {
  const audio = getAudio();
  if (!hasMS() || !audio || !isFinite(audio.duration) || audio.duration <= 0) return;
  try {
    navigator.mediaSession.setPositionState?.({
      duration: audio.duration,
      playbackRate: audio.playbackRate || 1,
      position: Math.min(Math.max(0, audio.currentTime || 0), audio.duration)
    });
  } catch {}
}

function syncMediaSession() {
  if (!hasMS()) return;
  const t = state.tracks[state.curIdx];
  if (!t) return;
  try {
    if (state.lastMetaId !== t.id && typeof MediaMetadata !== 'undefined') {
      state.lastMetaId = t.id;
      const logoUrl = new URL(configurar.logo || '/repowii/logo.jpg', location.origin).href;
      navigator.mediaSession.metadata = new MediaMetadata({
        title: t.title,
        artist: t.artist,
        album: `${configurar.app} · ${CAT_LBL[t.category] || 'Música'}`,
        artwork: [{ src: logoUrl, sizes: '512x512', type: 'image/jpeg' }]
      });
    }
    navigator.mediaSession.playbackState = state.isPlaying ? 'playing' : 'paused';
    syncPositionState();
  } catch {}
}

function bindMediaSessionHandlers() {
  if (!hasMS()) return;
  const actions = {
    play: () => togglePlay(true),
    pause: () => { getAudio()?.pause(); },
    stop: () => stop(),
    previoustrack: () => prev(),
    nexttrack: () => next(),
    seekto: (d) => {
      const audio = getAudio();
      if (audio && d?.seekTime != null && isFinite(d.seekTime)) {
        audio.currentTime = Math.max(0, Math.min(d.seekTime, audio.duration || d.seekTime));
        syncPositionState();
      }
    },
    seekbackward: (d) => {
      const audio = getAudio();
      if (audio) {
        audio.currentTime = Math.max(0, audio.currentTime - (d?.seekOffset || 10));
        syncPositionState();
      }
    },
    seekforward: (d) => {
      const audio = getAudio();
      if (audio && isFinite(audio.duration)) {
        audio.currentTime = Math.min(audio.duration, audio.currentTime + (d?.seekOffset || 10));
        syncPositionState();
      }
    }
  };
  Object.entries(actions).forEach(([act, fn]) => {
    try { navigator.mediaSession.setActionHandler(act, fn); } catch {}
  });
}

function syncMiniPlayer() {
  const mini = $('kwMiniPlayer');
  const t = state.tracks[state.curIdx];
  const enMusica = normalizarRuta(window.location.pathname) === RUTAS.musica;
  if (mini) {
    mini.classList.toggle('is-hidden', !(state.isPlaying && !enMusica && state.tracks.length));
  }
  const mt = $('miniTitle'); if (mt && t) mt.textContent = t.title;
  const ma = $('miniArtist'); if (ma && t) ma.textContent = t.artist;
  const im = $('icoMiniPlay'); if (im) im.className = `fa-solid ${state.isPlaying ? 'fa-pause' : 'fa-play'}`;
}

function notifySync() {
  syncMiniPlayer();
  syncMediaSession();
  state.onSync?.(state);
}

function cancelAutoplayUnlocker() {
  if (state.clearUnlocker) {
    state.clearUnlocker();
    state.clearUnlocker = null;
  }
}

function armAutoplayUnlocker(targetIdx, numLabel) {
  cancelAutoplayUnlocker();
  const unlock = () => {
    cancelAutoplayUnlocker();
    if (state.curIdx === targetIdx && !state.isPlaying) {
      getAudio()?.play().catch(() => {});
    }
  };
  window.addEventListener('pointerdown', unlock, { once: true });
  window.addEventListener('keydown', unlock, { once: true });
  state.clearUnlocker = () => {
    window.removeEventListener('pointerdown', unlock);
    window.removeEventListener('keydown', unlock);
  };
  Mensaje(`Toca la pantalla para reproducir la pista #${numLabel}`, 'info');
}

function getParamTrackNumber() {
  const raw = decodeURIComponent(window.location.search.replace(/^\?/, '')).trim();
  const m = raw.match(/^(?:(?:p|n|lista|track)=)?(\d+)$/i);
  return m ? Number(m[1]) : 0;
}

function syncUrlParam(num) {
  if (typeof window === 'undefined' || !num) return;
  if (normalizarRuta(window.location.pathname) !== RUTAS.musica) return;
  const target = `${RUTAS.musica}?${num}`;
  if (`${window.location.pathname}${window.location.search}` !== target) {
    window.history.replaceState(window.history.state, '', target);
  }
}

function bindPersistentOnce() {
  const audio = getAudio();
  if (audio && state.boundAudio !== audio) {
    state.boundAudio = audio;
    audio.volume = state.lastVol;
    audio.addEventListener('timeupdate', () => state.onTime?.(audio.currentTime, audio.duration));
    audio.addEventListener('loadedmetadata', () => {
      syncPositionState();
      state.onTime?.(audio.currentTime, audio.duration);
    });
    audio.addEventListener('play', () => {
      cancelAutoplayUnlocker();
      state.isPlaying = true;
      notifySync();
    });
    audio.addEventListener('pause', () => { state.isPlaying = false; notifySync(); });
    audio.addEventListener('error', () => { state.isPlaying = false; notifySync(); });
    audio.addEventListener('ended', () => {
      if (state.repAll) next();
      else { state.isPlaying = false; notifySync(); }
    });
  }

  const mini = $('kwMiniPlayer');
  if (mini && state.boundMini !== mini) {
    state.boundMini = mini;
    $('btnMiniPlay')?.addEventListener('click', () => togglePlay());
    $('btnMiniNext')?.addEventListener('click', () => next());
    $('btnMiniStop')?.addEventListener('click', () => stop());
  }

  if (!state.msBound) {
    state.msBound = true;
    bindMediaSessionHandlers();
  }

  // Hook consumido por principal.js y /videos (solo pausa música al dar Play a un video)
  window.__kwPlayer = {
    syncVisibility: syncMiniPlayer,
    pause: () => { getAudio()?.pause(); }
  };
}

export function loadTrack(i, autoPlay = true, fromUrlParam = false) {
  const audio = getAudio();
  if (!state.tracks.length || !audio) return;
  cancelAutoplayUnlocker();
  state.curIdx = (i + state.tracks.length) % state.tracks.length;
  const track = state.tracks[state.curIdx];
  audio.src = track.src;
  audio.load();
  syncUrlParam(track.num || state.curIdx + 1);
  if (autoPlay) {
    audio.play().catch((err) => {
      state.isPlaying = false;
      notifySync();
      if (fromUrlParam && err?.name === 'NotAllowedError') {
        armAutoplayUnlocker(state.curIdx, track.num || state.curIdx + 1);
      }
    });
  }
  notifySync();
}

export function togglePlay(forcePlay = false) {
  const audio = getAudio();
  if (!state.tracks.length || !audio) return;
  if (!audio.getAttribute('src')) {
    loadTrack(state.curIdx, true);
    return;
  }
  if (forcePlay === true || audio.paused) audio.play().catch(() => {});
  else audio.pause();
}

export function stop() {
  cancelAutoplayUnlocker();
  const audio = getAudio();
  if (audio) audio.pause();
  state.isPlaying = false;
  notifySync();
}

export function prev() {
  const audio = getAudio();
  if (audio && audio.currentTime > 3) {
    audio.currentTime = 0;
    syncPositionState();
  } else {
    loadTrack(state.curIdx - 1, true);
  }
}

export function next() {
  if (state.isShuffle && state.tracks.length > 1) {
    let r = state.curIdx;
    while (r === state.curIdx) r = Math.floor(Math.random() * state.tracks.length);
    loadTrack(r, true);
  } else {
    loadTrack(state.curIdx + 1, true);
  }
}

export function seekPercent(pct) {
  const audio = getAudio();
  if (audio && isFinite(audio.duration) && audio.duration > 0) {
    audio.currentTime = (Number(pct) / 100) * audio.duration;
    syncPositionState();
  }
}

export function setVolume(val) {
  const audio = getAudio();
  const v = Math.max(0, Math.min(1, Number(val)));
  if (audio) audio.volume = v;
  if (v > 0) state.lastVol = v;
  return v;
}

export function toggleMute() {
  const audio = getAudio();
  const cur = audio ? audio.volume : state.lastVol;
  return setVolume(cur > 0 ? 0 : state.lastVol);
}

export function toggleShuffle() {
  state.isShuffle = !state.isShuffle;
  notifySync();
  return state.isShuffle;
}

export function toggleRepeat() {
  state.repAll = !state.repAll;
  notifySync();
  return state.repAll;
}

export function toggleLike(trackId) {
  if (!trackId) return;
  toggleLikeGlobal(musLikeKey(trackId));
}

export function attachView(tracks, { onSync, onTime }) {
  bindPersistentOnce();
  if (!state.tracks.length && Array.isArray(tracks) && tracks.length) {
    state.tracks = tracks;
  }
  state.onSync = onSync;
  state.onTime = onTime;
  if (state.unsubLikes) { state.unsubLikes(); state.unsubLikes = null; }
  state.unsubLikes = suscribirLikes(() => {
    refreshLikesList();
    state.onSync?.(state);
  });

  const audio = getAudio();
  const reqNum = getParamTrackNumber();
  if (reqNum > 0 && state.tracks.length) {
    const idx = state.tracks.findIndex((t) => t.num === reqNum);
    if (idx >= 0) {
      const samePlaying = idx === state.curIdx && audio && !audio.paused && Boolean(audio.getAttribute('src'));
      if (!samePlaying) {
        loadTrack(idx, true, true);
      } else {
        onTime?.(audio.currentTime || 0, audio.duration || 0);
        notifySync();
      }
    } else {
      Mensaje(`No existe la pista #${reqNum} (1–${state.tracks.length})`, 'warning');
      notifySync();
    }
  } else {
    if (audio) {
      state.isPlaying = !audio.paused && Boolean(audio.getAttribute('src'));
      onTime?.(audio.currentTime || 0, audio.duration || 0);
    }
    if (state.isPlaying && state.tracks[state.curIdx]) {
      syncUrlParam(state.tracks[state.curIdx].num || state.curIdx + 1);
    }
    notifySync();
  }

  return {
    getState: () => state,
    getVolume: () => (audio ? audio.volume : state.lastVol),
    detach: () => {
      if (state.onSync === onSync) state.onSync = null;
      if (state.onTime === onTime) state.onTime = null;
      if (state.unsubLikes) { state.unsubLikes(); state.unsubLikes = null; }
      syncMiniPlayer();
    }
  };
}
