// src/core/widev/tema.js — Tema luz/noche mínimo (clave 'witema', sigue al sistema si no hay elección guardada)
export const CLAVE_TEMA = 'witema';
const COLORS = { luz: '#f4f6fb', noche: '#090d16' };
const isWin = typeof window !== 'undefined';
const isValid = (t) => t === 'luz' || t === 'noche';
const lsGet = () => { try { return localStorage.getItem(CLAVE_TEMA); } catch { return null; } };

export const temaSistema = () =>
  isWin && matchMedia?.('(prefers-color-scheme: dark)').matches ? 'noche' : 'luz';

export const obtenerTema = () => {
  const v = lsGet();
  return isValid(v) ? v : temaSistema();
};

export function syncTemaDOM(tema = obtenerTema()) {
  if (typeof document === 'undefined') return;
  const t = isValid(tema) ? tema : temaSistema();
  const noche = t === 'noche';
  document.documentElement.dataset.theme = t;
  document.documentElement.classList.toggle('noche', noche);
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', COLORS[t]);
  document.querySelectorAll('[data-tema-ico]').forEach((el) => (el.className = noche ? 'fa-solid fa-sun' : 'fa-solid fa-moon'));
  document.querySelectorAll('[data-tema-txt]').forEach((el) => (el.textContent = noche ? el.dataset.luz || 'Luz' : el.dataset.noche || 'Noche'));
}

export function aplicarTema(tema, guardar = true) {
  const t = isValid(tema) ? tema : temaSistema();
  if (guardar) try { isValid(tema) ? localStorage.setItem(CLAVE_TEMA, t) : localStorage.removeItem(CLAVE_TEMA); } catch {}
  syncTemaDOM(t);
  isWin && dispatchEvent(new CustomEvent('witema-changed', { detail: t }));
  return t;
}

export const alternarTema = () =>
  aplicarTema((document.documentElement.dataset.theme || obtenerTema()) === 'noche' ? 'luz' : 'noche');

let active = false;
export function escucharTemaSistema(cb) {
  if (!isWin || active) return;
  active = true;
  matchMedia?.('(prefers-color-scheme: dark)').addEventListener('change', () => !isValid(lsGet()) && cb?.(aplicarTema('sistema', false)));
  addEventListener('storage', (e) => e.key === CLAVE_TEMA && cb?.(aplicarTema(e.newValue, false)));
}

export const witema = { get: obtenerTema, set: aplicarTema, toggle: alternarTema, sync: syncTemaDOM, listen: escucharTemaSistema, sistema: temaSistema };
export default witema;
