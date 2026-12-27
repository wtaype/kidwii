// src/semillas/horarios.js
// Datos base de Horarios en formato ISO YYYY-MM-DD + camelCase (compatible directo con Firestore)

export const SERVICIOS_BASE = [
  { id: 's1', nombre: '1° servicio', cls: 'is-s1' },
  { id: 's2', nombre: '2° servicio', cls: 'is-s2' },
  { id: 's3', nombre: '3° servicio', cls: 'is-s3' },
  { id: 's4', nombre: '4° servicio (noche)', cls: 'is-s4' }
];

export const ROSTER_BASE = [
  'Angela', 'Brisita', 'Estefy', 'Fresia', 'Jenny', 'Jhonatan',
  'Laurita', 'Libia', 'Lucila', 'Lucy', 'Marlin', 'Nico',
  'Patricia', 'Sami', 'Sarita', 'Tefy', 'Wendy', 'Wilder'
];

export const SEED_DEC_2026 = {
  mesClave: '2026-12',
  anio: 2026,
  mes: 12,
  fechaInicio: '2026-12-01',
  fechaFin: '2026-12-31',
  sabadosExtra: [],
  celdas: {
    '2026-12-06': {
      s1: { texto: 'Fresia (Maestra)\nPatricia\nWendy', especial: false },
      s2: { texto: 'Sami (Maestra)\nBrisita\nJenny\nEstefy', especial: false },
      s3: { texto: 'Lucila (Maestra)\nJhonatan\nLibia\nSarita\nLucy', especial: false },
      s4: { texto: '', especial: false }
    },
    '2026-12-13': {
      s1: { texto: 'Tefy (Maestra)\nPatricia\nFresia', especial: false },
      s2: { texto: 'Sami (Maestra)\nBrisita\nAngela', especial: false },
      s3: { texto: 'Laurita (Maestra)\nJhonatan\nLucila\nLibia', especial: false },
      s4: { texto: '', especial: false }
    },
    '2026-12-20': {
      s1: { texto: 'Fresia (Maestra)\nAngela', especial: false },
      s2: { texto: 'Jenny (Maestra)\nBrisita\nSarita\nEstefy', especial: false },
      s3: { texto: 'Jhonatan (Maestro)\nLaurita\nLibia', especial: false },
      s4: { texto: 'Nico (Maestra)\nJhonatan\nFresia\nLibia', especial: true }
    },
    '2026-12-27': {
      s1: { texto: 'Tefy (Maestra)\nFresia', especial: false },
      s2: { texto: 'Marlin (Maestra)\nBrisita\nAngela', especial: false },
      s3: { texto: 'Laurita (Maestra)\nJhonatan\nLibia', especial: false },
      s4: { texto: '', especial: false }
    }
  },
  asistenciaDia: {},
  activo: true
};

export const AJUSTES_BASE = {
  servicios: SERVICIOS_BASE.map((s) => s.nombre),
  equipo: [...ROSTER_BASE],
  posterTitulo: 'SERVICIO KIDS',
  posterTema: 'turnos',
  posterRatio: 'wide',
  asisTitulo: 'ASISTENCIA 3 - 5 AÑOS',
  mostrarKeeper: true,
  pinActivo: false,
  pinHash: ''
};

export const KEEPER_QUOTES = [
  '“En lugares de delicados pastos me hará descansar.” — Salmo 23:2',
  '“El Señor es mi pastor; nada me faltará.” — Salmo 23:1',
  '¡Gracias por servir con amor hoy! Cada sonrisa siembra fe en un niño.',
  '“Dejad a los niños venir a mí, y no se lo impidáis.” — Marcos 10:14',
  'Un abrazo amable y una oración sencilla pueden cambiar toda una semana.'
];
