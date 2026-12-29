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
  // Ejemplo para sobrescribir un archivo local exacto:
  // 'Pursue (Audio) - Hillsong Young & Free.mp4': {
  //   title: 'Pursue',
  //   artist: 'Hillsong Young & Free',
  //   category: 'alabanza',
  //   edad: 'Todas',
  //   descripcion: 'Alabanza para iniciar o cerrar la reunión Kids.'
  // }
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
