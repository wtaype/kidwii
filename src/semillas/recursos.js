// src/semillas/recursos.js
// Configuración central y fácil de editar para /recursos (0 lecturas Firestore)
//
// ¿Cómo agregar nuevas láminas locales?
//   Coloca los .webp en public/repowii/recursos/ con patrón:
//     07-mi-tema-color.webp  y  07-mi-tema-pintar.webp
//   Se detectan y emparejan solos. Si quieres cambiar el título o edad, añádelo abajo en LAMINAS_META.
//
// ¿Cómo agregar videos, PDFs o enlaces fijos?
//   Copia y descomenta un objeto en RECURSOS_EXTRA (aparece al instante en "Nuestra colección").

export const LAMINAS_META = {
  'jesus-me-ama':         { titulo: 'Jesús me ama',         edad: 'Todas' },
  'nacimiento-de-jesus':  { titulo: 'Nacimiento de Jesús',  edad: 'Todas' },
  'amor-de-jesus':        { titulo: 'Amor de Jesús',        edad: 'Todas' },
  'jesus-vive-y-volvera': { titulo: 'Jesús vive y volverá', edad: 'Todas' },
  'esperamos-con-amor':   { titulo: 'Esperamos con amor',   edad: 'Todas' },
  'esperamos-con-fe':     { titulo: 'Esperamos con fe',     edad: 'Todas' }
};

export const RECURSOS_EXTRA = [
  // Ejemplo Video (YouTube o .mp4):
  // { codigo: 'vid_noe', titulo: 'Historia de Noé', categoria: 'videos', edad: '3–5', url: 'https://youtu.be/XXXX' },
  // Ejemplo PDF / Guía:
  // { codigo: 'pdf_salmo23', titulo: 'Guía Salmo 23', categoria: 'pdfs', edad: '6–8', url: 'https://drive.google.com/...' },
  // Ejemplo Enlace / Dinámica:
  // { codigo: 'ref_juego', titulo: 'Ideas para domingo', categoria: 'referencias', edad: 'Todas', url: 'https://...' }
];

export const CATEGORIAS_RESUMEN = [
  { id: 'pintar',      titulo: 'Láminas', sub: 'Color y para pintar', icono: 'fa-palette',  cls: 'is-coral' },
  { id: 'videos',      titulo: 'Videos',  sub: 'YouTube y MP4',       icono: 'fa-film',     cls: 'is-violet' },
  { id: 'pdfs',        titulo: 'PDFs',    sub: 'Guías e imprimibles', icono: 'fa-file-pdf', cls: 'is-sky' },
  { id: 'referencias', titulo: 'Enlaces', sub: 'Drive e ideas web',   icono: 'fa-link',     cls: 'is-sun' }
];
