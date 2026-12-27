// src/feature/oracion/oracion.js
// Muro de Oración en vivo (Firestore Read-Smart + limit 30 + increment atómico + citas locales)
import { Mensaje } from '@widev/mensajes.js';
import { wicopy } from '@widev/copy.js';
import { getls, savels } from '@widev/storage.js';
import { wiConfirmar } from '@widev/confirmar.js';
import { COL_FIRESTORE, STORAGE_KEYS, HORAS_PERSIST } from '@semillas';
import { P_LBL, Q_LBL, SUPPORT_QUOTES } from '@semillas/contenido.js';
import {
  leerCacheLocal,
  guardarCacheLocal,
  suscribirColeccion,
  crearDocCodigo,
  actualizarCampo,
  incrementarCampo,
  eliminarDoc,
  tiempoRelativo,
  programarEnSmart
} from '@servicios/db.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m] || m));
const docIdOf = (p) => p?.codigo || p?.id || '';

export function init() {
  let pIdx = Math.floor(Math.random() * SUPPORT_QUOTES.length);
  let pCat = 'salud';
  let pFilter = 'all';
  let qFilter = 'all';
  let prayedMine = getls(STORAGE_KEYS.orandoMio) || [];
  let quoteLikes = getls(STORAGE_KEYS.citasLikes) || [];
  let unsubOra = null;
  let skelTimer = null;
  let vivo = true;

  const cached = leerCacheLocal(STORAGE_KEYS.oracionesCache, null);
  const sinCache = !Array.isArray(cached);
  let cargando = sinCache;
  let prayers = Array.isArray(cached) ? cached : [];

  const persistCache = () => guardarCacheLocal(STORAGE_KEYS.oracionesCache, prayers);

  // ── Promesa del día ───────────────────────────────────────────────────────
  const renderPromise = () => {
    const p = SUPPORT_QUOTES[pIdx % SUPPORT_QUOTES.length];
    const t = $('promiseText'); if (t) t.textContent = `“${p.text}”`;
    const r = $('promiseRef'); if (r) r.textContent = p.ref;
  };
  $('btnNextPromise')?.addEventListener('click', () => { pIdx++; renderPromise(); });

  // ── Citas de apoyo ────────────────────────────────────────────────────────
  const renderQuotes = () => {
    const grid = $('supportQuotesGrid');
    const cnt = $('qLikesCount'); if (cnt) cnt.textContent = String(quoteLikes.length);
    if (!grid) return;
    const list = SUPPORT_QUOTES.filter((q) =>
      qFilter === 'all' ? true : qFilter === 'likes' ? quoteLikes.includes(q.ref) : q.cat === qFilter
    );
    if (!list.length) {
      grid.innerHTML = `<div class="kw-empty kw-o-empty">${qFilter === 'likes' ? 'Aún no tienes citas en Likes. Toca el corazón en tus favoritas.' : 'Sin citas en este filtro.'}</div>`;
      return;
    }
    grid.innerHTML = list.map((q) => {
      const liked = quoteLikes.includes(q.ref);
      return `<article class="kw-quote-card">
        <div class="kw-between">
          <span class="kw-qtag">${Q_LBL[q.cat] || q.cat}</span>
          <div class="kw-inline-btns">
            <button type="button" class="kw-xs-btn kw-q-like${liked ? ' is-liked' : ''}" data-like-quote="${esc(q.ref)}" title="${liked ? 'Quitar de likes' : 'Dar like'}" aria-label="${liked ? 'Quitar de likes' : 'Dar like'}" aria-pressed="${liked}">
              <i class="fa-${liked ? 'solid' : 'regular'} fa-heart" aria-hidden="true"></i>
            </button>
            <button type="button" class="kw-xs-btn" data-copy-quote="${esc(`“${q.text}” — ${q.ref}`)}" title="Copiar cita" aria-label="Copiar cita">
              <i class="fa-solid fa-copy" aria-hidden="true"></i>
            </button>
          </div>
        </div>
        <blockquote>“${esc(q.text)}”</blockquote>
        <cite>${esc(q.ref)}</cite>
      </article>`;
    }).join('');

    grid.querySelectorAll('[data-like-quote]').forEach((b) => b.addEventListener('click', () => {
      const ref = b.getAttribute('data-like-quote') || '';
      quoteLikes = quoteLikes.includes(ref) ? quoteLikes.filter((x) => x !== ref) : [...quoteLikes, ref];
      savels(STORAGE_KEYS.citasLikes, quoteLikes, HORAS_PERSIST);
      renderQuotes();
    }));
    grid.querySelectorAll('[data-copy-quote]').forEach((b) => b.addEventListener('click', () => {
      wicopy(b.getAttribute('data-copy-quote') || '', b, '¡Copiada!');
      Mensaje('Cita de apoyo copiada', 'success');
    }));
  };

  document.querySelectorAll('[data-qfilter]').forEach((b) => b.addEventListener('click', () => {
    qFilter = b.getAttribute('data-qfilter') || 'all';
    document.querySelectorAll('[data-qfilter]').forEach((x) => x.classList.toggle('is-active', x === b));
    renderQuotes();
  }));

  // ── Muro de oración (Firestore en vivo con limit 30) ──────────────────────
  const renderPrayers = () => {
    const grid = $('prayerGrid');
    const cnt = $('prayerCountPill');
    const list = prayers.filter((p) => {
      if (pFilter === 'all') return true;
      if (pFilter === 'orando') return !p.respondida;
      if (pFilter === 'respondida') return Boolean(p.respondida);
      return p.categoria === pFilter;
    });
    if (cnt) cnt.textContent = String(list.length);
    if (!grid) return;
    if (cargando && !prayers.length) {
      grid.innerHTML = `<div class="kw-skel kw-skel-card"></div><div class="kw-skel kw-skel-card"></div>`;
      return;
    }
    if (!list.length) {
      const msg = pFilter === 'all'
        ? 'Aún no hay peticiones en el muro. Comparte la primera arriba.'
        : 'Sin peticiones en este filtro.';
      grid.innerHTML = `<div class="kw-empty kw-o-empty">${msg}</div>`;
      return;
    }
    grid.innerHTML = list.map((p) => {
      const id = docIdOf(p);
      const mine = prayedMine.includes(id);
      const cat = P_LBL[p.categoria] ? p.categoria : 'iglesia';
      const tiempo = p.creado ? tiempoRelativo(p.creado) : (p.fecha || 'Reciente');
      return `<article class="kw-prayer-card${p.respondida ? ' is-answered' : ''}">
        <div class="kw-between">
          <span class="kw-pcat is-${cat}">${P_LBL[cat]}</span>
          <span class="kw-tiny-lbl">${esc(tiempo)}</span>
        </div>
        <p class="kw-prayer-msg">${esc(p.mensaje)}</p>
        <div class="kw-prayer-foot">
          <span class="kw-tiny-lbl">— ${esc(p.autor || 'Familia Kids')}</span>
          <div class="kw-inline-btns">
            <button type="button" class="kw-pray-btn${mine ? ' is-active' : ''}" data-pid="${esc(id)}" aria-pressed="${mine}">
              <i class="fa-solid fa-hands-praying" aria-hidden="true"></i> ${Number(p.orando) || 0}
            </button>
            <button type="button" class="kw-ans-btn${p.respondida ? ' is-on' : ''}" data-aid="${esc(id)}">
              <i class="fa-solid fa-circle-check" aria-hidden="true"></i> ${p.respondida ? 'Respondida' : 'Marcar'}
            </button>
            <button type="button" class="kw-xs-btn kw-pdel-btn" data-did="${esc(id)}" title="Eliminar petición" aria-label="Eliminar petición">
              <i class="fa-solid fa-trash" aria-hidden="true"></i>
            </button>
          </div>
        </div>
      </article>`;
    }).join('');

    grid.querySelectorAll('[data-pid]').forEach((b) => b.addEventListener('click', () => {
      const id = b.getAttribute('data-pid');
      const item = prayers.find((x) => docIdOf(x) === id);
      if (!item) return;
      const yaOrando = prayedMine.includes(id);
      const delta = yaOrando ? -1 : 1;
      prayedMine = yaOrando ? prayedMine.filter((x) => x !== id) : [...prayedMine, id];
      item.orando = Math.max(0, (Number(item.orando) || 0) + delta);
      savels(STORAGE_KEYS.orandoMio, prayedMine, HORAS_PERSIST);
      persistCache();
      incrementarCampo({ col: COL_FIRESTORE.oraciones, docId: id, campo: 'orando', delta });
      renderPrayers();
    }));

    grid.querySelectorAll('[data-aid]').forEach((b) => b.addEventListener('click', () => {
      const id = b.getAttribute('data-aid');
      const item = prayers.find((x) => docIdOf(x) === id);
      if (!item) return;
      item.respondida = !item.respondida;
      persistCache();
      actualizarCampo({ col: COL_FIRESTORE.oraciones, docId: id, fields: { respondida: item.respondida } });
      renderPrayers();
    }));

    grid.querySelectorAll('[data-did]').forEach((b) => b.addEventListener('click', async () => {
      const id = b.getAttribute('data-did');
      const ok = await wiConfirmar('¿Eliminar esta petición del muro?', {
        titulo: 'Eliminar petición', tipo: 'warning', siTexto: 'Eliminar', noTexto: 'Cancelar'
      });
      if (!ok) return;
      prayers = prayers.filter((x) => docIdOf(x) !== id);
      prayedMine = prayedMine.filter((x) => x !== id);
      savels(STORAGE_KEYS.orandoMio, prayedMine, HORAS_PERSIST);
      persistCache();
      renderPrayers();
      const res = await eliminarDoc({ col: COL_FIRESTORE.oraciones, docId: id });
      Mensaje(res.ok ? 'Petición eliminada' : 'Eliminada localmente', res.ok ? 'info' : 'warning');
    }));
  };

  document.querySelectorAll('[data-pcat]').forEach((b) => b.addEventListener('click', () => {
    pCat = b.getAttribute('data-pcat') || 'salud';
    document.querySelectorAll('[data-pcat]').forEach((x) => x.classList.toggle('is-active', x === b));
  }));
  document.querySelectorAll('[data-pfilter]').forEach((b) => b.addEventListener('click', () => {
    pFilter = b.getAttribute('data-pfilter') || 'all';
    document.querySelectorAll('[data-pfilter]').forEach((x) => x.classList.toggle('is-active', x === b));
    renderPrayers();
  }));

  $('prayerForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const msgEl = $('prayerMsg');
    const authEl = $('prayerAuthor');
    const msg = msgEl?.value.trim();
    if (!msg) return;
    const btn = $('btnPublishPrayer');
    if (btn) btn.disabled = true;

    const nuevo = {
      autor: authEl?.value.trim() || 'Familia Kids',
      mensaje: msg,
      categoria: pCat,
      orando: 1,
      respondida: false
    };
    const res = await crearDocCodigo({ col: COL_FIRESTORE.oraciones, data: nuevo });
    const item = { ...res.data, codigo: res.id, id: res.id };
    cargando = false;
    prayers = [item, ...prayers.filter((x) => docIdOf(x) !== res.id)];
    if (!prayedMine.includes(res.id)) {
      prayedMine.push(res.id);
      savels(STORAGE_KEYS.orandoMio, prayedMine, HORAS_PERSIST);
    }
    persistCache();
    if (msgEl) msgEl.value = '';
    if (btn) btn.disabled = false;
    renderPrayers();
    Mensaje(res.ok ? 'Publicado en el muro' : 'No se pudo publicar en la nube', res.ok ? 'success' : 'warning');
  });

  // ── Arranque rápido 0ms + suscripción nube vía wiSmart ────────────────────
  renderPromise();
  renderQuotes();
  renderPrayers();

  if (sinCache) {
    skelTimer = window.setTimeout(() => {
      if (vivo && cargando) {
        cargando = false;
        renderPrayers();
      }
    }, 3000);
  }

  programarEnSmart(async () => {
    if (!vivo) return;
    const off = await suscribirColeccion({
      col: COL_FIRESTORE.oraciones,
      cacheKey: STORAGE_KEYS.oracionesCache,
      limite: 30,
      ordenarPor: 'creado',
      dir: 'desc',
      onData: (list, origen) => {
        if (!vivo || origen !== 'nube') return;
        cargando = false;
        if (skelTimer) { clearTimeout(skelTimer); skelTimer = null; }
        prayers = Array.isArray(list) ? list : [];
        renderPrayers();
      }
    });
    if (vivo) unsubOra = off;
    else off();
  }, { inmediato: sinCache });

  // Cleanup obligatorio al salir de /oracion (ahorra lecturas Firestore)
  return () => {
    vivo = false;
    if (skelTimer) { clearTimeout(skelTimer); skelTimer = null; }
    if (unsubOra) { unsubOra(); unsubOra = null; }
  };
}
