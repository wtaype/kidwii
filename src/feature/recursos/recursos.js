// src/feature/recursos/recursos.js
// Showcase overlay (A color / Para pintar) + Lista escalable (láminas, videos, PDFs, enlaces) + likes en vivo
import { Mensaje } from '@widev/mensajes.js';
import { wicopy } from '@widev/copy.js';
import { getls, savels } from '@widev/storage.js';
import { wiConfirmar } from '@widev/confirmar.js';
import { abrirGaleria } from '@widev/galeria.js';
import { cerrarTodos } from '@widev/modales.js';
import { COL_FIRESTORE, STORAGE_KEYS, HORAS_PERSIST } from '@semillas';
import { CAT_ICO, CAT_NAME } from '@semillas/contenido.js';
import {
  listarColeccionSmart,
  crearDocCodigo,
  eliminarDoc,
  fechaIsoHoy,
  leerCacheLocal
} from '@servicios/db.js';
import { suscribirLikes, toggleLikeGlobal, hasLiked, getLikeCount } from '@servicios/likes.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m] || m));
const norm = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
const safeUrl = (raw) => {
  const u = String(raw || '').trim();
  return /^(https?:\/\/|\/)/i.test(u) ? u : '';
};
const getYtId = (url) => {
  const m = String(url || '').match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|embed\/|shorts\/))([a-zA-Z0-9_-]{11})/);
  return m ? m[1] : '';
};
const isImgUrl = (url) => /\.(jpe?g|png|webp|svg)(\?.*)?$/i.test(url);
const isVidUrl = (url) => /\.(mp4|webm)(\?.*)?$/i.test(url);
const recLikeKey = (id) => `rec_${id}`;

const getJsonScript = (id, fallback) => {
  try { return JSON.parse($(id)?.textContent || 'null') ?? fallback; } catch { return fallback; }
};

export function init() {
  const localRes = getJsonScript('kwLocalResData', []);
  const rawCloud = leerCacheLocal(STORAGE_KEYS.recursosCache, []);
  let cloudRes = Array.isArray(rawCloud) ? rawCloud : [];
  const rawOff = getls(STORAGE_KEYS.recursosCustom);
  let offlineRes = Array.isArray(rawOff) ? rawOff : [];
  let catFilter = 'all';
  let ageFilter = 'all';
  let search = '';
  let activeId = localRes[0]?.codigo || '';
  let slideIdx = 0;

  const getId = (r) => r?.codigo || r?.id || '';
  const allItems = () => {
    const seen = new Set();
    const out = [];
    [...localRes, ...cloudRes, ...offlineRes].forEach((r) => {
      const id = getId(r);
      if (!id || seen.has(id)) return;
      seen.add(id);
      const url = safeUrl(r.url);
      const slides = Array.isArray(r.slides) && r.slides.length
        ? r.slides
        : (isImgUrl(url) ? [{ url, label: 'Imagen', modo: 'color' }] : []);
      out.push({ ...r, codigo: id, url, slides });
    });
    return out;
  };

  const getFiltered = () => {
    const q = norm(search);
    return allItems().filter((r) => {
      if (catFilter === 'favs' && !hasLiked(recLikeKey(r.codigo))) return false;
      if (catFilter !== 'all' && catFilter !== 'favs' && r.categoria !== catFilter) return false;
      if (ageFilter !== 'all' && r.edad !== 'Todas' && r.edad !== ageFilter) return false;
      if (q && !norm(`${r.titulo} ${r.descripcion} ${r.edad} ${CAT_NAME[r.categoria] || ''}`).includes(q)) return false;
      return true;
    });
  };

  const paintShowLike = (id, pop = false) => {
    const btn = $('btnShowLike');
    if (!btn || !id) return;
    const k = recLikeKey(id);
    const liked = hasLiked(k);
    btn.classList.toggle('is-liked', liked);
    btn.setAttribute('aria-pressed', String(liked));
    const ico = btn.querySelector('i'); if (ico) ico.className = `fa-${liked ? 'solid' : 'regular'} fa-heart`;
    const sp = btn.querySelector('span'); if (sp) sp.textContent = String(getLikeCount(k));
    if (pop) { btn.classList.remove('is-pop'); void btn.offsetWidth; btn.classList.add('is-pop'); }
  };

  const renderShowcase = () => {
    const items = allItems();
    const item = items.find((x) => x.codigo === activeId) || items[0] || null;
    if (item) activeId = item.codigo;

    const media = $('kwShowMedia');
    const badge = $('showBadge');
    const dots = $('showDots');
    const counter = $('showCounter');
    const prevBtn = $('btnSlidePrev');
    const nextBtn = $('btnSlideNext');
    const zoomBtn = $('btnShowZoom');
    const toggleBtn = $('btnShowToggleMode');
    const primary = $('btnShowPrimary');
    const copyBtn = $('btnShowCopyUrl');
    const delBtn = $('btnShowDel');
    const galPool = $('kwShowGalPool');

    if (!item) {
      if (media) media.innerHTML = '<i class="fa-solid fa-book-open kw-show-ph-ico" aria-hidden="true"></i>';
      if ($('showTitle')) $('showTitle').textContent = 'Sin recursos todavía';
      [dots, counter, prevBtn, nextBtn, zoomBtn, toggleBtn, copyBtn, delBtn].forEach((el) => el?.classList.add('is-hidden'));
      return;
    }

    const slides = item.slides || [];
    const multi = slides.length > 1;
    slideIdx = multi ? ((slideIdx % slides.length) + slides.length) % slides.length : 0;
    const curSlide = slides[slideIdx] || null;
    const ytId = getYtId(item.url);
    const cat = CAT_ICO[item.categoria] ? item.categoria : 'referencias';

    // Media principal (soporta pares de láminas WebP, videos MP4, YouTube, PDFs y enlaces)
    if (media) {
      if (curSlide) {
        media.innerHTML = `<img id="showMainImg" src="${esc(curSlide.url)}" alt="${esc(item.titulo)} — ${esc(curSlide.label)}" decoding="async" />`;
      } else if (ytId) {
        media.innerHTML = `<iframe src="https://www.youtube.com/embed/${ytId}" title="${esc(item.titulo)}" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowfullscreen></iframe>`;
      } else if (isVidUrl(item.url)) {
        media.innerHTML = `<video src="${esc(item.url)}" controls playsinline></video>`;
      } else {
        media.innerHTML = `<i class="fa-solid ${CAT_ICO[cat]} kw-show-ph-ico" aria-hidden="true"></i>`;
      }
      media.style.cursor = curSlide ? 'zoom-in' : 'default';
    }

    // Overlays del carrusel (img 1)
    if (badge) badge.textContent = curSlide ? curSlide.label : (CAT_NAME[cat] || 'Recurso');
    counter?.classList.toggle('is-hidden', !multi);
    if (counter && multi) counter.textContent = `${slideIdx + 1}/${slides.length}`;
    prevBtn?.classList.toggle('is-hidden', !multi);
    nextBtn?.classList.toggle('is-hidden', !multi);
    zoomBtn?.classList.toggle('is-hidden', !curSlide);
    dots?.classList.toggle('is-hidden', !multi);
    if (dots && multi) {
      dots.innerHTML = slides.map((s, i) => `<button type="button" class="kw-ov-dot${i === slideIdx ? ' is-active' : ''}" data-dot="${i}" aria-label="${esc(s.label)}"></button>`).join('');
      dots.querySelectorAll('[data-dot]').forEach((d) => d.addEventListener('click', (e) => {
        e.stopPropagation();
        slideIdx = Number(d.getAttribute('data-dot') || 0);
        renderShowcase();
      }));
    }

    // Pool para wiGaleria (solo cuando hay imágenes)
    if (galPool) {
      galPool.innerHTML = slides.map((s) => `<img class="kw-gal-img" src="${esc(s.url)}" alt="${esc(item.titulo)} · ${esc(s.label)}" />`).join('');
    }

    // Solo título (vista limpia) + acciones compactas
    if ($('showTitle')) $('showTitle').textContent = item.titulo;

    if (primary) {
      const targetUrl = curSlide ? curSlide.url : item.url;
      primary.href = targetUrl || '#';
      primary.classList.toggle('is-hidden', !targetUrl);
      if (curSlide) {
        primary.setAttribute('download', '');
        primary.removeAttribute('target');
        primary.title = `Descargar ${curSlide.label.toLowerCase()}`;
        primary.innerHTML = '<i class="fa-solid fa-download" aria-hidden="true"></i>';
      } else {
        primary.removeAttribute('download');
        primary.setAttribute('target', '_blank');
        primary.setAttribute('rel', 'noopener noreferrer');
        primary.title = 'Abrir recurso';
        primary.innerHTML = '<i class="fa-solid fa-arrow-up-right-from-square" aria-hidden="true"></i>';
      }
    }

    toggleBtn?.classList.toggle('is-hidden', !multi);
    if (toggleBtn && multi) {
      toggleBtn.title = `Ver ${slides[(slideIdx + 1) % slides.length].label.toLowerCase()}`;
    }
    copyBtn?.classList.toggle('is-hidden', !item.url || Boolean(curSlide));
    delBtn?.classList.toggle('is-hidden', !(item.origenCloud || item.origenLocal));
    paintShowLike(item.codigo);
  };

  const renderList = () => {
    const wrap = $('resList');
    const pill = $('resCountPill');
    const all = allItems();
    const list = getFiltered();
    const total = all.length;
    if (pill) pill.textContent = String(list.length);
    const info = $('resFootInfo');
    if (info) info.textContent = `${total} ${total === 1 ? 'recurso' : 'recursos'} listos`;
    document.querySelectorAll('[data-cat-cnt]').forEach((el) => {
      const cat = el.getAttribute('data-cat-cnt');
      el.textContent = String(all.filter((x) => x.categoria === cat).length);
    });
    document.querySelectorAll('[data-jump-cat]').forEach((el) =>
      el.classList.toggle('is-active', el.getAttribute('data-jump-cat') === catFilter)
    );
    if (!wrap) return;
    if (!list.length) {
      wrap.innerHTML = '<div class="kw-empty">Sin recursos con ese filtro.</div>';
      return;
    }
    wrap.innerHTML = list.map((r) => {
      const cat = CAT_ICO[r.categoria] ? r.categoria : 'referencias';
      const active = r.codigo === activeId;
      const ytId = getYtId(r.url);
      const firstImg = r.slides?.[0]?.url || (ytId ? `https://img.youtube.com/vi/${ytId}/hqdefault.jpg` : '');
      const k = recLikeKey(r.codigo);
      const liked = hasLiked(k);
      const hasPair = r.slides?.length > 1;
      const dlUrl = r.slides?.[0]?.url || r.url || '';
      const subLabel = hasPair ? 'Color + Pintar' : (CAT_NAME[cat] || 'Recurso');

      return `<div class="kw-res-row${active ? ' is-active' : ''}" role="button" tabindex="0" data-pick-res="${esc(r.codigo)}">
        <span class="kw-row-thumb${firstImg ? '' : ` is-icon is-${cat}`}">
          ${firstImg
            ? `<img src="${esc(firstImg)}" alt="${esc(r.titulo)}" loading="lazy" decoding="async" class="${ytId ? 'is-cover' : ''}" />`
            : `<i class="fa-solid ${CAT_ICO[cat]}" aria-hidden="true"></i>`}
        </span>
        <span class="kw-row-meta">
          <strong>${esc(r.titulo)}</strong>
          <span class="kw-row-sub"><i class="fa-solid ${CAT_ICO[cat]}" aria-hidden="true"></i> ${subLabel}</span>
        </span>
        <span class="kw-row-acts">
          ${hasPair ? `<button type="button" class="kw-row-ico is-paint" data-row-paint="${esc(r.codigo)}" title="Ver para pintar" aria-label="Ver para pintar"><i class="fa-solid fa-palette" aria-hidden="true"></i></button>` : ''}
          ${dlUrl ? (r.slides?.length
            ? `<a href="${esc(dlUrl)}" download class="kw-row-ico is-dl" title="Descargar" aria-label="Descargar"><i class="fa-solid fa-download" aria-hidden="true"></i></a>`
            : `<a href="${esc(dlUrl)}" target="_blank" rel="noopener noreferrer" class="kw-row-ico is-dl" title="Abrir" aria-label="Abrir"><i class="fa-solid fa-arrow-up-right-from-square" aria-hidden="true"></i></a>`) : ''}
          <button type="button" class="kw-row-like${liked ? ' is-liked' : ''}" data-row-like="${esc(r.codigo)}" aria-label="Me gusta" aria-pressed="${liked}">
            <i class="fa-${liked ? 'solid' : 'regular'} fa-heart" aria-hidden="true"></i>
            <span>${getLikeCount(k)}</span>
          </button>
        </span>
      </div>`;
    }).join('');

    const selectRow = (id, toPintar = false) => {
      activeId = id || '';
      const found = allItems().find((x) => x.codigo === activeId);
      slideIdx = toPintar && found?.slides?.length > 1
        ? Math.max(0, found.slides.findIndex((s) => s.modo === 'pintar'))
        : 0;
      renderShowcase();
      renderList();
      if (window.innerWidth <= 960) {
        $('kwShowCard')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    };

    wrap.querySelectorAll('[data-pick-res]').forEach((el) => {
      el.addEventListener('click', (e) => {
        if (e.target.closest('.kw-row-acts')) return;
        selectRow(el.getAttribute('data-pick-res'));
      });
      el.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          selectRow(el.getAttribute('data-pick-res'));
        }
      });
    });
    wrap.querySelectorAll('[data-row-paint]').forEach((b) => b.addEventListener('click', (e) => {
      e.stopPropagation();
      selectRow(b.getAttribute('data-row-paint'), true);
    }));
    wrap.querySelectorAll('[data-row-like]').forEach((b) => b.addEventListener('click', (e) => {
      e.stopPropagation();
      toggleLikeGlobal(recLikeKey(b.getAttribute('data-row-like')));
      if (catFilter === 'favs') renderList();
    }));
  };

  // Navegación del carrusel overlay
  const stepSlide = (delta) => { slideIdx += delta; renderShowcase(); };
  $('btnSlidePrev')?.addEventListener('click', (e) => { e.stopPropagation(); stepSlide(-1); });
  $('btnSlideNext')?.addEventListener('click', (e) => { e.stopPropagation(); stepSlide(1); });
  $('btnShowToggleMode')?.addEventListener('click', () => stepSlide(1));

  // Swipe táctil sobre la imagen para alternar A color ↔ Para pintar (no choca con SPA por .no-swipe)
  let touchX = 0;
  $('kwShowStage')?.addEventListener('touchstart', (e) => { touchX = e.touches[0].clientX; }, { passive: true });
  $('kwShowStage')?.addEventListener('touchend', (e) => {
    const dx = e.changedTouches[0].clientX - touchX;
    if (Math.abs(dx) > 48) stepSlide(dx < 0 ? 1 : -1);
  }, { passive: true });

  // Zoom fullscreen con wiGaleria
  const openZoom = () => {
    const imgs = document.querySelectorAll('#kwShowGalPool .kw-gal-img');
    const target = imgs[slideIdx] || imgs[0];
    if (target) abrirGaleria(target, '#kwShowGalPool .kw-gal-img', $('showTitle')?.textContent || 'Recurso');
  };
  $('btnShowZoom')?.addEventListener('click', (e) => { e.stopPropagation(); openZoom(); });
  $('kwShowMedia')?.addEventListener('click', () => {
    if ($('showMainImg')) openZoom();
  });
  $('kwShowMedia')?.addEventListener('keydown', (e) => {
    if ((e.key === 'Enter' || e.key === ' ') && $('showMainImg')) { e.preventDefault(); openZoom(); }
  });

  // Like global en vivo + copiar URL + eliminar
  $('btnShowLike')?.addEventListener('click', () => {
    if (!activeId) return;
    toggleLikeGlobal(recLikeKey(activeId));
    paintShowLike(activeId, true);
  });
  $('btnShowCopyUrl')?.addEventListener('click', (e) => {
    const item = allItems().find((x) => x.codigo === activeId);
    if (!item?.url) return;
    wicopy(item.url.startsWith('/') ? `${location.origin}${item.url}` : item.url, e.currentTarget, '¡Copiado!');
    Mensaje('Enlace copiado', 'success');
  });
  $('btnShowDel')?.addEventListener('click', async () => {
    const item = allItems().find((x) => x.codigo === activeId);
    if (!item || !(item.origenCloud || item.origenLocal)) return;
    const ok = await wiConfirmar(`¿Eliminar "${item.titulo}"?`, {
      titulo: 'Eliminar recurso', tipo: 'danger', siTexto: 'Eliminar', noTexto: 'Cancelar'
    });
    if (!ok) return;
    if (item.origenCloud) {
      const res = await eliminarDoc({ col: COL_FIRESTORE.recursos, docId: item.codigo });
      cloudRes = cloudRes.filter((x) => getId(x) !== item.codigo);
      savels(STORAGE_KEYS.recursosCache, cloudRes, HORAS_PERSIST);
      Mensaje(res.ok ? 'Recurso eliminado' : 'Quitado localmente', res.ok ? 'info' : 'warning');
    } else {
      offlineRes = offlineRes.filter((x) => getId(x) !== item.codigo);
      savels(STORAGE_KEYS.recursosCustom, offlineRes, HORAS_PERSIST);
      Mensaje('Recurso eliminado', 'info');
    }
    activeId = allItems()[0]?.codigo || '';
    slideIdx = 0;
    renderShowcase();
    renderList();
  });

  // Formulario desplegable (+ Agregar)
  const toggleForm = (show) => $('resForm')?.classList.toggle('is-hidden', show === undefined ? undefined : !show);
  $('btnToggleResForm')?.addEventListener('click', () => {
    toggleForm();
    if (!$('resForm')?.classList.contains('is-hidden')) {
      $('resForm')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      $('resTitle')?.focus({ preventScroll: true });
    }
  });
  $('btnCancelRes')?.addEventListener('click', () => toggleForm(false));
  $('btnCancelResFoot')?.addEventListener('click', () => toggleForm(false));
  $('resUrl')?.addEventListener('input', (e) => {
    const val = String(e.target.value || '').toLowerCase();
    const sel = $('resCat');
    if (!sel || !val) return;
    if (/\.pdf(\?|$)/i.test(val)) sel.value = 'pdfs';
    else if (/youtube\.com|youtu\.be|\.mp4(\?|$)|\.webm(\?|$)/i.test(val)) sel.value = 'videos';
    else if (/\.(jpe?g|png|webp|svg)(\?|$)|pinterest\./i.test(val)) sel.value = 'pintar';
  });

  $('resForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const titulo = $('resTitle')?.value.trim() || '';
    if (!titulo) return;
    const rawUrl = $('resUrl')?.value.trim() || '';
    const url = safeUrl(rawUrl);
    if (rawUrl && !url) { Mensaje('Usa un enlace válido (https://...)', 'warning'); return; }
    const categoria = $('resCat')?.value || 'referencias';
    const tipo = categoria === 'pdfs' ? 'pdf' : categoria === 'videos' ? 'video' : categoria === 'pintar' ? 'imagen' : 'enlace';
    const btn = $('btnSaveRes'); if (btn) btn.disabled = true;

    const payload = {
      titulo,
      categoria,
      edad: $('resAge')?.value || 'Todas',
      tipo,
      url,
      descripcion: $('resDesc')?.value.trim() || 'Recurso añadido para maestros.',
      fecha: fechaIsoHoy()
    };
    const res = await crearDocCodigo({ col: COL_FIRESTORE.recursos, data: payload });
    if (btn) btn.disabled = false;
    if (res.ok) {
      cloudRes = [{ ...res.data, origenCloud: true }, ...cloudRes];
      savels(STORAGE_KEYS.recursosCache, cloudRes, HORAS_PERSIST);
      activeId = res.id;
      Mensaje('Recurso guardado en la nube', 'success');
    } else {
      offlineRes = [{ ...payload, codigo: res.id, activo: true, origenLocal: true }, ...offlineRes];
      savels(STORAGE_KEYS.recursosCustom, offlineRes, HORAS_PERSIST);
      activeId = res.id;
      Mensaje('Guardado localmente (pendiente nube)', 'warning');
    }
    slideIdx = 0;
    e.target.reset();
    toggleForm(false);
    renderShowcase();
    renderList();
  });

  // Filtros (pills + tarjetas de categoría)
  const setCatFilter = (cat) => {
    catFilter = cat || 'all';
    document.querySelectorAll('[data-res-cat]').forEach((x) => x.classList.toggle('is-active', x.getAttribute('data-res-cat') === catFilter));
    renderList();
  };
  document.querySelectorAll('[data-res-cat]').forEach((b) => b.addEventListener('click', () => setCatFilter(b.getAttribute('data-res-cat'))));
  document.querySelectorAll('[data-jump-cat]').forEach((b) => b.addEventListener('click', () => {
    const target = b.getAttribute('data-jump-cat');
    setCatFilter(catFilter === target ? 'all' : target);
    if (window.innerWidth <= 960) $('resList')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }));
  $('selResAge')?.addEventListener('change', (e) => { ageFilter = e.target.value || 'all'; renderList(); });
  $('inpResSearch')?.addEventListener('input', (e) => { search = e.target.value; renderList(); });

  // Sync en vivo de likes sin parpadear imágenes
  const syncLikesUI = () => {
    paintShowLike(activeId);
    document.querySelectorAll('[data-row-like]').forEach((el) => {
      const k = recLikeKey(el.getAttribute('data-row-like'));
      const liked = hasLiked(k);
      el.classList.toggle('is-liked', liked);
      const ic = el.querySelector('i'); if (ic) ic.className = `fa-${liked ? 'solid' : 'regular'} fa-heart`;
      const sp = el.querySelector('span'); if (sp) sp.textContent = String(getLikeCount(k));
    });
  };
  const unsubLikes = suscribirLikes(syncLikesUI);

  renderShowcase();
  renderList();

  listarColeccionSmart({
    col: COL_FIRESTORE.recursos,
    cacheKey: STORAGE_KEYS.recursosCache,
    limite: 50,
    onData: (list) => {
      cloudRes = (list || []).map((r) => ({ ...r, origenCloud: true }));
      renderList();
    }
  });

  return () => {
    cerrarTodos();
    unsubLikes();
  };
}
