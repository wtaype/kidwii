// src/feature/juegos/juegos.js
// Juegos bíblicos, versículo, ¿Quién soy?, cronómetro, rompe hielo y banco (0 lecturas Firestore)
import { Mensaje } from '@widev/mensajes.js';
import { getls, savels } from '@widev/storage.js';
import { STORAGE_KEYS, HORAS_PERSIST } from '@semillas';
import { suscribirLikes, toggleLikeGlobal, getLikeCount, hasLiked } from '@servicios/likes.js';
import {
  DIFF_LBL,
  AGE_DIFF_LBL,
  ICE_LBL,
  ICE_ICO,
  TRIVIA_BANK,
  CHARACTER_BANK,
  ICEBREAKERS,
  VERSES
} from '@semillas/juegos.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m] || m));
const norm = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
const RING_LEN = 2 * Math.PI * 68;
const LETTERS = ['A', 'B', 'C', 'D'];

const paintLikeBtn = (btn, key, pop = false) => {
  if (!btn || !key) return;
  const liked = hasLiked(key);
  const count = getLikeCount(key);
  btn.classList.toggle('is-liked', liked);
  btn.setAttribute('aria-pressed', String(liked));
  btn.dataset.likeKey = key;
  const ico = btn.querySelector('i');
  if (ico) ico.className = `fa-${liked ? 'solid' : 'regular'} fa-heart`;
  const sp = btn.querySelector('span');
  if (sp) sp.textContent = String(count);
  if (pop) {
    btn.classList.remove('is-pop');
    void btn.offsetWidth;
    btn.classList.add('is-pop');
  }
};

export function init() {
  // ── Modal Presentación en grande (usa kw:escape global) ───────────────────
  let gpLikeKey = '';
  const openPresent = (tag, mainText, extraHtml, answerText, likeKey) => {
    const ov = $('gamePresentOverlay');
    if (!ov) return;
    const tEl = $('gpTag'); if (tEl) tEl.textContent = tag;
    const mEl = $('gpMainText'); if (mEl) mEl.textContent = mainText;
    const eEl = $('gpExtra'); if (eEl) eEl.innerHTML = extraHtml;
    const aEl = $('gpAnsBox');
    if (aEl) { aEl.textContent = answerText; aEl.classList.add('is-hidden'); }
    $('btnGpReveal')?.classList.toggle('is-hidden', !answerText);
    gpLikeKey = likeKey || '';
    paintLikeBtn($('btnGpLike'), gpLikeKey);
    ov.classList.remove('is-hidden');
  };
  const closePresent = () => $('gamePresentOverlay')?.classList.add('is-hidden');
  const onEsc = () => closePresent();

  $('btnGpClose')?.addEventListener('click', closePresent);
  $('btnGpDone')?.addEventListener('click', closePresent);
  $('btnGpReveal')?.addEventListener('click', () => $('gpAnsBox')?.classList.remove('is-hidden'));
  $('btnGpLike')?.addEventListener('click', () => {
    if (!gpLikeKey) return;
    toggleLikeGlobal(gpLikeKey);
    paintLikeBtn($('btnGpLike'), gpLikeKey, true);
  });
  $('gamePresentOverlay')?.addEventListener('click', (e) => {
    if (e.target === e.currentTarget) closePresent();
  });
  window.addEventListener('kw:escape', onEsc);

  const openIcePresent = (g, prefix = 'Rompe hielo') => {
    const extra = `<div class="kw-clue-item"><strong>Cómo jugar:</strong> ${esc(g.how)}</div>
      <div class="kw-clue-item"><strong>Pregunta para conversar:</strong> ${esc(g.ask)}</div>
      <div class="kw-inline-btns">
        <span class="kw-tag">${ICE_LBL[g.type]}</span>
        <span class="kw-tag">${esc(g.time)}</span>
        <span class="kw-tag">${esc(g.age)}</span>
        <span class="kw-tag">${esc(g.mat)}</span>
      </div>`;
    openPresent(`${prefix} · ${ICE_LBL[g.type]}`, g.title, extra, '', `ice_${g.id}`);
  };

  // ── 1. Trivia Bíblica ─────────────────────────────────────────────────────
  let triviaAge = '3-5';
  let triviaIdx = 0;
  let triviaScore = Number(getls(STORAGE_KEYS.triviaScore) || 0);
  const getCurTrivia = () => {
    const list = TRIVIA_BANK[triviaAge];
    const idx = triviaIdx % list.length;
    return { list, q: list[idx], pos: idx + 1, likeKey: `tr_${triviaAge}_${idx}` };
  };
  const renderTrivia = () => {
    const { list, q, pos, likeKey } = getCurTrivia();
    let locked = false;
    const sc = $('triviaScore'); if (sc) sc.textContent = String(triviaScore);
    const st = $('triviaStep'); if (st) st.textContent = `${AGE_DIFF_LBL[triviaAge]} · Pregunta ${pos} de ${list.length}`;
    const qe = $('triviaQuestion'); if (qe) qe.textContent = q.q;
    paintLikeBtn($('btnTriviaLike'), likeKey);
    const fb = $('triviaFeedback'); fb?.classList.add('is-hidden');
    const nx = $('btnTriviaNext'); nx?.classList.add('is-hidden');
    const op = $('triviaOptions'); if (!op) return;
    op.innerHTML = q.opts.map((o, i) => `<button type="button" class="kw-trivia-opt" data-to="${i}">${esc(o)}</button>`).join('');
    op.querySelectorAll('[data-to]').forEach((btn) => btn.addEventListener('click', () => {
      if (locked) return;
      locked = true;
      const pick = Number(btn.getAttribute('data-to'));
      const ok = pick === q.ans;
      op.querySelectorAll('[data-to]').forEach((b, i) => {
        b.disabled = true;
        if (i === q.ans) b.classList.add('is-right');
        else if (i === pick && !ok) b.classList.add('is-wrong');
      });
      if (ok) {
        triviaScore++;
        savels(STORAGE_KEYS.triviaScore, triviaScore, HORAS_PERSIST);
        if (sc) sc.textContent = String(triviaScore);
      }
      if (fb) {
        fb.classList.remove('is-hidden');
        fb.textContent = ok ? `¡Excelente! (${q.ref})` : `Era "${q.opts[q.ans]}" (${q.ref})`;
      }
      nx?.classList.remove('is-hidden');
    }));
  };
  document.querySelectorAll('[data-trivia-age]').forEach((b) => b.addEventListener('click', () => {
    triviaAge = b.getAttribute('data-trivia-age') || '3-5';
    triviaIdx = 0;
    document.querySelectorAll('[data-trivia-age]').forEach((x) => x.classList.toggle('is-active', x === b));
    renderTrivia();
  }));
  $('btnTriviaNext')?.addEventListener('click', () => { triviaIdx++; renderTrivia(); });
  $('btnTriviaReset')?.addEventListener('click', () => { triviaIdx = 0; renderTrivia(); });
  $('btnTriviaShuffle')?.addEventListener('click', () => {
    triviaIdx = Math.floor(Math.random() * TRIVIA_BANK[triviaAge].length);
    renderTrivia();
  });
  $('btnTriviaLike')?.addEventListener('click', () => {
    const { likeKey } = getCurTrivia();
    toggleLikeGlobal(likeKey);
    paintLikeBtn($('btnTriviaLike'), likeKey, true);
  });
  $('btnTriviaPresent')?.addEventListener('click', () => {
    const { q, likeKey } = getCurTrivia();
    const optsHtml = `<div class="kw-trivia-opts">${q.opts.map((o, i) => `<div class="kw-trivia-opt"><strong>${LETTERS[i]})</strong> ${esc(o)}</div>`).join('')}</div>`;
    openPresent(`Trivia · ${AGE_DIFF_LBL[triviaAge]}`, q.q, optsHtml, `${q.opts[q.ans]} — ${q.ref}`, likeKey);
  });

  // ── 2. Memoriza el Versículo ──────────────────────────────────────────────
  let vIdx = 0;
  let masked = new Set();
  const renderVerse = () => {
    const box = $('verseWords');
    const ref = $('verseRef');
    if (!box || !ref) return;
    const v = VERSES[vIdx];
    box.innerHTML = v.text.split(' ').map((w, i) => `<button type="button" class="kw-word-chip${masked.has(i) ? ' is-masked' : ''}" data-vw="${i}">${esc(w)}</button>`).join('');
    ref.textContent = `— ${v.ref}`;
    paintLikeBtn($('btnVerseLike'), `vr_${vIdx}`);
    box.querySelectorAll('[data-vw]').forEach((b) => b.addEventListener('click', () => {
      const i = Number(b.getAttribute('data-vw'));
      masked.has(i) ? masked.delete(i) : masked.add(i);
      b.classList.toggle('is-masked');
    }));
  };
  $('btnVerseNext')?.addEventListener('click', () => { vIdx = (vIdx + 1) % VERSES.length; masked.clear(); renderVerse(); });
  $('btnVerseLike')?.addEventListener('click', () => {
    const k = `vr_${vIdx}`;
    toggleLikeGlobal(k);
    paintLikeBtn($('btnVerseLike'), k, true);
  });
  $('btnVerseHideSome')?.addEventListener('click', () => {
    const len = VERSES[vIdx].text.split(' ').length;
    masked.clear();
    const target = Math.max(1, Math.round(len * 0.4));
    while (masked.size < target) masked.add(Math.floor(Math.random() * len));
    renderVerse();
  });
  $('btnVerseHideAll')?.addEventListener('click', () => {
    masked = new Set(VERSES[vIdx].text.split(' ').map((_, i) => i));
    renderVerse();
  });
  $('btnVerseShowAll')?.addEventListener('click', () => { masked.clear(); renderVerse(); });

  // ── 3. ¿Quién soy? ────────────────────────────────────────────────────────
  let charDiff = 'all';
  let charIdx = 0;
  let charCluesShown = 1;
  let charRevealed = false;
  const getCharList = () => CHARACTER_BANK.filter((c) => charDiff === 'all' || c.diff === charDiff);
  const charKeyOf = (c) => `ch_${c.name}`;
  const renderChar = () => {
    const list = getCharList();
    const c = list[charIdx % list.length];
    const step = $('charStep'); if (step) step.textContent = `Personaje ${(charIdx % list.length) + 1} de ${list.length}`;
    const badge = $('charDiffBadge');
    if (badge) { badge.textContent = DIFF_LBL[c.diff]; badge.className = `kw-qdiff is-${c.diff}`; }
    paintLikeBtn($('btnCharLike'), charKeyOf(c));
    const clues = $('charClues');
    if (clues) clues.innerHTML = c.clues.slice(0, charCluesShown).map((t, i) => `<div class="kw-clue-item"><strong>Pista ${i + 1}:</strong> ${esc(t)}</div>`).join('');
    const btnClue = $('btnCharClue');
    if (btnClue) btnClue.disabled = charCluesShown >= c.clues.length;
    $('charAnswerBox')?.classList.toggle('is-hidden', !charRevealed);
    const nEl = $('charAnswerName'); if (nEl) nEl.textContent = c.name;
    const rEl = $('charAnswerRef'); if (rEl) rEl.textContent = c.ref;
    const qEl = $('charAnswerQ'); if (qEl) qEl.textContent = `Pregunta: ${c.ask}`;
  };
  document.querySelectorAll('[data-char-diff]').forEach((b) => b.addEventListener('click', () => {
    charDiff = b.getAttribute('data-char-diff') || 'all';
    charIdx = 0; charCluesShown = 1; charRevealed = false;
    document.querySelectorAll('[data-char-diff]').forEach((x) => x.classList.toggle('is-active', x === b));
    renderChar();
  }));
  $('btnCharClue')?.addEventListener('click', () => { charCluesShown = Math.min(3, charCluesShown + 1); renderChar(); });
  $('btnCharReveal')?.addEventListener('click', () => { charRevealed = !charRevealed; renderChar(); });
  $('btnCharPrev')?.addEventListener('click', () => {
    const len = getCharList().length;
    charIdx = (charIdx - 1 + len) % len;
    charCluesShown = 1; charRevealed = false;
    renderChar();
  });
  $('btnCharNext')?.addEventListener('click', () => { charIdx++; charCluesShown = 1; charRevealed = false; renderChar(); });
  $('btnCharShuffle')?.addEventListener('click', () => {
    charIdx = Math.floor(Math.random() * getCharList().length);
    charCluesShown = 1; charRevealed = false;
    renderChar();
  });
  $('btnCharLike')?.addEventListener('click', () => {
    const list = getCharList();
    const k = charKeyOf(list[charIdx % list.length]);
    toggleLikeGlobal(k);
    paintLikeBtn($('btnCharLike'), k, true);
  });
  $('btnCharPresent')?.addEventListener('click', () => {
    const list = getCharList(); const c = list[charIdx % list.length];
    const cluesHtml = c.clues.slice(0, charCluesShown).map((t, i) => `<div class="kw-clue-item"><strong>Pista ${i + 1}:</strong> ${esc(t)}</div>`).join('');
    openPresent(`¿Quién soy? · ${DIFF_LBL[c.diff]}`, 'Adivina el personaje bíblico', cluesHtml, `${c.name} (${c.ref}) — ${c.ask}`, charKeyOf(c));
  });

  // ── 4. Cronómetro de Clase ────────────────────────────────────────────────
  let tTotal = 300;
  let tLeft = 300;
  let tId = null;
  let tLbl = 'Dinámica';
  const stopT = () => { if (tId) { clearInterval(tId); tId = null; } };
  const renderTimer = () => {
    const d = $('timerDisplay');
    if (d) d.textContent = `${String(Math.floor(tLeft / 60)).padStart(2, '0')}:${String(tLeft % 60).padStart(2, '0')}`;
    const l = $('timerLabel');
    if (l) l.textContent = tLeft === 0 ? '¡Tiempo!' : tLbl;
    const fg = $('timerRingFg');
    if (fg) {
      fg.setAttribute('stroke-dashoffset', (RING_LEN * ((tTotal - tLeft) / tTotal)).toFixed(2));
      fg.classList.toggle('is-done', tLeft === 0);
    }
    const btn = $('btnTimerToggle');
    if (btn) btn.innerHTML = tId ? '<i class="fa-solid fa-pause" aria-hidden="true"></i> <span>Pausar</span>' : '<i class="fa-solid fa-play" aria-hidden="true"></i> <span>Iniciar</span>';
  };
  document.querySelectorAll('[data-timer-min]').forEach((b) => b.addEventListener('click', () => {
    stopT();
    const m = Number(b.getAttribute('data-timer-min'));
    tLbl = b.getAttribute('data-timer-lbl') || 'Clase';
    tTotal = m * 60; tLeft = tTotal;
    const inp = $('inpCustomMin'); if (inp) inp.value = String(m);
    document.querySelectorAll('[data-timer-min]').forEach((x) => x.classList.toggle('is-active', x === b));
    renderTimer();
  }));
  $('btnSetCustomMin')?.addEventListener('click', () => {
    stopT();
    const m = Math.max(1, Math.min(90, Number($('inpCustomMin')?.value || 5)));
    tTotal = m * 60; tLeft = tTotal; tLbl = 'Personalizado';
    renderTimer();
  });
  $('btnTimerToggle')?.addEventListener('click', () => {
    if (tId) { stopT(); renderTimer(); return; }
    if (tLeft === 0) tLeft = tTotal;
    tId = window.setInterval(() => {
      tLeft = Math.max(0, tLeft - 1);
      if (tLeft === 0) { stopT(); Mensaje('¡Tiempo cumplido!', 'info'); }
      renderTimer();
    }, 1000);
    renderTimer();
  });
  $('btnTimerReset')?.addEventListener('click', () => { stopT(); tLeft = tTotal; renderTimer(); });

  // ── 5. Rompe Hielo & Dinámicas ────────────────────────────────────────────
  let iceType = 'all';
  let iceDiff = 'all';
  let iceSearch = '';
  const renderIce = () => {
    const grid = $('iceGrid');
    const pill = $('iceCountPill');
    if (!grid) return;
    const q = norm(iceSearch);
    const list = ICEBREAKERS.filter((g) => {
      if (iceType !== 'all' && g.type !== iceType) return false;
      if (iceDiff !== 'all' && g.diff !== iceDiff) return false;
      if (q && !norm(`${g.title} ${g.how} ${g.ask} ${ICE_LBL[g.type]}`).includes(q)) return false;
      return true;
    });
    if (pill) pill.textContent = `${list.length} ${list.length === 1 ? 'juego' : 'juegos'}`;
    if (!list.length) { grid.innerHTML = '<div class="kw-empty kw-j-empty">Sin dinámicas con ese filtro.</div>'; return; }
    grid.innerHTML = list.map((g) => `<article class="kw-ice-card is-${g.type}">
      <div class="kw-between">
        <span class="kw-tag"><i class="fa-solid ${ICE_ICO[g.type]}" aria-hidden="true"></i> ${ICE_LBL[g.type]}</span>
        <div class="kw-inline-btns">
          <span class="kw-qdiff is-${g.diff}">${DIFF_LBL[g.diff]}</span>
          <button type="button" class="kw-like-pill${hasLiked(`ice_${g.id}`) ? ' is-liked' : ''}" data-like-key="ice_${g.id}" data-ice-like="${g.id}" aria-pressed="${hasLiked(`ice_${g.id}`)}" title="Me gusta">
            <i class="fa-${hasLiked(`ice_${g.id}`) ? 'solid' : 'regular'} fa-heart" aria-hidden="true"></i> <span>${getLikeCount(`ice_${g.id}`)}</span>
          </button>
          <button type="button" class="kw-xs-btn" data-ice-present="${g.id}" title="Presentar en grande" aria-label="Presentar en grande"><i class="fa-solid fa-expand" aria-hidden="true"></i></button>
        </div>
      </div>
      <h3>${esc(g.title)}</h3>
      <p>${esc(g.how)}</p>
      <div class="kw-ice-q">Pregunta: ${esc(g.ask)}</div>
      <div class="kw-ice-meta">
        <span class="kw-tag">${esc(g.time)}</span>
        <span class="kw-tag">${esc(g.age)}</span>
        <span class="kw-tag">${esc(g.mat)}</span>
      </div>
    </article>`).join('');
    grid.querySelectorAll('[data-ice-like]').forEach((b) => b.addEventListener('click', () => {
      const k = `ice_${b.getAttribute('data-ice-like')}`;
      toggleLikeGlobal(k);
      paintLikeBtn(b, k, true);
    }));
    grid.querySelectorAll('[data-ice-present]').forEach((b) => b.addEventListener('click', () => {
      const g = ICEBREAKERS.find((x) => x.id === b.getAttribute('data-ice-present'));
      if (g) openIcePresent(g);
    }));
  };
  document.querySelectorAll('[data-ice-type]').forEach((b) => b.addEventListener('click', () => {
    iceType = b.getAttribute('data-ice-type') || 'all';
    document.querySelectorAll('[data-ice-type]').forEach((x) => x.classList.toggle('is-active', x === b));
    renderIce();
  }));
  $('selIceDiff')?.addEventListener('change', (e) => { iceDiff = e.target.value || 'all'; renderIce(); });
  $('inpIceSearch')?.addEventListener('input', (e) => { iceSearch = e.target.value; renderIce(); });
  $('btnIceRandom')?.addEventListener('click', () => {
    openIcePresent(ICEBREAKERS[Math.floor(Math.random() * ICEBREAKERS.length)], 'Rompe hielo al azar');
  });

  // ── 6. Banco de Preguntas ─────────────────────────────────────────────────
  let bankDiff = 'all';
  let bankSearch = '';
  let bankShowAns = false;
  const ALL_BANK = ['3-5', '6-8', '9-12'].flatMap((tier) =>
    TRIVIA_BANK[tier].map((item, idx) => ({ ...item, tier, key: `${tier}_${idx}` }))
  );
  const renderBank = () => {
    const grid = $('bankGrid');
    const pill = $('bankCountPill');
    const lbl = $('lblBankAns');
    if (lbl) lbl.textContent = bankShowAns ? 'Ocultar respuestas' : 'Ver respuestas';
    if (!grid) return;
    const q = norm(bankSearch);
    const list = ALL_BANK.filter((item) => {
      if (bankDiff !== 'all' && item.tier !== bankDiff) return false;
      if (q && !norm(`${item.q} ${item.tag} ${item.opts[item.ans]} ${item.ref}`).includes(q)) return false;
      return true;
    });
    if (pill) pill.textContent = `${list.length} ${list.length === 1 ? 'pregunta' : 'preguntas'}`;
    if (!list.length) { grid.innerHTML = '<div class="kw-empty kw-j-empty">Sin preguntas con ese filtro o personaje.</div>'; return; }
    grid.innerHTML = list.map((item) => `<article class="kw-bank-card">
      <div class="kw-between">
        <div class="kw-inline-btns">
          <span class="kw-qdiff is-${item.tier}">${AGE_DIFF_LBL[item.tier]}</span>
          <span class="kw-tag">${esc(item.tag)}</span>
        </div>
        <div class="kw-inline-btns">
          <button type="button" class="kw-like-pill${hasLiked(`tr_${item.key}`) ? ' is-liked' : ''}" data-like-key="tr_${item.key}" data-bank-like="${item.key}" aria-pressed="${hasLiked(`tr_${item.key}`)}" title="Me gusta">
            <i class="fa-${hasLiked(`tr_${item.key}`) ? 'solid' : 'regular'} fa-heart" aria-hidden="true"></i> <span>${getLikeCount(`tr_${item.key}`)}</span>
          </button>
          <button type="button" class="kw-xs-btn" data-bank-present="${item.key}" title="Presentar en grande" aria-label="Presentar en grande"><i class="fa-solid fa-expand" aria-hidden="true"></i></button>
        </div>
      </div>
      <h3>${esc(item.q)}</h3>
      ${bankShowAns ? `<div class="kw-bank-ans">Resp: ${esc(item.opts[item.ans])} · ${esc(item.ref)}</div>` : ''}
    </article>`).join('');
    grid.querySelectorAll('[data-bank-like]').forEach((b) => b.addEventListener('click', () => {
      const k = `tr_${b.getAttribute('data-bank-like')}`;
      toggleLikeGlobal(k);
      paintLikeBtn(b, k, true);
    }));
    grid.querySelectorAll('[data-bank-present]').forEach((b) => b.addEventListener('click', () => {
      const item = ALL_BANK.find((x) => x.key === b.getAttribute('data-bank-present'));
      if (!item) return;
      const optsHtml = `<div class="kw-trivia-opts">${item.opts.map((o, i) => `<div class="kw-trivia-opt"><strong>${LETTERS[i]})</strong> ${esc(o)}</div>`).join('')}</div>`;
      openPresent(`${AGE_DIFF_LBL[item.tier]} · ${item.tag}`, item.q, optsHtml, `${item.opts[item.ans]} — ${item.ref}`, `tr_${item.key}`);
    }));
  };
  document.querySelectorAll('[data-bank-diff]').forEach((b) => b.addEventListener('click', () => {
    bankDiff = b.getAttribute('data-bank-diff') || 'all';
    document.querySelectorAll('[data-bank-diff]').forEach((x) => x.classList.toggle('is-active', x === b));
    renderBank();
  }));
  $('inpBankSearch')?.addEventListener('input', (e) => { bankSearch = e.target.value; renderBank(); });
  $('btnBankToggleAns')?.addEventListener('click', () => { bankShowAns = !bankShowAns; renderBank(); });

  renderTrivia();
  renderVerse();
  renderChar();
  renderTimer();
  renderIce();
  renderBank();

  const syncAllLikes = () => {
    document.querySelectorAll('[data-like-key]').forEach((btn) => {
      paintLikeBtn(btn, btn.getAttribute('data-like-key'));
    });
  };
  const unsubLikes = suscribirLikes(syncAllLikes);

  // Cleanup al salir de /juegos (detiene cronómetro, likes en vivo y libera kw:escape)
  return () => {
    stopT();
    unsubLikes();
    window.removeEventListener('kw:escape', onEsc);
  };
}
