import type { Role } from "@/types/domain";

/**
 * Recorrido guiado de bienvenida: capítulos por perfil (lo más importante de cada uno) y el
 * avance de cada persona. Lógica pura; el guardado vive en src/data/onboarding.ts.
 */
export interface OnboardingChapter {
  id: string;
  title: string;
  /** Una línea: para qué sirve. */
  summary: string;
  /** Pasos cortos de cómo se usa. */
  steps: string[];
  /** Pantalla donde se ve. */
  href: string;
}

export type ChapterState = "HECHO" | "SALTADO";

export interface OnboardingProgress {
  version: 1;
  chapters: Record<string, ChapterState>;
  /** «Ya conozco la app»: no se vuelve a mostrar solo (se abre desde Ayuda). */
  dismissed: boolean;
  finishedAt: string | null;
}

const ch = (id: string, title: string, href: string, summary: string, steps: string[]): OnboardingChapter => ({ id, title, href, summary, steps });

const staffAttend = (base: string, extra: string[] = []) => ch("atender", "Atender un requerimiento", base,
  "Cada requerimiento avanza paso a paso hasta la conformidad del propietario.", [
    "Abre un requerimiento desde la bandeja: los botones muestran solo los pasos permitidos según su estado.",
    "Primero la revisión y la visita inspectiva (con diagnóstico); después asignas el equipo y programas el trabajo.",
    "Al terminar, «Solicitar recepción» deja el requerimiento esperando la conformidad de quien puede firmar.",
    ...extra,
    "«Tarjeta del requerimiento» genera un PDF para enviarlo por correo o WhatsApp.",
  ]);

export const CHAPTERS_BY_ROLE: Record<Role, OnboardingChapter[]> = {
  PROPIETARIO: [
    ch("mis-requerimientos", "Tus requerimientos", "/propietario",
      "Al entrar ves los requerimientos de tus unidades con su folio, fecha y estado.", [
        "Los que esperan tu respuesta aparecen destacados arriba.",
        "Toca uno para ver su detalle, fotos e historial.",
      ]),
    ch("reportar", "Reportar un problema", "/propietario/nuevo",
      "Ingresa una falla en 4 pasos y recibe su folio.", [
        "Elige la unidad y el tipo de problema.",
        "Indica el recinto, describe lo que pasa y agrega fotos o un video corto.",
        "Revisa y envía: recibirás el folio del requerimiento.",
      ]),
    ch("estado", "Seguir el estado", "/propietario",
      "Cada requerimiento muestra en qué etapa va.", [
        "Ingresado y En revisión: Postventa lo está revisando.",
        "Visita inspectiva, Equipo asignado y Trabajo programado: verás la fecha de la visita o del trabajo.",
        "No procede: verás el motivo.",
      ]),
    ch("conformidad", "Dar la conformidad", "/propietario",
      "Cuando el trabajo termina, necesitamos tu respuesta.", [
        "Con el estado «Esperando conformidad», entra al requerimiento.",
        "«Recibir conforme» lo cierra; «No estoy conforme» pide el motivo y vuelve a programarse.",
      ]),
    ch("perfil", "Tu perfil y ayuda", "/perfil",
      "Mantén tus datos al día y pide ayuda cuando la necesites.", [
        "En «Mi perfil» (menú con tu nombre) cambias tu foto y tu teléfono.",
        "El botón «Ayuda» descarga tu manual y te deja proponer mejoras o reportar errores.",
      ]),
  ],
  ENCARGADO: [
    ch("inicio", "Tu inicio y la bandeja", "/encargado",
      "Arriba, el resumen del día; abajo, todos los requerimientos de tus zonas.", [
        "Las tarjetas muestran los últimos ingresados, los abiertos, por revisar y esperando conformidad, y tu agenda de hoy.",
        "Filtra la tabla por estado, obra u origen y abre cada requerimiento.",
      ]),
    staffAttend("/encargado", ["Si el propietario firmó el acta de recepción, «Registrar acta de conformidad firmada» cierra el requerimiento con el acta adjunta (PDF o foto)."]),
    ch("ingresar", "Ingresar requerimientos y documentos", "/encargado/documentos",
      "Registra lo que llega por teléfono, correo, oficio, OI u OT.", [
        "«Ingresar requerimiento»: eliges obra y unidad y completas el aviso a nombre del propietario.",
        "«Cargar documento»: sube el PDF; la app propone los requerimientos y tú revisas cada dato antes de registrarlos.",
      ]),
    ch("calendario", "Calendario", "/encargado/calendario",
      "Visitas y trabajos agendados de tus zonas por día, semana o mes.", [
        "Cada evento abre su requerimiento.",
        "Puedes agregarlos a tu calendario personal.",
      ]),
    ch("estadisticas", "Estadísticas e informes", "/encargado/estadisticas",
      "El tablero de tus zonas, con informe en PDF, Excel o por correo.", [
        "Elige el período y los filtros; al presionar un indicador, la tabla muestra lo que lo compone.",
        "Informe «Completo» agrega una ficha por requerimiento, ideal para enviar a un subcontrato.",
      ]),
  ],
  SUPERVISOR: [
    ch("inicio", "Tu inicio y la bandeja", "/supervisor",
      "Arriba, el resumen del día; abajo, todos los requerimientos de tus zonas.", [
        "Las tarjetas muestran los últimos ingresados, los abiertos y tu agenda de hoy.",
        "Filtra la tabla y abre cada requerimiento.",
      ]),
    staffAttend("/supervisor"),
    ch("ingresar", "Ingresar requerimiento", "/supervisor/nuevo-requerimiento",
      "Registra a mano un aviso recibido por teléfono o correo.", [
        "Eliges la obra y la unidad de tus zonas y completas el requerimiento.",
        "El historial registra que lo ingresaste tú.",
      ]),
    ch("documentos", "Cargar documento", "/supervisor/documentos",
      "Registra requerimientos desde un correo, oficio, OI, OT o informe.", [
        "Sube el PDF; la app propone los requerimientos y tú revisas cada dato.",
        "Solo en unidades ya existentes: si falta una, pídesela al Jefe PostVenta.",
      ]),
    ch("calendario", "Calendario", "/supervisor/calendario",
      "Visitas y trabajos agendados de tus zonas.", [
        "Vista por día, semana o mes; cada evento abre su requerimiento.",
      ]),
  ],
  ADMIN_OBRA: [
    ch("indicadores", "Indicadores de tus obras", "/admin-obra",
      "Fallas de tus obras por origen, torre y piso, y desempeño de los equipos.", [
        "Es de solo lectura: no se muestran datos personales de propietarios.",
        "Revisa las unidades con fallas repetidas y los días promedio de cierre por origen.",
      ]),
    ch("cierre", "Cierre de obra", "/admin-obra/cierre",
      "Entrega los documentos de calidad que Postventa necesita al terminar la obra.", [
        "Entra a la obra con «Ver checklist».",
        "En cada documento, «Agregar enlace de Drive» con el archivo compartido con Axis DC, o «No aplica» con el motivo.",
      ]),
    ch("subcontratos", "Registro de subcontratos", "/admin-obra/cierre",
      "La planilla con los subcontratos de la obra y su evaluación final.", [
        "«Descargar plantilla», completa una fila por subcontrato y cárgala con «Cargar planilla».",
        "Postventa la importa a sus equipos de trabajo.",
      ]),
    ch("ayuda", "Ayuda y perfil", "/perfil",
      "Tu manual y un canal directo para sugerencias.", [
        "El botón «Ayuda» descarga tu manual y te deja proponer mejoras o reportar errores.",
        "En «Mi perfil» cambias tu foto y tu teléfono.",
      ]),
  ],
  GERENTE: [
    ch("estadisticas", "Estadísticas por zona", "/gerencia",
      "El tablero de cada zona con su período y filtros.", [
        "Presiona un indicador para ver los requerimientos que lo componen.",
        "Descarga el informe en PDF o Excel, o envíalo por correo.",
      ]),
    ch("indicadores", "Indicadores", "/gerencia/indicadores",
      "La foto general de todas las zonas.", [
        "Cifras, comparación por zona y fallas más frecuentes.",
        "Cada cifra abre la lista de requerimientos ya filtrada.",
      ]),
    ch("indicadores-obra", "Indicadores de obra", "/gerencia/indicadores-obra",
      "El detalle de cada obra: fallas por origen, torre y piso, y equipos.", [
        "Elige la obra para ver sus fallas repetidas y tiempos de cierre.",
      ]),
    ch("requerimientos", "Requerimientos", "/gerencia/requerimientos",
      "Todos los requerimientos, en modo consulta.", [
        "Filtra por estado, zona u origen y abre el detalle con su historial y fotos.",
      ]),
  ],
  ADMIN: [
    ch("indicadores", "Indicadores", "/admin",
      "La foto general: ingresados, abiertos, cierres y fallas más frecuentes por zona.", [
        "Cada cifra y cada barra abre la lista de requerimientos ya filtrada.",
        "«Estadísticas por zona» tiene el tablero con informe PDF, Excel y correo.",
      ]),
    ch("requerimientos", "Requerimientos", "/admin/requerimientos",
      "Todos los requerimientos, con el mismo flujo que el Jefe PostVenta.", [
        "Abre uno para revisarlo, registrar la visita, asignar equipo y programar.",
        "Puedes registrar la conformidad que el propietario dio fuera de la app (acta, correo o llamada), adjuntando el acta si la tienes. El Jefe PostVenta también cierra, pero solo con el acta firmada adjunta.",
      ]),
    ch("obras", "Obras y unidades", "/admin/obras",
      "Crea obras a mano o con la plantilla Excel y valida las que proponen los Jefes PostVenta.", [
        "«Cargar obra desde plantilla» crea la obra y todas sus unidades de una vez.",
        "Las obras pendientes aparecen con un distintivo rojo en el menú.",
      ]),
    ch("usuarios", "Usuarios y solicitudes", "/admin/usuarios",
      "Da de alta a las personas y atiende las solicitudes de acceso.", [
        "«Dar de alta» abre el formulario con nombre y correo; la persona recibe un aviso al aprobarla.",
        "Asigna zonas a Jefes PostVenta y Supervisores, y obras a los administradores de obra.",
      ]),
    ch("ver-como", "Ver como otro perfil", "/admin",
      "Revisa la app tal como la ve cada perfil.", [
        "Usa el selector «Ver como» del encabezado; el aviso que aparece arriba te permite volver.",
        "Los cambios que hagas se registran a tu nombre.",
      ]),
  ],
};

export function chaptersFor(role: Role): OnboardingChapter[] {
  return CHAPTERS_BY_ROLE[role];
}

export function emptyProgress(): OnboardingProgress {
  return { version: 1, chapters: {}, dismissed: false, finishedAt: null };
}

/** Acepta solo un avance bien formado (lo guardado puede venir de otra versión o estar dañado). */
export function parseProgress(value: unknown): OnboardingProgress | null {
  if (value === null || typeof value !== "object" || Array.isArray(value)) return null;
  const raw = value as Record<string, unknown>;
  const chapters: Record<string, ChapterState> = {};
  if (raw.chapters && typeof raw.chapters === "object" && !Array.isArray(raw.chapters)) {
    for (const [id, state] of Object.entries(raw.chapters as Record<string, unknown>)) {
      if (state === "HECHO" || state === "SALTADO") chapters[id] = state;
    }
  }
  return {
    version: 1,
    chapters,
    dismissed: raw.dismissed === true,
    finishedAt: typeof raw.finishedAt === "string" ? raw.finishedAt : null,
  };
}

/** Banner de bienvenida: la persona nunca abrió ni descartó el recorrido. */
export function shouldWelcome(progress: OnboardingProgress | null): boolean {
  return progress === null;
}

/** El recorrido sigue abierto: empezó, no lo descartó y le quedan capítulos. */
export function isTourActive(progress: OnboardingProgress | null, role: Role): boolean {
  return progress !== null && !progress.dismissed && progress.finishedAt === null && pendingChapters(progress, role).length > 0;
}

export function pendingChapters(progress: OnboardingProgress | null, role: Role): OnboardingChapter[] {
  return chaptersFor(role).filter((chapter) => progress?.chapters[chapter.id] === undefined);
}

export function resolvedCount(progress: OnboardingProgress | null, role: Role): number {
  return chaptersFor(role).length - pendingChapters(progress, role).length;
}

/** Marca un capítulo (visto o saltado); con el último, el recorrido queda terminado. */
export function markChapter(progress: OnboardingProgress | null, role: Role, chapterId: string, state: ChapterState, now: Date = new Date()): OnboardingProgress {
  const base = progress ?? emptyProgress();
  const next: OnboardingProgress = { ...base, chapters: { ...base.chapters, [chapterId]: state } };
  if (pendingChapters(next, role).length === 0) next.finishedAt = now.toISOString();
  return next;
}

/** «Ya conozco la app» o cerrar el recorrido: no vuelve a aparecer solo. */
export function dismissTour(progress: OnboardingProgress | null): OnboardingProgress {
  return { ...(progress ?? emptyProgress()), dismissed: true };
}

/** Reabrir desde Ayuda: vuelve a empezar desde los capítulos pendientes (o todos, si ya terminó). */
export function restartTour(progress: OnboardingProgress | null, role: Role): OnboardingProgress {
  if (progress === null || progress.finishedAt !== null || pendingChapters(progress, role).length === 0) return emptyProgress();
  return { ...progress, dismissed: false };
}
