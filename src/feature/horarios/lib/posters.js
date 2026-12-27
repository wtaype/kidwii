// src/feature/horarios/lib/posters.js
// Renderizadores Canvas separados (Poster PNG + Asistencia PNG) + QR lazy (import('qrcode'))
import { Mensaje } from '@widev/mensajes.js';
import { wicopy } from '@widev/copy.js';
import { MESES_ES } from '@semillas';

let _logoImg = null;
let _logoReady = false;
let _qrCanvas = null;
let _qrUrl = '';

const rrect = (ctx, x, y, w, h, r) => {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
};

export function initPosterLogo(onLoad) {
  if (_logoImg) {
    if (_logoReady) onLoad?.();
    return;
  }
  const img = new Image();
  img.onload = () => {
    _logoReady = true;
    onLoad?.();
  };
  img.src = '/repowii/logo.jpg';
  _logoImg = img;
}

/** Carga QRCode bajo demanda solo cuando se usa /horarios (QR apunta a la raíz /). */
export async function initPosterQr(url, onLoad) {
  const target = url || `${location.origin}/`;
  if (_qrCanvas && _qrUrl === target) {
    onLoad?.();
    return;
  }
  try {
    const mod = await import('qrcode');
    const QRCode = mod.default || mod;
    const off = document.createElement('canvas');
    await QRCode.toCanvas(off, target, {
      width: 240,
      margin: 1,
      color: { dark: '#0f172a', light: '#ffffff' }
    });
    _qrCanvas = off;
    _qrUrl = target;
    onLoad?.();
  } catch {}
}

const POSTER_VERSES = [
  '“Dejad a los niños venir a mí, y no se lo impidáis.” — Marcos 10:14',
  '“Instruye al niño en su camino, y aun de viejo no se apartará.” — Proverbios 22:6',
  '“El Señor es mi pastor; nada me faltará.” — Salmo 23:1',
  '“Sé fuerte y valiente; el Señor tu Dios estará contigo.” — Josué 1:9',
  '“Porque de los tales es el reino de los cielos.” — Mateo 19:14',
  '“No nos cansemos de hacer el bien.” — Gálatas 6:9'
];

export function renderPosterCanvas({ canvas, year, month, cols, services, getCell, parsePeople, theme, ratio, title, ageLabel = '3–5 años' }) {
  if (!canvas) return;
  const isTall = ratio === 'tall';
  const W = isTall ? 1080 : 1920;
  const H = isTall ? 1350 : 1080;
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const themes = {
    turnos: {
      bg: '#ffffff', headerBg: '#8ce4ff', satHeaderBg: '#c4b5fd', headerTx: '#0f172a',
      border: '#1e293b', titleTx: '#0f172a', specBg: '#cbd5e1', satCellBg: '#f5f3ff',
      tx: '#0f172a', mut: '#475569', accent: '#0284c7', srv: ['#bae6fd', '#fde68a', '#bbf7d0', '#e9d5ff']
    },
    img1: {
      bg: '#ffffff', headerBg: '#8ce4ff', satHeaderBg: '#c4b5fd', headerTx: '#0f172a',
      border: '#111827', titleTx: '#000000', specBg: '#cbd5e1', satCellBg: '#f5f3ff',
      tx: '#0f172a', mut: '#475569', accent: '#0284c7', srv: ['#ffc107', '#ffc107', '#ffc107', '#ffc107']
    },
    pastel: {
      bg: '#fffdf9', headerBg: '#fbcfe8', satHeaderBg: '#ddd6fe', headerTx: '#1e293b',
      border: '#64748b', titleTx: '#1e293b', specBg: '#e2e8f0', satCellBg: '#f5f3ff',
      tx: '#1e293b', mut: '#64748b', accent: '#0ea5e9', srv: ['#bae6fd', '#fef08a', '#bbf7d0', '#e9d5ff']
    }
  };
  const t = themes[theme] || themes.turnos;
  const fullTitle = `${(title || 'SERVICIO KIDS').trim().toUpperCase()} - ${MESES_ES[month].toUpperCase()}`;

  ctx.fillStyle = t.bg;
  ctx.fillRect(0, 0, W, H);

  const padX = isTall ? 38 : 48;
  const topY = isTall ? 66 : 74;
  const titleSize = isTall ? 50 : 64;
  ctx.font = `800 ${titleSize}px Poppins, sans-serif`;

  const logoSize = _logoReady ? (isTall ? 72 : 82) : 0;
  const logoGap = _logoReady ? (isTall ? 18 : 24) : 0;
  const maxTextW = W - padX * 2 - logoSize - logoGap;
  const measured = Math.min(ctx.measureText(fullTitle).width, maxTextW);
  const startX = W / 2 - (logoSize + logoGap + measured) / 2;

  if (_logoReady && _logoImg) {
    ctx.save();
    rrect(ctx, startX, topY - logoSize / 2, logoSize, logoSize, isTall ? 16 : 18);
    ctx.clip();
    ctx.drawImage(_logoImg, startX, topY - logoSize / 2, logoSize, logoSize);
    ctx.restore();
  }

  const textCenterX = startX + logoSize + logoGap + measured / 2;
  ctx.fillStyle = t.titleTx;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(fullTitle, textCenterX, topY, maxTextW);

  ctx.strokeStyle = t.titleTx;
  ctx.lineWidth = isTall ? 4 : 5;
  ctx.beginPath();
  ctx.moveTo(startX + logoSize + logoGap, topY + titleSize * 0.54);
  ctx.lineTo(startX + logoSize + logoGap + measured, topY + titleSize * 0.54);
  ctx.stroke();

  const tx = padX;
  const ty = isTall ? 156 : 168;
  const qrZoneH = isTall ? 132 : 120;
  const tw = W - padX * 2;
  const th = H - ty - qrZoneH;
  const srvW = isTall ? 200 : 300;
  const dayW = (tw - srvW) / Math.max(cols.length, 1);
  const headH = isTall ? 80 : 88;
  const rowH = (th - headH) / services.length;

  ctx.fillStyle = t.headerBg;
  ctx.fillRect(tx, ty, srvW, headH);
  ctx.fillStyle = t.headerTx;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `800 ${isTall ? 20 : 25}px Poppins, sans-serif`;
  if (isTall) {
    ctx.fillText('Servicio /', tx + srvW / 2, ty + headH / 2 - 12);
    ctx.fillText('Servidores', tx + srvW / 2, ty + headH / 2 + 14);
  } else {
    ctx.fillText('Servicio / Servidores', tx + srvW / 2, ty + headH / 2);
  }

  cols.forEach((c, idx) => {
    const cx = tx + srvW + idx * dayW;
    ctx.fillStyle = c.isSat ? t.satHeaderBg : t.headerBg;
    ctx.fillRect(cx, ty, dayW, headH);
    ctx.fillStyle = t.headerTx;
    if (c.isSat) {
      ctx.font = `800 ${isTall ? 30 : 36}px Poppins, sans-serif`;
      ctx.fillText(String(c.day), cx + dayW / 2, ty + headH / 2 - 12);
      ctx.font = `700 ${isTall ? 14 : 16}px Poppins, sans-serif`;
      ctx.fillText('SÁBADO', cx + dayW / 2, ty + headH / 2 + 20);
    } else {
      ctx.font = `800 ${isTall ? 36 : 44}px Poppins, sans-serif`;
      ctx.fillText(String(c.day), cx + dayW / 2, ty + headH / 2);
    }
  });

  services.forEach((srv, rIdx) => {
    const ry = ty + headH + rIdx * rowH;
    ctx.fillStyle = t.srv[rIdx % t.srv.length];
    ctx.fillRect(tx, ry, srvW, rowH);
    ctx.fillStyle = t.tx;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    const hasNight = /\(noche\)/i.test(srv.nombre);
    const mainLbl = srv.nombre.replace(/\s*\(noche\)/i, '');
    ctx.font = `800 ${isTall ? 24 : 32}px Poppins, sans-serif`;
    ctx.fillText(mainLbl, tx + 22, ry + rowH / 2 + (hasNight ? (isTall ? -15 : -19) : 0), srvW - 34);
    if (hasNight) {
      ctx.font = `700 ${isTall ? 20 : 27}px Poppins, sans-serif`;
      ctx.fillText('(noche)', tx + 22, ry + rowH / 2 + (isTall ? 15 : 19), srvW - 34);
    }

    cols.forEach((c, cIdx) => {
      const cx = tx + srvW + cIdx * dayW;
      const cell = getCell(c.iso, srv.id);
      if (cell.especial) {
        ctx.fillStyle = t.specBg;
        ctx.fillRect(cx, ry, dayW, rowH);
        const bw = isTall ? 72 : 84;
        const bh = isTall ? 20 : 23;
        ctx.save();
        rrect(ctx, cx + dayW - bw - 10, ry + 10, bw, bh, bh / 2);
        ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
        ctx.fill();
        ctx.restore();
        ctx.fillStyle = '#ffffff';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = `700 ${isTall ? 10 : 12}px Poppins, sans-serif`;
        ctx.fillText('ESPECIAL', cx + dayW - bw / 2 - 10, ry + 10 + bh / 2 + 0.5);
      } else if (c.isSat) {
        ctx.fillStyle = t.satCellBg;
        ctx.fillRect(cx, ry, dayW, rowH);
      }

      const people = parsePeople(cell.texto);
      if (!people.length) {
        ctx.fillStyle = 'rgba(100, 116, 139, 0.35)';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = `600 ${isTall ? 26 : 32}px Poppins, sans-serif`;
        ctx.fillText('—', cx + dayW / 2, ry + rowH / 2);
        return;
      }

      const maxLines = people.length;
      const baseFont = isTall ? 22 : 27;
      const colScale = cols.length > 5 ? 0.78 : cols.length > 4 ? 0.88 : 1;
      const padV = maxLines >= 5 ? 14 : 18;
      const availH = rowH - padV * 2;
      const lineH = Math.min((isTall ? 31 : 35) * colScale, availH / maxLines);
      const fSize = Math.max(13, Math.round(Math.min(baseFont * colScale, lineH * 0.80)));

      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      people.forEach((p, pi) => {
        const py = ry + padV + pi * lineH;
        if (py > ry + rowH - 14) return;
        const label = p.isLeader ? `${p.name} (${p.role || 'Maestra'})` : p.name;
        if (p.isLeader) {
          ctx.fillStyle = t.accent;
          ctx.beginPath();
          ctx.arc(cx + 18, py + fSize * 0.56, isTall ? 4 : 4.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = t.tx;
          ctx.font = `700 ${fSize}px Poppins, sans-serif`;
          ctx.fillText(label, cx + 28, py, dayW - 38);
        } else {
          ctx.fillStyle = t.tx;
          ctx.font = `400 ${fSize}px Poppins, sans-serif`;
          ctx.fillText(label, cx + 16, py, dayW - 26);
        }
      });
    });
  });

  ctx.strokeStyle = t.border;
  ctx.lineWidth = isTall ? 2.5 : 3;
  ctx.strokeRect(tx, ty, tw, th);
  ctx.beginPath();
  ctx.moveTo(tx, ty + headH);
  ctx.lineTo(tx + tw, ty + headH);
  for (let r = 1; r < services.length; r++) {
    const ry = ty + headH + r * rowH;
    ctx.moveTo(tx, ry);
    ctx.lineTo(tx + tw, ry);
  }
  ctx.moveTo(tx + srvW, ty);
  ctx.lineTo(tx + srvW, ty + th);
  for (let c = 1; c < cols.length; c++) {
    const cx = tx + srvW + c * dayW;
    ctx.moveTo(cx, ty);
    ctx.lineTo(cx, ty + th);
  }
  ctx.stroke();

  const qrSize = isTall ? 88 : 80;
  const qrX = tx + tw - qrSize - 6;
  const qrY = ty + th + (qrZoneH - qrSize) / 2;
  const qrCenterY = qrY + qrSize / 2;
  const maxFootW = Math.max(200, qrX - 240 - tx);

  // Pie de página en 2 líneas: info útil + frase bíblica (Marcos 10:14 en Diciembre)
  const verseIdx = month === 11 ? 0 : (month % POSTER_VERSES.length);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#334155';
  ctx.font = `700 ${isTall ? 18 : 21}px Poppins, sans-serif`;
  ctx.fillText(`${MESES_ES[month]} ${year}  ·  Servidores ${ageLabel}  ·  Horarios sujetos a coordinación`, tx, qrCenterY - 15, maxFootW);
  ctx.fillStyle = t.mut;
  ctx.font = `italic 500 ${isTall ? 15 : 18}px Poppins, sans-serif`;
  ctx.fillText(POSTER_VERSES[verseIdx], tx, qrCenterY + 15, maxFootW);

  ctx.textAlign = 'right';
  ctx.fillStyle = t.tx;
  ctx.font = `700 ${isTall ? 17 : 18}px Poppins, sans-serif`;
  ctx.fillText('Ver horario en vivo', qrX - 18, qrCenterY - 11);
  ctx.fillStyle = t.mut;
  ctx.font = `500 ${isTall ? 14 : 16}px Poppins, sans-serif`;
  ctx.fillText('Escanea el código QR', qrX - 18, qrCenterY + 12);

  if (_qrCanvas) {
    ctx.save();
    rrect(ctx, qrX - 4, qrY - 4, qrSize + 8, qrSize + 8, 14);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 2;
    ctx.stroke();
    rrect(ctx, qrX, qrY, qrSize, qrSize, 10);
    ctx.clip();
    ctx.drawImage(_qrCanvas, qrX, qrY, qrSize, qrSize);
    ctx.restore();
  }
}

export function renderAttendanceCanvas({ canvas, snap, title, year, month }) {
  if (!canvas) return;
  const W = 1200;
  const H = 800;
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const bgGrad = ctx.createLinearGradient(0, 0, W, H);
  bgGrad.addColorStop(0, '#f0f9ff');
  bgGrad.addColorStop(0.55, '#ffffff');
  bgGrad.addColorStop(1, '#f0fdf4');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, W, H);

  const pad = 28;
  ctx.save();
  rrect(ctx, pad, pad, W - pad * 2, H - pad * 2, 26);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.restore();

  ctx.save();
  rrect(ctx, pad, pad, W - pad * 2, 12, 6);
  const topGrad = ctx.createLinearGradient(pad, 0, W - pad, 0);
  topGrad.addColorStop(0, '#16a34a');
  topGrad.addColorStop(0.5, '#0ea5e9');
  topGrad.addColorStop(1, '#8b5cf6');
  ctx.fillStyle = topGrad;
  ctx.fill();
  ctx.restore();

  const hx = pad + 34;
  const hy = pad + 34;
  const logoS = 74;
  if (_logoReady && _logoImg) {
    ctx.save();
    rrect(ctx, hx, hy, logoS, logoS, 16);
    ctx.clip();
    ctx.drawImage(_logoImg, hx, hy, logoS, logoS);
    ctx.restore();
  }

  const tx = hx + (_logoReady ? logoS + 20 : 0);
  const attTitle = (title || 'ASISTENCIA 3 - 5 AÑOS').trim().toUpperCase();
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#0f172a';
  ctx.font = '800 34px Poppins, sans-serif';
  ctx.fillText(`${attTitle} · ${snap.label.toUpperCase()}`, tx, hy + 6, W - pad - 240 - tx);
  ctx.fillStyle = '#64748b';
  ctx.font = '600 20px Poppins, sans-serif';
  ctx.fillText(snap.isAll ? 'Resumen acumulado del mes' : `${MESES_ES[month]} ${year}  ·  Registro del servicio`, tx, hy + 48);

  const pctColor = snap.pct >= 75 ? '#16a34a' : snap.pct >= 50 ? '#d97706' : '#ef4444';
  const pctBg = snap.pct >= 75 ? '#dcfce7' : snap.pct >= 50 ? '#fef3c7' : '#fee2e2';
  const pillW = 166;
  const pillH = 74;
  const pillX = W - pad - 34 - pillW;
  ctx.save();
  rrect(ctx, pillX, hy, pillW, pillH, 18);
  ctx.fillStyle = pctBg;
  ctx.fill();
  ctx.strokeStyle = pctColor;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = pctColor;
  ctx.font = '800 34px Poppins, sans-serif';
  ctx.fillText(`${snap.pct}%`, pillX + pillW / 2, hy + 28);
  ctx.font = '700 13px Poppins, sans-serif';
  ctx.fillText('ASISTENCIA', pillX + pillW / 2, hy + 56);

  const barX = pad + 34;
  const barY = hy + 94;
  const barW = W - (pad + 34) * 2;
  const barH = 14;
  ctx.save();
  rrect(ctx, barX, barY, barW, barH, 7);
  ctx.fillStyle = '#e2e8f0';
  ctx.fill();
  if (snap.pct > 0) {
    rrect(ctx, barX, barY, Math.max(barH, (barW * snap.pct) / 100), barH, 7);
    const pGrad = ctx.createLinearGradient(barX, 0, barX + barW, 0);
    pGrad.addColorStop(0, '#16a34a');
    pGrad.addColorStop(1, '#0ea5e9');
    ctx.fillStyle = pGrad;
    ctx.fill();
  }
  ctx.restore();

  const colY = barY + 34;
  const colGap = 24;
  const colW = (barW - colGap) / 2;
  const colH = H - pad - 68 - colY;

  const drawList = (cx, label, items, accent, bg, brd, emptyTxt, emptyCol) => {
    ctx.save();
    rrect(ctx, cx, colY, colW, colH, 20);
    ctx.fillStyle = bg;
    ctx.fill();
    ctx.strokeStyle = brd;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();

    ctx.save();
    rrect(ctx, cx + 18, colY, colW - 36, 6, 3);
    ctx.fillStyle = accent;
    ctx.fill();
    ctx.restore();

    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.arc(cx + 34, colY + 42, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#0f172a';
    ctx.font = '800 28px Poppins, sans-serif';
    ctx.fillText(label, cx + 56, colY + 42);

    const bW = 58;
    const bH = 34;
    const bX = cx + colW - 24 - bW;
    ctx.save();
    rrect(ctx, bX, colY + 25, bW, bH, 17);
    ctx.fillStyle = accent;
    ctx.fill();
    ctx.restore();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 21px Poppins, sans-serif';
    ctx.fillText(String(items.length), bX + bW / 2, colY + 43);

    ctx.strokeStyle = brd;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(cx + 22, colY + 72);
    ctx.lineTo(cx + colW - 22, colY + 72);
    ctx.stroke();

    if (!items.length) {
      ctx.textAlign = 'center';
      ctx.fillStyle = emptyCol;
      ctx.font = '600 24px Poppins, sans-serif';
      ctx.fillText(emptyTxt, cx + colW / 2, colY + 72 + (colH - 72) / 2);
      return;
    }

    const areaY = colY + 92;
    const areaH = colH - 110;
    const subCols = items.length > 18 ? 3 : items.length > 9 ? 2 : 1;
    const perCol = Math.ceil(items.length / subCols);
    const fSize = subCols === 3 ? 16 : subCols === 2 ? 20 : 25;
    const lineH = Math.min(subCols === 1 ? 42 : subCols === 2 ? 36 : 30, Math.max(24, areaH / Math.max(perCol, 1)));
    const subW = (colW - 44) / subCols;
    const maxShow = Math.max(1, Math.floor(areaH / lineH)) * subCols;
    const shown = items.slice(0, maxShow);
    const extra = items.length - shown.length;

    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    shown.forEach((name, idx) => {
      const sc = Math.floor(idx / perCol);
      const sr = idx % perCol;
      const ix = cx + 26 + sc * subW;
      const iy = areaY + sr * lineH + lineH / 2;
      if (iy > colY + colH - 22) return;
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.arc(ix + 5, iy, subCols === 1 ? 5 : 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#0f172a';
      ctx.font = `600 ${fSize}px Poppins, sans-serif`;
      const lbl = idx === shown.length - 1 && extra > 0 ? `+${extra + 1} más...` : name;
      ctx.fillText(lbl, ix + 17, iy + 1, subW - 22);
    });
  };

  drawList(barX, 'Presentes', snap.pList, '#16a34a', '#f0fdf4', '#86efac', 'Sin registros todavía', '#64748b');
  drawList(barX + colW + colGap, 'Ausentes', snap.aList, '#ef4444', '#fef2f2', '#fca5a5', '¡Todos presentes!', '#16a34a');

  const footY = H - pad - 34;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#475569';
  ctx.font = '600 18px Poppins, sans-serif';
  ctx.fillText(
    `${snap.pList.length} ${snap.pList.length === 1 ? 'presente' : 'presentes'}  ·  ${snap.aList.length} ${snap.aList.length === 1 ? 'ausente' : 'ausentes'}  ·  Total: ${snap.total}`,
    barX,
    footY
  );
  ctx.textAlign = 'right';
  ctx.fillStyle = '#94a3b8';
  ctx.font = '600 17px Poppins, sans-serif';
  ctx.fillText(`${MESES_ES[month]} ${year}`, W - pad - 34, footY);
}

export function copyCanvasPng(canvas, okMsg) {
  if (!canvas || !navigator.clipboard?.write || typeof ClipboardItem === 'undefined') {
    Mensaje('Usa Descargar en este navegador', 'warning');
    return;
  }
  canvas.toBlob(async (blob) => {
    if (!blob) return;
    try {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      Mensaje(okMsg, 'success');
    } catch {
      Mensaje('No se pudo copiar la imagen', 'warning');
    }
  }, 'image/png');
}

export function downloadCanvasPng(canvas, fileName, okMsg) {
  if (!canvas) return;
  const a = document.createElement('a');
  a.download = fileName;
  a.href = canvas.toDataURL('image/png');
  a.click();
  Mensaje(okMsg, 'success');
}

export function shareCanvasPng({ canvas, fileName, title = '', text, btn, copiedMsg = 'Imagen copiada al portapapeles' }) {
  if (!canvas) {
    wicopy(text, btn, '¡Copiado!');
    return;
  }
  canvas.toBlob(async (blob) => {
    if (blob && navigator.share) {
      const file = new File([blob], fileName, { type: 'image/png' });
      const canFiles = typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] });
      const payload = { ...(title ? { title } : {}), text };
      try {
        if (canFiles) await navigator.share({ ...payload, files: [file] });
        else await navigator.share(payload);
        return;
      } catch (err) {
        if (err?.name === 'AbortError') return;
      }
    }
    if (blob && navigator.clipboard?.write && typeof ClipboardItem !== 'undefined') {
      try {
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
        Mensaje(copiedMsg, 'success');
        return;
      } catch {}
    }
    wicopy(text, btn, '¡Texto copiado!');
    Mensaje('Mensaje copiado para compartir', 'success');
  }, 'image/png');
}
