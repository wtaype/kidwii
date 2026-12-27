// src/feature/horarios/horarios.js
// Feature Horarios (ISO YYYY-MM-DD + camelCase Firestore Read-Smart + ovejas lazy al clic)
import { Mensaje } from '@widev/mensajes.js';
import { wicopy } from '@widev/copy.js';
import { getls, savels } from '@widev/storage.js';
import { wiConfirmar } from '@widev/confirmar.js';
import { COL_FIRESTORE, MESES_ES, STORAGE_KEYS, HORAS_PERSIST } from '@semillas';
import { SERVICIOS_BASE, AJUSTES_BASE, SEED_DEC_2026, KEEPER_QUOTES } from '@semillas/horarios.js';
import {
  fechaIsoHoy,
  mesClaveDe,
  rangoMesIso,
  leerCacheLocal,
  leerDocSmart,
  guardarDocDebounced,
  suscribirDoc,
  leerAjustes,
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
      let clean = raw;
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
      return { raw, name, role, isLeader, key: norm(name) };
    });
};

const crearMesVacio = (y, m) => ({
  ...rangoMesIso(y, m),
  sabadosExtra: [],
  celdas: {},
  asistenciaDia: {},
  activo: true
});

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
  let posterRatio = savedPrefs.ratio === 'tall' || ajLocal.posterRatio === 'tall' ? 'tall' : 'wide';

  const inpPosterTitle = $('inpPosterTitle');
  const inpAttTitle = $('inpAttTitle');
  if (inpPosterTitle) inpPosterTitle.value = savedPrefs.title || ajLocal.posterTitulo || 'SERVICIO KIDS';
  if (inpAttTitle) inpAttTitle.value = savedPrefs.attTitle || ajLocal.asisTitulo || 'ASISTENCIA 3 - 5 AÑOS';

  // ── Estado del mes visible ────────────────────────────────────────────────
  let curYear = today.getFullYear();
  let curMonth = today.getMonth();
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

  const savePrefs = () => {
    savels(STORAGE_KEYS.posterPrefs, {
      theme: posterTheme,
      ratio: posterRatio,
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
    const [y, m, d] = iso.split('-').map(Number);
    const t0 = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();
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
    if (mesClaveDe(curYear, curMonth) === currentMonthKey) {
      const next = cols.find((c) => c.iso >= todayIso);
      if (next) return next.iso;
    }
    return cols[0].iso;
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
    if (mesData.asistenciaDia[dayIso]) return mesData.asistenciaDia[dayIso];
    return { presentesTexto: getDayScheduledNames(dayIso).join('\n'), ausentesTexto: '' };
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
        title: inpPosterTitle?.value || 'SERVICIO KIDS'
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

  // ── Persistencia Read-Smart + Debounce 700 ms ─────────────────────────────
  const persistMes = () => {
    const mk = mesClaveDe(curYear, curMonth);
    guardarDocDebounced({
      key: `hor:${mk}`,
      col: COL_FIRESTORE.horarios,
      docId: mk,
      data: { ...mesData, ...rangoMesIso(curYear, curMonth), activo: true },
      cacheKey: horCacheKey(mk),
      delayMs: 700
    });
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
      const editing = document.activeElement?.tagName === 'TEXTAREA';
      mesData = {
        ...crearMesVacio(y, m),
        ...remoto,
        celdas: remoto.celdas || {},
        asistenciaDia: remoto.asistenciaDia || {},
        sabadosExtra: Array.isArray(remoto.sabadosExtra) ? remoto.sabadosExtra : []
      };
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
      // Con caché local -> wiSmart espera al 1er gesto (0 KB Firebase en 1er paint).
      // Sin caché real -> arranca inmediato en idle para quitar el skeleton rápido.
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
      }, { inmediato: sinCacheReal });
    }
  };

  let selectedIso = isoDe(curYear, curMonth, 1);

  // ── Renders UI ────────────────────────────────────────────────────────────
  const renderSatBar = () => {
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
      b.addEventListener('click', () => {
        const iso = b.getAttribute('data-sat-iso');
        const list = mesData.sabadosExtra || [];
        if (list.includes(iso)) {
          mesData.sabadosExtra = list.filter((x) => x !== iso);
          if (selectedIso === iso) selectedIso = pickSmartIso(getActiveCols());
          Mensaje(`Sáb ${diaDeIso(iso)} quitado`, 'info');
        } else {
          mesData.sabadosExtra = [...list, iso].sort();
          selectedIso = iso;
          Mensaje(`Sáb ${diaDeIso(iso)} agregado`, 'success');
        }
        persistMes();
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

    const tEl = $('rolSmartTitle');
    const bEl = $('rolSmartBadge');
    if (tEl) tEl.textContent = `${rel.prefix}${curCol.label}`;
    if (bEl) bEl.textContent = rel.badge;

    const pills = $('dayPills');
    if (pills) {
      pills.innerHTML = cols.map((c) => {
        const r = getRelativeTag(c.iso);
        const tag = r.badge === 'Hoy' ? ' · Hoy' : r.badge === 'Mañana' ? ' · Mañana' : '';
        return `<button type="button" class="kw-day-pill${c.isSat ? ' is-sat' : ''}${r.isNext ? ' is-next' : ''}${c.iso === selectedIso ? ' is-active' : ''}" data-day-iso="${c.iso}">${c.label}${tag}</button>`;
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
    wrap.innerHTML = servicios.map((srv) => {
      const cell = getCell(selectedIso, srv.id);
      return `<div class="kw-srv-mini ${srv.cls}${cell.especial ? ' is-special' : ''}">
        <div class="kw-srv-mini-head">
          <strong>${esc(srv.nombre)}</strong>
          <div class="kw-inline-btns">
            <button type="button" class="kw-chip-act" data-add-leader="${srv.id}" title="Marcar o quitar (Maestra) en la línea actual">
              <i class="fa-solid fa-chalkboard-user" aria-hidden="true"></i>
              <span>Maestro/a</span>
            </button>
            <button type="button" class="kw-srv-star-btn${cell.especial ? ' is-sun' : ''}" data-sp="${srv.id}" aria-label="Marcar especial" title="Marcar servicio especial (gris)">
              <i class="fa-solid fa-star" aria-hidden="true"></i>
            </button>
          </div>
        </div>
        <textarea data-ta="${srv.id}" rows="4" placeholder="Escribe libremente (uno por línea):&#10;Fresia (Maestra)&#10;Patricia&#10;Wendy" aria-label="${esc(srv.nombre)} ${esc(curCol.label)}">${esc(cell.texto)}</textarea>
      </div>`;
    }).join('');

    wrap.querySelectorAll('[data-ta]').forEach((ta) => {
      ta.addEventListener('focus', () => { activeTextarea = ta; });
      ta.addEventListener('input', () => {
        const sId = ta.getAttribute('data-ta');
        getCell(selectedIso, sId).texto = ta.value;
        persistMes();
        renderAttendance();
        schedulePosterDraw();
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
        persistMes();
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
        persistMes();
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

  document.querySelectorAll('[data-poster-theme]').forEach((b) => b.addEventListener('click', () => {
    posterTheme = b.getAttribute('data-poster-theme') || 'turnos';
    syncPosterControls();
    savePrefs();
    schedulePosterDraw();
  }));
  document.querySelectorAll('[data-poster-ratio]').forEach((b) => b.addEventListener('click', () => {
    posterRatio = b.getAttribute('data-poster-ratio') || 'wide';
    syncPosterControls();
    savePrefs();
    schedulePosterDraw();
  }));
  inpPosterTitle?.addEventListener('input', () => { savePrefs(); schedulePosterDraw(); });
  inpAttTitle?.addEventListener('input', () => { savePrefs(); scheduleAttDraw(); });

  $('btnCopyPosterImg')?.addEventListener('click', () => copyCanvasPng($('kwPosterCanvas'), 'Poster copiado al portapapeles'));
  $('btnDownloadPoster')?.addEventListener('click', () =>
    downloadCanvasPng($('kwPosterCanvas'), `servicio-kids-${mesClaveDe(curYear, curMonth)}.png`, 'Poster PNG descargado')
  );
  $('btnCopyWaText')?.addEventListener('click', async (e) => {
    const cols = getActiveCols();
    const title = inpPosterTitle?.value.trim() || 'SERVICIO KIDS';
    const lines = [`*${title} - ${MESES_ES[curMonth].toUpperCase()} ${curYear}*`, ''];
    servicios.forEach((s) => {
      lines.push(`*${s.nombre}*`);
      cols.forEach((c) => {
        const ppl = parsePeople(getCell(c.iso, s.id).texto);
        if (!ppl.length) return;
        lines.push(`• ${c.label}: ${ppl.map((p) => (p.isLeader ? `${p.name} (${p.role || 'Maestra'})` : p.name)).join(', ')}`);
      });
      lines.push('');
    });
    const text = lines.join('\n').trim();
    if (navigator.share) {
      try { await navigator.share({ title, text }); return; } catch {}
    }
    wicopy(text, e.currentTarget, '¡Copiado!');
    Mensaje('Horario copiado para compartir', 'success');
  });

  // Copiar día anterior (con confirmación modal limpia wiConfirmar)
  $('btnCopyPrevDay')?.addEventListener('click', async () => {
    const cols = getActiveCols();
    const idx = cols.findIndex((c) => c.iso === selectedIso);
    const prev = cols.slice(0, idx).reverse().find((c) => servicios.some((s) => getCell(c.iso, s.id).texto.trim()));
    if (!prev) { Mensaje('No hay un día anterior con datos en este mes', 'warning'); return; }
    const hasData = servicios.some((s) => getCell(selectedIso, s.id).texto.trim());
    if (hasData) {
      const ok = await wiConfirmar(`¿Reemplazar los nombres de ${cols[idx]?.label || selectedIso} con los de ${prev.label}?`, {
        titulo: 'Copiar día anterior', siTexto: 'Reemplazar', noTexto: 'Cancelar'
      });
      if (!ok) return;
    }
    servicios.forEach((s) => {
      const from = getCell(prev.iso, s.id);
      const to = getCell(selectedIso, s.id);
      to.texto = from.texto;
      to.especial = from.especial;
    });
    persistMes();
    renderAll();
    Mensaje(`Copiado desde ${prev.label}`, 'success');
  });

  // Copiar rol del mes anterior (se alinea domingo a domingo)
  $('btnCopyPrevMonth')?.addEventListener('click', async () => {
    let pm = curMonth - 1;
    let py = curYear;
    if (pm < 0) { pm = 11; py--; }
    const prevMk = mesClaveDe(py, pm);
    const prevData = leerCacheLocal(horCacheKey(prevMk), null);
    const prevSuns = getDaysOfWeek(py, pm, 0);
    if (!prevData?.celdas || !Object.keys(prevData.celdas).length) {
      Mensaje(`Abre primero ${MESES_ES[pm]} ${py} para tener sus datos en caché`, 'warning');
      return;
    }
    const ok = await wiConfirmar(`¿Copiar los domingos de ${MESES_ES[pm]} ${py} hacia ${MESES_ES[curMonth]} ${curYear}?`, {
      titulo: 'Copiar mes anterior', siTexto: 'Copiar rol', noTexto: 'Cancelar'
    });
    if (!ok) return;
    curSundays.forEach((sun, i) => {
      const src = prevSuns[Math.min(i, prevSuns.length - 1)];
      if (!src || !prevData.celdas[src.iso]) return;
      mesData.celdas[sun.iso] = structuredClone(prevData.celdas[src.iso]);
    });
    persistMes();
    renderAll();
    Mensaje(`Rol copiado desde ${MESES_ES[pm]}`, 'success');
  });

  // Restaurar ejemplo de diciembre con wiConfirmar()
  $('btnRestoreSeed')?.addEventListener('click', async () => {
    const ok = await wiConfirmar('¿Restaurar los datos de ejemplo de Diciembre 2026?', {
      titulo: 'Restaurar ejemplo', tipo: 'warning', siTexto: 'Restaurar', noTexto: 'Cancelar'
    });
    if (!ok) return;
    const seed = structuredClone(SEED_DEC_2026);
    curYear = 2026;
    curMonth = 11;
    curSundays = getDaysOfWeek(curYear, curMonth, 0);
    curSaturdays = getDaysOfWeek(curYear, curMonth, 6);
    mesData = seed;
    selectedIso = pickSmartIso(getActiveCols());
    statsManualAll = false;
    statsScope = selectedIso;
    persistMes();
    renderAll();
    Mensaje('Ejemplo de diciembre restaurado', 'success');
  });

  // Asistencia textareas + acciones
  const saveAtt = () => {
    if (statsScope === 'all') return;
    if (!mesData.asistenciaDia) mesData.asistenciaDia = {};
    mesData.asistenciaDia[statsScope] = {
      presentesTexto: $('taPresentes')?.value ?? '',
      ausentesTexto: $('taAusentes')?.value ?? ''
    };
    persistMes();
    renderAttendance();
    if (rolMode === 'month') renderMonthTable();
  };
  $('taPresentes')?.addEventListener('input', saveAtt);
  $('taAusentes')?.addEventListener('input', saveAtt);
  $('selStatsScope')?.addEventListener('change', (e) => {
    statsScope = e.target.value;
    statsManualAll = statsScope === 'all';
    renderAttendance();
  });
  $('btnSyncAttFromRol')?.addEventListener('click', () => {
    if (statsScope === 'all') return;
    if (!mesData.asistenciaDia) mesData.asistenciaDia = {};
    const names = getDayScheduledNames(statsScope).join('\n');
    mesData.asistenciaDia[statsScope] = { presentesTexto: names, ausentesTexto: '' };
    const taP = $('taPresentes');
    const taA = $('taAusentes');
    if (taP) taP.value = names;
    if (taA) taA.value = '';
    persistMes();
    renderAttendance();
    if (rolMode === 'month') renderMonthTable();
    Mensaje('Presentes sincronizados con el rol', 'success');
  });
  $('btnShareAttImg')?.addEventListener('click', (e) => {
    const snap = getAttSnap();
    const title = inpAttTitle?.value.trim() || 'ASISTENCIA 3 - 5 AÑOS';
    const text = [
      `*${title} · ${snap.label}*`,
      `Presentes (${snap.pList.length}): ${snap.pList.length ? snap.pList.join(', ') : '—'}`,
      `Ausentes (${snap.aList.length}): ${snap.aList.length ? snap.aList.join(', ') : '—'}`,
      `Cumplimiento: ${snap.pct}%`
    ].join('\n');
    shareCanvasPng({ canvas: $('kwAttCanvas'), fileName: `asistencia-kids-${snap.slug}.png`, title: `${title} · ${snap.label}`, text, btn: e.currentTarget });
  });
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

  const tickKeeper = () => {
    const now = new Date();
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

  // ── Init + revalidación de ajustes + prefetch silencioso fin de mes ───────
  initPosterLogo(() => { schedulePosterDraw(); scheduleAttDraw(); });
  initPosterQr(`${location.origin}/`, schedulePosterDraw);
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

  // Si es día >= 25, precarga silenciosamente el mes siguiente en idle
  if (today.getDate() >= 25) {
    const nm = curMonth === 11 ? 0 : curMonth + 1;
    const ny = curMonth === 11 ? curYear + 1 : curYear;
    const nextMk = mesClaveDe(ny, nm);
    leerDocSmart({ col: COL_FIRESTORE.horarios, docId: nextMk, cacheKey: horCacheKey(nextMk), soloSiFalta: true });
  }

  // Cleanup automático al salir de / (invocado por principal.js en astro:before-swap)
  return () => {
    if (unsubMes) { unsubMes(); unsubMes = null; }
    if (keeperTimer) { clearInterval(keeperTimer); keeperTimer = null; }
  };
}
