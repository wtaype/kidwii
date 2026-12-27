// src/semillas/contenido.js
// Semillas de Recursos y Oración + etiquetas compartidas (camelCase listo para Firestore)

export const CAT_ICO = { pintar: 'fa-palette', pdfs: 'fa-file-pdf', videos: 'fa-film', referencias: 'fa-link' };
export const CAT_NAME = { pintar: 'Para pintar', pdfs: 'PDF / Guía', videos: 'Video', referencias: 'Referencia' };
export const CAT_BADGE = { pintar: 'IMAGEN', pdfs: 'PDF', videos: 'VIDEO', referencias: 'ENLACE' };

export const SEED_RESOURCES = [
  { codigo: 'seed_r1', titulo: 'Lámina para pintar: Noé y el arca', categoria: 'pintar', edad: '3–5', tipo: 'imagen', url: '', descripcion: 'Plantilla sugerida para colorear con animalitos y arcoíris. Agrega tu imagen o enlace Drive.', fecha: '2026-12-26', activo: true },
  { codigo: 'seed_r2', titulo: 'Lámina creativa: Estrellas de gratitud', categoria: 'pintar', edad: 'Todas', tipo: 'imagen', url: '', descripcion: 'Cada niño pinta su estrella y escribe algo por lo que da gracias en familia.', fecha: '2026-12-26', activo: true },
  { codigo: 'seed_r3', titulo: 'Guía PDF: El buen pastor (Salmo 23)', categoria: 'pdfs', edad: '3–5', tipo: 'pdf', url: '', descripcion: 'Clase visual sencilla con ovejas de algodón y secuencia paso a paso para maestros.', fecha: '2026-12-26', activo: true },
  { codigo: 'seed_r4', titulo: 'Guía PDF: David y la valentía', categoria: 'pdfs', edad: '6–8', tipo: 'pdf', url: '', descripcion: 'Enseñanza práctica de 15 min con preguntas de cierre y hoja de repaso.', fecha: '2026-12-26', activo: true },
  { codigo: 'seed_r5', titulo: 'Video de clase: Historia bíblica animada', categoria: 'videos', edad: 'Todas', tipo: 'video', url: '', descripcion: 'Pega un enlace de YouTube o coloca tu .mp4 en public/repowii/recursos/ para verlo aquí.', fecha: '2026-12-26', activo: true },
  { codigo: 'seed_r6', titulo: 'Referencia: Dinámica teléfono bíblico', categoria: 'referencias', edad: '6–8', tipo: 'enlace', url: '', descripcion: 'Idea rápida de 10 min en equipos para reforzar el tema del domingo con alegría.', fecha: '2026-12-26', activo: true }
];

export const P_LBL = { salud: 'Salud', familia: 'Familia', colegio: 'Colegio', iglesia: 'Iglesia', gratitud: 'Gratitud' };
export const Q_LBL = { animo: 'Ánimo', paz: 'Paz', ninos: 'Niños', servicio: 'Servicio' };

export const SEED_PRAYERS = [
  { codigo: 'seed_p1', autor: 'Equipo Kidswii', mensaje: 'Por cada niño y familia de la iglesia, que conozcan el amor y la paz de Jesús cada domingo.', categoria: 'iglesia', orando: 8, respondida: false, fecha: '2026-12-26', activo: true },
  { codigo: 'seed_p2', autor: 'Familia Quispe', mensaje: 'Agradecemos a Dios porque nuestro pequeño se recuperó por completo esta semana.', categoria: 'gratitud', orando: 12, respondida: true, fecha: '2026-12-25', activo: true },
  { codigo: 'seed_p3', autor: 'Maestra Sami', mensaje: 'Por sabiduría, paciencia y alegría para todas las maestras y servidores este mes.', categoria: 'iglesia', orando: 6, respondida: false, fecha: '2026-12-24', activo: true },
  { codigo: 'seed_p4', autor: 'Mamá de Mateo', mensaje: 'Oramos por salud para la abuelita Rosa y fortaleza para nuestra familia.', categoria: 'salud', orando: 9, respondida: false, fecha: '2026-12-23', activo: true }
];

export const SUPPORT_QUOTES = [
  { text: 'Todo lo puedo en Cristo que me fortalece.', ref: 'Filipenses 4:13', cat: 'animo' },
  { text: 'El Señor es mi pastor; nada me faltará.', ref: 'Salmo 23:1', cat: 'paz' },
  { text: 'Esfuérzate y sé valiente; no temas ni desmayes.', ref: 'Josué 1:9', cat: 'animo' },
  { text: 'Dejad a los niños venir a mí, y no se lo impidáis.', ref: 'Marcos 10:14', cat: 'ninos' },
  { text: 'Confía en el Señor de todo corazón.', ref: 'Proverbios 3:5', cat: 'paz' },
  { text: 'En el día que temo, yo en ti confío.', ref: 'Salmo 56:3', cat: 'paz' },
  { text: 'No nos cansemos de hacer el bien, porque a su tiempo segaremos.', ref: 'Gálatas 6:9', cat: 'servicio' },
  { text: 'Instruye al niño en su camino, y aun cuando fuere viejo no se apartará.', ref: 'Proverbios 22:6', cat: 'ninos' },
  { text: 'Cada uno según el don que ha recibido, minístrelo a los otros.', ref: '1 Pedro 4:10', cat: 'servicio' }
];
