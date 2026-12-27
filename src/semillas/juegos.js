// src/semillas/juegos.js
// Bancos estáticos para /juegos (0 lecturas Firestore, carga lazy solo en /juegos)

export const DIFF_LBL = { facil: 'Fácil', medio: 'Medio', dificil: 'Difícil' };
export const AGE_DIFF_LBL = { '3-5': 'Fácil (3–5)', '6-8': 'Medio (6–8)', '9-12': 'Difícil (9–12)' };
export const ICE_LBL = { circulo: 'En círculo', movimiento: 'Movimiento', equipos: 'Equipos', mimica: 'Mímica', preguntas: 'Preguntas' };
export const ICE_ICO = { circulo: 'fa-comments', movimiento: 'fa-bolt', equipos: 'fa-people-group', mimica: 'fa-hand', preguntas: 'fa-face-smile' };

export const TRIVIA_BANK = {
  '3-5': [
    { q: '¿Quién construyó una gran arca para salvar a los animales?', opts: ['Noé', 'David', 'Pedro', 'Salomón'], ans: 0, ref: 'Génesis 6:14', tag: 'Noé' },
    { q: '¿En qué pueblo nació el niño Jesús?', opts: ['Belén', 'Egipto', 'Jericó', 'Roma'], ans: 0, ref: 'Lucas 2:4-7', tag: 'Jesús' },
    { q: '¿Qué puso Dios en el cielo como promesa a Noé?', opts: ['Una luna', 'Un arcoíris', 'Un cometa', 'Una nube'], ans: 1, ref: 'Génesis 9:13', tag: 'Noé' },
    { q: '¿Quién cuida de sus ovejas con amor?', opts: ['El Rey', 'El Buen Pastor', 'El Soldado', 'El Pescador'], ans: 1, ref: 'Juan 10:11', tag: 'Jesús' },
    { q: '¿Quién fue la mamá del niño Jesús?', opts: ['Marta', 'María', 'Ester', 'Rut'], ans: 1, ref: 'Lucas 1:30-31', tag: 'María' },
    { q: '¿Qué niño cuidaba ovejas antes de ser rey?', opts: ['David', 'José', 'Pedro', 'Elías'], ans: 0, ref: '1 Samuel 16:11', tag: 'David' },
    { q: '¿Qué animal gigante se tragó a Jonás en el mar?', opts: ['Un león', 'Un gran pez', 'Un oso', 'Un caballo'], ans: 1, ref: 'Jonás 1:17', tag: 'Jonás' },
    { q: '¿Cuántas personas entraron en el arca con la familia de Noé?', opts: ['8 personas', '2 personas', '12 personas', '4 personas'], ans: 0, ref: 'Génesis 7:13', tag: 'Noé' }
  ],
  '6-8': [
    { q: '¿Cuántos días tomó crear el mundo antes de descansar?', opts: ['3 días', '6 días', '10 días', '12 días'], ans: 1, ref: 'Génesis 1:31', tag: 'Creación' },
    { q: '¿Qué animal se tragó al profeta Jonás?', opts: ['Un león', 'Un gran pez', 'Un águila', 'Un camello'], ans: 1, ref: 'Jonás 1:17', tag: 'Jonás' },
    { q: '¿Cuántos panes y peces usó Jesús para alimentar a la multitud?', opts: ['5 panes y 2 peces', '2 panes y 5 peces', '7 panes', '12 peces'], ans: 0, ref: 'Juan 6:9', tag: 'Jesús' },
    { q: '¿Quién derrotó a Goliat confiando en Dios?', opts: ['Saúl', 'David', 'Daniel', 'Moisés'], ans: 1, ref: '1 Samuel 17:45', tag: 'David' },
    { q: '¿Quién recibió una túnica de muchos colores de su papá?', opts: ['José', 'Samuel', 'Abraham', 'Pedro'], ans: 0, ref: 'Génesis 37:3', tag: 'José' },
    { q: '¿Qué profeta oraba tres veces al día y fue echado a los leones?', opts: ['Daniel', 'Jonás', 'Lucas', 'Pablo'], ans: 0, ref: 'Daniel 6:10', tag: 'Daniel' },
    { q: '¿Qué mar se abrió para que pasara el pueblo con Moisés?', opts: ['Mar Muerto', 'Mar Rojo', 'Mar Negro', 'Mar de Galilea'], ans: 1, ref: 'Éxodo 14:21', tag: 'Moisés' },
    { q: '¿Cuántos discípulos escogió Jesús para caminar con Él?', opts: ['7', '10', '12', '15'], ans: 2, ref: 'Mateo 10:1', tag: 'Jesús' }
  ],
  '9-12': [
    { q: '¿Qué discípulo caminó sobre el agua hacia Jesús?', opts: ['Juan', 'Pedro', 'Tomás', 'Mateo'], ans: 1, ref: 'Mateo 14:29', tag: 'Pedro' },
    { q: '¿Qué reina valiente intercedió para salvar a su pueblo?', opts: ['Rut', 'Ester', 'Débora', 'Sara'], ans: 1, ref: 'Ester 4:16', tag: 'Ester' },
    { q: '¿Qué libro de la Biblia tiene más capítulos (150)?', opts: ['Proverbios', 'Isaías', 'Salmos', 'Génesis'], ans: 2, ref: 'Salmos 1–150', tag: 'Biblia' },
    { q: '¿En qué río fue bautizado Jesús por Juan?', opts: ['Nilo', 'Éufrates', 'Jordán', 'Tigris'], ans: 2, ref: 'Mateo 3:13', tag: 'Jesús' },
    { q: '¿Qué niño respondió “Habla, porque tu siervo oye” en el templo?', opts: ['Samuel', 'Timoteo', 'Josías', 'Isaac'], ans: 0, ref: '1 Samuel 3:10', tag: 'Samuel' },
    { q: '¿Quién reconstruyó las murallas de Jerusalén en 52 días?', opts: ['Nehemías', 'Esdras', 'Salomón', 'Gedeón'], ans: 0, ref: 'Nehemías 6:15', tag: 'Nehemías' },
    { q: '¿Cuál era el nombre de Pablo antes de seguir a Jesús?', opts: ['Saulo', 'Silas', 'Marcos', 'Bernabé'], ans: 0, ref: 'Hechos 9:4', tag: 'Pablo' },
    { q: '¿Qué rey pidió sabiduría a Dios en vez de riquezas?', opts: ['Salomón', 'David', 'Acab', 'Herodes'], ans: 0, ref: '1 Reyes 3:9', tag: 'Salomón' }
  ]
};

export const CHARACTER_BANK = [
  { name: 'Noé', diff: 'facil', ref: 'Génesis 6:14', clues: ['Obedecí a Dios aunque muchos no entendían.', 'Construí un barco gigante de madera para salvar a mi familia.', 'Vi un arcoíris en el cielo como promesa de Dios.'], ask: '¿Cómo podemos obedecer a Dios hoy como lo hizo Noé?' },
  { name: 'David', diff: 'facil', ref: '1 Samuel 17:45', clues: ['De niño cuidaba ovejas y tocaba el arpa.', 'Vencí a un gigante llamado Goliat confiando en Dios.', 'Después fui rey de Israel y escribí muchos Salmos.'], ask: '¿Qué cosas te ayudan a ser valiente cuando sientes miedo?' },
  { name: 'Jonás', diff: 'facil', ref: 'Jonás 1:17', clues: ['Dios me mandó ir a una ciudad llamada Nínive.', 'Primero intenté huir en un barco por el mar.', 'Pasé tres días dentro de un gran pez y luego obedecí.'], ask: '¿Por qué siempre es mejor obedecer a Dios desde el principio?' },
  { name: 'Jesús', diff: 'facil', ref: 'Juan 10:11', clues: ['Nací en Belén en un pesebre humilde.', 'Abracé a los niños y les dije que el Reino es de ellos.', 'Me llaman el Buen Pastor porque cuido y amo a mis ovejas.'], ask: '¿Cómo sientes el amor de Jesús en tu casa y en tu escuela?' },
  { name: 'María', diff: 'facil', ref: 'Lucas 1:38', clues: ['Un ángel llamado Gabriel me visitó con una gran noticia.', 'Respondí con fe: “Hágase en mí conforme a tu palabra”.', 'Cuidé al niño Jesús en Belén junto a José.'], ask: '¿Qué aprendemos de la fe y humildad de María?' },
  { name: 'Moisés', diff: 'medio', ref: 'Éxodo 14:21', clues: ['Cuando era bebé me pusieron en una canasta en el río.', 'Dios me habló desde una zarza que ardía sin consumirse.', 'Extendí mi vara y el Mar Rojo se dividió en dos.'], ask: '¿Cómo nos ayuda Dios cuando el camino parece difícil?' },
  { name: 'Daniel', diff: 'medio', ref: 'Daniel 6:10', clues: ['Nunca dejaba de orar a Dios tres veces al día.', 'Me enviaron a un foso lleno de leones hambrientos.', 'Dios envió su ángel y cerró la boca de los leones.'], ask: '¿En qué momentos del día podemos orar como Daniel?' },
  { name: 'Pedro', diff: 'medio', ref: 'Mateo 14:29', clues: ['Antes de conocer a Jesús trabajaba como pescador.', 'Di unos pasos sobre el agua mirando a Jesús.', 'Después prediqué con valentía a miles de personas.'], ask: '¿Qué pasa cuando mantenemos la mirada puesta en Jesús?' },
  { name: 'José', diff: 'medio', ref: 'Génesis 37:3', clues: ['Mi papá me regaló una túnica muy especial de colores.', 'Sabía interpretar sueños con la ayuda de Dios.', 'Perdoné a mis hermanos y salvé a mucha gente del hambre.'], ask: '¿Por qué es importante perdonar a los demás como José?' },
  { name: 'Ester', diff: 'dificil', ref: 'Ester 4:16', clues: ['Fui elegida reina y tenía un primo llamado Mardoqueo.', 'Oré y ayuné antes de hablar delante del rey.', 'Fui valiente y Dios me usó para salvar a mi pueblo.'], ask: '¿Cómo puedes usar tu valentía para ayudar a otros?' },
  { name: 'Samuel', diff: 'dificil', ref: '1 Samuel 3:10', clues: ['Mi mamá Ana oró mucho pidiéndome a Dios.', 'Crecí sirviendo en el templo junto a Elí.', 'Escuché la voz de Dios de noche y dije: “Habla, Señor”.'], ask: '¿Cómo podemos escuchar y atender la voz de Dios cada semana?' },
  { name: 'Nehemías', diff: 'dificil', ref: 'Nehemías 6:15', clues: ['Trabajaba como copero en el palacio del rey.', 'Me puse triste al saber que Jerusalén estaba destruida.', 'Organicé al pueblo y reconstruimos las murallas en 52 días.'], ask: '¿Qué cosas buenas podemos construir si trabajamos en equipo?' }
];

export const ICEBREAKERS = [
  { id: 'i1', title: 'Pelota de preguntas rápidas', type: 'circulo', diff: 'facil', time: '5 min', age: 'Todas', mat: '1 pelota suave', how: 'En círculo, pasan la pelota suave; quien la atrapa dice su nombre, su color favorito y algo lindo que le pasó esta semana.', ask: '¿Qué fue lo más divertido de tu semana?' },
  { id: 'i2', title: 'Dos verdades y una broma', type: 'preguntas', diff: 'medio', time: '6 min', age: '6–12', mat: 'Ninguno', how: 'Cada niño dice 2 cosas ciertas sobre sí mismo y 1 inventada divertida. El grupo levanta la mano para adivinar cuál es la broma.', ask: '¿Quién acertó más respuestas?' },
  { id: 'i3', title: 'El semáforo bíblico', type: 'movimiento', diff: 'facil', time: '5 min', age: '3–8', mat: 'Ninguno', how: 'Verde: caminar rápido; Amarillo: caminar lento como tortuga; Rojo: congelarse como estatua de sal hasta oír otra señal.', ask: '¿Quién se mantuvo más quieto en luz roja?' },
  { id: 'i4', title: 'Adivina el animal del arca', type: 'mimica', diff: 'facil', time: '5 min', age: '3–6', mat: 'Tarjetas o susurro', how: 'Un niño pasa al frente e imita sin palabras un animal del arca de Noé mientras los demás adivinan su nombre.', ask: '¿Por qué cuidó Dios a cada animalito?' },
  { id: 'i5', title: 'Cadena de nombres y gesto', type: 'circulo', diff: 'medio', time: '5 min', age: '5–10', mat: 'Ninguno', how: 'Cada uno dice su nombre y hace un gesto (saltar, saludar, aplaudir). El siguiente repite el anterior y suma el suyo.', ask: '¿Recuerdan el nombre de los 3 primeros?' },
  { id: 'i6', title: 'Torre en equipo (vasos o papel)', type: 'equipos', diff: 'medio', time: '8 min', age: '6–12', mat: 'Vasos o hojas', how: 'En equipos de 4, arman la torre más alta en 3 minutos trabajando sin pelear. Gana el equipo que mejor se anima.', ask: '¿Qué ayudó más: gritar o escucharse?' },
  { id: 'i7', title: 'Simón dice (versión bondad)', type: 'movimiento', diff: 'facil', time: '4 min', age: '3–8', mat: 'Ninguno', how: '“Simón dice: da un choque de manos”, “abraza a tu amigo”, “haz cara feliz”. Combina risa con gestos amables.', ask: '¿Cómo se siente recibir un gesto amable?' },
  { id: 'i8', title: 'Mímica de historias bíblicas', type: 'mimica', diff: 'dificil', time: '8 min', age: '8–12', mat: 'Ninguno', how: 'Por equipos actúan sin hablar una escena: David y Goliat, Jonás, Mar Rojo o el Buen Pastor. El grupo adivina el personaje.', ask: '¿Qué personaje les pareció más difícil actuar?' },
  { id: 'i9', title: 'Línea de gustos (sí / no)', type: 'movimiento', diff: 'facil', time: '5 min', age: 'Todas', mat: 'Cinta o línea', how: 'Digan una pregunta (“¿prefieres playa o montaña?”, “¿cantar o dibujar?”) y cada niño corre al lado que elige.', ask: '¿Descubrieron un gusto nuevo de un amigo?' },
  { id: 'i10', title: 'Teléfono del versículo', type: 'equipos', diff: 'medio', time: '6 min', age: '6–12', mat: 'Versículo corto', how: 'Dos filas susurran un versículo corto de oído en oído. Al final comparan cómo llegó con el original en la Biblia.', ask: '¿Qué frase del versículo recordamos hoy?' },
  { id: 'i11', title: 'Súper pregunta de la mañana', type: 'preguntas', diff: 'facil', time: '4 min', age: 'Todas', mat: 'Ninguno', how: 'El maestro lanza una pregunta divertida: “Si tuvieras un animal del arca como mascota, ¿cuál elegirías?” y escuchan 4 respuestas.', ask: '¿Qué le agradecerías a Dios por los animales?' },
  { id: 'i12', title: 'Búsqueda de equipo express', type: 'equipos', diff: 'dificil', time: '7 min', age: '8–12', mat: 'Lista de pistas', how: 'En 2 equipos buscan 3 tarjetas escondidas en el aula; cada tarjeta trae una pista sobre el personaje de la clase.', ask: '¿Cómo se organizaron para encontrarlas rápido?' }
];

export const VERSES = [
  { text: 'El Señor es mi pastor; nada me faltará.', ref: 'Salmo 23:1' },
  { text: 'Todo lo puedo en Cristo que me fortalece.', ref: 'Filipenses 4:13' },
  { text: 'Porque de tal manera amó Dios al mundo que dio a su Hijo.', ref: 'Juan 3:16' },
  { text: 'Confía en el Señor de todo corazón.', ref: 'Proverbios 3:5' },
  { text: 'Sé fuerte y valiente porque Dios está contigo.', ref: 'Josué 1:9' }
];
