// src/servicios/db.js
// Capa Read-Smart sobre Cloud Firestore:
// - Stale-While-Revalidate usando savels/getls (@widev/storage.js) -> 0ms al abrir
// - CERO sessionStorage (funciona limpio en incógnito)
// - Caché RAM por ruta/mes + debounce en escrituras + estado de nube centralizado

import { getls, savels } from '@widev/storage.js';
import { wiCodigo } from '@widev/datauid.js';
import { wiSmart } from '@widev/wismart.js';
import { COL_FIRESTORE, DOC_AJUSTES, STORAGE_KEYS, HORAS_PERSIST } from '@semillas';
import { getFirestoreKit } from './firebase.js';

const _ramCache = new Map();
const _debounceTimers = new Map();
const _pendingWrites = new Map();
const _listenersEstado = new Set();
const _tareasSmart = [];
let _smartRegistrado = false;
let _estadoActual = { modo: 'local', texto: 'Local' };

const marcarPendiente = (key, meta) => {
  const list = getls(STORAGE_KEYS.syncPendientes);
  const map = list && typeof list === 'object' ? { ...list } : {};
  if (meta) map[key] = meta;
  else delete map[key];
  savels(STORAGE_KEYS.syncPendientes, map, HORAS_PERSIST);
};

/** Programa tareas de lectura Firestore vía wiSmart (1er gesto si ya hay caché -> 0 KB en 1er paint). */
export function programarEnSmart(fn, { inmediato = false } = {}) {
  if (typeof window === 'undefined' || typeof fn !== 'function') return;
  if (inmediato) {
    if (typeof window.requestIdleCallback === 'function') window.requestIdleCallback(() => fn(), { timeout: 900 });
    else window.setTimeout(fn, 0);
    return;
  }
  _tareasSmart.push(fn);
  if (!_smartRegistrado) {
    _smartRegistrado = true;
    wiSmart({
      firebase: [async () => {
        const pendientes = _tareasSmart.splice(0, _tareasSmart.length);
        await Promise.allSettled(pendientes.map((t) => t()));
      }]
    });
  } else if (getls('wiSmart')) {
    const t = _tareasSmart.pop();
    t?.();
  }
}

// ── Estado de nube (consumido por Sidebar + Mobile) ──────────────────────────
export function getEstadoNube() {
  return _estadoActual;
}

export function setEstadoNube(modo = 'local', texto = '') {
  const mapTxt = { ok: 'Nube', sync: 'Guardando', off: 'Offline', local: 'Local' };
  _estadoActual = { modo, texto: texto || mapTxt[modo] || 'Local' };
  _listenersEstado.forEach((fn) => fn(_estadoActual));
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('kw:sync', { detail: _estadoActual }));
  }
}

export function onEstadoNube(cb) {
  if (typeof cb !== 'function') return () => {};
  _listenersEstado.add(cb);
  cb(_estadoActual);
  return () => _listenersEstado.delete(cb);
}

// ── Fechas ISO internacionales (YYYY-MM-DD / YYYY-MM) + tiempo relativo ES ───
export function fechaIsoHoy(d = new Date()) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export const mesClaveDe = (y, mZero) => `${y}-${String(mZero + 1).padStart(2, '0')}`;

export function rangoMesIso(y, mZero) {
  const ultimo = new Date(y, mZero + 1, 0).getDate();
  const mk = mesClaveDe(y, mZero);
  return {
    mesClave: mk,
    anio: y,
    mes: mZero + 1,
    fechaInicio: `${mk}-01`,
    fechaFin: `${mk}-${String(ultimo).padStart(2, '0')}`
  };
}

export const tsAMs = (ts) => {
  if (!ts) return 0;
  if (typeof ts === 'number') return ts;
  if (typeof ts?.toMillis === 'function') return ts.toMillis();
  if (typeof ts?.seconds === 'number') return ts.seconds * 1000;
  const parsed = Date.parse(String(ts));
  return Number.isNaN(parsed) ? 0 : parsed;
};

export function tiempoRelativo(ts) {
  const ms = tsAMs(ts);
  if (!ms) return 'Reciente';
  const diff = Math.max(0, Date.now() - ms);
  const seg = Math.floor(diff / 1000);
  if (seg < 60) return 'Justo ahora';
  const min = Math.floor(seg / 60);
  if (min < 60) return `Hace ${min} min`;
  const hrs = Math.floor(min / 60);
  if (hrs < 24) return `Hace ${hrs} h`;
  const dias = Math.floor(hrs / 24);
  if (dias === 1) return 'Ayer';
  if (dias < 7) return `Hace ${dias} días`;
  return new Date(ms).toLocaleDateString('es-PE', { day: '2-digit', month: 'short' });
}

// ── Normalización segura para savels (Firestore Timestamp -> ms) ─────────────
function serializarDoc(data) {
  if (!data || typeof data !== 'object') return data;
  if (typeof data.toMillis === 'function') return data.toMillis();
  if (Array.isArray(data)) return data.map((x) => serializarDoc(x));
  const out = {};
  for (const [k, v] of Object.entries(data)) {
    if (v && typeof v === 'object' && typeof v.toMillis === 'function') out[k] = v.toMillis();
    else if (Array.isArray(v)) out[k] = v.map((x) => serializarDoc(x));
    else if (v && typeof v === 'object' && !(v instanceof Date)) out[k] = serializarDoc(v);
    else out[k] = v;
  }
  return out;
}

const firmaDoc = (d) => `${tsAMs(d?.actualizado)}:${d?.fecha || ''}`;

export const leerCacheLocal = (cacheKey, fallback = null) => {
  if (_ramCache.has(cacheKey)) return _ramCache.get(cacheKey);
  const ls = getls(cacheKey);
  if (ls !== null && ls !== undefined) {
    _ramCache.set(cacheKey, ls);
    return ls;
  }
  return fallback;
};

export const guardarCacheLocal = (cacheKey, valor) => {
  const clean = serializarDoc(valor);
  _ramCache.set(cacheKey, clean);
  savels(cacheKey, clean, HORAS_PERSIST);
  return clean;
};

// ── Lectura 1 doc: local 0ms + revalidación wiSmart (inmediata si no hay caché) ─
export function leerDocSmart({ col, docId, cacheKey, fallback = null, onUpdate, soloSiFalta = false, onDone }) {
  const local = leerCacheLocal(cacheKey, fallback);
  const tieneLocal = local !== null && local !== undefined;
  const yaEnRam = _ramCache.has(`__sync:${cacheKey}`);

  if (soloSiFalta && yaEnRam && tieneLocal) {
    onDone?.(local);
    return local;
  }

  programarEnSmart(async () => {
    try {
      const { db, fs } = await getFirestoreKit();
      const snap = await fs.getDoc(fs.doc(db, col, docId));
      _ramCache.set(`__sync:${cacheKey}`, true);
      if (!snap.exists()) {
        setEstadoNube('ok', 'Nube');
        onDone?.(null);
        return;
      }
      const remoto = serializarDoc({ id: snap.id, ...snap.data() });
      const cambio = !local || firmaDoc(remoto) !== firmaDoc(local);
      guardarCacheLocal(cacheKey, remoto);
      setEstadoNube('ok', 'Nube');
      if (cambio) onUpdate?.(remoto);
      onDone?.(remoto);
    } catch {
      setEstadoNube(typeof navigator !== 'undefined' && !navigator.onLine ? 'off' : 'local');
      onDone?.(local);
    }
  }, { inmediato: !tieneLocal });

  return local;
}

// ── Escritura directa con merge + timestamp servidor ─────────────────────────
export async function guardarDoc({ col, docId, data, cacheKey }) {
  const ahoraMs = Date.now();
  const payloadLocal = { ...data, actualizado: ahoraMs };
  if (cacheKey) guardarCacheLocal(cacheKey, payloadLocal);
  setEstadoNube('sync', 'Guardando');
  try {
    const { db, fs } = await getFirestoreKit();
    const { id: _ignore, creado: _cr, actualizado: _act, ...limpio } = data || {};
    await fs.setDoc(
      fs.doc(db, col, docId),
      { ...limpio, actualizado: fs.serverTimestamp() },
      { merge: true }
    );
    marcarPendiente(`${col}:${docId}`, null);
    setEstadoNube('ok', 'Guardado');
    return { ok: true };
  } catch (err) {
    if (cacheKey) marcarPendiente(`${col}:${docId}`, { col, docId, cacheKey });
    setEstadoNube(typeof navigator !== 'undefined' && !navigator.onLine ? 'off' : 'local');
    return { ok: false, error: err };
  }
}

// ── Escritura granular por campo/celda (evita sobrescribir otras celdas/días) ─
export async function guardarCampoDoc({ col, docId, fieldPath, value, baseDoc, cacheKey, pendKey }) {
  setEstadoNube('sync', 'Guardando');
  const pk = pendKey || `${col}:${docId}:${fieldPath}`;
  try {
    const { db, fs } = await getFirestoreKit();
    const ref = fs.doc(db, col, docId);
    try {
      await fs.updateDoc(ref, {
        [fieldPath]: value,
        actualizado: fs.serverTimestamp()
      });
    } catch (err) {
      // Si el documento mensual aún no existe en Firestore, lo crea completo una sola vez
      if (err?.code === 'not-found' && baseDoc) {
        const { id: _ignore, creado: _cr, actualizado: _act, ...limpio } = baseDoc;
        await fs.setDoc(ref, { ...limpio, actualizado: fs.serverTimestamp() }, { merge: true });
      } else {
        throw err;
      }
    }
    marcarPendiente(pk, null);
    setEstadoNube('ok', 'Guardado');
    return { ok: true };
  } catch (err) {
    marcarPendiente(pk, { tipo: 'campo', col, docId, fieldPath, value, cacheKey });
    setEstadoNube(typeof navigator !== 'undefined' && !navigator.onLine ? 'off' : 'local');
    return { ok: false, error: err };
  }
}

// ── Escritura con debounce (celda granular, sin perder cambios offline) ──────
export function guardarCampoDebounced({ key, col, docId, fieldPath, value, baseDoc, cacheKey, delayMs = 700, onSaved }) {
  const localSnap = { ...(baseDoc || {}), actualizado: Date.now() };
  if (cacheKey) guardarCacheLocal(cacheKey, localSnap);
  setEstadoNube('sync', 'Guardando');

  const prev = _debounceTimers.get(key);
  if (prev) clearTimeout(prev);

  _pendingWrites.set(key, { tipo: 'campo', col, docId, fieldPath, value, baseDoc, cacheKey, pendKey: key, onSaved });
  const timer = window.setTimeout(async () => {
    _debounceTimers.delete(key);
    _pendingWrites.delete(key);
    const res = await guardarCampoDoc({ col, docId, fieldPath, value, baseDoc, cacheKey, pendKey: key });
    onSaved?.(res);
  }, delayMs);
  _debounceTimers.set(key, timer);
}

export function cancelarDebounced(key) {
  const prev = _debounceTimers.get(key);
  if (prev) { clearTimeout(prev); _debounceTimers.delete(key); }
  _pendingWrites.delete(key);
}

// ── Historial inmutable por subcolección (horarios/{mesId}/historial) ────────
export async function registrarHistorial({ col, docId, entry, cacheKey }) {
  const ahora = Date.now();
  const revId = `${ahora}-${wiCodigo(4).toLowerCase()}`;
  const localItem = { id: revId, ...entry, creado: ahora };
  if (cacheKey) {
    const prev = leerCacheLocal(cacheKey, []);
    const next = [localItem, ...(Array.isArray(prev) ? prev : [])].slice(0, 25);
    guardarCacheLocal(cacheKey, next);
  }
  try {
    const { db, fs } = await getFirestoreKit();
    await fs.setDoc(fs.doc(db, col, docId, 'historial', revId), {
      diaIso: String(entry.diaIso || ''),
      servicioId: String(entry.servicioId || '').slice(0, 16),
      servicioNombre: String(entry.servicioNombre || '').slice(0, 40),
      antes: String(entry.antes ?? '').slice(0, 600),
      despues: String(entry.despues ?? '').slice(0, 600),
      autor: String(entry.autor || 'Equipo Kids').slice(0, 40),
      tipo: ['editar', 'quitar', 'restaurar', 'clonar'].includes(entry.tipo) ? entry.tipo : 'editar',
      creado: fs.serverTimestamp()
    });
    return { ok: true, item: localItem };
  } catch {
    return { ok: false, item: localItem };
  }
}

export async function listarHistorial({ col, docId, cacheKey, limite = 25 }) {
  const local = cacheKey ? leerCacheLocal(cacheKey, []) : [];
  try {
    const { db, fs } = await getFirestoreKit();
    const q = fs.query(
      fs.collection(db, col, docId, 'historial'),
      fs.orderBy('creado', 'desc'),
      fs.limit(limite)
    );
    const snap = await fs.getDocs(q);
    const list = snap.docs.map((d) => serializarDoc({ id: d.id, ...d.data() }));
    if (cacheKey) guardarCacheLocal(cacheKey, list);
    return { ok: true, list };
  } catch {
    return { ok: false, list: Array.isArray(local) ? local : [] };
  }
}

// ── Escritura con debounce (700 ms) + flush automático al bloquear / online ──
export function guardarDocDebounced({ key, col, docId, data, cacheKey, delayMs = 700 }) {
  const localSnap = { ...data, actualizado: Date.now() };
  if (cacheKey) guardarCacheLocal(cacheKey, localSnap);
  setEstadoNube('sync', 'Guardando');

  const prev = _debounceTimers.get(key);
  if (prev) clearTimeout(prev);

  _pendingWrites.set(key, { col, docId, data, cacheKey });
  const timer = window.setTimeout(async () => {
    _debounceTimers.delete(key);
    _pendingWrites.delete(key);
    await guardarDoc({ col, docId, data, cacheKey });
  }, delayMs);
  _debounceTimers.set(key, timer);
}

/** Sube al instante cambios pendientes (debounce en memoria o cola offline en localStorage). */
export async function flushPendientes() {
  const tasks = [];
  const flushedKeys = new Set();
  for (const [key, timer] of _debounceTimers.entries()) {
    clearTimeout(timer);
    _debounceTimers.delete(key);
    const item = _pendingWrites.get(key);
    _pendingWrites.delete(key);
    if (item) {
      if (item.tipo === 'campo') {
        flushedKeys.add(item.pendKey || key);
        tasks.push(guardarCampoDoc(item));
      } else {
        flushedKeys.add(`${item.col}:${item.docId}`);
        tasks.push(guardarDoc(item));
      }
    }
  }
  const cola = getls(STORAGE_KEYS.syncPendientes);
  if (cola && typeof cola === 'object' && navigator.onLine !== false) {
    for (const [pKey, meta] of Object.entries(cola)) {
      if (!meta?.col || !meta?.docId || flushedKeys.has(pKey)) continue;
      if (meta.tipo === 'campo' && meta.fieldPath) {
        const baseDoc = meta.cacheKey ? leerCacheLocal(meta.cacheKey, null) : undefined;
        tasks.push(guardarCampoDoc({ col: meta.col, docId: meta.docId, fieldPath: meta.fieldPath, value: meta.value, baseDoc, cacheKey: meta.cacheKey, pendKey: pKey }));
      } else if (meta.cacheKey) {
        const latest = leerCacheLocal(meta.cacheKey, null);
        if (latest) tasks.push(guardarDoc({ col: meta.col, docId: meta.docId, data: latest, cacheKey: meta.cacheKey }));
        else marcarPendiente(pKey, null);
      }
    }
  }
  if (tasks.length) await Promise.allSettled(tasks);
}

if (typeof window !== 'undefined' && !window.__kwSyncBound) {
  window.__kwSyncBound = true;
  window.addEventListener('online', () => { flushPendientes(); });
  window.addEventListener('pagehide', () => { flushPendientes(); });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') flushPendientes();
  });
}

// ── Lectura forzada desde servidor (para botón Actualizar si falla tiempo real) ─
export async function refrescarDoc({ col, docId, cacheKey }) {
  try {
    const { db, fs } = await getFirestoreKit();
    const ref = fs.doc(db, col, docId);
    const snap = typeof fs.getDocFromServer === 'function'
      ? await fs.getDocFromServer(ref)
      : await fs.getDoc(ref);
    if (!snap.exists()) {
      setEstadoNube('ok', 'Nube');
      return { ok: true, data: null };
    }
    const remoto = serializarDoc({ id: snap.id, ...snap.data() });
    if (cacheKey) guardarCacheLocal(cacheKey, remoto);
    setEstadoNube('ok', 'En vivo');
    return { ok: true, data: remoto };
  } catch (err) {
    setEstadoNube(typeof navigator !== 'undefined' && !navigator.onLine ? 'off' : 'local');
    return { ok: false, data: null, error: err };
  }
}

// ── Suscripción 1 doc (retorna unsubscribe para astro:before-swap) ───────────
export async function suscribirDoc({ col, docId, cacheKey, onData }) {
  const local = leerCacheLocal(cacheKey, null);
  if (local) onData?.(local, 'local');
  let unsub = () => {};
  try {
    const { db, fs } = await getFirestoreKit();
    unsub = fs.onSnapshot(
      fs.doc(db, col, docId),
      (snap) => {
        if (!snap.exists()) {
          setEstadoNube('ok', 'Nube');
          return;
        }
        const remoto = serializarDoc({ id: snap.id, ...snap.data() });
        guardarCacheLocal(cacheKey, remoto);
        setEstadoNube('ok', 'En vivo');
        onData?.(remoto, 'nube');
      },
      () => setEstadoNube('off', 'Offline')
    );
  } catch {
    setEstadoNube('local', 'Local');
  }
  return () => { try { unsub(); } catch {} };
}

// ── Colección: 1 lectura con caché o suscripción acotada con limit() ─────────
export function listarColeccionSmart({ col, cacheKey, limite = 50, ordenarPor = 'creado', dir = 'desc', onData, onDone }) {
  const local = leerCacheLocal(cacheKey, null);
  const tieneLocal = Array.isArray(local);
  if (tieneLocal) onData?.(local, 'local');

  programarEnSmart(async () => {
    try {
      const { db, fs } = await getFirestoreKit();
      const q = fs.query(
        fs.collection(db, col),
        fs.where('activo', '==', true),
        fs.orderBy(ordenarPor, dir),
        fs.limit(limite)
      );
      const snap = await fs.getDocs(q);
      const list = snap.docs.map((d) => serializarDoc({ id: d.id, ...d.data() }));
      guardarCacheLocal(cacheKey, list);
      setEstadoNube('ok', 'Nube');
      onData?.(list, 'nube');
      onDone?.(list);
    } catch {
      setEstadoNube(typeof navigator !== 'undefined' && !navigator.onLine ? 'off' : 'local');
      onDone?.(local);
    }
  }, { inmediato: !tieneLocal });
}

export async function suscribirColeccion({ col, cacheKey, limite = 30, ordenarPor = 'creado', dir = 'desc', onData }) {
  const local = leerCacheLocal(cacheKey, null);
  if (Array.isArray(local)) onData?.(local, 'local');
  let unsub = () => {};
  try {
    const { db, fs } = await getFirestoreKit();
    const q = fs.query(
      fs.collection(db, col),
      fs.where('activo', '==', true),
      fs.orderBy(ordenarPor, dir),
      fs.limit(limite)
    );
    unsub = fs.onSnapshot(
      q,
      (snap) => {
        const list = snap.docs.map((d) => serializarDoc({ id: d.id, ...d.data() }));
        guardarCacheLocal(cacheKey, list);
        setEstadoNube('ok', 'En vivo');
        onData?.(list, 'nube');
      },
      () => setEstadoNube('off', 'Offline')
    );
  } catch {
    setEstadoNube('local', 'Local');
  }
  return () => { try { unsub(); } catch {} };
}

export async function crearDocCodigo({ col, data, codigo = '' }) {
  const id = codigo || wiCodigo(7);
  const { db, fs } = await getFirestoreKit();
  setEstadoNube('sync', 'Guardando');
  const payload = {
    ...data,
    codigo: id,
    fecha: data.fecha || fechaIsoHoy(),
    activo: true,
    creado: fs.serverTimestamp(),
    actualizado: fs.serverTimestamp()
  };
  try {
    await fs.setDoc(fs.doc(db, col, id), payload);
    setEstadoNube('ok', 'Guardado');
    return { ok: true, id, data: { ...data, codigo: id, fecha: payload.fecha, activo: true, creado: Date.now(), actualizado: Date.now() } };
  } catch (err) {
    setEstadoNube('off', 'Offline');
    return { ok: false, id, error: err };
  }
}

export async function actualizarCampo({ col, docId, fields }) {
  setEstadoNube('sync', 'Guardando');
  try {
    const { db, fs } = await getFirestoreKit();
    await fs.updateDoc(fs.doc(db, col, docId), { ...fields, actualizado: fs.serverTimestamp() });
    setEstadoNube('ok', 'Guardado');
    return { ok: true };
  } catch (err) {
    setEstadoNube('off', 'Offline');
    return { ok: false, error: err };
  }
}

export async function incrementarCampo({ col, docId, campo, delta = 1 }) {
  try {
    const { db, fs } = await getFirestoreKit();
    await fs.updateDoc(fs.doc(db, col, docId), {
      [campo]: fs.increment(delta),
      actualizado: fs.serverTimestamp()
    });
    return { ok: true };
  } catch {
    return { ok: false };
  }
}

export async function eliminarDoc({ col, docId }) {
  setEstadoNube('sync', 'Eliminando');
  try {
    const { db, fs } = await getFirestoreKit();
    await fs.deleteDoc(fs.doc(db, col, docId));
    setEstadoNube('ok', 'Actualizado');
    return { ok: true };
  } catch (err) {
    setEstadoNube('off', 'Offline');
    return { ok: false, error: err };
  }
}

// ── Accesos directos para kidswii/ajustes ────────────────────────────────────
export const leerAjustes = (onUpdate, fallback = null) =>
  leerDocSmart({
    col: COL_FIRESTORE.kidswii,
    docId: DOC_AJUSTES,
    cacheKey: STORAGE_KEYS.ajustes,
    fallback,
    onUpdate
  });

export const guardarAjustes = (data) =>
  guardarDoc({
    col: COL_FIRESTORE.kidswii,
    docId: DOC_AJUSTES,
    data: { ...data, fecha: data.fecha || fechaIsoHoy() },
    cacheKey: STORAGE_KEYS.ajustes
  });
