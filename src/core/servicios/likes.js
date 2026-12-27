// src/core/servicios/likes.js
// Contadores globales de likes en 1 solo doc (kidswii/likes) · Tiempo real (onSnapshot, 0 intervals)
import { getls, savels } from '@widev/storage.js';
import { COL_FIRESTORE, STORAGE_KEYS, HORAS_PERSIST } from '@semillas';
import { getFirestoreKit } from './firebase.js';
import { leerCacheLocal, guardarCacheLocal, programarEnSmart, setEstadoNube } from './db.js';

const DOC_LIKES = 'likes';
const _listeners = new Set();
let _conteos = leerCacheLocal(STORAGE_KEYS.likesCache, null)?.conteos || {};
let _mios = Array.isArray(getls(STORAGE_KEYS.likesMios)) ? getls(STORAGE_KEYS.likesMios) : null;
let _unsub = null;
let _iniciando = false;

export const normalizarLikeKey = (raw) =>
  String(raw ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 60);

function ensureMios() {
  if (_mios) return _mios;
  // Migración única de likes locales previos (Música y Recursos) para no perder favoritos
  const prev = new Set();
  (getls(STORAGE_KEYS.musicaLikes) || []).forEach((id) => prev.add(normalizarLikeKey(`mus_${id}`)));
  (getls(STORAGE_KEYS.recursosFavs) || []).forEach((id) => prev.add(normalizarLikeKey(`rec_${id}`)));
  (getls(STORAGE_KEYS.citasLikes) || []).forEach((ref) => prev.add(normalizarLikeKey(`cit_${ref}`)));
  _mios = [...prev].filter(Boolean);
  savels(STORAGE_KEYS.likesMios, _mios, HORAS_PERSIST);
  return _mios;
}

export const getLikeCount = (rawKey) => {
  const k = normalizarLikeKey(rawKey);
  return Math.max(0, Number(_conteos[k]) || 0);
};

export const hasLiked = (rawKey) => {
  const k = normalizarLikeKey(rawKey);
  return ensureMios().includes(k);
};

export const getLikesMiosByPrefix = (prefix) => {
  const p = normalizarLikeKey(prefix);
  return ensureMios().filter((k) => k.startsWith(p));
};

function notify() {
  _listeners.forEach((fn) => { try { fn(_conteos); } catch {} });
}

function detenerSiSinUso() {
  if (_listeners.size > 0 || !_unsub) return;
  try { _unsub(); } catch {}
  _unsub = null;
  _iniciando = false;
}

function iniciarRealtime() {
  if (_unsub || _iniciando) return;
  _iniciando = true;
  programarEnSmart(async () => {
    if (!_listeners.size) { _iniciando = false; return; }
    try {
      const { db, fs } = await getFirestoreKit();
      const ref = fs.doc(db, COL_FIRESTORE.kidswii, DOC_LIKES);
      const off = fs.onSnapshot(
        ref,
        (snap) => {
          if (snap.exists()) {
            const data = snap.data();
            _conteos = data?.conteos && typeof data.conteos === 'object' ? { ...data.conteos } : {};
            guardarCacheLocal(STORAGE_KEYS.likesCache, { conteos: _conteos, actualizado: Date.now() });
          }
          setEstadoNube('ok', 'En vivo');
          notify();
        },
        () => setEstadoNube('off', 'Offline')
      );
      if (_listeners.size) _unsub = off;
      else { try { off(); } catch {} }
    } catch {
      setEstadoNube('local', 'Local');
    } finally {
      _iniciando = false;
    }
  }, { inmediato: true });
}

/** Suscribe en vivo a kidswii/likes (retorna cleanup para astro:before-swap). */
export function suscribirLikes(cb) {
  if (typeof cb !== 'function') return () => {};
  _listeners.add(cb);
  cb(_conteos);
  iniciarRealtime();
  return () => {
    _listeners.delete(cb);
    detenerSiSinUso();
  };
}

/** Toggle atómico (+1 / -1) optimista + sync inmediato a kidswii/likes. */
export async function toggleLikeGlobal(rawKey) {
  const k = normalizarLikeKey(rawKey);
  if (!k) return { liked: false, count: 0 };
  const mios = ensureMios();
  const ya = mios.includes(k);
  const delta = ya ? -1 : 1;

  if (ya) _mios = mios.filter((x) => x !== k);
  else _mios = [...mios, k];
  savels(STORAGE_KEYS.likesMios, _mios, HORAS_PERSIST);

  const next = Math.max(0, (Number(_conteos[k]) || 0) + delta);
  _conteos = { ..._conteos, [k]: next };
  guardarCacheLocal(STORAGE_KEYS.likesCache, { conteos: _conteos, actualizado: Date.now() });
  notify();

  try {
    const { db, fs } = await getFirestoreKit();
    await fs.setDoc(
      fs.doc(db, COL_FIRESTORE.kidswii, DOC_LIKES),
      {
        conteos: { [k]: fs.increment(delta) },
        actualizado: fs.serverTimestamp()
      },
      { merge: true }
    );
    setEstadoNube('ok', 'En vivo');
  } catch {
    setEstadoNube(typeof navigator !== 'undefined' && !navigator.onLine ? 'off' : 'local');
  }
  return { liked: !ya, count: next };
}
