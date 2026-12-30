// src/semillas/media.server.js
// SOLO build/Node (usa node:fs y node:path). NUNCA importar desde <script> del navegador.
// Comparte el escaneo de public/repowii/ entre MusicaPage, RecursosPage, HorariosPage y AjustesPage.

import fs from 'node:fs';
import path from 'node:path';

const REPOWII_DIR = path.resolve(process.cwd(), 'public/repowii');
const LISTA_DIR = path.join(REPOWII_DIR, 'lista');
const RECURSOS_DIR = path.join(REPOWII_DIR, 'recursos');
const VIDEOS_DIR = path.join(REPOWII_DIR, 'videos');

const AUDIO_EXT = new Set(['.mp3', '.m4a', '.wav', '.ogg']);
const IMG_EXT = new Set(['.jpg', '.jpeg', '.png', '.webp', '.svg']);
const VID_EXT = new Set(['.mp4', '.webm']);
const RES_EXT = new Set(['.pdf', ...IMG_EXT]);
const CAT_ORDER = { alabanza: 0, acustico: 1, lofi: 2 };

const TRACK_META = {
  'oceanos_evan_craft_carley_redpath.mp3': { title: 'Océanos (Donde mis pies pueden fallar)', artist: 'Evan Craft & Carley Redpath · Hillsong', category: 'alabanza' },
  'gracia_incomparable_acustico_evan_craft_evaluna.mp3': { title: 'Gracia Incomparable (Acústico)', artist: 'Evan Craft & Evaluna Montaner', category: 'alabanza' },
  'i_surrender_hillsong_worship.mp3': { title: 'I Surrender (Me Rindo a Ti)', artist: 'Hillsong Worship', category: 'alabanza' },
  'vivo_estas_alive_espanol_hillsong.mp3': { title: 'Vivo Estás (Alive en Español)', artist: 'Hillsong Young & Free', category: 'alabanza' },
  'tomalo_hillsong_espanol.mp3': { title: 'Tómalo (De Ti me Apasioné)', artist: 'Hillsong en Español', category: 'alabanza' },
  'even_when_it_hurts_hillsong_united.mp3': { title: 'Even When It Hurts', artist: 'Hillsong United', category: 'alabanza' },
  'vives_en_mi_evan_craft.mp3': { title: 'Vives en Mí (Wake Español)', artist: 'Evan Craft ft. Nicole García', category: 'alabanza' },
  'this_is_living_hillsong.mp3': { title: 'This Is Living (Ahora Vivo)', artist: 'Hillsong Young & Free ft. Lecrae', category: 'alabanza' },
  'wake_hillsong_young_and_free.mp3': { title: 'Wake (Despierta Mi Alma)', artist: 'Hillsong Young & Free', category: 'alabanza' },
  'gracious_tempest_hillsong.mp3': { title: 'Gracious Tempest', artist: 'Hillsong Young & Free', category: 'alabanza' },
  'por_mi_murio_hillsong_espanol.mp3': { title: 'Por Mí Murió', artist: 'Hillsong Global Project Español', category: 'alabanza' },
  'hosanna_marco_barrientos.mp3': { title: 'Hosanna', artist: 'Marco Barrientos', category: 'alabanza' },
  'take_it_all_hillsong_united.mp3': { title: 'Take It All', artist: 'Hillsong United', category: 'alabanza' },
  'tu_amor_y_fidelidad_escudo_de_la_fe.mp3': { title: 'Tu Amor y Fidelidad (En Concierto)', artist: 'Escudo de la Fe', category: 'alabanza' },
  'tanto_me_has_probado_rey_de_paz.mp3': { title: 'Tanto Me Has Probado', artist: 'Ministerio Rey de Paz', category: 'alabanza' },
  'no_me_doy_por_vencido_rey_de_paz.mp3': { title: 'No Me Doy por Vencido', artist: 'Ministerio Rey de Paz', category: 'alabanza' },
  'alas_de_fuego_07.mp3': { title: 'Alas de Fuego (Vol. 7)', artist: 'Ministerio Alas de Fuego', category: 'alabanza' },
  'alas_de_fuego_08.mp3': { title: 'Alas de Fuego (Vol. 8)', artist: 'Ministerio Alas de Fuego', category: 'alabanza' },
  'alas_de_fuego_09.mp3': { title: 'Alas de Fuego (Vol. 9)', artist: 'Ministerio Alas de Fuego', category: 'alabanza' },
  'alas_de_fuego_10.mp3': { title: 'Alas de Fuego (Vol. 10)', artist: 'Ministerio Alas de Fuego', category: 'alabanza' },
  'he_will_carry_you_el_te_cargara.mp3': { title: 'He Will Carry You (Él Te Cargará)', artist: 'Soul · Adoración', category: 'alabanza' },
  'river_flows_in_you_acoustic_guitar.mp3': { title: 'River Flows in You (Guitarra)', artist: 'Sungha Jung · Acústico', category: 'acustico' },
  'aeriths_theme_piano_version.mp3': { title: "Aerith's Theme (Piano Solo)", artist: 'Nobuo Uematsu · Piano Calm', category: 'acustico' },
  'acoustic_guitar_audionautix.mp3': { title: 'Acoustic Peace Guitar', artist: 'Audionautix · Acústico', category: 'acustico' },
  'cloud_smiles_piano.mp3': { title: 'Cloud Smiles (Melodía de Paz)', artist: 'Piano Collections', category: 'acustico' },
  'til_kingdom_come_coldplay.mp3': { title: "'Til Kingdom Come (Acústico)", artist: 'Versión Acústica', category: 'acustico' },
  'portals_alan_silvestri.mp3': { title: 'Portals (Instrumental Épico)', artist: 'Alan Silvestri · Orquestal', category: 'acustico' },
  'oceans_lofi_remix_shalom_margaret.mp3': { title: 'Oceans (Lofi Remix)', artist: 'Shalom Margaret Cover', category: 'lofi' },
  'giants_under_the_sea_alicks.mp3': { title: 'Giants Under the Sea', artist: 'Alicks · Sonidos Suaves', category: 'lofi' },
  'coffee_lounge_study.mp3': { title: 'Coffee Lounge Relax', artist: 'Chill Beats Instrumental', category: 'lofi' },
  'dreams_joakim_karud.mp3': { title: 'Dreams (Suave)', artist: 'Joakim Karud · Lofi', category: 'lofi' },
  'all_i_want_lofi_remix.mp3': { title: 'All I Want (Lofi Serenity)', artist: 'Instrumental de Calma', category: 'lofi' }
};

const formatTitle = (file) =>
  path.basename(file, path.extname(file)).replace(/[_-]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()).trim();

const safeReadDir = (dir) => {
  try {
    return fs.existsSync(dir) ? fs.readdirSync(dir) : [];
  } catch {
    return [];
  }
};

export function leerPistasMusica() {
  return safeReadDir(LISTA_DIR)
    .filter((f) => AUDIO_EXT.has(path.extname(f).toLowerCase()))
    .map((file) => {
      const stat = fs.statSync(path.join(LISTA_DIR, file));
      const meta = TRACK_META[file] ?? {
        title: formatTitle(file),
        artist: 'Colección Kidswii',
        category: 'alabanza'
      };
      return {
        id: file.replace(/[^a-z0-9]+/gi, '_').toLowerCase(),
        num: 0,
        file,
        src: `/repowii/lista/${encodeURIComponent(file)}`,
        title: meta.title,
        artist: meta.artist,
        category: meta.category,
        mb: (stat.size / (1024 * 1024)).toFixed(2)
      };
    })
    .sort((a, b) => CAT_ORDER[a.category] - CAT_ORDER[b.category] || a.title.localeCompare(b.title, 'es'))
    .map((t, i) => ({ ...t, num: i + 1 }));
}

export function leerRecursosLocales() {
  return safeReadDir(RECURSOS_DIR)
    .filter((f) => RES_EXT.has(path.extname(f).toLowerCase()))
    .sort((a, b) => a.localeCompare(b, 'es'))
    .map((file) => {
      const ext = path.extname(file).toLowerCase();
      const base = path.basename(file, ext);
      const isPdf = ext === '.pdf';
      const isColor = /-color$/i.test(base);
      const isPintar = /-pintar$/i.test(base);
      const cleanBase = base.replace(/^\d+[-_]+/, '').replace(/-(color|pintar)$/i, '');
      const rawTitle = cleanBase.replace(/[_-]+/g, ' ').trim();
      const pretty = (rawTitle.charAt(0).toUpperCase() + rawTitle.slice(1).toLowerCase())
        .replace(/\bjesus\b/gi, 'Jesús')
        .replace(/\bvolvera\b/gi, 'volverá');
      const titulo = isColor ? `${pretty} (A color)` : isPintar ? `${pretty} (Para pintar)` : formatTitle(file);
      return {
        codigo: `loc_${file.replace(/[^a-z0-9]+/gi, '_').toLowerCase()}`,
        parId: cleanBase,
        modo: isColor ? 'color' : isPintar ? 'pintar' : '',
        titulo,
        categoria: isPdf ? 'pdfs' : 'pintar',
        edad: 'Todas',
        tipo: isPdf ? 'pdf' : 'imagen',
        url: `/repowii/recursos/${encodeURIComponent(file)}`,
        descripcion: isPdf
          ? 'PDF local en public/repowii/recursos/'
          : isPintar
            ? 'Lámina en blanco y negro lista para imprimir y colorear.'
            : 'Lámina a color ideal para proyectar o usar de muestra en clase.',
        local: true
      };
    });
}

const MODO_OVEJA_ORDEN = [
  { key: 'alegre', mode: 'prep', label: 'Preparando', badge: 'Ovejita alegre' },
  { key: 'comiendo', mode: 'clase', label: 'En clase', badge: 'Ovejita feliz' },
  { key: 'tranquila', mode: 'salida', label: 'Salida', badge: 'Ovejita en paz' }
];

export function leerOvejas() {
  const files = safeReadDir(REPOWII_DIR).filter((f) => /^oveja.*\.(mp4|webm)$/i.test(f));
  const items = files.map((file, idx) => {
    const base = path.basename(file, path.extname(file));
    const posterPath = path.join(REPOWII_DIR, `${base}.webp`);
    const hasPoster = fs.existsSync(posterPath);
    const meta = MODO_OVEJA_ORDEN.find((m) => base.toLowerCase().includes(m.key)) || {
      key: base,
      mode: `m${idx + 1}`,
      label: formatTitle(base),
      badge: 'Ovejita Kids'
    };
    return {
      mode: meta.mode,
      label: meta.label,
      badge: meta.badge,
      src: `/repowii/${encodeURIComponent(file)}`,
      poster: hasPoster ? `/repowii/${encodeURIComponent(`${base}.webp`)}` : '/repowii/logo.jpg'
    };
  });

  const order = { prep: 0, clase: 1, salida: 2 };
  return items.sort((a, b) => (order[a.mode] ?? 9) - (order[b.mode] ?? 9));
}

const encodeMediaFile = (file) =>
  encodeURI(file).replace(/#/g, '%23').replace(/\?/g, '%3F');

export function leerVideosLocales() {
  return safeReadDir(VIDEOS_DIR)
    .filter((f) => VID_EXT.has(path.extname(f).toLowerCase()))
    .sort((a, b) => a.localeCompare(b, 'es'))
    .map((file, idx) => {
      const ext = path.extname(file);
      const base = path.basename(file, ext);
      const stat = fs.statSync(path.join(VIDEOS_DIR, file));
      const posterWebp = path.join(VIDEOS_DIR, `${base}.webp`);
      const posterJpg = path.join(VIDEOS_DIR, `${base}.jpg`);
      const poster = fs.existsSync(posterWebp)
        ? `/repowii/videos/${encodeMediaFile(`${base}.webp`)}`
        : fs.existsSync(posterJpg)
          ? `/repowii/videos/${encodeMediaFile(`${base}.jpg`)}`
          : '';
      const clean = base.replace(/^\d+[-_.\s]+/, '').trim();
      const parts = clean.split(/\s+-\s+/);
      const rawTitle = parts.length > 1 ? parts[0].trim() : clean;
      const artist = parts.length > 1 ? parts.slice(1).join(' - ').trim() : 'Kidswii Videos';
      return {
        id: file.replace(/[^a-z0-9]+/gi, '_').toLowerCase(),
        num: idx + 1,
        file,
        src: `/repowii/videos/${encodeMediaFile(file)}`,
        title: rawTitle || formatTitle(file),
        artist,
        category: /audio|alabanza|worship|hillsong|craft|song/i.test(base) ? 'alabanza' : 'clase',
        poster,
        mb: (stat.size / (1024 * 1024)).toFixed(2),
        local: true
      };
    });
}

export function obtenerResumenMedios() {
  return {
    totalPistas: safeReadDir(LISTA_DIR).filter((f) => AUDIO_EXT.has(path.extname(f).toLowerCase())).length,
    totalVideos: safeReadDir(VIDEOS_DIR).filter((f) => VID_EXT.has(path.extname(f).toLowerCase())).length,
    totalRecursosLocales: safeReadDir(RECURSOS_DIR).filter((f) => RES_EXT.has(path.extname(f).toLowerCase())).length,
    totalOvejas: safeReadDir(REPOWII_DIR).filter((f) => /^oveja.*\.(mp4|webm)$/i.test(f)).length
  };
}
