// src/core/layouts/principal.js
// Orquestador SPA limpio de Kidswii (CERO sessionStorage · CERO JS de música en /)
import { esRutaActiva, STORAGE_KEYS, HORAS_PERSIST, TEMA_COLORES } from '@semillas';
import { getls, savels } from '@widev/storage.js';
import { obtenerTema, alternarTema, escucharTemaSistema, syncTemaDOM } from '@widev/tema.js';
import { iniciarGestosSwipe } from '@widev/gestos.js';

const KEY_SB = STORAGE_KEYS.sidebar;

function syncMetaTema() {
  const tema = document.documentElement.dataset.theme || obtenerTema();
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', tema === 'noche' ? TEMA_COLORES.noche : TEMA_COLORES.luz);
}

export function syncTemaUI() {
  syncTemaDOM(document.documentElement.dataset.theme || obtenerTema());
  syncMetaTema();
}

export function syncSidebarUI() {
  const pref = Boolean(getls(KEY_SB));
  const w = window.innerWidth;
  const collapsed = w > 900 && pref;
  document.documentElement.classList.toggle('kw-collapsed', collapsed);
  const ico = document.getElementById('icoCollapseSidebar');
  if (ico) ico.className = `fa-solid ${collapsed ? 'fa-angles-right' : 'fa-angles-left'}`;
}

export function syncRutaActiva() {
  const path = window.location.pathname;
  document.querySelectorAll('[data-nav-link]').forEach((el) => {
    const href = el.getAttribute('href') || '/';
    el.classList.toggle('is-active', esRutaActiva(href, path));
  });
}

export function syncEstadoNubeUI(estado) {
  const modo = estado?.modo || 'local';
  const texto = estado?.texto || 'Local';
  document.querySelectorAll('[data-sync-pill]').forEach((el) => el.setAttribute('data-sync', modo));
  document.querySelectorAll('[data-sync-txt]').forEach((el) => { el.textContent = texto; });
}

function setAboutModal(open) {
  const modal = document.getElementById('modalAboutBackdrop');
  if (!modal) return;
  modal.classList.toggle('is-hidden', !open);
  modal.setAttribute('aria-hidden', open ? 'false' : 'true');
  document.documentElement.classList.toggle('kw-modal-open', open);
  document.body.classList.toggle('kw-modal-open', open);
}

function syncScrollTopUI() {
  const btn = document.getElementById('btnScrollTop');
  if (btn) btn.classList.toggle('is-visible', window.scrollY > 360);
}

let _scrollTick = false;
function onScrollTopCheck() {
  if (_scrollTick) return;
  _scrollTick = true;
  requestAnimationFrame(() => {
    syncScrollTopUI();
    _scrollTick = false;
  });
}

let _sideAnimTimer = null;
function toggleSidebar() {
  const next = !Boolean(getls(KEY_SB));
  savels(KEY_SB, next, HORAS_PERSIST);
  document.documentElement.classList.add('kw-anim-side');
  syncSidebarUI();
  if (_sideAnimTimer) clearTimeout(_sideAnimTimer);
  _sideAnimTimer = window.setTimeout(() => {
    document.documentElement.classList.remove('kw-anim-side');
    _sideAnimTimer = null;
  }, 220);
}

if (typeof window !== 'undefined' && !window.__kwShellBound) {
  window.__kwShellBound = true;

  escucharTemaSistema(() => syncTemaUI());
  window.addEventListener('witema-changed', () => syncTemaUI());
  window.addEventListener('kw:sync', (e) => syncEstadoNubeUI(e.detail));
  window.addEventListener('scroll', onScrollTopCheck, { passive: true });
  window.matchMedia?.('(max-width: 900px)').addEventListener?.('change', syncSidebarUI);

  document.addEventListener('click', (e) => {
    const target = e.target;
    const actionBtn = target?.closest?.('[data-action]');
    if (actionBtn) {
      const action = actionBtn.getAttribute('data-action');
      if (action === 'toggle-tema') {
        e.preventDefault();
        alternarTema();
        syncTemaUI();
        return;
      }
      if (action === 'toggle-sidebar') {
        e.preventDefault();
        toggleSidebar();
        return;
      }
      if (action === 'open-about') {
        e.preventDefault();
        setAboutModal(true);
        return;
      }
      if (action === 'close-about') {
        e.preventDefault();
        setAboutModal(false);
        return;
      }
      if (action === 'scroll-top') {
        e.preventDefault();
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }
    }
    if (target?.id === 'modalAboutBackdrop') {
      setAboutModal(false);
    }
  });

  // Único listener global Escape para modales y overlays de features
  document.addEventListener('keydown', (e) => {
    if (e.altKey && (e.key === 'l' || e.key === 'L')) {
      e.preventDefault();
      alternarTema();
      syncTemaUI();
      return;
    }
    if (e.altKey && (e.key === 'c' || e.key === 'C')) {
      e.preventDefault();
      toggleSidebar();
      return;
    }
    if (e.key === 'Escape') {
      const about = document.getElementById('modalAboutBackdrop');
      if (about && !about.classList.contains('is-hidden')) {
        setAboutModal(false);
        return;
      }
      window.dispatchEvent(new CustomEvent('kw:escape'));
    }
  });

  // Preservar tema y estado colapsado EN el nuevo <html> antes del swap (cero salto/parpadeo)
  // y desconectar suscripciones del módulo saliente (ahorra lecturas Firestore)
  document.addEventListener('astro:before-swap', (e) => {
    const newRoot = e?.newDocument?.documentElement;
    const curRoot = document.documentElement;
    if (newRoot && curRoot) {
      const tema = curRoot.dataset.theme || obtenerTema();
      newRoot.dataset.theme = tema;
      newRoot.classList.toggle('noche', tema === 'noche');
      newRoot.classList.toggle('kw-collapsed', curRoot.classList.contains('kw-collapsed'));
      newRoot.classList.remove('kw-anim-side');
    }
    if (typeof window.__kwCleanup === 'function') {
      try { window.__kwCleanup(); } catch {}
      window.__kwCleanup = null;
    }
  });
}

function initShell() {
  syncTemaUI();
  syncSidebarUI();
  syncRutaActiva();
  syncScrollTopUI();
  iniciarGestosSwipe({
    selectorNav: '.kw-mob-nav a[href], .kw-side-nav a[href]',
    excluir: 'input, textarea, select, button, a, iframe, canvas, progress, .kw-scroll-pills, .kw-day-pills, .no-swipe, [data-no-swipe]'
  });
  // Hook liviano (0 KB de JS de música si el usuario aún no abrió /musica)
  window.__kwPlayer?.syncVisibility?.();
}

let shellLoadedOnce = false;
document.addEventListener('astro:page-load', () => {
  shellLoadedOnce = true;
  initShell();
});
if (document.readyState === 'complete' && !shellLoadedOnce) initShell();
