// src/feature/recursos/recursos.js
// Feature Recursos: local (media.server.js) + Firestore camelCase (wiSmart + skeleton) + favoritos locales
import { Mensaje } from '@widev/mensajes.js';
import { wicopy } from '@widev/copy.js';
import { getls, savels } from '@widev/storage.js';
import { wiConfirmar } from '@widev/confirmar.js';
import { COL_FIRESTORE, STORAGE_KEYS, HORAS_PERSIST } from '@semillas';
import { SEED_RESOURCES, CAT_ICO, CAT_NAME, CAT_BADGE } from '@semillas/contenido.js';
import {
  listarColeccionSmart,
  crearDocCodigo,
  eliminarDoc,
  fechaIsoHoy,
  leerCacheLocal
} from '@servicios/db.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m] || m));
const norm = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
const safeUrl = (raw) => {
  const u = String(raw || '').trim();
  if (!u) return '';
  if (/^(https?:\/\/|\/)/i.test(u)) return u;
  return '';
};

const getYtThumb = (url) => {
  const m = url.match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|embed\/|shorts\/))([a-zA-Z0-9_-]{11})/);
  return m ? `https://img.youtube.com/vi/${m[1]}/hqdefault.jpg` : '';
};
const isImgUrl = (url) => /\.(jpe?g|png|webp|svg)(\?.*)?$/i.test(url);
const isVidUrl = (url) => /\.(mp4|webm)(\?.*)?$/i.test(url);

const getJsonScript = (id, fallback) => {
  try {
    const el = $(id);
    return el?.textContent ? JSON.parse(el.textContent) : fallback;
  } catch {
    return fallback;
  }
};

export function init() {
  const localRes = getJsonScript('kwLocalResData', []);
  let cloudRes = leerCacheLocal(STORAGE_KEYS.recursosCache, []) || [];
  let offlineRes = getls(STORAGE_KEYS.recursosCustom) || [];
  let favs = getls(STORAGE_KEYS.recursosFavs) || [];
  let catFilter = 'all';
  let ageFilter = 'all';
  let search = '';

  const getId = (r) => r.codigo || r.id || '';
  const allItems = () => {
    const seen = new Set();
    const out = [];
    [...cloudRes, ...offlineRes, ...localRes, ...SEED_RESOURCES].forEach((r) => {
      const id = getId(r);
      if (!id || seen.has(id)) return;
      seen.add(id);
      out.push({ ...r, codigo: id, url: safeUrl(r.url) });
    });
    return out;
  };

  // Modal vista previa
  const openPreview = (r) => {
    const ov = $('resPreviewOverlay');
    const media = $('resPreviewMedia');
    const title = $('resPreviewTitle');
    const desc = $('resPreviewDesc');
    const openA = $('resPreviewOpen');
    if (!ov || !media) return;
    if (title) title.textContent = r.titulo;
    if (desc) desc.textContent = r.descripcion;
    if (openA) {
      openA.href = r.url || '#';
      openA.classList.toggle('is-hidden', !r.url);
    }
    media.innerHTML = isVidUrl(r.url)
      ? `<video src="${esc(r.url)}" controls playsinline></video>`
      : `<img src="${esc(r.url)}" alt="${esc(r.titulo)}" />`;
    ov.classList.remove('is-hidden');
  };

  const closePreview = () => {
    const ov = $('resPreviewOverlay');
    const media = $('resPreviewMedia');
    ov?.classList.add('is-hidden');
    if (media) media.innerHTML = '';
  };

  const onEsc = () => closePreview();
  window.addEventListener('kw:escape', onEsc);
  $('btnCloseResPreview')?.addEventListener('click', closePreview);
  $('resPreviewOverlay')?.addEventListener('click', (e) => { if (e.target === e.currentTarget) closePreview(); });

  const renderSkeleton = () => {
    const grid = $('resGrid');
    if (!grid) return;
    grid.innerHTML = Array.from({ length: 4 }, () => `<div class="kw-skel kw-skel-card"></div>`).join('');
  };

  const render = () => {
    const grid = $('resGrid');
    if (!grid) return;
    const all = allItems();
    const pill = $('resCountPill');
    if (pill) pill.textContent = `${all.length} ${all.length === 1 ? 'item' : 'items'}`;

    const q = norm(search);
    const list = all.filter((r) => {
      if (catFilter === 'favs' && !favs.includes(r.codigo)) return false;
      if (catFilter !== 'all' && catFilter !== 'favs' && r.categoria !== catFilter) return false;
      if (ageFilter !== 'all' && r.edad !== 'Todas' && r.edad !== ageFilter) return false;
      if (q && !norm(`${r.titulo} ${r.descripcion} ${r.edad} ${CAT_NAME[r.categoria] || ''}`).includes(q)) return false;
      return true;
    });

    if (!list.length) {
      grid.innerHTML = `<div class="kw-empty kw-res-empty">Sin recursos con ese filtro. Prueba otra categoría o agrega un enlace.</div>`;
      return;
    }

    grid.innerHTML = list.map((r) => {
      const cat = CAT_ICO[r.categoria] ? r.categoria : 'referencias';
      const liked = favs.includes(r.codigo);
      const yt = r.url ? getYtThumb(r.url) : '';
      const canPreview = Boolean(r.url) && (isImgUrl(r.url) || isVidUrl(r.url));
      const canDelete = Boolean(r.origenCloud || r.origenLocal);

      const thumbHtml = yt
        ? `<img src="${esc(yt)}" alt="${esc(r.titulo)}" loading="lazy" /><span class="kw-res-play"><i class="fa-solid fa-play" aria-hidden="true"></i></span>`
        : isImgUrl(r.url)
          ? `<img src="${esc(r.url)}" alt="${esc(r.titulo)}" loading="lazy" />`
          : isVidUrl(r.url)
            ? `<i class="fa-solid fa-film" aria-hidden="true"></i><span class="kw-res-play"><i class="fa-solid fa-play" aria-hidden="true"></i></span>`
            : `<i class="fa-solid ${CAT_ICO[cat]}" aria-hidden="true"></i>`;

      return `<article class="kw-res-card">
        <div class="kw-res-thumb is-${cat}${canPreview ? ' is-clickable' : ''}"${canPreview ? ` data-prev="${esc(r.codigo)}" title="Ver vista previa"` : ''}>
          ${thumbHtml}
          <span class="kw-res-type-badge">${CAT_BADGE[cat]}</span>
          <div class="kw-res-top-acts">
            <button type="button" class="kw-heart-btn${liked ? ' is-liked' : ''}" data-fav="${esc(r.codigo)}" aria-label="Guardar favorito">
              <i class="fa-${liked ? 'solid' : 'regular'} fa-heart" aria-hidden="true"></i>
            </button>
            ${canDelete ? `<button type="button" class="kw-heart-btn is-del" data-del="${esc(r.codigo)}" aria-label="Eliminar recurso"><i class="fa-solid fa-trash" aria-hidden="true"></i></button>` : ''}
          </div>
        </div>
        <div class="kw-res-body">
          <h3>${esc(r.titulo)}</h3>
          <p>${esc(r.descripcion)}</p>
          <div class="kw-res-foot">
            <div class="kw-inline-btns">
              <span class="kw-tag">${CAT_NAME[cat]}</span>
              <span class="kw-tag">${esc(r.edad || 'Todas')}</span>
            </div>
            <div class="kw-inline-btns">
              ${canPreview ? `<button type="button" class="kw-btn kw-btn-soft kw-res-act" data-prev="${esc(r.codigo)}"><i class="fa-solid fa-eye" aria-hidden="true"></i><span>Ver</span></button>` : ''}
              ${r.url
                ? `<button type="button" class="kw-xs-btn" data-copy="${esc(r.url)}" title="Copiar enlace" aria-label="Copiar enlace"><i class="fa-solid fa-copy" aria-hidden="true"></i></button>
                   <a href="${esc(r.url)}" target="_blank" rel="noopener noreferrer" class="kw-btn kw-btn-primary kw-res-act"><i class="fa-solid fa-arrow-up-right-from-square" aria-hidden="true"></i><span>Abrir</span></a>`
                : `<span class="kw-tiny-lbl">Guía base</span>`}
            </div>
          </div>
        </div>
      </article>`;
    }).join('');

    grid.querySelectorAll('[data-prev]').forEach((el) => el.addEventListener('click', (e) => {
      if (e.target.closest('button[data-fav], button[data-del]')) return;
      const found = all.find((x) => x.codigo === el.getAttribute('data-prev'));
      if (found) openPreview(found);
    }));

    grid.querySelectorAll('[data-copy]').forEach((b) => b.addEventListener('click', () => {
      const url = b.getAttribute('data-copy') || '';
      wicopy(url.startsWith('/') ? `${location.origin}${url}` : url, b, '¡Enlace copiado!');
      Mensaje('Enlace copiado', 'success');
    }));

    grid.querySelectorAll('[data-fav]').forEach((b) => b.addEventListener('click', () => {
      const id = b.getAttribute('data-fav');
      favs = favs.includes(id) ? favs.filter((x) => x !== id) : [...favs, id];
      savels(STORAGE_KEYS.recursosFavs, favs, HORAS_PERSIST);
      render();
    }));

    grid.querySelectorAll('[data-del]').forEach((b) => b.addEventListener('click', async () => {
      const id = b.getAttribute('data-del');
      const target = all.find((x) => x.codigo === id);
      if (!target) return;
      const ok = await wiConfirmar(`¿Eliminar "${target.titulo}"?`, {
        titulo: 'Eliminar recurso', tipo: 'danger', siTexto: 'Eliminar', noTexto: 'Cancelar'
      });
      if (!ok) return;

      if (target.origenCloud) {
        const res = await eliminarDoc({ col: COL_FIRESTORE.recursos, docId: id });
        cloudRes = cloudRes.filter((x) => getId(x) !== id);
        savels(STORAGE_KEYS.recursosCache, cloudRes, HORAS_PERSIST);
        Mensaje(res.ok ? 'Recurso eliminado de la nube' : 'Quitado localmente (sin conexión)', res.ok ? 'info' : 'warning');
      } else {
        offlineRes = offlineRes.filter((x) => getId(x) !== id);
        savels(STORAGE_KEYS.recursosCustom, offlineRes, HORAS_PERSIST);
        Mensaje('Recurso eliminado', 'info');
      }
      render();
    }));
  };

  // Formulario agregar recurso (Firestore camelCase + fallback local)
  $('btnToggleResForm')?.addEventListener('click', () => $('resForm')?.classList.toggle('is-hidden'));
  $('btnCancelRes')?.addEventListener('click', () => $('resForm')?.classList.add('is-hidden'));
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
    if (rawUrl && !url) {
      Mensaje('Usa un enlace válido (https://...)', 'warning');
      return;
    }

    const categoria = $('resCat')?.value || 'referencias';
    const tipo = categoria === 'pdfs' ? 'pdf' : categoria === 'videos' ? 'video' : categoria === 'pintar' ? 'imagen' : 'enlace';
    const btn = $('btnSaveRes');
    if (btn) btn.disabled = true;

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
      Mensaje('Recurso guardado en la nube', 'success');
    } else {
      offlineRes = [{ ...payload, codigo: res.id, activo: true, origenLocal: true }, ...offlineRes];
      savels(STORAGE_KEYS.recursosCustom, offlineRes, HORAS_PERSIST);
      Mensaje('Guardado localmente (pendiente nube)', 'warning');
    }

    e.target.reset();
    $('resForm')?.classList.add('is-hidden');
    render();
  });

  // Filtros
  document.querySelectorAll('[data-res-cat]').forEach((b) => b.addEventListener('click', () => {
    catFilter = b.getAttribute('data-res-cat') || 'all';
    document.querySelectorAll('[data-res-cat]').forEach((x) => x.classList.toggle('is-active', x === b));
    render();
  }));
  $('selResAge')?.addEventListener('change', (e) => { ageFilter = e.target.value || 'all'; render(); });
  $('inpResSearch')?.addEventListener('input', (e) => { search = e.target.value; render(); });

  // Carga inicial 0ms + revalidación wiSmart (skeleton solo si no hay nada local)
  const hayLocalInicial = allItems().length > 0;
  if (!hayLocalInicial) renderSkeleton();
  else render();

  listarColeccionSmart({
    col: COL_FIRESTORE.recursos,
    cacheKey: STORAGE_KEYS.recursosCache,
    limite: 50,
    onData: (list) => {
      cloudRes = (list || []).map((r) => ({ ...r, origenCloud: true }));
      render();
    }
  });

  return () => {
    window.removeEventListener('kw:escape', onEsc);
  };
}
