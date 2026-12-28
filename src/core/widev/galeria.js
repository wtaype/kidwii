// src/core/widev/galeria.js
// wiGaleria v2.2 — Visor de Imágenes estilo Picasa autocontenido y responsivo
// Inyección dinámica de CSS adaptado de workwii-web con animaciones de rebote (pop) y soporte táctil

import { abrirModal } from './modales.js';

// Variables del estado
let _built = false;
let _modal = null;
let _imgEl = null;
let _captionEl = null;
let _counterEl = null;
let _stripEl = null;
let _zoomLblEl = null;
let _actionsEl = null;
let _captionRowEl = null;

let _galeria = [];
let _idx = 0;
let _zoomLevel = 1;

const ZOOM_MIN = 1;
const ZOOM_MAX = 5;
const ZOOM_STEP = 0.5;

let _isDragging = false;
let _isPinching = false;
let _wasPinching = false;
let _pinchStartDist = 0;
let _pinchStartZoom = 1;
let _dragStartX = 0;
let _dragStartY = 0;
let _panX = 0;
let _panY = 0;
let _touchStartX = 0;

function clampPan() {
  if (!_imgEl || _zoomLevel <= 1.01) {
    _panX = 0;
    _panY = 0;
    return;
  }
  const rect = _imgEl.getBoundingClientRect();
  const baseW = rect.width / _zoomLevel || _imgEl.offsetWidth || 0;
  const baseH = rect.height / _zoomLevel || _imgEl.offsetHeight || 0;
  const stage = _modal?.querySelector('.wim_stage');
  const sw = stage?.clientWidth || window.innerWidth;
  const sh = stage?.clientHeight || window.innerHeight;
  const maxX = Math.max(0, (baseW * _zoomLevel - sw * 0.85) / 2);
  const maxY = Math.max(0, (baseH * _zoomLevel - sh * 0.72) / 2);
  _panX = Math.min(maxX, Math.max(-maxX, _panX));
  _panY = Math.min(maxY, Math.max(-maxY, _panY));
}

function updateTransform() {
  if (!_imgEl) return;
  if (_zoomLevel > 1.02) {
    clampPan();
    _imgEl.style.transform = `translate3d(${_panX.toFixed(1)}px, ${_panY.toFixed(1)}px, 0) scale(${_zoomLevel.toFixed(3)})`;
  } else {
    _panX = 0;
    _panY = 0;
    _imgEl.style.transform = '';
  }
  if (_zoomLblEl) _zoomLblEl.textContent = `${Math.round(_zoomLevel * 100)}%`;
}

function applyZoom(level, focalX = null, focalY = null) {
  const prevZoom = _zoomLevel;
  _zoomLevel = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, level));
  if (_zoomLevel > 1.02 && focalX !== null && focalY !== null && _imgEl) {
    const rect = _imgEl.getBoundingClientRect();
    const cx = rect.left + rect.width / 2 - _panX;
    const cy = rect.top + rect.height / 2 - _panY;
    const ratio = _zoomLevel / Math.max(prevZoom, 1);
    _panX = (_panX - (focalX - cx)) * ratio + (focalX - cx);
    _panY = (_panY - (focalY - cy)) * ratio + (focalY - cy);
  }
  _imgEl?.classList.toggle('wim_zoomed', _zoomLevel > 1.02);
  if (_zoomLevel <= 1.02) {
    _panX = 0;
    _panY = 0;
  }
  updateTransform();
}

function resetZoom() {
  _zoomLevel = 1;
  _panX = 0;
  _panY = 0;
  if (_imgEl) {
    _imgEl.classList.remove('wim_zoomed', 'wim_dragging');
    _imgEl.style.transform = '';
  }
  if (_zoomLblEl) _zoomLblEl.textContent = '100%';
}

function buildStrip() {
  if (!_stripEl) return;
  _stripEl.innerHTML = '';
  _galeria.forEach((item, i) => {
    const thumb = document.createElement('img');
    thumb.className = 'wim_thumb';
    thumb.src = item.src;
    thumb.alt = item.alt;
    thumb.dataset.idx = String(i);
    thumb.addEventListener('click', (e) => {
      e.stopPropagation();
      gotoImage(i);
    });
    _stripEl.appendChild(thumb);
  });
}

function gotoImage(idx) {
  const total = _galeria.length;
  if (total === 0) return;
  _idx = ((idx % total) + total) % total;
  resetZoom();

  _imgEl.style.opacity = '0';
  setTimeout(() => {
    const item = _galeria[_idx];
    if (item && _imgEl) {
      _imgEl.src = item.src;
      _imgEl.alt = item.alt;
      _captionEl.textContent = item.alt || '';
      _counterEl.textContent = total > 1 ? `${_idx + 1} / ${total}` : '';
      _imgEl.style.opacity = '1';
    }
  }, 110);

  if (_stripEl) {
    _stripEl.querySelectorAll('.wim_thumb').forEach((t, i) => t.classList.toggle('active', i === _idx));
    const active = _stripEl.querySelector('.wim_thumb.active');
    if (active) active.scrollIntoView({ inline: 'center', behavior: 'smooth', block: 'nearest' });
  }
}

function buildModal() {
  if (_built && _modal) {
    if (!_modal.isConnected) document.body.appendChild(_modal);
    return;
  }
  _built = true;

  _modal = document.createElement('div');
  _modal.id = 'wi_img_modal';
  _modal.className = 'wiModal';
  _modal.innerHTML = `
    <div class="modalBody wim_body">
      <button class="wim_close modalX" aria-label="Cerrar galería"><i class="fas fa-xmark"></i></button>
      <div class="wim_stage">
        <button class="wim_prev" aria-label="Imagen anterior"><i class="fas fa-chevron-left"></i></button>
        <div class="wim_img_wrap">
          <img class="wim_img" src="" alt="" draggable="false" />
        </div>
        <button class="wim_next" aria-label="Imagen siguiente"><i class="fas fa-chevron-right"></i></button>
      </div>
      <div class="wim_actions_bar is-hidden" role="group" aria-label="Acciones de imagen"></div>
      <div class="wim_zoom_bar" role="group" aria-label="Controles de zoom">
        <button type="button" class="wim_zbtn" data-wim-zoom="out" aria-label="Alejar"><i class="fas fa-minus"></i></button>
        <button type="button" class="wim_zbtn wim_zlbl" data-wim-zoom="reset" aria-label="Restablecer zoom">100%</button>
        <button type="button" class="wim_zbtn" data-wim-zoom="in" aria-label="Acercar"><i class="fas fa-plus"></i></button>
      </div>
      <div class="wim_caption_row">
        <p class="wim_caption"></p>
        <span class="wim_counter"></span>
      </div>
      <div class="wim_strip"></div>
    </div>
  `;
  document.body.appendChild(_modal);

  _imgEl = _modal.querySelector('.wim_img');
  _captionEl = _modal.querySelector('.wim_caption');
  _counterEl = _modal.querySelector('.wim_counter');
  _stripEl = _modal.querySelector('.wim_strip');
  _zoomLblEl = _modal.querySelector('.wim_zlbl');
  _actionsEl = _modal.querySelector('.wim_actions_bar');
  _captionRowEl = _modal.querySelector('.wim_caption_row');

  _modal.querySelectorAll('[data-wim-zoom]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const act = btn.getAttribute('data-wim-zoom');
      if (act === 'in') applyZoom(_zoomLevel + ZOOM_STEP);
      else if (act === 'out') applyZoom(_zoomLevel - ZOOM_STEP);
      else resetZoom();
    });
  });

  // Flechas
  _modal.querySelector('.wim_prev').addEventListener('click', (e) => {
    e.stopPropagation();
    gotoImage(_idx - 1);
  });
  _modal.querySelector('.wim_next').addEventListener('click', (e) => {
    e.stopPropagation();
    gotoImage(_idx + 1);
  });

  // Pan dragging
  let dragThresholdPassed = false;

  _imgEl.addEventListener('mousedown', (e) => {
    if (Math.abs(_zoomLevel - 1) <= 0.02) return;
    e.preventDefault();
    _isDragging = true;
    dragThresholdPassed = false;
    _dragStartX = e.clientX - _panX;
    _dragStartY = e.clientY - _panY;
    _imgEl.classList.add('wim_dragging');
  });

  _modal.addEventListener('mousemove', (e) => {
    if (!_isDragging) return;
    e.preventDefault();
    const nx = e.clientX - _dragStartX;
    const ny = e.clientY - _dragStartY;
    if (Math.abs(nx - _panX) > 4 || Math.abs(ny - _panY) > 4) {
      dragThresholdPassed = true;
    }
    _panX = nx;
    _panY = ny;
    updateTransform();
  });

  const stopDrag = () => {
    if (!_isDragging) return;
    _isDragging = false;
    _imgEl.classList.remove('wim_dragging');
  };

  _modal.addEventListener('mouseup', stopDrag);
  _modal.addEventListener('mouseleave', stopDrag);

  const stage = _modal.querySelector('.wim_stage');
  const getTouchDist = (t) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);

  // Soporte móvil pro: pellizco con 2 dedos (pinch-to-zoom 1x–5x) + arrastre con 1 dedo + límites
  stage.addEventListener('touchstart', (e) => {
    if (e.touches.length === 2) {
      _isPinching = true;
      _wasPinching = true;
      _isDragging = false;
      _pinchStartDist = Math.max(1, getTouchDist(e.touches));
      _pinchStartZoom = _zoomLevel;
      _imgEl.classList.add('wim_dragging');
      return;
    }
    if (e.touches.length === 1) {
      _wasPinching = false;
      _touchStartX = e.touches[0].clientX;
      if (_zoomLevel > 1.02) {
        _isDragging = true;
        dragThresholdPassed = false;
        _dragStartX = e.touches[0].clientX - _panX;
        _dragStartY = e.touches[0].clientY - _panY;
        _imgEl.classList.add('wim_dragging');
      }
    }
  }, { passive: true });

  stage.addEventListener('touchmove', (e) => {
    if (_isPinching && e.touches.length === 2) {
      e.preventDefault();
      const dist = getTouchDist(e.touches);
      const midX = (e.touches[0].clientX + e.touches[1].clientX) / 2;
      const midY = (e.touches[0].clientY + e.touches[1].clientY) / 2;
      applyZoom(_pinchStartZoom * (dist / _pinchStartDist), midX, midY);
      return;
    }
    if (_isDragging && e.touches.length === 1) {
      e.preventDefault();
      const nx = e.touches[0].clientX - _dragStartX;
      const ny = e.touches[0].clientY - _dragStartY;
      if (Math.abs(nx - _panX) > 4 || Math.abs(ny - _panY) > 4) {
        dragThresholdPassed = true;
      }
      _panX = nx;
      _panY = ny;
      updateTransform();
    }
  }, { passive: false });

  stage.addEventListener('touchend', (e) => {
    if (e.touches.length === 1 && _isPinching) {
      // Transición suave de 2 dedos -> 1 dedo sin salto
      _isPinching = false;
      if (_zoomLevel > 1.02) {
        _isDragging = true;
        _dragStartX = e.touches[0].clientX - _panX;
        _dragStartY = e.touches[0].clientY - _panY;
      }
      return;
    }
    if (e.touches.length === 0) {
      const fuePinch = _wasPinching;
      _isPinching = false;
      stopDrag();
      if (!fuePinch && _zoomLevel <= 1.02 && e.changedTouches.length === 1) {
        const dx = e.changedTouches[0].clientX - _touchStartX;
        if (Math.abs(dx) > 55 && _galeria.length > 1) {
          gotoImage(dx < 0 ? _idx + 1 : _idx - 1);
        }
      }
    }
  }, { passive: true });

  // Click zoom centrado en el punto tocado (1x -> 2.4x -> 4x -> 1x)
  _imgEl.addEventListener('click', (e) => {
    e.stopPropagation();
    if (dragThresholdPassed || _wasPinching) {
      dragThresholdPassed = false;
      _wasPinching = false;
      return;
    }
    if (_zoomLevel < 1.3) applyZoom(2.4, e.clientX, e.clientY);
    else if (_zoomLevel < 3.2) applyZoom(4.0, e.clientX, e.clientY);
    else resetZoom();
  });

  // Mouse wheel zoom centrado en el cursor
  window.addEventListener('wheel', (e) => {
    if (!_modal || !_modal.classList.contains('active')) return;
    if (!stage || !stage.contains(e.target)) return;
    e.preventDefault();
    applyZoom(_zoomLevel + (e.deltaY < 0 ? ZOOM_STEP : -ZOOM_STEP), e.clientX, e.clientY);
  }, { passive: false });

  // Key listeners
  document.addEventListener('keydown', (e) => {
    if (!_modal || !_modal.classList.contains('active')) return;
    if (e.key === 'ArrowLeft') {
      gotoImage(_idx - 1);
    } else if (e.key === 'ArrowRight') {
      gotoImage(_idx + 1);
    } else if (e.key === '+' || e.key === '=') {
      e.preventDefault();
      applyZoom(_zoomLevel + ZOOM_STEP);
    } else if (e.key === '-') {
      e.preventDefault();
      applyZoom(_zoomLevel - ZOOM_STEP);
    } else if (e.key === '0') {
      e.preventDefault();
      resetZoom();
    }
  });

  // Mutación Observer para capturar el cierre del modal desde modales.js
  const obs = new MutationObserver(() => {
    if (!_modal.classList.contains('active')) {
      resetZoom();
    }
  });
  obs.observe(_modal, { attributes: true, attributeFilter: ['class'] });
}

export function abrirGaleria(clickedImg, selector, altFallback, opts = {}) {
  buildModal();

  if (_actionsEl && _captionRowEl) {
    const acciones = Array.isArray(opts?.acciones) ? opts.acciones : [];
    _actionsEl.innerHTML = '';
    if (acciones.length) {
      acciones.forEach((act) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = `wim_abtn${act.cls ? ` ${act.cls}` : ''}`;
        if (act.title) {
          b.title = act.title;
          b.setAttribute('aria-label', act.title);
        }
        b.innerHTML = act.iconHtml || '';
        b.addEventListener('click', (e) => {
          e.stopPropagation();
          act.onClick?.(e);
        });
        _actionsEl.appendChild(b);
      });
      _actionsEl.classList.remove('is-hidden');
      _captionRowEl.classList.add('is-hidden');
    } else {
      _actionsEl.classList.add('is-hidden');
      _captionRowEl.classList.remove('is-hidden');
    }
  }

  _galeria = [];
  const images = Array.from(document.querySelectorAll(selector))
    .filter(img => {
      return !img.classList.contains('cr_chat_header_avatar') && 
             !img.classList.contains('cr_typing_dot') && 
             img.offsetParent !== null;
    });

  images.forEach(img => {
    const src = img.dataset.src || img.getAttribute('src') || img.src || '';
    if (src) {
      _galeria.push({
        src,
        alt: img.alt || img.getAttribute('title') || altFallback
      });
    }
  });

  const startIdx = images.indexOf(clickedImg);
  _idx = startIdx >= 0 ? startIdx : 0;

  _modal.querySelector('.wim_body').classList.toggle('wim_solo', _galeria.length <= 1);
  buildStrip();
  gotoImage(_idx);
  abrirModal('wi_img_modal');
}

/**
 * Registra clics y monta la galería en imágenes con selectores dinámicos.
 * 
 * @param {string} selector - Selector CSS para identificar las imágenes de la galería.
 * @param {Object} opts
 * @param {string} opts.altFallback - Alt por defecto si la imagen no tiene alt.
 */
export function wiGaleria(selector, opts = {}) {
  const { altFallback = 'Imagen' } = opts;

  const marcarCliqueables = () => {
    document.querySelectorAll(selector).forEach(img => {
      if (!img.classList.contains('cr_chat_header_avatar') && !img.classList.contains('wi_img_clickable')) {
        img.classList.add('wi_img_clickable');
      }
    });
  };

  marcarCliqueables();

  // Escucha delegada en clics
  const clickHandler = (e) => {
    const img = e.target.closest(selector);
    if (img && !img.classList.contains('cr_chat_header_avatar') && !img.classList.contains('cr_typing_dot')) {
      e.preventDefault();
      abrirGaleria(img, selector, altFallback);
    }
  };

  document.addEventListener('click', clickHandler);

  // Escuchar mutaciones dinámicas para marcar nuevas imágenes como cliqueables
  const obs = new MutationObserver(() => marcarCliqueables());
  obs.observe(document.body, { childList: true, subtree: true });

  return {
    destroy: () => {
      document.removeEventListener('click', clickHandler);
      obs.disconnect();
    }
  };
}
