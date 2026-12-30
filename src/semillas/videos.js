// src/semillas/videos.js
// Configuración OPCIONAL para /videos (0 lecturas Firestore)
//
// ¿Cómo agregar nuevos videos locales?
//   Solo coloca tu archivo .mp4 o .webm en public/repowii/videos/
//   Se detecta automáticamente al compilar (patrón recomendado: "Titulo - Artista.mp4").
//   Opcional: agrega una portada con el mismo nombre (.webp o .jpg).
//
// ¿Cómo personalizar título/categoría o añadir un video de YouTube?
//   Descomenta un ejemplo en VIDEOS_META o VIDEOS_EXTRA.

export const CAT_VIDEO_LBL = {
  alabanza: 'Alabanza',
  clase: 'Clase bíblica',
  dinamica: 'Dinámica',
  historia: 'Historia'
};

export const VIDEOS_META = {
  'Evan Craft - Océanos (Donde Mis Pies Pueden Fallar) (Ft. Carley Redpath) [Hillsong United - Oceans].mp4': {
    title: 'Océanos (Donde Mis Pies Pueden Fallar)',
    artist: 'Evan Craft ft. Carley Redpath · Hillsong United',
    category: 'alabanza'
  },
  'Por mi murio - Hillsong Global Project Español ft Marco Barrientos (Letras).mp4': {
    title: 'Por Mí Murió (Letras)',
    artist: 'Hillsong Global Project Español ft. Marco Barrientos',
    category: 'alabanza'
  },
  'Pursue (Audio) - Hillsong Young & Free.mp4': {
    title: 'Pursue (Audio)',
    artist: 'Hillsong Young & Free',
    category: 'alabanza'
  },
  'Vida Tú Me Das (Audio) - Hillsong Young  Free.mp4': {
    title: 'Vida Tú Me Das (Audio)',
    artist: 'Hillsong Young & Free',
    category: 'alabanza'
  },
  'Vine a adorarte - Xtreme Kids.mp4': {
    title: 'Vine a Adorarte',
    artist: 'Xtreme Kids',
    category: 'alabanza'
  },
  'Vivo Estás (Alive) - Lyric Video  Hillsong en Español.mp4': {
    title: 'Vivo Estás (Alive) · Lyric Video',
    artist: 'Hillsong en Español',
    category: 'alabanza'
  }
};

export const VIDEOS_EXTRA = [
  // Ejemplo video de YouTube:
  // {
  //   id: 'yt_historia_noe',
  //   title: 'Historia de Noé',
  //   artist: 'YouTube Kids',
  //   category: 'historia',
  //   url: 'https://youtu.be/XXXXXXXXXXX',
  //   descripcion: 'Video corto para clase de 3 a 5 años.'
  // }
];
