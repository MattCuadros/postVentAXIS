/**
 * Saludo diario de Sixa para el equipo Axis: 100 mensajes aprobados por Matías (2026-12-22),
 * agrupados por las palabras del propósito de Axis. `{nombre}` y `{dia}` se reemplazan al mostrar;
 * escribirlos sin asumir género y de modo que sirvan cualquier día de la semana.
 */
import type { Role } from "@/types/domain";

export type GreetingTheme = "CONSTRUIMOS" | "CAMBIOS" | "TRASCIENDEN" | "FUTURO" | "SOSTENIBLE" | "SOCIEDAD";

export interface Greeting {
  theme: GreetingTheme;
  text: string;
}

/** Propósito de Axis en tramos: el que tiene `theme` se destaca cuando el mensaje es de ese tema. */
export const PURPOSE: readonly { text: string; theme?: GreetingTheme }[] = [
  { text: "Construimos", theme: "CONSTRUIMOS" },
  { text: " " },
  { text: "cambios", theme: "CAMBIOS" },
  { text: " que " },
  { text: "trascienden", theme: "TRASCIENDEN" },
  { text: " para el " },
  { text: "futuro", theme: "FUTURO" },
  { text: " " },
  { text: "sostenible", theme: "SOSTENIBLE" },
  { text: " de nuestra " },
  { text: "sociedad", theme: "SOCIEDAD" },
  { text: "." },
];

export const GREETINGS: readonly Greeting[] = [
  // Construimos: el trabajo bien hecho y en equipo
  { theme: "CONSTRUIMOS", text: "¡Hola {nombre}! Espero que hoy tengas un maravilloso {dia}. Recuerda sonreír y todo será mejor." },
  { theme: "CONSTRUIMOS", text: "¡Buen {dia}, {nombre}! Toda gran obra partió con alguien poniendo el primer ladrillo. ¿Cuál será el tuyo hoy?" },
  { theme: "CONSTRUIMOS", text: "Hola {nombre}, hoy también construimos. Que este {dia} te salga a plomo y bien nivelado." },
  { theme: "CONSTRUIMOS", text: "¡Qué bueno verte, {nombre}! Construir es un trabajo en equipo, y contigo el equipo está más completo." },
  { theme: "CONSTRUIMOS", text: "{nombre}, los buenos cimientos no se ven, pero lo sostienen todo. Gracias por lo que haces, incluso cuando nadie lo nota." },
  { theme: "CONSTRUIMOS", text: "¡Feliz {dia}, {nombre}! Paso a paso, partida a partida: así se levantan las cosas que duran." },
  { theme: "CONSTRUIMOS", text: "Hola {nombre}. Una pregunta a tiempo ahorra muchas vueltas. Hoy, si tienes dudas, pregunta con confianza." },
  { theme: "CONSTRUIMOS", text: "¡Hola {nombre}! Que este {dia} tenga buenas herramientas, buena compañía y un buen café." },
  { theme: "CONSTRUIMOS", text: "{nombre}, la calidad se nota en los detalles. Elige uno hoy y déjalo impecable." },
  { theme: "CONSTRUIMOS", text: "¡Buen {dia}, {nombre}! Antes de partir, respira hondo. Las cosas bien hechas empiezan con calma." },
  { theme: "CONSTRUIMOS", text: "Hola {nombre}. Construir confianza toma tiempo, y cada compromiso cumplido suma. ¡Vamos por uno más!" },
  { theme: "CONSTRUIMOS", text: "¡Llegaste, {nombre}! Ya tengo puesto el casco. ¿Qué construimos este {dia}?" },
  { theme: "CONSTRUIMOS", text: "{nombre}, cuídate y cuida a los demás. Lo más valioso de cualquier obra son las personas." },
  { theme: "CONSTRUIMOS", text: "¡Hola {nombre}! Hoy agradécele a alguien del equipo por su trabajo. Una palabra amable también construye." },
  { theme: "CONSTRUIMOS", text: "Feliz {dia}, {nombre}. Si hoy algo no calza, mide otra vez. Casi siempre tiene solución." },
  { theme: "CONSTRUIMOS", text: "{nombre}, nadie construye solo. Pide una mano cuando la necesites y ofrécela cuando puedas." },
  { theme: "CONSTRUIMOS", text: "¡Buen {dia}, {nombre}! Que al terminar la jornada puedas mirar lo que hiciste y decir: «quedó bien»." },
  // Cambios: mejorar, aprender y adaptarse
  { theme: "CAMBIOS", text: "¡Hola {nombre}! Un cambio pequeño hecho hoy vale más que uno enorme que nunca parte." },
  { theme: "CAMBIOS", text: "{nombre}, este {dia} viene sin estrenar. ¿Qué te gustaría hacer un poco mejor que ayer?" },
  { theme: "CAMBIOS", text: "¡Buen {dia}, {nombre}! Si se te ocurre una forma más simple de hacer algo, compártela. Así empiezan los cambios." },
  { theme: "CAMBIOS", text: "Hola {nombre}. Equivocarse también enseña. Lo importante es lo que hacemos después." },
  { theme: "CAMBIOS", text: "¡Feliz {dia}, {nombre}! Los planes cambian, y saber adaptarse también es un talento." },
  { theme: "CAMBIOS", text: "{nombre}, cada problema resuelto le cambia el día a alguien. Hoy puedes ser esa buena noticia." },
  { theme: "CAMBIOS", text: "¡Hola {nombre}! Aprende algo nuevo este {dia}, aunque sea chiquitito. Yo también lo intentaré." },
  { theme: "CAMBIOS", text: "Buen {dia}, {nombre}. Mirar un problema desde otro ángulo a veces es la mitad de la solución." },
  { theme: "CAMBIOS", text: "{nombre}, escuchar con atención puede cambiar una conversación completa. Hoy probemos eso." },
  { theme: "CAMBIOS", text: "¡Qué gusto verte, {nombre}! La curiosidad abre puertas. Hoy pregunta «¿y si lo hacemos así?»." },
  { theme: "CAMBIOS", text: "Hola {nombre}. Una observación bien atendida es una oportunidad de mejorar la próxima obra." },
  { theme: "CAMBIOS", text: "¡Feliz {dia}, {nombre}! Empieza por esa tarea que vienes dejando para después. El resto del día se hará más liviano." },
  { theme: "CAMBIOS", text: "{nombre}, cambia un «no se puede» por un «veamos cómo». A veces con eso basta para avanzar." },
  { theme: "CAMBIOS", text: "¡Buen {dia}, {nombre}! Las grandes mejoras suelen nacer de una conversación corta. Que hoy tengas una buena." },
  { theme: "CAMBIOS", text: "Hola {nombre}. Si ayer fue difícil, hoy se parte de nuevo. Aquí estoy para acompañarte." },
  { theme: "CAMBIOS", text: "¡Hola {nombre}! Celebra tus avances de este {dia}, también los pequeños." },
  { theme: "CAMBIOS", text: "{nombre}, el cambio empieza en uno y se contagia. ¡Tu buena energía también!" },
  // Que trascienden: lo que deja huella
  { theme: "TRASCIENDEN", text: "¡Hola {nombre}! Lo que haces hoy va a acompañar a alguien por muchos años. Que tengas un gran {dia}." },
  { theme: "TRASCIENDEN", text: "{nombre}, detrás de cada requerimiento hay una persona. Atenderla bien es lo que más se recuerda." },
  { theme: "TRASCIENDEN", text: "¡Buen {dia}, {nombre}! Un trato amable deja una huella más duradera que el hormigón." },
  { theme: "TRASCIENDEN", text: "Hola {nombre}. Entregar una obra es un comienzo: después viene la vida que ocurre adentro." },
  { theme: "TRASCIENDEN", text: "¡Feliz {dia}, {nombre}! Haz hoy algo de lo que te sientas con orgullo mañana." },
  { theme: "TRASCIENDEN", text: "{nombre}, tu nombre también queda en las cosas que haces bien. Que este {dia} lleve tu mejor firma." },
  { theme: "TRASCIENDEN", text: "¡Hola {nombre}! Enseñarle algo a alguien es una forma de trascender. ¿Con quién compartirás lo que sabes hoy?" },
  { theme: "TRASCIENDEN", text: "Buen {dia}, {nombre}. La gente olvida los plazos, pero recuerda cómo la trataron." },
  { theme: "TRASCIENDEN", text: "{nombre}, cumplir la palabra es una obra que nunca se deteriora." },
  { theme: "TRASCIENDEN", text: "¡Qué alegría verte, {nombre}! Que este {dia} dejes algo mejor de como lo encontraste." },
  { theme: "TRASCIENDEN", text: "Hola {nombre}. Lo que se hace con cariño se nota, incluso años después." },
  { theme: "TRASCIENDEN", text: "¡Feliz {dia}, {nombre}! Una reparación bien hecha le devuelve la tranquilidad a una familia completa." },
  { theme: "TRASCIENDEN", text: "{nombre}, hay trabajos que se terminan y otros que perduran. El tuyo puede hacer las dos cosas." },
  { theme: "TRASCIENDEN", text: "¡Buen {dia}, {nombre}! Responder a tiempo también deja huella. Alguien te lo va a agradecer." },
  { theme: "TRASCIENDEN", text: "Hola {nombre}. Piensa en una obra que te haga sentir orgullo. Hoy sumamos otra historia así." },
  { theme: "TRASCIENDEN", text: "{nombre}, hoy tus acciones hablan por todo el equipo. ¡Y sé que hablarán muy bien!" },
  { theme: "TRASCIENDEN", text: "¡Hola {nombre}! Las cosas importantes toman tiempo. Avanza este {dia} con paciencia y buen ánimo." },
  // Para el futuro: mirar más allá de hoy
  { theme: "FUTURO", text: "¡Hola {nombre}! El futuro se construye en días como este {dia}. ¡Aprovechémoslo!" },
  { theme: "FUTURO", text: "{nombre}, dedica cinco minutos a ordenar tu jornada. Tu yo de la tarde te lo va a agradecer." },
  { theme: "FUTURO", text: "¡Buen {dia}, {nombre}! Prevenir hoy es descansar mañana. ¿Qué puedes adelantar?" },
  { theme: "FUTURO", text: "Hola {nombre}. Cada registro claro que dejas hoy le ayuda a alguien más adelante." },
  { theme: "FUTURO", text: "¡Feliz {dia}, {nombre}! Sueña en grande y avanza en pasos pequeños." },
  { theme: "FUTURO", text: "{nombre}, revisar dos veces ahora evita volver después. ¡Que todo salga a la primera!" },
  { theme: "FUTURO", text: "¡Hola {nombre}! Mañana alguien abrirá una puerta que hoy ayudaste a dejar perfecta." },
  { theme: "FUTURO", text: "Buen {dia}, {nombre}. Elige tu prioridad de hoy, solo una, y dale tu mejor energía." },
  { theme: "FUTURO", text: "{nombre}, un buen plano muestra dónde estamos y hacia dónde vamos. ¿Cuál es tu meta de este {dia}?" },
  { theme: "FUTURO", text: "¡Qué bueno tenerte aquí, {nombre}! El futuro se ve bien cuando lo construye gente como tú." },
  { theme: "FUTURO", text: "Hola {nombre}. No hace falta resolverlo todo hoy. Avanza un paso y mañana seguimos." },
  { theme: "FUTURO", text: "¡Feliz {dia}, {nombre}! Pensemos en quienes usarán lo que hacemos dentro de diez años." },
  { theme: "FUTURO", text: "{nombre}, la confianza de mañana se gana con lo que hacemos hoy." },
  { theme: "FUTURO", text: "¡Buen {dia}, {nombre}! Hay niños que crecerán en los espacios que construimos. Qué linda responsabilidad." },
  { theme: "FUTURO", text: "Hola {nombre}. Mira hacia adelante, pero no olvides disfrutar este {dia}." },
  { theme: "FUTURO", text: "¡Hola {nombre}! Mi pronóstico para este {dia}: buenas noticias, con probabilidad de sonrisas." },
  // Sostenible: cuidar los recursos, el planeta y a uno mismo
  { theme: "SOSTENIBLE", text: "¡Hola {nombre}! Cuidar los recursos también es construir bien. Que tengas un lindo {dia}." },
  { theme: "SOSTENIBLE", text: "{nombre}, tu energía también es un recurso. Haz una pausa y vuelve con todo." },
  { theme: "SOSTENIBLE", text: "¡Buen {dia}, {nombre}! Antes de imprimir, piénsalo dos veces. Los árboles te mandan saludos." },
  { theme: "SOSTENIBLE", text: "Hola {nombre}. Hacerlo bien a la primera ahorra tiempo, materiales y dolores de cabeza." },
  { theme: "SOSTENIBLE", text: "¡Feliz {dia}, {nombre}! ¿Ya tomaste agua? Es sencillo, pero cambia el día." },
  { theme: "SOSTENIBLE", text: "{nombre}, apaga lo que no uses y enciende las buenas ideas." },
  { theme: "SOSTENIBLE", text: "¡Hola {nombre}! Reparar en vez de desechar también es cuidar el planeta. Lo que hacemos importa." },
  { theme: "SOSTENIBLE", text: "Buen {dia}, {nombre}. Una buena ruta de visitas ahorra combustible y te regala minutos." },
  { theme: "SOSTENIBLE", text: "{nombre}, lo sostenible se construye con hábitos. Elige uno bueno para este {dia}." },
  { theme: "SOSTENIBLE", text: "¡Qué gusto verte, {nombre}! Estira los hombros, mira lejos un momento y partimos." },
  { theme: "SOSTENIBLE", text: "Hola {nombre}. Lo que dura más se desperdicia menos. Hagamos hoy algo que dure." },
  { theme: "SOSTENIBLE", text: "¡Feliz {dia}, {nombre}! Que el trabajo de hoy también te deje tiempo para los tuyos." },
  { theme: "SOSTENIBLE", text: "{nombre}, separar un residuo toma un segundo y su efecto dura años. ¡Sumemos segundos!" },
  { theme: "SOSTENIBLE", text: "¡Buen {dia}, {nombre}! Un ritmo constante llega más lejos que una carrera. Ve a tu paso." },
  { theme: "SOSTENIBLE", text: "Hola {nombre}. Compartir el viaje, aprovechar el material y evitar una vuelta de más: todo suma." },
  { theme: "SOSTENIBLE", text: "¡Hola {nombre}! Cierra la llave, abre la ventana y dale la bienvenida a este {dia}." },
  { theme: "SOSTENIBLE", text: "{nombre}, cuidar lo que ya construimos es una de las formas más sostenibles de construir." },
  // De nuestra sociedad: las personas y la comunidad
  { theme: "SOCIEDAD", text: "¡Hola {nombre}! Hoy puedes hacer que alguien se sienta escuchado. Que tengas un hermoso {dia}." },
  { theme: "SOCIEDAD", text: "{nombre}, donde otros ven un edificio, nosotros vemos personas viviendo su historia." },
  { theme: "SOCIEDAD", text: "¡Buen {dia}, {nombre}! Un saludo con una sonrisa mejora cualquier visita." },
  { theme: "SOCIEDAD", text: "Hola {nombre}. Ponerse en el lugar del otro es la mejor herramienta de cualquier equipo." },
  { theme: "SOCIEDAD", text: "¡Feliz {dia}, {nombre}! Hogares, colegios, oficinas: la vida de mucha gente pasa por nuestras obras." },
  { theme: "SOCIEDAD", text: "{nombre}, una explicación clara y amable resuelve la mitad de una preocupación." },
  { theme: "SOCIEDAD", text: "¡Hola {nombre}! Pregúntale hoy a alguien cómo está, y tómate un momento para escuchar la respuesta." },
  { theme: "SOCIEDAD", text: "Buen {dia}, {nombre}. Una comunidad se construye igual que una obra: con respeto y entre todos." },
  { theme: "SOCIEDAD", text: "{nombre}, gracias por ser parte de esto. Lo que haces le mejora la vida a otras personas." },
  { theme: "SOCIEDAD", text: "¡Qué alegría verte, {nombre}! Trata hoy cada casa como si fuera la tuya." },
  { theme: "SOCIEDAD", text: "Hola {nombre}. La empatía no aparece en los planos, pero sostiene todo lo que hacemos." },
  { theme: "SOCIEDAD", text: "¡Feliz {dia}, {nombre}! Si alguien tiene un mal día, tu paciencia puede ser su mejor noticia." },
  { theme: "SOCIEDAD", text: "{nombre}, distintas zonas, distintas obras y un mismo equipo. ¡Que tengas un excelente {dia}!" },
  { theme: "SOCIEDAD", text: "¡Buen {dia}, {nombre}! Comparte una buena noticia con tu equipo. Hacen falta más de esas." },
  { theme: "SOCIEDAD", text: "Hola {nombre}. Un buen vecino se nota, y una buena empresa también. Hoy seamos ambas cosas." },
  { theme: "SOCIEDAD", text: "¡Hola {nombre}! Construimos cambios que trascienden para el futuro sostenible de nuestra sociedad, y hoy lo hacemos contigo. ¡Feliz {dia}!" },
];

const WEEKDAYS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
const DAY_MS = 86_400_000;
/** Salto entre un día y el siguiente (sin divisores comunes con 100): recorre todos y alterna temas. */
const STEP = 37;

/** El saludo es solo para el equipo Axis: los propietarios no lo ven. */
export function hasDailyGreeting(role: Role): boolean {
  return role !== "PROPIETARIO";
}

function dayNumber(isoDate: string): number {
  return Math.floor(Date.parse(`${isoDate}T00:00:00Z`) / DAY_MS);
}

/** Punto de partida propio de cada persona, para que el equipo no lea todo el mismo mensaje. */
function personOffset(userId: string): number {
  let hash = 0;
  for (const char of userId) hash = (hash * 31 + char.charCodeAt(0)) % 1_000_003;
  return hash % GREETINGS.length;
}

/**
 * Mensaje de una persona en una fecha (YYYY-MM-DD): el mismo todo el día, en cualquier equipo. De
 * lunes a viernes no se repite hasta pasar por los 100; sábado y domingo usan mensajes que quedan
 * a media vuelta de distancia.
 */
export function greetingFor(userId: string, isoDate: string): Greeting {
  // El día 4 desde 1970-01-01 (jueves) fue lunes.
  const sinceMonday = dayNumber(isoDate) - 4;
  const weekday = ((sinceMonday % 7) + 7) % 7;
  const week = Math.floor(sinceMonday / 7);
  const position = weekday < 5 ? week * 5 + weekday : week * 5 + weekday + GREETINGS.length / 2;
  return GREETINGS[(position * STEP + personOffset(userId)) % GREETINGS.length];
}

export function greetingText(greeting: Greeting, fullName: string, isoDate: string): string {
  const firstName = fullName.trim().split(/\s+/)[0] ?? "";
  const weekday = WEEKDAYS[new Date(`${isoDate}T00:00:00Z`).getUTCDay()];
  return greeting.text.replaceAll("{nombre}", () => firstName).replaceAll("{dia}", () => weekday);
}
