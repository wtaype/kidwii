// src/semillas/configurar.js
// Fuente única de verdad: rutas, navegación, claves localStorage y nombres Firestore (100% español)
import wii from '../wii.js';

export const RUTAS = {
  horarios: '/',
  musica: '/musica',
  videos: '/videos',
  recursos: '/recursos',
  juegos: '/juegos',
  oracion: '/oracion',
  ajustes: '/ajustes'
};

export const NAVEGACION = [
  { id: 'horarios', href: RUTAS.horarios, label: 'Horarios', short: 'Horarios', sub: 'Poster, rol y asist.', icono: 'fa-calendar-days' },
  { id: 'musica',   href: RUTAS.musica,   label: 'Música',   short: 'Música',   sub: 'Alabanza y calma',    icono: 'fa-music' },
  { id: 'videos',   href: RUTAS.videos,   label: 'Videos',   short: 'Videos',   sub: 'Clases y alabanzas',  icono: 'fa-film' },
  { id: 'recursos', href: RUTAS.recursos, label: 'Recursos', short: 'Recursos', sub: 'Guías y dinámicas',   icono: 'fa-book-open' },
  { id: 'juegos',   href: RUTAS.juegos,   label: 'Juegos',   short: 'Juegos',   sub: 'Trivia, timer y más', icono: 'fa-gamepad' }
];

export const TITULOS_PAGINA = {
  horarios: 'Actualizar Asistencia',
  musica: 'Música',
  videos: 'Videos',
  recursos: 'Recursos',
  juegos: 'Juegos',
  oracion: 'Oración',
  ajustes: 'Ajustes'
};

export const DESCRIPCIONES_PAGINA = {
  horarios: '¡Hola equipo! Revisa los horarios en vivo, actualiza tu asistencia, descarga el póster PNG y comparte en un toque. 💛',
  musica: 'Alabanzas y música instrumental lista para reproducir y acompañar cada momento. 🎵',
  videos: 'Videos de alabanza, historias bíblicas y clases listos para proyectar o compartir. 🎬',
  recursos: 'Láminas para colorear, guías, PDFs y materiales listos para clase en LCDP Kids. 🎨',
  juegos: 'Trivia bíblica, versículos, adivinanzas, dinámicas y cronómetro para tus clases Kids. 🎮',
  oracion: 'Comparte motivos de oración, ora por el equipo y recibe una promesa bíblica cada día. 🙏',
  ajustes: 'Personaliza servicios, equipo maestro, estilos del póster y preferencias de Kidswii. ⚙️'
};

export const COL_FIRESTORE = {
  kidswii: 'kidswii',
  horarios: 'horarios',
  recursos: 'recursos',
  oraciones: 'oraciones'
};

export const DOC_AJUSTES = 'ajustes';

// Claves únicas en localStorage (via savels/getls — CERO sessionStorage)
export const STORAGE_KEYS = {
  tema: 'witema',
  sidebar: 'kw_sidebar',
  ajustes: 'kw_ajustes_v1',
  horarioPrefijo: 'kw_hor_',
  recursosCache: 'kw_rec_cache_v1',
  recursosCustom: 'kw_rec_local_v1',
  recursosFavs: 'kw_res_favs_v1',
  oracionesCache: 'kw_ora_cache_v1',
  orandoMio: 'kw_orando_mio_v1',
  citasLikes: 'kw_citas_likes_v1',
  musicaLikes: 'kw_music_likes_v1',
  triviaScore: 'kw_trivia_score_v1',
  posterPrefs: 'kw_poster_prefs_v1',
  likesCache: 'kw_likes_cache_v1',
  likesMios: 'kw_likes_mios_v1',
  syncPendientes: 'kw_sync_pend_v1',
  pinDesbloqueado: 'kw_pin_ok_v1'
};

export const HORAS_PERSIST = 24 * 365;

export const TEMA_COLORES = {
  luz: '#eef7ff',
  noche: '#071322'
};

export const MESES_ES = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'
];

export const normalizarRuta = (path = '/') => {
  const clean = String(path || '/').split('?')[0].split('#')[0].replace(/\/+$/, '');
  return clean || '/';
};

export const esRutaActiva = (href = '/', currentPath = '/') =>
  normalizarRuta(href) === normalizarRuta(currentPath);

export const configurar = {
  ...wii,
  anio: '2026',
  temaDefecto: 'luz',
  coloresTema: TEMA_COLORES,
  rutas: RUTAS,
  navegacion: NAVEGACION,
  storageKeys: STORAGE_KEYS,
  logo: '/repowii/logo.jpg'
};

export default configurar;
