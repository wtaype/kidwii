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
let _sanitizedOnce = false;

export const normalizarLikeKey = (raw) =>
  String(raw ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 80);

function ensureMios() {
  if (_mios) return _mios;
  // Migración limpia única de likes locales previos (Música, Recursos, Citas)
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
  const val = Number(_conteos[k]) || 0;
  // Si el usuario tiene marcado el corazón pero Firestore aún no reflejó >=1 (ej. migrado), no mostrar 0 engañoso
  if (val <= 0 && ensureMios().includes(k)) return 1;
  return Math.max(0, val);
};

export const hasLiked = (rawKey) => {
  const k = normalizarLikeKey(rawKey);
  return ensureMios().includes(k);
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

// Reconcilia 1 sola vez likes migrados locales o conteos negativos en Firestore
async function reconciliarConteos(db, fs, ref) {
  if (_sanitizedOnce) return;
  _sanitizedOnce = true;
  const mios = ensureMios();
  const parche = {};
  let hay = false;
  mios.forEach((k) => {
    if ((Number(_conteos[k]) || 0) <= 0) {
      parche[k] = 1;
      _conteos[k] = 1;
      hay = true;
    }
  });
  Object.entries(_conteos).forEach(([k, v]) => {
    if ((Number(v) || 0) < 0) {
      parche[k] = 0;
      _conteos[k] = 0;
      hay = true;
    }
  });
  if (!hay) return;
  guardarCacheLocal(STORAGE_KEYS.likesCache, { conteos: _conteos, actualizado: Date.now() });
  notify();
  try {
    await fs.setDoc(ref, { conteos: parche, actualizado: fs.serverTimestamp() }, { merge: true });
  } catch (err) {
    console.warn('[likes] Reconciliación pendiente (revisa firestore.rules):', err?.code || err);
  }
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
          reconciliarConteos(db, fs, ref);
        },
        (err) => {
          console.warn('[likes] Error onSnapshot:', err?.code || err);
          setEstadoNube('off', 'Offline');
        }
      );
      if (_listeners.size) _unsub = off;
      else { try { off(); } catch {} }
    } catch (err) {
      console.warn('[likes] No se pudo conectar Firestore:', err?.code || err);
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

/** Toggle atómico (+1 / -1) optimista, auto-sanando negativos y nunca bajando de 0. */
export async function toggleLikeGlobal(rawKey) {
  const k = normalizarLikeKey(rawKey);
  if (!k) return { liked: false, count: 0 };
  const mios = ensureMios();
  const ya = mios.includes(k);
  const actual = Number(_conteos[k]) || 0;

  if (ya) _mios = mios.filter((x) => x !== k);
  else _mios = [...mios, k];
  savels(STORAGE_KEYS.likesMios, _mios, HORAS_PERSIST);

  // Calcula valor local exacto y operación Firestore segura (nunca guarda -1)
  let nextLocal;
  let opValor;
  if (ya) {
    nextLocal = Math.max(0, actual - 1);
    opValor = actual <= 0 ? 0 : 'dec';
  } else {
    nextLocal = actual < 0 ? 1 : actual + 1;
    opValor = actual < 0 ? 1 : 'inc';
  }

  _conteos = { ..._conteos, [k]: nextLocal };
  guardarCacheLocal(STORAGE_KEYS.likesCache, { conteos: _conteos, actualizado: Date.now() });
  notify();

  try {
    const { db, fs } = await getFirestoreKit();
    const valorFirestore = opValor === 'inc'
      ? fs.increment(1)
      : opValor === 'dec'
        ? fs.increment(-1)
        : opValor;
    await fs.setDoc(
      fs.doc(db, COL_FIRESTORE.kidswii, DOC_LIKES),
      {
        conteos: { [k]: valorFirestore },
        actualizado: fs.serverTimestamp()
      },
      { merge: true }
    );
    setEstadoNube('ok', 'En vivo');
  } catch (err) {
    console.warn('[likes] No se pudo guardar en Firestore (¿subiste firestore.rules?):', err?.code || err);
    setEstadoNube(typeof navigator !== 'undefined' && !navigator.onLine ? 'off' : 'local');
  }
  return { liked: !ya, count: nextLocal };
}
