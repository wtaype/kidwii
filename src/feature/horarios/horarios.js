// src/feature/horarios/horarios.js
// Feature Horarios (ISO YYYY-MM-DD + camelCase Firestore Read-Smart + ovejas lazy al clic)
import { Mensaje } from '@widev/mensajes.js';
import { getls, savels } from '@widev/storage.js';
import { Saludar } from '@widev/saludo.js';
import { abrirGaleria } from '@widev/galeria.js';
import { abrirModal, cerrarTodos } from '@widev/modales.js';
import { wiConfirmar } from '@widev/confirmar.js';
import { COL_FIRESTORE, MESES_ES, STORAGE_KEYS, HORAS_PERSIST } from '@semillas';
import { SERVICIOS_BASE, AJUSTES_BASE, SEED_DEC_2026, KEEPER_QUOTES } from '@semillas/horarios.js';
import {
  fechaIsoHoy,
  mesClaveDe,
  rangoMesIso,
  tiempoRelativo,
  leerCacheLocal,
  leerDocSmart,
  refrescarDoc,
  guardarDocDebounced,
  guardarCampoDoc,
  guardarCampoDebounced,
  cancelarDebounced,
  registrarHistorial,
  listarHistorial,
  suscribirDoc,
  leerAjustes,
  onEstadoNube,
  programarEnSmart
} from '@servicios/db.js';
import {
  initPosterLogo,
  initPosterQr,
  renderPosterCanvas,
  renderAttendanceCanvas,
  copyCanvasPng,
  downloadCanvasPng,
  shareCanvasPng
} from './lib/posters.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m] || m));
const norm = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
const isoDe = (y, m, d) => `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
const diaDeIso = (iso) => Number(String(iso).slice(8, 10)) || 1;
const horCacheKey = (mk) => `${STORAGE_KEYS.horarioPrefijo}${mk}`;
const histCacheKey = (mk) => `${STORAGE_KEYS.horarioPrefijo}hist_${mk}`;
const AUTOR_KEY = 'kw_hor_autor_v1';

const getDaysOfWeek = (y, m, dow) => {
  const res = [];
  const d = new Date(y, m, 1);
  while (d.getMonth() === m) {
    if (d.getDay() === dow) res.push({ day: d.getDate(), iso: isoDe(y, m, d.getDate()) });
    d.setDate(d.getDate() + 1);
  }
  return res;
};

const parsePeople = (text) => {
  if (!text) return [];
  return String(text)
    .split(/[\n,;]+/)
    .map((t) => t.trim())
    .filter(Boolean)
    .map((raw) => {
      let clean = raw.replace(/^[\s•·\-–—▪▸►]+/, '').trim();
      let isLeader = false;
      let role = '';
      if (/^\*/.test(clean) || /\*$/.test(clean)) {
        isLeader = true;
        clean = clean.replace(/^\*+|\*+$/g, '').trim();
      }
      const match = clean.match(/^(.+?)\s*\(([^)]+)\)\s*$/);
      let name = clean;
      if (match) {
        name = match[1].trim();
        role = match[2].trim();
        if (/maestr|lider|líder|coord/i.test(role)) isLeader = true;
      }
      return { raw: clean, name, role, isLeader, key: norm(name) };
    });
};

const crearMesVacio = (y, m) => ({
  ...rangoMesIso(y, m),
  sabadosExtra: [],
  celdas: {},
  asistenciaDia: {},
  activo: true
});

const pickInitialMonth = (d = new Date()) => {
  const y = d.getFullYear();
  const m = d.getMonth();
  const hoyIso = fechaIsoHoy(d);
  if (getDaysOfWeek(y, m, 0).some((s) => s.iso >= hoyIso)) return { y, m };
  const cached = leerCacheLocal(horCacheKey(mesClaveDe(y, m)), null);
  if ((cached?.sabadosExtra || []).some((iso) => iso >= hoyIso)) return { y, m };
  return m === 11 ? { y: y + 1, m: 0 } : { y, m: m + 1 };
};

export function init() {
  const today = new Date();
  const todayIso = fechaIsoHoy(today);
  const currentMonthKey = mesClaveDe(today.getFullYear(), today.getMonth());

  // ── Ajustes (servicios, equipo, defaults poster) desde caché 0ms + nube ───
  const ajLocal = leerCacheLocal(STORAGE_KEYS.ajustes, null) || structuredClone(AJUSTES_BASE);
  let servicios = SERVICIOS_BASE.map((d, i) => ({ ...d, nombre: ajLocal.servicios?.[i]?.trim() || d.nombre }));
  let equipoBase = Array.isArray(ajLocal.equipo) && ajLocal.equipo.length ? ajLocal.equipo : [...AJUSTES_BASE.equipo];
  let showKeeper = ajLocal.mostrarKeeper !== false;

  const savedPrefs = getls(STORAGE_KEYS.posterPrefs) || {};
  let posterTheme = ['turnos', 'img1', 'pastel'].includes(savedPrefs.theme)
    ? savedPrefs.theme
    : (['turnos', 'img1', 'pastel'].includes(ajLocal.posterTema) ? ajLocal.posterTema : 'turnos');
  const isMovil = window.matchMedia?.('(max-width: 768px)')?.matches;
  let ratioManual = Boolean(savedPrefs.ratioManual);
  let posterRatio = ratioManual && ['wide', 'tall'].includes(savedPrefs.ratio)
    ? savedPrefs.ratio
    : (isMovil ? 'tall' : (ajLocal.posterRatio === 'tall' ? 'tall' : 'wide'));

  const inpPosterTitle = $('inpPosterTitle');
  const inpAttTitle = $('inpAttTitle');
  if (inpPosterTitle) inpPosterTitle.value = savedPrefs.title || ajLocal.posterTitulo || 'SERVICIO KIDS';
  if (inpAttTitle) inpAttTitle.value = savedPrefs.attTitle || ajLocal.asisTitulo || 'ASISTENCIA 3 - 5 AÑOS';

  // ── Estado del mes visible (auto-avanza al mes siguiente tras el último domingo) ─
  const initM = pickInitialMonth(today);
  let curYear = initM.y;
  let curMonth = initM.m;
  let curSundays = getDaysOfWeek(curYear, curMonth, 0);
  let curSaturdays = getDaysOfWeek(curYear, curMonth, 6);
  let mesData = null;
  let rolMode = 'day';
  let statsScope = '';
  let statsManualAll = false;
  let activeTextarea = null;
  let posterRaf = 0;
  let attRaf = 0;
  let unsubMes = null;
  let keeperTimer = null;
  let activeCellKey = '';
  let confirmingRemoval = false;
  let confirmingCellKey = '';
  let undoState = null;
  let undoTimer = null;
  const savedCellMap = new Map();
  const guardTimers = new Map();
  const cellKeyOf = (d, s) => `${d}:${s}`;
  const getHistAutor = () => String(getls(AUTOR_KEY) || '').trim() || 'Equipo Kids';
  const srvNombre = (sId) => (servicios.find((x) => x.id === sId)?.nombre || sId).replace(/\s*\(noche\)/i, '');
  const dayLabelOf = (iso) => {
    const col = getActiveCols().find((c) => c.iso === iso);
    if (col) return `${col.label} ${MESES_ES[curMonth].slice(0, 3)}`;
    return iso;
  };
  const syncSavedMap = (data, preserveKey = '') => {
    const prevKeep = preserveKey ? savedCellMap.get(preserveKey) : null;
    savedCellMap.clear();
    const celdas = data?.celdas || {};
    Object.entries(celdas).forEach(([dIso, srvObj]) => {
      Object.entries(srvObj || {}).forEach(([sId, cVal]) => {
        savedCellMap.set(cellKeyOf(dIso, sId), {
          texto: String(cVal?.texto || ''),
          especial: Boolean(cVal?.especial)
        });
      });
    });
    if (preserveKey && prevKeep) savedCellMap.set(preserveKey, prevKeep);
  };
  const clearGuardTimer = (ck) => {
    const t = guardTimers.get(ck);
    if (t) { clearTimeout(t); guardTimers.delete(ck); }
  };
  const hideUndoBar = () => {
    if (undoTimer) { clearTimeout(undoTimer); undoTimer = null; }
    undoState = null;
    $('kwUndoBar')?.classList.add('is-hidden');
  };
  const showUndoBar = (state, msg) => {
    if (undoTimer) clearTimeout(undoTimer);
    undoState = state;
    const txt = $('kwUndoTxt');
    if (txt) txt.textContent = msg;
    $('kwUndoBar')?.classList.remove('is-hidden');
    undoTimer = window.setTimeout(hideUndoBar, 12000);
  };
  const detectRemovedPeople = (prevText, nextText) => {
    const prev = parsePeople(prevText);
    if (!prev.length) return [];
    const next = parsePeople(nextText);
    const nextKeys = new Set(next.map((p) => p.key));
    const missing = prev.filter((p) => p.name.length >= 3 && !nextKeys.has(p.key));
    if (!missing.length) return [];
    if (next.length >= prev.length) {
      const onlyTypoFix = missing.every((m) => next.some((n) => {
        const a = m.key, b = n.key;
        const pfx = Math.min(3, a.length, b.length);
        return Math.abs(a.length - b.length) <= 2 && pfx >= 2 && a.slice(0, pfx) === b.slice(0, pfx);
      }));
      if (onlyTypoFix) return [];
    }
    return missing;
  };

  const savePrefs = () => {
    savels(STORAGE_KEYS.posterPrefs, {
      theme: posterTheme,
      ratio: posterRatio,
      ratioManual,
      title: inpPosterTitle?.value ?? 'SERVICIO KIDS',
      attTitle: inpAttTitle?.value ?? 'ASISTENCIA 3 - 5 AÑOS'
    }, HORAS_PERSIST);
  };

  const getActiveCols = () => {
    const extraSet = new Set(mesData?.sabadosExtra || []);
    return [
      ...curSundays.map((d) => ({ ...d, isSat: false, label: `Dom ${d.day}` })),
      ...curSaturdays.filter((d) => extraSet.has(d.iso)).map((d) => ({ ...d, isSat: true, label: `Sáb ${d.day}` }))
    ].sort((a, b) => a.day - b.day);
  };

  const getRelativeTag = (iso) => {
    const now = new Date();
    const [y, m, d] = iso.split('-').map(Number);
    const t0 = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const t1 = new Date(y, m - 1, d).getTime();
    const diff = Math.round((t1 - t0) / 86400000);
    if (diff === 0) return { prefix: 'Hoy · ', badge: 'Hoy', isNext: true };
    if (diff === 1) return { prefix: 'Mañana · ', badge: 'Mañana', isNext: true };
    if (diff > 1 && diff <= 7) return { prefix: 'Próximo · ', badge: `En ${diff}d`, isNext: true };
    if (diff < 0) return { prefix: '', badge: 'Pasado', isNext: false };
    return { prefix: '', badge: MESES_ES[m - 1].slice(0, 3), isNext: false };
  };

  const pickSmartIso = (cols) => {
    if (!cols.length) return isoDe(curYear, curMonth, 1);
    const now = new Date();
    if (mesClaveDe(curYear, curMonth) === mesClaveDe(now.getFullYear(), now.getMonth())) {
      const hoyIso = fechaIsoHoy(now);
      const next = cols.find((c) => c.iso >= hoyIso);
      if (next) return next.iso;
    }
    return cols[0].iso;
  };

  const getAgeLabel = () => {
    const m = String(inpAttTitle?.value || '').match(/(\d+)\s*[-–a]\s*(\d+)\s*a[ñn]os/i);
    return m ? `${m[1]}–${m[2]} años` : '3–5 años';
  };

  const getCell = (dayIso, srvId) => {
    if (!mesData.celdas) mesData.celdas = {};
    if (!mesData.celdas[dayIso]) mesData.celdas[dayIso] = {};
    if (!mesData.celdas[dayIso][srvId]) mesData.celdas[dayIso][srvId] = { texto: '', especial: false };
    return mesData.celdas[dayIso][srvId];
  };

  const getDayScheduledNames = (dayIso) => {
    const seen = new Map();
    servicios.forEach((s) => {
      parsePeople(getCell(dayIso, s.id).texto).forEach((p) => {
        if (p.name && !seen.has(p.key)) seen.set(p.key, p.name);
      });
    });
    return [...seen.values()];
  };

  const getDayAttRecord = (dayIso) => {
    if (!mesData.asistenciaDia) mesData.asistenciaDia = {};
    const rec = mesData.asistenciaDia[dayIso];
    if (!rec || rec.presentesManual === false) {
      return {
        presentesTexto: getDayScheduledNames(dayIso).join('\n'),
        ausentesTexto: rec?.ausentesTexto || '',
        presentesManual: false
      };
    }
    return rec;
  };

  const mesEstaVacio = () => {
    const celdas = mesData?.celdas || {};
    return !Object.values(celdas).some((dayObj) =>
      Object.values(dayObj || {}).some((c) => String(c?.texto || '').trim().length > 0)
    );
  };

  const getDayAttSets = (dayIso) => {
    const rec = getDayAttRecord(dayIso);
    const aList = parsePeople(rec.ausentesTexto).map((p) => p.name);
    const aSet = new Set(aList.map((n) => norm(n)));
    const pSet = new Set();
    const pList = [];
    parsePeople(rec.presentesTexto).map((p) => p.name).forEach((n) => {
      const k = norm(n);
      if (!aSet.has(k) && !pSet.has(k)) {
        pSet.add(k);
        pList.push(n);
      }
    });
    return { pList, aList, pSet, aSet };
  };

  const getMasterRoster = () => {
    const map = new Map();
    equipoBase.forEach((n) => {
      const clean = String(n || '').trim();
      if (clean && !map.has(norm(clean))) map.set(norm(clean), clean);
    });
    Object.values(mesData?.celdas || {}).forEach((dayObj) => {
      Object.values(dayObj || {}).forEach((c) => {
        parsePeople(c?.texto).forEach((p) => {
          if (p.name && !map.has(p.key)) map.set(p.key, p.name);
        });
      });
    });
    return [...map.values()].sort((a, b) => a.localeCompare(b, 'es'));
  };

  // ── Canvas separados (no redibujar ambos si solo cambió uno) ──────────────
  const schedulePosterDraw = () => {
    if (posterRaf) cancelAnimationFrame(posterRaf);
    posterRaf = requestAnimationFrame(() => {
      renderPosterCanvas({
        canvas: $('kwPosterCanvas'),
        year: curYear,
        month: curMonth,
        cols: getActiveCols(),
        services: servicios,
        getCell,
        parsePeople,
        theme: posterTheme,
        ratio: posterRatio,
        title: inpPosterTitle?.value || 'SERVICIO KIDS',
        ageLabel: getAgeLabel()
      });
    });
  };

  const getAttSnap = () => {
    const cols = getActiveCols();
    const isAll = statsScope === 'all';
    const scopeCols = isAll ? cols : cols.filter((c) => c.iso === statsScope);
    let pList = [];
    let aList = [];
    if (isAll) {
      cols.forEach((c) => {
        const s = getDayAttSets(c.iso);
        s.pList.forEach((n) => pList.push(`${n} (${c.label})`));
        s.aList.forEach((n) => aList.push(`${n} (${c.label})`));
      });
    } else {
      const s = getDayAttSets(scopeCols[0]?.iso || selectedIso);
      pList = s.pList;
      aList = s.aList;
    }
    const label = isAll ? `${MESES_ES[curMonth]} ${curYear}` : (scopeCols[0]?.label || selectedIso);
    const slug = isAll
      ? `${MESES_ES[curMonth].toLowerCase()}-${curYear}`
      : `${scopeCols[0]?.iso || selectedIso}`;
    const total = pList.length + aList.length;
    const pct = total ? Math.round((pList.length / total) * 100) : 0;
    return { isAll, label, slug, pList, aList, total, pct };
  };

  const scheduleAttDraw = () => {
    if (attRaf) cancelAnimationFrame(attRaf);
    attRaf = requestAnimationFrame(() => {
      renderAttendanceCanvas({
        canvas: $('kwAttCanvas'),
        snap: getAttSnap(),
        title: inpAttTitle?.value || 'ASISTENCIA 3 - 5 AÑOS',
        year: curYear,
        month: curMonth
      });
    });
  };

  // ── Persistencia granular por celda + historial inmutable ──────────────────
  const baseMesDoc = () => ({ ...mesData, ...rangoMesIso(curYear, curMonth), activo: true });

  const persistMes = () => {
    const mk = mesClaveDe(curYear, curMonth);
    guardarDocDebounced({
      key: `hor:${mk}`,
      col: COL_FIRESTORE.horarios,
      docId: mk,
      data: baseMesDoc(),
      cacheKey: horCacheKey(mk),
      delayMs: 700
    });
  };

  const persistCampoMes = (fieldPath, value, { immediate = false, delayMs = 600 } = {}) => {
    const mk = mesClaveDe(curYear, curMonth);
    const opts = {
      key: `hor:${mk}:${fieldPath}`,
      col: COL_FIRESTORE.horarios,
      docId: mk,
      fieldPath,
      value,
      baseDoc: baseMesDoc(),
      cacheKey: horCacheKey(mk),
      delayMs
    };
    if (immediate) return guardarCampoDoc(opts);
    guardarCampoDebounced(opts);
  };

  const commitCelda = (dayIso, srvId, { immediate = false, tipo = 'editar', prevOverride = null, skipUndo = false } = {}) => {
    const mk = mesClaveDe(curYear, curMonth);
    const k = cellKeyOf(dayIso, srvId);
    const cell = { texto: String(getCell(dayIso, srvId).texto || ''), especial: Boolean(getCell(dayIso, srvId).especial) };
    const prev = prevOverride || savedCellMap.get(k) || { texto: '', especial: false };
    const fieldPath = `celdas.${dayIso}.${srvId}`;
    const label = `${dayLabelOf(dayIso)} · ${srvNombre(srvId)}`;
    const cambioTexto = prev.texto.trim() !== cell.texto.trim();
    const cambioAlgo = prev.texto !== cell.texto || prev.especial !== cell.especial;

    if (!cambioAlgo && !prevOverride) {
      cancelarDebounced(`hor:${mk}:${fieldPath}`);
      return;
    }

    const finalize = () => {
      savedCellMap.set(k, { ...cell });
      if (cambioTexto) {
        if (!skipUndo) {
          const msg = tipo === 'quitar' ? `Quitado en ${label}` : tipo === 'restaurar' ? `Restaurado en ${label}` : `Guardado en ${label}`;
          showUndoBar({ mk, dayIso, srvId, prevCell: { ...prev }, label }, msg);
        }
        registrarHistorial({
          col: COL_FIRESTORE.horarios,
          docId: mk,
          cacheKey: histCacheKey(mk),
          entry: {
            diaIso: dayIso,
            servicioId: srvId,
            servicioNombre: srvNombre(srvId),
            antes: prev.texto,
            despues: cell.texto,
            autor: getHistAutor(),
            tipo
          }
        });
      }
    };

    if (immediate) {
      cancelarDebounced(`hor:${mk}:${fieldPath}`);
      finalize();
      guardarCampoDoc({ col: COL_FIRESTORE.horarios, docId: mk, fieldPath, value: cell, baseDoc: baseMesDoc(), cacheKey: horCacheKey(mk), pendKey: `hor:${mk}:${fieldPath}` });
      return;
    }

    guardarCampoDebounced({
      key: `hor:${mk}:${fieldPath}`,
      col: COL_FIRESTORE.horarios,
      docId: mk,
      fieldPath,
      value: cell,
      baseDoc: baseMesDoc(),
      cacheKey: horCacheKey(mk),
      delayMs: 700,
      onSaved: finalize
    });
  };

  const evaluarYGuardarCelda = async (dayIso, srvId, { onBlur = false } = {}) => {
    const k = cellKeyOf(dayIso, srvId);
    const cellNow = getCell(dayIso, srvId);
    const prev = savedCellMap.get(k) || { texto: '', especial: false };
    const removed = detectRemovedPeople(prev.texto, cellNow.texto);

    if (!removed.length) {
      clearGuardTimer(k);
      commitCelda(dayIso, srvId, { immediate: onBlur, tipo: 'editar' });
      return;
    }

    // Hay 1+ nombres borrados: frenar guardado en la nube y confirmar antes de borrar
    const mk = mesClaveDe(curYear, curMonth);
    cancelarDebounced(`hor:${mk}:celdas.${dayIso}.${srvId}`);
    clearGuardTimer(k);

    const runCheck = async () => {
      if (confirmingRemoval || !alive) return;
      const curNow = getCell(dayIso, srvId).texto;
      const stillRemoved = detectRemovedPeople(prev.texto, curNow);
      if (!stillRemoved.length) {
        commitCelda(dayIso, srvId, { immediate: true, tipo: 'editar' });
        return;
      }
      confirmingRemoval = true;
      confirmingCellKey = k;
      const nombres = stillRemoved.map((p) => esc(p.name)).join(', ');
      const ok = await wiConfirmar(
        `Se quitó a <b>${nombres}</b> de <b>${esc(dayLabelOf(dayIso))} · ${esc(srvNombre(srvId))}</b>.<br>Si fue por error, pulsa <b>Restaurar</b>.`,
        {
          titulo: stillRemoved.length === 1 ? `¿Quitar a ${stillRemoved[0].name}?` : `¿Quitar ${stillRemoved.length} nombres?`,
          tipo: 'warning',
          siTexto: 'Sí, quitar',
          noTexto: 'Restaurar'
        }
      );
      confirmingRemoval = false;
      confirmingCellKey = '';
      if (!alive || mesClaveDe(curYear, curMonth) !== mk) return;
      if (!ok) {
        getCell(dayIso, srvId).texto = prev.texto;
        const ta = $('dayServicesWrap')?.querySelector(`[data-ta="${srvId}"]`);
        if (ta && selectedIso === dayIso) ta.value = prev.texto;
        renderAttendance();
        schedulePosterDraw();
        Mensaje('Nombre restaurado', 'success');
      } else {
        commitCelda(dayIso, srvId, { immediate: true, tipo: 'quitar', prevOverride: prev });
      }
    };

    if (onBlur) runCheck();
    else guardTimers.set(k, window.setTimeout(runCheck, 1100));
  };

  const cargarMes = (y, m) => {
    if (unsubMes) { unsubMes(); unsubMes = null; }
    curYear = y;
    curMonth = m;
    curSundays = getDaysOfWeek(y, m, 0);
    curSaturdays = getDaysOfWeek(y, m, 6);
    const mk = mesClaveDe(y, m);
    const ck = horCacheKey(mk);
    const cached = leerCacheLocal(ck, null);
    const semilla = mk === '2026-12' ? structuredClone(SEED_DEC_2026) : crearMesVacio(y, m);
    mesData = cached || semilla;
    syncSavedMap(mesData);
    activeCellKey = '';
    guardTimers.forEach((t) => clearTimeout(t));
    guardTimers.clear();
    hideUndoBar();
    selectedIso = pickSmartIso(getActiveCols());
    statsManualAll = false;
    statsScope = selectedIso;

    // Si NO hay caché ni semilla (ej. mes nuevo), mostrar skeleton amigable mientras llega Firestore
    const sinCacheReal = !cached && mk !== '2026-12';
    if (sinCacheReal) {
      const wrap = $('dayServicesWrap');
      if (wrap) {
        wrap.innerHTML = `<div class="kw-skel-stack" aria-busy="true" aria-label="Cargando mes">
          <div class="kw-skel kw-skel-card"></div>
          <div class="kw-skel kw-skel-card"></div>
          <div class="kw-skel kw-skel-bar"></div>
          <div class="kw-skel kw-skel-bar is-sm"></div>
        </div>`;
      }
      const lblM = $('lblMonthShort');
      if (lblM) lblM.textContent = `${MESES_ES[curMonth]} ${curYear}`;
      renderSatBar();
      schedulePosterDraw();
      scheduleAttDraw();
    } else {
      renderAll();
    }

    const esMesPasado = mk < currentMonthKey;
    const aplicarRemoto = (remoto) => {
      if (!remoto || mesClaveDe(curYear, curMonth) !== mk) return;
      const protectKey = confirmingCellKey || activeCellKey;
      const editing = confirmingRemoval || document.activeElement?.tagName === 'TEXTAREA';
      const mergedCeldas = structuredClone(remoto.celdas || {});
      if (editing && protectKey) {
        const [aIso, aSrv] = protectKey.split(':');
        const localCell = mesData?.celdas?.[aIso]?.[aSrv];
        if (localCell) {
          if (!mergedCeldas[aIso]) mergedCeldas[aIso] = {};
          mergedCeldas[aIso][aSrv] = structuredClone(localCell);
        }
      }
      mesData = {
        ...crearMesVacio(y, m),
        ...remoto,
        celdas: mergedCeldas,
        asistenciaDia: remoto.asistenciaDia || {},
        sabadosExtra: Array.isArray(remoto.sabadosExtra) ? remoto.sabadosExtra : []
      };
      syncSavedMap(remoto, editing ? protectKey : '');
      if (!editing) renderAll();
      else {
        schedulePosterDraw();
        scheduleAttDraw();
      }
    };

    if (esMesPasado) {
      leerDocSmart({
        col: COL_FIRESTORE.horarios,
        docId: mk,
        cacheKey: ck,
        fallback: mesData,
        onUpdate: aplicarRemoto,
        onDone: () => { if (sinCacheReal && mesClaveDe(curYear, curMonth) === mk) renderAll(); }
      });
    } else {
      // Tiempo real inmediato en segundo plano (sin bloquear 0ms del primer paint ni esperar clic en incógnito)
      programarEnSmart(async () => {
        if (mesClaveDe(curYear, curMonth) !== mk) return;
        const off = await suscribirDoc({
          col: COL_FIRESTORE.horarios,
          docId: mk,
          cacheKey: ck,
          onData: (data, origen) => { if (origen === 'nube') aplicarRemoto(data); }
        });
        if (mesClaveDe(curYear, curMonth) === mk) unsubMes = off;
        else off();
        if (sinCacheReal && mesClaveDe(curYear, curMonth) === mk) renderAll();
      }, { inmediato: true });
    }
  };

  let selectedIso = isoDe(curYear, curMonth, 1);

  // ── Renders UI ────────────────────────────────────────────────────────────
  const renderSatBar = () => {
    const lblSat = $('lblSatTitle');
    if (lblSat) lblSat.title = `Sábados de ${MESES_ES[curMonth]}`;
    const box = $('satChips');
    if (!box) return;
    const added = new Set(mesData.sabadosExtra || []);
    box.innerHTML = curSaturdays
      .map((s) => `<button type="button" class="kw-sat-chip${added.has(s.iso) ? ' is-added' : ''}" data-sat-iso="${s.iso}">
        <i class="fa-solid ${added.has(s.iso) ? 'fa-check' : 'fa-plus'}" aria-hidden="true"></i>
        <span>${s.day}</span>
      </button>`)
      .join('');
    box.querySelectorAll('[data-sat-iso]').forEach((b) => {
      b.addEventListener('click', async () => {
        const iso = b.getAttribute('data-sat-iso');
        const list = mesData.sabadosExtra || [];
        if (list.includes(iso)) {
          const hasData = Object.values(mesData?.celdas?.[iso] || {}).some((c) => String(c?.texto || '').trim().length > 0);
          if (hasData) {
            const ok = await wiConfirmar(
              `<b>Sáb ${diaDeIso(iso)}</b> ya tiene servidores anotados.<br>Al quitarlo solo se oculta del poster (los datos siguen guardados).`,
              { titulo: `¿Ocultar Sáb ${diaDeIso(iso)}?`, tipo: 'warning', siTexto: 'Ocultar', noTexto: 'Cancelar' }
            );
            if (!ok) return;
          }
          mesData.sabadosExtra = list.filter((x) => x !== iso);
          if (selectedIso === iso) selectedIso = pickSmartIso(getActiveCols());
          Mensaje(`Sáb ${diaDeIso(iso)} quitado`, 'info');
        } else {
          mesData.sabadosExtra = [...list, iso].sort();
          selectedIso = iso;
          Mensaje(`Sáb ${diaDeIso(iso)} agregado`, 'success');
        }
        persistCampoMes('sabadosExtra', mesData.sabadosExtra, { immediate: true });
        renderAll();
      });
    });
  };

  const renderRosterChips = () => {
    const box = $('rosterChips');
    if (!box) return;
    const names = getMasterRoster();
    box.innerHTML = names.map((n) => `<button type="button" class="kw-tchip" data-pick-name="${esc(n)}">${esc(n)}</button>`).join('');
    box.querySelectorAll('[data-pick-name]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const name = btn.getAttribute('data-pick-name');
        const ta = activeTextarea || document.querySelector('#dayServicesWrap textarea');
        if (!ta) return;
        const lines = ta.value.split('\n').map((x) => x.trim()).filter(Boolean);
        if (!lines.some((l) => norm(l.replace(/\([^)]*\)/g, '')) === norm(name))) {
          lines.push(name);
          ta.value = lines.join('\n');
          ta.dispatchEvent(new Event('input', { bubbles: true }));
        }
        ta.focus();
      });
    });
  };

  const renderDayEditor = () => {
    const cols = getActiveCols();
    if (!cols.some((c) => c.iso === selectedIso)) selectedIso = pickSmartIso(cols);
    const curCol = cols.find((c) => c.iso === selectedIso) || cols[0];
    const rel = getRelativeTag(curCol.iso);

    const mesShort = MESES_ES[curMonth].slice(0, 3);
    const tEl = $('rolSmartTitle');
    const bEl = $('rolSmartBadge');
    if (tEl) tEl.textContent = `${rel.prefix}${curCol.label} ${mesShort}`;
    if (bEl) bEl.textContent = rel.badge;

    const pills = $('dayPills');
    if (pills) {
      pills.innerHTML = cols.map((c) => {
        const r = getRelativeTag(c.iso);
        const tag = r.badge === 'Hoy' ? ' · Hoy' : r.badge === 'Mañana' ? ' · Mañ' : '';
        const lbl = c.isSat ? `Sáb ${c.day}` : `${c.day} ${mesShort}`;
        return `<button type="button" class="kw-day-pill${c.isSat ? ' is-sat' : ''}${r.isNext ? ' is-next' : ''}${c.iso === selectedIso ? ' is-active' : ''}" data-day-iso="${c.iso}">${lbl}${tag}</button>`;
      }).join('');
      pills.querySelectorAll('[data-day-iso]').forEach((b) => {
        b.addEventListener('click', () => {
          selectedIso = b.getAttribute('data-day-iso');
          if (!statsManualAll) statsScope = selectedIso;
          renderDayEditor();
          renderAttendance();
        });
      });
    }

    const wrap = $('dayServicesWrap');
    if (!wrap) return;
    const getLineInfo = (ta) => {
      const val = ta.value;
      const pos = ta.selectionStart ?? val.length;
      const start = val.lastIndexOf('\n', Math.max(0, pos - 1)) + 1;
      const nextNl = val.indexOf('\n', pos);
      const end = nextNl === -1 ? val.length : nextNl;
      const rawLine = val.slice(start, end);
      const lead = (rawLine.match(/^\s*/) || [''])[0];
      const roleMatch = rawLine.match(/\s*(\((?:maestr[ao]|l[ií]der|coord[^)]*)\))\s*$/i);
      const isStar = /^\s*\*/.test(rawLine) || /\*\s*$/.test(rawLine);
      const clean = rawLine.replace(/\s*\([^)]*\)\s*$/g, '').replace(/^\s*\*+|\*+\s*$/g, '').trim();
      return { start, end, lead, role: roleMatch ? ` ${roleMatch[1]}` : '', isStar, clean };
    };

    const suggestRoster = (ta) => {
      const info = getLineInfo(ta);
      const q = norm(info.clean);
      if (q.length < 2) return { q, items: [] };
      const curIdx = ta.value.slice(0, info.start).split('\n').length - 1;
      const used = new Set();
      ta.value.split('\n').forEach((l, i) => {
        if (i === curIdx) return;
        parsePeople(l).forEach((p) => { if (p.key) used.add(p.key); });
      });
      const starts = [];
      const contains = [];
      getMasterRoster().forEach((name) => {
        const k = norm(name);
        if (!k || k === q || used.has(k)) return;
        if (k.startsWith(q)) starts.push(name);
        else if (k.includes(q)) contains.push(name);
      });
      return { q, items: [...starts, ...contains].slice(0, 2) };
    };

    const fmtSugg = (name, q) => {
      const n = norm(name);
      const idx = n.indexOf(q);
      if (idx < 0 || n.length !== name.length) return esc(name);
      return `${esc(name.slice(0, idx))}<strong>${esc(name.slice(idx, idx + q.length))}</strong>${esc(name.slice(idx + q.length))}`;
    };

    const hideAllSuggs = () => {
      wrap.querySelectorAll('[data-sugg]').forEach((el) => {
        el.classList.add('is-hidden');
        el.innerHTML = '';
      });
    };

    const updateSuggs = (ta) => {
      const sId = ta?.getAttribute('data-ta');
      const box = sId ? wrap.querySelector(`[data-sugg="${sId}"]`) : null;
      if (!box) return;
      hideAllSuggs();
      const { q, items } = suggestRoster(ta);
      if (!items.length) return;
      box.innerHTML = items
        .map((name) => `<button type="button" class="kw-sugg-chip" data-sugg-pick="${esc(name)}">${fmtSugg(name, q)}</button>`)
        .join('');
      box.classList.remove('is-hidden');
    };

    wrap.innerHTML = servicios.map((srv) => {
      const cell = getCell(selectedIso, srv.id);
      return `<div class="kw-srv-mini ${srv.cls}${cell.especial ? ' is-special' : ''}">
        <div class="kw-srv-mini-head">
          <strong>${esc(srv.nombre)}</strong>
          <div class="kw-inline-btns">
            <div class="kw-sugg-row is-hidden" data-sugg="${srv.id}" role="group" aria-label="Sugerencias de equipo"></div>
            <button type="button" class="kw-srv-ico-btn" data-add-leader="${srv.id}" title="Marcar o quitar (Maestra) en la línea actual" aria-label="Marcar o quitar Maestra">
              <i class="fa-solid fa-chalkboard-user" aria-hidden="true"></i>
            </button>
            <button type="button" class="kw-srv-star-btn${cell.especial ? ' is-sun' : ''}" data-sp="${srv.id}" aria-label="Marcar noche" title="Marcar servicio de noche (gris)">
              <i class="fa-solid fa-star" aria-hidden="true"></i>
            </button>
          </div>
        </div>
        <textarea data-ta="${srv.id}" rows="4" spellcheck="false" autocomplete="off" autocorrect="off" autocapitalize="words" placeholder="Uno por línea...&#10;Ej: Nombre (Maestra)" aria-label="${esc(srv.nombre)} ${esc(curCol.label)}">${esc(cell.texto)}</textarea>
      </div>`;
    }).join('');

    wrap.querySelectorAll('[data-ta]').forEach((ta) => {
      ta.addEventListener('focus', () => {
        activeTextarea = ta;
        activeCellKey = cellKeyOf(selectedIso, ta.getAttribute('data-ta'));
        updateSuggs(ta);
      });
      ta.addEventListener('click', () => updateSuggs(ta));
      ta.addEventListener('keyup', (e) => {
        if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) updateSuggs(ta);
      });
      ta.addEventListener('blur', () => {
        const sId = ta.getAttribute('data-ta');
        const dIso = selectedIso;
        activeCellKey = '';
        evaluarYGuardarCelda(dIso, sId, { onBlur: true });
        setTimeout(() => {
          if (document.activeElement !== ta) {
            const box = wrap.querySelector(`[data-sugg="${sId}"]`);
            if (box) { box.classList.add('is-hidden'); box.innerHTML = ''; }
          }
        }, 80);
      });
      ta.addEventListener('input', () => {
        const sId = ta.getAttribute('data-ta');
        activeCellKey = cellKeyOf(selectedIso, sId);
        getCell(selectedIso, sId).texto = ta.value;
        $('cloneMonthBar')?.classList.toggle('is-hidden', !mesEstaVacio());
        evaluarYGuardarCelda(selectedIso, sId, { onBlur: false });
        renderAttendance();
        schedulePosterDraw();
        updateSuggs(ta);
      });
    });

    wrap.querySelectorAll('[data-sugg]').forEach((box) => {
      const sId = box.getAttribute('data-sugg');
      box.addEventListener('mousedown', (e) => {
        if (e.target.closest?.('[data-sugg-pick]')) e.preventDefault();
      });
      box.addEventListener('pointerdown', (e) => {
        const btn = e.target.closest?.('[data-sugg-pick]');
        if (!btn) return;
        e.preventDefault();
        const pick = btn.getAttribute('data-sugg-pick');
        const ta = wrap.querySelector(`[data-ta="${sId}"]`);
        if (!ta || !pick) return;
        const info = getLineInfo(ta);
        const nextLine = `${info.lead}${info.isStar ? '*' : ''}${pick}${info.isStar ? '*' : ''}${info.role}`;
        const before = ta.value.slice(0, info.start);
        const after = ta.value.slice(info.end);
        ta.value = `${before}${nextLine}${after}`;
        const nextCaret = before.length + nextLine.length;
        ta.focus({ preventScroll: true });
        ta.setSelectionRange(nextCaret, nextCaret);
        getCell(selectedIso, sId).texto = ta.value;
        $('cloneMonthBar')?.classList.toggle('is-hidden', !mesEstaVacio());
        commitCelda(selectedIso, sId, { tipo: 'editar' });
        renderAttendance();
        schedulePosterDraw();
        box.classList.add('is-hidden');
        box.innerHTML = '';
      });
    });

    wrap.querySelectorAll('[data-add-leader]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const sId = btn.getAttribute('data-add-leader');
        const ta = wrap.querySelector(`[data-ta="${sId}"]`);
        if (!ta) return;
        const lines = ta.value.split('\n');
        const pos = ta.selectionStart ?? ta.value.length;
        const lineIdx = ta.value.slice(0, pos).split('\n').length - 1;
        const curLine = (lines[lineIdx] || '').trim();
        if (!curLine) lines[lineIdx] = 'Nombre (Maestra)';
        else if (/\((maestr[ao]|l[ií]der)\)\s*$/i.test(curLine)) lines[lineIdx] = curLine.replace(/\s*\((maestr[ao]|l[ií]der)\)\s*$/i, '').trim();
        else lines[lineIdx] = `${curLine} (Maestra)`;
        ta.value = lines.join('\n');
        getCell(selectedIso, sId).texto = ta.value;
        $('cloneMonthBar')?.classList.toggle('is-hidden', !mesEstaVacio());
        commitCelda(selectedIso, sId, { tipo: 'editar' });
        renderAttendance();
        schedulePosterDraw();
        ta.focus();
      });
    });

    wrap.querySelectorAll('[data-sp]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const sId = btn.getAttribute('data-sp');
        const cell = getCell(selectedIso, sId);
        cell.especial = !cell.especial;
        commitCelda(selectedIso, sId, { immediate: true, skipUndo: true });
        renderDayEditor();
        schedulePosterDraw();
      });
    });
  };

  const renderMonthTable = () => {
    const thead = $('horTableHead');
    const tbody = $('horTableBody');
    if (!thead || !tbody) return;
    const cols = getActiveCols();
    thead.innerHTML = `<tr><th>Servicio</th>${cols.map((c) => `<th class="${c.isSat ? 'is-sat-col' : ''}">${c.isSat ? 'Sáb ' : ''}${c.day}</th>`).join('')}</tr>`;
    tbody.innerHTML = servicios.map((srv) => `<tr>
      <td><strong>${esc(srv.nombre.replace(/\s*\(noche\)/i, ''))}</strong></td>
      ${cols.map((c) => {
        const cell = getCell(c.iso, srv.id);
        const people = parsePeople(cell.texto);
        const sets = getDayAttSets(c.iso);
        return `<td class="kw-cell${c.isSat ? ' is-sat-col' : ''}${cell.especial ? ' is-special' : ''}" data-jump-iso="${c.iso}">
          ${people.length
            ? people.map((p) => {
                const st = sets.aSet.has(p.key) ? 'A' : sets.pSet.has(p.key) ? 'P' : '';
                return `<span class="kw-cp${p.isLeader ? ' is-leader' : ''}${st === 'A' ? ' is-A' : ''}"><span>${esc(p.name)}</span>${st ? `<i class="kw-dot is-${st}"></i>` : ''}</span>`;
              }).join('')
            : '<span class="kw-tiny-lbl">—</span>'}
        </td>`;
      }).join('')}
    </tr>`).join('');
    tbody.querySelectorAll('[data-jump-iso]').forEach((td) => {
      td.addEventListener('click', () => {
        selectedIso = td.getAttribute('data-jump-iso');
        rolMode = 'day';
        renderAll();
      });
    });
  };

  const renderAttendance = () => {
    const lblM = $('lblMonthShort');
    if (lblM) lblM.textContent = `${MESES_ES[curMonth]} ${curYear}`;
    const cols = getActiveCols();
    if (!statsManualAll) statsScope = selectedIso;

    const sel = $('selStatsScope');
    if (sel) {
      if (statsScope !== 'all' && !cols.some((c) => c.iso === statsScope)) statsScope = selectedIso;
      sel.innerHTML = `<option value="all">Todo el mes</option>` + cols.map((c) => `<option value="${c.iso}">${c.label}</option>`).join('');
      sel.value = statsScope;
    }

    const snap = getAttSnap();
    const setTxt = (id, v) => { const el = $(id); if (el) el.textContent = String(v); };
    setTxt('statPresent', snap.pList.length);
    setTxt('statAbsent', snap.aList.length);
    setTxt('statSats', (mesData.sabadosExtra || []).length);
    setTxt('statPct', `${snap.pct}%`);
    setTxt('cntLogP', snap.pList.length);
    setTxt('cntLogA', snap.aList.length);

    const prog = $('progAtt');
    if (prog) prog.value = snap.pct;
    const sumEl = $('lblAttSummary');
    if (sumEl) {
      sumEl.textContent = snap.isAll
        ? `Resumen acumulado de ${MESES_ES[curMonth]}. Elige un día para editar.`
        : `${snap.label}: por defecto todos están en Presentes. Escribe en Ausentes si alguien faltó.`;
    }

    const taP = $('taPresentes');
    const taA = $('taAusentes');
    $('btnSyncAttFromRol')?.classList.toggle('is-hidden', snap.isAll);
    if (taP) {
      taP.readOnly = snap.isAll;
      if (document.activeElement !== taP) {
        taP.value = snap.isAll ? snap.pList.join('\n') : getDayAttRecord(statsScope).presentesTexto;
      }
    }
    if (taA) {
      taA.readOnly = snap.isAll;
      if (document.activeElement !== taA) {
        taA.value = snap.isAll ? snap.aList.join('\n') : getDayAttRecord(statsScope).ausentesTexto;
      }
    }
    scheduleAttDraw();
  };

  const syncPosterControls = () => {
    document.querySelectorAll('[data-poster-theme]').forEach((b) => b.classList.toggle('is-active', b.getAttribute('data-poster-theme') === posterTheme));
    document.querySelectorAll('[data-poster-ratio]').forEach((b) => b.classList.toggle('is-active', b.getAttribute('data-poster-ratio') === posterRatio));
  };

  const syncKeeperVisible = () => {
    $('kidsKeeperPanel')?.classList.toggle('is-hidden', !showKeeper);
    $('horBottomGrid')?.classList.toggle('is-no-keeper', !showKeeper);
  };

  const renderAll = () => {
    const isDay = rolMode === 'day';
    $('btnModeDay')?.classList.toggle('is-active', isDay);
    $('btnModeMonth')?.classList.toggle('is-active', !isDay);
    $('dayPillsWrap')?.classList.toggle('is-hidden', !isDay);
    $('dayServicesWrap')?.classList.toggle('is-hidden', !isDay);
    $('monthTableWrap')?.classList.toggle('is-hidden', isDay);
    syncPosterControls();
    syncKeeperVisible();
    renderSatBar();
    renderRosterChips();
    const cloneBar = $('cloneMonthBar');
    if (cloneBar) {
      const vacio = isDay && mesEstaVacio();
      cloneBar.classList.toggle('is-hidden', !vacio);
      if (vacio) {
        const pm = curMonth === 0 ? 11 : curMonth - 1;
        const lblC = $('lblCloneMonth');
        if (lblC) lblC.textContent = `${MESES_ES[curMonth]} vacío · ¿Copiar plantilla de ${MESES_ES[pm]}?`;
      }
    }
    if (isDay) renderDayEditor();
    else renderMonthTable();
    renderAttendance();
    schedulePosterDraw();
  };

  // ── Controles de mes, poster y acciones ───────────────────────────────────
  const shiftMonth = (delta) => {
    let m = curMonth + delta;
    let y = curYear;
    if (m < 0) { m = 11; y--; }
    if (m > 11) { m = 0; y++; }
    cargarMes(y, m);
  };

  $('btnMonthPrev')?.addEventListener('click', () => shiftMonth(-1));
  $('btnMonthNext')?.addEventListener('click', () => shiftMonth(1));
  $('btnModeDay')?.addEventListener('click', () => { rolMode = 'day'; renderAll(); });
  $('btnModeMonth')?.addEventListener('click', () => { rolMode = 'month'; renderAll(); });
  $('btnToggleRosterChips')?.addEventListener('click', () => $('rosterChipsWrap')?.classList.toggle('is-hidden'));

  // ── Barra Deshacer + Modal Historial (restaurar en 1 toque) ────────────────
  $('btnUndoClose')?.addEventListener('click', hideUndoBar);
  $('btnUndoLast')?.addEventListener('click', () => {
    if (!undoState || undoState.mk !== mesClaveDe(curYear, curMonth)) { hideUndoBar(); return; }
    const { dayIso, srvId, prevCell, label } = undoState;
    hideUndoBar();
    clearGuardTimer(cellKeyOf(dayIso, srvId));
    activeCellKey = '';
    const cell = getCell(dayIso, srvId);
    const curBeforeUndo = { texto: cell.texto, especial: cell.especial };
    cell.texto = prevCell.texto;
    cell.especial = Boolean(prevCell.especial);
    commitCelda(dayIso, srvId, { immediate: true, tipo: 'restaurar', prevOverride: curBeforeUndo, skipUndo: true });
    renderAll();
    Mensaje(`Restaurado en ${label}`, 'success');
  });

  const inpHistAutor = $('inpHistAutor');
  if (inpHistAutor) {
    inpHistAutor.value = String(getls(AUTOR_KEY) || '');
    inpHistAutor.addEventListener('input', () => savels(AUTOR_KEY, inpHistAutor.value.trim().slice(0, 32), HORAS_PERSIST));
  }
  const renderHistorialList = (list) => {
    const wrap = $('histListWrap');
    if (!wrap) return;
    if (!list?.length) {
      wrap.innerHTML = '<p class="kw-tiny-lbl kw-hist-empty">Aún no hay cambios guardados en este mes.<br>Desde ahora cada edición quedará respaldada aquí.</p>';
      return;
    }
    wrap.innerHTML = list.map((it, idx) => {
      const tag = it.tipo === 'quitar' ? 'Quitado' : it.tipo === 'restaurar' ? 'Restaurado' : it.tipo === 'clonar' ? 'Plantilla' : 'Editado';
      const canRestore = it.tipo !== 'clonar' && it.servicioId !== 'mes' && Boolean(String(it.antes || '').trim() || it.despues);
      return `<article class="kw-hist-item">
        <div class="kw-hist-top">
          <strong>${esc(dayLabelOf(it.diaIso))} · ${esc(it.servicioNombre || srvNombre(it.servicioId))}</strong>
          <span class="kw-hist-tag is-${esc(it.tipo || 'editar')}">${tag}</span>
        </div>
        <div class="kw-hist-diff">
          <div class="kw-hist-box is-antes"><small>Antes</small>${esc(it.antes || '—')}</div>
          <div class="kw-hist-box is-despues"><small>Después</small>${esc(it.despues || '—')}</div>
        </div>
        <div class="kw-hist-acts">
          <span class="kw-hist-meta"><i class="fa-solid fa-user" aria-hidden="true"></i> ${esc(it.autor || 'Equipo Kids')} · ${esc(tiempoRelativo(it.creado))}</span>
          ${canRestore ? `<button type="button" class="kw-chip-act" data-hist-restore="${idx}"><i class="fa-solid fa-rotate-left" aria-hidden="true"></i> Restaurar</button>` : ''}
        </div>
      </article>`;
    }).join('');
    wrap.querySelectorAll('[data-hist-restore]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const it = list[Number(btn.getAttribute('data-hist-restore'))];
        if (!it?.diaIso || !it?.servicioId) return;
        const cell = getCell(it.diaIso, it.servicioId);
        const curPrev = { texto: cell.texto, especial: cell.especial };
        cell.texto = String(it.antes || '');
        selectedIso = it.diaIso;
        commitCelda(it.diaIso, it.servicioId, { immediate: true, tipo: 'restaurar', prevOverride: curPrev });
        cerrarTodos();
        renderAll();
        Mensaje(`Restaurado ${dayLabelOf(it.diaIso)} · ${it.servicioNombre || srvNombre(it.servicioId)}`, 'success');
      });
    });
  };
  $('btnOpenHistorial')?.addEventListener('click', async () => {
    const mk = mesClaveDe(curYear, curMonth);
    const sub = $('histModalSub');
    if (sub) sub.textContent = `${MESES_ES[curMonth]} ${curYear} · últimos 25 movimientos`;
    abrirModal('modalHistorial');
    const local = leerCacheLocal(histCacheKey(mk), []);
    if (Array.isArray(local) && local.length) renderHistorialList(local);
    else if ($('histListWrap')) $('histListWrap').innerHTML = '<p class="kw-tiny-lbl kw-hist-empty">Cargando historial...</p>';
    const res = await listarHistorial({ col: COL_FIRESTORE.horarios, docId: mk, cacheKey: histCacheKey(mk), limite: 25 });
    if (alive && mesClaveDe(curYear, curMonth) === mk) renderHistorialList(res.list);
  });

  document.querySelectorAll('[data-poster-theme]').forEach((b) => b.addEventListener('click', () => {
    posterTheme = b.getAttribute('data-poster-theme') || 'turnos';
    syncPosterControls();
    savePrefs();
    schedulePosterDraw();
  }));
  document.querySelectorAll('[data-poster-ratio]').forEach((b) => b.addEventListener('click', () => {
    ratioManual = true;
    posterRatio = b.getAttribute('data-poster-ratio') || 'wide';
    syncPosterControls();
    savePrefs();
    schedulePosterDraw();
  }));

  // Botón actualizar horario: fuerza lectura fresca del servidor y re-suscribe tiempo real
  const btnRefresh = $('btnRefreshHorario');
  const offEstadoNube = onEstadoNube((st) => {
    btnRefresh?.classList.toggle('is-offline', st?.modo === 'off');
  });
  let refreshing = false;
  btnRefresh?.addEventListener('click', async () => {
    if (refreshing) return;
    refreshing = true;
    btnRefresh.classList.add('is-spinning');
    const t0 = Date.now();
    const mk = mesClaveDe(curYear, curMonth);
    const ck = horCacheKey(mk);
    const res = await refrescarDoc({ col: COL_FIRESTORE.horarios, docId: mk, cacheKey: ck });
    if (alive && mesClaveDe(curYear, curMonth) === mk) {
      if (res.ok && res.data) {
        mesData = {
          ...crearMesVacio(curYear, curMonth),
          ...res.data,
          celdas: res.data.celdas || {},
          asistenciaDia: res.data.asistenciaDia || {},
          sabadosExtra: Array.isArray(res.data.sabadosExtra) ? res.data.sabadosExtra : []
        };
        syncSavedMap(mesData);
        renderAll();
      }
      if (mk >= currentMonthKey) {
        if (unsubMes) { unsubMes(); unsubMes = null; }
        const off = await suscribirDoc({
          col: COL_FIRESTORE.horarios,
          docId: mk,
          cacheKey: ck,
          onData: (data, origen) => {
            if (!alive || origen !== 'nube' || mesClaveDe(curYear, curMonth) !== mk) return;
            const protectKey = confirmingCellKey || activeCellKey;
            const editing = confirmingRemoval || document.activeElement?.tagName === 'TEXTAREA';
            const mergedCeldas = structuredClone(data.celdas || {});
            if (editing && protectKey) {
              const [aIso, aSrv] = protectKey.split(':');
              const localCell = mesData?.celdas?.[aIso]?.[aSrv];
              if (localCell) {
                if (!mergedCeldas[aIso]) mergedCeldas[aIso] = {};
                mergedCeldas[aIso][aSrv] = structuredClone(localCell);
              }
            }
            mesData = {
              ...crearMesVacio(curYear, curMonth),
              ...data,
              celdas: mergedCeldas,
              asistenciaDia: data.asistenciaDia || {},
              sabadosExtra: Array.isArray(data.sabadosExtra) ? data.sabadosExtra : []
            };
            syncSavedMap(data, editing ? protectKey : '');
            if (!editing) renderAll();
            else { schedulePosterDraw(); scheduleAttDraw(); }
          }
        });
        if (alive && mesClaveDe(curYear, curMonth) === mk) unsubMes = off;
        else off();
      }
      Mensaje(res.ok ? 'Horario actualizado en vivo' : 'Sin conexión · copia local', res.ok ? 'success' : 'warning');
    }
    const wait = Math.max(0, 420 - (Date.now() - t0));
    setTimeout(() => { btnRefresh.classList.remove('is-spinning'); refreshing = false; }, wait);
  });
  inpPosterTitle?.addEventListener('input', () => { savePrefs(); schedulePosterDraw(); });
  inpAttTitle?.addEventListener('input', () => { savePrefs(); scheduleAttDraw(); schedulePosterDraw(); });

  // Helpers de acciones reutilizados por botones y visor modal (wiGaleria)
  const WA_SVG = '<svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2 22l5.25-1.38a9.9 9.9 0 0 0 4.79 1.22h.01c5.46 0 9.91-4.45 9.91-9.91C21.96 6.45 17.5 2 12.04 2zm5.78 14.12c-.24.68-1.42 1.3-1.95 1.38-.5.07-1.13.1-1.82-.11a16.5 16.5 0 0 1-1.65-.61c-2.9-1.25-4.8-4.18-4.94-4.38-.15-.19-1.18-1.57-1.18-2.99 0-1.42.75-2.12 1.01-2.41.27-.29.58-.36.77-.36h.56c.18 0 .42-.07.66.5.24.58.82 2 .89 2.14.07.15.12.32.02.51-.1.19-.15.32-.29.48-.15.17-.31.38-.44.51-.15.15-.3.3-.13.59.17.29.75 1.24 1.62 2.01 1.11.99 2.05 1.3 2.34 1.44.29.15.46.12.63-.07.17-.19.73-.85.92-1.14.19-.29.39-.24.65-.15.27.1 1.69.8 1.98.94.29.15.48.22.56.34.07.12.07.7-.17 1.38z"/></svg>';

  const compartirPosterWa = (btn) => {
    const text = `${Saludar()} les comparto el horario actualizado.`;
    shareCanvasPng({
      canvas: $('kwPosterCanvas'),
      fileName: `horario-kids-${mesClaveDe(curYear, curMonth)}.png`,
      title: '',
      text,
      btn,
      copiedMsg: `Imagen copiada · "${text}"`
    });
  };
  const compartirAttWa = (btn) => {
    const snap = getAttSnap();
    const title = inpAttTitle?.value.trim() || 'ASISTENCIA 3 - 5 AÑOS';
    const text = [
      `*${title} · ${snap.label}*`,
      `Presentes (${snap.pList.length}): ${snap.pList.length ? snap.pList.join(', ') : '—'}`,
      `Ausentes (${snap.aList.length}): ${snap.aList.length ? snap.aList.join(', ') : '—'}`,
      `Cumplimiento: ${snap.pct}%`
    ].join('\n');
    shareCanvasPng({ canvas: $('kwAttCanvas'), fileName: `asistencia-kids-${snap.slug}.png`, title: `${title} · ${snap.label}`, text, btn });
  };
  const irEditarHorario = () => {
    const panel = $('panelRol');
    if (rolMode !== 'day') { rolMode = 'day'; renderAll(); }
    panel?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    setTimeout(() => {
      const ta = activeTextarea || document.querySelector('#dayServicesWrap textarea');
      ta?.focus({ preventScroll: true });
    }, 320);
  };
  const irEditarAsistencia = () => {
    const ta = $('taAusentes');
    ta?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setTimeout(() => ta?.focus({ preventScroll: true }), 320);
  };

  // Vista ampliada con wiGaleria (zoom + barra de acciones WhatsApp / Copiar / Editar)
  const bindCanvasZoom = (canvasId, imgId, selector, getAlt, getAcciones) => {
    const canvas = $(canvasId);
    if (!canvas) return;
    const abrir = () => {
      const img = $(imgId);
      if (!img) return;
      img.src = canvas.toDataURL('image/png');
      img.alt = getAlt();
      abrirGaleria(img, selector, 'Vista previa', { acciones: getAcciones() });
    };
    canvas.addEventListener('click', abrir);
    canvas.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        abrir();
      }
    });
  };
  bindCanvasZoom(
    'kwPosterCanvas',
    'kwPosterZoomImg',
    '.kw-poster-zoom-img',
    () => `${inpPosterTitle?.value.trim() || 'SERVICIO KIDS'} · ${MESES_ES[curMonth]} ${curYear}`,
    () => [
      { iconHtml: WA_SVG, title: 'Compartir por WhatsApp', cls: 'is-wa', onClick: (e) => compartirPosterWa(e.currentTarget) },
      { iconHtml: '<i class="fa-solid fa-copy" aria-hidden="true"></i>', title: 'Copiar imagen PNG', onClick: () => copyCanvasPng($('kwPosterCanvas'), 'Horario copiado al portapapeles') },
      { iconHtml: '<i class="fa-solid fa-download" aria-hidden="true"></i>', title: 'Descargar horario PNG', onClick: () => downloadCanvasPng($('kwPosterCanvas'), `servicio-kids-${mesClaveDe(curYear, curMonth)}.png`, 'Poster PNG descargado') },
      { iconHtml: '<i class="fa-solid fa-pen" aria-hidden="true"></i>', title: 'Editar horario', onClick: () => { cerrarTodos(); irEditarHorario(); } }
    ]
  );
  bindCanvasZoom(
    'kwAttCanvas',
    'kwAttZoomImg',
    '.kw-att-zoom-img',
    () => `${inpAttTitle?.value.trim() || 'ASISTENCIA 3 - 5 AÑOS'} · ${getAttSnap().label}`,
    () => [
      { iconHtml: WA_SVG, title: 'Compartir por WhatsApp', cls: 'is-wa', onClick: (e) => compartirAttWa(e.currentTarget) },
      { iconHtml: '<i class="fa-solid fa-copy" aria-hidden="true"></i>', title: 'Copiar imagen de asistencia', onClick: () => copyCanvasPng($('kwAttCanvas'), 'Imagen de asistencia copiada') },
      { iconHtml: '<i class="fa-solid fa-download" aria-hidden="true"></i>', title: 'Descargar PNG de asistencia', onClick: () => downloadCanvasPng($('kwAttCanvas'), `asistencia-kids-${getAttSnap().slug}.png`, 'Imagen de asistencia descargada') },
      { iconHtml: '<i class="fa-solid fa-pen" aria-hidden="true"></i>', title: 'Actualizar asistencia', onClick: () => { cerrarTodos(); irEditarAsistencia(); } }
    ]
  );

  // WhatsApp: solo imagen PNG + saludo según la hora (sin links)
  $('btnSharePosterWa')?.addEventListener('click', (e) => compartirPosterWa(e.currentTarget));
  $('btnCopyPosterImg')?.addEventListener('click', () => copyCanvasPng($('kwPosterCanvas'), 'Horario copiado al portapapeles'));
  $('btnDownloadPoster')?.addEventListener('click', () =>
    downloadCanvasPng($('kwPosterCanvas'), `servicio-kids-${mesClaveDe(curYear, curMonth)}.png`, 'Poster PNG descargado')
  );
  $('btnEditHorario')?.addEventListener('click', irEditarHorario);

  // Copiar plantilla del mes anterior (solo visible si el mes actual está vacío)
  $('btnClonePrevMonth')?.addEventListener('click', async () => {
    const pm = curMonth === 0 ? 11 : curMonth - 1;
    const py = curMonth === 0 ? curYear - 1 : curYear;
    const prevMk = mesClaveDe(py, pm);
    const prevCk = horCacheKey(prevMk);
    let prevData = leerCacheLocal(prevCk, null);
    if (!prevData && prevMk === '2026-12') prevData = SEED_DEC_2026;
    if (!prevData) {
      const r = await refrescarDoc({ col: COL_FIRESTORE.horarios, docId: prevMk, cacheKey: prevCk });
      prevData = r.data;
    }
    const prevSundays = getDaysOfWeek(py, pm, 0);
    const targetSundays = getDaysOfWeek(curYear, curMonth, 0);
    if (!prevData?.celdas || !Object.keys(prevData.celdas).length) {
      Mensaje(`No hay registros en ${MESES_ES[pm]} para copiar`, 'info');
      return;
    }
    let copied = 0;
    targetSundays.forEach((ts, idx) => {
      const ps = prevSundays[idx];
      if (!ps || !prevData.celdas[ps.iso]) return;
      mesData.celdas[ts.iso] = structuredClone(prevData.celdas[ps.iso]);
      copied++;
    });
    if (!copied) {
      Mensaje(`Sin datos previos en ${MESES_ES[pm]}`, 'info');
      return;
    }
    persistMes();
    syncSavedMap(mesData);
    registrarHistorial({
      col: COL_FIRESTORE.horarios,
      docId: mesClaveDe(curYear, curMonth),
      cacheKey: histCacheKey(mesClaveDe(curYear, curMonth)),
      entry: { diaIso: selectedIso, servicioId: 'mes', servicioNombre: 'Plantilla', antes: '', despues: `Copiado de ${MESES_ES[pm]} (${copied} días)`, autor: getHistAutor(), tipo: 'clonar' }
    });
    renderAll();
    Mensaje(`Plantilla copiada de ${MESES_ES[pm]} · Ajusta lo necesario`, 'success');
  });

  // Asistencia textareas + acciones (Presentes auto-sincronizado mientras no se edite a mano)
  const saveAtt = (fromPresentes = false) => {
    if (statsScope === 'all') return;
    if (!mesData.asistenciaDia) mesData.asistenciaDia = {};
    const prev = mesData.asistenciaDia[statsScope];
    const manualP = fromPresentes ? true : Boolean(prev?.presentesManual);
    mesData.asistenciaDia[statsScope] = {
      presentesTexto: manualP ? ($('taPresentes')?.value ?? '') : getDayScheduledNames(statsScope).join('\n'),
      ausentesTexto: $('taAusentes')?.value ?? '',
      presentesManual: manualP
    };
    persistCampoMes(`asistenciaDia.${statsScope}`, mesData.asistenciaDia[statsScope], { delayMs: 700 });
    renderAttendance();
    if (rolMode === 'month') renderMonthTable();
  };
  $('taPresentes')?.addEventListener('input', () => saveAtt(true));
  $('taAusentes')?.addEventListener('input', () => saveAtt(false));
  $('selStatsScope')?.addEventListener('change', (e) => {
    statsScope = e.target.value;
    statsManualAll = statsScope === 'all';
    renderAttendance();
  });
  $('btnSyncAttFromRol')?.addEventListener('click', () => {
    if (statsScope === 'all') return;
    if (!mesData.asistenciaDia) mesData.asistenciaDia = {};
    const names = getDayScheduledNames(statsScope).join('\n');
    mesData.asistenciaDia[statsScope] = { presentesTexto: names, ausentesTexto: '', presentesManual: false };
    const taP = $('taPresentes');
    const taA = $('taAusentes');
    if (taP) taP.value = names;
    if (taA) taA.value = '';
    persistCampoMes(`asistenciaDia.${statsScope}`, mesData.asistenciaDia[statsScope], { immediate: true });
    renderAttendance();
    if (rolMode === 'month') renderMonthTable();
    Mensaje('Presentes sincronizados con el rol', 'success');
  });
  $('btnShareAttImg')?.addEventListener('click', (e) => compartirAttWa(e.currentTarget));
  $('btnCopyAttImg')?.addEventListener('click', () => copyCanvasPng($('kwAttCanvas'), 'Imagen de asistencia copiada'));
  $('btnDownloadAttImg')?.addEventListener('click', () => {
    const snap = getAttSnap();
    downloadCanvasPng($('kwAttCanvas'), `asistencia-kids-${snap.slug}.png`, 'Imagen de asistencia descargada');
  });

  // ── KidsKeeper: 3 ovejas LAZY (0 bytes MP4 al abrir /, se cargan solo al clic) ─
  const kpVideo = $('kpVideo');
  const kpWrap = $('btnKeeperPlay');
  let keeperMode = 'prep';
  let keeperStart = Date.now();
  let keeperQuoteIdx = 0;

  const fmtClock = (ms) => {
    const t = Math.max(0, Math.floor(ms / 1000));
    return `${String(Math.floor(t / 3600)).padStart(2, '0')}:${String(Math.floor((t % 3600) / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
  };

  let lastDayIso = todayIso;
  const tickKeeper = () => {
    const now = new Date();
    const nowIso = fechaIsoHoy(now);
    if (nowIso !== lastDayIso) {
      lastDayIso = nowIso;
      const nextM = pickInitialMonth(now);
      if (document.activeElement?.tagName !== 'TEXTAREA') {
        if (mesClaveDe(nextM.y, nextM.m) !== mesClaveDe(curYear, curMonth) && mesClaveDe(curYear, curMonth) <= mesClaveDe(now.getFullYear(), now.getMonth())) {
          cargarMes(nextM.y, nextM.m);
        } else {
          selectedIso = pickSmartIso(getActiveCols());
          renderAll();
        }
      }
    }
    const st = new Date(keeperStart);
    const elS = $('kpStart');
    const elE = $('kpElapsed');
    const elN = $('kpNow');
    if (elS) elS.textContent = st.toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit' });
    if (elE) elE.textContent = fmtClock(Date.now() - keeperStart);
    if (elN) elN.textContent = now.toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  };

  const activarOveja = (btn, reproducir = true) => {
    const src = btn?.getAttribute('data-ksrc') || '';
    const poster = btn?.getAttribute('data-kposter') || '/repowii/logo.jpg';
    const badge = btn?.getAttribute('data-kbadge') || 'Ovejita Kids';
    const label = btn?.getAttribute('data-klabel') || 'Preparando';
    keeperMode = btn?.getAttribute('data-kmode') || 'prep';
    keeperStart = Date.now();

    document.querySelectorAll('[data-kmode]').forEach((b) => b.classList.toggle('is-active', b === btn));
    const lblEl = $('kpStateLbl'); if (lblEl) lblEl.textContent = label;
    const badgeEl = $('kpBadgeTxt'); if (badgeEl) badgeEl.textContent = badge;
    if (kpVideo) {
      kpVideo.poster = poster;
      if (reproducir && src) {
        if (kpVideo.getAttribute('src') !== src) kpVideo.setAttribute('src', src);
        kpVideo.play().then(() => kpWrap?.classList.add('is-playing')).catch(() => kpWrap?.classList.remove('is-playing'));
      }
    }
    tickKeeper();
  };

  document.querySelectorAll('[data-kmode]').forEach((btn) => {
    btn.addEventListener('click', () => activarOveja(btn, true));
  });
  kpWrap?.addEventListener('click', () => {
    const actBtn = document.querySelector(`[data-kmode="${keeperMode}"]`) || document.querySelector('[data-kmode]');
    if (!kpVideo) return;
    if (!kpVideo.getAttribute('src')) {
      activarOveja(actBtn, true);
    } else if (kpVideo.paused) {
      kpVideo.play().then(() => kpWrap.classList.add('is-playing')).catch(() => {});
    } else {
      kpVideo.pause();
      kpWrap.classList.remove('is-playing');
    }
  });
  $('btnKeeperQuote')?.addEventListener('click', () => {
    keeperQuoteIdx = (keeperQuoteIdx + 1) % KEEPER_QUOTES.length;
    const qt = $('kpQuoteTxt');
    if (qt) qt.textContent = KEEPER_QUOTES[keeperQuoteIdx];
  });

  // ── Init + revalidación de ajustes + auto-repintado al volver (Android GPU/bfcache) ─
  let alive = true;
  const redrawCanvases = () => {
    if (!alive || !mesData) return;
    schedulePosterDraw();
    scheduleAttDraw();
  };
  const onVisibility = () => { if (document.visibilityState === 'visible') redrawCanvases(); };
  const posterCanvas = $('kwPosterCanvas');
  const attCanvas = $('kwAttCanvas');
  document.addEventListener('visibilitychange', onVisibility);
  window.addEventListener('pageshow', redrawCanvases);
  window.addEventListener('focus', redrawCanvases);
  posterCanvas?.addEventListener('contextrestored', redrawCanvases);
  attCanvas?.addEventListener('contextrestored', redrawCanvases);
  document.fonts?.ready?.then(redrawCanvases);

  initPosterLogo(redrawCanvases);
  initPosterQr(`${location.origin}/`, () => { if (alive && mesData) schedulePosterDraw(); });
  cargarMes(curYear, curMonth);
  tickKeeper();
  keeperTimer = window.setInterval(tickKeeper, 1000);

  leerAjustes((remoto) => {
    if (!remoto) return;
    if (Array.isArray(remoto.servicios) && remoto.servicios.length === 4) {
      servicios = SERVICIOS_BASE.map((d, i) => ({ ...d, nombre: remoto.servicios[i]?.trim() || d.nombre }));
    }
    if (Array.isArray(remoto.equipo) && remoto.equipo.length) equipoBase = remoto.equipo;
    showKeeper = remoto.mostrarKeeper !== false;
    renderAll();
  });

  // Si es día >= 25 y estamos en el mes calendario actual, precarga silenciosamente el mes siguiente
  if (today.getDate() >= 25 && mesClaveDe(curYear, curMonth) === currentMonthKey) {
    const nm = curMonth === 11 ? 0 : curMonth + 1;
    const ny = curMonth === 11 ? curYear + 1 : curYear;
    const nextMk = mesClaveDe(ny, nm);
    leerDocSmart({ col: COL_FIRESTORE.horarios, docId: nextMk, cacheKey: horCacheKey(nextMk), soloSiFalta: true });
  }

  // Cleanup automático al salir de / (invocado por principal.js en astro:before-swap)
  return () => {
    alive = false;
    cerrarTodos();
    document.removeEventListener('visibilitychange', onVisibility);
    window.removeEventListener('pageshow', redrawCanvases);
    window.removeEventListener('focus', redrawCanvases);
    posterCanvas?.removeEventListener('contextrestored', redrawCanvases);
    attCanvas?.removeEventListener('contextrestored', redrawCanvases);
    if (posterRaf) { cancelAnimationFrame(posterRaf); posterRaf = 0; }
    if (attRaf) { cancelAnimationFrame(attRaf); attRaf = 0; }
    if (unsubMes) { unsubMes(); unsubMes = null; }
    guardTimers.forEach((t) => clearTimeout(t));
    guardTimers.clear();
    if (undoTimer) { clearTimeout(undoTimer); undoTimer = null; }
    offEstadoNube?.();
    if (keeperTimer) { clearInterval(keeperTimer); keeperTimer = null; }
  };
}
