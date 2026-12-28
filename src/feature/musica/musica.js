// src/feature/musica/musica.js
// Vista de /musica acoplada al singleton lib/player.js (música sigue sonando al navegar)
import {
  attachView,
  loadTrack,
  togglePlay,
  prev,
  next,
  seekPercent,
  setVolume,
  toggleMute,
  toggleShuffle,
  toggleRepeat,
  toggleLike,
  getTrackLikeCount
} from './lib/player.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m] || m));
const norm = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
const fmtT = (s) => (!isFinite(s) || s < 0) ? '0:00' : `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const CAT_LBL = { alabanza: 'Alabanza', acustico: 'Acústico & Piano', lofi: 'Lofi & Calma' };

export function init() {
  let tracks = [];
  try {
    tracks = JSON.parse($('kwTracksData')?.textContent || '[]');
  } catch {}

  let musCat = 'all';
  let musSearch = '';

  const syncVolUI = (v) => {
    const inp = $('musVol'); if (inp) inp.value = String(v);
    const pct = $('musVolPct'); if (pct) pct.textContent = `${Math.round(v * 100)}%`;
    const ico = $('icoMusMute'); if (ico) ico.className = `fa-solid ${v === 0 ? 'fa-volume-xmark' : 'fa-volume-high'}`;
  };

  const renderTracks = (st) => {
    const grid = $('musTrackGrid');
    if (!grid) return;
    const q = norm(musSearch);
    const list = st.tracks.filter((t) => {
      if (musCat === 'likes' && !st.likes.includes(t.id)) return false;
      if (musCat !== 'all' && musCat !== 'likes' && t.category !== musCat) return false;
      if (q && !norm(`${t.title} ${t.artist}`).includes(q)) return false;
      return true;
    });
    if (!list.length) {
      grid.innerHTML = `<div class="kw-empty kw-m-empty">${musCat === 'likes' ? 'Aún no tienes canciones en Likes. Toca el corazón en tus favoritas.' : 'Sin pistas con ese filtro.'}</div>`;
      return;
    }
    grid.innerHTML = list.map((t) => {
      const idx = st.tracks.indexOf(t);
      const act = idx === st.curIdx;
      const liked = st.likes.includes(t.id);
      return `<div class="kw-track-card${act ? ' is-playing' : ''}" data-pidx="${idx}">
        <span class="kw-track-num">${act && st.isPlaying ? '<i class="fa-solid fa-wave-square" aria-hidden="true"></i>' : String(t.num).padStart(2, '0')}</span>
        <div class="kw-track-info">
          <strong>${esc(t.title)}</strong>
          <span><i class="kw-cat-dot is-${t.category}" aria-hidden="true"></i>${esc(t.artist)} · ${esc(t.mb)} MB</span>
        </div>
        <button type="button" class="kw-like-pill kw-track-like${liked ? ' is-liked' : ''}" data-lid="${esc(t.id)}" aria-label="${liked ? 'Quitar de likes' : 'Me gusta'}" aria-pressed="${liked}">
          <i class="fa-${liked ? 'solid' : 'regular'} fa-heart" aria-hidden="true"></i>
          <span>${getTrackLikeCount(t.id)}</span>
        </button>
      </div>`;
    }).join('');

    grid.querySelectorAll('[data-pidx]').forEach((el) => el.addEventListener('click', (e) => {
      if (e.target.closest('[data-lid]')) return;
      const idx = Number(el.getAttribute('data-pidx'));
      if (idx === st.curIdx) togglePlay();
      else loadTrack(idx, true);
    }));
    grid.querySelectorAll('[data-lid]').forEach((b) => b.addEventListener('click', (e) => {
      e.stopPropagation();
      toggleLike(b.getAttribute('data-lid'));
    }));
  };

  const onSync = (st) => {
    const t = st.tracks[st.curIdx];
    if (t) {
      const nc = $('musNowCat'); if (nc) nc.textContent = CAT_LBL[t.category] || 'Alabanza';
      const nt = $('musNowTitle'); if (nt) nt.textContent = t.title;
      const na = $('musNowArtist'); if (na) na.textContent = t.artist;
      const liked = st.likes.includes(t.id);
      $('btnMusLikeHero')?.classList.toggle('is-liked', liked);
      const li = $('icoMusLikeHero'); if (li) li.className = `fa-${liked ? 'solid' : 'regular'} fa-heart`;
      const hc = $('cntMusLikeHero'); if (hc) hc.textContent = String(getTrackLikeCount(t.id));
    }
    const ip = $('icoMusPlay'); if (ip) ip.className = `fa-solid ${st.isPlaying ? 'fa-pause' : 'fa-play'}`;
    $('musEq')?.classList.toggle('is-playing', st.isPlaying);
    $('btnMusShuffle')?.classList.toggle('is-active', st.isShuffle);
    $('btnMusRepeat')?.classList.toggle('is-active', st.repAll);
    const lc = $('musLikesCount'); if (lc) lc.textContent = String(st.likes.length);
    renderTracks(st);
  };

  let isSeeking = false;
  const onTime = (cur, dur) => {
    const cEl = $('musTimeCur'); if (cEl) cEl.textContent = fmtT(cur);
    const dEl = $('musTimeDur'); if (dEl) dEl.textContent = fmtT(dur);
    const sk = $('musSeek');
    if (sk && !isSeeking) sk.value = dur > 0 && isFinite(dur) ? String((cur / dur) * 100) : '0';
  };

  const view = attachView(tracks, { onSync, onTime });
  syncVolUI(view.getVolume());

  $('btnMusPlay')?.addEventListener('click', () => togglePlay());
  $('btnMusPrev')?.addEventListener('click', () => prev());
  $('btnMusNext')?.addEventListener('click', () => next());
  $('btnMusShuffle')?.addEventListener('click', () => toggleShuffle());
  $('btnMusRepeat')?.addEventListener('click', () => toggleRepeat());
  $('btnMusLikeHero')?.addEventListener('click', () => {
    const st = view.getState();
    toggleLike(st.tracks[st.curIdx]?.id);
  });
  const musSeek = $('musSeek');
  if (musSeek) {
    musSeek.addEventListener('pointerdown', () => { isSeeking = true; });
    musSeek.addEventListener('pointerup', () => { isSeeking = false; });
    musSeek.addEventListener('pointercancel', () => { isSeeking = false; });
    musSeek.addEventListener('change', () => { isSeeking = false; });
    musSeek.addEventListener('input', (e) => seekPercent(e.target.value));
  }
  $('musVol')?.addEventListener('input', (e) => syncVolUI(setVolume(e.target.value)));
  $('btnMusMute')?.addEventListener('click', () => syncVolUI(toggleMute()));

  document.querySelectorAll('[data-mus-cat]').forEach((b) => b.addEventListener('click', () => {
    musCat = b.getAttribute('data-mus-cat') || 'all';
    document.querySelectorAll('[data-mus-cat]').forEach((x) => x.classList.toggle('is-active', x === b));
    renderTracks(view.getState());
  }));
  $('inpMusSearch')?.addEventListener('input', (e) => {
    musSearch = e.target.value;
    renderTracks(view.getState());
  });

  // Al salir de /musica solo desacopla callbacks de vista; el audio sigue sonando en #kwMiniPlayer
  return () => view.detach();
}
