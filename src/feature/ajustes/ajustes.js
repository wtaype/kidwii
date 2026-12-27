// src/feature/ajustes/ajustes.js
// Ajustes globales compactos (kidswii/ajustes, tema, barra lateral, KidsKeeper, equipo y turnos)
import { Mensaje } from '@widev/mensajes.js';
import { getls, savels } from '@widev/storage.js';
import { aplicarTema, CLAVE_TEMA } from '@widev/tema.js';
import { STORAGE_KEYS, HORAS_PERSIST } from '@semillas';
import { SERVICIOS_BASE, AJUSTES_BASE } from '@semillas/horarios.js';
import { syncSidebarUI } from '@layouts/principal.js';
import { leerCacheLocal, leerAjustes, guardarAjustes, getEstadoNube } from '@servicios/db.js';

const $ = (id) => document.getElementById(id);
const norm = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
const readThemeChoice = () => {
  try {
    const v = localStorage.getItem(CLAVE_TEMA);
    return v === 'luz' || v === 'noche' ? v : 'sistema';
  } catch {
    return 'sistema';
  }
};

export function init() {
  let aj = {
    ...structuredClone(AJUSTES_BASE),
    ...(leerCacheLocal(STORAGE_KEYS.ajustes, null) || {})
  };
  const prefsLocal = getls(STORAGE_KEYS.posterPrefs) || {};
  let posterTema = ['turnos', 'img1', 'pastel'].includes(prefsLocal.theme || aj.posterTema)
    ? (prefsLocal.theme || aj.posterTema)
    : 'turnos';
  let posterRatio = (prefsLocal.ratio || aj.posterRatio) === 'tall' ? 'tall' : 'wide';

  const syncCloudPill = (st = getEstadoNube()) => {
    const pill = $('setCloudPill');
    const txt = $('setCloudTxt');
    if (pill) pill.setAttribute('data-sync', st?.modo || 'local');
    if (txt) txt.textContent = st?.texto || 'Local';
  };

  const syncThemeBtns = () => {
    const cur = readThemeChoice();
    document.querySelectorAll('[data-set-theme]').forEach((b) =>
      b.classList.toggle('is-active', b.getAttribute('data-set-theme') === cur)
    );
  };

  const syncPosterBtns = () => {
    document.querySelectorAll('[data-set-ptheme]').forEach((b) =>
      b.classList.toggle('is-active', b.getAttribute('data-set-ptheme') === posterTema)
    );
    document.querySelectorAll('[data-set-pratio]').forEach((b) =>
      b.classList.toggle('is-active', b.getAttribute('data-set-pratio') === posterRatio)
    );
  };

  const syncFormUI = () => {
    const pt = $('setPosterTitle'); if (pt) pt.value = prefsLocal.title || aj.posterTitulo || 'SERVICIO KIDS';
    const at = $('setAttTitle'); if (at) at.value = prefsLocal.attTitle || aj.asisTitulo || 'ASISTENCIA 3 - 5 AÑOS';
    const chkK = $('setChkKeeper'); if (chkK) chkK.checked = aj.mostrarKeeper !== false;
    const chkS = $('setChkSidebar'); if (chkS) chkS.checked = Boolean(getls(STORAGE_KEYS.sidebar));
    const rTa = $('setRosterTa'); if (rTa) rTa.value = (aj.equipo || AJUSTES_BASE.equipo).join('\n');
    SERVICIOS_BASE.forEach((d, i) => {
      const inp = $(`setSrv${i + 1}`);
      if (inp) inp.value = aj.servicios?.[i]?.trim() || d.nombre;
    });
    const pinB = $('setPinBadge'); if (pinB) pinB.textContent = aj.pinActivo ? 'PIN activo' : 'Acceso libre';
    syncThemeBtns();
    syncPosterBtns();
    syncCloudPill();
  };

  const persistAjustes = async (parche, okMsg) => {
    aj = { ...aj, ...parche };
    const res = await guardarAjustes({
      servicios: Array.isArray(aj.servicios) && aj.servicios.length === 4 ? aj.servicios : SERVICIOS_BASE.map((s) => s.nombre),
      equipo: Array.isArray(aj.equipo) ? aj.equipo.slice(0, 200) : [...AJUSTES_BASE.equipo],
      mostrarKeeper: aj.mostrarKeeper !== false,
      posterTema: ['turnos', 'img1', 'pastel'].includes(aj.posterTema) ? aj.posterTema : 'turnos',
      posterRatio: aj.posterRatio === 'tall' ? 'tall' : 'wide',
      posterTitulo: String(aj.posterTitulo || 'SERVICIO KIDS').slice(0, 60),
      asisTitulo: String(aj.asisTitulo || 'ASISTENCIA 3 - 5 AÑOS').slice(0, 60),
      pinActivo: Boolean(aj.pinActivo),
      pinHash: String(aj.pinHash || '').slice(0, 128)
    });
    syncFormUI();
    Mensaje(res.ok ? okMsg : `${okMsg} (guardado local)`, res.ok ? 'success' : 'warning');
  };

  // Listeners de eventos globales (se limpian al salir)
  const onThemeChange = () => syncThemeBtns();
  const onSyncChange = (e) => syncCloudPill(e.detail);
  window.addEventListener('witema-changed', onThemeChange);
  window.addEventListener('kw:sync', onSyncChange);

  // 1. Horario & Asistencia PNG
  document.querySelectorAll('[data-set-ptheme]').forEach((b) => b.addEventListener('click', () => {
    posterTema = b.getAttribute('data-set-ptheme') || 'turnos';
    syncPosterBtns();
  }));
  document.querySelectorAll('[data-set-pratio]').forEach((b) => b.addEventListener('click', () => {
    posterRatio = b.getAttribute('data-set-pratio') || 'wide';
    syncPosterBtns();
  }));
  $('btnSavePosterCfg')?.addEventListener('click', () => {
    const posterTitulo = $('setPosterTitle')?.value.trim() || 'SERVICIO KIDS';
    const asisTitulo = $('setAttTitle')?.value.trim() || 'ASISTENCIA 3 - 5 AÑOS';
    savels(STORAGE_KEYS.posterPrefs, { theme: posterTema, ratio: posterRatio, title: posterTitulo, attTitle: asisTitulo }, HORAS_PERSIST);
    persistAjustes({ posterTema, posterRatio, posterTitulo, asisTitulo }, 'Formato guardado');
  });

  // 2. Apariencia & Interfaz
  document.querySelectorAll('[data-set-theme]').forEach((b) => b.addEventListener('click', () => {
    aplicarTema(b.getAttribute('data-set-theme') || 'sistema');
    syncThemeBtns();
  }));
  $('setChkSidebar')?.addEventListener('change', (e) => {
    savels(STORAGE_KEYS.sidebar, Boolean(e.target.checked), HORAS_PERSIST);
    document.documentElement.classList.add('kw-anim-side');
    syncSidebarUI();
    window.setTimeout(() => document.documentElement.classList.remove('kw-anim-side'), 220);
  });
  $('setChkKeeper')?.addEventListener('change', (e) => {
    persistAjustes({ mostrarKeeper: Boolean(e.target.checked) }, e.target.checked ? 'KidsKeeper activado' : 'KidsKeeper oculto');
  });

  // 3. Lista maestra del equipo
  $('btnSaveRoster')?.addEventListener('click', () => {
    const raw = $('setRosterTa')?.value || '';
    const list = raw.split(/[\n,;]+/).map((s) => s.trim()).filter(Boolean);
    if (!list.length) { Mensaje('Agrega al menos un nombre', 'warning'); return; }
    const unique = [...new Map(list.map((n) => [norm(n), n])).values()].sort((a, b) => a.localeCompare(b, 'es'));
    persistAjustes({ equipo: unique }, `Equipo actualizado (${unique.length})`);
  });

  // 4. Nombres y horas de turnos
  $('btnSaveServices')?.addEventListener('click', () => {
    const names = SERVICIOS_BASE.map((d, i) => $(`setSrv${i + 1}`)?.value.trim() || d.nombre);
    persistAjustes({ servicios: names }, 'Turnos actualizados');
  });
  $('btnResetServices')?.addEventListener('click', () => {
    persistAjustes({ servicios: SERVICIOS_BASE.map((s) => s.nombre) }, 'Turnos restablecidos');
  });

  // Render inicial 0ms + revalidación nube
  syncFormUI();
  leerAjustes((remoto) => {
    if (!remoto) return;
    aj = { ...aj, ...remoto };
    syncFormUI();
  });

  return () => {
    window.removeEventListener('witema-changed', onThemeChange);
    window.removeEventListener('kw:sync', onSyncChange);
  };
}
