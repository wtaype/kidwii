// src/feature/videos/videos.js
// Controlador limpio de /videos: thumbnails 16:9 automáticos, barra de volumen, PiP, Cine, Fullscreen, Descargar, likes vid_* y ?N
import { Mensaje } from '@widev/mensajes.js';
import { normalizarRuta, RUTAS } from '@semillas';
import { CAT_VIDEO_LBL } from '@semillas/videos.js';
import { suscribirLikes, toggleLikeGlobal, hasLiked, getLikeCount } from '@servicios/likes.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m] || m));
const norm = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
const vidLikeKey = (id) => `vid_${id}`;
const getYtId = (url) => {
  const m = String(url || '').match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|embed\/|shorts\/))([a-zA-Z0-9_-]{11})/);
  return m ? m[1] : '';
};

const getParamNum = () => {
  const raw = decodeURIComponent(window.location.search.replace(/^\?/, '')).trim();
  const m = raw.match(/^(?:(?:p|n|v|video)=)?(\d+)$/i);
  return m ? Number(m[1]) : 0;
};

const syncUrlParam = (num) => {
  if (!num || normalizarRuta(window.location.pathname) !== RUTAS.videos) return;
  const target = `${RUTAS.videos}?${num}`;
  if (`${window.location.pathname}${window.location.search}` !== target) {
    window.history.replaceState(window.history.state, '', target);
  }
};

export function init() {
  let videos = [];
  try { videos = JSON.parse($('kwVideosData')?.textContent || '[]'); } catch {}

  const layout = $('vidLayout');
  const player = $('kwVidPlayer');
  const iframe = $('kwVidIframe');
  const volBox = $('vidVolBox');
  const volInp = $('vidVol');
  const btnMute = $('btnVidMute');
  const icoMute = $('icoVidMute');
  const btnPlay = $('btnVidPlay');
  const icoPlay = $('icoVidPlay');
  const btnPip = $('btnVidPip');
  const btnTheater = $('btnVidTheater');
  const btnFull = $('btnVidFull');

  let curIdx = 0;
  let lastVol = 1;
  let isPlaying = false;
  let isTheater = false;
  let catFilter = 'all';
  let search = '';

  const canPip = Boolean(player && 'pictureInPictureEnabled' in document && document.pictureInPictureEnabled);
  btnPip?.classList.toggle('is-hidden', !canPip);

  const pauseMusic = () => window.__kwPlayer?.pause?.();

  const syncVolUI = () => {
    if (!player) return;
    const v = player.muted ? 0 : player.volume;
    if (volInp) volInp.value = String(v);
    if (icoMute) {
      icoMute.className = `fa-solid ${v === 0 ? 'fa-volume-xmark' : v < 0.5 ? 'fa-volume-low' : 'fa-volume-high'}`;
    }
  };

  const paintHero = () => {
    const v = videos[curIdx];
    if (!v) return;
    const isYt = Boolean(getYtId(v.src));
    const nc = $('vidNowCat'); if (nc) nc.textContent = CAT_VIDEO_LBL[v.category] || 'Video';
    const nt = $('vidNowTitle'); if (nt) nt.textContent = v.title;
    const na = $('vidNowArtist'); if (na) na.textContent = v.artist;
    if (icoPlay) icoPlay.className = `fa-solid ${isPlaying ? 'fa-pause' : 'fa-play'}`;
    btnPlay?.setAttribute('aria-label', isPlaying ? 'Pausar video' : 'Reproducir video');
    btnPlay?.classList.toggle('is-hidden', isYt || !player);

    volBox?.classList.toggle('is-hidden', isYt || !player);
    btnPip?.classList.toggle('is-hidden', isYt || !canPip);
    btnFull?.classList.toggle('is-hidden', isYt || !player);
    btnTheater?.classList.toggle('is-active', isTheater);
    layout?.classList.toggle('is-theater', isTheater);

    const dl = $('btnVidDl');
    if (dl) {
      dl.href = v.local ? v.src : '#';
      dl.classList.toggle('is-hidden', !v.local);
    }
    const liked = hasLiked(vidLikeKey(v.id));
    $('btnVidLikeHero')?.classList.toggle('is-liked', liked);
    const li = $('icoVidLikeHero'); if (li) li.className = `fa-${liked ? 'solid' : 'regular'} fa-heart`;
    const hc = $('cntVidLikeHero'); if (hc) hc.textContent = String(getLikeCount(vidLikeKey(v.id)));
    const lc = $('vidLikesCount');
    if (lc) lc.textContent = String(videos.filter((x) => hasLiked(vidLikeKey(x.id))).length);
    syncVolUI();
  };

  const renderGrid = () => {
    const grid = $('vidGrid');
    if (!grid) return;
    const q = norm(search);
    const list = videos.filter((v) => {
      if (catFilter === 'likes' && !hasLiked(vidLikeKey(v.id))) return false;
      if (catFilter !== 'all' && catFilter !== 'likes' && v.category !== catFilter) return false;
      if (q && !norm(`${v.title} ${v.artist} ${v.descripcion || ''}`).includes(q)) return false;
      return true;
    });
    const cnt = $('vidCountPill');
    if (cnt) cnt.textContent = String(list.length);
    if (!list.length) {
      grid.innerHTML = `<div class="kw-empty kw-v-empty">${catFilter === 'likes' ? 'Aún no tienes videos en Likes.' : 'Sin videos con ese filtro.'}</div>`;
      return;
    }
    grid.innerHTML = list.map((v) => {
      const idx = videos.indexOf(v);
      const act = idx === curIdx;
      const ytId = getYtId(v.src);
      const imgThumb = v.poster || (ytId ? `https://img.youtube.com/vi/${ytId}/hqdefault.jpg` : '');
      const autoMedia = imgThumb
        ? `<img src="${esc(imgThumb)}" alt="" loading="lazy" decoding="async" />`
        : (v.local ? `<video src="${esc(v.src)}#t=8" muted playsinline preload="metadata" aria-hidden="true" tabindex="-1"></video>` : '');
      const liked = hasLiked(vidLikeKey(v.id));
      return `<div class="kw-vid-card${act ? ' is-playing' : ''}" data-vidx="${idx}" role="button" tabindex="0">
        <span class="kw-vid-thumb is-${esc(v.category || 'clase')}">
          ${autoMedia}
          <span class="kw-vid-thumb-play"><i class="fa-solid ${act && isPlaying ? 'fa-pause' : 'fa-play'}" aria-hidden="true"></i></span>
          <span class="kw-vid-thumb-num">${String(v.num).padStart(2, '0')}</span>
          ${v.mb ? `<span class="kw-vid-thumb-badge">${esc(v.mb)} MB</span>` : (ytId ? '<span class="kw-vid-thumb-badge">YT</span>' : '')}
        </span>
        <div class="kw-vid-info">
          <strong>${esc(v.title)}</strong>
          <small>${esc(v.artist)}</small>
          ${act && isPlaying ? '<span class="kw-vid-status"><i class="kw-vid-dot" aria-hidden="true"></i> Reproduciendo</span>' : ''}
        </div>
        <button type="button" class="kw-like-pill kw-vid-row-like${liked ? ' is-liked' : ''}" data-vlid="${esc(v.id)}" aria-label="${liked ? 'Quitar de likes' : 'Me gusta'}" aria-pressed="${liked}">
          <i class="fa-${liked ? 'solid' : 'regular'} fa-heart" aria-hidden="true"></i>
          <span>${getLikeCount(vidLikeKey(v.id))}</span>
        </button>
      </div>`;
    }).join('');

    grid.querySelectorAll('[data-vidx]').forEach((el) => {
      const pick = () => {
        const idx = Number(el.getAttribute('data-vidx'));
        if (idx === curIdx && !getYtId(videos[idx]?.src) && player) {
          if (player.paused) player.play().catch(() => {});
          else player.pause();
        } else {
          loadVideo(idx, true);
          if (window.innerWidth <= 1024) $('vidStage')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      };
      el.addEventListener('click', (e) => {
        if (e.target.closest('[data-vlid]')) return;
        pick();
      });
      el.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(); }
      });
    });
    grid.querySelectorAll('[data-vlid]').forEach((b) => b.addEventListener('click', (e) => {
      e.stopPropagation();
      toggleLikeGlobal(vidLikeKey(b.getAttribute('data-vlid')));
    }));
  };

  const loadVideo = (i, shouldPlay = false) => {
    if (!videos.length) return;
    curIdx = (i + videos.length) % videos.length;
    const v = videos[curIdx];
    const ytId = getYtId(v.src);
    if (ytId && iframe) {
      if (player) { player.pause(); player.classList.add('is-hidden'); }
      iframe.src = `https://www.youtube.com/embed/${ytId}${shouldPlay ? '?autoplay=1' : ''}`;
      iframe.classList.remove('is-hidden');
      if (shouldPlay) pauseMusic();
      isPlaying = shouldPlay;
    } else if (player) {
      if (iframe) { iframe.src = ''; iframe.classList.add('is-hidden'); }
      player.classList.remove('is-hidden');
      if (v.poster) player.poster = v.poster;
      else player.removeAttribute('poster');
      if (player.getAttribute('src') !== v.src) player.setAttribute('src', v.src);
      if (shouldPlay) {
        pauseMusic();
        player.play().catch(() => {});
      }
    }
    syncUrlParam(v.num || curIdx + 1);
    paintHero();
    renderGrid();
  };

  if (player) {
    player.addEventListener('play', () => { pauseMusic(); isPlaying = true; paintHero(); renderGrid(); });
    player.addEventListener('pause', () => { isPlaying = false; paintHero(); renderGrid(); });
    player.addEventListener('ended', () => { isPlaying = false; renderGrid(); });
    player.addEventListener('volumechange', syncVolUI);
    player.addEventListener('error', () => {
      isPlaying = false;
      renderGrid();
      Mensaje('No se pudo cargar este video', 'warning');
    });
  }

  volInp?.addEventListener('input', (e) => {
    if (!player) return;
    const v = Math.max(0, Math.min(1, Number(e.target.value)));
    player.volume = v;
    player.muted = v === 0;
    if (v > 0) lastVol = v;
    syncVolUI();
  });
  btnMute?.addEventListener('click', () => {
    if (!player) return;
    if (player.muted || player.volume === 0) {
      player.muted = false;
      player.volume = lastVol > 0 ? lastVol : 1;
    } else {
      lastVol = player.volume || 1;
      player.muted = true;
    }
    syncVolUI();
  });

  btnPlay?.addEventListener('click', () => {
    if (!player || player.classList.contains('is-hidden')) return;
    if (player.paused) { pauseMusic(); player.play().catch(() => {}); }
    else player.pause();
  });
  $('btnVidPrev')?.addEventListener('click', () => loadVideo(curIdx - 1, true));
  $('btnVidNext')?.addEventListener('click', () => loadVideo(curIdx + 1, true));
  btnPip?.addEventListener('click', async () => {
    if (!player) return;
    try {
      if (document.pictureInPictureElement) await document.exitPictureInPicture();
      else await player.requestPictureInPicture();
    } catch {
      Mensaje('Tu navegador no permite ventana flotante aquí', 'info');
    }
  });
  btnTheater?.addEventListener('click', () => { isTheater = !isTheater; paintHero(); });
  btnFull?.addEventListener('click', () => {
    if (!player) return;
    if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
    else if (player.requestFullscreen) player.requestFullscreen().catch(() => {});
    else player.webkitEnterFullscreen?.();
  });
  $('btnVidLikeHero')?.addEventListener('click', () => {
    const v = videos[curIdx];
    if (v) toggleLikeGlobal(vidLikeKey(v.id));
  });

  document.querySelectorAll('[data-vid-cat]').forEach((b) => b.addEventListener('click', () => {
    catFilter = b.getAttribute('data-vid-cat') || 'all';
    document.querySelectorAll('[data-vid-cat]').forEach((x) => x.classList.toggle('is-active', x === b));
    renderGrid();
  }));
  $('inpVidSearch')?.addEventListener('input', (e) => {
    search = e.target.value;
    renderGrid();
  });

  const unsubLikes = suscribirLikes(() => {
    paintHero();
    renderGrid();
  });

  const reqNum = getParamNum();
  if (reqNum > 0 && videos.length) {
    const idx = videos.findIndex((v) => v.num === reqNum);
    if (idx >= 0) loadVideo(idx, true);
    else {
      Mensaje(`No existe el video #${reqNum} (1–${videos.length})`, 'warning');
      paintHero();
      renderGrid();
    }
  } else {
    paintHero();
    renderGrid();
  }

  return () => {
    player?.pause();
    if (iframe) iframe.src = '';
    unsubLikes();
  };
}
